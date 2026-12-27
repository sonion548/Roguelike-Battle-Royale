// Game content: every ability, upgrade, item, mastery and monster is legal, runs without NaN or exceptions, and
// measurably does something. Pass an id prefix to limit the sweep: node test/sim-data.test.mjs cinder
import assert from 'node:assert/strict';
import { ABILITIES, ACHIEVEMENTS, CHARACTERS, CHAR_IDS, ITEMS, ITEM_IDS, ITEMS_BY_RARITY, MONSTERS, MONSTER_IDS, defaultLoadout, sanitizeLoadout } from '../shared/data/index.js';
import { CHEST_TYPES } from '../shared/constants.js';
import { validateCharacter } from '../server/game/abilities.js';
import { ITEM_HOOKS } from '../server/game/items.js';
import { charOf, compare, runAll, runMonster } from '../server/game/lab.js';

const only = process.argv.slice(2).find((a) => !a.startsWith('-')) || '';
const COMPLETE = CHAR_IDS.filter((c) => !(CHARACTERS[c].todo || []).length);

// ---- shape -----------------------------------------------------------------------------------
assert.equal(CHAR_IDS.length, 7);
assert.ok(COMPLETE.includes('warden') && COMPLETE.includes('cinder'), 'two characters are complete');
const achById = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
const seen = new Set();
for (const id of CHAR_IDS) {
  const ch = CHARACTERS[id];
  assert.deepEqual(validateCharacter(ch), [], `${id} is valid`);
  assert.equal(ch.abilities.length, 4);
  assert.ok(ch.mastery && ch.mastery.name && ch.mastery.desc, `${id} has a mastery`);
  ch.abilities.forEach((list, slot) => {
    assert.ok(!list[0].unlock, `${list[0].id} is a default`);
    for (const a of list) {
      assert.equal(a.slot, slot);
      assert.ok(!seen.has(a.id), `${a.id} is unique`);
      seen.add(a.id);
    }
    if (!COMPLETE.includes(id)) return;
    assert.ok(list.length >= 2, `${id} slot ${slot} has an alternate`);
    for (const a of list.slice(1)) {
      const ach = achById.get(a.unlock);
      assert.ok(ach && ach.char === id && ach.unlocks.includes(a.id), `${a.id} is unlocked by an achievement`);
    }
    for (const a of list) {
      const names = new Set();
      for (let t = 1; t <= 4; t++) {
        const ups = a.upgrades[t];
        assert.ok(ups && ups.length >= 3, `${a.id} tier ${t} has three options`);
        const shapes = new Set();
        for (const u of ups) {
          assert.ok(u.name && u.desc && !names.has(u.name), `${a.id} ${u.name}`);
          names.add(u.name);
          // Options of one tier must differ in what they change, not only in how much.
          shapes.add(shape(u.mods));
        }
        assert.equal(shapes.size, ups.length, `${a.id} tier ${t}: options only differ in numbers`);
      }
    }
  });
}
function shape(mods) {
  const out = [];
  // An effect is what it does plus what the lists inside it do, wherever it was pushed to.
  const effect = (e) => `${e.do}:${e.id || e.slot || e.deploy || e.zone || ''}(${Object.values(e).filter((v) => Array.isArray(v) && v[0] && v[0].do).flat().map(effect).join()})`;
  for (const k in mods) {
    if (typeof mods[k] === 'string') out.push(`${k}:${mods[k]}`);
    else if (Array.isArray(mods[k])) for (const e of mods[k]) out.push(`${k}:${effect(e)}`);
    else for (const p in mods[k]) out.push(k === 'push' ? `${p}:${mods[k][p].map(effect).join()}` : p);
  }
  return out.sort().join('|');
}
assert.ok(ITEM_IDS.length >= 28, 'at least 28 items');
for (const r in ITEMS_BY_RARITY) assert.ok(ITEMS_BY_RARITY[r].length >= 5, `${r} items`);
for (const id of ITEM_IDS) assert.ok(ITEMS[id].stats || ITEM_HOOKS[id], `${id} does something`);
for (const id in ITEM_HOOKS) assert.ok(ITEMS[id], `hook for unknown item ${id}`);
for (const t of Object.values(CHEST_TYPES)) assert.ok(Math.abs(Object.values(t.odds).reduce((a, b) => a + b, 0) - 1) < 0.011, 'chest odds add up');
// Junk loadouts fall back to defaults.
assert.deepEqual(sanitizeLoadout('warden', ['x', null, 'cinder_bolt', 7]), defaultLoadout('warden'));
assert.deepEqual(sanitizeLoadout('warden', 'nonsense'), defaultLoadout('warden'));

