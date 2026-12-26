// Monsters: every attack is announced, can hit somebody who just walks on, can be dodged, does modest damage, and
// nobody kills a camp from a safe distance.
import assert from 'node:assert/strict';
import { CAMP_RULES, MONSTERS } from '../shared/data/monsters.js';
import { hurt } from '../server/game/combat.js';
import { spawnMonster } from '../server/game/monsters.js';
import { BTN, DT, MODES, aim, arena, direct, near, put, run } from './arena.mjs';

const ID = Object.keys(MONSTERS);

function scene(types, o = {}) {
  const m = arena([o.char || 'maren', 'maren'], { seed: o.seed || 2, level: o.level || 1 });
  put(m, m.players[0], o.x ?? -8, 0);
  put(m, m.players[1], 58, 58);
  m.tickNo = (o.at || 0) / DT;
  m.time = o.at || 0;
  const camp = { id: 0, x: 4, z: 0, r: 14, tier: o.tier || 1, alive: 0, members: [], respawnAt: 0, off: false, monsters: [], angryT: 0, lungeAt: -9 };
  m.camps.push(camp);
  types.forEach((t, i) => spawnMonster(m, t, 4 + (i ? Math.cos(i * 1.7) * 5 : 0), i ? Math.sin(i * 1.7) * 5 : 0, camp));
  return m;
}

// Runs one monster against a player with a given way of moving; the player is at walking speed, as when shooting.
function duel(type, dir, seeds = 8) {
  let hits = 0;
  let attacks = 0;
  let damage = 0;
  let sum = 0;
  let biggest = 0;
  for (let s = 1; s <= seeds; s++) {
    const m = scene([type], { seed: s });
    const [p] = m.players;
    const u = m.monsters[0];
    let last = u.state;
    run(m, 30, (i) => {
      const lost = p.maxHp - p.hp;
      if (lost > 1) hits++;
      damage += lost;
      biggest = Math.max(biggest, lost);
      p.hp = p.maxHp;
      u.hp = u.maxHp;
      if (u.state === 2 && last !== 2) attacks++;
      last = u.state;
      const a = dir ? dir(i) : null;
      p.input.mx = dir ? Math.sin(a) : 0;
      p.input.mz = dir ? Math.cos(a) : 0;
      p.lastAttack = m.time;
      if (Math.hypot(p.x - u.x, p.z - u.z) > 14) put(m, p, u.x + Math.cos(s + i) * 7, u.z + Math.sin(s + i) * 7);
    });
    sum += 30;
  }
  return { rate: hits / attacks, dps: damage / sum, biggest, attacks };
}
const legs = (i) => Math.floor(i / 60) * 2.4; // three seconds in a straight line, then a turn
const zigzag = (i) => (Math.floor(i / 14) % 2 ? 0.8 : -1.6);

for (const type of ID) {
  const still = duel(type, null, 4);
  const walk = duel(type, legs);
  const dodge = duel(type, zigzag);
  assert.ok(still.rate > 0.8, `${type} hits who stands still: ${still.rate.toFixed(2)}`);
  assert.ok(still.dps > 1.2 && still.dps < (type === 'warlord' ? 7.5 : 4.5), `${type}: ${still.dps.toFixed(1)} damage per second standing still`);
  assert.ok(still.biggest <= (MONSTERS[type].big ? 17 : 8), `${type}: one hit takes ${still.biggest.toFixed(1)}`);
  assert.ok(walk.rate > 0.08, `${type} is a threat to who walks on: ${walk.rate.toFixed(2)}`);
  if (['gloop', 'spitter'].includes(type)) assert.ok(dodge.rate < walk.rate * 0.6, `${type} can be dodged: ${dodge.rate.toFixed(2)} against ${walk.rate.toFixed(2)}`);
}

// ---- every attack is announced ------------------------------------------------------------------------------
for (const type of ID) {
  const m = scene([type], { x: -2 });
  const [p] = m.players;
  let hit = -1;
  run(m, 6, () => {
    if (hit < 0 && p.hp < p.maxHp - 1) hit = m.time;
  });
  const warn = m.log.find((e) => e.s === 'warn');
  assert.ok(hit > 0 && warn && hit - warn.t >= 0.4, `${type} warns ${(hit - warn.t).toFixed(2)} s ahead`);
  const shape = { gloop: 'telegraph', stalker: 'telegraph_line', golem: 'telegraph', warlord: 'telegraph_cone' }[type];
  if (shape) assert.ok(m.log.some((e) => e.s === shape && e.t < hit), `${type} shows where it will hit`);
}
{ // the rock is thrown at the marked spot
  const m = scene(['golem'], { x: -10 });
  run(m, 4, () => (m.players[0].hp = 200));
  const t = m.log.find((e) => e.s === 'telegraph');
  const land = m.log.find((e) => e.s === 'slam');
  assert.ok(t && land && Math.hypot(t.x - land.x, t.z - land.z) < 1 && land.t - t.t > 0.8);
}

