// Behaviour of the 213 items added on 26 December (texts and flat stats: shared/data/items.js). The hooks are explained in items.js.
// Short forms: luck = chance on hit, nth = every n-th time, st = status on somebody, me = bonus for the owner, kb = on a kill and when a
// player falls below half health, bang = explosion, zap = chain lightning, fly = seeking projectiles, sting = extra damage to one enemy.
import { LIFE } from '../../shared/constants.js';
import { ITEMS } from '../../shared/data/index.js';
import { burst, chainFrom, compileZone, effectiveCd, repeatCast } from './abilities.js';
import { M_STEALTH, addBarrier, applyStatus, boost, clearStatus, healUnit, hasStatus, hit, isHostile, knock, pullTo } from './combat.js';
import { spawnProjectile, spawnZone } from './entities.js';
import { each, empower, itemCtx, ready, refund } from './itemTools.js';

const rdy = ready;
const dist = (p, u) => Math.hypot(u.x - p.x, u.z - p.z);
const luck = (m, e, k) => m.rng.chance(k * e.proc);
const st = (m, p, u, id, dur, power) => applyStatus(m, u, id, dur, power, p);
const me = (m, p, key, id, dur, power) => boost(m, p, id, key, dur, power);
const heal = (m, p, share) => healUnit(m, p, p.maxHp * share, p);
const later = (m, sec, fn) => m.after(sec, fn);
const fx = (m, p, id, o, size) => m.fx(id, p.id, o.x, o.y, o.z, o.x, o.y, o.z, size);
const back = (m, p, slot, share) => refund(p, slot, effectiveCd(p, slot) * share);
const alive = (u) => !u.dead && (!u.isPlayer || u.life === LIFE.ALIVE);

// Share of maximum health as a barrier; `cap` is the most this item keeps up.
function shield(m, p, share, cap = 1) {
  const room = p.maxHp * cap - p.barrier;
  if (room > 0 && share > 0) addBarrier(m, p, Math.min(room, p.maxHp * share), p);
}
function nth(p, key, k) {
  const c = (p.itemCd[key] || 0) + 1;
  p.itemGoal[key] = k;
  p.itemCd[key] = c >= k ? 0 : c;
  return c >= k;
}
const kb = (fn) => ({ kill: (m, p, e, n) => void (e.depth <= 2 && fn(m, p, e, n)), break: (m, p, e, n) => void fn(m, p, e, n) });
// An enemy close enough that hurt the owner itself, not with burning or a turret.
const foe = (m, p, e, r) => !e.dot && e.tgt && !e.tgt.isDeploy && alive(e.tgt) && isHostile(m, p, e.tgt) && dist(p, e.tgt) <= r;

function sting(m, p, u, power, look) {
  if (!u || u.dead || !(power > 0) || !isHostile(m, p, u)) return;
  if (look === 'chain') m.fx('chain', p.id, u.x, u.y + 14, u.z, u.x, u.y, u.z, 0.6);
  else if (look === 'beam' || look === 'tracer') m.fx(look, p.id, p.x, p.y + 1.3, p.z, u.x, u.y + 1, u.z, 1);
  else if (look) fx(m, p, look, u, 1.5);
  hit(m, itemCtx(p), u, power, u.x, u.y + 1, u.z, 0);
}
function bang(m, p, o, r, power, look) {
  const { x, y, z } = o;
  m.fx(look, p.id, x, y, z, x, y, z, r);
  m.after(0, () => burst(m, itemCtx(p), x, y, z, r, power));
}
function zap(m, p, e, power, jumps) {
  const first = m.nearestHostile(p, e.x, e.y, e.z, 11, [e.tgt]) || e.tgt;
  if (first) chainFrom(m, itemCtx(p), first, e.x, e.y, e.z, power, jumps, 10, 1);
}
// The nearest enemies within r that the owner can see, one or more.
function near(m, p, r, fn, most = 1) {
  const list = [];
  each(m, p, p.x, p.z, r, (u) => !u.isDeploy && !(u.sm & M_STEALTH) && list.push(u));
  list.sort((a, b) => dist(p, a) - dist(p, b));
  let done = 0;
  for (const u of list) {
    if (done >= most) break;
    if (!m.world.los(p.x, p.y + 1.3, p.z, u.x, u.y + u.height * 0.6, u.z)) continue;
    fn(u);
    done++;
  }
  return done;
}
const count = (m, p, r) => near(m, p, r, () => {}, 9);
function pick(m, p, r, value, fn) {
  let best = null;
  near(m, p, r, (u) => (!best || value(u) > value(best)) && (best = u), 99);
  if (best) fn(best);
}
const far = (m, p, r, fn) => pick(m, p, r, (u) => dist(p, u), fn);
const big = (m, p, r, fn) => pick(m, p, r, (u) => u.maxHp, fn);
// A cooldown that only starts once there is somebody to use it on.
function rdyFoe(m, p, key, cd, r, fn) {
  if (m.time < (p.itemCd[key] || 0) || p.sm & M_STEALTH) return;
  if (!near(m, p, r, fn)) return;
  p.itemCd[key] = m.time + cd;
  p.itemPause[key] = cd;
}
// Seeking projectiles that rise from the owner, or from `from`.
const FLIGHT = new Map();
function fly(m, p, projectile, power, target, n = 1, from = p, more = null) {
  const key = projectile + (more ? 'x' : '');
  let P = FLIGHT.get(key);
  if (!P) FLIGHT.set(key, (P = { projectile, speed: 28, range: 60, r: 0.4, homing: 9, ...more }));
  const a = m.rng.next() * 6.283;
  for (let i = 0; i < n; i++) {
    const q = a + (i * 6.283) / n;
    let to = target && !target.dead ? target : m.nearestHostile(p, from.x, from.y + 1, from.z, 26, []);
    if (!to) return;
    const l = more && target ? dist(from, to) || 1 : 0; // aimed straight, not thrown up
    if (l) spawnProjectile(m, itemCtx(p), P, from.x, from.y + 1.4, from.z, (to.x - from.x) / l, (to.y + 0.9 - from.y - 1.4) / l, (to.z - from.z) / l, power, to);
    else spawnProjectile(m, itemCtx(p), P, from.x, from.y + 1.9, from.z, Math.sin(q) * 0.6, 0.8, Math.cos(q) * 0.6, power, to);
  }
}
const ZONES = new Map();
function zone(m, p, o, kind, r, dur, dps, more = null) {
  const key = `${kind}:${r}:${dur}:${more ? 1 : 0}`;
  let P = ZONES.get(key);
  if (!P) ZONES.set(key, (P = compileZone({ zone: kind, r, dur, tick: 0.5, dps: 1, ...more })));
  const c = itemCtx(p);
  c.mul = dps;
  spawnZone(m, c, P, o.x, o.y, o.z);
}
let lilyZone = null;
function lily(m, p, e, n) {
  lilyZone ??= compileZone({ zone: 'sanctuary', r: 5, dur: 5, tick: 0.5, heal: 0.6 });
  const c = itemCtx(p);
  c.mul = n;
  spawnZone(m, c, lilyZone, e.x, e.y, e.z);
}
function mates(m, p, r, fn) {
  for (const q of m.players) if (q.team === p.team && q.life === LIFE.ALIVE && !q.dropping && dist(p, q) <= r) fn(q);
}
const shove = (m, p, r, v) => near(m, p, r, (u) => knock(m, u, p.x, p.z, v), 12);
function freeze(m, p, r, sec) {
  for (const pr of m.projectiles) if (pr.team !== p.team && dist(p, pr) <= r) pr.frozen = m.time + sec;
}

