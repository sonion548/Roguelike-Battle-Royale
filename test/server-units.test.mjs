// Small pieces of the server without sockets: limits, addresses, teams, database URLs, loop timing.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { scryptSync } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ipKey, lineKey } from '../server/clientip.js';
import { parseMessage } from '../server/validate.js';
import { BTN } from '../shared/constants.js';
import { KeyedBuckets, TokenBucket, WindowLimiter } from '../server/ratelimit.js';
import { packTeams } from '../server/matchmaking.js';
import { parseDatabaseUrl, isTransient, PostgresStore } from '../server/db/postgres.js';
import { cleanResult, xpFor } from '../server/progress.js';
import { Auth } from '../server/auth.js';
import { MatchHost } from '../server/matches.js';
import { cpuCores } from '../server/hasher.js';
import { slicedScrypt } from '../server/slowscrypt.js';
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

// A .gitignore rule once hid shared/data: everything worked here and the deployed server did not start.
test('every file the server needs is in git', (t) => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (git('rev-parse', '--is-inside-work-tree').status !== 0) {
    t.skip('git is not available');
    return;
  }
  const need = new Set();
  const visit = (file) => {
    if (need.has(file) || !existsSync(file)) return; // optional modules are looked for with existsSync
    need.add(file);
    if (!/\.m?js$/.test(file)) return;
    const src = readFileSync(file, 'utf8');
    for (const [, path] of src.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|new URL\(\s*)['"](\.[^'"]+)['"]/g)) {
      const next = fileURLToPath(new URL(path, `file://${file}`));
      if (/\.\w+$/.test(next)) visit(next);
    }
  };
  visit(`${root}server/index.js`);
  for (const f of readdirSync(`${root}shared`, { recursive: true })) if (f.endsWith('.js')) visit(`${root}shared/${f}`); // served to browsers
  visit(`${root}package.json`);
  visit(`${root}render.yaml`);
  const files = [...need].map((f) => f.slice(root.length));
  for (const f of ['server/db/migrations.js', 'server/common-passwords.txt', 'server/game/match.js', 'shared/data/index.js']) assert.ok(files.includes(f), `${f} was not found`);
  const tracked = new Set(git('ls-files', '-z').stdout.split('\0'));
  const ignored = git('check-ignore', '--no-index', ...files).stdout.split('\n').filter(Boolean);
  assert.deepEqual(ignored, [], 'hidden by .gitignore');
  assert.deepEqual(files.filter((f) => !tracked.has(f)), [], 'not added to git, so a deploy would miss them: git add them');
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
  const xp = (o) => xpFor(cleanResult({ place: 25, total: 50, won: false, kills: 0, level: 5, seconds: 200, ...o }, ctx));
  assert.deepEqual([xp({ seconds: 20 }), xp({ seconds: 20, kills: 1 }) > 0], [0, true], 'leaving at once gives nothing');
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
  const cfg = loadConfig({}, { limits: { guesses: { pair: 1e6, address: 1e6 } } });
  const store = { getCredentials: async (n) => (n === 'real' ? { id: '1', name: 'real', passHash: hash } : null) };
  const auth = new Auth(store, cfg, quiet);
  const hash = await auth.hashPassword('the right one');
  await auth.init();
  // Processor time instead of the clock, and the two in turn, so that other work on the machine does not matter.
  const cost = { real: [], ghost: [] };
  for (let i = 0; i < 15; i++) {
    for (const username of i % 2 ? ['real', 'ghost'] : ['ghost', 'real']) {
      const c0 = process.cpuUsage();
      await assert.rejects(auth.login({ username, password: 'wrong wrong' }, '1.1.1.1'), { code: 'bad_login' });
      const c = process.cpuUsage(c0);
      cost[username].push((c.user + c.system) / 1000);
    }
  }
  const [known, unknown] = Object.values(cost).map((t) => t.sort((a, b) => a - b)[7]);
  assert.ok(known > 20, 'both really hash');
  assert.ok(Math.abs(known - unknown) < known * 0.25, `known ${known.toFixed(1)} ms, unknown ${unknown.toFixed(1)} ms`);
});

