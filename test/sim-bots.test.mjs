// Computer players, one behaviour at a time: senses, aim, every ability and ability kind, loot, storm, teams, duels.
// `node test/sim-bots.test.mjs -v` prints the numbers behind the checks. Whole matches: sim-bots-match.test.mjs.
import assert from 'node:assert/strict';
import { CHEST_TYPES, DT, LIFE, MODES } from '../shared/constants.js';
import { ABILITIES, CHARACTERS, CHAR_IDS, defaultLoadout } from '../shared/data/index.js';
import { KINDS, rebuildSpecs } from '../server/game/abilities.js';
import { stormEta } from '../server/game/bots.js';
import { cardValue, studyKit } from '../server/game/botKit.js';
import { recompute } from '../server/game/stats.js';
import { Match } from '../server/game/match.js';

const verbose = process.argv.includes('-v');
const say = (...a) => verbose && console.log(...a);
const ARENA = { id: 'solo', name: 'Test', teamSize: 1, map: 'arena', br: true };
let seed = 100;

// A small open arena with battle royale rules. players: [{char, team, x, z, human, skill, aggression, caution, ability}]
function scene(list, { mode = ARENA, at = 200, storm = false } = {}) {
  const sent = [];
  const m = new Match({
    id: `bots-${seed}`, mode, seed: seed++, send: (pid, msg) => sent.push(msg),
    players: list.map((q, i) => ({ id: i + 1, name: `P${i + 1}`, human: !!q.human, charId: q.char || 'kestrel', loadout: defaultLoadout(q.char || 'kestrel').map((d, s) => (q.ability && ABILITIES[q.ability].slot === s ? q.ability : d)), team: q.team ?? i })),
  });
  m.start();
  m.sent = sent;
  if (mode.map === 'arena') {
    m.tickNo = Math.round(at / DT);
    m.time = at;
  }
  if (!storm) m.storm.t = 1e6; // the storm waits
  m.players.forEach((p, i) => {
    const q = list[i];
    p.dropping = false;
    if (q.x !== undefined) put(m, p, q.x, q.z);
    if (p.brain) for (const k of ['skill', 'aggression', 'caution']) if (q[k] !== undefined) p.brain[k] = q[k];
  });
  return m;
}
function put(m, p, x, z) {
  p.x = x;
  p.z = z;
  p.y = m.world.groundAt(x, z, 1e3);
  p.vx = p.vy = p.vz = 0;
  p.grounded = true;
  p.input.x = x;
  p.input.y = p.y;
  p.input.z = z;
}
const face = (p, q) => {
  p.yaw = Math.atan2(q.x - p.x, q.z - p.z);
  if (p.brain) p.brain.yaw = p.yaw;
};
// A harmless looking opponent, so that nobody runs from it.
const weak = (p) => {
  p.brain = { think() {}, foe: null, mate: null, contacts: [], goal: { kind: '' }, dropSet: false }; // stands or walks as told by the test
  p.dmg = 5;
};
function countCasts(p) {
  const n = [0, 0, 0, 0];
  p.level = 20; // levelling up rebuilds the hooks
  p.hooks.cast.push({ n: 1, fn: (m, q, e) => void n[e.slot]++ });
  return n;
}
function run(m, secs, each) {
  for (let i = 0; i < secs / DT && !m.over; i++) {
    m.tick();
    if (each && each(i * DT) === false) return i * DT;
  }
  return secs;
}
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

// ---- abilities -------------------------------------------------------------------------------

