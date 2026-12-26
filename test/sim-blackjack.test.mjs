// Blackjack's deck: the rules its owner set, everything that can get in their way, and what goes over the network.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CARD_IDS, CHARACTERS, defaultLoadout } from '../shared/data/index.js';
import { GOLD_CARD, SNAP, SNAP_STRIDE } from '../shared/protocol.js';
import { buildSnapshot } from '../server/game/snapshot.js';
import { handMsg, resetDeck, shuffleDeck, startReload } from '../server/game/deck.js';
import { applyStatus } from '../server/game/combat.js';
import { clearOffers, pick, queueOffer, takeUpgrade } from '../server/game/offers.js';
import { Match } from '../server/game/match.js';
import { BTN, DT, LIFE, MODES, aim, arena, put, run } from './arena.mjs';

const START = { spades_7: 2, spades_9: 1, hearts_4: 2, clubs_5: 2, diamonds_6: 1 };
const RELOAD = CHARACTERS.blackjack.abilities[0][0].params.reload; // s
const ALT = CHARACTERS.blackjack.abilities.map((l) => l[1].id);
const count = (list) => list.reduce((o, c) => ((o[c.id || c] = (o[c.id || c] || 0) + 1), o), {});
const uids = (list) => list.map((c) => c.uid);
// Blackjack and an enemy who takes everything and dies of nothing.
function table(o = {}) {
  const m = arena(['blackjack', 'warden'], { ...o, loadouts: [o.loadout || defaultLoadout('blackjack')] });
  const [me, foe] = m.players;
  m.giveXp = () => {}; // no level-ups on the side
  put(m, foe, o.far || 8, 0);
  foe.maxHp = foe.hp = 1e7;
  foe.stats.regen = 0;
  return { m, me, foe, d: me.deck };
}
// Every card that leaves the deck, one list per magazine.
function deal(m, me, foe, secs, each) {
  const mags = [[]];
  for (let i = 0; i < secs / DT; i++) {
    aim(me, foe, BTN.PRIMARY);
    if (each) each();
    const old = me.deck.reload > 0;
    let before = me.deck.left.slice();
    m.tick();
    if (old && me.deck.reload <= 0) before = me.deck.all; // shuffled, and dealt from, in the same tick
    for (const c of before) if (!me.deck.left.includes(c)) mags[mags.length - 1].push(c);
    if (me.deck.reload > 0 && mags[mags.length - 1].length) mags.push([]);
  }
  return mags;
}

// ---- 1 and 2: eight cards, basic ones, each with its own effect ------------------------------------------------------
{
  const { d } = table();
  assert.deepEqual(count(d.all), START, 'the starting deck');
  assert.equal(d.all.length, 8);
  assert.deepEqual(count(d.left), START, 'all of it is ready to deal');
  assert.equal(new Set(Object.keys(START).map((id) => JSON.stringify(CHARACTERS.blackjack.cards[id].mods))).size, 5, 'five different effects');
}

// ---- 4 and 5: every copy exactly once per magazine, then a different order ------------------------------------------------
for (const loadout of [defaultLoadout('blackjack'), ALT]) {
  const { m, me, foe, d } = table({ loadout });
  for (const [s, t, o] of [[0, 1, 0], [0, 2, 1], [1, 1, 0], [2, 1, 1], [3, 2, 1]]) assert.ok(takeUpgrade(m, me, s, t, o));
  resetDeck(m, me);
  const orders = [d.order];
  const mags = deal(m, me, foe, 90, () => d.order !== orders[orders.length - 1] && orders.push(d.order));
  assert.ok(mags.length > 6, `${mags.length} magazines`);
  for (const q of mags.slice(0, -1)) {
    assert.equal(q.length, d.all.length, 'a magazine is the whole deck');
    assert.equal(new Set(uids(q)).size, q.length, 'no card twice');
  }
  assert.ok(orders.length >= mags.length - 1, 'every shuffle gives another order');
}
{
  // also when chance would repeat it: a shuffle that leaves everything where it was is done again
  const { m, me, d } = table();
  const shuffle = m.rng.shuffle.bind(m.rng);
  let n = 0;
  const same = d.left.slice();
  m.rng.shuffle = (a) => (n++ < 3 ? same.slice() : shuffle(a));
  shuffleDeck(m, me);
  assert.equal(n, 4, 'three times the old order, then a new one');
}
{
  // all orders are about equally likely: every card is first about as often as any other
  const { m, me, d } = table();
  const first = {};
  for (let i = 0; i < 8000; i++) {
    shuffleDeck(m, me);
    first[d.left[0].uid] = (first[d.left[0].uid] || 0) + 1;
  }
  for (const k in first) assert.ok(first[k] > 850 && first[k] < 1150, `card ${k} is first ${first[k]} times of 8000`);
}

