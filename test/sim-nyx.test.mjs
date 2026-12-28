// What Nyx's abilities say they do, against one living enemy as well as several.
//   node test/sim-nyx.test.mjs [part of a test name]
import { assert, dist, DT, LIFE, put, runTests, scene, test } from './kit-scene.mjs';
import { applyStatus, hasStatus, hurt } from '../server/game/combat.js';
import { isBehind, marksOn } from '../server/game/mechanics.js';

const near = (a, b, tol = 0.06) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a.toFixed(3)} instead of ${b}`);
const blow = { slot: 0, crit: false, dot: false, depth: 0, deploy: false, raw: false };
const FAT = 1e5; // health of an enemy that has to last
const rise = (s, k = 0.5) => (s.me.hp = s.me.maxHp * k);

// ---- Twin Fang -----------------------------------------------------------------------------------
test('Twin Fang: two cuts, 40% more from behind', () => {
  for (const back of [false, true]) {
    const s = scene(['nyx_twinfang'], [[2, 0]], { back, hp: FAT });
    s.press(0);
    s.wait(0.4);
    assert.equal(s.hits().length, 2);
    near(s.sum(), back ? 1.82 : 1.3);
  }
});
test('Deep Cuts bleed only from behind', () => {
  for (const back of [false, true]) {
    const s = scene(['nyx_twinfang:1:0'], [[2, 0]], { back, hp: FAT });
    s.press(0);
    s.wait(4);
    near(s.sum(s.foe, true), back ? 0.72 : 0, 0.15);
  }
});
test('Pounce leaps at an enemy out of reach, once in 3 s', () => {
  const s = scene(['nyx_twinfang:1:1'], [[6, 0]], { hp: FAT });
  s.press(0);
  s.wait(0.5);
  assert.ok(s.hits().length === 2 && dist(s.me, s.foe) < 3, `${s.hits().length} hits, ${dist(s.me, s.foe).toFixed(1)}m`);
  put(s.m, s.me, -8, 0);
  s.press(0);
  s.wait(0.5);
  assert.ok(dist(s.me, s.foe) > 5, 'not again so soon');
});
test('Stolen Steps: every 3rd attack', () => {
  const s = scene(['nyx_twinfang:1:2'], [[2, 0]], { hp: FAT });
  s.fight(0.9);
  assert.ok(!hasStatus(s.foe, 'chill'));
  s.fight(0.4);
  assert.ok(hasStatus(s.foe, 'chill') && hasStatus(s.me, 'haste'));
});
test('Find the Gap: the 7th cut', () => {
  for (const back of [false, true]) {
    const s = scene(['nyx_twinfang:2:0'], [[2, 0]], { back, hp: FAT });
    s.fight(2.2);
    s.wait(0.3);
    const h = s.hits().map((q) => q.v);
    const cut = back ? 0.91 : 0.65;
    assert.equal(h.filter((v) => Math.abs(v - (back ? 2 : 0.9)) < 0.02).length, 1, h.map((v) => v.toFixed(2)).join(' '));
    assert.ok(h.filter((v) => Math.abs(v - cut) < 0.02).length >= 7);
  }
});
test('Stolen Breath heals, and three times as much from behind', () => {
  for (const back of [false, true]) {
    const s = scene(['nyx_twinfang:2:1'], [[2, 0]], { back, hp: FAT });
    const from = rise(s);
    s.press(0);
    s.wait(0.3);
    near((s.me.hp - from) / s.me.maxHp, back ? 0.024 : 0.008, 0.002);
  }
});
test('Cut Short silences an enemy, but not for ever', () => {
  const s = scene(['nyx_twinfang:2:2'], [[2, 0, 'warden']], { hp: FAT });
  let quiet = 0;
  s.foe.input.btn = 0;
  for (let i = 0; i < 10 / DT; i++) {
    s.fight(DT);
    if (s.foe.hushT > s.m.time) quiet += DT;
  }
  assert.ok(quiet > 2 && quiet < 4, `${quiet.toFixed(1)}s of 10`);
  s.foe.hushT = s.m.time + 1;
  const casts = () => s.foe.rec.casts || 0;
  const n = casts();
  for (const b of [2, 8]) {
    s.foe.input.btn = b;
    s.wait(0.1);
  }
  assert.equal(casts(), n, 'no secondary, no special');
});
test('Smell of Blood: heal and utility once', () => {
  const s = scene(['nyx_twinfang:3:0'], [[2, 0]]);
  const from = rise(s, 0.4);
  s.me.charges[2] = 0;
  s.me.cds[2] = 5;
  s.foe.hp = s.foe.maxHp * 0.52;
  s.press(0);
  s.wait(0.3);
  near((s.me.hp - from) / s.me.maxHp, 0.12, 0.01);
  assert.equal(s.me.charges[2], 1);
});
test('Round the Back carries her behind, the second cut lands there', () => {
  const s = scene(['nyx_twinfang:3:1'], [[2, 0]], { hp: FAT });
  s.press(0);
  s.wait(0.3);
  assert.ok(isBehind(s.m, { p: s.me, P: {} }, s.foe), 'behind');
  near(s.sum(), 0.65 + 0.65 * 1.65);
  s.foe.yaw += Math.PI;
  assert.ok(isBehind(s.m, { p: s.me, P: {} }, s.foe), 'turning round does not help at once');
  s.wait(1.1);
  s.foe.yaw = Math.atan2(s.me.x - s.foe.x, s.me.z - s.foe.z);
  assert.ok(!isBehind(s.m, { p: s.me, P: {} }, s.foe), 'but it does after a second');
});
test('Bitter Edge: five doses at most', () => {
  const s = scene(['nyx_twinfang:3:2'], [[2, 0]], { hp: FAT });
  s.fight(4);
  const n = s.hits().length;
  s.wait(4);
  assert.ok(Math.abs(s.hits().at(-1).v - 0.65 * 1.25) < 0.01, 'more to poisoned enemies');
  assert.ok(s.sum(s.foe, true) < 0.4 * 7.2 && n > 10, `${s.sum(s.foe, true).toFixed(2)}`);
});
test('Never Just Two: up to five cuts, lost after a pause', () => {
  const s = scene(['nyx_twinfang:4:0'], [[2, 0]], { hp: FAT });
  const per = () => {
    s.clear();
    s.press(0);
    s.wait(0.6);
    return s.hits().length;
  };
  assert.deepEqual([per(), per(), per(), per(), per()], [2, 3, 4, 5, 5]);
  s.wait(2.2);
  assert.equal(per(), 2);
});
test('The Other Side counts as from behind', () => {
  const s = scene(['nyx_twinfang:4:1'], [[2, 0]], { hp: FAT });
  s.press(0);
  s.wait(0.8);
  assert.equal(s.hits().length, 4);
  near(s.sum(), 1.3 + 1.3 * 0.5 * 1.4);
});
test('Flicker: every 3rd attack hides her, the whole next attack is stronger', () => {
  const s = scene(['nyx_twinfang:4:2'], [[2, 0]], { hp: FAT });
  for (let i = 0; i < 3; i++) {
    s.press(0);
    s.wait(0.55);
  }
  assert.ok(hasStatus(s.me, 'stealth'));
  s.clear();
  s.press(0);
  s.wait(0.4);
  near(s.sum(), 1.3 * 2.6);
  assert.ok(!hasStatus(s.me, 'stealth'));
});

// ---- Patient Knives ------------------------------------------------------------------------------
const knives = (up, spots = [[6, 0]], o = {}) => scene([up ? `nyx_knives:${up}` : 'nyx_knives'], spots, { hp: FAT, ...o });
test('Patient Knives: 58%, or 150% after a second', () => {
  const s = knives();
  s.press(0);
  s.wait(0.45);
  s.press(0);
  s.wait(0.4);
  assert.equal(s.hits().length, 2);
  near(s.hits()[0].v, 1.5);
  near(s.hits()[1].v, 0.58);
  s.wait(0.8);
  s.press(0);
  s.wait(0.4);
  near(s.hits()[2].v, 1.5);
});
test('Held Breath pierces, Driven In is spent by the next knife', () => {
  const a = knives('1:0', [[6, 0], [10, 0]]);
  a.press(0);
  a.wait(0.5);
  near(a.sum(a.foes[1]), 1.8);
  const b = knives('1:1');
  b.press(0);
  b.wait(0.45);
  b.press(0);
  b.wait(0.45);
  b.press(0);
  b.wait(0.4);
  near(b.sum(), 1.5 + 0.58 + 0.7 + 0.58);
});
test('On a Thread: a miss readies the next knife, a hit does not', () => {
  const s = knives('1:2');
  s.press(0);
  s.wait(0.45);
  s.press(0, s.at(0, 10));
  s.wait(0.6);
  s.clear();
  s.press(0);
  s.wait(0.4);
  near(s.sum(), 1.5);
  s.wait(0.05);
  s.press(0);
  s.wait(0.4);
  near(s.sum(), 2.08);
});
test('On a Thread: no charge for The Long Wait, and a fan that hits with one knife has not missed', () => {
  const s = scene(['nyx_knives:1:2', 'nyx_knives:4:0'], [[6, 0]], { hp: FAT });
  s.press(0, s.at(0, 10));
  s.wait(0.6);
  s.clear();
  s.press(0);
  s.wait(0.4);
  near(s.sum(), 1.5 * 1.35, 0.1);
  const f = scene(['nyx_knives:1:2', 'nyx_knives:2:0'], [[7, 0]], { hp: FAT });
  f.wait(1.2);
  f.press(0);
  f.wait(0.6);
  const n = f.hits().length;
  assert.ok(n >= 1 && n < 5, `${n} of 5 hit`);
  f.clear();
  f.press(0);
  f.wait(0.4);
  near(f.sum(), 0.58);
});
test('Open Fan: all five up close', () => {
  const s = knives('2:0', [[1.6, 0]]);
  s.press(0);
  s.wait(0.4);
  assert.ok(s.hits().length >= 4, `${s.hits().length} hits`);
  near(s.hits()[0].v, 0.75);
});
test('Cut the Tongue, Nailed Shadow', () => {
  const a = knives('2:1');
  a.press(0);
  a.wait(0.3);
  assert.ok(a.foe.hushT > a.m.time);
  const s = knives('3:0');
  s.press(0);
  s.wait(0.2);
  const x = s.foe.x;
  s.wait(2, () => (s.foe.input.mx = 1));
  assert.ok(s.foe.x - x < 5.2, `${(s.foe.x - x).toFixed(1)}m`);
  s.wait(1.5, () => (s.foe.input.mx = 1));
  assert.ok(s.foe.x - x > 7, 'free again');
});
test('Coiled runs when she is ready, once', () => {
  const s = knives('2:2');
  s.press(0);
  s.wait(0.8);
  assert.ok(!hasStatus(s.me, 'haste'));
  s.wait(0.3);
  assert.ok(hasStatus(s.me, 'haste') && s.me.barrier > 0);
  s.wait(3);
  assert.ok(!hasStatus(s.me, 'haste'));
});
test('Let Loose, Between the Shoulders', () => {
  const s = knives('3:1');
  s.press(0);
  s.wait(0.3);
  assert.ok(hasStatus(s.me, 'swift'));
  const b = knives('3:2', [[6, 0]], { back: true });
  b.me.charges[2] = 0;
  b.me.cds[2] = 5;
  b.press(0);
  b.wait(0.4);
  near(b.sum(), 2.25);
  near(b.me.cds[2], 5 - 0.6 - 0.45, 0.03);
});
test('The Long Wait has two stages', () => {
  const s = knives('4:0', [[6, 0], [10, 0]]);
  s.press(0);
  s.wait(1.1);
  s.clear();
  s.press(0);
  s.wait(3.1);
  near(s.sum(), 2.02);
  s.clear();
  s.press(0);
  s.wait(0.5);
  near(s.sum(), 6.07);
  near(s.sum(s.foes[1]), 6.07);
});
test('Called Home: the utility tears out every knife', () => {
  const s = knives('4:1');
  s.fight(1.5);
  s.wait(0.4);
  const n = marksOn(s.m, s.me, s.foe, 'blade');
  assert.ok(n >= 3);
  s.clear();
  s.press(2, s.at(-8, 0));
  s.wait(0.2);
  near(s.sum(), 0.6 * n);
  assert.equal(marksOn(s.m, s.me, s.foe, 'blade'), 0);
});
test('From Nowhere', () => {
  const s = knives('4:2');
  s.press(0);
  s.wait(0.45);
  assert.ok(hasStatus(s.me, 'stealth'));
  s.clear();
  s.press(0);
  s.wait(0.3);
  near(s.sum(), 0.58 * 1.9);
});

// ---- Venom Needles -------------------------------------------------------------------------------
const needles = (up, spots = [[5, 0]], o = {}) => scene([].concat(up || []).map((u) => `nyx_needles:${u}`).concat('nyx_needles'), spots, { hp: FAT, ...o });
test('Venom Needles: three hits and three doses', () => {
  const s = needles();
  s.press(1);
  s.wait(5);
  assert.equal(s.hits().length, 3);
  near(s.sum(s.foe, true), 3, 0.15);
});
test('Numb Legs needs all three', () => {
  const s = needles('1:0');
  s.press(1);
  s.wait(0.3);
  assert.ok(hasStatus(s.foe, 'root'));
});
test('Slow Poison lasts until the next needles', () => {
  const s = needles('1:1');
  s.press(1);
  s.wait(5.6);
  s.press(1);
  s.wait(0.4);
  assert.equal(s.foe.st[1].n, 5);
});
test('Parting Throw carries her back', () => {
  const s = needles('1:2');
  s.press(1);
  s.wait(0.5);
  assert.ok(-8 - s.me.x > 4 && -8 - s.me.x < 6, `${(-8 - s.me.x).toFixed(1)}m`);
});
test('Sleeping Draught only works on somebody unhurt', () => {
  for (const hurtFirst of [false, true]) {
    const s = needles('2:0');
    s.wait(3.1);
    if (hurtFirst) hurt(s.m, s.me, s.foe, 5, blow);
    s.wait(0.5);
    s.press(1);
    s.wait(0.3);
    assert.equal(hasStatus(s.foe, 'stun'), !hurtFirst);
  }
});
test('Hollow Needles heal for a part of the poison', () => {
  const s = needles('2:1');
  s.me.hp = 40;
  s.me.stats.regen = 0;
  s.press(1);
  for (let i = 0; i < 25; i++) {
    s.me.lastFight = s.m.time; // no rest: only the needles heal
    s.wait(0.2);
  }
  const poison = s.sum(s.foe, true) * s.me.dmg;
  near((s.me.hp - 40) / poison, 0.6, 0.05);
});
test('Left on the Floor: missed needles wait for somebody', () => {
  const s = needles('2:2', [[8, 8]]);
  s.press(1, { x: -2, y: s.me.y, z: 0 });
  s.wait(1);
  const lying = s.m.deploys.filter((d) => !d.dead);
  assert.equal(lying.length, 3);
  put(s.m, s.foe, lying[1].x, lying[1].z);
  s.wait(0.5);
  assert.ok(s.hits().length >= 1 && hasStatus(s.foe, 'poison'));
});
test('Barbed Thread: the second press', () => {
  const s = needles('3:0', [[8, 0]]);
  s.press(1);
  s.wait(0.6);
  s.clear();
  s.press(1);
  s.wait(0.6);
  near(s.sum(s.foe, false), 1.8);
  const moved = 8 - dist(s.me, s.foe);
  assert.ok(moved > 2 && moved < 4, `${moved.toFixed(1)}m`);
});
test('Nerve Toxin: abilities cost the poisoned', () => {
  const s = needles('3:1');
  s.press(1);
  s.wait(0.3);
  const n = s.hits(s.foe, true).filter((h) => Math.abs(h.v - 0.8) < 0.05).length;
  s.foe.input.btn = 8;
  s.wait(0.1);
  s.foe.input.btn = 0;
  assert.equal(s.hits(s.foe, true).filter((h) => Math.abs(h.v - 0.8) < 0.05).length, n + 1);
});
test('Keep It Flowing adds one dose per attack', () => {
  const s = needles('3:2', [[2, 0]]);
  s.press(1);
  s.wait(0.4);
  assert.equal(s.foe.st[1].n, 3);
  s.press(0);
  s.wait(0.4);
  assert.equal(s.foe.st[1].n, 4);
});
test('Nest of Vipers: two bites at most each', () => {
  const s = needles('4:0', [[8, 0]]);
  s.press(1);
  s.wait(5);
  assert.ok(s.hits().length >= 5 && s.hits().length <= 6, `${s.hits().length} bites`);
  near(s.sum(s.foe, false), 6 * 0.35, 0.3);
});
test('Walking Plague: a lone enemy too, and never twice', () => {
  const s = needles('4:1', [[5, 0], [5, 2.5]]);
  s.press(1);
  s.wait(5);
  for (const f of s.foes) {
    const t = s.hits(f).filter((h) => Math.abs(h.v - 0.35) < 0.02).length;
    assert.ok(t >= 7 && t <= 9, `${t} ticks`);
  }
});
test('Up Her Sleeve: one needle per attack', () => {
  const s = needles('4:2', [[2.5, 0]]);
  s.press(0);
  s.wait(0.4);
  assert.equal(s.hits().filter((h) => Math.abs(h.v - 0.35) < 0.02).length, 1);
  assert.ok(hasStatus(s.foe, 'poison'));
});

// ---- Silver Thread -------------------------------------------------------------------------------
const thread = (up, spots = [[12, 0]], o = {}) => scene([].concat(up || []).map((u) => `nyx_thread:${u}`).concat('nyx_thread'), spots, { hp: FAT, ...o });
const follow = (s, wait = 0.5) => {
  s.press(1);
  s.wait(wait);
  s.press(1);
};
test('Silver Thread: behind the enemy, or to where the dagger fell', () => {
  const s = thread();
  follow(s);
  s.wait(0.1);
  assert.ok(dist(s.me, s.foe) < 2.2 && isBehind(s.m, { p: s.me, P: {} }, s.foe), `${dist(s.me, s.foe).toFixed(1)}m`);
  near(s.sum(), 1.1);
  const l = thread(null, [[12, 14]]);
  l.press(1, l.at(14, 0));
  l.wait(0.7);
  l.press(1, l.at(0, 9));
  l.wait(0.1);
  assert.ok(l.me.x > 3, `${(l.me.x + 8).toFixed(1)}m`);
});
test('Cut the Line, Long Thread and both', () => {
  const s = thread('1:0');
  s.press(1);
  s.wait(3.2);
  near(s.sum(), 2.4);
  const f = thread('1:0');
  follow(f);
  f.wait(3.2);
  near(f.sum(), 1.1);
  const l = thread('1:1', [[30, 0]]);
  l.press(1);
  l.wait(5);
  l.press(1);
  l.wait(0.1);
  assert.ok(dist(l.me, l.foe) < 2.2, `${dist(l.me, l.foe).toFixed(1)}m`);
});
test('Silk Wrap, Tangle, Blade First, Unseen Hand', () => {
  const a = thread('1:2');
  follow(a);
  near(a.me.barrier / a.me.maxHp, 0.1, 0.02);
  const b = thread('2:0');
  follow(b);
  assert.ok(hasStatus(b.foe, 'root'));
  const c = thread('2:1');
  follow(c);
  near(c.sum(), 2.4);
  const d = thread('3:0');
  follow(d);
  assert.ok(hasStatus(d.me, 'stealth'));
  d.clear();
  d.wait(0.3);
  d.press(0);
  d.wait(0.3);
  near(d.sum(), 1.3 * 1.4 * 1.8);
});
test('Return Ticket goes back to where she flew from', () => {
  const s = thread('2:2');
  follow(s);
  s.wait(1);
  s.press(1);
  s.wait(0.1);
  assert.ok(Math.hypot(s.me.x + 8, s.me.z) < 1, `${(s.me.x + 8).toFixed(1)}`);
});
test('Strangle holds, hurts and silences', () => {
  const s = thread('3:1');
  follow(s);
  s.clear();
  s.wait(1.8, () => (s.foe.input.mx = -1));
  assert.ok(dist(s.me, s.foe) < 4.2 && s.foe.hushT > s.m.time, `${dist(s.me, s.foe).toFixed(1)}m`);
  assert.ok(s.sum() > 0.8 && s.sum() < 1.3, `${s.sum().toFixed(2)}`);
});
test('One After Another: kills and backs', () => {
  const s = thread('3:2', [[2, 0]], { back: true });
  s.me.charges[1] = 0;
  s.me.cds[1] = 6;
  s.press(0);
  s.wait(0.3);
  near(s.me.cds[1], 6 - 0.6 - 0.35, 0.03);
  s.wait(0.3);
  s.foe.hp = 1;
  s.press(0);
  s.wait(0.5);
  assert.equal(s.me.charges[1], 1);
});
test('Stitching: three passes, unharmed', () => {
  const s = thread('4:0');
  follow(s);
  s.clear();
  const from = s.me.hp;
  s.wait(0.55, () => hurt(s.m, s.foe, s.me, 5, blow));
  assert.equal(s.me.hp, from);
  s.wait(0.5);
  near(s.sum(), 3.3);
});
test('Unravel tears it out of everybody', () => {
  const s = thread('4:1', [[8, 0], [12, 0], [16, 0]]);
  follow(s);
  s.wait(0.2);
  for (const f of s.foes) near(s.sum(f), 3.7);
});
test("Spider's Road", () => {
  const s = thread('4:2');
  follow(s);
  s.wait(0.3);
  s.clear();
  s.press(0);
  s.wait(0.3);
  near(s.sum(), 1.3 * 1.4 * 1.6);
  s.wait(2.6);
  assert.equal(s.me.charges[1], 1);
});

// ---- Shadowstep ----------------------------------------------------------------------------------
const step = (up, spots = [[9, 0]], o = {}) => scene([].concat(up || []).map((u) => `nyx_shadowstep:${u}`).concat('nyx_shadowstep'), spots, { hp: FAT, ...o });
test('Shadowstep: behind the enemy aimed at, otherwise to the aim point', () => {
  const s = step();
  s.press(2);
  assert.ok(isBehind(s.m, { p: s.me, P: {} }, s.foe) && dist(s.me, s.foe) < 2.2);
  const l = step(null, [[9, 9]]);
  l.press(2, l.at(7, 0));
  near(l.me.x, -1, 0.3);
  const far = step(null, [[25, 0]]);
  far.press(2);
  near(far.me.x, 4, 0.1);
});
test('Just in Time, Follow Through, Cut in Passing', () => {
  const a = step('1:0');
  hurt(a.m, a.foe, a.me, 5, blow);
  a.press(2);
  a.wait(0.1);
  near(a.me.cds[2], 2.9, 0.06);
  const b = step('1:1');
  b.press(2);
  b.wait(0.3);
  b.press(0);
  b.wait(0.3);
  near(b.sum(), 1.3 * 1.4 * 1.5);
  const c = step('1:2', [[9, 0], [5, 0]]);
  c.press(2);
  near(c.sum(), 0.9);
  near(c.sum(c.foes[1]), 0.9);
});
test('Keep Moving, Tap on the Shoulder, Drink the Night', () => {
  const a = step('2:0');
  a.press(2);
  a.wait(0.3);
  const cd = a.me.cds[2];
  a.press(0);
  a.wait(0.3);
  near(a.me.cds[2], cd - 2.35, 0.03);
  const b = step('2:1');
  b.press(2);
  assert.ok(hasStatus(b.foe, 'stun'));
  const c = step('2:2');
  rise(c);
  applyStatus(c.m, c.foe, 'poison', 4, 0.25, c.me, 1);
  applyStatus(c.m, c.foe, 'bleed', 4, 0.25, c.me, 0);
  c.press(2);
  near(c.me.hp / c.me.maxHp, 0.63, 0.005);
});
test('Late Shadow, No Front, Clean Exit', () => {
  const a = step('3:0');
  a.press(2);
  a.wait(1.2);
  near(a.sum(), 1.9);
  const b = step('3:1');
  b.press(2);
  b.wait(0.3);
  b.turn(false);
  b.press(0);
  b.wait(0.3);
  near(b.sum(), 2 * (0.65 * 1.4 + 0.2), 0.08);
  const c = step('3:2');
  c.press(2, c.at(-12, 0));
  c.wait(0.05);
  assert.ok(hasStatus(c.me, 'stealth') && c.me.barrier > 10);
  const d = step('3:2');
  d.press(2);
  d.wait(0.05);
  assert.ok(!hasStatus(d.me, 'stealth'));
});
test('Open Door: back and forth, four times', () => {
  const s = step('4:0');
  s.press(2);
  const there = { x: s.me.x, z: s.me.z };
  let n = 0;
  for (let i = 0; i < 6; i++) {
    const { x } = s.me;
    s.wait(0.4);
    s.press(2, s.at(0, 20));
    if (Math.abs(s.me.x - x) > 3) n++;
  }
  assert.equal(n, 4);
  assert.ok(Math.abs(s.me.x - there.x) < 1.5);
  near(s.sum(), 0.9 * 3, 0.3); // the first arrival cuts as well
});
test('Nobody There: the first attack does not reveal her', () => {
  const s = step('4:1');
  s.press(2);
  s.wait(0.3);
  s.press(0);
  s.wait(0.55);
  assert.ok(hasStatus(s.me, 'stealth'));
  near(s.sum(), 1.3 * 1.4 * 1.6);
  s.press(0);
  s.wait(0.4);
  assert.ok(!hasStatus(s.me, 'stealth'));
  near(s.sum(), 1.3 * 1.4 * 3.2);
});
test('Taken: brings the enemy along', () => {
  const s = step('4:2', [[2, 0]]);
  s.press(2, s.at(-11, 0));
  assert.ok(dist(s.me, s.foe) < 3 && s.foe.x < -15 && hasStatus(s.foe, 'stun'), `${s.foe.x.toFixed(1)}`);
  near(s.sum(), 1.8);
});

// ---- Smoke Roll ----------------------------------------------------------------------------------
const smoke = (up, spots = [[8, 0]], o = {}) => scene([].concat(up || []).map((u) => `nyx_smoke:${u}`).concat('nyx_smoke'), spots, { hp: FAT, ...o });
const roll = (s, x = 1, z = 0) => {
  s.me.input.mx = x;
  s.me.input.mz = z;
  s.press(2);
  s.me.input.mx = s.me.input.mz = 0;
  s.wait(0.4);
};
test('Smoke Roll hides her until she attacks, and again a second later', () => {
  const s = smoke();
  roll(s);
  s.wait(0.4);
  assert.ok(hasStatus(s.me, 'stealth'), 'hidden');
  s.press(0);
  s.wait(0.3);
  near(s.sum(), 1.3 * 1.4, 0.1);
  s.wait(0.2);
  assert.ok(!hasStatus(s.me, 'stealth'), 'seen');
  s.wait(1.2);
  assert.ok(hasStatus(s.me, 'stealth'), 'hidden again');
  s.wait(3);
  assert.ok(!hasStatus(s.me, 'stealth'), 'over');
});
test('a better hiding place is not made worse by the smoke', () => {
  const s = smoke();
  roll(s);
  s.wait(0.6);
  s.press(3);
  s.wait(1.2);
  near(s.me.ambush, 1.2);
});
test('Billowing, Itching Powder, Make Ready', () => {
  const a = smoke('1:0');
  roll(a);
  near(a.m.zones[0].r, 6);
  const b = smoke('1:1');
  roll(b);
  b.wait(2.6);
  assert.equal(b.foe.st[1].n, 5);
  const c = smoke('1:2');
  c.me.charges[3] = c.me.charges[1] = 0;
  c.me.cds[3] = 20;
  roll(c);
  c.wait(2);
  assert.ok(c.me.cds[3] < 20 - 2.4 - 1.4, `${c.me.cds[3].toFixed(1)}`);
});
test('Two Clouds, Catch Your Breath, Stumble', () => {
  const a = smoke('2:0');
  roll(a);
  assert.equal(a.m.zones.length, 2);
  const b = smoke('2:1');
  rise(b);
  roll(b);
  b.calm(3);
  assert.ok(b.me.hp / b.me.maxHp > 0.61 && b.me.hp / b.me.maxHp < 0.72, `${(b.me.hp / b.me.maxHp).toFixed(3)}`);
  const c = smoke('2:2');
  roll(c);
  c.wait(0.2);
  assert.ok(hasStatus(c.foe, 'root'));
});
test('every cloud shares the upgrades: the one at the start, and the trail', () => {
  for (const up of [['2:0', '3:0', '1:0'], ['4:2', '3:0', '1:0']]) {
    const s = smoke(up);
    roll(s);
    for (const z of s.m.zones) near(z.P.onAlly[0].ambush, 1.3);
    assert.ok(s.m.zones.every((z) => z.dur >= 5.9), s.m.zones.map((z) => z.dur).join(' '));
  }
  // overlapping clouds heal only once
  const h = smoke(['4:2', '2:1']);
  rise(h);
  roll(h);
  h.calm(3);
  const got = h.me.hp / h.me.maxHp;
  assert.ok(got > 0.60 && got < 0.72, got.toFixed(3));
});
test('Knife in the Dark, Clinging Smoke, Back into the Smoke', () => {
  const a = smoke('3:0');
  roll(a);
  a.wait(0.5);
  a.press(0);
  a.wait(0.3);
  near(a.sum(), 1.3 * 2.3);
  const b = smoke('3:1');
  roll(b, -1);
  b.wait(1.5, () => (b.me.input.mx = -1));
  assert.ok(dist(b.me, b.m.zones[0]) < 1.5);
  const c = smoke('3:2');
  roll(c, -1);
  const { x } = c.me;
  c.wait(1.5, () => (c.me.input.mz = 1));
  c.me.input.mz = 0;
  c.press(2);
  c.wait(0.1);
  assert.ok(Math.hypot(c.me.x - x, c.me.z) < 1, `${c.me.x.toFixed(1)} ${c.me.z.toFixed(1)}`);
});
test('House of Smoke: attacks from inside stay hidden', () => {
  const s = smoke('4:0');
  roll(s);
  s.wait(0.3);
  s.fight(3);
  assert.ok(hasStatus(s.me, 'stealth'));
  const cut = s.hits().map((h) => h.v);
  assert.ok(cut.filter((v) => v > 0.65 * 1.35).length > cut.length * 0.75, cut.map((v) => v.toFixed(2)).join(' '));
});
test('Shapes in the Smoke fight, Ghost Road cuts through', () => {
  const a = smoke('4:1');
  roll(a, -1);
  a.wait(5);
  assert.ok(a.sum() > 3 && a.sum() < 8, `${a.sum().toFixed(1)}`);
  const b = smoke('4:2', [[8, 0], [12, 0]]);
  roll(b);
  b.wait(0.2);
  for (const f of b.foes) near(b.sum(f), 2);
  assert.ok(b.me.x > 6 && b.m.zones.length >= 4, `${b.me.x.toFixed(1)} ${b.m.zones.length}`);
});

// ---- Vanish --------------------------------------------------------------------------------------
const vanish = (up, spots = [[2, 0]], o = {}) => scene([].concat(up || []).map((u) => `nyx_vanish:${u}`).concat('nyx_vanish'), spots, { hp: FAT, ...o });
const strike = (s, wait = 0.4) => {
  s.press(3);
  s.wait(wait);
  s.press(0);
};
test('Vanish: the whole attack is stronger, on the first enemy only', () => {
  const s = vanish(null, [[2, 0], [2.2, 0.8]]);
  strike(s);
  s.wait(0.3);
  const v = s.foes.map((f) => s.sum(f)).sort((a, b) => a - b);
  near(v[0], 1.3);
  near(v[1], 1.3 * 2.2);
});
test('Let It Build, Lick Your Wounds', () => {
  const a = vanish('1:0');
  strike(a, 4);
  a.wait(0.3);
  near(a.sum(), 1.3 * (2.2 + 1.02), 0.1);
  const b = vanish('1:1');
  rise(b);
  b.press(3);
  b.calm(5.5);
  near(b.me.hp / b.me.maxHp, 0.7, 0.025);
});
test('Empty Coat poisons whoever stands by when it falls', () => {
  const s = vanish('1:2', [[3, 0]]);
  s.press(3);
  s.wait(4.3);
  assert.equal(s.foe.st[1].n, 3);
});
test('Another Time, only without an attack', () => {
  for (const attack of [false, true]) {
    const s = vanish('2:0');
    s.press(3);
    s.wait(1);
    if (attack) s.press(0);
    s.wait(4.5);
    assert.ok(attack ? s.me.cds[3] > 14 : s.me.cds[3] < 10, `${s.me.cds[3].toFixed(1)}`);
  }
});
test('Twist the Knife, Thin as Smoke', () => {
  const a = vanish('2:1');
  strike(a);
  a.wait(6);
  near(a.sum(a.foe, true), 2, 0.1);
  const b = vanish('2:2');
  applyStatus(b.m, b.me, 'chill', 5, 0.3, b.foe, 0);
  b.press(3);
  b.wait(0.6);
  assert.ok(!hasStatus(b.me, 'chill') && hasStatus(b.me, 'armor'));
});
test('Encore hides her again, once', () => {
  const s = vanish('3:0');
  strike(s);
  s.wait(0.6);
  assert.ok(!hasStatus(s.me, 'stealth'));
  s.wait(0.7);
  assert.ok(hasStatus(s.me, 'stealth'));
  s.press(0);
  s.wait(1.6);
  assert.ok(!hasStatus(s.me, 'stealth'));
});
test('Blindside, Fresh Blades', () => {
  for (const back of [false, true]) {
    const s = vanish('3:1', [[2, 0]], { back });
    strike(s);
    s.wait(0.6);
    assert.equal(hasStatus(s.foe, 'stun'), back);
  }
  const f = vanish('3:2');
  f.me.charges[1] = f.me.charges[2] = 0;
  strike(f);
  f.wait(0.1);
  assert.ok(f.me.charges[1] === 1 && f.me.charges[2] === 1 && hasStatus(f.me, 'swift'));
});
test('Invisible Hand: three attacks out of hiding', () => {
  const s = vanish('4:0');
  s.press(3);
  s.wait(0.4);
  for (let i = 0; i < 4; i++) {
    s.press(0);
    s.wait(0.55);
    assert.equal(hasStatus(s.me, 'stealth'), i < 2, `attack ${i + 1}`);
  }
  near(s.sum(), 1.3 * (2.2 * 3 + 1));
});
test('Paid in Full, Everything at Once', () => {
  const a = vanish('4:1');
  strike(a);
  a.wait(0.3);
  near(a.sum(), 1.3 * 2.8);
  near(a.me.cds[3], 22 - 9 - 0.75, 0.03);
  const b = vanish('4:2');
  strike(b);
  b.wait(0.9);
  near(b.sum(b.foe, false), 1.3 * 2.2 + 6 * 0.7, 0.06);
  assert.equal(b.me.charges[1], 1, 'free');
});

// ---- Second Shadow -------------------------------------------------------------------------------
const twin = (up, spots = [[9, 0]], o = {}, more = []) => scene([].concat(up || []).map((u) => `nyx_double:${u}`).concat('nyx_double', more), spots, { hp: FAT, ...o });
const shadows = (s) => s.m.deploys.filter((d) => !d.dead && d.P.mirror);
test('Second Shadow repeats blades and knives from where it stands', () => {
  const s = twin();
  s.press(3, s.at(8, 0));
  s.wait(0.4);
  s.press(0);
  s.wait(0.4);
  near(s.sum(), 0.65);
  const k = twin(null, [[12, 0]], {}, ['nyx_knives']);
  k.press(3, k.at(8, 0));
  k.wait(0.4);
  k.press(0);
  k.wait(0.6);
  near(k.sum(), 1.5 * 1.5);
});
test('trading places, once, or four times', () => {
  for (const [up, n] of [[null, 1], ['1:0', 4]]) {
    const s = twin(up);
    rise(s);
    s.press(3, s.at(8, 0));
    let k = 0;
    for (let i = 0; i < 6; i++) {
      s.calm(0.5);
      const { x } = s.me;
      s.press(3);
      if (Math.abs(s.me.x - x) > 5) k++;
    }
    assert.equal(k, n);
    near(s.me.hp / s.me.maxHp, 0.5 + (up ? 0.12 : 0), 0.01);
  }
});
test('Cold Company, Understudy', () => {
  const a = twin('1:1');
  a.press(3, a.at(8, 0));
  a.wait(3);
  assert.ok(hasStatus(a.foe, 'chill') && a.sum() > 1 && a.sum() < 1.8, a.sum().toFixed(2));
  const b = twin('1:2');
  rise(b);
  b.press(3, b.at(8, 0));
  b.calm(8.5);
  near(b.me.hp / b.me.maxHp, 0.6, 0.02);
});
test('Quick Study, Trading Blows, Someone Else\'s Skin', () => {
  const a = twin('2:0');
  a.press(3, a.at(4, 0));
  a.wait(0.4);
  a.press(1);
  a.wait(0.4);
  assert.equal(a.hits().length, 6);
  const b = twin('2:1', [[9, 0], [-2, 0]]);
  b.press(3, b.at(8, 0));
  b.wait(0.5);
  b.press(3);
  near(b.sum(), 1.7);
  near(b.sum(b.foes[1]), 1.7);
  const c = twin('2:2');
  c.press(3, c.at(8, 0));
  applyStatus(c.m, c.me, 'chill', 5, 0.3, c.foe, 0);
  c.wait(0.5);
  c.press(3);
  assert.ok(!hasStatus(c.me, 'chill') && c.me.barrier > 10);
});
test('On Its Heels stays behind a walking enemy', () => {
  const s = twin('3:0', [[12, 0]]);
  s.press(3, s.at(6, 0));
  s.wait(3, () => {
    s.foe.input.mz = 0.7;
    s.foe.input.yaw = 0;
  });
  assert.ok(dist(shadows(s)[0], s.foe) < 3, `${dist(shadows(s)[0], s.foe).toFixed(1)}m`);
});
test('Better Half, Come Home', () => {
  const a = twin('3:1');
  a.press(3, a.at(8, 0));
  a.wait(0.4);
  a.press(0);
  a.wait(0.4);
  near(a.sum(), 1.17);
  const b = twin('3:2');
  b.press(3, b.at(8, 0));
  b.wait(8.2);
  assert.ok(hasStatus(b.me, 'power') && hasStatus(b.me, 'haste'));
});
test('Three of Me, A Mind of Its Own, Through the Mirror', () => {
  const a = twin('4:0');
  a.press(3, a.at(8, 0));
  a.wait(0.4);
  assert.equal(shadows(a).length, 3);
  a.press(0);
  a.wait(0.4);
  near(a.sum(), 1.3 * 0.35 * 3, 0.1);
  const b = twin('4:1');
  b.press(3, b.at(4, 0));
  b.wait(4);
  assert.ok(b.sum() > 3 && b.sum() < 5, b.sum().toFixed(1));
  const c = twin('4:2');
  c.press(3, c.at(8, 0));
  c.wait(0.5);
  c.press(3);
  assert.ok(hasStatus(c.me, 'stealth'));
  c.wait(0.2);
  c.clear();
  c.press(0);
  c.wait(0.4);
  assert.ok(c.sum() >= 1.3 * 2.5 * 0.98, c.sum().toFixed(2));
});

// ---- mastery and rules ---------------------------------------------------------------------------
test('Cold Blood: a hit from behind empowers the next attack', () => {
  const s = scene(['nyx_twinfang'], [[2, 0]], { back: true, hp: FAT, mastery: true });
  s.press(0);
  s.wait(0.6);
  s.clear();
  s.press(0);
  s.wait(0.5);
  near(s.sum(), 1.82 * 1.4);
  s.wait(0.1);
  s.clear();
  s.press(0);
  s.wait(0.5);
  near(s.sum(), 1.82);
});
test('arriving behind somebody turns the camera as well', () => {
  const sent = [];
  const s = scene(['nyx_shadowstep'], [[9, 0]], { human: [true], send: (id, msg) => sent.push(msg) });
  s.press(2);
  s.wait(0.05);
  const all = JSON.stringify(sent);
  assert.ok(/"kind":"teleport"[^}]*"yaw":/.test(all), 'the move message has a yaw');
});

runTests('sim-nyx');
