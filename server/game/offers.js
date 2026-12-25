// Three-card offers: ability upgrades on level up, and the powerup + item drafts of a duel.
// A player sees one offer at a time; the rest wait in a queue and are only rolled when their turn comes,
// so an upgrade picked now can never be offered again later. Nothing here ever pauses the match.
import { RARITIES, TIER_UNLOCK_LEVEL } from '../../shared/constants.js';
import { BOOSTS, ITEMS, ITEMS_BY_RARITY } from '../../shared/data/index.js';
import { maxCharges, rebuildSpecs, upgradeById } from './abilities.js';
import { syncDeck } from './deck.js';
import { recompute } from './stats.js';

const TIER_WEIGHT = [0, 100, 55, 28, 12];

export function queueOffer(m, p, kind, deadline = 0) {
  p.offerQueue.push({ kind, deadline });
  nextOffer(m, p);
}

export function clearOffers(p) {
  p.offer = null;
  p.offerQueue.length = 0;
}

function nextOffer(m, p) {
  if (p.offer || !p.offerQueue.length) return;
  const q = p.offerQueue.shift();
  const cards = q.kind === 'item' ? rollItems(m, p) : rollUpgrades(m, p);
  p.offer = { id: m.newId(), kind: q.kind, cards, deadline: q.deadline, bornAt: m.time, botAt: m.time + 0.6 + m.rng.next() * 2 };
  sendOffer(m, p);
}

export function sendOffer(m, p) {
  const o = p.offer;
  if (!o) return;
  const cards = o.cards.map((c) => ({ id: c.id, name: c.name, desc: c.desc, tier: c.tier, rarity: c.rarity, slot: c.slot, icon: c.icon, add: c.add || [], addN: c.addN || [] }));
  m.sendTo(p, { t: 'offer', offerId: o.id, kind: o.kind, cards, left: o.deadline ? Math.max(0, Math.round((o.deadline - m.time) * 10) / 10) : -1 });
}

// Every (slot, tier) the player could still fill.
export function openUpgradeSlots(p) {
  const out = [];
  for (let s = 0; s < 4; s++) {
    for (let t = 1; t <= 4; t++) {
      if (p.level < TIER_UNLOCK_LEVEL[t] || p.upgrades[s][t] >= 0) continue;
      const list = p.abilities[s].upgrades && p.abilities[s].upgrades[t];
      if (list && list.length) out.push({ slot: s, tier: t, n: list.length });
    }
  }
  return out;
}

function rollUpgrades(m, p) {
  const open = openUpgradeSlots(p);
  const weights = open.map((o) => TIER_WEIGHT[o.tier] * (1 + (o.tier - 1) * 0.12 * Math.max(0, p.level - TIER_UNLOCK_LEVEL[o.tier])));
  const cards = [];
  const used = new Set();
  // Reaching the level that unlocks a tier guarantees at least one card of it.
  let fresh = TIER_UNLOCK_LEVEL.indexOf(p.level);
  if (fresh < 2 || !open.some((o) => o.tier === fresh)) fresh = 0;
  for (let k = 0; k < 3; k++) {
    const pool = [];
    for (let i = 0; i < open.length; i++) {
      if (k === 0 && fresh && open[i].tier !== fresh) continue;
      const o = open[i];
      let free = 0;
      for (let q = 0; q < o.n; q++) if (!used.has(`${o.slot}:${o.tier}:${q}`)) free++;
      if (free) pool.push([o, weights[i]]);
    }
    if (!pool.length) break;
    const o = m.rng.weighted(pool);
    weights[open.indexOf(o)] *= 0.3; // prefer variety over three choices for the same gap
    cards.push(upgradeCard(m, p, o, used));
  }
  if (cards.length < 3) {
    const pool = m.rng.shuffle(BOOSTS.slice());
    // With every ability finished only boosts are left (levels 18 to 20): those count double.
    const twice = !cards.length && p.upgrades.every((u) => u[1] >= 0 && u[2] >= 0 && u[3] >= 0 && u[4] >= 0);
    while (cards.length < 3) {
      const b = pool.pop();
      cards.push({ id: b.id, name: twice ? `Grand ${b.name}` : b.name, desc: twice ? `${b.desc} Counts twice.` : b.desc, tier: twice ? 4 : 1, rarity: '', slot: -1, icon: b.id, boost: b.id, times: twice ? 2 : 1 });
    }
  }
  return m.rng.shuffle(cards);
}

