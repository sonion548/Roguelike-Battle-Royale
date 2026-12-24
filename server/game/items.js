// Item behaviour as event hooks, keyed by item id (names, descriptions and flat stats are in shared/data/items.js).
//
// Hooks: every function gets the stack count `n` last.
//   mod(m, p, tgt, n) -> number      damage multiplier for a hit about to land
//   guard(m, p, src, amount, n) -> number   incoming damage after armour; 0 blocks the hit
//   hit(m, p, e, n)     an ability hit something: e = {c, tgt, crit, dealt, x, y, z, proc, slot}
//   crit(m, p, e, n)    same, only for critical hits
//   kill(m, p, e, n)    p killed (or downed) something: e = {tgt, x, y, z, slot, depth}
//   break(m, p, e, n)   p brought an enemy player below half health, at most once per victim in 10 s: e as for kill.
//                       This is what makes on-kill items work in a 1v1, where the only kill ends the round.
//   hurt(m, p, e, n)    p took damage from e.tgt: e = {tgt, dealt, dot}
//   heal(m, p, e, n)    p was healed for e.dealt
//   overheal(m, p, e, n)  life steal at full health went to waste: e.dealt is the unused part
//   death(m, p, e, n) -> bool        true = p survives
//   cast(m, p, e, n)    p used an ability: e = {slot, spec}
//   chest(m, p, e, n)   p opened a chest: e = {cost}
//   level(m, p, e, n)   p gained a level: e = {level}
//   second(m, p, e, n)  once per second while alive
// Mastery passives and hooks from data (`on: {hit: [EFFECT...]}`) are plugged into the same lists.
import { LIFE } from '../../shared/constants.js';
import { CHARACTERS } from '../../shared/data/index.js';
import { COMMON, burst, chainFrom, compileZone, compileEffects, effectiveCd, repeatCast, runEffects } from './abilities.js';
import { M_STEALTH, addBarrier, applyStatus, boost, cullUnit, hasStatus, healUnit, hit, isHostile } from './combat.js';
import { spawnProjectile, spawnZone } from './entities.js';

export const HOOK_NAMES = ['mod', 'guard', 'hit', 'crit', 'kill', 'break', 'hurt', 'heal', 'overheal', 'death', 'cast', 'chest', 'level', 'second'];

let itemParams = null;
let well = null;
// Context for damage dealt by an item: counts as depth 1, so items never trigger other items' on-hit effects.
export function itemCtx(p, depth = 1) {
  if (!itemParams) itemParams = { ...COMMON, proc: 0 };
  return { p, spec: null, P: itemParams, slot: -1, mul: 1, depth, ox: p.x, oy: p.y + 1.3, oz: p.z, dx: Math.sin(p.yaw), dy: 0, dz: Math.cos(p.yaw), ax: p.x, ay: p.y, az: p.z, deploy: false };
}

const ready = (m, p, key, cd) => {
  if (m.time < (p.itemCd[key] || 0)) return false;
  p.itemCd[key] = m.time + cd;
  return true;
};
const each = (m, p, x, z, r, fn) => {
  const buf = m.grab();
  m.query(x, z, r, buf);
  for (let i = 0; i < buf.length; i++) {
    const u = buf[i];
    if (isHostile(m, p, u) && Math.hypot(u.x - x, u.z - z) <= r) fn(u);
  }
  m.free(buf);
};