// ---- 3: gained cards stay, one upgrade per tier, and they join the cards that are left ------------------------------------------
{
  const { m, me, foe, d } = table();
  run(m, 1.3, () => aim(me, foe, BTN.PRIMARY));
  const left = d.left.slice();
  assert.ok(left.length > 0 && left.length < 8, 'in the middle of a magazine');
  assert.ok(takeUpgrade(m, me, 0, 1, 0));
  assert.equal(d.all.length, 10);
  assert.equal(d.left.length, left.length + 2, 'both Jacks are among the cards left');
  assert.deepEqual(uids(d.left.filter((c) => c.id !== 'spades_J')), uids(left), 'the others keep their order');
  assert.ok(!takeUpgrade(m, me, 0, 1, 0), 'nothing twice');
  assert.equal(d.all.length, 10, 'and no cards for the second one');
  // the place is random
  const places = new Set();
  for (let s = 1; s < 40; s++) {
    const t = table({ seed: s * 97 });
    takeUpgrade(t.m, t.me, 0, 2, 0);
    places.add(t.d.left.findIndex((c) => c.id === 'hearts_Q'));
  }
  assert.ok(places.size >= 7, `${places.size} different places`);
  // while shuffling: it comes with the new magazine
  startReload(m, me);
  assert.ok(takeUpgrade(m, me, 1, 1, 0));
  assert.equal(d.left.length, 0);
  me.input.btn = 0;
  run(m, RELOAD + 0.2);
  assert.equal(d.left.length, 11);
}
{
  // every upgrade of every ability adds the cards it says, and says what they are
  for (const list of CHARACTERS.blackjack.abilities) {
    for (const a of list) {
      const loadout = defaultLoadout('blackjack');
      loadout[a.slot] = a.id;
      for (const t in a.upgrades) {
        a.upgrades[t].forEach((u, o) => {
          const { m, me, d } = table({ loadout });
          const before = count(d.all);
          assert.ok(takeUpgrade(m, me, a.slot, +t, o));
          assert.ok(Object.keys(u.mods.cards).length > 0, `${u.name} adds a card`);
          for (const id in u.mods.cards) {
            const q = CHARACTERS.blackjack.cards[id];
            assert.equal(count(d.all)[id], (before[id] || 0) + u.mods.cards[id], `${u.name}: ${id}`);
            assert.ok(q.tier === +t || +t === 3, `${u.name} (tier ${t}) brings a card of tier ${q.tier}`);
            if (u.id !== 'royal') assert.ok(u.desc.includes(q.name) && u.desc.includes(q.desc), `${u.name} names ${q.name} and what it does`);
          }
        });
      }
    }
  }
}

// ---- through a whole 1v1: cards of round one are still there in the last, and every round starts with a full deck --------------
{
  const m = new Match({ id: 'bj', mode: 'duel', seed: 5, players: ['blackjack', 'warden'].map((charId, i) => ({ id: i + 1, name: `P${i}`, human: false, charId, loadout: [], team: i })) });
  for (const p of m.players) p.brain = { think() {}, choose: (o) => [Math.max(0, o.cards.findIndex((c) => c.slot >= 0)), 0] };
  m.start();
  const [me, foe] = m.players;
  let had = {};
  let rounds = 0;
  for (let i = 0; i < 20000 && !m.over; i++) {
    if (m.phase === 'fight' && rounds < m.round) {
      rounds = m.round;
      const now = count(me.deck.all);
      for (const id in had) assert.ok(now[id] >= had[id], `round ${rounds} still has ${id}`);
      assert.ok(me.deck.all.length >= 8 + rounds, `round ${rounds}: ${me.deck.all.length} cards`);
      assert.equal(me.deck.left.length, me.deck.all.length, 'a fresh magazine');
      assert.equal(me.deck.reload, 0);
      had = now;
    }
    if (m.phase === 'fight') {
      aim(me, foe, BTN.PRIMARY);
      if (m.phaseT < 90 && m.time % 9 > 8.9) m.fatal(rounds % 2 ? me : foe, rounds % 2 ? foe : me, 0, 0, false);
    }
    m.tick();
  }
  assert.ok(rounds >= 6, `${rounds} rounds`);
}