// Two players in the open, the target keeps full health and strafes; returns uses and damage of one slot.
function tryAbility(char, slot, ability, spec, secs = 28) {
  const m = scene([{ char, ability, x: 0, z: -14, skill: 0.6, aggression: 1, caution: 0 }, { char: 'warden', x: 0, z: 4 }], { at: 300 });
  const [a, b] = m.players;
  weak(b);
  if (spec) {
    a.abilities[slot] = spec;
    rebuildSpecs(a);
    recompute(a);
    a.charges = a.specs.map((s) => s.charges);
    a.brain.specs = null;
  }
  face(a, b);
  weak(b);
  const slots = countCasts(a);
  a.brain.note(b, b.x, b.y, b.z, true);
  const dealt0 = a.damage;
  const heal0 = a.rec.healing;
  let hurtT = 0;
  run(m, secs, (t) => {
    b.hp = b.maxHp;
    b.input.mx = Math.sin(t * 1.3) > 0 ? 1 : -1;
    if (t > hurtT) {
      // the target shoots back now and then, so shields and heals have a reason
      hurtT = t + 1;
      a.hp = Math.max(a.maxHp * 0.45, a.hp - a.maxHp * 0.12);
      a.lastHurt = m.time;
    }
    if (Math.hypot(b.x, b.z) > 30) put(m, b, 0, 4);
  });
  return { uses: slots[slot], dealt: a.damage - dealt0, heal: a.rec.healing - heal0, m, a };
}

test('every ability of every character gets used', () => {
  for (const id in ABILITIES) {
    const ab = ABILITIES[id];
    const char = Object.keys(CHARACTERS).find((c) => CHARACTERS[c].abilities[ab.slot].includes(ab));
    const seen = seed;
    const r = tryAbility(char, ab.slot, id);
    if (!CHAR_IDS.includes(char)) seed = seen; // the scenes further down keep their seeds
    const possible = 28 / Math.max(0.3, ab.cd);
    say(id.padEnd(20), ab.kind.padEnd(10), `used ${r.uses} of ~${Math.round(possible)}, damage ${Math.round(r.dealt)}`);
    assert.ok(r.uses >= Math.min(2, Math.max(1, possible * 0.35)), `${id} used only ${r.uses} times in 28 s`);
    assert.ok(r.dealt > 60, `${char} does damage with ${id} in the kit: ${r.dealt}`);
  }
});

test('ability kinds nobody has yet are understood from their numbers', () => {
  const base = { id: 'test_ability', name: 'Test', desc: 'x', charges: 1, upgrades: {} };
  const made = {
    beam: [1, 6, { dmg: 0.25, range: 24 }], chain: [1, 5, { dmg: 1.2 }], nova: [1, 5, { dmg: 1.5, r: 6 }], summon: [3, 14, { hp: 5, dur: 10, attack: { dmg: 0.3 } }],
    trap: [1, 8, { dmg: 2 }], heal: [3, 10, { healPct: 0.2, r: 8 }], stealth: [3, 14, { dur: 3 }], pull: [1, 6, { dmg: 1 }], cone: [1, 4, { dmg: 1.4 }], hitscan: [0, 0.4, { dmg: 0.6 }],
    buff: [3, 12, { dur: 4, onCast: [{ do: 'barrier', pct: 0.2 }] }], dash: [2, 5, { dist: 9, dir: 'aim', dmg: 1, hitR: 1.5 }], leap: [2, 6, {}], blink: [2, 6, { r: 4, dmg: 1.2, toAim: true }],
    zone: [1, 6, { r: 5, dps: 1, dur: 3 }], deploy: [3, 14, { attack: { dmg: 0.3 } }], melee: [0, 0.6, { dmg: 1 }], projectile: [0, 0.5, { dmg: 1 }],
  };
  // these need a deck of cards, so only Blackjack can have them
  const lucky = { deal: [0, 0.4, {}], dice: [1, 6, {}], coin: [1, 6, ABILITIES.blackjack_coin.params], sleight: [2, 6, {}], slide: [2, 6, ABILITIES.blackjack_shuffle.params], reels: [3, 14, {}], stand: [3, 14, { r: 7, dmg: 1.8 }] };
  // and these need beasts
  const wild = Object.fromEntries(CHARACTERS.beastcaller.abilities.flat().map((a) => [a.kind, [a.slot, a.cd, a.params, a.pack]]));
  Object.assign(made, lucky, wild);
  assert.deepEqual(Object.keys(made).sort(), Object.keys(KINDS).sort(), 'one example per kind');
  for (const kind in made) {
    const [slot, cd, params, pack] = made[kind];
    // a melee kit for the short-range kinds, a bow for the rest
    const char = lucky[kind] ? 'blackjack' : wild[kind] ? 'beastcaller' : ['nova', 'cone', 'melee', 'pull', 'blink', 'dash', 'leap'].includes(kind) ? 'warden' : 'kestrel';
    const seen = seed;
    const r = tryAbility(char, slot, undefined, { ...base, slot, cd, kind, params, ...(pack && { pack }) });
    if (lucky[kind] || wild[kind]) seed = seen; // the scenes further down keep their seeds
    say(kind.padEnd(12), `used ${r.uses}, damage ${Math.round(r.dealt)}, healing ${Math.round(r.heal)}`);
    assert.ok(r.uses >= 1, `${kind} is used`);
    if (kind === 'heal') assert.ok(r.heal > 20, 'heals when hurt');
  }
});

