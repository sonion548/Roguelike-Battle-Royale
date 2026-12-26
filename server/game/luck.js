// Everything Blackjack does by chance besides his cards: dice, coins, the tricks in his sleeve, slot machine reels and
// Hit or Stand. Numbers and texts are data (shared/data/characters/blackjack.js); all rolls come from the match's own
// generator. With his Mastery everything here is rolled twice and the better result counts.
//
//   p.luck   null for everybody else
//     coin   the flips waiting in his hand: [{ a, b }]; 1 heads, 2 tails, 3 on its edge. b = the second flip of the Mastery
//     dice   faces of the last throw      trick   last trick      reels   symbols of the last spin, -1 = still spinning
//     stand  a hand of Hit or Stand in progress, or null. done = at the limit or beyond: no more cards, it ends by itself
//
// An echo (Echo Bell and the like) never rolls again: it repeats what came up.
import { LIFE } from '../../shared/constants.js';
import { burst, castBlink, castHitscan, castProjectile, chainFrom, effectiveCd, groundTarget, makeCtx, maxCharges, runEffects, subCtx, variant } from './abilities.js';
import { addBarrier, applyStatus, cleanse, healUnit, hit, houseLimit, isHostile, pullTo } from './combat.js';
import { deckEffect, gildNext, plain } from './deck.js';
import { dragTo } from './mechanics.js';
import { spawnDeploy, spawnProjectile, spawnZone } from './entities.js';

export const freshLuck = () => ({ coin: [], side: 0, same: 0, pot: 0, dice: [], ride: null, trick: '', reels: [], lastReels: [], stop: 0, rolling: 0, stand: null, lastStand: null });
export const TRICKS = ['smoke', 'barrier', 'speed', 'ready', 'doves', 'mirror'];
export const SYMBOLS = ['bomb', 'heart', 'bolt', 'crown', 'star'];

const alive = (p) => p.life === LIFE.ALIVE;
const cut = (p, s, sec) => p.cds[s] > 0 && (p.cds[s] = Math.max(0.01, p.cds[s] - sec));
// Draws with `roll` once, or twice with the Mastery and keeps the one `score` likes better.
function lucky(p, roll, score) {
  const a = roll();
  if (!p.mastery) return a;
  const b = roll();
  return score(b) > score(a) ? b : a;
}

// After an upgrade: coins in hand must fit the ability he has now.
export function syncLuck(m, p) {
  const spec = p.specs[1];
  if (spec.kind !== 'coin') p.luck.coin.length = 0;
  else {
    while (p.luck.coin.length < spec.P.coins) p.luck.coin.push(flip(m, p, spec.P));
    p.luck.coin.length = spec.P.coins;
  }
}

// ---- dice ------------------------------------------------------------------------------------

function rollDice(m, P) {
  const faces = [];
  for (let i = 0; i < P.dice; i++) {
    const n = m.rng.int(1, 6);
    faces.push(n === 1 && P.shaved ? 6 : n);
  }
  return faces;
}
// What a throw is: total, doubles, jackpot.
export function readDice(faces, P) {
  const total = faces.reduce((a, b) => a + b, 0);
  const count = faces.map((v) => faces.filter((w) => w === v).length);
  const alike = Math.max(...count);
  const sixes = faces.filter((v) => v === 6).length;
  return { total, doubles: alike >= 2, jackpot: sixes >= 2 || alike >= 3 || (!!P.natural && (total === 7 || total === 11)) };
}
const diceScore = (P) => (faces) => {
  const r = readDice(faces, P);
  return r.total + (r.doubles ? 5 : 0) + (r.jackpot ? 8 : 0);
};

