// Player state, validation of what clients claim about their own movement, and per-tick movement.
import { GRAVITY, JUMP_SPEED, LIFE, PLAYER_HEIGHT, PLAYER_RADIUS, SPRINT_DELAY, SPRINT_MUL, SWIM_DEPTH, WATER_LEVEL, clamp } from '../../shared/constants.js';
import { makeMoveState, stepMove } from '../../shared/movement.js';
import { ABILITIES, CHAR_IDS, MATCH_STATS, sanitizeLoadout } from '../../shared/data/index.js';
import { rebuildSpecs } from './abilities.js';
import { initStatuses, speedMul, M_ROOT } from './combat.js';
import { newHooks } from './items.js';
import { recompute } from './stats.js';

export function createPlayer(m, id, info, team) {
  const charId = CHAR_IDS.includes(info.charId) ? info.charId : CHAR_IDS[0];
  const loadout = sanitizeLoadout(charId, info.loadout);
  const p = makeMoveState(0, 0, 0);
  Object.assign(p, {
    id, pid: info.id, name: String(info.name || 'Player').slice(0, 24), human: !!info.human, isPlayer: true, left: false,
    charId, defIdx: CHAR_IDS.indexOf(charId), loadout, abilities: loadout.map((a) => ABILITIES[a]), mastery: !!info.mastery, masteryHooks: null, team,
    radius: PLAYER_RADIUS, height: PLAYER_HEIGHT, mass: 1, life: LIFE.ALIVE, dropping: false, dropT: 0, hp: 1, maxHp: 0, barrier: 0, armor: 0, dmg: 1,
    stats: { charge: [0, 0, 0, 0] }, hooks: newHooks(), items: new Map(), boosts: new Map(), upgrades: [[], [], [], []], specs: [],
    itemCd: {}, empower: [], auras: [], ramp: new Map(), over: [0, 0, 0, 0], ambush: 0, ambushUntil: 0, stealthEnd: -99,
    cds: [0, 0, 0, 0], charges: [1, 1, 1, 1], lock: 0, lockMul: 1, lockMulT: 0, channel: null, dash: null,
    gold: 0, level: 1, xp: 0, kills: 0, damage: 0, rec: {}, travelled: 0, streak: [], killerId: 0, diedAt: 0, place: 0, done: false,
    lastHurt: -99, lastFight: -99, lastAttack: -99, hitters: new Map(), lastHitBy: null, lastHitSlot: -1, lastHitT: -99, ccTime: -99, ccCount: 0, downedBy: null, bleedT: 0, revive: null, reviveP: 0, interactT: 0,
    yaw: 0, pitch: 0, anim: 0, animT: 0, animSeq: 0, deadT: 0,
    // `input` is what drives the character. Humans: written from their messages. Bots: written by their brain.
    //   mx, mz desired direction (bots), jump (bots), btn BTN bitmask, ax/ay/az aim point, yaw, pitch
    input: { seq: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, btn: 0, ax: 0, ay: 0, az: 10, mx: 0, mz: 0, jump: false },
    btnLatch: 0, fresh: false, ack: 0,
    moveSeq: 0, ackedMove: 0, tpId: 0, budget: 0, extra: 0, extraT: 0, rate: 0, topY: 1e9, airT: 0, rejects: 0,
    offer: null, offerQueue: [], viewId: 0, known: new Map(), wasJump: false, stamp: 0,
  });
  for (const k of MATCH_STATS) p.rec[k] = 0;
  initStatuses(p);
  rebuildSpecs(p);
  recompute(p);
  p.hp = p.maxHp;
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
  i.btn = btn & 31;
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
  p.fresh = true;
  return true;
}

// Ground speed the character may use right now. Sent to the owner as me.speed (sprint already included).
export function currentSpeed(m, p) {
  if (p.life === LIFE.DOWNED) return 1.8;
  if (p.dropping) return 16;
  let v = p.stats.speed * speedMul(p);
  if (p.lockMulT > 0) v *= p.lockMul;
  if (p.channel) v *= p.channel.c.P.moveMul === 1 ? 0.6 : p.channel.c.P.moveMul;
  if (m.time - p.lastAttack > SPRINT_DELAY) v *= SPRINT_MUL;
  return v;
}

export function canMove(m, p) {
  return p.life !== LIFE.DEAD && !m.locked && !(p.sm & M_ROOT);
}

function jumpHeight(p, mul) {
  const v = JUMP_SPEED * mul;
  return (v * v) / (2 * GRAVITY);
}

const tmp = { x: 0, z: 0 };

// Accepts or rejects the position a human reported. The client may be late or bursty, so distance is checked
// against a budget that fills at the maximum speed and is topped up by dashes and knockback.
export function moveHuman(m, p, dt) {
  const mobile = canMove(m, p);
  const rate = mobile ? (p.life === LIFE.DOWNED ? 1.8 : p.dropping ? 16 : p.stats.speed * speedMul(p) * SPRINT_MUL) * 1.12 : 0;
  p.rate = Math.max(rate, p.rate * 0.88 - 0.05); // slows and roots reach the client a little later
  p.budget = Math.min(p.budget + p.rate * dt, p.rate * 0.4 + 0.3);
  if (p.extraT > 0) {
    p.extraT -= dt;
    if (p.extraT <= 0) p.extra = 0;
  }
  if (p.dropping) p.dropT += dt;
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
  const dx = i.x - p.x;
  const dz = i.z - p.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d > p.budget + p.extra + 0.05) return reject(m, p);
  tmp.x = i.x;
  tmp.z = i.z;
  if (d > 1e-4) {
    m.world.collideCircle(tmp, p.radius * 0.6, i.y + 0.05, p.height);
    if (Math.abs(tmp.x - i.x) + Math.abs(tmp.z - i.z) > 0.25) return reject(m, p);
    if (d > 0.8) {
      const dy = i.y - p.y;
      const l = Math.sqrt(d * d + dy * dy);
      if (m.world.raycast(p.x, p.y + 1, p.z, dx / l, dy / l, dz / l, l, true) >= 0) return reject(m, p);
    }
  }
  const ground = m.world.groundAt(i.x, i.z, i.y + 0.4);
  let y = i.y;
  if (y < ground) {
    if (y < ground - 1.5) return reject(m, p);
    y = ground;
  }
  const grounded = y <= ground + 0.15;
  if (grounded) {
    p.topY = y + jumpHeight(p, p.stats.jump) * (1 + p.stats.jumps) + 1.2;
    p.airT = 0;
  } else if (!p.dropping) {
    p.airT += dt;
    if (y > p.topY) return reject(m, p);
    // Gravity makes hovering impossible: after the longest possible jump the height must be dropping.
    if (p.airT > 1.6 + p.stats.jumps && y > p.y - 0.1) return reject(m, p);
  }
  p.budget -= d;
  if (p.budget < 0) {
    p.extra = Math.max(0, p.extra + p.budget);
    p.budget = 0;
  }
  p.vx = dx / dt;
  p.vz = dz / dt;
  p.vy = (y - p.y) / dt;
  p.travelled += d;
  p.x = i.x;
  p.z = i.z;
  p.y = y;
  p.grounded = grounded;
  p.swim = y <= WATER_LEVEL - SWIM_DEPTH + 0.3 && m.world.isSwimming(p.x, p.z);
}

function reject(m, p) {
  p.rejects++;
  p.airT = 0;
  // Put them back on solid ground at the last accepted spot.
  const g = m.world.groundAt(p.x, p.z, p.y + 0.5);
  if (p.y > p.topY - 0.5 || p.y < g) p.y = g;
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

