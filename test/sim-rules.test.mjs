// Rules between players: what the server lets a client do, helping a teammate up, fights that end in the same tick,
// the 1v1 and watching others.
import assert from 'node:assert/strict';
import { ITEMS, CHAR_IDS } from '../shared/data/index.js';
import { applyStatus, hurt } from '../server/game/combat.js';
import { pick, queueOffer } from '../server/game/offers.js';
import { BTN, DT, LIFE, MODES, arena, direct, near, put, run } from './arena.mjs';

// ---- a client that lies about its movement ---------------------------------------------------------------------
function liar() {
  const m = arena(['kestrel', 'maren'], { human: [true, false], seed: 4 });
  const [p, other] = m.players;
  put(m, other, -40, -40);
  let seq = 0;
  const say = (x, y, z, btn = 0) => m.handle(1, { t: 'input', seq: ++seq, x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, btn, ax: x, ay: y + 1, az: z + 20 });
  const step = (x, y, z, btn) => {
    say(x, y, z, btn);
    m.tick();
    p.ackedMove = p.moveSeq; // it does confirm everything, as an honest client would
  };
  for (let i = 0; i < 20; i++) step(p.x, p.y, p.z);
  p.rejects = 0;
  return { m, p, other, step };
}
const ground = (m, x, z) => m.world.groundAt(x, z, 1e3);
{ // hovering
  const { m, p, step } = liar();
  const g = p.y;
  let air = 0;
  let y = g;
  for (let i = 0; i < 200; i++) {
    y = Math.min(g + 3, y + 0.35);
    step(p.x, y, p.z);
    if (p.y > g + 0.5) air += DT;
    else if (p.rejects) y = p.y;
  }
  assert.ok(air < 4, `hovering at 3 m: ${air.toFixed(1)} of 10 s in the air`);
  assert.ok(p.rejects > 0);
}
{ // a slow glide from the top of a jump
  const { p, step } = liar();
  const g = p.y;
  let air = 0;
  for (let i = 0; i < 80 && !p.rejects; i++) {
    const y = i < 10 ? g + 0.3 * i : g + 3 - (i - 10) * 0.05;
    step(p.x, Math.max(g, y), p.z);
    if (p.y > g + 0.3) air += DT;
  }
  assert.ok(p.rejects > 0 && air < 1.7, `gliding: ${air.toFixed(2)} s`);
}
{ // walking on while rooted
  const { m, p, other, step } = liar();
  for (let i = 0; i < 10; i++) step(p.x - 0.35, ground(m, p.x - 0.35, p.z), p.z);
  const x = p.x;
  applyStatus(m, p, 'root', 2, -1, other);
  for (let i = 0; i < 38; i++) step(p.x - 0.4, ground(m, p.x - 0.4, p.z), p.z);
  assert.ok(x - p.x < 3.5, `rooted for 2 s: moved ${(x - p.x).toFixed(1)} m`);
}
{ // sprinting while shooting
  const { m, p, step } = liar();
  const legal = p.stats.speed;
  let z = 0;
  let from = 0;
  for (let i = 0; i < 100; i++) {
    const k = Math.floor(i / 25) % 2 ? -1 : 1;
    const x = p.x - k * legal * 1.38 * DT;
    const px = p.x;
    step(x, ground(m, x, p.z), p.z, BTN.PRIMARY);
    if (i >= 20) {
      z += Math.abs(p.x - px);
      from += DT;
    }
  }
  assert.ok(z / from < legal * 1.16, `${(z / from).toFixed(1)} m/s while shooting, ${legal} allowed`);
}
{ // standing still through a knockback
  const { m, p, step } = liar();
  const x = p.x;
  m.impulse(p, -15, 5, 0);
  for (let i = 0; i < 30; i++) step(p.x, p.y, p.z);
  assert.ok(x - p.x > 1.5, `pushed anyway: ${(x - p.x).toFixed(1)} m`);
}
{ // holes of 0.8 s in the connection of somebody who walks are fine
  const { m, p, step } = liar();
  let x = p.x;
  let moved = 0;
  for (let i = 0; i < 300; i++) {
    const k = Math.floor(i / 60) % 2 ? -1 : 1;
    const nx = x - k * p.stats.speed * DT * 0.98;
    moved += Math.abs(nx - x);
    x = nx;
    if (i % 50 >= 34) m.tick();
    else step(x, ground(m, x, p.z), p.z);
  }
  assert.ok(moved > 80 && p.rejects === 0, `${p.rejects} corrections`);
}

