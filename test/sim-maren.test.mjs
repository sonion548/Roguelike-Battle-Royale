// What Maren's texts promise, measured on a victim.
import { scene, dist, test, runTests, assert } from './kit-scene.mjs';
import { hasStatus } from '../server/game/combat.js';

const S = (keys, spots, o) => scene(keys.map((k) => `maren_${k}`), spots.map((s) => [...s, 'warden']), { hp: 99999, ...o });
const near = (what, is, want, tol = 0.06) => assert.ok(Math.abs(is - want) <= tol, `${what}: ${is.toFixed(2)}, the text says ${want}`);
// One press at an enemy d metres away: damage, how far it moved, how long it was held.
const once = (key, slot, d, secs = 4) => {
  const s = S([key], [[d, 0]]);
  const x = s.foe.x;
  const me = s.me.x;
  const r = { root: 0, stun: 0, s };
  s.press(slot);
  s.wait(secs, () => ['root', 'stun'].forEach((id) => (r[id] += hasStatus(s.foe, id) ? 0.05 : 0)));
  return Object.assign(r, { sum: s.sum(), moved: s.foe.x - x, mine: s.me.x - me });
};

test('six hits close the water over an enemy', () => {
  const s = S(['waterbolt:3:2'], [[10, 0]]);
  s.fight(5);
  s.wait(1);
  assert.equal(s.hits().filter((h) => Math.abs(h.v - 1.9) < 0.02).length, 1);
});
test('Ebb and Flow hits on both ways, and not beyond its reach', () => {
  near('there and back', once('ebbwave', 0, 12).sum, 1.7);
  near('out of reach', once('ebbwave', 0, 18).sum, 0);
  near('Breakers', once('ebbwave:4:1', 0, 12).sum, 2.5);
  near('Restless Sea', once('ebbwave:4:0', 0, 8).sum, 1.7 * 1.55, 0.05);
  near('Haul In', once('ebbwave:2:1', 0, 8).moved, -1, 0.3);
});
test('Snare Bubble holds, drowns, gathers and floats', () => {
  const b = once('bubble', 1, 12);
  near('burst', b.sum, 1.3);
  near('root', b.root, 1.1, 0.11);
  near('Held Under', once('bubble:2:0', 1, 12).sum, 2.7, 0.1);
  near('Undertow', once('bubble:2:1', 1, 12).moved, -2.5, 0.5);
  const f = once('bubble:4:1', 1, 12);
  near('Floating Prison', f.stun, 1.2, 0.11);
  near('no root on top', f.root, 0);
  assert.ok(once('bubble:4:0', 1, 12).sum > 2.4, 'Bubble Bath: all three burst at the aim point');
});
test('Whirlpool: damage, eye, spout', () => {
  near('damage', once('whirlpool', 1, 12, 7).sum, 2.8, 0.36);
  near('The Eye', once('whirlpool:2:0', 1, 12, 7).sum, 5.6, 0.71);
  near('Waterspout', once('whirlpool:3:1', 1, 12, 7).sum, 4.6, 0.36);
  const s = S(['whirlpool'], [[12, 0], [15.5, 0]]);
  s.press(1);
  s.wait(4);
  assert.ok(Math.abs(s.foes[1].x - s.foes[0].x) < 1.8, 'it draws the second one in');
});
test('Riptide goes as far as it says and tows', () => {
  near('Riptide', once('riptide', 2, 30).mine, 10, 0.8);
  near('Longshore', once('riptide:1:2', 2, 30).mine, 15, 1);
  const t = once('riptide:4:1', 2, 5);
  near('Tow Line', t.sum, 1.7);
  assert.ok(t.moved > 4 && t.stun > 0.4, `towed ${t.moved.toFixed(1)} m`);
});
test('Tide Shell carries, bursts and saves', () => {
  const s = S(['tideshell:1:2'], [[40, 9]]);
  const from = { x: s.me.x, z: s.me.z };
  s.press(2, s.at(40));
  s.wait(1);
  near('Let It Carry You', dist(s.me, from), 7, 0.6);
  const b = once('tideshell:3:0', 2, 3);
  near('Burst Shell', b.sum, 1.6);
  near('thrown', b.moved, 2, 0.5);
});
test('The Great Wave, there, back and all round', () => {
  const w = once('greatwave', 3, 10);
  near('damage', w.sum, 3.4);
  near('washed away', w.moved, 3, 0.5);
  near('What the Sea Takes', once('greatwave:4:1', 3, 10, 6).sum, 3.4 * 1.65, 0.05);
  const s = S(['greatwave:4:2'], [[10, 0], [-10, 3], [0, 10]]);
  s.press(3, s.at(10));
  s.wait(3);
  assert.ok(s.foes.filter((u) => s.sum(u) > 1.9).length >= 2, `Sea on All Sides hit ${s.foes.map((u) => s.sum(u).toFixed(1))}`);
});
runTests('sim-maren');
