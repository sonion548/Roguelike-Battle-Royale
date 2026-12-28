// Player state, validation of what clients claim about their own movement, and per-tick movement.
import { GRAVITY, JUMP_SPEED, LIFE, PLAYER_HEIGHT, PLAYER_RADIUS, SPRINT_DELAY, SPRINT_MUL, SWIM_DEPTH, WATER_LEVEL, clamp } from '../../shared/constants.js';
import { addImpulse, makeMoveState, stepMove } from '../../shared/movement.js';
import { CHARACTERS, ABILITIES, CHAR_IDS, COMING_IDS, MATCH_STATS, sanitizeLoadout } from '../../shared/data/index.js';
import { rebuildSpecs } from './abilities.js';
import { initStatuses, speedMul, M_ROOT } from './combat.js';
import { newPack } from './beasts.js';
import { newDeck } from './deck.js';
import { newHooks } from './items.js';
import { recompute } from './stats.js';

const ALL = [...CHAR_IDS, ...COMING_IDS];

export function createPlayer(m, id, info, team) {
  const charId = ALL.includes(info.charId) ? info.charId : ALL[0]; // who may pick what: server/catalog.js
  const loadout = sanitizeLoadout(charId, info.loadout);
  const p = makeMoveState(0, 0, 0);
  Object.assign(p, {
    id, pid: info.id, name: String(info.name || 'Player').slice(0, 24), human: !!info.human, isPlayer: true, left: false,
    charId, defIdx: ALL.indexOf(charId), hunt: CHARACTERS[charId].hunt ?? 1, modeDamage: (m.mode.br && CHARACTERS[charId].royale) || 1, loadout, abilities: loadout.map((a) => ABILITIES[a]), mastery: !!info.mastery, masteryHooks: null, team,
    radius: PLAYER_RADIUS, height: PLAYER_HEIGHT, mass: 1, life: LIFE.ALIVE, dropping: false, dropT: 0, hp: 1, maxHp: 0, modeHealth: 1, barrier: 0, armor: 0, dmg: 1,
    stats: { charge: [0, 0, 0, 0] }, hooks: newHooks(), items: new Map(), boosts: new Map(), upgrades: [[], [], [], []], specs: [],
    itemCd: {}, itemPause: {}, itemGoal: {}, chargeSent: '', empower: [], auras: [], ramp: new Map(), over: [0, 0, 0, 0], ambush: 0, ambushUntil: 0, stealthEnd: -99,
    cds: [0, 0, 0, 0], charges: [1, 1, 1, 1], lock: 0, lockMul: 1, lockMulT: 0, channel: null, dash: null,
    gold: 0, level: 1, xp: 0, kills: 0, damage: 0, rec: {}, travelled: 0, streak: [], killerId: 0, diedAt: 0, fight: null, drafted: 0, damageBefore: 0, place: 0, done: false,
    lastHurt: -99, lastFight: -99, lastAttack: -99, hitters: new Map(), hurtBy: new Map(), lastHitBy: null, lastHitSlot: -1, lastHitT: -99, ccTime: -99, ccCount: 0, downedBy: null, bleedT: 0, bleedMax: 35, timesDown: 0, reviveP: 0, helpedAt: -99, helping: null, helpAt: -99, stopT: 0, riseT: 0, opening: null, eHeld: false, interactT: 0,
    falling: null, brokenAt: -99, castAt: [-99, -99, -99, -99], dashCounted: -1, slowed: { at: -1, ids: null }, springRound: -1,
    yaw: 0, pitch: 0, anim: 0, animT: 0, animSeq: 0, deadT: 0,
    // `input` is what drives the character. Humans: written from their messages. Bots: written by their brain.
    //   mx, mz desired direction (bots), jump (bots), btn BTN bitmask, ax/ay/az aim point, yaw, pitch
    input: { seq: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, btn: 0, ax: 0, ay: 0, az: 10, mx: 0, mz: 0, jump: false },
    btnLatch: 0, fresh: false, rvx: 0, rvz: 0, ack: 0, deck: null, luck: null, pack: null, shelter: null, licked: 0, lickT: -9, aids: null, buriedT: 0,
    moveSeq: 0, ackedMove: 0, tpId: 0, budget: 0, room: 0, extra: 0, extraT: 0, shoves: [], flung: 0, flungT: -1, flungAt: -99, air: 0, lift: 0, sent: [], trips: [], rate: 0, rateT: 0, stillT: -1, rootId: 0, rootAt: -99, inputT: 0,
    baseY: 1e9, baseV: 0, climb: 0, airT: 0, airJumped: 0, liftY: -1e9, liftT: 0, noAirT: 0, push: null, judged: 0, slip: -99, rejects: 0,
    offer: null, offerQueue: [], viewId: 0, known: new Map(), wasJump: false, stamp: 0,
  });
  for (const k of MATCH_STATS) p.rec[k] = 0;
  initStatuses(p);
  rebuildSpecs(p);
  recompute(p);
  p.hp = p.maxHp;
  newDeck(m, p);
  newPack(p);
  return p;
}