// ---- same seed, same match ---------------------------------------------------------------------------------------------------------
{
  const play = (seed) => {
    const { m, me, foe, d } = table({ seed, loadout: defaultLoadout('blackjack') });
    for (let t = 1; t <= 4; t++) for (let s = 0; s < 4; s++) takeUpgrade(m, me, s, t, (s + t) % 3);
    const out = [];
    run(m, 30, () => (aim(me, foe, 11), out.push(d.left.map((c) => c.uid).join())));
    return `${out.join('|')} ${foe.hp}`;
  };
  assert.equal(play(42), play(42), 'same seed, same cards, same damage');
  assert.notEqual(play(42), play(43));
}

// ---- reloading ----------------------------------------------------------------------------------------------------------------------
{
  const { m, me, foe, d } = table();
  const time = () => {
    resetDeck(m, me);
    run(m, 0.5, () => aim(me, foe, BTN.PRIMARY));
    aim(me, foe, BTN.RELOAD);
    m.tick();
    assert.ok(d.reload > 0 && d.left.length === 0, 'reloads early');
    let t = DT;
    while (d.reload > 0 && t < 5) {
      aim(me, foe, BTN.PRIMARY | BTN.RELOAD);
      const hp = foe.hp;
      m.tick();
      if (d.reload > 0 && t > 0.8) assert.equal(foe.hp, hp, 'throws nothing meanwhile');
      t += DT;
    }
    me.input.btn = 0;
    run(m, 1);
    return t;
  };
  const plain = time();
  assert.ok(Math.abs(plain - RELOAD - 0.05) < 0.08, `takes ${RELOAD} s (${plain.toFixed(2)})`);
  me.stats.haste = 1.5;
  assert.ok(Math.abs(time() - RELOAD / 1.5) < 0.12, 'attack speed shortens it');
  me.stats.haste = 1;
  // a stunned hand cannot start one; the next press after the stun does
  resetDeck(m, me);
  run(m, 0.5, () => aim(me, foe, BTN.PRIMARY));
  applyStatus(m, me, 'stun', 0.5, 0, foe);
  const kept = d.left.length;
  aim(me, foe, BTN.RELOAD);
  m.tick();
  assert.equal(d.reload, 0, 'not while stunned');
  assert.equal(d.left.length, kept, 'and no card is lost');
  me.input.btn = 0;
  run(m, 0.7);
  aim(me, foe, BTN.RELOAD);
  m.tick();
  assert.ok(d.reload > 0, 'but right after');
  // nothing interrupts it
  startReload(m, me);
  resetDeck(m, me);
  run(m, 0.5, () => aim(me, foe, BTN.PRIMARY));
  startReload(m, me);
  me.input.btn = 0;
  applyStatus(m, me, 'stun', 1, 0, foe);
  applyStatus(m, me, 'root', 1, 0, foe);
  let t = 0;
  while (d.reload > 0 && t < 5) (m.tick(), (t += DT));
  assert.ok(Math.abs(t - RELOAD) < 0.08, `stunned and rooted: still ${RELOAD} s (${t.toFixed(2)})`);
  // a full deck has nothing to reload
  assert.equal(startReload(m, me), false);
  // the button alone throws nothing, and does nothing for anybody else
  aim(foe, me, BTN.RELOAD);
  m.tick();
  assert.equal(foe.deck, null);
}

// ---- echoes and refunds repeat the card, and never take one from the deck -------------------------------------------------------------
{
  const thrown = (items, mastery = false) => {
    const { m, me, foe, d } = table({ items: [items], far: 20 });
    me.mastery = mastery;
    resetDeck(m, me);
    const looks = [];
    const ids = new Set();
    const order = d.left.map((c) => c.id);
    run(m, 6, () => {
      aim(me, foe, m.time < 4.1 && !d.reload ? BTN.PRIMARY : 0);
      for (const q of m.projectiles) if (q.c.card && !ids.has(q.id)) ids.add(q.id), looks.push(q.c.card.id);
    });
    return { looks, order };
  };
  const a = thrown({});
  assert.deepEqual(a.looks, a.order, 'cards come in the order of the deck');
  const b = thrown({ twin_moon: 1 });
  assert.deepEqual(b.looks, b.order.flatMap((id) => [id, id]), 'Twin Moon throws every card a second time');
  const c = thrown({}, true);
  assert.deepEqual(c.looks, [c.order[0], ...c.order], 'with the Mastery the first card is thrown twice');
}
{
  // more attack speed deals the same cards faster
  const { m, me, foe, d } = table({ items: [{}] });
  me.stats.haste = 3;
  let n = 0;
  while (d.left.length && n < 200) {
    aim(me, foe, BTN.PRIMARY);
    const k = d.left.length;
    m.tick();
    assert.ok(k - d.left.length <= 1, 'one at a time');
    n++;
  }
  assert.ok(n * DT < 1.6, `8 cards in ${(n * DT).toFixed(2)} s`);
}

