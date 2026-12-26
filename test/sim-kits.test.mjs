// The ability vocabulary in the real simulation, shown with the Warden's and Cinder's kits: what an ability says it
// does, against one living enemy as well as against several. Combinations of upgrades: sim-kits-warden / -cinder.
//   node test/sim-kits.test.mjs [part of a test name]
import assert from 'node:assert/strict';
import { arena, aim, BTN, LIFE, put, run } from './arena.mjs';
import { ABILITIES, CHARACTERS, defaultLoadout } from '../shared/data/index.js';
import { applyStatus, hasStatus, hit, hurt } from '../server/game/combat.js';
import * as engine from '../server/game/abilities.js';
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

const { repeatCast } = engine;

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
    return s.hits().slice(n).find((h) => h.v > 0.75).v; // the bolt, not the fire on the ground
  };
  assert.ok(v(true) > v(false) * 1.3, `${v(true)} against ${v(false)}`);
});

test('every upgrade is worth something with a single enemy around', () => {
  // In a crowd or in a team they may be worth more, but in a 1v1 none may be dead weight. What this bench cannot see:
  const UNSEEN = {
    'warden_hammer:1:0': 'reach', 'warden_hammer:4:2': 'finishes the wounded',
    'warden_chainhook:1:1': 'reach', 'cinder_flamelash:1:0': 'reach', 'cinder_bolt:2:0': 'homing', 'cinder_fireball:1:0': 'speed',
    'cinder_fireball:3:1': 'width, and pulls instead of pushing', 'cinder_firestorm:1:0': 'pulls towards the middle',
    'cinder_flamestep:2:2': 'speeds up another ability',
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

// ---- faults the second critic found: each of these failed on the kits of round 2 ------------------------------------

test('no effect or kind uses a common name for something of its own', () => {
  assert.deepEqual(engine.vocabularyClashes?.(), []);
  assert.equal(engine.vocabularyClashes({ stride: { every: 4 } }, { zone: { def: { follow: false } } }).length, 2);
  const c = structuredClone({ ...CHARACTERS.cinder, abilities: CHARACTERS.cinder.abilities });
  c.abilities[3][0].upgrades[3][0].mods.set = { range: 0, follow: true };
  assert.ok(engine.validateCharacter(c).some((e) => e.includes('follow')), 'a zone that "follows" is taken for a second use');
});

// Steps of `secs` during which everybody but me moves as told: 'flee', 'chase' or stand still.
const drive = (s, secs, how, each) => s.wait(secs, (i) => {
  for (const f of s.foes) {
    const l = dist(f, s.me) || 1;
    const k = how === 'flee' ? 1 : how === 'chase' && l > 2 ? -1 : 0;
    const side = how === 'dodge' ? (Math.sin(s.m.time * 2.3 + f.id) > 0 ? 1 : -1) : 0;
    f.input.mx = (k * (f.x - s.me.x) - side * (f.z - s.me.z)) / l;
    f.input.mz = (k * (f.z - s.me.z) + side * (f.x - s.me.x)) / l;
  }
  if (each) each(i);
});

test('Living Mountain shakes the ground from the first landing on, every 4 m', () => {
  const s = scene(['warden_titanfall:4:2'], [[6, 0, 'warden']]);
  s.press(3);
  s.wait(1.2);
  const n = s.hits().length;
  let gone = 0;
  let last = { x: s.me.x, z: s.me.z };
  s.wait(4, (i) => {
    s.me.input.mx = Math.floor(i / 8) % 2 ? 1 : -1;
    gone += dist(s.me, last);
    last = { x: s.me.x, z: s.me.z };
  });
  const got = s.hits().length - n;
  assert.ok(Math.abs(got - gone / 4) <= 1.5, `${got} shocks on ${gone.toFixed(0)} m`);
});

test('Twin Suns bursts when the second ray strikes where the first one did', () => {
  for (const [z, burst] of [[0, 1], [9, 0]]) {
    const s = scene(['cinder_sunlance:3:2'], [[12, 0, 'warden']]);
    s.press(1);
    s.wait(1);
    put(s.m, s.foes[0], 4, z);
    s.press(1);
    s.wait(0.4);
    assert.equal(s.hits().filter((h) => Math.abs(h.v - 1.6) < 0.02).length, burst, `${z} m aside`);
  }
  // the three rays of a Prism are one strike: they do not count as each other's first
  for (const [z, burst] of [[0, 1], [9, 0]]) {
    const s = scene(['cinder_sunlance:2:0', 'cinder_sunlance:3:2'], [[12, 0, 'warden']]);
    s.press(1);
    s.wait(1);
    put(s.m, s.foes[0], 4, z);
    s.press(1);
    s.wait(0.4);
    assert.equal(s.hits().filter((h) => Math.abs(h.v - 1.6) < 0.02).length, burst, `Prism, ${z} m aside`);
  }
});

test('a free second beam gives no cooldown back', () => {
  const s = scene(['cinder_sunlance:3:2', 'cinder_sunlance:4:1'], [[12, 0, 'warden']]);
  s.press(1, s.foes[0], 2.9);
  s.wait(0.3);
  const cd = s.me.cds[1];
  s.press(1, s.foes[0], 0.35);
  s.wait(0.2);
  assert.ok(cd > 3 && s.me.cds[1] > cd - 1, `${cd.toFixed(1)}s before, ${s.me.cds[1].toFixed(1)}s after`);
});

test('Two in Hand works with Meteor: both land where they were aimed', () => {
  const s = scene(['cinder_fireball:2:1', 'cinder_fireball:4:0'], [[14, 0, 'warden']]);
  s.press(1);
  s.wait(0.5);
  s.press(1);
  s.wait(1.2);
  assert.ok(s.m.zones.length === 2 && s.m.zones.every((q) => dist(q, s.foes[0]) < 0.6), s.m.zones.map((q) => dist(q, s.foes[0]).toFixed(1)).join());
  assert.ok(s.hits().some((h) => Math.abs(h.v - 0.8) < 0.02), 'and the two flare up at once');
});

test('what follows a fireball follows a Meteor when it lands, not when its fire is out', () => {
  const s = scene(['cinder_fireball:1:1', 'cinder_fireball:4:0'], [[14, 0, 'warden']]);
  s.press(1);
  s.wait(1.2);
  assert.equal(s.m.zones.length, 2, 'the firestorm and the slag');
});

test('one press counts once per enemy, however many waves it sends', () => {
  const s = scene(['warden_quakefist:3:1', 'warden_quakefist:4:0'], [[5, 0, 'warden']]);
  s.foes[0].maxHp = s.foes[0].hp = 5000;
  s.press(0, s.foes[0], 0.95 * 12);
  s.wait(2);
  const bursts = s.hits().filter((h) => Math.abs(h.v - 1.3) < 0.02).length - s.me.rec.casts; // both deal 130%
  assert.ok(bursts >= 3 && bursts <= s.me.rec.casts / 3, `${bursts} shackles in ${s.me.rec.casts} punches`);
});

test('one cash-in per enemy and throw, one pillar per ray, one burst a second for a beam', () => {
  const b = scene(['cinder_fireball:3:2', 'cinder_fireball:4:1'], [[8, 0, 'warden']]);
  b.press(1);
  b.wait(1.2);
  assert.ok(b.hits().filter((h) => h.v > 1.2).length <= 1 && hasStatus(b.foes[0], 'burn'), `cashed ${b.hits().map((h) => h.v.toFixed(1)).join(' ')}`);
  const n = scene(['cinder_sunlance:2:0', 'cinder_sunlance:4:0'], [[12, 0, 'warden']]);
  n.press(1);
  n.wait(0.8);
  assert.equal(n.m.zones.length, 1, 'three rays, one pillar');
  const f = scene(['cinder_sunlance:3:0', 'cinder_sunlance:4:1'], [[10, 0, 'warden'], [12, 0, 'warden'], [14, 0, 'warden']]);
  const flares = [];
  const fx = f.m.fx.bind(f.m);
  f.m.fx = (id, ...r) => {
    if (id === 'fire_burst') flares.push(f.m.time);
    fx(id, ...r);
  };
  f.press(1, f.foes[0], 2.7);
  assert.ok(flares.length >= 2 && flares.length <= 3, `${flares.length} flares`);
});

test('Rallying Charge counts three enemies at most', () => {
  const s = scene(['warden_charge:3:0'], [[3, 0], [5, 0.6], [6, -0.6], [7, 0.5], [8, -0.4]]);
  s.press(2, { x: 6, y: s.me.y, z: 0 });
  s.wait(0.45);
  assert.equal(s.hits(s.foes[4]).length, 1);
  assert.ok(Math.abs(s.me.rec.barrier / s.me.maxHp - 0.21) < 0.01, `${s.me.rec.barrier / s.me.maxHp}`);
});

test('pushes and pulls move a standing enemy as far as the text says', () => {
  const push = (key, at, slot, secs, o = {}) => {
    const s = scene([key], [[at, 0.05]]);
    const f = s.foes[0];
    const x = f.x;
    const y = f.y;
    let up = 0;
    s.press(slot, o.aim ? { x: x + o.aim, y: y - 1, z: 0 } : { x, y, z: 0 });
    s.wait(secs, () => (up = Math.max(up, f.y - y)));
    return [Math.abs(f.x - x), up];
  };
  const near = (what, got, want, tol) => assert.ok(Math.abs(got - want) <= tol, `${what}: ${got.toFixed(1)} instead of ${want}`);
  for (const d of [2, 3, 4]) near('Point Blank', push('warden_quakefist:2:2', d, 0, 1)[0], 1, 0.3);
  for (const a of [0, -1.5]) {
    const [far, up] = push('cinder_fireball:1:2', 10, 1, 1.6, { aim: a });
    near('Concussive Blast', far, 0, 0.5);
    near('Concussive Blast, height', up, 2.2, 0.4);
  }
  near('Phoenix Dive', push('cinder_phoenix', 9, 2, 1.8, { aim: -2 })[0], 4, 0.8);
  for (const a of [-3, -5]) {
    const s = scene(['cinder_fireball:3:1'], [[14, 0.05]]);
    s.press(1, { x: 6 + a, y: s.me.y - 1, z: 0 });
    s.wait(1.6);
    near('Implosion', 6 - s.foes[0].x, 1.4, 0.7);
  }
  const d = scene(['cinder_firestorm:1:0'], [[19, 0, 'warden']]);
  const c = { x: 6, y: d.me.y, z: 0 };
  d.press(3, c);
  d.wait(0.9, () => aim(d.me, c));
  const x = d.foes[0].x;
  d.wait(3, () => aim(d.me, c));
  near('Rising Draught, the landing', 13 - 2 - 0 - (x - 6) - 5, 4, 1.2);
  const q = scene(['cinder_pyreheart:2:2'], [[5.5, 0, 'warden']]);
  q.press(3);
  q.wait(4);
  near('Moths, a second', (5.5 - dist(q.me, q.foes[0])) / 4, 0.8, 0.2);
});

test('stuns and roots last as long as the text says', () => {
  for (const [key, slot, at, secs] of [
    ['warden_titanfall', 3, 8, 0.7], ['warden_titanfall:3:1', 3, 8, 1.4], ['warden_charge:1:1', 2, 5, 0.3], ['warden_chainhook:2:2', 1, 8, 1.1], ['warden_throw:1:2', 1, 8, 0.9],
    ['warden_oathbanner:1:1', 3, 4, 0.5], ['warden_oathbanner:2:0', 3, 4, 0.6], ['cinder_sunlance:2:2', 1, 2, 0.5], ['cinder_sunlance:2:2', 1, 40, 1], ['cinder_phoenix:2:1', 2, 5, 1.1],
    ['cinder_phoenix:2:1', 2, 12, 0.4],
  ]) {
    const s = scene([key], [[at, 0.05, 'warden']]);
    let held = 0;
    s.press(slot);
    s.wait(4, () => (held += hasStatus(s.foes[0], 'stun') || hasStatus(s.foes[0], 'root') ? 0.05 : 0));
    assert.ok(Math.abs(held - secs) <= 0.11, `${key}: held ${held.toFixed(2)}s, the text says ${secs}s`);
  }
});

test('Safe Harbour rises where the step ends and never lets go of those inside', () => {
  const s = scene(['warden_bastion:4:2'], [[7, 1, 'maren'], [30, 0]], { teams: [0, 0, 1] });
  s.me.input.mx = 1;
  s.press(2, { x: 20, y: s.me.y, z: 0 });
  s.me.input.mx = 0;
  s.wait(0.5);
  assert.ok(dist(s.m.zones[0], s.me) < 2, `dome ${dist(s.m.zones[0], s.me).toFixed(1)} m away`);
  s.wait(5, () => assert.ok(hasStatus(s.me, 'armor') && hasStatus(s.foes[0], 'armor'), 'protected all the time'));
});

test('Smouldering Crater holds a runner for longer than bare ground', () => {
  const t = (key) => {
    const s = scene([key], [[8, 0, 'warden']]);
    s.press(3, { x: -2, y: s.me.y, z: 0 });
    s.wait(1);
    let out = 0;
    s.wait(5, () => {
      s.foes[0].input.mx = 1;
      out += s.foes[0].x + 2 < 6.6 ? 0.05 : 0;
    });
    return out;
  };
  assert.ok(t('warden_titanfall:1:0') > t('warden_titanfall') + 0.4, `${t('warden_titanfall:1:0').toFixed(2)}s against ${t('warden_titanfall').toFixed(2)}s`);
});

test('Called Out marks the enemy its owner hit last', () => {
  for (const k of [0, 1, 2]) {
    const s = scene(['warden_oathbanner:3:1'], [[2, 0, 'warden'], [2, 2.2, 'warden'], [4.5, -4, 'warden']]);
    s.press(3, { x: -7, y: s.me.y, z: 0 });
    s.wait(0.5);
    hit(s.m, engine.makeCtx(s.m, s.me, s.me.specs[0], 1, 0), s.foes[k], 0.1, 0, 0, 0);
    s.wait(1.3);
    assert.deepEqual(s.foes.map((f) => hasStatus(f, 'vuln')), [0, 1, 2].map((i) => i === k));
  }
});

test('Runaway turns fast enough to hit the same enemy again', () => {
  const s = scene(['warden_charge:4:1'], [[6, 0, 'warden']]);
  s.press(2);
  s.wait(1.6, () => aim(s.me, s.foes[0]));
  assert.ok(s.hits().length >= 2, `${s.hits().length} hits`);
});

test('Hungry Embers never leaves the enemy you aim at for a bystander', () => {
  let aimed = 0;
  for (let i = 0; i < 24; i++) {
    const d = 8 + (i % 6) * 3;
    const s = scene(['cinder_bolt:2:0'], [[d, 0, 'warden'], [d - 1 - (i % 3), (i % 2 ? 1 : -1) * (1.6 + (i % 4) * 0.5), 'warden']]);
    if (i % 3 === 0) applyStatus(s.m, s.foes[1], 'burn', 5, 0.2, s.me, 1);
    s.press(0);
    s.wait(0.8);
    aimed += s.hits().length;
  }
  assert.equal(aimed, 24, `${aimed} of 24`);
});

test('Slag has no gap in its grip', () => {
  const s = scene(['cinder_fireball:1:1'], [[10, 0, 'warden']]);
  s.press(1);
  s.wait(3, () => s.m.zones.length && s.m.zones[0].t > 0 && assert.ok(s.foes[0].heavyT >= s.m.time, `free ${s.m.zones[0].t.toFixed(2)}s after the impact`));
});

test('Drink the Fire builds a barrier from one enemy at full health', () => {
  const s = scene(['cinder_flamelash:2:2'], [[4, 0, 'warden']]);
  s.press(0, s.foes[0], 7);
  assert.ok(s.me.barrier > s.me.maxHp * 0.12, `${s.me.barrier.toFixed(1)}`);
});

test('Spark of Focus adds its damage once, to a hit, a storm or a breath', () => {
  for (const [other, slot, secs] of [['cinder_bolt', 0, 0.05], ['cinder_flamelash', 0, 1], ['cinder_firestorm', 3, 0.05], ['cinder_pyreheart', 3, 0.05]]) {
    const v = [0, 1].map((with_) => {
      const s = scene([with_ ? 'cinder_flamestep:3:1' : 'cinder_flamestep', other], [[16, 0, 'warden']]);
      s.press(2, { x: -30, y: s.me.y, z: 0 });
      s.wait(0.3);
      put(s.m, s.me, 3, 0);
      s.wait(3.5);
      const before = s.sum();
      s.press(slot, s.foes[0], secs);
      s.wait(3);
      return s.sum() - before;
    });
    assert.ok(Math.abs(v[1] - v[0] - 2) < 0.15, `${other}: ${v[0].toFixed(2)} and ${v[1].toFixed(2)}`);
  }
});

test('the last wave of War Drum trips, the others do not', () => {
  const s = scene(['warden_quakefist:4:2'], [[4, 0, 'warden']]);
  s.press(0);
  let at = 0;
  s.wait(1.2, () => !at && hasStatus(s.foes[0], 'stun') && (at = s.hits().length));
  assert.equal(at, 3, 'with the third wave');
});

// ---- faults the third critic found -------------------------------------------------------------------------------

test('one press pushes an enemy once and pulls it once', () => {
  const moved = (keys, slot, at, secs = 3) => {
    const s = scene(keys, [[at, 0.01]]);
    const f = s.foes[0];
    const from = { x: f.x, z: f.z };
    s.press(slot);
    s.wait(secs);
    return dist(f, from);
  };
  const rebound = moved(['warden_quakefist:2:1'], 0, 3);
  for (const more of [['warden_quakefist:4:0'], ['warden_quakefist:4:0', 'warden_quakefist:1:0'], ['warden_quakefist:4:2']]) {
    const d = moved(['warden_quakefist:2:1', ...more], 0, 3);
    assert.ok(d < rebound + 0.6 && d < 2, `Rebound with ${more}: ${d.toFixed(1)}m, alone ${rebound.toFixed(1)}m`);
  }
  for (const d of [8, 12, 16]) assert.ok(moved(['cinder_fireball:3:1', 'cinder_fireball:4:1'], 1, d) < 2.2, `Implosion with Barrage at ${d}m`);
  // but a new press pushes anew, and so does every step of Living Mountain
  const s = scene(['warden_quakefist:2:1'], [[8, 0]]);
  for (let i = 0; i < 2; i++) {
    const x = s.foes[0].x;
    s.press(0);
    s.wait(1.6);
    assert.ok(x - s.foes[0].x > 0.3, `press ${i + 1}`);
  }
});

test('Aftershock runs along the ground when aimed at somebody close, with every overhead blow', () => {
  for (const near of [1.8, 2.5]) {
    const s = scene(['warden_hammer:2:0'], [[near, 0, 'warden'], [12, 0, 'warden']]);
    s.press(0, s.foes[0], 1.6);
    s.wait(0.6);
    assert.equal(s.hits(s.foes[1]).length, 1, `aimed ${near}m ahead, the one at 12m`);
    assert.ok(s.m.log.some((e) => e.s === 'clank' && e.a === s.me.id), 'announced by a glint');
  }
});

test('Restless Iron flies three times, follows the aim and lands in the hand once', () => {
  const s = scene(['warden_throw:4:0', 'warden_throw:3:2', 'warden_throw:1:0'], [[8, 0, 'warden'], [0, 8, 'warden']]);
  s.press(1);
  const cd = s.me.cds[1];
  s.wait(0.3);
  s.wait(3, () => aim(s.me, s.foes[1]));
  assert.deepEqual(s.hits().map((h) => +h.v.toFixed(1)), [1.6, 1.6], 'the first flight');
  assert.deepEqual(s.hits(s.foes[1]).map((h) => +h.v.toFixed(1)), [0.8, 0.8, 0.8, 0.8], 'the other two');
  assert.ok(Math.abs(cd - 3.3 - s.me.cds[1] - 1.5) < 0.12, `Magnet Grip took ${(cd - 3.3 - s.me.cds[1]).toFixed(1)}s off`);
  const two = scene(['warden_throw:4:0', 'warden_throw:3:0'], [[8, 0, 'warden']]);
  two.press(1);
  let most = 0;
  two.wait(4, () => (most = Math.max(most, two.m.projectiles.length)));
  assert.equal(most, 2, 'a pair stays a pair');
  assert.equal(two.m.projectiles.length, 0);
});

test('Marching Orders carries the end of the brace to the enemy', () => {
  const blow = (key, at) => {
    const s = scene([key], [[at, 0, 'warden']]);
    s.press(2, { x: -20, y: s.me.y, z: 0 });
    s.wait(0.6);
    put(s.m, s.foes[0], s.me.x + at, 0);
    s.press(2);
    s.wait(0.5);
    return [s.sum(), dist(s.me, s.foes[0])];
  };
  for (const at of [3, 8, 11]) assert.ok(blow('warden_bastion:1:0', at)[0] >= 0.59, `reaches ${at}m`);
  assert.equal(blow('warden_bastion', 8)[0], 0, 'without it 8m is too far');
  const s = scene(['warden_bastion:1:0', 'warden_bastion:3:1'], [[30, 0]]);
  s.press(2, { x: -20, y: s.me.y, z: 0 });
  s.wait(5.7);
  assert.ok(hasStatus(s.me, 'haste') && s.me.auras.length === 1, 'as long as Living Stone lasts');
});

test('Cash In burns up at most 180%, and does not go to waste with Combustion', () => {
  const sum = (keys) => {
    const s = scene(['cinder_bolt', ...keys], [[10, 0, 'warden']]);
    s.press(1);
    s.wait(5);
    return s.sum();
  };
  const plain = scene(['cinder_bolt:3:0', 'cinder_fireball'], [[10, 0, 'warden']]);
  plain.press(1);
  plain.wait(1);
  assert.ok(plain.hits().some((h) => Math.abs(h.v - 1.8) < 0.03), plain.hits().map((h) => h.v.toFixed(2)).join(' '));
  const more = sum(['cinder_bolt:3:0', 'cinder_fireball:3:2']) - sum(['cinder_fireball:3:2']);
  assert.ok(Math.abs(more - 0.6) < 0.05, `with Combustion ${more.toFixed(2)}`);
});

test("Dragon's Hiccup finds a dodging enemy", () => {
  let hits = 0;
  for (const d of [5, 8]) {
    const s = scene(['cinder_flamelash:4:2'], [[d, 0, 'warden']]);
    s.foes[0].maxHp = s.foes[0].hp = 1e6;
    for (let i = 0; i < 200; i++) {
      drive(s, 0.05, 'dodge');
      aim(s.me, s.foes[0], BTN.PRIMARY);
    }
    hits += s.hits().filter((h) => Math.abs(h.v - 1.9) < 0.03).length;
  }
  assert.ok(hits >= 9, `${hits} of 12`);
});

test('Concussive Blast leaves enemies inside your own later upgrades', () => {
  for (const late of ['cinder_fireball:4:0', 'cinder_fireball:3:0']) {
    const [a, b] = [[late], ['cinder_fireball:1:2', late]].map((keys) => {
      const s = scene(keys, [[10, 0, 'warden']]);
      s.foes[0].maxHp = s.foes[0].hp = 1e6;
      s.press(1);
      s.wait(6);
      return s.sum();
    });
    assert.ok(b > a - 0.35, `${late}: ${a.toFixed(1)} alone, ${b.toFixed(1)} with it`);
  }
});

test('Rising Draught holds a runner twice as long', () => {
  const inside = (key) => {
    const s = scene([key], [[21, 0, 'warden']]);
    let t = 0;
    s.press(3, { x: 8, y: s.me.y, z: 0 });
    s.wait(4, () => {
      const z = s.m.zones[0];
      aim(s.me, { x: 8, y: s.me.y, z: 0 });
      if (!z || !z.active) return;
      s.foes[0].input.mx = 1;
      t += Math.abs(s.foes[0].x - z.x) < 7.3 ? 0.05 : 0;
    });
    return t;
  };
  const [with_, without] = [inside('cinder_firestorm:1:0'), inside('cinder_firestorm')];
  assert.ok(with_ > without * 2, `${with_.toFixed(2)}s against ${without.toFixed(2)}s`);
});

test('Hot Pursuit strengthens the primary and brings Flamestep back, with a limit for the breath', () => {
  for (const primary of ['cinder_bolt', 'cinder_flamelash']) {
    const go = (step) => {
      const s = scene([primary, step], [[14, 0, 'warden']], { hp: 99999 });
      s.press(2, { x: 22, y: s.me.y, z: 0 });
      s.wait(0.3);
      const sum = () => s.hits().reduce((n, h) => n + h.v, 0);
      const before = sum();
      s.press(0, s.foes[0], 2.6);
      return { hits: sum() - before, cd: s.me.cds[2] };
    };
    const [plain, fever] = [go('cinder_flamestep'), go('cinder_flamestep:2:2')];
    assert.ok(fever.hits > plain.hits * 1.18, `${primary}: ${fever.hits} damage against ${plain.hits}`);
    assert.ok(plain.cd - fever.cd > 1.9 && plain.cd - fever.cd < 4.6, `${primary}: ${(plain.cd - fever.cd).toFixed(1)}s sooner`);
  }
});

test('what counts "each enemy hit" of a charge counts nobody twice with Breach', () => {
  const s = scene(['warden_charge:3:0', 'warden_charge:2:2'], [[5, 0, 'warden']]);
  s.press(2);
  s.wait(0.6);
  assert.ok(Math.abs(s.me.rec.barrier / s.me.maxHp - 0.13) < 0.01, `Rallying Charge ${(s.me.rec.barrier / s.me.maxHp).toFixed(2)}`);
  const a = scene(['warden_charge:4:2', 'warden_charge:2:2'], [[5, 0, 'warden']]);
  a.press(2);
  a.wait(0.6);
  assert.ok(Math.abs(a.me.rec.barrier / a.me.maxHp - 0.14) < 0.01, `Aegis Reborn ${(a.me.rec.barrier / a.me.maxHp).toFixed(2)}`);
});

test('Talons lets go of nobody: the landing leaves the carried enemy at your feet', () => {
  const s = scene(['cinder_phoenix:2:1'], [[4, 0, 'warden'], [11, 2, 'warden']]);
  s.press(2, { x: 2, y: s.me.y, z: 0 });
  s.wait(1.6);
  assert.ok(dist(s.me, s.foes[0]) < 2, `carried ${dist(s.me, s.foes[0]).toFixed(1)}m away`);
  assert.ok(dist(s.me, s.foes[1]) > 3.5, `the other ${dist(s.me, s.foes[1]).toFixed(1)}m`);
});

test('a quick second tap is kept until the first use lets you act', () => {
  for (const [key, slot] of [['cinder_fireball:2:1', 1], ['cinder_sunlance:3:2', 1], ['warden_charge:2:1', 2]]) {
    for (const gap of [0.1, 0.2, 0.35]) {
      const s = scene([key], [[14, 0, 'warden']], { human: [true] });
      const casts = () => s.me.rec.casts || 0;
      const n = casts();
      s.press(slot);
      s.wait(gap - 0.05);
      s.press(slot);
      s.wait(1);
      assert.equal(casts() - n, 2, `${key}, ${gap}s later`);
      s.wait(1);
      assert.equal(casts() - n, 2, 'and no third');
    }
  }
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
test('Implosion: the enemy the ball strikes stands in the middle of the blast', () => {
  const dealt = (ups) => {
    const s = scene(ups, [[8, 0, 'warden']]);
    const hp = s.foes[0].hp;
    s.press(1);
    s.wait(1);
    return hp - s.foes[0].hp;
  };
  const ratio = dealt(['cinder_fireball:3:1']) / dealt(['cinder_fireball']);
  assert.ok(ratio > 1.2 && ratio < 1.3, ratio.toFixed(2));
});
