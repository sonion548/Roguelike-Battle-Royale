// Camp monsters: a small state machine (idle -> chase -> windup -> chase, or return when leashed).
// Idle monsters cost one cheap neighbour query every half second; only awake ones move.
import { LIFE } from '../../shared/constants.js';
import { makeMoveState, stepMove, startDash } from '../../shared/movement.js';
import { MONSTERS, MONSTER_IDS, MONSTER_SCALING } from '../../shared/data/index.js';
import { COMMON, burst, compileEffects } from './abilities.js';
import { hit, initStatuses, isHostile, speedMul, tickStatuses, M_ROOT, M_STUN } from './combat.js';
import { spawnProjectile } from './entities.js';

const IDLE = 0;
const CHASE = 1;
const WINDUP = 2;
const RETURN = 3;

const attackParams = new Map();
function paramsFor(atk) {
  let P = attackParams.get(atk);
  if (!P) {
    P = { ...COMMON, proc: 0, knock: atk.knock || 0, knockUp: atk.knock ? 3 : 0, splash: atk.splash || 0, projectile: atk.projectile, speed: atk.speed, range: atk.range + 6, r: atk.r };
    P.onHit = compileEffects(atk.status ? [{ do: 'status', ...atk.status }] : []);
    attackParams.set(atk, P);
  }
  return P;
}

export function createCamps(m) {
  m.camps = m.world.camps.map((c) => ({ ...c, alive: 0, respawnAt: 0, off: false, members: [] }));
  for (const c of m.camps) spawnCamp(m, c);
}
function spawnCamp(m, camp) {
  camp.members.length = 0;
  for (const s of camp.monsters) spawnMonster(m, s.type, s.x, s.z, camp);
}

export function spawnMonster(m, type, x, z, camp, summoned = false) {
  const def = MONSTERS[type];
  const min = m.time / 60;
  const hp = Math.round(def.hp * (1 + MONSTER_SCALING.hpPerMin * min) * (camp && camp.tier >= 2 ? 1.15 : 1));
  const u = makeMoveState(x, m.world.groundAt(x, z, 1e3), z);
  Object.assign(u, {
    id: m.newId(), isMonster: true, def, defIdx: MONSTER_IDS.indexOf(type), team: -1, hp, maxHp: hp, barrier: 0, armor: def.armor || 0, mass: def.mass, cc: def.cc === undefined ? 1 : def.cc,
    boss: !!def.boss, radius: def.radius, height: def.height, dmg: 1 + MONSTER_SCALING.dmgPerMin * min, yaw: m.rng.next() * 6.28, homeX: x, homeZ: z, camp, summoned,
    state: IDLE, target: null, thinkT: m.rng.next() * 0.5, wait: 0, atk: null, atkCds: def.attacks.map(() => 0.5), tx: 0, ty: 0, tz: 0, mx: 0, mz: 0, side: 1, sideT: 0, blindT: 0, lastD: 0, stuckT: 0,
    leapT: -1, anim: 0, animSeq: 0, animT: 0, dead: false, deadT: 0, grounded: true, seen: -99, wanderT: 0, alert, stamp: 0, lastHurt: -99,
  });
  initStatuses(u);
  m.monsters.push(u);
  if (camp) {
    camp.alive++;
    camp.members.push(u);
  }
  return u;
}

// Something hurt this monster: it and its camp fight back.
function alert(m, src) {
  const who = src.isDeploy ? src.owner : src;
  if (!who.isPlayer || this.state === RETURN) return;
  if (this.state === IDLE || !this.target) wake(this, who);
  if (this.camp) for (const o of this.camp.members) if (!o.dead && o.state === IDLE) wake(o, who);
}
function wake(u, target) {
  u.state = CHASE;
  u.target = target;
  u.wait = 0.35; // reaction time
  u.thinkT = 0;
}

function validTarget(m, u, t) {
  if (!t || t.dead) return false;
  if (t.isPlayer && (t.life !== LIFE.ALIVE || t.dropping)) return false;
  return !m.hiddenFrom(t, u);
}

