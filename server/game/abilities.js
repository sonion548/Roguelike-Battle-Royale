// Ability engine: characters are pure data, this file gives the data its meaning.
//
// ============================================================================================
// HOW TO AUTHOR A CHARACTER  (shared/data/characters/<id>.js)
// ============================================================================================
// export default {
//   id, name, title, desc, hp, speed, damage,        base stats at level 1 (hp 140-215, speed 6.8-7.7, damage 11-14)
//   abilities: [[default, alternate...], x4],        slot 0 primary, 1 secondary, 2 utility, 3 special
//   mastery: { id, name, desc, stats:{}, on:{} },    passive earned with 10 wins, see MASTERY below
//   todo: [...]                                      optional marker: parts not authored yet
// }
// Ability: { id, name, desc, slot, cd (s), charges, kind, params:{}, upgrades:{1:[3],2:[3],3:[3],4:[3]}, unlock? }
//   unlock: achievement id (`<char>_ach<slot>` in achievements.js) for alternates; leave out on defaults.
// Upgrade: { id ('a','b','c' or a word, unique inside the tier), name, desc, mods:{} }
// Damage numbers are coefficients: 1.0 = 100% of the attacker's base damage. Distances are metres, times seconds,
// angles degrees. Rough budget: a primary does 1.6-2.2 damage per second, secondary 1.5-3, special 3-6.
// Run `node test/sim-data.test.mjs` after editing: it validates every key below and fires every upgrade.
//
// ---- MODS ----------------------------------------------------------------------------------
// mods: {
//   set: { path: value },   applied first
//   add: { path: number },  then all adds (a missing path counts as 0)
//   mul: { path: number },  then all muls
//   push: { path: [EFFECT...] },                              append to any effect list, e.g. 'attack.onHit'
//   onCast|onHit|onCrit|onKill|onEnd|onTick|onAlly|onCatch: [EFFECT...]     shorthand for push
//   other: { slot, cdMul?, dmgMul? }                          also change another slot
// }
// Paths: 'cd', 'charges' and 'kind' are the ability's own fields, everything else lives in params; dots go
// deeper ('attack.dmg', 'aura.r', 'bonus.burn'). Changing 'kind' is allowed: shared parameters stay, those the new
// kind does not know are dropped, and its defaults fill in the rest.
//
// ---- COMMON PARAMS (every kind) --------------------------------------------------------------
// dmg 0            damage coefficient of each hit
// anim             'Attack1' | 'Attack2' | 'Cast' | 'Dash' (a good default exists per kind)
// fx               FX_IDS id played on cast (default per kind; 'none' = nothing)
// lock 0.25        seconds before another ability can be used (utilities ignore other abilities' locks)
// windup 0         delay between pressing and the effect
// moveMul 1        movement multiplier during lock + windup (beams: while channelling)
// knock 0          push enemies hit away at this speed (m/s, 6 light, 14 heavy); negative = pull them in
// knockUp 0        upward speed added to the push
// critAdd 0        extra crit chance;  critMul 0  extra crit damage (crits do 2.0x)
// lifesteal 0      fraction of damage dealt returned as health
// execute 0        +fraction damage to targets below 35% health
// bonusFull 0      +fraction to targets above 90% health
// bonusSelfLow 0   +fraction scaled by YOUR missing health (full value at 0 hp)
// bonusFar 0       +fraction reached at 40 m;  bonusClose 0  +fraction within 5 m
// bonus {}         +fraction per status on the target: { burn: 0.3, chill: 0.2 }
// ramp 0           +fraction for each earlier hit on the same target (max rampMax 5, lost after 3s without a hit)
// refund 0         chance that a cast does not use a charge
// invuln 0         seconds of invulnerability from the cast
// echo 0           cast again automatically this many times (echoDelay 0.25, echoMul 0.6 damage)
// proc 1           multiplier for item on-hit chances (use < 1 on rapid hits)
// EFFECT lists     onCast (at the caster), onHit (each enemy damaged), onCrit, onKill (kills or downs, also by
//                  this ability's burns, zones and deployables), onEnd (projectile stops, dash or leap ends, blink arrives,
//                  zone / buff / deployable expires, beam ends)
//
// ---- KINDS -----------------------------------------------------------------------------------
// projectile  projectile (PROJECTILE_IDS), speed 45, range 60, r 0.3 (hit radius), count 1, spread 8 (fan, total
//             degrees), scatter 0 (random degrees), burst 1, burstGap 0.08, gravity 0 (28 = normal arc), pierce 0,
//             ricochet 0 (jumps to other enemies; ricochetR 12), bounce 0 (bounces off ground and walls),
//             homing 0 (turn rate rad/s, 2 soft, 8 hard), splash 0 (explosion radius at impact, splashDmg = coefficient,
//             0 = same as dmg), split 0 (shards released at impact, splitDmg 0.35), returns false (flies back and hits
//             again at returnMul 1 of the damage; onEnd runs where it turns, onCatch when it reaches you), trail null (ZONE object left every 3 m)
// hitscan     range 60, count 1, spread 8 (fan), scatter 0, pierce 0, r 0.25, burst 1, burstGap 0.08
// melee       range 3.2, arc 120, hits 1, hitGap 0.14, lunge 0 (forward impulse m/s)
// cone        range 9, arc 45, hits 1, hitGap 0.12  (like melee but aimed in 3D: breath, spray, shotgun)
// pull        range 14, arc 30, strength 14: yanks enemies in the cone to you; dmg
// zone        zone (ZONE_IDS), range 30 (0 = own feet), r 4, delay 0.5 (telegraph), dmg (hit when it lands), dur 0,
//             tick 0.5, dps 0 (coefficient per second), heal 0 (coefficient per second to allies), pull 0 (m/s to centre),
//             follow false (moves with you), strikes 1, strikeGap 0.25, scatter 0 (random offset in metres),
//             onTick (each enemy each tick), onAlly (each ally each tick). onHit runs on the landing hit.
// beam        hold to channel: dur 2, tick 0.15, range 22, r 0.4, dmg per tick, pierce 9, rampUp 0 (extra fraction
//             reached at the end), moveMul 0.6
// chain       range 26, jumps 3, jumpR 9, falloff 0.85: instant arc to the enemy nearest your aim, then on
// nova        r 6, delay 0, pulses 1, pulseGap 0.5: burst around you
// dash        dist 8, dur 0.2, dir 'move' | 'aim', up 0, hitR 1.3 (contact radius for dmg), stopOnHit false,
//             r 0 + landDmg 0 (burst where it ends), trail null (ZONE object left every 2.5 m)
// leap        dist 13, dur 0.65, toAim true (land on the aim point if closer), r 4, landDmg 1 (burst on landing), hitR 0
// blink       range 9, toAim false, r 0 + dmg (burst on arrival). onCast happens at the old place, onEnd at the new one
// buff        dur 5, pulse 0.5, r 0. Put the buffs in onCast. While active, each pulse gives enemies within r `dps` and
//             onTick, allies within r `heal` and onAlly. onEnd when it ends
// stealth     like buff plus: invisible for dur, haste 0.25, ambush 0.5 (next damaging ability +50%); attacking reveals
// heal        heal 0 (coefficient), healPct 0 (of target max health), range 0, r 0, dur 0 (spread over time)
//             range 0 = yourself and allies within r; range > 0 = ally nearest your aim, else yourself
// deploy      deploy (DEPLOY_IDS), range 5, hp 5 (coefficient of base damage x10), dur 20, max 1, count 1, radius 0.6,
//             height 1.2, speed 0 (> 0: follows you and chases), taunt false (monsters prefer it),
//             attack null | { dmg, every 0.6, range 22, projectile 'nail', speed 45, splash 0, count 1, spread 8, pierce 0,
//             homing 0, ricochet 0, onHit [] }, aura null | { r 6, every 0.5, dps 0, heal 0, pull 0, onTick [], onAlly [] }
// summon      deploy with speed 8 and an attack
// trap        deploy, range 8, arm 0.7, triggerR 2.4, r 4, dmg, max 3, dur 45: hidden from enemies beyond 9 m,
//             bursts when an enemy steps close (onHit for each)
//
// ZONE object (trail and effect 'zone'): { zone, r 3, delay 0, dur 3, tick 0.5, dps 0, dmg 0, heal 0, pull 0, onTick, onAlly }
//
// ---- EFFECTS (objects in the effect lists) -----------------------------------------------------
// Fields on all: do; chance 1; icd 0 (min seconds between triggers; all: true lets every target of the same moment
//   through); every 0 (only each Nth trigger, counted over all targets);
//   if: '<status>' (target has it) | 'low' (target < 35%) | 'full' (> 90%) | 'selfLow' (you < 40%) | 'barrier' (you have
//       barrier) | 'player' | 'monster' | 'crit' | 'air' (you are airborne) | 'downed'
//   at: 'self' to place area effects on the caster instead of the point where it happened
// Targeting the enemy that was hit:
//   status {id, dur 3, power}   see STATUS below        dmg {dmg}              extra damage
//   knock {v 8, up 3}           push away               pull {v 10}            pull towards you
//   cull {below 0.12}           finish targets under that fraction of health (not bosses)
//   spread {id, r 6}            copy a status of the target to enemies nearby
//   detonate {id, dmg 0.3, r 0} consume a damage status: dmg x (seconds left x stacks), in radius r if > 0
// At the point:
//   explode {r 3, dmg, knock 0, fx, onHit []}           zone {ZONE object fields, follow false}
//   shards {projectile, count 3, dmg, speed 28, range 16, r 0.3, homing 0, splash 0, pierce 0, aim 'around'|'forward'|'nearest', onHit []}
//   chain {dmg, jumps 3, r 9, onHit []}                 deploy {deploy params, plus kind 'deploy'|'trap'|'summon'}
// On yourself:
//   buff {id, dur 3, power, r 0}      friendly status, r > 0 also for allies nearby
//   heal {heal 0, pct 0, r 0}         barrier {pct 0, amount 0 (coefficient), r 0}      cleanse {r 0}
//   cd {slot, sec 1 | frac}           slot 0-3 | 'self' | 'others' | 'all': shorten the running cooldown
//   charge {slot 'self', n 1}         give charges back (up to the maximum)
//   empower {slot 0-3 | 'self' | 'any', mul 1.5, n 1, dur 6}     next n casts deal mul x damage
//   recast {mul 0.5, delay 0.2, slot 'self'}            fire the ability again for free
//   gold {n}                          hop {v 9} small jump
//
// ---- STATUS (power meaning, default) -----------------------------------------------------------
//   burn (damage coefficient per s, 0.4; refreshes, strongest wins)   poison (coefficient per s, 0.25; stacks to 5,
//   halves healing)   bleed (coefficient per s, 0.25; stacks to 8)   chill (slow fraction, 0.3)   stun   root
//   vuln (+damage taken, 0.2)   weak (-damage dealt, 0.25)
// friendly: haste (+speed, 0.3)  power (+damage, 0.25)  swift (+primary attack speed, 0.3)  armor (-damage taken, 0.25)
//   regen (coefficient healed per s, 0.5)  stealth  invuln
//
// ---- MASTERY -----------------------------------------------------------------------------------
// mastery: { id, name, desc, stats: {keys from stats.js}, on: { cast, hit, crit, kill, hurt, heal, second: [EFFECT...] } }
//   `cast` effects may use slot: 0-3 to react to one slot only (field `ofSlot`). `hurt` = you took damage, target is the
//   attacker. `second` runs once per second. Same EFFECT language as above.
// ============================================================================================
import { ANIM } from '../../shared/protocol.js';
import { MUZZLE_HEIGHT, EYE_HEIGHT, BTN, LIFE, clamp } from '../../shared/constants.js';
import { PROJECTILE_IDS, ZONE_IDS, DEPLOY_IDS, FX_IDS } from '../../shared/data/ids.js';
import { STATUS_IDS, applyStatus, hit, healUnit, addBarrier, knock, pullTo, cullUnit, isHostile, hadStatus, stacksLeft, clearStatus, cleanse, statusPower, M_STUN, M_ROOT, M_STEALTH } from './combat.js';
import { spawnProjectile, spawnZone, spawnDeploy } from './entities.js';
import { runHooks } from './items.js';

