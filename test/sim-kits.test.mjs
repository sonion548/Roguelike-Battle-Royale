// The ability vocabulary in the real simulation, shown with the Warden's and Cinder's kits: what an ability says it
// does, against one living enemy as well as against several. Combinations of upgrades: sim-kits-warden / -cinder.
//   node test/sim-kits.test.mjs [part of a test name]
import assert from 'node:assert/strict';
import { arena, aim, BTN, LIFE, put, run } from './arena.mjs';
import { ABILITIES, CHARACTERS, defaultLoadout } from '../shared/data/index.js';
import { applyStatus, hasStatus, hurt } from '../server/game/combat.js';
import { repeatCast } from '../server/game/abilities.js';
import { runScene, createLab, charOf } from '../server/game/lab.js';
import { takeUpgrade } from '../server/game/offers.js';

const BUTTON = [BTN.PRIMARY, BTN.SECONDARY, BTN.UTILITY, BTN.SPECIAL];
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// me at x = -8, the others at the given spots; `keys` = 'ability:tier:option' or just an ability to equip.
function scene(keys, spots, o = {}) {
  const char = charOf(keys[0].split(':')[0]);
  const loadout = defaultLoadout(char);
  for (const k of keys) loadout[ABILITIES[k.split(':')[0]].slot] = k.split(':')[0];
  const m = arena([char, ...spots.map((s) => s[2] || 'maren')], { loadouts: [loadout], ...o });
  const [me, ...foes] = m.players;
  for (const k of keys) if (k.includes(':')) assert.ok(takeUpgrade(m, me, ABILITIES[k.split(':')[0]].slot, +k.split(':')[1], +k.split(':')[2]), k);
  me.charges = me.specs.map((s) => s.charges);
  put(m, me, -8, 0);
  foes.forEach((f, i) => put(m, f, -8 + spots[i][0], spots[i][1]));
  m.rebuildHash();
  me.stats.crit = 0;
  const got = new Map(foes.map((f) => [f, []]));
  const hitEvent = m.hitEvent.bind(m);
  m.hitEvent = (src, u, v, s, ...r) => {
    if (src === me && got.has(u)) got.get(u).push({ v: v / me.dmg, dot: s === 'dot', t: m.time });
    hitEvent(src, u, v, s, ...r);
  };
  const press = (slot, at = foes[0], secs = 0.05) => {
    run(m, secs, () => aim(me, at, BUTTON[slot]));
    me.input.btn = 0;
  };
  return { m, me, foes, press, wait: (s, each) => run(m, s, each), hits: (f = foes[0], dot = false) => got.get(f).filter((h) => h.dot === dot), sum: (f = foes[0]) => got.get(f).reduce((a, h) => a + h.v, 0) };
}

test('a returning hammer hits twice and is home quickly, whether or not it hit', () => {
  for (const foe of [[8, 0], [20, 0], [8, 9]]) {
    const s = scene(['warden_throw'], [foe]);
    const start = s.m.time;
    s.press(1, { x: 14, y: s.me.y, z: 0 });
    let home = 0;
    s.wait(4, () => !home && s.m.time > start + 0.1 && !s.m.projectiles.length && (home = s.m.time - start));
    assert.ok(home > 0.2 && home < 2.2, `home after ${home}s`);
    assert.equal(s.hits().length, foe[1] ? 0 : 2, 'out and back');
  }
});

test('the Chain Hook brings its victim to your feet, even out of a dash', () => {
  for (const d of [5, 9]) {
    const s = scene(['warden_chainhook'], [[d, 0]]);
    if (d === 9) s.m.forceDash(s.foes[0], 0, 0, 12, 0.4, false);
    s.press(1);
    s.wait(0.6);
    assert.ok(dist(s.me, s.foes[0]) < 3.2, `${dist(s.me, s.foes[0]).toFixed(1)}m away`);
  }
});

test('Dragnet gathers everybody on one spot; Long Chain pulls you along if it misses', () => {
  const s = scene(['warden_chainhook:2:0'], [[7, 0], [6, 3], [6, -3]]);
  s.press(1);
  s.wait(0.6);
  for (const f of s.foes) assert.ok(dist(f, s.foes[0]) < 2.6, 'together');
  const l = scene(['warden_chainhook:1:1'], [[0, 20]]);
  l.press(1, { x: 10, y: l.me.y, z: 0 });
  l.wait(0.6);
  assert.ok(l.me.x + 8 > 8, `moved ${(l.me.x + 8).toFixed(1)}m`);
});

