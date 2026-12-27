// The Beastcaller's abilities: what his beasts do when he presses a button. The beasts themselves (row, orders, biting, returning)
// are in beasts.js, the numbers in shared/data/characters/beastcaller.js, the parameters in the header of abilities.js.
//
// While a beast carries out an ability it has a `job`: job.step(m, b, job, dt) moves it instead of the usual brain, until it calls
// done(). A guard at work and a mount with a rider keep their job when he calls the pack back or sends the rest into a stampede.
import { LIFE } from '../../shared/constants.js';
import { stepMove } from '../../shared/movement.js';
import { BEASTS } from '../../shared/data/index.js';
import { castProjectile, groundTarget, moveDir, runEffects, startMove, subParams, variant } from './abilities.js';
import { call, callGuards, guestsOf, rideDone, rideOff, roar, shoveAlong } from './beastGuests.js';
import { CARRY, GO, GUARD, HEEL, RUN, clearOrder, hawkOnly, leave, leaveZone, paramsOf, pointedAt, spawn } from './beasts.js';
import { addBarrier, applyStatus, clearStatus, force, healUnit, hit, holdStill, hurt, isHostile, knock, M_ROOT, M_STUN } from './combat.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const upright = (u) => u.life === LIFE.ALIVE && !u.dropping;

// How far beside the line of aim somebody is, in units of what still counts as aimed at; 9 = behind him.
function aside(c, u) {
  const ex = u.x - c.ox;
  const ey = u.y + u.height * 0.5 - c.oy;
  const ez = u.z - c.oz;
  const t = ex * c.dx + ey * c.dy + ez * c.dz;
  return t <= 0 ? 9 : Math.sqrt(Math.max(0, ex * ex + ey * ey + ez * ez - t * t)) / (u.radius + 0.7 + t * 0.035);
}
// The teammate under the crosshair, or null: an enemy who is nearer to it, or in front of them, means that he is fighting.
export function mateAt(m, c, range) {
  const { p } = c;
  let best = null;
  let bs = 1;
  for (const u of m.teams[p.team].members) {
    if (u === p || !upright(u) || far(u, p) > range) continue;
    const off = aside(c, u);
    if (off >= bs || !m.world.los(c.ox, c.oy, c.oz, u.x, u.y + u.height * 0.7, u.z)) continue;
    bs = off;
    best = u;
  }
  const foe = best && pointedAt(m, p, c);
  return foe && (aside(c, foe) <= bs || far(foe, p) < far(best, p)) ? null : best;
}
// His beast of that role that is out (guests do not count): one without a job first, then the nearest.
export function helper(p, role) {
  let best = null;
  let bd = 1e9;
  for (const q of p.pack ? p.pack.members : []) {
    if (!q.unit || q.guest || q.unit.dead || BEASTS[q.id].role !== role) continue;
    const d = far(q.unit, p) + (q.unit.job ? 100 : 0);
    if (d < bd) (bd = d), (best = q.unit);
  }
  return best;
}
function give(m, b, order, job) {
  clearOrder(m, b, order);
  b.job = { t: 0, ...job };
}
function done(m, b, order = HEEL, post = null) {
  if (b.member.guest) return leave(m, b);
  clearOrder(m, b, order, post);
}

const inp = { mx: 0, mz: 0, speed: 0, canMove: true, jump: false, extraJumps: 0, jumpMul: 1 };
// One step straight to a place, over what is in the way if it can be jumped. Returns the distance that is left.
export function walk(m, b, x, z, speed, dt) {
  const ex = x - b.x;
  const ez = z - b.z;
  const d = Math.hypot(ex, ez);
  const x0 = b.x;
  const z0 = b.z;
  const go = d > 0.15 && !(b.sm & M_ROOT) && !m.locked;
  Object.assign(inp, { mx: go ? ex / d : 0, mz: go ? ez / d : 0, speed: go ? Math.min(speed, d / dt) : 0, canMove: go, jump: b.stuckT > 0.1 && b.grounded });
  stepMove(b, inp, dt, m.world);
  if (go && d > 1) b.yaw = Math.atan2(ex, ez);
  b.stuckT = go && d > 0.6 && Math.hypot(b.x - x0, b.z - z0) < speed * dt * 0.25 ? b.stuckT + dt : 0;
  return Math.hypot(x - b.x, z - b.z);
}
// It could not get there on foot: it is there all the same.
function appear(m, b, x, z, y) {
  const q = { x, z };
  m.world.collideCircle(q, b.radius, y + 0.1, b.height);
  Object.assign(b, { x: q.x, y: m.world.groundAt(q.x, q.z, y + 1), z: q.z, vx: 0, vy: 0, vz: 0, grounded: true, stuckT: 0 });
  m.fx('land', b.id, b.x, b.y, b.z, b.x, b.y, b.z, 1);
}

