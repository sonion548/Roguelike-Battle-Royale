// What every reworked item promises in its text, measured in the simulation, and how loot and chests hand it out.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { CHARACTERS, CHAR_IDS, ITEMS, ITEM_IDS } from '../shared/data/index.js';
import { applyStatus, hasStatus, hit, hurt, speedMul, statusPower } from '../server/game/combat.js';
import { runHooks } from '../server/game/items.js';
import { spawnProjectile } from '../server/game/entities.js';
import { spawnMonster } from '../server/game/monsters.js';
import { effectiveCd } from '../server/game/abilities.js';
import { BTN, CHEST_TYPES, LIFE, MODES, aim, arena, attack, direct, near, put, run } from './arena.mjs';

const lost = (u, fn) => {
  const h = u.hp + u.barrier;
  fn();
  return h - u.hp - u.barrier;
};
const duo = (items, chars = ['maren', 'maren'], o = {}) => {
  const m = arena(chars, { items: [items], ...o });
  return [m, m.players[0], m.players[1]];
};

// ---- Echo Bell: the copy always adds to the original, for every special in the game -------------------
for (const char of CHAR_IDS) {
  for (const ability of CHARACTERS[char].abilities[3]) {
    const total = (bell) => {
      const loadout = CHARACTERS[char].abilities.map((l) => l[0].id);
      loadout[3] = ability.id;
      const m = arena([char, char, 'maren'], { items: [bell ? { echo_bell: 1 } : {}], teams: [0, 0, 1], loadouts: [loadout], seed: 11 });
      const [me, mate, foe] = m.players;
      put(m, mate, -2, 0);
      m.rng.chance = () => false;
      for (const p of m.players) p.stats.regen = 0;
      let harm = 0;
      let heal = 0;
      let hidden = 0;
      let barrier = 0;
      let mended = 0;
      let quick = 0; // a special that only makes you faster
      let pressed = false;
      foe.maxHp = mate.maxHp = 1e6;
      foe.hp = 1e6;
      mate.hp = 1e5;
      me.maxHp = 1e6;
      me.hp = 1e5;
      if (me.pack) run(m, 0.2); // his beasts come out first
      const before = (me.rec.healing || 0);
      run(m, { stampede: 4.2, den: 6 }[ability.kind] || 24, () => { // (after the stampede his beasts only bite on as always)
        if (ability.kind !== 'den') harm += Math.max(0, 1e6 - foe.hp);
        else for (const { unit: b } of me.pack.members) if (b) (mended += Math.max(0, b.hp - b.maxHp / 2) / b.maxHp), (b.hp = b.maxHp / 2), (b.lastHurt = m.time); // a den heals his beasts
        foe.hp = 1e6;
        put(m, foe, 5, 0);
        if (!me.dash) put(m, me, me.x, me.z, me.y);
        aim(me, foe, !pressed ? BTN.SPECIAL : ability.params.mirror ? BTN.PRIMARY : 0); // a shadow only repeats what I do
        pressed = true;
        me.cds[3] = 99;
        quick += hasStatus(me, 'swift') ? 0.05 : 0;
        hidden += me.sm & (1 << 13) ? 0.05 : 0;
        barrier = me.rec.barrier || 0;
      });
      heal = (me.rec.healing || 0) - before;
      return { harm, heal, mended, hidden, barrier, quick: harm + heal + hidden + barrier > 0 ? 0 : quick };
    };
    const a = total(false);
    const b = total(true);
    const k = Object.keys(a).filter((q) => a[q] > 0.5);
    assert.ok(k.length, `${ability.id} does something measurable: ${JSON.stringify(a)}`);
    for (const q of k) assert.ok(b[q] > a[q] * (q === 'barrier' ? 0.99 : 1.2) && b[q] < a[q] * 2, `Echo Bell on ${ability.id}: ${q} ${a[q].toFixed(1)} -> ${b[q].toFixed(1)}`);
  }
}