function findTarget(m, u, r) {
  const buf = m.grab();
  m.query(u.x, u.z, r, buf);
  let best = null;
  let bd = r * r;
  for (let i = 0; i < buf.length; i++) {
    const t = buf[i];
    if (t.isMonster || (t.isDeploy && !t.taunt) || !validTarget(m, u, t)) continue;
    let d = (t.x - u.x) ** 2 + (t.z - u.z) ** 2;
    if (t.taunt) d *= 0.3;
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  m.free(buf);
  return best;
}

const inp = { mx: 0, mz: 0, speed: 0, canMove: true, jump: false, extraJumps: 0, jumpMul: 1 };

export function updateMonsters(m, dt) {
  const list = m.monsters;
  const n = list.length;
  for (let i = 0; i < n; i++) {
    const u = list[i];
    if (u.dead) {
      u.deadT += dt;
      continue;
    }
    if (u.sm) tickStatuses(m, u, dt);
    if (u.dead) continue;
    if (u.state === IDLE && !u.sm) {
      u.thinkT -= dt;
      if (u.thinkT <= 0) {
        u.thinkT += 0.5;
        const t = findTarget(m, u, u.def.aggro);
        if (t) {
          wake(u, t);
          if (u.camp) for (const o of u.camp.members) if (!o.dead && o.state === IDLE) wake(o, t);
        }
      }
      if (u.state === IDLE && m.time - u.seen > 1 && u.grounded && u.vx * u.vx + u.vz * u.vz < 0.01) continue;
    }
    act(m, u, dt);
  }
  let k = 0;
  for (let i = 0; i < list.length; i++) if (!(list[i].dead && list[i].deadT > 1.6)) list[k++] = list[i];
  list.length = k;
}

function act(m, u, dt) {
  const def = u.def;
  for (let i = 0; i < u.atkCds.length; i++) u.atkCds[i] -= dt;
  u.animT -= dt;
  if (u.sideT > 0) u.sideT -= dt;
  if (u.blindT > 0) u.blindT -= dt;
  const stunned = u.sm & M_STUN;
  let mx = 0;
  let mz = 0;
  let speed = def.speed * speedMul(u);

  if (u.state === IDLE) {
    u.wanderT -= dt;
    if (u.wanderT <= 0) {
      u.wanderT = 3 + m.rng.next() * 5;
      const a = m.rng.next() * 6.283;
      const r = m.rng.next() * 3.5;
      u.tx = u.homeX + Math.sin(a) * r;
      u.tz = u.homeZ + Math.cos(a) * r;
    }
    const ex = u.tx - u.x;
    const ez = u.tz - u.z;
    const d = Math.sqrt(ex * ex + ez * ez);
    if (d > 0.6 && d < 12) {
      mx = ex / d;
      mz = ez / d;
      speed *= 0.35;
    }
  } else if (u.state === RETURN) {
    const ex = u.homeX - u.x;
    const ez = u.homeZ - u.z;
    const d = Math.sqrt(ex * ex + ez * ez);
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.2 * dt);
    if (d < 2 || (u.stuckT += dt) > 14) {
      if (d >= 2) {
        u.x = u.homeX;
        u.z = u.homeZ;
        u.y = m.world.groundAt(u.x, u.z, 1e3);
      }
      u.state = IDLE;
      u.target = null;
      u.stuckT = 0;
    } else {
      mx = ex / d;
      mz = ez / d;
      speed *= 1.3;
    }
  } else if (u.state === CHASE) {
    u.wait -= dt;
    u.thinkT -= dt;
    if (u.thinkT <= 0) {
      u.thinkT += 0.25;
      think(m, u);
    }
    if (u.state === CHASE && u.target) {
      const t = u.target;
      const ex = t.x - u.x;
      const ez = t.z - u.z;
      const d = Math.sqrt(ex * ex + ez * ez) || 1;
      const nx = ex / d;
      const nz = ez / d;
      u.yaw = Math.atan2(ex, ez);
      if (u.wait <= 0 && !stunned && tryAttack(m, u, t, d)) return finishMove(m, u, 0, 0, speed, dt);
      const reach = u.blindT > 0 ? 1.5 : def.keep || def.attacks[0].range * 0.75;
      if (d > reach) {
        mx = nx;
        mz = nz;
      } else if (def.keep && d < def.keep * 0.55) {
        mx = -nx;
        mz = -nz;
      } else if (d < u.radius + t.radius) {
        mx = -nx * 0.6; // do not stand inside the player
        mz = -nz * 0.6;
      }
      if (def.strafe && d < def.keep * 1.6) {
        mx += nz * u.side * 0.8;
        mz -= nx * u.side * 0.8;
      }
      if (u.sideT > 0) {
        mx = nx * 0.35 + nz * u.side;
        mz = nz * 0.35 - nx * u.side;
      }
      mx += u.mx;
      mz += u.mz;
      const l = Math.sqrt(mx * mx + mz * mz);
      if (l > 1) {
        mx /= l;
        mz /= l;
      }
    }
  } else if (u.state === WINDUP) {
    if (stunned) {
      u.state = CHASE; // stuns interrupt attacks
      u.atk = null;
      u.wait = 0.3;
    } else {
      u.wait -= dt;
      if (u.wait <= 0) release(m, u);
    }
  }
  finishMove(m, u, mx, mz, speed, dt);
}