test('abilities that want a second press get one', () => {
  const base = { id: 'test_again', name: 'Test', desc: 'x', charges: 1, upgrades: {}, slot: 3 };
  const blast = tryAbility('warden', 3, undefined, { ...base, cd: 12, kind: 'buff', params: { dur: 5, press: true, endDmg: 2, endR: 6 } });
  assert.ok(blast.uses >= 1, 'a buff that only hurts when it ends is used');
  const far = tryAbility('warden', 3, undefined, { ...base, cd: 14, kind: 'deploy', params: { calls: 2, attack: { dmg: 0.3 } } });
  assert.ok(far.uses >= 1);
});

// ---- senses and aim --------------------------------------------------------------------------

test('nobody shoots before they had time to react', () => {
  const times = [];
  for (let k = 0; k < 36; k++) {
    const m = scene([{ x: 0, z: -10, aggression: 1, skill: (k % 12) / 11 }, { char: 'warden', x: 0, z: 8 }], { at: 400 });
    const [a, b] = m.players;
    weak(b);
    face(a, b);
    times.push(run(m, 6, () => a.lastAttack < 0 || a.lastAttack < 399));
  }
  say('first shot after', times.map((t) => t.toFixed(2)).join(' '));
  assert.ok(Math.min(...times) >= 0.25, `fastest ${Math.min(...times)}`);
  assert.ok(times.filter((t) => t < 3).length >= 24, 'but most do notice someone in front of them');
});

test('walls hide people', () => {
  let found = 0;
  for (let k = 0; k < 6; k++) {
    const m = scene([{ x: 27.5, z: 4, aggression: 1, skill: 1 }, { char: 'warden', x: 32.5, z: 4 }], { at: 400 });
    const [a, b] = m.players;
    weak(b);
    run(m, 5, () => {
      put(m, a, 27.5, 4);
      face(a, b);
      if (a.brain.contactOf(b)) found++;
    });
    assert.ok(!m.world.los(a.x, a.y + 1.55, a.z, b.x, b.y + 1.35, b.z), 'the wall is in between');
  }
  assert.equal(found, 0, 'never noticed through the wall');
});

test('someone who slips out of sight is looked for where they were last seen', () => {
  const m = scene([{ x: 20, z: 4, aggression: 1, skill: 0.5 }, { char: 'warden', x: 26, z: 12 }], { at: 400 });
  const [a, b] = m.players;
  weak(b);
  face(a, b);
  a.brain.note(b, b.x, b.y, b.z, true);
  run(m, 4, () => {
    put(m, a, 20, 4);
    if (!a.brain.foe) a.brain.note(b, b.x, b.y, b.z, true); // cover differs from arena to arena
    return !a.brain.foe;
  });
  assert.ok(a.brain.foe, 'found a foe');
  a.brain.foe.vis = false;
  put(m, b, 33, 4); // behind the wall at x = 30
  run(m, 1.5, () => put(m, a, 20, 4));
  const c = a.brain.contactOf(b);
  assert.ok(c && !c.vis && Math.hypot(c.x - 26, c.z - 12) < 3, 'still thinks of the old place');
});

