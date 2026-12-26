// The deck of cards that is Blackjack's magazine. The cards themselves are data: shared/data/characters/blackjack.js.
//
//   p.deck   null for everybody else
//     all    every card he owns: { uid, id, gold }. What is in it follows from his upgrades, so it shrinks only
//            when he swaps an upgrade that brought cards for another.
//     left   the cards of this magazine that have not been dealt yet, next one first. Never leaves the server.
//     reload seconds of shuffling left at normal attack speed, 0 = ready to deal
//
// Rules: each card is dealt at most once per magazine. Shuffling takes every card back and never repeats the order of the
// magazine before. A card gained in between is slipped in among the cards left (into an empty deck it comes with the
// shuffle). Whatever repeats an attack (Twin Moon, the Mastery, golden cards) throws a copy and takes nothing from the deck.
// Nothing stops a shuffle but falling; whoever is revived, and every 1v1 round, starts with a fresh one.
import { CHARACTERS } from '../../shared/data/index.js';
import { DT, LIFE, clamp } from '../../shared/constants.js';
import { burst, castProjectile, chainFrom, compileEffects, groundTarget, runEffects, subCtx, upgradesOf, variant } from './abilities.js';
import { M_STUN, addBarrier, applyStatus, hasStatus, healUnit, hit, houseLimit, knock, statusPower } from './combat.js';
import { spawnProjectile } from './entities.js';
import { coinSide, freshLuck, syncLuck, tickStand } from './luck.js';
import { marksOn } from './mechanics.js';

const LOOKS = { spades: 'card_spade', hearts: 'card_heart', clubs: 'card_club', diamonds: 'card_diamond', crowns: 'card_crown', joker: 'card_joker' };
const RED = { hearts: 1, diamonds: 1 };
// Royal Flush: with a big deck two Crowns are as hard to come by as three were.
export const finaleAt = (d) => (d.all.length >= 20 ? 2 : 3);

export function newDeck(m, p) {
  const ch = CHARACTERS[p.charId];
  if (!ch.deck) return;
  p.deck = { all: [], left: [], order: '', reload: 0, uid: 0, specs: null, card: {}, prev: '', thrown: [], fresh: true, count: 0, crowns: 0, landed: new Set(), hot: 0, rank: 0, lastRank: 99, run: 0, twoUntil: -1, cheat: -1, hurts: new Float32Array(Math.round(3 / DT)), sent: '', sentDeck: '', added: '' };
  p.luck = freshLuck();
  syncDeck(m, p);
  shuffleDeck(m, p);
}

// What he should own by now: the starting deck plus the cards of every upgrade taken, of all four abilities.
export function deckList(p) {
  const want = { ...CHARACTERS[p.charId].deck };
  for (let s = 0; s < 4; s++) {
    for (const u of upgradesOf(p, s)) {
      if (u.mods.cards) for (const id in u.mods.cards) want[id] = (want[id] || 0) + u.mods.cards[id];
    }
  }
  return want;
}

// Call after an upgrade; also notices by itself, once per tick, that the abilities were rebuilt.
export function syncDeck(m, p) {
  const d = p.deck;
  d.specs = p.specs;
  const want = deckList(p);
  const cards = CHARACTERS[p.charId].cards;
  const base = p.specs[0];
  d.card = {};
  let dmg = 0;
  let n = 0;
  for (const id of new Set(d.all.map((c) => c.id))) {
    let extra = d.all.reduce((a, c) => a + (c.id === id), 0) - (want[id] || 0);
    for (; extra > 0; extra--) {
      const card = d.all.findLast((c) => c.id === id);
      d.all.splice(d.all.indexOf(card), 1);
      const at = d.left.indexOf(card);
      if (at >= 0) d.left.splice(at, 1);
    }
  }
  for (const id in want) {
    const q = cards[id];
    d.card[id] = variant(base, { ...q.mods, set: { projectile: LOOKS[q.suit], ...q.mods.set } });
    let have = d.all.reduce((a, c) => a + (c.id === id), 0);
    for (; have < want[id]; have++) {
      const card = { uid: ++d.uid, id, gold: false };
      d.all.push(card);
      if (d.left.length && d.reload <= 0) d.left.splice(m.rng.int(0, d.left.length), 0, card);
      d.added = id;
    }
    dmg += cardWorth(q) * want[id];
    n += want[id];
  }
  base.worth = (dmg / n) * (1 + deckBonus(p)); // for bots: what the average card is good for
  settleTop(m, d);
  m.statMax(p, 'deckSize', d.all.length);
  syncLuck(m, p);
}