function finishMove(m, u, mx, mz, speed, dt) {
  inp.mx = mx;
  inp.mz = mz;
  inp.speed = speed;
  inp.canMove = !(u.sm & M_ROOT);
  stepMove(u, inp, dt, m.world);
  if ((mx || mz) && u.state !== CHASE && u.state !== WINDUP) u.yaw = Math.atan2(mx, mz);
  if (u.leapT > 0) {
    u.leapT -= dt;
    if (u.leapT <= 0 || (u.grounded && u.dashT <= 0)) {
      u.leapT = -1;
      const atk = u.leapAtk;
      m.fx('land', u.id, u.x, u.y, u.z, u.x, u.y, u.z, atk.r);
      burst(m, mctx(u, atk), u.x, u.y, u.z, atk.r, atk.dmg);
    }
  }
}

function think(m, u) {
  const t = u.target;
  const c = u.camp;
  const hx = u.x - (c ? c.x : u.homeX);
  const hz = u.z - (c ? c.z : u.homeZ);
  if (hx * hx + hz * hz > u.def.leash * u.def.leash) {
    u.state = RETURN;
    u.stuckT = 0;
    return;
  }
  const ok = validTarget(m, u, t) && (t.x - u.x) ** 2 + (t.z - u.z) ** 2 < (u.def.aggro * 2.2) ** 2;
  if (!ok || t.isDeploy || m.rng.chance(0.15)) {
    const nt = findTarget(m, u, u.def.aggro * 1.3);
    if (nt) u.target = nt;
    else if (!ok) {
      u.state = RETURN;
      u.stuckT = 0;
      u.target = null;
      return;
    }
  }
  // personal space, so packs surround instead of stacking
  u.mx = 0;
  u.mz = 0;
  if (c) {
    for (const o of c.members) {
      if (o === u || o.dead) continue;
      const ex = u.x - o.x;
      const ez = u.z - o.z;
      const r = u.radius + o.radius + 0.7;
      const d2 = ex * ex + ez * ez;
      if (d2 < r * r && d2 > 1e-4) {
        const d = Math.sqrt(d2);
        u.mx += (ex / d) * (1 - d / r) * 1.2;
        u.mz += (ez / d) * (1 - d / r) * 1.2;
      }
    }
  }
  // blocked by a wall: walk around it for a moment
  const v = Math.sqrt(u.vx * u.vx + u.vz * u.vz);
  const d = Math.hypot(u.target.x - u.x, u.target.z - u.z);
  if ((d > u.def.attacks[0].range + 1 || u.blindT > 0) && u.lastD - d < u.def.speed * 0.05 && v < u.def.speed * 0.5) {
    if (++u.stuckT >= 2 && u.sideT <= 0) {
      u.side = -u.side;
      u.sideT = 0.9;
      u.stuckT = 0;
    }
  } else u.stuckT = 0;
  if (u.def.strafe && m.rng.chance(0.08)) u.side = -u.side;
  u.lastD = d;
}

function mctx(u, atk) {
  return { p: u, spec: null, P: paramsFor(atk), slot: -1, mul: 1, depth: 1, ox: u.x, oy: u.y + u.height * 0.7, oz: u.z, dx: Math.sin(u.yaw), dy: 0, dz: Math.cos(u.yaw), ax: 0, ay: 0, az: 0, deploy: false };
}

