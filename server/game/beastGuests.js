// The Beastcaller's guests: the guards and mounts he recruits by upgrades, and all wild beasts. They are not always with him. When the
// ability they belong to is used they come out of the undergrowth, do their part (`aid`, `ride` and `run` in shared/data/beasts.js) and
// leave. While they are there they can be hurt and killed like any other; then their part is missing, and they rest for BEAST_RULES.back.
import { LIFE } from '../../shared/constants.js';
import { stepMove } from '../../shared/movement.js';
import { BEASTS } from '../../shared/data/index.js';
import { burst, compileEffects, makeCtx, subCtx } from './abilities.js';
import { CARRY, GO, GUARD, beastFell, biteCtx, leave, leaveZone, paramsOf, setFrenzy, spawn } from './beasts.js';
import { castShelter, helper, walk } from './beastKit.js';
import { M_STEALTH, addBarrier, applyStatus, cleanse, healUnit, hit, isHostile, knock } from './combat.js';
import { spawnDeploy } from './entities.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const upright = (u) => u.life === LIFE.ALIVE && !u.dropping;
const still = { mx: 0, mz: 0, speed: 0, canMove: false, jump: false, extraJumps: 0, jumpMul: 1 };

// Those of this ability that are rested, each with its place in the row.
export const guestsOf = (m, p, slot) => (p.pack ? p.pack.members.filter((q) => q.guest && q.slot === slot && q.back <= m.time) : []);

// It appears at (x, z), or as near to it as there is room; with a job it is busy.
export function call(m, p, q, x, z, order, job) {
  const at = { x, z };
  m.world.collideCircle(at, BEASTS[q.id].radius, p.y + 0.1, BEASTS[q.id].height);
  if (q.unit && !q.unit.dead) Object.assign(q.unit, { x: at.x, z: at.z, y: m.world.groundAt(at.x, at.z, p.y + 1) });
  const b = q.unit && !q.unit.dead ? q.unit : spawn(m, p, q, 0, [at.x, at.z]);
  b.order = order;
  b.job = job ? { t: 0, ...job } : null;
  b.prey = null;
  return b;
}

// Everybody hostile to him within r of a place.
function foes(m, p, at, r, fn) {
  const buf = m.grab();
  m.query(at.x, at.z, r + 1, buf);
  for (const u of buf) if (isHostile(m, p, u) && !u.isDeploy && u.life !== LIFE.DOWNED && far(u, at) < r + u.radius && Math.abs(u.y - at.y) < 4) fn(u);
  m.free(buf);
}

// ---- right mouse: they stand around whoever is guarded -------------------------------------------------

