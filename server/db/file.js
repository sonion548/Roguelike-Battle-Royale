// The same interface on top of one JSON file, for local development without a database.
// Every change is written to a temporary file and renamed, so a crash never leaves a half-written file.
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { dirname } from 'node:path';
import { MAX_SESSIONS_PER_USER, RESULT_RETENTION_DAYS } from './retention.js';

const DAY = 86400000;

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
    this.lastOk = Date.now();
    this.log.info('using a local JSON file for accounts', { file: this.file });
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
    db.sessions[s.tokenHash] = { userId, createdAt: Date.now(), expiresAt: s.expiresAt.getTime() };
  }

  createUser(u) {
    return this.change((db) => {
      if (u.nameKey && this._nameTaken(db, u.nameKey)) return false;
      db.users[u.id] = {
        id: u.id, name: u.name, nameKey: u.nameKey, isGuest: u.isGuest, passHash: u.passHash,
        createdAt: new Date().toISOString(), lastSeen: Date.now(),
        wins: 0, matches: 0, kills: 0, bestPlace: 0, xp: 0, lifetime: {}, chars: {}, achievements: [],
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
      Object.assign(u, { name: n.name, nameKey: n.nameKey, passHash: n.passHash, isGuest: false, lastSeen: Date.now() });
      for (const [k, s] of Object.entries(db.sessions)) if (s.userId === userId) delete db.sessions[k];
      this._addSession(db, userId, n.session);
      return 'ok';
    });
  }

  async getCredentials(nameKey) {
    const u = Object.values(this.db.users).find((x) => x.nameKey === nameKey);
    return u ? { id: u.id, name: u.name, passHash: u.passHash } : null;
  }

  setPassHash(userId, passHash) {
    return this.change((db) => {
      if (db.users[userId]) db.users[userId].passHash = passHash;
    });
  }

  changePassword(userId, passHash, session) {
    return this.change((db) => {
      if (db.users[userId]) db.users[userId].passHash = passHash;
      for (const [k, s] of Object.entries(db.sessions)) if (s.userId === userId) delete db.sessions[k];
      this._addSession(db, userId, session);
    });
  }

  createSession(userId, s) {
    return this.change((db) => {
      if (db.users[userId]) db.users[userId].lastSeen = Date.now();
      this._addSession(db, userId, s);
      const mine = Object.entries(db.sessions).filter(([, x]) => x.userId === userId);
      mine.sort((a, b) => b[1].createdAt - a[1].createdAt || (a[0] === s.tokenHash ? -1 : 1));
      for (const [k] of mine.slice(MAX_SESSIONS_PER_USER)) delete db.sessions[k];
    });
  }

  async getSession(tokenHash) {
    const s = Object.hasOwn(this.db.sessions, tokenHash) ? this.db.sessions[tokenHash] : null;
    if (!s || s.expiresAt <= Date.now()) return null;
    const u = this.db.users[s.userId];
    return u ? { userId: u.id, name: u.name, isGuest: u.isGuest, expiresAt: new Date(s.expiresAt) } : null;
  }

  extendSession(tokenHash, expiresAt) {
    return this.change((db) => {
      const s = db.sessions[tokenHash];
      if (!s) return;
      s.expiresAt = expiresAt.getTime();
      if (db.users[s.userId]) db.users[s.userId].lastSeen = Date.now();
    });
  }

  deleteSession(tokenHash) {
    return this.change((db) => {
      delete db.sessions[tokenHash];
    });
  }

  _profile(db, userId) {
    const u = db.users[userId];
    if (!u) return null;
    const { id, name, isGuest, createdAt, wins, matches, kills, bestPlace, xp, lifetime, chars, achievements } = u;
    return structuredClone({ id, name, isGuest, createdAt, wins, matches, kills, bestPlace, xp, lifetime, chars, achievements });
  }

  async getProfile(userId) {
    return this._profile(this.db, userId);
  }

  applyResult(userId, matchId, reducer) {
    return this.change((db) => {
      const before = this._profile(db, userId);
      if (!before) return { duplicate: false, outcome: null };
      const key = `${matchId}:${userId}`;
      if (db.results[key]) return { duplicate: true, outcome: db.results[key].outcome };
      const { profile: p, record, outcome } = reducer(before);
      db.results[key] = { ...record, outcome, at: Date.now() };
      const { wins, matches, kills, bestPlace, xp, lifetime, chars, achievements } = p;
      Object.assign(db.users[userId], { wins, matches, kills, bestPlace, xp, lifetime, chars, achievements, lastSeen: Date.now() });
      return { duplicate: false, outcome };
    });
  }

  _board(by) {
    if (!['wins', 'kills', 'xp'].includes(by)) throw new Error(`unknown leaderboard ${by}`);
    const second = by === 'wins' ? 'kills' : 'wins';
    return Object.values(this.db.users)
      .filter((u) => !u.isGuest && u.matches > 0)
      .sort((a, b) => b[by] - a[by] || b[second] - a[second] || (a.id < b.id ? -1 : 1));
  }

  async rank(by, userId) {
    return this._board(by).findIndex((u) => u.id === userId) + 1;
  }

  async leaderboard(by, limit) {
    return this._board(by).slice(0, limit)
      .map(({ name, wins, matches, kills, xp, bestPlace }) => ({ name, wins, matches, kills, xp, bestPlace }));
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
