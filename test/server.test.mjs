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
import { spawn } from 'node:child_process';
import pg from 'pg';
import WebSocket from 'ws';
import * as achievements from '../shared/data/achievements.js';
import { MODES } from '../shared/constants.js';
import { SNAP_STRIDE } from '../shared/protocol.js';
import { loadConfig } from '../server/config.js';
import { makeCatalog } from '../server/catalog.js';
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
    this.onPlayerDone(id, {
      place: 1, total: 50, won: true, kills: 0, damage: 0, level: 1, seconds: 60, charId: p.charId, mode: this.mode, stats: {}, ...r,
    });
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
  replaceBot(h) {
    const bot = this.players.find((p) => !p.human);
    if (!bot) return -1;
    Object.assign(bot, h);
    return bot.id;
  }
}

// ---- helpers ----

const FAST = { N: 1024, r: 8, p: 1 };
let fileNo = 0;
function config(kind, extra = {}) {
  return loadConfig({}, {
    port: 0, host: '127.0.0.1', quiet: true, scrypt: FAST, databaseUrl: kind === 'postgres' ? DB_URL : '',
    dataFile: join(dir, `db${fileNo++}.json`),
    queueMs: 300, queueJoinMs: 200, queueCapMs: 800, duelQueueMs: 300, fullStartMs: 50, reconnectMs: 400, lateJoinMs: 1500,
    leaderboardCacheMs: 0, saver: { baseDelayMs: 50 },
    limits: { registerIp: [1000, 60000], guestIp: [1000, 60000], api: [100000, 60000], loginIp: [1000, 60000] },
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
  return { name, token: r.json.token, id: r.json.user.id };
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
      assert.equal((await post(app, '/api/auth/login', { username: a.name, password: 'correct horse' })).status, 429);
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

      // Two in a solo or a duel: refused.
      c[0].queue('solo', { party: code });
      await c[0].wait('error', (e) => e.code === 'party_too_big');
      c[0].queue('duel', { party: code });
      await until(() => c[0].of('error').length === 2);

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
      const change = (password, newPassword) => post(app, '/api/auth/password', { password, newPassword }, a.account.token);
      assert.equal((await change('wrong wrong', 'new password 1')).status, 403);
      assert.equal((await change('correct horse', 'short')).status, 400);
      const ok = await change('correct horse', 'new password 1');
      assert.equal(ok.status, 200, ok.text);
      assert.equal(await a.closed, 4002);
      for (const t of [other, a.account.token]) assert.equal((await call(app, 'GET', '/api/me', { token: t })).status, 401);
      assert.equal((await call(app, 'GET', '/api/me', { token: ok.json.token })).status, 200);
      assert.equal((await post(app, '/api/auth/login', { username: a.account.name, password: 'correct horse' })).status, 401);
      assert.equal((await post(app, '/api/auth/login', { username: a.account.name, password: 'new password 1' })).status, 200);
    });

    test('logout closes the socket of that session', async () => {
      const a = await join_(app);
      await post(app, '/api/auth/logout', {}, a.account.token);
      assert.equal(await a.closed, 4002);
    });

    test('results are applied exactly once per match and user', async () => {
      const a = await account(app);
      const r = { mode: 'solo', charId: 'cinder', place: 3, total: 50, won: false, kills: 2, damage: 900, level: 5, seconds: 300, stats: { monsterKills: 31 } };
      const out = await Promise.all(Array.from({ length: 10 }, () => app.saver.save(a.id, 'same-match', r)));
      for (const o of out) assert.deepEqual(o, out[0], 'every caller gets the same outcome');
      assert.deepEqual(out[0].unlocked, ['Clear the Camps']);
      await app.saver.save(a.id, 'other-match', { ...r, place: 9 });
      const { user } = (await call(app, 'GET', '/api/me', { token: a.token })).json;
      assert.deepEqual([user.matches, user.kills, user.bestPlace, user.damage, user.xp], [2, 4, 3, 1800, out[0].xp * 2 - 18]);
      assert.deepEqual(user.unlocked, ['cinder_ach3']);
      assert.ok(user.achievements.find((x) => x.id === 'cinder_ach3').done);
      assert.equal(user.stats.find((s) => s.key === 'monsterKills').value, 62);
    });

    test('concurrent results of different matches all count', async () => {
      const a = await account(app);
      const r = { mode: 'duel', charId: 'nyx', place: 1, total: 2, won: true, kills: 1, damage: 1, level: 1, seconds: 1, stats: { crits: 10 } };
      await Promise.all(Array.from({ length: 25 }, (_, i) => app.saver.save(a.id, `m${i}`, r)));
      const p = await app.store.getProfile(a.id);
      assert.deepEqual([p.wins, p.matches, p.chars.nyx.wins, p.lifetime.chars.nyx.stats.crits], [25, 25, 25, 250]);
      assert.deepEqual(p.achievements, ['nyx_ach0'], 'unlocked at 200, once');
    });

    test('mastery arrives with the 10th win on that character and is used in the next match', async () => {
      const a = await join_(app);
      const win = { mode: 'solo', charId: 'rivet', place: 1, total: 50, won: true, kills: 1, damage: 1, level: 2, seconds: 60, stats: {} };
      for (let i = 0; i < 8; i++) await app.saver.save(a.account.id, `rivet${i}`, win);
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
      const ninth = await play('duel');
      assert.deepEqual([ninth.had, ninth.result.masteryWins, ninth.result.unlocked], [false, 9, []]);
      const tenth = await play('solo');
      assert.deepEqual([tenth.had, tenth.result.masteryWins, tenth.result.unlocked], [false, 10, ['Rivet mastery: Second Nature']]);
      const eleventh = await play('solo');
      assert.deepEqual([eleventh.had, eleventh.result.masteryWins, eleventh.result.unlocked], [true, 11, []]);
      const { chars } = (await call(app, 'GET', '/api/me', { token: a.account.token })).json.user;
      assert.equal(chars.find((c) => c.charId === 'rivet').mastery, true);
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
      await app.saver.save(a.account.id, 'maren-win', { mode: 'solo', charId: 'maren', place: 1, total: 50, won: true, kills: 0, damage: 0, level: 1, seconds: 1, stats: {} });
      a.queue('solo', { charId: 'maren', loadout: [...def.slice(0, 3), 'maren_b3'] });
      const m = await a.wait('match');
      assert.deepEqual(matchOf(m).players.find((p) => p.id === m.you).loadout, [...def.slice(0, 3), 'maren_b3']);
      await a.close();
    });

    test('leaderboard: named players only, sorted', async () => {
      const win = { mode: 'duel', charId: 'nyx', place: 1, total: 2, won: true, kills: 0, damage: 1, level: 1, seconds: 1, stats: {} };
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
      await app.store.extendSession(hashToken(g.token), new Date(Date.now() - 1000));
      assert.equal(await app.auth.authenticate(g.token, '10.9.9.9'), null);
      assert.ok((await app.store.prune()).sessions >= 1);
      assert.ok(await app.store.getProfile(g.userId), 'a guest seen today is kept for a while');
    });

    test('everything survives a restart', async () => {
      const cfg = config(kind);
      let one = await boot(cfg);
      const a = await join_(one);
      const { account: acc } = a;
      a.queue('solo', { charId: 'cinder' });
      const start = await a.wait('match');
      const m = matchOf(start);
      m.finish(start.you, { stats: { monsterKills: 30 }, kills: 3 });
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
      assert.deepEqual([user.matches, user.wins, user.kills, user.unlocked], [2, 1, 5, ['cinder_ach3']]);
      assert.equal((await post(one, '/api/auth/login', { username: acc.name, password: 'correct horse' })).status, 200);
      await one.stop();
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
        assert.equal(r.rowCount, 1);
        await Promise.all(apps.slice(1).map((x) => x.stop()));
        app = apps[0];
      });

      test('the database drops every connection (Neon scaling to zero): next queries just work', async () => {
        const a = await account(app);
        const admin = new pg.Client({ connectionString: DB_URL });
        await admin.connect();
        const kill = () => admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE pid <> pg_backend_pid() AND datname = current_database()');
        for (let i = 0; i < 5; i++) {
          const work = Promise.all(Array.from({ length: 8 }, (_, j) => app.saver.save(a.id, `kill${i}-${j}`, {
            mode: 'duel', charId: 'nyx', place: 1, total: 2, won: true, kills: 1, damage: 1, level: 1, seconds: 1, stats: {},
          })));
          await kill(); // in the middle of the transactions
          await work;
          await kill(); // and while idle
          await sleep(20);
          assert.equal((await call(app, 'GET', '/api/me', { token: a.token })).status, 200);
        }
        assert.equal((await app.store.getProfile(a.id)).wins, 40, 'nothing lost, nothing twice');
        await admin.end();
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
    for (let i = 0; i < 400; i++) a.send(input({ seq: 100 + i }));
    assert.equal(await a.closed, 1008);
    assert.ok(m.got.length < 200);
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
    assert.equal(await new Client(app).closed, 4002, 'no hello in time');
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

  test('the match limit holds players in the queue until there is room', async () => {
    const app = await boot(config('file', { maxMatches: 1 }));
    const a = await join_(app);
    a.queue('solo');
    const m = matchOf(await a.wait('match'));
    const b = await join_(app);
    b.queue('duel');
    await b.wait('queued', (q) => q.eta === -1);
    assert.equal(b.of('match').length, 0);
    a.send({ t: 'leave' }); // the only human: the match is removed
    await a.wait('result');
    await b.wait('match');
    const t = m.ticks;
    await sleep(150);
    assert.equal(m.ticks, t, 'no bots simulated for nobody');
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
      if (mode === 'duel') assert.equal((await b.wait('result')).won, true, 'the opponent gave up');
      for (const c of [again, b]) for (const m of c.msgs) assert.ok(!JSON.stringify(m).includes('null'), `null in ${m.t}`);
      await b.close();
      await until(async () => (await app.store.getProfile(a.account.id)).matches === 1);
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

  test('production without DATABASE_URL starts but warns loudly', async () => {
    const warns = [];
    const app = await boot(config('file', { production: true }), { log: { info() {}, error() {}, warn: (m) => warns.push(m) } });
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