// ---- everything runs -------------------------------------------------------------------------
function finite(o, path) {
  for (const k in o) {
    if (typeof o[k] === 'number') assert.ok(Number.isFinite(o[k]), `${path}.${k} is ${o[k]}`);
    else if (o[k] && typeof o[k] === 'object') finite(o[k], `${path}.${k}`);
  }
}
const differs = (a, b) => Object.keys(a).some((s) => compare(a[s], b[s]).length);
let abilities = 0;
let upgrades = 0;
for (const a of Object.values(ABILITIES)) {
  if (!a.id.startsWith(only)) continue;
  const opts = { char: charOf(a.id), abilities: [a.id] };
  const base = runAll(opts, a.slot);
  finite(base, a.id);
  assert.ok(base.crowd.casts > 0, `${a.id} can be cast`);
  abilities++;
  for (const t in a.upgrades) {
    a.upgrades[t].forEach((u, i) => {
      const key = `${a.id}:${t}:${i}`;
      const res = runAll({ ...opts, upgrades: [key] }, a.slot);
      finite(res, key);
      upgrades++;
      assert.ok(differs(base, res), `${key} "${u.name}" changes nothing measurable`);
    });
  }
}
if (!only) {
  const all = [0, 1, 2, 3];
  // The lab never creates the situation these need; test/sim-items.test.mjs does.
  const QUIET = new Set(['paper_lantern', 'chipped_mug', 'cork_charm', 'clay_whale', 'rain_hat', 'pinch_of_salt', 'weathervane', 'beetle_case', 'smiths_tongs', 'anchor_locket', 'pearl_divers_knife', 'bellows', 'witch_hazel', 'tortoise_oath', 'mirror_seed', 'dried_herbs', 'golden_compass', 'button_box', 'lucky_sock']);
  const base = runAll({ char: 'kestrel', items: {} }, all);
  for (const id of ITEM_IDS) {
    for (const n of [1, 4]) {
      const res = runAll({ char: 'kestrel', items: { [id]: n } }, all);
      finite(res, `${id} x${n}`);
      assert.ok(QUIET.has(id) || differs(base, res), `${id} x${n} changes nothing measurable`);
    }
  }
  // Everything at once, on every character: hooks must not feed each other forever.
  const hoard = Object.fromEntries(ITEM_IDS.map((id) => [id, 3]));
  for (const c of CHAR_IDS) {
    finite(runAll({ char: c, items: hoard, mastery: true, level: 20 }, all), `${c} with everything`);
    assert.ok(differs(runAll({ char: c }, all), runAll({ char: c, mastery: true }, all)) || !COMPLETE.includes(c), `${c} mastery does something`);
  }
  // Monsters: they do attack, and even someone who stands still survives 15 s against one (the boss may win).
  for (const id of MONSTER_IDS) {
    const still = runMonster(id, false, 15);
    assert.ok(still.windups >= 2 && still.damage > 0, `${id} attacks`);
    assert.ok(still.share < (MONSTERS[id].boss ? 1 : 0.5), `${id} is mild (${(still.share * 100).toFixed(0)}% of health in 15 s)`);
    assert.ok(still.worstHit < 25, `${id} worst hit ${still.worstHit}`);
  }
}
assert.ok(abilities > 0, `no ability id starts with '${only}'`);
console.log(`sim-data: ${abilities} abilities, ${upgrades} upgrades${only ? '' : `, ${ITEM_IDS.length} items, ${MONSTER_IDS.length} monsters`} ok`);
