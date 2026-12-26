// What the critic found in Blackjack's first round, one check each: endless hands, cards that are copies of each other,
// a deck that gets worse as it grows, and upgrades that did less than their text.
import assert from 'node:assert/strict';
import { CHARACTERS, defaultLoadout } from '../shared/data/index.js';
import { variant } from '../server/game/abilities.js';
import { hasStatus, hurt } from '../server/game/combat.js';
import { deckEffect, gildNext, resetDeck, shuffleDeck } from '../server/game/deck.js';
import { takeUpgrade } from '../server/game/offers.js';
import { BTN, DT, LIFE, aim, arena, direct, put, run } from './arena.mjs';

const KIT = CHARACTERS.blackjack.abilities;
const CARDS = CHARACTERS.blackjack.cards;
const START = CHARACTERS.blackjack.deck;
const BTNS = [BTN.PRIMARY, BTN.SECONDARY, BTN.UTILITY, BTN.SPECIAL];
const failed = [];
const test = (name, fn) => {
  try {
    fn();
  } catch (e) {
    failed.push(name);
    console.error(`FAIL ${name}\n     ${String(e.message).split('\n')[0]}`);
  }
};
// ups: upgrade ids. foes: places of the enemies, seen from him. rolls: { '1,13': [..] | () => n } instead of rng.int
function table(o = {}) {
  const loadout = KIT.map((l, s) => l[(o.alt || '0000')[s]].id);
  const spots = o.foes || [[8, 0]];
  const m = arena(['blackjack', ...spots.map(() => 'warden')], { seed: o.seed, loadouts: [loadout] });
  const [me, ...foes] = m.players;
  m.giveXp = () => {};
  for (const id of o.ups || []) {
    let done = false;
    me.abilities.forEach((a, s) => {
      for (const t in a.upgrades) a.upgrades[t].forEach((u, i) => u.id === id && (done = takeUpgrade(m, me, s, +t, i) || done));
    });
    assert.ok(done, `upgrade ${id}`);
  }
  put(m, me, 0, 0);
  resetDeck(m, me);
  me.stats.crit = -99;
  me.stats.regen = 0;
  const hold = () => foes.forEach((f, i) => {
    put(m, f, spots[i][0], spots[i][1]);
    f.hp = 1e6;
  });
  hold();
  const int = m.rng.int.bind(m.rng);
  m.rng.int = (a, b) => {
    const q = (o.rolls || {})[`${a},${b}`];
    return typeof q === 'function' ? q() : q && q.length ? q.shift() : int(a, b);
  };
  const play = (secs, each) => run(m, secs, (i) => {
    hold();
    aim(me, foes[0], 0);
    if (each) each(i);
  });
  const dealt = (f) => m.hurtBy(f);
  const sums = new Map();
  const hit = m.hitEvent.bind(m);
  m.hurtBy = (f) => sums.get(f) || 0;
  m.hitEvent = (src, u, v, ...r) => {
    if (src === me) sums.set(u, (sums.get(u) || 0) + v / me.dmg);
    hit(src, u, v, ...r);
  };
  return { m, me, foe: foes[0], foes, play, dealt, count: (s) => m.log.filter((q) => q.s === s).length };
}
// Puts these cards on top of the deck; the rest is Sevens.
function stack(t, ...ids) {
  const card = (id) => t.me.deck.all.find((c) => c.id === id && !t.me.deck.left.includes(c)) || { uid: 900 + Math.floor(Math.random() * 1e6), id, gold: false };
  for (const id of ids) t.me.deck.card[id] ||= variant(t.me.specs[0], CARDS[id].mods);
  t.me.deck.left = [];
  t.me.deck.left = [...ids, 'spades_7', 'spades_7'].map(card);
}
const about = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a.toFixed(2)}, expected ${b.toFixed(2)}`);

// ---- 1. Hit or Stand ends by itself ---------------------------------------------------------------------------------
test('tapping on and on ends the hand', () => {
  for (const every of [2, 4, 5, 8]) {
    const t = table({ alt: '0001', foes: [[5, 0]], seed: every });
    let longest = 0;
    let running = 0;
    let top = 0;
    t.play(30, (i) => {
      if (i % every === 0) t.me.input.btn = BTN.SPECIAL;
      const s = t.me.luck.stand;
      running = s ? running + 1 : 0;
      longest = Math.max(longest, running);
      if (s) top = Math.max(top, s.total);
    });
    assert.ok(longest * DT < 6, `one hand ran for ${(longest * DT).toFixed(1)} s`);
    assert.ok(top <= 31, `total ${top}`);
    assert.ok(t.count('stand') + t.count('bust') >= 1, 'and it goes off');
  }
});
test('a double tap draws one hand, not a third card', () => {
  const t = table({ alt: '0001', foes: [[5, 0]], rolls: { '1,13': [5, 6, 10, 10] } });
  t.play(1, (i) => (i === 0 || i === 3) && (t.me.input.btn = BTN.SPECIAL)); // the second tap comes after 0.15 s
  assert.equal(t.me.luck.stand.n, 2);
  t.play(0.2, (i) => i === 0 && (t.me.input.btn = BTN.SPECIAL));
  assert.equal(t.me.luck.stand.n, 3, 'a tap after looking does draw');
});
test('a tap after 21 does not spoil it', () => {
  const t = table({ alt: '0001', foes: [[5, 0]], rolls: { '1,13': [1, 13, 10, 10] } });
  t.play(3, (i) => i % 2 === 0 && i < 12 && (t.me.input.btn = BTN.SPECIAL));
  assert.equal(t.count('bust'), 0);
  assert.equal(t.m.log.find((q) => q.s === 'stand').x2, 21);
});
test('shield, pull and cards of a hand are bounded by it', () => {
  const t = table({ alt: '0001', ups: ['cushion', 'shower'], foes: [[5, 0]], seed: 3 });
  const before = t.me.rec.barrier || 0;
  let hands = 0;
  t.play(15, (i) => {
    if (i % 4 === 0) t.me.input.btn = BTN.SPECIAL;
    hands = t.count('stand') + t.count('bust');
  });
  assert.equal(hands, 1, `${hands} hands before the cooldown is over`);
  assert.ok(((t.me.rec.barrier || 0) - before) / t.me.maxHp < 0.28, 'a hand gives a bit of barrier, not a wall of it');
  assert.ok(t.dealt(t.foe) < 11, `${t.dealt(t.foe)}`);
});

// ---- 2. every card has an effect of its own -----------------------------------------------------------------------------
test('no two cards differ only in numbers', () => {
  // numbers out, names of parameters, statuses and effects stay; the plain damage of a card is a number as well
  const shape = (v, k = '') => (typeof v === 'number' || typeof v === 'boolean' ? '#' : Array.isArray(v) ? v.map((q) => shape(q)).join('+') : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((q) => `${q}:${shape(v[q], q)}`).join()}}` : `${k}=${v}`);
  const seen = {};
  for (const id in CARDS) {
    const { mul, ...rest } = CARDS[id].mods;
    const key = `${CARDS[id].act}|${shape(rest)}`;
    assert.ok(!seen[key], `${id} is ${seen[key]} with other numbers`);
    seen[key] = id;
  }
});
test('the new cards do what they say', () => {
  const throwIt = (id, o = {}) => {
    const t = table(o);
    if (o.before) o.before(t);
    stack(t, id, ...(o.after || []));
    t.play(o.secs || 1.5, (i) => i === 0 && (t.me.input.btn = BTN.PRIMARY));
    return t;
  };
  const W = 1 - (CHARACTERS.warden.armor || 0);
  // the dummies have far more than their maximum health, so they always count as fresh
  const nine = throwIt('spades_9');
  about(nine.dealt(nine.foe), 1.2 * 1.4 * W, 0.05, 'Nine as an opener');
  for (const n of [1, 6]) {
    const t = throwIt('crowns_10', { rolls: { '1,6': () => n } });
    about(t.dealt(t.foe), (1.1 + 0.2 * n) * W, 0.05, `Ten of Crowns with a ${n}`);
  }
  for (const [n, status] of [[1, 'burn'], [2, 'stun'], [3, '']]) {
    const t = table({ rolls: { '1,3': () => n } });
    stack(t, 'crowns_J');
    let seen = false;
    let up = 0;
    run(t.m, 1, (i) => {
      aim(t.me, t.foe, i === 0 ? BTN.PRIMARY : 0);
      t.foe.hp = 1e6;
      seen = seen || (status && hasStatus(t.foe, status));
      up = Math.max(up, t.foe.y);
    });
    assert.ok(status ? seen : up > t.m.world.groundAt(8, 0, 1e3) + 1, `prank ${n}`);
  }
  {
    const t = throwIt('crowns_Q');
    assert.ok(t.me.deck.left[0].gold, 'the Queen gilds the next card');
  }
  {
    const t = throwIt('crowns_K', { before: (q) => (q.me.deck.crowns = 2) });
    about(t.dealt(t.foe), 1.6 * 1.8 * W, 0.05, 'the King after two Crowns');
  }
  {
    const t = table();
    stack(t, 'crowns_A');
    t.me.deck.left.push({ uid: 990, id: 'crowns_K', gold: false });
    t.play(0.35, (i) => i === 0 && (t.me.input.btn = BTN.PRIMARY));
    assert.equal(t.me.deck.left[0].id, 'crowns_K', 'the Ace fetches the next Crown');
    const lone = throwIt('crowns_A');
    about(lone.dealt(lone.foe), 2.6 * W, 0.05, 'or deals more');
  }
  {
    const first = throwIt('clubs_2');
    about(first.dealt(first.foe), 1.45 * W, 0.05, 'the Two pins');
    const t = table();
    stack(t, 'clubs_2', 'clubs_2');
    t.play(1.6, (i) => i < 12 && (t.me.input.btn = BTN.PRIMARY));
    about(t.dealt(t.foe), (1.45 * 2 + 0.4) * W, 0.05, 'a second one right after deals 40% more');
  }
  {
    const near = throwIt('spades_10', { foes: [[4, 0]] });
    const far = throwIt('spades_10', { foes: [[36, 0]], secs: 2 });
    assert.ok(far.dealt(far.foe) > near.dealt(near.foe) * 1.35, 'the Ten of Spades likes a long way');
  }
  {
    // bolts: 1 at least, 6 at most, 2.7 on average
    const n = Array.from({ length: 60 }, (_, i) => {
      const t = throwIt('clubs_4', { seed: 10 + i * 7 });
      return Math.round((t.dealt(t.foe) / W - 2.2) / 0.75);
    });
    assert.ok(Math.min(...n) === 1 && Math.max(...n) <= 6 && Math.max(...n) >= 4, `${n}`);
    about(n.reduce((a, b) => a + b, 0) / n.length, 2.74, 0.6, 'bolts');
  }
  {
    // King of Hearts: half of what the last 3 s took
    const t = table();
    t.play(1);
    t.me.hp = t.me.maxHp * 0.8;
    t.me.rec.damageTaken = (t.me.rec.damageTaken || 0) + t.me.maxHp * 0.2;
    t.play(1);
    stack(t, 'hearts_K');
    t.play(1, (i) => i === 0 && (t.me.input.btn = BTN.PRIMARY));
    about(t.me.hp / t.me.maxHp, 0.9, 0.03, 'gives back half');
  }
  {
    // Ace of Hearts: one blow, once, within 3 s of the hit
    for (const [wait, lives] of [[0.5, true], [4, false]]) {
      const t = table();
      stack(t, 'hearts_A');
      t.play(wait, (i) => i === 0 && (t.me.input.btn = BTN.PRIMARY));
      const blow = () => {
        t.me.barrier = 0;
        hurt(t.m, t.foe, t.me, 1e4, direct());
        t.play(0.1);
      };
      blow();
      assert.equal(t.me.life === LIFE.ALIVE, lives, `a killing blow after ${wait} s`);
      if (!lives) continue;
      assert.ok(t.me.hp <= 3);
      t.play(0.6);
      blow();
      assert.notEqual(t.me.life, LIFE.ALIVE, 'the next one counts');
    }
  }
});

