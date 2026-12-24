// Small pieces of the server without sockets: limits, addresses, teams, database URLs, loop timing.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ipKey } from '../server/clientip.js';
import { TokenBucket, WindowLimiter } from '../server/ratelimit.js';
import { packTeams } from '../server/matchmaking.js';
import { parseDatabaseUrl, isTransient, PostgresStore } from '../server/db/postgres.js';
import { cleanResult, xpFor } from '../server/progress.js';
import { Auth } from '../server/auth.js';
import { MatchHost } from '../server/matches.js';
import { loadConfig } from '../server/config.js';
import { pickBotNames } from '../server/botnames.js';

const quiet = { info() {}, warn() {}, error() {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

describe('limits', () => {
  test('window limiter', () => {
    const l = new WindowLimiter(2, 1000, 100);
    assert.deepEqual([l.take('a', 0), l.take('a', 1), l.take('a', 2), l.take('b', 2)], [0, 0, 1, 0]);
    assert.equal(l.take('a', 1000), 0, 'open again after the window');
    for (let i = 0; i < 1000; i++) l.take(`k${i}`, 5);
    assert.ok(l.map.size <= 100, 'memory is bounded');
  });
  test('token bucket', () => {
    const b = new TokenBucket(10, 5, 0);
    assert.equal(Array.from({ length: 8 }, () => b.take(0)).filter(Boolean).length, 5);
    assert.equal(b.take(100), true);
    assert.equal(b.take(100), false);
  });
  test('IPv6 addresses count per /64', () => {
    assert.equal(ipKey('203.0.113.7'), '203.0.113.7');
    assert.equal(ipKey('2001:db8:1:2:3:4:5:6'), ipKey('2001:db8:1:2::9'));
    assert.notEqual(ipKey('2001:db8:1:3::9'), ipKey('2001:db8:1:2::9'));
    assert.equal(ipKey('2001:0db8::1'), ipKey('2001:db8:0:0::2'));
  });
});

test('teams: groups stay together and everyone who fits is placed', () => {
  const g = (...names) => names;
  assert.deepEqual(packTeams([g('a'), g('b', 'c'), g('d')], 3, 16), [['b', 'c', 'a'], ['d']]);
  assert.equal(packTeams([g('a', 'b')], 1, 50), null);
  assert.equal(packTeams([g('a'), g('b'), g('c')], 1, 2), null);
  assert.deepEqual(packTeams([g('a', 'b'), g('c', 'd'), g('e')], 2, 3), [['a', 'b'], ['c', 'd'], ['e']]);
});

test('bot names are unique and avoid human names', () => {
  const n = pickBotNames(150, ['nova', 'Ash']);
  assert.equal(new Set(n).size, 150);
  assert.ok(!n.includes('Nova') && !n.includes('Ash'));
});

test('results are cleaned and XP rewards placing, kills and winning', () => {
  const ctx = { mode: 'solo', charId: 'nyx', total: 50 };
  const r = cleanResult({ place: NaN, total: undefined, won: 1, kills: -3, damage: Infinity, stats: { a: NaN, b: 2 } }, ctx);
  assert.deepEqual([r.place, r.total, r.won, r.kills, r.damage, r.stats], [1, 50, false, 0, 0, { b: 2 }]);
  const xp = (o) => xpFor(cleanResult({ place: 25, total: 50, won: false, kills: 0, level: 5, ...o }, ctx));
  assert.ok(xp({ place: 1, won: true }) > xp({ place: 2 }) && xp({ place: 2 }) > xp({}) && xp({ kills: 3 }) > xp({}));
});

describe('DATABASE_URL', () => {
  const ssl = (u) => parseDatabaseUrl(u).options.ssl;
  test('TLS follows the host and sslmode', () => {
    assert.equal(ssl('postgresql://u:p@dpg-abc123-a/db'), false, 'Render internal');
    assert.equal(ssl('postgresql://u:p@localhost:5432/db'), false);
    assert.deepEqual(ssl('postgresql://u:p@dpg-abc123-a.oregon-postgres.render.com/db'), { rejectUnauthorized: true }, 'Render external');
    const neon = parseDatabaseUrl('postgresql://u:p@ep-x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require');
    assert.deepEqual([neon.options.ssl, neon.options.enableChannelBinding, neon.warnings.length], [{ rejectUnauthorized: true }, true, 0]);
    for (const m of ['prefer', 'verify-ca', 'verify-full']) assert.deepEqual(ssl(`postgres://u:p@h.example/db?sslmode=${m}`), { rejectUnauthorized: true });
    assert.equal(ssl('postgres://u:p@h.example/db?sslmode=disable'), false);
    assert.equal(parseDatabaseUrl('postgres://u:p@h.example/db?sslmode=no-verify').warnings.length, 1);
  });
  test('parts are decoded; nonsense is refused without echoing the password', () => {
    const { options: o } = parseDatabaseUrl('postgresql://us%40er:p%2Fw%23@h.example:6543/my%20db');
    assert.deepEqual([o.user, o.password, o.host, o.port, o.database], ['us@er', 'p/w#', 'h.example', 6543, 'my db']);
    for (const bad of ['nonsense hunter2', 'mysql://u:hunter2@h/db', 'postgres://u:hunter2@h.example/db?sslmode=maybe']) {
      assert.throws(() => parseDatabaseUrl(bad), (e) => !/hunter2/.test(e.message));
    }
  });
  test('which errors are worth a retry', () => {
    for (const code of ['ECONNRESET', '57P01', '08006', '40P01']) assert.ok(isTransient({ code }));
    assert.ok(isTransient(new Error('Connection terminated unexpectedly')));
    assert.ok(!isTransient({ code: '23505', message: 'duplicate key' }));
  });

  // Set TEST_DATABASE_TLS_URL to a server on localhost with a self-signed certificate, and
  // TEST_DATABASE_CA to that certificate.
  const tls = process.env.TEST_DATABASE_TLS_URL;
  const skip = !(tls && process.env.TEST_DATABASE_CA) && 'TEST_DATABASE_TLS_URL / TEST_DATABASE_CA are not set';
  test('TLS against a real server: verified or refused', { skip }, async () => {
    const ping = async (query) => {
      const s = new PostgresStore({ databaseUrl: `${tls}?${query}`, pgPoolMax: 1 }, quiet);
      try {
        return (await s.run((c) => c.query('SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()'), 1)).rows[0].ssl;
      } finally {
        await s.close();
      }
    };
    await assert.rejects(ping('sslmode=require'), /self-signed/);
    assert.equal(await ping(`sslmode=verify-full&sslrootcert=${encodeURIComponent(process.env.TEST_DATABASE_CA)}`), true);
    assert.equal(await ping('sslmode=no-verify'), true);
    assert.equal(await ping('sslmode=disable'), false);
  });
});

test('login takes as long for an unknown name as for a wrong password', async () => {
  const cfg = loadConfig({}, { limits: { loginIp: [1e6, 1000], loginPair: [1e6, 1000], loginAccount: [1e6, 1000] } });
  const store = { getCredentials: async (n) => (n === 'real' ? { id: '1', name: 'real', passHash: hash } : null) };
  const auth = new Auth(store, cfg, quiet);
  const hash = await auth.hashPassword('the right one');
  await auth.init();
  const time = async (username) => {
    const t = [];
    for (let i = 0; i < 9; i++) {
      const t0 = performance.now();
      await assert.rejects(auth.login({ username, password: 'wrong wrong' }, '1.1.1.1'));
      t.push(performance.now() - t0);
    }
    return t.sort((a, b) => a - b)[4];
  };
  const [known, unknown] = [await time('real'), await time('ghost')];
  assert.ok(Math.abs(known - unknown) < known * 0.35, `known ${known.toFixed(1)} ms, unknown ${unknown.toFixed(1)} ms`);
});

test('a flood of logins is refused instead of queued without end', async () => {
  const auth = new Auth({ getCredentials: async () => null }, loadConfig({}, { limits: { loginIp: [1e6, 1000], loginAccount: [1e6, 1000], loginPair: [1e6, 1000] } }), quiet);
  await auth.init();
  const r = await Promise.allSettled(Array.from({ length: 60 }, (_, i) => auth.login({ username: `u${i}`, password: 'x' }, '1.1.1.1')));
  const codes = r.map((x) => x.reason.code);
  assert.equal(codes.filter((c) => c === 'busy').length, 38);
  assert.equal(codes.filter((c) => c === 'bad_login').length, 22);
  assert.equal(auth.busy, 0);
});

test('the loop keeps 20 Hz without drift and skips after a long stall', async () => {
  let ticks = 0;
  const host = new MatchHost({ config: loadConfig({}), log: quiet, saver: null, catalog: null, sendToUser() {} });
  host.matches.set('m', { id: 'm', humans: new Map(), startedAt: Date.now(), errors: 0, match: { over: false, tick: () => ticks++ } });
  host._startLoop();
  const t0 = performance.now();
  await sleep(1500);
  const expect = Math.floor((performance.now() - t0) / 50);
  assert.ok(Math.abs(ticks - expect) <= 1, `${ticks} ticks, expected ${expect}`);
  const before = ticks;
  const block = performance.now();
  while (performance.now() - block < 1000); // the whole process hangs for a second
  await sleep(200);
  assert.ok(ticks - before <= 10, `${ticks - before} ticks after the stall: no burst of 20+`);
  assert.ok(host.stats.skipped >= 14);
  host.matches.clear();
  clearTimeout(host.timer);
});
