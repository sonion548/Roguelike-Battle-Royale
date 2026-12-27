// The Beastcaller's animals: they move and suffer like monsters and belong to a player.
//
// p.pack = { members, light, stay, held, sent }. A member is an animal he owns, whether it is out or not:
//   { id (BEASTS), slot (the ability that recruited it), key (which upgrade), guest, unit (on the field) or null, back (time it returns), since }
//   A guest is not always there: it comes for one use of its ability and leaves again (beastGuests.js).
// members are the row, in the order of recruiting. `light` is the member the next click commands; each click moves the light on,
// unless he chooses by hand and wants it to stay (message 'light').
//
// Orders of a beast (3 and up are jobs, see beastKit.js): heel (follow him; go for whoever attacks him or comes close), go (walk to a place and hold it), attack (that
// enemy, then hold the place). More than BEAST_RULES.leash metres from him, or when it loses sight of its prey, it comes back.
// Damage, kills and items count for him: a bite is a hit of his, see biteCtx. Being bitten draws a monster to the beast, not to him.
import { BTN, LIFE } from '../../shared/constants.js';
import { makeMoveState, stepMove, startDash } from '../../shared/movement.js';
import { BEASTS, BEAST_IDS, BEAST_RULES as RULES, ITEMS, ITEM_IDS } from '../../shared/data/index.js';
import { burst, compileEffects, compileZone, groundTarget, makeCtx, subCtx, subParams, upgradesOf } from './abilities.js';
import { denGuests, watch } from './beastGuests.js';
import { applyStatus, clearStatus, healUnit, hit, hurt, initStatuses, isHostile, speedMul, tickStatuses, M_ROOT, M_STEALTH, M_STUN } from './combat.js';
import { spawnZone } from './entities.js';
import { outside } from './storm.js';

export const HEEL = 0;
export const GO = 1;
export const ATTACK = 2;
export const GUARD = 3; // from here on it has a job: beastKit.js
export const RUN = 4;
export const CARRY = 5;

const THINK = 0.25;
const LOST = 60; // metres: further away (he glided, or was carried off) it is brought to his side
const FORGET = 1.5; // seconds a prey may be out of sight

// ---- the row -----------------------------------------------------------------------------------

export function newPack(p) {
  p.pack = null;
  syncPack(p);
}
export function recruit(p, id, slot, key = '') {
  if (!p.pack) p.pack = { members: [], light: null, stay: false, held: 0, sent: '', frenzy: 0, frenzyT: -9, watchT: 0, freshT: 0 };
  const { role } = BEASTS[id];
  const q = { id, slot, key, guest: role === 'wild' || (role !== 'attack' && /:/.test(key)), unit: null, back: 0, since: 0, rage: 0 };
  p.pack.members.push(q);
  return q;
}
// The row after a change of abilities or upgrades: whoever stays keeps its health and orders, new ones join at the end.
export function syncPack(p) {
  const want = new Map();
  p.abilities.forEach((a, slot) => {
    if (a.pack) want.set(`${slot}`, [a.pack, slot]);
    for (const u of upgradesOf(p, slot)) if (u.mods.beast) want.set(`${slot}:${u.id}`, [u.mods.beast, slot]);
  });
  if (!p.pack && !want.size) return;
  if (p.pack) p.pack.members = p.pack.members.filter((q) => {
    if (!q.key || ITEMS[q.key] || (want.has(q.key) && want.get(q.key)[0] === q.id)) return true;
    if (q.unit) Object.assign(q.unit, { dead: true, deadT: 9 });
    return false;
  });
  for (const [key, [id, slot]] of want) if (!p.pack || !p.pack.members.some((q) => q.key === key)) recruit(p, id, slot, key);
}
// The animals that can be sent, in the order of the row.
const fighters = (p) => p.pack.members.filter((q) => q.unit && BEASTS[q.id].role === 'attack');

// The member the next click commands: the chosen one, or the next in the row that is out.
export function lit(p) {
  const list = p.pack.members;
  const from = Math.max(0, list.indexOf(p.pack.light));
  for (let i = 0; i < list.length; i++) {
    const q = list[(from + i) % list.length];
    if (q.unit && BEASTS[q.id].role === 'attack') return q;
  }
  return null;
}
function passOn(p, q) {
  const list = p.pack.members;
  p.pack.light = list[(list.indexOf(q) + 1) % list.length];
  p.pack.light = lit(p) || q;
}
// The mouse wheel: i = place in the row, stay = the light does not move on by itself.
export function chooseBeast(p, i, stay) {
  if (!p.pack) return;
  p.pack.stay = stay;
  const q = p.pack.members[i];
  if (q && BEASTS[q.id].role === 'attack') p.pack.light = q;
}

// ---- commands ----------------------------------------------------------------------------------