// ---- items that used to need a kill work in a 1v1, once per 10 s and opponent ---------------------------
for (const id of ['funeral_powder', 'gravity_pearl', 'overclock_core']) {
  const [m, me, foe] = duo({ [id]: 1 });
  me.cds[3] = 20;
  me.charges[3] = 0;
  foe.hp = foe.maxHp * 0.55;
  const h = lost(foe, () => hit(m, attack(me), foe, (foe.maxHp * 0.1) / me.dmg, foe.x, 1, foe.z, 0));
  run(m, 0.6);
  if (id === 'funeral_powder') assert.ok(h > foe.maxHp * 0.1 + me.dmg * 0.95, 'the wound bursts for 100%');
  if (id === 'gravity_pearl') assert.ok(m.zones.length === 1 && statusPower(foe, 'vuln') > 0.19, 'a well opens and exposes');
  if (id === 'overclock_core') assert.ok(me.cds[3] < 17.6 && statusPower(me, 'swift') > 0.29, 'cooldowns fall, attacks speed up');
  assert.ok(!ITEMS[id].br, `${id} stays in the duel draft`);
  // not again right away
  me.cds[3] = 20;
  m.zones.length = 0;
  foe.hp = foe.maxHp * 0.55;
  const again = lost(foe, () => hit(m, attack(me), foe, (foe.maxHp * 0.1) / me.dmg, foe.x, 1, foe.z, 0));
  assert.ok((id !== 'funeral_powder' || again < h) && m.zones.length === 0 && me.cds[3] === 20, `${id} rests 10 s per opponent`);
}
{ // a second match on the same server: wells still bite
  for (let k = 0; k < 2; k++) {
    const [m, me, foe] = duo({ gravity_pearl: 1 });
    runHooks(m, me, 'kill', { tgt: foe, x: foe.x, y: foe.y, z: foe.z, slot: 0, depth: 0 });
    assert.ok(lost(foe, () => run(m, 2)) > me.dmg * 0.6, `well deals damage in match ${k + 1}`);
  }
}

// ---- bonuses that share a status add up -------------------------------------------------------------------
{
  const [m, me, foe] = duo({ notched_whetstone: 1, trail_boots: 1, lucky_lockpick: 1 });
  run(m, 6);
  assert.ok(near(speedMul(me), 1.14), 'boots: +14% after 4 s of peace');
  runHooks(m, me, 'crit', { tgt: foe, slot: 0 });
  assert.ok(near(speedMul(me), 1.26), 'whetstone comes on top');
  runHooks(m, me, 'chest', { cost: 10, slot: -1 });
  assert.ok(near(speedMul(me), 1.51), 'so does the lockpick');
  me.lastFight = m.time;
  m.storm.r = 1; // outside the circle, in a fight
  put(m, me, 60, 0);
  run(m, 1.2, () => (me.lastFight = m.time));
  assert.ok(statusPower(me, 'haste') >= 0.14, 'boots work outside the circle even while fighting');
}
{ // whetstone: a dash right after a crit comes back 25% sooner
  const cd = (crit) => {
    const [m, me, foe] = duo({ notched_whetstone: 1 }, ['kestrel', 'maren']);
    if (crit) runHooks(m, me, 'crit', { tgt: foe, slot: 0 });
    aim(me, foe, BTN.UTILITY);
    m.tick();
    return me.cds[2] / effectiveCd(me, 2);
  };
  assert.ok(near(cd(false) - cd(true), 0.25, 0.03), `${cd(false)} ${cd(true)}`);
}
{ // attack speed of Quick Band and Overclock Core adds up
  const [m, me, foe] = duo({ quick_band: 1, overclock_core: 1 });
  runHooks(m, me, 'cast', { slot: 1, spec: me.specs[1] });
  runHooks(m, me, 'kill', { tgt: foe, x: 0, y: 0, z: 0, slot: 0, depth: 0 });
  assert.ok(near(statusPower(me, 'swift'), 0.37));
  assert.ok(near(me.stats.haste, 1.05));
}

