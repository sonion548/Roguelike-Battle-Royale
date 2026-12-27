// Tournament: a knock-out bracket. All fights of a stage run at the same time, each in a pit of its own with its own storm;
// the last two teams meet in the big pit in the middle, where it takes two wins. Whoever loses is out and may watch.
// Per stage: pick (powerups + item) -> countdown -> fight, until every pit is decided -> end.
// Upgrades and items carry over; health, cooldowns, fallen teammates and everything on the ground is reset, as in a duel.
// m.fights: { teams: [a, b], pit, need, winner, draw, replayed, storm }. p.fight is a player's own one (null once they are out).
import { PIT_ROOM } from '../../shared/worldgen.js';
import { LIFE } from '../../shared/constants.js';
import { NOTHING, refresh, resetPlayer, showCards } from './duel.js';
import { queueOffer, sendOffer } from './offers.js';
import { recompute } from './stats.js';
import { newStorm, stepStorm, stormMsg } from './storm.js';

const PICK_TIME = 32; // three choices
const FIRST_PICK_TIME = 45; // everything is new, and nobody waits longer than the slowest
const COUNTDOWN = 3;
const END_TIME = 4;
const FINAL_WINS = 2;
const EARLY = 2.5; // winners who wait for the other pits may already draft, this long after their fight
const LEVELS = { 4: [3, 5, 7, 9], 3: [4, 7, 9] }; // by number of stages: the last one always unlocks Legendary
// One fight decides, so it has to last long enough to turn around. Damage grows faster than health, hence more each stage.
const HEALTH = 1.4;
const HEALTH_PER_STAGE = 0.25;
const HEALTH_FINAL = 0.7; // on top: the last fights must not be the shortest
const OUTER = 8;

const stagesOf = (m) => Math.round(Math.log2(m.totalTeams));
const stageName = (teams) => (teams === 2 ? 'Final' : teams === 4 ? 'Semi-final' : teams === 8 ? 'Quarter-final' : `Round of ${teams}`);
const out = (p) => p.left || p.life === LIFE.DEAD;

export function startTournament(m) {
  m.stage = -1;
  m.bracket = new Array(m.totalTeams * 2 - 1).fill(-1); // team ids: first stage, second stage, ... winner. -1 = not known yet
  m.rng.shuffle(m.teams.map((t) => t.id)).forEach((id, i) => {
    m.bracket[i] = id;
  });
  nextStage(m);
}

// Where the teams of a stage start in m.bracket.
function offset(m, stage) {
  let at = 0;
  for (let s = 0; s < stage; s++) at += m.totalTeams >> s;
  return at;
}

function nextStage(m) {
  m.stage++;
  const n = m.totalTeams >> m.stage;
  const at = offset(m, m.stage);
  m.score.fill(0);
  m.fights = [];
  for (let i = 0; i < n; i += 2) {
    const pit = n === 2 ? m.world.pits[0] : m.world.pits[1 + Math.round((i / n) * OUTER)];
    m.fights.push({ teams: [m.bracket[at + i], m.bracket[at + i + 1]], pit, need: n === 2 ? FINAL_WINS : 1, winner: -1, draw: false, replayed: false, storm: null, doneT: 0 });
  }
  beginRound(m);
}

const membersOf = (m, f) => f.teams.flatMap((t) => m.teams[t].members);

// `again`: a dead heat in the final is played again, with the same cards.
function beginRound(m, again = false) {
  if (!again) m.round++;
  m.resetField();
  m.locked = true;
  for (const p of m.players) p.fight = null;
  for (const f of m.fights) {
    f.winner = -1;
    f.draw = false;
    f.doneT = 0;
    f.storm = newStorm(m, f.pit);
    f.teams.forEach((t, side) => m.teams[t].members.forEach((p, k) => {
      if (p.left) return;
      p.fight = f;
      p.modeHealth = HEALTH + HEALTH_PER_STAGE * m.stage + (f.need > 1 ? HEALTH_FINAL : 0);
      if (!again) draft(m, p);
      resetPlayer(m, p, p.level);
      const a = side * Math.PI;
      const z = (k - (m.mode.teamSize - 1) / 2) * 4;
      const x = f.pit.x + Math.cos(a) * 40;
      m.teleport(p, x, m.world.groundAt(x, f.pit.z + z, 1e3) + 0.05, f.pit.z + z);
      p.yaw = Math.atan2(-Math.cos(a), 0);
      p.diedAt = 0;
      p.viewId = 0;
    }));
  }
  if (!again) for (const p of m.players) p.drafted = 0;
  const time = m.stage ? PICK_TIME : FIRST_PICK_TIME;
  // Whatever is still open now has to be chosen before the countdown.
  for (const p of m.players) {
    for (const q of p.offerQueue) q.deadline = m.time + time;
    if (!p.offer) continue;
    p.offer.deadline = m.time + time;
    sendOffer(m, p);
  }
  m.aliveCount = m.players.filter((p) => p.life === LIFE.ALIVE).length;
  m.teamsLeft = m.fights.length * 2;
  setPhase(m, 'pick', time);
  sendStorms(m);
}

// The cards for the coming round, once: at its start, or earlier for winners who wait.
function draft(m, p) {
  if (p.drafted) return;
  p.drafted = 1;
  const levels = LEVELS[stagesOf(m)] || LEVELS[4];
  const stage = p.fight && p.fight.winner >= 0 && m.phase === 'fight' ? m.stage + 1 : m.stage;
  p.level = levels[Math.min(stage, levels.length - 1)];
  for (const kind of ['powerup', 'powerup', 'item']) queueOffer(m, p, kind, 0);
}

function setPhase(m, phase, t) {
  m.phase = phase;
  m.phaseT = t;
  sendBracket(m);
}