test('aim: distance, movement and skill matter, nobody is perfect or hopeless', () => {
  // Every arena has its own cover: find a lane along z with a free view, and room to strafe 10 m either way.
  const lane = (w, d) => {
    for (let x = -30; x <= 30; x += 2)
      for (let z = -44; z + d <= 44; z += 2) {
        let ok = true;
        for (let s = -10; s <= 10 && ok; s++) {
          const o = { x: x + s, z: z + d };
          const y = w.heightAt(o.x, o.z);
          ok = Math.hypot(o.x, o.z) < 48 && !w.collideCircle(o, 0.8, y, 1.8) && w.los(x, w.heightAt(x, z) + 1.55, z, x + s, y + 1.2, z + d);
        }
        if (ok) return [x, z];
      }
    return null;
  };
  const rate = (skill, d, moving) => {
    let shots = 0;
    let hits = 0;
    for (let k = 0; k < 6; k++) {
      const m = scene([{ skill, aggression: 1 }, { char: 'warden' }], { at: 400 });
      const [a, b] = m.players;
      const at = lane(m.world, d);
      if (!at) continue;
      const [x, z] = at;
      put(m, a, x, z);
      put(m, b, x, z + d);
      weak(b);
      face(a, b);
      a.brain.note(b, b.x, b.y, b.z, true);
      const n = countCasts(a);
      a.hooks.hit.push({ n: 1, fn: (w, q, e) => void (e.slot === 0 && hits++) });
      run(m, 20, (t) => {
        b.hp = b.maxHp;
        put(m, a, x, z);
        b.input.mx = moving ? (Math.floor(t / 0.9 + k * 0.17) % 2 ? 1 : -1) : 0;
        if (Math.abs(b.x - x) > 9 || Math.abs(b.z - z - d) > 3) put(m, b, x, z + d);
        a.charges[1] = a.charges[3] = 0;
        a.cds[1] = a.cds[3] = 5;
      });
      shots += n[0];
    }
    assert.ok(shots > 15, `${shots} shots at ${d} m`);
    return hits / shots;
  };
  const r = { lowStill: rate(0.15, 16, false), lowMove: rate(0.15, 24, true), highMove: rate(0.9, 24, true), highFar: rate(0.9, 40, true), highStill: rate(0.9, 16, false) };
  say('hits per shot', Object.entries(r).map(([k, v]) => `${k} ${v.toFixed(2)}`).join('  '));
  assert.ok(r.highMove > r.lowMove + 0.02, 'skill helps');
  assert.ok(r.lowStill > r.lowMove, 'moving helps the target');
  assert.ok(r.highFar < r.highMove, 'distance helps the target');
  assert.ok(r.highMove < 0.85 && r.lowMove > 0.02);
});

// ---- choices ---------------------------------------------------------------------------------

test('the opening is for looting, later the same meeting is a fight', () => {
  const meet = (at) => {
    let fights = 0;
    for (let k = 0; k < 10; k++) {
      const m = scene([{ x: 0, z: -14, aggression: 0.75 }, { x: 0, z: 10, aggression: 0.75 }], { at });
      face(m.players[0], m.players[1]);
      face(m.players[1], m.players[0]);
      let hit = false;
      run(m, 8, () => !(hit = m.players.some((p) => p.brain.foe)));
      if (hit) fights++;
    }
    return fights;
  };
  const early = meet(15);
  const late = meet(220);
  say('fights out of 10: opening', early, 'later', late);
  assert.ok(early <= 1, `${early} fights in the opening`);
  assert.ok(late >= 5, `${late} fights later`);
});

test('a losing player tries to get away', () => {
  let ran = 0;
  let lived = 0;
  for (let k = 0; k < 10; k++) {
    const m = scene([{ x: 0, z: -8, caution: 0.9, aggression: 0.4 }, { char: 'rivet', x: 0, z: 10, aggression: 0.5 }], { at: 200 });
    const [a, b] = m.players;
    m.storm.r = 54;
    a.hp = a.maxHp * 0.35;
    face(a, b);
    face(b, a);
    b.brain.note(a, a.x, a.y, a.z, true);
    let fled = false;
    run(m, 15, () => {
      if (a.brain.mode === 'flee') fled = true;
      return a.life === LIFE.ALIVE;
    });
    if (fled) ran++;
    if (fled && a.life === LIFE.ALIVE) lived++;
  }
  say('ran', ran, 'of 10, lived', lived);
  assert.ok(ran >= 4, `${ran} of 10 ran`); // whether it helps: sim-bots-match
});

