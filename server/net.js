// WebSocket layer for shared/protocol.js at /ws: who may connect, what they may send and how fast, and
// what happens to clients that cannot keep up.
import { STATUS_CODES } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { CLOSE, PROTOCOL_VERSION, SNAP, SNAP_STRIDE } from '../shared/protocol.js';
import { parseMessage } from './validate.js';
import { KeyedBuckets, TokenBucket } from './ratelimit.js';
import { ipKey } from './clientip.js';
import { hashToken } from './auth.js';

const MAX_HELD_EVENTS = 5000;
const MAX_EARLY = 8; // messages kept while the sign-in is running
// More messages than the limit are dropped without punishment, because a stalled uplink delivers many
// seconds of input at once. Only a client that keeps it up, or sends an absurd amount, is closed.
const FLOOD_MS = 5000;
const FLOOD_COUNT = 5000;
const INPUT_MS = 50;

class Conn {
  constructor(ws, ip, config) {
    this.ws = ws;
    this.ip = ip;
    this.config = config;
    this.user = null;
    this.state = 'new'; // new -> auth -> ready
    this.missed = 0; // heartbeats without a sign of life
    this.heardAt = performance.now();
    this.bucket = new TokenBucket(60, 400); // everything: 20 inputs a second, and 15 stalled seconds of them
    this.inputs = new TokenBucket(40, 20); // inputs beyond this are merged into the newest one
    this.input = null; // the newest input that is waiting for its turn
    this.inputTimer = null;
    this.strikes = new TokenBucket(0.1, 20); // malformed messages: 20 at once, then one every 10 s
    this.flood = { since: 0, last: -Infinity, count: 0 };
    this.early = [];
    this.revoked = []; // sessions that ended while this connection was signing in
    this.menu = new TokenBucket(2, 12); // queue and party requests
    this.held = null; // what skipped snapshots contained
  }

  // Returns false when the connection is already gone.
  send(msg) {
    const { ws, config } = this;
    if (ws.readyState !== WebSocket.OPEN) return false;
    if (msg.t === 'snap') {
      if (ws.bufferedAmount > config.snapBufferLimit) {
        this._hold(msg);
        if (ws.bufferedAmount > config.hardBufferLimit || this.held.ev.length > MAX_HELD_EVENTS) this.close(CLOSE.TOO_SLOW, 'connection too slow');
        return true;
      }
      if (this.held) msg = this._release(msg);
    } else if (ws.bufferedAmount > config.hardBufferLimit) {
      this.close(CLOSE.TOO_SLOW, 'connection too slow');
      return false;
    }
    ws.send(JSON.stringify(msg));
    return true;
  }

  // A skipped snapshot is folded into the next one that is sent: all events, all removals, and the last
  // state of entities the newer snapshot does not mention. The message object is never modified,
  // because the match may share parts of it between players.
  _hold(snap) {
    const held = (this.held ||= { ev: [], gone: new Set(), ents: new Map() });
    for (const e of snap.ev || []) held.ev.push(e);
    const { ents = [] } = snap;
    for (let i = 0; i < ents.length; i += SNAP_STRIDE) {
      const id = ents[i + SNAP.ID];
      held.ents.set(id, ents.slice(i, i + SNAP_STRIDE));
      held.gone.delete(id);
    }
    for (const id of snap.gone || []) {
      held.ents.delete(id);
      held.gone.add(id);
    }
  }

  _release(snap) {
    this._hold(snap);
    const { ev, gone, ents } = this.held;
    this.held = null;
    return { ...snap, ev, gone: [...gone], ents: [...ents.values()].flat() };
  }

  close(code, reason) {
    if (this.ws.readyState >= WebSocket.CLOSING) return;
    this.ws.close(code, reason);
    // A peer that never answers the closing handshake must not keep its slot.
    setTimeout(() => this.ws.terminate(), 3000).unref();
  }
}

