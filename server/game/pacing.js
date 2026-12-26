// Pacing bench: plays whole matches with computer players only and prints how they went. Not used by the server.
//   node server/game/pacing.js <mode> [firstSeed] [matches] [-v]
//   what if (in memory, this run only): --storm=1.3 (all storm times x1.3)  --respawn=60 (camps, seconds)
//   --xp=1.25 (monster xp x1.25)  --tier4=9 (level that unlocks tier 4)  --dmg=0.9 (all player damage x0.9)
// alive@T = share of the lobby (players) still in at T seconds. -v adds one line per match.
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { DT, LIFE, MODES, STORM_PHASES, TIER_UNLOCK_LEVEL } from '../../shared/constants.js';
import { CHARACTERS, CHAR_IDS, MONSTERS, MONSTER_SCALING } from '../../shared/data/index.js';
import { RNG } from '../../shared/rng.js';
import { Match } from './match.js';

export const MARKS = [45, 60, 90, 120, 180, 210, 240, 300, 360, 420, 480, 540, 600];

// Changes the rules for everything this process plays from now on.
export function whatIf({ storm = 1, respawn, xp = 1, tier4, dmg = 1 }) {
  for (const ph of STORM_PHASES) {
    ph.wait *= storm;
    ph.shrink *= storm;
  }
  if (respawn) MONSTER_SCALING.respawn = respawn;
  for (const id in MONSTERS) MONSTERS[id].xp *= xp;
  if (tier4) TIER_UNLOCK_LEVEL[4] = tier4;
  for (const id in CHARACTERS) CHARACTERS[id].damage *= dmg;
}

export function botRoster(mode, seed) {
  const M = MODES[mode];
  const rng = new RNG(seed * 7919 + 13);
  return Array.from({ length: M.players }, (_, i) => {
    const charId = M.br ? CHAR_IDS[i % CHAR_IDS.length] : rng.pick(CHAR_IDS);
    return { id: i + 1, name: `Bot ${i + 1}`, human: false, charId, loadout: CHARACTERS[charId].abilities.map((l) => rng.pick(l).id), mastery: rng.chance(0.1), team: Math.floor(i / M.teamSize) };
  });
}

// Plays one match and returns what happened. `onTick(m)` is optional.
export function playMatch(mode, seed, { onTick, maxSeconds = 1500 } = {}) {
  const m = new Match({ id: `${mode}-${seed}`, mode, seed, players: botRoster(mode, seed) });
  const out = { seed, mode, deaths: [], alive: {}, think: 0, tick: 0, ticks: 0, stuck: 0, moving: 0, stuckLong: 0, m };
  const total = m.players.length;
  const die = m.die;
  m.die = function (u, killer, src) {
    const was = u.life;
    const from = killer && u.lastHitBy === killer ? u.lastHitT : -99;
    die.call(this, u, killer, src);
    if (was !== LIFE.DEAD && u.life === LIFE.DEAD) {
      const land = killer ? killer.landed && u.landed && Math.hypot(killer.landed.x - u.landed.x, killer.landed.z - u.landed.z) : -1;
      out.deaths.push({ t: m.time, id: u.id, char: u.charId, by: killer ? 'player' : src && src.isMonster ? 'monster' : 'storm', killer: killer ? killer.id : 0, hit: from, land, level: u.level });
    }
  };
  let spent = 0;
  for (const p of m.players) {
    const b = p.brain;
    const think = b.think;
    b.think = function (dt) {
      const t0 = performance.now();
      think.call(b, dt);
      spent += performance.now() - t0;
    };
  }
  const track = m.players.map(() => ({ x: 0, z: 0, want: 0, n: 0, run: 0 }));
  m.start();
  let mark = 0;
  while (!m.over && m.time < maxSeconds) {
    m.tick();
    out.tick += m.tickMs;
    out.ticks++;
    if (onTick) onTick(m);
    m.players.forEach((p, i) => {
      if (p.life !== LIFE.ALIVE || p.dropping) return;
      if (!p.landed) p.landed = { x: p.x, z: p.z };
      // Stuck: wanted to move for 2 seconds and went nowhere.
      const q = track[i];
      q.want += Math.hypot(p.input.mx, p.input.mz) > 0.5 && !m.locked ? 1 : 0;
      if (++q.n < 40) return;
      if (q.want > 32) {
        out.moving++;
        if (Math.hypot(p.x - q.x, p.z - q.z) < 0.8) {
          out.stuck++;
          if (++q.run === 5) out.stuckLong++;
        } else q.run = 0;
      } else q.run = 0;
      q.x = p.x;
      q.z = p.z;
      q.n = q.want = 0;
    });
    while (mark < MARKS.length && m.time >= MARKS[mark]) out.alive[MARKS[mark++]] = m.aliveCount / total;
  }
  while (mark < MARKS.length) out.alive[MARKS[mark++]] = 0;
  out.time = m.time;
  out.think = spent / out.ticks;
  out.tick /= out.ticks;
  const w = m.players.filter((p) => p.team === m.winner);
  out.winner = { chars: w.map((p) => p.charId), level: Math.max(0, ...w.map((p) => p.level)), kills: w.reduce((a, p) => a + p.kills, 0) };
  out.levels = m.players.map((p) => p.level).sort((a, b) => b - a);
  out.tier4 = m.players.filter((p) => p.upgrades.some((l) => l.some((u) => u.t === 4))).length;
  return out;
}