export function castDice(m, c, free = false) {
  const { p, P } = c;
  c = { ...c, use: houseLimit() };
  const L = p.luck;
  const faces = c.echo && L.dice.length ? L.dice : lucky(p, () => rollDice(m, P), diceScore(P));
  const r = readDice(faces, P);
  let { total } = r;
  if (!c.echo) {
    if (P.rides && L.ride && m.time - L.ride.t < 4 && total >= L.ride.total) total += L.ride.total;
    if (P.ride && !P.rides) L.ride = { total, t: m.time };
    L.dice = faces;
    if (P.hot && r.total > 6) cut(p, 1, P.hot * (r.total - 6));
    if (P.hot && r.doubles) p.charges[1] = Math.min(maxCharges(p, 1), p.charges[1] + 1);
    if (P.natural && r.jackpot) {
      cut(p, 1, 4);
      gildNext(m, p, 3);
    }
  }
  const dmg = (P.dmg + P.pip * total) * (P.giant || 1);
  const splash = P.splash + P.pipR * Math.min(total, 18);
  const onEnd = [{ do: 'luck', what: 'dice', n: total, v: r.jackpot ? 2 : r.doubles ? 1 : 0 }];
  const onHit = r.doubles ? [{ do: 'luck', what: 'doubled' }] : [];
  if (r.doubles || r.jackpot) onEnd.push({ do: 'later', after: 0.35, then: [{ do: 'explode', r: splash, dmg: dmg * P.again }] });
  if (r.jackpot) {
    onEnd.push({ do: 'later', after: 0.7, then: [{ do: 'explode', r: splash, dmg: dmg * P.again, fx: 'jackpot' }] });
    onHit.push({ do: 'status', id: 'stun', dur: 0.7 });
  }
  if (P.rain) onEnd.push({ do: 'luck', what: 'rain', n: Math.min(total, 18), dmg: P.rain, r: 2.2 });
  if (P.pips) onHit.push({ do: 'mark', id: 'pips', n: total, max: 18, dur: P.pips });
  const set = { dmg, splash };
  if (P.parity) {
    set.knock = total % 2 ? 10 : -11;
    if (total % 2) onHit.push({ do: 'status', id: 'chill', dur: 2, power: 0.4 });
  }
  const spec = variant(c.spec, { set, onEnd, onHit });
  if (P.giant) {
    const g = groundTarget(m, c, P.range);
    const Z = { ...spec.P, zone: 'telegraph', r: splash, delay: 0.7, dur: 0 };
    spawnZone(m, { ...c, spec: { ...spec, P: Z }, P: Z }, Z, g.x, g.y, g.z);
  } else castProjectile(m, { ...c, spec, P: spec.P });
  if (P.insure && r.total <= P.insure && !free && !c.echo) {
    addBarrier(m, p, p.maxHp * 0.1, p);
    m.after(0.45, () => alive(p) && castDice(m, makeCtx(m, p, c.spec, c.mul, 0), true));
  }
}

// ---- coin ------------------------------------------------------------------------------------

function flip(m, p, P) {
  const one = () => (m.rng.chance(P.edge) ? 3 : m.rng.chance(0.5) ? 1 : 2);
  const a = one();
  return { a, b: p.mastery ? one() : a };
}
// Which side counts right now. With two flips to choose from: the edge, else tails when hurt, else heads.
export function coinSide(p, q) {
  if (q.a === q.b) return q.a;
  if (q.a === 3 || q.b === 3) return 3;
  return p.hp < p.maxHp * 0.5 ? 2 : 1;
}