const LISTS = ['onCast', 'onHit', 'onCrit', 'onKill', 'onEnd', 'onTick', 'onAlly', 'onCatch'];
const DEG = Math.PI / 180;

export const COMMON = {
  dmg: 0, anim: '', fx: '', lock: 0.25, windup: 0, moveMul: 1, knock: 0, knockUp: 0, critAdd: 0, critMul: 0, lifesteal: 0,
  execute: 0, bonusFull: 0, bonusSelfLow: 0, bonusFar: 0, bonusClose: 0, bonus: {}, ramp: 0, rampMax: 5, refund: 0,
  invuln: 0, echo: 0, echoDelay: 0.25, echoMul: 0.6, proc: 1,
  onCast: [], onHit: [], onCrit: [], onKill: [], onEnd: [], onTick: [], onAlly: [], onCatch: [],
};

export const ZONE_DEF = { zone: 'fire', r: 3, delay: 0, dur: 3, tick: 0.5, dps: 0, dmg: 0, heal: 0, pull: 0, follow: false, onTick: [], onAlly: [], onHit: [], onEnd: [] };
export const ATTACK_DEF = { dmg: 0.5, every: 0.6, range: 22, projectile: 'nail', speed: 45, splash: 0, count: 1, spread: 8, pierce: 0, homing: 0, ricochet: 0, onHit: [] };
export const AURA_DEF = { r: 6, every: 0.5, dps: 0, heal: 0, pull: 0, onTick: [], onAlly: [] };

const DEPLOY = {
  deploy: 'turret', range: 5, hp: 5, dur: 20, max: 1, count: 1, radius: 0.6, height: 1.2, speed: 0, taunt: false,
  attack: null, aura: null, arm: 0, triggerR: 0, r: 0, trap: false,
};

export const KINDS = {
  projectile: {
    anim: 'Attack1', fx: 'shoot', cast: castProjectile,
    def: { projectile: 'firebolt', speed: 45, range: 60, r: 0.3, count: 1, spread: 8, scatter: 0, burst: 1, burstGap: 0.08, gravity: 0, pierce: 0, ricochet: 0, ricochetR: 12, bounce: 0, homing: 0, splash: 0, splashDmg: 0, split: 0, splitDmg: 0.35, returns: false, returnMul: 1, trail: null },
  },
  hitscan: { anim: 'Attack1', fx: 'shoot', cast: castHitscan, def: { range: 60, count: 1, spread: 8, scatter: 0, pierce: 0, r: 0.25, burst: 1, burstGap: 0.08 } },
  melee: { anim: 'Attack1', fx: 'swing', cast: castMelee, def: { range: 3.2, arc: 120, hits: 1, hitGap: 0.14, lunge: 0 } },
  cone: { anim: 'Cast', fx: 'cone', cast: castMelee, def: { range: 9, arc: 45, hits: 1, hitGap: 0.12, lunge: 0 } },
  pull: { anim: 'Cast', fx: 'pull', cast: castPull, def: { range: 14, arc: 30, strength: 14 } },
  zone: { anim: 'Cast', fx: 'none', cast: castZone, def: { zone: 'fire', range: 30, r: 4, delay: 0.5, dur: 0, tick: 0.5, dps: 0, heal: 0, pull: 0, follow: false, strikes: 1, strikeGap: 0.25, scatter: 0 } },
  beam: { anim: 'Cast', fx: 'beam', cast: castBeam, def: { dur: 2, tick: 0.15, range: 22, r: 0.4, pierce: 9, rampUp: 0 } },
  chain: { anim: 'Cast', fx: 'none', cast: castChain, def: { range: 26, jumps: 3, jumpR: 9, falloff: 0.85 } },
  nova: { anim: 'Attack2', fx: 'none', cast: castNova, def: { r: 6, delay: 0, pulses: 1, pulseGap: 0.5 } },
  dash: { anim: 'Dash', fx: 'dash', cast: castDash, def: { dist: 8, dur: 0.2, dir: 'move', up: 0, hitR: 1.3, stopOnHit: false, r: 0, landDmg: 0, trail: null } },
  leap: { anim: 'Dash', fx: 'leap', cast: castLeap, def: { dist: 13, dur: 0.65, toAim: true, r: 4, landDmg: 1, hitR: 0, trail: null, stopOnHit: false } },
  blink: { anim: 'Dash', fx: 'blink', cast: castBlink, def: { range: 9, toAim: false, r: 0 } },
  buff: { anim: 'Cast', fx: 'buff', cast: castBuff, def: { dur: 5, pulse: 0.5, r: 0, dps: 0, heal: 0 } },
  stealth: { anim: 'Cast', fx: 'stealth', cast: castStealth, def: { dur: 4, pulse: 0.5, r: 0, dps: 0, heal: 0, haste: 0.25, ambush: 0.5 } },
  heal: { anim: 'Cast', fx: 'heal', cast: castHeal, def: { heal: 0, healPct: 0, range: 0, r: 0, dur: 0 } },
  deploy: { anim: 'Cast', fx: 'deploy', cast: castDeploy, def: DEPLOY },
  summon: { anim: 'Cast', fx: 'deploy', cast: castDeploy, def: { ...DEPLOY, speed: 8, deploy: 'drone', attack: {} } },
  trap: { anim: 'Cast', fx: 'trap', cast: castDeploy, def: { ...DEPLOY, trap: true, deploy: 'mine', range: 8, arm: 0.7, triggerR: 2.4, r: 4, max: 3, dur: 45 } },
};