test('one person is not everybody\'s target', () => {
  // A person stands in the middle of six computer players who can all see each other.
  let onHuman = 0;
  let onBots = 0;
  let worst = 0;
  let samples = 0;
  for (let k = 0; k < 6; k++) {
    const list = [{ human: true, char: 'warden', x: 0, z: 0 }];
    for (let i = 0; i < 6; i++) list.push({ char: CHAR_IDS[i], x: Math.sin(i * 1.047) * 20, z: Math.cos(i * 1.047) * 20, aggression: 0.7 });
    const m = scene(list, { at: 330 });
    const h = m.players[0];
    run(m, 10, () => {
      h.hp = h.maxHp;
      const n = m.players.filter((p) => p.brain && p.life === LIFE.ALIVE && p.brain.foe && p.brain.foe.u === h).length;
      onHuman += n;
      for (const p of m.players) if (p.brain && p.life === LIFE.ALIVE && p.brain.foe && p.brain.foe.u !== h) onBots++;
      worst = Math.max(worst, n);
      samples++;
    });
  }
  say(`average hunters on the person ${(onHuman / samples).toFixed(2)} (worst moment ${worst}), fights among the others ${(onBots / samples).toFixed(2)}`);
  assert.ok(onHuman / samples <= 1.8, 'on average at most two on the person');
  assert.ok(onBots / samples > 0.8, 'the others fight each other too');
});

test('cards that fit the build are preferred', () => {
  const m = scene([{ char: 'cinder', x: 0, z: 0 }, { x: 20, z: 0 }]);
  const p = m.players[0];
  const kit = studyKit(p);
  const v = (id) => cardValue(p, kit, { item: id }, false)[0];
  assert.ok(v('undying_ember') > v('leech_fang') && v('leech_fang') > v('gold_tooth'), 'rarity counts');
  const melee = studyKit(scene([{ char: 'warden' }, {}]).players[0]);
  assert.ok(melee.melee && !kit.melee);
  assert.ok(cardValue(p, melee, { item: 'frost_lantern' }, false)[0] > v('frost_lantern'), 'an aura suits a brawler');
  // Better tiers win nearly always, and picks are legal cards.
  let high = 0;
  for (let i = 0; i < 60; i++) {
    const offer = { cards: [1, 1, 3].map((tier, q) => ({ slot: q % 4, tier, option: i % 3, over: [] })) };
    const [c] = p.brain.choose(offer);
    assert.ok(c >= 0 && c < 3);
    if (c === 2) high++;
  }
  assert.ok(high > 40, `tier 3 over tier 1: ${high} of 60`);
});

// ---- the island ------------------------------------------------------------------------------

function island(list, secs, each) {
  const m = scene(list, { mode: 'solo', storm: true });
  return { m, t: run(m, secs, each) };
}
const flatSpot = (m, x, z) => {
  for (let r = 0; r < 20; r += 2) for (let a = 0; a < 6.28; a += 0.7) {
    const o = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r };
    const px = o.x;
    const pz = o.z;
    if (!m.world.collideCircle(o, 0.7, m.world.heightAt(px, pz), 1.8)) return { x: px, z: pz };
  }
  return { x, z };
};