export function castCoin(m, c) {
  const { p, P } = c;
  c = { ...c, use: houseLimit() };
  const L = p.luck;
  const sides = c.echo ? L.shot || [1] : L.coin.map((q) => coinSide(p, q));
  if (!c.echo) {
    for (let i = 1; i < P.toss; i++) for (let k = 0; k < P.coins; k++) sides.push(coinSide(p, flip(m, p, P)));
    L.shot = sides;
    L.coin = L.coin.map(() => flip(m, p, P));
  }
  const share = (P.coins > 1 ? 0.65 : 1) * (P.toss > 1 ? 0.32 : 1);
  sides.forEach((side, i) => {
    const go = (k) => shootCoin(m, k, side, share);
    if (!i) go(c);
    else m.after(i * 0.11, () => alive(p) && go({ ...makeCtx(m, p, c.spec, c.mul, c.depth), echo: c.echo, use: c.use }));
  });
}
function shootCoin(m, c, side, share) {
  const { p, P, spec } = c;
  const L = p.luck;
  if (!c.echo) {
    L.same = side === L.side ? Math.min(2, L.same + 1) : 0;
    L.side = side;
  }
  let mul = c.mul * (1 + P.streak * L.same);
  m.fx('coin', p.id, c.ox, c.oy, c.oz, c.ox + c.dx * 3, c.oy + c.dy * 3, c.oz + c.dz * 3, side);
  if (side !== 2) {
    if (!spec.heads) spec.heads = variant(spec, P.heads);
    const k = mul * share * (1 + P.stakes * (p.hp / p.maxHp));
    castHitscan(m, { ...c, spec: spec.heads, P: spec.heads.P, mul: k });
    if (P.pot && !c.echo) L.pot = Math.min(3, L.pot + share);
  }
  if (side !== 1) {
    // what tails gives back shrinks with the size of the coin, and grows with High Stakes
    const heal = share * (P.stakes ? 1 + (1 - p.hp / p.maxHp) : 1);
    const mods = { ...P.tails, onCatch: P.tails.onCatch.map((e) => (e.pct ? { ...e, pct: e.pct * heal } : e.frac ? { ...e, frac: e.frac * share } : e)) };
    if (P.pot && L.pot > 0) {
      mods.onEnd = [{ do: 'explode', r: 5, dmg: (P.pot * L.pot) / share, fx: 'jackpot' }];
      if (!c.echo) L.pot = 0;
    }
    const t = variant(spec, mods);
    castProjectile(m, { ...c, spec: t, P: t.P, mul: mul * share });
  }
}

// ---- sleight of hand -------------------------------------------------------------------------

export function castSleight(m, c) {
  const { p, P } = c;
  const u = P.swap ? aimed(m, c, P.swap) : null;
  if (u) swapWith(m, c, u);
  else castBlink(m, c);
  const L = p.luck;
  const pool = TRICKS.slice(0, P.more ? 6 : 4).filter((t) => t !== 'ready' || p.charges[1] < maxCharges(p, 1));
  if (P.all) return pool.forEach((t) => trick(m, c, t));
  const left = pool.filter((t) => t !== L.trick);
  for (let i = 0; i < P.tricks && left.length; i++) {
    const t = lucky(p, () => m.rng.pick(left), (q) => trickScore(p, q));
    left.splice(left.indexOf(t), 1);
    trick(m, c, t);
  }
}
// The better of two tricks: safety when hurt, else the secondary, else whatever strikes.
function trickScore(p, t) {
  const hurt = p.hp < p.maxHp * 0.5;
  return { smoke: hurt ? 4 : 1, barrier: hurt ? 5 : 2, speed: 1.5, ready: 4.5, doves: 3, mirror: 2.5 }[t];
}
export function trick(m, c, t) {
  const p = c.p;
  const k = c.P.strong || 1;
  p.luck.trick = t;
  m.fx('trick', p.id, p.x, p.y + 1, p.z, p.x, p.y + 1, p.z, TRICKS.indexOf(t) + 1);
  switch (t) {
    case 'smoke': return applyStatus(m, p, 'stealth', 1.8 * k, 0, p, 2);
    case 'barrier': return addBarrier(m, p, p.maxHp * 0.16 * k, p);
    case 'speed': return applyStatus(m, p, 'haste', 3.5 * k, 0.4, p, 2);
    case 'ready':
      p.charges[1] = Math.min(maxCharges(p, 1), p.charges[1] + 1);
      return;
    case 'doves':
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * 6.283;
        const pr = spawnProjectile(m, plain(c, p.x, p.y, p.z), { projectile: 'dove', speed: 20, range: 34, r: 0.45, homing: 8 }, p.x, p.y + 1.6, p.z, Math.sin(a), 0.6, Math.cos(a), 0.45 * k);
        pr.arm = 0.15;
      }
      return;
    default:
      p.ward = { until: m.time + 2.5 * k, r: 2, n: 0, reflect: 0.8 };
  }
}
// The enemy closest to his crosshair, within reach and in sight.
function aimed(m, c, reach) {
  const p = c.p;
  let best = null;
  let bs = 0.94;
  const buf = m.grab();
  m.query(p.x, p.z, reach + 1, buf);
  for (const u of buf) {
    if (u.isDeploy || u.boss || !isHostile(m, p, u) || m.hiddenFrom(u, p)) continue;
    const ex = u.x - c.ox;
    const ey = u.y + u.height * 0.5 - c.oy;
    const ez = u.z - c.oz;
    const d = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
    const dot = (ex * c.dx + ey * c.dy + ez * c.dz) / d;
    if (d <= reach && dot > bs && m.world.los(c.ox, c.oy, c.oz, u.x, u.y + u.height * 0.6, u.z)) {
      bs = dot;
      best = u;
    }
  }
  m.free(buf);
  return best;
}
function swapWith(m, c, u) {
  const p = c.p;
  const { P } = c;
  const at = { x: p.x, y: p.y, z: p.z };
  const to = { x: u.x, y: u.y, z: u.z };
  m.teleport(p, to.x, to.y + 0.05, to.z);
  if (u.isPlayer) {
    u.dash = null;
    m.teleport(u, at.x, at.y + 0.05, at.z);
  } else {
    u.x = at.x;
    u.y = at.y;
    u.z = at.z;
  }
  m.fx('blink', p.id, at.x, at.y, at.z, to.x, to.y, to.z, 1);
  hit(m, plain(c, u.x, u.y, u.z), u, P.swapDmg, u.x, u.y + 1, u.z, 0);
  applyStatus(m, u, 'stun', 0.8, 0, p, 2);
  runEffects(m, P.onEnd, c, null, p.x, p.y, p.z, null);
}