test('overlapping patches of one trail burn an enemy once per tick', () => {
  const s = scene(['cinder_fireball:3:0'], [[10, 0]]);
  s.press(1, { x: 8, y: s.me.y, z: 0 });
  s.wait(1);
  const n = s.m.zones.length;
  assert.ok(n >= 4, `${n} patches`);
  // stand between two patches, away from the direct hit
  const z = s.m.zones[1];
  const count = () => s.hits().length + s.hits(s.foes[0], true).length;
  const from = count();
  s.wait(1, () => {
    put(s.m, s.foes[0], z.x + 1.5, z.z);
    s.foes[0].st[0].t = 0; // no burning: only the ground counts
  });
  const ticks = count() - from;
  assert.ok(ticks >= 1 && ticks <= 3, `${ticks} ticks in a second`);
});

test('a volley of shards hits a lone enemy, but not more often than it says', () => {
  for (const [key, slot, cap] of [['cinder_bolt:4:0', 0, 2], ['cinder_fireball:2:0', 1, 2]]) {
    const s = scene([key], [[6, 0, 'warden']]);
    s.press(slot);
    s.wait(1.2, () => put(s.m, s.foes[0], -2, 0));
    const dmg = key.startsWith('cinder_bolt') ? 0.28 : 0.7;
    const n = s.hits().filter((h) => Math.abs(h.v - dmg) < 0.02).length;
    assert.ok(n >= 1 && n <= cap, `${key}: ${n} of its shards hit`);
  }
});

test('Seismic Hunt turns round for the only enemy there is', () => {
  const s = scene(['warden_quakefist:4:1'], [[6, 0]]);
  s.press(0);
  s.wait(1.5);
  assert.equal(s.hits().length, 2);
});

test('a follow-up needs a second press and is free', () => {
  const s = scene(['cinder_fireball:2:1'], [[10, 0]], { human: [true] });
  const thrown = () => s.me.rec.casts || 0;
  const before = thrown();
  s.press(1, s.foes[0], 1); // held for a second
  assert.equal(thrown() - before, 1, 'holding throws one');
  s.wait(0.2);
  s.press(1);
  assert.equal(thrown() - before, 2, 'a new press throws the second');
  s.wait(0.5);
  s.press(1);
  assert.equal(thrown() - before, 2, 'and that was it');
});

test('Bastion throws back what it took, when pressed again', () => {
  const blow = (taken) => {
    const s = scene(['warden_bastion'], [[3, 0, 'warden']]);
    s.press(2, { x: -20, y: 0, z: 0 });
    s.wait(0.6);
    if (taken) hurt(s.m, s.foes[0], s.me, s.me.maxHp * 0.6, { slot: 0, crit: false, dot: false, depth: 0, deploy: false, raw: false });
    put(s.m, s.foes[0], s.me.x + 2, s.me.z);
    s.wait(0.05);
    s.press(2);
    s.wait(0.05);
    assert.equal(s.me.auras.length, 0, 'over');
    return s.sum();
  };
  const [idle, full] = [blow(false), blow(true)];
  assert.ok(Math.abs(idle - 0.6) < 0.1 && Math.abs(full - 1.8) < 0.2, `${idle} and ${full}`);
});

test('shields stop projectiles and Absolute Defence sends them back', () => {
  const shoot = (keys) => {
    const s = scene(keys, [[12, 0, 'cinder']]);
    const [f] = s.foes;
    s.press(2, { x: -30, y: 0, z: 0 });
    const hurtBy = () => s.me.rec.damageTaken || 0;
    s.wait(0.3);
    aim(f, s.me, BTN.PRIMARY);
    s.wait(0.1);
    f.input.btn = 0;
    s.wait(0.9);
    return { lost: hurtBy(), back: s.hits().length };
  };
  assert.ok(shoot(['warden_bastion']).lost > 1, 'a bolt normally hurts');
  const a = shoot(['warden_bastion:4:0']);
  assert.ok(a.lost <= 0 && a.back >= 1, `lost ${a.lost}, returned ${a.back}`);
  assert.ok(shoot(['warden_bastion:4:2']).lost <= 0, 'Safe Harbour');
});