const fin = Number.isFinite;

// Stores a client's input message after checking every field. Returns false if it is garbage.
export function readInput(m, p, msg) {
  const { seq, x, y, z, yaw, pitch, btn, ax, ay, az } = msg;
  if (!(fin(seq) && fin(x) && fin(y) && fin(z) && fin(yaw) && fin(pitch) && fin(btn) && fin(ax) && fin(ay) && fin(az))) return false;
  if (seq <= p.ack && p.ack - seq < 1000) return false; // old or repeated
  const i = p.input;
  const lim = m.world.half;
  i.seq = Math.floor(seq);
  i.x = clamp(x, -lim, lim);
  i.y = clamp(y, -50, 500);
  i.z = clamp(z, -lim, lim);
  i.vx = fin(msg.vx) ? clamp(msg.vx, -80, 80) : 0;
  i.vy = fin(msg.vy) ? clamp(msg.vy, -80, 80) : 0;
  i.vz = fin(msg.vz) ? clamp(msg.vz, -80, 80) : 0;
  i.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  i.pitch = clamp(pitch, -1.6, 1.6);
  i.btn = btn & 63;
  // Aim points further than 300 m away are pulled in; direction is all that matters there.
  let ex = ax - p.x;
  let ey = ay - p.y;
  let ez = az - p.z;
  const d = Math.sqrt(ex * ex + ey * ey + ez * ez);
  if (!fin(d)) return false;
  const k = d > 300 ? 300 / d : 1;
  i.ax = p.x + ex * k;
  i.ay = p.y + ey * k;
  i.az = p.z + ez * k;
  p.ack = i.seq;
  p.btnLatch |= i.btn;
  p.fresh = p.ackedMove >= p.tpId; // a position from before a teleport the client has not applied yet is worth nothing
  return true;
}

const DROP_SPEED = 26; // steering while falling in

// Ground speed the character may use right now. Sent to the owner as me.speed (sprint already included).
export function currentSpeed(m, p) {
  if (p.life === LIFE.DOWNED) return 1.8;
  if (p.dropping) return DROP_SPEED;
  let v = p.stats.speed * speedMul(p);
  if (p.lockMulT > 0) v *= p.lockMul;
  if (p.channel) v *= p.channel.c.P.moveMul === 1 ? 0.6 : p.channel.c.P.moveMul;
  if (m.time - p.lastAttack > SPRINT_DELAY) v *= SPRINT_MUL;
  return v;
}

export function canMove(m, p) {
  return p.life !== LIFE.DEAD && !m.locked && !(p.sm & M_ROOT);
}

// ---- checking what a human's client reports ----------------------------------------------------
// The client moves itself; the server accepts a position only if the rules the client plays by could have led there.
//   Speed    a budget fills at the speed currently allowed (sprint, slows, firing, stuns). When that speed drops, it fades as
//            fast as stepMove() brakes, and what was already earned stays good for a moment. Dashes top it up.
//   Shoves   a push gives room of its own, and only for movement in its direction: nobody gets away faster by being hit.
//   Air      height is held under the arc of the highest legal jump since the feet last touched ground.
//   Pushes   0.4 s after a hard push the player must be about where someone steering against it would be.
// Everything the client learns late (a slow, a root, a push) gets GRACE seconds, or until it is acknowledged. For a stun the
// wait follows the connection: as long as earlier answers took and a little more. Whoever never answers then stands still.
const GRACE = 0.35;
const MARGIN = 1.05;
const AIR_GRACE = 0.3;
const PUSH_TIME = 0.4;
const SLIPS = 4; // pushes for which somebody who resisted one is watched
const STEP_SLACK = 1; // metres of height for steps, slopes and rounding
const ROUNDING = 0.05; // metres a report may be over the budget; owed, not given
const CLIMB = 1.85; // metres up per metre walked, a little over what stepMove() allows

