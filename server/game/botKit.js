// What a computer player knows about its own abilities, worked out from the data: no ability or character is named
// here, so new kits work as soon as they are authored. Also: how it judges level-up cards and items.
import { BEASTS, ITEMS } from '../../shared/data/index.js';
import { buildSpec, maxCharges, upgradeById, upgradesOf } from './abilities.js';
import { deckGain } from './deck.js';

const GUARD_BUFFS = { armor: 0.6, invuln: 1.5, regen: 0.8 };
const POWER_BUFFS = { power: 1, swift: 0.8 };

// Adds up an effect list. `dmg`, `heal` are coefficients of base damage, `guard` rough coefficients of damage avoided.
function scan(list, a, self) {
  for (const e of list) {
    const k = (e.chance ?? 1) / Math.max(1, e.every || 1);
    switch (e.do) {
      case 'dmg': a.dmg += e.dmg * k; break;
      case 'explode':
        a.dmg += e.dmg * k * 1.2;
        if (self) a.near = Math.max(a.near, e.r);
        break;
      case 'shards': a.dmg += e.dmg * e.count * k * 0.4; break;
      case 'chain': a.dmg += e.dmg * k * 1.3; break;
      case 'zone':
        a.dmg += (e.dmg + e.dps * Math.min(3, e.dur) * 0.5) * k;
        if (self && e.dps + e.dmg > 0) a.near = Math.max(a.near, e.r);
        a.heal += e.heal * Math.min(3, e.dur) * 0.5 * k;
        break;
      case 'detonate': a.dmg += e.dmg * 3 * k; a.needs.add(e.id); break;
      case 'spread': a.needs.add(e.id); break;
      case 'status':
        a.gives.add(e.id);
        if (e.id === 'stun' || e.id === 'root') a.cc += Math.min(2, e.dur) * k;
        else if (e.id === 'chill' || e.id === 'weak' || e.id === 'vuln') a.cc += 0.3 * k;
        else a.dmg += (e.power > 0 ? e.power : 0.3) * Math.min(3, e.dur) * 0.6 * k;
        break;
      case 'knock': case 'pull': a.cc += 0.2 * k; break;
      case 'heal': a.heal += (e.heal + e.pct * 12) * k; break;
      case 'barrier': a.guard += (e.amount + e.pct * 12) * k; break;
      case 'cleanse': a.guard += 0.5 * k; break;
      case 'buff':
        if (GUARD_BUFFS[e.id]) a.guard += GUARD_BUFFS[e.id] * Math.min(6, e.dur) * k;
        else if (POWER_BUFFS[e.id]) a.boost += POWER_BUFFS[e.id] * Math.min(8, e.dur) * k;
        break;
      case 'empower': a.boost += 1.5 * k; break;
      case 'deploy': a.dmg += deployDamage(e) * k; break;
      default:
    }
    if (e.if) a.needs.add(e.if);
    for (const n of ['onHit', 'onEnd', 'onKill']) if (e[n] && e[n].length) scan(e[n], a, false);
  }
}
function deployDamage(P) {
  let d = 0;
  if (P.attack) d += ((P.attack.dmg * (1 + (P.attack.count - 1) * 0.4)) / Math.max(0.2, P.attack.every)) * Math.min(8, P.dur) * 0.6 * P.count;
  if (P.aura) d += P.aura.dps * 4;
  return d + (P.trap ? P.dmg : 0);
}

