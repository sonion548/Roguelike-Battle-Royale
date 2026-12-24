// 1v1 rounds: pick (powerup + item) -> countdown -> fight -> end, until someone has roundsToWin wins.
// Upgrades and items carry over; health, cooldowns and everything on the ground is reset.
import { LIFE, MAX_LEVEL } from '../../shared/constants.js';
import { clearStatuses } from './combat.js';
import { maxCharges } from './abilities.js';
import { clearOffers, queueOffer } from './offers.js';
import { recompute } from './stats.js';
import { initStorm } from './storm.js';

const PICK_TIME = 25;
const COUNTDOWN = 3;
const END_TIME = 3.5;
export const ROUND_LEVEL = (n) => Math.min(MAX_LEVEL, 1 + n * 2); // rounds unlock upgrade tiers: I, II (r2), III (r3), IV (r5)

export function startRound(m) {
  m.round++;
  m.resetField();
  initStorm(m);
  m.locked = true;
  m.phase = 'pick';
  m.phaseT = PICK_TIME;
  m.players.forEach((p, i) => {
    if (p.left) return;
    const s = m.world.spawns[(i + m.round) % m.world.spawns.length];
    p.life = LIFE.ALIVE;
    p.level = ROUND_LEVEL(m.round);
    clearStatuses(p);
    p.empower.length = 0;
    p.auras.length = 0;
    p.channel = null;
    p.dash = null;
    p.dashT = 0;
    p.lock = 0;
    p.lockMulT = 0;
    p.itemCd = {};
    p.lastHitBy = null;
    p.hitters.clear();
    p.deadT = 0;
    p.lastHurt = -99;
    p.lastFight = -99;
    recompute(p);
    refresh(p);
    m.teleport(p, s.x, m.world.groundAt(s.x, s.z, 1e3) + 0.05, s.z);
    p.yaw = Math.atan2(-s.x, -s.z);
    clearOffers(p);
    queueOffer(m, p, 'powerup', m.time + PICK_TIME);
    queueOffer(m, p, 'item', m.time + PICK_TIME);
  });
  m.aliveCount = m.players.filter((p) => p.life === LIFE.ALIVE).length;
  sendRound(m);
}

function refresh(p) {
  p.hp = p.maxHp;
  p.barrier = 0;
  for (let s = 0; s < 4; s++) {
    p.charges[s] = maxCharges(p, s);
    p.cds[s] = 0;
  }
}

export function sendRound(m, only = null) {
  for (const p of m.players) {
    if (!p.human || p.left || (only && only !== p)) continue;
    const foe = m.players.find((q) => q !== p);
    m.sendTo(p, { t: 'round', n: m.round, scoreYou: m.score[p.team], scoreFoe: foe ? m.score[foe.team] : 0, phase: m.phase, left: Math.max(0, Math.round(m.phaseT * 10) / 10) });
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
    }
    setPhase(m, 'countdown', COUNTDOWN);
  } else if (m.phase === 'countdown') {
    if (m.phaseT > 0) return;
    m.locked = false;
    setPhase(m, 'fight', m.storm.phases[0].wait + m.storm.phases[0].shrink);
  } else if (m.phase === 'end' && m.phaseT <= 0) {
    const best = m.score.findIndex((s) => s >= m.mode.roundsToWin);
    if (best >= 0) m.finish(best);
    else startRound(m);
  }
}

// A duellist died: the other side takes the round. The first death counts if both fall together.
export function endRound(m, loser) {
  if (m.phase !== 'fight') return;
  const w = m.players.find((p) => p !== loser);
  m.score[w.team]++;
  m.stats(w, 'roundsWon', 1);
  setPhase(m, 'end', END_TIME);
}