const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const pct = (v) => `${Math.round(v * 100)}%`;

function summary(runs) {
  const mode = runs[0].mode;
  const deaths = runs.flatMap((r) => r.deaths);
  const by = (k) => pct(deaths.filter((d) => d.by === k).length / Math.max(1, deaths.length));
  const early = deaths.filter((d) => d.t < 45);
  console.log(`== ${mode}, ${runs.length} matches`);
  console.log(`length (s): ${runs.map((r) => Math.round(r.time)).join(' ')}   mean ${Math.round(mean(runs.map((r) => r.time)))}`);
  console.log(`alive: ${MARKS.map((t) => `${t}s ${pct(mean(runs.map((r) => r.alive[t])))}`).join('  ')}`);
  console.log(`half the lobby is out at (s): ${runs.map((r) => Math.round((r.deaths[Math.floor(r.m.players.length / 2) - 1] || { t: r.time }).t)).join(' ')}`);
  console.log(`first out (s): ${runs.map((r) => Math.round(r.deaths[0] ? r.deaths[0].t : 0)).join(' ')}   out before 45 s: ${early.length} (landing distance ${early.map((d) => Math.round(d.land)).join(' ') || '-'})`);
  console.log(`cause: players ${by('player')}, monsters ${by('monster')}, storm ${by('storm')}`);
  console.log(`winner level ${runs.map((r) => r.winner.level).join(' ')}   tier 4 holders per match ${runs.map((r) => r.tier4).join(' ')}   tenth best level ${runs.map((r) => r.levels[9] || 0).join(' ')}`);
  const wins = {};
  const place = {};
  for (const r of runs) {
    for (const c of r.winner.chars) wins[c] = (wins[c] || 0) + 1;
    for (const d of r.deaths) (place[d.char] ||= []).push(d.t);
  }
  console.log(`wins: ${JSON.stringify(wins)}   mean survival: ${CHAR_IDS.map((c) => `${c} ${Math.round(mean(place[c] || [0]))}s`).join(', ')}`);
  const sum = (k) => mean(runs.map((r) => r.m.players.reduce((a, p) => a + (p.rec[k] || 0), 0)));
  console.log(`per match: chests ${Math.round(sum('chests'))}, monster kills ${Math.round(sum('monsterKills'))}, bosses ${sum('bossKills').toFixed(1)}, revives ${sum('revives').toFixed(1)}, downs ${Math.round(sum('downs'))}`);
  console.log(`stuck: ${((100 * runs.reduce((a, r) => a + r.stuck, 0)) / Math.max(1, runs.reduce((a, r) => a + r.moving, 0))).toFixed(2)}% of 2 s windows, ${runs.reduce((a, r) => a + r.stuckLong, 0)} times for 10 s`);
  console.log(`cost: brains ${mean(runs.map((r) => r.think)).toFixed(3)} ms, whole tick ${mean(runs.map((r) => r.tick)).toFixed(3)} ms on average`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const mode = args[0] || 'solo';
  const first = Number(args[1] || 1);
  const n = Number(args[2] || 3);
  const runs = [];
  const opts = Object.fromEntries(process.argv.slice(2).filter((a) => /^--\w+=/.test(a)).map((a) => [a.slice(2, a.indexOf('=')), Number(a.slice(a.indexOf('=') + 1))]));
  whatIf(opts);
  for (let s = first; s < first + n; s++) {
    const r = playMatch(mode, s);
    runs.push(r);
    if (process.argv.includes('-v')) console.log(`seed ${s}: ${Math.round(r.time)}s, winner ${r.winner.chars.join('+')} level ${r.winner.level} kills ${r.winner.kills}, tick ${r.tick.toFixed(2)} ms`);
  }
  summary(runs);
}