// Everything the brain needs to know to use one ability sensibly.
export function studyAbility(spec) {
  const P = spec.P;
  const a = { dmg: 0, heal: 0, guard: 0, cc: 0, boost: 0, near: 0, gives: new Set(), needs: new Set() };
  scan(P.onCast, a, true);
  scan(P.onHit, a, false);
  scan(P.onEnd, a, spec.kind !== 'projectile' && spec.kind !== 'hitscan');
  scan(P.onTick, a, false);
  scan(P.onCrit, a, false);
  scan(P.onAlly, a, false);
  for (const id in P.bonus) a.needs.add(id);
  const k = {
    slot: spec.slot, kind: spec.kind, cd: spec.cd, reach: 0, min: 0, speed: 0, delay: P.windup, ground: false, self: false, hold: 0,
    move: 0, moveAim: true, stealth: spec.kind === 'stealth', aura: 0, deploy: false, trap: false, pull: spec.kind === 'pull', splash: 0, r: P.r || 0.3, ally: 0, gravity: 0,
    wait: P.patient ? P.patient.after : 0, dmg: 0, heal: 0, guard: 0, boost: 0, mate: 0, breaks: false, den: spec.kind === 'den', cc: a.cc, gives: a.gives, needs: a.needs, value: 0,
  };
  let dmg = 0;
  switch (spec.kind) {
    case 'point': // his beasts are added in studyKit
    case 'projectile':
      dmg = P.dmg * (1 + (P.count - 1) * 0.35) * P.burst * (P.returns ? 1.4 : 1) + (P.split ? P.splitDmg * 0.8 : 0);
      // held back between shots: about as often as not
      if (spec.pat) dmg = (dmg + (spec.pat.P.dmg * spec.pat.P.count ** 0.5 * spec.cd) / Math.max(spec.cd, P.patient.after)) * 0.6;
      k.speed = P.speed;
      k.splash = P.splash;
      k.gravity = P.gravity;
      k.reach = Math.min(P.range, Math.max(9, P.speed * (P.homing ? 1.4 : 1)));
      if (P.gravity) k.reach = Math.min(k.reach, Math.max(8, (P.speed * P.speed * 0.85) / P.gravity));
      if (P.splash) k.reach += P.splash * 0.3;
      break;
    // Blackjack: averages of what his luck brings
    case 'deal':
      dmg = (spec.worth || 1) * P.hand * (P.hand > 1 ? 0.95 : 1);
      k.speed = P.speed;
      k.reach = P.hand > 1 ? 26 : 45;
      break;
    case 'dice':
      dmg = (P.dmg + P.pip * 3.5 * P.dice) * 1.15 * (P.giant || 1) + P.rain * 3;
      k.speed = P.giant ? 0 : P.speed;
      k.delay += P.giant ? 0.7 : 0;
      k.gravity = P.gravity;
      k.splash = P.splash + P.pipR * 3.5 * P.dice;
      k.reach = 38;
      break;
    case 'coin':
      dmg = 2.1 * P.coins * (P.coins > 1 ? 0.65 : 1) * (1 + (P.toss - 1) * 0.3);
      k.reach = P.range * 0.95;
      break;
    case 'reels':
      dmg = 3.2 * P.pay * (P.reels / 3) * (1 + P.twice + P.bandit * 2);
      k.delay += 0.9;
      k.reach = 30;
      break;
    case 'stand':
      dmg = 3 + P.shower * 20;
      k.delay += 1.3;
      k.reach = 32;
      break;
    case 'hitscan':
      dmg = P.dmg * (1 + (P.count - 1) * 0.35) * P.burst;
      k.reach = Math.min(P.range, 75);
      break;
    case 'melee': case 'cone':
      dmg = P.dmg * (P.hits + (P.flurry || 0) * 0.6) * (1 + (P.bonusBack || 0) * 0.3);
      k.reach = P.range + 0.35;
      break;
    case 'pull':
      dmg = P.dmg;
      k.reach = P.range * 0.95;
      k.min = 3.5;
      break;
    case 'zone':
      dmg = P.dmg * P.strikes + P.dps * Math.min(3, P.dur) * 0.7;
      k.heal += P.heal * Math.min(4, P.dur) * 0.7;
      k.delay += P.delay;
      k.ground = true;
      k.self = P.range <= 0;
      k.reach = k.self ? P.r * 0.8 : P.range + P.r * 0.4;
      break;
    case 'beam':
      dmg = (P.dmg * P.dur * 0.6) / Math.max(0.05, P.tick);
      k.hold = P.dur;
      k.reach = P.range * 0.95;
      break;
    case 'chain':
      dmg = P.dmg * 1.3;
      k.reach = P.range * 0.95;
      break;
    case 'nova':
      dmg = P.dmg * P.pulses;
      k.self = true;
      k.delay += P.delay;
      k.reach = P.r * 0.85;
      break;
    case 'dash': case 'slide':
      dmg = (P.hitR > 0 ? P.dmg : 0) + (P.r > 0 ? P.landDmg : 0);
      k.move = P.dist;
      k.moveAim = P.dir === 'aim';
      k.reach = P.dist;
      break;
    case 'leap':
      dmg = P.r > 0 ? P.landDmg : 0;
      k.move = P.dist;
      k.ground = true;
      k.delay += P.dur;
      k.reach = P.dist + P.r * 0.4;
      break;
    case 'blink': case 'sleight':
      dmg = (P.r > 0 ? P.dmg : 0) + (P.cut || 0) * 0.7;
      k.move = P.range;
      k.ground = true;
      k.reach = P.range + (P.r > 0 ? P.r * 0.4 : 0);
      break;
    case 'buff': case 'stealth':
      dmg = P.r > 0 ? P.dps * Math.min(6, P.dur) * 0.5 : 0;
      if (P.r > 0) k.heal += P.heal * Math.min(5, P.dur);
      k.self = true;
      k.aura = P.r > 0 && P.dps > 0 ? P.r : 0;
      k.reach = k.aura || 16;
      if (P.endDmg > 0) {
        // Goes off at the end, around the caster.
        dmg += P.endDmg * P.endTop;
        if (!k.aura) k.reach = P.endR;
      }
      if (k.stealth) k.boost += 1 + P.ambush;
      break;
    // Beastcaller
    case 'shelter':
      k.heal += P.heal + P.healPct * 12;
      k.guard += P.share * P.dur;
      k.mate = P.range;
      k.breaks = P.breaks;
      break;
    case 'ride': case 'burrow':
      k.move = P.dist;
      k.moveAim = spec.kind === 'burrow';
      k.ground = spec.kind === 'burrow';
      k.mate = P.range;
      k.guard += spec.kind === 'burrow' ? 1.5 : 0;
      k.delay += P.under || 0;
      k.reach = P.dist;
      break;
    case 'stampede':
      dmg = P.dmg + P.guardDmg + P.mountDmg;
      k.delay += P.gather + 0.35;
      k.speed = P.run;
      k.reach = P.len * 0.75;
      break;
    case 'heal':
      k.heal += P.heal + P.healPct * 12;
      k.self = P.range <= 0;
      k.ally = P.range > 0 ? P.range : P.r;
      break;
    case 'deploy': case 'summon': case 'trap':
      dmg = deployDamage(P) + P.mirror * P.max * Math.min(8, P.dur) * 0.9;
      k.deploy = true;
      k.trap = P.trap;
      k.ground = true;
      if (P.aura) {
        k.heal += P.aura.heal * 5;
        k.ally = P.aura.heal > 0 ? P.aura.r : 0;
        const b = { dmg: 0, heal: 0, guard: 0, cc: 0, boost: 0, near: 0, gives: a.gives, needs: a.needs };
        scan(P.aura.onAlly, b, false);
        k.boost += b.boost;
        k.guard += b.guard;
      }
      k.reach = P.attack ? P.attack.range * 0.8 : P.trap ? P.range + P.triggerR : P.mirror ? P.range + 2 : P.aura ? P.aura.r : 10;
      break;
    default:
  }
  if (P.trail) {
    k.heal += P.trail.heal * 2;
    dmg += P.trail.dps;
    scan(P.trail.onTick, a, false);
  }
  k.splash = Math.max(k.splash, k.ground ? P.r || 0 : 0);
  k.dmg = dmg + a.dmg;
  k.heal += a.heal;
  k.guard += a.guard + (P.invuln > 0 ? 1.5 : 0);
  k.boost += a.boost;
  // Hurts something when used: contact, landing, area or an effect at the caster's own feet.
  k.offense = dmg > 0.05 || (a.dmg > 0.05 && a.near > 0) || k.cc > 0.5;
  if (dmg <= 0.05 && a.near > 0 && !k.move) k.reach = a.near;
  const uses = 1 / Math.max(0.25, spec.cd);
  k.value = (k.dmg * (1 + P.critAdd) + k.cc * 0.5 + k.heal * 0.6 + k.guard * 0.5 + k.boost * 0.25 + (k.move ? 1 + k.move * 0.05 : 0)) * uses * (1 + 0.12 * (spec.charges - 1));
  return k;
}

