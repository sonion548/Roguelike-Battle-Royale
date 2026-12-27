// The 253 items: every one has an effect, names are unique, and the ones whose situation the lab never creates do what they say.
import assert from 'node:assert/strict';
import { ITEMS, ITEM_IDS, ITEMS_BY_RARITY } from '../shared/data/index.js';
import { addBarrier, applyStatus, clearStatus, hasStatus, healUnit, hit, hurt, statusPower } from '../server/game/combat.js';
import { ITEM_HOOKS, runHooks } from '../server/game/items.js';
import { spawnProjectile } from '../server/game/entities.js';
import { itemCtx } from '../server/game/items.js';
import { readFileSync } from 'node:fs';
import { GOALS, sendCharge } from '../server/game/itemCharge.js';
import { alive, arena, attack, direct, near, put, run } from './arena.mjs';

assert.equal(ITEM_IDS.length, 253);
assert.equal(new Set(ITEM_IDS).size, 253);
assert.equal(new Set(ITEM_IDS.map((id) => ITEMS[id].name)).size, 253);
assert.deepEqual(Object.values(ITEMS_BY_RARITY).map((l) => l.length), [70, 76, 63, 44]);
for (const id of ITEM_IDS) assert.ok(ITEM_HOOKS[id] || ITEMS[id].stats, `${id} does something`);

const duo = (items) => {
  const m = arena(['maren', 'maren'], { items: [items] });
  m.rng.chance = () => false;
  const [me, foe] = m.players;
  put(m, me, 0, 0);
  put(m, foe, 0, 5);
  me.hp = me.maxHp;
  foe.hp = foe.maxHp;
  return [m, me, foe];
};
// Damage of one plain hit with the item, compared with the same hit without it.
const gain = (id, setup = () => {}) => {
  const one = (items) => {
    const [m, me, foe] = duo(items);
    setup(m, me, foe);
    const before = foe.hp + foe.barrier;
    hit(m, attack(me), foe, 0.5, foe.x, foe.y + 1, foe.z, 1);
    return before - foe.hp - foe.barrier;
  };
  return one({ [id]: 1 }) / one({});
};
const is = (id, want, setup) => {
  const g = gain(id, setup);
  assert.ok(near(g, want, 0.02), `${id}: ${g.toFixed(3)} instead of ${want}`);
};
is('paper_lantern', 1.09);
is('paper_lantern', 1, (m, me) => { me.hp = me.maxHp * 0.5; });
is('pinch_of_salt', 1.14, (m, me, foe) => applyStatus(m, foe, 'bleed', 3, 0.2, me));
is('weathervane', 1.12, (m, me, foe) => { foe.y += 4; });
is('beetle_case', 1.1, (m, me) => addBarrier(m, me, 30, me));
is('pearl_divers_knife', 1.3, (m, me, foe) => addBarrier(m, foe, 60, foe));
is('kings_ransom', 1.35, (m, me) => addBarrier(m, me, 30, me));
is('brass_knuckle', 1.15);
is('long_feather', 1.15, (m, me, foe) => put(m, foe, 0, 30));
is('last_bell', 1.45, (m, me, foe) => { foe.hp = foe.maxHp * 0.25; });
is('vulture_king', 1.4, (m, me, foe) => { foe.hp = foe.maxHp * 0.5; });
is('glass_cannon', 1.65);
is('queens_gambit', 1.35, (m, me) => { me.hp = me.maxHp * 0.4; });
is('bellows', 1.36, (m, me, foe) => applyStatus(m, foe, 'burn', 3, 0.2, me)); // 0.5 + 0.18

