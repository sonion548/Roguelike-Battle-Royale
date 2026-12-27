// What a finished match does to an account, and saving it exactly once even while the database is away.
import { MASTERY_WINS, MODES, modeKind } from '../shared/constants.js';
import { countsForMastery, hasMastery, masteryWins } from '../shared/data/achievements.js';
import { isDataError } from './db/postgres.js';

// What a match must be to give anything (a win, XP, achievements, a place on the leaderboard).
export const RULES = {
  minDuelSeconds: 30, // no duel shorter than this counts, however it ended
  forfeitSeconds: 60, // a duel that ended by leaving needs this much time and one finished round
  // Two friends, or two accounts of one person, may play as often as they like, but only the first few
  // duels of a day against the same opponent, or against people on the same internet address, give anything.
  duelsPerFoe: 3,
  duelsPerAddress: 6,
  minRoyaleSeconds: 60, // leaving a battle royale at once without a kill gives no XP
  mergeEveryDays: 7, // how often a guest may be merged into an account
};
const NOTES = {
  short: 'This duel ended too early to count.',
  foe: 'You already had enough duels with this opponent today. More of them are just for fun.',
  address: 'You already had enough duels with players on this network today. More of them are just for fun.',
  duelWin: '1v1 wins do not count towards mastery.',
  cupWin: 'Tournament wins do not count towards mastery.',
};

const whole = (v, min, max) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : min);
const today = (now) => new Date(now).toISOString().slice(0, 10);
export const kindOf = modeKind;
const newTotals = () => ({ wins: 0, matches: 0, kills: 0, bestPlace: 0, xp: 0 });

// The simulation is trusted, but one NaN must not poison a career total.
// `duel` comes from the match host: {you, foe: rounds won, foeId, foeNet}; foeId is '' for a bot.
export function cleanResult(r, { mode, charId, total, duel }) {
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
    left: r.left === true,
    stats,
    duel: { you: whole(duel?.you ?? 0, 0, 100), foe: whole(duel?.foe ?? 0, 0, 100), foeId: duel?.foeId || '', foeNet: duel?.foeNet || '' },
  };
}

export function xpFor(r) {
  if (MODES[r.mode].cup) { // per stage survived; leaving at once is worth nothing
    if (r.left && r.seconds < RULES.minDuelSeconds) return 0; // a fight that was fought and lost counts, however short
    const stages = Math.round(Math.log2(r.total / Math.max(1, r.place === 1 ? 1 : (r.place - 1) * 2)));
    return Math.min(700, 30 + 45 * stages + (r.won ? 150 : 0) + 10 * r.kills);
  }
  if (!MODES[r.mode].br) return Math.min(300, 30 + (r.won ? 70 : 0) + 10 * r.kills);
  if (r.seconds < RULES.minRoyaleSeconds && !r.kills && !r.won) return 0;
  const placement = r.total > 1 ? Math.round((150 * (r.total - r.place)) / (r.total - 1)) : 0;
  return Math.min(1500, 25 + placement + 20 * r.kills + 5 * r.level + (r.won ? 200 : 0));
}

// '' when the result counts, otherwise the reason why it does not.
// `log` is the player's record of today's rewarded duels: {day, foes: {id: n}, nets: {address hash: n}}.
export function whyNot(r, log) {
  if (!MODES[r.mode].duel) return '';
  const { you, foe, foeId, foeNet } = r.duel;
  const finished = Math.max(you, foe) >= MODES[r.mode].roundsToWin;
  const realForfeit = you + foe >= 1 && r.seconds >= RULES.forfeitSeconds;
  if (r.seconds < RULES.minDuelSeconds || !(finished || realForfeit)) return 'short';
  if (foeId && (log.foes[foeId] || 0) >= RULES.duelsPerFoe) return 'foe';
  if (foeId && foeNet && (log.nets[foeNet] || 0) >= RULES.duelsPerAddress) return 'address';
  return '';
}

function add(t, r, xp, br = MODES[r.mode].br) {
  const old = t || newTotals();
  return {
    ...old,
    wins: old.wins + (r.won ? 1 : 0), matches: old.matches + 1, kills: old.kills + r.kills, xp: old.xp + xp,
    bestPlace: br ? (old.bestPlace ? Math.min(old.bestPlace, r.place) : r.place) : old.bestPlace,
  };
}

