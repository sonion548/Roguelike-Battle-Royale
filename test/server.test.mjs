// Accounts, storage, progress, matchmaking and the WebSocket layer, end to end over real sockets.
// The simulation is a stub, so this file does not depend on server/game.
// Every test runs against the JSON file store, and again against Postgres when TEST_DATABASE_URL is
// set (use an empty throwaway database: its public schema is dropped).
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import pg from 'pg';
import WebSocket from 'ws';
import * as achievements from '../shared/data/achievements.js';
import { MODES } from '../shared/constants.js';
import { SNAP_STRIDE } from '../shared/protocol.js';
import { loadConfig } from '../server/config.js';
import { makeCatalog } from '../server/catalog.js';
import { MIGRATIONS } from '../server/db/migrations.js';
import { Leaderboard } from '../server/leaderboard.js';
import { resultReducer } from '../server/progress.js';
import { startServer } from '../server/index.js';

const DB_URL = process.env.TEST_DATABASE_URL || '';
const dir = mkdtempSync(join(tmpdir(), 'rbr-server-'));
if (!DB_URL) console.log('NOTE: TEST_DATABASE_URL is not set, so the Postgres half of this file is SKIPPED.');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what = 'condition', ms = 5000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(10);
  }
}

// ---- stub game ----

const CHAR_IDS = ['warden', 'kestrel', 'cinder', 'rivet', 'nyx', 'maren'];
const CHARACTERS = Object.fromEntries(CHAR_IDS.map((c) => [c, {
  name: c[0].toUpperCase() + c.slice(1),
  mastery: { id: `${c}_mastery`, name: 'Second Nature' },
  abilities: [0, 1, 2, 3].map((s) => [
    { id: `${c}_a${s}`, name: `A${s}` }, { id: `${c}_b${s}`, name: `B${s}`, unlock: `${c}_ach${s}` },
  ]),
}]));
const catalog = makeCatalog({ ...achievements, CHAR_IDS, CHARACTERS });

class StubMatch {
  static all = [];
  constructor(o) {
    Object.assign(this, o, { over: false, got: [], left: [], ticks: 0 });
    this.done = new Set();
    StubMatch.all.push(this);
  }
  start() {
    this.started = true;
    for (const p of this.players) if (p.human) this.send(p.id, { t: 'storm', x: 0, z: 0, r: 480, nx: 0, nz: 0, nr: 300, phase: 0, state: 'wait', left: 95 });
  }
  tick() {
    if (this.boom) throw new Error('stub tick failure (expected in this test)');
    this.ticks++;
    for (const p of this.players) {
      if (p.human) this.send(p.id, { t: 'snap', tick: this.ticks, ack: 0, ents: [], gone: [], me: {}, ev: [] });
    }
  }
  handle(id, msg) {
    if (msg.t === 'pick' && msg.index === 2) throw new Error('stub handle failure (expected in this test)');
    this.got.push([id, msg]);
  }
  leave(id) {
    this.left.push(id);
    this.finish(id, { place: 7, won: false });
  }
  finish(id, r = {}) {
    if (this.done.has(id)) return;
    this.done.add(id);
    const p = this.players.find((x) => x.id === id);
    const full = {
      place: 1, total: MODES[this.mode].players, won: true, kills: 0, damage: 0, level: 1, seconds: 90, charId: p.charId, mode: this.mode, stats: {}, ...r,
    };
    const [scoreYou, scoreFoe] = r.score || (full.won ? [4, 1] : [1, 4]);
    if (this.mode === 'duel') this.send(id, { t: 'round', n: 5, scoreYou, scoreFoe, phase: 'end', left: 1 });
    this.onPlayerDone(id, full);
  }
  end() {
    this.over = true;
    this.onEnd(this);
  }
  pidOf(name) {
    return this.players.find((p) => p.name === name)?.id;
  }
}
class LateJoinMatch extends StubMatch {
  replaceBots(group) {
    const teams = [];
    for (const p of this.players) (teams[p.team] ||= []).push(p);
    const free = teams.find((t) => t.length >= group.length && t.every((p) => !p.human));
    if (!free) return [];
    return group.map((h, i) => Object.assign(free[i], h).id);
  }
}

// A finished match as the match host passes it to the account layer, and what completes an achievement in
// it. The achievements are looked up, because their numbers are tuned elsewhere.
const played = (o = {}) => ({
  mode: 'solo', charId: 'nyx', place: 1, total: MODES[o.mode || 'solo'].players, won: true, kills: 1, damage: 1, level: 2, seconds: 120, stats: {},
  duel: { you: 4, foe: 1, foeId: '', foeNet: '' }, ...o,
});
const ACH = achievements.ACHIEVEMENT_BY_ID;
const oneMatch = achievements.ACHIEVEMENTS.find((a) => a.test.scope === 'match' && !a.test.br && !['kills', 'damage', 'level'].includes(a.test.stat));
const career = achievements.ACHIEVEMENTS.find((a) => a.test.scope === 'char' && a.test.min >= 20);
const doing = (a, share = 1) => Object.fromEntries([a.test, ...(a.test.also || [])].map((t) => [t.stat, t.min * share]));

// ---- helpers ----

const FAST = { N: 1024, r: 8, p: 1 };
let fileNo = 0;
function config(kind, extra = {}) {
  return loadConfig({}, {
    port: 0, host: '127.0.0.1', quiet: true, scrypt: FAST, databaseUrl: kind === 'postgres' ? DB_URL : '',
    dataFile: join(dir, `db${fileNo++}.json`),
    queueMs: 300, queueJoinMs: 200, queueCapMs: 800, duelQueueMs: 300, fullStartMs: 50, reconnectMs: 400, lateJoinMs: 1500,
    warmUpMs: 0, readyMaps: 0, queueHoldMs: 400, watchedMs: 200, connectIp: [1000, 1000], leaderboardCacheMs: 0, saver: { baseDelayMs: 50 },
    limits: {
      register: [1000, 60000], registerTry: [1000, 60000], guestIp: [1000, 60000], api: [100000, 60000], loginOk: [1000, 60000], loginOkIp: [1000, 60000],
      guesses: { address: 1000 },
    },
    ...extra,
  });
}
const booted = [];
async function boot(cfg, deps = {}) {
  const app = await startServer(cfg, { catalog, Match: StubMatch, ...deps });
  booted.push(app);
  return app;
}
// A failed test must not leave a server behind that keeps this process alive.
after(async () => {
  await Promise.all(booted.map((a) => a.stop()));
  rmSync(dir, { recursive: true, force: true });
});