// The enemy he points at: on the line of his aim, or right next to the spot on the ground. null = none.
export function pointedAt(m, p, c) {
  const buf = m.grab();
  m.query(p.x, p.z, RULES.leash, buf);
  let best = null;
  let bs = 1;
  for (const u of buf) {
    if (!isHostile(m, p, u) || u.life === LIFE.DOWNED || m.hiddenFrom(u, p)) continue;
    const ex = u.x - c.ox;
    const ey = u.y + u.height * 0.5 - c.oy;
    const ez = u.z - c.oz;
    const t = ex * c.dx + ey * c.dy + ez * c.dz;
    if (t <= 0) continue;
    const off = Math.sqrt(Math.max(0, ex * ex + ey * ey + ez * ez - t * t)) / (u.radius + 0.6 + t * 0.03); // a little help far away
    const foot = Math.hypot(u.x - c.ax, u.z - c.az) / (u.radius + 1.5);
    const s = Math.min(off, Math.abs(u.y - c.ay) < 3 ? foot : 9);
    if (s >= bs || !m.world.los(c.ox, c.oy, c.oz, u.x, u.y + u.height * 0.6, u.z)) continue;
    bs = s;
    best = u;
  }
  m.free(buf);
  return best;
}

// Sends the lit beast (all: every one) where he points. Returns how many went.
export function command(m, p, all = false, c = makeCtx(m, p, p.specs[0], 1, 0)) {
  if (!p.pack) return 0;
  const one = lit(p);
  if (!one) return 0;
  const foe = pointedAt(m, p, c);
  const at = foe ? null : { ...groundTarget(m, c, RULES.leash - 1) };
  const row = fighters(p);
  const from = row.indexOf(one);
  const list = all ? row : [...row.slice(from), ...row.slice(0, from)].slice(0, p.specs[0].P.clicks || 1);
  list.forEach((q, i) => {
    if (foe) order(m, q.unit, ATTACK, foe);
    else {
      // side by side, not on one spot
      const a = (i / list.length) * 6.283;
      const r = list.length > 1 ? 1.4 : 0;
      order(m, q.unit, GO, { x: at.x + Math.sin(a) * r, y: at.y, z: at.z + Math.cos(a) * r });
    }
  });
  if (!all && !p.pack.stay) passOn(p, list[list.length - 1]);
  return list.length;
}
export function recall(m, p) {
  if (!p.pack) return 0;
  let n = 0;
  // (one that shelters or carries somebody finishes that first)
  for (const q of p.pack.members) if (q.unit && q.unit.order !== GUARD && q.unit.order !== CARRY && !q.guest) order(m, q.unit, HEEL), (q.unit.calledT = m.time + 1.5), n++;
  if (n) m.fx('buff', p.id, p.x, p.y, p.z, p.x, p.y, p.z, 1), m.fx('beast_call', p.id, p.x, p.y + 1.6, p.z, p.x, p.y + 1.6, p.z, 1);
  const { fresh } = p.specs[2].P;
  if (n && fresh && m.time >= p.pack.freshT) {
    p.pack.freshT = m.time + 6;
    if (p.cds[2] > 0) p.cds[2] = Math.max(0.01, p.cds[2] - fresh);
    for (const q of p.pack.members) if (q.unit) healUnit(m, q.unit, q.unit.maxHp * 0.12, p);
  }
  return n;
}
export { order as clearOrder };
function order(m, b, what, to = null) {
  b.order = what;
  if (!b.job || b.job.step !== rush) b.job = null; // (a charge that has begun is carried through)
  b.prey = what === ATTACK ? to : null;
  b.post = what === GO ? to : null;
  b.seenT = m.time;
  b.idleT = 0;
  b.calledT = 0;
  b.thinkT = 0;
}

// A click sends one beast at once; holding on sends all of them.
export function pointing(m, p, btn, fresh, dt) {
  const k = p.pack;
  if (!(btn & BTN.PRIMARY)) k.held = 0;
  else if (fresh & BTN.PRIMARY) {
    k.held = dt;
    command(m, p);
  } else if (k.held > 0 && (k.held += dt) >= RULES.all) {
    k.held = 0;
    command(m, p, true);
  }
}

// ---- on the field --------------------------------------------------------------------------------

const bites = new Map();
// A, one blow of an animal ({ dmg, knock, onHit, execute ... }), as the parameters of a hit.
export function paramsOf(A) {
  let P = bites.get(A);
  if (!P) {
    P = subParams({ ...A, onHit: compileEffects(A.onHit || []) });
    P.execute = A.execute || 0;
    P.proc = A.proc ?? 0.5;
    bites.set(A, P);
  }
  return P;
}
const NONE = {};

