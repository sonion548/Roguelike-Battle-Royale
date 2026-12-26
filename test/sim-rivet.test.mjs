// What Rivet's texts promise, measured on a victim.
import { scene, dist, test, runTests, assert } from './kit-scene.mjs';
import { spawnProjectile } from '../server/game/entities.js';
import { makeCtx } from '../server/game/abilities.js';
import { hasStatus } from '../server/game/combat.js';

const S = (keys, spots, o) => scene(keys.map((k) => `rivet_${k}`), spots.map((s) => [...s, 'warden']), { hp: 99999, ...o });
const near = (what, is, want, tol = 0.06) => assert.ok(Math.abs(is - want) <= tol, `${what}: ${is.toFixed(2)}, the text says ${want}`);
const held = (s, id, secs) => {
  let t = 0;
  s.wait(secs, () => (t += hasStatus(s.foe, id) ? 0.05 : 0));
  return t;
};
const once = (key, slot, d, secs = 3) => {
  const s = S([key], [[d, 0]]);
  s.press(slot);
  s.wait(secs);
  return s;
};

test('every 8th nail is a big rivet, the 10th nail in an enemy bursts', () => {
  const big = S(['nailgun:2:0'], [[12, 0]]);
  big.fight(3);
  near('The Big Rivet', big.hits()[7].v, 1.8);
  const ten = S(['nailgun:3:2'], [[12, 0]]);
  ten.fight(3);
  assert.equal(ten.hits().filter((h) => Math.abs(h.v - 1.2) < 0.02).length, 1);
});
test('Spark Coil leaps on and gets weaker, Storm in a Jar rewards waiting', () => {
  const s = S(['sparkcoil'], [[12, 0], [16, 4], [20, 0]]);
  s.press(0);
  s.wait(1);
  [0.5, 0.375, 0.28].forEach((v, i) => near(`enemy ${i + 1}`, s.sum(s.foes[i]), v, 0.02));
  const jar = S(['sparkcoil:2:0'], [[12, 0]]);
  jar.wait(1.5);
  jar.press(0);
  near('Storm in a Jar', jar.sum(), 2.8);
});
test('the grenades reach near and far, By the Crate hits with all three', () => {
  for (const d of [8, 15, 22]) {
    near(`Bouncer at ${d} m`, once('bouncer', 1, d).sum(), 2.1);
    assert.ok(once('bouncer:4:0', 1, d).sum() > 2.4, `By the Crate at ${d} m`);
  }
  const s = S(['bouncer:1:2'], [[10, 0]]);
  const x = s.foe.x;
  s.press(1);
  s.wait(3);
  near('Kicking Charge', s.foe.x - x, 4, 0.8);
});
test('Jaw Trap bites, roots and holds on the chain', () => {
  const s = S(['jawtrap'], [[8, 0]]);
  s.press(1);
  near('root', held(s, 'root', 4), 1.1, 0.11);
  near('bite', s.sum(), 1.7);
  near('Loaded Spring', once('jawtrap:2:1', 1, 8).sum(), 2.3);
  near('Powder Keg', once('jawtrap:4:1', 1, 8).sum(), 4.3);
  near('Tell the Turrets', once('jawtrap:3:2', 1, 8).sum(), 3.5);
  assert.equal(once('jawtrap:4:0', 1, 30, 0.4).m.deploys.length, 3, 'Trap Line lays three');
});
test('the flights and skates are as long as they say', () => {
  for (const [key, want] of [['boosters', 13], ['boosters:1:2', 20], ['steamskates', 13], ['steamskates:2:1', 19]]) {
    const s = S([key], [[60, 9]]);
    const from = { x: s.me.x, z: s.me.z };
    s.press(2, s.at(40));
    s.wait(1.6);
    near(key, dist(s.me, from), want, 1.1);
  }
});
test('the turret fires as often as it says, and its scrap explodes', () => {
  const s = once('turret', 3, 12, 22);
  near('damage of one turret', s.sum(), 20 * 2.5 * 0.4, 1.4);
  const scrap = S(['turret:1:2'], [[8, 0]]);
  scrap.press(3, scrap.at(8));
  scrap.wait(1);
  scrap.clear();
  scrap.m.destroyDeploy(scrap.m.deploys[0], scrap.foe);
  scrap.wait(0.2);
  assert.ok(scrap.hits().some((h) => Math.abs(h.v - 2) < 0.05), 'Scrap Value');
});
// aim() looks one metre above the point it is given
test('the Bouncer goes off near the spot you aim at, and leaves its mine there', () => {
  for (const d of [4, 8, 15, 25]) {
    const s = S(['bouncer:4:2'], [[3, 30]]);
    s.press(1, { x: s.me.x + d, y: s.me.y - 1, z: s.me.z });
    s.wait(3.5);
    const mine = s.m.deploys[0];
    assert.ok(mine && Math.abs(mine.x - s.me.x - d) < 1.8 && Math.abs(mine.z - s.me.z) < 2, `aimed at ${d} m, went off at ${mine && (mine.x - s.me.x).toFixed(1)} m`);
  }
});
test('Nail Filling hits the enemy itself with three nails, Magnet Core drags first', () => {
  near('Nail Filling', once('bouncer:2:0', 1, 12).sum(), 2.1 + 3 * 0.4, 0.1);
  const s = S(['bouncer:2:2'], [[12, 0], [12, 5]]);
  s.press(1, s.at(12));
  let gap = 9;
  s.wait(3, () => { if (!s.hits(s.foes[1]).length) gap = Math.hypot(s.foes[1].x - s.foes[0].x, s.foes[1].z - s.foes[0].z); });
  assert.ok(s.hits(s.foes[1]).length && gap < 2.5, `${gap.toFixed(1)} m apart when it goes off`);
});
test('Walking Frame sees as far as it shoots and stands still without an enemy', () => {
  const s = S(['turret:3:1'], [[28, 0]]);
  s.press(3, s.at(3));
  s.wait(6);
  assert.ok(s.foe.x - s.m.deploys[0].x < 15 && s.sum() > 3, `${(s.foe.x - s.m.deploys[0].x).toFixed(1)} m, ${s.sum()}`);
  const t = S(['turret:3:1'], [[90, 0]]);
  t.press(3, t.at(3));
  t.wait(0.5);
  const { x } = t.m.deploys[0];
  t.wait(3);
  assert.equal(t.m.deploys[0].x, x);
});
test('Taller Tripod lets even a walking turret find an enemy 38 m away', () => {
  for (const top of ['turret:4:0', 'turret:4:2']) {
    const dealt = (...keys) => {
      const s = S(['turret:3:1', top, ...keys], [[42, 0]]);
      s.press(3, s.at(3));
      s.wait(8);
      return s.sum();
    };
    assert.equal(dealt(), 0);
    assert.ok(dealt('turret:1:0') > 2);
  }
});
test('Boiler Plate takes the shots meant for whoever stands behind it', () => {
  const s = S(['turret:1:1'], [[14, 0]]);
  s.press(3, s.at(4));
  s.wait(0.6);
  const [d] = s.m.deploys;
  const hp = d.hp;
  spawnProjectile(s.m, makeCtx(s.m, s.foe, s.foe.specs[0], 1, 0, {}), { projectile: 'nail', speed: 40, range: 30, r: 0.3 }, s.foe.x, s.foe.y + 1.2, s.foe.z, -1, 0, 0, 0.5);
  s.wait(0.6);
  assert.ok(d.hp < hp && s.me.hp === s.me.maxHp, `turret ${d.hp}/${hp}, she ${s.me.hp}/${s.me.maxHp}`);
});
test('the drones shoot, more of them shoot more, and they dive when they are done', () => {
  const base = once('drones', 3, 12, 18).sum();
  near('two drones', base, 2 * 16 * 2 * 0.22, 0.6);
  assert.ok(once('drones:2:2', 3, 12, 18).sum() > base * 1.4, 'Third Wheel');
  assert.ok(once('drones:3:0', 3, 12, 20).sum() > base + 2.7, 'Crash Course');
});
runTests('sim-rivet');