export class Net {
  constructor({ server, auth, config, log, clientIp }) {
    Object.assign(this, { auth, config, log, clientIp });
    this.conns = new Set();
    this.byUser = new Map(); // userId -> Conn
    this.perIp = new Map();
    this.connectIp = new KeyedBuckets(...config.connectIp);
    this.connectUser = new KeyedBuckets(...config.connectUser);
    this.known = new Map(); // token hash -> {user, timer}: players who may come back without the database
    this.stopping = false;
    this.host = null; // set by attach()
    this.matchmaker = null;
    this.wss = new WebSocketServer({
      noServer: true,
      maxPayload: config.maxPayload, // larger messages close the connection with 1009
      perMessageDeflate: config.wsCompression && {
        // Snapshots are JSON and shrink to about a third. Level 1 without shared state keeps it cheap.
        threshold: 1024,
        concurrencyLimit: 4,
        serverNoContextTakeover: true,
        clientNoContextTakeover: true,
        zlibDeflateOptions: { level: 1, memLevel: 7 },
      },
    });
    server.on('upgrade', (req, socket, head) => this._upgrade(req, socket, head));
    this.heartbeat = setInterval(() => this._beat(), config.heartbeatMs);
    this.heartbeat.unref();
  }

  attach(host, matchmaker) {
    this.host = host;
    this.matchmaker = matchmaker;
  }

  // Returns whether there was a connection to put the message on.
  sendToUser(userId, msg) {
    const c = this.byUser.get(userId);
    if (!c) return false;
    try {
      return c.send(msg);
    } catch (err) {
      this.log.error('send failed', { t: msg?.t, err });
      return false;
    }
  }

  isOnline(userId) {
    return this.byUser.has(userId);
  }

  addressOf(userId) {
    const c = this.byUser.get(userId);
    return c ? ipKey(c.ip) : '';
  }

  // Browsers always send Origin and scripts cannot change it, so this keeps other sites from using our
  // visitors' browsers. Programs without an Origin header gain nothing by it: they still need a token.
  _originOk(req) {
    const { origin, host } = req.headers;
    if (!origin) return true;
    if (this.config.allowedOrigins.includes(origin)) return true;
    try {
      return !!host && new URL(origin).host === host.toLowerCase();
    } catch {
      return false;
    }
  }

