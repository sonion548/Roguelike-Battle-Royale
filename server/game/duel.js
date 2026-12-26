// 1v1 rounds: pick (powerup + item) -> countdown -> fight -> end, until someone has roundsToWin wins.
// Upgrades and items carry over; health, cooldowns and everything on the ground is reset.
// Draws: if both fall in the same tick nobody scores and the round is fought again with the same cards. If that happens
// twice in a row, whoever dealt more damage in the round takes it, and only then does chance decide.
// Both see what the other one drafted as soon as both have picked. Whoever is behind drafts from better odds (offers.js).
import { LIFE, MAX_LEVEL } from '../../shared/constants.js';
import { clearStatuses } from './combat.js';
import { maxCharges } from './abilities.js';
import { resetDeck } from './deck.js';
import { clearOffers, queueOffer } from './offers.js';
import { recompute } from './stats.js';
import { initStorm } from './storm.js';

const PICK_TIME = 25;
const COUNTDOWN = 3;
const END_TIME = 3.5;
export const ROUND_LEVEL = (n) => Math.min(MAX_LEVEL, 1 + n * 2); // rounds unlock upgrade tiers: I, II (r2), III (r3), IV (r4)

// again: the same round once more after a draw, without new cards.
export function startRound(m, again = false) {
  if (!again) m.round++;
  m.resetField();
  initStorm(m);
  m.locked = true;
  m.phase = 'pick';
  m.phaseT = again ? 0 : PICK_TIME;
  m.players.forEach((p, i) => {
    if (p.left) return;
    const s = m.world.spawns[(i + m.round) % m.world.spawns.length];
    p.damageBefore = p.damage;
    p.falling = null;
    p.riseT = 0;
    p.brokenAt = -99;
    p.life = LIFE.ALIVE;
    p.level = ROUND_LEVEL(m.round);
    clearStatuses(p);
    p.empower.length = 0;
    p.auras.length = 0;
    p.ward = p.twice = p.imbues = p.follows = null; // effects of the last round that wait for something
    p.hushT = p.heavyT = 0;
    p.channel = null;
    p.dash = null;
    p.dashT = 0;
    p.lock = 0;
    p.lockMulT = 0;
    p.itemCd = { purse: p.itemCd.purse }; // Ravenous Purse counts for the whole match
    p.lastHitBy = null;
    p.hitters.clear();
    p.deadT = 0;
    p.lastHurt = -99;
    p.lastFight = -99;
    recompute(p);
    refresh(p);
    resetDeck(m, p); // every card he owns, freshly shuffled
    m.teleport(p, s.x, m.world.groundAt(s.x, s.z, 1e3) + 0.05, s.z);
    p.yaw = Math.atan2(-s.x, -s.z);
    clearOffers(p);
    if (again) return;
    queueOffer(m, p, 'powerup', m.time + PICK_TIME);
    queueOffer(m, p, 'item', m.time + PICK_TIME);
  });
  m.aliveCount = m.players.filter((p) => p.life === LIFE.ALIVE).length;
  if (!again) sendRound(m);
}

function refresh(p) {
  p.hp = p.maxHp;
  p.barrier = 0;
  for (let s = 0; s < 4; s++) {
    p.charges[s] = maxCharges(p, s);
    p.cds[s] = 0;
  }
}

// What the other side can be told about a player's cards: a copy from the moment both had picked.
function showCards(p) {
  const upgrades = [];
  for (let s = 0; s < 4; s++) for (let t = 1; t <= 4; t++) if (p.upgrades[s][t] >= 0) upgrades.push(`${p.abilities[s].id}:${t}:${p.upgrades[s][t]}`);
  const boosts = [];
  for (const [id, n] of p.boosts) for (let i = 0; i < n; i++) boosts.push(id);
  p.shown = { items: [...p.items.keys()], itemCount: [...p.items.values()], upgrades, boosts };
}
const NOTHING = { items: [], itemCount: [], upgrades: [], boosts: [] };

export function sendRound(m, only = null) {
  for (const p of m.players) {
    if (!p.human || p.left || (only && only !== p)) continue;
    const foe = m.players.find((q) => q !== p);
    const shown = (foe && foe.shown) || NOTHING;
    const last = m.lastRound === undefined ? '' : m.lastRound < 0 ? 'draw' : m.lastRound === p.team ? 'won' : 'lost';
    m.sendTo(p, {
      t: 'round', n: m.round, scoreYou: m.score[p.team], scoreFoe: foe ? m.score[foe.team] : 0, phase: m.phase, left: Math.max(0, Math.round(m.phaseT * 10) / 10), last,
      foeItems: shown.items.slice(), foeItemCount: shown.itemCount.slice(), foeUpgrades: shown.upgrades.slice(), foeBoosts: shown.boosts.slice(),
    });
  }
}

function setPhase(m, phase, t) {
  m.phase = phase;
  m.phaseT = t;
  sendRound(m);
}

export function updateDuel(m, dt) {
  if (m.winner >= 0) return;
  m.phaseT -= dt;
  if (m.phase === 'pick') {
    const busy = m.players.some((p) => p.offer || p.offerQueue.length);
    if (busy && m.phaseT > -0.2) return;
    for (const p of m.players) {
      recompute(p);
      refresh(p);
      showCards(p);
    }
    setPhase(m, 'countdown', COUNTDOWN);
  } else if (m.phase === 'countdown') {
    if (m.phaseT > 0) return;
    m.locked = false;
    setPhase(m, 'fight', m.storm.phases[0].wait + m.storm.phases[0].shrink);
  } else if (m.phase === 'end' && m.phaseT <= 0) {
    const best = m.score.findIndex((s) => s >= m.mode.roundsToWin);
    if (best >= 0) m.finish(best);
    else startRound(m, m.lastRound < 0);
  }
}

// A duellist died. Deaths inside a tick are collected first, so that a double knock-out is seen as one.
export function endRound(m, loser) {
  if (m.phase !== 'fight') return;
  if (m.losers) m.losers.push(loser);
  else settleRound(m, [loser]);
}

export function settleRound(m, losers) {
  if (m.phase !== 'fight') return;
  let loser = losers[0];
  if (losers.length > 1) {
    if (m.drawnRound !== m.round) {
      m.drawnRound = m.round;
      m.lastRound = -1;
      m.announce('Both fell at once: the round is fought again');
      setPhase(m, 'end', END_TIME);
      return;
    }
    const [a, b] = losers;
    const d = (a.damage - a.damageBefore) - (b.damage - b.damageBefore);
    loser = Math.abs(d) < 1 ? m.rng.pick(losers) : d < 0 ? a : b;
  }
  const w = m.players.find((p) => p !== loser);
  m.score[w.team]++;
  m.lastRound = w.team;
  if (m.hasSpring(w)) w.springRound = m.round;
  m.stats(w, 'roundsWon', 1);
  setPhase(m, 'end', END_TIME);
}