// The whole kit: four abilities plus what follows from them.
export function studyKit(p) {
  const slots = p.specs.map(studyAbility);
  if (p.pack) for (const q of p.pack.members) {
    const A = BEASTS[q.id].attack;
    if (A) slots[0].dmg += (A.dmg / A.every) * slots[0].cd * 0.8;
  }
  let dps = 0;
  const gives = new Set();
  const needs = new Set();
  for (const k of slots) {
    if (k.offense) dps += k.dmg / Math.max(k.cd, 0.25);
    for (const s of k.gives) gives.add(s);
    for (const s of k.needs) needs.add(s);
  }
  // Fight at the range of the primary; if it does no damage, at that of the best attack.
  let main = slots[0];
  if (!main.offense) for (const k of slots) if (k.offense && (!main.offense || k.dmg / k.cd > main.dmg / main.cd)) main = k;
  const heal = slots.reduce((a, k) => a + k.heal / k.cd, 0);
  return { slots, main, dps, heal, gives, needs, melee: main.reach < 11, hitRate: main.offense ? 1 / Math.max(0.15, main.cd) : 0.5, charges: p.specs.map((_, s) => maxCharges(p, s)) };
}

// ---- choosing cards --------------------------------------------------------------------------

const TIER_VALUE = [0, 1, 1.5, 2.2, 3.4];
const SLOT_VALUE = [1.15, 1, 0.8, 1];
const upgradeTags = new Map();
function tagsOf(u) {
  let t = upgradeTags.get(u);
  if (!t) {
    const gives = new Set();
    const needs = new Set();
    const walk = (o, key) => {
      if (Array.isArray(o)) return o.forEach((v) => walk(v, key));
      if (!o || typeof o !== 'object') {
        if (key.startsWith('bonus.')) needs.add(key.slice(6));
        return;
      }
      if (o.do === 'status') gives.add(o.id);
      if (o.do === 'detonate' || o.do === 'spread') needs.add(o.id);
      if (o.if) needs.add(o.if);
      for (const k in o) walk(o[k], k);
    };
    walk(u.mods, '');
    upgradeTags.set(u, (t = { gives, needs }));
  }
  return t;
}