// The feet touch ground at height y: jumps are measured from here.
export function standAt(p, y) {
  p.baseY = y + STEP_SLACK;
  p.baseV = JUMP_SPEED * p.stats.jump;
  p.airT = 0;
  p.airJumped = 0;
}

// Room for a forced move: `dist` metres along the ground and `height` metres up, for about `secs` seconds.
export function allowMove(p, dist, height, secs) {
  p.extra = Math.min(80, p.extra + dist);
  p.extraT = Math.max(p.extraT, secs);
  p.liftY = Math.max(p.liftT > 0 ? p.liftY : -1e9, p.y + height + 1.5);
  p.liftT = Math.max(p.liftT, secs - 0.6);
  p.noAirT = 0;
}

// Room for a push (x, z) in m/s that also lifts for `air` seconds.
export function allowShove(p, x, z, air, secs) {
  const l = Math.hypot(x, z);
  if (l < 1e-6) return;
  const way = (v) => Math.max((v * v) / 44, v * Math.min(air, v / 12)); // braking in the air at 24 m/s2; stunned, hardly at all
  if (p.flung && p.flungT < 0) air += p.air; // the one before has not even reached them yet
  p.air = air;
  const run = (ax, az, v) => Math.max(0, (p.rvx * ax + p.rvz * az) / v) * air; // running the same way: carried along too
  addShove(p, x, z, way(l) + run(x, z, l) + 1.5, secs);
  // Two pushes at once add up to one that is faster, and goes further than both of them.
  for (const s of p.shoves.slice(0, -1)) {
    if (s.t < secs - 0.35 || !s.v) continue;
    const sx = x + s.x * s.v;
    const sz = z + s.z * s.v;
    const v = Math.hypot(sx, sz);
    if (v > Math.max(l, s.v)) addShove(p, sx, sz, way(v) - way(Math.max(l, s.v)) + run(sx, sz, v), secs);
  }
}
function addShove(p, x, z, dist, secs) {
  const v = Math.hypot(x, z);
  if (p.shoves.length > 7) p.shoves.shift();
  p.shoves.push({ x: x / v, z: z / v, v, left: dist, t: secs });
}

// Lifted off the ground by forced move `id`: until it is answered and the feet are down again, they count as in the air.
export function fling(p, id, now) {
  p.flung = id;
  p.flungT = -1;
  p.flungAt = now;
  p.room += 1; // for sliding off whatever they are pushed into
  p.budget += 1;
}

// The client applied forced move `id`. How long the answers take tells how long a stun may go unnoticed.
export function acked(m, p, id) {
  for (const s of p.sent) {
    if (s.id !== id) continue; // answers that were left out say nothing about the connection
    p.trips.push(m.time - s.at);
    if (p.trips.length > 8) p.trips.shift();
  }
  p.ackedMove = id;
  p.sent = p.sent.filter((s) => s.id > id);
}
const patience = (p) => (p.trips.length < 3 ? 0.45 : clamp(Math.max(...p.trips) + 0.1, 0.2, 0.45));

// How much of the way (dx, dz) has to come out of the budget once the pushes have had their share.
function unshoved(p, dx, dz, spend) {
  let x = dx;
  let z = dz;
  for (const s of p.shoves) {
    const a = Math.min(s.left, x * s.x + z * s.z);
    if (a <= 0) continue;
    x -= a * s.x;
    z -= a * s.z;
    if (spend) s.left -= a;
  }
  return Math.hypot(x, z);
}

// Highest the feet can be by now: up to the top of the jump, then falling.
function ceiling(p) {
  const t = p.airT - AIR_GRACE;
  const top = p.baseV / GRAVITY;
  const jump = p.baseY + (t <= top ? (p.baseV * top) / 2 : p.baseV * t - (GRAVITY / 2) * t * t);
  const lift = p.liftT > 0 ? p.liftY : p.liftY - (GRAVITY / 2) * p.liftT * p.liftT;
  return Math.max(jump, lift);
}