// Cuts what is left of the running cooldown of one ability.
const refund = (p, slot, sec) => {
  if (p.cds[slot] > 0) p.cds[slot] = Math.max(0.01, p.cds[slot] - sec);
};
// The next uses of an ability deal more or less damage; the same item never piles up.
const empower = (m, p, key, slot, mul, n, dur) => {
  const old = p.empower.findIndex((q) => q.e === key);
  if (old >= 0) p.empower.splice(old, 1);
  p.empower.push({ e: key, slot, mul, n, until: m.time + dur });
};
const powder = (power) => (m, p, e, n) => {
  if (e.depth > 2) return;
  m.fx('fire_burst', p.id, e.x, e.y, e.z, e.x, e.y, e.z, 5);
  burst(m, itemCtx(p, e.depth + 1), e.x, e.y, e.z, 5, power * n);
};
const pearl = (m, p, e, n) => {
  if (!ready(m, p, 'pearl', 1.5)) return;
  if (!well) well = compileZone({ zone: 'gravity', r: 7, dur: 2.5, tick: 0.5, dps: 0.4, pull: 9, onTick: [{ do: 'status', id: 'vuln', dur: 2, power: 0.2 }] });
  const c = itemCtx(p);
  c.mul = n;
  spawnZone(m, c, well, e.x, e.y, e.z);
};
const overclock = (m, p, e, n) => {
  for (let s = 0; s < 4; s++) refund(p, s, 2 * n);
  boost(m, p, 'swift', 'overclock_core', 4, 0.3 * n);
};
const outOfStorm = (m, p) => Math.hypot(p.x - m.storm.x, p.z - m.storm.z) <= m.storm.r;