// Fields of every effect, with defaults. Also used to validate data.
const EFFECT_COMMON = { do: '', chance: 1, icd: 0, all: false, every: 0, if: '', at: '', ofSlot: -1 };
export const EFFECTS = {
  status: { id: 'burn', dur: 3, power: -1 },
  dmg: { dmg: 0.3 },
  knock: { v: 8, up: 3 },
  pull: { v: 10 },
  cull: { below: 0.12 },
  spread: { id: 'burn', r: 6 },
  detonate: { id: 'burn', dmg: 0.3, r: 0 },
  explode: { r: 3, dmg: 0.5, knock: 0, knockUp: 0, fx: 'explode', onHit: [] },
  zone: { ...ZONE_DEF },
  shards: { projectile: 'spark', count: 3, dmg: 0.3, speed: 28, range: 16, r: 0.3, homing: 0, splash: 0, pierce: 0, aim: 'around', onHit: [] },
  chain: { dmg: 0.4, jumps: 3, r: 9, onHit: [] },
  deploy: { kind: 'deploy', dmg: 0, onHit: [], onEnd: [], onKill: [], ...DEPLOY, trap: false },
  buff: { id: 'haste', dur: 3, power: -1, r: 0 },
  heal: { heal: 0, pct: 0, r: 0 },
  barrier: { pct: 0, amount: 0, r: 0 },
  cleanse: { r: 0 },
  cd: { slot: 'self', sec: 1, frac: 0 },
  charge: { slot: 'self', n: 1 },
  empower: { slot: 0, mul: 1.5, n: 1, dur: 6 },
  recast: { mul: 0.5, delay: 0.2, slot: 'self' },
  gold: { n: 5 },
  hop: { v: 9 },
};
let condSet = null; // built on first use: combat.js and this file import each other
const conds = () => (condSet ??= new Set(['', 'low', 'full', 'selfLow', 'barrier', 'player', 'monster', 'crit', 'air', 'downed', ...STATUS_IDS]));

// ---- building a spec from an ability and its upgrades ----------------------------------------

function clone(v) {
  if (Array.isArray(v)) return v.map(clone);
  if (v && typeof v === 'object') {
    const o = {};
    for (const k in v) o[k] = clone(v[k]);
    return o;
  }
  return v;
}

function getPath(root, path) {
  let o = root;
  for (const k of path.split('.')) {
    if (o === null || o === undefined) return undefined;
    o = o[k];
  }
  return o;
}
function setPath(root, path, v) {
  const ks = path.split('.');
  let o = root;
  for (let i = 0; i < ks.length - 1; i++) {
    if (!o[ks[i]] || typeof o[ks[i]] !== 'object') o[ks[i]] = {};
    o = o[ks[i]];
  }
  o[ks[ks.length - 1]] = v;
}

// Turns raw effects into ready-to-run ones: defaults, own counters, and a parameter block for the damage they deal.
export function compileEffects(list) {
  return list.map((e) => {
    const c = { ...EFFECT_COMMON, ...clone(EFFECTS[e.do]), ...clone(e), last: -1e9, seen: 0 };
    for (const k of LISTS) if (Array.isArray(c[k])) c[k] = compileEffects(c[k]);
    if (c.attack) c.attack = compileAttack(c.attack);
    if (c.aura) c.aura = compileAura(c.aura);
    if (e.do === 'deploy') Object.assign(c, { trap: c.kind === 'trap', ...(c.kind === 'trap' ? { arm: e.arm ?? 0.7, triggerR: e.triggerR ?? 2.4, r: e.r ?? 4 } : {}), ...(c.kind === 'summon' && !e.speed ? { speed: 8 } : {}) });
    c.P = subParams(c);
    return c;
  });
}
function subParams(o) {
  const P = { ...COMMON, proc: 0, lock: 0 };
  P.onHit = o.onHit || [];
  P.onKill = o.onKill || [];
  if (o.knock) P.knock = o.knock;
  if (o.knockUp) P.knockUp = o.knockUp;
  return P;
}
function compileAttack(a) {
  const o = { ...ATTACK_DEF, ...a };
  o.onHit = compileEffects(o.onHit);
  o.P = subParams(o);
  o.P.proc = 0.5;
  return o;
}
function compileAura(a) {
  const o = { ...AURA_DEF, ...a };
  o.onTick = compileEffects(o.onTick);
  o.onAlly = compileEffects(o.onAlly);
  o.P = subParams({});
  return o;
}
export function compileZone(z) {
  const o = { ...ZONE_DEF, ...clone(z) };
  for (const k of ['onTick', 'onAlly', 'onHit', 'onEnd']) o[k] = compileEffects(o[k]);
  o.P = subParams(o);
  return o;
}

const SHORT = new Set(LISTS);

// upgrades: array of upgrade objects already chosen for this ability (at most one per tier).
export function buildSpec(ability, upgrades = []) {
  let kind = ability.kind;
  for (const u of upgrades) if (u.mods.set && u.mods.set.kind) kind = u.mods.set.kind;
  const K = KINDS[kind];
  const own = clone(ability.params);
  // An upgrade that turns the ability into another kind keeps only the parameters that kind understands.
  if (kind !== ability.kind) for (const k in own) if (!(k in COMMON) && !(k in K.def)) delete own[k];
  const root = { cd: ability.cd, charges: ability.charges || 1, params: { ...clone(COMMON), ...clone(K.def), ...own } };
  const where = (path) => (path === 'cd' || path === 'charges' ? root : root.params);
  for (const u of upgrades) for (const p in u.mods.set || {}) if (p !== 'kind') setPath(where(p), p, clone(u.mods.set[p]));
  for (const u of upgrades) for (const p in u.mods.add || {}) setPath(where(p), p, (getPath(where(p), p) || 0) + u.mods.add[p]);
  for (const u of upgrades) for (const p in u.mods.mul || {}) setPath(where(p), p, (getPath(where(p), p) || 0) * u.mods.mul[p]);
  for (const u of upgrades) {
    for (const k in u.mods) if (SHORT.has(k)) root.params[k].push(...clone(u.mods[k]));
    for (const p in u.mods.push || {}) setPath(root.params, p, (getPath(root.params, p) || []).concat(clone(u.mods.push[p])));
  }
  const P = root.params;
  for (const k of LISTS) P[k] = compileEffects(P[k]);
  if (P.attack) P.attack = compileAttack(P.attack);
  if (P.aura) P.aura = compileAura(P.aura);
  if (P.trail) P.trail = compileZone(P.trail);
  if (P.count !== undefined) P.count = Math.max(1, Math.round(P.count));
  return { id: ability.id, slot: ability.slot, kind, cd: Math.max(0.1, root.cd), charges: Math.max(1, Math.round(root.charges)), P, K };
}

export function upgradeById(ability, tier, option) {
  const list = ability.upgrades && ability.upgrades[tier];
  return list && list[option];
}

// Rebuilds the four specs of a player after a loadout or upgrade change.
export function rebuildSpecs(p) {
  const chosen = p.abilities.map((ab, s) => {
    const out = [];
    for (let t = 1; t <= 4; t++) if (p.upgrades[s][t] >= 0) out.push(upgradeById(ab, t, p.upgrades[s][t]));
    return out;
  });
  p.specs = p.abilities.map((ab, s) => buildSpec(ab, chosen[s]));
  for (const list of chosen) {
    for (const u of list) {
      const o = u.mods.other;
      if (!o) continue;
      const spec = p.specs[o.slot];
      if (o.cdMul) spec.cd *= o.cdMul;
      if (o.dmgMul) {
        for (const k of ['dmg', 'dps', 'landDmg', 'splashDmg']) if (spec.P[k]) spec.P[k] *= o.dmgMul;
        if (spec.P.attack) spec.P.attack.dmg *= o.dmgMul;
      }
    }
  }
}

// ---- casting ---------------------------------------------------------------------------------

export function effectiveCd(p, slot) {
  const spec = p.specs[slot];
  if (slot === 0) return spec.cd / (p.stats.haste * (1 + statusPower(p, 'swift')));
  return spec.cd * (1 - p.stats.cdr);
}
export function maxCharges(p, slot) {
  return p.specs[slot].charges + p.stats.charge[slot];
}

export function tickCooldowns(p, dt) {
  for (let s = 0; s < 4; s++) {
    const max = maxCharges(p, s);
    p.over[s] = 0;
    if (p.charges[s] >= max) {
      p.charges[s] = max;
      p.cds[s] = 0;
      continue;
    }
    p.cds[s] -= dt;
    if (p.cds[s] <= 0) {
      p.charges[s]++;
      p.over[s] = Math.max(-dt, p.cds[s]); // time wasted by the tick grid: taken off the next cooldown if cast now
      p.cds[s] = p.charges[s] < max ? Math.max(0, p.cds[s] + effectiveCd(p, s)) : 0;
    }
  }
}

const ORDER = [2, 3, 1, 0];
const BTNS = [BTN.PRIMARY, BTN.SECONDARY, BTN.UTILITY, BTN.SPECIAL];

