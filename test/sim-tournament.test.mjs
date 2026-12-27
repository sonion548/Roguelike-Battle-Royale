// The knock-out bracket: stages, pits, storms, places, leaving, watching, and what the players are told.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BTN, LIFE, MODES } from '../shared/constants.js';
import { ABILITIES, CHARACTERS } from '../shared/data/index.js';
import { hurt, isHostile } from '../server/game/combat.js';
import { takeUpgrade } from '../server/game/offers.js';
import { Match } from '../server/game/match.js';
import { xpFor } from '../server/progress.js';

const CHARS = Object.keys(CHARACTERS);
function cup(mode, humans = []) {
  const def = MODES[mode];
  const sent = [];
  const done = new Map();
  const players = Array.from({ length: def.players }, (_, i) => ({
    id: i + 1, name: `P${i + 1}`, human: humans.includes(i + 1), charId: CHARS[i % CHARS.length], loadout: [], mastery: false, team: Math.floor(i / def.teamSize),
  }));
  const m = new Match({ id: 'cup', mode, seed: 7, players, send: (pid, msg) => sent.push({ pid, ...msg }), onPlayerDone: (pid, r) => done.set(pid, r), onEnd() {} });
  m.start();
  return { m, sent, done, of: (pid, t) => sent.filter((q) => q.pid === pid && q.t === t) };
}
const until = (m, ok, sec = 200) => {
  for (let i = 0; i < sec * 20 && !m.over; i++) {
    if (ok()) return true;
    m.tick();
  }
  return ok();
};
const kill = (m, p) => {
  p.hp = 0;
  m.die(p, null);
};
const foeTeam = (m, p) => p.fight.teams.find((t) => t !== p.team);

for (const mode of ['cup', 'cup2', 'cup3', 'cup4']) {
  test(`${mode}: a whole bracket of bots`, () => {
    const { m } = cup(mode);
    const n = m.totalTeams;
    assert.ok(n === 8 || n === 16);
    let far = 0;
    until(m, () => {
      if (m.phase === 'fight') for (const p of m.players) if (p.life === LIFE.ALIVE && p.fight && Math.hypot(p.x - p.fight.pit.x, p.z - p.fight.pit.z) > 80) far++;
      return m.winner >= 0;
    }, 900);
    assert.ok(m.winner >= 0, 'somebody wins');
    assert.equal(far, 0, 'nobody leaves their pit');
    assert.ok(m.bracket.every((t) => t >= 0), 'the bracket is full');
    assert.equal(m.bracket.at(-1), m.winner);
    const places = m.teams.map((t) => t.place).sort((a, b) => a - b);
    assert.deepEqual(places, n === 16 ? [1, 2, 3, 3, 5, 5, 5, 5, 9, 9, 9, 9, 9, 9, 9, 9] : [1, 2, 3, 3, 5, 5, 5, 5]);
    for (let at = 0, k = n; k > 1; at += k, k >>= 1) {
      const next = m.bracket.slice(at + k, at + k + k / 2);
      next.forEach((t, i) => assert.ok([m.bracket[at + 2 * i], m.bracket[at + 2 * i + 1]].includes(t), 'only winners go on'));
    }
  });
}

test('the final is in the middle and takes two wins; health and fallen friends come back', () => {
  const { m } = cup('cup2');
  while (m.fights.length > 1) {
    until(m, () => m.phase === 'fight');
    for (const f of m.fights) for (const p of m.teams[f.teams[1]].members) if (p.life !== LIFE.DEAD) kill(m, p);
    const [lost] = m.teams[m.fights[0].teams[0]].members;
    if (m.fights.length === 2) kill(m, lost);
    const { stage } = m;
    until(m, () => m.stage > stage);
    if (m.fights.length === 1) assert.equal(lost.life, LIFE.ALIVE, 'a fallen teammate is back for the next fight');
  }
  assert.deepEqual({ ...m.fights[0].pit }, { x: 0, z: 0 });
  assert.equal(m.fights[0].need, 2);
  const [a, b] = m.fights[0].teams;
  for (const wins of [1, 2]) {
    until(m, () => m.phase === 'fight');
    for (const p of m.teams[b].members) if (p.life !== LIFE.DEAD) kill(m, p);
    until(m, () => m.phase === 'end');
    assert.equal(m.score[a], wins);
    until(m, () => m.phase !== 'end' || m.winner >= 0);
    assert.equal(m.winner >= 0, wins === 2);
  }
  assert.equal(m.teams[b].place, 2);
});