// Rough value of a card in damage coefficients, for bots and for "the strongest card".
const worths = new Map();
const LUCKY = { bolts: (e) => e.dmg * 2.7, pin: () => 0.3, prank: () => 0.6, gild: () => 2, goldnext: () => 2, crown: () => 0.5, mend: () => 0.8, cheat: () => 0.6 };
export function cardWorth(q) {
  let v = worths.get(q);
  if (v !== undefined) return v;
  const { mul = {}, add = {}, set = {} } = q.mods;
  v = (mul.dmg ?? 1) * (set.count || 1) * (1 + (add.critAdd || 0)) * (set.returns || set.rehit ? 2 : 1) * (1 + (add.lifesteal || 0) * 0.5) * (set.execute ? 1.2 : 1);
  const more = (list, k) => {
    for (const e of list || []) {
      if (e.dmg) v += e.dmg * (e.count || 1) * k * (e.use ? 0.8 : 1);
      if (e.dps) v += e.dps * e.dur * 0.7;
      if (e.do === 'heal' || e.do === 'barrier') v += e.pct * 8;
      if (e.do === 'status') v += e.id === 'bleed' ? e.power * e.dur : 0.2;
      if (e.then) more(e.then, k);
    }
  };
  more(q.mods.onHit, 1);
  more(q.mods.onEnd, 0.8);
  for (const e of [...(q.mods.onHit || []), ...(q.mods.onEnd || [])]) if (e.do === 'luck') v += (LUCKY[e.what] || (() => 0))(e) * (e.chance || 1);
  v *= 1 + (set.bonusFull || 0) * 0.3 + (set.bonusFar || 0) * 0.3;
  if (q.act === 'die') v += 0.7;
  if (q.act === 'king') v *= 1.6;
  if (q.act === 'wild') v = 3;
  if (q.act === 'marked') v += 1.5;
  worths.set(q, v);
  return v;
}
// How much better the average card gets with these cards added, as a fraction.
export function deckGain(p, added) {
  const cards = CHARACTERS[p.charId].cards;
  let sum = 0;
  let n = 0;
  const want = deckList(p);
  for (const id in want) {
    sum += cardWorth(cards[id]) * want[id];
    n += want[id];
  }
  const before = sum / n;
  for (const id in added) {
    sum += cardWorth(cards[id]) * added[id];
    n += added[id];
  }
  const g = p.specs[0].P.grow;
  const extra = p.deck.all.length - deckStart(p);
  const more = Object.values(added).reduce((a, b) => a + b, 0);
  return (sum / n / before) * ((1 + g * (extra + more)) / (1 + g * extra)) - 1;
}

// The bigger the deck, the more each card in it is worth: `per` for every card beyond those he starts with.
const deckStart = (p) => Object.values(CHARACTERS[p.charId].deck).reduce((a, b) => a + b, 0);
export function deckBonus(p, per = p.specs[0].P.grow) {
  return per * Math.max(0, p.deck.all.length - deckStart(p));
}

// ---- shuffling -------------------------------------------------------------------------------

const orderOf = (list) => list.map((c) => c.id).join();

export function shuffleDeck(m, p) {
  const d = p.deck;
  for (const c of d.all) c.gold = false;
  d.reload = 0;
  const before = d.order;
  for (let k = 0; k < 20; k++) {
    d.left = m.rng.shuffle(d.all.slice());
    if (orderOf(d.left) !== before) break;
  }
  d.order = orderOf(d.left);
  d.fresh = true;
  d.crowns = 0;
  d.hot = 0;
  d.landed.clear();
  if (d.topNext) bestToTop(p); // promised while the deck was empty
  d.topNext = false;
  settleTop(m, d);
  if (d.goldNext) gildNext(m, p, d.goldNext);
  d.goldNext = 0;
}