// ---- right mouse: Shelter and Lick Wounds ---------------------------------------------------------

export function castShelter(m, c) {
  const b = helper(c.p, 'guard');
  if (!b) return;
  const u = c.whom || mateAt(m, c, c.P.range) || c.p;
  give(m, b, GUARD, { step: shelter, c, u, left: c.P.dur, tick: 0.5, on: false });
  callGuards(m, c, u);
}
function shelter(m, b, j, dt) {
  const { u, c } = j;
  const { P } = c;
  if (!upright(u) || u.left) return done(m, b);
  // in front of whoever hurt them last, otherwise where they look
  const foe = u.lastHitBy && m.time - u.lastHitT < 3 && !u.lastHitBy.dead ? u.lastHitBy : null;
  const a = foe && far(foe, u) > 0.5 ? Math.atan2(foe.x - u.x, foe.z - u.z) : u.yaw;
  const x = u.x + Math.sin(a) * 1.5;
  const z = u.z + Math.cos(a) * 1.5;
  j.t += dt;
  if (b.sm & M_STUN) {
    // stunned: it protects nobody, and the time runs on
    walk(m, b, b.x, b.z, 0, dt);
    if (j.on) j.left -= dt;
    if (j.left <= 0 || j.t > P.dur + 3) done(m, b);
    return;
  }
  walk(m, b, x, z, j.on ? 15 : 28, dt);
  if (far(b, u) < 4) j.farT = 0;
  else if (!(b.sm & M_ROOT) && (j.farT = (j.farT || 0) + dt) > 1.2) appear(m, b, x, z, u.y), (j.farT = 0);
  if (far(b, u) > 4) return;
  if (far(b, u) < 2.5) b.yaw = a;
  if (!j.on) {
    j.on = true;
    u.licked = 0;
    if (P.share) m.fx('barrier', u.id, u.x, u.y, u.z, u.x, u.y, u.z, 1);
  }
  if (P.breaks && u.licked > P.nerve + (c.p.pack.members.some((q) => q.guest && q.id === 'stripe_skunk') ? 1 : 0)) {
    m.fx('interrupt', u.id, u.x, u.y + 1, u.z, u.x, u.y + 1, u.z, 1);
    if (P.rise) rise(m, c, u);
    return done(m, b);
  }
  // Herd: with nobody else to guard, both stand before the same one
  const twin = P.herd && u === c.p && c.p.pack.members.find((q) => q.guest && q.id === b.member.id && q.unit && q.unit.job && q.unit.job.u === u);
  u.shelter = { b, share: P.share + (twin ? P.herd : 0), twin: twin ? twin.unit : null, until: m.time + 0.12 };
  if (P.herd && m.time >= (j.shoveT || 0)) shoveOff(m, c, b, u, j);
  j.left -= dt;
  if ((j.tick -= dt) <= 1e-6) {
    j.tick += 0.5;
    const some = (u.maxHp * P.healPct + P.heal * c.p.dmg * c.mul) * (0.5 / P.dur);
    healUnit(m, u, some, c.p, c.slot);
    // Shared Blood: half of it is his as well, and his beasts'. Whole Litter: pups for everybody near.
    if (P.blood && u !== c.p) healUnit(m, c.p, some * P.blood, c.p, c.slot);
    if (P.litter) for (const q of m.teams[c.p.team].members) if (q !== u && upright(q) && far(q, u) < 8) healUnit(m, q, q.maxHp * P.healPct * P.litter * (0.5 / P.dur), c.p, c.slot);
    if (P.blood || P.litter) for (const q of m.beasts) if (q.owner === c.p && !q.dead) healUnit(m, q, q.maxHp * P.healPct * (P.blood || P.litter) * (0.5 / P.dur), null);
    m.fx('heal', b.id, b.x, b.y + 0.8, b.z, u.x, u.y + 1, u.z, 1);
    b.anim = 4;
    b.animSeq++;
    b.animT = 0.4;
  }
  if (j.left > 1e-6) return;
  if (P.rise) rise(m, c, u);
  done(m, b);
}
// Herd: whoever comes too near is shoved away.
function shoveOff(m, c, b, u, j) {
  const buf = m.grab();
  m.query(u.x, u.z, 3.5, buf);
  for (const q of buf) {
    if (!isHostile(m, c.p, q) || q.dead || far(q, u) > 3.5 || Math.abs(q.y - u.y) > 2.5) continue;
    knock(m, q, u.x, u.z, 9, 3);
    j.shoveT = m.time + 1.5;
  }
  m.free(buf);
  if (j.shoveT > m.time) m.fx('slam', b.id, u.x, u.y, u.z, u.x, u.y, u.z, 2);
}
// Back on Your Feet: when the licking ends, however it ends.
function rise(m, c, u) {
  applyStatus(m, u, 'power', 5, c.P.rise, c.p, c.slot);
  applyStatus(m, u, 'haste', 5, c.P.rise, c.p, c.slot);
  m.fx('buff', u.id, u.x, u.y, u.z, u.x, u.y, u.z, 1);
}
// Called for every blow against somebody a guard stands with. Returns what is left of it.
export function sheltered(m, u, src, amount, slot, dot) {
  if (!dot && amount > (u.barrier || 0) && m.time - u.lickT > 0.3) u.licked++, (u.lickT = m.time); // (one volley is one blow)
  const { b, share, twin, until } = u.shelter;
  if (b.dead || until < m.time) {
    u.shelter = null;
    return amount;
  }
  if (!share) return amount;
  const two = twin && !twin.dead;
  const o = { slot, crit: false, dot: true, depth: 9, deploy: false, raw: true };
  let took = 0;
  for (const q of two ? [b, twin] : [b]) took += Math.max(0, hurt(m, src, q, (amount * share) / (two ? 2 : 1), o, q.x, q.y + q.height * 0.6, q.z));
  m.stats(b.owner, 'sheltered', took);
  return amount * (1 - share);
}

