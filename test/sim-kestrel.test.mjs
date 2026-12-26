// What Kestrel's texts promise, measured on a victim.
import { scene, test, runTests, assert } from './kit-scene.mjs';
import { applyStatus, hasStatus } from '../server/game/combat.js';

const S = (keys, spots, o) => scene(keys.map((k) => `kestrel_${k}`), spots.map((s) => [...s, 'warden']), { hp: 99999, ...o });
const near = (what, is, want, tol = 0.06) => assert.ok(Math.abs(is - want) <= tol, `${what}: ${is.toFixed(2)}, the text says ${want}`);
const shot = (key, slot, d) => {
  const s = S([key], [[d, 0]]);
  s.press(slot);
  s.wait(2);
  return s;
};

test('Longshot grows with distance, Already Gone more so', () => {
  near('at 40 m', shot('longshot', 0, 40).sum(), 1.3);
  near('Already Gone at 40 m', shot('longshot:3:0', 0, 40).sum(), 1.7);
});
test('From Above counts in the air only', () => {
  const s = S(['longshot:1:0'], [[15, 0]]);
  s.me.input.jump = true;
  s.wait(0.1);
  s.press(0);
  s.wait(1.5);
  near('in the air', s.sum() - shot('longshot', 0, 15).sum(), 0.35);
  near('on the ground', shot('longshot:1:0', 0, 15).sum(), shot('longshot', 0, 15).sum());
});
test('Fourth Beat, Called Shot and Never Still come when they should', () => {
  const beat = S(['longshot:2:1'], [[15, 0]]);
  beat.fight(2.6);
  beat.wait(1);
  near('the 4th arrow', beat.hits()[3].v / beat.hits()[0].v, 2.2);
  const call = S(['longshot:4:0'], [[15, 0]]);
  call.fight(1.7);
  call.wait(1.5);
  near('Called Shot', call.hits()[3].v, 1.9);
  const run = S(['longshot:3:1'], [[25, 0]]);
  run.me.input.mz = 1;
  run.fight(4);
  assert.equal(run.hits().filter((h) => h.v > 1.7).length >= 2, true, 'arrows after 6 m of running are stronger');
  assert.equal(shot('longshot:3:1', 0, 25).hits().some((h) => h.v > 1.7), false, 'not while standing still');
});
test('Rattlebow builds up on one enemy to 40%', () => {
  const s = S(['rattlebow'], [[12, 0]]);
  s.fight(4);
  s.wait(0.4);
  near('first dart', s.hits()[0].v, 0.28, 0.01);
  near('later darts', s.hits().at(-1).v, 0.39, 0.01);
});
test('Fan Volley hits with all arrows close up; Tight Grip further away; The Big One is one', () => {
  assert.equal(shot('volley', 1, 4).hits().length, 5);
  assert.equal(shot('volley:1:1', 1, 12).hits().length, 5);
  assert.equal(shot('volley:4:1', 1, 12).hits().length, 1);
});
test('Caltrops lie around the spot you aimed at', () => {
  const s = S(['volley:2:1'], [[14, 14]]);
  s.press(1, s.at(14));
  s.wait(1);
  const traps = s.m.deploys.filter((d) => d.trap);
  assert.equal(traps.length, 5);
  for (const d of traps) assert.ok(Math.hypot(d.x - s.at(14).x, d.z) < 4, `${d.x + 8} / ${d.z}`);
});
test('Headwind keeps its distances, and Tempest hits three times but glides once', () => {
  const s = S(['headwind'], [[5, 0]]);
  const [x, y] = [s.foe.x, s.me.x];
  s.press(1);
  s.wait(1.5);
  near('thrown', s.foe.x - x, 4, 0.6);
  near('glide', y - s.me.x, 4, 0.6);
  const t = S(['headwind:4:0'], [[4, 0]]);
  const z = t.me.x;
  t.press(1);
  t.wait(2);
  assert.equal(t.hits().length, 3);
  near('glide', z - t.me.x, 4, 0.6);
});
test('Tempest reaches everyone it could reach at first', () => {
  for (const d of [6, 8.5]) assert.equal(shot('headwind:4:0', 1, d).hits().length, 3, `${d} m`);
});
test('Slippery: a rooted player can dash, others cannot', () => {
  for (const [key, far] of [['windstep:1:2', true], ['windstep', false]]) {
    const s = S([key], [[15, 0]]);
    applyStatus(s.m, s.me, 'root', 3, 0, s.foe, 0);
    s.wait(0.1);
    const { x, z } = s.me;
    s.press(2);
    s.wait(0.5);
    assert.equal(Math.hypot(s.me.x - x, s.me.z - z) > 5, far, key);
  }
});
test('Bursting Shafts goes off at the enemy, with arrows that come back too', () => {
  const plain = shot('volley:4:2', 1, 4).sum();
  assert.ok(plain > 5 * 0.4, `${plain}`);
  const two = S(['volley:3:0', 'volley:4:2'], [[4, 0]]);
  two.press(1);
  two.wait(3);
  assert.ok(two.me.specs[1].P.returns, 'both owned');
  assert.equal(two.hits().filter((h) => Math.abs(h.v - 0.6) < 0.02).length, 3);
});
test('Rising Step rises 3 m, Kite Jump lets you shoot, Kite String jumps twice', () => {
  const s = S(['windstep:1:1'], [[15, 0]]);
  let top = 0;
  s.press(2);
  s.wait(1.5, () => (top = Math.max(top, s.me.y)));
  near('height', top - s.me.y, 3, 0.5);
  const k = S(['kitejump'], [[25, 0]]);
  k.press(2);
  k.fight(1);
  k.wait(1);
  assert.ok(k.hits().length >= 2, 'shots in the air');
  const j = S(['kitejump:3:0'], [[40, 9]]);
  const x = j.me.x;
  j.press(2, j.at(60));
  j.wait(1.4);
  j.press(2, j.at(60));
  j.wait(1.5);
  near('both jumps', j.me.x - x, 23, 1);
});
test('Strafing Run hurts an enemy below once', () => {
  const s = S(['kitejump:4:0'], [[7, 1], [10, 2]]);
  s.press(2, s.at(30));
  s.wait(2.5);
  for (const f of s.foes) near('below the flight', s.sum(f), 1.3);
});
test('Keep It Blowing lasts up to 5 s longer', () => {
  const length = (key) => {
    const s = S(['longshot', key], [[14, 0]]);
    s.press(3);
    let t = 0;
    for (let i = 0; i < 28; i++) {
      s.fight(0.5);
      t += hasStatus(s.me, 'swift') ? 0.5 : 0;
    }
    return t;
  };
  near('longer', length('fullgale:3:0') - length('fullgale'), 5, 0.6);
});

runTests('sim-kestrel');