// The deck of a new life or a new round: nothing of the last fight is left over.
export function resetDeck(m, p) {
  const d = p.deck;
  if (!d) return;
  d.count = d.rank = d.run = 0;
  d.lastRank = 99;
  d.twoUntil = d.cheat = -1;
  d.hurts.fill(p.rec.damageTaken || 0);
  d.prev = '';
  d.thrown = [];
  d.topNext = false;
  d.goldNext = 0;
  p.luck = freshLuck();
  syncDeck(m, p);
  shuffleDeck(m, p);
}

// The Ace of Spades waits for its Eight: if it would come up first, it goes back among the cards behind it.
function settleTop(m, d) {
  if (!d.left.length || d.left[0].id !== 'spades_A') return;
  let last = -1;
  d.left.forEach((c, i) => c.id === 'spades_8' && (last = last < 0 ? i : last));
  if (last < 0) return;
  const [ace] = d.left.splice(0, 1);
  d.left.splice(m.rng.int(last, d.left.length), 0, ace);
}

export function startReload(m, p) {
  const d = p.deck;
  if (d.reload > 0 || d.left.length === d.all.length) return false;
  d.left = [];
  d.reload = p.specs[0].P.reload;
  m.fx('shuffle', p.id, p.x, p.y + 1, p.z, p.x, p.y + 1, p.z, reloadTime(p));
  return true;
}
const speed = (p) => p.stats.haste * (1 + statusPower(p, 'swift'));
const reloadTime = (p) => p.specs[0].P.reload / speed(p);

export function tickDeck(m, p, dt) {
  const d = p.deck;
  if (d.specs !== p.specs) syncDeck(m, p);
  if (d.reload > 0) {
    d.reload -= dt * speed(p);
    if (d.reload <= 1e-6) shuffleDeck(m, p);
  }
  tickStand(m, p);
  d.hurts[m.tickNo % d.hurts.length] = p.rec.damageTaken || 0; // for the King of Hearts
}

// ---- dealing ---------------------------------------------------------------------------------

export function canDeal(m, p) {
  const d = p.deck;
  if (d.reload > 0) return false;
  if (d.left.length) return true;
  startReload(m, p);
  return false;
}
function draw(m, d) {
  const c = d.left.shift();
  settleTop(m, d);
  return c;
}

export function castDeal(m, c) {
  const { p, P } = c;
  const d = p.deck;
  // An echo throws copies of the same cards again.
  if (c.echo) return throwHand(m, c, (c.again || d.thrown).map((q) => ({ ...q, copy: true })));
  const hand = [];
  const extra = d.twoUntil >= m.time;
  const n = P.hand + (extra ? 1 : 0);
  while (hand.length < n && d.left.length) hand.push(draw(m, d));
  // Marked cards take the next one along, which may be marked itself.
  for (let i = 0; i < hand.length; i++) {
    if (hand[i].id !== 'marked') continue;
    if (d.left.length) hand.push(draw(m, d));
  }
  const thrown = hand.map((q) => ({ id: q.id, uid: q.uid, gold: q.gold, copy: false, half: false, next: '', prev: '' }));
  if (extra && thrown.length > P.hand) thrown[P.hand].half = true; // Two-Handed Deal: the other hand is weaker
  for (const q of thrown) {
    q.prev = d.prev;
    if (q.id === 'wild') q.next = d.left.length ? d.left[0].id : '';
    else d.prev = q.id;
  }
  if (P.hand > 1) c = playHand(m, c, thrown);
  // Too few cards left for a whole hand: they follow sooner, so that one card more in the deck never slows him down.
  if (d.left.length && d.left.length < P.hand) p.cds[0] *= d.left.length / P.hand;
  d.thrown = thrown;
  throwHand(m, c, thrown);
  if (p.mastery && d.fresh) again(m, c, [thrown[0]], 0.1);
  d.fresh = false;
  if (!d.left.length) startReload(m, p);
}
const again = (m, c, list, delay) => m.after(delay, () => c.p.life === LIFE.ALIVE && !(c.p.sm & M_STUN) && throwHand(m, c, list.map((q) => ({ ...q, copy: true, gold: false }))));

