// Projectiles, ground zones and deployables: everything on the map that is not a player or a monster.
import { DT, LIFE } from '../../shared/constants.js';
import { PROJECTILE_IDS, ZONE_IDS, DEPLOY_IDS } from '../../shared/data/ids.js';
import { areaTick, burst, castProjectile, makeCtx, markSpot, raySphereCapsule, runEffects, subCtx } from './abilities.js';
import { hit, isHostile, hasStatus } from './combat.js';
import { collectShields, dragTo, rimSlide, shielded } from './mechanics.js';

const DT_HOME = 0.15;
const IMPACT_FX = {
  firebolt: 'fire_burst', fireball: 'fire_burst', ember: 'fire_burst', meteor: 'fire_burst', wisp_flame: 'fire_burst',
  waterbolt: 'water_burst', bubble: 'water_burst', wave: 'water_burst', shadow_bolt: 'shadow_burst', dagger: 'shadow_burst',
  spark: 'shock_burst', frost_shard: 'frost_burst', spit: 'poison_burst', hammer: 'slam', shockwave: 'slam', rock: 'slam',
};
const ZONE_FX = {
  fire: 'fire_burst', firestorm: 'fire_burst', quake: 'slam', poison: 'poison_burst', frost: 'frost_burst', storm: 'shock_burst',
  whirlpool: 'water_burst', tide: 'water_burst', gravity: 'shadow_burst', shadow: 'shadow_burst',
};

// P only needs the fields it wants to change; anything missing means "off".
export function spawnProjectile(m, c, P, x, y, z, dx, dy, dz, dmg, target = null) {
  const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  const v = P.speed || 40;
  const pr = m.projPool.pop() || { hits: [] };
  pr.id = m.newId();
  pr.def = Math.max(0, PROJECTILE_IDS.indexOf(P.projectile));
  pr.x = x;
  pr.y = y;
  pr.z = z;
  pr.vx = (dx / l) * v;
  pr.vy = (dy / l) * v;
  pr.vz = (dz / l) * v;
  pr.speed = v;
  pr.c = c;
  pr.P = P;
  pr.team = c.p.team;
  pr.dmg = dmg;
  pr.r = P.r && P.projectile ? Math.min(P.r, 3) : 0.3;
  pr.left = P.range || 50;
  pr.gravity = P.gravity || 0;
  pr.pierce = P.pierce || 0;
  pr.ricochet = P.ricochet || 0;
  pr.bounce = P.bounce || 0;
  pr.homing = P.homing || 0;
  pr.returns = !!P.returns;
  pr.back = false;
  pr.trail = P.trail ? 1.5 : -1;
  pr.target = target;
  pr.only = null; // `dives`: passes over everybody else on the way out
  pr.seekT = 0;
  pr.hits.length = 0;
  pr.dead = false;
  pr.volley = null; // shards of one burst share it: { cap, by } limits hits per enemy
  pr.arm = 0; // seconds before it can hit
  pr.turn = 0; // rad/s, for turnT seconds
  pr.turnT = 0;
  pr.passed = 0;
  pr.age = 0;
  pr.fuse = -1; // starts to burn at the first bounce
  pr.frozen = -1; // hangs in the air until then (Broken Hourglass)
  pr.rehit = P.rehit || 0;
  pr.last = null;
  pr.lastT = 0;
  pr.orbit = 0;
  pr.at = 0; // metres until the aim point, where a shot with endAim 'pass' goes off without stopping
  pr.first = false; // onEnd has already happened, on the first enemy struck
  pr.again = null; // struck once more right after turning back
  pr.recall = P.recall ? [] : null; // enemies struck on the way out, to be struck again on the way home
  pr.line = null; // the line it was aimed along, for `seek`
  m.projectiles.push(pr);
  return pr;
}