async function call(app, method, path, { body, token, headers = {}, raw } = {}) {
  const res = await fetch(app.url + path, {
    method,
    headers: { ...(body || raw ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch { /* not JSON */ }
  return { status: res.status, json, text, headers: res.headers };
}
const post = (app, path, body, token) => call(app, 'POST', path, { body: body || {}, token });
let userNo = 0;
async function account(app, name = `user${process.pid % 1000}_${userNo++}`) {
  const r = await post(app, '/api/auth/register', { username: name, password: 'correct horse' });
  assert.equal(r.status, 201, r.text);
  return { name, token: r.json.token, id: r.json.user.id, code: r.json.recoveryCode };
}

class Client {
  constructor(app, token, headers = {}) {
    this.msgs = [];
    this.ws = new WebSocket(`${app.url.replace('http', 'ws')}/ws`, { headers });
    this.closed = new Promise((r) => {
      this.ws.on('close', (code) => {
        this.code = code;
        r(code);
      });
    });
    this.ws.on('error', (e) => {
      this.err = e;
    });
    this.ws.on('message', (d) => this.msgs.push(JSON.parse(d)));
    this.ws.on('open', () => token !== undefined && this.send({ t: 'hello', v: 1, token }));
  }
  send(m) {
    this.ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  }
  of(t) {
    return this.msgs.filter((m) => m.t === t);
  }
  wait(t, pred = () => true, ms) {
    return until(() => this.msgs.find((m) => m.t === t && pred(m)), `"${t}" (got ${[...new Set(this.msgs.map((m) => m.t + (m.code ? `:${m.code}` : '')))]})`, ms);
  }
  queue(mode, extra = {}) {
    this.send({ t: 'queue', mode, charId: 'warden', loadout: [], party: '', ...extra });
  }
  close() {
    this.ws.terminate();
    return this.closed;
  }
}
async function join_(app, name) {
  const a = await account(app, name);
  const c = new Client(app, a.token);
  await c.wait('welcome');
  return Object.assign(c, { account: a });
}
const input = (o = {}) => ({ t: 'input', seq: 1, x: 1, y: 2, z: 3, vx: 1, vy: 0, vz: 0, yaw: 0, pitch: 0, btn: 1, ax: 0, ay: 0, az: 0, ...o });
const matchOf = (m) => StubMatch.all.find((x) => x.id === m.matchId);

async function resetDb() {
  const c = new pg.Client({ connectionString: DB_URL });
  await c.connect();
  await c.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  await c.end();
}

for (const kind of ['file', 'postgres']) {
  describe(`server with ${kind} store`, { skip: kind === 'postgres' && !DB_URL && 'TEST_DATABASE_URL is not set' }, () => {
    let app;
    before(async () => {
      if (kind === 'postgres') await resetDb();
      app = await boot(config(kind));
      assert.equal(app.store.kind, kind);
    });
    after(() => app?.stop());

    test('register, me, login, logout', async () => {
      const a = await account(app, `Ann_${kind}`);
      let me = await call(app, 'GET', '/api/me', { token: a.token });
      assert.equal(me.json.user.name, `Ann_${kind}`);
      assert.equal(me.json.user.guest, false);
      assert.equal(me.json.user.chars.length, 6);
      assert.equal(me.json.user.bestPlace, -1);
      assert.ok(!/hash|scrypt/i.test(me.text), 'no secrets in the answer');
      assert.ok(!/null/.test(me.text), 'JsonUtility cannot read null');

      const login = await post(app, '/api/auth/login', { username: `ANN_${kind}`, password: 'correct horse' });
      assert.equal(login.status, 200, 'names are case-insensitive');
      assert.notEqual(login.json.token, a.token);
      assert.equal((await post(app, '/api/auth/logout', {}, a.token)).status, 200);
      assert.equal((await call(app, 'GET', '/api/me', { token: a.token })).status, 401);
      me = await call(app, 'GET', '/api/me', { token: login.json.token });
      assert.equal(me.status, 200, 'other sessions survive a logout');
    });

    test('names: rules, reserved words, taken in any case, race for one name', async () => {
      const reg = (username, password = 'correct horse') => post(app, '/api/auth/register', { username, password });
      for (const bad of ['ab', 'x'.repeat(17), 'has space', "a';DROP--", '_lead', 'Guest-123', 'admin', '', 5, null, { a: 1 }]) {
        assert.equal((await reg(bad)).status, 400, `name ${JSON.stringify(bad)}`);
      }
      for (const bad of ['short', 'x'.repeat(129), 'password', 'Bob_Bobson', 12345678, null]) {
        assert.equal((await reg('Bob_Bobson', bad)).status, 400, `password ${JSON.stringify(bad)}`);
      }
      const race = await Promise.all(['Racer', 'racer', 'RACER', 'rAcEr'].map((n) => reg(n)));
      assert.deepEqual(race.map((r) => r.status).sort(), [201, 409, 409, 409]);
      assert.equal(race.find((r) => r.status === 409).json.error, 'username_taken');
    });

    test('a wrong password and an unknown name look the same', async () => {
      const a = await account(app);
      const r1 = await post(app, '/api/auth/login', { username: a.name, password: 'wrong wrong' });
      const r2 = await post(app, '/api/auth/login', { username: 'nobody_here', password: 'wrong wrong' });
      const r3 = await post(app, '/api/auth/login', { username: "' OR 1=1 --", password: 'x' });
      assert.equal(r1.status, 401);
      assert.deepEqual([r1.status, r1.text], [r2.status, r2.text]);
      assert.deepEqual([r1.status, r1.text], [r3.status, r3.text]);
    });

    test('guessing is limited per account, and for unknown names too', async () => {
      const a = await account(app);
      for (const username of [a.name, 'ghost_name']) {
        const got = await Promise.all(Array.from({ length: 12 }, (_, i) => post(app, '/api/auth/login', { username, password: `guess number ${i}` })));
        assert.equal(got.filter((r) => r.status === 401).length, 8, username);
        const blocked = got.filter((r) => r.status === 429);
        assert.equal(blocked.length, 4);
        assert.ok(Number(blocked[0].headers.get('retry-after')) > 0);
      }
      assert.equal((await post(app, '/api/auth/login', { username: a.name, password: 'correct horse' })).status, 429, 'for a moment');
      app.auth.pairs.map.values().forEach((e) => (e.last -= 70000)); // 70 s later
      assert.equal((await post(app, '/api/auth/login', { username: a.name, password: 'correct horse' })).status, 200, 'only slowed down');
    });

    test('bad HTTP input gets a clean 4xx', async () => {
      const big = await call(app, 'POST', '/api/auth/login', { raw: JSON.stringify({ username: 'a', password: 'x'.repeat(5000) }) });
      assert.equal(big.status, 413);
      const broken = await call(app, 'POST', '/api/auth/login', { raw: '{"username":' });
      assert.equal(broken.status, 400);
      assert.ok(!/at |node_modules/.test(broken.text), 'no stack traces');
      assert.equal((await call(app, 'POST', '/api/auth/login', { raw: '[1]' })).status, 400);
      assert.equal((await call(app, 'GET', '/api/nope')).status, 404);
      assert.equal((await call(app, 'GET', '/api/me', { token: 'x'.repeat(43) })).status, 401);
      assert.equal((await call(app, 'GET', '/api/leaderboard?by=pass_hash')).status, 400);
    });

    test('a guest keeps id and progress when choosing a name', async () => {
      const g = await post(app, '/api/auth/guest');
      assert.equal(g.status, 201);
      assert.match(g.json.user.name, /^Guest-\d{5}$/);
      const c = new Client(app, g.json.token);
      await c.wait('welcome');
      c.queue('duel');
      const m = matchOf(await c.wait('match'));
      m.finish(m.pidOf(g.json.user.name), { total: 2, kills: 4 });
      await c.wait('result');
      c.close();

      const taken = await account(app);
      assert.equal((await post(app, '/api/auth/upgrade', { username: taken.name.toUpperCase(), password: 'correct horse' }, g.json.token)).status, 409);
      const name = `Named_${kind}`;
      const up = await post(app, '/api/auth/upgrade', { username: name, password: 'correct horse' }, g.json.token);
      assert.equal(up.status, 200, up.text);
      assert.equal(up.json.user.id, g.json.user.id);
      assert.deepEqual([up.json.user.wins, up.json.user.kills, up.json.user.guest], [1, 4, false]);
      assert.equal((await call(app, 'GET', '/api/me', { token: g.json.token })).status, 401, 'the old guest session is gone');
      assert.equal((await post(app, '/api/auth/upgrade', { username: 'Other_name', password: 'correct horse' }, up.json.token)).status, 409);
      assert.equal((await post(app, '/api/auth/login', { username: name, password: 'correct horse' })).json.user.wins, 1);
    });

    test('two humans who queue one after the other are in the same match', async () => {
      for (const mode of Object.keys(MODES)) {
        const a = await join_(app);
        const b = await join_(app);
        a.queue(mode);
        await a.wait('queued', (q) => q.humans === 1 && q.need === MODES[mode].players);
        await sleep(100);
        b.queue(mode, { charId: 'nyx' });
        const [ma, mb] = await Promise.all([a.wait('match'), b.wait('match')]);
        assert.equal(ma.matchId, mb.matchId, mode);
        assert.notEqual(ma.you, mb.you);
        assert.equal(ma.roster.length, MODES[mode].players);
        assert.equal(ma.roster.filter((p) => p.human).length, 2);
        assert.equal(new Set(ma.roster.map((p) => p.id)).size, ma.roster.length);
        assert.equal(new Set(ma.roster.map((p) => p.name)).size, ma.roster.length, 'names are unique');
        const sizes = {};
        for (const p of ma.roster) sizes[p.team] = (sizes[p.team] || 0) + 1;
        assert.ok(Object.values(sizes).every((n) => n === MODES[mode].teamSize));
        assert.equal(ma.roster.find((p) => p.id === mb.you).charId, 'nyx');
        if (mode === 'duel') assert.notEqual(ma.team, mb.team, 'opponents, not partners');
        assert.equal(a.msgs.findIndex((m) => m.t === 'match') < a.msgs.findIndex((m) => m.t === 'storm'), true, 'match comes first');
        await a.close();
        await b.close();
      }
    });

    test('a third human queuing for a duel gets the next one', async () => {
      const c = await Promise.all([join_(app), join_(app), join_(app)]);
      for (const x of c) x.queue('duel');
      const ids = (await Promise.all(c.map((x) => x.wait('match')))).map((m) => m.matchId);
      assert.equal(new Set(ids).size, 2);
      await Promise.all(c.map((x) => x.close()));
    });

    test('parties share a team; oversized, unknown and full parties are refused', async () => {
      const c = [];
      for (let i = 0; i < 5; i++) c.push(await join_(app));
      c[0].send({ t: 'party', op: 'create' });
      const { code } = await c[0].wait('party');
      assert.match(code, /^[A-Z2-9]{5}$/);
      c[1].send({ t: 'party', op: 'join', code: ` ${code.toLowerCase()} ` });
      await c[0].wait('party', (p) => p.members.length === 2);

      c[0].queue('solo', { party: code });
      await c[0].wait('error', (e) => e.code === 'party_too_big');

      // The party waits until everyone is ready, even past the normal countdown.
      c[0].queue('squad', { party: code });
      await c[0].wait('queued', (q) => q.humans === 1 && q.need === 2 && q.eta === -1);
      c[1].queue('duo', { party: code });
      await c[1].wait('error', (e) => e.code === 'party_mode');
      c[2].queue('squad', { party: code }); // joins by queueing with the code
      await c[0].wait('party', (p) => p.members.length === 3 && p.members[2].charId === 'warden' && p.members[1].charId === '');
      await sleep(400);
      assert.equal(c[0].of('match').length, 0);
      c[3].queue('squad'); // not in the party, same match
      c[1].queue('squad', { party: code });
      const ms = await Promise.all(c.slice(0, 4).map((x) => x.wait('match')));
      assert.equal(new Set(ms.map((m) => m.matchId)).size, 1);
      assert.equal(new Set(ms.slice(0, 3).map((m) => m.team)).size, 1, 'one team');

      c[4].send({ t: 'party', op: 'join', code: 'ZZZZZ' });
      await c[4].wait('error', (e) => e.code === 'party_not_found');
      c[3].send({ t: 'party', op: 'join', code });
      await c[3].wait('party', (p) => p.members.length === 4);
      c[4].send({ t: 'party', op: 'join', code });
      await c[4].wait('error', (e) => e.code === 'party_full');
      c[3].send({ t: 'party', op: 'leave' });
      await c[3].wait('party', (p) => p.code === '' && p.members.length === 0);
      await Promise.all(c.map((x) => x.close()));
    });

    test('unqueue really leaves the queue', async () => {
      const a = await join_(app);
      a.queue('solo');
      await a.wait('queued');
      a.send({ t: 'unqueue' });
      await a.wait('queued', (q) => q.mode === '');
      await sleep(500);
      assert.equal(a.of('match').length, 0);
      await a.close();
    });

    test('reconnecting resumes the match; staying away for too long leaves it', async () => {
      const a = await join_(app);
      a.queue('solo');
      const first = await a.wait('match');
      const m = matchOf(first);
      a.send(input({ seq: 41, vx: 5 }));
      await until(() => m.got.length);
      await a.close();
      await until(() => m.got.length === 2);
      assert.deepEqual([m.got[1][1].btn, m.got[1][1].vx, m.got[1][1].seq], [0, 0, 42], 'the keys are released');
      const b = new Client(app, a.account.token);
      const again = await b.wait('match');
      assert.deepEqual([again.matchId, again.you], [first.matchId, first.you]);
      await b.wait('storm');
      await b.wait('snap');
      assert.equal(m.left.length, 0);
      await sleep(500);
      assert.equal(m.left.length, 0, 'the grace period was cancelled');

      await b.close();
      await until(() => m.left.length === 1);
      const c = new Client(app, a.account.token);
      await c.wait('welcome');
      await sleep(100);
      assert.equal(c.of('match').length, 0);
      const me = await call(app, 'GET', '/api/me', { token: a.account.token });
      assert.equal(me.json.user.matches, 1, 'leaving counts as a match');
      await c.close();
    });

    test('a second sign-in takes over, and one match per user', async () => {
      const a = await join_(app);
      a.queue('solo');
      const { matchId } = await a.wait('match');
      const b = new Client(app, a.account.token);
      await a.closed;
      assert.equal(a.code, 4001);
      assert.equal((await b.wait('match')).matchId, matchId);
      b.queue('duo');
      await b.wait('error', (e) => e.code === 'in_match');
      const m = matchOf({ matchId });
      m.finish(m.players.find((p) => p.human).id, { place: 30, won: false });
      await b.wait('result');
      b.queue('duo'); // out, so free to go on
      await b.wait('match', (x) => x.matchId !== matchId);
      await b.close();
    });

    test('changing the password ends every other session', async () => {
      const a = await join_(app);
      const other = (await post(app, '/api/auth/login', { username: a.account.name, password: 'correct horse' })).json.token;
      app.net.byUser.delete(a.account.id); // or the second socket would replace the first
      const otherSocket = new Client(app, other);
      await otherSocket.wait('welcome');
      const change = (password, newPassword) => post(app, '/api/auth/password', { password, newPassword }, a.account.token);
      assert.equal((await change('wrong wrong', 'new password 1')).status, 403);
      assert.equal((await change('correct horse', 'short')).status, 400);
      const ok = await change('correct horse', 'new password 1');
      assert.equal(ok.status, 200, ok.text);
      await otherSocket.wait('error', (e) => e.code === 'auth' && /password/.test(e.msg));
      assert.equal(await otherSocket.closed, 4002);
      a.send({ t: 'ping', c: 3 });
      await a.wait('pong');
      assert.equal(a.of('error').length, 0, 'whoever changed it stays connected');
      for (const t of [other, a.account.token]) assert.equal((await call(app, 'GET', '/api/me', { token: t })).status, 401);
      assert.equal((await call(app, 'GET', '/api/me', { token: ok.json.token })).status, 200);
      assert.equal((await post(app, '/api/auth/login', { username: a.account.name, password: 'correct horse' })).status, 401);
      assert.equal((await post(app, '/api/auth/login', { username: a.account.name, password: 'new password 1' })).status, 200);
      // The socket now belongs to the new session, and ends with it.
      await post(app, '/api/auth/logout', {}, ok.json.token);
      assert.equal(await a.closed, 4002);
    });

    test('logout closes the socket of that session', async () => {
      const a = await join_(app);
      await post(app, '/api/auth/logout', {}, a.account.token);
      assert.equal(await a.closed, 4002);
    });

    test('results are applied exactly once per match and user', async () => {
      const a = await account(app);
      const r = played({ charId: oneMatch.char, place: 3, won: false, kills: 2, damage: 900, level: 5, seconds: 300, stats: { ...doing(oneMatch), monsterKills: 31 } });
      const out = await Promise.all(Array.from({ length: 10 }, () => app.saver.save(a.id, 'same-match', r)));
      for (const o of out) assert.deepEqual(o, out[0], 'every caller gets the same outcome');
      assert.deepEqual(out[0].unlocked, [oneMatch.name]);
      await app.saver.save(a.id, 'other-match', { ...r, place: 9 });
      const { user } = (await call(app, 'GET', '/api/me', { token: a.token })).json;
      assert.deepEqual([user.matches, user.kills, user.bestPlace, user.damage, user.xp], [2, 4, 3, 1800, out[0].xp * 2 - 18]);
      assert.deepEqual(user.unlocked, [oneMatch.id]);
      const got = user.achievements.find((x) => x.id === oneMatch.id);
      assert.ok(got.done && Math.abs(Date.parse(got.at) - Date.now()) < 60000, 'with the date');
      assert.equal(user.stats.find((s) => s.key === 'monsterKills').value, 62);
    });

    test('concurrent results of different matches all count', async () => {
      const a = await account(app);
      const r = played({ mode: 'duel', charId: career.char, stats: doing(career, 0.05) });
      await Promise.all(Array.from({ length: 25 }, (_, i) => app.saver.save(a.id, `m${i}`, r)));
      const p = await app.store.getProfile(a.id);
      const c = career.char;
      assert.deepEqual([p.wins, p.matches, p.chars[c].wins, Math.round(p.lifetime.chars[c].stats[career.test.stat] * 100)], [25, 25, 25, career.test.min * 125]);
      assert.deepEqual(p.achievements, [career.id], 'unlocked once');
    });

    test('mastery arrives with the 10th win on that character and is used in the next match', async () => {
      const a = await join_(app);
      const win = played({ charId: 'rivet' });
      for (let i = 0; i < 9; i++) await app.saver.save(a.account.id, `rivet${i}`, win);
      await app.saver.save(a.account.id, 'warden-win', { ...win, charId: 'warden' });

      const play = async (mode) => {
        a.msgs.length = 0;
        a.queue(mode, { charId: 'rivet' });
        const start = await a.wait('match');
        const m = matchOf(start);
        const had = m.players.find((p) => p.id === start.you).mastery;
        m.finish(start.you);
        return { had, result: await a.wait('result') };
      };
      const duel = await play('duel');
      assert.deepEqual([duel.had, duel.result.won, duel.result.counted, duel.result.masteryWins, duel.result.masteryCounted, duel.result.unlocked], [false, true, true, 9, false, []]);
      assert.match(duel.result.note, /mastery/);
      const tenth = await play('solo');
      assert.deepEqual([tenth.had, tenth.result.masteryWins, tenth.result.masteryCounted, tenth.result.note], [false, 10, true, '']);
      assert.deepEqual(tenth.result.unlocked, ['Rivet mastery: Second Nature']);
      const eleventh = await play('solo');
      assert.deepEqual([eleventh.had, eleventh.result.masteryWins, eleventh.result.unlocked], [true, 11, []]);
      const { chars } = (await call(app, 'GET', '/api/me', { token: a.account.token })).json.user;
      const rivet = chars.find((c) => c.charId === 'rivet');
      assert.deepEqual([rivet.mastery, rivet.wins, rivet.masteryWins], [true, 12, 11]);
      assert.equal(chars.find((c) => c.charId === 'warden').mastery, false);
      await a.close();
    });

    test('loadouts: locked, foreign and malformed ones are refused, unlocked ones work', async () => {
      const a = await join_(app);
      const def = ['maren_a0', 'maren_a1', 'maren_a2', 'maren_a3'];
      const bad = async (extra) => {
        const n = a.of('error').length;
        a.queue('solo', { charId: 'maren', ...extra });
        await until(() => a.of('error').length > n, 'a refusal');
        return a.of('error').at(-1).code;
      };
      assert.equal(await bad({ loadout: ['maren_a0', 'maren_a1', 'maren_a2', 'maren_b3'] }), 'bad_loadout');
      assert.equal(await bad({ loadout: ['maren_a1', 'maren_a0', 'maren_a2', 'maren_a3'] }), 'bad_loadout');
      assert.equal(await bad({ loadout: ['nyx_a0', ...def.slice(1)] }), 'bad_loadout');
      assert.equal(await bad({ loadout: def.slice(1) }), 'bad_loadout');
      assert.equal(await bad({ charId: 'hacker' }), 'bad_loadout');
      await app.saver.save(a.account.id, 'maren-win', played({ charId: 'maren', stats: doing(ACH.maren_ach3) }));
      a.queue('solo', { charId: 'maren', loadout: [...def.slice(0, 3), 'maren_b3'] });
      const m = await a.wait('match');
      assert.deepEqual(matchOf(m).players.find((p) => p.id === m.you).loadout, [...def.slice(0, 3), 'maren_b3']);
      await a.close();
    });

    test('leaderboard: named players only, sorted', async () => {
      const win = played({ mode: 'duel', kills: 0 });
      const top = await account(app);
      const a10 = await account(app); // ties with others, to check that rank and list agree
      await app.saver.save(a10.id, 'one', win);
      for (let i = 0; i < 30; i++) await app.saver.save(top.id, `lb${i}`, win);
      const g = await post(app, '/api/auth/guest');
      for (let i = 0; i < 31; i++) await app.saver.save(g.json.user.id, `lb${i}`, win);
      const { rows } = (await call(app, 'GET', '/api/leaderboard?by=wins&limit=5')).json;
      assert.equal(rows.length, 5);
      assert.deepEqual([rows[0].rank, rows[0].name, rows[0].wins, rows[0].bestPlace], [1, top.name, 30, -1]);
      assert.ok(rows.every((r, i) => i === 0 || r.wins <= rows[i - 1].wins));
      const second = await account(app);
      for (let i = 0; i < 29; i++) await app.saver.save(second.id, `lb${i}`, win);
      assert.equal((await call(app, 'GET', '/api/leaderboard', { token: second.token })).json.you, 2);
      assert.equal((await call(app, 'GET', '/api/leaderboard', { token: g.json.token })).json.you, -1);
      for (const by of ['wins', 'kills', 'xp']) {
        const board = (await call(app, 'GET', `/api/leaderboard?by=${by}&limit=100`, { token: a10.token })).json;
        assert.equal(board.rows.find((r) => r.name === a10.name).rank, board.you, by);
      }
      for (const by of ['kills', 'xp']) assert.equal((await call(app, 'GET', `/api/leaderboard?by=${by}`)).status, 200);
    });

    test('sessions: old ones are dropped, expired ones refused and pruned', async () => {
      const a = await account(app);
      for (let i = 0; i < 11; i++) {
        assert.equal((await post(app, '/api/auth/login', { username: a.name, password: 'correct horse' })).status, 200);
      }
      assert.equal((await call(app, 'GET', '/api/me', { token: a.token })).status, 401, 'only the newest 10 stay');
      const g = await app.auth.guest('10.9.9.9');
      const { hashToken } = await import('../server/auth.js');
      await app.store.touchSession(hashToken(g.token), new Date(Date.now() - 1000));
      assert.equal(await app.auth.authenticate(g.token, '10.9.9.9'), null);
      assert.ok((await app.store.prune()).sessions >= 1);
      assert.ok(await app.store.getProfile(g.userId), 'a guest seen today is kept for a while');
    });

    test('everything survives a restart', async () => {
      const cfg = config(kind);
      let one = await boot(cfg);
      const a = await join_(one);
      const { account: acc } = a;
      a.queue('solo', { charId: oneMatch.char });
      const start = await a.wait('match');
      const m = matchOf(start);
      m.finish(start.you, { stats: doing(oneMatch), kills: 3 });
      await a.wait('result');
      a.queue('duel');
      const second = matchOf(await a.wait('match', (x) => x.matchId !== start.matchId));
      // Stopping in the middle of a match saves it, but nobody wins by it.
      second.leave = (id) => second.finish(id, { place: 1, total: 2, won: true, kills: 2 });
      await one.stop();
      assert.equal(await a.closed, 1001);
      await one.stop(); // harmless twice

      one = await boot(cfg);
      const { user } = (await call(one, 'GET', '/api/me', { token: acc.token })).json;
      assert.deepEqual([user.matches, user.wins, user.kills, user.unlocked], [2, 1, 5, [oneMatch.id]]);
      assert.equal((await post(one, '/api/auth/login', { username: acc.name, password: 'correct horse' })).status, 200);
      await one.stop();
    });

    // ---- mastery ----

    test('mastery counts battle royale wins only, of any team size', async () => {
      const a = await account(app);
      const save = (id, o) => app.saver.save(a.id, id, played(o));
      const mastered = async () => (await call(app, 'GET', '/api/me', { token: a.token })).json.user.chars.find((c) => c.charId === 'nyx');
      for (let i = 0; i < 10; i++) assert.equal((await save(`d${i}`, { mode: 'duel' })).masteryWins, 0);
      assert.deepEqual([(await mastered()).wins, (await mastered()).masteryWins, (await mastered()).mastery], [10, 0, false], 'ten duel wins');

      const modes = Object.keys(MODES).filter((m) => MODES[m].br);
      assert.deepEqual(modes.sort(), ['duo', 'solo', 'squad', 'trio']);
      for (let i = 0; i < 9; i++) assert.equal((await save(`b${i}`, { mode: modes[i % 4] })).masteryWins, i + 1, modes[i % 4]);
      await save('lost', { place: 2, won: false });
      const duel = await save('d10', { mode: 'duel' });
      assert.deepEqual([duel.masteryWins, duel.masteryCounted, duel.unlocked], [9, false, []]);
      assert.deepEqual([(await mastered()).wins, (await mastered()).mastery], [20, false], 'nine battle royale wins and eleven duels');
      const last = await save('b9', { mode: 'squad' });
      assert.deepEqual([last.masteryWins, last.masteryCounted, last.unlocked], [10, true, ['Nyx mastery: Second Nature']]);
      assert.equal((await mastered()).mastery, true);
      const { user } = (await call(app, 'GET', '/api/me', { token: a.token })).json;
      assert.deepEqual(user.kinds.map((k) => [k.kind, k.wins, k.matches]), [['br', 10, 11], ['duel', 11, 11], ['cup', 0, 0]]);
      assert.equal(user.chars.filter((c) => c.mastery).length, 1, 'other characters are not affected');
    });

    test('records from before the mastery rule: only wins known to be battle royale wins count', async () => {
      const id = '11111111-2222-4333-8444-555555555555';
      const rows = [['solo', true], ['squad', true], ['duel', true], ['duel', true], ['solo', false]];
      const cfg = config(kind);
      if (kind === 'postgres') {
        await app.stop();
        await resetDb();
        const c = new pg.Client({ connectionString: DB_URL });
        await c.connect();
        await c.query('CREATE TABLE schema_migrations (id integer PRIMARY KEY, name text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
        await c.query(MIGRATIONS[0].sql);
        await c.query("INSERT INTO schema_migrations (id, name) VALUES (1, 'x')");
        await c.query("INSERT INTO users (id, name, name_key, is_guest, pass_hash, wins, matches) VALUES ($1, 'Old_one', 'old_one', false, 'x', 30, 40)", [id]);
        await c.query("INSERT INTO user_characters (user_id, char_id, wins, matches) VALUES ($1, 'nyx', 30, 40)", [id]);
        for (const [i, [mode, won]] of rows.entries()) {
          await c.query("INSERT INTO match_results VALUES ($1, $2, $3, 'nyx', 1, 50, $4, 0, 0, 1, 60, 10, '{}')", [`o${i}`, id, mode, won]);
        }
        await c.end();
      } else {
        const char = { wins: 30, matches: 40, kills: 0, bestPlace: 1, xp: 0 };
        const at = Date.now();
        writeFileSync(cfg.dataFile, JSON.stringify({
          users: { [id]: {
            id, name: 'Old_one', nameKey: 'old_one', isGuest: false, passHash: 'x', createdAt: new Date().toISOString(), lastSeen: at,
            ...char, lifetime: {}, chars: { nyx: char }, achievements: [],
          } },
          sessions: {},
          results: Object.fromEntries(rows.map(([mode, won], i) => [`o${i}:${id}`, {
            mode, charId: 'nyx', place: 1, total: 50, won, kills: 0, damage: 0, level: 1, seconds: 60, xp: 10, outcome: {}, at,
          }])),
        }));
      }
      const own = await boot(cfg);
      const p = await own.store.getProfile(id);
      assert.deepEqual([p.wins, p.chars.nyx.wins, p.chars.nyx.masteryWins, p.modes.br.wins, p.modes.duel.wins], [30, 30, 2, 2, 2]);
      assert.deepEqual([(await own.saver.save(id, 'new', played())).masteryWins, (await own.store.takeUnseen(id, 5)).length], [3, 0]);
      if (kind === 'postgres') app = own;
      else await own.stop();
    });

    // ---- win trading ----

    test('duels given away or repeated against one opponent give nothing, and the result says so', async () => {
      const [a, b] = await Promise.all([join_(app), join_(app)]);
      const duel = async (how) => {
        a.msgs.length = b.msgs.length = 0;
        a.queue('duel');
        b.queue('duel');
        const m = await a.wait('match');
        assert.equal((await b.wait('match')).matchId, m.matchId);
        const match = matchOf(m);
        match.finish(m.you, { won: true, kills: 4, ...how });
        match.finish(match.pidOf(b.account.name), { won: false, place: 2, kills: 0, ...how, score: how.score?.toReversed() });
        match.end();
        const r = [await a.wait('result'), await b.wait('result')];
        await until(() => !app.host.isPlaying(a.account.id) && app.host.matches.size === 0);
        return r;
      };
      const nothing = (r, why) => {
        assert.deepEqual([r.counted, r.xp, r.unlocked, r.masteryWins], [false, 0, [], 0]);
        assert.match(r.note, why);
      };
      for (const how of [
        { seconds: 3, score: [0, 0] }, { seconds: 25, score: [4, 0] }, { seconds: 500, score: [0, 0] }, { seconds: 45, score: [1, 0] },
      ]) for (const r of await duel(how)) nothing(r, /too early/);
      assert.equal((await app.store.getProfile(a.account.id)).matches, 0);

      const left = (await duel({ seconds: 70, score: [1, 0] }))[0];
      assert.deepEqual([left.counted, left.xp > 0], [true, true], 'the opponent left in the second round: that one counts');
      for (let i = 0; i < 2; i++) assert.ok((await duel({ seconds: 100 })).every((r) => r.counted && r.xp > 0));
      for (const r of await duel({ seconds: 100, stats: { ...doing(oneMatch) } })) nothing(r, /enough duels with this opponent/);
      const p = await app.store.getProfile(a.account.id);
      assert.deepEqual([p.wins, p.matches, p.kills], [3, 3, 12]);
      const { matches } = (await call(app, 'GET', '/api/me/matches', { token: a.account.token })).json;
      assert.deepEqual([matches.length, matches.filter((m) => m.counted).length, matches[0].counted], [8, 3, false], 'the history shows them all');
      await Promise.all([a.close(), b.close()]);
    });

    test('duels against many accounts on one address are limited too, bots and other days are not', async () => {
      const a = await account(app);
      const save = (id, duel, at) => app.store.applyResult(a.id, id, resultReducer(catalog, played({ mode: 'duel', duel: { you: 4, foe: 0, foeId: '', foeNet: '', ...duel } }), at));
      const noon = Date.UTC(2030, 0, 1, 12);
      const counted = [];
      for (let i = 0; i < 9; i++) counted.push((await save(`n${i}`, { foeId: `alt${i}`, foeNet: 'home' }, noon)).outcome.counted);
      assert.equal(counted.filter(Boolean).length, 6);
      assert.equal((await save('elsewhere', { foeId: 'x', foeNet: 'other' }, noon)).outcome.counted, true);
      for (let i = 0; i < 9; i++) assert.equal((await save(`bot${i}`, {}, noon)).outcome.counted, true);
      assert.equal((await save('tomorrow', { foeId: 'alt0', foeNet: 'home' }, noon + 86400000)).outcome.counted, true);
    });

    // ---- progress ----

    test('achievement progress is visible before it is done', async () => {
      const a = await account(app);
      const show = async (x) => (await call(app, 'GET', '/api/me', { token: a.token })).json.user.achievements.find((y) => y.id === x.id);
      const big = achievements.ACHIEVEMENTS.find((x) => x.test.scope === 'match' && x.test.min >= 100);
      assert.deepEqual(await show(big), { id: big.id, done: false, value: 0, min: big.test.min, at: '' });
      const almost = { [big.test.stat]: big.test.min - 1 };
      await app.saver.save(a.id, 'p1', played({ charId: big.char, stats: almost }));
      await app.saver.save(a.id, 'p2', played({ charId: big.char, stats: { [big.test.stat]: 3 } }));
      await app.saver.save(a.id, 'p3', played({ charId: career.char, stats: doing(career, 0.5) }));
      assert.equal((await show(big)).value, big.test.min - 1, 'the best attempt, not the last one');
      assert.equal((await show(career)).value, Math.floor(career.test.min / 2));
      await app.saver.save(a.id, 'p4', played({ charId: big.char, stats: doing(big) }));
      const done = await show(big);
      assert.deepEqual([done.done, done.value], [true, big.test.min]);
      assert.ok(done.at);
    });

    test('a result missed for good reasons is shown at the next sign-in, even after a restart', async () => {
      let own = await boot(config(kind));
      const cfg = own.config;
      const a = await join_(own);
      a.queue('solo');
      const start = await a.wait('match');
      await a.close();
      await until(() => !own.net.isOnline(a.account.id));
      matchOf(start).finish(start.you, { place: 4, won: false, kills: 2 });
      await until(async () => (await own.store.getProfile(a.account.id)).matches === 1);
      await own.stop();

      own = await boot(cfg);
      const b = new Client(own, a.account.token);
      const r = await b.wait('result');
      assert.deepEqual([r.matchId, r.place, r.kills, r.missed, r.pending, r.xp > 0], [start.matchId, 4, 2, true, false, true]);
      assert.ok(!JSON.stringify(r).includes('null'));
      await sleep(50);
      await b.close();
      const c = new Client(own, a.account.token);
      await c.wait('queued');
      await sleep(100);
      assert.equal(c.of('result').length, 0, 'once is enough');
      await c.close();
      await own.stop();
    });

    test('the leaderboard and the own rank come from the same table', async () => {
      const own = await boot({ ...config(kind), leaderboardCacheMs: 3600000 });
      const [x, y] = [await account(own), await account(own)];
      const board = async (who, q = '') => (await call(own, 'GET', `/api/leaderboard?by=wins&limit=100${q}`, { token: who?.token })).json;
      const agree = (b, who, wins) => {
        assert.deepEqual([b.rows.find((r) => r.rank === b.you)?.name, b.youRow.name, b.youRow.rank, b.youRow.wins], [who.name, who.name, b.you, wins]);
        assert.ok(b.around.some((r) => r.name === who.name && r.rank === b.you));
      };
      assert.deepEqual([(await board(x)).you, (await board(x)).youReason], [-1, 'no_matches']);
      await own.saver.save(x.id, 'l1', played({ mode: 'duel' }));
      agree(await board(x), x, 1); // although the table was cached before the match
      await own.saver.save(y.id, 'l1', played());
      await own.saver.save(y.id, 'l2', played());
      agree(await board(y), y, 2);
      const b = await board(x);
      agree(b, x, 1);
      assert.ok(b.rows.findIndex((r) => r.name === y.name) < b.rows.findIndex((r) => r.name === x.name));
      assert.ok(b.rows.every((r) => !('id' in r)), 'no internal ids in public');

      assert.equal((await board(x, '&mode=br')).you, -1);
      agree(await board(x, '&mode=duel&period=week'), x, 1);
      agree(await board(y, '&mode=br&period=month'), y, 2);
      assert.equal((await board({ token: (await post(own, '/api/auth/guest')).json.token })).youReason, 'guest');
      for (const q of ['&mode=nope', '&period=year']) assert.equal((await call(own, 'GET', `/api/leaderboard?by=wins${q}`)).status, 400);
      await own.stop();
    });

    test('a player outside the top 100 sees their rank and the rows around it', async () => {
      const own = await boot(config(kind));
      const ids = [];
      for (let i = 0; i < 108; i++) {
        const id = randomUUID();
        ids.push(id);
        await own.store.createUser({
          id, name: `row${i}`, nameKey: `row${i}`, isGuest: false, passHash: 'x', session: { tokenHash: `row${i}`, expiresAt: new Date(Date.now() + 1e6) },
        });
        const t = { wins: 1000 - i, matches: 5000, kills: 0, xp: 0, bestPlace: 0 };
        await own.store.applyResult(id, 'm', (p) => ({
          profile: { ...p, ...t, chars: { nyx: { ...t, masteryWins: 0 } }, modes: { br: t } }, outcome: {}, record: { ...played(), xp: 0, counted: true, kind: 'br' },
        }));
      }
      const b = await new Leaderboard(own.store, 0).get({ by: 'wins', limit: '100' }, { userId: ids[104], isGuest: false }, 0);
      assert.equal(b.rows.length, 100);
      assert.deepEqual(b.around.map((r) => [r.rank, r.name]), [102, 103, 104, 105, 106, 107, 108].map((n) => [n, `row${n - 1}`]));
      assert.deepEqual([b.you, b.youRow.name], [105, 'row104']);
      for (const id of ids) await own.store.deleteUser(id);
      await own.stop();
    });

    // ---- signing in ----

    test('control characters are a bad request, not a server error', async () => {
      for (const c of ['\u0000', '\n', '\u007f']) {
        for (const body of [{ username: `ab${c}c`, password: 'correct horse' }, { username: 'abcd', password: `correct${c}horse` }]) {
          for (const path of ['login', 'register']) assert.equal((await post(app, `/api/auth/${path}`, body)).status, 400, path);
        }
        assert.equal((await post(app, '/api/auth/recover', { username: `ab${c}c`, code: 'x', newPassword: 'correct horse' })).status, 400);
      }
    });

    test('strangers cannot lock an owner out, and get nowhere themselves', async () => {
      const a = await account(app);
      const login = (ip, password = 'correct horse') => app.auth.login({ username: a.name, password }, ip).then(() => 'ok', (e) => e.code);
      assert.equal(await login('10.1.0.1'), 'ok');
      const tries = { bad_login: 0, rate_limited: 0 };
      for (let n = 0; n < 60; n++) for (let i = 0; i < 4; i++) tries[await login(`10.2.${n}.1`, `guess ${i}`)]++;
      assert.ok(tries.bad_login < 60 * 4 * 0.6, `${tries.bad_login} guesses got through`);
      assert.equal(await login('10.1.0.1'), 'ok', 'at home');
      assert.equal(await login('10.3.0.1'), 'ok', 'from a new place');
    });

    test('successful logins are limited, taken names cost nothing, a school can sign up', async () => {
      const own = await boot(config('file', { limits: { api: [1e6, 1000] } }));
      const a = await account(own);
      const login = () => post(own, '/api/auth/login', { username: a.name, password: 'correct horse' }).then((r) => r.status);
      const codes = [...await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(login))];
      for (let i = 0; i < 6; i++) codes.push(await login());
      assert.deepEqual([codes.filter((c) => c === 200).length, codes.at(-1)], [10, 429]);
      for (let i = 0; i < 70; i++) assert.equal((await post(own, '/api/auth/register', { username: a.name, password: 'correct horse' })).status, 409);
      for (let i = 0; i < 59; i++) await account(own, `pupil${i}`);
      const full = await post(own, '/api/auth/register', { username: 'pupil60', password: 'correct horse' });
      assert.equal(full.status, 429);
      assert.match(full.json.msg, /\d+ (seconds|minutes)/);
      await own.stop();
    });

    test('a login that was checked before a password change does not survive it', async () => {
      const a = await account(app);
      const real = app.store.createSession.bind(app.store);
      app.store.createSession = async (...args) => {
        app.store.createSession = real;
        assert.equal((await post(app, '/api/auth/password', { password: 'correct horse', newPassword: 'another horse' }, a.token)).status, 200);
        return real(...args);
      };
      assert.equal((await post(app, '/api/auth/login', { username: a.name, password: 'correct horse' })).status, 401);
      assert.equal((await post(app, '/api/auth/login', { username: a.name, password: 'another horse' })).status, 200);
      // Two changes at once: one wins, the other is told.
      const b = await account(app);
      const r = await Promise.all(['first horse', 'second horse'].map((n) => post(app, '/api/auth/password', { password: 'correct horse', newPassword: n }, b.token)));
      assert.deepEqual(r.map((x) => x.status).filter((x) => x === 200).length, 1);
      assert.ok(r.every((x) => x.status < 500), r.map((x) => x.status));
    });

    test('a socket ends with its session: pushed out by newer ones, after an upgrade, from the list', async () => {
      const a = await join_(app);
      for (let i = 0; i < 10; i++) {
        if (i === 9) assert.equal(a.ws.readyState, 1);
        await post(app, '/api/auth/login', { username: a.account.name, password: 'correct horse' });
      }
      assert.equal(await a.closed, 4002);
      assert.match(a.of('error')[0].msg, /too many devices/);

      const g = (await post(app, '/api/auth/guest')).json;
      const c = new Client(app, g.token);
      await c.wait('welcome');
      const up = (await post(app, '/api/auth/upgrade', { username: `Up_${kind}`, password: 'correct horse' }, g.token)).json;
      c.send({ t: 'ping', c: 1 });
      await c.wait('pong');
      const second = (await call(app, 'POST', '/api/auth/login', {
        body: { username: `Up_${kind}`, password: 'correct horse' }, headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) Firefox/140.0' },
      })).json;
      const list = async () => (await call(app, 'GET', '/api/auth/sessions', { token: second.token })).json.sessions;
      const rows = await list();
      assert.deepEqual([rows.length, rows.filter((r) => r.current).length, rows.find((r) => r.current).device], [2, 1, 'Firefox on Windows']);
      const other = rows.find((r) => !r.current);
      assert.equal((await post(app, '/api/auth/sessions/end', { id: other.id }, second.token)).status, 200);
      assert.equal(await c.closed, 4002, 'the socket opened as a guest belongs to the new session');
      assert.equal((await call(app, 'GET', '/api/me', { token: up.token })).status, 401);
      assert.equal((await post(app, '/api/auth/sessions/end', { id: other.id }, second.token)).status, 404);

      const third = (await post(app, '/api/auth/login', { username: `Up_${kind}`, password: 'correct horse' })).json;
      assert.deepEqual((await post(app, '/api/auth/logout-all', {}, second.token)).json, { ok: true, ended: 1 });
      assert.equal((await call(app, 'GET', '/api/me', { token: third.token })).status, 401);
      assert.equal((await list()).length, 1);
      await post(app, '/api/auth/logout-all', { here: true }, second.token);
      assert.equal((await call(app, 'GET', '/api/me', { token: second.token })).status, 401);
    });

    test('recovery code: resets the password once, is replaced, and is not stored', async () => {
      const a = await join_(app);
      const { name, code } = a.account;
      assert.ok(code.length >= 16, code);
      const recover = (c, username = name) => post(app, '/api/auth/recover', { username, code: c, newPassword: 'brand new horse' });
      const wrong = await recover(code.slice(0, -1) + (code.at(-1) === 'A' ? 'B' : 'A'));
      assert.deepEqual([wrong.status, wrong.json.error], [401, 'bad_code']);
      assert.equal((await recover(code, 'nobody_here')).text, wrong.text, 'an unknown name looks the same');
      const r = await recover(` ${code.toLowerCase()} `, name.toUpperCase());
      assert.equal(r.status, 200, r.text);
      assert.equal(await a.closed, 4002, 'every old session ends');
      assert.equal((await call(app, 'GET', '/api/me', { token: a.account.token })).status, 401);
      assert.equal((await call(app, 'GET', '/api/me', { token: r.json.token })).json.user.name, name);
      assert.equal((await recover(code)).status, 401, 'works once');
      assert.equal((await post(app, '/api/auth/login', { username: name, password: 'brand new horse' })).status, 200);

      assert.equal((await post(app, '/api/auth/recovery-code', { password: 'wrong horse' }, r.json.token)).status, 403);
      const fresh = (await post(app, '/api/auth/recovery-code', { password: 'brand new horse' }, r.json.token)).json.recoveryCode;
      assert.equal((await recover(r.json.recoveryCode)).status, 401, 'the older code is void');
      assert.equal((await recover(fresh)).status, 200);
      const stored = kind === 'file' ? readFileSync(app.config.dataFile, 'utf8') : JSON.stringify((await app.store.query('SELECT * FROM users')).rows);
      for (const c of [code, fresh]) assert.ok(!stored.includes(c) && !stored.includes(c.replace(/-/g, '')));
    });

    test('deleting an account removes everything and frees the name', async () => {
      const a = await join_(app);
      const friend = await join_(app);
      a.send({ t: 'party', op: 'create' });
      const { code } = await a.wait('party', (p) => p.code);
      friend.send({ t: 'party', op: 'join', code });
      await friend.wait('party', (p) => p.members.length === 2);
      await app.saver.save(a.account.id, 'x1', played());
      a.queue('duo', { party: code });
      await a.wait('queued', (q) => q.humans === 1 && q.need === 2);
      assert.equal((await post(app, '/api/auth/delete', { password: 'wrong horse' }, a.account.token)).status, 403);
      assert.equal((await post(app, '/api/auth/delete', { password: 'correct horse' }, a.account.token)).status, 200);
      assert.equal(await a.closed, 4002);
      await friend.wait('party', (p) => p.members.length === 1);
      assert.equal((await call(app, 'GET', '/api/me', { token: a.account.token })).status, 401);
      assert.equal(await app.store.getProfile(a.account.id), null);
      assert.deepEqual(await app.store.recentResults(a.account.id, 5), []);
      assert.equal(await app.saver.save(a.account.id, 'late', played()), null, 'a result that comes too late is dropped');
      const again = await account(app, a.account.name);
      assert.notEqual(again.id, a.account.id);

      const g = (await post(app, '/api/auth/guest')).json;
      assert.equal((await post(app, '/api/auth/delete', {}, g.token)).status, 400);
      assert.equal((await post(app, '/api/auth/delete', { confirm: true }, g.token)).status, 200);
      await friend.close();
    });

    test('a guest who signs in is told what they leave behind, and may take it along', async () => {
      const a = await account(app);
      await app.saver.save(a.id, 'own', played({ kills: 2 }));
      const guest = async (n) => {
        const g = (await post(app, '/api/auth/guest')).json;
        for (let i = 0; i < n; i++) await app.saver.save(g.user.id, `g${i}`, played({ kills: 3, stats: doing(career, 0.4), charId: career.char }));
        return g;
      };
      const g = await guest(9);
      const login = await call(app, 'POST', '/api/auth/login', { body: { username: a.name, password: 'correct horse' }, token: g.token });
      assert.deepEqual([login.json.guest.found, login.json.guest.name, login.json.guest.wins, login.json.guest.matches], [true, g.user.name, 9, 9]);
      assert.equal((await call(app, 'GET', '/api/me', { token: g.token })).status, 200, 'nothing is lost by signing in');

      const { token } = login.json;
      const r = await post(app, '/api/auth/merge', { guestToken: g.token }, token);
      assert.equal(r.status, 200, r.text);
      assert.deepEqual([r.json.added.wins, r.json.user.wins, r.json.user.matches, r.json.user.kills], [9, 10, 10, 29]);
      const char = r.json.user.chars.find((c) => c.charId === career.char);
      assert.deepEqual([char.wins, char.masteryWins, char.mastery], career.char === 'nyx' ? [10, 10, true] : [9, 9, false]);
      assert.ok(r.json.user.unlocked.includes(career.id));
      assert.equal(r.json.user.kinds.find((k) => k.kind === 'br').wins, 10);
      assert.equal((await call(app, 'GET', '/api/me', { token: g.token })).status, 401, 'the guest is gone');
      assert.equal((await post(app, '/api/auth/merge', { guestToken: g.token }, token)).status, 409, 'and cannot be added twice');
      const more = await guest(1);
      const soon = await post(app, '/api/auth/merge', { guestToken: more.token }, token);
      assert.deepEqual([soon.status, soon.json.error], [409, 'too_soon']);
      assert.equal((await post(app, '/api/auth/merge', { guestToken: a.token }, token)).status, 409, 'not another account');
    });

    test('health check', async () => {
      const r = await call(app, 'GET', '/healthz');
      assert.deepEqual([r.status, r.json.ok, r.json.db, r.json.storage], [200, true, 'up', kind]);
    });

    if (kind === 'postgres') {
      test('several servers may migrate the same empty database at once', async () => {
        await app.stop();
        await resetDb();
        const apps = await Promise.all([1, 2, 3].map(() => boot(config(kind))));
        const r = await apps[0].store.query('SELECT id FROM schema_migrations');
        assert.equal(r.rowCount, MIGRATIONS.length);
        await Promise.all(apps.slice(1).map((x) => x.stop()));
        app = apps[0];
      });

      test('the database drops every connection (Neon scaling to zero): next queries just work', async () => {
        const a = await account(app);
        const admin = new pg.Client({ connectionString: DB_URL });
        await admin.connect();
        const kill = () => admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE pid <> pg_backend_pid() AND datname = current_database()');
        for (let i = 0; i < 5; i++) {
          const work = Promise.all(Array.from({ length: 8 }, (_, j) => app.saver.save(a.id, `kill${i}-${j}`, played({ mode: 'duel' }))));
          await kill(); // in the middle of the transactions
          await work;
          await kill(); // and while idle
          await sleep(20);
          assert.equal((await call(app, 'GET', '/api/me', { token: a.token })).status, 200);
        }
        assert.equal((await app.store.getProfile(a.id)).wins, 40, 'nothing lost, nothing twice');
        await admin.end();
      });

      test('a database that takes no changes (full, read-only): the player is told, and the result is saved later', async () => {
        const own = await boot(config(kind, { pendingResultMs: 100 }), { log: { info() {}, warn() {}, error() {} } });
        const a = await join_(own);
        const admin = new pg.Client({ connectionString: DB_URL });
        await admin.connect();
        const db = (await admin.query('SELECT current_database() AS n')).rows[0].n;
        const readOnly = async (on) => {
          await admin.query(`ALTER DATABASE "${db}" SET default_transaction_read_only = ${on ? 'on' : 'off'}`);
          await admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE pid <> pg_backend_pid() AND datname = current_database()');
        };
        a.queue('solo');
        const start = await a.wait('match');
        await readOnly(true);
        try {
          matchOf(start).finish(start.you, { place: 2, won: false });
          const early = await a.wait('result');
          assert.deepEqual([early.place, early.pending, early.xp], [2, true, 0]);
          const r = await post(own, '/api/auth/register', { username: 'No_room', password: 'correct horse' });
          assert.deepEqual([r.status, r.json.error, r.headers.get('retry-after')], [503, 'unavailable', '5']);
          assert.equal((await call(own, 'GET', '/api/me', { token: a.account.token })).status, 200, 'reading still works');
          await sleep(300);
        } finally {
          await readOnly(false);
          await admin.end();
        }
        const late = await a.wait('result', (x) => !x.pending, 8000);
        assert.deepEqual([late.matchId, late.xp > 0], [start.matchId, true]);
        assert.equal((await own.store.getProfile(a.account.id)).matches, 1);
        await own.stop();
      });

      test('no stored secret is usable: tokens and passwords are hashed', async () => {
        const a = await account(app);
        const s = await app.store.query('SELECT * FROM sessions');
        assert.ok(!JSON.stringify(s.rows).includes(a.token));
        const u = await app.store.query('SELECT pass_hash FROM users WHERE id = $1', [a.id]);
        assert.match(u.rows[0].pass_hash, /^scrypt\$1024\$8\$1\$/);
      });
    }
  });
}

describe('sockets', () => {
  let app;
  before(async () => {
    app = await boot(config('file', { maxConnectionsPerIp: 12, helloTimeoutMs: 400, heartbeatMs: 100 }));
  });
  after(() => app?.stop());

  test('malformed messages are refused and never reach the match', async () => {
    const a = await join_(app);
    a.queue('solo');
    const m = matchOf(await a.wait('match'));
    const bad = [
      '', '{', 'null', '[]', '"x"', '{"t":"nope"}', '{"t":"__proto__"}', '{"t":"constructor"}', '{"t":["input"]}',
      JSON.stringify(input({ x: 'NaN' })), JSON.stringify(input({ x: null })), '{"t":"input","seq":1}',
      JSON.stringify(input({ x: 1e9 })), JSON.stringify(input({ btn: 9999 })), '{"t":"pick","offerId":1,"index":7}',
      '{"t":"queue","mode":"toString","charId":"nyx"}',
    ];
    for (const b of bad) a.send(b);
    a.send({ t: 'ping', c: 5 });
    assert.equal((await a.wait('pong')).c, 5);
    assert.equal(a.of('error').filter((e) => e.code === 'bad_message').length, bad.length);
    assert.equal(m.got.length, 0);
    a.send({ ...input(), evil: { x: 1 } });
    await until(() => m.got.length === 1);
    assert.deepEqual(Object.keys(m.got[0][1]).sort(), Object.keys(input()).sort(), 'only known fields pass');
    for (let i = 0; i < 6; i++) a.send('garbage');
    assert.equal(await a.closed, 1008);
  });

  test('oversized and binary messages', async () => {
    const a = await join_(app);
    a.send(JSON.stringify({ t: 'hello', v: 1, token: 'x'.repeat(10000) }));
    assert.equal(await a.closed, 1009);
    const b = await join_(app);
    b.ws.send(Buffer.from([1, 2, 3]));
    await b.wait('error', (e) => e.code === 'bad_message');
    await b.close();
  });

  test('a flood is cut off, 20 inputs a second are fine', async () => {
    const a = await join_(app);
    a.queue('solo');
    const m = matchOf(await a.wait('match'));
    for (let i = 0; i < 30; i++) {
      a.send(input({ seq: i }));
      await sleep(10);
    }
    await until(() => m.got.length === 30);
    for (let i = 0; i < 12000; i++) a.send(input({ seq: 100 + i }));
    assert.equal(await a.closed, 1008);
    assert.ok(m.got.length < 200, `${m.got.length} reached the match`);
  });

  test('a stalled uplink delivers seconds of input at once: no punishment, and the newest input wins', async () => {
    const a = await join_(app);
    a.queue('solo');
    const m = matchOf(await a.wait('match'));
    for (let i = 1; i <= 300; i++) a.send(input({ seq: i, x: i })); // 15 s at 20 a second
    a.send({ t: 'moveAck', id: 7 });
    a.send({ t: 'ping', c: 1 });
    await a.wait('pong');
    const seqs = m.got.filter(([, x]) => x.t === 'input').map(([, x]) => x.seq);
    assert.equal(seqs.at(-1), 300);
    assert.ok(seqs.length < 80, `${seqs.length} stale inputs reached the match`);
    assert.deepEqual(m.got.at(-1)[1], { t: 'moveAck', id: 7 }, 'nothing but inputs is merged, and the order stays');
    a.send(input({ seq: 301 }));
    await until(() => m.got.at(-1)[1].seq === 301);
    assert.deepEqual([a.ws.readyState, a.of('error').length], [1, 0]);
    await a.close();
  });

  test('strikes expire: a few bad messages in a long session are forgiven', async () => {
    const a = await join_(app);
    const conn = app.net.byUser.get(a.account.id);
    for (let round = 1; round <= 3; round++) {
      for (let i = 0; i < 18; i++) a.send('garbage');
      await until(() => a.of('error').length === 18 * round);
      conn.strikes.last -= 200000; // 200 s later
    }
    assert.equal(a.ws.readyState, 1);
    await a.close();
  });

  test('messages right behind hello are handled after the sign-in', async () => {
    const { token } = await account(app);
    const a = new Client(app);
    await until(() => a.ws.readyState === 1);
    a.send({ t: 'hello', v: 1, token });
    a.queue('solo');
    await a.wait('match');
    assert.equal(a.of('error').length, 0);
    await a.close();
  });

  test('a database fault while reconnecting is not final, and does not keep a player out of their match', async () => {
    const own = await boot(config('file'), { log: { info() {}, warn() {}, error() {} } });
    const a = await join_(own);
    const idle = await join_(own);
    a.queue('solo');
    const first = await a.wait('match');
    const real = own.store.getSession;
    own.store.getSession = () => Promise.reject(new Error('database away (expected in this test)'));
    await a.close();
    await idle.close();
    const b = new Client(own, a.account.token);
    assert.equal((await b.wait('match')).matchId, first.matchId, 'back in the match without the database');
    const c = new Client(own, idle.account.token);
    await c.wait('error', (e) => e.code === 'server_error');
    assert.ok(![4001, 4002, 4003, 1008].includes(await c.closed), `code ${c.code} makes the client give up`);
    // The remembered session ends with a sign-out like any other.
    await b.close();
    await until(() => own.net.known.size === 1);
    own.auth.onSessionEnd(own.net.known.keys().next().value);
    const d = new Client(own, a.account.token);
    await d.wait('error', (e) => e.code === 'server_error');
    own.store.getSession = real;
    await own.stop();
  });

  test('reconnecting is limited per user before the database is asked', async () => {
    const own = await boot(config('file', { connectUser: [1 / 60, 5] }));
    const a = await join_(own);
    let reads = 0;
    const real = own.store.getSession.bind(own.store);
    own.store.getSession = (h) => {
      reads++;
      return real(h);
    };
    const codes = [];
    for (let i = 0; i < 15; i++) {
      const c = new Client(own, a.account.token);
      await Promise.race([c.wait('welcome').catch(() => {}), c.closed]);
      codes.push(c.of('welcome').length);
    }
    assert.equal(codes.filter(Boolean).length, 4, 'five sign-ins in all');
    assert.equal(reads, 4);
    const other = await join_(own);
    assert.equal(other.of('welcome').length, 1, 'other players are not affected');
    const last = new Client(own, a.account.token);
    assert.equal(await last.closed, 1013);
    assert.equal(last.of('error')[0].code, 'rate_limited');
    await own.stop();
  });

  test('new connections are limited per address', async () => {
    const own = await boot(config('file', { connectIp: [1 / 60, 3] }));
    const c = [];
    for (let i = 0; i < 5; i++) {
      c.push(new Client(own));
      await until(() => c[i].ws.readyState === 1 || c[i].err);
    }
    assert.deepEqual(c.map((x) => /429/.test(x.err?.message || '')), [false, false, false, true, true]);
    await own.stop();
  });

  test('hello: wrong version, bad token, silence, commands before it', async () => {
    const a = new Client(app);
    await until(() => a.ws.readyState === 1);
    a.queue('solo');
    await a.wait('error', (e) => e.code === 'auth');
    a.send({ t: 'hello', v: 99, token: '' });
    assert.equal(await a.closed, 4003);
    assert.equal(await new Client(app, 'x'.repeat(43)).closed, 4002);
    assert.equal(await new Client(app, '').closed, 4002);
    assert.equal(await new Client(app).closed, 1013, 'no hello in time: the client may try again');
  });

  test('origin, path and connection limits', async () => {
    const { token } = await account(app);
    const evil = new Client(app, token, { Origin: 'https://evil.example' });
    await evil.closed;
    assert.match(evil.err.message, /403/);
    const own = new Client(app, token, { Origin: app.url });
    await own.wait('welcome');
    await own.close();
    const other = new WebSocket(`${app.url.replace('http', 'ws')}/other`);
    const err = await new Promise((r) => {
      other.on('error', r);
    });
    assert.match(err.message, /404/);
    await until(() => app.net.conns.size === 0);
    const many = Array.from({ length: 14 }, () => new Client(app)); // silent, so they stay
    await until(() => many.filter((c) => c.err).length === 2);
    assert.match(many.find((c) => c.err).err.message, /429/);
    await Promise.all(many.map((c) => c.closed));
  });

  test('a dead connection is noticed by the heartbeat', async () => {
    const { token } = await account(app);
    const a = new Client(app, token);
    await a.wait('welcome');
    a.ws.pong = () => {}; // stops answering
    a.ws._receiver.removeAllListeners('ping');
    await until(() => !app.net.isOnline(a.account?.id) && app.net.conns.size === 0, 'the server to drop it', 2000);
  });

  test('a slow client loses snapshots but no events, removals or last positions', async () => {
    const a = await join_(app);
    const conn = app.net.byUser.get(a.account.id);
    const { ws } = conn;
    const row = (id, x) => [id, 0, 0, x, ...Array(SNAP_STRIDE - 4).fill(0)];
    const snap = (tick, ents, gone, ev) => ({ t: 'snap', tick, ack: 0, ents: ents.flat(), gone, me: {}, ev });
    let slow = 1e6;
    Object.defineProperty(ws, 'bufferedAmount', { get: () => slow, configurable: true });
    const shared = snap(1, [row(1, 10), row(2, 20)], [], [{ k: 'hit' }]);
    conn.send(shared);
    conn.send(snap(2, [row(1, 11), row(3, 30)], [2], [{ k: 'kill' }]));
    conn.send(snap(3, [row(2, 21)], [3], []));
    conn.send({ t: 'offer', offerId: 1, kind: 'upgrade', cards: [], left: -1 });
    slow = 0;
    conn.send(snap(4, [row(1, 14)], [], [{ k: 'gold' }]));
    const s = await a.wait('snap');
    assert.equal(a.of('offer').length, 1, 'other messages are not dropped');
    assert.equal(a.of('snap').length, 1);
    assert.deepEqual([s.tick, s.ev.map((e) => e.k), s.gone], [4, ['hit', 'kill', 'gold'], [3]]);
    assert.deepEqual(s.ents, [...row(1, 14), ...row(2, 21)]);
    assert.equal(shared.ev.length, 1, 'the shared object is untouched');
    slow = 1e9;
    conn.send(snap(5, [], [], []));
    assert.equal(await a.closed, 4004);
  });
});

describe('matches', () => {
  test('one broken match does not touch the others or the server', async () => {
    const errors = [];
    const log = { info() {}, warn() {}, error: (m) => errors.push(m) };
    const app = await boot(config('file'), { log });
    const a = await join_(app);
    const b = await join_(app);
    a.queue('solo');
    b.queue('duo');
    const ma = matchOf(await a.wait('match'));
    const mb = matchOf(await b.wait('match'));
    b.send({ t: 'pick', offerId: 1, index: 2 }); // the stub throws
    ma.boom = true;
    await a.wait('error', (e) => e.code === 'match_aborted');
    assert.equal(app.host.matches.size, 1);
    const t = mb.ticks;
    await sleep(500);
    assert.ok(mb.ticks - t >= 8 && mb.ticks - t <= 12, `20 Hz: ${mb.ticks - t} ticks in 0.5 s`);
    assert.ok(errors.includes('match.handle threw') && errors.includes('match.tick threw'));
    assert.equal((await call(app, 'GET', '/api/me', { token: a.account.token })).json.user.matches, 0, 'an aborted match does not count');
    a.queue('solo');
    await a.wait('match', (x) => x.matchId !== ma.id);
    await app.stop();
  });

  test('a Match that cannot start is reported to its players', async () => {
    class Broken extends StubMatch {
      start() {
        throw new Error('expected in this test');
      }
    }
    const app = await boot(config('file'), { Match: Broken, log: { info() {}, warn() {}, error() {} } });
    const a = await join_(app);
    a.queue('solo');
    await a.wait('error', (e) => e.code === 'match_aborted');
    assert.equal(app.host.matches.size, 0);
    await app.stop();
  });

  test('late joiners replace a bot while the match is young', async () => {
    const app = await boot(config('file'), { Match: LateJoinMatch });
    const a = await join_(app);
    a.queue('duo');
    const first = await a.wait('match');
    const b = await join_(app);
    b.queue('duo', { charId: 'maren' });
    const second = await b.wait('match');
    assert.equal(second.matchId, first.matchId);
    const me = second.roster.find((p) => p.id === second.you);
    assert.deepEqual([me.name, me.human, me.charId, second.roster.length], [b.account.name, true, 'maren', 50]);
    await b.wait('snap');
    matchOf(first).finish(second.you, { place: 2, won: false });
    await b.wait('result');
    await sleep(1500);
    const c = await join_(app);
    c.queue('duo');
    assert.notEqual((await c.wait('match')).matchId, first.matchId, 'too late');
    await app.stop();
  });

  test('the match limit: duels have their own places, everyone else learns why they wait', async () => {
    const app = await boot(config('file', { maxMatches: 1, maxDuels: 1 }));
    const [a, b, c, d, e] = await Promise.all([1, 2, 3, 4, 5].map(() => join_(app)));
    a.queue('solo');
    const m = matchOf(await a.wait('match'));
    b.queue('duel');
    await b.wait('match');
    c.queue('squad');
    const q = await c.wait('queued', (x) => x.eta === -1 && x.mode);
    assert.deepEqual([q.reason, q.ahead, q.humans, q.need], ['full', 0, 1, 48]);
    d.queue('duo');
    assert.equal((await d.wait('queued', (x) => x.eta === -1 && x.mode)).ahead, 1);
    e.queue('duel');
    assert.equal((await e.wait('queued', (x) => x.eta === -1 && x.mode)).reason, 'full');
    a.send({ t: 'leave' }); // the only human: the match is removed
    await a.wait('result');
    await c.wait('match');
    assert.equal(d.of('match').length, 0, 'the longest wait goes first');
    b.send({ t: 'leave' });
    await e.wait('match');
    const t = m.ticks;
    await sleep(150);
    assert.equal(m.ticks, t, 'no bots simulated for nobody');
    await app.stop();
  });

  test('a full server: newcomers take over bots for longer, but not once half the teams are out', async () => {
    const app = await boot(config('file', { maxMatches: 1, lateJoinMs: 0, lateJoinFullMs: 60000 }), { Match: LateJoinMatch });
    const [a, b, c, d] = await Promise.all([1, 2, 3, 4].map(() => join_(app)));
    a.queue('duo');
    const { matchId } = await a.wait('match');
    const m = matchOf({ matchId });
    b.queue('duo');
    assert.equal((await b.wait('match')).matchId, matchId);
    m.teamsLeft = 12;
    m.totalTeams = 25;
    c.queue('duo');
    d.queue('duo');
    await c.wait('queued', (x) => x.eta === -1 && x.humans === 2);
    assert.equal(c.of('match').length, 0);
    m.teamsLeft = 13;
    const [mc, md] = await Promise.all([c.wait('match'), d.wait('match')]);
    assert.deepEqual([mc.matchId, md.matchId], [matchId, matchId], 'the waiting lobby stays together');
    assert.equal(app.matchmaker.waiting(), 0);
    await app.stop();
  });

  test('a match that only dead players watch makes room for people who wait', async () => {
    const app = await boot(config('file', { maxMatches: 1, watchedMs: 600 }));
    const [a, b] = await Promise.all([join_(app), join_(app)]);
    a.queue('solo');
    const m = matchOf(await a.wait('match'));
    b.queue('solo');
    await b.wait('queued', (x) => x.eta === -1 && x.mode);
    assert.equal(b.of('match').length, 0);
    m.finish(m.pidOf(a.account.name), { place: 40, won: false });
    await a.wait('result');
    await sleep(300);
    assert.equal(b.of('match').length, 0, 'time to watch first');
    await b.wait('match');
    await a.wait('error', (e) => e.code === 'match_closed');
    a.queue('duel');
    await a.wait('match', (x) => x.mode === 'duel');
    await app.stop();
  });

  test('no new match while the running ones need nearly all the time', async () => {
    const app = await boot(config('file', { maxTickMs: 20 }));
    const [a, b] = await Promise.all([join_(app), join_(app)]);
    a.queue('solo');
    const m = matchOf(await a.wait('match'));
    const tick = m.tick.bind(m);
    m.tick = () => {
      const t = performance.now();
      while (performance.now() - t < 40);
      tick();
    };
    await until(() => app.host.stats.tickMs > 20);
    b.queue('duo');
    assert.equal((await b.wait('queued', (x) => x.eta === -1 && x.mode)).reason, 'full');
    m.tick = tick;
    await b.wait('match');
    await app.stop();
  });

  test('nobody is put back into a match they were in: no second life, no lost win', async () => {
    const app = await boot(config('file', { lateJoinMs: 60000 }), { Match: LateJoinMatch });
    const [a, b] = await Promise.all([join_(app), join_(app)]);
    a.queue('solo');
    const first = await a.wait('match');
    b.queue('solo');
    const m = matchOf(await b.wait('match', (x) => x.matchId === first.matchId));
    m.finish(m.pidOf(b.account.name), { place: 50, won: false });
    await b.wait('result');
    b.queue('solo');
    const second = await b.wait('match', (x) => x.matchId !== first.matchId);
    assert.equal(b.of('match').length, 2);
    assert.equal(m.players.filter((p) => p.name === b.account.name).length, 1, 'the name is in the first match once');
    matchOf(second).finish(second.you, { place: 1, won: true });
    await b.wait('result', (r) => r.won);
    assert.equal((await app.store.getProfile(b.account.id)).wins, 1, 'the win is stored');
    await app.stop();
  });

  test('people who queue together stay together: an open lobby comes before a running match', async () => {
    // Without replaceBots a party cannot join late, so it opens a lobby next to the young match.
    class SoloOnly extends LateJoinMatch {
      replaceBot(h) {
        return super.replaceBots([h])[0] ?? -1;
      }
      get replaceBots() {
        return undefined;
      }
    }
    const app = await boot(config('file', { lateJoinMs: 60000 }), { Match: SoloOnly });
    const [host, p1, p2, solo] = await Promise.all([1, 2, 3, 4].map(() => join_(app)));
    host.queue('duo');
    const old = await host.wait('match');
    p1.send({ t: 'party', op: 'create' });
    const { code } = await p1.wait('party');
    p2.send({ t: 'party', op: 'join', code });
    await p2.wait('party');
    p1.queue('duo', { party: code });
    p2.queue('duo', { party: code });
    await p1.wait('queued', (q) => q.humans === 2 && q.need === 50);
    solo.queue('duo');
    const ms = await Promise.all([p1, p2, solo].map((c) => c.wait('match')));
    assert.equal(new Set(ms.map((m) => m.matchId)).size, 1);
    assert.notEqual(ms[0].matchId, old.matchId);
    // No lobby is open now: the next player goes to the match with the most people, not the oldest.
    const late = await join_(app);
    late.queue('duo');
    assert.equal((await late.wait('match')).matchId, ms[0].matchId);
    await app.stop();
  });

  test('a whole party can join late and gets one team of bots', async () => {
    const app = await boot(config('file', { lateJoinMs: 60000 }), { Match: LateJoinMatch });
    const [host, p1, p2, p3] = await Promise.all([1, 2, 3, 4].map(() => join_(app)));
    host.queue('squad');
    const old = await host.wait('match');
    p1.send({ t: 'party', op: 'create' });
    const { code } = await p1.wait('party');
    p2.send({ t: 'party', op: 'join', code });
    p3.send({ t: 'party', op: 'join', code });
    await p1.wait('party', (p) => p.members.length === 3);
    for (const [c, charId] of [[p1, 'nyx'], [p2, 'maren'], [p3, 'rivet']]) c.queue('squad', { party: code, charId });
    const ms = await Promise.all([p1, p2, p3].map((c) => c.wait('match')));
    assert.deepEqual(ms.map((m) => m.matchId), Array(3).fill(old.matchId));
    assert.equal(new Set(ms.map((m) => m.team)).size, 1, 'one team');
    assert.notEqual(ms[0].team, old.team);
    assert.equal(ms[1].roster.find((r) => r.id === ms[1].you).charId, 'maren');
    assert.equal(ms[0].roster.filter((r) => r.human).length, 4, 'every newcomer sees the others');
    const { roster } = await host.wait('roster');
    assert.equal(roster.filter((r) => r.human).length, 4);
    await p1.wait('party', (p) => p.mode === '' && p.members.length === 3 && p.members.every((x) => !x.charId));
    await app.stop();
  });

  test('a dropped connection keeps its place in the queue for a while', async () => {
    const app = await boot(config('file', { queueMs: 900, queueJoinMs: 0, queueHoldMs: 500 }));
    const [a, b, c] = await Promise.all([1, 2, 3].map(() => join_(app)));
    for (const x of [a, b, c]) x.queue('solo');
    await a.wait('queued', (q) => q.humans === 3);
    await b.close();
    await c.close();
    await sleep(100);
    assert.equal(app.matchmaker.waiting(), 3);
    const b2 = new Client(app, b.account.token);
    const q = await b2.wait('queued');
    assert.deepEqual([q.mode, q.humans], ['solo', 3], 'told where they stand');
    await a.wait('queued', (x) => x.humans === 2 && a.msgs.indexOf(x) > 3); // c stayed away for too long
    const c2 = new Client(app, c.account.token);
    assert.equal((await c2.wait('queued')).mode, '', 'and c learns that the place is gone');
    assert.equal((await a.wait('match')).matchId, (await b2.wait('match')).matchId);
    assert.equal(c2.of('match').length, 0);
    await app.stop();
  });

  test('a match that starts during a short drop: a battle royale waits inside, a duel waits outside', async () => {
    const app = await boot(config('file', { queueHoldMs: 5000, reconnectMs: 700 }));
    const [a, b, c, d, e] = await Promise.all([1, 2, 3, 4, 5].map(() => join_(app)));
    for (const x of [a, b, e]) x.queue('solo');
    await a.wait('queued', (q) => q.humans === 3);
    await b.close();
    await e.close();
    const { matchId } = await a.wait('match');
    const b2 = new Client(app, b.account.token);
    assert.equal((await b2.wait('match')).matchId, matchId);
    await until(() => matchOf({ matchId }).left.length === 1, 'the one who stays away to be removed');
    assert.equal((await app.store.getProfile(e.account.id)).matches, 0, 'a match they never saw does not count');

    c.queue('duel');
    await c.wait('queued');
    d.queue('duel');
    await d.close();
    await sleep(500);
    assert.equal(c.of('match').length, 0);
    const d2 = new Client(app, d.account.token);
    assert.equal((await d2.wait('match')).matchId, (await c.wait('match')).matchId);
    await app.stop();
  });

  test('leaving the queue by any way is announced', async () => {
    const app = await boot(config('file', { queueMs: 60000 }));
    const [a, b, c] = await Promise.all([1, 2, 3].map(() => join_(app)));
    const out = (x) => x.of('queued').at(-1)?.mode === '';
    a.queue('solo');
    await a.wait('queued', (q) => q.mode === 'solo');
    a.send({ t: 'party', op: 'create' });
    const { code } = await a.wait('party');
    await until(() => out(a), 'news after creating a party');
    b.queue('solo');
    b.send({ t: 'party', op: 'create' }); // while the queue request still loads the account
    await b.wait('party', (p) => p.code);
    await sleep(100);
    assert.deepEqual([app.matchmaker.waiting(), b.of('party').at(-1).members.length], [0, 1], 'the later message wins');
    b.queue('duo');
    await b.wait('queued', (q) => q.mode === 'duo');
    b.send({ t: 'party', op: 'join', code });
    await until(() => out(b), 'news after joining a party');
    a.queue('duo', { party: code });
    b.queue('duo', { party: code });
    await b.wait('queued', (q) => q.need === 50 && q.humans === 2);
    c.send({ t: 'party', op: 'join', code });
    await c.wait('error', (e) => e.code === 'party_full');
    assert.equal(app.matchmaker.waiting(), 2, 'a stranger with the code cannot stop the search');
    b.send({ t: 'party', op: 'leave' });
    await until(() => out(b), 'news after leaving the party');
    assert.equal(a.of('queued').at(-1).mode, 'duo', 'the other one is ready and searches alone');
    a.send({ t: 'unqueue' });
    await until(() => out(a));
    assert.equal(app.matchmaker.waiting(), 0);
    await app.stop();
  });

  test('a tournament keeps friends on one team, saves its own kind of record and has its own board', async () => {
    const app = await boot(config('file', { queueMs: 500 }));
    const [a, b] = await Promise.all([1, 2].map(() => join_(app)));
    a.send({ t: 'party', op: 'create' });
    const { code } = await a.wait('party');
    b.send({ t: 'party', op: 'join', code });
    await b.wait('party');
    a.queue('cup', { party: code });
    await a.wait('error', (e) => e.code === 'party_too_big');
    a.queue('cup2', { party: code });
    b.queue('cup2', { party: code });
    const [ma, mb] = await Promise.all([a.wait('match'), b.wait('match')]);
    assert.deepEqual([ma.matchId, ma.team, ma.map, ma.roster.length], [mb.matchId, mb.team, 'coliseum', 16]);
    const x = await account(app);
    const r = await app.saver.save(x.id, 'cup1', played({ mode: 'cup', place: 1, total: 16, won: true, kills: 3 }));
    assert.deepEqual([r.counted, r.xp, r.masteryWins], [true, 390, 0]);
    const { user } = (await call(app, 'GET', '/api/me', { token: x.token })).json;
    assert.deepEqual(user.kinds.map((k) => [k.kind, k.wins, k.bestPlace]), [['br', 0, -1], ['duel', 0, -1], ['cup', 1, 1]]);
    for (const period of ['all', 'week']) {
      const rows = async (mode) => (await call(app, 'GET', `/api/leaderboard?by=wins&mode=${mode}&period=${period}`)).json.rows.length;
      assert.deepEqual([await rows('cup'), await rows('br'), await rows('duel')], [1, 0, 0], period);
    }
    await app.stop();
  });

  test('two friends in a party fight each other in a duel, and nobody else gets in', async () => {
    const app = await boot(config('file', { duelQueueMs: 500 }));
    const [a, b, stranger] = await Promise.all([1, 2, 3].map(() => join_(app)));
    stranger.queue('duel');
    a.send({ t: 'party', op: 'create' });
    const { code } = await a.wait('party');
    b.send({ t: 'party', op: 'join', code });
    await b.wait('party');
    a.queue('duel', { party: code });
    await a.wait('queued', (q) => q.reason === 'party' && q.need === 2);
    b.queue('duel', { party: code });
    const [ma, mb] = await Promise.all([a.wait('match'), b.wait('match')]);
    assert.equal(ma.matchId, mb.matchId);
    assert.notEqual(ma.team, mb.team);
    assert.notEqual((await stranger.wait('match')).matchId, ma.matchId);
    await app.stop();
  });

  test('the party leader can remove a member, who cannot come back with the old code', async () => {
    const app = await boot(config('file', { queueMs: 60000 }));
    const [a, b, c] = await Promise.all([1, 2, 3].map(() => join_(app)));
    a.send({ t: 'party', op: 'create' });
    const { code } = await a.wait('party');
    b.send({ t: 'party', op: 'join', code });
    c.send({ t: 'party', op: 'join', code });
    const p = await c.wait('party', (x) => x.members.length === 3);
    assert.deepEqual(p.members.map((m) => m.leader), [true, false, false]);
    a.queue('trio', { party: code });
    b.queue('trio', { party: code });
    const idOf = (x) => x.of('party').findLast((m) => m.code).you;
    b.send({ t: 'party', op: 'kick', member: idOf(c) });
    await b.wait('error', (e) => e.code === 'not_leader');
    a.send({ t: 'party', op: 'kick', member: idOf(c) });
    await c.wait('error', (e) => e.code === 'party_kicked');
    assert.equal(c.of('party').at(-1).code, '');
    await a.wait('queued', (q) => q.need === 48 && q.humans === 2, 1000); // the idle one no longer blocks the search
    c.send({ t: 'party', op: 'join', code });
    await c.wait('error', (e) => e.code === 'party_not_found');
    const now = a.of('party').at(-1);
    assert.notEqual(now.code, code);
    a.queue('trio', { party: code, charId: 'nyx' }); // still on its way with the old code
    await a.wait('party', (x) => x.members[0].charId === 'nyx' && x.code === now.code);
    a.send({ t: 'party', op: 'leave' });
    await b.wait('party', (x) => x.members.length === 1 && x.members[0].leader);
    await app.stop();
  });

  test('a new name reaches the party at once', async () => {
    const app = await boot(config('file'));
    const a = await join_(app);
    const g = await post(app, '/api/auth/guest');
    const guest = new Client(app, g.json.token);
    await guest.wait('welcome');
    a.send({ t: 'party', op: 'create' });
    const { code } = await a.wait('party');
    guest.send({ t: 'party', op: 'join', code });
    await a.wait('party', (p) => p.members.length === 2);
    await post(app, '/api/auth/upgrade', { username: 'Fresh_name', password: 'correct horse' }, g.json.token);
    await a.wait('party', (p) => p.members[1]?.name === 'Fresh_name');
    await app.stop();
  });

  test('a result that did not arrive is sent again, also when the match is over', async () => {
    const app = await boot(config('file', { reconnectMs: 3000 }));
    const [a, b] = await Promise.all([join_(app), join_(app)]);
    a.queue('solo');
    b.queue('solo');
    const first = await a.wait('match');
    const m = matchOf(first);
    await a.close();
    await until(() => !app.net.isOnline(a.account.id));
    m.finish(first.you, { place: 9, won: false });
    await until(async () => (await app.store.getProfile(a.account.id)).matches === 1);
    const a2 = new Client(app, a.account.token);
    const r = await a2.wait('result');
    assert.deepEqual([r.matchId, r.place], [first.matchId, 9], 'the match still runs');
    assert.ok(a2.msgs.findIndex((x) => x.t === 'match') < a2.msgs.indexOf(r));

    await b.close();
    await until(() => !app.net.isOnline(b.account.id));
    m.finish(m.pidOf(b.account.name));
    m.end();
    await until(async () => (await app.store.getProfile(b.account.id)).wins === 1);
    await until(() => app.host.matches.size === 0);
    const b2 = new Client(app, b.account.token);
    assert.equal((await b2.wait('result')).won, true, 'the match is over');
    assert.equal(b2.of('match').length, 0);
    await sleep(100);

    // The same for a connection that was already dead when the result was put on it.
    app.net.byUser.get(b.account.id).heardAt = performance.now() - 5000;
    app.host.results.get(b.account.id).at = performance.now() - 4000;
    await b2.close();
    const b3 = new Client(app, b.account.token);
    await b3.wait('result');
    app.host.results.get(b.account.id).at = performance.now() - 60000; // long ago, and alive ever since
    await b3.close();
    const b4 = new Client(app, b.account.token);
    await b4.wait('queued');
    await sleep(50);
    assert.equal(b4.of('result').length, 0, 'not shown twice');
    await app.stop();
  });

  test('a result is retried while storage fails', async () => {
    const app = await boot(config('file'), { log: { info() {}, warn() {}, error() {} } });
    const a = await join_(app);
    a.queue('solo');
    const m = matchOf(await a.wait('match'));
    const real = app.store.write.bind(app.store);
    let fails = 3;
    app.store.write = (t) => (fails-- > 0 ? Promise.reject(new Error('disk full')) : real(t));
    m.finish(m.pidOf(a.account.name));
    assert.equal((await a.wait('result')).won, true);
    assert.equal((await app.store.getProfile(a.account.id)).wins, 1);
    assert.equal(JSON.parse(readFileSync(app.config.dataFile)).users[a.account.id].wins, 1);
    await app.stop();
  });
});

describe('with the real game', () => {
  let app;
  before(async () => {
    app = await startServer(config('file', { maxMatches: 10 }));
    booted.push(app);
  });

  for (const mode of ['solo', 'squad', 'duel']) {
    test(`${mode}: play, reconnect, leave, result`, async () => {
      const a = await join_(app);
      const b = await join_(app);
      a.queue(mode, { charId: 'kestrel' });
      b.queue(mode, { charId: 'maren' });
      const [ma, mb] = await Promise.all([a.wait('match', () => true, 15000), b.wait('match', () => true, 15000)]);
      assert.equal(ma.matchId, mb.matchId);
      assert.equal(ma.roster.length, MODES[mode].players);
      const own = (c, m) => c.of('snap').some((s) => s.ents.some((v, i) => i % SNAP_STRIDE === 0 && v === m.you));
      await until(() => own(a, ma) && own(b, mb), 'snapshots with the player in them');
      if (mode === 'duel') {
        const offer = await a.wait('offer');
        a.send({ t: 'pick', offerId: offer.offerId, index: 1 });
        await a.wait('offer', (o) => o.offerId !== offer.offerId);
      }

      await a.close();
      const again = new Client(app, a.account.token);
      const m2 = await again.wait('match');
      assert.deepEqual([m2.matchId, m2.you, m2.seed], [ma.matchId, ma.you, ma.seed]);
      assert.ok(m2.tick > ma.tick);
      await again.wait('storm');
      await until(() => own(again, ma), 'the full state after a reconnect');
      again.send({ t: 'leave' });
      // In a squad the two share a team, and a team's result is known when all of it is out.
      if (mode === 'squad') b.send({ t: 'leave' });
      const r = await again.wait('result');
      assert.equal(r.won, false);
      if (mode === 'duel') {
        const w = await b.wait('result');
        assert.deepEqual([w.won, w.counted, w.xp], [true, false, 0], 'the opponent gave up at once: nothing to gain by that');
      }
      for (const c of [again, b]) for (const m of c.msgs) assert.ok(!JSON.stringify(m).includes('null'), `null in ${m.t}`);
      await b.close();
      assert.equal((await app.store.getProfile(a.account.id)).matches, mode === 'duel' ? 0 : 1);
      assert.equal((await call(app, 'GET', '/api/me/matches', { token: a.account.token })).json.matches.length, 1);
      await until(() => app.host.matches.size === 0, 'the empty match to be removed');
    });
  }

  test('a late joiner enters the running match', async () => {
    const a = await join_(app);
    a.queue('trio');
    const first = await a.wait('match', () => true, 15000);
    const b = await join_(app);
    b.queue('trio', { charId: 'nyx' });
    const m = await b.wait('match');
    assert.equal(m.matchId, first.matchId);
    assert.equal(m.roster.find((p) => p.id === m.you).name, b.account.name);
    const { roster } = await a.wait('roster');
    assert.deepEqual(roster, m.roster, 'the first player learns about the newcomer');
    await until(() => b.of('snap').some((s) => s.ents.length), 'entities');
    await a.close();
    await b.close();
  });
});

describe('http and process', () => {
  test('static files: types, encodings, caching, no escape', async () => {
    const pub = mkdtempSync(join(dir, 'public-'));
    const w = (n, s = 'x') => writeFileSync(join(pub, n), s);
    w('index.html', '<h1>hi</h1>');
    for (const e of ['', '.br', '.gz']) for (const n of ['g.wasm', 'g.data', 'g.framework.js']) w(n + e, `${n}${e}`);
    w('only.wasm.br', 'only');
    w('0123456789abcdef0123456789abcdef.wasm.br');
    w('.secret');
    const app = await boot(config('file', { publicDir: pub }));
    // Raw requests: fetch would try to decompress the fake files.
    const raw = (path, accept = 'gzip, br') => new Promise((ok, fail) => {
      const s = net.connect(app.port, '127.0.0.1', () => s.write(`GET ${path} HTTP/1.1\r\nHost: x\r\nAccept-Encoding: ${accept}\r\nConnection: close\r\n\r\n`));
      let d = '';
      s.on('data', (x) => (d += x)).on('end', () => {
        const [head, body] = d.split('\r\n\r\n');
        const h = Object.fromEntries(head.split('\r\n').slice(1).map((l) => [l.slice(0, l.indexOf(':')).toLowerCase(), l.slice(l.indexOf(':') + 2)]));
        ok({ status: +head.split(' ')[1], h, body });
      }).on('error', fail);
    });
    const types = { 'g.wasm': 'application/wasm', 'g.data': 'application/octet-stream', 'g.framework.js': 'text/javascript; charset=utf-8' };
    for (const [n, type] of Object.entries(types)) {
      for (const [ext, enc] of [['.br', 'br'], ['.gz', 'gzip']]) {
        const r = await raw(`/${n}${ext}`);
        assert.deepEqual([r.status, r.h['content-type'], r.h['content-encoding'], r.body], [200, type, enc, n + ext]);
      }
      const br = await raw(`/${n}?v=1`);
      assert.deepEqual([br.h['content-type'], br.h['content-encoding'], br.h.vary], [type, 'br', 'Accept-Encoding']);
      const gz = await raw(`/${n}`, 'gzip');
      assert.equal(gz.h['content-encoding'], 'gzip');
      const plain = await raw(`/${n}`, 'identity');
      assert.deepEqual([plain.h['content-type'], plain.h['content-encoding'], plain.body], [type, undefined, n]);
    }
    assert.equal((await raw('/only.wasm')).body, 'only');
    assert.match((await raw('/0123456789abcdef0123456789abcdef.wasm.br')).h['cache-control'], /immutable/);
    const index = await raw('/');
    assert.deepEqual([index.status, index.h['cache-control']], [200, 'no-cache']);
    assert.ok(index.h.etag && index.h['content-security-policy']);
    assert.equal(index.h['x-powered-by'], undefined);
    assert.equal((await raw('/shared/constants.js')).status, 200);
    assert.equal((await raw('/shared/constants.js')).h['content-type'], 'text/javascript; charset=utf-8');
    for (const p of ['/.secret', '/shared/', '/shared/../package.json', '/shared/..%2fpackage.json', '/..%2f..%2fetc/passwd', '/%2e%2e/%2e%2e/package.json', '/%00.js', '/%', '/x%00.wasm', '/server/index.js']) {
      const s = (await raw(p)).status;
      assert.ok(s >= 400 && s < 500, `${p} gave ${s}`);
    }
    await app.stop();
  });

  test('client addresses behind Render cannot be forged', async () => {
    const app = await boot(config('file', { trustProxy: 'render', limits: { guestIp: [2, 60000] } }));
    const guest = (headers) => call(app, 'POST', '/api/auth/guest', { body: {}, headers }).then((r) => r.status);
    const xff = (fake, real = '203.0.113.7') => ({ 'X-Forwarded-For': `${fake}, ${real}, 172.71.1.2, 10.0.0.3` });
    assert.equal(await guest(xff('1.1.1.1')), 201);
    assert.equal(await guest(xff('2.2.2.2')), 201);
    assert.equal(await guest(xff('3.3.3.3')), 429, 'a new fake address does not help');
    assert.equal(await guest(xff('3.3.3.3', '203.0.113.8')), 201, 'another real one is separate');
    await app.stop();
    const direct = await boot(config('file', { limits: { guestIp: [1, 60000] } }));
    const r = (ip) => call(direct, 'POST', '/api/auth/guest', { body: {}, headers: { 'X-Forwarded-For': ip } }).then((x) => x.status);
    assert.deepEqual([await r('1.1.1.1'), await r('2.2.2.2')], [201, 429], 'no proxy configured: the header is ignored');
    await direct.stop();
  });

  test('a damaged data file is kept aside, not overwritten', async () => {
    const cfg = config('file');
    writeFileSync(cfg.dataFile, '{"users":');
    const errors = [];
    const app = await boot(cfg, { log: { info() {}, warn() {}, error: (m, x) => errors.push(x) } });
    assert.equal(readFileSync(errors[0].movedTo, 'utf8'), '{"users":');
    await app.stop();
  });

  test('production without DATABASE_URL does not start, unless that is explicitly allowed', async () => {
    await assert.rejects(boot(config('file', { production: true })), /DATABASE_URL is not set/);
    const warns = [];
    const app = await boot(config('file', { production: true, allowFileStore: true }), { log: { info() {}, error() {}, warn: (m) => warns.push(m) } });
    assert.ok(warns.some((w) => /WILL BE LOST/.test(w)));
    await app.stop();
  });

  test('an unreachable database fails the start with a clear message and without the password', async () => {
    await assert.rejects(
      boot(config('file', { databaseUrl: 'postgresql://u:hunter2@127.0.0.1:1/x', dbBootTimeoutMs: 0 }), { log: { info() {}, warn() {}, error() {} } }),
      (e) => /Cannot use the database at 127\.0\.0\.1\/x/.test(e.message) && !/hunter2/.test(e.message),
    );
  });
});

describe('real process', () => {
  test('SIGTERM during a match saves it and exits with 0', async () => {
    const file = join(dir, 'sigterm.json');
    const main = join(dir, 'main.mjs');
    // The real entry point needs server/game; this one wires the stub in and sends itself through stop().
    writeFileSync(main, `
      import { startServer } from ${JSON.stringify(new URL('../server/index.js', import.meta.url).href)};
      import { loadConfig } from ${JSON.stringify(new URL('../server/config.js', import.meta.url).href)};
      import { makeCatalog } from ${JSON.stringify(new URL('../server/catalog.js', import.meta.url).href)};
      import * as ach from ${JSON.stringify(new URL('../shared/data/achievements.js', import.meta.url).href)};
      const CHAR_IDS = ['warden'];
      const CHARACTERS = { warden: { name: 'Warden', mastery: { name: 'M' }, abilities: [0, 1, 2, 3].map((s) => [{ id: 'a' + s, name: 'A' }]) } };
      class Match {
        constructor(o) { Object.assign(this, o); }
        start() {} tick() {} handle() {}
        leave(id) { this.onPlayerDone(id, { place: 9, total: 50, won: false, kills: 6, damage: 0, level: 1, seconds: 5, charId: 'warden', mode: this.mode, stats: {} }); }
      }
      const app = await startServer(loadConfig({}, { port: 0, host: '127.0.0.1', quiet: true, queueMs: 0, scrypt: { N: 1024, r: 8, p: 1 }, dataFile: ${JSON.stringify(file)} }),
        { Match, catalog: makeCatalog({ ...ach, CHAR_IDS, CHARACTERS }) });
      process.on('SIGTERM', async () => process.exit(await app.stop() ? 1 : 0));
      console.log('PORT ' + app.port);
    `);
    const child = spawn(process.execPath, [main], { stdio: ['ignore', 'pipe', 'inherit'] });
    const port = await new Promise((r) => {
      child.stdout.on('data', (d) => r(Number(/PORT (\d+)/.exec(d)[1])));
    });
    const app = { url: `http://127.0.0.1:${port}` };
    const a = await join_(app);
    a.queue('solo');
    await a.wait('match');
    const exit = new Promise((r) => {
      child.on('exit', r);
    });
    child.kill('SIGTERM');
    assert.equal(await exit, 0);
    const u = JSON.parse(readFileSync(file)).users[a.account.id];
    assert.deepEqual([u.matches, u.kills], [1, 6]);
  });
});