test('on a small CPU, hashes are made in slices while a match runs, with the same result', async () => {
  const files = { '/sys/fs/cgroup/cpu.max': '20000 100000\n' };
  assert.equal(cpuCores((f) => files[f] || assert.fail()), 0.2);
  files['/sys/fs/cgroup/cpu.max'] = 'max 100000\n';
  assert.ok(cpuCores((f) => files[f] || assert.fail()) >= 1);
  const v1 = { '/sys/fs/cgroup/cpu/cpu.cfs_quota_us': '10000', '/sys/fs/cgroup/cpu/cpu.cfs_period_us': '100000' };
  assert.equal(cpuCores((f) => v1[f] || assert.fail()), 0.1);

  for (const [N, r, p] of [[16, 1, 1], [1024, 8, 2], [2048, 4, 3]]) {
    const salt = Buffer.from(`salt ${N}`);
    let pauses = 0;
    const key = await slicedScrypt('Pässwörd', salt, 32, { N, r, p }, 0, async () => pauses++);
    assert.deepEqual(key, scryptSync('Pässwörd', salt, 32, { N, r, p, maxmem: 1e8 }), `${N} ${r} ${p}`);
    assert.ok(N < 100 || pauses >= (2 * N * p) / 32 - 2 * p);
  }
  const auth = new Auth({}, loadConfig({ CPU_CORES: '0.2' }, { scrypt: { N: 1024, r: 8, p: 1 } }), quiet);
  let match = true;
  auth.hasher.busy = () => match;
  const stored = await auth.hashPassword('correct horse');
  assert.ok(auth.hasher.worker, 'made on the worker thread');
  match = false;
  assert.deepEqual([await auth.verifyPassword('correct horse', stored), await auth.verifyPassword('wrong horse', stored)], [true, false]);
  await auth.hasher.stop();
});

test('a flood of logins is refused instead of queued without end', async () => {
  const auth = new Auth({ getCredentials: async () => null }, loadConfig({}, { limits: { guesses: { address: 1e6 } } }), quiet);
  await auth.init();
  const done = [];
  const login = (ip, i) => auth.login({ username: `u${i}`, password: 'x' }, ip).catch((e) => done.push([ip, e.code]));
  const flood = Promise.all(Array.from({ length: 60 }, (_, i) => login('1.1.1.1', i)));
  await sleep(5);
  const other = login('2.2.2.2', 100); // somebody else, right behind the flood
  await other;
  assert.deepEqual(done.at(-1), ['2.2.2.2', 'bad_login'], 'not refused');
  assert.ok(done.filter(([, c]) => c === 'bad_login').length < 8, 'and not kept waiting behind it');
  await flood;
  const of = (code) => done.filter(([ip, c]) => ip === '1.1.1.1' && c === code).length;
  assert.deepEqual([of('busy'), of('bad_login')], [39, 21]);
  assert.deepEqual([auth.busy, ...auth.lines.flatMap((l) => [l.count, l.waiting.size])], [0, 0, 0, 0, 0]);
});

test('a token bucket survives a clock that jumps', () => {
  const b = new TokenBucket(60, 120, 1e6);
  for (let i = 0; i < 100; i++) assert.ok(b.take(1e6));
  assert.ok(b.take(1e6 - 10000), 'ten seconds back takes nothing away');
  assert.ok(b.tokens > 18);
  assert.ok(b.take(1e6 - 9900));
  const k = new KeyedBuckets(1, 2, 10);
  assert.deepEqual([k.take('a', 0), k.take('a', 0), k.take('a', 0), k.take('b', 0), k.take('a', 1000)], [true, true, false, true, true]);
  for (let i = 0; i < 100; i++) k.take(`x${i}`, 1000);
  assert.ok(k.map.size <= 10);
});