function throwHand(m, c, list) {
  const { P } = c;
  const n = list.length;
  const fan = Math.max(P.hand > 1 ? P.spread : 0, 5);
  list.forEach((q, i) => {
    const a = n > 1 ? ((i / (n - 1) - 0.5) * Math.min(fan + 2 * (n - 3), 16) * Math.PI) / 180 : 0;
    const mul = c.mul * (q.best ? 1 + P.kicker : 1) * (q.half ? 0.5 : 1) * (1 + c.p.deck.hot) * (1 + deckBonus(c.p));
    // a golden copy shares the limit of its card, an echo has one of its own
    const k = { ...c, mul, use: (q.copy && c.use) || houseLimit(), dx: c.dx * Math.cos(a) - c.dz * Math.sin(a), dz: c.dx * Math.sin(a) + c.dz * Math.cos(a) };
    throwCard(m, k, q);
    if (q.gold) again(m, k, [q], 0.08);
  });
}

function throwCard(m, c, q, id = q.id) {
  const d = c.p.deck;
  const spec = d.card[id];
  if (!spec) return;
  const act = CHARACTERS[c.p.charId].cards[id].act;
  if (act === 'wild' && id === q.id) {
    // the card before and the card after, whichever exist; the very first card of a match has only one neighbour
    const near = [q.prev, q.next].filter((v) => v && v !== 'wild');
    if (!near.length) near.push('spades_9');
    if (near.length < 2) near.push(near[0]);
    near.forEach((v, i) => {
      const a = i ? 0.035 : -0.035;
      throwCard(m, { ...c, mul: c.mul * 1.7, dx: c.dx - c.dz * a, dz: c.dz + c.dx * a }, q, v);
    });
    return;
  }
  // whatever Glass Compass and the like add to the attack goes on top of the card
  const pierce = c.P.pierce - c.p.specs[0].P.pierce;
  const s = pierce > 0 ? variant(spec, { add: { pierce } }) : spec;
  const k = { ...c, spec: s, P: s.P, use: c.use || houseLimit(), card: { id, uid: q.uid, tier: q.gold ? 5 : CHARACTERS[c.p.charId].cards[id].tier, gold: q.gold && !q.copy, golden: q.gold, copy: q.copy, done: false } };
  if (act === 'joker') return joke(m, k);
  if (act === 'seven' && m.rng.chance(1 / 3)) k.mul *= 5 / 3;
  else if (act === 'die') k.mul *= 1 + (0.2 * m.rng.int(1, 6)) / spec.P.dmg;
  else if (act === 'king') k.mul *= 1 + 0.4 * Math.min(4, d.crowns);
  castProjectile(m, k);
}

// ---- the Joker -------------------------------------------------------------------------------

const JOKES = 6;
export function joke(m, c, which = m.rng.int(0, JOKES - 1)) {
  const p = c.p;
  const as = (mods) => {
    const spec = variant(c.spec, mods);
    castProjectile(m, { ...c, spec, P: spec.P });
  };
  m.fx('joker', p.id, c.ox, c.oy, c.oz, c.ox + c.dx * 3, c.oy + c.dy * 3, c.oz + c.dz * 3, which + 1);
  switch (which) {
    case 0: return as({ set: { r: 1.3, pierce: 9, knock: 8, knockUp: 4 } }); // a card as big as a door
    case 1: return as({ mul: { dmg: 0.18 }, set: { count: 7, spread: 60, homing: 9 } }); // a swarm
    case 2: { // lightning
      const u = m.nearestHostile(p, c.ax, c.ay, c.az, 12, [], false, true) || m.nearestHostile(p, p.x, p.y + 1, p.z, 30, [], true, true);
      if (!u) return as({});
      return void chainFrom(m, c, u, c.ox, c.oy, c.oz, 3.5, 4, 11, 0.9);
    }
    case 3: healUnit(m, p, p.maxHp * 0.2, p, 0); return as({ mul: { dmg: 0.65 } }); // a feast
    case 4: return as({ mul: { dmg: 0.7 }, set: { splash: 4 }, onHit: [{ do: 'status', id: 'root', dur: 1.2 }] }); // a cage of ice
    default: gild(m, p, 3); return as({ mul: { dmg: 0.6 } }); // gold for the next cards
  }
}

