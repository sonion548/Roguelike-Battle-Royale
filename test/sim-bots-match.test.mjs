// Whole matches of computer players: length, eliminations over time, being stuck, cost. Limits are wide on purpose:
// they catch breakage, `node server/game/pacing.js` is for tuning. `-v` prints the numbers.
import assert from 'node:assert/strict';
import { LIFE } from '../shared/constants.js';
import { playMatch } from '../server/game/pacing.js';

const verbose = process.argv.includes('-v');
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

function play(mode, seeds, each) {
  const runs = seeds.map((s) => playMatch(mode, s, { maxSeconds: 900, onTick: each }));
  for (const r of runs) assert.ok(r.m.over && r.m.winner >= 0, `${mode} ${r.seed} ends with a winner`);
  const out = {
    length: mean(runs.map((r) => r.time)),
    longest: Math.max(...runs.map((r) => r.time)),
    alive: (t) => mean(runs.map((r) => r.alive[t])),
    early: mean(runs.map((r) => r.deaths.filter((d) => d.t < 45).length)),
    monsters: runs.flatMap((r) => r.deaths).filter((d) => d.by === 'monster').length / runs.flatMap((r) => r.deaths).length,
    stuck: runs.reduce((a, r) => a + r.stuck, 0) / runs.reduce((a, r) => a + r.moving, 0),
    stuckLong: runs.reduce((a, r) => a + r.stuckLong, 0),
    think: mean(runs.map((r) => r.think)),
    rec: (k) => mean(runs.map((r) => r.m.players.reduce((a, p) => a + (p.rec[k] || 0), 0))),
    runs,
  };
  if (verbose) console.log(mode, `length ${Math.round(out.length)}s, alive 45s ${out.alive(45).toFixed(2)} 120s ${out.alive(120).toFixed(2)} 210s ${out.alive(210).toFixed(2)}, early ${out.early.toFixed(1)}, to monsters ${out.monsters.toFixed(2)}, stuck ${(out.stuck * 100).toFixed(2)}%, brains ${out.think.toFixed(3)} ms`);
  return out;
}

// How many different players hunt the same one at the same time, sampled once a second.
let samples = 0;
let crowded = 0;
const flights = [];
const crowd = (m) => {
  for (const p of m.players) {
    const b = p.brain;
    if (p.life === LIFE.ALIVE && b.mode === 'flee' && !b.wasFleeing && b.grudge > 0.12) flights.push({ p, t: m.time });
    b.wasFleeing = b.mode === 'flee';
  }
  if (m.tickNo % 20 || m.teamsLeft < 6) return;
  const n = new Map();
  for (const p of m.players) if (p.life === LIFE.ALIVE && p.brain.foe && p.brain.foe.u) n.set(p.brain.foe.u, (n.get(p.brain.foe.u) || 0) + 1);
  for (const k of n.values()) {
    samples++;
    if (k > 2) crowded++;
  }
};

const solo = play('solo', [1, 2, 3], crowd);
assert.ok(solo.length > 330 && solo.longest < 780, `solo takes ${solo.length}s`);
assert.ok(solo.alive(45) > 0.9 && solo.early < 5, `${solo.early} out in the first 45 s`);
assert.ok(solo.alive(210) > 0.3 && solo.alive(210) < 0.8, `${solo.alive(210)} left after 3.5 minutes`);
assert.ok(solo.monsters < 0.15, `${solo.monsters} fall to monsters`);
assert.ok(solo.rec('chests') > 50 && solo.rec('monsterKills') > 150);
if (verbose) console.log(`hunted by more than two at once: ${((100 * crowded) / samples).toFixed(1)}% of all hunts`);
assert.ok(crowded / samples < 0.08, `${crowded} of ${samples} hunts are gang-ups`);

const saved = flights.filter((f) => f.p.life === LIFE.ALIVE || f.p.diedAt - f.t > 10).length / flights.length;
if (verbose) console.log(`ran from a player ${flights.length} times, still alive 10 s later ${(saved * 100).toFixed(0)}%`);
assert.ok(flights.length > 40 && saved > 0.5 && saved < 0.95, `running away works ${saved} of the time`);

const squad = play('squad', [1, 2]);
assert.ok(squad.length > 300 && squad.longest < 780, `squad takes ${squad.length}s`);
assert.ok(squad.alive(45) > 0.9 && squad.alive(210) > 0.25);
assert.ok(squad.rec('revives') >= 4, `${squad.rec('revives')} revives`);

const pair = [play('duo', [1]), play('trio', [1])];
const duel = play('duel', [1, 2, 3, 4, 5, 6, 7, 8]);
assert.ok(duel.longest < 420, `longest duel ${duel.longest}s`);

for (const r of [solo, squad, ...pair]) {
  assert.ok(r.stuck < 0.015 && r.stuckLong <= 2, `stuck ${(r.stuck * 100).toFixed(2)}%, ${r.stuckLong} times for long`);
  assert.ok(r.think < 2, `brains take ${r.think} ms a tick`);
}
console.log('sim-bots-match: whole matches of computer players ok');