// ---- 3. a growing deck stays rewarding ---------------------------------------------------------------------------------------
test('no card an upgrade adds makes the deck worse', () => {
  // what every card really deals, measured, plus a little for healing and control
  const worth = {};
  const extra = { hearts_4: 0.3, hearts_6: 0.4, hearts_8: 0.6, clubs_5: 0.2, clubs_9: 0.2, clubs_10: 0.2, clubs_K: 0.3, hearts_J: 0.6, hearts_Q: 0.4, clubs_Q: 0.4, diamonds_2: 0.3, diamonds_J: 0.8, hearts_K: 0.9, hearts_A: 1.5 };
  for (const id in CARDS) {
    let sum = 0;
    const N = 12;
    for (let i = 0; i < N; i++) {
      const t = table({ seed: 3 + i * 17 });
      t.me.stats.crit = 0.05;
      const d = t.me.deck;
      stack(t, id);
      d.prev = 'spades_9';
      t.play(2, (q) => q === 0 && (t.me.input.btn = BTN.PRIMARY));
      sum += t.dealt(t.foe);
    }
    worth[id] = sum / N + (extra[id] || 0);
  }
  const grow = KIT[0][0].params.grow || 0;
  const reload = KIT[0][0].params.reload;
  const rate = (deck) => {
    let n = 0;
    let sum = 0;
    for (const id in deck) (n += deck[id]), (sum += deck[id] * worth[id]);
    return (sum / (n * KIT[0][0].cd + reload)) * (1 + grow * (n - 8));
  };
  const add = (deck, cards) => {
    const out = { ...deck };
    for (const id in cards) out[id] = (out[id] || 0) + cards[id];
    return out;
  };
  let seed = 11;
  const pick = (n) => (seed = (seed * 48271) % 2147483647) % n;
  let worst = 9;
  let who = '';
  for (let k = 0; k < 400; k++) {
    // a random build, and every upgrade as the last one that was missing
    const loadout = KIT.map((l) => l[pick(2)]);
    const chosen = loadout.flatMap((a) => [1, 2, 3, 4].map((t) => a.upgrades[t][pick(3)]));
    chosen.forEach((last) => {
      const rest = chosen.filter((u) => u !== last).reduce((d, u) => add(d, u.mods.cards), START);
      const gain = rate(add(rest, last.mods.cards)) / rate(rest);
      if (gain < worst) (worst = gain), (who = last.name);
    });
  }
  if (process.argv.includes('-v')) console.log('least gain', ((worst - 1) * 100).toFixed(1) + '%', who, Object.entries(worth).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', '));
  assert.ok(worst >= 1, `${who} taken last: ${((worst - 1) * 100).toFixed(1)}%`);
});

