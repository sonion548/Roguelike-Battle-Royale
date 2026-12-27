import { readFileSync } from 'node:fs';
import pg from 'pg';
import { MIGRATIONS } from './migrations.js';
import { MODES, MODE_KINDS, modeKind } from '../../shared/constants.js';
import { MAX_SESSIONS_PER_USER, RESULT_RETENTION_DAYS } from './retention.js';

const MIGRATION_LOCK = 727274001; // arbitrary, only has to be unique to this app

// Turns DATABASE_URL into pg options. TLS rules:
//   sslmode=disable                         no TLS
//   require / prefer / verify-ca / -full    TLS, certificate and host name are verified
//   no-verify                               TLS without verification (explicit opt-out, logs a warning)
//   nothing given                           private or local host: no TLS; anything else: verified TLS
// A Render *internal* URL has a host without dots ("dpg-xxxx-a") and speaks plain TCP on the private
// network. Render external URLs, Neon and Northflank addons have full host names; a Northflank addon that is
// deployed with TLS has a Let's Encrypt certificate for that name, so the default works there.
export function parseDatabaseUrl(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    throw new Error('DATABASE_URL is not a valid URL. It should look like postgresql://user:password@host/database');
  }
  if (!/^postgres(ql)?:$/.test(u.protocol)) throw new Error('DATABASE_URL must start with postgresql:// or postgres://');
  const q = u.searchParams;
  const host = q.get('host') || decodeURIComponent(u.hostname).replace(/^\[(.*)\]$/, '$1');
  const local = host.startsWith('/') || ['localhost', '127.0.0.1', '::1'].includes(host) || !/[.:]/.test(host);
  const mode = q.get('sslmode') || (local ? 'disable' : 'verify-full');
  const warnings = [];
  let ssl;
  switch (mode) {
    case 'disable':
    case 'allow':
      ssl = false;
      if (!local) warnings.push('sslmode=disable on a public host: the database connection is NOT encrypted');
      break;
    case 'no-verify':
      ssl = { rejectUnauthorized: false };
      warnings.push('sslmode=no-verify: the database certificate is NOT checked');
      break;
    case 'prefer':
    case 'require':
    case 'verify-ca':
    case 'verify-full':
      ssl = { rejectUnauthorized: true };
      break;
    default:
      throw new Error(`Unsupported sslmode "${mode}" in DATABASE_URL`);
  }
  const rootCert = q.get('sslrootcert');
  if (ssl && rootCert && rootCert !== 'system') ssl.ca = readFileSync(rootCert, 'utf8');
  const options = {
    host,
    port: Number(q.get('port') || u.port || 5432),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.slice(1)) || decodeURIComponent(u.username),
    ssl,
  };
  if (q.get('options')) options.options = q.get('options');
  if (ssl && ['require', 'prefer'].includes(q.get('channel_binding'))) options.enableChannelBinding = true;
  return { options, warnings };
}

const RETRY_CODES = new Set([
  'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH',
  '57P01', '57P02', '57P03', // terminated by the administrator / crash / still starting up
  '40001', '40P01', // serialization failure, deadlock
  '53300', // too many connections
]);

// The server answers but cannot take changes right now: read-only, disk or memory full, cancelled, locked.
// Trying again at once is pointless, trying again later is not.
const UNAVAILABLE = new Set(['25006', '53100', '53200', '57014', '55P03']);
export const isUnavailable = (err) => UNAVAILABLE.has(err?.code) || err?.message === 'Query read timeout';
// The data itself is refused. No amount of waiting helps.
export const isDataError = (err) => /^2[23]/.test(err?.code || '');

