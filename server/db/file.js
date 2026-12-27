// The same interface on top of one JSON file, for local development without a database.
// Every change is written to a temporary file and renamed, so a crash never leaves a half-written file.
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { dirname } from 'node:path';
import { MODES, modeKind } from '../../shared/constants.js';
import { MAX_SESSIONS_PER_USER, RESULT_RETENTION_DAYS } from './retention.js';

const DAY = 86400000;
const newTotals = () => ({ wins: 0, matches: 0, kills: 0, bestPlace: 0, xp: 0 });

export class FileStore {
  constructor(config, log) {
    this.kind = 'file';
    this.file = config.dataFile;
    this.log = log;
    this.lastOk = 0;
    this.lastError = '';
    this.queue = Promise.resolve();
  }

  async init() {
    await mkdir(dirname(this.file), { recursive: true });
    let text = '';
    try {
      text = await readFile(this.file, 'utf8');
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
    if (text) {
      try {
        this.db = JSON.parse(text);
      } catch {
        const aside = `${this.file}.broken-${Date.now()}`;
        await rename(this.file, aside);
        this.log.error('the data file is not valid JSON; moved it aside and started empty', { movedTo: aside });
      }
    }
    this.db = Object.assign({ users: {}, sessions: {}, results: {} }, this.db);
    this._upgradeOldData();
    this.lastOk = Date.now();
    this.log.info('using a local JSON file for accounts', { file: this.file });
  }

  // The same as migration 2 for Postgres: only wins that match results prove to be battle royale wins count
  // towards mastery and the totals per kind.
  _upgradeOldData() {
    const old = Object.values(this.db.users).filter((u) => !u.modes);
    for (const u of old) {
      u.modes = {};
      for (const c of Object.values(u.chars)) c.masteryWins = 0;
    }
    const ids = new Set(old.map((u) => u.id));
    for (const [key, r] of Object.entries(this.db.results)) {
      const id = key.slice(key.lastIndexOf(':') + 1);
      if (!ids.has(id)) continue;
      const u = this.db.users[id];
      const { br } = MODES[r.mode] || {};
      const t = (u.modes[br ? 'br' : 'duel'] ||= newTotals());
      t.matches++;
      t.wins += r.won ? 1 : 0;
      t.kills += r.kills;
      t.xp += r.xp;
      if (br || kind === 'cup') t.bestPlace = t.bestPlace ? Math.min(t.bestPlace, r.place) : r.place;
      const c = u.chars[r.charId];
      if (br && r.won && c) c.masteryWins = Math.min(c.wins, c.masteryWins + 1);
    }
  }

  // Runs one change at a time. If it cannot be saved, memory is rolled back so that what callers
  // were told always matches what is on disk.
  change(fn) {
    const job = this.queue.then(async () => {
      const before = JSON.stringify(this.db);
      try {
        const r = fn(this.db);
        const after = JSON.stringify(this.db);
        if (after !== before) await this.write(after);
        this.lastOk = Date.now();
        this.lastError = '';
        return r;
      } catch (err) {
        this.db = JSON.parse(before);
        this.lastError = err.message;
        throw err;
      }
    });
    this.queue = job.catch(() => {});
    return job;
  }

  async write(text) {
    const tmp = `${this.file}.${process.pid}.tmp`;
    try {
      const f = await open(tmp, 'w', 0o600);
      try {
        await f.writeFile(text);
        await f.sync();
      } finally {
        await f.close();
      }
      await rename(tmp, this.file);
    } catch (err) {
      await unlink(tmp).catch(() => {});
      throw err;
    }
  }

  async close() {
    await this.queue;
  }

  async ping() {}

  _nameTaken(db, nameKey) {
    return Object.values(db.users).some((u) => u.nameKey === nameKey);
  }

  _addSession(db, userId, s) {
    const now = Date.now();
    db.sessions[s.tokenHash] = { userId, createdAt: now, lastUsedAt: now, expiresAt: s.expiresAt.getTime(), label: s.label || '' };
  }

  _sessionsOf(db, userId) {
    return Object.entries(db.sessions).filter(([, s]) => s.userId === userId);
  }

  _endSessions(db, userId, keep = '') {
    const ended = this._sessionsOf(db, userId).map(([k]) => k).filter((k) => k !== keep);
    for (const k of ended) delete db.sessions[k];
    return ended;
  }

  createUser(u) {
    return this.change((db) => {
      if (u.nameKey && this._nameTaken(db, u.nameKey)) return false;
      db.users[u.id] = {
        id: u.id, name: u.name, nameKey: u.nameKey, isGuest: u.isGuest, passHash: u.passHash, recoveryHash: u.recoveryHash || null, mergedAt: '',
        createdAt: new Date().toISOString(), lastSeen: Date.now(),
        ...newTotals(), lifetime: {}, chars: {}, modes: {}, achievements: [], unlockedAt: {},
      };
      this._addSession(db, u.id, u.session);
      return true;
    });
  }

  upgradeGuest(userId, n) {
    return this.change((db) => {
      const u = db.users[userId];
      if (!u || !u.isGuest) return 'not_guest';
      if (this._nameTaken(db, n.nameKey)) return 'taken';
      Object.assign(u, { name: n.name, nameKey: n.nameKey, passHash: n.passHash, recoveryHash: n.recoveryHash, isGuest: false, lastSeen: Date.now() });
      this._endSessions(db, userId);
      this._addSession(db, userId, n.session);
      return 'ok';
    });
  }

  async getCredentials(nameKey) {
    const u = Object.values(this.db.users).find((x) => x.nameKey === nameKey);
    return u ? { id: u.id, name: u.name, passHash: u.passHash } : null;
  }

  async getCredentialsById(userId) {
    const u = this.db.users[userId];
    return u ? { id: u.id, name: u.name, passHash: u.passHash } : null;
  }

  replacePassHash(userId, oldHash, newHash) {
    return this.change((db) => {
      if (db.users[userId]?.passHash === oldHash) db.users[userId].passHash = newHash;
    });
  }

  changePassword(userId, { passHash, oldHash, session }) {
    return this.change((db) => {
      const u = db.users[userId];
      if (!u || u.passHash !== oldHash) return false;
      u.passHash = passHash;
      this._endSessions(db, userId);
      this._addSession(db, userId, session);
      return true;
    });
  }

  recover(nameKey, codeHash, { passHash, recoveryHash, session }) {
    return this.change((db) => {
      const u = Object.values(db.users).find((x) => x.nameKey === nameKey);
      if (!u || !u.recoveryHash || u.recoveryHash !== codeHash) return null;
      Object.assign(u, { passHash, recoveryHash });
      this._endSessions(db, u.id);
      this._addSession(db, u.id, session);
      return u.id;
    });
  }

  setRecovery(userId, recoveryHash) {
    return this.change((db) => {
      if (db.users[userId]) db.users[userId].recoveryHash = recoveryHash;
    });
  }

  _delete(db, userId) {
    delete db.users[userId];
    this._endSessions(db, userId);
    for (const k of Object.keys(db.results)) if (k.endsWith(`:${userId}`)) delete db.results[k];
  }

  deleteUser(userId) {
    return this.change((db) => this._delete(db, userId));
  }

  createSession(userId, s, passHash) {
    return this.change((db) => {
      const u = db.users[userId];
      if (!u || u.passHash !== passHash) return { ok: false, evicted: [] };
      u.lastSeen = Date.now();
      this._addSession(db, userId, s);
      const mine = this._sessionsOf(db, userId).filter(([k]) => k !== s.tokenHash).sort((a, b) => b[1].lastUsedAt - a[1].lastUsedAt);
      const evicted = mine.slice(MAX_SESSIONS_PER_USER - 1).map(([k]) => k);
      for (const k of evicted) delete db.sessions[k];
      return { ok: true, evicted };
    });
  }

  async getSession(tokenHash) {
    const s = Object.hasOwn(this.db.sessions, tokenHash) ? this.db.sessions[tokenHash] : null;
    if (!s || s.expiresAt <= Date.now()) return null;
    const u = this.db.users[s.userId];
    return u ? {
      userId: u.id, name: u.name, isGuest: u.isGuest, expiresAt: new Date(s.expiresAt), lastUsedAt: new Date(s.lastUsedAt || s.createdAt),
    } : null;
  }

  touchSession(tokenHash, expiresAt) {
    return this.change((db) => {
      const s = db.sessions[tokenHash];
      if (!s) return;
      s.expiresAt = expiresAt.getTime();
      s.lastUsedAt = Date.now();
      if (db.users[s.userId]) db.users[s.userId].lastSeen = Date.now();
    });
  }

  async listSessions(userId) {
    return this._sessionsOf(this.db, userId).filter(([, s]) => s.expiresAt > Date.now())
      .map(([tokenHash, s]) => ({
        tokenHash, createdAt: new Date(s.createdAt), lastUsedAt: new Date(s.lastUsedAt || s.createdAt), label: s.label || '',
      }))
      .sort((a, b) => b.lastUsedAt - a.lastUsedAt);
  }

  deleteSession(tokenHash) {
    return this.change((db) => {
      delete db.sessions[tokenHash];
    });
  }

  deleteOtherSessions(userId, keepHash) {
    return this.change((db) => this._endSessions(db, userId, keepHash));
  }

  _profile(db, userId) {
    const u = db.users[userId];
    if (!u) return null;
    const { id, name, isGuest, createdAt, wins, matches, kills, bestPlace, xp, lifetime, chars, modes, achievements } = u;
    return structuredClone({
      id, name, isGuest, createdAt, hasRecovery: !!u.recoveryHash, mergedAt: u.mergedAt || '',
      wins, matches, kills, bestPlace, xp, lifetime, chars, modes, achievements, unlockedAt: u.unlockedAt || {},
    });
  }

  _save(db, userId, p) {
    const u = db.users[userId];
    const { wins, matches, kills, bestPlace, xp, lifetime, chars, modes, achievements } = p;
    const now = new Date().toISOString();
    const unlockedAt = Object.fromEntries(achievements.map((a) => [a, p.unlockedAt?.[a] || now]));
    Object.assign(u, { wins, matches, kills, bestPlace, xp, lifetime, chars, modes, achievements, unlockedAt, lastSeen: Date.now() });
  }

  async getProfile(userId) {
    return this._profile(this.db, userId);
  }

  applyResult(userId, matchId, reducer, { seen = true } = {}) {
    return this.change((db) => {
      const before = this._profile(db, userId);
      if (!before) return { duplicate: false, outcome: null };
      const key = `${matchId}:${userId}`;
      if (db.results[key]) return { duplicate: true, outcome: db.results[key].outcome };
      const { profile, record, outcome } = reducer(before);
      const { mode, charId, place, total, won, kills, damage, level, seconds, xp, counted } = record;
      db.results[key] = { mode, charId, place, total, won, kills, damage, level, seconds, xp, counted, outcome, seen, at: Date.now() };
      this._save(db, userId, profile);
      return { duplicate: false, outcome };
    });
  }

  mergeGuest(guestId, userId, reducer) {
    return this.change((db) => {
      const guest = this._profile(db, guestId);
      const profile = this._profile(db, userId);
      if (!guest?.isGuest || !profile || profile.isGuest) return { error: 'gone' };
      const r = reducer(guest, profile);
      if (r.error) return { error: r.error };
      this._save(db, userId, r.profile);
      db.users[userId].mergedAt = new Date().toISOString();
      for (const [k, v] of Object.entries(db.results)) {
        if (!k.endsWith(`:${guestId}`)) continue;
        const mine = `${k.slice(0, k.lastIndexOf(':'))}:${userId}`;
        db.results[mine] ||= v;
      }
      this._delete(db, guestId);
      return { outcome: r.outcome };
    });
  }

  setSeen(userId, matchId, seen) {
    return this.change((db) => {
      const r = db.results[`${matchId}:${userId}`];
      if (r) r.seen = seen;
    });
  }

  _resultsOf(db, userId) {
    return Object.entries(db.results).filter(([k]) => k.endsWith(`:${userId}`))
      .map(([k, r]) => ({ key: k, matchId: k.slice(0, k.lastIndexOf(':')), counted: true, seen: true, ...r }));
  }

  _outward({ matchId, at, mode, charId, place, total, won, kills, damage, level, seconds, xp, counted, outcome }) {
    return { matchId, at: new Date(at), mode, charId, place, total, won, kills, damage, level, seconds, xp, counted, outcome };
  }

  async takeUnseen(userId, limit) {
    if (!this._resultsOf(this.db, userId).some((r) => !r.seen)) return [];
    return this.change((db) => {
      const all = this._resultsOf(db, userId).filter((r) => !r.seen).sort((a, b) => a.at - b.at);
      for (const r of all) db.results[r.key].seen = true;
      return all.slice(-limit).map((r) => this._outward(r));
    });
  }

  async recentResults(userId, limit) {
    return this._resultsOf(this.db, userId).sort((a, b) => b.at - a.at).slice(0, limit).map((r) => this._outward(r));
  }

  // ---- leaderboards ----

  _board({ by, kind, days }) {
    if (!['wins', 'kills', 'xp'].includes(by)) throw new Error(`unknown leaderboard ${by}`);
    const users = Object.values(this.db.users).filter((u) => !u.isGuest);
    let rows;
    if (!days) rows = users.map((u) => ({ id: u.id, name: u.name, ...(kind === 'all' ? u : u.modes[kind] || newTotals()) }));
    else {
      const sums = new Map(users.map((u) => [u.id, { id: u.id, name: u.name, ...newTotals() }]));
      const since = Date.now() - days * DAY;
      for (const [k, r] of Object.entries(this.db.results)) {
        const t = sums.get(k.slice(k.lastIndexOf(':') + 1));
        const { br } = MODES[r.mode] || {};
        if (!t || r.at < since || r.counted === false || (kind !== 'all' && kind !== (MODES[r.mode] ? modeKind(r.mode) : 'duel'))) continue;
        t.matches++;
        t.wins += r.won ? 1 : 0;
        t.kills += r.kills;
        t.xp += r.xp;
        if (br || kind === 'cup') t.bestPlace = t.bestPlace ? Math.min(t.bestPlace, r.place) : r.place;
      }
      rows = [...sums.values()];
    }
    const second = by === 'wins' ? 'kills' : 'wins';
    return rows.filter((t) => t.matches > 0)
      .sort((a, b) => b[by] - a[by] || b[second] - a[second] || (a.id < b.id ? -1 : 1))
      .map(({ id, name, wins, matches, kills, xp, bestPlace }) => ({ id, name, wins, matches, kills, xp, bestPlace }));
  }

  async board(which, limit) {
    return this._board(which).slice(0, limit);
  }

  async around(which, userId, n) {
    const rows = this._board(which);
    const i = rows.findIndex((r) => r.id === userId);
    return i < 0 ? null : { rank: i + 1, rows: rows.slice(Math.max(0, i - n), i + n + 1) };
  }

  prune() {
    return this.change((db) => {
      const n = { sessions: 0, guests: 0, results: 0 };
      const now = Date.now();
      const live = new Set();
      for (const [k, s] of Object.entries(db.sessions)) {
        if (s.expiresAt <= now) {
          delete db.sessions[k];
          n.sessions++;
        } else live.add(s.userId);
      }
      for (const u of Object.values(db.users)) {
        if (u.isGuest && !live.has(u.id) && u.lastSeen < now - DAY) {
          delete db.users[u.id];
          n.guests++;
        }
      }
      for (const [k, r] of Object.entries(db.results)) {
        if (r.at < now - RESULT_RETENTION_DAYS * DAY || !db.users[k.slice(k.lastIndexOf(':') + 1)]) {
          delete db.results[k];
          n.results++;
        }
      }
      return n;
    });
  }
}