const lifetimeOf = (p, catalog) => (p.lifetime && p.lifetime.chars ? p.lifetime : catalog.newLifetime());
const duelLog = (lifetime, now) => (lifetime.duels?.day === today(now) ? lifetime.duels : { day: today(now), foes: {}, nets: {} });

// The best attempt at each achievement that has to be done within one match, so that the profile can say
// "399 of 400".
function attemptsAfter(old, r, catalog, owned) {
  const out = {};
  for (const a of catalog.achievements) {
    if (a.test?.scope !== 'match' || owned.includes(a.id)) continue;
    let best = old?.[a.id];
    if (a.char === r.charId) {
      const { value } = catalog.achievementProgress(a, r, null);
      if (value > 0) best = Math.max(best ?? 0, Math.round(value * 100) / 100);
    }
    if (best !== undefined) out[a.id] = best;
  }
  return out;
}

// Reducer for store.applyResult.
export function resultReducer(catalog, r, now = Date.now()) {
  return (p) => {
    const saved = lifetimeOf(p, catalog);
    const log = duelLog(saved, now);
    const why = whyNot(r, log);
    const record = { ...r, kind: kindOf(r.mode), counted: !why, xp: 0 };
    if (why) {
      const outcome = { xp: 0, unlocked: [], masteryWins: masteryWins(p, r.charId), masteryCounted: false, counted: false, note: NOTES[why] };
      return { profile: p, record, outcome };
    }

    const xp = xpFor(r);
    record.xp = xp;
    const char = add(p.chars[r.charId], r, xp);
    char.masteryWins = masteryWins(p, r.charId) + (countsForMastery(r) ? 1 : 0);
    const profile = {
      ...p, ...add(p, r, xp),
      chars: { ...p.chars, [r.charId]: char },
      modes: { ...p.modes, [record.kind]: add(p.modes[record.kind], r, xp, !MODES[r.mode].duel) },
    };
    const lifetime = catalog.mergeLifetime(saved, r);
    const done = catalog.completedAchievements(r, lifetime, p.achievements);
    profile.achievements = [...p.achievements, ...done];
    lifetime.attempts = attemptsAfter(saved.attempts, r, catalog, profile.achievements);
    const { foeId, foeNet } = r.duel;
    lifetime.duels = !foeId ? log : {
      day: log.day,
      foes: { ...log.foes, [foeId]: (log.foes[foeId] || 0) + 1 },
      nets: foeNet ? { ...log.nets, [foeNet]: (log.nets[foeNet] || 0) + 1 } : log.nets,
    };
    profile.lifetime = lifetime;

    const unlocked = done.map((id) => catalog.achievementName(id));
    if (!hasMastery(p, r.charId) && hasMastery(profile, r.charId)) {
      unlocked.push(`${catalog.charName(r.charId)} mastery: ${catalog.masteryName(r.charId)}`);
    }
    const masteryCounted = countsForMastery(r);
    const outcome = {
      xp, unlocked, masteryWins: char.masteryWins, masteryCounted, counted: true, note: r.won && !masteryCounted ? (MODES[r.mode].cup ? NOTES.cupWin : NOTES.duelWin) : '',
    };
    return { profile, record, outcome };
  };
}

export { hasMastery };

// ---- merging a guest into an account ----

// Which lifetime stats keep their best value instead of a sum is decided by mergeLifetime; asking it keeps
// that rule in one place.
function keepsBest(catalog, key) {
  const r = { mode: Object.keys(MODES)[0], charId: catalog.charIds[0], place: 1, kills: 0, damage: 0, level: 1, seconds: 1, stats: { [key]: 1 } };
  return catalog.mergeLifetime(catalog.mergeLifetime(catalog.newLifetime(), r), r).stats[key] === 1;
}

function mergeStats(a = {}, b = {}, catalog) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = !(k in out) ? v : keepsBest(catalog, k) ? Math.max(out[k], v) : out[k] + v;
  return out;
}