const taken = (id, share) => {
  const [m, me, foe] = duo({ [id]: 1 });
  const max = me.maxHp;
  hurt(m, foe, me, max * share, direct());
  const lost = max - me.hp;
  run(m, 0.3);
  return [lost / max, me, m, foe];
};
assert.ok(near(taken('cork_charm', 0.3)[0], 0.225), 'Cork Charm softens a big blow by a quarter');
assert.ok(near(taken('cork_charm', 0.1)[0], 0.1), 'but not a small one');
{
  const [lost, me] = taken('tortoise_oath', 0.4);
  assert.ok(near(lost, 0.2) && me.barrier > me.maxHp * 0.15, 'Tortoise Oath halves the blow, then a shell grows');
}
const status = (id, name, secs) => {
  const [m, me, foe] = duo({ [id]: 1 });
  me.hp = me.maxHp * 0.5;
  applyStatus(m, me, name, 8, 0.2, foe);
  run(m, secs);
  return [me, m, foe];
};
assert.ok(!hasStatus(status('rain_hat', 'bleed', 1.2)[0], 'bleed'), 'Rain Hat washes bleeding off');
assert.ok(!hasStatus(status('wool_scarf', 'chill', 1.2)[0], 'chill'), 'Wool Scarf shakes off slows');
{
  const [me] = status('anchor_locket', 'root', 1.2);
  assert.ok(me.barrier > me.maxHp * 0.1 && statusPower(me, 'power') > 0.19, 'Anchor Locket answers a root');
}
{
  const [me, m] = status('witch_hazel', 'weak', 0.1);
  runHooks(m, me, 'cast', { slot: 3, spec: me.specs[3] });
  assert.ok(!hasStatus(me, 'weak'), 'Witch Hazel cleanses with the special');
}
for (const id of ['chipped_mug', 'clay_whale']) {
  const [m, me] = duo({ [id]: 1 });
  me.hp = me.maxHp * 0.5;
  const got = healUnit(m, me, 20, me);
  assert.ok(id === 'chipped_mug' ? near(got, 22.4) : near(me.barrier, 5), id);
}
{
  const [m, me, foe] = duo({ smiths_tongs: 1 });
  applyStatus(m, foe, 'burn', 3, 0.2, me);
  hit(m, attack(me), foe, 0.5, foe.x, 1, foe.z, 1);
  assert.ok(near(statusPower(foe, 'vuln'), 0.12), "Smith's Tongs expose what burns");
}
{
  const [m, me, foe] = duo({ frozen_clock: 1 });
  spawnProjectile(m, itemCtx(foe), { projectile: 'arrow', speed: 2, range: 60, r: 0.2 }, foe.x, 1, foe.z, 0, 0, 1, 1);
  hurt(m, foe, me, 5, direct());
  assert.ok(m.projectiles.some((q) => q.frozen > 0), 'Frozen Clock stops a shot');
  assert.ok(alive(me));
}
{
  const [m, me] = duo({ mirror_seed: 1, acorn: 1 });
  run(m, 1.2);
  assert.equal(me.items.get('acorn'), 2, 'Mirror Seed doubles a common item');
}
{
  const [m, me, foe] = duo({ angels_debt: 1 });
  hurt(m, foe, me, me.maxHp * 3, direct());
  assert.ok(alive(me) && near(me.hp, me.maxHp * 0.1, 0.05), "Angel's Debt saves a life");
  clearStatus(me, 'invuln');
  hurt(m, foe, me, me.maxHp * 3, direct());
  assert.ok(!alive(me), 'once');
}
{
  const [m, me, foe] = duo({ ravenous_purse: 1 });
  for (let i = 0; i < 40; i++) runHooks(m, me, 'break', { tgt: foe, x: 0, y: 0, z: 0, slot: 0, depth: 0 });
  assert.equal(me.itemCd.purse, 20);
}
{ // Companions: anybody can have one. It comes at once (the egg after 25 hits), hunts what he hits, stays through a swap of abilities and leaves with the item.
  const m = arena(['maren', 'warden'], { items: [{ strays_collar: 1, warm_egg: 1 }] });
  const [me, foe] = m.players;
  me.mastery = true;
  put(m, me, 0, 0);
  put(m, foe, 0, 12);
  foe.hp = foe.maxHp = 1e6;
  run(m, 0.2);
  const ids = () => (me.pack ? me.pack.members.map((q) => q.id) : []);
  assert.deepEqual(ids(), ['scrub_hound']);
  const dog = me.pack.members[0].unit;
  assert.ok(dog && dog.team === me.team && !dog.prey, 'waits at his heel');
  hit(m, attack(me), foe, 0.5, foe.x, foe.y + 1, foe.z, 1);
  const before = me.damage;
  run(m, 2.5, () => put(m, foe, 0, 12));
  assert.ok(dog.prey === foe && me.damage > before, 'hunts whom he hit');
  assert.equal(me.pack.members[0].rage, 0, 'no true form for others than the Beastcaller');
  for (let i = 0; i < 25; i++) hit(m, attack(me), foe, 0.1, foe.x, foe.y + 1, foe.z, 1);
  run(m, 0.2);
  assert.deepEqual(ids(), ['scrub_hound', 'glass_raptor'], 'hatched');
  me.items.delete('strays_collar');
  run(m, 0.2);
  assert.deepEqual(ids(), ['glass_raptor']);
  assert.ok(!m.beasts.includes(dog) || dog.dead);
}
{ // Matched Pistols: a primary hit can ready the secondary (at most every 2 s), and the secondary hits 20% harder.
  const [m, me, foe] = duo({ matched_pistols: 1 });
  foe.hp = foe.maxHp = 1e6;
  me.cds[1] = 5;
  me.charges[1] = 0;
  const primary = () => runHooks(m, me, 'hit', { c: attack(me), tgt: foe, slot: 0, proc: 1, dealt: 10, x: foe.x, y: foe.y, z: foe.z, depth: 0 });
  primary();
  assert.equal(me.cds[1], 5, 'no luck, no change');
  m.rng.chance = () => true;
  primary();
  assert.ok(me.cds[1] < 0.05, `ready again, not ${me.cds[1]}`);
  me.cds[1] = 5;
  primary();
  assert.equal(me.cds[1], 5, 'its own pause of 2 s');
  m.rng.chance = () => false;
  const before = foe.hp;
  runHooks(m, me, 'hit', { c: attack(me), tgt: foe, slot: 1, proc: 1, dealt: 100, x: foe.x, y: foe.y, z: foe.z, depth: 0 });
  assert.ok(near(before - foe.hp, 20, 0.05), `20% more, not ${before - foe.hp}`);
}
{ // What the HUD shows on an item: counts and pauses, sent only when they change.
  const m = arena(['maren', 'warden'], { items: [{ warm_egg: 1, bent_nail: 1, titan_engine: 1 }] });
  const [me, foe] = m.players;
  put(m, me, 0, 0);
  put(m, foe, 0, 12);
  foe.hp = foe.maxHp = 1e6;
  const got = [];
  m.sendTo = (p, msg) => p === me && msg.t === 'charge' && got.push(msg);
  sendCharge(m, me);
  assert.deepEqual([got.length, got[0].ids, got[0].n], [1, ['warm_egg', 'bent_nail'], [0, 0]], 'they wait from the start');
  const source = readFileSync(new URL('../server/game/itemsMore.js', import.meta.url), 'utf8');
  assert.deepEqual(GOALS, Object.fromEntries([...source.matchAll(/(?:nth|walked)\(p, '(\w+)', (\d+)\)/g)].map(([, id, k]) => [id, +k])));
  for (let i = 0; i < 3; i++) hit(m, attack(me), foe, 0.1, foe.x, foe.y + 1, foe.z, 1);
  hurt(m, foe, me, 10, direct());
  sendCharge(m, me);
  sendCharge(m, me);
  assert.equal(got.length, 2);
  const at = (id) => { const i = got.at(-1).ids.indexOf(id); return i < 0 ? null : ['left', 'full', 'n', 'of'].map((k) => got.at(-1)[k][i]); };
  assert.deepEqual([at('warm_egg'), at('bent_nail'), at('titan_engine')], [[0, 0, 3, 25], [0, 0, 3, 8], [3, 3, 0, 0]]);
  run(m, 3.2);
  sendCharge(m, me);
  assert.equal(at('titan_engine'), null, 'ready again');
}
console.log('sim-items: 253 items ok');
