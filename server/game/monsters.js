// Camp monsters: a small state machine (idle -> chase -> windup -> chase, or return when leashed).
// Idle monsters cost one cheap neighbour query every half second; only awake ones move.
// Attacks and camp rules are described in shared/data/monsters.js. Every attack picks its spot or direction when the
// wind-up starts and sends it to the clients, so what is shown is what will be hit.
import { LIFE, clamp } from '../../shared/constants.js';
import { makeMoveState, stepMove, startDash } from '../../shared/movement.js';
import { CAMP_RULES, MONSTERS, MONSTER_IDS, MONSTER_SCALING } from '../../shared/data/index.js';
import { COMMON, burst, compileEffects } from './abilities.js';
import { hasStatus, hit, hurt, initStatuses, isHostile, payToll, speedMul, tickStatuses, M_ROOT, M_STUN } from './combat.js';
import { spawnProjectile } from './entities.js';

const IDLE = 0;
const CHASE = 1;
const WINDUP = 2;
const RETURN = 3;

const attackParams = new Map();
function paramsFor(atk) {
  let P = attackParams.get(atk);
  if (!P) {
    P = { ...COMMON, proc: 0, knock: atk.knock || 0, knockUp: atk.knock ? 3 : 0, splash: atk.splash || 0, projectile: atk.projectile, speed: atk.speed, range: atk.range + 6, r: atk.r, gravity: atk.arc || 0 };
    P.onHit = compileEffects(atk.status ? [{ do: 'status', ...atk.status }] : []);
    if (atk.puddle) P.onEnd = compileEffects([{ do: 'zone', ...atk.puddle }]);
    attackParams.set(atk, P);
  }
  return P;
}

export function createCamps(m) {
  m.camps = m.world.camps.map((c) => ({ ...c, alive: 0, respawnAt: 0, off: false, members: [], angryT: 0, lungeAt: -9 }));
  for (const c of m.camps) spawnCamp(m, c);
}
function spawnCamp(m, camp) {
  camp.members.length = 0;
  camp.angryT = 0;
  // A shrine keeps one guard fewer for the first four minutes.
  const last = camp.tier === 3 && m.time < 240 ? camp.monsters.length - 1 : camp.monsters.length;
  for (let i = 0; i < last; i++) spawnMonster(m, camp.monsters[i].type, camp.monsters[i].x, camp.monsters[i].z, camp);
}

// small: one of the two halves of a creature that split.
export function spawnMonster(m, type, x, z, camp, summoned = false, small = null) {
  const def = MONSTERS[type];
  const min = m.time / 60;
  const size = small ? small.size : 1;
  const hp = Math.round(def.hp * (small ? small.hp : 1) * (1 + MONSTER_SCALING.hpPerMin * min) * (camp && camp.tier >= 2 ? 1.15 : 1));
  const u = makeMoveState(x, m.world.groundAt(x, z, 1e3), z);
  Object.assign(u, {
    id: m.newId(), isMonster: true, def, defIdx: MONSTER_IDS.indexOf(type), team: -1, hp, maxHp: hp, barrier: 0, armor: def.armor || 0, mass: def.mass * size, cc: def.cc === undefined ? 1 : def.cc,
    boss: !!def.boss, crowd: 1, quakes: [], size, radius: def.radius * size, height: def.height * size, dmg: (small ? small.dmg : 1) * (1 + MONSTER_SCALING.dmgPerMin * min), yaw: m.rng.next() * 6.28, homeX: x, homeZ: z, camp, summoned, small: !!small,
    state: IDLE, target: null, thinkT: m.rng.next() * 0.5, wait: 0, atk: null, atkCds: def.attacks.map(() => 0.5), tx: 0, ty: 0, tz: 0, mx: 0, mz: 0, side: 1, sideT: 0, blindT: 0, lastD: 0, stuckT: 0,
    leapT: -1, lungeT: -1, bitten: [], wakeAt: 0, homeT: 0, angryT: 0, guarded: false, guardT: 0, blockT: 0, flank: false, flankT: 0, dmgBy: def.big ? new Map() : null,
    anim: 0, animSeq: 0, animT: 0, dead: false, deadT: 0, grounded: true, seen: -99, wanderT: 0, alert, guard, stamp: 0, lastHurt: -99,
  });
  initStatuses(u);
  m.monsters.push(u);
  if (camp) {
    camp.alive++;
    camp.members.push(u);
  }
  return u;
}