// ---- cards that hit --------------------------------------------------------------------------

// Called for every direct hit of a player who has a deck (mechanics.js, afterHit). c.card = the card that struck.
export function cardHit(m, c, u, x, y, z, info) {
  const p = c.p;
  const d = p.deck;
  if (info.dealt > 0 && u.marks && marksOn(m, p, u, 'smitten')) healUnit(m, p, info.dealt * 0.2, p, c.slot);
  const k = c.card;
  if (!k || k.done) return;
  k.done = true; // once per throw, however many it strikes
  if (c.bluff) applyStatus(m, u, 'chill', 1.5, c.bluff, p, 0);
  const q = CHARACTERS[p.charId].cards[k.id];
  if (!k.copy) {
    d.landed.add(k.uid);
    if (d.landed.size === d.all.length) m.stats(p, 'fullDecks', 1);
  }
  const P0 = p.specs[0].P;
  const P2 = p.specs[2].P;
  if (P2.hotHand) d.hot = Math.min(P2.hotHand * 10, d.hot + P2.hotHand);
  if (k.golden && P2.hotGold) {
    m.fx('explode', p.id, x, y, z, x, y, z, 3);
    burst(m, plain(c, x, y, z), x, y, z, 3, P2.hotGold);
  }
  if (k.gold) {
    if (P2.glitter) gild(m, p, 1);
    if (P2.stakes) for (let s = 1; s < 4; s++) if (p.cds[s] > 0) p.cds[s] = Math.max(0.01, p.cds[s] - P2.stakes);
  }
  if (q.suit === 'crowns' && !k.copy && ++d.crowns >= finaleAt(d) && P0.finale) {
    m.fx('finale', p.id, x, y, z, x, y, z, 5);
    burst(m, plain(c, x, y, z), x, y, z, 5, P0.finale);
  }
  if (P0.blackjack) countCard(m, c, q.act === 'ace' ? 0 : q.value, x, y, z);
}
// Same owner and slot, but none of the card's own effects.
let bare = null;
export function plain(c, x, y, z) {
  if (!bare) bare = compileEffects([{ do: 'explode', dmg: 1 }])[0].P;
  return { ...subCtx(c, bare, x, y, z), mul: 1 };
}

// Twenty-One. value 0 = the ace that counts 1 or 11.
function countCard(m, c, value, x, y, z) {
  const p = c.p;
  const d = p.deck;
  if (!value) value = d.count + 11 <= 21 ? 11 : 1;
  d.count = d.count + value > 21 ? value : d.count + value;
  if (d.count !== 21) return;
  d.count = 0;
  m.fx('twentyone', p.id, x, y, z, x, y, z, 6);
  burst(m, plain(c, x, y, z), x, y, z, 6, p.specs[0].P.blackjack);
}

// n random cards that are left turn to gold; in the middle of a shuffle there are none, so they wait for the next deal.
export function gild(m, p, n) {
  const d = p.deck;
  if (!d) return;
  const pool = m.rng.shuffle(d.left.filter((c) => !c.gold));
  for (let i = 0; i < n && i < pool.length; i++) pool[i].gold = true;
}
// The strongest card left comes next, golden.
function bestToTop(p) {
  const d = p.deck;
  const cards = CHARACTERS[p.charId].cards;
  // the Ace of Spades has to wait for its Eight, so it is no choice while that is still in the deck
  const wait = d.left.some((q) => q.id === 'spades_8');
  const pool = d.left.filter((q) => !(wait && q.id === 'spades_A'));
  const best = pool.reduce((a, b) => (cardWorth(cards[b.id]) > cardWorth(cards[a.id]) ? b : a));
  d.left.splice(d.left.indexOf(best), 1);
  d.left.unshift(best);
  best.gold = true;
}
// With an empty deck the gold waits for the shuffle.
export function gildNext(m, p, n) {
  if (p.deck && !p.deck.left.length) p.deck.goldNext = Math.max(p.deck.goldNext || 0, n);
  if (p.deck) for (const c of p.deck.left) if (!c.gold && n-- > 0) c.gold = true;
}