// ---- Shift: Run With Me and Burrow -----------------------------------------------------------------

export function castRide(m, c) {
  // `bare`: the second hop, on the Dust Hare
  const hare = c.P.bare && guestsOf(m, c.p, 2).find((q) => q.id === 'dust_hare');
  const b = hare ? call(m, c.p, hare, c.p.x, c.p.z, CARRY, null) : helper(c.p, 'mount') || secondElk(m, c.p);
  if (!b) return;
  const u = (!c.P.bare && mateAt(m, c, c.P.range)) || c.p;
  const job = { step: fetchRider, c, u, dir: u === c.p ? moveDir(c, c.P.dir) : null };
  give(m, b, CARRY, job);
  if (far(b, u) < 5 && Math.abs(b.y - u.y) < 3) mount(m, b, b.job);
}
// Caravan: the first elk has fallen, the second carries him.
function secondElk(m, p) {
  const q = guestsOf(m, p, 2).find((e) => e.id === 'long_elk' && !e.unit);
  return q && call(m, p, q, p.x, p.z, CARRY, null);
}
function fetchRider(m, b, j, dt) {
  const { u } = j;
  j.t += dt;
  if (!upright(u) || u.left) return done(m, b);
  const d = walk(m, b, u.x, u.z, j.c.P.call, dt);
  if (d > 2 && j.t < 0.9) return;
  mount(m, b, j);
}
function mount(m, b, j) {
  const { u, c } = j;
  const { p, P } = c;
  if (u.dash) return done(m, b);
  let d = j.dir;
  let len = P.dist;
  if (!d) {
    // a teammate: the way they are running, or to him if they stand
    const vx = u.human ? u.rvx : u.vx;
    const vz = u.human ? u.rvz : u.vz;
    const runs = Math.hypot(vx, vz) > 1.5;
    const ex = runs ? vx : p.x - u.x;
    const ez = runs ? vz : p.z - u.z;
    if (!runs) len = Math.min(len, Math.max(1, far(p, u) - 1.6)); // not past him
    const l = Math.hypot(ex, ez) || 1;
    d = { x: ex / l, z: ez / l };
  }
  if (u.sm & M_ROOT) clearStatus(u, 'root');
  const dur = P.dur * Math.max(0.4, len / P.dist);
  const v = len / dur;
  const team = m.teams[p.team].members.filter((q) => q === u || (P.caravan && upright(q) && !q.dash && !q.left && far(q, u) < P.caravan));
  for (const q of team) {
    startMove(m, c, d.x * v, P.up || 14 * Math.min(1.1, dur), d.z * v, dur, false, true, q);
    m.playAnim(q, 'Dash', dur);
  }
  rideOff(m, c, u, d, len, dur);
  m.fx('leap', u.id, u.x, u.y, u.z, u.x + d.x * 3, u.y, u.z + d.z * 3, 1);
  Object.assign(j, { step: carry, t: 0, yaw: Math.atan2(d.x, d.z), x0: u.x, z0: u.z });
}
function carry(m, b, j, dt) {
  const { u } = j;
  j.t += dt;
  Object.assign(b, { x: u.x, y: u.y, z: u.z, vx: 0, vy: 0, vz: 0, yaw: j.yaw, grounded: !!u.grounded, stuckT: 0 });
  if (upright(u) && u.dash && u.dash.c === j.c && j.t < 4) return;
  m.stats(j.c.p, 'ridden', Math.hypot(u.x - j.x0, u.z - j.z0));
  if (upright(u) && !j.c.P.bare) rideDone(m, j.c, u);
  done(m, b);
}

