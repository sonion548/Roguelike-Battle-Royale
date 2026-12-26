// People who arrive late: one player or a whole party takes over bots of a running match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DT, LIFE, MODES } from '../shared/constants.js';
import { CHAR_IDS, defaultLoadout } from '../shared/data/index.js';
import { generateWorld } from '../shared/worldgen.js';
import { Match } from '../server/game/match.js';

const seat = (i, human) => {
  const charId = CHAR_IDS[i % CHAR_IDS.length];
  return { id: `p${i}`, name: `P${i}`, human, charId, loadout: defaultLoadout(charId), mastery: false };
};

function lobby(mode, humans = 1, extra = {}) {
  const size = MODES[mode].teamSize;
  const players = Array.from({ length: MODES[mode].players }, (_, i) => ({ ...seat(i, i < humans), team: Math.floor(i / size) }));
  const m = new Match({ id: `join-${mode}`, mode, seed: 7, players, ...extra });
  m.start();
  return m;
}
const run = (m, seconds) => { for (let t = 0; t < seconds; t += DT) m.tick(); };
const party = (n) => Array.from({ length: n }, (_, i) => ({ ...seat(100 + i, true), name: `Late${i}` }));

test('a whole party lands in one team that had no human', () => {
  for (const [mode, n] of [['duo', 2], ['trio', 3], ['squad', 4], ['squad', 2]]) {
    const m = lobby(mode);
    run(m, 6);
    const before = m.players.length;
    const ids = m.replaceBots(party(n));
    assert.equal(ids.length, n, mode);
    assert.equal(new Set(ids).size, n);
    const late = ids.map((id) => m.players.find((p) => p.pid === id));
    assert.deepEqual(late.map((p) => p.name), party(n).map((p) => p.name), 'same order');
    assert.equal(new Set(late.map((p) => p.team)).size, 1);
    assert.notEqual(late[0].team, m.players.find((p) => p.name === 'P0').team);
    assert.ok(late.every((p) => p.human && p.life === LIFE.ALIVE && p.hp > 0));
    assert.equal(m.players.length, before);
    assert.equal(m.players.filter((p) => p.human).length, 1 + n);
    run(m, 5);
  }
});

test('a party that fits nowhere changes nothing', () => {
  const m = lobby('trio');
  run(m, 1);
  assert.deepEqual(m.replaceBots(party(4)), []);
  assert.deepEqual(m.replaceBots([]), []);
  assert.equal(m.players.filter((p) => p.human).length, 1);
  const duel = lobby('duel');
  assert.deepEqual(duel.replaceBots(party(1)), []);
  assert.equal(duel.replaceBot(party(1)[0]), -1);
});

test('latecomers fill the match until no bot team is left', () => {
  const m = lobby('squad');
  run(m, 1);
  const teams = m.teams.length;
  for (let i = 1; i < teams; i++) assert.equal(m.replaceBots(party(4)).length, 4, `party ${i}`);
  assert.deepEqual(m.replaceBots(party(1)), []);
});

test('a map made ahead of time plays exactly like one made at the start', () => {
  const world = generateWorld(MODES.solo.map, 7, true);
  const [a, b] = [lobby('solo', 1, { world }), lobby('solo')];
  assert.equal(a.world, world);
  run(a, 8);
  run(b, 8);
  const pos = (m) => m.players.map((p) => [p.x, p.y, p.z, p.hp, p.gold]);
  assert.deepEqual(pos(a), pos(b));
});