// ---- reels -----------------------------------------------------------------------------------

const PAY = [0, 1, 2.4, 5, 7];
const FIRST_STOP = 0.4;
const STOP_GAP = 0.25;

// Counts the symbols; a Star joins the symbol there is most of.
export function readReels(syms) {
  const n = [0, 0, 0, 0];
  let stars = 0;
  for (const s of syms) s === 4 ? stars++ : n[s]++;
  const top = n.indexOf(Math.max(...n));
  n[top] += stars;
  return { n, best: Math.max(...n) };
}
const reelScore = (syms) => {
  const { n } = readReels(syms);
  return n.reduce((a, k) => a + PAY[k], 0);
};
function spin(m, P) {
  const one = () => (m.rng.chance(P.star) ? 4 : m.rng.int(0, 3));
  const syms = Array.from({ length: P.reels }, one);
  if (P.loaded) {
    syms[1] = syms[0];
    if (m.rng.chance(2 / 3)) syms[2] = syms[0];
  }
  if (P.held) {
    // all different: the last reel once more. Two alike: the odd one up to twice, until it joins them.
    if (readReels(syms).best === 1) syms[syms.length - 1] = one();
    else {
      for (let i = 0; i < 2 && readReels(syms).best === 2; i++) {
        const pair = readReels(syms).n.indexOf(2);
        syms[syms.findLastIndex((s) => s !== pair && s !== 4)] = one();
      }
    }
  }
  return syms;
}