export function handleCasting(m, p, btn) {
  if (p.channel && !(btn & BTNS[p.channel.c.slot])) p.channel.left = 0;
  if (!(btn & 15) || p.life !== LIFE.ALIVE || p.dropping || p.sm & M_STUN) return;
  for (let k = 0; k < 4; k++) {
    const s = ORDER[k];
    if (btn & BTNS[s]) tryCast(m, p, s);
  }
}

export function tryCast(m, p, slot) {
  if (p.charges[slot] < 1) return false;
  if (slot === 2) {
    if (p.sm & M_ROOT || p.dash) return false;
    if (p.channel) p.channel.left = 0;
  } else if (p.lock > 0 || p.channel) return false;
  const spec = p.specs[slot];
  const P = spec.P;
  if (!(P.refund > 0 && m.rng.chance(P.refund))) {
    if (p.charges[slot] >= maxCharges(p, slot)) p.cds[slot] = effectiveCd(p, slot) + p.over[slot];
    p.charges[slot]--;
  }
  // Fast primaries must not be throttled by their own animation lock.
  p.lock = (slot === 0 ? Math.min(P.lock, effectiveCd(p, slot)) : P.lock) + P.windup;
  p.lockMul = P.moveMul;
  p.lockMulT = P.lock + P.windup;
  if (slot !== 2) p.lastAttack = m.time;
  let mul = 1;
  for (let i = p.empower.length - 1; i >= 0; i--) {
    const e = p.empower[i];
    if (e.until < m.time) p.empower.splice(i, 1);
    else if ((e.slot === slot || (e.slot === 'any' && slot !== 2)) && P.dmg + P.dps + (P.landDmg || 0) !== 0) {
      mul *= e.mul;
      if (--e.n <= 0) p.empower.splice(i, 1);
    }
  }
  if (P.invuln) applyStatus(m, p, 'invuln', P.invuln, 0, p, slot);
  m.playAnim(p, P.anim || spec.K.anim, Math.max(0.25, P.lock + P.windup));
  m.stats(p, 'casts', 1);
  if (P.windup > 0) {
    m.after(P.windup, () => {
      if (p.life === LIFE.ALIVE && !(p.sm & M_STUN)) execCast(m, p, spec, mul, 0);
    });
  } else execCast(m, p, spec, mul, 0);
  for (let i = 1; i <= P.echo; i++) repeatCast(m, p, slot, mul * P.echoMul, P.windup + P.echoDelay * i);
  runHooks(m, p, 'cast', { slot, spec });
  return true;
}

// Free copy of an ability (echo, items). Movement abilities are not repeated: that would drag the player around.
export function repeatCast(m, p, slot, mul, delay) {
  m.after(delay, () => {
    if (p.life !== LIFE.ALIVE || p.sm & M_STUN) return;
    const spec = p.specs[slot];
    if (spec.kind === 'beam' && p.channel) return;
    execCast(m, p, spec, mul, 1);
  });
}

function execCast(m, p, spec, mul, depth) {
  const c = makeCtx(m, p, spec, mul, depth);
  if (spec.kind !== 'stealth' && p.sm & M_STEALTH && spec.slot !== 2) m.breakStealth(p, c);
  const fx = c.P.fx || spec.K.fx;
  if (fx !== 'none') m.fx(fx, p.id, c.ox, c.oy, c.oz, c.ox + c.dx * 3, c.oy + c.dy * 3, c.oz + c.dz * 3, c.P.r || c.P.range || 1);
  if (c.P.onCast.length) runEffects(m, c.P.onCast, c, null, p.x, p.y, p.z, null);
  spec.K.cast(m, c);
}

export function makeCtx(m, p, spec, mul, depth) {
  const inp = p.input;
  const ox = p.x;
  const oy = p.y + MUZZLE_HEIGHT;
  const oz = p.z;
  let dx = inp.ax - ox;
  let dy = inp.ay - oy;
  let dz = inp.az - oz;
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d > 0.05) {
    dx /= d;
    dy /= d;
    dz /= d;
  } else {
    dx = Math.sin(p.yaw);
    dy = 0;
    dz = Math.cos(p.yaw);
  }
  const c = { p, spec, P: spec.P, slot: spec.slot, mul, depth, ox, oy, oz, dx, dy, dz, ax: inp.ax, ay: inp.ay, az: inp.az, deploy: false };
  return c;
}

// Context for secondary damage: same owner and slot, other parameters.
export function subCtx(c, P, x, y, z) {
  return { p: c.p, spec: c.spec, P, slot: c.slot, mul: c.mul, depth: c.depth + 1, ox: x, oy: y, oz: z, dx: c.dx, dy: c.dy, dz: c.dz, ax: c.ax, ay: c.ay, az: c.az, deploy: c.deploy };
}

// Point on the ground the caster is aiming at, limited by range and by walls in between.
const gt = { x: 0, y: 0, z: 0 };
function groundTarget(m, c, range, full = false) {
  const p = c.p;
  let vx = c.ax - p.x;
  let vz = c.az - p.z;
  let d = Math.sqrt(vx * vx + vz * vz);
  if (d < 0.05) {
    vx = Math.sin(p.yaw);
    vz = Math.cos(p.yaw);
    d = 1;
    if (!full) range = 0;
  } else {
    vx /= d;
    vz /= d;
  }
  let dist = full ? range : Math.min(d, range);
  const lim = m.world.half - 3;
  const ey = p.y + EYE_HEIGHT;
  for (let k = 0; k < 2; k++) {
    gt.x = clamp(p.x + vx * dist, -lim, lim);
    gt.z = clamp(p.z + vz * dist, -lim, lim);
    gt.y = m.world.groundAt(gt.x, gt.z, Math.max(p.y, c.ay) + 1);
    if (k === 1 || dist < 0.5) break;
    const rx = gt.x - p.x;
    const ry = gt.y + 1.2 - ey;
    const rz = gt.z - p.z;
    const rl = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
    const h = m.world.raycast(p.x, ey, p.z, rx / rl, ry / rl, rz / rl, rl, true);
    if (h < 0) break;
    dist = Math.max(0, (h / rl) * dist - 0.7);
  }
  return gt;
}

// ---- kinds -----------------------------------------------------------------------------------

function castProjectile(m, c) {
  const P = c.P;
  for (let b = 0; b < P.burst; b++) {
    if (b === 0) volley(m, c);
    else {
      m.after(b * P.burstGap, () => {
        if (c.p.life !== LIFE.ALIVE) return;
        volley(m, makeCtx(m, c.p, c.spec, c.mul, c.depth));
      });
    }
  }
}
function volley(m, c) {
  const P = c.P;
  const n = P.count;
  for (let i = 0; i < n; i++) {
    let a = n > 1 ? (i / (n - 1) - 0.5) * P.spread * DEG : 0;
    let up = 0;
    if (P.scatter) {
      a += (m.rng.next() - 0.5) * P.scatter * DEG;
      up = (m.rng.next() - 0.5) * P.scatter * DEG * 0.6;
    }
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Gravity shots are lofted a little so they land near the aim point.
    let loft = up;
    if (P.gravity) {
      const d = Math.min(P.range, Math.hypot(c.ax - c.ox, c.az - c.oz));
      loft += Math.min(0.6, (P.gravity * d) / (2 * P.speed * P.speed));
    }
    spawnProjectile(m, c, P, c.ox, c.oy, c.oz, c.dx * ca - c.dz * sa, c.dy + loft, c.dx * sa + c.dz * ca, P.dmg);
  }
}

function castHitscan(m, c) {
  const P = c.P;
  for (let b = 0; b < P.burst; b++) {
    if (b === 0) shots(m, c);
    else m.after(b * P.burstGap, () => c.p.life === LIFE.ALIVE && shots(m, makeCtx(m, c.p, c.spec, c.mul, c.depth)));
  }
}
function shots(m, c) {
  const P = c.P;
  for (let i = 0; i < P.count; i++) {
    let { dx, dy, dz } = c;
    if (P.scatter || P.count > 1) {
      const a = (P.count > 1 ? (i / (P.count - 1) - 0.5) * P.spread : 0) * DEG + (m.rng.next() - 0.5) * P.scatter * DEG;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const nx = dx * ca - dz * sa;
      dz = dx * sa + dz * ca;
      dx = nx;
      dy += (m.rng.next() - 0.5) * P.scatter * DEG * 0.6;
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
      dx /= l;
      dy /= l;
      dz /= l;
    }
    const end = lineHit(m, c, c.ox, c.oy, c.oz, dx, dy, dz, P.range, P.r, P.pierce, P.dmg, 1);
    m.fx('tracer', c.p.id, c.ox, c.oy, c.oz, c.ox + dx * end, c.oy + dy * end, c.oz + dz * end, P.r);
    if (P.onEnd.length) runEffects(m, P.onEnd, c, null, c.ox + dx * end, c.oy + dy * end, c.oz + dz * end, null);
  }
}