const busy = (ms) => {
  const t = performance.now();
  while (performance.now() - t < ms);
};
const fakeMatch = (host, id, mode, ms) => {
  const m = { over: false, n: 0, tick() { this.n++; busy(ms); } };
  host.matches.set(id, { id, mode, humans: new Map(), startedAt: 0, errors: 0, match: m, next: performance.now() + 50, last: 0 });
  return m;
};

test('overdue ticks do not starve the network, and a duel keeps its speed', async () => {
  const host = new MatchHost({ config: loadConfig({}), log: quiet, saver: null, catalog: null, sendToUser() {} });
  const br = [fakeMatch(host, 'a', 'solo', 35), fakeMatch(host, 'b', 'squad', 35)];
  const duel = fakeMatch(host, 'c', 'duel', 1);
  const server = createServer((s) => s.pipe(s));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const client = connect(server.address().port, '127.0.0.1');
  await new Promise((r) => client.on('connect', r));
  host._wake();
  const rtt = [];
  const end = performance.now() + 2000;
  while (performance.now() < end) {
    const t = performance.now();
    client.write('x');
    await new Promise((r) => client.once('data', r));
    rtt.push(performance.now() - t);
    await sleep(5);
  }
  host.matches.clear();
  client.destroy();
  server.close();
  rtt.sort((x, y) => x - y);
  assert.ok(rtt[Math.floor(rtt.length * 0.95)] < 160, `p95 ${rtt[Math.floor(rtt.length * 0.95)].toFixed(0)} ms with 70 ms of work per 50 ms`);
  assert.ok(duel.n >= 36, `${duel.n} of 40 duel ticks`);
  assert.ok(Math.abs(br[0].n - br[1].n) <= 2 && br[0].n >= 22, `the two others share the rest: ${br.map((m) => m.n)}`);
  assert.ok(host.stats.tickMs === 0 || host.stats.tickMs > 60);
});

test('the loop keeps 20 Hz without drift and skips after a long stall', async () => {
  let ticks = 0;
  const host = new MatchHost({ config: loadConfig({}), log: quiet, saver: null, catalog: null, sendToUser() {} });
  host.matches.set('m', { id: 'm', humans: new Map(), startedAt: performance.now(), next: performance.now() + 50, last: 0, errors: 0, match: { over: false, tick: () => ticks++ } });
  host._wake();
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
  host.timer?.cancel();
});

test('every button of the game passes the message check', () => {
  const input = { t: 'input', seq: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, ax: 0, ay: 0, az: 0 };
  const all = Object.values(BTN).reduce((a, b) => a + b, 0);
  for (const btn of [0, ...Object.values(BTN), all]) assert.equal(parseMessage(JSON.stringify({ ...input, btn }))?.btn, btn);
  assert.ok(!parseMessage(JSON.stringify({ ...input, btn: all + 1 })));
});

test('strangers from a hundred addresses do not keep a known player out', async () => {
  const auth = new Auth({ getCredentials: async () => null }, loadConfig({}), quiet);
  await auth.init();
  auth.homes.set('owner', [ipKey('9.9.9.9')]);
  const done = [];
  const login = (username, ip) => auth.login({ username, password: 'x' }, ip).catch((e) => done.push([username, e.code]));
  const flood = Promise.all(Array.from({ length: 100 }, (_, i) => login(`u${i}`, `1.1.${i}.1`)));
  await sleep(5);
  await login('owner', '9.9.9.9');
  assert.deepEqual(done.at(-1), ['owner', 'bad_login'], 'checked, not refused');
  assert.ok(done.filter(([, c]) => c === 'bad_login').length < 8, 'and soon');
  await flood;
  assert.ok(done.some(([, c]) => c === 'busy'), 'the flood was larger than the queue');
  assert.deepEqual([auth.busy, ...auth.lines.map((l) => l.count)], [0, 0, 0]);
  assert.equal(lineKey('2001:db8:1:2ff::1'), lineKey('2001:db8:1:200::9'));
  assert.notEqual(lineKey('2001:db8:1:300::1'), lineKey('2001:db8:1:200::1'));
});