export const ITEM_HOOKS = {
  notched_whetstone: {
    crit: (m, p, e, n) => {
      p.itemCd.whetstone = m.time + 2;
      boost(m, p, 'haste', 'notched_whetstone', 2, 0.12 * n);
    },
    cast: (m, p, e, n) => {
      if (e.slot === 2 && m.time <= p.itemCd.whetstone) refund(p, 2, effectiveCd(p, 2) * Math.min(0.5, 0.25 * n));
    },
  },
  quick_band: { cast: (m, p, e, n) => e.slot !== 0 && boost(m, p, 'swift', 'quick_band', 3, 0.07 * n) },
  stone_heart: {
    guard: (m, p, src, amount, n) => {
      if (m.time - p.lastFight <= 6) return amount;
      m.fx('block', p.id, p.x, p.y, p.z, p.x, p.y, p.z, 0.5);
      return amount * Math.pow(0.5, n);
    },
  },
  scholars_quill: { level: (m, p, e, n) => healUnit(m, p, p.maxHp * 0.25 * n, p) },
  ember_vial: {
    hit: (m, p, e, n) => {
      if (!m.rng.chance(0.1 * n * e.proc)) return;
      const lit = hasStatus(e.tgt, 'burn');
      applyStatus(m, e.tgt, 'burn', 3, 0.35, p);
      if (!lit) return;
      m.fx('flare', p.id, e.x, e.y, e.z, e.x, e.y, e.z, 1);
      hit(m, itemCtx(p), e.tgt, 0.4, e.x, e.y, e.z, 0);
    },
  },
  trail_boots: { second: (m, p, e, n) => (m.time - p.lastFight > 4 || !outOfStorm(m, p)) && boost(m, p, 'haste', 'trail_boots', 1.2, 0.14 * n) },
  field_ration: {
    hurt: (m, p, e, n) => {
      if (ready(m, p, 'field_ration', 4)) m.after(2, () => p.life === LIFE.ALIVE && healUnit(m, p, p.maxHp * 0.05 * n, p));
    },
  },
  gold_tooth: { kill: (m, p, e, n) => healUnit(m, p, p.maxHp * 0.02 * n, p) },
  iron_scale: {
    guard: (m, p, src, amount, n) => {
      p.itemCd.scales = (p.itemCd.scales || 0) + 1;
      if (p.itemCd.scales < Math.max(2, 7 - n)) return amount;
      p.itemCd.scales = 0;
      m.fx('clank', p.id, p.x, p.y + 1, p.z, p.x, p.y + 1, p.z, 1);
      return amount * 0.5;
    },
  },
  rime_bead: {
    hit: (m, p, e, n) => {
      if (!m.rng.chance(0.2 * n * e.proc)) return;
      applyStatus(m, e.tgt, 'chill', 2, 0.3, p);
      const q = p.itemCd.rime || (p.itemCd.rime = new Map()); // chills so far, per enemy
      const k = (q.get(e.tgt.id) || 0) + 1;
      if (q.size > 40) q.clear();
      q.set(e.tgt.id, k % 3);
      if (k < 3) return;
      m.fx('frost_burst', p.id, e.x, e.y, e.z, e.x, e.y, e.z, 1);
      applyStatus(m, e.tgt, 'root', 0.5, 0, p);
    },
  },
  cracked_lens: { mod: (m, p, u, n) => (u.hp > u.maxHp * 0.9 ? 1 + 0.25 * n : 1) },
  thistle_charm: {
    hurt: (m, p, e, n) => {
      if (e.dot || e.tgt.isDeploy || Math.hypot(e.tgt.x - p.x, e.tgt.z - p.z) > 12 || !ready(m, p, `thistle${e.tgt.id}`, 2.5)) return;
      m.fx('tracer', p.id, p.x, p.y + 1.2, p.z, e.tgt.x, e.tgt.y + 1, e.tgt.z, 1);
      hit(m, itemCtx(p), e.tgt, 0.5 * n, e.tgt.x, e.tgt.y + 1, e.tgt.z, 0);
    },
  },
  lucky_lockpick: {
    chest: (m, p, e, n) => {
      p.gold += Math.round(e.cost * Math.min(0.6, 0.2 * n));
      applyStatus(m, p, 'power', 8, 0.25, p);
      applyStatus(m, p, 'haste', 8, 0.25, p);
    },
  },
  storm_conduit: {
    hit: (m, p, e, n) => {
      if (!m.rng.chance(0.18 * e.proc)) return;
      const first = m.nearestHostile(p, e.x, e.y, e.z, 11, [e.tgt]) || e.tgt;
      chainFrom(m, itemCtx(p), first, e.x, e.y, e.z, 0.6, 1 + n, 10, 1);
    },
  },
  funeral_powder: { kill: powder(1.8), break: powder(1) },
  leech_fang: {
    overheal: (m, p, e, n) => {
      const room = p.maxHp * 0.1 * n - p.barrier;
      if (room > 0) addBarrier(m, p, Math.min(room, e.dealt), p);
    },
  },
  second_wind: {
    hurt: (m, p, e, n) => {
      if (p.hp >= p.maxHp * 0.35 || !ready(m, p, 'second_wind', 40 / (1 + 0.5 * (n - 1)))) return;
      applyStatus(m, p, 'regen', 3, (p.maxHp * 0.1) / p.dmg, p);
      m.fx('heal', p.id, p.x, p.y, p.z, p.x, p.y, p.z, 1);
    },
  },
  glass_compass: {
    cast: (m, p, e, n) => {
      if (e.slot === 2) empower(m, p, 'glass_compass', 0, 1 + 0.45 * n, 2, 6);
    },
  },
  frost_lantern: {
    second: (m, p, e, n) => {
      if (p.sm & M_STEALTH) return; // shuttered while its owner hides
      const c = itemCtx(p);
      m.fx('frost_ring', p.id, p.x, p.y, p.z, p.x, p.y, p.z, 8);
      each(m, p, p.x, p.z, 8, (u) => {
        if (u.sm & M_STEALTH || !m.world.los(p.x, p.y + 1.3, p.z, u.x, u.y + u.height * 0.6, u.z)) return;
        applyStatus(m, u, 'chill', 1.2, 0.25, p);
        hit(m, c, u, 0.3 * n, u.x, u.y + 1, u.z, 0, undefined, undefined, true);
      });
    },
  },
  spare_coil: {
    cast: (m, p, e) => {
      if (e.slot === 1 && p.charges[1] >= 1) empower(m, p, 'spare_coil', 1, 0.6, 1, 2.5);
    },
  },
  hunters_tally: {
    hit: (m, p, e, n) => {
      if (e.proc < 0.2) return;
      p.itemCd.tally = (p.itemCd.tally || 0) + 1;
      if (p.itemCd.tally >= 5) {
        p.itemCd.tally = 0;
        applyStatus(m, e.tgt, 'vuln', 4, 0.2 + 0.08 * (n - 1), p);
      }
    },
  },
  red_ledger: {
    crit: (m, p, e, n) => {
      applyStatus(m, e.tgt, 'bleed', 3, 0.25 * n, p);
      const q = p.itemCd.ledger || (p.itemCd.ledger = new Map()); // where each bleeding enemy was last seen
      if (!e.tgt.isDeploy) q.set(e.tgt, { x: e.tgt.x, y: e.tgt.y, z: e.tgt.z });
    },
    second: (m, p) => {
      const q = p.itemCd.ledger;
      if (!q) return;
      for (const [u, at] of q) {
        if (u.dead || (u.isPlayer && u.life !== LIFE.ALIVE) || !hasStatus(u, 'bleed')) q.delete(u);
        else if (Math.hypot(u.x - at.x, u.z - at.z) > 1) {
          m.fx('blood', p.id, at.x, at.y, at.z, u.x, u.y, u.z, 3);
          at.x = u.x;
          at.y = u.y;
          at.z = u.z;
        }
      }
    },
  },
  bulwark_plate: { second: (m, p, e, n) => m.time - p.lastHurt > 5 && p.barrier < p.maxHp * 0.14 * n && addBarrier(m, p, p.maxHp * 0.14 * n - p.barrier, p) },
  mirror_mask: {
    guard: (m, p, src, amount, n) => {
      if (!src || amount < p.maxHp * 0.04 || !ready(m, p, 'mirror_mask', 13 / (1 + 0.4 * (n - 1)))) return amount;
      m.fx('block', p.id, p.x, p.y, p.z, src.x, src.y, src.z, 1);
      if (!src.isDeploy && isHostile(m, p, src)) hit(m, itemCtx(p), src, 1, src.x, src.y + 1, src.z, 0);
      return 0;
    },
  },
  echo_bell: { cast: (m, p, e, n) => e.slot === 3 && repeatCast(m, p, 3, 0.55 + 0.2 * (n - 1), 0.35 + e.spec.P.windup) },
  seeker_hive: {
    hit: (m, p, e, n) => {
      if (!m.rng.chance(0.14 * e.proc)) return;
      const c = itemCtx(p);
      const a = m.rng.next() * 6.283;
      spawnProjectile(m, c, { projectile: 'seeker', speed: 26, range: 60, r: 0.4, homing: 9 }, p.x, p.y + 1.9, p.z, Math.sin(a) * 0.6, 0.8, Math.cos(a) * 0.6, 1.6 * n, e.tgt);
    },
  },
  gravity_pearl: { kill: pearl, break: pearl },
  overclock_core: { kill: overclock, break: overclock },
  gilded_idol: { mod: (m, p, u, n) => 1 + Math.min(0.3, (p.gold / 8) * 0.01) * n },
  static_mantle: {
    second: (m, p, e, n) => {
      const last = p.itemCd.mantleAt;
      p.itemCd.mantleAt = p.travelled;
      if (last === undefined) return;
      p.itemCd.mantle = Math.min(50, (p.itemCd.mantle || 0) + p.travelled - last);
      if (p.itemCd.mantle < 25) return;
      const u = m.nearestHostile(p, p.x, p.y + 1, p.z, 14, []);
      if (!u) return;
      p.itemCd.mantle -= 25;
      m.fx('chain', p.id, u.x, u.y + 14, u.z, u.x, u.y, u.z, 0.6);
      hit(m, itemCtx(p), u, 1.8 * n, u.x, u.y + 1, u.z, 0);
    },
  },
  undying_ember: {
    death: (m, p) => {
      m.removeItem(p, 'undying_ember');
      p.hp = p.maxHp * 0.5;
      applyStatus(m, p, 'invuln', 1.5, 0, p);
      m.fx('fire_burst', p.id, p.x, p.y, p.z, p.x, p.y, p.z, 7);
      m.after(0, () => burst(m, itemCtx(p), p.x, p.y, p.z, 7, 2.5));
      return true;
    },
  },
  twin_moon: {
    cast: (m, p, e, n) => {
      if (e.slot === 0) repeatCast(m, p, 0, 0.55 + 0.25 * (n - 1), 0.12 + e.spec.P.windup);
    },
  },
  titan_engine: {
    hurt: (m, p, e, n) => {
      if (e.dot || !ready(m, p, 'titan', 3)) return;
      m.fx('slam', p.id, p.x, p.y, p.z, p.x, p.y, p.z, 6);
      m.after(0, () => burst(m, itemCtx(p), p.x, p.y, p.z, 6, 2.2 * n));
    },
  },
  void_crown: {
    hit: (m, p, e, n) => {
      const u = e.tgt;
      if (cullUnit(m, p, u, Math.min(0.32, 0.2 + 0.04 * (n - 1)), e.slot, e.c.depth)) healUnit(m, p, p.maxHp * 0.1, p);
    },
  },
  broken_hourglass: {
    cast: (m, p, e, n) => {
      if (e.slot !== 3) return;
      m.fx('freeze_shots', p.id, p.x, p.y, p.z, p.x, p.y, p.z, 14);
      each(m, p, p.x, p.z, 14, (u) => applyStatus(m, u, 'chill', 4 * n, 0.5, p));
      for (const pr of m.projectiles) if (pr.team !== p.team && Math.hypot(pr.x - p.x, pr.z - p.z) <= 14) pr.frozen = m.time + 1;
      for (const s of [1, 2]) refund(p, s, effectiveCd(p, s) * 0.4);
    },
  },
  oathbreaker_seal: {
    mod: (m, p, u, n) => 1 + 0.6 * n * Math.min(1, (1 - p.hp / p.maxHp) * 1.25),
    hit: (m, p, e, n) => healUnit(m, p, e.dealt * 0.12 * n * (1 - p.hp / p.maxHp), p),
  },
};

