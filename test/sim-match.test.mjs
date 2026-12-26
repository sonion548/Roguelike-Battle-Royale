// Whole matches on fast-forward with bots only: they finish, nothing turns into NaN, the upgrade rules hold and
// ticks stay cheap. `node test/sim-match.test.mjs -v` prints details.
import assert from 'node:assert/strict';
import { DT, LIFE, MODES, TIER_UNLOCK_LEVEL } from '../shared/constants.js';
import { CHARACTERS, CHAR_IDS, ITEMS } from '../shared/data/index.js';
import { RNG } from '../shared/rng.js';
import { Match } from '../server/game/match.js';

const verbose = process.argv.includes('-v');

export function botPlayers(mode, seed) {
  const M = MODES[mode];
  const rng = new RNG(seed);
  return Array.from({ length: M.players }, (_, i) => {
    const charId = CHAR_IDS[i % CHAR_IDS.length];
    return { id: i + 1, name: `Bot ${i + 1}`, human: false, charId, loadout: CHARACTERS[charId].abilities.map((l) => rng.pick(l).id), mastery: rng.chance(0.3), team: Math.floor(i / M.teamSize) };
  });
}

function checkState(m) {
  for (const p of m.players) {
    for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'hp', 'maxHp', 'barrier', 'yaw', 'gold', 'xp', 'dmg']) assert.ok(Number.isFinite(p[k]), `player ${p.id} ${k}=${p[k]} at ${m.time}`);
    assert.ok(p.gold >= 0, 'gold is never negative');
    assert.ok(Math.abs(p.x) <= m.world.half && Math.abs(p.z) <= m.world.half, 'inside the map');
    p.upgrades.forEach((tiers, s) => {
      assert.ok(tiers.length <= 4 && tiers.filter((u) => u.t === 4).length <= 1, 'four upgrades, one of them Legendary');
      assert.equal(new Set(tiers.map((u) => `${u.t}:${u.o}`)).size, tiers.length, 'nothing twice');
      for (const { t } of tiers) assert.ok(p.level >= TIER_UNLOCK_LEVEL[t], `tier ${t} at level ${p.level}`);
      assert.ok(p.abilities[s].slot === s);
    });
    if (p.offer) {
      assert.equal(p.offer.cards.length, 3);
      assert.equal(new Set(p.offer.cards.map((c) => c.id)).size, 3, 'three different cards');
      for (const c of p.offer.cards) {
        if (c.slot < 0) continue;
        const held = p.upgrades[c.slot];
        assert.ok(!held.some((u) => u.t === c.tier && u.o === c.option), 'never offers what they have');
        assert.equal(c.over.length > 0, held.length === 4 || (c.tier === 4 && held.some((u) => u.t === 4)), 'says what has to go');
        assert.ok(p.level >= TIER_UNLOCK_LEVEL[c.tier]);
      }
    }
  }
  for (const u of m.monsters) assert.ok(Number.isFinite(u.x + u.y + u.z + u.hp + u.vx + u.vy + u.vz), `monster ${u.def.id}`);
  for (const q of m.projectiles) assert.ok(Number.isFinite(q.x + q.y + q.z + q.vx + q.dmg), 'projectile');
}

function play(mode, seed) {
  let ended = 0;
  const m = new Match({ id: `${mode}-${seed}`, mode, seed, players: botPlayers(mode, seed), onEnd: () => ended++ });
  m.start();
  const times = [];
  const limit = 20 * 60 / DT;
  while (!m.over && m.tickNo < limit) {
    m.tick();
    times.push(m.tickMs);
    if (m.tickNo % 37 === 0) checkState(m);
  }
  assert.ok(m.over, `${mode} ${seed} ended within 20 minutes`);
  assert.equal(ended, 1, 'onEnd fires once');
  assert.ok(m.winner >= 0);
  const full = times.slice(0, 600); // the first 30 s: everyone alive
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  times.sort((a, b) => a - b);
  if (verbose) console.log(`${mode} seed ${seed}: ${m.time.toFixed(0)}s, tick avg ${avg(times).toFixed(2)}ms, first 30s ${avg(full).toFixed(2)}ms, p99 ${times[Math.floor(times.length * 0.99)].toFixed(2)}ms, max ${times[times.length - 1].toFixed(1)}ms`);
  assert.ok(avg(full) < 8, `average tick ${avg(full).toFixed(2)}ms`);
  return m;
}

for (const [mode, seed] of [['solo', 5], ['solo', 21], ['duo', 6], ['trio', 7], ['squad', 8]]) {
  const m = play(mode, seed);
  const alive = m.teams.filter((t) => !t.out);
  assert.equal(alive.length, 1, 'one team left');
  assert.equal(alive[0].id, m.winner);
  const places = m.teams.map((t) => t.place).sort((a, b) => a - b);
  assert.deepEqual(places, m.teams.map((_, i) => i + 1), 'every team has its own place');
  const sum = (k) => m.players.reduce((a, p) => a + (p.rec[k] || 0), 0);
  assert.ok(sum('chests') > 20, 'chests are opened');
  assert.ok(sum('monsterKills') > 50, 'camps are fought');
  assert.ok(m.players.some((p) => p.upgrades.some((u) => u.length)), 'upgrades are taken');
  if (MODES[mode].teamSize > 1) assert.ok(sum('downs') > 0, 'players are downed before they die');
}

for (const seed of [8, 9]) {
  const m = play('duel', seed);
  const need = MODES.duel.roundsToWin;
  assert.equal(Math.max(...m.score), need);
  assert.ok(Math.min(...m.score) < need);
  assert.equal(m.score[0] + m.score[1], m.round);
  assert.equal(m.monsters.length + m.world.chests.length + m.camps.length, 0, 'no camps and no chests');
  for (const p of m.players) {
    const items = [...p.items.entries()];
    // The Undying Ember is used up when it saves someone.
    const n = items.reduce((a, [, k]) => a + k, 0);
    assert.ok(n <= m.round && n >= m.round - 2, `one item per round (${n} of ${m.round})`);
    for (const [id] of items) assert.ok(!ITEMS[id].br, `${id} is not for duels`);
    const ups = p.upgrades.reduce((a, u) => a + u.length, 0) + [...p.boosts.values()].reduce((a, k) => a + k, 0);
    assert.equal(ups, m.round, 'one powerup per round');
    assert.ok(p.life !== LIFE.DOWNED);
  }
}
console.log('sim-match: solo, duo, trio, squad and duel play to the end');