// Damages enemies along a ray, nearest first. Returns how far it went.
export function lineHit(m, c, ox, oy, oz, dx, dy, dz, range, r, pierce, dmg, proc) {
  const w = m.world.raycast(ox, oy, oz, dx, dy, dz, range);
  let len = w >= 0 ? w : range;
  if (c.p.human) r += 0.2; // humans aim at positions that are a little old
  const buf = m.grab();
  m.query(ox + dx * len * 0.5, oz + dz * len * 0.5, len * 0.5 + 2.5, buf);
  const found = [];
  for (let i = 0; i < buf.length; i++) {
    const u = buf[i];
    if (!isHostile(m, c.p, u)) continue;
    const t = raySphereCapsule(u, ox, oy, oz, dx, dy, dz, len, r);
    if (t >= 0) found.push({ u, t });
  }
  m.free(buf);
  found.sort((a, b) => a.t - b.t);
  for (let i = 0; i < found.length && i <= pierce; i++) {
    const { u, t } = found[i];
    hit(m, c, u, dmg, ox + dx * t, oy + dy * t, oz + dz * t, proc);
    if (i === pierce) len = t;
  }
  return len;
}

// Distance along the ray at which it comes within r of the unit's upright capsule, or -1.
export function raySphereCapsule(u, ox, oy, oz, dx, dy, dz, len, r) {
  const R = u.radius + r;
  const hx = dx * dx + dz * dz;
  let t = 0;
  if (hx > 1e-6) t = ((u.x - ox) * dx + (u.z - oz) * dz) / hx;
  t = clamp(t, 0, len);
  const ex = ox + dx * t - u.x;
  const ez = oz + dz * t - u.z;
  const d2 = ex * ex + ez * ez;
  if (d2 > R * R) return -1;
  const y = oy + dy * t;
  if (y < u.y - r || y > u.y + u.height + r) {
    if (hx > 1e-3) return -1;
    // near-vertical ray
    if (oy < u.y || oy + dy * len > u.y + u.height) return -1;
  }
  return Math.max(0, t - Math.sqrt(Math.max(0, R * R - d2)) * 0.6);
}

function castMelee(m, c) {
  const P = c.P;
  if (P.lunge) m.impulse(c.p, c.dx * P.lunge, 0, c.dz * P.lunge);
  for (let h = 0; h < P.hits; h++) {
    if (h === 0) strike(m, c, 0);
    else m.after(h * P.hitGap, () => c.p.life === LIFE.ALIVE && strike(m, makeCtx(m, c.p, c.spec, c.mul, c.depth), h));
  }
}
function strike(m, c, index) {
  const P = c.P;
  const p = c.p;
  const cone = c.spec.kind === 'cone';
  const buf = m.grab();
  m.query(p.x, p.z, P.range + 2, buf);
  const cos = Math.cos(Math.min(180, P.arc / 2) * DEG);
  const hl = Math.sqrt(c.dx * c.dx + c.dz * c.dz) || 1;
  const fx = c.dx / hl;
  const fz = c.dz / hl;
  let n = 0;
  for (let i = 0; i < buf.length; i++) {
    const u = buf[i];
    if (!isHostile(m, p, u)) continue;
    const ex = u.x - p.x;
    const ez = u.z - p.z;
    const ey = u.y + u.height * 0.5 - (p.y + 1);
    const d = Math.sqrt(ex * ex + ez * ez);
    if (d - u.radius > P.range) continue;
    if (d > u.radius + 0.7) {
      let dot;
      if (cone) {
        const l = Math.sqrt(d * d + ey * ey);
        dot = (ex * c.dx + ey * c.dy + ez * c.dz) / l;
      } else dot = (ex * fx + ez * fz) / d;
      // widen by the angle the body covers
      if (dot < cos - (u.radius / d) * 0.8) continue;
    }
    if (Math.abs(ey) > (cone ? P.range : 2.6 + u.height * 0.5)) continue;
    if (!m.world.los(p.x, p.y + EYE_HEIGHT, p.z, u.x, u.y + u.height * 0.6, u.z)) continue;
    hit(m, c, u, P.dmg, u.x, u.y + u.height * 0.5, u.z, 1);
    n++;
  }
  m.free(buf);
  if (n) m.statMax(p, 'multiHit', n);
  if (P.onEnd.length) runEffects(m, P.onEnd, c, null, p.x + fx * P.range * 0.7, p.y, p.z + fz * P.range * 0.7, null);
}

function castPull(m, c) {
  const P = c.P;
  const buf = m.grab();
  m.query(c.p.x, c.p.z, P.range + 2, buf);
  const cos = Math.cos((P.arc / 2) * DEG);
  for (let i = 0; i < buf.length; i++) {
    const u = buf[i];
    if (!isHostile(m, c.p, u)) continue;
    const ex = u.x - c.ox;
    const ey = u.y + u.height * 0.5 - c.oy;
    const ez = u.z - c.oz;
    const d = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
    if (d - u.radius > P.range || (ex * c.dx + ey * c.dy + ez * c.dz) / d < cos - (u.radius / d) * 0.8) continue;
    if (!m.world.los(c.ox, c.oy, c.oz, u.x, u.y + u.height * 0.6, u.z)) continue;
    m.fx('pull', c.p.id, c.ox, c.oy, c.oz, u.x, u.y + 1, u.z, 0.3);
    hit(m, c, u, P.dmg, u.x, u.y + 1, u.z, 1);
    pullTo(m, u, c.p.x, c.p.z, P.strength);
  }
  m.free(buf);
  if (P.onEnd.length) runEffects(m, P.onEnd, c, null, c.p.x, c.p.y, c.p.z, null);
}

function castZone(m, c) {
  const P = c.P;
  const g = P.range > 0 ? groundTarget(m, c, P.range) : { x: c.p.x, y: c.p.y, z: c.p.z };
  const { x, z } = g;
  for (let i = 0; i < P.strikes; i++) {
    const put = () => {
      let px = x;
      let pz = z;
      if (P.follow) {
        px = c.p.x;
        pz = c.p.z;
      }
      if (P.scatter && i > 0) {
        const a = m.rng.next() * 6.283;
        const r = Math.sqrt(m.rng.next()) * P.scatter;
        px += Math.cos(a) * r;
        pz += Math.sin(a) * r;
      }
      spawnZone(m, c, P, px, m.world.heightAt(px, pz), pz);
    };
    if (i === 0) put();
    else m.after(i * P.strikeGap, put);
  }
}

function castBeam(m, c) {
  c.p.channel = { c, left: c.P.dur, tick: 0, n: 0 };
}
export function updateChannel(m, p, dt) {
  const ch = p.channel;
  const P = ch.c.P;
  ch.left -= dt;
  ch.tick -= dt;
  p.lastAttack = m.time;
  if (ch.tick <= 0 && ch.left > -dt) {
    ch.tick += P.tick;
    const c = makeCtx(m, p, ch.c.spec, ch.c.mul, ch.c.depth);
    const k = 1 + P.rampUp * Math.min(1, (ch.n * P.tick) / P.dur);
    const end = lineHit(m, c, c.ox, c.oy, c.oz, c.dx, c.dy, c.dz, P.range, P.r, P.pierce, P.dmg * k, 1);
    ch.n++;
    ch.ex = c.ox + c.dx * end;
    ch.ey = c.oy + c.dy * end;
    ch.ez = c.oz + c.dz * end;
    m.fx(P.fx || 'beam', p.id, c.ox, c.oy, c.oz, ch.ex, ch.ey, ch.ez, P.r);
    m.playAnim(p, P.anim || 'Cast', 0.3, true);
  }
  if (ch.left <= 0 || p.life !== LIFE.ALIVE || p.sm & M_STUN) {
    p.channel = null;
    if (P.onEnd.length && ch.ex !== undefined) runEffects(m, P.onEnd, ch.c, null, ch.ex, ch.ey, ch.ez, null);
  }
}

function castChain(m, c) {
  const P = c.P;
  const buf = m.grab();
  m.query(c.p.x, c.p.z, P.range + 2, buf);
  let best = null;
  let bs = 0.8; // cosine: roughly 37 degrees around the crosshair
  for (let i = 0; i < buf.length; i++) {
    const u = buf[i];
    if (!isHostile(m, c.p, u) || m.hiddenFrom(u, c.p)) continue;
    const ex = u.x - c.ox;
    const ey = u.y + u.height * 0.5 - c.oy;
    const ez = u.z - c.oz;
    const d = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
    if (d > P.range) continue;
    const dot = (ex * c.dx + ey * c.dy + ez * c.dz) / d;
    if (dot > bs && m.world.los(c.ox, c.oy, c.oz, u.x, u.y + u.height * 0.6, u.z)) {
      bs = dot;
      best = u;
    }
  }
  m.free(buf);
  if (!best) {
    m.fx('chain', c.p.id, c.ox, c.oy, c.oz, c.ox + c.dx * P.range * 0.5, c.oy + c.dy * P.range * 0.5, c.oz + c.dz * P.range * 0.5, 0.2);
    return;
  }
  const end = chainFrom(m, c, best, c.ox, c.oy, c.oz, P.dmg, P.jumps, P.jumpR, P.falloff);
  if (P.onEnd.length) runEffects(m, P.onEnd, c, null, end.x, end.y, end.z, null);
}