export function newHooks() {
  const h = {};
  for (const k of HOOK_NAMES) h[k] = [];
  return h;
}

// Mastery passives are effect lists; compile them once per player so counters are not shared.
function dataHook(list, name) {
  const fx = compileEffects(list);
  return (m, p, e) => {
    if (e && e.slot !== undefined) {
      let any = false;
      for (const f of fx) if (f.ofSlot === -1 || f.ofSlot === e.slot) any = true;
      if (!any) return;
    }
    const c = itemCtx(p, name === 'kill' ? (e.depth || 0) + 1 : 1);
    if (name === 'cast' || name === 'hit' || name === 'crit') c.slot = e.slot;
    const t = e && e.tgt ? e.tgt : null;
    const at = t && name !== 'hurt' ? t : p;
    const run = fx.filter((f) => f.ofSlot === -1 || f.ofSlot === e.slot);
    runEffects(m, run, c, t, at.x, at.y, at.z, e);
  };
}

export function buildHooks(p) {
  const h = p.hooks;
  for (const k of HOOK_NAMES) h[k].length = 0;
  for (const [id, n] of p.items) {
    const def = ITEM_HOOKS[id];
    if (def) for (const k in def) h[k].push({ fn: def[k], n });
  }
  const mastery = p.mastery && CHARACTERS[p.charId].mastery;
  if (mastery && mastery.on) {
    if (!p.masteryHooks) {
      p.masteryHooks = {};
      for (const k in mastery.on) p.masteryHooks[k] = dataHook(mastery.on[k], k);
    }
    for (const k in p.masteryHooks) h[k].push({ fn: p.masteryHooks[k], n: 1 });
  }
}

export function runHooks(m, p, name, e) {
  if (!p.isPlayer) return false;
  if (name === 'cast') p.castAt[e.slot] = m.time;
  const list = p.hooks[name];
  if (!list.length || m.hookDepth > 6) return false;
  m.hookDepth++;
  let r = false;
  // Hooks may change the item list (and so this array), so stop at whatever is left.
  for (let i = 0; i < list.length; i++) if (list[i].fn(m, p, e, list[i].n) === true) r = true;
  m.hookDepth--;
  return r;
}