const BOOST_VALUE = {
  boost_vigor: () => 0.8, boost_might: () => 0.9, boost_swiftness: () => 0.55, boost_focus: (f) => (f.hitRate < 1.5 ? 0.8 : 0.6),
  boost_precision: (f) => 0.6 + Math.min(0.3, f.hitRate * 0.06), boost_resolve: (f) => (f.melee ? 0.9 : 0.6), boost_tempo: (f) => 0.6 + Math.min(0.4, f.hitRate * 0.08),
};
// Item worth beyond its rarity. f = kit features; duel = no monsters, no gold, few kills.
const ITEM_VALUE = {
  notched_whetstone: (f) => 1 + f.hitRate * 0.05, ember_vial: (f) => 0.8 + f.hitRate * 0.08 + (f.needs.has('burn') ? 0.4 : 0), trail_boots: (f) => (f.melee ? 1.1 : 0.9),
  field_ration: () => 0.95, gold_tooth: () => 0.7, iron_scale: () => 0.95, quick_band: (f) => 0.9 + f.hitRate * 0.05, rime_bead: (f) => 0.8 + f.hitRate * 0.07 + (f.needs.has('chill') ? 0.3 : 0),
  cracked_lens: (f) => (f.hitRate < 1.5 ? 1 : 0.7), thistle_charm: (f) => (f.melee ? 1.1 : 0.7), scholars_quill: () => 0.8, lucky_lockpick: () => 0.7, stone_heart: (f) => (f.melee ? 1.15 : 1),
  storm_conduit: (f) => 0.85 + f.hitRate * 0.08, leech_fang: (f) => (f.melee ? 1.2 : 1), coil_spring: (f) => (f.melee ? 0.7 : 0.8), funeral_powder: (f, duel) => (duel ? 0.2 : 1),
  second_wind: () => 1.2, glass_compass: (f) => (f.hitRate < 2 ? 1 : 0.7), frost_lantern: (f) => (f.melee ? 1.3 : 0.6), spare_coil: (f) => 0.8 + Math.min(0.4, f.slots[1].dmg * 0.12),
  hunters_tally: (f) => 0.8 + f.hitRate * 0.1, red_ledger: (f) => 0.85 + f.hitRate * 0.06, bulwark_plate: (f, duel) => (duel ? 1 : 1.1), mirror_mask: () => 1.05,
  echo_bell: (f) => 0.6 + Math.min(0.8, f.slots[3].dmg * 0.12), seeker_hive: (f) => 0.8 + f.hitRate * 0.08, gravity_pearl: (f, duel) => (duel ? 0.2 : 0.9), overclock_core: (f, duel) => (duel ? 0.3 : 1),
  gilded_idol: () => 1, static_mantle: () => 1, undying_ember: () => 1.3, twin_moon: (f) => (f.slots[0].dmg > 0.2 ? 1.3 : 0.8), titan_engine: (f) => (f.melee ? 1.3 : 1.05),
  void_crown: () => 1.1, broken_hourglass: () => 1.1, oathbreaker_seal: (f) => (f.melee ? 1.1 : 0.95),
};
const RARITY_VALUE = { common: 1, rare: 1.7, epic: 2.7, legendary: 4 };