test('The Unburnt survives a killing blow once', () => {
  const s = scene(['cinder_pyreheart:4:1'], [[20, 0]]);
  s.press(3);
  const kill = () => hurt(s.m, s.foes[0], s.me, 9999, { slot: 0, crit: false, dot: false, depth: 0, deploy: false, raw: false });
  kill();
  s.wait(0.05);
  assert.ok(s.me.life === LIFE.ALIVE && s.me.hp > 1 && s.me.auras.length === 0, 'alive, the fire is out');
  s.wait(1);
  kill();
  s.wait(0.1);
  assert.notEqual(s.me.life, LIFE.ALIVE, 'only once');
});

test('Heavy Shackle keeps an enemy from dashing, leaping and blinking', () => {
  const s = scene(['warden_chainhook:1:2'], [[6, 0, 'cinder']]);
  const [f] = s.foes;
  s.press(1);
  s.wait(0.6);
  const x = f.x;
  aim(f, { x: 30, y: 0, z: 0 }, BTN.UTILITY);
  s.wait(0.2);
  assert.ok(Math.abs(f.x - x) < 2 && f.charges[2] >= 1, 'the step is refused, not spent');
});

test('Concussive Barge: a wall makes it a long stun', () => {
  const stun = (x, z = 0) => {
    const s = scene(['warden_charge:1:1'], [[3, 0]]);
    let held = 0;
    put(s.m, s.me, x, z);
    put(s.m, s.foes[0], x + 3, z);
    s.me.input.mx = 1;
    s.press(2, { x: 60, y: 0, z: 0 });
    s.wait(2, () => (held += hasStatus(s.foes[0], 'stun') ? 0.05 : 0));
    return held;
  };
  const open = stun(-8);
  let wall = 0;
  const w = scene(['warden_charge'], [[3, 0]]).m.world;
  for (let z = -20; z <= 20; z += 2) {
    const d = w.raycast(0, 1.5 + w.groundAt(0, z, 1e3), z, 1, 0, 0, 60, true); // the nearest wall to the right
    if (d > 9) wall = Math.max(wall, stun(d - 6, z));
  }
  assert.ok(open > 0.1 && open < 0.6, `in the open ${open}`);
  assert.ok(wall > 0.9, `against a wall ${wall}`);
});

test('cracks from different cards add up, and shatter at five', () => {
  const s = scene(['warden_hammer:2:1', 'warden_titanfall:2:1'], [[3, 0, 'warden']]);
  s.press(3);
  s.wait(1);
  put(s.m, s.me, s.foes[0].x - 2, s.foes[0].z);
  const before = s.hits().length;
  s.press(0); // 3 from the landing, 1 + 1 from the swing
  assert.equal(s.hits().length - before, 2, 'the swing and the shatter');
});

test('Sworn Shield takes over part of what allies suffer', () => {
  const s = scene(['warden_bastion:2:0'], [[5, 0, 'warden'], [15, 0]], { teams: [0, 0, 1] });
  const [ally, foe] = s.foes;
  s.press(2, { x: -30, y: 0, z: 0 });
  s.wait(0.2);
  const had = ally.hp;
  const mine = s.me.hp + s.me.barrier;
  hurt(s.m, foe, ally, 50, { slot: 0, crit: false, dot: false, depth: 0, deploy: false, raw: false });
  assert.ok(Math.abs(had - ally.hp - 30) < 1, `ally lost ${had - ally.hp}`);
  assert.ok(mine - s.me.hp - s.me.barrier > 10, 'I took the rest');
});

test('the banner comes when called, once', () => {
  const s = scene(['warden_oathbanner'], [[30, 0]]);
  s.press(3);
  s.wait(1);
  put(s.m, s.me, 10, 10);
  s.press(3);
  const at = () => dist(s.m.deploys[0], s.me);
  assert.ok(at() < 3, `banner ${at()}m away`);
  put(s.m, s.me, -10, -10);
  s.wait(0.6);
  s.press(3);
  assert.ok(at() > 10, 'stays the second time');
});

