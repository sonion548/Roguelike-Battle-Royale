// Which characters and abilities are too good? Whole battle royales with 50 bots, characters and abilities dealt at random
// (locked ones too). Two of each character aim as badly as a person who is new to the game: `clumsy`.
//   node tools/dev/characters.mjs run <first seed> <matches> <file>     one line per player
//   node tools/dev/characters.mjs tune <file.json> <files...>           one careful step towards equal, written to the file; then
//                                                                      run again with ROYALE=<file.json>
//   node tools/dev/characters.mjs show <files...>                       tables; +- is the uncertainty (95%)
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { CHARACTERS, CHAR_IDS } from '../../shared/data/index.js';
import { LIFE } from '../../shared/constants.js';
import { RNG } from '../../shared/rng.js';
import { ROYALE } from '../../shared/data/royale.js';
import { Match } from '../../server/game/match.js';

if (process.env.ROYALE) Object.assign(ROYALE, JSON.parse(readFileSync(process.env.ROYALE, 'utf8')));

const [, , what, ...args] = process.argv;
if (what === 'run') {
  const from = +args[0], file = args[2];
  writeFileSync(file, '');
  for (let k = from; k < from + +args[1]; k++) {
    const rng = new RNG(k * 7919 + 5);
    const deal = Array.from({ length: 50 }, (_, i) => ({ c: i < 48 ? CHAR_IDS[i % 8] : rng.pick(CHAR_IDS), clumsy: i < 16 }));
    for (let i = 49; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [deal[i], deal[j]] = [deal[j], deal[i]]; }
    const m = new Match({ id: `x${k}`, mode: 'solo', seed: 9000 + k, players: deal.map((d, i) => ({ id: i + 1, name: `p${i}`, human: false, charId: d.c, loadout: CHARACTERS[d.c].abilities.map((l) => rng.pick(l).id) })) });
    const all = [...m.players], gone = new Map();
    all.forEach((p, i) => { p.deal = deal[i]; if (deal[i].clumsy) { p.brain.skill = 0.2; p.brain.reaction = 0.6; p.brain.wobble = 2.2; } });
    m.start();
    while (!m.over && m.time < 1200) {
      m.tick();
      const now = all.filter((p) => p.life === LIFE.DEAD && !gone.has(p)), left = all.length - gone.size - now.length;
      for (const p of now) gone.set(p, [left + (now.length + 1) / 2, m.time]);
    }
    appendFileSync(file, all.map((p) => { const [place, t] = gone.get(p) ?? [1, m.time]; return JSON.stringify([k, p.charId, +p.deal.clumsy, place, Math.round(t), p.kills || 0, Math.round(p.damage || 0), p.loadout, p.level]); }).join('\n') + '\n');
  }
} else if (what === 'tune') {
  const rows = args.slice(1).flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)));
  const kills = (l) => (l.reduce((s, r) => s + r[5], 0) + 1) / l.length, wins = (l) => (l.filter((r) => r[3] === 1).length + 4) / l.length;
  const cut = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, v)) * 100) / 100;
  const step = (l, base) => Math.max(0.8, Math.min(1.25, (kills(base) / kills(l)) ** 0.2 * (wins(base) / wins(l)) ** 0.1));
  for (const c of CHAR_IDS) {
    const own = rows.filter((r) => r[1] === c);
    ROYALE.characters[c] = cut((ROYALE.characters[c] ?? 1) * step(own, rows), 0.6, 1.7);
    for (const slot of CHARACTERS[c].abilities) for (const a of slot) ROYALE.abilities[a.id] = cut((ROYALE.abilities[a.id] ?? 1) * step(own.filter((r) => r[7].includes(a.id)), own) ** 1.2, 0.65, 1.5);
  }
  writeFileSync(args[0], JSON.stringify(ROYALE));
} else {
  const rows = args.flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)));
  const group = (list, key) => { const g = {}; for (const r of list) for (const k of [key(r)].flat()) (g[k] ||= []).push(r); return g; };
  const avg = (l, f) => l.reduce((s, r) => s + f(r), 0) / l.length;
  const line = (name, l) => {
    const n = l.length, w = avg(l, (r) => +(r[3] === 1)), p = avg(l, (r) => r[3]), sd = Math.sqrt(avg(l, (r) => (r[3] - p) ** 2) / n);
    return { p, s: `${name.padEnd(26)} n ${String(n).padStart(4)}  place ${p.toFixed(1)} +-${(1.96 * sd).toFixed(1)}  wins ${(100 * w).toFixed(1).padStart(4)}% +-${(196 * Math.sqrt((w * (1 - w)) / n)).toFixed(1)}  top 10 ${(100 * avg(l, (r) => +(r[3] <= 10))).toFixed(0).padStart(2)}%  kills ${avg(l, (r) => r[5]).toFixed(2)}  damage/min ${(avg(l, (r) => r[6]) / avg(l, (r) => r[4]) * 60).toFixed(0)}  level ${avg(l, (r) => r[8]).toFixed(1)}` };
  };
  const table = (title, g) => { console.log('\n' + title); Object.entries(g).map(([k, l]) => line(k, l)).sort((a, b) => a.p - b.p).forEach((x) => console.log(x.s)); };
  console.log(new Set(rows.map((r) => r[0])).size, 'matches. Average: place 25.5, wins 2.0%');
  table('Normal bots', group(rows.filter((r) => !r[2]), (r) => r[1]));
  table('Aims badly', group(rows.filter((r) => r[2]), (r) => r[1]));
  if (process.env.ABILITIES) table('Abilities (normal bots)', group(rows.filter((r) => !r[2]), (r) => r[7]));
}