// ---- defence ----------------------------------------------------------------------------------------------
{
  const [m, me, foe] = duo({ iron_scale: 1 });
  const taken = [];
  for (let i = 0; i < 12; i++) taken.push(lost(me, () => hurt(m, foe, me, 6, direct())));
  assert.deepEqual(taken.map((v) => Math.round(v)), [6, 6, 6, 6, 6, 3, 6, 6, 6, 6, 6, 3], 'every 6th hit is halved');
  assert.equal(m.log.filter((e) => e.s === 'clank').length, 2);
  assert.ok(near(lost(me, () => hurt(m, foe, me, 6, direct({ dot: true }))), 6), 'burning goes through');
}
{
  const [m, me, foe] = duo({ stone_heart: 1 });
  assert.ok(near(lost(me, () => hurt(m, foe, me, 20, direct())), 10), 'first hit after a rest is halved');
  assert.ok(near(lost(me, () => hurt(m, foe, me, 20, direct())), 10), 'so is everything in the next second');
  run(m, 1.2);
  assert.ok(near(lost(me, () => hurt(m, foe, me, 20, direct())), 20), 'then no more');
  run(m, 6.5);
  me.hp = me.maxHp;
  assert.ok(near(lost(me, () => hurt(m, foe, me, 20, direct())), 10), 'and again after 6 s');
}
{
  const [m, me, foe] = duo({ mirror_mask: 1 });
  me.stats.regen = 0;
  const small = me.maxHp * 0.03;
  assert.ok(near(lost(me, () => hurt(m, foe, me, small, direct())), small), 'a small hit does not use up the mask');
  let back = 0;
  assert.equal(lost(me, () => (back = lost(foe, () => hurt(m, foe, me, 40, direct())))), 0, 'the big one is negated');
  assert.ok(near(back, me.dmg, 0.05), 'and answered for 100%');
  assert.ok(lost(me, () => hurt(m, foe, me, 40, direct())) > 39, 'then it rests');
}
{
  const [m, me, foe] = duo({ thistle_charm: 1 });
  const spikes = lost(foe, () => run(m, 5.1, () => hurt(m, foe, me, 0.5, direct())));
  assert.ok(near(spikes / me.dmg, 1.5, 0.2), `three thorns of 50% in 5 s, not one per hit: ${(spikes / me.dmg).toFixed(2)}`);
  put(m, foe, 14, 0);
  run(m, 3);
  assert.ok(lost(foe, () => hurt(m, foe, me, 5, direct())) <= 0, 'out of reach');
}

// ---- things that happen on a hit --------------------------------------------------------------------------
{ // the number in Ember Vial's text, and the flare on a burning target
  const [m, me, foe] = duo({ ember_vial: 1 });
  foe.stats.regen = 0;
  m.rng.chance = (k) => k < 1 && k > 0.09; // items trigger, crits (5%) do not
  const once = lost(foe, () => (hit(m, attack(me), foe, 0.01, foe.x, 1, foe.z, 1), (m.rng.chance = () => false), run(m, 4)));
  assert.ok(near(once / me.dmg, 1.06, 0.08), `ignites for 105%: ${(once / me.dmg).toFixed(2)}`);
  applyStatus(m, foe, 'burn', 3, 0.01, me);
  m.rng.chance = (k) => k < 1 && k > 0.09;
  assert.ok(near(lost(foe, () => hit(m, attack(me), foe, 0.01, foe.x, 1, foe.z, 1)) / me.dmg, 0.41, 0.05), 'flares for 40%');
  assert.ok(m.log.some((e) => e.s === 'flare'));
}
{ // every third chill roots
  const [m, me, foe] = duo({ rime_bead: 1 });
  m.rng.chance = (k) => k > 0.1;
  const roots = [];
  for (let i = 0; i < 3; i++) {
    hit(m, attack(me), foe, 0.01, foe.x, 1, foe.z, 1);
    roots.push(foe.st[5].t > 0);
  }
  assert.deepEqual(roots, [false, false, true]);
  assert.ok(near(statusPower(foe, 'chill'), 0.3));
}
{ // Leech Fang: 8%, and what is left over becomes a barrier of at most 10%
  const [m, me, foe] = duo({ leech_fang: 1 });
  foe.maxHp = foe.hp = 1e5;
  me.stats.regen = 0;
  me.hp = me.maxHp / 2;
  m.rng.chance = () => false;
  assert.ok(near(-lost(me, () => hit(m, attack(me), foe, 10, foe.x, 1, foe.z, 0)), me.dmg * 0.8, 0.03));
  me.hp = me.maxHp;
  for (let i = 0; i < 40; i++) hit(m, attack(me), foe, 10, foe.x, 1, foe.z, 0);
  assert.ok(near(me.barrier, me.maxHp * 0.1), `barrier ${me.barrier}`);
}
{ // Red Ledger: 75% over 3 s, and a trail that gives away a hidden target
  const [m, me, foe] = duo({ red_ledger: 1 });
  foe.stats.regen = 0;
  const bleed = lost(foe, () => (runHooks(m, me, 'crit', { tgt: foe, slot: 0 }), run(m, 4)));
  assert.ok(near(bleed / me.dmg, 0.75, 0.08), `${(bleed / me.dmg).toFixed(2)}`);
  applyStatus(m, foe, 'stealth', 5, 0, foe);
  runHooks(m, me, 'crit', { tgt: foe, slot: 0 });
  m.log.length = 0;
  run(m, 2.5, () => put(m, foe, foe.x + 0.3, 0));
  assert.ok(m.log.filter((e) => e.s === 'blood').length >= 2, 'leaves a trail');
}
{ // Spare Coil: the quick second throw deals 60%, a patient one all of it
  const dealt = (gap) => {
    const [m, me, foe] = duo({ spare_coil: 1 }, ['kestrel', 'maren']);
    foe.maxHp = foe.hp = 1e5;
    foe.stats.regen = 0;
    m.rng.chance = () => false;
    assert.equal(me.charges[1], 2);
    const out = [];
    for (let i = 0; i < 2; i++) {
      out.push(lost(foe, () => run(m, i ? 3 : gap, (k) => (put(m, me, 0, 0), put(m, foe, 4, 0), aim(me, foe, k === 0 ? BTN.SECONDARY : 0)))));
    }
    return out[1] / out[0];
  };
  assert.ok(near(dealt(1), 0.6, 0.05), `${dealt(1)}`);
  assert.ok(near(dealt(3), 1, 0.05));
}