// Lightning: hits `first`, then jumps to up to `jumps` further enemies. Returns the last enemy hit.
export function chainFrom(m, c, first, x, y, z, dmg, jumps, r, falloff) {
  const seen = [first];
  let cur = first;
  let n = 0;
  while (cur) {
    m.fx('chain', c.p.id, x, y, z, cur.x, cur.y + cur.height * 0.6, cur.z, 0.2);
    x = cur.x;
    y = cur.y + cur.height * 0.6;
    z = cur.z;
    hit(m, c, cur, dmg, x, y, z, 1);
    dmg *= falloff;
    if (n++ >= jumps) break;
    const nx = m.nearestHostile(c.p, x, y, z, r, seen);
    if (!nx) break;
    seen.push(nx);
    cur = nx;
  }
  return cur;
}

function castNova(m, c) {
  const P = c.P;
  const p = c.p;
  const go = () => {
    if (p.life !== LIFE.ALIVE) return;
    m.fx(P.fx && P.fx !== 'none' ? P.fx : 'slam', p.id, p.x, p.y, p.z, p.x, p.y, p.z, P.r);
    burst(m, c, p.x, p.y, p.z, P.r, P.dmg);
    if (P.onEnd.length) runEffects(m, P.onEnd, c, null, p.x, p.y, p.z, null);
  };
  for (let i = 0; i < P.pulses; i++) {
    const t = P.delay + i * P.pulseGap;
    if (t <= 0) go();
    else m.after(t, go);
  }
}

// Damage everything hostile in a sphere that is not behind a wall. Returns the number of targets.
export function burst(m, c, x, y, z, r, dmg, skip = null) {
  const buf = m.grab();
  m.query(x, z, r + 1.5, buf);
  let n = 0;
  for (let i = 0; i < buf.length; i++) {
    const u = buf[i];
    if (u === skip || !isHostile(m, c.p, u)) continue;
    const ex = u.x - x;
    const ez = u.z - z;
    const ey = Math.max(u.y - y, 0, y - (u.y + u.height));
    const rr = r + u.radius;
    if (ex * ex + ez * ez + ey * ey > rr * rr) continue;
    if (!m.world.los(x, y + 0.9, z, u.x, u.y + u.height * 0.6, u.z)) continue;
    hit(m, c, u, dmg, u.x, u.y + u.height * 0.5, u.z, 1, x, z);
    n++;
  }
  m.free(buf);
  if (n) m.statMax(c.p, 'multiHit', n);
  return n;
}

function moveDir(c, dir) {
  const p = c.p;
  const inp = p.input;
  let x = c.dx;
  let z = c.dz;
  if (dir === 'move') {
    const mx = p.human ? inp.vx : inp.mx;
    const mz = p.human ? inp.vz : inp.mz;
    if (mx * mx + mz * mz > 0.2) {
      x = mx;
      z = mz;
    }
  }
  const l = Math.sqrt(x * x + z * z);
  if (l < 1e-4) return { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
  return { x: x / l, z: z / l };
}

function startMove(m, c, vx, vy, vz, dur, fly, leap) {
  const p = c.p;
  const mid = m.forceDash(p, vx, vy, vz, dur, fly);
  p.dash = { c, t: 0, dur, mid, ackT: p.human ? -1 : 0, leap, hits: [], lx: p.x, ly: p.y, lz: p.z, trail: 0, air: 0 };
}
function castDash(m, c) {
  const P = c.P;
  const d = moveDir(c, P.dir);
  const v = P.dist / P.dur;
  startMove(m, c, d.x * v, P.up, d.z * v, P.dur, P.up > 0 ? true : false, false);
}
function castLeap(m, c) {
  const P = c.P;
  const p = c.p;
  const ax = c.ax - p.x;
  const az = c.az - p.z;
  const d = moveDir(c, 'aim');
  let dist = P.dist;
  if (P.toAim) dist = clamp(Math.sqrt(ax * ax + az * az), 2, P.dist);
  const v = dist / P.dur;
  startMove(m, c, d.x * v, 14 * P.dur, d.z * v, P.dur, false, true);
}

// Runs after movement each tick: contact hits, trails, landing.
export function updateDash(m, p, dt) {
  const D = p.dash;
  const c = D.c;
  const P = c.P;
  D.t += dt;
  if (p.life !== LIFE.ALIVE) {
    p.dash = null;
    return;
  }
  const mx = p.x - D.lx;
  const mz = p.z - D.lz;
  const len = Math.sqrt(mx * mx + mz * mz);
  let stop = false;
  if (P.hitR > 0 && (P.dmg > 0 || P.onHit.length) && len > 0.01) {
    const buf = m.grab();
    m.query((p.x + D.lx) / 2, (p.z + D.lz) / 2, len / 2 + P.hitR + 1.5, buf);
    for (let i = 0; i < buf.length; i++) {
      const u = buf[i];
      if (!isHostile(m, p, u) || D.hits.includes(u.id)) continue;
      if (raySphereCapsule(u, D.lx, D.ly + 0.9, D.lz, mx / len, 0, mz / len, len, P.hitR) < 0) continue;
      D.hits.push(u.id);
      hit(m, c, u, P.dmg, u.x, u.y + 1, u.z, 1);
      m.statMax(p, 'multiHit', D.hits.length);
      if (P.stopOnHit) stop = true;
    }
    m.free(buf);
  }
  if (P.trail) {
    D.trail -= len;
    if (D.trail <= 0) {
      D.trail = 2.5;
      spawnZone(m, subCtx(c, P.trail.P, p.x, p.y, p.z), P.trail, p.x, m.world.groundAt(p.x, p.z, p.y), p.z);
    }
  }
  D.lx = p.x;
  D.ly = p.y;
  D.lz = p.z;
  // Humans move themselves: wait for their acknowledgement (or give up after half a second).
  if (D.ackT < 0) {
    if (p.ackedMove >= D.mid || D.t > 0.5) D.ackT = D.t;
    else return;
  }
  const el = D.t - D.ackT;
  const landed = D.leap ? el > D.dur * 0.5 && (p.grounded || el > D.dur + 1.2) : el >= D.dur;
  if (!landed && !stop) return;
  p.dash = null;
  if (stop) m.forceDash(p, 0, 0, 0, 0.05, false);
  if (P.r > 0) {
    m.fx('land', p.id, p.x, p.y, p.z, p.x, p.y, p.z, P.r);
    burst(m, c, p.x, p.y, p.z, P.r, P.landDmg);
  }
  if (P.onEnd.length) runEffects(m, P.onEnd, c, null, p.x, p.y, p.z, null);
}

function castBlink(m, c) {
  const P = c.P;
  const p = c.p;
  const g = groundTarget(m, c, P.range, !P.toAim);
  const pos = { x: g.x, z: g.z };
  m.world.collideCircle(pos, 0.55, g.y + 0.1, 1.8);
  const fx = p.x;
  const fy = p.y;
  const fz = p.z;
  m.teleport(p, pos.x, m.world.groundAt(pos.x, pos.z, g.y + 1) + 0.05, pos.z);
  m.fx('blink', p.id, fx, fy, fz, p.x, p.y, p.z, 1);
  if (P.r > 0) burst(m, c, p.x, p.y, p.z, P.r, P.dmg);
  if (P.onEnd.length) runEffects(m, P.onEnd, c, null, p.x, p.y, p.z, null);
}

function castBuff(m, c) {
  const p = c.p;
  const P = c.P;
  for (let i = 0; i < p.auras.length; i++) if (p.auras[i].c.spec.id === c.spec.id) p.auras.splice(i--, 1);
  p.auras.push({ c, left: P.dur, tick: 0 });
}
export function updateAuras(m, p, dt) {
  for (let i = 0; i < p.auras.length; i++) {
    const a = p.auras[i];
    const P = a.c.P;
    a.left -= dt;
    a.tick -= dt;
    if (a.tick <= 0 && P.r > 0) {
      a.tick += P.pulse;
      areaTick(m, a.c, p.x, p.y, p.z, P.r, P.pulse, P.dps, P.heal, 0, P.onTick, P.onAlly);
    }
    if (a.left <= 0) {
      p.auras.splice(i--, 1);
      if (P.onEnd.length) runEffects(m, P.onEnd, a.c, null, p.x, p.y, p.z, null);
    }
  }
}

// One pulse of a zone / aura: damage and effects for enemies, healing and effects for allies.
export function areaTick(m, c, x, y, z, r, tick, dps, heal, pull, onTick, onAlly) {
  const buf = m.grab();
  m.query(x, z, r + 1.5, buf);
  for (let i = 0; i < buf.length; i++) {
    const u = buf[i];
    const ex = u.x - x;
    const ez = u.z - z;
    const rr = r + u.radius * 0.6;
    if (ex * ex + ez * ez > rr * rr || u.y > y + 5 || u.y + u.height < y - 4) continue;
    if (isHostile(m, c.p, u)) {
      if (dps > 0) hit(m, c, u, dps * tick, u.x, u.y + 1, u.z, 0.25, x, z, true);
      if (pull) pullTo(m, u, x, z, pull);
      if (onTick.length) runEffects(m, onTick, c, u, u.x, u.y, u.z, null);
    } else if (u.team === c.p.team && u.isPlayer && u.life === LIFE.ALIVE) {
      if (heal > 0) healUnit(m, u, heal * tick * c.p.dmg * c.mul, c.p);
      if (onAlly.length) runEffects(m, onAlly, { ...c, p: u, owner: c.p }, null, u.x, u.y, u.z, null);
    }
  }
  m.free(buf);
}

function castStealth(m, c) {
  const p = c.p;
  applyStatus(m, p, 'stealth', c.P.dur, 0, p, c.slot);
  if (c.P.haste) applyStatus(m, p, 'haste', c.P.dur, c.P.haste, p, c.slot);
  p.ambush = c.P.ambush;
  castBuff(m, c);
}

function castHeal(m, c) {
  const P = c.P;
  const p = c.p;
  const give = (u) => {
    if (P.heal || P.healPct) {
      const amount = P.heal * p.dmg * c.mul + P.healPct * u.maxHp;
      if (P.dur > 0) applyStatus(m, u, 'regen', P.dur, amount / P.dur / p.dmg, p, c.slot);
      else healUnit(m, u, amount, p);
    }
    if (P.onAlly.length) runEffects(m, P.onAlly, { ...c, p: u, owner: p }, null, u.x, u.y, u.z, null);
    m.fx('heal', p.id, p.x, p.y + 1, p.z, u.x, u.y + 1, u.z, 1);
  };
  if (P.range > 0) {
    let best = p;
    let bs = 0.85;
    for (const u of m.teams[p.team].members) {
      if (u === p || u.life !== LIFE.ALIVE) continue;
      const ex = u.x - c.ox;
      const ey = u.y + 1 - c.oy;
      const ez = u.z - c.oz;
      const d = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
      const dot = (ex * c.dx + ey * c.dy + ez * c.dz) / d;
      if (d <= P.range && dot > bs) {
        bs = dot;
        best = u;
      }
    }
    give(best);
  } else {
    for (const u of m.teams[p.team].members) {
      if (u.life !== LIFE.ALIVE) continue;
      if (u === p || Math.hypot(u.x - p.x, u.z - p.z) <= P.r) give(u);
    }
  }
}

function castDeploy(m, c) {
  const P = c.P;
  const g = groundTarget(m, c, P.range);
  const { x, z } = g;
  for (let i = 0; i < P.count; i++) {
    const a = (i / P.count) * 6.283;
    const off = i === 0 ? 0 : 1.8;
    const px = x + Math.cos(a) * off;
    const pz = z + Math.sin(a) * off;
    spawnDeploy(m, c, P, px, m.world.groundAt(px, pz, c.p.y + 1), pz);
  }
}

// ---- effects ---------------------------------------------------------------------------------

function condOk(m, e, c, tgt, info) {
  const p = c.p;
  switch (e.if) {
    case '': return true;
    case 'low': return !!tgt && tgt.hp < tgt.maxHp * 0.35;
    case 'full': return !!tgt && tgt.hp > tgt.maxHp * 0.9;
    case 'selfLow': return p.hp < p.maxHp * 0.4;
    case 'barrier': return p.barrier > 0;
    case 'player': return !!tgt && !!tgt.isPlayer;
    case 'monster': return !!tgt && !!tgt.isMonster;
    case 'downed': return !!tgt && !!tgt.isPlayer && tgt.life !== LIFE.ALIVE;
    case 'crit': return !!info && !!info.crit;
    case 'air': return !p.grounded;
    default: return !!tgt && hadStatus(tgt, e.if);
  }
}

const MAX_DEPTH = 3;

// Runs a compiled effect list. tgt = enemy involved (or null), (x, y, z) = where it happened.
export function runEffects(m, list, c, tgt, x, y, z, info) {
  if (c.depth > MAX_DEPTH) return;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!condOk(m, e, c, tgt, info)) continue;
    if (e.every && ++e.seen % e.every !== 0) continue;
    if (e.icd && m.time - e.last < e.icd && !(e.all && m.time === e.last)) continue;
    if (e.chance < 1 && !m.rng.chance(e.chance)) continue;
    e.last = m.time;
    if (e.at === 'self') runEffect(m, e, c, tgt, c.p.x, c.p.y, c.p.z);
    else runEffect(m, e, c, tgt, x, y, z);
  }
}