// ---- death, revival, taking over a bot ---------------------------------------------------------------------------------------------------
{
  const m = arena(['blackjack', 'maren', 'warden'], { teams: [0, 0, 1], mode: { ...MODES.duo, map: 'arena', players: 3 } });
  const [me, mate, foe] = m.players;
  put(m, foe, 30, 0);
  takeUpgrade(m, me, 0, 1, 0);
  run(m, 1.5, () => aim(me, foe, BTN.PRIMARY));
  startReload(m, me);
  m.fatal(me, foe, 0, 0, false);
  assert.equal(me.life, LIFE.DOWNED);
  put(m, foe, 50, 40);
  put(m, mate, me.x + 1, me.z);
  run(m, 6, () => (mate.input.btn = BTN.INTERACT));
  assert.equal(me.life, LIFE.ALIVE);
  assert.equal(me.deck.all.length, 10, 'the cards are still his');
  assert.equal(me.deck.left.length, 10, 'and freshly shuffled');
  assert.equal(me.deck.reload, 0);
}
{
  const m = new Match({ id: 'late', mode: 'solo', seed: 9, players: Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: `B${i}`, human: false, charId: 'blackjack', loadout: [] })) });
  for (const p of m.players) p.brain = { think() {}, choose: () => [0, 0] };
  m.start();
  for (const p of m.players) for (let k = 0; k < 6; k++) m.giveXp(p, 200);
  run(m, 4);
  const id = m.replaceBot({ name: 'Late', human: true, charId: 'blackjack', loadout: [], mastery: false });
  const p = m.byPid.get(id);
  assert.equal(p.deck.all.length, 8, 'a newcomer starts with the eight cards');
  let picks = 0;
  while (p.offer && picks < 40) (pick(m, p, p.offer.id, 0), picks++);
  assert.ok(picks >= 3 && p.deck.all.length > 8, `${picks} level-ups to choose, ${p.deck.all.length} cards`);
}