// ---- companions from items: any character can have them ---------------------------------------------
// `beast` in shared/data/items.js: { id, k = share of the usual bite and health, hits = blows of his own before it is there }.
// They need no orders: they go for whatever their master hits. A Beastcaller commands them like his own.
const GIFTS = ITEM_IDS.filter((id) => ITEMS[id].beast);
const QUARRY = 24; // m from him
function gifts(m, p) {
  for (const id of GIFTS) {
    const n = p.items.get(id) || 0;
    const { beast } = ITEMS[id];
    const has = p.pack && p.pack.members.find((q) => q.key === id);
    if (!n || (beast.hits && (p.itemCd[id] || 0) < beast.hits)) {
      if (has) {
        if (has.unit) leave(m, has.unit);
        p.pack.members = p.pack.members.filter((q) => q !== has);
      }
      continue;
    }
    const q = has || recruit(p, beast.id, -1, id);
    q.gift = beast.k * (1 + 0.35 * (n - 1));
    if (!has && beast.hits) m.fx('beast_true', p.id, p.x, p.y, p.z, p.x, p.y, p.z, 2);
  }
}
const grounds = new Map();
// The same for a ZONE object.
export function zoneOf(z) {
  if (!grounds.has(z)) grounds.set(z, compileZone(z));
  return grounds.get(z);
}
export function leaveZone(m, c, z, x, y, zz) {
  const Z = zoneOf(z);
  spawnZone(m, subCtx(c, Z.P, x, y, zz), Z, x, m.world.groundAt(x, zz, y + 1), zz);
}
export function spawn(m, p, q, i, at = null) {
  const def = BEASTS[q.id];
  const [x, z] = at || place(p, i, def.height);
  const b = makeMoveState(x, m.world.groundAt(x, z, p.y + 1), z);
  Object.assign(b, {
    id: m.newId(), isBeast: true, def, defIdx: BEAST_IDS.indexOf(q.id), owner: p, member: q, team: p.team, fight: p.fight, life: LIFE.ALIVE,
    hp: 1, maxHp: 0, share: def.hp, barrier: 0, armor: 0, mass: def.mass, cc: 1, radius: def.radius, height: def.height, yaw: p.yaw, grounded: true, dead: false, deadT: 0,
    order: HEEL, job: null, prey: null, post: null, seenT: 0, idleT: 0, calledT: 0, thinkT: m.rng.next() * THINK, atkT: 0.3, place: i, side: 1, sideT: 0, stuckT: 0, farT: 0,
    lastHurt: -99, foe: null, foeT: -99, bitT: -9, rushT: m.time + 1, trail: 0, home: null, trueT: 0, hp0: 0, anim: 0, animT: 0, animSeq: 0, stamp: 0, stormT: 0, kills: 0,
  });
  initStatuses(b);
  fit(b);
  q.unit = b;
  m.beasts.push(b);
  m.fx('land', b.id, b.x, b.y, b.z, b.x, b.y, b.z, 1);
  return b;
}
// A guest goes back into the undergrowth.
export function leave(m, b) {
  if (b.dead) return;
  Object.assign(b, { dead: true, deadT: 9, job: null });
  b.member.unit = null;
  m.fx('land', b.id, b.x, b.y, b.z, b.x, b.y, b.z, 1);
}
// ---- True Form (mastery) ----
const TRUTH = RULES.truth;
export const isTrue = (b) => b.trueT > 0;
const rages = (b) => b.owner.mastery && b.owner.charId === 'beastcaller' && b.def.role === 'attack';
function enrage(b, v) {
  if (rages(b) && !isTrue(b)) b.member.rage = Math.min(1, b.member.rage + v);
}
function truth(m, b, dt) {
  if (!rages(b)) return;
  if (b.hp < b.hp0) enrage(b, ((b.hp0 - b.hp) / b.maxHp) * TRUTH.hurt);
  if (isTrue(b)) {
    if ((b.trueT -= dt) > 0) return;
    b.trueT = 0;
    reshape(b);
    m.fx('land', b.id, b.x, b.y, b.z, b.x, b.y, b.z, 1.5);
  } else if (b.member.rage >= 1 && b.prey && !m.frozen && !b.owner.pack.members.some((q) => q.unit && isTrue(q.unit))) {
    b.member.rage = 0;
    b.trueT = TRUTH.dur;
    reshape(b);
    m.fx('beast_true', b.id, b.x, b.y, b.z, b.x, b.y, b.z, 3);
  }
}
function reshape(b) {
  const k = isTrue(b) ? TRUTH.wide : 1;
  b.radius = b.def.radius * k;
  b.height = b.def.height * k;
  fit(b);
}
// Alpha: the Scrub Hound leads.
const leads = (b) => b.member.key === '0' && b.owner.specs[0].P.alpha > 0;
// Its health follows his; the share it has left stays.
function fit(b) {
  const max = Math.round(b.owner.maxHp * b.share * (leads(b) ? 1.6 : 1) * (isTrue(b) ? TRUTH.hp : 1) * (b.member.gift ? Math.sqrt(b.member.gift) : 1));
  if (max === b.maxHp) return;
  b.hp = b.maxHp ? (b.hp / b.maxHp) * max : max;
  b.maxHp = max;
}
// Where it walks at his heel: left and right of him, the later ones further out and back. Never behind him: there is the camera.
// A tall one keeps further out and a step ahead, or its flank would fill half the picture.
function place(p, i, height = 1) {
  const tall = Math.max(0, height - 1.4);
  const back = 0.3 + Math.floor(i / 2) * 1.2 - tall * 3.5;
  const side = (i % 2 ? -1 : 1) * (2.1 + Math.floor(i / 2) * 1.1 + tall * 2.2);
  const s = Math.sin(p.yaw);
  const c = Math.cos(p.yaw);
  // (a little ahead of a runner, or it would always trail him by a second)
  return [p.x - s * back + c * side + p.vx * 0.3, p.z - c * back - s * side + p.vz * 0.3];
}

