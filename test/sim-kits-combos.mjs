// Do the upgrades of an ability work together? Checks every tier combination of every ability of one character:
//   1. No two upgrades fight over the same parameter, and none loses its parameters when another changes the kind.
//   2. Every pair is at least as strong as the better half of it alone: damage, healing, barrier, control.
//   3. In all 81 full sets each upgrade still does something: taking it out changes the outcome.
// Used by sim-kits-warden and sim-kits-cinder; for a kit in the making: node test/sim-kits-combos.mjs <char> [ability prefix]
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { ABILITIES, CHARACTERS } from '../shared/data/index.js';
import { COMMON, KINDS } from '../server/game/abilities.js';
import { createLab, runScene } from '../server/game/lab.js';

const WORTH = ['lone', 'crowd', 'lone', 'crowd']; // scenes for check 2, two of them with a second seed
const HOLDS = ['stun', 'root', 'chill', 'vuln', 'weak'];
// Pairs that read as a loss here but are not one, with the reason.
const FINE = {
  'kestrel_volley 1:1 3:0': 'a narrow fan comes back past fewer of the test dummies',
  'cinder_flamestep 2:2 3:2': 'the longer step lands behind the test dummies, not among them',
  'rivet_bouncer 1:0 2:0': 'it goes off at the first test dummy, not among them, so its nails reach fewer',
  'beastcaller_ride 1:0 1:2': 'the hare carries him 7 m further, and whoever follows him leaves the quills sooner (24 seeds: 25.7 against 31.4 damage)',
};
// Sets in which an upgrade shows nothing on this stage, with the reason and the test that shows it instead.
const UNSEEN = [
  [/^rivet_turret 1:0 2:. 3:1 4:[02]: 1:0/, 'a walking turret is always close here, no dummy stands beyond 24 m: see Taller Tripod in sim-rivet'],
  [/^rivet_turret 1:0 2:1 3:2 4:1: 1:0/, 'the same: only distance would show it'],
  [/^kestrel_arrowfall 1:1 2:1 3:2 4:1: 2:1/, 'the rain walks with the archer here and no dummy comes within 2.4 m; with every other set it shows'],
];
// Pairs of one tier of which the first shows nothing on this stage next to the second.
const ALIKE = {
  'kestrel_headwind 3:1 3:2': 'it widens the ring from 8 to 12 m, and no dummy stands between',
  'nyx_thread 1:0 1:1': 'the dummies are always followed: see Cut the Line in sim-nyx',
  'rivet_turret 1:0 1:1': 'only distance shows it: see Taller Tripod in sim-rivet',
  'rivet_turret 1:0 1:2': 'the same',
};
const ANY = [['duel', 7], ['finish', 7], ['far', 7], ['crowd', 7], ['lone', 7], ['duel', 8], ['tease', 7], ['flee', 7], ['skirmish', 7], ['siege', 7], ['brawl', 7]]; // scenes and seeds for check 3, until one shows a difference

// Two settings of one path are fine if they agree, or if one of the two upgrades says what they do together (`with`).
function clashes(ability, a, b) {
  const out = [];
  const knows = (x, y) => (x.mods.with && x.mods.with[y.id]) || null;
  if (knows(a, b) || knows(b, a)) return out;
  for (const k in a.mods.set || {}) {
    if (k === 'kind') continue;
    const other = (b.mods.set || {})[k];
    if (other !== undefined && JSON.stringify(other) !== JSON.stringify(a.mods.set[k])) out.push(`both set ${k}`);
  }
  for (const [x, y] of [[a, b], [b, a]]) {
    const kind = y.mods.set && y.mods.set.kind;
    if (kind) {
      for (const part of ['set', 'add', 'mul']) {
        for (const path in x.mods[part] || {}) {
          const k = path.split('.')[0];
          if (k !== 'cd' && k !== 'charges' && k !== 'kind' && !(k in COMMON) && !(k in KINDS[kind].def)) out.push(`'${k}' of ${x.name} is lost when ${y.name} makes it a ${kind}`);
        }
      }
    }
    // a parameter one of them sets outright must not swallow what the other adds or multiplies
    for (const k in y.mods.set || {}) if (y.mods.set[k] === 0 && ((x.mods.add || {})[k] || (x.mods.mul || {})[k]) ) out.push(`${y.name} sets ${k} to 0, ${x.name} changes it`);
  }
  return out;
}

