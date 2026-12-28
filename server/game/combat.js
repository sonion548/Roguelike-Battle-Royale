// Damage, healing, barrier, status effects and forced movement. Every source of damage goes through hit() or hurt().
import { ROYALE } from '../../shared/data/royale.js';
import { FLAG } from '../../shared/protocol.js';
import { LIFE } from '../../shared/constants.js';
import { addImpulse } from '../../shared/movement.js';
import { runEffects } from './abilities.js';
import { beastFell, beastHurt } from './beasts.js';
import { sheltered } from './beastKit.js';
import { hindSaves, struckNear } from './beastGuests.js';
import { PIT_ROOM } from '../../shared/worldgen.js';
import { runCalmHooks, runHooks } from './items.js';
import { disturb } from './interact.js';
import { afterHit, auraHurt, auraSave, extraMul, isBehind, shareOath } from './mechanics.js';
import { cheatDeath } from './deck.js';

// Order matters: the first HOSTILE_COUNT are negative, the rest friendly.
export const STATUS_IDS = ['burn', 'poison', 'bleed', 'chill', 'stun', 'root', 'vuln', 'weak', 'haste', 'power', 'swift', 'armor', 'regen', 'stealth', 'invuln'];
const HOSTILE_COUNT = 8;
const S = {};
STATUS_IDS.forEach((id, i) => (S[id] = i));
const DEFAULT_POWER = [0.4, 0.25, 0.25, 0.3, 0, 0, 0.2, 0.25, 0.3, 0.25, 0.3, 0.25, 0.5, 0, 0];
const MAX_STACKS = [1, 5, 8, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
const FLAGS = [FLAG.BURN, FLAG.POISON, FLAG.BLEED, FLAG.CHILL, FLAG.STUN, FLAG.ROOT, FLAG.VULN, FLAG.WEAK, FLAG.HASTE, FLAG.POWER, FLAG.SWIFT, 0, 0, FLAG.STEALTH, FLAG.INVULN];

export const M_STUN = 1 << S.stun;
export const M_ROOT = (1 << S.root) | (1 << S.stun);
export const M_STEALTH = 1 << S.stealth;
export const M_INVULN = 1 << S.invuln;
const M_DOT = (1 << S.burn) | (1 << S.poison) | (1 << S.bleed);
const M_HOSTILE = (1 << HOSTILE_COUNT) - 1;
export const DOT_TICK = 0.5;

export function initStatuses(u) {
  // t seconds left, p power, n stacks, tk time to the next damage tick, add: bonuses from boost(), see there
  u.st = STATUS_IDS.map(() => ({ t: 0, p: 0, raw: 0, n: 0, tk: 0, src: null, slot: -1, add: null }));
  u.sm = 0;
}
export function clearStatuses(u) {
  for (const s of u.st) {
    s.t = 0;
    s.n = 0;
    s.src = null;
    s.add = null;
  }
  u.sm = 0;
}
export function clearStatus(u, id) {
  const i = S[id];
  u.st[i].t = 0;
  u.st[i].n = 0;
  u.st[i].add = null;
  u.sm &= ~(1 << i);
}
// Keeps somebody in place for his own good (underground): neither shortened nor counted like a root from an enemy.
export function holdStill(m, u, dur) {
  const s = u.st[S.root];
  u.sm |= 1 << S.root;
  s.t = Math.max(s.t, dur);
  s.n = 1;
  if (!u.isPlayer) return;
  u.rootAt = m.time;
  u.rootId = m.sendMove(u, 'root', 0, 0, 0, dur, false);
}
export function cleanse(u) {
  for (let i = 0; i < HOSTILE_COUNT; i++) if (u.sm & (1 << i)) clearStatus(u, STATUS_IDS[i]);
}
export function hasStatus(u, id) {
  return !!(u.sm & (1 << S[id]));
}
// Also true for something that had the status when it died, so on-kill conditions work.
export function hadStatus(u, id) {
  return hasStatus(u, id) || (u.isPlayer && u.life !== LIFE.ALIVE && !!(u.lastSm & (1 << S[id])));
}
export function statusPower(u, id) {
  const i = S[id];
  if (!(u.sm & (1 << i))) return 0;
  const s = u.st[i];
  let p = s.n ? s.p : 0;
  if (s.add) for (const k in s.add) p += s.add[k].p;
  return p;
}
// A timed bonus to a friendly status (haste, power, swift) under its own key. Bonuses with different keys add up, with
// each other and with the status itself; the same key again only starts its clock afresh.
export function boost(m, u, id, key, dur, power) {
  if (u.life !== LIFE.ALIVE || !(dur > 0)) return;
  const s = u.st[S[id]];
  if (!(u.sm & (1 << S[id]))) {
    s.t = s.p = s.raw = s.n = 0;
    s.add = null;
    u.sm |= 1 << S[id];
  }
  if (!s.add) s.add = {};
  s.add[key] = { t: dur, p: power };
}
export function stacksLeft(u, id) {
  const i = S[id];
  return u.sm & (1 << i) ? u.st[i].t * u.st[i].n : 0;
}
export function statusFlags(u) {
  let f = 0;
  let m = u.sm;
  for (let i = 0; m; i++, m >>= 1) if (m & 1) f |= FLAGS[i];
  return f;
}
export function speedMul(u) {
  if (!u.sm) return 1;
  let k = 1 + statusPower(u, 'haste');
  k *= 1 - Math.min(0.75, statusPower(u, 'chill'));
  return k;
}

// Tournament: brings a place back to the pit in which u fights. True if it was outside.
export function keepInPit(u, q) {
  if (!u.fight) return false;
  const { pit } = u.fight;
  const d = Math.hypot(q.x - pit.x, q.z - pit.z);
  if (d <= PIT_ROOM) return false;
  q.x = pit.x + ((q.x - pit.x) / d) * PIT_ROOM;
  q.z = pit.z + ((q.z - pit.z) / d) * PIT_ROOM;
  return true;
}
// Tournament: whoever fights in another pit is out of reach, also for shots, areas and machines.
const fightOf = (u) => u.fight || (u.owner && u.owner.fight) || null;
export function apart(a, u) {
  const f = fightOf(a);
  const g = fightOf(u);
  return !!f && !!g && f !== g;
}
export function isHostile(m, a, u) {
  if (u.team === a.team || apart(a, u)) return false;
  if (u.isPlayer) return u.life === LIFE.ALIVE ? !u.dropping : u.life === LIFE.DOWNED && !a.isMonster;
  return !u.dead;
}

export function applyStatus(m, u, id, dur, power, src, slot = -1, mul = 1) {
  if (u.isDeploy || u.dead || !(dur > 0) || (u.isPlayer && u.life !== LIFE.ALIVE)) return;
  const i = S[id];
  const hostile = i < HOSTILE_COUNT;
  if (hostile && (u.sm & M_INVULN || u.dropping || u.team === src.team)) return;
  if (id === 'stun' || id === 'root') {
    if (u.cc !== undefined) dur *= u.cc;
    if (u.isPlayer) {
      // Repeated crowd control inside 5 seconds gets shorter each time, so nobody is locked down forever.
      if (m.time - u.ccTime > 5) u.ccCount = 0;
      dur = Math.min(dur, 2.5) * Math.pow(0.5, u.ccCount++);
      u.ccTime = m.time;
      if (dur < 0.1) return;
      u.rootAt = m.time;
      u.rootId = m.sendMove(u, 'root', 0, 0, 0, dur, false);
    }
    if (src.isPlayer) m.stats(src, 'stuns', 1);
  } else if (id === 'chill' && src.isPlayer) {
    if (!(u.sm & (1 << i))) m.stats(src, 'slows', 1);
    if (slot === 2) {
      // how many different enemies one use of the utility has slowed
      if (src.slowed.at !== src.castAt[2]) src.slowed = { at: src.castAt[2], ids: new Set() };
      src.slowed.ids.add(u.id);
      m.statMax(src, 'utilitySlows', src.slowed.ids.size);
    }
  }
  if (power < 0) power = DEFAULT_POWER[i];
  const raw = power;
  if ((1 << i) & M_DOT || id === 'regen') power *= src.dmg * (hostile ? mul : 1);
  const s = u.st[i];
  if (!(u.sm & (1 << i)) || !s.n) {
    if (!(u.sm & (1 << i))) s.add = null;
    if (i === S.burn && src.isPlayer) {
      let n = 1;
      for (const v of m.monsters) if (v !== u && !v.dead && v.sm & 1 && v.st[S.burn].src === src) n++;
      for (const v of m.players) if (v !== u && v.sm & 1 && v.st[S.burn].src === src) n++;
      m.statMax(src, 'burning', n);
    }
    s.t = 0;
    s.p = 0;
    s.raw = 0;
    s.n = 0;
    s.leech = s.toll = 0;
    s.tk = DOT_TICK;
  }
  u.sm |= 1 << i;
  // A weaker dose on top of stronger ones counts as what it is, not as another strong one.
  const mixed = s.n > 0 && s.n < MAX_STACKS[i] ? (s.p * s.n + power) / (s.n + 1) : 0;
  if (mixed && power < s.p) s.p = mixed;
  if (power >= s.p) {
    s.p = power;
    s.raw = raw;
    s.src = src;
    s.slot = slot;
  }
  s.t = Math.max(s.t, dur);
  s.n = Math.min(MAX_STACKS[i], s.n + 1);
  if (i === S.stealth) m.fx('stealth', u.id, u.x, u.y, u.z, u.x, u.y, u.z, 1);
}

// Counts statuses down and applies damage / healing over time.
export function tickStatuses(m, u, dt) {
  for (let i = 0; i < u.st.length; i++) {
    if (!(u.sm & (1 << i))) continue;
    const s = u.st[i];
    let extra = false;
    if (s.add) {
      for (const k in s.add) {
        if ((s.add[k].t -= dt) <= 1e-6) delete s.add[k];
        else extra = true;
      }
      if (!extra) s.add = null;
      if (extra && !s.n) continue; // only bonuses, no status underneath
    }
    s.t -= dt;
    if ((1 << i) & M_DOT || i === S.regen) {
      s.tk -= dt;
      if (s.tk <= 1e-6) {
        s.tk += DOT_TICK;
        if (i === S.regen) healUnit(m, u, s.p * DOT_TICK, s.src);
        else {
          dotOpts.slot = s.slot;
          const { src, leech } = s;
          const got = hurt(m, src, u, s.p * s.n * DOT_TICK, dotOpts);
          if (leech && got > 0) healUnit(m, src, got * leech, src);
          if (u.dead || u.life === LIFE.DEAD) return;
        }
      }
    }
    if (s.t <= 1e-6) {
      if (!extra) u.sm &= ~(1 << i);
      s.n = 0;
      s.src = null;
      if (i === S.stealth && u.isPlayer) {
        u.stealthEnd = m.time;
        u.ambushUntil = m.time + 1;
      }
    }
  }
}
// An enemy whose poison has a `toll` uses an ability (monsters: attacks), and it costs it.
export function payToll(m, u) {
  for (const i of [S.burn, S.poison, S.bleed]) {
    const s = u.st[i];
    if (!(u.sm & (1 << i)) || !s.toll || !s.src) continue;
    m.fx('poison_burst', s.src.id, u.x, u.y + 1, u.z, u.x, u.y + 1, u.z, 1);
    hurt(m, s.src, u, s.src.dmg * s.toll, { ...dotOpts, slot: s.slot });
  }
}
const dotOpts = { slot: -1, crit: false, dot: true, depth: 1, deploy: false, raw: false };

// One ability hit: multipliers, crit, damage, knockback, on-hit effects and item hooks.
//   c     cast context (see makeCtx)   coef  damage coefficient (0 = effects only)
//   proc  scales item chances          sx/sz where a knockback pushes away from (default: the attacker)
//   tick  true for zones and auras: no on-hit effects, no knockback
export function hit(m, c, u, coef, x, y, z, proc = 1, sx, sz, tick = false) {
  const P = c.P;
  const p = c.p;
  if (u.dead || u.life === LIFE.DEAD || u.falling || u.sm & M_INVULN || u.dropping || m.frozen || (u.fight && u.fight.winner >= 0)) return 0; // a decided pit is safe
  const fresh = m.time - (u.lastHurt ?? -99) > 3; // nobody has hurt it for a while (condition `fresh`)
  let crit = false;
  let dealt = 0;
  if (coef > 0) {
    let k = c.mul;
    if (P.execute && u.hp < u.maxHp * 0.35) k *= 1 + P.execute;
    if (P.bonusFull && u.hp > u.maxHp * 0.9) k *= 1 + P.bonusFull;
    if (P.bonusSelfLow) k *= 1 + P.bonusSelfLow * (1 - p.hp / p.maxHp);
    if (P.bonusFar || P.bonusClose) {
      const d = Math.hypot(u.x - p.x, u.z - p.z);
      k *= 1 + P.bonusFar * Math.min(1, d / 40) + (d < (P.closeR || 5) ? P.bonusClose : 0);
    }
    if (u.sm & M_HOSTILE) for (const id in P.bonus) if (hasStatus(u, id)) k *= 1 + P.bonus[id];
    if (p.isPlayer) k *= extraMul(m, c, u);
    if (P.bonusCore && sx !== undefined && Math.hypot(u.x - sx, u.z - sz) < 2.5) k *= 1 + P.bonusCore;
    if (P.ramp && p.isPlayer) {
      let r = p.ramp.get(u.id);
      if (!r) {
        if (p.ramp.size > 24) p.ramp.clear();
        p.ramp.set(u.id, (r = { n: 0, t: -9 }));
      }
      if (m.time - r.t < P.rampDur) r.n = Math.min(P.rampMax, r.n + (tick ? 0 : 1));
      else r.n = 0;
      r.t = m.time;
      k *= 1 + P.ramp * r.n;
    }
    if (p.isPlayer) {
      if (!tick && m.rng.chance(p.stats.crit + P.critAdd)) {
        crit = true;
        k *= p.stats.critDmg + P.critMul;
      }
      // Out of hiding: the whole attack counts, but only on the first enemy it strikes.
      const amb = c.cast && c.cast.amb;
      if (p.ambush && !tick && m.time <= p.ambushUntil && !(c.cast && c.cast.born <= p.hideT)) { // (not the attack that hid it)
        k *= 1 + p.ambush;
        if (c.cast) c.cast.amb = { id: u.id, v: p.ambush, t: m.time };
        p.ambush = 0;
      } else if (amb && amb.id === u.id && c.depth === 0 && !tick && m.time - amb.t < 0.5) k *= 1 + amb.v;
      const mods = p.hooks.mod;
      for (let i = 0; i < mods.length; i++) k *= mods[i].fn(m, p, u, mods[i].n);
    }
    opts.slot = c.slot;
    opts.crit = crit;
    opts.depth = c.depth;
    opts.deploy = c.deploy;
    opts.use = c.use || null;
    dealt = hurt(m, p, u, p.dmg * coef * k * outgoing(p), opts, x, y, z);
    if (dealt < 0) return 0; // blocked
  }
  if (!tick) {
    // (whoever a leap carries along stays with it)
    if ((P.knock || P.knockUp) && c.carried !== u.id) {
      const f = force(m, c, u, P.knock < 0, Math.abs(P.knock), P.knockUp);
      if (f && P.knock < 0) pullTo(m, u, sx === undefined ? p.x : sx, sz === undefined ? p.z : sz, f.v, f.up);
      else if (f) knock(m, u, sx === undefined ? p.x : sx, sz === undefined ? p.z : sz, f.v, f.up);
    }
    if (P.onHit.length) runEffects(m, P.onHit, c, u, x, y, z, { crit, fresh });
    if (p.isPlayer) afterHit(m, c, u, x, y, z, { crit, dealt, fresh });
    if (crit && P.onCrit.length) runEffects(m, P.onCrit, c, u, x, y, z, { crit, fresh });
  }
  if (coef > 0 && p.isPlayer) {
    if (crit) m.stats(p, 'crits', 1);
    if (!tick && dealt > 0 && c.slot >= 0 && c.depth === 0) styleStats(m, c, u);
    const ls = p.stats.lifesteal + P.lifesteal;
    if (ls > 0 && dealt > 0) {
      const got = healUnit(m, p, dealt * ls, p);
      if (got < dealt * ls && p.hp >= p.maxHp - 0.01) runHooks(m, p, 'overheal', { tgt: null, dealt: dealt * ls - got, slot: -1 });
    }
    if (c.depth === 0 && P.proc * proc > 0) {
      const e = { c, tgt: u, crit, dealt, x, y, z, proc: P.proc * proc, slot: c.slot };
      runHooks(m, p, 'hit', e);
      if (crit) runHooks(m, p, 'crit', e);
    }
  }
  return dealt;
}
// One press pushes an enemy once and pulls it once, however many explosions, waves or hits it consists of: a second push
// within 2 s only adds what it is stronger by. Returns what is left of { v, up }, or null.
export function force(m, c, u, pull, v, up) {
  if (!c.cast) return { v, up };
  const all = c.cast.moved || (c.cast.moved = new Map());
  const key = u.id * 2 + (pull ? 1 : 0);
  const q = all.get(key);
  if (!q || m.time - q.t > 2) {
    all.set(key, { v, up, t: m.time });
    return { v, up };
  }
  const f = { v: Math.max(0, v - q.v), up: Math.max(0, up - q.up) };
  if (!f.v && !f.up) return null;
  q.v = Math.max(q.v, v);
  q.up = Math.max(q.up, up);
  return f;
}
const opts = { slot: -1, crit: false, dot: false, depth: 0, deploy: false, raw: false, use: null };

// The house limit: whatever shares one `use` (a card with everything it sets off, one throw, spin or hand) takes at most
// this share of a player's maximum health, barrier included. A context without `use` has no limit.
export const HOUSE_LIMIT = 0.75;
export const houseLimit = () => new Map(); // target id -> damage taken so far

// Style statistics of a direct hit with an ability.
function styleStats(m, c, u) {
  const p = c.p;
  if (m.time - p.castAt[2] <= 2 && p.dashCounted !== p.castAt[2]) {
    p.dashCounted = p.castAt[2];
    m.stats(p, 'dashHits', 1);
  }
  if (u.isPlayer && isBehind(m, c, u)) m.stats(p, 'backHits', 1);
}
// n enemies were struck by one blow of an ability; items (slot -1) do not count.
export function countMulti(m, c, n) {
  if (!n || c.slot < 0) return;
  m.statMax(c.p, 'multiHit', n);
  if (c.slot === 3) m.statMax(c.p, 'multiSpecial', n);
}

function outgoing(p) {
  if (!p.sm) return 1;
  return (1 + statusPower(p, 'power')) * (1 - Math.min(0.8, statusPower(p, 'weak')));
}

// Applies an amount of damage. src may be null (storm). Returns damage dealt, or -1 if it was blocked.
// What hurt a person in this fight, by attacker and ability, so that they can be told when they fall (see Match.tellFallen).
function noteHurt(m, u, src, slot, dealt) {
  if (m.time - u.lastHurt > 12) u.hurtBy.clear();
  if (!src || !src.isPlayer || src === u) return;
  const key = src.id * 8 + (slot >= 0 && slot < 4 ? slot : 4);
  u.hurtBy.set(key, (u.hurtBy.get(key) || 0) + dealt);
}

export function hurt(m, src, u, amount, o, x = u.x, y = u.y + 1, z = u.z) {
  if (u.dead || u.life === LIFE.DEAD || u.falling || m.frozen || (u.fight && u.fight.winner >= 0) || !(amount > 0)) return 0; // (a decided pit is safe from burns as well)
  if (src && apart(src, u)) return 0;
  const { crit, dot, slot, raw, depth, deploy, use } = o; // `o` is reused by nested calls, so copy it first
  if (m.fullRoyale && src && src.isPlayer && u.isPlayer && src !== u) amount *= ROYALE.all * (ROYALE.characters[src.charId] ?? 1) * (ROYALE.abilities[src.loadout[slot]] ?? 1);
  if (!raw) {
    if (u.sm & M_INVULN || u.dropping) return 0;
    amount *= 1 + statusPower(u, 'vuln');
    const armor = Math.min(0.7, (u.armor || 0) + statusPower(u, 'armor'));
    amount *= 1 - armor;
    if (u.isMonster && src) amount *= u.guard(m, deploy && deploy.isBeast ? deploy : src) * (src.isPlayer ? src.hunt : 1); // a beast is where its bite is
    if (u.oath && src && !dot) amount = shareOath(m, u, src, amount);
    if (u.shelter && src) amount = sheltered(m, u, src, amount, slot, dot);
    if (u.aids && src && !dot) struckNear(m, u, src);
    if (u.isPlayer && u.life === LIFE.ALIVE && !dot) {
      const g = u.hooks.guard;
      for (let i = 0; i < g.length; i++) {
        amount = g[i].fn(m, u, src, amount, g[i].n);
        if (amount <= 0) return -1;
      }
    }
  }
  if (use && u.isPlayer) {
    const had = use.get(u.id) || 0;
    amount = Math.min(amount, u.maxHp * HOUSE_LIMIT - had);
    if (amount <= 1e-6) return 0;
    use.set(u.id, had + amount);
  }
  const before = u.hp;
  let left = amount;
  if (u.barrier > 0) {
    const b = Math.min(u.barrier, left);
    u.barrier -= b;
    left -= b;
  }
  u.hp -= left;
  const dealt = Math.min(amount, amount - left + before);
  if (u.human) noteHurt(m, u, src, (deploy && !deploy.isBeast) || slot === undefined ? -1 : slot, dealt);
  u.lastHurt = m.time;
  if (u.isPlayer) {
    m.stats(u, 'damageTaken', dealt);
    if (src && !dot) {
      if (Math.hypot(src.x - u.x, src.z - u.z) <= 8) m.stats(u, 'closeTaken', dealt);
      disturb(m, u); // sets back a revive or a chest being opened
    }
  }
  if (src && src.isPlayer && src !== u) {
    if (u.isPlayer) {
      src.damage += dealt;
      u.hitters.set(src.id, m.time);
      u.lastHitBy = src;
      u.lastHitSlot = deploy && !deploy.isBeast ? 4 : slot;
      u.lastHitT = m.time;
    } else if (!u.isBeast) m.stats(src, 'monsterDamage', dealt);
    if (u.dmgBy) {
      // big monsters remember who did the work
      let q = u.dmgBy.get(src.id);
      if (!q) u.dmgBy.set(src.id, (q = { all: 0, blast: 0 }));
      q.all += dealt;
      if (!deploy && (slot === 1 || slot === 2)) q.blast += dealt;
    }
    if (dot) m.stats(src, 'dotDamage', dealt);
    src.lastFight = m.time;
  }
  if (u.isPlayer) u.lastFight = m.time;
  m.hitEvent(src, u, dealt, crit ? 'crit' : dot ? 'dot' : '', x, y, z);
  if (u.isMonster && src) u.alert(m, deploy && deploy.isBeast && !deploy.dead ? deploy : src);
  if (u.pack || u.isBeast) beastHurt(m, u, src);
  if (u.hp <= 0) {
    if (u.isMonster) m.killMonster(u, src, slot, depth, deploy);
    else if (u.isDeploy) m.destroyDeploy(u, src);
    else if (u.isBeast) beastFell(m, u, src);
    else if (u.life === LIFE.ALIVE && (auraSave(m, u) || hindSaves(m, u) || cheatDeath(m, u))) return dealt; // a buff with `saves` ended instead, or the Ace of Hearts
    else if (m.settling) {
      // Everyone who falls in the same tick falls together, after all of them have acted: see Match.settleFalls
      u.falling = { src, slot, depth, deploy, over: u.hp / u.maxHp };
      m.fallen.push(u);
    } else m.fatal(u, src, slot, depth, deploy);
  } else if (u.isPlayer && src) {
    // What strikes back is never struck back at: neither while a reaction runs, nor by damage an item dealt (it may come
    // a tick later). Two players with such items would otherwise answer each other forever.
    if (!m.reacting && (dot || slot >= 0 || !depth || !src.isPlayer)) {
      m.reacting = true;
      try {
        if (u.auras.length) auraHurt(m, u, src, dealt, dot);
        runHooks(m, u, 'hurt', { tgt: src, dealt, dot, slot });
      } finally {
        m.reacting = false;
      }
    } else runCalmHooks(m, u, { tgt: src, dealt, dot, slot });
    const half = u.maxHp * 0.5;
    if (src.isPlayer && src !== u && u.life === LIFE.ALIVE && before > half && u.hp <= half && !u.falling && m.time - u.brokenAt > 10) {
      u.brokenAt = m.time;
      runHooks(m, src, 'break', { tgt: u, x: u.x, y: u.y, z: u.z, slot, depth });
    }
  }
  return dealt;
}

// slot: the ability that heals, -1 for items and life steal.
export function healUnit(m, u, amount, src, slot = -1) {
  if (!(amount > 0) || u.dead || u.falling || (u.isPlayer && u.life !== LIFE.ALIVE)) return 0;
  if (hasStatus(u, 'poison')) amount *= 0.5;
  if (u.isPlayer) amount *= u.stats.healGain;
  const h = Math.min(amount, u.maxHp - u.hp);
  if (h <= 0) return 0;
  u.hp += h;
  if (src && src.isPlayer) {
    m.stats(src, 'healing', h);
    if (src !== u) m.stats(src, 'healingAllies', h);
    if (slot >= 2) m.stats(src, 'springHealing', h);
    if (h >= 1) m.healEvent(src, u, h);
  }
  if (u.isPlayer && h >= 2) runHooks(m, u, 'heal', { tgt: null, dealt: h, slot: -1 });
  return h;
}

export function addBarrier(m, u, amount, src) {
  if (!(amount > 0) || (u.isPlayer && u.life !== LIFE.ALIVE)) return;
  if (u.isPlayer) amount *= u.stats.barrierGain;
  const before = u.barrier;
  u.barrier = Math.min(u.maxHp * 0.75, u.barrier + amount);
  if (src && src.isPlayer) m.stats(src, 'barrier', u.barrier - before);
  if (u.barrier - before > u.maxHp * 0.05) m.fx('barrier', u.id, u.x, u.y, u.z, u.x, u.y, u.z, 1);
}

// Finishes an enemy below that share of its health; never the Warlord. True if it did.
export function cullUnit(m, src, u, below, slot, depth) {
  if (u.dead || u.boss || u.isDeploy || (u.isPlayer && u.life !== LIFE.ALIVE) || u.falling || u.sm & M_INVULN || u.hp <= 0) return false;
  if (u.hp > u.maxHp * below) return false;
  m.fx('cull', src.id, u.x, u.y, u.z, u.x, u.y, u.z, 1.5);
  hurt(m, src, u, u.hp + u.barrier + 1, { slot, crit: true, dot: false, depth: depth + 1, deploy: false, raw: true });
  return true;
}

// Pushes a unit away from (x, z). Pushes always lift a little, otherwise ground friction eats them.
export function knock(m, u, x, z, v, up = 0) {
  if (u.isDeploy || u.dead || u.sm & M_INVULN || (!v && !up)) return;
  let dx = u.x - x;
  let dz = u.z - z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.05) {
    dx = 1;
    dz = 0;
  } else {
    dx /= d;
    dz /= d;
  }
  const k = 1 / (u.mass || 1);
  push(m, u, dx * v * k, Math.max(up, Math.min(5, v * 0.4)) * Math.min(1, k), dz * v * k);
}

// Drags a unit towards (x, z) without throwing it past the point.
export function pullTo(m, u, x, z, v, up = 0) {
  if (u.isDeploy || u.dead || u.sm & M_INVULN) return;
  const dx = x - u.x;
  const dz = z - u.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.8) return;
  const k = Math.min(v / (u.mass || 1), 4 + d * 5) / d;
  push(m, u, dx * k, Math.max(up, 2.5), dz * k);
}

function push(m, u, x, y, z) {
  if (u.isPlayer) m.impulse(u, x, y, z);
  else addImpulse(u, x, y, z);
}