test('camps are cleared, chests bought, the ring kept', () => {
  const list = [0, 1, 2, 3, 4, 5].map((i) => ({ char: CHAR_IDS[i], caution: 0.5 }));
  const { m } = island(list, 200);
  for (const p of m.players) {
    say(p.charId.padEnd(8), `level ${p.level}, kills ${p.rec.monsterKills}, chests ${p.rec.chests}, items ${p.items.size}, storm ${p.rec.stormSeconds}s, life ${p.life}`);
    assert.ok(p.rec.stormSeconds < 12, `${p.charId} spent ${p.rec.stormSeconds}s in the storm`);
  }
  const sum = (k) => m.players.reduce((a, p) => a + p.rec[k], 0);
  const dead = m.players.filter((p) => p.life !== LIFE.ALIVE).length;
  const toMonsters = dead - m.players.reduce((a, p) => a + p.kills, 0);
  say(`${dead} dead, ${toMonsters} of them to monsters`);
  assert.ok(toMonsters <= 1, `${toMonsters} died to monsters`);
  assert.ok(sum('monsterKills') >= 40 && sum('chests') >= 12, `kills ${sum('monsterKills')}, chests ${sum('chests')}`);
  // Whoever was killed early had no time to level, so only the living count, and most have to be alive.
  const living = m.players.filter((p) => p.life === LIFE.ALIVE);
  assert.ok(living.length >= 3, `only ${living.length} alive`);
  const levels = m.players.map((p) => `${p.charId} ${p.level}${p.life === LIFE.ALIVE ? '' : ' dead'}`).join(', ');
  assert.ok(living.every((p) => p.level >= 4), `everyone levels up: ${levels}`);
});

test('storm arithmetic', () => {
  const s = { x: 0, z: 0, r: 100, sx: 0, sz: 0, sr: 100, nx: 40, nz: 0, nr: 40, phase: 0, phases: [{ shrink: 60 }], state: 'wait', t: 30 };
  assert.equal(stormEta(s, 120, 0), 0);
  assert.ok(stormEta(s, 40, 0) > 90);
  const far = stormEta(s, -95, 0);
  const mid = stormEta(s, -40, 0);
  assert.ok(far >= 30 && far < 35 && mid > far && mid < 90, `${far} ${mid}`);
});

const SQUAD = [0, 1, 2, 3].map((i) => ({ char: ['warden', 'maren', 'kestrel', 'cinder'][i], team: 0 }));

test('a downed teammate is picked up', () => {
  const m = scene([...SQUAD.map((q, i) => ({ ...q, x: i * 6, z: 0 })), { team: 1, x: 45, z: 30 }], { mode: { ...ARENA, teamSize: 4 } });
  const [a, b] = m.players;
  m.players[4].brain = null;
  a.life = LIFE.DOWNED;
  a.hp = 100;
  a.bleedT = 35;
  const t = run(m, 20, () => a.life === LIFE.DOWNED);
  say(`revived after ${t.toFixed(1)}s`);
  assert.equal(a.life, LIFE.ALIVE);
  assert.ok(b.rec.revives + m.players[2].rec.revives + m.players[3].rec.revives === 1);
});

test('teams stay together, also around a person', () => {
  const list = [...SQUAD.map((q, i) => ({ ...q, human: i === 0 })), { team: 1, char: 'nyx' }];
  const m = scene(list, { mode: 'squad', storm: true });
  const [h, ...rest] = m.players;
  let near = 0;
  let n = 0;
  // The person walks across the map; every ten seconds they stop for a while.
  let dir = Math.atan2(-h.x, -h.z);
  run(m, 100, (t) => {
    h.hp = h.maxHp;
    if (t % 20 < 10) {
      const x = h.x + Math.sin(dir) * 7 * DT;
      const z = h.z + Math.cos(dir) * 7 * DT;
      put(m, h, x, z);
    } else put(m, h, h.x, h.z);
    if (t < 10) return;
    for (const p of rest) {
      if (p.team !== 0 || p.life !== LIFE.ALIVE) continue;
      n++;
      if (Math.hypot(p.x - h.x, p.z - h.z) < 40) near++;
    }
  });
  say(`within 40 m of the person ${Math.round((near / n) * 100)}% of the time`);
  assert.ok(near / n > 0.65, `${near / n}`);
});

test('a person\'s chest is left to them', () => {
  const m = scene([{ team: 0, human: true, char: 'warden' }, { team: 0 }, { team: 1 }], { mode: 'duo' });
  const [h, b] = m.players;
  const chest = m.world.chests.find((c) => c.type === 0 && !m.camps.some((k) => Math.hypot(k.x - c.x, k.z - c.z) < 50));
  const s = flatSpot(m, chest.x + 4, chest.z);
  put(m, h, s.x, s.z);
  const s2 = flatSpot(m, chest.x - 5, chest.z);
  put(m, b, s2.x, s2.z);
  h.gold = b.gold = CHEST_TYPES[0].cost;
  run(m, 8, () => put(m, h, s.x, s.z));
  assert.equal(m.opened[chest.id], 0, 'not taken while its teammate stands there with the gold');
  h.gold = 0;
  run(m, 25, () => {
    put(m, h, s.x, s.z);
    return !b.rec.chests;
  });
  assert.equal(b.rec.chests, 1, 'a chest here is bought once the teammate cannot pay');
});

