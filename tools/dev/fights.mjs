// Whole battle royale matches of 50 bots: how fast do players die, are there camps left, how does each character do?
//   node tools/dev/fights.mjs <first seed> <matches>   prints one line of JSON; add up several with:  node tools/dev/fights.mjs sum <files...>
import { readFileSync } from 'node:fs';
import { CHAR_IDS, defaultLoadout } from '../../shared/data/index.js';
import { LIFE } from '../../shared/constants.js';
import { Match } from '../../server/game/match.js';

const MARKS = [30, 60, 120, 180, 240, 300, 360];
const empty = () => ({ n: 0, secs: 0, chars: Object.fromEntries(CHAR_IDS.map((c) => [c, { n: 0, place: 0, wins: 0, kills: 0, shots: 0, dealt: 0 }])), fights: [], marks: MARKS.map(() => ({ n: 0, near: [], camps: 0, level: 0, gold: 0 })) });

function play(out, seed) {
  const players = Array.from({ length: 50 }, (_, i) => { const charId = CHAR_IDS[(i + seed) % CHAR_IDS.length]; return { id: i + 1, name: `p${i}`, human: false, charId, loadout: defaultLoadout(charId) }; });
  const m = new Match({ id: `f${seed}`, mode: 'solo', seed: 4000 + seed, players });
  m.start();
  const all = [...m.players], place = new Map(), hurt = new Map(all.map((p) => [p, { hp: p.hp, from: -1, last: -99 }]));
  while (!m.over && m.time < 1200) {
    m.tick();
    for (const p of all) { // a fight starts with the first damage by a player after 5 quiet seconds
      const h = hurt.get(p);
      if (place.has(p)) continue;
      if (p.lastHitBy?.isPlayer && p.lastHitT > h.last) { if (p.lastHitT - h.last > 5) h.from = p.lastHitT; h.last = p.lastHitT; }
      if (p.life === LIFE.DEAD && h.last > 0 && m.time - h.last < 1) out.fights.push(+(m.time - h.from).toFixed(1));
    }
    const gone = all.filter((p) => p.life === LIFE.DEAD && !place.has(p)), left = all.length - place.size - gone.length;
    for (const p of gone) place.set(p, left + (gone.length + 1) / 2);
    const k = MARKS.findIndex((t) => Math.abs(m.time - t) < 0.026);
    if (k >= 0 && !out.marks[k][seed]) {
      const live = all.filter((p) => !place.has(p)), camps = m.camps.filter((c) => c.alive > 0 && !c.off), o = out.marks[k];
      o[seed] = 1; o.n++; o.camps += camps.length;
      for (const p of live) o.near.push(Math.round(Math.min(999, ...camps.map((c) => Math.hypot(c.x - p.x, c.z - p.z)))));
      o.level += live.reduce((s, p) => s + p.level, 0) / live.length;
    }
  }
  for (const p of all) { const c = out.chars[p.charId]; c.n++; c.place += place.get(p) ?? 1; c.wins += place.has(p) ? 0 : 1; c.kills += p.kills || 0; }
  out.n++; out.secs += m.time;
}
const mid = (a, q = 0.5) => [...a].sort((x, y) => x - y)[Math.floor(a.length * q)];
if (process.argv[2] === 'sum') {
  const out = empty();
  for (const f of process.argv.slice(3)) {
    let r; try { r = JSON.parse(readFileSync(f, 'utf8').trim().split('\n').at(-1)); } catch { continue; }
    out.n += r.n; out.secs += r.secs; out.fights.push(...r.fights);
    for (const c of CHAR_IDS) for (const k in out.chars[c]) out.chars[c][k] += r.chars[c][k];
    r.marks.forEach((x, i) => { const o = out.marks[i]; o.n += x.n; o.camps += x.camps; o.level += x.level; o.near.push(...x.near); });
  }
  console.log(`${out.n} matches, ${(out.secs / out.n / 60).toFixed(1)} min each. First hit to death: quarter under ${mid(out.fights, 0.25)} s, half under ${mid(out.fights)} s, quarter over ${mid(out.fights, 0.75)} s`);
  out.marks.forEach((o, i) => o.n && console.log(`${MARKS[i]} s`.padStart(6), 'camps', (o.camps / o.n).toFixed(0).padStart(3), ' nearest', String(mid(o.near)).padStart(3), 'm  level', (o.level / o.n).toFixed(1)));
  for (const [c, r] of Object.entries(out.chars).sort((a, b) => a[1].place / a[1].n - b[1].place / b[1].n)) console.log(c.padEnd(12), 'place', (r.place / r.n).toFixed(1), ' wins', String(r.wins).padStart(2), ' kills', (r.kills / r.n).toFixed(2));
} else {
  const out = empty(), from = +process.argv[2];
  for (let k = from; k < from + +process.argv[3]; k++) play(out, k);
  console.log(JSON.stringify(out));
}
