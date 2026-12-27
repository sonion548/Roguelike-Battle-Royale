// The leaderboard with a short cache: the table changes slowly and everyone looks at it. Ranks come from
// the same cached table as the rows, so that the two never disagree.
import { MODE_KINDS } from '../shared/constants.js';
import { ApiError } from './errors.js';

const TOP = 100;
const NEAR = 3; // rows shown before and after your own
const BYS = ['wins', 'kills', 'xp'];
const KINDS = ['all', ...MODE_KINDS];
const PERIODS = { all: 0, month: 30, week: 7 };
const NO_ROW = { rank: -1, name: '', wins: 0, matches: 0, kills: 0, xp: 0, bestPlace: -1 };

const pick = (value, options, name) => {
  const v = value ?? options[0];
  if (!options.includes(v)) throw new ApiError(400, 'bad_request', `${name} must be one of: ${options.join(', ')}.`);
  return v;
};
const shown = ({ id, ...r }, rank) => ({ rank, ...r, bestPlace: r.bestPlace || -1 }); // eslint-disable-line no-unused-vars

export class Leaderboard {
  constructor(store, cacheMs) {
    Object.assign(this, { store, cacheMs });
    this.boards = new Map(); // 'by mode period' -> {at, rows: promise}
    this.places = new Map(); // the same with a user id in front -> {at, near: promise}, oldest first
  }

  // Counting everybody above a player takes a while with many accounts, so it is cached as well.
  _place(key, which, userId, since) {
    const k = `${userId} ${key}`;
    let e = this.places.get(k);
    if (!e || Date.now() - e.at >= this.cacheMs || e.at < since) {
      if (this.places.size >= 2000) this.places.delete(this.places.keys().next().value);
      e = { at: Date.now(), near: this.store.around(which, userId, NEAR) };
      this.places.delete(k);
      this.places.set(k, e);
      e.near.catch(() => this.places.get(k) === e && this.places.delete(k));
    }
    return e.near;
  }

  _board(key, which, since) {
    let b = this.boards.get(key);
    if (!b || Date.now() - b.at >= this.cacheMs || b.at < since) {
      b = { at: Date.now(), rows: this.store.board(which, TOP) };
      this.boards.set(key, b);
      b.rows.catch(() => this.boards.get(key) === b && this.boards.delete(key));
    }
    return b.rows;
  }

  // who: the signed-in user or null; lastSaved: when their latest result was stored.
  async get(query, who, lastSaved) {
    const by = pick(query.by, BYS, 'by');
    const mode = pick(query.mode, KINDS, 'mode');
    const period = pick(query.period, Object.keys(PERIODS), 'period');
    const limit = Number(query.limit ?? 50);
    if (!Number.isInteger(limit) || limit < 1 || limit > TOP) throw new ApiError(400, 'bad_request', `limit must be 1 to ${TOP}.`);
    const which = { by, kind: mode, days: PERIODS[period] };
    const key = `${by} ${mode} ${period}`;

    // Whoever just finished a match gets a table that already contains it.
    let rows = await this._board(key, which, who && !who.isGuest ? lastSaved : 0);
    const answer = { by, mode, period, you: -1, youReason: '', youRow: NO_ROW, around: [] };
    if (who?.isGuest) answer.youReason = 'guest';
    else if (who) {
      let i = rows.findIndex((r) => r.id === who.userId);
      if (i < 0) {
        const near = await this._place(key, which, who.userId, lastSaved);
        if (near && near.rank <= TOP) {
          // They entered the table after it was cached.
          rows = await this._board(key, which, Date.now() + 1);
          i = rows.findIndex((r) => r.id === who.userId);
        }
        if (i < 0 && near) {
          const at = near.rows.findIndex((r) => r.id === who.userId);
          answer.around = near.rows.map((r, k) => shown(r, near.rank - at + k));
          answer.you = near.rank;
          answer.youRow = answer.around[at];
        }
      }
      if (i >= 0) {
        answer.you = i + 1;
        answer.youRow = shown(rows[i], i + 1);
        const from = Math.max(0, i - NEAR);
        answer.around = rows.slice(from, i + NEAR + 1).map((r, k) => shown(r, from + k + 1));
      }
      if (answer.you < 0) answer.youReason = 'no_matches';
    }
    return { ...answer, rows: rows.slice(0, limit).map((r, k) => shown(r, k + 1)) };
  }
}