// Fills the distance budget for this tick.
function allowance(m, p, dt) {
  const v = canMove(m, p) ? currentSpeed(m, p) * MARGIN : 0;
  if (v >= p.rate) {
    p.rate = v;
    p.rateT = m.time;
  }
  if (v > 0) p.stillT = -1;
  else if (p.stillT < 0) p.stillT = m.time;
  // The client hears of a slow or a stun later. From then on it brakes: quickly on the ground, slowly in the air.
  const told = v <= 0 && p.rootAt >= p.stillT - 0.11 && p.rootId > 0 && p.ackedMove >= p.rootId;
  if (p.flung) {
    if (p.flungT < 0 && p.ackedMove >= p.flung) p.flungT = m.time;
    if (m.time - p.flungAt > 1.5) p.flung = 0;
  }
  const down = p.grounded && !p.flung;
  const late = !told && m.time - (v > 0 ? p.rateT : p.stillT) > (v > 0 ? GRACE : patience(p));
  if (v < p.rate && (told || late)) {
    p.rate = v <= 0 && late && down ? 0 : Math.max(v, p.rate - (down ? 60 : v > 0 ? 20 : 5) * dt);
  }
  const gap = m.time - p.inputT; // after a hole in the connection: what they could have walked in it, up to a second
  p.room = Math.max(p.rate * clamp(gap + 0.1, 0.4, 1) + (p.flung ? 1.3 : 0.3), p.room - (v > 0 ? 6 : 13) * dt);
  p.budget = Math.min(p.budget + p.rate * dt, p.room);
  // Stunned on the ground: what is left is the way it takes to stop.
  if (v <= 0 && down && (told || late)) p.budget = Math.min(p.budget, (p.rate * p.rate) / 120 + 1.1);
  if (p.extraT > 0) {
    p.extraT -= dt;
    if (p.extraT <= 0) p.extra = 0;
  }
  if (p.shoves.length) {
    for (const s of p.shoves) s.t -= dt;
    p.shoves = p.shoves.filter((s) => s.t > 0 && s.left > 0);
  }
}

const tmp = { x: 0, z: 0 };

// Accepts or rejects the position a human reported.
export function moveHuman(m, p, dt) {
  allowance(m, p, dt);
  p.liftT -= dt;
  if (p.dropping) p.dropT += dt;
  if (p.push && !p.push.from && (p.ackedMove >= p.push.id || m.time - p.push.at > patience(p) + 0.2)) {
    p.push.from = { x: p.x, y: p.y, z: p.z, vx: p.rvx, vz: p.rvz, grounded: p.grounded };
    p.push.end = m.time + PUSH_TIME;
  }
  if (!p.fresh) {
    p.vx = 0;
    p.vz = 0;
    return;
  }
  p.fresh = false;
  const i = p.input;
  p.yaw = i.yaw;
  p.pitch = i.pitch;
  if (p.ackedMove < p.tpId) return; // positions from before a teleport the client has not applied yet
  const gap = Math.max(dt, m.time - p.inputT);
  p.inputT = m.time;
  const dx = i.x - p.x;
  const dz = i.z - p.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (unshoved(p, dx, dz, false) > p.budget + p.extra + ROUNDING) return reject(m, p);
  tmp.x = i.x;
  tmp.z = i.z;
  if (d > 1e-4) {
    m.world.collideCircle(tmp, p.radius * 0.6, i.y + 0.05, p.height);
    if (Math.abs(tmp.x - i.x) + Math.abs(tmp.z - i.z) > 0.25) return reject(m, p);
    if (d > 0.8 && !wayThrough(m, p, i, d, gap)) return reject(m, p);
  }
  const ground = m.world.groundAt(i.x, i.z, i.y + 0.4);
  let y = i.y;
  if (y < ground) {
    if (y < ground - 1.5) return reject(m, p);
    y = ground;
  }
  const grounded = y <= ground + 0.15;
  if (grounded && p.flung && p.flungT >= 0 && m.time - p.flungT > 0.15) p.flung = 0;
  let climb = p.climb;
  if (grounded) {
    if (p.grounded && !p.dropping && p.extraT <= 0) {
      climb = Math.max(0, climb + y - p.y - CLIMB * d);
      if (climb > STEP_SLACK) return reject(m, p);
    } else climb = 0;
    standAt(p, y);
    if (p.liftT <= 0) p.liftY = -1e9;
  } else if (p.dropping) {
    if (y > p.y + STEP_SLACK) return reject(m, p);
  } else {
    // Whoever holds the jump key leaves the ground again at once, and no report shows them on it: they came down, were
    // close to the ground, and now go up.
    if (p.vy <= 0 && y > p.y && m.time >= p.noAirT) {
      const floor = Math.max(ground, m.world.groundAt(p.x, p.z, p.y + 0.4));
      if (p.y - floor < 0.35 + p.baseV * Math.min(gap, 0.12)) standAt(p, floor);
    }
    p.airT += Math.min(gap, 0.25); // a browser that hangs simulates at most this much of it
    if (m.time < p.noAirT && y > ground + 0.6) return reject(m, p, true);
    if (y > ceiling(p)) {
      if (p.airJumped >= p.stats.jumps) return reject(m, p, true);
      p.airJumped++;
      p.baseY = p.y + STEP_SLACK;
      p.baseV = JUMP_SPEED * p.stats.jump;
      p.airT = 0;
      if (y > ceiling(p)) return reject(m, p, true);
    }
  }
  p.climb = climb;
  p.budget -= p.shoves.length ? unshoved(p, dx, dz, true) : d;
  if (p.budget < 0) {
    const over = p.budget + p.extra;
    p.extra = Math.max(0, over);
    p.budget = Math.min(0, over);
  }
  p.vx = p.rvx = dx / gap; // rvx, rvz: kept through ticks without a report
  p.vz = p.rvz = dz / gap;
  p.vy = (y - p.y) / gap;
  p.travelled += d;
  p.x = i.x;
  p.z = i.z;
  p.y = y;
  p.grounded = grounded;
  p.swim = y <= WATER_LEVEL - SWIM_DEPTH + 0.3 && m.world.isSwimming(p.x, p.z);
  if (p.push && p.push.from && m.time >= p.push.end) checkPush(m, p);
}