function upgradeCard(m, p, o, used) {
  let q = m.rng.int(0, o.n - 1);
  while (used.has(`${o.slot}:${o.tier}:${q}`)) q = (q + 1) % o.n;
  used.add(`${o.slot}:${o.tier}:${q}`);
  const ab = p.abilities[o.slot];
  const u = upgradeById(ab, o.tier, q);
  return { id: `${ab.id}:${o.tier}:${q}`, name: u.name, desc: u.desc, tier: o.tier, rarity: '', slot: o.slot, icon: ab.id, option: q, add: Object.keys(u.mods.cards || {}), addN: Object.values(u.mods.cards || {}) };
}

function rollItems(m, p) {
  // Later rounds of a duel draft better items, and whoever is behind drafts as if it were that many rounds later.
  const n = m.round + Math.max(0, ...m.score.map((s) => s - m.score[p.team]));
  const w = [['common', Math.max(0.1, 0.62 - n * 0.09)], ['rare', 0.32], ['epic', 0.05 + n * 0.05], ['legendary', n * 0.025]];
  const cards = [];
  const used = new Set();
  while (cards.length < 3) {
    const pool = ITEMS_BY_RARITY[m.rng.weighted(w)].filter((id) => !used.has(id) && !(ITEMS[id].br && !m.mode.br));
    if (!pool.length) continue;
    const it = ITEMS[m.rng.pick(pool)];
    used.add(it.id);
    cards.push({ id: it.id, name: it.name, desc: it.desc, tier: RARITIES.indexOf(it.rarity) + 1, rarity: it.rarity, slot: -1, icon: it.id, item: it.id });
  }
  return cards;
}

// Returns true if the pick was legal and applied.
export function pick(m, p, offerId, index) {
  const o = p.offer;
  if (!o || o.id !== offerId || !Number.isInteger(index) || index < 0 || index >= o.cards.length) return false;
  p.offer = null;
  const card = o.cards[index];
  if (card.item) m.giveItem(p, card.item);
  else if (card.boost) {
    p.boosts.set(card.boost, (p.boosts.get(card.boost) || 0) + (card.times || 1));
    recompute(p);
  } else takeUpgrade(m, p, card.slot, card.tier, card.option);
  nextOffer(m, p);
  return true;
}

// Enforces the one-upgrade-per-tier rule whatever the caller does.
export function takeUpgrade(m, p, slot, tier, option) {
  if (p.upgrades[slot][tier] >= 0 || !upgradeById(p.abilities[slot], tier, option)) return false;
  const full = p.charges.map((c, s) => c >= maxCharges(p, s));
  p.upgrades[slot][tier] = option;
  rebuildSpecs(p);
  if (p.deck) syncDeck(m, p); // the playing cards it brings, right away
  p.charges = p.charges.map((c, s) => (full[s] ? maxCharges(p, s) : Math.min(c, maxCharges(p, s))));
  m.stats(p, 'upgrades', 1);
  return true;
}

function autoIndex(m, o) {
  const best = Math.max(...o.cards.map((c) => c.tier));
  const good = o.cards.map((c, i) => i).filter((i) => o.cards[i].tier === best);
  return m.rng.chance(0.7) ? m.rng.pick(good) : m.rng.int(0, o.cards.length - 1);
}

// Bots choose after a short think; a human's expired offer (duels only) is picked for them.
export function updateOffers(m) {
  for (const p of m.players) {
    const o = p.offer;
    if (!o) continue;
    if ((o.deadline && m.time >= o.deadline) || (!p.human && m.time >= o.botAt)) pick(m, p, o.id, p.brain && p.brain.choose ? p.brain.choose(o) : autoIndex(m, o));
  }
}
