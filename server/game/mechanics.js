// Building blocks behind the ability vocabulary (documented at the top of abilities.js): marks, forced dragging,
// links between two units, shields against projectiles, stored damage, and the damage bonuses hit() asks for.
import { LIFE, clamp, DT } from '../../shared/constants.js';
import { startDash } from '../../shared/movement.js';
import { M_INVULN, M_ROOT, addBarrier, hasStatus, hit, hurt, isHostile } from './combat.js';
import { areaTick, burst, runEffects, subCtx, subParams } from './abilities.js';
import { cardHit } from './deck.js';
import { spawnProjectile } from './entities.js';

const BURN = 0; // index of 'burn' in STATUS_IDS (combat.js and this file import each other, so it cannot be looked up here)

// ---- marks: counters one player keeps on one enemy ---------------------------------------------

const markKey = (p, id) => `${p.id}:${id}`;
export function marksOn(m, p, u, id) {
  const q = u.marks && u.marks.get(markKey(p, id));
  return q && q.until >= m.time ? q.n : 0;
}
export function addMarks(m, p, u, id, n, max, dur) {
  if (!u.marks) u.marks = new Map();
  const have = Math.min(max, marksOn(m, p, u, id) + n);
  u.marks.set(markKey(p, id), { n: have, until: m.time + dur });
  return have;
}
export function takeMarks(m, p, u, id, n = 99) {
  const q = u.marks && u.marks.get(markKey(p, id));
  if (q && (q.n -= n) <= 0) u.marks.delete(markKey(p, id));
}

// ---- dragging ----------------------------------------------------------------------------------

// Really moves a unit to `stop` metres from (x, z), in 0.1 to 0.4 s, whatever it was doing. Heavy monsters come part of
// the way. `done(unit)` runs on arrival. Returns the seconds it takes.
export function dragTo(m, u, x, z, stop, done = null) {
  if (u.isDeploy || u.dead || u.sm & M_INVULN || (u.isPlayer && u.life !== LIFE.ALIVE)) return 0;
  const dx = x - u.x;
  const dz = z - u.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  const go = Math.max(0, d - stop) * Math.min(1, 1 / (u.mass || 1));
  let dur = 0.05;
  if (go > 0.3) {
    const ticks = clamp(Math.ceil(go / 45 / DT), 2, 8);
    dur = ticks * DT;
    // A dash ends with a short slide (35% of its speed, braked at 75 m/s2): count that in, so it stops on the spot.
    const a = 0.1225 / 150;
    const b = DT * (ticks - 0.65);
    const v = (Math.sqrt(b * b + 4 * a * go) - b) / (2 * a);
    shove(m, u, (dx / d) * v, (dz / d) * v, dur);
  }
  if (done) m.after(dur, () => alive(u) && done(u));
  return dur;
}
// Forced dash of somebody else; ends whatever movement ability they were in.
export function shove(m, u, vx, vz, dur) {
  if (u.isPlayer) {
    u.dash = null;
    m.forceDash(u, vx, 0, vz, dur, false);
  } else startDash(u, vx, 0, vz, dur, false);
}
const alive = (u) => !u.dead && (!u.isPlayer || u.life === LIFE.ALIVE);

// Metres a push moves somebody who stands still: 24 m/s2 of braking in the air, 75 on the ground (see movement.js).
export function pushLength(v, up) {
  const t = Math.max(up, Math.min(5, v * 0.4)) / 14; // seconds in the air
  const left = v - 24 * t;
  return left > 0 ? v * t - 12 * t * t + (left * left) / 150 : (v * v) / 48;
}

// Is something solid within `reach` metres of the unit in this direction?
export function wallNear(m, u, dx, dz, reach) {
  const l = Math.sqrt(dx * dx + dz * dz) || 1;
  return m.world.raycast(u.x, u.y + 1, u.z, dx / l, 0, dz / l, reach + u.radius, true) >= 0;
}

// ---- patches of the same kind burn an enemy once at a time ---------------------------------------

// key: object the overlapping areas have in common (an upgrade's zone, or one cast of a zone ability).
export function mayTick(m, key, stack, owner, u, tick) {
  // Kept per match: zones of items and monsters share one key between all matches of the server.
  const all = m.ledgers || (m.ledgers = new WeakMap());
  let led = all.get(key);
  if (!led) all.set(key, (led = new Map()));
  const k = owner.id * 67108864 + u.id;
  const q = led.get(k);
  if (q && m.time - q.t < tick - 0.01) return q.n < stack ? (q.n++, true) : false;
  if (led.size > 60) for (const [i, r] of led) if (m.time - r.t > 2) led.delete(i);
  led.set(k, { t: m.time, n: 1 });
  return true;
}