export function castReels(m, c) {
  const { p, P } = c;
  const L = p.luck;
  if (c.echo) return void m.after(FIRST_STOP + STOP_GAP * P.reels, () => alive(p) && payReels(m, { ...makeCtx(m, p, c.spec, c.mul, 1), use: houseLimit() }, L.lastReels));
  c = { ...c, use: houseLimit() };
  const syms = lucky(p, () => spin(m, P), reelScore);
  const boost = 1 + L.rolling;
  L.lastReels = syms;
  L.reels = syms.map(() => -1);
  syms.forEach((s, i) => {
    m.after(FIRST_STOP + STOP_GAP * i, () => {
      if (!alive(p)) return;
      if (L.lastReels === syms) L.reels[i] = s;
      m.fx('reel', p.id, p.x, p.y + 2.4, p.z, i, syms.length, 0, s);
      if (P.chip) {
        const u = m.nearestHostile(p, p.x, p.y + 1, p.z, 26, [], true, true);
        if (u) spawnProjectile(m, plain(c, p.x, p.y, p.z), { projectile: 'chip', speed: 32, range: 30, r: 0.35, homing: 9 }, p.x, p.y + 2, p.z, u.x - p.x, u.y - p.y, u.z - p.z, P.chip, u);
      }
      if (i < syms.length - 1) return;
      const jackpot = readReels(syms).best >= 3;
      if (P.drinks) drink(m, p, s === 4 ? topSymbol(syms) : s, P.drinks);
      if (P.rolling) L.rolling = jackpot ? (P.loaded ? L.rolling / 2 : 0) : Math.min(0.5, L.rolling + P.rolling);
      if (P.near && (P.loaded ? !jackpot : Math.max(...readReels(syms).n) === 1)) cut(p, 3, effectiveCd(p, 3) * P.near);
      if (jackpot) m.stats(p, 'jackpots', 1);
      const pay = (k) => payReels(m, { ...makeCtx(m, p, c.spec, c.mul * k, 0), use: c.use }, syms);
      pay(boost);
      if (P.twice) m.after(0.7, () => alive(p) && pay(boost * P.twice));
    });
  });
  if (P.bandit) bandit(m, c);
}

// The machine that stays behind and spins by itself.
function bandit(m, c) {
  const { p, P } = c;
  const def = { deploy: 'bandit', hp: 2.5, dur: 9, max: 1, count: 1, radius: 0.6, height: 2, speed: 0, taunt: false, attack: null, aura: null, trap: false, calls: 0, link: 0, onEnd: [] };
  if (!p.luck.bandit) p.luck.bandit = def; // one object, so that a second machine replaces the first
  const x = p.x + Math.sin(p.yaw) * 1.6;
  const z = p.z + Math.cos(p.yaw) * 1.6;
  const d = spawnDeploy(m, subCtx(c, plain(c).P, p.x, p.y, p.z), p.luck.bandit, x, m.world.groundAt(x, z, p.y + 1), z);
  for (let i = 1; i <= 3; i++) {
    m.after(2.5 * i, () => {
      if (d.dead || !alive(p)) return;
      const syms = spin(m, P);
      syms.forEach((s, k) => m.fx('reel', p.id, d.x, d.y + 2, d.z, k, syms.length, d.id, s));
      const u = m.nearestHostile(p, d.x, d.y + 1, d.z, 26, [], true, true);
      const from = { ...makeCtx(m, p, c.spec, c.mul * P.bandit, 1), use: i === 1 ? c.use : houseLimit(), ox: d.x, oy: d.y + 1.4, oz: d.z, from: d };
      if (u) payReels(m, { ...from, ax: u.x, ay: u.y + 1, az: u.z, ...dirTo(from, u) }, syms);
      d.animSeq++;
    });
  }
}
function dirTo(c, u) {
  const dx = u.x - c.ox;
  const dy = u.y + u.height * 0.5 - c.oy;
  const dz = u.z - c.oz;
  const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  return { dx: dx / l, dy: dy / l, dz: dz / l };
}

