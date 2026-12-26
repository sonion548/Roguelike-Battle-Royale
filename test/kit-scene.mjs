// A small stage for tests of single kits: me at x = -8 on the flat arena, the others where the test wants them.
import assert from 'node:assert/strict';
import { arena, aim, BTN, DT, LIFE, put, run } from './arena.mjs';
import { ABILITIES, defaultLoadout } from '../shared/data/index.js';
import { charOf } from '../server/game/lab.js';
import { takeUpgrade } from '../server/game/offers.js';
import { recompute } from '../server/game/stats.js';

export const BUTTON = [BTN.PRIMARY, BTN.SECONDARY, BTN.UTILITY, BTN.SPECIAL];
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// keys: 'ability:tier:option' or just an ability to equip. spots: [x, z, character] from me. o: arena options, plus
//   back (the others look away from me), hp (they never fall), mastery
export function scene(keys, spots, o = {}) {
  const char = charOf(keys[0].split(':')[0]);
  const loadout = defaultLoadout(char);
  for (const k of keys) loadout[ABILITIES[k.split(':')[0]].slot] = k.split(':')[0];
  // one more player far away, so that the match goes on when everybody else has fallen
  const m = arena([char, ...spots.map((s) => s[2] || 'maren'), 'maren'], { loadouts: [loadout], ...o });
  const [me, ...foes] = m.players;
  put(m, foes.pop(), 45, 45);
  if (o.mastery) me.mastery = true;
  recompute(me);
  for (const k of keys) if (k.includes(':')) assert.ok(takeUpgrade(m, me, ABILITIES[k.split(':')[0]].slot, +k.split(':')[1], +k.split(':')[2]), k);
  me.charges = me.specs.map((s) => s.charges);
  put(m, me, -8, 0);
  const got = new Map(foes.map((f) => [f, []]));
  const turn = (away, f = foes[0]) => (f.yaw = f.input.yaw = Math.atan2(me.x - f.x, me.z - f.z) + (away ? Math.PI : 0));
  foes.forEach((f, i) => {
    put(m, f, -8 + spots[i][0], spots[i][1]);
    turn(o.back, f);
    if (o.hp) f.hp = f.maxHp = o.hp;
  });
  m.rebuildHash();
  me.stats.crit = 0;
  const hitEvent = m.hitEvent.bind(m);
  m.hitEvent = (src, u, v, s, ...r) => {
    if (src && (src === me || src.owner === me) && got.has(u)) got.get(u).push({ v: v / me.dmg, dot: s === 'dot', t: m.time });
    hitEvent(src, u, v, s, ...r);
  };
  const press = (slot, at = foes[0], secs = DT) => {
    run(m, secs, () => aim(me, at, BUTTON[slot]));
    me.input.btn = 0;
  };
  const s = {
    m, me, foes, foe: foes[0], press, turn,
    wait: (secs, each) => run(m, secs, each),
    calm: (secs, each) => run(m, secs, (i) => (me.lastHurt = Math.max(me.lastHurt, m.time - 5)) && each && each(i)), // without the healing out of combat
    at: (x, z = 0) => ({ x: -8 + x, y: me.y, z }), // a point to aim at, from where I started
    hits: (f = foes[0], dot = false) => got.get(f).filter((h) => h.dot === dot),
    sum: (f = foes[0], dot) => got.get(f).reduce((a, h) => a + (dot === undefined || h.dot === dot ? h.v : 0), 0),
    clear: () => got.forEach((l) => (l.length = 0)),
    // presses the primary for some seconds
    fight: (secs, at = foes[0]) => press(0, at, secs),
  };
  return s;
}

const tests = [];
export const test = (name, fn) => tests.push([name, fn]);
export function runTests(title, only = process.argv[2]) {
  let bad = 0;
  let n = 0;
  for (const [name, fn] of tests) {
    if (only && !name.toLowerCase().includes(only.toLowerCase())) continue;
    n++;
    try {
      fn();
    } catch (e) {
      bad++;
      console.log(`FAILED ${name}\n   ${e.message.split('\n').slice(0, 6).join('\n   ')}\n   ${(e.stack.split('\n').find((l) => l.includes('/test/sim-')) || '').trim()}`);
    }
  }
  if (bad) {
    console.log(`${title}: ${bad} of ${n} failed`);
    process.exit(1);
  }
  console.log(`${title}: ${n} behaviours ok`);
}
export { LIFE, DT, put, aim, run, assert };