// ---- poker hands (Three-Card Draw) -------------------------------------------------------------

export const HANDS = ['', 'pair', 'flush', 'straight', 'three', 'straightflush'];
const HAND_PAY = [0, 0.2, 0.35, 0.45, 0.7, 1];
const ORDER = { A: 14, K: 13, Q: 12, J: 11 };

const height = (q) => ORDER[q.rank] || +q.rank || q.value;
// The best hand among up to four cards. P holds the rules that upgrades bend.
export function rankHand(list, P) {
  if (list.length < 2) return 0;
  if (list.length > 3) return Math.max(...list.map((_, i) => rankHand(list.filter((q, k) => k !== i), P)));
  const wild = P.deuces ? list.filter((q) => q.rank === '2').length : 0;
  const rest = P.deuces ? list.filter((q) => q.rank !== '2') : list;
  const num = rest.map(height).sort((a, b) => a - b);
  const same = Math.max(0, ...num.map((v) => num.filter((w) => w === v).length)) + wild;
  if (list.length < 3) return same >= 2 ? 1 : 0;
  const flush = rest.every((q) => (P.colours ? !!RED[q.suit] === !!RED[rest[0].suit] : q.suit === rest[0].suit));
  const run = (v) => new Set(v).size === v.length && (v.length < 2 || v[v.length - 1] - v[0] <= 2 + P.gap);
  const straight = run(num) || (num[num.length - 1] === 14 && run([1, ...num.slice(0, -1)]));
  if (flush && straight) return 5;
  return same >= 3 ? 4 : straight ? 3 : flush ? 2 : same >= 2 ? 1 : 0;
}

function playHand(m, c, thrown) {
  const { p, P } = c;
  const d = p.deck;
  const cards = CHARACTERS[p.charId].cards;
  const list = thrown.map((q) => cards[q.id]);
  const rank = rankHand(list, P);
  let mul = 1 + Math.max(P.floor, rank ? (HAND_PAY[rank] + deckBonus(p, P.growHand)) * P.pay : 0);
  if (P.raise) {
    d.run = rank >= d.lastRank ? Math.min(3, d.run + 1) : 0;
    mul *= 1 + P.raise * d.run;
  }
  d.lastRank = rank;
  d.rank = rank;
  if (P.kicker) thrown.reduce((a, b) => (height(cards[b.id]) > height(cards[a.id]) ? b : a)).best = true;
  if (rank) {
    m.fx('hand', p.id, p.x, p.y + 2.2, p.z, p.x, p.y + 2.2, p.z, rank);
    if (P.pocket) addBarrier(m, p, p.maxHp * P.pocket, p);
  } else if (P.bluff) {
    p.cds[0] *= 0.7;
    p.lock = Math.min(p.lock, 0.05);
  }
  // a mere pair pays half
  const share = rank >= 2 ? 1 : 0.5;
  if (rank && P.sweep) {
    healUnit(m, p, p.maxHp * P.sweep * share, p, 0);
    for (let s = 1; s < 4; s++) if (p.cds[s] > 0) p.cds[s] = Math.max(0.01, p.cds[s] - share);
  }
  if (rank && P.showdown) {
    const g = { ...groundTarget(m, c, 34) };
    m.after(0.35, () => {
      m.fx('finale', p.id, g.x, g.y, g.z, g.x, g.y, g.z, 5);
      burst(m, plain(c, g.x, g.y, g.z), g.x, g.y, g.z, 5, P.showdown * share);
    });
  }
  return { ...c, mul: c.mul * mul, bluff: rank ? 0 : P.bluff };
}