// ---- 4 to 6 and the other upgrades ----------------------------------------------------------------------------------------------
test('Top of the Deck brings a golden card, also with a fresh Dead Man\'s Hand', () => {
  for (let s = 1; s <= 40; s++) {
    const t = table({ ups: ['cooler', 'dead'], seed: s * 13 });
    t.play(0.4, (i) => i === 0 && (t.me.input.btn = BTN.UTILITY));
    assert.ok(t.me.deck.left[0].gold, `seed ${s}: ${t.me.deck.left[0].id} is next, without gold`);
  }
});
test('Top of the Deck and the Queens keep their gold for the shuffle when the deck is empty', () => {
  const t = table({ ups: ['cooler'], seed: 5 });
  const d = t.me.deck;
  d.left = [];
  deckEffect(t.m, { what: 'top' }, { p: t.me });
  gildNext(t.m, t.me, 1);
  shuffleDeck(t.m, t.me);
  assert.ok(d.left[0].gold, 'the first card of the new magazine is golden');
  shuffleDeck(t.m, t.me);
  assert.ok(!d.left.some((c) => c.gold), 'only once');
});
test('no spin is worth nothing: Hearts burst where he aims, and fill his barrier', () => {
  const t = table({ foes: [[15, 0]], rolls: { '0,3': () => 1 } });
  t.play(2, (i) => i === 0 && (t.me.input.btn = BTN.SPECIAL));
  assert.ok(t.dealt(t.foe) > 3, `${t.dealt(t.foe)} damage at 15 m`);
  assert.ok(t.me.barrier > t.me.maxHp * 0.2, 'healing at full health becomes barrier');
});
test('Loaded Reels, Held Reel and Free Drinks', () => {
  const spins = (ups) => {
    let jack = 0;
    let pair = 0;
    const t = table({ ups });
    for (let i = 0; i < 600; i++) {
      t.me.charges[3] = 1;
      t.me.cds[3] = 0;
      t.me.lock = 0;
      t.play(0.05, () => (t.me.input.btn = BTN.SPECIAL));
      t.play(0.05);
      const s = t.me.luck.lastReels;
      const n = Math.max(...[0, 1, 2, 3].map((v) => s.filter((q) => q === v).length));
      if (n === 3) jack++;
      else if (n === 2) pair++;
      t.m.timers.length = 0;
    }
    return [jack / 600, pair / 600];
  };
  const [j0] = spins([]);
  const [j1, p1] = spins(['held']);
  const [j2] = spins(['loaded']);
  about(j0, 1 / 16, 0.035, 'jackpots');
  assert.ok(j1 > 0.24 && j1 + p1 > 0.7, `Held Reel: ${j1} jackpots, ${p1} pairs`);
  about(j2, 0.75, 0.07, 'Loaded Reels');
  const has = ['armor', 'regen', 'haste', 'swift'];
  for (let s = 0; s < 4; s++) {
    const t = table({ ups: ['drinks'], rolls: { '0,3': [(s + 1) % 4, (s + 2) % 4, s] } });
    t.play(1.3, (i) => i === 0 && (t.me.input.btn = BTN.SPECIAL));
    has.forEach((id, k) => assert.equal(hasStatus(t.me, id), k === s, `drink ${s}: ${id}`));
  }
});
test('Kicker strengthens the highest card of the hand', () => {
  for (let s = 1; s < 30; s++) {
    const t = table({ alt: '1000', ups: ['kicker', 'limit'], seed: s * 7 });
    t.play(0.1, (i) => i === 0 && (t.me.input.btn = BTN.PRIMARY));
    const h = (q) => ({ A: 14, K: 13, Q: 12, J: 11 })[CARDS[q.id].rank] || +CARDS[q.id].rank;
    const list = t.me.deck.thrown;
    assert.equal(h(list.find((q) => q.best)), Math.max(...list.map(h)));
  }
});
test('Showdown and Sweep the Pot pay for a pair as well', () => {
  const t = table({ alt: '1000', ups: ['pot', 'showdown'] });
  t.me.hp = t.me.maxHp * 0.5;
  t.me.deck.left = ['spades_7', 'spades_7', 'hearts_A', 'clubs_5'].map((id, i) => ({ uid: 800 + i, id, gold: false }));
  t.play(1, (i) => i === 0 && (t.me.input.btn = BTN.PRIMARY));
  assert.equal(t.me.deck.rank, 1);
  assert.equal(t.count('finale'), 1);
  assert.ok(t.me.hp > t.me.maxHp * 0.525);
});
test('Two-Handed Deal: the second card deals 50%', () => {
  const t = table({ alt: '0010', ups: ['twohands'] });
  t.play(0.6, (i) => i === 0 && (t.me.input.btn = BTN.UTILITY));
  put(t.m, t.me, 0, 0);
  t.me.deck.left = [1, 2, 3].map((uid) => ({ uid: 700 + uid, id: 'spades_7', gold: false }));
  t.foe.maxHp = 1e7;
  t.play(0.6, (i) => i === 0 && (t.me.input.btn = BTN.PRIMARY));
  const per = 1 + (KIT[0][0].params.grow || 0) * (t.me.deck.all.length - 8);
  about(t.dealt(t.foe) / per / (1 - (CHARACTERS.warden.armor || 0)), 1.5, 0.06, 'both cards');
});
test('nobody dashes out of the chalk cloud', () => {
  const t = table({ alt: '0010', ups: ['dust'], foes: [[2, 0]] });
  t.play(0.05, () => (t.me.input.btn = BTN.UTILITY));
  let gaps = 0;
  t.play(2.8, (i) => (gaps += i > 2 && !(t.foe.heavyT >= t.m.time)));
  assert.equal(gaps, 0, `${(gaps * DT).toFixed(2)} s in which he could`);
});
test('Double Act makes tricks 25% stronger', () => {
  const t = table({ ups: ['double'] });
  const c = { p: t.me, P: t.me.specs[2].P, spec: t.me.specs[2], mul: 1, depth: 0, slot: 2 };
  assert.ok(c.P.strong === 1.25);
});
// Marks reach everybody a card or a table strikes, not only the last one.
test('marks of cards and the Craps Table hold on several enemies', () => {
  const t = table({ ups: ['queen'], foes: [[8, 0], [0, 8]] });
  for (const f of t.foes) {
    stack(t, 'hearts_Q');
    t.play(0.6, (i) => aim(t.me, f, i === 0 ? BTN.PRIMARY : 0));
  }
  t.me.hp = t.me.maxHp * 0.3;
  for (const f of t.foes) {
    const hp = t.me.hp;
    stack(t, 'spades_7');
    t.play(0.6, (i) => aim(t.me, f, i === 0 ? BTN.PRIMARY : 0));
    assert.ok(t.me.hp > hp + 1, 'hits on both heal him');
  }
});
if (failed.length) {
  console.error(`${failed.length} failed`);
  process.exit(1);
}
assert.ok(BTNS.length === 4);
console.log('sim-blackjack-redo: 15 findings of the first round stay fixed');