export function payReels(m, c, syms) {
  const { p, P } = c;
  if (!syms.length) return;
  const { n, best } = readReels(syms);
  const at = c.from || p;
  if (best >= 3) m.fx('jackpot', p.id, at.x, at.y + 1, at.z, at.x, at.y + 1, at.z, 12);
  for (let s = 0; s < 4; s++) if (n[s]) symbol(m, c, s, n[s], PAY[n[s]] * P.pay);
}
const topSymbol = (syms) => {
  const { n, best } = readReels(syms);
  return n.indexOf(best);
};
// Free Drinks: what the last reel shows is what he gets, for 4 s.
function drink(m, p, s, v) {
  if (s === 0) applyStatus(m, p, 'armor', 4, 0.3, p, 3);
  else if (s === 1) applyStatus(m, p, 'regen', 4, (p.maxHp * v) / 4 / p.dmg, p, 3);
  else if (s === 2) applyStatus(m, p, 'haste', 4, 0.3, p, 3);
  else applyStatus(m, p, 'swift', 4, 0.2, p, 3);
}
function symbol(m, c, s, n, k) {
  const { p, P, spec } = c;
  const at = c.from || p;
  const cast = (set, mods = {}) => {
    const v = variant(spec, { set, ...mods });
    castProjectile(m, { ...c, spec: v, P: v.P });
  };
  if (s === 0) cast({ dmg: k, projectile: 'grenade', speed: 38, gravity: 12, splash: 3.5 + n * 0.5, r: 0.4 }, P.paint ? { onHit: [{ do: 'status', id: 'burn', dur: 4, power: 0.25 }] } : {});
  else if (s === 1) {
    const h = plain(c, at.x, at.y, at.z);
    h.mul = c.mul;
    h.P = { ...h.P, critAdd: P.critAdd };
    const g = c.from ? { x: c.ax, y: c.ay - 1, z: c.az } : { ...groundTarget(m, c, P.range) };
    m.fx('heal', p.id, g.x, g.y, g.z, g.x, g.y, g.z, 8);
    burst(m, h, g.x, g.y, g.z, 8, k * 0.5);
    // health he has no room for is kept as barrier, so that Hearts are never worth nothing
    const heal = p.maxHp * (0.05 * k / P.pay) * c.mul;
    addBarrier(m, p, heal - healUnit(m, p, heal, p, 3), p);
    if (P.paint) cleanse(p);
  } else if (s === 2) {
    const u = m.nearestHostile(p, c.ax, c.ay, c.az, 9, [], false, true) || m.nearestHostile(p, at.x, at.y + 1, at.z, 30, [], true, true);
    if (!u) return;
    const v = variant(spec, { set: { dmg: k }, onHit: P.paint ? [{ do: 'status', id: 'stun', dur: 0.5 }] : [] });
    chainFrom(m, { ...c, spec: v, P: v.P }, u, c.ox, c.oy, c.oz, k, n + 1, 10, 0.85);
  } else {
    // (its own bonus is already running when the crowns land)
    cast({ dmg: k / (n * 2) / (1 + (0.1 * k) / P.pay), projectile: 'crown', count: n * 2, spread: 18 * n, homing: 9, speed: 34, r: 0.45 });
    applyStatus(m, p, 'power', 4, 0.1 * k / P.pay, p, 3);
    if (P.paint) gildNext(m, p, 2);
  }
}

// ---- hit or stand ----------------------------------------------------------------------------

const WAIT = 1.3;
const number = (m) => {
  const n = m.rng.int(1, 13);
  return n === 1 ? 11 : Math.min(10, n);
};