// ---- network ----------------------------------------------------------------------------------------------------------------------------------
{
  const got = [];
  const m = arena(['blackjack', 'warden', 'blackjack'], { human: [true, true, false], send: (id, msg) => got.push([id, JSON.parse(JSON.stringify(msg))]) });
  const [me, other, third] = m.players;
  put(m, other, 8, 0);
  put(m, third, 0, 12);
  takeUpgrade(m, me, 0, 1, 1);
  takeUpgrade(m, me, 1, 2, 1);
  const say = (p, btn) => m.handle(p.pid, { t: 'input', seq: p.ack + 1, x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, yaw: p.yaw, pitch: 0, btn, ax: other.x, ay: other.y + 1, az: other.z });
  const shapes = new Set();
  let hands = 0;
  for (let i = 0; i < 400; i++) {
    say(me, i % 20 < 18 ? 1 : 2 | (i % 40 === 19 ? 8 : 0) | (i % 100 === 58 ? 32 : 0));
    const at = got.length;
    m.tick();
    const mine = got.slice(at).filter((q) => q[0] === me.pid).map((q) => q[1]);
    const theirs = got.slice(at).filter((q) => q[0] === other.pid).map((q) => q[1]);
    assert.ok(!theirs.some((q) => q.t === 'hand' || q.t === 'deck'), 'nobody else gets his cards');
    for (const h of mine.filter((q) => q.t === 'hand')) {
      hands++;
      shapes.add(Object.entries(h).map(([k, v]) => `${k}:${Array.isArray(v) ? 'array' : typeof v}`).join());
      assert.equal(h.next, me.deck.left.length ? me.deck.left[0].id : '', 'his next card');
      assert.equal(h.left, me.deck.left.length);
      assert.equal(h.size, 11);
      assert.equal(h.remain.reduce((a, b) => a + b, 0), h.left, 'what is left, by kind');
      for (const v of Object.values(h)) if (Array.isArray(v)) assert.ok(v.every((q) => typeof q === typeof v[0] && q !== null), 'arrays of one type');
    }
  }
  assert.ok(hands > 20 && hands < 200, `${hands} messages in 20 s: only when something changes`);
  assert.equal(shapes.size, 1, 'always the same fields');
  // no message depends on the order beyond the next card
  const d = me.deck;
  for (const loadout of [defaultLoadout('blackjack'), ALT]) {
    const t = table({ loadout });
    for (let s = 0; s < 4; s++) for (let q = 1; q <= 4; q++) takeUpgrade(t.m, t.me, s, q, (s + q) % 3);
    resetDeck(t.m, t.me);
    run(t.m, 1.6, () => aim(t.me, t.foe, BTN.PRIMARY));
    t.me.input.btn = 0;
    const left = t.d.left;
    assert.ok(left.length > 3, 'cards left to hide');
    const one = JSON.stringify(handMsg(t.me));
    for (let i = 0; i < 30; i++) {
      t.d.left = [left[0], ...t.m.rng.shuffle(left.slice(1))];
      assert.equal(JSON.stringify(handMsg(t.me)), one, 'the hidden order never shows');
    }
  }
  // the contents of the deck, again after a reconnect
  got.length = 0;
  m.resync(me.pid);
  m.tick();
  const deck = got.map((q) => q[1]).find((q) => q.t === 'deck');
  assert.deepEqual(Object.fromEntries(deck.ids.map((id, i) => [id, deck.copies[i]])), count(d.all), 'the deck view');
  assert.ok(got.some((q) => q[1].t === 'hand'), 'and his hand');
  // an offer names the cards it adds
  got.length = 0;
  me.level = 9;
  clearOffers(me);
  queueOffer(m, me, 'upgrade');
  const offer = got.map((q) => q[1]).find((q) => q.t === 'offer');
  for (const c of offer.cards) {
    assert.ok(Array.isArray(c.add) && c.add.length === c.addN.length);
    if (c.slot >= 0) assert.ok(c.add.length > 0 && c.add.every((id) => CHARACTERS.blackjack.cards[id]), `${c.name} says what it adds`);
  }
}
{
  // Whoever watches him after dying sees how much is left, and the card on top.
  for (const team of [0, 1]) {
    const got = [];
    const m = arena(['blackjack', 'maren', 'warden', 'warden'], { teams: [0, team, 2, 3], human: [false, true, false, false], mode: { ...MODES.duo, map: 'arena', players: 4 }, send: (id, msg) => got.push(msg) });
    const [me, dead] = m.players;
    m.giveXp = () => {};
    m.die(dead, me);
    dead.viewId = me.id;
    run(m, 4);
    dead.viewId = me.id;
    run(m, 0.4);
    const t = got.filter((q) => q.t === 'target').pop();
    assert.equal(t.id, me.id);
    assert.equal(t.cards, 8);
    assert.equal(t.deckSize, 8);
    assert.equal(t.nextCard, me.deck.left[0].id, 'the top card lies face up for everybody');
  }
}
console.log('sim-blackjack: deck, reload, echoes, rounds, network ok');

{
  // Every card has a name, a number for the network and a model of its own.
  const cards = CHARACTERS.blackjack.cards;
  assert.deepEqual([...CARD_IDS].sort(), Object.keys(cards).sort());
  assert.equal(new Set(Object.values(cards).map((q) => q.name)).size, CARD_IDS.length);
  for (const id of CARD_IDS) assert.ok(existsSync(new URL(`../public/assets/models/cards/${id}.glb`, import.meta.url)), `no model for ${id}`);
  // Snapshots carry the top card (golden: + 100) and which card a projectile is.
  const { m, me, foe, d } = table();
  const row = (u) => {
    m.tickNo++;
    me.known = new Map();
    const { ents } = buildSnapshot(m, me);
    for (let i = 0; i < ents.length; i += SNAP_STRIDE) if (ents[i] === u.id) return ents.slice(i, i + SNAP_STRIDE);
  };
  const number = (id) => CARD_IDS.indexOf(id) + 1;
  assert.equal(row(me)[SNAP.SIZE], number(d.left[0].id));
  assert.equal(row(foe)[SNAP.SIZE], 0);
  d.left[0].gold = true;
  assert.equal(row(me)[SNAP.SIZE], number(d.left[0].id) + GOLD_CARD);
  d.left[0].gold = false;
  const top = d.left[0].id;
  for (let i = 0; i < 20 && !m.projectiles.length; i++) {
    aim(me, foe, BTN.PRIMARY);
    m.tick();
  }
  assert.equal(row(m.projectiles[0])[SNAP.ANIM], number(top), 'the card that lay on top is the one that flies');
  startReload(m, me);
  assert.equal(row(me)[SNAP.SIZE], 0, 'nothing on top during a shuffle');
}
console.log('sim-blackjack: cards on the deck ok');