// Nobody walks through walls. After a hole in the connection the straight line may be blocked by something the player
// walked around, so a small detour is fine too.
function clearLine(m, ax, ay, az, bx, by, bz) {
  const x = bx - ax;
  const y = by - ay;
  const z = bz - az;
  const l = Math.sqrt(x * x + y * y + z * z);
  return l < 1e-3 || m.world.raycast(ax, ay + 1, az, x / l, y / l, z / l, l, true) < 0;
}
// Puts somebody who stands inside something solid next to it, as the client's own movement does. True if they were.
function pushOut(m, p) {
  let was = false;
  for (let k = 0; k < 4; k++) {
    tmp.x = p.x;
    tmp.z = p.z;
    if (!m.world.collideCircle(tmp, p.radius, p.y + 0.05, p.height) || Math.hypot(tmp.x - p.x, tmp.z - p.z) < 1e-3) break;
    p.x = tmp.x;
    p.z = tmp.z;
    was = true;
  }
  return was;
}
function wayThrough(m, p, i, d, gap) {
  if (clearLine(m, p.x, p.y, p.z, i.x, i.y, i.z)) return true;
  if (gap < 0.25) return false;
  for (const k of [2, -2, 4, -4]) {
    const x = (p.x + i.x) / 2 + ((i.z - p.z) / d) * k;
    const z = (p.z + i.z) / 2 - ((i.x - p.x) / d) * k;
    const y = m.world.groundAt(x, z, Math.max(p.y, i.y) + 1);
    if (clearLine(m, p.x, p.y, p.z, x, y, z) && clearLine(m, x, y, z, i.x, i.y, i.z)) return true;
  }
  return false;
}

// `air`: they were higher than any jump allows. They go back to the ground, and stay on it for a moment.
function reject(m, p, air = false) {
  p.rejects++;
  p.push = null;
  const g = m.world.groundAt(p.x, p.z, p.y + 0.5);
  if (air || p.y < g) {
    p.y = g;
    p.grounded = true;
    p.airT = 0;
  }
  // The ground may lie inside something nobody can stand on (a tent): from in there every way out would be refused.
  if (pushOut(m, p)) p.y = m.world.groundAt(p.x, p.z, p.y + 0.5);
  if (air && m.time >= p.noAirT) p.noAirT = m.time + 0.8;
  m.sendMove(p, 'teleport', p.x, p.y, p.z, 0, false);
}