function allies(m, p, r, fn) {
  if (!(r > 0) || !p.isPlayer) return fn(p);
  for (const u of m.teams[p.team].members) {
    if (u.life === LIFE.ALIVE && (u === p || Math.hypot(u.x - p.x, u.z - p.z) <= r)) fn(u);
  }
}

function runEffect(m, e, c, tgt, x, y, z) {
  const p = c.p;
  const src = c.owner || p; // aura effects run "as" the ally but are credited to the owner
  switch (e.do) {
    case 'status':
      if (tgt) applyStatus(m, tgt, e.id, e.dur, e.power, src, c.slot, c.mul);
      break;
    case 'dmg':
      if (tgt) hit(m, subCtx(c, e.P, x, y, z), tgt, e.dmg, x, y, z, 0);
      break;
    case 'knock':
      if (tgt) knock(m, tgt, p.x, p.z, e.v, e.up);
      break;
    case 'pull':
      if (tgt) pullTo(m, tgt, p.x, p.z, e.v);
      break;
    case 'cull':
      if (tgt) cullUnit(m, src, tgt, e.below, c.slot, c.depth);
      break;
    case 'spread':
      if (tgt && hadStatus(tgt, e.id)) {
        const s = tgt.st[STATUS_IDS.indexOf(e.id)];
        const alive = s.n > 0; // a dead player's statuses are already cleared: fall back to the defaults
        const buf = m.grab();
        m.query(x, z, e.r, buf);
        for (let i = 0; i < buf.length; i++) {
          const u = buf[i];
          if (u !== tgt && isHostile(m, p, u) && Math.hypot(u.x - x, u.z - z) <= e.r) applyStatus(m, u, e.id, alive ? Math.max(1.5, s.t) : 3, alive ? s.raw : -1, src, c.slot, 1);
        }
        m.free(buf);
      }
      break;
    case 'detonate': {
      if (!tgt) break;
      const k = stacksLeft(tgt, e.id);
      if (k <= 0) break;
      clearStatus(tgt, e.id);
      const sc = subCtx(c, e.P, x, y, z);
      if (e.r > 0) {
        m.fx('fire_burst', p.id, x, y, z, x, y, z, e.r);
        burst(m, sc, x, y, z, e.r, e.dmg * k);
      } else hit(m, sc, tgt, e.dmg * k, x, y, z, 0);
      break;
    }
    case 'explode':
      m.fx(e.fx, p.id, x, y, z, x, y, z, e.r);
      burst(m, subCtx(c, e.P, x, y, z), x, y, z, e.r, e.dmg);
      break;
    case 'zone':
      spawnZone(m, subCtx(c, e.P, x, y, z), e, x, Math.min(y, m.world.groundAt(x, z, y + 0.5)), z);
      break;
    case 'shards': {
      const sc = subCtx(c, e.P, x, y, z);
      const near = e.aim === 'nearest' ? m.nearestHostile(p, x, y + 1, z, e.range, tgt ? [tgt] : []) : null;
      const base = e.aim === 'forward' ? Math.atan2(c.dx, c.dz) : near ? Math.atan2(near.x - x, near.z - z) : m.rng.next() * 6.283;
      const fan = e.aim === 'around' ? 6.283 : 0.5;
      for (let i = 0; i < e.count; i++) {
        const a = base + (e.count > 1 ? (i / (e.aim === 'around' ? e.count : e.count - 1) - (e.aim === 'around' ? 0 : 0.5)) * fan : 0);
        // forward shots follow the aim up and down as well
        const up = e.aim === 'forward' ? c.dy / Math.max(0.2, Math.hypot(c.dx, c.dz)) : 0.04;
        const pr = spawnProjectile(m, sc, e, x, y + 1, z, Math.sin(a), up, Math.cos(a), e.dmg);
        if (tgt) pr.hits.push(tgt.id);
      }
      break;
    }
    case 'chain': {
      const first = m.nearestHostile(p, x, y + 1, z, e.r, tgt ? [tgt] : []);
      if (first) chainFrom(m, subCtx(c, e.P, x, y, z), first, x, y + 1, z, e.dmg, e.jumps - 1, e.r, 0.9);
      break;
    }
    case 'deploy':
      for (let i = 0; i < e.count; i++) {
        // one object goes in front of the caster, several spread around the point
        const a = e.count === 1 ? Math.atan2(c.dx, c.dz) : (i / e.count) * 6.283;
        const o = e.count === 1 && Math.hypot(x - p.x, z - p.z) > 1 ? 0 : e.count > 1 ? 1.5 : 2.5;
        spawnDeploy(m, subCtx(c, e.P, x, y, z), e, x + Math.sin(a) * o, m.world.groundAt(x + Math.sin(a) * o, z + Math.cos(a) * o, y + 1), z + Math.cos(a) * o);
      }
      break;
    case 'buff':
      allies(m, p, e.r, (u) => applyStatus(m, u, e.id, e.dur, e.power, src, c.slot));
      break;
    case 'heal':
      allies(m, p, e.r, (u) => healUnit(m, u, e.heal * src.dmg + e.pct * u.maxHp, src));
      break;
    case 'barrier':
      allies(m, p, e.r, (u) => addBarrier(m, u, e.pct * u.maxHp + e.amount * src.dmg, src));
      break;
    case 'cleanse':
      allies(m, p, e.r, cleanse);
      break;
    case 'cd':
      if (!p.isPlayer) break;
      for (let s = 0; s < 4; s++) {
        if (e.slot === 'all' || e.slot === s || (e.slot === 'self' && s === c.slot) || (e.slot === 'others' && s !== c.slot)) {
          if (p.cds[s] > 0) p.cds[s] = Math.max(0.01, p.cds[s] - (e.frac ? p.cds[s] * e.frac : e.sec));
        }
      }
      break;
    case 'charge': {
      const s = e.slot === 'self' ? c.slot : e.slot;
      if (p.isPlayer && s >= 0) p.charges[s] = Math.min(maxCharges(p, s), p.charges[s] + e.n);
      break;
    }
    case 'empower': {
      if (!p.isPlayer) break;
      const slot = e.slot === 'self' ? c.slot : e.slot;
      const old = p.empower.find((q) => q.e === e);
      if (old) {
        old.n = e.n;
        old.until = m.time + e.dur;
      } else p.empower.push({ e, slot, mul: e.mul, n: e.n, until: m.time + e.dur });
      break;
    }
    case 'recast': {
      const s = e.slot === 'self' ? c.slot : e.slot;
      if (p.isPlayer && c.depth === 0 && s >= 0) repeatCast(m, p, s, c.mul * e.mul, e.delay);
      break;
    }
    case 'gold':
      if (p.isPlayer) m.giveGold(p, e.n);
      break;
    case 'hop':
      m.impulse(p, 0, e.v, 0);
      break;
    default:
      throw new Error(`unknown effect ${e.do}`);
  }
}