// Explosion, shards and onEnd. A projectile that passes through enemies does this at the first one it strikes.
function arrive(m, pr, x, y, z, unit) {
  const P = pr.P;
  const c = pr.c;
  if (P === c.P) markSpot(m, c, x, z);
  if (P.splash > 0) {
    let r = P.splash;
    if (P.fuel) {
      const buf = m.grab();
      m.query(x, z, r + 1, buf);
      let n = 0;
      for (const u of buf) if (isHostile(m, c.p, u) && hasStatus(u, 'burn')) n++;
      m.free(buf);
      r += P.fuel * Math.min(3, n);
    }
    m.fx(P.splashFx || IMPACT_FX[P.projectile] || 'explode', c.p.id, x, y, z, x, y, z, r);
    burst(m, c, x, y - 0.4, z, r, P.splashDmg || pr.dmg, unit, pr.hits);
  }
  if (P.split > 0) {
    const a0 = m.rng.next() * 6.283;
    const sc = subCtx(c, c.P, x, y, z);
    for (let i = 0; i < P.split; i++) {
      const a = a0 + (i / P.split) * 6.283;
      const s = spawnProjectile(m, sc, { projectile: P.projectile, speed: P.speed * 0.6, range: 9, r: P.r * 0.8 }, x, y + 0.2, z, Math.sin(a), 0.12, Math.cos(a), P.splitDmg);
      if (unit) s.hits.push(unit.id);
    }
  }
  if (P.onEnd && P.onEnd.length) ended(m, pr, unit, x, y, z);
}
// `met`: this very projectile has struck somebody, so where it ends is not a miss.
function ended(m, pr, unit, x, y, z) {
  pr.c.met = pr.passed > 0;
  runEffects(m, pr.P.onEnd, pr.c, unit, x, y, z, null);
  pr.c.met = false;
}
// Drags everyone around it to its middle, and only then goes off.
function implode(m, pr, x, y, z, unit) {
  const buf = m.grab();
  m.query(x, z, pr.P.splash + 1, buf);
  for (const u of buf) if (isHostile(m, pr.c.p, u) && Math.hypot(u.x - x, u.z - z) < pr.P.splash + u.radius && Math.abs(u.y - y) < 4) dragTo(m, u, x, z, 0.6);
  m.free(buf);
  m.fx('pull', pr.c.p.id, x, y, z, x, y, z, pr.P.splash);
  const late = { ...pr, hits: pr.hits.slice() }; // the projectile itself goes back to the pool at once
  m.after(pr.P.implode, () => arrive(m, late, x, y, z, unit));
}
function endProjectile(m, pr, x, y, z, unit) {
  pr.dead = true;
  if (pr.P.implode && !pr.first) return implode(m, pr, x, y, z, unit);
  if (!pr.first) arrive(m, pr, x, y, z, unit);
}
const landed = (pr) => pr.P.splash > 0 || pr.P.split > 0 || (pr.P.onEnd && pr.P.onEnd.length > 0);

let anyShield = false;
export function updateProjectiles(m, dt) {
  const list = m.projectiles;
  anyShield = list.length > 0 && collectShields(m);
  const n = list.length; // projectiles spawned during the loop start moving next tick
  for (let i = 0; i < n; i++) if (!list[i].dead && list[i].frozen <= m.time) stepProjectile(m, list[i], dt);
  let k = 0;
  for (let i = 0; i < list.length; i++) {
    const pr = list[i];
    if (pr.dead) {
      pr.c = null;
      pr.P = null;
      pr.target = null;
      pr.last = null;
      pr.again = null;
      pr.volley = null;
      pr.recall = null;
      if (m.projPool.length < 400) m.projPool.push(pr);
    } else list[k++] = pr;
  }
  list.length = k;
}