export function beastFell(m, b, src) {
  if (b.dead) return;
  b.dead = true;
  b.hp = 0;
  b.animSeq++;
  b.member.unit = null;
  b.member.back = m.time + RULES.back;
  b.member.since = m.time;
  m.fx('monster_die', b.id, b.x, b.y, b.z, b.x, b.y, b.z, b.radius);
}
// Something struck a beast or its caller: at his heel it answers.
export function beastHurt(m, u, src) {
  const p = u.isBeast ? u.owner : u;
  if (!p.pack || !src || src.team === p.team) return;
  p.pack.foe = src;
  p.pack.foeT = m.time;
}
// Everything on the field is wiped (a new round): they start again at his side.
export function clearBeasts(m) {
  m.beasts.length = 0;
  for (const p of m.players) dropPack(p);
}
export function dropPack(p) {
  if (!p.pack) return;
  p.pack.foe = null;
  p.pack.held = 0;
  for (const q of p.pack.members) {
    if (q.unit) q.unit.dead = true, (q.unit.deadT = 9);
    q.unit = null;
    q.back = q.since = q.rage = 0;
  }
}

// When a fallen beast returns. A den brings it back sooner, but only while it stands: at once if the beast fell before.
function backAt(p, q, time) {
  const { den } = p.pack;
  if (!den || den.dead || !q.back) return q.back;
  return Math.min(q.back, q.since < time - den.age ? 0 : q.since + den.P.revive);
}
// Fills free places on the field. Whoever has waited longest comes first, so a pack that is too big takes turns.
function fill(m, p) {
  const out = { attack: 0, guard: 0, mount: 0 };
  const taken = [];
  for (const q of p.pack.members) if (q.unit && !q.guest) out[BEASTS[q.id].role]++, taken.push(q.unit.place);
  const { den } = p.pack;
  const ready = p.pack.members.filter((q) => !q.guest && !q.unit && backAt(p, q, m.time) <= m.time).sort((a, b) => a.since - b.since);
  for (const q of ready) {
    const { role } = BEASTS[q.id];
    if (out[role] >= RULES.most[role]) continue;
    out[role]++;
    let i = 0;
    while (taken.includes(i)) i++;
    taken.push(i);
    spawn(m, p, q, i);
    if (den && q.back > m.time) {
      // out of the den, and what it is there for can be used again
      Object.assign(q.unit, { x: den.x + Math.sin(i * 2) * 1.6, y: den.y, z: den.z + Math.cos(i * 2) * 1.6, hp: q.unit.maxHp * den.P.half });
      if (role !== 'attack') p.cds[q.slot] = 0;
    }
  }
}
// Hawk Whistle without recruits: the hawk takes the place of the attackers, and it is always there.
export const hawkOnly = (p) => !!p.specs[0].P.dives && !p.pack.members.some((q) => BEASTS[q.id].role === 'attack');

// An ability that needs a beast waits as long as none of that kind is out: the cooldown shows the seconds until one returns.
function waitFor(p, time) {
  for (let s = 1; s < 4; s++) {
    const role = p.specs[s].K.needs;
    if (!role || (role === 'any' && hawkOnly(p))) continue;
    const list = p.pack.members.filter((q) => !q.guest && (role === 'any' || BEASTS[q.id].role === role));
    if (list.some((q) => q.unit) || (role === 'mount' && p.pack.members.some((q) => q.guest && q.id === 'long_elk'))) continue; // (Caravan: the second elk)
    p.charges[s] = 0;
    p.cds[s] = Math.max(p.cds[s], Math.min(...list.map((q) => backAt(p, q, time) - time)));
  }
}

export function updateBeasts(m, dt) {
  for (const p of m.players) {
    if (p.items.size && p.life !== LIFE.DEAD) gifts(m, p);
    if (!p.pack) continue;
    if (p.life === LIFE.DEAD || p.left) dropPack(p);
    else if (!p.dropping) {
      const dens = m.deploys.filter((d) => !d.dead && d.owner === p && d.P.denR > 0);
      p.pack.den = dens.find((d) => !d.c.echo) || dens[0] || null;
      p.pack.dens = dens; // (with an Echo Bell there are two)
      fill(m, p);
      denGuests(m, p, dt);
      watch(m, p);
      waitFor(p, m.time);
    }
  }
  const list = m.beasts;
  if (!list.length) return;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (b.dead) {
      b.deadT += dt;
      continue;
    }
    b.fight = b.owner.fight;
    fit(b);
    if (b.sm) tickStatuses(m, b, dt);
    if (!b.dead) act(m, b, dt);
    if (!b.dead) truth(m, b, dt);
    b.hp0 = b.hp;
    if (b.dead || m.frozen) continue;
    if (b.def.attack?.ambush && !(b.sm & M_STEALTH) && m.time - Math.max(b.bitT, b.lastHurt) > 4) applyStatus(m, b, 'stealth', 1e6, 0, b.owner);
    const den = denOf(b);
    if (den) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * den.mend * dt);
    if (m.time - b.lastHurt > 6 && b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * RULES.heal * dt);
    if ((b.stormT += dt) >= 1) {
      b.stormT -= 1;
      // (the storm hurts them about as much as people)
      const s = m.stormOf(b);
      if (s && !m.locked && outside(s, b)) hurt(m, null, b, b.maxHp * s.phases[Math.min(s.phase, s.phases.length - 1)].pct + 1, stormOpts);
    }
  }
  let k = 0;
  for (let i = 0; i < list.length; i++) if (!(list[i].dead && list[i].deadT > 1.6)) list[k++] = list[i];
  list.length = k;
}
const stormOpts = { slot: -1, crit: false, dot: true, depth: 9, deploy: false, raw: true };

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function fair(m, b, u) {
  return !!u && !u.dead && isHostile(m, b, u) && u.life !== LIFE.DOWNED && !m.hiddenFrom(u, b);
}