// ---- the `luck` effects that touch the deck -----------------------------------------------------

export function deckEffect(m, e, c, tgt = null) {
  const p = c.p;
  const d = p.deck;
  if (!d) return;
  switch (e.what) {
    case 'reload': // Quick Shuffle: everything back at once, a share v of it golden
      if (!c.echo) d.cut = d.left.length;
      shuffleDeck(m, p);
      m.fx('shuffle', p.id, p.x, p.y + 1, p.z, p.x, p.y + 1, p.z, 0.1);
      gild(m, p, Math.round(d.all.length * e.v));
      break;
    case 'gild': gild(m, p, e.n); break;
    case 'twohands': d.twoUntil = m.time + e.n; break;
    case 'top': { // the strongest card left comes next, golden
      if (!d.left.length) d.topNext = true;
      else bestToTop(p);
      break;
    }
    case 'copies': // House of Cards
      for (let i = 0; i < e.n; i++) {
        const q = m.rng.pick(d.all);
        m.after(0.06 * i, () => {
          if (p.life !== LIFE.ALIVE) return;
          const u = m.nearestHostile(p, p.x, p.y + 1, p.z, 30, [], true, true);
          throwCard(m, u ? towards(c, u) : { ...c, ox: p.x, oy: p.y + 1.3, oz: p.z, depth: 1 }, { id: q.id, uid: q.uid, gold: false, copy: true, prev: 'spades_9', next: '' });
        });
      }
      break;
    case 'toss': { // Discard Pile: before the shuffle, so d.left is still what was in his hand
      const n = clamp(d.cut ?? d.left.length, 3, e.n);
      for (let i = 0; i < n; i++) {
        const u = m.nearestHostile(p, p.x, p.y + 1, p.z, 26, [], true, true);
        const a = m.rng.next() * 6.283;
        const o = 0.5;
        const dx = u ? u.x - p.x : Math.sin(a);
        const dz = u ? u.z - p.z : Math.cos(a);
        const l = Math.hypot(dx, dz) || 1;
        spawnProjectile(m, subCtx(c, e.P, p.x, p.y + 1.3, p.z), { projectile: 'card_spade', speed: 34, range: 26, r: 0.35, homing: 8 }, p.x, p.y + 1.3, p.z, dx / l + Math.sin(a) * o, 0.1, dz / l + Math.cos(a) * o, e.dmg, u);
      }
      break;
    }
    default: if (tgt) cardEffect(m, e, c, tgt);
  }
}
export function towards(c, u) {
  const p = c.p;
  const dx = u.x - p.x;
  const dy = u.y + u.height * 0.5 - p.y - 1.3;
  const dz = u.z - p.z;
  const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  return { ...c, ox: p.x, oy: p.y + 1.3, oz: p.z, dx: dx / l, dy: dy / l, dz: dz / l, ax: u.x, ay: u.y + 1, az: u.z, depth: 1 };
}