export function itemValue(kit, id, duel) {
  const it = ITEMS[id];
  const fn = ITEM_VALUE[id];
  return RARITY_VALUE[it.rarity] * (fn ? fn(kit, duel) : 1);
}

// [value, which of card.over to give up]
export function cardValue(p, kit, card, duel) {
  if (card.item) return [itemValue(kit, card.item, duel), 0];
  if (card.boost) return [(BOOST_VALUE[card.boost] || (() => 0.7))(kit), 0];
  if (!card.over.length) return [upgradeValue(p, kit, card, null), 0];
  let best = [-1e9, 0];
  card.over.forEach((out, i) => {
    // The new one counts for what it is worth more than the old one.
    const v = upgradeValue(p, kit, card, out) - 0.8 * upgradeValue(p, kit, { slot: card.slot, tier: out.t, option: out.o }, out);
    if (v > best[0]) best = [v, i];
  });
  return best;
}

function upgradeValue(p, kit, card, out) {
  const ab = p.abilities[card.slot];
  const gone = out && upgradeById(ab, out.t, out.o);
  const have = upgradesOf(p, card.slot).filter((u) => u !== gone);
  const u = upgradeById(ab, card.tier, card.option);
  const before = studyAbility(buildSpec(ab, have)).value;
  const after = studyAbility(buildSpec(ab, [...have, u])).value;
  const gain = Math.max(-0.3, Math.min(1.2, after / Math.max(0.05, before) - 1));
  let v = TIER_VALUE[card.tier] * SLOT_VALUE[card.slot] * (1 + gain * 0.8);
  // A card that feeds, or feeds on, what the rest of the kit already does is worth more.
  const tags = tagsOf(u);
  for (const s of tags.needs) if (kit.gives.has(s)) v *= 1.15;
  for (const s of tags.gives) if (kit.needs.has(s)) v *= 1.15;
  if (u.mods.cards) v *= 1 + Math.max(0, Math.min(0.6, deckGain(p, u.mods.cards) * 1.5)); // playing cards for his deck
  if (have.length) v *= 1 + 0.06 * have.length; // build on what is already strong
  return v;
}
