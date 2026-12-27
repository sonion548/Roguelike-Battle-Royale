// The Beastcaller's animals: they follow, can be sent, called back and killed, return, and never outlive or betray their caller.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { KIND } from '../shared/constants.js';
import { SNAP, SNAP_STRIDE } from '../shared/protocol.js';
import { BEASTS, BEAST_IDS, BEAST_RULES as RULES } from '../shared/data/index.js';
import { ATTACK, GO, HEEL, chooseBeast, command, lit, pointing, recall, recruit } from '../server/game/beasts.js';
import { applyStatus, hurt, knock } from '../server/game/combat.js';
import { spawnMonster } from '../server/game/monsters.js';
import { parseMessage } from '../server/validate.js';
import { BTN, DT, LIFE, MODES, aim, arena, direct, put, run } from './arena.mjs';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const out = (p) => p.pack.members.map((q) => q.unit).filter(Boolean);

// Caller at (0, 0) with n hounds, an enemy at (x, 0); everybody else is nobody.
function scene(n = 1, x = 14, o = {}) {
  const m = arena(['maren', 'warden', ...(o.more || [])], o);
  const [p, foe] = m.players;
  put(m, p, 0, 0);
  put(m, foe, x, 0);
  for (let i = 0; i < n; i++) recruit(p, 'scrub_hound', 0);
  if (!o.raw) run(m, 0.1);
  return { m, p, foe };
}
const tough = (u) => ((u.maxHp = u.hp = 1e5), (u.stats.regen = 0));
const send = (m, p, u, all) => (aim(p, u), command(m, p, all));

for (const id of BEAST_IDS) {
  const b = BEASTS[id];
  assert.equal(b.id, id);
  assert.ok(['attack', 'guard', 'mount', 'wild'].includes(b.role) && b.name && b.desc && b.hp > 0 && b.speed > 7);
}

{ // follows, and keeps up with somebody who runs
  const { m, p } = scene(2, 60);
  assert.equal(out(p).length, 2);
  assert.equal(out(p)[0].maxHp, Math.round(p.maxHp * BEASTS.scrub_hound.hp));
  let worst = 0;
  run(m, 5, (i) => {
    p.input.mx = Math.sin(i / 25);
    p.input.mz = Math.cos(i / 25);
    p.input.yaw = i / 25;
    if (i > 20) for (const b of out(p)) worst = Math.max(worst, dist(b, p));
  });
  assert.ok(worst < 6, `a hound fell ${worst.toFixed(1)} m behind`);
  assert.ok(dist(...out(p)) > 0.8, 'they stand in each other');
  p.level = 9;
  p.maxHp *= 2;
  run(m, 0.1);
  assert.equal(out(p)[0].hp, Math.round(p.maxHp * BEASTS.scrub_hound.hp), 'health follows the level');
}

{ // sent at an enemy: about its written damage, and all of it is the caller's
  const { m, p, foe } = scene();
  tough(foe);
  assert.equal(send(m, p, foe), 1);
  const [b] = out(p);
  assert.equal(b.order, ATTACK);
  run(m, 3);
  assert.ok(dist(b, foe) < 2.5);
  const hp = foe.hp;
  const dealt = p.damage;
  p.stats.crit = 0;
  run(m, 5);
  const dps = (hp - foe.hp) / 5 / p.dmg;
  assert.ok(Math.abs(dps - 1.2) < 0.13, `${dps.toFixed(2)} of his damage per second instead of 1.2`);
  assert.ok(p.damage - dealt > 1 && foe.lastHitBy === p && foe.lastHitSlot === 0);
  // a kill is his, and afterwards the hound comes home
  foe.hp = 1;
  run(m, 1);
  assert.equal(foe.life, LIFE.DEAD);
  assert.equal(p.kills, 1);
}