// Effects that only cards have, on the enemy they hit.
const bareCtx = (c, u) => ({ ...plain(c, u.x, u.y, u.z), mul: c.mul });
const gone = (u) => u.dead || (u.isPlayer && u.life !== LIFE.ALIVE);
function cardEffect(m, e, c, u) {
  const p = c.p;
  const d = p.deck;
  const chest = () => u.y + u.height * 0.6;
  switch (e.what) {
    case 'bolts': { // Four of Clubs: lightning, and again as long as luck holds (chance v), n bolts at most
      let i = 0;
      const bolt = () => {
        if (gone(u) || p.life !== LIFE.ALIVE) return;
        m.fx('chain', p.id, u.x, u.y + 9, u.z, u.x, chest(), u.z, 0.2);
        hit(m, bareCtx(c, u), u, e.dmg, u.x, chest(), u.z, 0);
        if (++i < e.n && m.rng.chance(e.v)) m.after(0.15, bolt);
      };
      m.after(0.15, bolt);
      break;
    }
    case 'pin': // Two of Clubs
      if (hasStatus(u, 'root') || hasStatus(u, 'stun') || m.time - (u.ccTime ?? -99) <= 5) hit(m, bareCtx(c, u), u, e.dmg, u.x, chest(), u.z, 0);
      else applyStatus(m, u, 'root', e.n, 0, p, 0);
      break;
    case 'prank': { // Jack of Crowns
      const k = m.rng.int(1, 3);
      if (k === 1) applyStatus(m, u, 'burn', 3, 0.35, p, 0, c.mul);
      else if (k === 2) applyStatus(m, u, 'stun', 0.6, 0, p, 0);
      else knock(m, u, p.x, p.z, 3, 11);
      break;
    }
    case 'goldnext': gildNext(m, p, 1); break; // Queen of Crowns
    case 'crown': { // Ace of Crowns: fetches the next Crown
      const i = d.left.findIndex((q) => q.id.startsWith('crowns_'));
      if (i >= 0) d.left.unshift(...d.left.splice(i, 1));
      else hit(m, bareCtx(c, u), u, e.dmg, u.x, chest(), u.z, 0);
      break;
    }
    case 'mend': { // King of Hearts: part of what he lost in the last 3 s
      const lost = (p.rec.damageTaken || 0) - Math.min(...d.hurts);
      healUnit(m, p, clamp(lost * e.v, p.maxHp * 0.04, p.maxHp * 0.15), p, 0);
      break;
    }
    case 'cheat': d.cheat = m.time + e.n; break; // Ace of Hearts
    default:
  }
}
// The Ace of Hearts: the first killing blow within its time leaves him at 1 health.
export function cheatDeath(m, u) {
  const d = u.deck;
  if (!d || d.cheat < m.time) return false;
  d.cheat = -1;
  u.hp = 1;
  applyStatus(m, u, 'invuln', 0.5, 0, u, 0);
  m.fx('revive', u.id, u.x, u.y, u.z, u.x, u.y, u.z, 2);
  return true;
}

// ---- messages --------------------------------------------------------------------------------

const r2 = (v) => Math.round(v * 100) / 100;

// What a player may know about his own deck and luck. The order beyond the next card is never part of it.
export function handMsg(p) {
  const d = p.deck;
  const L = p.luck;
  const P = p.specs[0].P;
  const ids = Object.keys(d.card);
  // `rank` is the hand he dealt last: the one that comes next would tell what lies beyond the next card
  const next = d.left[0];
  const remain = ids.map((id) => d.left.reduce((a, c) => a + (c.id === id), 0));
  return {
    t: 'hand', next: next ? next.id : '', gold: !!(next && next.gold), left: d.left.length, size: d.all.length, reload: d.reload > 0 ? r2(d.reload / speed(p)) : 0, reloadMax: r2(reloadTime(p)),
    remain, hand: P.hand, rank: P.hand > 1 ? HANDS[d.rank] : '', run: d.run, bonus: r2(deckBonus(p)),
    count: d.count, crowns: d.crowns, hot: r2(d.hot), dice: L.dice.slice(), coin: L.coin.map((q) => coinSide(p, q)), pot: r2(L.pot), trick: L.trick, reels: L.reels.slice(), rolling: L.rolling,
    stand: L.stand ? L.stand.total : 0, standCards: L.stand ? L.stand.n : 0, limit: p.specs[3].P.limit || 0,
  };
}
export function deckMsg(p) {
  const d = p.deck;
  const ids = Object.keys(d.card);
  return { t: 'deck', ids, copies: ids.map((id) => d.all.reduce((a, c) => a + (c.id === id), 0)), added: d.added };
}
// Both go out only when something in them has changed.
export function sendDeck(m, p) {
  const d = p.deck;
  if (d.sentDeck !== p.specs) {
    d.sentDeck = p.specs;
    m.sendTo(p, deckMsg(p));
  }
  const msg = handMsg(p);
  const key = JSON.stringify({ ...msg, reload: msg.reload > 0 });
  if (key === d.sent) return;
  d.sent = key;
  m.sendTo(p, msg);
}