// ---- shields against projectiles -----------------------------------------------------------------

// Everything that can stop a projectile this tick; most ticks the list is empty and costs nothing.
const shields = [];
export function collectShields(m) {
  shields.length = 0;
  for (const p of m.players) if (p.ward && p.ward.until >= m.time && p.life === LIFE.ALIVE) shields.push({ p, team: p.team, r: p.ward.r, z: null });
  for (const q of m.zones) if (q.P.blocks && q.active && !q.dead) shields.push({ p: q.c.p, team: q.team, r: q.r, z: q });
  for (const d of m.deploys) if (d.P.cover && !d.dead) shields.push({ p: d.owner, team: d.team, r: d.P.cover, z: d, d });
  return shields.length > 0;
}
// True if the projectile, about to move from (pr.x, pr.z) to (x, z), ran into an enemy shield.
export function shielded(m, pr, x, y, z) {
  for (const s of shields) {
    if (s.team === pr.team) continue;
    const c = s.z || s.p;
    const r = s.r + pr.r * 0.5;
    const ex = x - c.x;
    const ez = z - c.z;
    if (ex * ex + ez * ez > r * r || y > c.y + (s.z ? 5 : 3.2) || y < c.y - 2) continue;
    if (s.z) {
      // only what comes in from outside is stopped
      const ox = pr.x - c.x;
      const oz = pr.z - c.z;
      if (ox * ox + oz * oz <= r * r * 0.9) continue;
      if (s.d) hit(m, pr.c, s.d, pr.dmg, x, y, z);
    } else {
      const w = s.p.ward;
      if (w.until < m.time) continue;
      if (w.n > 0 && --w.n === 0) w.until = -1;
      if (w.reflect > 0) throwBack(m, pr, s.p, w.reflect);
    }
    m.fx('block', s.p.id, x, y, z, x, y, z, 1);
    return true;
  }
  return false;
}
function throwBack(m, pr, p, mul) {
  const o = pr.c.p;
  const c = { p, spec: null, P: subParams({}), slot: -1, mul: 1, depth: 1, ox: p.x, oy: p.y + 1.3, oz: p.z, dx: 0, dy: 0, dz: 1, ax: o.x, ay: o.y, az: o.z, deploy: false };
  const coef = (pr.dmg * pr.c.mul * o.dmg * mul) / p.dmg;
  spawnProjectile(m, c, { projectile: pr.P.projectile, speed: Math.max(30, pr.speed), range: 60, r: pr.r }, p.x, p.y + 1.3, p.z, o.x - p.x, o.y + o.height * 0.5 - p.y - 1.3, o.z - p.z, coef);
}

// ---- links and strides: timed things that hang on a player, kept in p.auras -------------------------

// Runs one entry that is not a plain buff. Returns true when it is over.
export function updateAttached(m, p, a, dt) {
  a.left -= dt;
  const e = a.e;
  if (a.on) {
    const u = a.on;
    if (!alive(u) || a.left <= 0) return true;
    const o = a.at || p; // `stake`: nailed to a spot instead of to its owner
    const d = Math.hypot(u.x - o.x, u.z - o.z);
    if (d > 40 && !e.free) return true;
    if (e.len > 0 && d > e.len && m.time >= a.tugT) {
      a.tugT = m.time + 0.25;
      dragTo(m, u, o.x, o.z, e.len * 0.8);
    }
    const away = d > a.d + 0.02;
    a.d = d;
    if (away) a.away = true;
    a.tick -= dt;
    if (a.tick <= 1e-6) {
      a.tick += e.tick;
      const dps = e.dps + (a.away ? e.flee : 0);
      a.away = false;
      if (!e.free) m.fx('chain', p.id, o.x, o.y + (a.at ? 0.1 : 1), o.z, u.x, u.y + 1, u.z, 0.2);
      if (dps > 0) hurt(m, p, u, p.dmg * a.c.mul * dps * e.tick, { slot: a.c.slot, crit: false, dot: true, depth: a.c.depth, deploy: false, raw: false });
      if (alive(u) && e.onTick.length) runEffects(m, e.onTick, { ...a.c, cast: {} }, u, u.x, u.y, u.z, null);
    }
    return false;
  }
  if (p.travelled - a.from >= e.metres) {
    a.from = p.travelled;
    runEffects(m, e.onStep, { ...a.c, cast: {} }, null, p.x, p.y, p.z, null);
  }
  return a.left <= 0;
}

// ---- what a brace remembers ------------------------------------------------------------------------

const SOAK_FULL = 0.3; // damage worth this share of maximum health fills the store