// Picks what to do, four times a second.
function think(m, b) {
  const p = b.owner;
  if (b.order !== HEEL && !b.home && far(b, p) > RULES.leash) return order(m, b, HEEL);
  if (b.prey) {
    if (!fair(m, b, b.prey)) b.prey = null;
    else if (m.world.los(b.x, b.y + b.height, b.z, b.prey.x, b.prey.y + b.prey.height * 0.6, b.prey.z)) b.seenT = m.time;
    else if (m.time - b.seenT > FORGET && far(b, b.prey) > 4) b.prey = null;
    if (b.prey && b.order === GO && far(b.prey, b.post) > RULES.hold * 1.6) b.prey = null; // holds the place
    // at his heel it does not run after anybody
    if (b.prey && b.order === HEEL && far(b.prey, p) > RULES.guard * 2) b.prey = null;
    if (!b.prey && b.order === ATTACK) {
      b.order = GO;
      b.post = { x: b.x, y: b.y, z: b.z };
      b.idleT = 0;
    }
  }
  if (!b.def.attack) return void (b.order === GO && (b.idleT += THINK) >= RULES.wait && order(m, b, HEEL));
  if (b.prey || p.life !== LIFE.ALIVE || m.time < b.calledT || m.locked) return;
  if (b.order === GO) {
    // on its way it does not stop for anybody; there it holds the place
    if (far(b, b.post) > 2.5) return;
    b.prey = nearest(m, b, b.post, RULES.hold);
    if (b.prey) (b.seenT = m.time), (b.idleT = 0);
    else if (!b.home && (b.idleT += THINK) >= RULES.stay) order(m, b, HEEL);
  } else {
    const k = p.pack;
    if (b.member.gift && p.quarry && m.time - p.quarryT < 2 && fair(m, b, p.quarry) && far(p.quarry, p) < QUARRY) return void order(m, b, ATTACK, p.quarry);
    b.prey = k.foe && m.time - k.foeT < 3 && fair(m, b, k.foe) && far(k.foe, p) < RULES.guard * 2 ? k.foe : nearest(m, b, p, RULES.guard);
    b.seenT = m.time;
  }
}
// The nearest enemy around a place. Sleeping camp monsters are left alone: they are woken by an order, not by a walk past them.
function nearest(m, b, at, r) {
  const buf = m.grab();
  m.query(at.x, at.z, r, buf);
  let best = null;
  let bd = 1e9;
  for (const u of buf) {
    if (!fair(m, b, u) || (u.isMonster && !u.target) || far(u, at) > r) continue;
    const d = far(u, b) + (u.isDeploy ? 6 : 0);
    if (d >= bd || !m.world.los(b.x, b.y + b.height, b.z, u.x, u.y + u.height * 0.6, u.z)) continue;
    bd = d;
    best = u;
  }
  m.free(buf);
  return best;
}

const inp = { mx: 0, mz: 0, speed: 0, canMove: true, jump: false, extraJumps: 0, jumpMul: 1 };

