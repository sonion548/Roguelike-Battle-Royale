// What Maren's texts promise, measured on a victim.
import { scene, dist, test, runTests, assert } from './kit-scene.mjs';
import { hasStatus } from '../server/game/combat.js';
import { BTN, LIFE, MODES } from '../shared/constants.js';
import { BotBrain } from '../server/game/bots.js';
import { goDown } from '../server/game/interact.js';
import { takeUpgrade } from '../server/game/offers.js';
import { arena, put, run, aim } from './arena.mjs';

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
  near('there and back', once('ebbwave', 0, 12).sum, 2.2);
  near('out of reach', once('ebbwave', 0, 22).sum, 0);
  near('Breakers', once('ebbwave:4:1', 0, 15).sum, 3.0);
  near('Restless Sea', once('ebbwave:4:0', 0, 8).sum, 2.2 * 1.55, 0.05);
  near('Haul In', once('ebbwave:2:1', 0, 8).moved, -1, 0.3);
});
test('Water Bolt and Brisk Current hit whoever is aimed at, with somebody else beside the line', () => {
  for (const [key, slot] of [['waterbolt', 0], ['bubble:1:1', 1]]) for (const x of [6, 14, 22]) for (const z of [2, 6]) {
    const s = S([key], [[20, 0], [x, z]]);
    if (slot) s.press(slot);
    else s.fight(1);
    s.wait(2.5);
    assert.ok(s.sum(s.foes[0]) > 0, `${key}: the enemy at 20m took nothing with another at ${x}/${z}`);
  }
});
test('Nobody Drowns brings a fallen ally back to their feet', () => {
  const m = arena(['maren', 'warden', 'warden', 'warden'], { mode: { ...MODES.duo, map: 'arena', players: 4 }, teams: [0, 0, 1, 2] });
  const me = m.players[0];
  const ally = m.players.find((p) => p !== me && p.team === me.team);
  takeUpgrade(m, me, 3, 4, 2);
  put(m, me, 0, 0);
  put(m, ally, 13, 1);
  m.players.filter((p) => p.team !== me.team).forEach((p, i) => put(m, p, 30 + i * 3, 40));
  m.rebuildHash();
  goDown(m, ally);
  aim(me, { x: 10, y: me.y - 1, z: 0 }, BTN.SPECIAL);
  run(m, 0.5);
  me.input.btn = 0;
  assert.equal(ally.life, LIFE.ALIVE);
  run(m, 2);
  assert.equal(ally.life, LIFE.ALIVE);
});
test('Last Gush goes off when the button is pressed again', () => {
  const s = S(['spring:3:2'], [[6, 0]]);
  s.press(3, s.at(6));
  s.wait(1);
  assert.equal(s.sum(s.foe), 0);
  s.press(3);
  s.wait(0.3);
  assert.ok(Math.abs(s.sum(s.foe) - 3) < 0.05);
  assert.equal(s.m.deploys.filter((d) => !d.dead).length, 0);
});
test('a bot with Last Gush that has lost sight of its enemy keeps playing', () => {
  const m = arena(['maren', 'warden'], {});
  const me = m.players[0];
  takeUpgrade(m, me, 3, 3, 2);
  put(m, me, 0, 0);
  put(m, m.players[1], 6, 0);
  m.rebuildHash();
  aim(me, { x: 5, y: me.y - 1, z: 0 }, BTN.SPECIAL);
  run(m, 5);
  assert.equal(m.deploys.length, 1);
  const bot = new BotBrain(m, me);
  for (const foe of [null, { u: null }, { u: m.players[1] }]) {
    bot.foe = foe;
    assert.equal(bot.again(3, 6), !!(foe && foe.u));
  }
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