  _upgrade(req, socket, head) {
    const refuse = (status) => {
      socket.on('error', () => {});
      socket.end(`HTTP/1.1 ${status} ${STATUS_CODES[status]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    };
    let path;
    try {
      path = new URL(req.url, 'http://x').pathname;
    } catch {
      return refuse(400);
    }
    if (path !== '/ws') return refuse(404);
    if (this.stopping) return refuse(503);
    if (!this._originOk(req)) {
      if (!this.originWarned) {
        this.originWarned = true;
        this.log.warn('refused a WebSocket from another site. If that is your own address, add it to ALLOWED_ORIGINS', { origin: req.headers.origin, host: req.headers.host });
      }
      return refuse(403);
    }
    const ip = this.clientIp(req);
    const key = ipKey(ip);
    if (this.conns.size >= this.config.maxConnections) return refuse(503);
    if (key && (this.perIp.get(key) || 0) >= this.config.maxConnectionsPerIp) return refuse(429);
    if (key && !this.connectIp.take(key)) return refuse(429);
    return this.wss.handleUpgrade(req, socket, head, (ws) => this._open(ws, ip, key));
  }

  _open(ws, ip, key) {
    const conn = new Conn(ws, ip, this.config);
    this.conns.add(conn);
    this.perIp.set(key, (this.perIp.get(key) || 0) + 1);
    const helloTimer = setTimeout(() => {
      if (conn.state !== 'ready') conn.close(CLOSE.TRY_LATER, 'no hello');
    }, this.config.helloTimeoutMs);
    const heard = () => {
      conn.missed = 0;
      conn.heardAt = performance.now();
    };
    ws.on('pong', heard);
    ws.on('error', () => {}); // 'close' always follows
    ws.on('close', () => {
      clearTimeout(helloTimer);
      clearTimeout(conn.inputTimer);
      this.conns.delete(conn);
      const n = this.perIp.get(key) - 1;
      if (n > 0) this.perIp.set(key, n);
      else this.perIp.delete(key);
      this._gone(conn);
    });
    ws.on('message', (data, isBinary) => {
      heard();
      try {
        this._message(conn, data, isBinary);
      } catch (err) {
        this.log.error('message handling failed', { err });
      }
    });
  }

  _gone(conn) {
    const id = conn.user?.userId;
    if (!id || this.byUser.get(id) !== conn) return; // a newer connection took over
    this.byUser.delete(id);
    if (this.host.isPlaying(id)) this._remember(conn.user);
    this.matchmaker.disconnected(id);
    this.host.disconnect(id, conn.heardAt);
  }

  // A player who drops out of a running match has 30 seconds to return. That must not depend on the
  // database answering, so the session they were using stays valid here for that long.
  _remember(user) {
    this._forget((u) => u.userId === user.userId);
    const timer = setTimeout(() => this.known.delete(user.tokenHash), this.config.reconnectMs);
    timer.unref();
    this.known.set(user.tokenHash, { user, timer });
  }

  _forget(match) {
    for (const [hash, k] of this.known) {
      if (!match(k.user)) continue;
      clearTimeout(k.timer);
      this.known.delete(hash);
    }
  }

  // A session that is certainly valid: its player just dropped out of a match, or still seems to be in one
  // on a connection that has silently died.
  _knownUser(hash) {
    const k = this.known.get(hash);
    if (k) return { ...k.user };
    for (const c of this.byUser.values()) {
      if (c.user.tokenHash === hash && c.ws.readyState === WebSocket.OPEN && this.host.isPlaying(c.user.userId)) return { ...c.user };
    }
    return null;
  }

  _strike(conn, code, msg) {
    if (!conn.strikes.take()) conn.close(CLOSE.ABUSE, 'too many bad messages');
    else conn.send({ t: 'error', code, msg });
  }

  _excess(conn) {
    const now = performance.now();
    const f = conn.flood;
    if (now - f.last > 1000) Object.assign(f, { since: now, count: 0 });
    f.last = now;
    f.count++;
    if (now - f.since > FLOOD_MS || f.count > FLOOD_COUNT) conn.close(CLOSE.ABUSE, 'too many messages');
  }

  // Inputs describe the present, so of several that arrive together only the newest matters.
  _input(conn, m) {
    if (!conn.input && conn.inputs.take()) {
      this.host.handle(conn.user.userId, m);
      return;
    }
    if (conn.input) m.btn |= conn.input.btn; // a tap in the message that this one replaces still counts
    conn.input = m;
    conn.inputTimer ||= setTimeout(() => this._flushInput(conn), INPUT_MS);
  }

  _flushInput(conn) {
    clearTimeout(conn.inputTimer);
    conn.inputTimer = null;
    const m = conn.input;
    conn.input = null;
    if (m && this.byUser.get(conn.user.userId) === conn) this.host.handle(conn.user.userId, m);
  }

  _message(conn, data, isBinary) {
    if (conn.ws.readyState !== WebSocket.OPEN) return;
    if (!conn.bucket.take()) {
      this._excess(conn);
      return;
    }
    const m = parseMessage(data, isBinary);
    if (!m) {
      this._strike(conn, 'bad_message', 'That message was not understood.');
      return;
    }
    if (m.t === 'ping') {
      conn.send({ t: 'pong', c: m.c, s: Date.now() });
      return;
    }
    if (m.t === 'hello') {
      if (conn.state === 'new') this._hello(conn, m);
      else this._strike(conn, 'bad_message', 'Already signed in.');
      return;
    }
    if (conn.state === 'auth') {
      // Sent right behind hello: handled in order once the sign-in is done. Old inputs are worthless.
      if (m.t === 'input') return;
      if (conn.early.length < MAX_EARLY) conn.early.push(m);
      else this._strike(conn, 'auth', 'Wait for welcome.');
      return;
    }
    if (conn.state !== 'ready') {
      this._strike(conn, 'auth', 'Send hello first.');
      return;
    }
    this._command(conn, m);
  }

  _command(conn, m) {
    const { user } = conn;
    if (m.t === 'input') {
      this._input(conn, m);
      return;
    }
    if (m.t === 'queue' || m.t === 'unqueue' || m.t === 'party') {
      if (!conn.menu.take()) {
        conn.send({ t: 'error', code: 'rate_limited', msg: 'Slow down a little.' });
        return;
      }
      if (m.t === 'queue') {
        this.matchmaker.queue(user, m).catch((err) => this.log.error('queue failed', { err }));
      } else if (m.t === 'unqueue') this.matchmaker.unqueue(user.userId);
      else this.matchmaker.party(user, m);
      return;
    }
    this._flushInput(conn); // keeps the order: a moveAck must not overtake the position sent before it
    if (m.t === 'leave') this.host.leave(user.userId);
    else this.host.handle(user.userId, m); // moveAck, pick, spectate
  }

  async _hello(conn, m) {
    conn.state = 'auth';
    const refuse = (code, msg, closeCode) => {
      conn.send({ t: 'error', code, msg });
      conn.close(closeCode, code);
    };
    if (m.v !== PROTOCOL_VERSION) {
      refuse('version', 'The game was updated. Reload the page.', CLOSE.VERSION);
      return;
    }
    const tooOften = () => refuse('rate_limited', 'You are reconnecting too often. Wait a few seconds.', CLOSE.TRY_LATER);
    const hash = hashToken(m.token);
    if (!this.connectUser.take(hash)) { // before the database is asked
      tooOften();
      return;
    }
    let user = this._knownUser(hash);
    if (!user) {
      try {
        user = await this.auth.authenticate(m.token, conn.ip);
      } catch (err) {
        if (!err.status) this.log.error('hello failed', { err });
        // Our problem, not the player's: a code after which the client tries again.
        refuse(err.code === 'rate_limited' ? 'rate_limited' : 'server_error', 'Sign-in failed, trying again.', CLOSE.TRY_LATER);
        return;
      }
      for (const ended of conn.revoked) if (user) user = ended(user); // it ended while the database was working
      // One account can have several sessions.
      if (user && !this.connectUser.take(user.userId)) {
        tooOften();
        return;
      }
    }
    if (conn.ws.readyState !== WebSocket.OPEN || this.stopping) return;
    if (!user) {
      refuse('auth', 'Your session has expired. Sign in again.', CLOSE.AUTH);
      return;
    }
    conn.user = user;
    conn.state = 'ready';
    this._forget((u) => u.userId === user.userId);
    const old = this.byUser.get(user.userId);
    this.byUser.set(user.userId, conn);
    if (old) {
      old.send({ t: 'error', code: 'replaced', msg: 'You signed in somewhere else.' });
      old.close(CLOSE.REPLACED, 'replaced');
    }
    conn.send({ t: 'welcome', v: PROTOCOL_VERSION, userId: user.userId, name: user.name });
    this.matchmaker.connected(user);
    if (!this.host.resume(user.userId)) this.matchmaker.tellState(user.userId);
    this.host.missedResults(user.userId).catch((err) => this.log.warn('could not look for missed results', { reason: err.message }));
    for (const early of conn.early.splice(0)) if (conn.ws.readyState === WebSocket.OPEN) this._command(conn, early);
  }

  // `change(user)` returns the user as they are from now on, or null when their session has ended. It is
  // applied to every connection, also to those that are still signing in with what the database said before.
  _update(change, msg) {
    for (const [hash, k] of this.known) {
      const user = change(k.user);
      if (user === k.user) continue;
      clearTimeout(k.timer);
      this.known.delete(hash);
      if (user) this._remember(user);
    }
    for (const c of this.conns) {
      if (c.state === 'auth') c.revoked.push(change);
      if (!c.user) continue;
      const user = change(c.user);
      if (user) {
        c.user = user;
        continue;
      }
      c.send({ t: 'error', code: 'auth', msg });
      c.close(CLOSE.AUTH, 'signed out');
    }
  }

  // Signed out: closes the sockets that used the ended sessions.
  endSessions(match, msg = 'You signed out.') {
    this._update((user) => (match(user) ? null : user), msg);
  }

  // A new password ended all sessions of the account and started one. The connection of whoever changed it
  // carries on with the new session, so that it costs them neither their match nor their place in the queue.
  replaceSessions(userId, oldHash, newHash, msg) {
    this._update((user) => {
      if (user.userId !== userId || user.tokenHash === newHash) return user;
      return user.tokenHash === oldHash ? { ...user, tokenHash: newHash, isGuest: false } : null;
    }, msg);
  }

  rename(userId, name) {
    const c = this.byUser.get(userId);
    if (c) c.user.name = name;
    for (const k of this.known.values()) if (k.user.userId === userId) k.user.name = name;
    this.matchmaker.renamed(userId, name);
  }

  _beat() {
    for (const c of this.conns) {
      if (++c.missed > this.config.heartbeatMisses) c.ws.terminate();
      else c.ws.ping();
    }
  }

  stop() {
    this.stopping = true;
    clearInterval(this.heartbeat);
    this._forget(() => true);
  }

  async closeAll() {
    for (const c of this.conns) c.close(CLOSE.RESTARTING, 'server restarting');
    const until = Date.now() + 1000;
    while (this.conns.size && Date.now() < until) await new Promise((r) => setTimeout(r, 20));
    for (const c of this.conns) c.ws.terminate();
    this.wss.close();
  }
}