export function castStand(m, c) {
  const { p } = c;
  const L = p.luck;
  if (c.echo) {
    // repeats the blast: with the running hand, or right away if that is already over
    if (L.stand) L.stand.echo.push(c.mul);
    else if (L.lastStand) blast(m, { ...c, use: houseLimit() }, L.lastStand, 1);
    return;
  }
  L.stand = { total: 0, n: 0, aces: 0, done: false, soft: c.P.soft, limit: c.P.limit, until: 0, seen: 0, c: { ...c, use: houseLimit() }, echo: [] };
  hitMe(m, p, false);
  hitMe(m, p); // one press, one tug
}
// Draws one more card. Returns false if no hand is being played.
export function hitMe(m, p, tug = true) { // tug false: the first card of the press, which only strikes
  const s = p.luck && p.luck.stand;
  if (!s || s.done) return false;
  if (m.time < s.seen - 1e-6) return true; // a hasty second press must not draw before you could read the last card
  const { P } = s.c;
  const score = (v) => {
    const t = s.total + v;
    return t > s.limit && !(v === 11 && s.total + 1 <= s.limit) ? -v : Math.min(t, s.limit);
  };
  const v = lucky(p, () => number(m), score);
  s.total += v;
  s.n++;
  if (v === 11) s.aces++;
  // an ace counts 1 when 11 would be too many
  while (s.total > s.limit && s.aces > 0) {
    s.total -= 10;
    s.aces--;
  }
  if (s.total > s.limit && s.soft) {
    s.soft = false;
    s.total += 1 - v;
  }
  // At the limit, or beyond it, the hand is over: another press must neither spoil it nor keep it going.
  s.done = s.total >= s.limit || (P.charlie > 0 && s.n >= 5);
  s.until = m.time + (s.done ? 0.25 : WAIT);
  applyStatus(m, p, 'armor', s.until - m.time, 0.3, p, 3);
  if (s.n > 1) s.seen = m.time + 0.2;
  m.playAnim(p, 'Cast', 0.25);
  m.fx('count', p.id, p.x, p.y + 2.4, p.z, v, s.n, s.limit, s.total);
  if (P.cushion) addBarrier(m, p, p.maxHp * P.cushion * v, p);
  if (P.loud) {
    each(m, p, P.loud, (u) => {
      const d = Math.hypot(u.x - p.x, u.z - p.z) || 1;
      if (s.n <= 2) {
        if (tug) dragTo(m, u, p.x, p.z, 3); // one tug for the two cards of the press
      } else if (d > 2) pullTo(m, u, p.x + ((u.x - p.x) / d) * 1.8, p.z + ((u.z - p.z) / d) * 1.8, 11);
      applyStatus(m, u, 'chill', 1.5, v >= 10 ? 0.7 : 0.4, p, 3); // no root: it would shorten the stun of an exact 21
      hit(m, plain(s.c, p.x, p.y + 1, p.z), u, 0.35, u.x, u.y + 1, u.z, 0);
    });
  }
  if (P.shower) {
    const u = m.nearestHostile(p, p.x, p.y + 1, p.z, 26, [], true, true);
    if (u) spawnProjectile(m, plain(s.c, p.x, p.y, p.z), { projectile: 'card_heart', speed: 40, range: 30, r: 0.35, homing: 8 }, p.x, p.y + 1.6, p.z, u.x - p.x, u.y - p.y, u.z - p.z, P.shower * v, u);
  }
  return true;
}
export function tickStand(m, p) {
  const s = p.luck.stand;
  if (!s) return;
  if (!alive(p)) p.luck.stand = null;
  else if (m.time >= s.until - 1e-6) {
    const { P } = s.c;
    p.luck.stand = null;
    const hand = { total: s.total, n: s.n, limit: s.limit, bust: s.total > s.limit, top: s.total === s.limit || (P.charlie && s.n >= 5 && s.total <= s.limit) };
    p.luck.lastStand = hand;
    blast(m, s.c, hand, 1);
    s.echo.forEach((mul, i) => m.after(0.4 * (i + 1), () => alive(p) && blast(m, { ...s.c, mul, depth: 1, echo: true, use: houseLimit() }, hand, 1)));
  }
}

