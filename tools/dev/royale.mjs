// How do the characters do in battle royale? Whole matches of 50 bots, places counted per character.
//   node tools/dev/royale.mjs [first seed = 0] [matches = 8]
// Prints one line per character: average place (25.5 = average), wins, share of the last ten, eliminations per match.
import { CHAR_IDS, defaultLoadout } from '../../shared/data/index.js';
import { LIFE } from '../../shared/constants.js';
import { Match } from '../../server/game/match.js';

const from = +(process.argv[2] ?? 0);
const count = +(process.argv[3] ?? 8);
const sum = Object.fromEntries(CHAR_IDS.map((c) => [c, { n: 0, place: 0, wins: 0, top: 0, kills: 0 }]));
let minutes = 0;
for (let k = from; k < from + count; k++) {
  const players = Array.from({ length: 50 }, (_, i) => {
    const charId = CHAR_IDS[(i + k) % CHAR_IDS.length];
    return { id: i + 1, name: `p${i}`, human: false, charId, loadout: defaultLoadout(charId) };
  });
  const m = new Match({ id: `r${k}`, mode: 'solo', seed: 4000 + k, players });
  m.start();
  const all = [...m.players];
  const place = new Map();
  for (let i = 0; i < 20 * 1800 && !m.over; i++) {
    m.tick();
    const gone = all.filter((p) => p.life === LIFE.DEAD && !place.has(p));
    const left = all.length - place.size - gone.length;
    for (const p of gone) place.set(p, left + (gone.length + 1) / 2);
  }
  minutes += m.time / 60;
  const alive = all.filter((p) => !place.has(p));
  for (const p of all) {
    const s = sum[p.charId];
    const at = place.get(p) ?? (alive.length + 1) / 2;
    s.n++;
    s.place += at;
    s.kills += p.kills;
    if (at <= 10) s.top++;
    if (at === 1) s.wins++;
  }
}
console.log(`${count} matches, ${(minutes / count).toFixed(1)} minutes each`);
for (const [id, s] of Object.entries(sum)) {
  console.log(id.padEnd(12), 'players', s.n, 'place', (s.place / s.n).toFixed(1), 'wins', s.wins, 'top10', `${((100 * s.top) / s.n).toFixed(0)}%`, 'kills', (s.kills / s.n).toFixed(2));
}
