// The rest of Blackjack's kit: what every roll does, the house limit, upgrades, items, and computer players.
import assert from 'node:assert/strict';
import { ABILITIES, CHARACTERS, defaultLoadout } from '../shared/data/index.js';
import { HOUSE_LIMIT } from '../server/game/combat.js';
import { resetDeck } from '../server/game/deck.js';
import { readDice, readReels } from '../server/game/luck.js';
import { Match } from '../server/game/match.js';
import { takeUpgrade } from '../server/game/offers.js';
import { BTN, LIFE, aim, arena, put, run } from './arena.mjs';

const KIT = CHARACTERS.blackjack.abilities;
const BTNS = [BTN.PRIMARY, BTN.SECONDARY, BTN.UTILITY, BTN.SPECIAL];
const weakest = Object.values(CHARACTERS).reduce((a, b) => (b.hp < a.hp ? b : a)).id;
// ups: ['name of upgrade id', ...] of the abilities he carries. rolls: { '1,6': [...] } = the next results of rng.int(1, 6);
// after the list, or with a function, chance goes on by itself.
function table(o = {}) {
  const loadout = KIT.map((l, s) => l[(o.alt || '0000')[s]].id);
  const m = arena(['blackjack', o.foe || 'warden'], { level: o.level || 1, seed: o.seed, loadouts: [loadout], items: [o.items || {}] });
  const [me, foe] = m.players;
  m.giveXp = () => {};
  for (const id of o.ups || []) {
    let done = false;
    me.abilities.forEach((a, s) => {
      for (const t in a.upgrades) a.upgrades[t].forEach((u, i) => u.id === id && (done = takeUpgrade(m, me, s, +t, i) || done));
    });
    assert.ok(done, `upgrade ${id}`);
  }
  put(m, foe, o.far || 8, 0);
  resetDeck(m, me);
  foe.stats.regen = 0;
  me.stats.regen = 0;
  if (!o.crits) me.stats.crit = -99;
  const lists = o.rolls || {};
  const int = m.rng.int.bind(m.rng);
  m.rng.int = (a, b) => {
    const q = lists[`${a},${b}`];
    return typeof q === 'function' ? q() : q && q.length ? q.shift() : int(a, b);
  };
  // the enemy never falls, but keeps his real maximum health
  const use = (slot, secs, each) => {
    const before = me.damage;
    run(m, secs, (i) => {
      foe.hp = 1e6;
      if (!o.free) put(m, foe, o.far || 8, 0);
      aim(me, foe, i === 0 ? BTNS[slot] : 0);
      if (each) each(i);
    });
    return (me.damage - before) / me.dmg;
  };
  return { m, me, foe, use, fx: (s) => m.log.filter((q) => q.s === s) };
}
const about = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a.toFixed(2)}, expected ${b}`);
const WARDEN = 1 - (CHARACTERS.warden.armor || 0);

// ---- dice ---------------------------------------------------------------------------------------------------------
{
  assert.deepEqual(readDice([6, 6], {}), { total: 12, doubles: true, jackpot: true });
  assert.deepEqual(readDice([3, 3], {}), { total: 6, doubles: true, jackpot: false });
  assert.deepEqual(readDice([3, 4], { natural: true }).jackpot, true);
  const hit = (a, b, o = {}) => table({ far: 6, rolls: { '1,6': [a, b, 1] }, ...o }).use(1, 2);
  about(hit(1, 2), 1.75 * WARDEN, 0.1, 'a total of 3');
  about(hit(5, 6), 3.75 * WARDEN, 0.15, 'a total of 11');
  about(hit(1, 1), 1.5 * 1.45 * WARDEN, 0.15, 'snake eyes burst twice');
  assert.ok(hit(6, 6) > hit(5, 6) * 1.6, 'a double six is the jackpot');
  assert.ok(hit(1, 2) > 1, 'a bad throw still does something');
  const t = table({ ups: ['insure'], rolls: { '1,6': [1, 2, 5, 6] } });
  t.use(1, 3);
  assert.equal(t.fx('dice').length, 2, 'Insurance throws again');
  assert.ok(t.me.barrier > 0);
}

// ---- coin -----------------------------------------------------------------------------------------------------------
{
  const shot = (side, ups = []) => {
    const t = table({ alt: '0100', far: 10, ups });
    t.me.luck.coin = [{ a: side, b: side }];
    t.me.hp = t.me.maxHp * 0.5;
    const dealt = t.use(1, 1.5);
    return { dealt, healed: t.me.hp / t.me.maxHp - 0.5, cd: t.me.cds[1], fx: t.fx('coin') };
  };
  const heads = shot(1);
  const tails = shot(2);
  about(heads.dealt, 2.5 * WARDEN, 0.1, 'heads');
  about(tails.dealt, 1.8 * WARDEN, 0.1, 'tails strikes twice');
  about(tails.healed, 0.09, 0.01, 'and heals');
  assert.ok(tails.cd < heads.cd - 2, 'and comes back sooner');
  assert.equal(heads.fx[0].v, 1);
  assert.equal(tails.fx[0].v, 2);
  const edge = shot(3, ['edge']);
  assert.ok(edge.dealt > heads.dealt * 1.5 && edge.healed > 0.08, 'on its edge: both');
}

// ---- tricks: never the same twice, all of them come up --------------------------------------------------------------------
{
  const t = table({ ups: ['tricks'] });
  const seen = new Set();
  let last = '';
  for (let i = 0; i < 60; i++) {
    t.me.cds[2] = 0;
    t.me.charges[2] = 1;
    t.me.charges[1] = 0;
    t.me.cds[1] = 5;
    put(t.m, t.me, 0, 0);
    t.use(2, 0.3);
    assert.notEqual(t.me.luck.trick, last, 'never twice in a row');
    last = t.me.luck.trick;
    seen.add(last);
  }
  assert.equal(seen.size, 6, [...seen].join());
}

// ---- reels ----------------------------------------------------------------------------------------------------------------
{
  assert.equal(readReels([0, 0, 4]).best, 3, 'a Star completes a pair');
  assert.equal(readReels([4, 4, 4]).best, 3);
  assert.equal(readReels([0, 1, 2]).best, 1);
  const spin = (a, b, c, o = {}) => table({ rolls: { '0,3': [a, b, c] }, ...o }).use(3, 3);
  about(spin(0, 0, 0), 7.5 * WARDEN, 0.3, 'three Bombs');
  about(spin(0, 0, 1), (3.6 + 0.75) * WARDEN, 0.3, 'two Bombs and a Heart');
  assert.ok(spin(0, 1, 2) > 2, 'three different ones still do something');
  // chances: one jackpot in 16
  let jack = 0;
  const t = table();
  for (let i = 0; i < 1500; i++) {
    t.me.charges[3] = 1;
    t.me.cds[3] = 0;
    t.use(3, 0.1);
    if (readReels(t.me.luck.lastReels).best === 3) jack++;
    t.m.timers.length = 0;
    t.me.lock = 0;
  }
  assert.ok(jack > 62 && jack < 130, `${jack} jackpots in 1500 spins`);
  const near = table({ ups: ['near'], rolls: { '0,3': [0, 1, 2] } });
  near.use(3, 2);
  assert.ok(near.me.cds[3] < 22 - 2 - 9, 'Near Miss');
}

// ---- hit or stand -----------------------------------------------------------------------------------------------------------
{
  // `hits` = extra presses; cards are numbers 1-13
  const play = (cards, hits, ups = []) => {
    const t = table({ alt: '0001', far: 5, ups, rolls: { '1,13': cards.slice() } });
    t.dealt = t.use(3, 5, (i) => i > 0 && i <= hits * 4 && i % 4 === 0 && (t.me.input.btn = BTN.SPECIAL));
    return t;
  };
  // Loud Table: each of the two cards of the press strikes for 35%, on top of the blast
  const loud = play([5, 6], 0, ['table']).dealt - play([5, 6], 0).dealt;
  assert.ok(loud > 0.7 * 0.85 && loud < 0.7 * 1.15, `Loud Table deals ${loud.toFixed(2)} more with two cards`);
  const stand = play([10, 9], 0);
  assert.equal(stand.fx('stand')[0].x2, 19, 'waits, then stands on 19');
  const blackjack = play([1, 13], 0);
  assert.equal(blackjack.fx('stand')[0].x2, 21, 'an ace is 11');
  about(blackjack.dealt, 6.5 * WARDEN, 0.3, '21');
  assert.ok(blackjack.fx('jackpot').length === 1 && blackjack.dealt > stand.dealt * 1.3);
  const bust = play([10, 6, 9], 1);
  assert.equal(bust.fx('bust').length, 1, '25 is bust');
  about(bust.dealt, 1.8 * WARDEN, 0.2, 'a consolation');
  assert.ok(bust.me.barrier > 0);
  assert.equal(play([10, 6, 1], 1).fx('stand')[0].x2, 17, 'the ace counts 1 where 11 is too much');
  assert.equal(play([10, 6, 9], 1, ['soft']).fx('stand')[0].x2, 17, 'Soft Ace');
  assert.equal(play([2, 2, 2, 2, 2], 3, ['charlie']).fx('jackpot').length, 1, 'five cards are as good as 21');
  assert.equal(play([10, 10, 9], 1, ['roller']).fx('stand')[0].x2, 29, 'High Roller');
  assert.ok(play([10, 10, 9], 1, ['roller']).dealt > stand.dealt * 1.2);
  // out of reach of the blast the cards fly at him instead, for half; within reach never both
  const far = table({ alt: '0001', far: 24, rolls: { '1,13': [10, 9] } });
  about(far.use(3, 4), stand.dealt / 2, 0.15, 'the thrown hand');
  // enemies see the total
  assert.ok(stand.fx('count').every((q) => q.a === stand.me.id && q.v > 0));
  // the button held down draws nothing more
  const held = table({ alt: '0001', far: 5 });
  held.use(3, 1, () => (held.me.input.btn = BTN.SPECIAL));
  assert.ok(held.fx('count').length === 2, 'holding is not pressing');
}

// ---- the house limit: nothing takes a player from full health to the floor alone ------------------------------------------------
{
  const all = (n) => () => n;
  const cases = [];
  for (const s of [0, 1, 2, 3]) for (const ups of [[], ['fourth', 'double'], ['build', 'double', 'chips', 'star']]) cases.push([`reels ${s} ${ups}`, 3, { ups, rolls: { '0,3': all(s) } }]);
  for (const ups of [[], ['third', 'house'], ['third', 'felt', 'rain']]) cases.push([`sixes ${ups}`, 1, { ups, rolls: { '1,6': all(6) } }]);
  for (const ups of [['edge', 'bounce', 'two', 'cascade'], ['streak', 'stakes', 'debt', 'pot']]) cases.push([`coins ${ups}`, 1, { alt: '0100', ups }]);
  for (const ups of [['charlie'], ['shower', 'charlie', 'roller'], ['reach', 'open']]) cases.push([`hand ${ups}`, 3, { alt: '0001', ups, far: 5, rolls: { '1,13': [2, 3, 2, 10, 4] } }]);
  for (const level of [1, 14]) {
    for (const [name, slot, o] of cases) {
      const t = table({ ...o, level, foe: weakest, crits: true, items: {} });
      t.me.stats.crit = 9;
      t.me.luck.rolling = o.ups.includes('build') ? 0.5 : 0;
      const dealt = t.use(slot, 5, (i) => slot === 3 && i % 4 === 0 && i < 16 && (t.me.input.btn = BTN.SPECIAL)) * t.me.dmg;
      assert.ok(dealt > 0, `${name} does something`);
      assert.ok(dealt <= t.foe.maxHp * 0.95, `${name} at level ${level}: ${((100 * dealt) / t.foe.maxHp).toFixed(0)}% of a full health bar`);
    }
  }
  // every card, golden and critical, with everything it sets off
  for (const id in CHARACTERS.blackjack.cards) {
    for (let joke = 0; joke < 6; joke++) {
      if (joke && id !== 'joker') break;
      const t = table({ foe: weakest, crits: true, rolls: { '0,5': all(joke) } });
      const a = KIT.flat().find((q) => Object.values(q.upgrades).flat().some((u) => u.mods.cards[id]));
      if (a) {
        const u = Object.values(a.upgrades).flat().find((q) => q.mods.cards[id]);
        const alt = a.id === KIT[a.slot][1].id ? '0000'.split('').map((v, s) => (s === a.slot ? '1' : v)).join('') : '0000';
        if (alt !== '0000') continue; // the alternates hand out the same cards; tried with the first ability that has them
        for (const k in a.upgrades) a.upgrades[k].forEach((q, i) => q === u && takeUpgrade(t.m, t.me, a.slot, +k, i));
      }
      t.me.stats.crit = 9;
      const d = t.me.deck;
      const card = { uid: 999, id, gold: true };
      d.left = [card, { uid: 998, id: 'hearts_4', gold: false }];
      const dealt = t.use(0, 0.3) * t.me.dmg;
      run(t.m, 2, () => ((t.foe.hp = 1e6), put(t.m, t.foe, 8, 0), aim(t.me, t.foe, 0)));
      const sum = t.me.damage;
      assert.ok(dealt >= 0 && sum > 0, `${id} does something`);
      assert.ok(sum <= t.foe.maxHp * 0.95, `${id} ${joke}: ${((100 * sum) / t.foe.maxHp).toFixed(0)}% of a full health bar`);
    }
  }
  assert.ok(HOUSE_LIMIT < 0.95);
}

// ---- items: faster cooldowns, more charges, echoes -----------------------------------------------------------------------------------
{
  // An echo repeats the roll instead of making a new one, and leaves the deck alone.
  for (const [slot, alt, kind] of [[1, '0000', 'dice'], [1, '0100', 'coin'], [3, '0000', 'reel'], [3, '0001', 'stand']]) {
    const t = table({ alt, items: { echo_bell: 5 }, far: 5 });
    t.m.rng.chance = (q) => q > 0.05 && q < 1; // the bell rings for certain
    const left = t.me.deck.left.length;
    t.use(slot, 5);
    assert.equal(t.me.deck.left.length, left, `${kind}: no card spent`);
    const seen = t.fx(kind);
    if (kind === 'dice') assert.ok(seen.every((q) => q.v === seen[0].v), 'the same dice');
    if (kind === 'coin') assert.ok(seen.every((q) => q.v === seen[0].v), 'the same side');
    if (kind === 'stand') assert.ok(seen.every((q) => q.x2 === seen[0].x2), 'the same total');
  }
  // two charges are two rolls
  const two = table({ ups: ['sleeves'] });
  assert.equal(two.me.charges[2], 2);
  two.use(2, 0.5);
  two.use(2, 0.5);
  assert.equal(two.fx('trick').length, 2);
}

// ---- achievements can be earned -----------------------------------------------------------------------------------------------------------
{
  const t = table();
  run(t.m, 6, () => ((t.foe.hp = 1e6), put(t.m, t.foe, 8, 0), aim(t.me, t.foe, BTN.PRIMARY)));
  assert.ok(t.me.rec.fullDecks >= 1, 'every card of a deck hit');
  const s = table({ rolls: { '1,6': () => 4 } });
  s.use(1, 2);
  assert.ok(s.me.rec.doublesHit >= 1, 'doubles');
  const j = table({ rolls: { '0,3': () => 0 } });
  j.use(3, 2);
  assert.equal(j.me.rec.jackpots, 1, 'a jackpot');
  assert.ok(j.me.rec.deckSize >= 8);
}

// ---- computer players use all of it ----------------------------------------------------------------------------------------------------------
for (const alt of ['0000', '1111']) {
  const loadout = KIT.map((l, s) => l[alt[s]].id);
  const used = [0, 0, 0, 0];
  let shuffled = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const m = new Match({ id: 'bot', mode: 'duel', seed: seed * 71, players: [0, 1].map((i) => ({ id: i + 1, name: `P${i}`, human: false, charId: i ? 'warden' : 'blackjack', loadout: i ? defaultLoadout('warden') : loadout, team: i })) });
    m.start();
    const me = m.players[0];
    const fx = m.fx.bind(m);
    m.fx = (s, ...a) => ((shuffled += s === 'shuffle' && a[0] === me.id), fx(s, ...a));
    let was = me.charges.slice();
    for (let i = 0; i < 2400 && !m.over; i++) {
      m.tick();
      me.charges.forEach((c, k) => (used[k] += c < was[k]));
      was = me.charges.slice();
      assert.ok(Number.isFinite(me.hp) && me.deck.left.length <= me.deck.all.length);
    }
  }
  assert.ok(used.every((n) => n >= 6), `loadout ${alt}: ${used}`);
  assert.ok(shuffled >= 10, `${shuffled} shuffles`);
}
assert.ok(Object.values(ABILITIES).filter((a) => a.id.startsWith('blackjack_')).length === 8 && LIFE.ALIVE !== undefined);
console.log('sim-blackjack-luck: rolls, house limit, items, achievements, bots ok');
