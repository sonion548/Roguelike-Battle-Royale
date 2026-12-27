// The Beastcaller's abilities: what his beasts do when he presses a button. The beasts themselves (row, orders, biting, returning)
// are in beasts.js, the numbers in shared/data/characters/beastcaller.js, the parameters in the header of abilities.js.
//
// While a beast carries out an ability it has a `job`: job.step(m, b, job, dt) moves it instead of the usual brain, until it calls
// done(). A guard at work and a mount with a rider keep their job when he calls the pack back or sends the rest into a stampede.
import { LIFE } from '../../shared/constants.js';
import { stepMove } from '../../shared/movement.js';
import { BEASTS } from '../../shared/data/index.js';
import { castProjectile, groundTarget, moveDir, runEffects, startMove, subParams, variant } from './abilities.js';
import { CARRY, GO, GUARD, HEEL, RUN, clearOrder, hawkOnly, pointedAt } from './beasts.js';
import { applyStatus, clearStatus, force, healUnit, hit, holdStill, hurt, isHostile, knock, M_ROOT, M_STUN } from './combat.js';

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
// His beast of that role that is out: one without a job first, then the nearest.
function helper(p, role) {
  let best = null;
  let bd = 1e9;
  for (const q of p.pack ? p.pack.members : []) {
    if (!q.unit || q.unit.dead || BEASTS[q.id].role !== role) continue;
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
  clearOrder(m, b, order, post);
}

const inp = { mx: 0, mz: 0, speed: 0, canMove: true, jump: false, extraJumps: 0, jumpMul: 1 };
// One step straight to a place, over what is in the way if it can be jumped. Returns the distance that is left.
function walk(m, b, x, z, speed, dt) {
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
  const u = mateAt(m, c, c.P.range) || c.p;
  give(m, b, GUARD, { step: shelter, c, u, left: c.P.dur, tick: 0.5, on: false });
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
  if (P.breaks && u.licked) {
    m.fx('interrupt', u.id, u.x, u.y + 1, u.z, u.x, u.y + 1, u.z, 1);
    return done(m, b);
  }
  u.shelter = { b, share: P.share, until: m.time + 0.12 };
  j.left -= dt;
  if ((j.tick -= dt) <= 1e-6) {
    j.tick += 0.5;
    healUnit(m, u, (u.maxHp * P.healPct + P.heal * c.p.dmg * c.mul) * (0.5 / P.dur), c.p, c.slot);
    m.fx('heal', b.id, b.x, b.y + 0.8, b.z, u.x, u.y + 1, u.z, 1);
    b.anim = 4;
    b.animSeq++;
    b.animT = 0.4;
  }
  if (j.left <= 1e-6) done(m, b);
}
// Called for every blow against somebody a guard stands with. Returns what is left of it.
export function sheltered(m, u, src, amount, slot, dot) {
  if (!dot) u.licked = 1;
  const { b, share, until } = u.shelter;
  if (b.dead || until < m.time) {
    u.shelter = null;
    return amount;
  }
  if (!share) return amount;
  hurt(m, src, b, amount * share, { slot, crit: false, dot: true, depth: 9, deploy: false, raw: true }, b.x, b.y + b.height * 0.6, b.z);
  return amount * (1 - share);
}

// ---- Shift: Run With Me and Burrow -----------------------------------------------------------------

export function castRide(m, c) {
  const b = helper(c.p, 'mount');
  if (!b) return;
  const u = mateAt(m, c, c.P.range) || c.p;
  const job = { step: fetchRider, c, u, dir: u === c.p ? moveDir(c, c.P.dir) : null };
  give(m, b, CARRY, job);
  if (far(b, u) < 5 && Math.abs(b.y - u.y) < 3) mount(m, b, b.job);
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
  startMove(m, c, d.x * v, P.up || 14 * dur, d.z * v, dur, false, true, u);
  m.playAnim(u, 'Dash', dur);
  m.fx('leap', u.id, u.x, u.y, u.z, u.x + d.x * 3, u.y, u.z + d.z * 3, 1);
  Object.assign(j, { step: carry, t: 0, yaw: Math.atan2(d.x, d.z) });
}
function carry(m, b, j, dt) {
  const { u } = j;
  j.t += dt;
  Object.assign(b, { x: u.x, y: u.y, z: u.z, vx: 0, vy: 0, vz: 0, yaw: j.yaw, grounded: !!u.grounded, stuckT: 0 });
  if (!upright(u) || !u.dash || u.dash.c !== j.c || j.t > 4) done(m, b);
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
  if (u.dash) u.dash = null;
  holdStill(m, u, P.under);
  applyStatus(m, u, 'invuln', P.under, 0, p, c.slot);
  u.buriedT = m.time + P.under;
  u.lock = Math.max(u.lock, P.under);
  if (u.channel) u.channel.left = 0;
  m.fx('land', u.id, u.x, u.y, u.z, u.x, u.y, u.z, 1.5);
  m.fx('telegraph', p.id, at.x, at.y, at.z, at.x, at.y, at.z, 1.5); // the earth moves where they come up
  give(m, b, CARRY, { step: dig, u, left: P.under });
  appear(m, b, at.x, at.z, at.y);
  m.after(P.under, () => {
    u.buriedT = 0;
    if (u.sm & M_ROOT) clearStatus(u, 'root');
    if (u.life !== LIFE.ALIVE) return;
    if (mate && upright(p)) at = spot(); // he may have moved
    m.teleport(u, at.x, at.y, at.z);
    m.fx('land', u.id, u.x, u.y, u.z, u.x, u.y, u.z, 2);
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
  const units = p.pack.members.map((q) => q.unit).filter((b) => b && !b.dead && b.order !== GUARD && b.order !== CARRY);
  const l = Math.hypot(c.dx, c.dz) || 1;
  const run = { c, x: p.x, y: p.y, z: p.z, dx: c.dx / l, dz: c.dz / l, teeth: 0 };
  units.forEach((b, i) => {
    const role = BEASTS[b.member.id].role;
    const side = units.length > 1 ? (i / (units.length - 1) - 0.5) * (P.wide - 2) : 0;
    // every further attacker adds less than the first
    const dmg = role === 'attack' ? P.dmg * P.more ** run.teeth++ : role === 'guard' ? P.guardDmg : P.mountDmg;
    give(m, b, RUN, { step: stampede, run, role, side, dmg, struck: new Set(), off: false });
  });
  // a caller with a hawk instead of a hound: it flies down the lane ahead of the pack, through everybody
  if (hawkOnly(p)) m.after(P.gather * 0.6, () => {
    if (p.life !== LIFE.ALIVE) return;
    const bird = variant(p.specs[0], { set: { dmg: P.birds, r: 1.6, pierce: 99, homing: 0, seek: '', dives: false, returns: false, range: P.len, speed: P.run * 1.3, proc: 0.5 } });
    castProjectile(m, { ...c, spec: c.spec, P: bird.P, ox: run.x, oy: run.y + 1.2, oz: run.z, dx: run.dx, dy: 0, dz: run.dz, ax: run.x + run.dx * 40, ay: run.y + 1.2, az: run.z + run.dz * 40 });
  });
  m.fx('telegraph_line', p.id, run.x, run.y, run.z, run.x + run.dx * P.len, run.y, run.z + run.dz * P.len, P.wide);
}
function stampede(m, b, j, dt) {
  const { run } = j;
  const { P } = run.c;
  const sx = run.x + run.dz * j.side;
  const sz = run.z - run.dx * j.side;
  j.t += dt;
  if (j.t < P.gather) return void walk(m, b, sx, sz, 20, dt);
  if (!j.off) {
    j.off = true;
    if (Math.hypot(b.x - sx, b.z - sz) > 3) appear(m, b, sx, sz, run.y);
  }
  const was = (b.x - run.x) * run.dx + (b.z - run.z) * run.dz;
  const left = walk(m, b, sx + run.dx * P.len, sz + run.dz * P.len, P.run, dt);
  const now = (b.x - run.x) * run.dx + (b.z - run.z) * run.dz;
  trample(m, b, j, was, now);
  if (left < 0.6 || b.stuckT > 0.5 || j.t > P.gather + P.len / P.run + 0.8) done(m, b, GO, { x: b.x, y: b.y, z: b.z });
}
// Everybody in the lane whom this beast has just passed: once per beast.
function trample(m, b, j, was, now) {
  const { run } = j;
  const { c } = run;
  const { p, P } = c;
  const buf = m.grab();
  m.query(b.x, b.z, P.wide + 2, buf);
  for (const u of buf) {
    if (j.struck.has(u.id) || !isHostile(m, p, u) || Math.abs(u.y - b.y) > 3) continue;
    const t = (u.x - run.x) * run.dx + (u.z - run.z) * run.dz;
    const off = (u.x - run.x) * run.dz - (u.z - run.z) * run.dx;
    if (t < Math.max(0, was - 1) - u.radius || t > now + 1 + u.radius || Math.abs(off) > P.wide / 2 + u.radius * 0.5) continue;
    if (!m.world.los(b.x, b.y + 1, b.z, u.x, u.y + u.height * 0.6, u.z)) continue;
    j.struck.add(u.id);
    const c2 = { ...c, from: b, deploy: b, ox: b.x, oy: b.y + 1, oz: b.z, P: { ...subParams({ onHit: P.onHit, onKill: P.onKill }), proc: 0.5 } };
    hit(m, c2, u, j.dmg, u.x, u.y + 1, u.z, 1, b.x, b.z);
    if (u.dead) continue;
    if (j.role === 'guard' && P.aside) {
      // out of the lane, to the nearer side
      const s = off >= 0 ? 1 : -1;
      const f = force(m, c, u, false, P.aside, 3);
      if (f) knock(m, u, u.x - run.dz * s, u.z + run.dx * s, f.v, f.up);
    } else if (j.role === 'mount' && P.slow) applyStatus(m, u, 'chill', P.slowDur, P.slow, p, c.slot);
  }
  m.free(buf);
}