test('duels: drafts in time, fights every round', () => {
  for (const s of [1, 2, 3]) {
    const m = new Match({ id: `d${s}`, mode: 'duel', seed: 50 + s, players: [0, 1].map((i) => ({ id: i + 1, name: `P${i}`, human: false, charId: CHAR_IDS[(s + i * 2) % 6], loadout: [], team: i })) });
    m.start();
    let picking = 0;
    let longest = 0;
    let fight = 0;
    while (!m.over && m.time < 900) {
      m.tick();
      if (m.phase === 'pick') picking += DT;
      else longest = Math.max(longest, picking), (picking = 0);
      if (m.phase === 'fight') fight += DT;
    }
    say(`duel ${s}: ${m.score.join(':')} in ${m.time.toFixed(0)}s, draft at most ${longest.toFixed(1)}s, ${(fight / m.round).toFixed(0)}s per round`);
    assert.ok(m.over && longest < 8 && fight / m.round < 60);
  }
});

test('a person taking over a computer player does not confuse the others', () => {
  const m = scene([0, 1, 2, 3, 4, 5].map((i) => ({ char: CHAR_IDS[i], x: i * 5 - 12, z: 0, aggression: 1 })), { at: 330 });
  run(m, 3);
  const pid = m.replaceBot({ name: 'Late', human: true, charId: 'maren', loadout: [], mastery: false });
  assert.ok(pid > 0);
  run(m, 10);
  for (const p of m.players) if (p.brain && p.life === LIFE.ALIVE) for (const c of p.brain.contacts) assert.ok(!c.u || m.players.includes(c.u), 'no ghosts');
});

test('a party of people taking over team members in the middle of things', () => {
  for (const [mode, at, size] of [['squad', 2, 4], ['squad', 40, 3], ['trio', 100, 2], ['squad', 160, 2]]) {
    const M = MODES[mode];
    const m = scene(Array.from({ length: M.players }, (_, i) => ({ char: CHAR_IDS[i % 6], team: Math.floor(i / M.teamSize) })), { mode, storm: true });
    run(m, at);
    const ids = m.replaceBots(Array.from({ length: size }, (_, i) => ({ name: `Late ${i}`, human: true, charId: CHAR_IDS[i], loadout: [], mastery: false })));
    assert.equal(ids.length, size, `${size} seats in a ${mode}`);
    const people = m.players.filter((p) => p.human);
    assert.ok(people.length === size && people.every((p) => !p.brain && p.team === people[0].team));
    run(m, 20, () => people.forEach((h) => (h.hp = h.maxHp)));
    for (const p of m.players) {
      assert.ok(Number.isFinite(p.x + p.y + p.z + p.hp), 'everybody is still somewhere');
      if (!p.brain || p.life !== LIFE.ALIVE) continue;
      for (const c of p.brain.contacts) assert.ok(!c.u || m.players.includes(c.u), 'no ghosts');
      assert.ok(!p.brain.mate || m.players.includes(p.brain.mate));
      if (p.team === people[0].team) assert.ok(people.includes(p.brain.leader()), 'the rest of the team follows a person');
    }
  }
});

const only = process.argv.slice(2).find((a) => !a.startsWith('-'));
let failed = 0;
for (const [name, fn] of tests) {
  if (only && !name.includes(only)) continue;
  const t0 = Date.now();
  try {
    fn();
    if (verbose) console.log(`ok   ${name} (${Date.now() - t0} ms)`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 3).join('\n     ')}`);
  }
}
if (failed) process.exit(1);
console.log(`sim-bots: ${tests.length} behaviours ok`);