function tryAttack(m, u, t, d) {
  const list = u.def.attacks;
  const gap = d - t.radius;
  for (let i = list.length - 1; i >= 0; i--) {
    const a = list[i];
    if (u.atkCds[i] > 0 || gap > a.range || (a.minRange && gap < a.minRange)) continue;
    if (a.kind === 'summon' && u.hp > u.maxHp * 0.7) continue;
    if (Math.abs(t.y - u.y) > a.range + 2) continue;
    if (!m.world.los(u.x, u.y + u.height * 0.8, u.z, t.x, t.y + 1.2, t.z)) {
      u.atkCds[i] = 0.3;
      u.blindT = 0.7; // cover in the way: come closer instead of waiting at range
      continue;
    }
    u.atkCds[i] = a.cd * (0.9 + m.rng.next() * 0.3);
    u.atk = a;
    u.state = WINDUP;
    u.wait = a.windup;
    u.tx = a.self ? u.x : t.x;
    u.ty = a.self ? u.y : t.y;
    u.tz = a.self ? u.z : t.z;
    u.anim = i === 0 ? 4 : a.kind === 'slam' ? 5 : 6;
    u.animSeq++;
    u.animT = a.windup + 0.35;
    if (a.kind === 'slam' || a.kind === 'leap') m.fx('telegraph', u.id, u.tx, u.ty, u.tz, u.tx, u.ty, u.tz, a.r);
    return true;
  }
  return false;
}

function release(m, u) {
  const a = u.atk;
  const c = mctx(u, a);
  u.atk = null;
  u.state = CHASE;
  u.wait = 0.25;
  const t = u.target;
  if (a.kind === 'melee') {
    m.fx('swing', u.id, u.x, u.y + 1, u.z, u.x + c.dx, u.y + 1, u.z + c.dz, a.range);
    const buf = m.grab();
    m.query(u.x, u.z, a.range + 1, buf);
    const cos = Math.cos((a.arc * Math.PI) / 360);
    for (let i = 0; i < buf.length; i++) {
      const v = buf[i];
      if (!isHostile(m, u, v)) continue;
      const ex = v.x - u.x;
      const ez = v.z - u.z;
      const d = Math.sqrt(ex * ex + ez * ez) || 1;
      if (d - v.radius > a.range || Math.abs(v.y - u.y) > 2.5 || (d > 1 && (ex * c.dx + ez * c.dz) / d < cos)) continue;
      hit(m, c, v, a.dmg, v.x, v.y + 1, v.z, 0);
    }
    m.free(buf);
  } else if (a.kind === 'slam') {
    m.fx('monster_slam', u.id, u.tx, u.ty, u.tz, u.tx, u.ty, u.tz, a.r);
    burst(m, c, u.tx, u.ty, u.tz, a.r, a.dmg);
  } else if (a.kind === 'leap') {
    const ex = u.tx - u.x;
    const ez = u.tz - u.z;
    startDash(u, ex / 0.45, 6.3, ez / 0.45, 0.45, false);
    u.leapT = 0.7;
    u.leapAtk = a;
    u.wait = 0.8;
  } else if (a.kind === 'projectile') {
    if (!t || t.dead) return;
    const oy = u.y + u.height * 0.7;
    const d = Math.hypot(t.x - u.x, t.z - u.z);
    const lead = (d / a.speed) * 0.45; // imperfect on purpose: sidestepping works
    const dx = t.x + (t.vx || 0) * lead - u.x;
    const dz = t.z + (t.vz || 0) * lead - u.z;
    const dy = t.y + 1 - oy;
    const n = a.count || 1;
    for (let i = 0; i < n; i++) {
      const k = n > 1 ? ((i / (n - 1) - 0.5) * a.spread * Math.PI) / 180 : 0;
      const ca = Math.cos(k);
      const sa = Math.sin(k);
      spawnProjectile(m, c, c.P, u.x, oy, u.z, dx * ca - dz * sa, dy, dx * sa + dz * ca, a.dmg);
    }
  } else if (a.kind === 'summon') {
    for (let i = 0; i < a.count; i++) {
      const k = m.rng.next() * 6.283;
      const s = spawnMonster(m, a.type, u.x + Math.sin(k) * 3, u.z + Math.cos(k) * 3, u.camp, true);
      if (t) wake(s, t);
      m.fx('land', s.id, s.x, s.y, s.z, s.x, s.y, s.z, 1.5);
    }
  }
}

// Called once per second: respawns cleared camps and retires those swallowed by the storm.
export function updateCamps(m) {
  for (const c of m.camps) {
    if (c.off) continue;
    const d = Math.hypot(c.x - m.storm.x, c.z - m.storm.z);
    if (d - c.r > m.storm.r) {
      c.off = true;
      for (const u of c.members) if (!u.dead) u.dead = true;
      continue;
    }
    if (c.alive > 0 || !c.respawnAt || m.time < c.respawnAt) continue;
    let near = false;
    for (const p of m.players) if (p.life === LIFE.ALIVE && Math.hypot(p.x - c.x, p.z - c.z) < 45) near = true;
    if (near) continue;
    c.respawnAt = 0;
    spawnCamp(m, c);
  }
}