test('both down in the same tick: whoever dealt more damage goes on, exactly one of them', () => {
  const { m } = cup('cup');
  until(m, () => m.phase === 'fight');
  const f = m.fights[0];
  const [a, b] = f.teams.map((t) => m.teams[t].members[0]);
  b.damage = b.damageBefore + 500;
  a.damage = a.damageBefore + 10;
  kill(m, a);
  kill(m, b);
  m.tick();
  assert.equal(f.winner, b.team);
  assert.equal(m.teams[a.team].place, 9);
});

test('every pit has its own storm, and a decided pit is safe', () => {
  const { m, of } = cup('cup', [1]);
  const me = m.byPid.get(1);
  for (const o of [0, 1, 2]) until(m, () => me.offer) && m.handle(1, { t: 'pick', offerId: me.offer.id, index: o % 3, over: 0 });
  until(m, () => m.phase === 'fight');
  const storm = of(1, 'storm').at(-1);
  assert.deepEqual([storm.x, storm.z], [me.fight.pit.x, me.fight.pit.z], 'the storm closes on my own pit');
  kill(m, m.teams[foeTeam(m, me)].members[0]);
  m.tick();
  const last = of(1, 'round').at(-1);
  assert.deepEqual([last.phase, last.last, last.stage], ['wait', 'won', 'Round of 16']);
  assert.ok(last.fights >= 1);
  me.x += 300;
  const { hp } = me;
  for (let i = 0; i < 40; i++) m.tick();
  assert.ok(me.hp >= hp, 'no storm, no damage once it is decided');
});

test('winners who wait may draft early, and get the cards of a stage only once', () => {
  const { m, of } = cup('cup', [1]);
  const me = m.byPid.get(1);
  const choose = () => me.offer && m.handle(1, { t: 'pick', offerId: me.offer.id, index: 0, over: 0 });
  until(m, () => (choose(), m.phase === 'fight'));
  assert.equal(new Set(of(1, 'offer').map((o) => o.offerId)).size, 3);
  kill(m, m.teams[foeTeam(m, me)].members[0]);
  until(m, () => m.stage === 1 || me.offer, 60);
  if (m.stage === 0) assert.equal(me.level, 5, 'the level of the next stage already counts');
  until(m, () => (choose(), m.stage === 1 && m.phase === 'countdown'));
  assert.equal(new Set(of(1, 'offer').map((o) => o.offerId)).size, 6);
});

test('losing: the result comes at once, then you watch those who still fight', () => {
  const { m, done, of } = cup('cup', [1]);
  const me = m.byPid.get(1);
  until(m, () => m.phase === 'fight', 60);
  kill(m, me);
  m.tick();
  assert.equal(done.get(1).place, 9);
  assert.equal(done.get(1).won, false);
  until(m, () => m.viewOf(me) !== me, 10);
  assert.notEqual(m.viewOf(me), me);
  until(m, () => m.stage === 1);
  assert.equal(me.life, LIFE.DEAD, 'out is out');
  assert.equal(of(1, 'round').at(-1).foeTeam, -1);
  assert.ok(until(m, () => m.winner >= 0, 900));
});

test('leaving: the other side goes on, in any phase', () => {
  const { m, done } = cup('cup', [1, 2]);
  const me = m.byPid.get(1);
  const foe = foeTeam(m, me);
  m.handle(1, { t: 'leave' });
  m.tick();
  const f = m.fights.find((q) => q.teams.includes(me.team));
  assert.equal(f.winner, foe, 'gone while drafting');
  assert.equal(done.get(1).place, 9);
  assert.ok(until(m, () => m.stage === 1));
});

test('a teammate who leaves while waiting does not come back, the team plays on', () => {
  const { m } = cup('cup2', [1, 3]);
  const me = m.byPid.get(1);
  until(m, () => m.phase === 'fight', 60);
  for (const p of m.teams[foeTeam(m, me)].members) if (p.life !== LIFE.DEAD) kill(m, p);
  m.tick();
  m.handle(1, { t: 'leave' });
  assert.ok(until(m, () => m.stage === 1));
  assert.equal(me.life, LIFE.DEAD);
  assert.equal(m.teams[me.team].members[1].life, LIFE.ALIVE);
});

test('XP grows with every stage', () => {
  const r = (place, won = false) => xpFor({ mode: 'cup', place, total: 16, won, kills: 0, seconds: 100, level: 3 });
  const list = [r(9), r(5), r(3), r(2), r(1, true)];
  for (let i = 1; i < 5; i++) assert.ok(list[i] > list[i - 1], list.join());
  assert.equal(xpFor({ mode: 'cup', place: 9, total: 16, won: false, kills: 0, seconds: 5, level: 3, left: true }), 0);
  assert.ok(xpFor({ mode: 'cup', place: 9, total: 16, won: false, kills: 0, seconds: 5, level: 3 }) > 0, 'a quick honest loss counts');
});