function stepProjectile(m, pr, dt) {
  const owner = pr.c.p;
  pr.age += dt;
  if (pr.fuse >= 0 && (pr.fuse -= dt) <= 0) return endProjectile(m, pr, pr.x, pr.y, pr.z, null);
  if (pr.arm > 0) pr.arm -= dt;
  if (pr.rehit > 0 && pr.last && m.time - pr.lastT > 0.19 && (!pr.target || pr.hits.includes(pr.target.id))) {
    // nobody new to chase: turns round and strikes the same enemy again
    const ex = pr.last.x - pr.x;
    const ez = pr.last.z - pr.z;
    const d = Math.hypot(ex, ez) || 1;
    pr.vx = (ex / d) * pr.speed;
    pr.vz = (ez / d) * pr.speed;
    pr.left = Math.max(pr.left, d + 4);
    pr.rehit--;
    pr.dmg *= pr.P.rehitMul ?? 1;
    pr.hits.splice(pr.hits.indexOf(pr.last.id), 1);
    pr.target = pr.last;
    pr.last = null;
  }
  if (pr.orbit > 0) return circle(m, pr, owner, dt);
  if (pr.turnT > 0) {
    const a = pr.turn * Math.min(dt, pr.turnT);
    pr.turnT -= dt;
    const { vx, vz } = pr;
    pr.vx = vx * Math.cos(a) + vz * Math.sin(a);
    pr.vz = vz * Math.cos(a) - vx * Math.sin(a);
  }
  if (pr.back) {
    // flying home ignores walls and catches enemies again on the way
    const goal = pr.recall && recalled(pr);
    const ex = (goal || owner).x - pr.x;
    const ey = (goal ? goal.y + goal.height * 0.5 : owner.y + 1.2) - pr.y;
    const ez = (goal || owner).z - pr.z;
    const d = Math.sqrt(ex * ex + ey * ey + ez * ez);
    if (pr.again) {
      // whoever stopped it is always caught by the way back
      const u = pr.again;
      pr.again = null;
      if (isHostile(m, owner, u) && strike(m, pr, u, pr.x, pr.y, pr.z, -ex / (d || 1), -ez / (d || 1))) pr.hits.push(u.id);
    }
    if ((!goal && d < pr.speed * dt + 0.8) || owner.life !== LIFE.ALIVE || d > 150) {
      const P = pr.P;
      pr.dead = true;
      if (owner.life !== LIFE.ALIVE || d > 150) return;
      if (rally(m, pr.c, P)) return;
      if (P.onCatch && P.onCatch.length) runEffects(m, P.onCatch, pr.c, null, owner.x, owner.y, owner.z, null);
      if (P.orbit > 0) {
        pr.dead = false;
        pr.orbit = P.orbit;
        pr.hits.length = 0;
        pr.turn = Math.atan2(pr.x - owner.x, pr.z - owner.z);
      }
      return;
    }
    pr.vx = (ex / d) * pr.speed;
    pr.vy = (ey / d) * pr.speed;
    pr.vz = (ez / d) * pr.speed;
  } else if (pr.homing && pr.P.seek) sniff(m, pr, owner, dt);
  else if (pr.homing && pr.arm <= 0) {
    pr.seekT -= dt;
    const t = pr.target;
    if (pr.seekT <= 0 && (!t || t.dead || t.life === LIFE.DEAD || t.life === LIFE.DOWNED || pr.hits.includes(t.id) || m.hiddenFrom(t, pr.c.p))) {
      pr.seekT = DT_HOME;
      pr.target = m.nearestHostile(owner, pr.x + pr.vx * 0.15, pr.y, pr.z + pr.vz * 0.15, 18, pr.hits, true);
    }
    if (pr.target) {
      const u = pr.target;
      let ex = u.x - pr.x;
      let ey = u.y + u.height * 0.5 - pr.y;
      let ez = u.z - pr.z;
      const d = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
      const k = Math.min(1, pr.homing * dt);
      ex = pr.vx + ((ex / d) * pr.speed - pr.vx) * k;
      ey = pr.vy + ((ey / d) * pr.speed - pr.vy) * k;
      ez = pr.vz + ((ez / d) * pr.speed - pr.vz) * k;
      const l = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
      pr.vx = (ex / l) * pr.speed;
      pr.vy = (ey / l) * pr.speed;
      pr.vz = (ez / l) * pr.speed;
      // At close range a tick is a long way: never dive past the height of the target and into the ground.
      const h = u.y + u.height * 0.5 - pr.y;
      if (Math.abs(pr.vy) * dt > Math.abs(h) && pr.vy * h >= 0) pr.vy = h / dt;
    }
  }
  if (pr.gravity) pr.vy -= pr.gravity * dt;

  const v = Math.sqrt(pr.vx * pr.vx + pr.vy * pr.vy + pr.vz * pr.vz) || 1;
  let dx = pr.vx / v;
  let dy = pr.vy / v;
  let dz = pr.vz / v;
  // The way home is never limited by the range that was used up on the way out.
  let len = pr.back ? v * dt : Math.min(v * dt, Math.max(0.05, pr.left));
  let wall = -1;
  if (pr.P.hug && !pr.back) {
    // runs along the ground: over slopes and low steps, not through walls
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    dy = 0;
    const g = m.world.groundAt(pr.x + dx * len, pr.z + dz * len, pr.y + 0.3);
    if (g > pr.y + 1.3 || m.world.raycast(pr.x, pr.y + 1, pr.z, dx, 0, dz, len, true) >= 0) wall = 0;
    else pr.y = Math.max(g + 0.7, pr.y - 12 * dt);
  } else if (!pr.back) {
    wall = m.world.raycast(pr.x, pr.y, pr.z, dx, dy, dz, len);
    if (wall >= 0) len = wall;
  }
  if (pr.P.widen) pr.r = Math.min(3, pr.P.r * (1 + pr.P.widen * Math.min(1, (pr.age * pr.speed) / pr.P.range)));
  if (anyShield && shielded(m, pr, pr.x + dx * len, pr.y + dy * len, pr.z + dz * len)) {
    if (pr.P.returns && !pr.back) turnBack(m, pr, pr.x, pr.y, pr.z, null);
    else pr.dead = true;
    return;
  }

  const buf = m.grab();
  m.query(pr.x + dx * len * 0.5, pr.z + dz * len * 0.5, len * 0.5 + pr.r + 1.6, buf);
  const extra = owner.human ? 0.15 : 0;
  // Hit candidates nearest first; usually there are none or one.
  for (let guard = 0; guard < 6 && buf.length && pr.arm <= 0; guard++) {
    let best = null;
    let bt = 1e9;
    for (let i = 0; i < buf.length; i++) {
      const u = buf[i];
      if (!isHostile(m, owner, u) || pr.hits.includes(u.id) || over(pr, u)) continue;
      const t = raySphereCapsule(u, pr.x, pr.y, pr.z, dx, dy, dz, len, pr.r + extra);
      if (t >= 0 && t < bt) {
        bt = t;
        best = u;
      }
    }
    if (!best) break;
    pr.hits.push(best.id);
    const hx = pr.x + dx * bt;
    const hy = pr.y + dy * bt;
    const hz = pr.z + dz * bt;
    if (!strike(m, pr, best, hx, hy, hz, dx, dz) || pr.back) continue;
    // Bouncing comes before piercing when there is someone to bounce to.
    const nx = pr.ricochet > 0 ? m.nearestHostile(owner, hx, hy, hz, pr.P.ricochetR || 12, pr.hits, true) : null;
    if (pr.pierce > 0 && !nx) {
      pr.pierce--;
      if (!pr.first && !pr.returns && !pr.P.endAim && landed(pr)) {
        pr.first = true;
        arrive(m, pr, hx, hy, hz, best);
      }
      continue;
    }
    if (nx) {
      {
        pr.ricochet--;
        const ex = nx.x - hx;
        const ey = nx.y + nx.height * 0.5 - hy;
        const ez = nx.z - hz;
        const d = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
        pr.x = hx;
        pr.y = hy;
        pr.z = hz;
        pr.vx = (ex / d) * pr.speed;
        pr.vy = (ey / d) * pr.speed;
        pr.vz = (ez / d) * pr.speed;
        pr.left = Math.max(pr.left, d + 4);
        m.free(buf);
        return;
      }
    }
    m.free(buf);
    if (pr.returns) {
      turnBack(m, pr, hx, hy, hz, best);
      return;
    }
    endProjectile(m, pr, hx, hy, hz, best);
    return;
  }
  m.free(buf);

  pr.x += dx * len;
  pr.y += dy * len;
  pr.z += dz * len;
  if (pr.back) return;
  pr.left -= len;
  if (pr.at > 0 && (pr.at -= len) <= 0 && !pr.first) {
    pr.first = true;
    arrive(m, pr, pr.x, pr.y, pr.z, null);
  }
  if (pr.trail >= 0) {
    pr.trail -= len;
    if (pr.trail < 0) {
      pr.trail = 3;
      const T = pr.P.trail;
      spawnZone(m, subCtx(pr.c, T.P, pr.x, pr.y, pr.z), T, pr.x, m.world.groundAt(pr.x, pr.z, pr.y), pr.z);
    }
  }
  if (wall >= 0) {
    if (pr.bounce > 0) {
      pr.bounce--;
      bounceOff(m, pr);
      if (pr.P.fuse && pr.fuse < 0) {
        pr.fuse = pr.P.fuse;
        pr.vx *= pr.P.grip;
        pr.vy *= 0.6;
        pr.vz *= pr.P.grip;
      }
      pr.hits.length = 0;
      return;
    }
    if (pr.returns) turnBack(m, pr, pr.x, pr.y, pr.z, null);
    else endProjectile(m, pr, pr.x - dx * 0.15, pr.y - dy * 0.15, pr.z - dz * 0.15, null);
  } else if (pr.left <= 0.06) {
    if (pr.returns) turnBack(m, pr, pr.x, pr.y, pr.z, null);
    else endProjectile(m, pr, pr.x, pr.y, pr.z, null);
  }
}