export function isTransient(err) {
  if (!err) return false;
  if (RETRY_CODES.has(err.code) || /^08/.test(err.code || '')) return true;
  return /Connection terminated|Client has encountered a connection error|not queryable|connection timeout|timeout exceeded when trying to connect/i
    .test(err.message || '');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BY = { wins: ['wins', 'kills'], kills: ['kills', 'wins'], xp: ['xp', 'wins'] };
const modesOf = (kind) => Object.keys(MODES).filter((m) => modeKind(m) === kind);
const SLOW_QUERY_MS = 120000; // migrations

// FROM clause for one board: a query with one row for each ranked player.
function boardSource({ by, kind, days }, params) {
  if (!BY[by] || !['all', ...MODE_KINDS].includes(kind)) throw new Error(`unknown leaderboard ${by} ${kind}`);
  const p = (v) => `$${params.push(v)}`;
  if (days) {
    const modes = kind === 'all' ? '' : `AND r.mode = ANY(${p(modesOf(kind))}::text[])`;
    return `(SELECT u.id, u.name, t.* FROM (
      SELECT r.user_id, count(*) FILTER (WHERE r.won)::int AS wins, count(*)::int AS matches, sum(r.kills)::int AS kills,
        sum(r.xp)::bigint AS xp, coalesce(min(r.place) FILTER (WHERE r.mode = ANY(${p(modesOf(kind === 'cup' ? 'cup' : 'br'))}::text[])), 0) AS best_place
      FROM match_results r WHERE r.counted AND r.created_at > now() - make_interval(days => ${p(days)}) ${modes} GROUP BY r.user_id
    ) t JOIN users u ON u.id = t.user_id WHERE NOT u.is_guest)`;
  }
  if (kind === 'all') return '(SELECT id, name, wins, matches, kills, xp, best_place FROM users WHERE NOT is_guest AND matches > 0)';
  return `(SELECT u.id, u.name, m.wins, m.matches, m.kills, m.xp, m.best_place FROM user_modes m JOIN users u ON u.id = m.user_id
    WHERE m.kind = ${p(kind)} AND m.matches > 0 AND NOT u.is_guest)`;
}
const boardRow = (x) => ({ id: x.id, name: x.name, wins: x.wins, matches: x.matches, kills: x.kills, xp: Number(x.xp), bestPlace: x.best_place });
const resultRow = (x) => ({
  matchId: x.match_id, at: x.created_at, mode: x.mode, charId: x.char_id, place: x.place, total: x.total, won: x.won, kills: x.kills,
  damage: x.damage, level: x.level, seconds: x.seconds, xp: x.xp, counted: x.counted, outcome: x.outcome,
});

export class PostgresStore {
  constructor(config, log) {
    this.kind = 'postgres';
    this.log = log;
    const { options, warnings } = parseDatabaseUrl(config.databaseUrl);
    for (const w of warnings) log.warn(w);
    this.where = `${options.host}/${options.database}`;
    this.bootTimeoutMs = config.dbBootTimeoutMs ?? 60000;
    this.lastOk = 0;
    this.lastError = '';
    this.pool = new pg.Pool({
      ...options,
      max: config.pgPoolMax,
      idleTimeoutMillis: 30000, // let go of idle connections so Neon can scale to zero
      connectionTimeoutMillis: 10000,
      query_timeout: 8000, // client side: PgBouncer rejects a statement_timeout start-up option
      keepAlive: true,
      application_name: 'roguelike-br',
    });
    // An idle connection that the server closes (Neon scaling to zero, a restart, maintenance) is
    // reported here. Without a listener the event would end the process.
    this.pool.on('error', (err) => {
      this.lastError = err.message;
      log.warn('idle database connection lost, the next query opens a new one', { reason: err.message });
    });
  }

  // Runs fn(client) on one connection and retries when the connection (not the query) failed.
  // Everything passed in is safe to run again even if a COMMIT succeeded but its reply was lost.
  async run(fn, attempts = 4) {
    for (let i = 1; ; i++) {
      let client;
      let broken;
      const onError = (err) => {
        broken = err;
      };
      try {
        client = await this.pool.connect();
        client.on('error', onError);
        const r = await fn(client);
        this.lastOk = Date.now();
        this.lastError = '';
        return r;
      } catch (err) {
        // After a client-side timeout the connection may still be busy with the old query.
        if (isTransient(err) || err.message === 'Query read timeout') broken = err;
        // Only what says something about the database. A refused value or a taken name does not.
        if (broken || isUnavailable(err)) this.lastError = err.message;
        if (!isTransient(err) || i >= attempts) throw err;
        await sleep(150 * 3 ** (i - 1));
      } finally {
        if (client) {
          client.removeListener('error', onError);
          client.release(broken);
        }
      }
    }
  }

  query(sql, params) {
    return this.run((c) => c.query(sql, params));
  }

  tx(fn, attempts) {
    return this.run(async (c) => {
      await c.query('BEGIN');
      try {
        const r = await fn(c);
        await c.query('COMMIT');
        return r;
      } catch (err) {
        // On a dead or stuck connection there is nothing to roll back: run() throws it away.
        if (!isTransient(err) && err.message !== 'Query read timeout') await c.query('ROLLBACK').catch(() => {});
        throw err;
      }
    }, attempts);
  }

  async init() {
    const deadline = Date.now() + this.bootTimeoutMs;
    for (;;) {
      try {
        const applied = await this.migrate();
        this.log.info('database ready', { db: this.where, tls: !!this.pool.options.ssl, migrationsApplied: applied });
        await this._warnAboutFreeRender();
        return;
      } catch (err) {
        if (!isTransient(err) || Date.now() > deadline) {
          await this.pool.end().catch(() => {});
          if (/self[- ]signed|unable to (get|verify)|certificate|altnames/i.test(err.message)) {
            err.message += ' (On Northflank, deploy the database addon with TLS and link its full host name. On Render use the INTERNAL database URL, which needs no TLS. Otherwise point sslrootcert= at the server\'s CA certificate.)';
          }
          throw new Error(`Cannot use the database at ${this.where}: ${err.message}`, { cause: err });
        }
        this.log.warn('database not reachable yet, retrying', { reason: err.message });
        await sleep(2000);
      }
    }
  }

  // A free Render database is deleted 30 days after it was created. Nothing in the connection tells the
  // plan, so say it whenever the host is one of theirs, with the date it would happen.
  async _warnAboutFreeRender() {
    if (!/^dpg-/.test(this.pool.options.host)) return;
    const { rows } = await this.query('SELECT min(applied_at) AS at FROM schema_migrations');
    this.log.warn('this is a Render database: on the FREE plan it is deleted 30 days after it was created, with all accounts. Paid plans last.', {
      freePlanEndsAboutOrBefore: new Date(rows[0].at.getTime() + 30 * 86400000).toISOString().slice(0, 10),
    });
  }

  // All pending migrations run in one transaction. The advisory lock is transaction-scoped on purpose:
  // session-level locks do not work through PgBouncer (Neon "-pooler" hosts).
  migrate() {
    return this.tx(async (c) => {
      await c.query({ text: 'SELECT pg_advisory_xact_lock($1)', values: [MIGRATION_LOCK], query_timeout: SLOW_QUERY_MS });
      await c.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
        id integer PRIMARY KEY, name text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
      const done = new Set((await c.query('SELECT id FROM schema_migrations')).rows.map((r) => r.id));
      let n = 0;
      for (const m of MIGRATIONS) {
        if (done.has(m.id)) continue;
        await c.query({ text: m.sql, query_timeout: SLOW_QUERY_MS });
        await c.query('INSERT INTO schema_migrations (id, name) VALUES ($1, $2)', [m.id, m.name]);
        n++;
      }
      return n;
    }, 1);
  }

  async close() {
    await this.pool.end();
  }

  async ping() {
    await this.run((c) => c.query('SELECT 1'), 1);
  }

  async createUser(u) {
    return this.tx(async (c) => {
      const r = await c.query(
        `INSERT INTO users (id, name, name_key, is_guest, pass_hash, recovery_hash) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT DO NOTHING`,
        [u.id, u.name, u.nameKey, u.isGuest, u.passHash, u.recoveryHash || null],
      );
      if (!r.rowCount) {
        // Either the name is taken, or this is a retry of our own insert.
        const own = await c.query('SELECT 1 FROM users WHERE id = $1', [u.id]);
        if (!own.rowCount) return false;
      }
      await this._addSession(c, u.id, u.session);
      return true;
    });
  }

  async _addSession(c, userId, s) {
    await c.query(
      `INSERT INTO sessions (token_hash, user_id, expires_at, label) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
      [s.tokenHash, userId, s.expiresAt, s.label || ''],
    );
  }

  async upgradeGuest(userId, u) {
    try {
      return await this.tx(async (c) => {
        const cur = await c.query('SELECT is_guest, pass_hash FROM users WHERE id = $1 FOR UPDATE', [userId]);
        if (!cur.rowCount) return 'not_guest';
        if (!cur.rows[0].is_guest) return cur.rows[0].pass_hash === u.passHash ? 'ok' : 'not_guest';
        await c.query(
          `UPDATE users SET name = $2, name_key = $3, pass_hash = $4, recovery_hash = $5, is_guest = false, last_seen_at = now()
           WHERE id = $1`,
          [userId, u.name, u.nameKey, u.passHash, u.recoveryHash],
        );
        await c.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
        await this._addSession(c, userId, u.session);
        return 'ok';
      });
    } catch (err) {
      if (err.code === '23505') return 'taken';
      throw err;
    }
  }

  async getCredentials(nameKey) {
    const r = await this.query('SELECT id, name, pass_hash FROM users WHERE name_key = $1', [nameKey]);
    return r.rowCount ? { id: r.rows[0].id, name: r.rows[0].name, passHash: r.rows[0].pass_hash } : null;
  }

  async getCredentialsById(userId) {
    const r = await this.query('SELECT id, name, pass_hash FROM users WHERE id = $1', [userId]);
    return r.rowCount ? { id: r.rows[0].id, name: r.rows[0].name, passHash: r.rows[0].pass_hash } : null;
  }

  async replacePassHash(userId, oldHash, newHash) {
    await this.query('UPDATE users SET pass_hash = $3 WHERE id = $1 AND pass_hash = $2', [userId, oldHash, newHash]);
  }

  async _startOver(c, userId, session) {
    await c.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
    await this._addSession(c, userId, session);
  }

  changePassword(userId, { passHash, oldHash, session }) {
    return this.tx(async (c) => {
      // passHash is allowed too: then this is a retry of our own change.
      const r = await c.query('UPDATE users SET pass_hash = $2, last_seen_at = now() WHERE id = $1 AND pass_hash IN ($2, $3)', [userId, passHash, oldHash]);
      if (!r.rowCount) return false;
      await this._startOver(c, userId, session);
      return true;
    });
  }

  recover(nameKey, codeHash, { passHash, recoveryHash, session }) {
    return this.tx(async (c) => {
      const r = await c.query(
        `UPDATE users SET pass_hash = $3, recovery_hash = $4, last_seen_at = now()
         WHERE name_key = $1 AND (recovery_hash = $2 OR (recovery_hash = $4 AND pass_hash = $3)) RETURNING id`,
        [nameKey, codeHash, passHash, recoveryHash],
      );
      if (!r.rowCount) return null;
      await this._startOver(c, r.rows[0].id, session);
      return r.rows[0].id;
    });
  }

  async setRecovery(userId, recoveryHash) {
    await this.query('UPDATE users SET recovery_hash = $2 WHERE id = $1 AND NOT is_guest', [userId, recoveryHash]);
  }

  async deleteUser(userId) {
    await this.query('DELETE FROM users WHERE id = $1', [userId]); // everything else follows by foreign key
  }

  createSession(userId, s, passHash) {
    return this.tx(async (c) => {
      // Locks the row, so that a password change and a login that verified the old password cannot cross,
      // and two logins at once cannot both skip the session limit.
      const u = await c.query('UPDATE users SET last_seen_at = now() WHERE id = $1 AND pass_hash = $2', [userId, passHash]);
      if (!u.rowCount) return { ok: false, evicted: [] };
      await this._addSession(c, userId, s);
      const r = await c.query(
        `DELETE FROM sessions WHERE token_hash IN (
           SELECT token_hash FROM sessions WHERE user_id = $1 AND token_hash <> $3 ORDER BY last_used_at DESC, token_hash OFFSET $2)
         RETURNING token_hash`,
        [userId, MAX_SESSIONS_PER_USER - 1, s.tokenHash],
      );
      return { ok: true, evicted: r.rows.map((x) => x.token_hash) };
    });
  }

  async getSession(tokenHash) {
    const r = await this.query(
      `SELECT s.user_id, s.expires_at, s.last_used_at, u.name, u.is_guest FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [tokenHash],
    );
    if (!r.rowCount) return null;
    const x = r.rows[0];
    return { userId: x.user_id, name: x.name, isGuest: x.is_guest, expiresAt: x.expires_at, lastUsedAt: x.last_used_at };
  }

  async touchSession(tokenHash, expiresAt) {
    await this.query(
      `WITH s AS (UPDATE sessions SET expires_at = $2, last_used_at = now() WHERE token_hash = $1 RETURNING user_id)
       UPDATE users SET last_seen_at = now() FROM s WHERE users.id = s.user_id`,
      [tokenHash, expiresAt],
    );
  }

  async listSessions(userId) {
    const r = await this.query(
      `SELECT token_hash, created_at, last_used_at, label FROM sessions WHERE user_id = $1 AND expires_at > now()
       ORDER BY last_used_at DESC, token_hash`,
      [userId],
    );
    return r.rows.map((x) => ({ tokenHash: x.token_hash, createdAt: x.created_at, lastUsedAt: x.last_used_at, label: x.label }));
  }

  async deleteSession(tokenHash) {
    await this.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
  }

  async deleteOtherSessions(userId, keepHash) {
    const r = await this.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2 RETURNING token_hash', [userId, keepHash]);
    return r.rows.map((x) => x.token_hash);
  }

  async _loadProfile(c, userId, lock = false) {
    const u = (await c.query(
      `SELECT id, name, is_guest, created_at, recovery_hash IS NOT NULL AS has_recovery, merged_at, wins, matches, kills, best_place, xp, lifetime
       FROM users WHERE id = $1${lock ? ' FOR UPDATE' : ''}`,
      [userId],
    )).rows[0];
    if (!u) return null;
    const ch = await c.query(
      'SELECT char_id, wins, mastery_wins, matches, kills, best_place, xp FROM user_characters WHERE user_id = $1 ORDER BY char_id',
      [userId],
    );
    const mo = await c.query('SELECT kind, wins, matches, kills, best_place, xp FROM user_modes WHERE user_id = $1', [userId]);
    const ac = await c.query(
      'SELECT achievement_id, unlocked_at FROM user_achievements WHERE user_id = $1 ORDER BY unlocked_at, achievement_id',
      [userId],
    );
    const totals = (r) => ({ wins: r.wins, matches: r.matches, kills: r.kills, bestPlace: r.best_place, xp: Number(r.xp) });
    return {
      id: u.id, name: u.name, isGuest: u.is_guest, createdAt: u.created_at.toISOString(),
      hasRecovery: u.has_recovery, mergedAt: u.merged_at ? u.merged_at.toISOString() : '',
      ...totals(u), lifetime: u.lifetime,
      chars: Object.fromEntries(ch.rows.map((r) => [r.char_id, { ...totals(r), masteryWins: r.mastery_wins }])),
      modes: Object.fromEntries(mo.rows.map((r) => [r.kind, totals(r)])),
      achievements: ac.rows.map((r) => r.achievement_id),
      unlockedAt: Object.fromEntries(ac.rows.map((r) => [r.achievement_id, r.unlocked_at.toISOString()])),
    };
  }

  getProfile(userId) {
    return this.run((c) => this._loadProfile(c, userId));
  }

  // Writes the totals and the given characters and kinds. The caller holds the row lock.
  async _saveProfile(c, userId, p, charIds, kinds) {
    await c.query(
      `UPDATE users SET wins = $2, matches = $3, kills = $4, best_place = $5, xp = $6, lifetime = $7, last_seen_at = now()
       WHERE id = $1`,
      [userId, p.wins, p.matches, p.kills, p.bestPlace, p.xp, JSON.stringify(p.lifetime)],
    );
    for (const id of charIds) {
      const t = p.chars[id];
      await c.query(
        `INSERT INTO user_characters (user_id, char_id, wins, mastery_wins, matches, kills, best_place, xp)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (user_id, char_id) DO UPDATE SET wins = EXCLUDED.wins, mastery_wins = EXCLUDED.mastery_wins,
           matches = EXCLUDED.matches, kills = EXCLUDED.kills, best_place = EXCLUDED.best_place, xp = EXCLUDED.xp`,
        [userId, id, t.wins, t.masteryWins, t.matches, t.kills, t.bestPlace, t.xp],
      );
    }
    for (const kind of kinds) {
      const t = p.modes[kind];
      await c.query(
        `INSERT INTO user_modes (user_id, kind, wins, matches, kills, best_place, xp) VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (user_id, kind) DO UPDATE SET wins = EXCLUDED.wins, matches = EXCLUDED.matches,
           kills = EXCLUDED.kills, best_place = EXCLUDED.best_place, xp = EXCLUDED.xp`,
        [userId, kind, t.wins, t.matches, t.kills, t.bestPlace, t.xp],
      );
    }
    if (p.achievements.length) {
      await c.query(
        `INSERT INTO user_achievements (user_id, achievement_id, unlocked_at)
         SELECT $1, a, coalesce(t::timestamptz, now()) FROM unnest($2::text[], $3::text[]) AS x(a, t) ON CONFLICT DO NOTHING`,
        [userId, p.achievements, p.achievements.map((a) => p.unlockedAt?.[a] || null)],
      );
    }
  }

  applyResult(userId, matchId, reducer, { seen = true } = {}) {
    return this.tx(async (c) => {
      // The row lock serialises everything that changes this user's progress.
      const before = await this._loadProfile(c, userId, true);
      if (!before) return { duplicate: false, outcome: null }; // the account no longer exists
      const old = await c.query('SELECT outcome FROM match_results WHERE match_id = $1 AND user_id = $2', [matchId, userId]);
      if (old.rowCount) return { duplicate: true, outcome: old.rows[0].outcome };

      const { profile, record: r, outcome } = reducer(structuredClone(before));
      await c.query(
        `INSERT INTO match_results
           (match_id, user_id, mode, char_id, place, total, won, kills, damage, level, seconds, xp, outcome, counted, seen)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
        [matchId, userId, r.mode, r.charId, r.place, r.total, r.won, r.kills, r.damage, r.level, r.seconds, r.xp,
          JSON.stringify(outcome), r.counted, seen],
      );
      if (r.counted) await this._saveProfile(c, userId, profile, [r.charId], [r.kind]);
      return { duplicate: false, outcome };
    });
  }

  mergeGuest(guestId, userId, reducer) {
    return this.tx(async (c) => {
      const rows = {};
      for (const id of [guestId, userId].sort()) rows[id] = await this._loadProfile(c, id, true); // always the same lock order
      const guest = rows[guestId];
      const profile = rows[userId];
      if (!guest?.isGuest || !profile || profile.isGuest) return { error: 'gone' };
      const r = reducer(guest, profile);
      if (r.error) return { error: r.error };
      await this._saveProfile(c, userId, r.profile, Object.keys(r.profile.chars), Object.keys(r.profile.modes));
      await c.query('UPDATE users SET merged_at = now() WHERE id = $1', [userId]);
      await c.query(
        `UPDATE match_results g SET user_id = $2 WHERE g.user_id = $1
         AND NOT EXISTS (SELECT 1 FROM match_results m WHERE m.match_id = g.match_id AND m.user_id = $2)`,
        [guestId, userId],
      );
      await c.query('DELETE FROM users WHERE id = $1', [guestId]);
      return { outcome: r.outcome };
    });
  }

  async setSeen(userId, matchId, seen) {
    await this.query('UPDATE match_results SET seen = $3 WHERE match_id = $1 AND user_id = $2', [matchId, userId, seen]);
  }

  async takeUnseen(userId, limit) {
    const r = await this.query('UPDATE match_results SET seen = true WHERE user_id = $1 AND NOT seen RETURNING *', [userId]);
    return r.rows.map(resultRow).sort((a, b) => a.at - b.at).slice(-limit);
  }

  async recentResults(userId, limit) {
    const r = await this.query('SELECT * FROM match_results WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2', [userId, limit]);
    return r.rows.map(resultRow);
  }

  // ---- leaderboards ----

  async board(which, limit) {
    const params = [];
    const from = boardSource(which, params);
    const [a, b] = BY[which.by];
    const r = await this.query(`SELECT * FROM ${from} b ORDER BY ${a} DESC, ${b} DESC, id LIMIT $${params.push(limit)}`, params);
    return r.rows.map(boardRow);
  }

  // One statement, so that the rank and the neighbours fit together.
  async around(which, userId, n) {
    const params = [];
    const from = boardSource(which, params);
    const [a, b] = BY[which.by];
    const me = `$${params.push(userId)}`;
    const lim = `$${params.push(n)}`;
    const above = `((x.${a}, x.${b}) > (me.${a}, me.${b}) OR ((x.${a}, x.${b}) = (me.${a}, me.${b}) AND x.id < me.id))`;
    const r = await this.query(
      `WITH src AS ${which.days ? 'MATERIALIZED' : 'NOT MATERIALIZED'} (SELECT * FROM ${from} b),
         me AS (SELECT * FROM src WHERE id = ${me}),
         up AS (SELECT x.* FROM src x, me WHERE ${above} ORDER BY x.${a}, x.${b}, x.id DESC LIMIT ${lim}),
         down AS (SELECT x.* FROM src x, me WHERE NOT ${above} AND x.id <> me.id ORDER BY x.${a} DESC, x.${b} DESC, x.id LIMIT ${lim})
       SELECT v.*, (SELECT count(*)::int + 1 FROM src x, me WHERE ${above}) AS rank
       FROM (SELECT * FROM up UNION ALL SELECT * FROM me UNION ALL SELECT * FROM down) v ORDER BY v.${a} DESC, v.${b} DESC, v.id`,
      params,
    );
    return r.rowCount ? { rank: r.rows[0].rank, rows: r.rows.map(boardRow) } : null;
  }

  // Free databases are small: drop what nobody can use again.
  async prune() {
    const s = await this.query('DELETE FROM sessions WHERE expires_at < now()');
    // A guest without a session can never be signed in to again.
    const g = await this.query(
      `DELETE FROM users u WHERE is_guest AND last_seen_at < now() - interval '1 day'
       AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = u.id)`,
    );
    const m = await this.query(
      'DELETE FROM match_results WHERE created_at < now() - make_interval(days => $1)', [RESULT_RETENTION_DAYS]);
    return { sessions: s.rowCount, guests: g.rowCount, results: m.rowCount };
  }
}
