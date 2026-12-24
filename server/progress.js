// What a finished match does to an account, and saving it exactly once even while the database is away.
import { MASTERY_WINS, MODES } from '../shared/constants.js';
import { isTransient } from './db/postgres.js';

const whole = (v, min, max) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : min);

// The simulation is trusted, but one NaN must not poison a career total.
export function cleanResult(r, { mode, charId, total }) {
  const stats = {};
  for (const [k, v] of Object.entries(r.stats || {})) if (Number.isFinite(v)) stats[k] = Math.max(0, v);
  const t = whole(r.total ?? total, 1, 1000);
  return {
    mode, charId, total: t,
    place: whole(r.place, 1, t),
    won: r.won === true,
    kills: whole(r.kills, 0, 1000),
    damage: whole(r.damage, 0, 100000000),
    level: whole(r.level, 1, 1000),
    seconds: whole(r.seconds, 0, 86400),
    stats,
  };
}

export function xpFor(r) {
  if (!MODES[r.mode].br) return Math.min(300, 30 + (r.won ? 70 : 0) + 10 * r.kills);
  const placement = r.total > 1 ? Math.round((150 * (r.total - r.place)) / (r.total - 1)) : 0;
  return Math.min(1500, 25 + placement + 20 * r.kills + 5 * r.level + (r.won ? 200 : 0));
}

// Reducer for store.applyResult. Wins count towards mastery in every mode, bots or not.
export function resultReducer(catalog, r) {
  return (p) => {
    const br = MODES[r.mode].br;
    const xp = xpFor(r);
    const best = (old) => (br ? (old ? Math.min(old, r.place) : r.place) : old);
    const add = (t) => ({
      wins: t.wins + (r.won ? 1 : 0), matches: t.matches + 1, kills: t.kills + r.kills, bestPlace: best(t.bestPlace), xp: t.xp + xp,
    });
    const before = p.chars[r.charId] || { wins: 0, matches: 0, kills: 0, bestPlace: 0, xp: 0 };
    const after = add(before);
    const saved = p.lifetime && p.lifetime.chars ? p.lifetime : catalog.newLifetime();
    const lifetime = catalog.mergeLifetime(saved, r);
    const done = catalog.completedAchievements(r, lifetime, p.achievements);
    const unlocked = done.map((id) => catalog.achievementName(id));
    if (before.wins < MASTERY_WINS && after.wins >= MASTERY_WINS) {
      unlocked.push(`${catalog.charName(r.charId)} mastery: ${catalog.masteryName(r.charId)}`);
    }
    return {
      profile: { ...p, ...add(p), chars: { ...p.chars, [r.charId]: after }, lifetime, achievements: [...p.achievements, ...done] },
      record: { ...r, xp },
      outcome: { xp, unlocked, masteryWins: after.wins },
    };
  };
}

export const hasMastery = (profile, charId) => (profile.chars[charId]?.wins || 0) >= MASTERY_WINS;

// Account data for the client: fixed fields and typed arrays only, as Unity's JsonUtility needs.
export function publicProfile(p, catalog) {
  const life = p.lifetime && p.lifetime.chars ? p.lifetime : catalog.newLifetime();
  return {
    id: p.id, name: p.name, guest: p.isGuest, createdAt: p.createdAt,
    wins: p.wins, matches: p.matches, kills: p.kills, bestPlace: p.bestPlace || -1, xp: p.xp,
    damage: Math.round(life.damage || 0), seconds: Math.round(life.seconds || 0),
    bestKills: life.best?.kills || 0, bestLevel: life.best?.level || 0,
    masteryNeeded: MASTERY_WINS,
    chars: catalog.charIds.map((charId) => {
      const c = p.chars[charId] || { wins: 0, matches: 0, kills: 0, bestPlace: 0, xp: 0 };
      return { charId, wins: c.wins, matches: c.matches, kills: c.kills, bestPlace: c.bestPlace || -1, xp: c.xp, mastery: hasMastery(p, charId) };
    }),
    unlocked: [...p.achievements],
    achievements: catalog.achievements.map((a) => {
      const done = p.achievements.includes(a.id);
      const g = catalog.achievementProgress(a, null, life);
      return { id: a.id, done, value: done ? g.min : Math.min(Math.round(g.value), g.min), min: g.min };
    }),
    stats: Object.entries(life.stats || {}).map(([key, value]) => ({ key, value: Math.round(value) })),
  };
}

// Saves results and keeps trying while the database is unreachable (asleep, restarting, full).
export class ResultSaver {
  constructor(store, catalog, log, { baseDelayMs = 1000, maxAttempts = 40 } = {}) {
    Object.assign(this, { store, catalog, log, baseDelayMs, maxAttempts });
    this.pending = new Set();
  }

  // Resolves with {xp, unlocked, masteryWins}, or null when the result had to be given up.
  save(userId, matchId, result) {
    const job = { userId, matchId, result, hurry: false, wake: null };
    job.promise = this._run(job).finally(() => this.pending.delete(job));
    this.pending.add(job);
    return job.promise;
  }

  async _run(job) {
    const { userId, matchId, result } = job;
    for (let i = 1; ; i++) {
      try {
        const { outcome } = await this.store.applyResult(userId, matchId, resultReducer(this.catalog, result));
        return outcome;
      } catch (err) {
        const last = i >= this.maxAttempts || (this.store.kind === 'postgres' && !isTransient(err) && err.message !== 'Query read timeout' && i >= 3);
        this.log[last ? 'error' : 'warn'](last ? 'RESULT LOST: could not save a match result' : 'could not save a match result, will retry', {
          userId, matchId, attempt: i, err, ...(last ? { result } : {}),
        });
        if (last) return null;
        const delay = Math.min(30000, this.baseDelayMs * 2 ** (i - 1));
        await new Promise((go) => {
          const t = setTimeout(go, job.hurry ? Math.min(delay, 500) : delay);
          job.wake = () => {
            clearTimeout(t);
            go();
          };
        });
      }
    }
  }

  // On shutdown: retry at once and wait for what is left, up to a limit.
  async flush(timeoutMs) {
    for (const j of this.pending) {
      j.hurry = true;
      j.wake?.();
    }
    let t;
    const limit = new Promise((r) => {
      t = setTimeout(r, timeoutMs);
    });
    await Promise.race([Promise.allSettled([...this.pending].map((j) => j.promise)), limit]);
    clearTimeout(t);
    if (this.pending.size) this.log.error('stopping with unsaved match results', { count: this.pending.size });
    return this.pending.size;
  }
}