const isAngry = (m, u) => m.time < (u.camp ? u.camp.angryT : u.angryT);

// Something hurt this monster: it and its camp fight back.
function alert(m, src) {
  const who = src.isDeploy ? src.owner : src;
  if (!(who.isPlayer || who.isBeast) || this.state === RETURN) return;
  if (Math.hypot(who.x - this.x, who.z - this.z) > CAMP_RULES.angryAt) {
    const until = m.time + CAMP_RULES.angry;
    this.angryT = until;
    if (this.camp) this.camp.angryT = until;
  }
  if (this.state === IDLE || !this.target) wake(this, who);
  rouse(m, this, who);
}
function wake(u, target) {
  u.state = CHASE;
  u.target = target;
  u.wait = 0.35; // reaction time
  u.thinkT = 0;
  u.wakeAt = 0;
}
// Wakes the rest of the camp. The nearer half gets up at once, the others need a moment (unless they are hit).
function rouse(m, u, target) {
  if (!u.camp) return;
  const idle = u.camp.members.filter((o) => !o.dead && o !== u && o.state === IDLE && !o.wakeAt);
  if (!idle.length) return;
  const near = (o) => Math.hypot(o.x - target.x, o.z - target.z) - (o.def.big ? 1e3 : 0);
  idle.sort((a, b) => near(a) - near(b));
  const now = Math.ceil((idle.length + 1) / 2) - 1;
  idle.forEach((o, i) => {
    if (i < now || o.def.big) wake(o, target);
    else {
      o.wakeAt = m.time + CAMP_RULES.sleepers;
      o.target = target;
    }
  });
}

// Share of the damage from `src` that gets through: monsters cannot be shot from out of their world, nor on the way home.
function guard(m, src) {
  let k = 1;
  if (this.state === RETURN || m.time < this.homeT) k = CAMP_RULES.homeHit;
  else {
    const d = Math.hypot(src.x - this.x, src.z - this.z);
    if (d > CAMP_RULES.angryAt) k = Math.max(CAMP_RULES.farHit, 1 - ((d - CAMP_RULES.angryAt) / (CAMP_RULES.far - CAMP_RULES.angryAt)) * (1 - CAMP_RULES.farHit));
  }
  if (k > 0.8) return k;
  this.guarded = true;
  this.guardT = m.time + 0.6;
  if (m.time >= this.blockT) {
    this.blockT = m.time + 0.6;
    m.fx('block', this.id, this.x, this.y + this.height * 0.5, this.z, src.x, src.y + 1, src.z, 1);
  }
  return k;
}