test('Two Steps goes back to where it began', () => {
  const s = scene(['cinder_flamestep:2:0'], [[30, 0]]);
  s.me.input.mz = 1;
  const { x, z } = s.me;
  s.press(2);
  assert.ok(Math.hypot(s.me.x - x, s.me.z - z) > 7, 'the way it was moving');
  s.me.input.mz = 0;
  s.wait(0.5);
  s.press(2);
  assert.ok(Math.hypot(s.me.x - x, s.me.z - z) < 2.5, 'back');
});

test('echoes (Echo Bell) of a leap, a buff and a banner leave the original alone', () => {
  const s = scene(['warden_titanfall'], [[8, 0]]);
  s.press(3);
  s.wait(0.2);
  const d = s.me.dash;
  repeatCast(s.m, s.me, 3, 0.4, 0);
  s.wait(0.05);
  assert.ok(d && s.me.dash === d, 'still in the same leap');
  const b = scene(['cinder_pyreheart'], [[3, 0]]);
  b.press(3);
  repeatCast(b.m, b.me, 3, 0.4, 0);
  b.wait(0.1);
  assert.equal(b.me.auras.length, 2, 'both fires burn');
  const o = scene(['warden_oathbanner'], [[30, 0]]);
  o.press(3);
  const first = o.m.deploys[0];
  repeatCast(o.m, o.me, 3, 0.4, 0);
  o.wait(0.1);
  assert.ok(!first.dead && o.m.deploys.length === 2, 'both banners stand');
});

test('burning by two abilities at once still counts for Kindling', () => {
  const v = (lit) => {
    const s = scene(['cinder_bolt:1:1', 'cinder_bolt:2:2'], [[6, 0, 'warden']]);
    if (lit) {
      s.press(3);
      s.wait(2.5);
    }
    s.wait(0.1);
    const n = s.hits().length;
    s.press(0);
    s.wait(0.2);
    return s.hits()[n].v;
  };
  assert.ok(v(true) > v(false) * 1.3, `${v(true)} against ${v(false)}`);
});

test('every upgrade is worth something with a single enemy around', () => {
  // In a crowd or in a team they may be worth more, but in a 1v1 none may be dead weight. What this bench cannot see:
  const UNSEEN = {
    'warden_hammer:1:0': 'reach', 'warden_hammer:4:2': 'finishes the wounded',
    'warden_chainhook:1:1': 'reach', 'cinder_flamelash:1:0': 'reach', 'cinder_bolt:2:0': 'homing', 'cinder_fireball:1:0': 'speed',
    'cinder_fireball:3:1': 'width, and pulls instead of pushing', 'cinder_firestorm:1:0': 'pulls towards the middle',
  };
  const dead = [];
  for (const c of ['warden', 'cinder']) {
    for (const a of CHARACTERS[c].abilities.flat()) {
      const go = (upgrades, scene2) => runScene(createLab({ char: c, abilities: [a.id], upgrades }), scene2, a.slot, 12);
      const base = {};
      for (const t in a.upgrades) {
        a.upgrades[t].forEach((u, i) => {
          const key = `${a.id}:${t}:${i}`;
          if (key in UNSEEN) return;
          const ok = ['duel', 'lone'].some((sc) => {
            const b = (base[sc] ||= go([], sc));
            const r = go([key], sc);
            const st = (o, k) => o.selfStatus[k] || 0;
            return r.damage > b.damage + 2 || r.healed > b.healed + 2 || r.barrier > b.barrier + 2 || r.taken < b.taken - 2 || r.moved > b.moved + 4 || r.shoved > b.shoved + 2 || r.casts > b.casts || r.zones > b.zones || r.deploys > b.deploys
              || ['stun', 'root', 'chill', 'weak', 'vuln'].some((k) => (r.foeStatus[k] || 0) > (b.foeStatus[k] || 0) + 0.1) || ['haste', 'swift', 'power', 'armor', 'stealth', 'invuln'].some((k) => st(r, k) > st(b, k) + 0.1);
          });
          if (!ok) dead.push(`${key} ${u.name}`);
        });
      }
    }
  }
  assert.equal(dead.length, 0, `nothing against one enemy: ${dead.join(', ')}`);
});

const only = process.argv[2];
let failed = 0;
for (const [name, fn] of tests) {
  if (only && !name.includes(only)) continue;
  try {
    fn();
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 3).join('\n     ')}`);
  }
}
if (failed) process.exit(1);
console.log(`sim-kits: ${tests.length} behaviours ok`);