{ // pointing at the ground: it walks there, holds the place for a while, comes back by itself
  const { m, p } = scene(1, 60);
  const [b] = out(p);
  aim(p, { x: 0, y: -1, z: 20 });
  command(m, p);
  assert.equal(b.order, GO);
  run(m, 3.5);
  assert.ok(Math.hypot(b.x, b.z - 20) < 1.5, `stands at ${b.x.toFixed(1)}, ${b.z.toFixed(1)}`);
  run(m, RULES.stay + 3);
  assert.equal(b.order, HEEL);
  assert.ok(dist(b, p) < 5);
}

{ // the row: each click the next one, unless the light has to stay; holding the button sends all
  const { m, p, foe } = scene(3);
  const [a, b, c] = p.pack.members;
  tough(foe);
  assert.equal(lit(p), a);
  send(m, p, foe);
  assert.deepEqual([a, b, c].map((q) => q.unit.order), [ATTACK, HEEL, HEEL]);
  assert.equal(lit(p), b);
  chooseBeast(p, 2, true);
  send(m, p, foe);
  assert.equal(lit(p), c, 'the light stays');
  chooseBeast(p, 2, false);
  send(m, p, foe);
  assert.equal(lit(p), a, 'and starts again at the front');
  chooseBeast(p, 77, false); // nonsense from a client
  assert.equal(recall(m, p), 3);
  assert.ok(out(p).every((q) => q.order === HEEL));
  let fresh = BTN.PRIMARY;
  for (let t = 0; t < 0.25; t += DT) pointing(m, p, BTN.PRIMARY, fresh, DT), (fresh = 0);
  assert.equal(out(p).filter((q) => q.order === ATTACK).length, 1, 'a click is one beast');
  for (let t = 0; t < 0.2; t += DT) pointing(m, p, BTN.PRIMARY, 0, DT);
  assert.equal(out(p).filter((q) => q.order === ATTACK).length, 3, 'holding on is all');
  // a fallen one is skipped
  hurt(m, foe, a.unit, 1e4, direct());
  chooseBeast(p, 0, false);
  assert.equal(lit(p), b);
}

{ // the button for calling them back, through the input of a player
  const { m, p, foe } = scene(2);
  tough(foe);
  send(m, p, foe, true);
  run(m, 2);
  p.input.btn = BTN.RELOAD;
  run(m, DT);
  p.input.btn = 0;
  assert.ok(out(p).every((b) => b.order === HEEL && !b.prey));
  run(m, 1);
  assert.ok(out(p).every((b) => dist(b, p) < 7), 'back within a second');
}

{ // beasts can be killed, take area damage in full, can be slowed, stunned and pushed; the fallen return
  const { m, p, foe } = scene(2, 25);
  const [a, b] = out(p);
  applyStatus(m, a, 'stun', 1, 0, foe);
  send(m, p, foe, true);
  run(m, 0.9);
  assert.ok(dist(a, p) < 4 && dist(b, p) > 5, 'a stunned one stays');
  const x = b.x;
  knock(m, b, b.x + 1, b.z, 16);
  run(m, 0.1);
  assert.ok(b.x < x, `can be pushed: ${(b.x - x).toFixed(2)}`);
  hurt(m, foe, a, a.maxHp + 1, direct());
  assert.ok(a.dead && !p.pack.members[0].unit);
  assert.equal(foe.kills, 0);
  recall(m, p);
  run(m, RULES.back - 0.3);
  assert.equal(p.pack.members[0].unit, null);
  run(m, 0.6);
  assert.equal(p.pack.members[0].unit.hp, p.pack.members[0].unit.maxHp);
}

{ // a pack that is too big takes turns: five out, the one that waited comes when one falls
  const { m, p, foe } = scene(6, 60);
  assert.equal(out(p).length, RULES.most.attack);
  const last = p.pack.members[5];
  assert.equal(last.unit, null);
  hurt(m, foe, p.pack.members[1].unit, 1e4, direct());
  run(m, 0.1);
  assert.ok(last.unit && !p.pack.members[1].unit);
  run(m, RULES.back + 1);
  assert.equal(out(p).length, RULES.most.attack, 'nobody comes back while the field is full');
  hurt(m, foe, p.pack.members[0].unit, 1e4, direct());
  run(m, 0.1);
  assert.ok(p.pack.members[1].unit, 'whoever fell first is next');
}