export function sendBracket(m, only = null) {
  const last = m.fights[0];
  const finalWins = last.need > 1 ? last.teams.map((t) => m.score[t]) : [];
  for (const p of m.players) {
    if (!p.human || p.left || (only && only !== p)) continue;
    const f = p.fight;
    const foes = f ? m.teams[f.teams.find((t) => t !== p.team)].members : [];
    const shown = (foes.length === 1 && foes[0].shown) || NOTHING; // of a whole team it would be too much to read
    const done = f && f.winner >= 0;
    m.sendTo(p, {
      t: 'round', n: m.round, scoreYou: m.score[p.team], scoreFoe: foes.length ? m.score[foes[0].team] : 0,
      phase: m.phase === 'fight' && done ? 'wait' : m.phase, left: Math.max(0, Math.round(m.phaseT * 10) / 10), last: done ? (f.winner === p.team ? 'won' : 'lost') : f && f.draw ? 'draw' : '',
      foeItems: shown.items.slice(), foeItemCount: shown.itemCount.slice(), foeUpgrades: shown.upgrades.slice(), foeBoosts: shown.boosts.slice(),
      stage: stageName(m.fights.length * 2), toWin: m.fights[0].need, foeTeam: foes.length ? foes[0].team : -1,
      fights: m.fights.filter((q) => q.winner < 0).length, bracket: m.bracket.slice(), finalWins,
    });
  }
}

export function updateTournament(m, dt) {
  if (m.winner >= 0) return;
  m.phaseT -= dt;
  if (m.phase === 'end') {
    if (m.phaseT <= 0) endStage(m);
    return;
  }
  for (const f of m.fights) if (f.winner < 0 && !f.draw) judge(m, f);
  const open = m.fights.filter((f) => f.winner < 0 && !f.draw);
  if (m.phase === 'fight') {
    // A safety net: nobody stands beyond the wall of their pit, however they got there.
    for (const p of m.players) if (p.fight && p.life !== LIFE.DEAD && Math.hypot(p.x - p.fight.pit.x, p.z - p.fight.pit.z) > PIT_ROOM + 5) m.teleport(p, p.x, p.y, p.z);
    for (const f of m.fights) {
      if (f.winner < 0) {
        stepStorm(m, dt, f.storm, membersOf(m, f));
        continue;
      }
      f.doneT += dt;
      if (f.doneT > EARLY && f.need === 1 && m.fights.length > 1) for (const p of m.teams[f.winner].members) if (!p.left) draft(m, p);
    }
    m.stormT = (m.stormT || 0) - dt;
    if (m.stormT <= 0) {
      m.stormT = 1;
      sendStorms(m);
    }
  }
  if (!open.length) {
    setPhase(m, 'end', END_TIME);
    return;
  }
  if (m.phase === 'pick') {
    const busy = m.players.some((p) => p.fight && !p.left && (p.offer || p.offerQueue.length));
    if (busy && m.phaseT > -0.2) return;
    for (const p of m.players) {
      if (!p.fight || out(p)) continue;
      recompute(p);
      refresh(p);
      showCards(p);
    }
    setPhase(m, 'countdown', COUNTDOWN);
    sendStorms(m);
  } else if (m.phase === 'countdown' && m.phaseT <= 0) {
    m.locked = false;
    const s = open[0].storm.phases[0];
    setPhase(m, 'fight', s.wait + s.shrink);
  }
}

export function sendStorms(m, only = null) {
  for (const p of m.players) if (p.human && !p.left && (!only || only === p)) m.sendTo(p, stormMsg(m, m.stormOf(m.viewOf(p))));
}

// Decides a pit in which at most one side still stands. Both down in the same tick: whoever dealt more damage this round.
// If that is equal too, the final is played again, once; everywhere else (others are waiting) chance decides.
function judge(m, f) {
  const up = f.teams.map((t) => m.teams[t].members.some((p) => !p.left && p.life === LIFE.ALIVE));
  if (up[0] && up[1]) return;
  let w = up[0] ? 0 : 1;
  if (!up[0] && !up[1]) {
    const dealt = f.teams.map((t) => m.teams[t].members.reduce((a, p) => a + p.damage - p.damageBefore, 0));
    const even = Math.abs(dealt[0] - dealt[1]) < 1;
    if (even && f.need > 1 && !f.replayed) {
      f.draw = f.replayed = true;
      return;
    }
    w = even ? m.rng.int(0, 1) : dealt[0] > dealt[1] ? 0 : 1;
  }
  const [win, lose] = [f.teams[w], f.teams[1 - w]];
  f.winner = win;
  m.score[win]++;
  for (const p of m.teams[win].members) {
    if (p.left) continue;
    if (m.hasSpring(p)) p.springRound = m.round;
    m.stats(p, 'roundsWon', 1);
  }
  if (m.score[win] >= f.need) {
    const at = offset(m, m.stage);
    m.bracket[offset(m, m.stage + 1) + ((m.bracket.indexOf(f.teams[0], at) - at) >> 1)] = win;
    if (f.need === 1) eliminate(m, m.teams[lose]); // the final is closed by m.finish
  }
  sendBracket(m);
}

function eliminate(m, team) {
  team.out = true;
  team.place = m.fights.length + 1; // everybody who falls in the same stage shares a place
  for (const p of team.members) {
    p.place = team.place;
    p.diedAt ||= m.time;
    if (p.human && !p.done) m.report(p);
  }
  m.teamsLeft--;
}

function endStage(m) {
  const f = m.fights[0];
  if (f.draw) beginRound(m, true);
  else if (m.fights.length > 1) nextStage(m);
  else if (m.score[f.winner] >= f.need) m.finish(f.winner);
  else beginRound(m);
}