export function callGuards(m, c, u) {
  const { p, P } = c;
  const list = guestsOf(m, p, 1);
  list.forEach((q, i) => {
    const a = u.yaw + 1.2 + (i / list.length) * 5;
    call(m, p, q, u.x + Math.sin(a) * 1.9, u.z + Math.cos(a) * 1.9, GUARD, { step: aid, c, u, a: a - u.yaw, left: P.dur, tick: 0, pawT: 0.2, on: false, twin: !BEASTS[q.id].aid });
  });
}
function aid(m, b, j, dt) {
  const { u, c } = j;
  const { p } = c;
  const A = b.def.aid || {};
  if (!upright(u) || u.left || (j.left -= dt) <= 0) {
    if (A.wall && u.ward && u.ward.by === b) u.ward = null;
    if (A.cleanse && upright(u)) cleanse(u);
    u.aids = null; // (whoever is still there enters itself again)
    return leave(m, b);
  }
  const a = u.yaw + j.a;
  if (walk(m, b, u.x + Math.sin(a) * 1.9, u.z + Math.cos(a) * 1.9, 17, dt) > 9) Object.assign(b, { x: u.x + Math.sin(a), z: u.z + Math.cos(a), y: u.y });
  if (!u.aids) u.aids = [];
  if (!u.aids.includes(b)) u.aids.push(b);
  // Herd: a second Mossback. With a teammate to guard, it guards him.
  if (j.twin) {
    const w = u === p ? null : p;
    if (w && upright(w)) w.shelter = { b, share: c.P.share, until: m.time + 0.12 };
    return;
  }
  if (!j.on) {
    j.on = true;
    if (A.barrier) addBarrier(m, u, u.maxHp * A.barrier, p);
    if (A.heal) healUnit(m, u, u.maxHp * A.heal, p, 1);
    if (A.cleanse) cleanse(u);
    if (A.wall) u.ward = { until: m.time + j.left, r: A.wall, n: A.shots, reflect: 0, by: b };
    if (A.shove) {
      m.fx('slam', p.id, u.x, u.y, u.z, u.x, u.y, u.z, A.r);
      burst(m, biteCtx(b, paramsOf(SHOVE)), u.x, u.y, u.z, A.r, A.shove);
    }
    if (A.heal || A.mend) m.fx('heal', b.id, b.x, b.y + 0.8, b.z, u.x, u.y + 1, u.z, 1);
  }
  if ((j.tick -= dt) <= 1e-6) {
    j.tick += 0.5;
    if (A.mend) for (const q of m.teams[p.team].members) if (upright(q) && far(q, u) <= A.r) healUnit(m, q, q.maxHp * A.mend * 0.5, p, 1);
    if (A.weak || A.vuln || A.chill || A.reveal) foes(m, p, u, A.r, (q) => {
      if (A.weak) applyStatus(m, q, 'weak', 1.2, A.weak, p, 1);
      if (A.vuln) applyStatus(m, q, 'vuln', 1.2, A.vuln, p, 1);
      if (A.chill) applyStatus(m, q, 'chill', 0.8, A.chill, p, 1);
      if (A.reveal && q.isPlayer && q.sm & M_STEALTH) m.breakStealth(q);
    });
  }
  const { paw } = A;
  if (paw && (j.pawT -= dt) <= 0) {
    let q = null;
    foes(m, p, u, paw.reach, (v) => (!q || far(v, u) < far(q, u)) && m.world.los(b.x, b.y + 1, b.z, v.x, v.y + 1, v.z) && (q = v));
    if (!q) return void (j.pawT = 0.2);
    j.pawT = paw.every;
    b.yaw = Math.atan2(q.x - b.x, q.z - b.z);
    Object.assign(b, { anim: 4, animSeq: b.animSeq + 1, animT: 0.4 });
    hit(m, biteCtx(b, paramsOf(paw)), q, paw.dmg, q.x, q.y + 1, q.z, 1, b.x, b.z);
  }
}
const SHOVE = { knock: 11, knockUp: 4 };
// Somebody who is guarded was struck: a Plateback answers, at most three times a second.
export function struckNear(m, u, src) {
  for (const b of u.aids) {
    const { thorns } = b.def.aid || {};
    if (!thorns || b.dead || m.time - b.bitT < 0.33 || !isHostile(m, b, src) || far(src, u) > 45) continue;
    b.bitT = m.time;
    m.fx('chain', b.id, b.x, b.y + 0.6, b.z, src.x, src.y + 1, src.z, 0.15);
    const c = biteCtx(b);
    c.depth = 1; // (no items, and nobody answers an answer)
    m.after(0, () => src.dead || hit(m, c, src, thorns, src.x, src.y + 1, src.z, 0, b.x, b.z));
  }
}
// A killing blow against somebody with a White Unicorn at their side: she goes instead.
export function hindSaves(m, u) {
  const b = u.aids && u.aids.find((q) => !q.dead && q.def.aid?.saves);
  if (!b) return false;
  const { saves, rest } = b.def.aid;
  u.hp = u.maxHp * saves;
  applyStatus(m, u, 'invuln', 0.6, 0, u);
  m.fx('revive', u.id, u.x, u.y, u.z, u.x, u.y, u.z, 2);
  beastFell(m, b);
  b.member.back = m.time + rest;
  return true;
}
// Watchful: the guards come by themselves.
export function watch(m, p) {
  const spec = p.specs[1];
  if (!spec.P.watch || m.time < p.pack.watchT || !upright(p)) return;
  const u = [p, ...m.teams[p.team].members].find((q) => upright(q) && q.hp < q.maxHp * spec.P.watch && m.time - q.lastHurt < 2 && far(q, p) <= spec.P.range);
  const b = u && helper(p, 'guard');
  if (!b || b.order === GUARD) return;
  p.pack.watchT = m.time + 20;
  castShelter(m, { ...makeCtx(m, p, spec, 1, 0), whom: u });
}

// ---- Shift: they run beside the rider --------------------------------------------------------------------