// The next enemy a hammer with `recall` still has to strike on its way home.
function recalled(pr) {
  const list = pr.recall;
  while (list.length) {
    const u = list[list.length - 1];
    if (!u.dead && !(u.isPlayer && u.life !== LIFE.ALIVE) && !pr.hits.includes(u.id) && Math.hypot(u.x - pr.x, u.z - pr.z) < 25) return u;
    list.pop();
  }
  return null;
}

const ahead = { x: 0, y: 0, z: 0, radius: 0, height: 0 };
// Where a unit will be when the projectile gets there.
function lead(pr, u) {
  const t = Math.min(0.5, Math.hypot(u.x - pr.x, u.z - pr.z) / pr.speed);
  ahead.x = u.x + (u.vx || 0) * t;
  ahead.y = u.y;
  ahead.z = u.z + (u.vz || 0) * t;
  ahead.radius = u.radius;
  ahead.height = u.height;
  return ahead;
}
const over = (pr, u) => !!pr.only && !pr.back && pr.only !== u && !pr.only.dead && pr.only.life === LIFE.ALIVE;
// `seek`: homing that respects the aim. It goes for the enemy nearest to the line it was fired along, turns hard towards
// one with that status and gently towards any other, and not at all while it is going to hit by itself.
function sniff(m, pr, owner, dt) {
  const L = pr.line && pr.line.n === pr.hits.length ? pr.line : (pr.line = { n: pr.hits.length, x: pr.x, y: pr.y, z: pr.z, dx: pr.vx / pr.speed, dy: pr.vy / pr.speed, dz: pr.vz / pr.speed });
  const buf = m.grab();
  const aim = pr.P.seek === 'aim'; // looks further ahead, but less far aside
  m.query(pr.x + L.dx * (aim ? 18 : 8), pr.z + L.dz * (aim ? 18 : 8), aim ? 22 : 14, buf);
  let best = null;
  let bs = aim ? 0.4 : 0.6; // metres aside per metre ahead: about 30 degrees
  for (const u of buf) {
    if (!isHostile(m, owner, u) || u.life === LIFE.DOWNED || pr.hits.includes(u.id) || over(pr, u) || m.hiddenFrom(u, owner)) continue;
    const a = lead(pr, u);
    const t = (a.x - L.x) * L.dx + (a.z - L.z) * L.dz;
    if (t < 0.5 || (a.x - pr.x) * L.dx + (a.z - pr.z) * L.dz < 0) continue;
    const off = Math.abs((a.x - L.x) * L.dz - (a.z - L.z) * L.dx) - u.radius - pr.r;
    const s = off <= 0 ? t * 1e-4 : off / t + 0.01; // on the line: the first one in the way
    if (s >= bs || !m.world.los(pr.x, pr.y, pr.z, u.x, u.y + u.height * 0.7, u.z)) continue;
    bs = s;
    best = u;
  }
  m.free(buf);
  if (!best) return;
  const a = lead(pr, best);
  const { speed } = pr;
  if (raySphereCapsule(a, pr.x, pr.y, pr.z, pr.vx / speed, pr.vy / speed, pr.vz / speed, 24, pr.r * 0.7) >= 0) return;
  const ex = a.x - pr.x;
  const ey = a.y + a.height * 0.5 - pr.y;
  const ez = a.z - pr.z;
  const d = Math.hypot(ex, ey, ez) || 1;
  const k = Math.min(1, pr.homing * (aim || hasStatus(best, pr.P.seek) ? 1 : 0.3) * dt);
  const vx = pr.vx + ((ex / d) * speed - pr.vx) * k;
  const vy = pr.vy + ((ey / d) * speed - pr.vy) * k;
  const vz = pr.vz + ((ez / d) * speed - pr.vz) * k;
  const l = Math.hypot(vx, vy, vz) || 1;
  pr.vx = (vx / l) * speed;
  pr.vy = (vy / l) * speed;
  pr.vz = (vz / l) * speed;
}