// Called by hurt() for every direct or lasting damage a player survives.
export function auraHurt(m, u, src, dealt, dot) {
  for (let i = 0; i < u.auras.length; i++) {
    const a = u.auras[i];
    if (a.e) continue;
    a.soak += dealt;
    if (src && !dot && a.c.P.onHurt.length) runEffects(m, a.c.P.onHurt, a.c, src, u.x, u.y, u.z, { dealt });
  }
}
// Called by hurt() on a killing blow. True: a buff with `saves` ended instead and the player lives.
export function auraSave(m, u) {
  const a = u.auras.find((q) => !q.e && q.c.P.saves && q.left > 0);
  if (!a) return false;
  u.hp = 1;
  a.left = 0;
  endAura(m, u, a);
  u.auras.splice(u.auras.indexOf(a), 1);
  return true;
}
export function endAura(m, p, a) {
  const { endStep } = a.c.P;
  if (!endStep || !alive(p) || p.dash || p.sm & M_ROOT) return burstAura(m, p, a);
  // `endStep`: first a rush towards the aim point, stopping just short of it
  const ex = p.input.ax - p.x;
  const ez = p.input.az - p.z;
  const d = Math.hypot(ex, ez) || 1;
  const go = Math.min(endStep, d - 1.8);
  if (go < 0.5) return burstAura(m, p, a);
  m.forceDash(p, ((ex / d) * go) / 0.2, 0, ((ez / d) * go) / 0.2, 0.2, false);
  m.fx('dash', p.id, p.x, p.y, p.z, p.x + (ex / d) * go, p.y, p.z + (ez / d) * go, 1);
  m.after(0.25, () => alive(p) && burstAura(m, p, a));
}
function burstAura(m, p, a) {
  const P = a.c.P;
  const c = { ...a.c, held: Math.min(1, a.t / Math.max(0.1, P.dur)), soak: Math.min(1, a.soak / (p.maxHp * SOAK_FULL)) };
  if (P.endDmg > 0) {
    const dmg = P.endDmg * (1 + (P.endTop - 1) * c[P.endBy]);
    m.fx(P.endFx, p.id, p.x, p.y, p.z, p.x, p.y, p.z, P.endR);
    burst(m, subCtx(c, subParams({ knock: P.endKnock })), p.x, p.y, p.z, P.endR, dmg);
  }
  if (P.onEnd.length) runEffects(m, P.onEnd, c, null, p.x, p.y, p.z, null);
}
export function auraTick(m, p, a) {
  const P = a.c.P;
  const r = P.r + P.grow * Math.min(1, a.t / P.dur);
  if (P.onPulse.length) runEffects(m, P.onPulse, { ...a.c, aura: a, cast: {} }, null, p.x, p.y, p.z, null);
  if (P.r > 0) areaTick(m, a.c, p.x, p.y, p.z, r, P.pulse, P.dps, P.heal, 0, P.onTick, P.onAlly, null, 1, a);
}

// A guardian who gave their word takes part of the damage dealt to an ally. Returns what is left for the ally.
export function shareOath(m, u, src, amount) {
  const o = u.oath;
  if (o.until < m.time || !alive(o.by) || Math.hypot(o.by.x - u.x, o.by.z - u.z) > o.r) return amount;
  const part = amount * o.share;
  hurt(m, src, o.by, part, { slot: -1, crit: false, dot: true, depth: 2, deploy: false, raw: false });
  for (const a of o.by.auras) if (!a.e && a.c.slot === o.slot) a.soak += part;
  return amount - part;
}

// ---- hooks of hit() ----------------------------------------------------------------------------------

// Does this hit come from behind? Behind = in the rear third of the circle the enemy cannot see. `flip`: struck by a shadow
// that stands on the other side. An enemy with the mark `openback` has no front.
export function isBehind(m, c, u) {
  if (c.P.flip || (c.spec && c.spec.P.flip)) return true;
  if (marksOn(m, c.p, u, 'openback') > 0) return true;
  const o = c.from || c.p;
  const ex = o.x - u.x;
  const ez = o.z - u.z;
  const d = Math.sqrt(ex * ex + ez * ez);
  return d > 0.2 && (Math.sin(u.yaw || 0) * ex + Math.cos(u.yaw || 0) * ez) / d < -0.35;
}
// The spot right behind an enemy, or null if something solid is there.
export function behindSpot(m, u, gap) {
  const x = Math.sin(u.yaw || 0);
  const z = Math.cos(u.yaw || 0);
  for (const a of [0, 0.7, -0.7]) {
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const dx = -(x * ca + z * sa);
    const dz = -(z * ca - x * sa);
    const q = { x: u.x + dx * (gap + u.radius), z: u.z + dz * (gap + u.radius), y: 0 };
    q.y = m.world.groundAt(q.x, q.z, u.y + 1);
    if (Math.abs(q.y - u.y) < 2.5 && m.world.raycast(u.x, u.y + 1, u.z, dx, 0, dz, gap + u.radius + 0.4, true) < 0) return q;
  }
  return null;
}