// d: the way it goes, dur: how long it takes, len: how far. u rides, c is his.
export function rideOff(m, c, u, d, len, dur) {
  const { p } = c;
  const list = guestsOf(m, p, 2);
  let side = 1;
  for (const q of list) {
    const R = BEASTS[q.id].ride;
    if (c.P.bare && !(R && R.ram)) continue; // (on the hop of the Dust Hare only the Three-Horn Calf comes along again)
    if (q.id === 'long_elk' && !(q.unit && q.unit.job)) call(m, p, q, u.x + d.z * 1.4 * side, u.z - d.x * 1.4 * side, CARRY, { step: beside, u, side, left: dur + 0.35 }); // Caravan
    if (!R || R.nest || q.id === 'stone_worm') continue; // (those wait where he comes up)
    const x = u.x + d.z * 1.4 * side;
    const z = u.z - d.x * 1.4 * side;
    if (R.quills) {
      call(m, p, q, u.x, u.z, CARRY, { step: sit, left: 1 });
      leaveZone(m, c, R.quills, u.x, u.y, u.z);
    } else if (R.ram) call(m, p, q, u.x + d.x, u.z + d.z, CARRY, { step: ram, c, dx: d.x, dz: d.z, left: len + 3, hits: new Set() });
    else if (R.decoy) {
      const e = decoy(R.decoy);
      const twin = spawnDeploy(m, subCtx(c, e.P, u.x, u.y, u.z), e, u.x, u.y, u.z);
      twin.yaw = Math.atan2(d.x, d.z);
      call(m, p, q, x, z, CARRY, { step: pretend, twin, dx: d.x, dz: d.z });
    } else call(m, p, q, x, z, CARRY, { step: beside, u, side, left: dur + 0.35 });
    side = -side;
    if (R.veil) applyStatus(m, u, 'stealth', dur + R.veil, 0, p, 2);
  }
  if (c.P.slip && !c.P.bare) {
    setFrenzy(m, p, c.P.slip, 4 + dur);
    applyStatus(m, p, 'haste', 4 + dur, 0.15, p, 2);
  }
}
// The ride is over, or he comes up out of the ground. from: where it began.
export function rideDone(m, c, u) {
  const { p, P } = c;
  for (const q of guestsOf(m, p, 2)) {
    const R = BEASTS[q.id].ride;
    if (!R) continue;
    if (R.haste) {
      applyStatus(m, u, 'haste', R.hasteDur, R.haste, p, 2);
      applyStatus(m, u, 'armor', R.hasteDur, 0.2, p, 2);
    }
    if (R.nest) {
      call(m, p, q, u.x, u.z, CARRY, { step: sit, left: R.nest.dur });
      leaveZone(m, c, R.nest, u.x, u.y, u.z);
    }
    if (R.land) {
      if (!q.unit) call(m, p, q, u.x, u.z, CARRY, { step: sit, left: 0.7 });
      m.fx('slam', p.id, u.x, u.y, u.z, u.x, u.y, u.z, R.land.r);
      burst(m, { ...subCtx(c, paramsOf(R.land)), cast: {} }, u.x, u.y, u.z, R.land.r, R.land.dmg);
    }
    if (R.gallop) {
      applyStatus(m, u, 'haste', R.gallop.dur, R.gallop.haste, p, 2);
      call(m, p, q, u.x, u.z, CARRY, { step: gallop, c, u, left: R.gallop.dur, run: 9 });
    }
  }
  if (P.dig) digAlong(m, c, u);
}
const decoys = new Map();
function decoy(dur) {
  if (!decoys.has(dur)) decoys.set(dur, compileEffects([{ do: 'deploy', deploy: 'decoy', hp: 4, dur, height: 1.8, taunt: true }])[0]);
  return decoys.get(dur);
}
function sit(m, b, j, dt) {
  stepMove(b, still, dt, m.world);
  if ((j.left -= dt) <= 0) leave(m, b);
}
function beside(m, b, j, dt) {
  const { u } = j;
  const l = Math.hypot(u.vx, u.vz) || 1;
  Object.assign(b, { x: u.x + (u.vz / l) * 1.4 * j.side, z: u.z - (u.vx / l) * 1.4 * j.side, y: u.y, vx: u.vx, vz: u.vz, yaw: l > 1 ? Math.atan2(u.vx, u.vz) : b.yaw, grounded: !!u.grounded });
  if ((j.left -= dt) <= 0 || !upright(u)) leave(m, b);
}
function ram(m, b, j, dt) {
  const { c } = j;
  const R = b.def.ride.ram;
  const x0 = b.x;
  const z0 = b.z;
  walk(m, b, b.x + j.dx * 5, b.z + j.dz * 5, 24, dt);
  foes(m, c.p, b, b.radius + 1, (u) => {
    if (j.hits.has(u.id)) return;
    j.hits.add(u.id);
    // to the side on which it stands
    const s = (u.x - b.x) * j.dz - (u.z - b.z) * j.dx >= 0 ? 1 : -1;
    hit(m, { ...biteCtx(b, paramsOf(R)), cast: {} }, u, R.dmg, u.x, u.y + 1, u.z, 1, u.x - j.dz * s - j.dx * 0.5, u.z + j.dx * s - j.dz * 0.5);
  });
  j.left -= Math.hypot(b.x - x0, b.z - z0);
  if (j.left <= 0 || b.stuckT > 0.25 || (j.t += dt) > 2.5) leave(m, b);
}
function pretend(m, b, j, dt) {
  const d = j.twin;
  if (d.dead) return leave(m, b);
  const q = { x: d.x + j.dx * 7 * dt, z: d.z + j.dz * 7 * dt };
  m.world.collideCircle(q, 0.45, d.y + 0.4, 1.4);
  const y = m.world.groundAt(q.x, q.z, d.y + 1);
  if (Math.abs(y - d.y) < 1.2) Object.assign(d, { x: q.x, y, z: q.z });
  Object.assign(b, { x: d.x, y: d.y, z: d.z, yaw: d.yaw, vx: j.dx * 7, vz: j.dz * 7 });
}
function gallop(m, b, j, dt) {
  const { u, c } = j;
  Object.assign(b, { x: u.x, y: u.y, z: u.z, yaw: u.yaw, vx: u.vx, vz: u.vz, grounded: !!u.grounded });
  if ((j.left -= dt) <= 0 || !upright(u)) return leave(m, b);
  j.run += Math.hypot(u.x - (j.x ?? u.x), u.z - (j.z ?? u.z));
  Object.assign(j, { x: u.x, z: u.z });
  if (j.run < 2.6) return;
  j.run = 0;
  leaveZone(m, c, b.def.ride.gallop.trail, u.x, u.y, u.z);
}
// Digging Together: the attackers come up beside him, and each strikes whoever stands there.
function digAlong(m, c, u) {
  const { p, P } = c;
  const list = p.pack.members.filter((q) => q.unit && (q.unit.def.role === 'attack' || q.id === 'loam_digger'));
  list.forEach((q, i) => {
    const a = (i / list.length) * 6.283 + u.yaw;
    const at = { x: u.x + Math.sin(a) * 1.8, z: u.z + Math.cos(a) * 1.8 };
    m.world.collideCircle(at, q.unit.radius, u.y + 0.1, 1);
    Object.assign(q.unit, { x: at.x, z: at.z, y: m.world.groundAt(at.x, at.z, u.y + 1), vx: 0, vy: 0, vz: 0 });
    m.fx('land', q.unit.id, at.x, u.y, at.z, at.x, u.y, at.z, 1.5);
    burst(m, { ...biteCtx(q.unit), cast: {} }, at.x, u.y, at.z, 3, P.dig);
  });
  healUnit(m, p, p.maxHp * 0.03 * list.length, p, 2);
}

