// Faults the critic found in round 2 of loot, monsters and systems. Each of these once went wrong.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arena, direct, put, run } from './arena.mjs';
import { LIFE } from '../shared/constants.js';
import { rebuildSpecs, upgradeCodes } from '../server/game/abilities.js';
import { syncDeck } from '../server/game/deck.js';
import { openUpgrades, pick, takeUpgrade } from '../server/game/offers.js';
import { hurt } from '../server/game/combat.js';
import { dropLoot } from '../server/game/interact.js';
import { spawnMonster, updateCamps } from '../server/game/monsters.js';
import { Match } from '../server/game/match.js';
import { botRoster } from '../server/game/pacing.js';
import { ITEM_IDS } from '../shared/data/index.js';

const solo = (human = false, seed = 3) => {
  const players = botRoster('solo', seed).map((p, i) => ({ ...p, human: human && i === 0 }));
  const m = new Match({ id: 'redo', mode: 'solo', seed, players, send() {}, onPlayerDone() {} });
  m.start();
  return m;
};

test('items that strike back do not answer each other forever', () => {
  const both = { spite_doll: 1, iron_maiden: 1, crown_of_thorns: 1 };
  const m = arena(['warden', 'maren'], { items: [both, both] });
  const [a, b] = m.players;
  put(m, a, 0, 0);
  put(m, b, 2, 0);
  a.itemCd.doll = b;
  b.itemCd.doll = a;
  let hits = 0;
  const push = m.hitEvent;
  m.hitEvent = function (...x) { hits++; push.apply(this, x); };
  hurt(m, a, b, 20, direct());
  for (let i = 0; i < 20; i++) m.runTimers();
  assert.ok(hits > 1 && hits < 8, `${hits} hits from one`);
  assert.ok(m.timers.length < 20);
});

test('nobody stays in the air after the drop', () => {
  const m = solo(true);
  const p = m.players[0];
  let seq = 1;
  for (let i = 0; i < 20 * 14; i++) {
    m.handle(p.id, { t: 'moveAck', id: p.moveSeq });
    m.handle(p.id, { t: 'input', seq: seq++, x: p.x, y: p.y, z: p.z, yaw: 0, pitch: 0, btn: 0, ax: p.x, ay: 0, az: p.z + 9 });
    m.tick();
  }
  assert.ok(!p.dropping);
  const y = m.world.groundAt(p.x, p.z, p.y + 0.5);
  assert.ok(p.y - y < 0.5, `${(p.y - y).toFixed(1)} m up`);
});

test('what the dead leave behind lies where it can be reached', () => {
  const m = arena(['nyx', 'maren'], { map: 'island', items: [{}, { ember_vial: 1, trail_boots: 1, iron_scale: 1 }] });
  const h = m.world.colliders.find((c) => !c.circle && Math.min(c.hx, c.hz) > 1.5);
  const u = m.players[1];
  put(m, u, h.x + h.hx + 0.5, h.z);
  dropLoot(m, u);
  assert.equal(m.pickups.length, 3);
  for (const k of m.pickups) assert.ok(Math.abs(k.x - h.x) > h.hx || Math.abs(k.z - h.z) > h.hz, 'inside the wall');
});

test('the Warlord grows with the number of players around it and shrinks again', () => {
  const m = solo();
  for (const p of m.players) p.dropping = false;
  const u = spawnMonster(m, 'warlord', 0, 0, null);
  m.players.forEach((p, i) => ((p.x = i < 4 ? 5 : 300), (p.z = 0)));
  const hp = u.maxHp;
  updateCamps(m);
  assert.ok(Math.abs(u.maxHp - hp * 2.8) < 1);
  for (const p of m.players) p.x = 300;
  updateCamps(m);
  assert.ok(Math.abs(u.maxHp - hp) < 1);
});

test('late circles fill their chests again', () => {
  const m = solo();
  m.opened.fill(1);
  m.storm.phase = 1;
  m.storm.state = 'shrink';
  m.storm.t = 0.01;
  run(m, 0.1);
  assert.equal(m.storm.phase, 2);
  assert.ok(m.opened.some((v) => !v));
});

test('a spectator sees the end and then follows whoever won', () => {
  const m = solo();
  run(m, 6);
  const [me, a, b] = m.players;
  m.die(me, a);
  me.deadT = 3;
  assert.equal(m.viewOf(me), a);
  m.die(a, b);
  assert.equal(m.viewOf(me), a);
  m.time += 1.6;
  assert.equal(b.life, LIFE.ALIVE);
  assert.equal(m.viewOf(me), b);
});

