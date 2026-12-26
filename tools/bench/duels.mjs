// Balance: whole 1v1 matches between bots of equal skill. node tools/bench/duels.mjs <char> [rounds seeds=20] [rivals, comma separated]
// To try numbers without editing files: SET=nyx.hp=165,nyx.damage=14 node tools/bench/duels.mjs nyx
// Prints the share of rounds <char> wins: in round 1 (almost no upgrades), in rounds 4 and later (built up), and of whole matches.
import { CHARACTERS, CHAR_IDS, defaultLoadout } from '../../shared/data/index.js';
import { Match } from '../../server/game/match.js';

const [, , who, n = '20', list = CHAR_IDS.filter((c) => c !== who).join()] = process.argv;
for (const [, id, key, v] of (process.env.SET || '').matchAll(/(\w+)\.(\w+)=([\d.]+)/g)) CHARACTERS[id][key] = +v;
for (const foe of list.split(',')) {
  const won = {};
  const all = {};
  let matches = 0;
  for (let k = 0; k < +n; k++) {
    const pair = k % 2 ? [who, foe] : [foe, who]; // both sides of the arena
    let me = 0;
    const m = new Match({ id: `d${k}`, mode: 'duel', seed: 100 + k, players: pair.map((charId, i) => ({ id: i + 1, name: charId, human: false, charId, loadout: defaultLoadout(charId), mastery: false, team: i })), send: () => {} });
    m.start();
    for (const p of m.players) if (p.brain) p.brain.skill = 0.7;
    me = m.players.find((p) => p.charId === who);
    let last = m.score.join();
    let round = 0;
    for (let i = 0; i < 20 * 900 && !m.over; i++) {
      m.tick();
      const s = m.score.join();
      if (s !== last) {
        const mine = m.score[me.team];
        const before = won[`_${k}`] || 0;
        round++;
        all[round] = (all[round] || 0) + 1;
        if (mine > before) won[round] = (won[round] || 0) + 1;
        won[`_${k}`] = mine;
        last = s;
      }
    }
    if ((m.score[me.team] || 0) >= m.mode.roundsToWin) matches++;
  }
  const late = (o) => Object.keys(o).filter((r) => +r >= 4).reduce((a, r) => a + o[r], 0);
  console.log(`${who} against ${foe.padEnd(10)} round 1 ${pct(won[1], all[1])}  later ${pct(late(won), late(all))}  matches ${pct(matches, +n)}`);
}
function pct(a = 0, b) {
  return b ? `${Math.round((100 * a) / b)}%`.padStart(4) : '  - ';
}