function act(m, b, dt) {
  const p = b.owner;
  b.animT -= dt;
  b.atkT -= dt;
  if (b.job) return void b.job.step(m, b, b.job, dt);
  if (b.sideT > 0) b.sideT -= dt;
  if ((b.thinkT -= dt) <= 0) {
    b.thinkT += THINK;
    think(m, b);
  }
  if (b.order === HEEL) {
    if (!b.prey && catchUp(m, b, dt)) return;
  } else if ((b.farT = b.stuckT > 0 || b.sideT > 0 ? b.farT + dt : 0) > 4 && !b.home) order(m, b, HEEL); // no way there
  const R = b.def.attack?.rush;
  if (R && b.prey && mayRush(m, b, R)) return void (b.job = { step: rush, t: 0, R, on: false, hits: new Set() });
  if (R && b.prey && m.time >= b.rushT && b.grounded && !(b.sm & (M_ROOT | M_STUN)) && far(b, b.prey) <= R.from) return void (b.job = { step: runUp, t: 0, R });
  let [tx, tz] = b.prey ? [b.prey.x, b.prey.z] : b.post ? [b.post.x, b.post.z] : place(p, b.place, b.def.height);
  let stop = b.prey ? b.def.attack?.keep || (b.radius + b.prey.radius) * 0.9 : 0.35;
  if (b.prey && p.specs[0].P.swarm && !b.def.attack.keep && far(b, b.prey) < 6) {
    // Closing In: they spread out around it
    const ring = p.pack.members.filter((q) => q.unit && q.unit.prey === b.prey);
    const a = (ring.indexOf(b.member) / ring.length) * 6.283;
    tx += Math.sin(a) * stop;
    tz += Math.cos(a) * stop;
    stop = 0.3;
  }
  // Something beside his path stops it: for a moment it runs in his track, where the way is free.
  if (b.order === HEEL && !b.prey && (b.stuckT > 0.1 || b.sideT > 0 || far(b, p) > 5)) (tx = p.x - Math.sin(p.yaw) * 1.6), (tz = p.z - Math.cos(p.yaw) * 1.6);
  let speed = b.def.speed;
  let ex = tx - b.x;
  let ez = tz - b.z;
  let d = Math.sqrt(ex * ex + ez * ez) || 1e-6;
  if (b.order === HEEL && !b.prey) {
    // it trots while he walks and runs when he gets away
    const his = Math.hypot(p.vx, p.vz);
    speed = Math.min(Math.max(b.def.speed, his * 1.25), Math.max(his, 2.5) + d * 1.5);
    if (his < 0.5) stop = 0.8;
  }
  speed *= speedMul(b) * (1 + frenzy(m, p));
  if (b.prey && p.specs[0].P.scent && b.prey.hp < b.prey.maxHp * 0.5) speed *= 1.2;
  let mx = 0;
  let mz = 0;
  if (d > stop) {
    mx = ex / d;
    mz = ez / d;
    if (b.sideT > 0) {
      // round a wall
      const nx = mx * 0.35 + mz * b.side;
      mz = mz * 0.35 - mx * b.side;
      mx = nx;
    }
  }
  // room between the animals of a pack
  for (const q of p.pack.members) {
    const o = q.unit;
    if (!o || o === b) continue;
    const ox = b.x - o.x;
    const oz = b.z - o.z;
    const r = b.radius + o.radius + 0.35;
    const l2 = ox * ox + oz * oz;
    if (l2 >= r * r || l2 < 1e-6) continue;
    const l = Math.sqrt(l2);
    mx += (ox / l) * (1 - l / r);
    mz += (oz / l) * (1 - l / r);
  }
  const l = Math.sqrt(mx * mx + mz * mz);
  if (l > 1) (mx /= l), (mz /= l);
  const stunned = b.sm & M_STUN;
  if (b.prey && !stunned) b.yaw = Math.atan2(b.prey.x - b.x, b.prey.z - b.z);
  else if (l > 0.1 && !stunned) b.yaw = Math.atan2(mx, mz);
  inp.mx = mx;
  inp.mz = mz;
  inp.speed = speed;
  inp.canMove = !(b.sm & M_ROOT) && !m.locked;
  // Blocked: first over it, then round it.
  const x0 = b.x;
  const z0 = b.z;
  inp.jump = b.stuckT > 0.15 && b.stuckT < 0.3 && b.grounded;
  stepMove(b, inp, dt, m.world);
  if (b.prey && b.def.attack?.trail && far(b, b.prey) < 14 && (b.trail += Math.hypot(b.x - x0, b.z - z0) + dt) > 2.4) {
    b.trail = 0; // (standing still it scorches the ground more slowly)
    leaveZone(m, biteCtx(b), b.def.attack.trail, b.x, b.y, b.z);
  }
  const want = inp.canMove && l > 0.5 && d > stop + 0.5 && b.dashT <= 0 ? speed * dt * 0.3 : 0;
  if (want && Math.hypot(b.x - x0, b.z - z0) < want) {
    if ((b.stuckT += dt) > 0.5 && b.sideT <= 0) {
      b.side = -b.side;
      b.sideT = 0.7;
      b.stuckT = 0.31; // the next try goes the other way round
    }
  } else if (b.sideT <= 0) b.stuckT = Math.max(0, b.stuckT - dt);
  if (b.prey && b.def.attack && !stunned && !m.locked) bite(m, b, b.prey);
}

// He is out of its reach (a roof, a long glide, a teleport): it is brought to his side. Never while it is under orders.
function catchUp(m, b, dt) {
  const p = b.owner;
  const d = far(b, p);
  const lost = d > 9 ? b.stuckT > 0 || b.sideT > 0 : d < 6 && Math.abs(b.y - p.y) > 2.5 && p.grounded;
  b.farT = lost ? b.farT + dt : 0;
  if ((d < LOST && b.farT < 2.5) || !p.grounded || p.dropping) return false;
  const [x, z] = place(p, b.place, b.def.height);
  const y = m.world.groundAt(x, z, p.y + 1);
  const near = Math.abs(y - p.y) < 2.5 && m.world.los(p.x, p.y + 1, p.z, x, y + 1, z);
  Object.assign(b, { x: near ? x : p.x, y: near ? y : p.y, z: near ? z : p.z, vx: 0, vy: 0, vz: 0, grounded: true, farT: 0, stuckT: 0, sideT: 0 });
  m.fx('land', b.id, b.x, b.y, b.z, b.x, b.y, b.z, 1);
  return true;
}