// Damage and radius for a finished hand.
export function standValue(P, hand) {
  if (hand.bust) return { dmg: P.sore || 1.8, r: P.r };
  const t = Math.min(hand.total, 20);
  let dmg = hand.top ? 6.5 : P.dmg + 0.18 * Math.pow(Math.max(0, t - 11), 1.31);
  if (P.limit > 21 && hand.total > 20) dmg = hand.top ? 8 : dmg * (1 + 0.05 * (hand.total - 20));
  if (P.charlie) dmg *= 1 + P.charlie * Math.max(0, hand.n - 2);
  return { dmg, r: P.r + 0.2 * Math.max(0, Math.min(hand.total, 21) - 11) };
}
// The cards themselves fly at whoever he aims at, unless the blast has struck them already.
const THROWN = 0.5;
const REACH = 34;
function throwHand(m, c, dmg, struck) {
  const p = c.p;
  const a = makeCtx(m, p, c.spec, c.mul, c.depth);
  const u = aimed(m, a, REACH);
  if (!u || struck.has(u.id)) return;
  const k = { ...plain(c, p.x, p.y, p.z), mul: c.mul };
  k.P = { ...k.P, critAdd: -9 };
  const d = dirTo(a, u);
  spawnProjectile(m, k, { projectile: 'card_crown', speed: 48, range: REACH + 6, r: 0.45, homing: 9 }, a.ox, a.oy, a.oz, d.dx, d.dy, d.dz, dmg, u).hits.push(...struck);
}
function blast(m, c, hand, k) {
  const { p, P } = c;
  const { dmg, r } = standValue(P, hand);
  const onHit = hand.top ? [{ do: 'status', id: 'stun', dur: 0.8 }] : [];
  const spec = variant(c.spec, { set: { dmg, r, range: r, knock: hand.bust && P.sore ? 13 : P.knock, tip: P.rimDmg }, onHit });
  const s = { ...c, spec, P: spec.P, mul: c.mul * k };
  if (hand.top) m.fx('jackpot', p.id, p.x, p.y + 1, p.z, p.x, p.y + 1, p.z, r);
  m.fx(hand.bust ? 'bust' : 'stand', p.id, p.x, p.y, p.z, hand.total, hand.n, hand.limit, r);
  const struck = new Set();
  burst(m, s, p.x, p.y, p.z, r, dmg, null, null, (u) => !!struck.add(u.id));
  if (P.open) {
    const a = makeCtx(m, p, spec, s.mul, c.depth); // for the aim only
    const g = { ...groundTarget(m, a, P.open) };
    m.fx('stand', p.id, g.x, g.y, g.z, hand.total, hand.n, hand.limit, r);
    burst(m, { ...s, ax: g.x, az: g.z }, g.x, g.y, g.z, r, dmg, null, null, (u) => !struck.has(u.id) && !!struck.add(u.id));
  }
  throwHand(m, s, dmg * THROWN, struck);
  if (c.echo) return;
  if (hand.bust) addBarrier(m, p, p.maxHp * 0.14 * (P.sore ? 2 : 1), p);
  else if (P.down && hand.total >= 17) p.empower.push({ e: P, slot: 0, mul: 1 + P.down, n: 4, until: m.time + 8, pierce: 0 });
  if (P.natural && !hand.bust) {
    if (hand.top) {
      p.charges[3] = Math.min(maxCharges(p, 3), p.charges[3] + 1);
      applyStatus(m, p, 'invuln', 1.5, 0, p, 3);
    } else if (hand.total >= 18) cut(p, 3, effectiveCd(p, 3) * 0.3);
  }
}

// ---- effects ---------------------------------------------------------------------------------

// The effect `luck`: { what, n, v, r, dmg }. What belongs to the deck is in deck.js.
export function luckEffect(m, e, c, x, y, z, tgt = null) {
  const p = c.p;
  if (!p.luck) return;
  switch (e.what) {
    case 'dice': // the total, shown where the dice burst; v = 1 doubles, 2 jackpot
      m.fx('dice', p.id, x, y, z, p.luck.dice[0] || 0, p.luck.dice[1] || 0, p.luck.dice[2] || 0, e.n);
      if (e.v === 2) m.fx('jackpot', p.id, x, y, z, x, y, z, 6);
      break;
    case 'rain':
      for (let i = 0; i < e.n; i++) {
        m.after(0.15 + i * 0.09, () => {
          // every other one looks for an enemy near the spot
          const u = i % 2 ? m.nearestHostile(p, x, y + 1, z, 7, [], false, true) : null;
          const a = m.rng.next() * 6.283;
          const o = u ? 0 : Math.sqrt(m.rng.next()) * 4.5;
          const px = (u ? u.x : x) + Math.sin(a) * o;
          const pz = (u ? u.z : z) + Math.cos(a) * o;
          const py = u ? u.y + 0.3 : m.world.groundAt(px, pz, y + 2) + 0.3;
          m.fx('dice_small', p.id, px, py, pz, px, py, pz, e.r);
          burst(m, plain(c, px, py, pz), px, py, pz, e.r, e.dmg);
        });
      }
      break;
    case 'doubled': if (c.depth === 0) m.stats(p, 'doublesHit', 1); break;
    default: deckEffect(m, e, c, tgt);
  }
}

// ---- small helpers ---------------------------------------------------------------------------

function each(m, p, r, fn) {
  const buf = m.grab();
  m.query(p.x, p.z, r, buf);
  for (const u of buf) if (isHostile(m, p, u) && Math.hypot(u.x - p.x, u.z - p.z) <= r) fn(u);
  m.free(buf);
}