// ---- Frost Lantern: line of sight, nothing hidden ----------------------------------------------------------
{
  const [m, me, foe] = duo({ frost_lantern: 1 });
  foe.stats.regen = 0;
  assert.ok(lost(foe, () => run(m, 2.1)) > me.dmg * 0.5, 'burns with cold in the open');
  assert.ok(m.log.some((e) => e.s === 'frost_ring' && e.v === 8), 'both sides see the ring');
  applyStatus(m, foe, 'stealth', 9, 0, foe);
  const h = foe.hp;
  run(m, 2.1);
  assert.ok(foe.hp >= h && foe.sm & (1 << 13), 'a hidden enemy is neither hurt nor revealed');
  foe.st[13].t = 0.01;
  applyStatus(m, me, 'stealth', 9, 0, me);
  m.log.length = 0;
  run(m, 2.1);
  assert.ok(!m.log.some((e) => e.s === 'frost_ring'), 'dark while its owner hides');
  const [m2, a, b] = duo({ frost_lantern: 1 });
  b.stats.regen = 0;
  m2.world.los = () => false;
  assert.ok(lost(b, () => run(m2, 2.1)) <= 0, 'not through rock');
  void a;
}

// ---- legendaries ---------------------------------------------------------------------------------------------
{
  const [m, me, foe] = duo({ void_crown: 1 });
  me.hp = me.maxHp / 2;
  const boss = spawnMonster(m, 'warlord', 3, 3, null);
  boss.hp = boss.maxHp * 0.1;
  runHooks(m, me, 'hit', { c: attack(me), tgt: boss, slot: 0 });
  assert.ok(!boss.dead && near(me.hp, me.maxHp / 2), 'the Warlord is safe from the crown');
  foe.hp = foe.maxHp * 0.21;
  runHooks(m, me, 'hit', { c: attack(me), tgt: foe, slot: 0 });
  assert.equal(foe.life, LIFE.ALIVE);
  foe.hp = foe.maxHp * 0.19;
  runHooks(m, me, 'hit', { c: attack(me), tgt: foe, slot: 0 });
  m.tick();
  assert.notEqual(foe.life, LIFE.ALIVE, 'finished below 20%');
  assert.ok(me.hp > me.maxHp * 0.59, 'and healed for 10%');
}
{
  const [m, me, foe] = duo({ broken_hourglass: 1 }, ['cinder', 'maren']);
  const spec = me.specs[1];
  assert.ok(near(effectiveCd(me, 1), spec.cd * 0.65));
  me.cds[1] = 5;
  me.charges[1] = 0;
  put(m, foe, 12, 0);
  const pr = spawnProjectile(m, { ...attack(foe), p: foe }, { projectile: 'nail', speed: 20, range: 60, r: 0.3 }, 10, me.y + 1.2, 0, -1, 0, 0, 1);
  runHooks(m, me, 'cast', { slot: 3, spec: me.specs[3] });
  assert.ok(near(me.cds[1], 5 - effectiveCd(me, 1) * 0.4));
  run(m, 0.8);
  assert.equal(pr.x, 10, 'the shot hangs in the air');
  run(m, 0.45);
  assert.ok(pr.x < 9, 'and flies on after a second');
}