// One hit of a projectile. False if its volley has already struck this enemy often enough.
function strike(m, pr, u, x, y, z, dx, dz) {
  if (pr.volley && pr.volley.cap) {
    const n = pr.volley.by.get(u.id) || 0;
    if (n >= pr.volley.cap) return false;
    pr.volley.by.set(u.id, n + 1);
  }
  pr.c.back = pr.back;
  // whoever the ball itself strikes is in the middle of its blast (seen from 3 m back along a flat shot, hit() cannot tell)
  const core = pr.P.splash > 0 && pr.P.bonusCore && Math.hypot(dx, dz) * 3 >= 2.5 ? 1 + pr.P.bonusCore : 1;
  hit(m, pr.c, u, pr.dmg * core * (1 + (pr.P.pierceRamp || 0) * pr.passed), x, y, z, 1, x - dx * 3, z - dz * 3);
  if (pr.c.cast) pr.c.cast.struck = true;
  pr.c.back = false;
  pr.passed++;
  if (pr.recall && !pr.back && !u.isDeploy) pr.recall.push(u);
  if (pr.rehit > 0 && !u.isDeploy) {
    pr.last = u;
    pr.lastT = m.time;
  }
  return true;
}

// `rally`: caught, and at once thrown out again at whatever its owner aims at by then. Every flight is a press of its own;
// what happens on a catch happens after the last one. True while there is another flight to come.
function rally(m, c, P) {
  const n = c.flight || 0;
  if (!(P.rally > n) || P !== c.P) return false;
  c.home = (c.home || 0) + 1;
  if (c.home < P.count) return true; // waits for the other hammer
  const p = c.p;
  m.after(0.1, () => {
    if (p.life !== LIFE.ALIVE) return;
    const mul = n ? c.mul : c.mul * P.rallyMul;
    m.playAnim(p, P.anim || 'Attack2', 0.3);
    castProjectile(m, Object.assign(makeCtx(m, p, c.spec, mul, c.depth, {}), { flight: n + 1, nHit: c.nHit }));
  });
  return true;
}