// The simulation repeats exactly, so an upgrade that does nothing leaves every number as it was.
function same(a, b) {
  for (const k in a) if (typeof a[k] === 'number' && Math.abs(a[k] - b[k]) > 0.4) return false;
  for (const g of ['foeStatus', 'selfStatus']) for (const k in { ...a[g], ...b[g] }) if (Math.abs((a[g][k] || 0) - (b[g][k] || 0)) > 0.14) return false;
  return true;
}
// What a run was worth, by kind of worth.
function worth(res) {
  const w = { healing: 0, barrier: 0, control: 0 };
  for (const [s, o] of res) {
    w[`damage ${s}`] = (w[`damage ${s}`] || 0) + o.damage / o.dmgUnit;
    w.healing += o.healed;
    w.barrier += o.barrier;
    for (const h of HOLDS) w.control += o.foeStatus[h] || 0;
  }
  return w;
}

// only: 'twins' = just pairs of one tier
export function checkCombos(char, prefix = '', log = null, only = '') {
  const bad = [];
  let sets = 0;
  let twins = 0;
  for (const slot of CHARACTERS[char].abilities) {
    for (const { id } of slot) {
      if (!id.startsWith(prefix)) continue;
      const a = ABILITIES[id];
      const cache = new Map();
      const scene = (keys, s, seed = 7) => {
        const k = `${keys.join()} ${s}${seed}`;
        if (!cache.has(k)) cache.set(k, runScene(createLab({ char, abilities: [id], upgrades: keys.map((q) => `${id}:${q}`) }, seed), s, a.slot, s === 'duel' ? 17 : 11));
        return cache.get(k);
      };
      const run = (keys) => WORTH.map((s, i) => [s, scene(keys, s, i < 2 ? 7 : 8)]);
      const all = [];
      for (const t in a.upgrades) a.upgrades[t].forEach((u, o) => all.push({ key: `${t}:${o}`, t: +t, u }));
      const base = worth(run([]));
      for (const x of all) {
        for (const y of all) {
          if (y.t < x.t || (y.t === x.t && (x.t === 4 || y.key <= x.key))) continue; // one Legendary per ability
          if (y.t === x.t) twins++;
          else if (only === 'twins') continue;
          const name = `${id} ${x.key} ${x.u.name} + ${y.key} ${y.u.name}`;
          for (const c of clashes(a, x.u, y.u)) bad.push(`${name}: ${c}`);
          const both = worth(run([x.key, y.key]));
          if (y.t === x.t && !(`${id} ${x.key} ${y.key}` in ALIKE)) {
            for (const [one, u] of [[y.key, x], [x.key, y]]) {
              if (!ANY.some(([s, seed]) => !same(scene([one], s, seed), scene([x.key, y.key], s, seed)))) bad.push(`${name}: ${u.u.name} does nothing next to the other`);
            }
          }
          if (`${id} ${x.key} ${y.key}` in FINE) continue;
          const one = worth(run([x.key]));
          const two = worth(run([y.key]));
          for (const k in both) {
            // The second upgrade may cost what it costs alone, but not more.
            const best = Math.max(one[k] * Math.min(1, two[k] / (base[k] || 1e-9)), two[k] * Math.min(1, one[k] / (base[k] || 1e-9)), Math.min(one[k], two[k]));
            const slack = k.startsWith('damage') ? 1.5 : k === 'control' ? 1 : 12;
            // Control may give way to damage: a stun that comes too soon after another deals damage instead.
            if (k === 'control' && both['damage lone'] > Math.max(one['damage lone'], two['damage lone'])) continue;
            if (both[k] < best * 0.88 - slack) bad.push(`${name}: ${k} ${both[k].toFixed(1)}, alone ${one[k].toFixed(1)} and ${two[k].toFixed(1)}, without both ${base[k].toFixed(1)}`);
          }
        }
      }
      const opt = only ? [] : [0, 1, 2];
      for (const i of opt) for (const j of opt) for (const k of opt) for (const l of opt) {
        const set = [`1:${i}`, `2:${j}`, `3:${k}`, `4:${l}`];
        sets++;
        for (const out of set) {
          const less = set.filter((q) => q !== out);
          if (UNSEEN.some(([r]) => r.test(`${id} ${set.join(' ')}: ${out}`))) continue;
          if (!ANY.some(([s, seed]) => !same(scene(less, s, seed), scene(set, s, seed)))) bad.push(`${id} ${set.join(' ')}: ${out} ${a.upgrades[out[0]][out[2]].name} does nothing in this set`);
        }
      }
      if (log) log(`${id} done, ${bad.length} findings so far`);
    }
  }
  return { bad, sets, twins };
}

export function assertCombos(char, prefix) {
  const { bad, sets } = checkCombos(char, prefix);
  assert.equal(bad.length, 0, `upgrades that cancel each other:\n${bad.join('\n')}`);
  console.log(`sim-kits ${char}: ${sets} full sets of upgrades, none cancels another`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { bad } = checkCombos(process.argv[2], process.argv[3], console.error);
  console.log(bad.join('\n') || 'nothing cancels anything');
}