// ---- every text says something true about numbers: flat stats ---------------------------------------------------
for (const id of ITEM_IDS) {
  const s = ITEMS[id].stats || {};
  for (const [k, sign] of [['hp', '+'], ['speed', '+'], ['crit', '+'], ['cdr', '-'], ['gold', '+'], ['xp', '+']]) {
    if (s[k]) assert.ok(ITEMS[id].desc.includes(`${s[k] < 0 ? '-' : sign}${Math.round(Math.abs(s[k]) * 100)}%`), `${id} says its ${k}`);
  }
  if (s.haste) assert.ok(ITEMS[id].desc.includes(`${Math.round(s.haste * 100)}% faster`), id);
  if (s.lifesteal) assert.ok(ITEMS[id].desc.includes(`${Math.round(s.lifesteal * 100)}%`), id);
}

// ---- chests: time, choice, a clear no -------------------------------------------------------------------------
{
  const open = CHEST_TYPES.map((t) => t.open);
  assert.ok(open[0] === 0 && open[1] >= 0.8 && open[2] >= 2, 'the better the chest, the longer it takes');
  const said = [];
  const m = arena(['maren', 'maren'], { human: [true, false], mode: { ...MODES.solo, players: 2 }, send: (id, msg) => id === 1 && msg.t === 'snap' && said.push(...msg.ev) });
  const [me, foe] = m.players;
  m.monsters.length = m.camps.length = 0;
  const chest = m.world.chests.find((c) => c.type === 1);
  put(m, foe, chest.x + 60, chest.z);
  const press = (secs, on = true) => run(m, secs, () => {
    put(m, me, chest.x + 1.2, chest.z, chest.y);
    me.input.btn = on ? BTN.INTERACT : 0;
  });
  const n = () => [...me.items.values()].reduce((a, b) => a + b, 0);
  me.stats.gold = 1;
  me.gold = CHEST_TYPES[1].cost - 1;
  press(1);
  press(0.2, false);
  const no = said.filter((e) => e.k === 'need');
  assert.ok(no.length === 1 && no[0].v === 1, 'one gold short: told so, once');
  me.gold = CHEST_TYPES[1].cost;
  press(0.5);
  hurt(m, foe, me, 1, direct());
  press(0.5);
  assert.equal(m.opened[chest.id], 0, 'a hit starts the opening again');
  press(1);
  assert.equal(m.opened[chest.id], 1);
  assert.equal(n(), 0, 'nothing is handed over yet');
  assert.equal(m.pickups.filter((q) => q.group).length, 2, 'two items to choose from');
  press(0.2, false);
  press(0.2);
  assert.equal(n(), 1);
  assert.equal(m.pickups.length, 0, 'the other one is gone');
}
// ---- dropped loot: the best item and two more, legendaries need a press of E ----------------------------------------
{
  const m = arena(['maren', 'maren', 'maren'], { items: [{}, {}, { undying_ember: 1, trail_boots: 1, ember_vial: 1, coil_spring: 1, rime_bead: 1, iron_scale: 1 }], human: [true, false, false] });
  const [me, , rich] = m.players;
  rich.items.delete('undying_ember');
  rich.items.set('void_crown', 1);
  put(m, rich, 30, 0);
  m.die(rich, null);
  run(m, 1);
  assert.equal(m.pickups.length, 3, 'three of six');
  const crown = m.pickups.find((q) => q.item === 'void_crown' || ITEM_IDS[q.def] === 'void_crown');
  assert.ok(crown, 'the best item is always among them');
  const walk = (btn) => run(m, 0.4, () => {
    put(m, me, crown.x, crown.z);
    me.input.btn = btn;
  });
  walk(0);
  assert.ok(!me.items.has('void_crown'), 'walking over it does nothing');
  walk(BTN.INTERACT);
  assert.ok(me.items.has('void_crown'));
}
for (const id of ITEM_IDS) assert.ok(fs.existsSync(new URL(`../unity/Assets/Models/items/${id}.fbx`, import.meta.url)), `${id} has no model: add it to tools/blender/props/items.py`);
console.log('sim-loot: Echo Bell on every special, 20 item texts, chests and drops ok');