// ---- charges and leaps ------------------------------------------------------------------------------

function mayRush(m, b, R) {
  const d = far(b, b.prey);
  return m.time >= b.rushT && b.grounded && d > R.from && d < R.to && !(b.sm & (M_ROOT | M_STUN)) && !m.locked && Math.abs(b.prey.y - b.y) < 2.5 && m.world.los(b.x, b.y + 0.7, b.z, b.prey.x, b.prey.y + 0.9, b.prey.z);
}
// Too close to charge: it trots back a few steps first, for a second at the most.
function runUp(m, b, j, dt) {
  const d = far(b, b.prey) || 1e-6;
  j.t += dt;
  if (b.sm & (M_STUN | M_ROOT) || !fair(m, b, b.prey) || d > j.R.from + 0.4 || j.t > 0.9) {
    if (d <= j.R.from) b.rushT = m.time + 2; // no room here
    b.job = null;
    return;
  }
  Object.assign(inp, { mx: (b.x - b.prey.x) / d, mz: (b.z - b.prey.z) / d, speed: b.def.speed * speedMul(b), canMove: true, jump: false });
  stepMove(b, inp, dt, m.world);
}
const still = { mx: 0, mz: 0, speed: 0, canMove: false, jump: false, extraJumps: 0, jumpMul: 1 };
// Lowers its head for a moment, which can be seen, then straight at the place where its prey stood when it set off.
function rush(m, b, j, dt) {
  const { R } = j;
  j.t += dt;
  if (b.sm & M_STUN || (!j.on && (b.sm & M_ROOT || !fair(m, b, b.prey)))) return void (b.job = null);
  if (!j.on) {
    const ex = b.prey.x - b.x;
    const ez = b.prey.z - b.z;
    const d = Math.hypot(ex, ez) || 1;
    b.yaw = Math.atan2(ex, ez);
    if (j.t <= dt) {
      m.fx('telegraph_line', b.owner.id, b.x, b.y, b.z, b.prey.x, b.prey.y, b.prey.z, 1.4);
      b.anim = 5; // Attack2: lowers its head, scrapes, and keeps the head down while it runs
      b.animSeq++;
      b.animT = (R.windup || 0.35) + (R.leap ? 0 : 0.6);
    }
    stepMove(b, still, dt, m.world);
    if (j.t < (R.windup || 0.35)) return;
    const v = R.speed || 22;
    const dur = Math.max(0.15, (R.leap ? d - 0.8 : d + 1.5) / v);
    startDash(b, (ex / d) * v, R.leap ? 14 * dur : 0, (ez / d) * v, dur, false);
    Object.assign(j, { on: true, t: 0, dur });
    b.rushT = m.time + R.every;
    if (R.leap) {
      b.anim = 4;
      b.animSeq++;
      b.animT = 0.5;
    }
    if (b.sm & M_STEALTH) clearStatus(b, 'stealth');
    return;
  }
  stepMove(b, still, dt, m.world);
  if (!R.leap) {
    const buf = m.grab();
    m.query(b.x, b.z, b.radius + 2, buf);
    for (const u of buf) {
      if (j.hits.has(u.id) || !isHostile(m, b, u) || Math.abs(u.y - b.y) > 2 || far(u, b) > b.radius + u.radius + 0.7) continue;
      j.hits.add(u.id);
      hit(m, biteCtx(b, paramsOf(R)), u, R.dmg * fury(m, b, u), u.x, u.y + 0.8, u.z, 1, b.x - b.dashVx, b.z - b.dashVz);
      if (u === b.prey) b.dashT = Math.min(b.dashT, 0.02);
    }
    m.free(buf);
  }
  if (b.dashT > 0 || (R.leap && !b.grounded && j.t < j.dur + 1)) return;
  if (R.leap) {
    m.fx(R.fx || 'land', b.owner.id, b.x, b.y, b.z, b.x, b.y, b.z, R.r);
    burst(m, biteCtx(b, paramsOf(R)), b.x, b.y, b.z, R.r, R.dmg * fury(m, b, b.prey));
  }
  b.job = null;
  b.atkT = Math.max(b.atkT, 0.25);
}

// ---- bites ----------------------------------------------------------------------------------------------