// Way travelled, counted once a second per item. `still`: hardly moved since the last second.
const way = (p, key) => {
  const k = key + '_at';
  const d = p.travelled - (p.itemCd[k] ?? p.travelled);
  p.itemCd[k] = p.travelled;
  return d;
};
const still = (p, key) => {
  const first = p.itemCd[key + '_at'] === undefined;
  return way(p, key) < 0.6 && !first;
};
function walked(p, key, metres) {
  const sum = (p.itemCd[key] || 0) + way(p, key);
  p.itemGoal[key] = metres;
  p.itemCd[key] = sum >= metres ? Math.min(metres, sum - metres) : sum;
  return sum >= metres;
}
function running(p, key, sec) {
  p.itemCd[key] = way(p, key) > 3 ? (p.itemCd[key] || 0) + 1 : 0;
  if (p.itemCd[key] < sec) return false;
  p.itemCd[key] = 0;
  return true;
}

// Per enemy: the first hit on it, hits in a row on the same one, and a growing count that is lost after 4s or on a change of target.
function first(p, key, u) {
  const seen = p.itemCd[key] || (p.itemCd[key] = new Set());
  if (seen.has(u.id)) return false;
  if (seen.size > 200) seen.clear();
  seen.add(u.id);
  return true;
}
function row(p, key, u, k) {
  const r = p.itemCd[key] || (p.itemCd[key] = { id: 0, n: 0 });
  r.n = r.id === u.id ? r.n + 1 : 1;
  r.id = u.id;
  if (r.n < k) return false;
  r.n = 0;
  return true;
}
function stackUp(m, p, key, u, most) {
  const r = p.itemCd[key] || (p.itemCd[key] = { id: 0, n: 0, t: 0 });
  r.n = r.id === u.id && m.time < r.t ? Math.min(most, r.n + 1) : 1;
  r.id = u.id;
  r.t = m.time + 4;
}
const stackOf = (m, p, key, u) => {
  const r = p.itemCd[key];
  return r && r.id === u.id && m.time < r.t ? r.n : 0;
};

function redRibbon(m, p, n) {
  const k = (p.itemCd.red_ribbon = Math.min(8, (p.itemCd.red_ribbon || 0) + 1));
  empower(m, p, 'red_ribbon', 1, 1 + 0.04 * k * n, 1, 10);
}
function glass(m, p, n) {
  const k = (p.itemCd.glass = ((p.itemCd.glass || 0) + 1) % 3);
  if (k === 1) me(m, p, 'stained_glass', 'power', 4, 0.2 * n);
  else if (k === 2) me(m, p, 'stained_glass', 'haste', 4, 0.25 * n);
  else shield(m, p, 0.08 * n);
}
function keg(m, p, power) {
  const at = { x: p.x, y: p.y, z: p.z };
  fx(m, p, 'telegraph', at, 4);
  later(m, 1.2, () => bang(m, p, at, 4, power, 'explode'));
}
function wash(m, p, share) {
  for (const s of ['burn', 'poison', 'bleed', 'chill', 'root', 'vuln', 'weak']) {
    if (!hasStatus(p, s)) continue;
    clearStatus(p, s);
    heal(m, p, share);
  }
}
function spread(m, p, e, r, id, power) {
  const u = m.nearestHostile(p, e.x, e.y, e.z, r, [e.tgt]);
  if (!u) return;
  m.fx('tracer', p.id, e.x, e.y, e.z, u.x, u.y + 1, u.z, 1);
  st(m, p, u, id, 3, power);
}
function harden(m, p, n) {
  p.itemCd.living = m.time < (p.itemCd.livingT || 0) ? Math.min(8, p.itemCd.living + 1) : 1;
  p.itemCd.livingT = m.time + 5;
  me(m, p, 'living_armour', 'armor', 5, 0.03 * p.itemCd.living * n);
}
function angel(m, p) {
  p.hp = p.maxHp * 0.1;
  st(m, p, p, 'invuln', 1.2, 0);
  fx(m, p, 'revive', p, 3);
  return true;
}
const PRISM = [['burn', 3, 0.4], ['chill', 2, 0.35], ['poison', 4, 0.35], ['bleed', 3, 0.35], ['weak', 3, 0.25], ['vuln', 3, 0.2]];
function prism(m, p, u) {
  const [id, dur, power] = m.rng.pick(PRISM);
  st(m, p, u, id, dur, power);
}
function mirrorSeed(m, p) {
  const list = [...p.items.keys()].filter((id) => ITEMS[id].rarity === 'common');
  if (list.length) m.giveItem(p, m.rng.pick(list));
}