// ---- F: the wild ones ------------------------------------------------------------------------------------------

// In a den: they live there as long as it stands, and hunt around it.
export function denGuests(m, p, dt) {
  const { den } = p.pack;
  for (const q of p.pack.members) {
    const b = q.unit;
    if (b && b.home && (b.home.dead || b.home !== den)) leave(m, b);
  }
  if (!den) return;
  if (!den.woken) {
    den.woken = true;
    guestsOf(m, p, 3).forEach((q, i, all) => {
      const a = (i / all.length) * 6.283;
      const b = call(m, p, q, den.x + Math.sin(a) * 2, den.z + Math.cos(a) * 2, GO, null);
      Object.assign(b, { home: den, post: den, idleT: 0 });
      if (b.def.run.roar) roar(m, p, b);
    });
  }
  den.armor = p.pack.members.reduce((a, q) => (q.unit && q.unit.home === den && q.unit.def.armor) || a, 0);
  const d = far(den, p);
  if (den.P.pace && d > 4) {
    // Walking Den: it lies on the back of something that follows him
    const s = Math.min(d - 4, den.P.pace * dt) / d;
    const at = { x: den.x + (p.x - den.x) * s, z: den.z + (p.z - den.z) * s };
    m.world.collideCircle(at, den.radius, den.y + 0.4, 1);
    Object.assign(den, { yaw: Math.atan2(p.x - den.x, p.z - den.z), x: at.x, z: at.z, y: m.world.groundAt(at.x, at.z, Math.max(den.y, p.y) + 1) });
  }
}
export function roar(m, p, b) {
  const { power, dur } = (b.home && b.def.run.roar.den) || b.def.run.roar; // (weaker out of the den)
  applyStatus(m, p, 'power', dur, power, p, 3);
  setFrenzy(m, p, power, dur);
  m.fx('buff', b.id, b.x, b.y, b.z, b.x, b.y, b.z, 4);
}
// A push along the lane of a stampede.
export function shoveAlong(m, u, run, f) {
  if (f) knock(m, u, u.x - run.dx, u.z - run.dz, f.v, f.up);
}