export function castBurrow(m, c) {
  const { p, P } = c;
  const b = helper(p, 'mount');
  if (!b) return;
  const mate = mateAt(m, c, P.range);
  const u = mate || p;
  const spot = () => {
    const g = mate ? { x: p.x + Math.sin(p.yaw) * 1.6, z: p.z + Math.cos(p.yaw) * 1.6, y: p.y } : groundTarget(m, c, P.dist, false, null, true);
    const q = { x: g.x, z: g.z };
    m.world.collideCircle(q, 0.55, g.y + 0.1, 1.8);
    return { x: q.x, z: q.z, y: m.world.groundAt(q.x, q.z, g.y + 1) + 0.05 };
  };
  let at = spot();
  const gone = m.teams[p.team].members.filter((q) => q === u || (P.caravan && upright(q) && !q.left && far(q, u) < P.caravan));
  const ex = at.x - u.x;
  const ez = at.z - u.z;
  const way = Math.hypot(ex, ez);
  rideOff(m, c, u, way > 0.5 ? { x: ex / way, z: ez / way } : { x: Math.sin(u.yaw), z: Math.cos(u.yaw) }, way, P.under);
  for (const q of gone) {
    if (q.dash) q.dash = null;
    holdStill(m, q, P.under);
    applyStatus(m, q, 'invuln', P.under, 0, p, c.slot);
    q.buriedT = m.time + P.under;
    q.lock = Math.max(q.lock, P.under);
    if (q.channel) q.channel.left = 0;
  }
  m.fx('land', u.id, u.x, u.y, u.z, u.x, u.y, u.z, 1.5);
  m.fx('telegraph', p.id, at.x, at.y, at.z, at.x, at.y, at.z, 1.5); // the earth moves where they come up
  give(m, b, CARRY, { step: dig, u, left: P.under });
  b.anim = 5; // Attack2: digs with both paws
  b.animSeq++;
  b.animT = P.under;
  appear(m, b, at.x, at.z, at.y);
  m.after(P.under, () => {
    if (mate && upright(p)) at = spot(); // he may have moved
    gone.forEach((q, i) => {
      q.buriedT = 0;
      if (q.sm & M_ROOT) clearStatus(q, 'root');
      if (q.life !== LIFE.ALIVE) return;
      const w = { x: at.x + (i ? Math.sin(i * 2) * 1.5 : 0), z: at.z + (i ? Math.cos(i * 2) * 1.5 : 0) };
      if (i) m.world.collideCircle(w, 0.55, at.y + 0.1, 1.8);
      m.teleport(q, w.x, i ? m.world.groundAt(w.x, w.z, at.y + 1) + 0.05 : at.y, w.z);
      m.fx('land', q.id, q.x, q.y, q.z, q.x, q.y, q.z, 2);
    });
    if (u.life !== LIFE.ALIVE) return;
    rideDone(m, c, u);
    if (P.onEnd.length) runEffects(m, P.onEnd, c, null, u.x, u.y, u.z, null);
  });
}
function dig(m, b, j, dt) {
  if ((j.left -= dt) <= 0) done(m, b);
}

