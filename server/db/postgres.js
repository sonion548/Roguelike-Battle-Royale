import { readFileSync } from 'node:fs';
import pg from 'pg';
import { MIGRATIONS } from './migrations.js';
import { MAX_SESSIONS_PER_USER, RESULT_RETENTION_DAYS } from './retention.js';

const MIGRATION_LOCK = 727274001; // arbitrary, only has to be unique to this app

// Turns DATABASE_URL into pg options. TLS rules:
//   sslmode=disable                         no TLS
//   require / prefer / verify-ca / -full    TLS, certificate and host name are verified
//   no-verify                               TLS without verification (explicit opt-out, logs a warning)
//   nothing given                           private or local host: no TLS; anything else: verified TLS
// A Render *internal* URL has a host without dots ("dpg-xxxx-a") and speaks plain TCP on the private
// network. Render external URLs and Neon have full host names.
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

export function isTransient(err) {
  if (!err) return false;
  if (RETRY_CODES.has(err.code) || /^08/.test(err.code || '')) return true;
  return /Connection terminated|Client has encountered a connection error|not queryable|connection timeout|timeout exceeded when trying to connect/i
    .test(err.message || '');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BOARD_ORDER = {
  wins: 'wins DESC, kills DESC, id',
  kills: 'kills DESC, wins DESC, id',
  xp: 'xp DESC, wins DESC, id',
};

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
      query_timeout: 15000, // client side: PgBouncer rejects a statement_timeout start-up option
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
        this.lastError = err.message;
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
        return;
      } catch (err) {
        if (!isTransient(err) || Date.now() > deadline) {
          await this.pool.end().catch(() => {});
          if (/self[- ]signed|unable to (get|verify)|certificate|altnames/i.test(err.message)) {
            err.message += ' (On Render use the INTERNAL database URL, which needs no TLS. Otherwise point sslrootcert= at the server\'s CA certificate.)';
          }
          throw new Error(`Cannot use the database at ${this.where}: ${err.message}`, { cause: err });
        }
        this.log.warn('database not reachable yet, retrying', { reason: err.message });
        await sleep(2000);
      }
    }
  }

  // All pending migrations run in one transaction. The advisory lock is transaction-scoped on purpose:
  // session-level locks do not work through PgBouncer (Neon "-pooler" hosts).
  migrate() {
    return this.tx(async (c) => {
      await c.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK]);
      await c.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
        id integer PRIMARY KEY, name text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
      const done = new Set((await c.query('SELECT id FROM schema_migrations')).rows.map((r) => r.id));
      let n = 0;
      for (const m of MIGRATIONS) {
        if (done.has(m.id)) continue;
        await c.query(m.sql);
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
        `INSERT INTO users (id, name, name_key, is_guest, pass_hash) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT DO NOTHING`,
        [u.id, u.name, u.nameKey, u.isGuest, u.passHash],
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
      `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [s.tokenHash, userId, s.expiresAt],
    );
  }

  async upgradeGuest(userId, u) {
    try {
      return await this.tx(async (c) => {
        const cur = await c.query('SELECT is_guest, pass_hash FROM users WHERE id = $1 FOR UPDATE', [userId]);
        if (!cur.rowCount) return 'not_guest';
        if (!cur.rows[0].is_guest) return cur.rows[0].pass_hash === u.passHash ? 'ok' : 'not_guest';
        await c.query(
          `UPDATE users SET name = $2, name_key = $3, pass_hash = $4, is_guest = false, last_seen_at = now()
           WHERE id = $1`,
          [userId, u.name, u.nameKey, u.passHash],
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

  async setPassHash(userId, passHash) {
    await this.query('UPDATE users SET pass_hash = $2 WHERE id = $1 AND NOT is_guest', [userId, passHash]);
  }

  async changePassword(userId, passHash, session) {
    await this.tx(async (c) => {
      await c.query('UPDATE users SET pass_hash = $2, last_seen_at = now() WHERE id = $1 AND NOT is_guest', [userId, passHash]);
      await c.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
      await this._addSession(c, userId, session);
    });
  }

  async createSession(userId, s) {
    await this.tx(async (c) => {
      // Locks the row, so two logins at once cannot both skip the session limit.
      await c.query('UPDATE users SET last_seen_at = now() WHERE id = $1', [userId]);
      await this._addSession(c, userId, s);
      await c.query(
        `DELETE FROM sessions WHERE token_hash IN (
           SELECT token_hash FROM sessions WHERE user_id = $1 ORDER BY created_at DESC, token_hash OFFSET $2)`,
        [userId, MAX_SESSIONS_PER_USER],
      );
    });
  }

  async getSession(tokenHash) {
    const r = await this.query(
      `SELECT s.user_id, s.expires_at, u.name, u.is_guest FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [tokenHash],
    );
    if (!r.rowCount) return null;
    const x = r.rows[0];
    return { userId: x.user_id, name: x.name, isGuest: x.is_guest, expiresAt: x.expires_at };
  }

  async extendSession(tokenHash, expiresAt) {
    await this.query(
      `WITH s AS (UPDATE sessions SET expires_at = $2 WHERE token_hash = $1 RETURNING user_id)
       UPDATE users SET last_seen_at = now() FROM s WHERE users.id = s.user_id`,
      [tokenHash, expiresAt],
    );
  }

  async deleteSession(tokenHash) {
    await this.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
  }

  async _loadProfile(c, userId, lock = false) {
    const u = (await c.query(
      `SELECT id, name, is_guest, created_at, wins, matches, kills, best_place, xp, lifetime
       FROM users WHERE id = $1${lock ? ' FOR UPDATE' : ''}`,
      [userId],
    )).rows[0];
    if (!u) return null;
    const ch = await c.query(
      'SELECT char_id, wins, matches, kills, best_place, xp FROM user_characters WHERE user_id = $1 ORDER BY char_id',
      [userId],
    );
    const ac = await c.query(
      'SELECT achievement_id FROM user_achievements WHERE user_id = $1 ORDER BY unlocked_at, achievement_id',
      [userId],
    );
    const chars = {};
    for (const r of ch.rows) {
      chars[r.char_id] = { wins: r.wins, matches: r.matches, kills: r.kills, bestPlace: r.best_place, xp: Number(r.xp) };
    }
    return {
      id: u.id, name: u.name, isGuest: u.is_guest, createdAt: u.created_at.toISOString(),
      wins: u.wins, matches: u.matches, kills: u.kills, bestPlace: u.best_place, xp: Number(u.xp),
      lifetime: u.lifetime, chars, achievements: ac.rows.map((r) => r.achievement_id),
    };
  }

  getProfile(userId) {
    return this.run((c) => this._loadProfile(c, userId));
  }

  applyResult(userId, matchId, reducer) {
    return this.tx(async (c) => {
      // The row lock serialises everything that changes this user's progress.
      const before = await this._loadProfile(c, userId, true);
      if (!before) return { duplicate: false, outcome: null }; // the account no longer exists
      const seen = await c.query('SELECT outcome FROM match_results WHERE match_id = $1 AND user_id = $2', [matchId, userId]);
      if (seen.rowCount) return { duplicate: true, outcome: seen.rows[0].outcome };

      const had = new Set(before.achievements);
      const { profile: p, record: r, outcome } = reducer(structuredClone(before));
      await c.query(
        `INSERT INTO match_results
           (match_id, user_id, mode, char_id, place, total, won, kills, damage, level, seconds, xp, outcome)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [matchId, userId, r.mode, r.charId, r.place, r.total, r.won, r.kills, r.damage, r.level, r.seconds, r.xp,
          JSON.stringify(outcome)],
      );
      await c.query(
        `UPDATE users SET wins = $2, matches = $3, kills = $4, best_place = $5, xp = $6, lifetime = $7, last_seen_at = now()
         WHERE id = $1`,
        [userId, p.wins, p.matches, p.kills, p.bestPlace, p.xp, JSON.stringify(p.lifetime)],
      );
      const ch = p.chars[r.charId];
      await c.query(
        `INSERT INTO user_characters (user_id, char_id, wins, matches, kills, best_place, xp)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (user_id, char_id) DO UPDATE SET wins = EXCLUDED.wins, matches = EXCLUDED.matches,
           kills = EXCLUDED.kills, best_place = EXCLUDED.best_place, xp = EXCLUDED.xp`,
        [userId, r.charId, ch.wins, ch.matches, ch.kills, ch.bestPlace, ch.xp],
      );
      const fresh = p.achievements.filter((a) => !had.has(a));
      if (fresh.length) {
        await c.query(
          `INSERT INTO user_achievements (user_id, achievement_id) SELECT $1, unnest($2::text[])
           ON CONFLICT DO NOTHING`,
          [userId, fresh],
        );
      }
      return { duplicate: false, outcome };
    });
  }

  async leaderboard(by, limit) {
    const order = BOARD_ORDER[by];
    if (!order) throw new Error(`unknown leaderboard ${by}`);
    const r = await this.query(
      `SELECT name, wins, matches, kills, xp, best_place FROM users
       WHERE NOT is_guest AND matches > 0 ORDER BY ${order} LIMIT $1`,
      [limit],
    );
    return r.rows.map((x) => ({
      name: x.name, wins: x.wins, matches: x.matches, kills: x.kills, xp: Number(x.xp), bestPlace: x.best_place,
    }));
  }

  async rank(by, userId) {
    const cols = { wins: 'wins, kills', kills: 'kills, wins', xp: 'xp, wins' }[by];
    if (!cols) throw new Error(`unknown leaderboard ${by}`);
    const [a, b] = cols.split(', ');
    const r = await this.query(
      `SELECT (SELECT count(*) FROM users u WHERE NOT u.is_guest AND u.matches > 0
         AND ((u.${a}, u.${b}) > (me.${a}, me.${b}) OR ((u.${a}, u.${b}) = (me.${a}, me.${b}) AND u.id < me.id)))::int + 1 AS rank
       FROM users me WHERE me.id = $1 AND NOT me.is_guest AND me.matches > 0`,
      [userId],
    );
    return r.rowCount ? r.rows[0].rank : 0;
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