// ---- helping somebody up ---------------------------------------------------------------------------------------------
const squad = (o = {}) => {
  const m = arena(['maren', 'maren', 'maren', 'maren'], { teams: [0, 0, 1, 1], mode: { ...MODES.squad, map: 'arena', players: 4, teamSize: 2 }, ...o });
  const [a, b, foe, far] = m.players;
  put(m, a, 0, 0);
  put(m, b, 1.5, 0);
  put(m, foe, 30, 0);
  put(m, far, 40, 0);
  return { m, a, b, foe };
};
const downed = (m, b, foe) => {
  m.fatal(b, foe, 0, 0, false);
  assert.equal(b.life, LIFE.DOWNED);
};
const revive = (hits) => {
  const { m, a, b, foe } = squad();
  downed(m, b, foe);
  a.input.btn = BTN.INTERACT;
  let t = 0;
  while (b.life === LIFE.DOWNED && t < 25) {
    if (hits && Math.round(t / DT) % 20 === 10 && t < hits) hurt(m, foe, a, 1, direct());
    m.tick();
    t += DT;
  }
  return { t, b, m, a, foe };
};
{
  const calm = revive(0);
  assert.ok(near(calm.t, 4, 0.05), `undisturbed ${calm.t.toFixed(2)} s`);
  const once = revive(2);
  assert.ok(near(once.t, 6, 0.03), `hits after 0.5 and 1.5 s: ${once.t.toFixed(2)} s`); // each undoes what there was and stops it for 0.5 s
  const shot = revive(99);
  assert.ok(shot.b.life !== LIFE.ALIVE, 'nobody gets up while a bullet lands every second');
  assert.ok(shot.m.log.some((e) => e.s === 'interrupt'), 'and the client is told why');
  // getting up: one second in which nothing hurts, unless you attack
  const { m, b, foe } = calm;
  const h = b.hp;
  hurt(m, foe, b, 20, direct());
  assert.equal(b.hp, h, 'safe for a moment');
  run(m, 1.1);
  hurt(m, foe, b, 5, direct());
  assert.ok(b.hp < h, 'and then no more');
}
{ // bleeding stops while being helped, and every knock-down leaves less time
  const { m, a, b, foe } = squad();
  downed(m, b, foe);
  b.bleedT = 2;
  a.input.btn = BTN.INTERACT;
  run(m, 4.2);
  assert.equal(b.life, LIFE.ALIVE, 'two seconds left are enough');
  a.input.btn = 0;
  const times = [];
  for (let i = 0; i < 3; i++) {
    run(m, 1.2);
    downed(m, b, foe);
    times.push(Math.round(b.bleedT));
    a.input.btn = BTN.INTERACT;
    run(m, 4.2);
    a.input.btn = 0;
  }
  assert.deepEqual(times, [25, 15, 15]);
}

// ---- two fighters who kill each other in the same tick ------------------------------------------------------------------
{
  const won = [0, 0];
  for (const char of CHAR_IDS) {
    for (let s = 1; s <= 10; s++) {
      const m = arena([char, char], { seed: s * 7919 + CHAR_IDS.indexOf(char) * 104729 });
      const [a, b] = m.players;
      a.hp = b.hp = 5;
      a.brain.think = () => hurt(m, a, b, 20, direct());
      b.brain.think = () => hurt(m, b, a, 20, direct());
      run(m, 0.2);
      const w = m.players.findIndex((p) => p.place === 1 || p.life === LIFE.ALIVE);
      if (w >= 0) won[w]++;
    }
  }
  const all = won[0] + won[1];
  assert.ok(!all || Math.abs(won[0] - won[1]) < all * 0.45, `equal trades: first ${won[0]}, second ${won[1]}`);
}