const ORBIT_R = 3.2;
// Caught, but not put away: it wheels around its owner and strikes each enemy every 0.6 s.
function circle(m, pr, owner, dt) {
  pr.orbit -= dt;
  if (pr.orbit <= 0 || owner.life !== LIFE.ALIVE) {
    pr.dead = true;
    return;
  }
  pr.turn += dt * 7;
  const x = owner.x + Math.sin(pr.turn) * ORBIT_R;
  const z = owner.z + Math.cos(pr.turn) * ORBIT_R;
  pr.vx = (x - pr.x) / dt;
  pr.vz = (z - pr.z) / dt;
  pr.vy = 0;
  pr.x = x;
  pr.y = owner.y + 1.1;
  pr.z = z;
  pr.seekT -= dt;
  if (pr.seekT > 0) return;
  pr.seekT = 0.6;
  burst(m, subCtx(pr.c, pr.P.orbitP || pr.c.P, x, pr.y, z), owner.x, owner.y, owner.z, ORBIT_R + 0.8, pr.P.orbitDmg);
}

function turnBack(m, pr, x, y, z, unit) {
  if (pr.P.onEnd && pr.P.onEnd.length) ended(m, pr, unit, x, y, z);
  pr.back = true;
  pr.dmg *= pr.P.returnMul ?? 1;
  pr.again = unit;
  pr.x = x;
  pr.y = y;
  pr.z = z;
  pr.hits.length = 0;
}

function bounceOff(m, pr) {
  const g = m.world.heightAt(pr.x, pr.z);
  if (pr.y < g + 0.6) {
    // reflect about the terrain normal
    let nx = m.world.heightAt(pr.x - 0.5, pr.z) - m.world.heightAt(pr.x + 0.5, pr.z);
    let nz = m.world.heightAt(pr.x, pr.z - 0.5) - m.world.heightAt(pr.x, pr.z + 0.5);
    let ny = 1;
    const l = Math.sqrt(nx * nx + nz * nz + 1);
    nx /= l;
    ny /= l;
    nz /= l;
    const d = pr.vx * nx + pr.vy * ny + pr.vz * nz;
    if (d < 0) {
      pr.vx -= 1.85 * d * nx;
      pr.vy -= 1.85 * d * ny;
      pr.vz -= 1.85 * d * nz;
    }
    pr.y = g + 0.15;
  } else {
    pr.vx = -pr.vx * 0.8;
    pr.vz = -pr.vz * 0.8;
    pr.x += pr.vx * 0.01;
    pr.z += pr.vz * 0.01;
  }
}

// ---- zones -----------------------------------------------------------------------------------

const MAX_ZONES_PER_OWNER = 24;

export function spawnZone(m, c, P, x, y, z) {
  let n = 0;
  let oldest = null;
  for (const q of m.zones) {
    if (q.c.p !== c.p || q.dead) continue;
    n++;
    if (!oldest) oldest = q;
  }
  if (n >= MAX_ZONES_PER_OWNER) oldest.dead = true;
  const zone = {
    id: m.newId(), def: Math.max(0, ZONE_IDS.indexOf(P.zone)), x, y, z, r: P.r, delay: P.delay || 0, left: P.dur || 0, dur: Math.max(0.01, (P.dur || 0) + (P.delay || 0)),
    tk: DT, t: 0, key: P.key || P, main: false, // tk: the first tick comes at once, the next one a whole interval later
    gx: 0, gz: 0, c, P, team: c.p.team, active: false, dead: false,
  };
  m.zones.push(zone);
  if (zone.delay <= 0) land(m, zone);
  return zone;
}

function land(m, q) {
  q.active = true;
  if (q.main) markSpot(m, q.c, q.x, q.z);
  const P = q.P;
  if (P.dmg > 0 || (P.onHit && P.onHit.length)) {
    m.fx(P.fx && P.fx !== 'none' ? P.fx : ZONE_FX[P.zone] || 'explode', q.c.p.id, q.x, q.y, q.z, q.x, q.y, q.z, q.r);
    burst(m, q.c, q.x, q.y, q.z, q.r, P.dmg);
  }
  if (P.endOnLand && P.onEnd.length) runEffects(m, P.onEnd, q.c, null, q.x, q.y, q.z, null);
}