const minPlace = (a, b) => (a && b ? Math.min(a, b) : a || b || 0);
const sumTotals = (a, b) => ({
  ...a, wins: a.wins + b.wins, matches: a.matches + b.matches, kills: a.kills + b.kills, xp: a.xp + b.xp, bestPlace: minPlace(a.bestPlace, b.bestPlace),
});
const sumLife = (a, b, catalog) => ({
  ...a, matches: a.matches + b.matches, wins: a.wins + b.wins, kills: a.kills + b.kills, damage: a.damage + b.damage, stats: mergeStats(a.stats, b.stats, catalog),
});

// Reducer for store.mergeGuest: adds everything the guest has to the account.
export function mergeReducer(catalog, now = Date.now()) {
  return (g, p) => {
    if (p.mergedAt && now - Date.parse(p.mergedAt) < RULES.mergeEveryDays * 86400000) return { error: 'too_soon' };
    const [lg, lp] = [lifetimeOf(g, catalog), lifetimeOf(p, catalog)];
    const chars = { ...p.chars };
    for (const [id, c] of Object.entries(g.chars)) {
      chars[id] = { ...sumTotals(chars[id] || newTotals(), c), masteryWins: masteryWins(p, id) + masteryWins(g, id) };
    }
    const modes = { ...p.modes };
    for (const [k, m] of Object.entries(g.modes)) modes[k] = sumTotals(modes[k] || newTotals(), m);
    const lifetime = { ...sumLife(lp, lg, catalog), seconds: lp.seconds + lg.seconds, chars: { ...lp.chars } };
    for (const [id, c] of Object.entries(lg.chars)) lifetime.chars[id] = lp.chars[id] ? sumLife(lp.chars[id], c, catalog) : c;
    lifetime.best = {
      place: minPlace(lp.best?.place, lg.best?.place),
      kills: Math.max(lp.best?.kills || 0, lg.best?.kills || 0), level: Math.max(lp.best?.level || 0, lg.best?.level || 0),
    };
    // Today's duel counters add up as well, or guests would be a way around the limit.
    const [dg, dp] = [duelLog(lg, now), duelLog(lp, now)];
    const count = (a, b) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, (a[k] || 0) + (b[k] || 0)]));
    lifetime.duels = { day: dp.day, foes: count(dp.foes, dg.foes), nets: count(dp.nets, dg.nets) };

    const owned = [...new Set([...p.achievements, ...g.achievements])];
    // Career totals may now be enough for an achievement that neither had alone.
    const more = catalog.completedAchievements(null, lifetime, owned);
    const achievements = [...owned, ...more];
    lifetime.attempts = {};
    for (const a of catalog.achievements) {
      const v = [lp.attempts?.[a.id], lg.attempts?.[a.id]].filter((x) => x !== undefined);
      if (v.length && !achievements.includes(a.id)) lifetime.attempts[a.id] = Math.max(...v);
    }
    const profile = {
      ...p, ...sumTotals(p, g), chars, modes, lifetime, achievements, unlockedAt: { ...g.unlockedAt, ...p.unlockedAt },
    };
    const unlocked = achievements.filter((a) => !p.achievements.includes(a)).map((id) => catalog.achievementName(id));
    for (const id of Object.keys(g.chars)) {
      if (!hasMastery(p, id) && hasMastery(profile, id)) unlocked.push(`${catalog.charName(id)} mastery: ${catalog.masteryName(id)}`);
    }
    return { profile, outcome: { wins: g.wins, matches: g.matches, kills: g.kills, xp: g.xp, unlocked } };
  };
}

// ---- what the client sees ----

