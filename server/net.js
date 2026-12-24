// WebSocket layer for shared/protocol.js at /ws: who may connect, what they may send and how fast, and
// what happens to clients that cannot keep up.
import { STATUS_CODES } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { PROTOCOL_VERSION, SNAP, SNAP_STRIDE } from '../shared/protocol.js';
import { parseMessage } from './validate.js';
import { TokenBucket } from './ratelimit.js';
import { ipKey } from './clientip.js';

// Close codes the client can react to.
export const CLOSE = { REPLACED: 4001, AUTH: 4002, VERSION: 4003, SLOW: 4004, POLICY: 1008, GOING_AWAY: 1001 };

const MAX_STRIKES = 20; // malformed or excess messages before the connection is closed
const MAX_HELD_EVENTS = 5000;

class Conn {
  constructor(ws, ip, config) {
    this.ws = ws;
    this.ip = ip;
    this.config = config;
    this.user = null;
    this.state = 'new'; // new -> auth -> ready
    this.alive = true;
    this.strikes = 0;
    this.bucket = new TokenBucket(60, 120); // 20 inputs a second plus room for bursts after a stall
    this.menu = new TokenBucket(2, 12); // queue and party requests
    this.held = null; // what skipped snapshots contained
  }

  send(msg) {
    const { ws, config } = this;
    if (ws.readyState !== WebSocket.OPEN) return;
    if (msg.t === 'snap') {
      if (ws.bufferedAmount > config.snapBufferLimit) {
        this._hold(msg);
        if (ws.bufferedAmount > config.hardBufferLimit || this.held.ev.length > MAX_HELD_EVENTS) this.close(CLOSE.SLOW, 'connection too slow');
        return;
      }
      if (this.held) msg = this._release(msg);
    } else if (ws.bufferedAmount > config.hardBufferLimit) {
      this.close(CLOSE.SLOW, 'connection too slow');
      return;
    }
    ws.send(JSON.stringify(msg));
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

  sendToUser(userId, msg) {
    const c = this.byUser.get(userId);
    if (!c) return;
    try {
      c.send(msg);
    } catch (err) {
      this.log.error('send failed', { t: msg?.t, err });
    }
  }

  isOnline(userId) {
    return this.byUser.has(userId);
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
    if (!this._originOk(req)) return refuse(403);
    const ip = this.clientIp(req);
    const key = ipKey(ip);
    if (this.conns.size >= this.config.maxConnections) return refuse(503);
    if ((this.perIp.get(key) || 0) >= this.config.maxConnectionsPerIp) return refuse(429);
    return this.wss.handleUpgrade(req, socket, head, (ws) => this._open(ws, ip, key));
  }

  _open(ws, ip, key) {
    const conn = new Conn(ws, ip, this.config);
    this.conns.add(conn);
    this.perIp.set(key, (this.perIp.get(key) || 0) + 1);
    const helloTimer = setTimeout(() => {
      if (conn.state !== 'ready') conn.close(CLOSE.AUTH, 'no hello');
    }, this.config.helloTimeoutMs);
    ws.on('pong', () => {
      conn.alive = true;
    });
    ws.on('error', () => {}); // 'close' always follows
    ws.on('close', () => {
      clearTimeout(helloTimer);
      this.conns.delete(conn);
      const n = this.perIp.get(key) - 1;
      if (n > 0) this.perIp.set(key, n);
      else this.perIp.delete(key);
      this._gone(conn);
    });
    ws.on('message', (data, isBinary) => {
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
    this.matchmaker.disconnected(id);
    this.host.disconnect(id);
  }

  _strike(conn, code, msg) {
    conn.strikes++;
    if (conn.strikes > MAX_STRIKES) conn.close(CLOSE.POLICY, 'too many bad messages');
    else if (code) conn.send({ t: 'error', code, msg });
  }

  _message(conn, data, isBinary) {
    if (conn.ws.readyState !== WebSocket.OPEN) return;
    if (!conn.bucket.take()) {
      this._strike(conn, conn.strikes === 0 ? 'rate_limited' : '', 'Too many messages.');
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
    if (conn.state !== 'ready') {
      this._strike(conn, 'auth', 'Send hello first and wait for welcome.');
      return;
    }
    const { user } = conn;
    if (m.t === 'queue' || m.t === 'unqueue' || m.t === 'party') {
      if (!conn.menu.take()) {
        conn.send({ t: 'error', code: 'rate_limited', msg: 'Slow down a little.' });
        return;
      }
      if (m.t === 'queue') {
        this.matchmaker.queue(user, m).catch((err) => this.log.error('queue failed', { err }));
      } else if (m.t === 'unqueue') this.matchmaker.unqueue(user.userId);
      else this.matchmaker.party(user, m);
    } else if (m.t === 'leave') this.host.leave(user.userId);
    else this.host.handle(user.userId, m); // input, moveAck, pick, spectate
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
    let user;
    try {
      user = await this.auth.authenticate(m.token, conn.ip);
    } catch (err) {
      if (!err.status) this.log.error('hello failed', { err });
      refuse(err.code === 'rate_limited' ? 'rate_limited' : 'server_error', 'Sign-in failed, try again in a moment.', CLOSE.AUTH);
      return;
    }
    if (conn.ws.readyState !== WebSocket.OPEN || this.stopping) return;
    if (!user) {
      refuse('auth', 'Your session has expired. Sign in again.', CLOSE.AUTH);
      return;
    }
    conn.user = user;
    conn.state = 'ready';
    const old = this.byUser.get(user.userId);
    this.byUser.set(user.userId, conn);
    if (old) {
      old.send({ t: 'error', code: 'replaced', msg: 'You signed in somewhere else.' });
      old.close(CLOSE.REPLACED, 'replaced');
    }
    conn.send({ t: 'welcome', v: PROTOCOL_VERSION, userId: user.userId, name: user.name });
    this.matchmaker.connected(user);
    this.host.resume(user.userId);
  }

  // Signed out, or the password was changed: close the sockets that used the ended sessions.
  endSessions(match) {
    for (const c of this.conns) {
      if (!c.user || !match(c.user)) continue;
      c.send({ t: 'error', code: 'auth', msg: 'You signed out.' });
      c.close(CLOSE.AUTH, 'signed out');
    }
  }

  rename(userId, name) {
    const c = this.byUser.get(userId);
    if (c) c.user.name = name;
  }

  _beat() {
    for (const c of this.conns) {
      if (!c.alive) c.ws.terminate();
      else {
        c.alive = false;
        c.ws.ping();
      }
    }
  }

  stop() {
    this.stopping = true;
    clearInterval(this.heartbeat);
  }

  async closeAll() {
    for (const c of this.conns) c.close(CLOSE.GOING_AWAY, 'server restarting');
    const until = Date.now() + 1000;
    while (this.conns.size && Date.now() < until) await new Promise((r) => setTimeout(r, 20));
    for (const c of this.conns) c.ws.terminate();
    this.wss.close();
  }
}