export function updateZones(m, dt) {
  const list = m.zones;
  const n = list.length;
  for (let i = 0; i < n; i++) {
    const q = list[i];
    if (q.dead) continue;
    const P = q.P;
    if (P.withYou) {
      q.x = q.c.p.x;
      q.y = q.c.p.y;
      q.z = q.c.p.z;
      if (q.c.p.life === LIFE.DEAD) q.dead = true;
    }
    if (!q.active) {
      q.delay -= dt;
      if (q.delay > 1e-6) continue;
      land(m, q);
    }
    q.t += dt;
    if (P.grow) q.r = Math.max(1, Math.round((P.r + P.grow * Math.min(1, q.t / P.dur)) * 5) / 5);
    if (P.drift && !P.withYou && q.c.p.life === LIFE.ALIVE) {
      // creeps towards where its owner is aiming; several from one cast keep their formation
      const ex = q.c.p.input.ax + q.gx - q.x;
      const ez = q.c.p.input.az + q.gz - q.z;
      const d = Math.hypot(ex, ez);
      if (d > 0.3) {
        const s = Math.min(1, (P.drift * dt) / d);
        q.x += ex * s;
        q.z += ez * s;
        q.y = m.world.heightAt(q.x, q.z);
      }
    }
    if (q.left > 1e-6) {
      q.tk -= dt;
      if (q.tk <= 1e-6) {
        q.tk += P.tick || 0.5;
        areaTick(m, q.c, q.x, q.y, q.z, q.r, P.tick || 0.5, P.dps || 0, P.heal || 0, P.pull || 0, P.onTick, P.onAlly, q.key, P.stack || 1, null, P.core || 0);
      }
      if (P.rim) rimSlide(m, q.c.p, q.x, q.z, q.r, P.rim, q.slid || (q.slid = new Map()), P.rimDmg ? (u) => hit(m, q.c, u, P.rimDmg, u.x, u.y + 1, u.z, 0) : null);
      q.left -= dt;
    }
    if (q.left <= 1e-6) {
      q.dead = true;
      if (P.onEnd && P.onEnd.length && !P.endOnLand) runEffects(m, P.onEnd, q.c, null, q.x, q.y, q.z, null);
    }
  }
  let k = 0;
  for (let i = 0; i < list.length; i++) if (!list[i].dead) list[k++] = list[i];
  list.length = k;
}

// ---- deployables -----------------------------------------------------------------------------

export function spawnDeploy(m, c, P, x, y, z) {
  const owner = c.p;
  let n = 0;
  let oldest = null;
  for (const d of m.deploys) {
    if (d.dead || d.P !== P || d.owner !== owner || d.c.echo) continue;
    n++;
    if (!oldest) oldest = d;
  }
  if (n >= Math.max(P.max, P.count || 1) && !c.echo) oldest.dead = true; // the copy an Echo Bell plants stands next to the original
  const hp = Math.max(1, P.hp * 10 * owner.dmg);
  const d = {
    id: m.newId(), isDeploy: true, def: Math.max(0, DEPLOY_IDS.indexOf(P.deploy)), x, y, z, yaw: owner.yaw, radius: P.radius, height: P.height,
    team: owner.team, owner, hp, maxHp: hp, barrier: 0, armor: 0, sm: 0, left: P.dur, c: { ...c, deploy: true }, kills: 0, P, atkT: 0.4, auraT: 0.2,
    armT: P.trap ? P.arm : 0, trap: P.trap, taunt: P.taunt, speed: P.speed, dead: false, stamp: 0, age: 0, linkT: 0, life: LIFE.ALIVE, animSeq: 0, orbit: m.rng.next() * 6.28,
  };
  d.c.deploy = d; // damage remembers which one did it
  m.deploys.push(d);
  return d;
}

export function expireDeploy(m, d) {
  if (d.dead) return;
  d.dead = true;
  if (d.P.onEnd && d.P.onEnd.length) runEffects(m, d.P.onEnd, { ...d.c, held: Math.min(1, d.age / d.P.dur) }, null, d.x, d.y, d.z, null);
}