// Account data for the client: fixed fields and typed arrays only, as Unity's JsonUtility needs.
export function publicProfile(p, catalog) {
  const life = lifetimeOf(p, catalog);
  const kinds = { br: p.modes?.br || newTotals(), duel: p.modes?.duel || newTotals(), cup: p.modes?.cup || newTotals() };
  return {
    id: p.id, name: p.name, guest: p.isGuest, createdAt: p.createdAt, hasRecovery: !!p.hasRecovery,
    wins: p.wins, matches: p.matches, kills: p.kills, bestPlace: p.bestPlace || -1, xp: p.xp,
    damage: Math.round(life.damage || 0), seconds: Math.round(life.seconds || 0),
    bestKills: life.best?.kills || 0, bestLevel: life.best?.level || 0,
    masteryNeeded: MASTERY_WINS,
    kinds: Object.entries(kinds).map(([kind, t]) => ({ kind, wins: t.wins, matches: t.matches, kills: t.kills, bestPlace: t.bestPlace || -1, xp: t.xp })),
    chars: catalog.charIds.map((charId) => {
      const c = p.chars[charId] || newTotals();
      return {
        charId, wins: c.wins, masteryWins: masteryWins(p, charId), matches: c.matches, kills: c.kills, bestPlace: c.bestPlace || -1, xp: c.xp,
        mastery: hasMastery(p, charId),
      };
    }),
    unlocked: [...p.achievements],
    achievements: catalog.achievements.map((a) => {
      const done = p.achievements.includes(a.id);
      const g = catalog.achievementProgress(a, null, life);
      const best = a.test?.scope === 'match' ? life.attempts?.[a.id] || 0 : g.value;
      const value = done ? g.min : Math.max(0, Math.min(Math.floor(best), Math.ceil(g.min) - 1));
      return { id: a.id, done, value, min: g.min, at: p.unlockedAt?.[a.id] || '' };
    }),
    stats: Object.entries(life.stats || {}).map(([key, value]) => ({ key, value: Math.round(value) })),
  };
}

// The `result` message (and a row of GET /api/me/matches) from what is stored.
export function publicResult(r, extra = {}) {
  const o = r.outcome || {};
  return {
    matchId: r.matchId, mode: r.mode, charId: r.charId, place: r.place, total: r.total, won: r.won, kills: r.kills, damage: r.damage,
    level: r.level, seconds: r.seconds, xp: o.xp ?? 0, unlocked: o.unlocked || [], masteryWins: o.masteryWins || 0,
    masteryCounted: o.masteryCounted === true, counted: o.counted !== false, note: o.note || '', ...extra,
  };
}

// Saves results and keeps trying while the database is unreachable (asleep, restarting) or cannot take
// changes (full, read-only). Only a result the database refuses as such is given up early.
export class ResultSaver {
  constructor(store, catalog, log, { baseDelayMs = 1000, maxAttempts = 3000 } = {}) {
    Object.assign(this, { store, catalog, log, baseDelayMs, maxAttempts });
    this.pending = new Set();
    this.savedAt = new Map(); // userId -> when their last result was saved, for the leaderboard cache
  }

  busy(userId) {
    return [...this.pending].some((j) => j.userId === userId);
  }

  // Resolves with the outcome (see resultReducer), or null when the result had to be given up or the account
  // is gone. seen(): whether the player is there to see it, asked at the moment of saving.
  save(userId, matchId, result, seen = () => true) {
    const job = { userId, matchId, result, seen, at: Date.now(), hurry: false, wake: null };
    job.promise = this._run(job).finally(() => this.pending.delete(job));
    this.pending.add(job);
    return job.promise;
  }

  async _run(job) {
    const { userId, matchId, result } = job;
    for (let i = 1; ; i++) {
      try {
        // `at`, so that a result that waited past midnight still belongs to its own day.
        const { outcome } = await this.store.applyResult(userId, matchId, resultReducer(this.catalog, result, job.at), { seen: job.seen() });
        this.savedAt.delete(userId);
        this.savedAt.set(userId, Date.now());
        if (this.savedAt.size > 5000) this.savedAt.delete(this.savedAt.keys().next().value);
        return outcome;
      } catch (err) {
        const last = i >= this.maxAttempts || ((isDataError(err) || err instanceof TypeError) && i >= 3); // waiting mends neither
        // Half a minute between attempts can last for hours: the first ones and then one an hour are enough.
        if (last || i <= 10 || i % 120 === 0) {
          this.log[last ? 'error' : 'warn'](last ? 'RESULT LOST: could not save a match result' : 'could not save a match result, will retry', {
            userId, matchId, attempt: i, err, ...(last ? { result } : {}),
          });
        }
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