{ // never further than the leash, and hidden enemies are lost
  const { m, p, foe } = scene(1, 30);
  tough(foe);
  send(m, p, foe);
  let most = 0;
  run(m, 8, () => {
    foe.input.mx = 1;
    if (foe.x > 60) foe.x = 60;
    most = Math.max(most, dist(out(p)[0], p));
  });
  assert.ok(most < RULES.leash + 4, `went ${most.toFixed(1)} m away`);
  assert.equal(out(p)[0].order, HEEL);
  put(m, foe, 14, 0);
  foe.input.mx = 0;
  foe.vx = 0;
  run(m, 0.1);
  send(m, p, foe);
  applyStatus(m, foe, 'stealth', 9, 0, foe);
  run(m, 0.5);
  assert.equal(out(p)[0].prey, null);
}

{ // at his heel: answers whoever attacks him, but does not wake a sleeping camp
  const { m, p, foe } = scene(1, 9);
  tough(foe);
  run(m, 1);
  assert.equal(foe.hp, 1e5, 'left alone at 9 m');
  hurt(m, foe, p, 5, direct());
  run(m, 1.5);
  assert.ok(foe.hp < 1e5);
  const s = scene(1, 60);
  const camp = { id: 0, x: 0, z: 5, r: 14, tier: 1, alive: 0, members: [], respawnAt: 0, off: false, monsters: [], angryT: 0, lungeAt: -9 };
  s.m.camps.push(camp);
  const g = spawnMonster(s.m, 'golem', 0, 5, camp);
  g.thinkT = 99;
  run(s.m, 2);
  assert.equal(g.hp, g.maxHp);
}

{ // a monster fights the beast that bit it, from however far away its caller watches
  const { m, p } = scene(1, 60);
  const camp = { id: 0, x: 24, z: 0, r: 14, tier: 1, alive: 0, members: [], respawnAt: 0, off: false, monsters: [], angryT: 0, lungeAt: -9 };
  m.camps.push(camp);
  const g = spawnMonster(m, 'stalker', 24, 0, camp);
  run(m, DT);
  send(m, p, g);
  const [b] = out(p);
  let blood = 0;
  run(m, 12, () => {
    if (g.target) assert.equal(g.target, b);
    blood = Math.max(blood, b.maxHp - b.hp);
  });
  assert.ok(g.dead && blood > 0, 'both were bitten');
  assert.equal(p.rec.monsterKills, 1);
  assert.equal(p.hp, p.maxHp);
}

{ // caught on a roof or carried off: at his side again after a moment; never pulled out of a fight
  const { m, p } = scene(1, 60);
  put(m, p, -45, -45);
  run(m, 0.2);
  put(m, p, 20, 30);
  run(m, 1.5);
  assert.ok(dist(out(p)[0], p) < 6, `${dist(out(p)[0], p).toFixed(1)} m away`);
}

{ // his allies are not their prey, and they vanish with him
  const { m, p, foe } = scene(2, 5, { teams: [0, 0, 1], more: ['nyx'] });
  put(m, m.players[2], 60, 0);
  hurt(m, foe, p, 5, direct());
  run(m, 1);
  assert.equal(foe.hp, foe.maxHp);
  put(m, m.players[2], 20, 0);
  hurt(m, m.players[2], p, 1e4, direct());
  assert.equal(p.life, LIFE.DOWNED);
  run(m, 0.5);
  hurt(m, m.players[2], p, 1e4, direct());
  run(m, 0.1);
  assert.equal(p.life, LIFE.DEAD);
  run(m, 0.1);
  assert.ok(m.beasts.every((b) => b.dead));
}