// Remembers a push that was sent to a client, to see whether it had any effect.
export function trackPush(m, p, id, x, y, z) {
  if (p.push) {
    if (p.push.x * x + p.push.z * z <= 0) p.push = null; // pushed both ways: too complicated to judge
    return;
  }
  if (Math.hypot(x, z) < 7 || p.dash) return;
  p.push = { id, x, y, z, at: m.time, from: null, end: 0 };
}

const against = { mx: 0, mz: 0, speed: 0, canMove: true, jump: false, extraJumps: 0, jumpMul: 1 };

// Plays the push for someone who runs straight against it, the least it can do, and compares.
function checkPush(m, p) {
  const q = p.push;
  const f = q.from;
  p.push = null;
  if (p.dash) return;
  const v = Math.hypot(q.x, q.z);
  const nx = q.x / v;
  const nz = q.z / v;
  const top = p.stats.speed * speedMul(p) * SPRINT_MUL;
  const s = makeMoveState(f.x, f.y, f.z);
  // Speed worked out from two reports is off by up to a third at 30 fps: whoever ran counts as running at full speed.
  const was = Math.hypot(f.vx, f.vz);
  const k = was > 2 ? top / was : 1;
  s.vx = f.vx * k;
  s.vz = f.vz * k;
  // Running into a wall or a steep slope they stand still, and still have their speed. A push away from it has to beat that first.
  tmp.x = f.x - nx * 0.2;
  tmp.z = f.z - nz * 0.2;
  if (m.world.collideCircle(tmp, p.radius, f.y + 0.1, p.height) || m.world.groundAt(f.x - nx * 0.4, f.z - nz * 0.4, f.y + 2) - f.y > 0.5) {
    s.vx = -nx * top;
    s.vz = -nz * top;
  }
  s.grounded = f.grounded;
  addImpulse(s, q.x, q.y, q.z);
  against.mx = -nx;
  against.mz = -nz;
  against.speed = top;
  for (let t = 0; t < PUSH_TIME - 1e-6; t += 0.05) stepMove(s, against, 0.05, m.world);
  const want = (s.x - f.x) * nx + (s.z - f.z) * nz;
  const got = (p.x - f.x) * nx + (p.z - f.z) * nz;
  if (want < 1.2) return;
  p.judged++;
  if (got >= want * 0.5 - 0.3) return;
  // Stopped by a wall or a steep slope on their own path?
  tmp.x = p.x + nx * 0.6;
  tmp.z = p.z + nz * 0.6;
  const x = tmp.x;
  const z = tmp.z;
  if (m.world.collideCircle(tmp, p.radius, p.y + 0.1, p.height) || m.world.groundAt(x, z, p.y + 2) - p.y > 0.5) return;
  // About one honest push in seventy looks like this too (corners, slopes, lost reports): only whoever does it again soon is moved.
  const again = p.judged - p.slip <= SLIPS;
  p.slip = p.judged;
  if (!again && (want < 2 || got > want * 0.1)) return; // no reaction at all is no accident
  p.rejects++;
  p.x = s.x;
  p.y = Math.max(s.y, m.world.groundAt(s.x, s.z, s.y + 0.5));
  p.z = s.z;
  p.vx = p.vz = 0;
  m.sendMove(p, 'teleport', p.x, p.y, p.z, 0, false);
}

const inp = { mx: 0, mz: 0, speed: 0, canMove: true, jump: false, jumpEdge: false, extraJumps: 0, jumpMul: 1 };

export function moveBot(m, p, dt) {
  const i = p.input;
  const l = Math.sqrt(i.mx * i.mx + i.mz * i.mz);
  const k = l > 1 ? 1 / l : 1;
  p.yaw = i.yaw;
  p.pitch = i.pitch;
  inp.mx = fin(l) ? i.mx * k : 0;
  inp.mz = fin(l) ? i.mz * k : 0;
  inp.speed = currentSpeed(m, p);
  inp.canMove = canMove(m, p);
  inp.jump = !!i.jump && p.life === LIFE.ALIVE;
  inp.jumpEdge = inp.jump && !p.wasJump;
  p.wasJump = inp.jump;
  inp.extraJumps = p.stats.jumps;
  inp.jumpMul = p.stats.jump;
  const x = p.x;
  const z = p.z;
  stepMove(p, inp, dt, m.world);
  p.travelled += Math.hypot(p.x - x, p.z - z);
}