export function updateDeploys(m, dt) {
  const list = m.deploys;
  const n = list.length;
  for (let i = 0; i < n; i++) {
    const d = list[i];
    if (d.dead) continue;
    const P = d.P;
    d.left -= dt;
    d.age += dt;
    if (d.left <= 0 || d.owner.life === LIFE.DEAD) {
      expireDeploy(m, d);
      continue;
    }
    if (d.trap) {
      d.armT -= dt;
      if (d.armT > 0) continue;
      const u = m.nearestHostile(d.owner, d.x, d.y + 0.8, d.z, P.triggerR, [], false, true);
      if (u) {
        m.fx('trap', d.owner.id, d.x, d.y, d.z, d.x, d.y, d.z, P.r);
        burst(m, d.c, d.x, d.y, d.z, P.r, P.dmg);
        expireDeploy(m, d);
      }
      continue;
    }
    let tgt = null;
    if (P.attack) {
      const A = P.attack;
      d.atkT -= dt;
      if (d.atkT <= 0) {
        tgt = m.nearestHostile(d.owner, d.x, d.y + 1, d.z, A.range, [], true);
        d.atkT = tgt ? d.atkT + A.every : 0.25; // carries the rest of the tick over, or it fires slower than its text says
        if (tgt) {
          const ex = tgt.x - d.x;
          const ez = tgt.z - d.z;
          const flat = Math.sqrt(ex * ex + ez * ez) || 1;
          const lead = flat / A.speed;
          d.yaw = Math.atan2(ex, ez);
          d.animSeq++;
          const tx = tgt.x + (tgt.vx || 0) * lead * 0.6 - d.x;
          const tz = tgt.z + (tgt.vz || 0) * lead * 0.6 - d.z;
          const ty = tgt.y + tgt.height * 0.55 - (d.y + 1);
          const c = subCtx(d.c, A.P, d.x, d.y + 1, d.z);
          c.depth = d.c.depth;
          c.cast = {}; // each shot counts by itself
          for (let k = 0; k < A.count; k++) {
            const a = A.count > 1 ? ((k / (A.count - 1) - 0.5) * A.spread * Math.PI) / 180 : 0;
            const ca = Math.cos(a);
            const sa = Math.sin(a);
            spawnProjectile(m, c, A, d.x, d.y + 1, d.z, tx * ca - tz * sa, ty, tx * sa + tz * ca, A.dmg);
          }
          d.prey = tgt;
        }
      }
    }
    if (P.aura) {
      d.auraT -= dt;
      if (d.auraT <= 0) {
        const A = P.aura;
        d.auraT += A.every;
        const c = subCtx(d.c, A.P, d.x, d.y, d.z);
        areaTick(m, c, d.x, d.y, d.z, A.r, A.every, A.dps, A.heal, A.pull, A.onTick, A.onAlly);
      }
    }
    if (P.link > 0 && (d.linkT -= dt) <= 0) {
      d.linkT = 0.5;
      const o = list.find((q) => q !== d && !q.dead && q.P === P && q.owner === d.owner && q.id > d.id);
      if (o) linkHit(m, d, o, P.link * 0.5);
    }
    if (d.speed > 0) followOwner(m, d, dt);
  }
  let k = 0;
  for (let i = 0; i < list.length; i++) if (!list[i].dead) list[k++] = list[i];
  list.length = k;
}

// Line of light between two deployables of the same kind.
function linkHit(m, a, b, dmg) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const l = Math.hypot(dx, dz);
  if (l < 1 || l > 45) return;
  m.fx('chain', a.owner.id, a.x, a.y + 1.6, a.z, b.x, b.y + 1.6, b.z, 0.4);
  const c = subCtx(a.c, a.c.P, a.x, a.y + 1, a.z);
  const buf = m.grab();
  m.query((a.x + b.x) / 2, (a.z + b.z) / 2, l / 2 + 2, buf);
  for (const u of buf) {
    if (!isHostile(m, a.owner, u)) continue;
    const t = ((u.x - a.x) * dx + (u.z - a.z) * dz) / (l * l);
    if (t < 0 || t > 1 || Math.hypot(a.x + dx * t - u.x, a.z + dz * t - u.z) > 1.1 + u.radius) continue;
    hit(m, c, u, dmg, u.x, u.y + 1, u.z, 0.25, undefined, undefined, true);
  }
  m.free(buf);
}

function followOwner(m, d, dt) {
  const o = d.owner;
  let tx = o.x + Math.sin(d.orbit) * 2.2;
  let tz = o.z + Math.cos(d.orbit) * 2.2;
  if (d.P.hunts) d.prey = m.nearestHostile(o, d.x, d.y + 1, d.z, d.P.attack ? d.P.attack.range + 4 : 22, [], false, true);
  const u = d.prey;
  if (d.P.walks && (!u || Math.hypot(u.x - d.x, u.z - d.z) < 6)) return;
  if (d.P.hunts && u) {
    // comes up from behind and stays there
    tx = u.x - Math.sin(u.yaw || 0) * 1.5;
    tz = u.z - Math.cos(u.yaw || 0) * 1.5;
  } else if (u && !u.dead && u.life !== LIFE.DEAD && Math.hypot(u.x - o.x, u.z - o.z) < 24) {
    tx = u.x + Math.sin(d.orbit) * 5;
    tz = u.z + Math.cos(d.orbit) * 5;
  } else d.prey = null;
  d.orbit += dt * 0.7;
  const ex = tx - d.x;
  const ez = tz - d.z;
  const l = Math.sqrt(ex * ex + ez * ez);
  if (l > 60) {
    d.x = tx;
    d.z = tz;
  } else if (l > 0.3) {
    const s = Math.min(l, d.speed * (l > 12 ? 2 : 1) * dt) / l;
    d.x += ex * s;
    d.z += ez * s;
    if (!d.prey) d.yaw = Math.atan2(ex, ez);
  }
  const gy = m.world.groundAt(d.x, d.z, Math.max(d.y, o.y) + 1) + (d.P.mirror || d.P.walks ? 0 : 1.1);
  d.y += (gy - d.y) * Math.min(1, dt * 8);
}