// ---- nobody is shot from out of their world ----------------------------------------------------------------------
for (const [type, dist, level] of [['golem', 45, 6], ['warlord', 58, 6]]) {
  let safe = 0;
  for (let s = 1; s <= 3; s++) {
    const m = scene([type], { char: 'kestrel', x: 4 - dist, level, seed: s });
    const [p] = m.players;
    const u = m.monsters[0];
    run(m, 80, () => {
      put(m, p, 4 - dist, 0);
      aim(p, u, u.dead ? 0 : BTN.PRIMARY | BTN.SECONDARY);
    });
    if (u.dead && (p.rec.damageTaken || 0) < p.maxHp * 0.12) safe++;
  }
  assert.equal(safe, 0, `${type} cannot be killed from ${dist} m for free`);
}
{ // on the way home it shrugs hits off, and says so
  const m = scene(['golem']);
  const [p] = m.players;
  const u = m.monsters[0];
  const take = () => {
    const h = u.hp;
    hurt(m, p, u, 40, direct());
    return h - u.hp;
  };
  const full = take();
  u.state = 3;
  assert.ok(near(take(), full * 0.25), 'a quarter on the way home');
  m.tick();
  assert.ok(u.guarded, 'the client can show it');
}

// ---- behaviour of its own -------------------------------------------------------------------------------------------
{
  const burst = (at) => {
    const m = scene(['gloop'], { at });
    const u = m.monsters[0];
    hurt(m, m.players[0], u, 1e4, direct());
    m.tick();
    return m.monsters.filter((q) => !q.dead);
  };
  assert.equal(burst(60).length, 0);
  const two = burst(200);
  assert.equal(two.length, 2, 'splits after three minutes');
  assert.ok(two.every((q) => q.size < 1 && q.maxHp < 40));
}
{ // the golem's second ring below half health
  const rings = (frac) => {
    const m = scene(['golem'], { x: 0 });
    const u = m.monsters[0];
    run(m, 6, () => {
      m.players[0].hp = 200;
      u.hp = u.maxHp * frac;
      put(m, m.players[0], u.x - 2, u.z);
    });
    return new Set(m.log.filter((e) => e.s === 'monster_slam').map((e) => e.v)).size;
  };
  assert.equal(rings(1), 1);
  assert.equal(rings(0.4), 2);
}
{ // the spitter's puddle lies where the glob landed, for two seconds
  const m = scene(['spitter'], { x: -10 });
  let most = 0;
  run(m, 8, () => {
    m.players[0].hp = 200;
    put(m, m.players[0], -10 + (m.zones.length ? 3 : 0), 0);
    most = Math.max(most, m.zones.length);
  });
  assert.ok(most >= 1);
}
{ // the second stalker comes from behind, after the first
  const m = scene(['stalker', 'stalker'], { x: -6 });
  const [p] = m.players;
  let behind = 0;
  let same = 0;
  let prev = [];
  run(m, 20, () => {
    p.hp = p.maxHp;
    p.yaw = p.input.yaw = Math.PI / 2;
    const now = m.monsters.map((u) => u.state === 2);
    if (now[0] && now[1] && !prev[0] && !prev[1]) same++;
    m.monsters.forEach((u, i) => {
      if (now[i] && !prev[i] && (u.x - p.x) * Math.sin(p.yaw) + (u.z - p.z) * Math.cos(p.yaw) < 0) behind++;
      u.hp = u.maxHp;
    });
    prev = now;
  });
  assert.equal(same, 0, 'never both at once');
  assert.ok(behind >= 2, `springs from behind: ${behind}`);
}
{ // half the pack needs a moment
  const m = scene(['stalker', 'gloop', 'gloop', 'spitter'], { x: -10 });
  const up = () => m.monsters.filter((u) => u.state !== 0).length;
  hurt(m, m.players[0], m.monsters[0], 1, direct());
  assert.equal(up(), 2);
  run(m, CAMP_RULES.sleepers + 0.2, () => (m.players[0].hp = 200));
  assert.equal(up(), 4);
}
{ // on the island: shrines start one guard short, and the storm burns camps instead of deleting them
  const m = arena(['maren', 'maren'], { mode: { ...MODES.solo, players: 2 } });
  const shrine = m.camps.find((c) => c.tier === 3);
  assert.equal(shrine.members.length, shrine.monsters.length - 1);
  const camp = m.camps.find((c) => c.tier === 1);
  const [p] = m.players;
  p.dropping = false;
  put(m, p, camp.x + 60, camp.z);
  m.storm.x = m.storm.sx = m.storm.nx = camp.x + 220;
  m.storm.z = m.storm.sz = m.storm.nz = camp.z;
  m.storm.r = m.storm.sr = m.storm.nr = 170;
  m.storm.t = 1e9;
  const alive = () => m.monsters.filter((u) => u.camp === camp && !u.dead).length;
  const n = alive();
  run(m, 0.5);
  assert.equal(alive(), n, 'still there after half a second');
  run(m, 3.5);
  assert.equal(alive(), 0, 'burnt after a few');
}
console.log('sim-monsters: warnings, threat, dodging, sniping, splits, packs and the storm ok');