test('a dead heat in the final is played again with the same cards, and watchers hear the score', () => {
  const { m, of } = cup('cup', [1]);
  const me = m.players[0];
  until(m, () => m.phase === 'fight');
  kill(m, me);
  until(m, () => m.fights.length === 1 && m.phase === 'fight', 600);
  const f = m.fights[0];
  const [a, b] = f.teams.map((t) => m.teams[t].members[0]);
  const cards = () => [a, b].map((p) => p.items.size + p.boosts.size + p.level);
  const before = cards();
  const { round } = m;
  const dead = () => {
    a.damage = a.damageBefore;
    b.damage = b.damageBefore;
    kill(m, a);
    kill(m, b);
    m.tick();
  };
  dead();
  assert.equal(f.draw, true);
  assert.deepEqual(m.fights[0].teams.map((t) => m.score[t]), [0, 0]);
  assert.ok(until(m, () => m.phase === 'fight', 20), 'the fight starts again');
  assert.equal(m.round, round);
  assert.deepEqual(cards(), before);
  assert.ok(a.life === LIFE.ALIVE && b.life === LIFE.ALIVE);
  dead();
  assert.ok(f.winner >= 0, 'only once: then chance decides');
  assert.equal(of(1, 'round').at(-1).finalWins.reduce((x, y) => x + y), 1);
  assert.equal(of(1, 'round')[0].finalWins.length, 0);
});

test('a winner who waits cannot touch the fights of others, nor be touched', () => {
  const { m } = cup('cup');
  until(m, () => m.phase === 'fight');
  const [f, g] = m.fights;
  const [a, b, c] = [f.teams[0], g.teams[0], g.teams[1]].map((t) => m.teams[t].members[0]);
  const o = { slot: 0, crit: false, dot: false, depth: 0, deploy: false, raw: false };
  assert.equal(hurt(m, a, b, 50, o), 0);
  assert.equal(b.hp, b.maxHp);
  assert.ok(!isHostile(m, a, b) && !isHostile(m, b, a) && isHostile(m, b, c));
  assert.ok(!isHostile(m, a, { team: b.team, owner: b, isDeploy: true, dead: false }), 'nor their machines');
  assert.ok(hurt(m, c, b, 5, o) > 0);
});

test('no ability leaves the pit: through the wall, from the very edge, in a pit outside and in the coliseum', () => {
  const jobs = [['cinder', 'cinder_flamestep', 'far'], ['blackjack', 'blackjack_sleight', 'long'], ['beastcaller', 'beastcaller_burrow', '']];
  for (const [char, id, up] of jobs) for (const middle of [false, true]) {
    const ab = ABILITIES[id];
    const loadout = CHARACTERS[char].abilities.map((l) => (l.includes(ab) ? id : l[0].id));
    const m = new Match({ id: 'wall', mode: MODES.cup, seed: 3, send() {}, players: Array.from({ length: MODES.cup.players }, (_, i) => ({ id: i + 1, name: `P${i}`, human: false, charId: char, loadout, mastery: false, team: i })) });
    for (const p of m.players) p.brain = { think() {}, choose: () => [0, 0] };
    m.start();
    for (let i = 0; i < 2400 && m.phase !== 'fight'; i++) m.tick();
    const p = m.players[0];
    if (middle) p.fight.pit = m.world.pits[0];
    const { pit } = p.fight;
    if (up) {
      const at = [1, 2, 3, 4].map((t) => [t, ab.upgrades[t].findIndex((u) => u.id === up)]).find((q) => q[1] >= 0);
      p.level = 20;
      assert.ok(takeUpgrade(m, p, 2, at[0], at[1]));
    }
    for (const a of [0, 1.9, 4]) for (const from of [40, 52]) {
      const [sx, cz] = [Math.sin(a), Math.cos(a)];
      m.teleport(p, pit.x + sx * from, m.world.groundAt(pit.x + sx * from, pit.z + cz * from, 1e3), pit.z + cz * from);
      p.hp = p.maxHp;
      m.tick();
      p.charges[2] = 1;
      p.lock = 0;
      Object.assign(p.input, { ax: p.x + sx * 40, ay: p.y, az: p.z + cz * 40, mx: sx, mz: cz, btn: BTN.UTILITY });
      m.tick();
      Object.assign(p.input, { mx: 0, mz: 0, btn: 0 });
      assert.equal(p.charges[2], 0, `${id} was used`);
      for (let i = 0; i < 30; i++) m.tick();
      assert.ok(Math.hypot(p.x - pit.x, p.z - pit.z) < 55.5, `${id} ${up} ends ${Math.hypot(p.x - pit.x, p.z - pit.z).toFixed(1)} m from the middle`);
    }
  }
});