// ---- F: Stampede -------------------------------------------------------------------------------------

export function castStampede(m, c) {
  const { p, P } = c;
  if (!p.pack) return;
  // A repeated stampede (Echo Bell) while the herd still runs: it turns round once more at the end of its lane, with the weaker blows.
  const on = p.pack.members.map((q) => q.unit?.job).find((j) => j && j.step === stampede && !j.run.again && j.run.c.depth < c.depth);
  if (on) return void (on.run.again = c.mul / (on.run.c.mul || 1));
  // No One Stays Behind: whoever has fallen gets up for it
  if (P.rally) for (const q of p.pack.members) if (!q.guest && !q.unit) spawn(m, p, q, p.pack.members.indexOf(q)).hp *= 0.6;
  const l = Math.hypot(c.dx, c.dz) || 1;
  const run = { c, x: p.x, y: p.y, z: p.z, dx: c.dx / l, dz: c.dz / l, teeth: 0, wide: P.wide, mul: 1 };
  const wild = guestsOf(m, p, 3).map((q, i) => call(m, p, q, p.x - run.dx * 2 + run.dz * (i - 1) * 1.5, p.z - run.dz * 2 - run.dx * (i - 1) * 1.5, RUN, null));
  const units = p.pack.members.map((q) => q.unit).filter((b) => b && !b.dead && b.order !== GUARD && b.order !== CARRY);
  m.statMax(p, 'herd', units.length);
  run.wide += P.thunder * 5 * units.length;
  run.mul += P.thunder * units.length;
  const shell = wild.find((b) => b.def.run.shell);
  for (const b of wild) {
    if (b.def.run.barrier) addBarrier(m, p, p.maxHp * b.def.run.barrier, p);
    if (b.def.run.roar) roar(m, p, b);
  }
  units.forEach((b, i) => {
    const role = BEASTS[b.member.id].role;
    const side = units.length > 1 ? (i / (units.length - 1) - 0.5) * (run.wide - 2) : 0;
    // every further attacker adds less than the first
    const dmg = role === 'attack' ? P.dmg * P.more ** run.teeth++ : role === 'guard' ? P.guardDmg : role === 'wild' ? b.def.run.dmg : P.mountDmg;
    give(m, b, RUN, { step: stampede, run, role, side, dmg: dmg * run.mul, struck: new Set(), off: false, gather: P.gather + (b.def.run?.late || 0), mud: 0 });
    if (shell) applyStatus(m, b, 'armor', P.gather + P.len / P.run + 1.5, shell.def.run.shell, p);
  });
  // a caller with a hawk instead of a hound: it flies down the lane ahead of the pack, through everybody
  if (hawkOnly(p)) m.after(P.gather * 0.6, () => {
    if (p.life !== LIFE.ALIVE) return;
    const bird = variant(p.specs[0], { set: { dmg: P.birds, r: 1.6, pierce: 99, homing: 0, seek: '', dives: false, returns: false, range: P.len, speed: P.run * 1.3, proc: 0.5 } });
    castProjectile(m, { ...c, spec: c.spec, P: bird.P, ox: run.x, oy: run.y + 1.2, oz: run.z, dx: run.dx, dy: 0, dz: run.dz, ax: run.x + run.dx * 40, ay: run.y + 1.2, az: run.z + run.dz * 40 });
  });
  m.fx('telegraph_line', p.id, run.x, run.y, run.z, run.x + run.dx * P.len, run.y, run.z + run.dz * P.len, run.wide);
  m.fx('stampede', p.id, run.x, run.y, run.z, run.x, run.y, run.z, 1);
}
function stampede(m, b, j, dt) {
  const { run } = j;
  const { P } = run.c;
  const sx = run.x + run.dz * j.side;
  const sz = run.z - run.dx * j.side;
  j.t += dt;
  if (!j.back && j.t < j.gather) return void walk(m, b, sx, sz, 20, dt);
  if (!j.off) {
    j.off = true;
    if (Math.hypot(b.x - sx, b.z - sz) > 3) appear(m, b, sx, sz, run.y);
  }
  const was = (b.x - run.x) * run.dx + (b.z - run.z) * run.dz;
  const end = j.back ? 1.5 : P.len;
  const left = walk(m, b, sx + run.dx * end, sz + run.dz * end, P.run, dt);
  const now = (b.x - run.x) * run.dx + (b.z - run.z) * run.dz;
  trample(m, b, j, Math.min(was, now), Math.max(was, now));
  const mud = b.def.run?.trail;
  if (mud && (j.mud += Math.abs(now - was)) > 3) {
    j.mud = 0;
    leaveZone(m, run.c, mud, b.x, b.y, b.z);
  }
  if (left >= 0.6 && b.stuckT <= 0.5 && j.t <= j.gather + P.len / P.run + 0.8) return;
  if (P.turn && !j.back && !j.echo) Object.assign(j, { back: true, t: j.gather, dmg: j.dmg * P.turn, struck: new Set() }), (b.stuckT = 0);
  else if (run.again && !j.echo) Object.assign(j, { echo: true, back: !j.back, t: j.gather, dmg: (j.back ? j.dmg / P.turn : j.dmg) * run.again, struck: new Set() }), (b.stuckT = 0);
  else if (j.back) done(m, b);
  else done(m, b, GO, { x: b.x, y: b.y, z: b.z });
}
// Everybody in the lane whom this beast has just passed: once per beast.
function trample(m, b, j, was, now) {
  const { run } = j;
  const { c } = run;
  const { p, P } = c;
  const own = b.def.run;
  const buf = m.grab();
  m.query(b.x, b.z, run.wide + 2, buf);
  for (const u of buf) {
    if (j.struck.has(u.id) || !isHostile(m, p, u) || Math.abs(u.y - b.y) > 3) continue;
    const t = (u.x - run.x) * run.dx + (u.z - run.z) * run.dz;
    const off = (u.x - run.x) * run.dz - (u.z - run.z) * run.dx;
    if (t < Math.max(0, was - 1) - u.radius || t > now + 1 + u.radius || Math.abs(off) > run.wide / 2 + u.radius * 0.5) continue;
    if (!m.world.los(b.x, b.y + 1, b.z, u.x, u.y + u.height * 0.6, u.z)) continue;
    j.struck.add(u.id);
    const c2 = { ...c, from: b, deploy: b, ox: b.x, oy: b.y + 1, oz: b.z, P: { ...subParams({ onHit: own ? P.onHit.concat(paramsOf(own).onHit) : P.onHit, onKill: P.onKill }), execute: P.execute, proc: 0.5 } };
    hit(m, c2, u, j.dmg, u.x, u.y + 1, u.z, 1, b.x, b.z);
    if (u.dead) continue;
    if (own?.knock) (run.driven ||= new Set()).add(u.id), shoveAlong(m, u, run, { v: own.knock, up: 4 }); // (its push is its own, the guards leave that one alone)
    else if (j.role === 'guard' && P.aside && !run.driven?.has(u.id)) {
      // out of the lane, to the nearer side
      const s = off >= 0 ? 1 : -1;
      const f = force(m, c, u, false, P.aside, 3);
      if (f) knock(m, u, u.x - run.dz * s, u.z + run.dx * s, f.v, f.up);
    } else if (j.role === 'mount' && P.slow) applyStatus(m, u, 'chill', P.slowDur, P.slow, p, c.slot);
  }
  m.free(buf);
}