export const MORE_HOOKS = {
  tin_whistle: {
    cast: (m, p, e, n) => e.slot === 3 && me(m, p, 'tin_whistle', 'haste', 3, 0.2 * n),
  },
  brass_knuckle: {
    mod: (m, p, u, n) => dist(p, u) < 6 ? 1 + 0.15 * n : 1,
  },
  long_feather: {
    mod: (m, p, u, n) => dist(p, u) > 22 ? 1 + 0.15 * n : 1,
  },
  candle_stub: {
    ...kb((m, p, e, n) => heal(m, p, 0.04 * n)),
  },
  pepper_pouch: {
    hit: (m, p, e, n) => luck(m, e, 0.1 * n) && st(m, p, e.tgt, 'weak', 3, 0.2),
  },
  marble_bag: {
    hurt: (m, p, e, n) => foe(m, p, e, 8) && rdy(m, p, 'marble_bag', 10 / n) && st(m, p, e.tgt, 'root', 0.5, 0),
  },
  bent_nail: {
    hit: (m, p, e, n) => nth(p, 'bent_nail', 8) && sting(m, p, e.tgt, 0.6 * n),
  },
  wool_scarf: {
    second: (m, p, e, n) => hasStatus(p, 'chill') && (clearStatus(p, 'chill'), heal(m, p, 0.02 * n)),
  },
  paper_lantern: {
    mod: (m, p, u, n) => p.hp > p.maxHp * 0.8 ? 1 + 0.09 * n : 1,
  },
  toy_drum: {
    cast: (m, p, e, n) => e.slot === 0 && nth(p, 'toy_drum', 10) && me(m, p, 'toy_drum', 'swift', 3, 0.2 * n),
  },
  river_stone: {
    second: (m, p, e, n) => still(p, 'river_stone') && me(m, p, 'river_stone', 'armor', 1.2, 0.14 * n),
  },
  old_medal: {
    mod: (m, p, u, n) => 1 + (0.04 + 0.004 * p.level) * n,
  },
  rope_coil: {
    hit: (m, p, e, n) => luck(m, e, 0.12 * n) && rdy(m, p, 'rope_coil', 2) && pullTo(m, e.tgt, p.x, p.z, 8, 2.5),
  },
  button_box: {
    mod: (m, p, u, n) => 1 + Math.min(0.12, p.items.size * 0.01) * n,
  },
  cork_charm: {
    guard: (m, p, s, a, n) => a > p.maxHp * 0.2 ? a * Math.pow(0.75, n) : a,
  },
  clay_whale: {
    heal: (m, p, e, n) => shield(m, p, 0.25 * n * e.dealt / p.maxHp, 0.12 * n),
  },
  penny_jar: {
    kill: (m, p, e, n) => m.giveGold(p, 3 * n),
  },
  flint_chip: {
    crit: (m, p, e, n) => st(m, p, e.tgt, 'burn', 3, 0.2 * n),
  },
  frog_bone: {
    cast: (m, p, e, n) => e.slot === 2 && zone(m, p, p, 'poison', 3, 3, 0.4 * n),
  },
  blue_ribbon: {
    cast: (m, p, e, n) => e.slot === 1 && empower(m, p, 'blue_ribbon', 0, 1 + 0.25 * n, 1, 6),
  },
  red_ribbon: {
    hit: (m, p, e, n) => e.slot === 0 && redRibbon(m, p, n),
    cast: (m, p, e, n) => e.slot === 1 && (p.itemCd.red_ribbon = 0),
  },
  acorn: {
    level: (m, p, e, n) => shield(m, p, 0.12 * n),
  },
  moth_jar: {
    hit: (m, p, e, n) => luck(m, e, 0.12) && fly(m, p, 'wisp_flame', 0.45 * n, e.tgt),
  },
  snail_shell: {
    hurt: (m, p, e, n) => rdy(m, p, 'snail_shell', 6) && me(m, p, 'snail_shell', 'armor', 2.5, 0.15 * n),
  },
  cat_whisker: {
    guard: (m, p, s, a, n) => s && m.rng.chance(Math.min(0.25, 0.01 + 0.05 * n)) ? 0 : a,
  },
  smooth_pebble: {
    mod: (m, p, u, n) => m.time - (u.lastHurt ?? -99) > 5 ? 1 + 0.2 * n : 1,
  },
  rain_hat: {
    second: (m, p, e, n) => ['burn', 'poison', 'bleed'].some((s) => hasStatus(p, s)) && rdy(m, p, 'rain_hat', 5 / n) && ['burn', 'poison', 'bleed'].forEach((s) => clearStatus(p, s)),
  },
  pot_lid: {
    ...kb((m, p, e, n) => shield(m, p, 0.06 * n)),
  },
  tuning_fork: {
    hit: (m, p, e, n) => nth(p, 'tuning_fork', 6) && zap(m, p, e, 0.4 * n, 1),
  },
  sewing_kit: {
    second: (m, p, e, n) => p.hp < p.maxHp / 2 && heal(m, p, 0.008 * n),
  },
  spare_key: {
    chest: (m, p, e, n) => (shield(m, p, 0.15 * n), m.giveXp(p, 6 * n)),
  },
  lead_boots: {
    mod: (m, p, u, n) => p.grounded ? 1 + 0.08 * n : 1,
  },
  kite_tail: {
    cast: (m, p, e, n) => e.slot === 2 && me(m, p, 'kite_tail', 'haste', 2, 0.25 * n),
  },
  cinnamon_stick: {
    ...kb((m, p, e, n) => me(m, p, 'cinnamon_stick', 'swift', 5, 0.15 * n)),
  },
  rusty_spur: {
    hurt: (m, p, e, n) => rdy(m, p, 'rusty_spur', 5) && me(m, p, 'rusty_spur', 'haste', 2, 0.22 * n),
  },
  beetle_case: {
    mod: (m, p, u, n) => p.barrier > 1 ? 1 + 0.1 * n : 1,
  },
  pinch_of_salt: {
    mod: (m, p, u, n) => hasStatus(u, 'burn') || hasStatus(u, 'bleed') || hasStatus(u, 'poison') ? 1 + 0.14 * n : 1,
  },
  snow_globe: {
    mod: (m, p, u, n) => hasStatus(u, 'chill') || hasStatus(u, 'root') || hasStatus(u, 'stun') ? 1 + 0.14 * n : 1,
  },
  message_in_a_bottle: {
    cast: (m, p, e, n) => e.slot === 1 && refund(p, 3, n),
  },
  tea_tin: {
    second: (m, p, e, n) => m.time - p.lastFight > 7 && heal(m, p, 0.03 * n),
  },
  weathervane: {
    mod: (m, p, u, n) => Math.abs(u.y - p.y) > 2 ? 1 + 0.12 * n : 1,
  },
  ink_pot: {
    crit: (m, p, e, n) => st(m, p, e.tgt, 'weak', 2.5, Math.min(0.4, 0.15 * n)),
  },
  torn_ticket: {
    cast: (m, p, e, n) => e.slot !== 0 && m.rng.chance(0.12 * n) && back(m, p, e.slot, 0.5),
  },
  goose_feather: {
    mod: (m, p, u, n) => p.grounded ? 1 : 1 + 0.14 * n,
  },
  dull_razor: {
    hit: (m, p, e, n) => luck(m, e, 0.12 * n) && st(m, p, e.tgt, 'bleed', 3, 0.2),
  },
  sticky_honey: {
    hit: (m, p, e, n) => dist(p, e.tgt) > 18 && st(m, p, e.tgt, 'chill', 1.5, Math.min(0.4, 0.18 * n)),
  },
  lump_of_coal: {
    ...kb((m, p, e, n) => zone(m, p, e, 'fire', 3, 3, 0.5 * n)),
  },
  horseshoe_nail: {
    hurt: (m, p, e, n) => !e.dot && e.tgt && nth(p, 'horseshoe_nail', 6) && sting(m, p, e.tgt, 0.8 * n),
  },
  prayer_beads: {
    second: (m, p, e, n) => mates(m, p, 10, (q) => healUnit(m, q, q.maxHp * 0.004 * n, p)),
  },
  wind_chime: {
    second: (m, p, e, n) => walked(p, 'wind_chime', 30) && shield(m, p, 0.04 * n, 0.12 * n),
  },
  splinter_quiver: {
    cast: (m, p, e, n) => e.slot === 0 && nth(p, 'splinter_quiver', 5) && fly(m, p, 'arrow', 0.45 * n, null, 3),
  },
  viper_ring: {
    hit: (m, p, e, n) => luck(m, e, 0.25) && st(m, p, e.tgt, 'poison', 3, 0.25 * n),
  },
  smiths_tongs: {
    hit: (m, p, e, n) => hasStatus(e.tgt, 'burn') && st(m, p, e.tgt, 'vuln', 3, 0.12 * n),
  },
  drowned_bell: {
    cast: (m, p, e, n) => e.slot === 3 && (bang(m, p, p, 7, 1.3 * n, 'water_burst'), shove(m, p, 7, 9)),
  },
  tinkers_goggles: {
    crit: (m, p, e, n) => refund(p, 1, 0.4 * n),
  },
  bramble_coat: {
    hurt: (m, p, e, n) => foe(m, p, e, 7) && st(m, p, e.tgt, 'bleed', 3, 0.15 * n),
  },
  raven_skull: {
    mod: (m, p, u, n) => u.hp < u.maxHp * 0.4 ? 1 + 0.22 * n : 1,
  },
  comet_chain: {
    hit: (m, p, e, n) => nth(p, 'comet_chain', 12) && later(m, 0.5, () => bang(m, p, e.tgt, 3, 1.3 * n, 'fire_burst')),
  },
  whale_oil_lamp: {
    second: (m, p, e, n) => near(m, p, 9, (u) => st(m, p, u, 'burn', 1.6, 0.25 * n)),
  },
  clockwork_mouse: {
    second: (m, p, e, n) => rdyFoe(m, p, 'clockwork_mouse', 6, 18, (u) => fly(m, p, 'chip', 1.1 * n, u)),
  },
  salamander_tail: {
    hurt: (m, p, e, n) => p.hp < p.maxHp / 2 && rdy(m, p, 'salamander_tail', 15) && zone(m, p, p, 'fire', 5, 4, 0.9 * n),
  },
  knights_garter: {
    second: (m, p, e, n) => count(m, p, 10) > 1 && me(m, p, 'knights_garter', 'armor', 1.3, 0.18 * n),
  },
  duelists_glove: {
    second: (m, p, e, n) => count(m, p, 14) === 1 && me(m, p, 'duelists_glove', 'power', 1.3, 0.18 * n),
  },
  pocket_storm: {
    second: (m, p, e, n) => rdyFoe(m, p, 'pocket_storm', 9, 20, (u) => zone(m, p, u, 'storm', 3.5, 3, 0.6 * n)),
  },
  honeycomb: {
    heal: (m, p, e, n) => mates(m, p, 12, (q) => q !== p && rdy(m, p, 'honeycomb' + q.id, 0.4) && healUnit(m, q, e.dealt * 0.5 * n, p)),
    second: (m, p, e, n) => heal(m, p, 0.004 * n),
  },
  iron_lung: {
    cast: (m, p, e, n) => e.slot === 2 && heal(m, p, 0.06 * n),
  },
  twisted_fork: {
    hit: (m, p, e, n) => luck(m, e, 0.14) && sting(m, p, e.tgt, 0.7 * n),
  },
  glacier_tooth: {
    hit: (m, p, e, n) => hasStatus(e.tgt, 'chill') && rdy(m, p, 'glacier' + e.tgt.id, 2) && (sting(m, p, e.tgt, 0.55 * n), fx(m, p, 'frost_burst', e.tgt, 1.5)),
  },
  wolf_whistle: {
    second: (m, p, e, n) => running(p, 'wolf_whistle', 3) && empower(m, p, 'wolf_whistle', 0, 1 + 0.6 * n, 1, 5),
  },
  vampire_moth: {
    crit: (m, p, e, n) => rdy(m, p, 'vampire_moth', 0.5) && heal(m, p, 0.015 * n),
  },
  gamblers_knot: {
    mod: (m, p, u, n) => 0.9 + m.rng.next() * 0.45 * (0.7 + 0.3 * n),
  },
  stained_glass: {
    hit: (m, p, e, n) => nth(p, 'stained_glass', 7) && glass(m, p, n),
  },
  anchor_locket: {
    second: (m, p, e, n) => (hasStatus(p, 'root') || hasStatus(p, 'stun')) && rdy(m, p, 'anchor_locket', 5) && (shield(m, p, 0.12 * n), me(m, p, 'anchor_locket', 'power', 4, 0.2 * n)),
  },
  mole_claw: {
    hit: (m, p, e, n) => first(p, 'mole_claw', e.tgt) && (st(m, p, e.tgt, 'chill', 2.5, 0.45), sting(m, p, e.tgt, 0.6 * n)),
  },
  powder_horn: {
    cast: (m, p, e, n) => e.slot === 1 && keg(m, p, 1.2 * n),
  },
  cuckoo_clock: {
    second: (m, p, e, n) => rdy(m, p, 'cuckoo_clock', 20) && [1, 2, 3].forEach((s) => refund(p, s, 2 * n)),
  },
  pearl_divers_knife: {
    mod: (m, p, u, n) => u.barrier > 1 ? 1 + 0.3 * n : 1,
    crit: (m, p, e, n) => e.tgt.barrier > 1 && (e.tgt.barrier *= 0.67),
  },
  fire_drill: {
    hit: (m, p, e, n) => row(p, 'fire_drill', e.tgt, 5) && bang(m, p, e.tgt, 3, 0.9 * n, 'fire_burst'),
  },
  smoke_pellet: {
    hurt: (m, p, e, n) => p.hp < p.maxHp * 0.4 && rdy(m, p, 'smoke_pellet', 30 / n) && (st(m, p, p, 'stealth', 2.5, 0), fx(m, p, 'shadow_burst', p, 3)),
  },
  blood_orange: {
    ...kb((m, p, e, n) => applyStatus(m, p, 'regen', 3, (p.maxHp * 0.023 * n) / p.dmg, p)),
  },
  tide_table: {
    second: (m, p, e, n) => Math.floor(m.time / 6) % 2 ? me(m, p, 'tide_table', 'armor', 1.3, 0.14 * n) : me(m, p, 'tide_table', 'power', 1.3, 0.15 * n),
  },
  paper_swallow: {
    guard: (m, p, s, a, n) => p.grounded ? a : a * Math.pow(0.85, n),
  },
  sappers_fuse: {
    hit: (m, p, e, n) => (hasStatus(e.tgt, 'root') || hasStatus(e.tgt, 'stun') || hasStatus(e.tgt, 'chill')) && rdy(m, p, 'sappers_fuse', 4) && later(m, 1, () => bang(m, p, e.tgt, 3, n, 'explode')),
  },
  swallows_nest: {
    second: (m, p, e, n) => rdyFoe(m, p, 'swallows_nest', 3, 16, (u) => fly(m, p, 'dove', 0.35 * n, u, 2)),
  },
  jade_turtle: {
    second: (m, p, e, n) => still(p, 'jade_turtle') && heal(m, p, 0.012 * n),
  },
  old_war_map: {
    hit: (m, p, e, n) => dist(p, e.tgt) > 25 && st(m, p, e.tgt, 'vuln', 3, 0.15 * n),
  },
  merchants_scale: {
    second: (m, p, e, n) => me(m, p, 'merchants_scale', 'armor', 1.3, Math.min(0.15, p.gold / 6000) * n),
  },
  beggars_bowl: {
    mod: (m, p, u, n) => p.gold < 40 ? 1 + 0.15 * n : 1,
    kill: (m, p, e, n) => p.gold < 40 && m.giveGold(p, 6 * n),
  },
  copper_wasp: {
    hit: (m, p, e, n) => luck(m, e, 0.15) && (fly(m, p, 'spark', 0.6 * n, e.tgt), st(m, p, e.tgt, 'weak', 2, 0.15)),
  },
  bone_flute: {
    cast: (m, p, e, n) => e.slot === 3 && mates(m, p, 14, (q) => healUnit(m, q, q.maxHp * 0.08 * n, p)),
  },
  sandglass_vial: {
    hurt: (m, p, e, n) => foe(m, p, e, 30) && rdy(m, p, 'sandglass_vial', 6) && (st(m, p, e.tgt, 'chill', 2, 0.3), freeze(m, p, 10, 0.6)),
  },
  spiked_collar: {
    second: (m, p, e, n) => (p.itemCd.collar = Math.min(5, count(m, p, 9))),
    mod: (m, p, u, n) => 1 + 0.06 * n * (p.itemCd.collar || 0),
  },
  firework: {
    crit: (m, p, e, n) => luck(m, e, 0.2) && fly(m, p, 'rocket', 0.4 * n, e.tgt, 3),
  },
  moss_heart: {
    second: (m, p, e, n) => m.time - p.lastHurt > 5 && heal(m, p, 0.006 * n),
  },
  bottled_echo: {
    cast: (m, p, e, n) => e.slot === 1 && nth(p, 'bottled_echo', 2) && repeatCast(m, p, 1, Math.min(1.2, 0.75 * n), 0.3 + e.spec.P.windup),
  },
  woven_shield: {
    hit: (m, p, e, n) => e.slot === 3 && shield(m, p, (e.dealt * 0.2 * n) / p.maxHp, 0.15 * n),
  },
  night_cap: {
    second: (m, p, e, n) => m.time - p.lastFight > 5 && empower(m, p, 'night_cap', 0, 1 + 0.7 * n, 1, 3),
  },
  split_arrowhead: {
    hit: (m, p, e, n) => dist(p, e.tgt) > 15 && rdy(m, p, 'split_arrowhead', 1) && fly(m, p, 'nail', 0.3 * n, m.nearestHostile(p, e.x, e.y, e.z, 14, [e.tgt]) || e.tgt, 2, e),
  },
  leaky_battery: {
    cast: (m, p, e, n) => e.slot !== 0 && near(m, p, 10, (u) => sting(m, p, u, 1.1 * n, 'chain'), 3),
  },
  hot_potato: {
    hit: (m, p, e, n) => rdy(m, p, 'hot_potato', 10) && later(m, 2, () => bang(m, p, e.tgt, 3.5, 2 * n, 'explode')),
  },
  sleepy_poppy: {
    hit: (m, p, e, n) => nth(p, 'sleepy_poppy', Math.max(5, 10 - n)) && st(m, p, e.tgt, 'stun', 0.5, 0),
  },
  steel_rose: {
    mod: (m, p, u, n) => p.hp > p.maxHp - 1 ? 1 + 0.16 * n : 1,
    guard: (m, p, s, a, n) => p.hp < p.maxHp - 1 ? a * Math.pow(0.94, n) : a,
  },
  magpie_feather: {
    hit: (m, p, e, n) => e.proc > 0.2 && (st(m, p, e.tgt, 'chill', 2, 0.12 * n), me(m, p, 'magpie_feather', 'haste', 2, 0.12 * n)),
  },
  loaded_spoon: {
    cast: (m, p, e, n) => e.slot === 2 && near(m, p, 22, (u) => fly(m, p, 'rock', 1.2 * n, u)),
  },
  cracked_mirror: {
    hurt: (m, p, e, n) => !e.dot && e.tgt && m.rng.chance(0.15) && sting(m, p, e.tgt, Math.min(1.5, e.dealt / p.dmg) * n),
  },
  miners_helmet: {
    crit: (m, p, e, n) => bang(m, p, e.tgt, 3, Math.min(1.2, (0.25 * e.dealt) / p.dmg) * n, 'explode'),
  },
  witch_hazel: {
    cast: (m, p, e, n) => e.slot === 3 && wash(m, p, 0.03 * n),
  },
  travelling_cloak: {
    second: (m, p, e, n) => walked(p, 'travelling_cloak', 60) && st(m, p, p, 'stealth', 1.5, 0),
  },
  bellows: {
    hit: (m, p, e, n) => hasStatus(e.tgt, 'burn') && (st(m, p, e.tgt, 'burn', 2.5, 0.2), sting(m, p, e.tgt, 0.18 * n * Math.min(1, e.proc))),
  },
  grave_lily: {
    ...kb((m, p, e, n) => lily(m, p, e, n)),
  },
  fisher_kings_hook: {
    cast: (m, p, e, n) => e.slot === 3 && near(m, p, 16, (u) => (pullTo(m, u, p.x, p.z, 16, 3), st(m, p, u, 'chill', 2, 0.3), sting(m, p, u, 0.4 * n))),
  },
  four_leaf_pin: {
    hit: (m, p, e, n) => luck(m, e, 0.12 * n) && (st(m, p, e.tgt, 'vuln', 2, 0.1), refund(p, 1, 0.5)),
  },
  brass_beak: {
    hit: (m, p, e, n) => stackUp(m, p, 'brass_beak', e.tgt, 8),
    mod: (m, p, u, n) => 1 + 0.03 * n * stackOf(m, p, 'brass_beak', u),
  },
  letter_opener: {
    hit: (m, p, e, n) => m.time - (p.itemCd.opener || -99) > 6 && me(m, p, 'letter_opener', 'swift', 4, 0.3 * n),
    second: (m, p, e, n) => m.time - p.lastFight < 1.2 && (p.itemCd.opener = m.time),
  },
  beehive_helm: {
    hurt: (m, p, e, n) => !e.dot && rdy(m, p, 'beehive_helm', 4) && fly(m, p, 'spark', 0.45 * n, null, 5),
  },
  molten_heart: {
    second: (m, p, e, n) => rdyFoe(m, p, 'molten_heart', 4, 6, () => (bang(m, p, p, 6, 1.1 * n, 'fire_burst'), near(m, p, 6, (u) => st(m, p, u, 'burn', 3, 0.2), 8))),
  },
  kingfisher: {
    cast: (m, p, e, n) => e.slot === 2 && bang(m, p, p, 5, 1.6 * n, 'water_burst'),
  },
  iron_choir: {
    second: (m, p, e, n) => mates(m, p, 14, (q) => (boost(m, q, 'armor', 'iron_choir', 1.3, 0.14 * n), boost(m, q, 'power', 'iron_choir', 1.3, 0.1 * n))),
  },
  black_candle: {
    mod: (m, p, u, n) => 1 + 0.28 * n,
    second: (m, p, e, n) => m.time - p.lastFight < 3 && p.hp > p.maxHp * 0.2 && (p.hp -= p.maxHp * 0.01),
  },
  thunder_drum: {
    cast: (m, p, e, n) => e.slot === 0 && nth(p, 'thunder_drum', 7) && near(m, p, 10, (u) => sting(m, p, u, 0.9 * n, 'chain'), 8),
  },
  shark_tooth_necklace: {
    mod: (m, p, u, n) => hasStatus(u, 'bleed') ? 1 + 0.25 * n : 1,
    crit: (m, p, e, n) => st(m, p, e.tgt, 'bleed', 3, 0.3 * n),
  },
  winter_crown: {
    hit: (m, p, e, n) => nth(p, 'winter_crown', 5) && (st(m, p, e.tgt, 'root', 0.7, 0), bang(m, p, e.tgt, 3.5, 0.8 * n, 'frost_burst')),
  },
  plague_doctor: {
    ...kb((m, p, e, n) => zone(m, p, e, 'poison', 6, 5, 0.6 * n)),
    hit: (m, p, e, n) => luck(m, e, 0.2) && st(m, p, e.tgt, 'poison', 4, 0.25),
  },
  marching_band: {
    second: (m, p, e, n) => (p.itemCd.band = still(p, 'marching_band') ? 0 : Math.min(8, (p.itemCd.band || 0) + 1)),
    mod: (m, p, u, n) => 1 + 0.04 * n * (p.itemCd.band || 0),
  },
  snipers_monocle: {
    crit: (m, p, e, n) => dist(p, e.tgt) > 20 && sting(m, p, e.tgt, 0.8 * n),
  },
  rubber_boots: {
    cast: (m, p, e, n) => e.slot === 2 && rdy(m, p, 'rubber_boots', 5 / n) && st(m, p, p, 'invuln', 0.5, 0),
  },
  storm_kite: {
    second: (m, p, e, n) => !p.grounded && near(m, p, 18, (u) => sting(m, p, u, 0.9 * n, 'chain')),
    mod: (m, p, u, n) => p.grounded ? 1 : 1 + 0.1 * n,
  },
  ghost_lantern: {
    ...kb((m, p, e, n) => fly(m, p, 'wisp_flame', 0.8 * n, null, 4, e)),
  },
  blood_contract: {
    cast: (m, p, e, n) => e.slot !== 0 && p.hp > p.maxHp * 0.15 && near(m, p, 18, (u) => ((p.hp -= p.maxHp * 0.04), sting(m, p, u, 1.1 * n, 'blood'))),
  },
  volcanic_glass: {
    crit: (m, p, e, n) => nth(p, 'volcanic_glass', 3) && fly(m, p, 'ember', 0.55 * n, null, 4, e),
  },
  tortoise_oath: {
    guard: (m, p, s, a, n) => a > p.maxHp * 0.3 && rdy(m, p, 'tortoise_oath', 12) ? (later(m, 0.1, () => shield(m, p, 0.2 * n)), a * 0.5) : a,
  },
  spiral_seed: {
    hit: (m, p, e, n) => luck(m, e, 0.12) && rdy(m, p, 'spiral_seed', 1.5) && zone(m, p, e.tgt, 'whirlpool', 4, 2.5, 0.7 * n, { pull: 7 }),
  },
  last_bell: {
    mod: (m, p, u, n) => u.hp < u.maxHp * 0.3 ? 1 + 0.45 * n : 1,
  },
  war_paint: {
    ...kb((m, p, e, n) => me(m, p, 'war_paint', 'power', 6, 0.35 * n)),
  },
  living_armour: {
    hurt: (m, p, e, n) => !e.dot && harden(m, p, n),
  },
  meteor_whistle: {
    cast: (m, p, e, n) => e.slot === 3 && near(m, p, 22, (u) => later(m, 0.7, () => bang(m, p, u, 3.5, 1.2 * n, 'fire_burst')), 3),
  },
  puppet_strings: {
    hit: (m, p, e, n) => (hasStatus(e.tgt, 'chill') || hasStatus(e.tgt, 'root') || hasStatus(e.tgt, 'stun')) && (st(m, p, e.tgt, 'weak', 3, 0.25), st(m, p, e.tgt, 'vuln', 3, 0.12 * n)),
  },
  second_shadow_ring: {
    crit: (m, p, e, n) => later(m, 0.5, () => sting(m, p, e.tgt, 0.9 * n, 'shadow_burst')),
  },
  sun_dial: {
    second: (m, p, e, n) => m.time % 12 < 4 && me(m, p, 'sun_dial', 'power', 1.3, 0.45 * n),
  },
  barrel_organ: {
    cast: (m, p, e, n) => (p.itemCd.organ = [0, 1, 2, 3].filter((s) => s === e.slot || m.time - p.castAt[s] < 6).length - 1, p.itemCd.organT = m.time + 6),
    mod: (m, p, u, n) => m.time < (p.itemCd.organT || 0) ? 1 + 0.12 * n * p.itemCd.organ : 1,
  },
  frozen_clock: {
    hurt: (m, p, e, n) => !e.dot && rdy(m, p, 'frozen_clock', 5 / n) && (freeze(m, p, 12, 1), near(m, p, 12, (u) => st(m, p, u, 'chill', 2, 0.3), 12), fx(m, p, 'freeze_shots', p, 12)),
  },
  gut_string_bow: {
    cast: (m, p, e, n) => e.slot === 0 && nth(p, 'gut_string_bow', 8) && near(m, p, 40, (u) => fly(m, p, 'heavy_arrow', 2.6 * n, u, 1, p, { pierce: 5, homing: 3 })),
  },
  ash_phoenix_feather: {
    hurt: (m, p, e, n) => p.hp < p.maxHp * 0.3 && rdy(m, p, 'ash_phoenix_feather', 45 / n) && (heal(m, p, 0.25), fx(m, p, 'fire_burst', p, 7), near(m, p, 7, (u) => st(m, p, u, 'burn', 3, 0.4), 12)),
  },
  crown_of_thorns: {
    hurt: (m, p, e, n) => !e.dot && e.tgt && rdy(m, p, 'crown_thorns' + e.tgt.id, 1) && sting(m, p, e.tgt, 0.55 * n, 'tracer'),
  },
  ravenous_purse: {
    ...kb((m, p, e, n) => (p.itemCd.purse = Math.min(20, (p.itemCd.purse || 0) + 1))),
    mod: (m, p, u, n) => 1 + 0.015 * n * (p.itemCd.purse || 0),
  },
  alchemists_still: {
    hit: (m, p, e, n) => (luck(m, e, 0.15) && st(m, p, e.tgt, 'burn', 3, 0.2), luck(m, e, 0.15) && st(m, p, e.tgt, 'chill', 3, 0.25), hasStatus(e.tgt, 'burn') && hasStatus(e.tgt, 'chill') && rdy(m, p, 'alchemists_still', 3) && bang(m, p, e.tgt, 4, 1.4 * n, 'water_burst')),
  },
  lighthouse_lens: {
    second: (m, p, e, n) => rdy(m, p, 'lighthouse_lens', 7) && far(m, p, 45, (u) => (sting(m, p, u, 2 * n, 'beam'), st(m, p, u, 'vuln', 4, 0.15))),
  },
  matched_pistols: {
    hit: (m, p, e, n) => {
      if (e.slot === 1 && !e.dot) sting(m, p, e.tgt, ((0.2 * e.dealt) / p.dmg) * n);
      else if (e.slot === 0 && luck(m, e, 0.25 * n) && rdy(m, p, 'matched_pistols', 2)) back(m, p, 1, 1);
    },
  },
  titans_knuckle: {
    hit: (m, p, e, n) => nth(p, 'titans_knuckle', 6) && (sting(m, p, e.tgt, 1.5 * n, 'slam'), knock(m, e.tgt, p.x, p.z, 13)),
  },
  tidal_drum: {
    second: (m, p, e, n) => rdyFoe(m, p, 'tidal_drum', 8, 9, () => (bang(m, p, p, 9, n, 'water_burst'), near(m, p, 9, (u) => st(m, p, u, 'chill', 2, 0.4), 12))),
  },
  phantom_ink: {
    cast: (m, p, e, n) => e.slot === 2 && (st(m, p, p, 'stealth', 1, 0), later(m, 1, () => me(m, p, 'phantom_ink', 'power', 3, 0.4 * n))),
  },
  spite_doll: {
    hit: (m, p, e, n) => (p.itemCd.doll = e.tgt),
    hurt: (m, p, e, n) => p.itemCd.doll && !p.itemCd.doll.dead && sting(m, p, p.itemCd.doll, Math.min(1.5, (0.25 * e.dealt) / p.dmg) * n),
  },
  rooted_heart: {
    overheal: (m, p, e, n) => near(m, p, 8, (u) => rdy(m, p, 'rooted_heart', 6) && st(m, p, u, 'root', 0.8, 0)),
  },
  dragon_bellows: {
    hit: (m, p, e, n) => e.slot === 0 && hasStatus(e.tgt, 'burn') && spread(m, p, e, 10, 'burn', 0.25 * n),
    crit: (m, p, e, n) => st(m, p, e.tgt, 'burn', 3, 0.2),
  },
  orbiting_saws: {
    second: (m, p, e, n) => near(m, p, 4.5, (u) => sting(m, p, u, 0.55 * n), 8),
  },
  sapphire_scarab: {
    hit: (m, p, e, n) => shield(m, p, 0.006 * n * Math.min(1, e.proc), 0.16 * n),
  },
  dream_catcher: {
    hurt: (m, p, e, n) => foe(m, p, e, 40) && m.rng.chance(0.2 * n) && rdy(m, p, 'dream_catcher', 5) && st(m, p, e.tgt, 'stun', 0.8, 0),
  },
  pocket_volcano: {
    hit: (m, p, e, n) => nth(p, 'pocket_volcano', 14) && (zone(m, p, e.tgt, 'firestorm', 4, 4, n), fx(m, p, 'fire_burst', e.tgt, 4)),
  },
  relay_baton: {
    cast: (m, p, e, n) => e.slot === 1 ? back(m, p, 2, 0.25 * n) : e.slot === 2 ? back(m, p, 3, 0.15 * n) : e.slot === 3 && back(m, p, 1, 1),
  },
  hungry_ghost: {
    ...kb((m, p, e, n) => applyStatus(m, p, 'regen', 3, (p.maxHp * 0.05 * n) / p.dmg, p)),
  },
  chest_mimic: {
    chest: (m, p, e, n) => (fly(m, p, 'coin', 0.9 * n, null, 6), me(m, p, 'chest_mimic', 'power', 10, 0.3 * n)),
  },
  golden_compass: {
    level: (m, p, e, n) => bang(m, p, p, 10, 2.5 * n, 'explode'),
  },
  weighted_net: {
    hit: (m, p, e, n) => e.slot === 1 && rdy(m, p, 'weighted_net', 4 / n) && st(m, p, e.tgt, 'root', 0.6, 0),
  },
  emerald_eel: {
    hit: (m, p, e, n) => luck(m, e, 0.2) && zap(m, p, e, 0.35 * n, 4),
  },
  worldserpent_coil: {
    hit: (m, p, e, n) => nth(p, 'worldserpent_coil', 5) && (st(m, p, e.tgt, 'poison', 5, 0.6 * n), fx(m, p, 'poison_burst', e.tgt, 2)),
  },
  heart_of_the_storm: {
    second: (m, p, e, n) => near(m, p, 16, (u) => sting(m, p, u, 0.7 * n, 'chain'), 3),
  },
  colossus_heart: {
    hit: (m, p, e, n) => e.proc > 0.2 && sting(m, p, e.tgt, ((p.maxHp * 0.008) / p.dmg) * n),
  },
  last_star: {
    second: (m, p, e, n) => rdy(m, p, 'last_star', 15) && big(m, p, 40, (u) => (fx(m, p, 'telegraph', u, 6), later(m, 1, () => bang(m, p, u, 6, 6 * n, 'fire_burst')))) || 0,
  },
  moonlit_blade: {
    cast: (m, p, e, n) => e.slot === 0 && near(m, p, 24, (u) => fly(m, p, 'shadow_bolt', 0.48 * n, u)),
  },
  kings_ransom: {
    mod: (m, p, u, n) => p.barrier > 1 ? 1 + 0.35 * n : 1,
    ...kb((m, p, e, n) => shield(m, p, 0.18 * n)),
    second: (m, p, e, n) => m.time - p.lastHurt > 6 && shield(m, p, 0.05, 0.1),
  },
  clockmakers_eye: {
    cast: (m, p, e, n) => e.slot !== 0 && m.rng.chance(Math.min(0.7, 0.35 * n)) && (back(m, p, e.slot, 1), fx(m, p, 'buff', p, 1)),
  },
  ocean_in_a_bottle: {
    cast: (m, p, e, n) => e.slot === 3 && (zone(m, p, p, 'tide', 9, 5, 1.2 * n, { onTick: [{ do: 'status', id: 'chill', dur: 1, power: 0.35 }] }), applyStatus(m, p, 'regen', 5, (p.maxHp * 0.03 * n) / p.dmg, p)),
  },
  wrath_engine: {
    hit: (m, p, e, n) => e.proc > 0.2 && (p.itemCd.wrath = m.time < (p.itemCd.wrathT || 0) ? Math.min(24, p.itemCd.wrath + 1) : 1, p.itemCd.wrathT = m.time + 4),
    mod: (m, p, u, n) => m.time < (p.itemCd.wrathT || 0) ? 1 + 0.025 * n * p.itemCd.wrath : 1,
  },
  phoenix_quill: {
    crit: (m, p, e, n) => st(m, p, e.tgt, 'burn', 3, 0.6 * n),
    ...kb((m, p, e, n) => heal(m, p, 0.08 * n)),
  },
  singularity_stone: {
    hit: (m, p, e, n) => nth(p, 'singularity_stone', 10) && zone(m, p, e.tgt, 'gravity', 9, 2, n, { pull: 13 }),
  },
  mountain_king: {
    hurt: (m, p, e, n) => !e.dot && nth(p, 'mountain_king', 4) && (bang(m, p, p, 8, 2.1 * n, 'slam'), shove(m, p, 8, 12)),
  },
  thousand_needles: {
    hit: (m, p, e, n) => e.slot === 0 && e.proc > 0.2 && rdy(m, p, 'thousand_needles', 0.25) && fly(m, p, 'nail', 0.28 * n, null, 2),
  },
  everburning_crown: {
    second: (m, p, e, n) => near(m, p, 10, (u) => st(m, p, u, 'burn', 1.6, 0.5 * n), 10),
    mod: (m, p, u, n) => hasStatus(u, 'burn') ? 1 + 0.2 * n : 1,
  },
  absolute_zero: {
    hit: (m, p, e, n) => row(p, 'absolute_zero', e.tgt, 3) && rdy(m, p, 'zero' + e.tgt.id, 10) && (st(m, p, e.tgt, 'stun', 1, 0), fx(m, p, 'frost_burst', e.tgt, 3), later(m, 1, () => sting(m, p, e.tgt, 1.6 * n, 'frost_burst'))),
  },
  fates_scissors: {
    hit: (m, p, e, n) => !e.tgt.boss && !e.tgt.isDeploy && luck(m, e, 0.06 * n) && sting(m, p, e.tgt, Math.min(8, (e.tgt.hp * 0.2) / p.dmg), 'cull'),
  },
  astral_twin: {
    cast: (m, p, e, n) => e.slot === 1 && repeatCast(m, p, 1, 0.7 * n, 0.4 + e.spec.P.windup),
  },
  vulture_king: {
    mod: (m, p, u, n) => 1 + 0.8 * n * (1 - u.hp / u.maxHp),
  },
  angels_debt: {
    death: (m, p, e, n) => rdy(m, p, 'angels_debt', 60) && angel(m, p),
  },
  leviathans_maw: {
    overheal: (m, p, e, n) => shield(m, p, (e.dealt * n) / p.maxHp, 0.35),
  },
  infinity_knot: {
    cast: (m, p, e, n) => e.slot !== 0 && [1, 2, 3].forEach((s) => s !== e.slot && refund(p, s, 1.8 * n)),
  },
  doomsday_clock: {
    second: (m, p, e, n) => rdyFoe(m, p, 'doomsday_clock', 20, 18, () => bang(m, p, p, 18, 3.5 * n, 'explode')),
  },
  seven_league_boots: {
    mod: (m, p, u, n) => Math.hypot(p.vx || 0, p.vz || 0) > 7 ? 1 + 0.15 * n : 1,
  },
  rainbow_prism: {
    hit: (m, p, e, n) => luck(m, e, 0.3 * n) && prism(m, p, e.tgt),
  },
  hydra_tooth: {
    ...kb((m, p, e, n) => fly(m, p, 'rocket', 0.6 * n, null, 5, e)),
  },
  iron_maiden: {
    hurt: (m, p, e, n) => e.dealt > 0 && later(m, 0, () => near(m, p, 7, (u) => sting(m, p, u, Math.min(2, (0.5 * e.dealt) / p.dmg) * n), 8)),
  },
  emperors_decree: {
    hit: (m, p, e, n) => rdy(m, p, 'emperors_decree', 12) && (st(m, p, e.tgt, 'vuln', 6, 0.4 * n), fx(m, p, 'execute', e.tgt, 2)),
  },
  ember_dragon: {
    second: (m, p, e, n) => rdyFoe(m, p, 'ember_dragon', 2, 26, (u) => fly(m, p, 'fireball', 1.3 * n, u)),
  },
  tree_of_ages: {
    second: (m, p, e, n) => mates(m, p, 14, (q) => q !== p && healUnit(m, q, q.maxHp * 0.015 * n, p)),
  },
  silent_guillotine: {
    hit: (m, p, e, n) => first(p, 'silent_guillotine', e.tgt) && e.tgt.hp + e.dealt >= e.tgt.maxHp * 0.95 && sting(m, p, e.tgt, 2.5 * n, 'cull'),
  },
  eternal_hearth: {
    second: (m, p, e, n) => m.time - p.lastHurt > 3 && heal(m, p, 0.05 * n),
    hit: (m, p, e, n) => e.proc > 0.2 && heal(m, p, 0.01 * n),
  },
  whispering_blade: {
    ...kb((m, p, e, n) => st(m, p, p, 'stealth', 2, 0)),
    mod: (m, p, u, n) => m.time - p.stealthEnd < 0.6 || p.sm & M_STEALTH ? 1 + 0.8 * n : 1,
  },
  grand_orchestra: {
    hit: (m, p, e, n) => nth(p, 'grand_orchestra', 20) && (zap(m, p, e, 0.8 * n, 4), fly(m, p, 'rocket', 0.8 * n, e.tgt, 4), shield(m, p, 0.15 * n)),
  },
  dragon_hoard: {
    mod: (m, p, u, n) => 1 + Math.min(0.7, p.gold / 1200) * n,
  },
  mirror_seed: {
    second: (m, p, e, n) => rdy(m, p, 'mirror_seed', 25) && mirrorSeed(m, p),
  },
  queens_gambit: {
    mod: (m, p, u, n) => p.hp < p.maxHp / 2 ? 1 + 0.35 * n : 1,
    guard: (m, p, s, a, n) => p.hp >= p.maxHp / 2 ? a * Math.pow(0.8, n) : a,
  },
};