{ // rounds of a duel and a tournament start with a whole pack, and nobody bites before the start
  for (const mode of ['duel', 'cup']) {
    const m = arena(Array.from({ length: MODES[mode].players }, () => 'maren'), { mode: MODES[mode] });
    for (const p of m.players) recruit(p, 'scrub_hound', 0), recruit(p, 'scrub_hound', 0);
    run(m, 1);
    const old = out(m.players[0]);
    assert.equal(m.beasts.length, m.players.length * 2);
    m.resetField();
    assert.equal(m.beasts.length, 0);
    run(m, 0.2);
    assert.equal(m.beasts.length, m.players.length * 2);
    assert.ok(old.every((b) => b.dead) && m.players.every((p) => p.hp === p.maxHp));
  }
}

{ // what the clients are told
  const got = [];
  const { m, p, foe } = scene(2, 14, { human: [true, true], send: (id, msg) => got.push([id, msg]) });
  const packs = () => got.filter(([, q]) => q.t === 'pack');
  assert.ok(packs().length && packs().every(([id]) => id === p.id), 'only he hears about his row');
  const [, msg] = packs().at(-1);
  assert.deepEqual([msg.beasts, msg.orders, msg.back, msg.light, msg.stay], [['scrub_hound', 'scrub_hound'], [0, 0], [0, 0], 0, false]);
  assert.deepEqual(msg.units, out(p).map((b) => b.id));
  const seen = got.filter(([id, q]) => id === foe.id && q.t === 'snap').flatMap(([, q]) => Array.from({ length: q.ents.length / SNAP_STRIDE }, (_, i) => q.ents.slice(i * SNAP_STRIDE, (i + 1) * SNAP_STRIDE)));
  const row = seen.find((e) => e[SNAP.KIND] === KIND.BEAST);
  assert.ok(row && row[SNAP.TEAM] === p.team && row[SNAP.DEF] === 0 && row[SNAP.HP] > 0);
  assert.ok(row.every(Number.isFinite));
  m.handle(p.id, { t: 'light', i: 1, stay: true });
  run(m, DT);
  assert.deepEqual([packs().at(-1)[1].light, packs().at(-1)[1].stay], [1, true]);
  got.length = 0;
  run(m, 1);
  assert.equal(packs().length, 0, 'nothing new, nothing sent');
  m.resync(p.id);
  run(m, DT);
  assert.equal(packs().length, 1);
  assert.deepEqual(parseMessage('{"t":"light","i":3,"stay":true,"x":1}', false), { t: 'light', i: 3, stay: true });
  for (const bad of ['{"t":"light","i":-1,"stay":true}', '{"t":"light","i":1.5,"stay":true}', '{"t":"light","i":1}']) assert.equal(parseMessage(bad, false), null);
}

{ // the crowd the design names: 5 callers with 4 fighting beasts each
  const cost = (n) => {
    const m = arena(Array.from({ length: 10 }, (_, i) => (i % 2 ? 'warden' : 'maren')), { seed: 3 });
    m.players.forEach((p, i) => {
      put(m, p, Math.floor(i / 2) * 12 - 24, (i % 2) * 14);
      p.maxHp = p.hp = 1e6;
      if (!(i % 2)) for (let k = 0; k < n; k++) recruit(p, 'scrub_hound', 0);
    });
    run(m, 0.5);
    if (n) for (let i = 0; i < 10; i += 2) send(m, m.players[i], m.players[i + 1], true);
    run(m, 3);
    const t0 = performance.now();
    run(m, 20);
    return (performance.now() - t0) / 400;
  };
  cost(4);
  const extra = cost(4) - cost(0);
  console.log(`20 beasts in a fight: ${extra.toFixed(3)} ms per tick`);
  assert.ok(extra < 1.5);
}
console.log('sim-beasts: ok');