// ---- 1v1 -------------------------------------------------------------------------------------------------------------------
const duel = () => {
  const sent = [];
  const m = arena(['warden', 'warden'], { mode: MODES.duel, map: 'arena', human: [true, false], send: (id, msg) => sent.push(JSON.parse(JSON.stringify(msg))) });
  return { m, sent };
};
const toFight = (m) => {
  for (let i = 0; i < 2000 && m.phase !== 'fight'; i++) {
    const [p] = m.players;
    if (p.offer) pick(m, p, p.offer.id, 0);
    m.tick();
  }
  assert.equal(m.phase, 'fight');
};
{
  const { m, sent } = duel();
  toFight(m);
  const [a, b] = m.players;
  const round = m.round;
  a.items.delete('undying_ember');
  b.items.delete('undying_ember');
  Object.assign(a, { ward: { until: 1e9, r: 2, n: 9 }, twice: { slot: 0, until: 1e9, mul: 1 }, imbues: [], follows: [1], hushT: 1e9, heavyT: 1e9 });
  const think = b.brain.think;
  b.brain.think = () => {
    // both blows land in the same tick
    hurt(m, a, b, 1e4, direct());
    hurt(m, b, a, 1e4, direct());
    b.brain.think = think;
  };
  m.tick();
  assert.ok(a.life === LIFE.DEAD && b.life === LIFE.DEAD);
  for (let i = 0; i < 400 && m.round === round && m.phase !== 'fight'; i++) m.tick();
  run(m, 0.2);
  assert.deepEqual(m.score, [0, 0], 'nobody gets the point');
  assert.ok(!a.ward && !a.twice && !a.imbues && !a.follows && !a.hushT && !a.heavyT, 'nothing of the last round is left');
  toFight(m);
  assert.equal(m.round, round, 'the round is played again');
  assert.ok(sent.some((q) => q.t === 'round' && q.last === 'draw'));
  // the cards of the other side
  const r = sent.filter((q) => q.t === 'round' && q.phase === 'fight').pop();
  assert.deepEqual(r.foeItems, [...b.items.keys()]);
  assert.ok(r.foeItems.length === 1 && r.foeItemCount[0] === 1 && r.foeUpgrades.length + r.foeBoosts.length >= 1);
}
{ // whoever is behind drafts better cards
  const rare = (score) => {
    let n = 0;
    for (let s = 1; s <= 60; s++) {
      const m = arena(['warden', 'warden'], { mode: MODES.duel, map: 'arena', seed: s });
      m.score = score;
      const [p] = m.players;
      p.offer = null;
      p.offerQueue.length = 0;
      for (let i = 0; i < 3; i++) queueOffer(m, p, 'item');
      while (p.offer) {
        for (const c of p.offer.cards) {
          assert.ok(!ITEMS[c.id].br, `${c.id} is no use in a duel`);
          n += c.tier;
        }
        pick(m, p, p.offer.id, 0);
      }
    }
    return n;
  };
  const even = rare([0, 0]);
  const behind = rare([0, 3]);
  assert.ok(behind > even * 1.08, `${even} -> ${behind}`);
}

// ---- watching a teammate -------------------------------------------------------------------------------------------------------
{
  const sent = [];
  const m = arena(['maren', 'warden', 'nyx', 'cinder'], { teams: [0, 0, 1, 2], items: [{}, { titan_engine: 2 }], human: [true, false, false, false], level: 3, mode: { ...MODES.squad, map: 'arena', players: 4, teamSize: 2 }, send: (id, msg) => sent.push(msg) });
  const [me, mate, , ] = m.players;
  me.items.set('coil_spring', 1);
  m.die(me, null);
  run(m, 5);
  const t = sent.filter((q) => q.t === 'target').pop();
  assert.ok(t, 'a target message arrives');
  assert.equal(t.id, mate.id);
  assert.deepEqual([t.items, t.itemCount, t.level, t.maxHp, t.scope, t.count], [['titan_engine'], [2], 3, mate.maxHp, 'team', 1]);
  assert.ok(t.charges.length === 4 && t.cd.length === 4 && t.hp > 0);
}
console.log('sim-rules: movement checks, revives, equal trades, duel draws and drafts, spectating ok');

{ // whoever falls is told by whom, with what, and how close it was
  const sent = [];
  const m = arena(['warden', 'nyx'], { human: [true, false], send: (pid, msg) => sent.push(msg) });
  const [me, foe] = m.players;
  hurt(m, foe, me, 30, { slot: 1 });
  hurt(m, foe, me, 12, { slot: 0 });
  me.hp = 1;
  hurt(m, foe, me, 50, { slot: 0 });
  m.tick();
  const f = sent.find((q) => q.t === 'fallen');
  assert.equal(f.by, foe.name);
  assert.equal(f.what[0], foe.abilities[1].name);
  assert.equal(f.what.length, 2);
  assert.ok(f.dmg[0] >= f.dmg[1] && f.hp > 0);
}