test('holding the jump key is never corrected', async () => {
  const { Motor } = await import('../public/shell/motor.js');
  const { CONTROL, MOTOR } = await import('../public/shell/layouts.js');
  for (const [lag, fps] of [[0, 60], [0.05, 30], [0.1, 144]]) {
    const down = [];
    const up = [];
    let now = 0;
    const m = arena(['kestrel', 'maren'], { human: [true, false], send: (i, q) => down.push([now + lag, structuredClone(q)]) });
    const p = m.players[0];
    const motor = new Motor((q) => up.push([now + lag, structuredClone(q)]));
    motor.begin(m.world, p.id);
    m.teleport(p, -60, m.world.groundAt(-60, 30, 1e3), 30);
    const c = new Float64Array(CONTROL.SIZE);
    const out = new Float64Array(MOTOR.SIZE);
    c[CONTROL.ACTIVE] = 1;
    c[CONTROL.AZ] = 9;
    let next = 0.05;
    let hops = 0;
    let before = 0;
    for (let i = 0; i < fps * 20; i++) {
      now += 1 / fps;
      while (down.length && down[0][0] <= now) {
        const q = down.shift()[1];
        if (q.t === 'move') motor.onMove(q);
        else if (q.t === 'snap') motor.onSnapshot(q);
      }
      c[CONTROL.JUMP] = now > 1 ? 1 : 0;
      c[CONTROL.MX] = Math.sin(now / 2);
      c[CONTROL.MZ] = Math.cos(now / 2);
      motor.step(1 / fps, c, out);
      if (motor.state.vy > 3 && before <= 0) hops++;
      before = motor.state.vy;
      while (up.length && up[0][0] <= now) m.handle(p.id, up.shift()[1]);
      if (now >= next) {
        next += 0.05;
        m.tick();
      }
    }
    assert.ok(hops > 10, `${hops} hops`);
    assert.equal(p.rejects, 0, `${p.rejects} corrections, lag ${lag}, ${fps} fps`);
  }
});

test('a Warlord whose challengers died next to it heals and shrinks', () => {
  const m = arena(['warden', 'maren', 'nyx'], { mode: undefined });
  const u = spawnMonster(m, 'warlord', 0, 0, null);
  const hp = u.maxHp;
  m.players.forEach((p, i) => put(m, p, 3 + i, 0));
  updateCamps(m);
  assert.ok(u.maxHp > hp * 2);
  u.hp = u.maxHp * 0.3;
  u.state = 3;
  for (const p of m.players) put(m, p, 90, 90);
  run(m, 20, () => m.time % 1 < 0.05 && updateCamps(m));
  assert.ok(Math.abs(u.maxHp - hp) < 1 && u.hp >= u.maxHp - 1, `${u.hp} of ${u.maxHp}, state ${u.state}`);
});

test('running into a push with a gap between reports is judged by their real speed', () => {
  const m = arena(['kestrel', 'maren'], { human: [true, false], send: () => {} });
  const p = m.players[0];
  p.rvx = 6;
  p.rvz = -2;
  p.push = { id: 0, x: 12, y: 0, z: 0, at: m.time - 2, from: null, end: 0 };
  p.fresh = false;
  m.tick(); // no report in this tick
  assert.deepEqual([p.push.from.vx, p.push.from.vz, p.vx], [6, -2, 0], 'judged by the speed they really had');
});

test('an ability holds four upgrades of any tier, one of them Legendary, and a full one swaps', () => {
  const m = arena(['warden', 'blackjack']);
  const [p, b] = m.players;
  const take = (...a) => takeUpgrade(m, p, 0, ...a);
  const have = () => upgradeCodes(p).map((c) => c.split(':').slice(1).join(':')).join(' ');
  assert.ok(take(4, 0) && take(1, 2) && take(1, 0), 'two of one tier');
  assert.ok(!take(1, 0), 'nothing twice');
  assert.ok(!take(4, 1), 'a second Legendary');
  assert.ok(take(1, 1) && have() === '1:0 1:1 1:2 4:0', 'sorted, whatever the order');
  assert.ok(!take(3, 0), 'full');
  assert.ok(take(3, 0, { t: 1, o: 1 }) && take(4, 1, { t: 4, o: 0 }));
  assert.ok(!take(2, 0, { t: 1, o: 1 }), 'it can only give up what it has');
  assert.equal(have(), '1:0 1:2 3:0 4:1');
  p.level = 20;
  const open = openUpgrades(p).filter((o) => o.slot === 0);
  assert.ok(!open.some((o) => o.tier === 1), 'a Common does not replace a Common');
  assert.deepEqual(open.find((o) => o.tier === 4).over, [{ t: 4, o: 1 }], 'a Legendary replaces the Legendary');
  // the choice of what goes
  const say = (over) => pick(m, p, 7, 0, over);
  p.offer = { id: 7, cards: [{ slot: 0, tier: 3, option: 1, over: [{ t: 1, o: 0 }, { t: 1, o: 2 }] }] };
  assert.ok(!say(2) && p.offer, 'no such choice');
  assert.ok(say(1) && have() === '1:0 3:0 3:1 4:1');
  // playing cards leave the deck with the upgrade that brought them
  const n = b.deck.all.length;
  const [t, o] = [1, 2, 3].flatMap((x) => [0, 1, 2].map((y) => [x, y])).find(([x, y]) => b.abilities[0].upgrades[x][y].mods.cards);
  takeUpgrade(m, b, 0, t, o);
  assert.ok(b.deck.all.length > n);
  b.upgrades[0] = [];
  rebuildSpecs(b);
  syncDeck(m, b);
  assert.equal(b.deck.all.length, n);
});

test('two players fall on the same spot: no item lies on another', () => {
  const m = arena(['kestrel', 'maren', 'rivet'], { seed: 9 });
  m.pickups.length = 0;
  for (const p of m.players.slice(0, 2)) {
    p.items.clear();
    for (const id of ITEM_IDS.slice(0, 3)) p.items.set(id, 1);
    put(m, p, 5, 5);
    dropLoot(m, p);
  }
  const k = m.pickups;
  assert.equal(k.length, 6);
  for (let i = 0; i < 6; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(k[i].x - k[j].x, k[i].z - k[j].z) > 0.9, 'two items on one spot');
});
