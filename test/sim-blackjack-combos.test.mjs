// Do Blackjack's upgrades work together? His results are random, so sim-kits-combos (one run each, compared exactly) says
// little about him. This plays every pair with all four abilities over several seeds and compares averages:
//   no upgrade may make him weaker, no pair may be worth less than the better half of it alone, and no two upgrades may
//   set the same number.
// node test/sim-blackjack-combos.test.mjs [ability prefix] [seeds] -v   prints all values
import assert from 'node:assert/strict';
import { ABILITIES, CHARACTERS } from '../shared/data/index.js';
import { createLab, runScene } from '../server/game/lab.js';

const verbose = process.argv.includes('-v');
const [prefix = 'blackjack', seeds = '6'] = process.argv.slice(2).filter((a) => a[0] !== '-');
const N = +seeds;
const SECS = 14;

// What a fight was worth, in damage coefficients: health is worth what it takes to shoot it off, control a little.
function play(id, ups, scene, seed) {
  const lab = createLab({ char: 'blackjack', abilities: [id], upgrades: ups.map((k) => `${id}:${k}`) }, seed);
  const { m, me } = lab;
  const tick = m.tick.bind(m);
  m.tick = () => {
    // Hit or Stand: one more card below 15, and let go in between
    const s = me.luck.stand;
    if (s && (s.total > 14 || me.btnWas & 8)) me.input.btn &= ~8;
    tick();
  };
  const o = runScene(lab, scene, [0, 1, 2, 3], SECS);
  const hold = ['stun', 'root', 'chill', 'weak'].reduce((a, k) => a + (o.foeStatus[k] || 0), 0) / (scene === 'crowd' ? 4 : 1);
  return o.damage / o.dmgUnit + ((o.healed + o.barrier) / o.maxHp) * 10 + hold * 0.4;
}
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

const bad = [];
let pairs = 0;
for (const slot of CHARACTERS.blackjack.abilities) {
  for (const { id } of slot) {
    if (!id.startsWith(prefix)) continue;
    const cache = new Map();
    const worth = (ups, n = N) => {
      const key = `${ups.join()} ${n}`;
      if (!cache.has(key)) cache.set(key, mean(Array.from({ length: n }, (_, i) => play(id, ups, i % 2 ? 'crowd' : 'duel', 900 + i * 613))));
      return cache.get(key);
    };
    const all = Object.entries(ABILITIES[id].upgrades).flatMap(([t, l]) => l.map((u, o) => ({ key: `${t}:${o}`, t: +t, u })));
    for (const x of all) {
      let gain = worth([x.key]) / worth([]);
      if (gain < 1.04) gain = worth([x.key], N * 24) / worth([], N * 24);
      if (verbose) console.log(id, x.key, x.u.name.padEnd(20), gain.toFixed(2));
      if (gain < 1) bad.push(`${id} ${x.key} ${x.u.name}: ${gain.toFixed(2)} of the ability without it`);
      for (const y of all) {
        if (y.t < x.t || (y.t === x.t && (x.t === 4 || y.key <= x.key))) continue; // one Legendary per ability
        pairs++;
        const name = `${id} ${x.key} ${x.u.name} + ${y.key} ${y.u.name}`;
        const [a, b] = [x.u.mods.set || {}, y.u.mods.set || {}];
        for (const k in a) if (k in b && JSON.stringify(a[k]) !== JSON.stringify(b[k])) bad.push(`${name}: both set ${k}`);
        // look twice before calling it a loss: luck alone moves an average of a few seeds by a tenth
        let part = worth([x.key, y.key]) / Math.max(worth([x.key]), worth([y.key]));
        if (part < 0.93) part = worth([x.key, y.key], N * 24) / Math.max(worth([x.key], N * 24), worth([y.key], N * 24));
        if (part < 0.93) bad.push(`${name}: ${part.toFixed(2)} of the better one alone`);
      }
    }
  }
}
assert.equal(bad.length, 0, `upgrades that get in each other's way:\n${bad.join('\n')}`);
console.log(`sim-blackjack-combos: ${pairs} pairs, none cancels another`);