// ---- validation (used by tests, and by anyone authoring data) -----------------------------------

function checkKeys(errs, where, obj, allowed) {
  for (const k in obj) if (!(k in allowed)) errs.push(`${where}: unknown key '${k}'`);
}
function checkIds(errs, where, o) {
  if (o.projectile !== undefined && !PROJECTILE_IDS.includes(o.projectile)) errs.push(`${where}: unknown projectile '${o.projectile}'`);
  if (o.zone !== undefined && !ZONE_IDS.includes(o.zone)) errs.push(`${where}: unknown zone '${o.zone}'`);
  if (o.deploy !== undefined && !DEPLOY_IDS.includes(o.deploy)) errs.push(`${where}: unknown deploy '${o.deploy}'`);
  if (o.fx && o.fx !== 'none' && !FX_IDS.includes(o.fx)) errs.push(`${where}: unknown fx '${o.fx}'`);
  if (o.anim && !ANIM.includes(o.anim)) errs.push(`${where}: unknown anim '${o.anim}'`);
}
export function validateEffects(errs, where, list) {
  if (!Array.isArray(list)) return void errs.push(`${where}: must be a list of effects`);
  list.forEach((e, i) => {
    const w = `${where}[${i}]`;
    const def = EFFECTS[e.do];
    if (!def) return void errs.push(`${w}: unknown effect '${e.do}'`);
    checkKeys(errs, `${w} ${e.do}`, e, { ...EFFECT_COMMON, ...def });
    checkIds(errs, w, e);
    if (e.if && !conds().has(e.if)) errs.push(`${w}: unknown condition '${e.if}'`);
    if (['status', 'buff', 'spread', 'detonate'].includes(e.do) && e.id && !STATUS_IDS.includes(e.id)) errs.push(`${w}: unknown status '${e.id}'`);
    for (const k of LISTS) if (e[k]) validateEffects(errs, `${w}.${k}`, e[k]);
  });
}
function validateParams(errs, w, kind, P) {
  checkKeys(errs, w, P, { ...COMMON, ...KINDS[kind].def });
  checkIds(errs, w, P);
  for (const k of LISTS) if (P[k]) validateEffects(errs, `${w}.${k}`, P[k]);
  for (const k in P.bonus || {}) if (!STATUS_IDS.includes(k)) errs.push(`${w}: bonus for unknown status '${k}'`);
  if (P.trail) {
    checkKeys(errs, `${w}.trail`, P.trail, ZONE_DEF);
    checkIds(errs, `${w}.trail`, P.trail);
  }
  if (P.attack) {
    checkKeys(errs, `${w}.attack`, P.attack, ATTACK_DEF);
    checkIds(errs, `${w}.attack`, P.attack);
    if (P.attack.onHit) validateEffects(errs, `${w}.attack.onHit`, P.attack.onHit);
  }
  if (P.aura) {
    checkKeys(errs, `${w}.aura`, P.aura, AURA_DEF);
    if (P.aura.onTick) validateEffects(errs, `${w}.aura.onTick`, P.aura.onTick);
    if (P.aura.onAlly) validateEffects(errs, `${w}.aura.onAlly`, P.aura.onAlly);
  }
}

// Returns a list of problems; empty means the character is well formed.
export function validateCharacter(ch) {
  const errs = [];
  for (const k of ['hp', 'speed', 'damage']) if (!(ch[k] > 0)) errs.push(`${ch.id}: ${k} missing`);
  if (!Array.isArray(ch.abilities) || ch.abilities.length !== 4) return [...errs, `${ch.id}: needs 4 ability slots`];
  ch.abilities.forEach((list, slot) => {
    if (list[0].unlock) errs.push(`${list[0].id}: the default ability must not be locked`);
    list.forEach((a, i) => {
      const w = a.id;
      if (a.slot !== slot) errs.push(`${w}: slot should be ${slot}`);
      if (i > 0 && !a.unlock) errs.push(`${w}: alternates need 'unlock'`);
      if (!KINDS[a.kind]) return void errs.push(`${w}: unknown kind '${a.kind}'`);
      if (!a.name || !a.desc || !(a.cd > 0)) errs.push(`${w}: name, desc and cd are required`);
      validateParams(errs, w, a.kind, a.params || {});
      for (const t in a.upgrades || {}) {
        const seen = new Set();
        a.upgrades[t].forEach((u, k) => {
          const uw = `${w} T${t}[${k}] ${u.name}`;
          if (!u.id || !u.name || !u.desc || !u.mods) return void errs.push(`${uw}: id, name, desc and mods are required`);
          if (seen.has(u.id)) errs.push(`${uw}: duplicate id`);
          seen.add(u.id);
          const kind = (u.mods.set && u.mods.set.kind) || a.kind;
          if (!KINDS[kind]) return void errs.push(`${uw}: unknown kind '${kind}'`);
          const base = { cd: a.cd, charges: 1, kind, ...COMMON, ...KINDS[kind].def, ...a.params };
          for (const k2 in u.mods) {
            if (SHORT.has(k2)) validateEffects(errs, `${uw}.${k2}`, u.mods[k2]);
            else if (!['set', 'add', 'mul', 'push', 'other'].includes(k2)) errs.push(`${uw}: unknown mod '${k2}'`);
          }
          for (const op of ['set', 'add', 'mul', 'push']) {
            for (const path in u.mods[op] || {}) {
              const head = path.split('.')[0];
              if (!(head in base)) errs.push(`${uw}: ${op} '${path}' does not exist for kind '${kind}'`);
              else if (op === 'mul' && !getPath({ ...base, attack: base.attack && { ...ATTACK_DEF, ...base.attack }, aura: base.aura && { ...AURA_DEF, ...base.aura } }, path)) errs.push(`${uw}: mul '${path}' has no base value (multiplying 0)`);
              if (op === 'push') validateEffects(errs, `${uw}.push.${path}`, u.mods.push[path]);
            }
          }
          try {
            const spec = buildSpec(a, [u]);
            const raw = {};
            for (const k2 in spec.P) if (!LISTS.includes(k2) && !['attack', 'aura', 'trail'].includes(k2)) raw[k2] = spec.P[k2];
            validateParams(errs, uw, kind, raw);
          } catch (e) {
            errs.push(`${uw}: ${e.message}`);
          }
        });
      }
    });
  });
  if (ch.mastery) for (const k in ch.mastery.on || {}) validateEffects(errs, `${ch.id} mastery.${k}`, ch.mastery.on[k]);
  return errs;
}