// Everything of his runs and bites faster for a while: v = 0.3 = 30%.
export function setFrenzy(m, p, v, dur) {
  const k = p.pack;
  if (v < frenzy(m, p)) return;
  k.frenzy = v;
  k.frenzyT = m.time + dur;
}
const frenzy = (m, p) => (p.pack.frenzyT > m.time ? p.pack.frenzy : 0);
const denOf = (b) => {
  let sum = null; // what all dens near it do together; the one an Echo Bell plants does its share
  for (const den of b.owner.pack.dens || []) {
    if (den.dead || far(b, den) >= den.P.denR) continue;
    const k = den.c.echo ? den.c.mul : 1;
    sum ||= { wild: 0, howl: 0, milk: 0, mend: 0 };
    for (const q in sum) sum[q] += (den.P[q] || 0) * k;
  }
  return sum;
};
// How much harder a blow of this beast is.
function fury(m, b, u) {
  const P = b.owner.specs[0].P;
  const den = denOf(b);
  return (1 + (den ? den.wild : 0)) * (P.scent && u && u.hp < u.maxHp * 0.5 ? 1 + P.scent : 1) * (leads(b) ? 1.5 : 1) * (isTrue(b) ? TRUTH.dmg : 1) * (b.member.gift || 1);
}
// ... and how much faster it bites.
function haste(m, b) {
  const p = b.owner;
  const P = p.specs[0].P;
  const den = denOf(b);
  let k = 1 + frenzy(m, p) + (den ? den.howl : 0);
  if (P.swarm) k += 0.1;
  if (P.swarm) for (const q of p.pack.members) if (q.unit && q.unit !== b && q.unit.prey === b.prey) k += P.swarm;
  if (P.alpha && p.pack.members.some((q) => q.unit && leads(q.unit) && far(q.unit, b) < 10)) k += P.alpha;
  return k;
}
// A bite is a hit of its caller's, from where the beast stands.
export function biteCtx(b, P = paramsOf(b.def.attack || NONE)) {
  const p = b.owner;
  return { p, spec: p.specs[b.member.slot] || null, P, slot: b.member.slot, mul: 1, depth: 0, ox: b.x, oy: b.y + b.height * 0.7, oz: b.z, dx: Math.sin(b.yaw), dy: 0, dz: Math.cos(b.yaw), ax: 0, ay: 0, az: 0, deploy: b, from: b, cast: {} };
}
const inReach = (b, u, A) => far(b, u) <= b.radius + u.radius + A.reach + (isTrue(b) ? TRUTH.reach : 0) && Math.abs(u.y - b.y) <= 1.8;
function bite(m, b, u) {
  const A = b.def.attack;
  if (b.atkT > 0 || !inReach(b, u, A)) return;
  if (A.keep && !m.world.los(b.x, b.y + 0.8, b.z, u.x, u.y + u.height * 0.6, u.z)) return;
  const every = A.every / haste(m, b);
  b.atkT = Math.max(0, b.atkT + every);
  b.anim = 4;
  b.animSeq++;
  b.animT = Math.min(0.4, every);
  enrage(b, A.every * TRUTH.bite); // (a faster bite gives rage faster)
  let dmg = A.dmg * fury(m, b, u);
  if (A.ambush && b.sm & M_STEALTH) {
    clearStatus(b, 'stealth');
    dmg *= A.ambush;
    m.fx('shadow_burst', b.owner.id, u.x, u.y + 0.8, u.z, u.x, u.y + 0.8, u.z, 1);
  }
  b.bitT = m.time;
  const c = biteCtx(b);
  const den = denOf(b);
  const strike = (q) => {
    const got = hit(m, c, q, dmg, q.x, q.y + Math.min(1, q.height * 0.5), q.z, 1, b.x, b.z);
    if (den && den.milk && got > 0) healUnit(m, b.owner, got * den.milk, b.owner, 3);
  };
  strike(u);
  const jaws = Math.max(A.jaws || 1, isTrue(b) ? TRUTH.jaws : 1);
  if (jaws < 2) return;
  const buf = m.grab();
  m.query(b.x, b.z, b.radius + A.reach + 2.1, buf);
  let n = 1;
  for (const q of buf) if (n < jaws && q !== u && fair(m, b, q) && inReach(b, q, A)) n++, strike(q);
  m.free(buf);
}

// ---- for his HUD ----------------------------------------------------------------------------------

export function sendPack(m, p) {
  const k = p.pack;
  const q = lit(p);
  const list = k.members;
  const msg = {
    t: 'pack', beasts: list.map((b) => b.id), units: list.map((b) => (b.unit ? b.unit.id : 0)), hp: list.map((b) => (b.unit ? Math.max(1, Math.ceil(b.unit.hp)) : 0)), maxHp: list.map((b) => (b.unit ? b.unit.maxHp : 0)),
    orders: list.map((b) => (b.unit ? b.unit.order : HEEL)), back: list.map((b) => (b.unit ? 0 : Math.ceil(Math.max(0, backAt(p, b, m.time) - m.time)))), rage: p.mastery && p.charId === 'beastcaller' ? list.map((b) => (b.unit && isTrue(b.unit) ? 20 + Math.max(1, Math.ceil(b.unit.trueT)) : Math.floor(b.rage * 20))) : [], light: q && p.charId === 'beastcaller' ? list.indexOf(q) : -1, stay: k.stay,
  };
  const key = JSON.stringify(msg);
  if (key === k.sent) return;
  k.sent = key;
  m.sendTo(p, msg);
}