// Called by the match for every monster that dies. src may be null (storm).
export function monsterDied(m, u, src) {
  if (u.dmgBy) {
    for (const [id, q] of u.dmgBy) {
      const p = m.byId.get(id);
      if (!p) continue;
      if (q.all >= u.maxHp * 0.15) m.stats(p, u.boss ? 'bossKills' : 'golemKills', 1);
      if (!u.boss && q.blast >= u.maxHp * 0.15) m.stats(p, 'golemBlasts', 1);
    }
  }
  if (!src || !src.isPlayer) return;
  if (Math.hypot(src.x - u.x, src.z - u.z) >= 25) m.stats(src, 'farMonsterKills', 1);
  const split = u.def.split;
  if (split && !u.small && m.time >= split.after) {
    const a = Math.atan2(src.x - u.x, src.z - u.z);
    for (const k of [1.3, -1.3]) wake(spawnMonster(m, u.def.id, u.x + Math.sin(a + k) * 0.9, u.z + Math.cos(a + k) * 0.9, u.camp, true, split), src);
  }
  if (u.camp && u.camp.alive <= 0) {
    m.stats(src, 'campsCleared', 1);
    if (hasStatus(u, 'burn')) m.stats(src, 'campsBurned', 1);
  }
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
    if (u.guarded && u.state !== RETURN && m.time > u.guardT) u.guarded = false;
    if (u.wakeAt && u.state === IDLE) {
      if (m.time < u.wakeAt) continue;
      if (validTarget(m, u, u.target)) wake(u, u.target);
      else u.wakeAt = 0;
    }
    if (u.state === IDLE && !u.sm) {
      u.thinkT -= dt;
      if (u.thinkT <= 0) {
        u.thinkT += 0.5;
        const t = findTarget(m, u, u.def.aggro);
        if (t) {
          wake(u, t);
          rouse(m, u, t);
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
  const haste = isAngry(m, u) ? CAMP_RULES.angryHaste : 1;
  for (let i = 0; i < u.atkCds.length; i++) u.atkCds[i] -= dt * haste;
  u.animT -= dt;
  if (u.sideT > 0) u.sideT -= dt;
  if (u.blindT > 0) u.blindT -= dt;
  const stunned = u.sm & M_STUN;
  let mx = 0;
  let mz = 0;
  const angry = isAngry(m, u);
  let speed = def.speed * speedMul(u) * (angry ? CAMP_RULES.angrySpeed : 1);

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
    u.guarded = true;
    u.guardT = m.time;
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.2 * dt);
    if (u.dmgBy && u.hp >= u.maxHp) u.dmgBy.clear();
    if (d < 2 && u.boss && u.hp < u.maxHp) {
      // a boss stays there until it is whole again
    } else if (d < 2 || (u.stuckT += dt) > 14) {
      if (d >= 2) {
        u.x = u.homeX;
        u.z = u.homeZ;
        u.y = m.world.groundAt(u.x, u.z, 1e3);
      }
      u.state = IDLE;
      u.target = null;
      u.stuckT = 0;
      u.homeT = m.time + CAMP_RULES.homeTime;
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
      if (u.flank && d > 1.5 && d < 14) {
        // round to the far side of the target, not through it
        const back = 3.4;
        const gx = t.x - Math.sin(t.yaw || 0) * back - u.x;
        const gz = t.z - Math.cos(t.yaw || 0) * back - u.z;
        const l = Math.sqrt(gx * gx + gz * gz) || 1;
        const near = d < 3.4 ? (3.4 - d) * 0.8 : 0;
        const k = Math.min(1, l);
        return finishMove(m, u, (gx / l) * k - nx * near, (gz / l) * k - nz * near, speed, dt);
      }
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
  if (u.lungeT > 0) bite(m, u, dt);
  if (u.leapT > 0) {
    u.leapT -= dt;
    if (u.leapT <= 0 || (u.grounded && u.dashT <= 0)) {
      u.leapT = -1;
      const atk = u.leapAtk;
      m.fx('land', u.id, u.x, u.y, u.z, u.x, u.y, u.z, atk.r * u.size);
      burst(m, mctx(u, atk), u.x, u.y, u.z, atk.r * u.size, atk.dmg);
    }
  }
}

// While springing: whoever is in the way is bitten once.
function bite(m, u, dt) {
  u.lungeT -= dt;
  const a = u.leapAtk;
  const buf = m.grab();
  m.query(u.x, u.z, 3, buf);
  const mx = u.x - u.lx;
  const mz = u.z - u.lz;
  const l2 = mx * mx + mz * mz;
  for (const v of buf) {
    if (!isHostile(m, u, v) || u.bitten.includes(v.id) || Math.abs(v.y - u.y) > 1.6) continue;
    const k = l2 > 1e-6 ? Math.max(0, Math.min(1, ((v.x - u.lx) * mx + (v.z - u.lz) * mz) / l2)) : 1;
    if (Math.hypot(v.x - u.lx - mx * k, v.z - u.lz - mz * k) > a.r + v.radius) continue;
    u.bitten.push(v.id);
    m.fx('swing', u.id, u.x, u.y + 0.6, u.z, v.x, v.y + 0.6, v.z, 1.2);
    hit(m, mctx(u, a), v, a.dmg, v.x, v.y + 0.7, v.z, 0);
  }
  m.free(buf);
  u.lx = u.x;
  u.lz = u.z;
}

function think(m, u) {
  const t = u.target;
  const c = u.camp;
  const hx = u.x - (c ? c.x : u.homeX);
  const hz = u.z - (c ? c.z : u.homeZ);
  const angry = isAngry(m, u);
  const leash = u.def.leash * (angry ? CAMP_RULES.angryLeash : 1);
  if (hx * hx + hz * hz > leash * leash) {
    u.state = RETURN;
    u.stuckT = 0;
    return;
  }
  const ok = validTarget(m, u, t) && (t.x - u.x) ** 2 + (t.z - u.z) ** 2 < (angry ? 90 : u.def.aggro * 2.2) ** 2;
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
  if (u.def.pack && c) {
    // of the pack members after the same target, every second one goes round the back
    let n = 0;
    for (const o of c.members) {
      if (o === u) break;
      if (!o.dead && o.def.pack && o.target === u.target && o.state !== IDLE && o.state !== RETURN) n++;
    }
    const flank = n % 2 === 1;
    if (flank && !u.flank) u.flankT = m.time;
    u.flank = flank && !!u.target.isPlayer;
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

// Where to aim to meet a target `t` in `secs` seconds. Attacks without `lead` allow for 45% of its movement, on
// purpose too little: sidestepping works.
function leadOf(m, a) {
  return a.lead ? a.lead[0] + (a.lead[1] - a.lead[0]) * m.rng.next() : 0.45;
}

function tryAttack(m, u, t, d) {
  const list = u.def.attacks;
  const gap = d - t.radius;
  const c = u.camp;
  if (u.def.pack && c) {
    // One spring at a time; the one behind follows the one in front.
    const since = m.time - c.lungeAt;
    if (since < 0.5) return false;
    if (u.flank && since > 1.6 && m.time - u.flankT < 3) return false;
  }
  for (let i = list.length - 1; i >= 0; i--) {
    const a = list[i];
    if (u.atkCds[i] > 0 || gap > a.range || (a.minRange && gap < a.minRange)) continue;
    if (a.kind === 'summon' && u.hp > u.maxHp * 0.7) continue;
    if (a.snipedOnly && (!isAngry(m, u) || gap < 26)) continue;
    if (Math.abs(t.y - u.y) > a.range + 2) continue;
    if (!m.world.los(u.x, u.y + u.height * 0.8, u.z, t.x, t.y + 1.2, t.z)) {
      u.atkCds[i] = 0.3;
      u.blindT = 0.7; // cover in the way: come closer instead of waiting at range
      continue;
    }
    u.atkCds[i] = a.cd * (0.9 + m.rng.next() * 0.3);
    u.atk = a;
    if (u.sm) payToll(m, u);
    u.state = WINDUP;
    u.wait = a.windup;
    if (u.def.pack && c) {
      c.lungeAt = m.time;
      u.flankT = m.time;
    }
    aim(m, u, t, a, d);
    if (u.boss) markOthers(m, u, t);
    u.anim = i === 0 ? 4 : a.kind === 'slam' ? 5 : 6;
    u.animSeq++;
    u.animT = a.windup + 0.35;
    return true;
  }
  return false;
}

// A boss grows with the number of players around it: 60% more health for each one after the first, and every attack also
// strikes the ground under one more of them. It shrinks back once it has gone home and healed.
const CROWD = { range: 40, most: 4, hp: 0.6, r: 3.4, dmg: 11 };
function crowdAround(m, u) {
  let n = 0;
  for (const p of m.players) {
    if (p.life !== LIFE.ALIVE || p.dropping) continue;
    const d = Math.hypot(p.x - u.x, p.z - u.z);
    if (d <= u.def.aggro || (d <= CROWD.range && u.dmgBy && u.dmgBy.has(p.id))) n++; // not somebody who only walks past
  }
  n = clamp(n, 1, CROWD.most);
  const calm = u.state === IDLE && u.hp >= u.maxHp;
  if (calm ? n === u.crowd : n <= u.crowd) return;
  const k = (1 + CROWD.hp * (n - 1)) / (1 + CROWD.hp * (u.crowd - 1));
  u.crowd = n;
  u.maxHp *= k;
  u.hp *= k;
  if (u.dmgBy) for (const q of u.dmgBy.values()) (q.all *= k), (q.blast *= k);
}
function markOthers(m, u, t) {
  u.quakes.length = 0;
  if (u.crowd < 2) return;
  const near = m.players.filter((p) => p !== t && validTarget(m, u, p) && Math.hypot(p.x - u.x, p.z - u.z) <= CROWD.range);
  near.sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z));
  for (const p of near.slice(0, u.crowd - 1)) {
    const at = { x: p.x, y: m.world.groundAt(p.x, p.z, p.y + 0.5), z: p.z };
    u.quakes.push(at);
    m.fx('telegraph', u.id, at.x, at.y, at.z, at.x, at.y, at.z, CROWD.r);
  }
}

// Fixes where an attack will go and shows it.
function aim(m, u, t, a, d) {
  const secs = a.windup + (a.kind === 'leap' ? LEAP_TIME : a.kind === 'lunge' ? LUNGE_TIME * 0.5 : a.kind === 'projectile' ? d / a.speed : 0);
  const lead = a.lead || a.cone ? leadOf(m, a) : 0;
  let k = secs * lead;
  if (a.spot) k = lead * (a.windup + Math.hypot(t.x + (t.vx || 0) * k - u.x, t.z + (t.vz || 0) * k - u.z) / a.speed); // the way to where it will be
  u.tx = a.self ? u.x : t.x + (t.vx || 0) * k;
  u.tz = a.self ? u.z : t.z + (t.vz || 0) * k;
  let ex = u.tx - u.x;
  let ez = u.tz - u.z;
  let l = Math.sqrt(ex * ex + ez * ez) || 1;
  if (a.kind === 'leap' && l > a.range + 3) {
    u.tx = u.x + (ex / l) * (a.range + 3);
    u.tz = u.z + (ez / l) * (a.range + 3);
  }
  u.ty = a.self ? u.y : a.kind === 'leap' || a.spot ? m.world.groundAt(u.tx, u.tz, t.y + 1.5) : t.y;
  if (a.kind === 'lunge' || a.cone) {
    if (l < 0.05) {
      ex = Math.sin(u.yaw);
      ez = Math.cos(u.yaw);
      l = 1;
    }
    u.yaw = Math.atan2(ex, ez);
  }
  const r = a.kind === 'lunge' ? a.dist : a.range;
  const x2 = u.x + Math.sin(u.yaw) * r;
  const z2 = u.z + Math.cos(u.yaw) * r;
  if (a.kind === 'slam' || a.kind === 'leap') m.fx('telegraph', u.id, u.tx, u.ty, u.tz, u.tx, u.ty, u.tz, a.r * u.size);
  else if (a.spot) m.fx('telegraph', u.id, u.tx, u.ty, u.tz, u.tx, u.ty, u.tz, a.splash);
  else if (a.kind === 'lunge') m.fx('telegraph_line', u.id, u.x, u.y, u.z, x2, u.y, z2, a.r);
  else if (a.cone) m.fx('telegraph_cone', u.id, u.x, u.y, u.z, x2, u.y, z2, a.spread || a.arc);
  m.fx('warn', u.id, u.x, u.y + u.height, u.z, t.x, t.y + 1, t.z, a.windup);
}

const LUNGE_TIME = 0.26;
const LEAP_TIME = 0.6; // until a leaping Gloop is down again

function release(m, u) {
  const a = u.atk;
  const c = mctx(u, a);
  u.atk = null;
  u.state = CHASE;
  u.wait = 0.25;
  const t = u.target;
  for (const q of u.quakes) {
    m.fx('monster_slam', u.id, q.x, q.y, q.z, q.x, q.y, q.z, CROWD.r);
    burst(m, c, q.x, q.y, q.z, CROWD.r, CROWD.dmg);
  }
  u.quakes.length = 0;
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
  } else if (a.kind === 'lunge') {
    const v = (u.sm & M_ROOT ? 1 : a.dist) / LUNGE_TIME;
    startDash(u, c.dx * v, 0, c.dz * v, LUNGE_TIME, false);
    m.fx('dash', u.id, u.x, u.y, u.z, u.x + c.dx * a.dist, u.y, u.z + c.dz * a.dist, 1);
    u.lungeT = LUNGE_TIME + 0.05;
    u.leapAtk = a;
    u.bitten.length = 0;
    u.lx = u.x;
    u.lz = u.z;
    u.wait = 0.7;
  } else if (a.kind === 'slam') {
    m.fx('monster_slam', u.id, u.tx, u.ty, u.tz, u.tx, u.ty, u.tz, a.r);
    burst(m, c, u.tx, u.ty, u.tz, a.r, a.dmg);
    if (a.second && u.hp < u.maxHp * a.second.below) {
      const { tx, ty, tz } = u;
      const { r, delay, dmg } = a.second;
      u.wait = delay;
      m.fx('telegraph', u.id, tx, ty, tz, tx, ty, tz, r);
      m.after(delay, () => {
        if (u.dead || u.sm & M_STUN) return;
        m.fx('monster_slam', u.id, tx, ty, tz, tx, ty, tz, r);
        burst(m, c, tx, ty, tz, r, dmg);
      });
    }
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
    const fixed = a.spot || a.cone;
    const lead = fixed ? 0 : (Math.hypot(t.x - u.x, t.z - u.z) / a.speed) * leadOf(m, a);
    const dx = (fixed ? u.tx : t.x + (t.vx || 0) * lead) - u.x;
    const dz = (fixed ? u.tz : t.z + (t.vz || 0) * lead) - u.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    let dy = (a.spot ? u.ty : t.y + (a.arc ? 0.5 : 1)) - oy;
    if (a.arc) dy += (a.arc * d * d) / (2 * a.speed * a.speed); // lobbed: comes down where the target should be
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

const stormOpts = { slot: -1, crit: false, dot: true, depth: 9, deploy: false, raw: true };

// Called once per second: respawns cleared camps and burns away those swallowed by the storm (two seconds, no reward
// unless a player gets the last hit).
export function updateCamps(m) {
  for (const u of m.monsters) if (u.boss && !u.dead) crowdAround(m, u);
  for (const c of m.camps) {
    if (c.off) {
      if (c.alive <= 0) continue;
      for (const u of c.members.slice()) {
        if (u.dead) continue;
        m.fx('shock_burst', u.id, u.x, u.y, u.z, u.x, u.y, u.z, u.radius + 0.6);
        hurt(m, null, u, u.maxHp * 0.5 + 1, stormOpts);
      }
      continue;
    }
    const d = Math.hypot(c.x - m.storm.x, c.z - m.storm.z);
    if (d - c.r > m.storm.r) {
      c.off = true;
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