// Damage multiplier from the conditional bonuses of an ability.
export function extraMul(m, c, u) {
  const P = c.P;
  const p = c.p;
  let k = 1;
  if (P.bonusLow) k *= 1 + P.bonusLow * (1 - Math.max(0, u.hp) / u.maxHp);
  if (P.bonusFresh && m.time - (u.lastHurt ?? -99) > 3) k *= 1 + P.bonusFresh;
  if (P.bonusAir && u.isPlayer && !u.grounded) k *= 1 + P.bonusAir;
  if (P.bonusBack && isBehind(m, c, u)) k *= 1 + P.bonusBack;
  if (P.bonusLone && !m.nearestHostile(p, u.x, u.y + 1, u.z, 9, [u], false, true)) k *= 1 + P.bonusLone;
  if (P.bonusCross && u.sm & (1 << BURN)) for (let s = 0; s < 4; s++) if (s !== c.slot && marksOn(m, p, u, `lit${s}`)) { k *= 1 + P.bonusCross; break; }
  if (P.tip && Math.hypot(u.x - p.x, u.z - p.z) - u.radius > P.range * 0.65) k *= 1 + P.tip;
  return k;
}
// After a direct hit: what a passing buff (`imbue`) adds to it.
export function afterHit(m, c, u, x, y, z, info) {
  const p = c.p;
  if (c.depth === 0) c.nHit = (c.nHit || 0) + 1;
  if (c.depth === 0 && !c.deploy && !u.isDeploy) p.lastFoe = u, p.lastFoeT = m.time;
  if (c.cast && c.cast.flat) flatHit(m, c, u);
  // healing beyond full health turns into barrier, up to a share of maximum health
  if (c.P.overheal && info.dealt > 0 && p.hp >= p.maxHp - 0.5 && p.barrier <= p.maxHp * c.P.overheal) {
    addBarrier(m, p, Math.min(info.dealt * c.P.lifesteal, p.maxHp * c.P.overheal - p.barrier), p);
    p.fedT = m.time; // barrier does not fade while it is being fed
  }
  if (p.deck) cardHit(m, c, u, x, y, z, info);
  if (!p.imbues || c.deploy || !c.spec || c.P !== c.spec.P) return;
  for (let i = p.imbues.length - 1; i >= 0; i--) {
    const q = p.imbues[i];
    if (q.until < m.time) p.imbues.splice(i, 1);
    else if (q.e.slot === c.slot) runEffects(m, q.e.onHit, c, u, x, y, z, info);
  }
}

// Extra damage an `empower` with `flat` put into this press: all of it goes to the first enemy struck.
export function flatHit(m, c, u) {
  const n = c.cast.flat;
  c.cast.flat = 0;
  hit(m, subCtx(c, subParams({})), u, n, u.x, u.y + 1, u.z, 0);
}

// Tears off a share of the target's barrier; `keep` of that goes to the attacker.
export function stripBarrier(m, p, u, frac, keep) {
  const n = (u.barrier || 0) * frac;
  if (!(n > 0)) return;
  u.barrier -= n;
  if (keep) addBarrier(m, p, n * keep, p);
}
// Steep rim of a zone: whoever is in the outer third slides back to the middle. Dashes and leaps get out.
// slid: when each enemy slid last.
// caught: called with everybody who slides
export function rimSlide(m, owner, x, z, r, every, slid, caught) {
  const buf = m.grab();
  m.query(x, z, r + 1, buf);
  for (const u of buf) {
    const d = Math.hypot(u.x - x, u.z - z);
    if (d < r * 0.62 || d > r + 0.5 || u.dash || u.dashT > 0 || !isHostile(m, owner, u) || m.time - (slid.get(u.id) ?? -99) < every) continue;
    slid.set(u.id, m.time);
    dragTo(m, u, x, z, 0.8);
    if (caught) caught(u);
  }
  m.free(buf);
}
export function burningNear(m, p, r) {
  const buf = m.grab();
  m.query(p.x, p.z, r, buf);
  let n = 0;
  for (const u of buf) if (u.sm & (1 << BURN) && isHostile(m, p, u) && hasStatus(u, 'burn')) n++;
  m.free(buf);
  return n;
}
