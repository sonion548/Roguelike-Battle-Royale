// Everything the Unity client asks of the browser. The .jslib in unity/Assets/Plugins/WebGL is a thin
// adapter that forwards to the object made here, passing views of the wasm heap for bulk data.
import { WorldView } from './world.js';
import { SnapshotQueue, StringTable } from './snapshots.js';
import { Motor } from './motor.js';
import { Connection } from './connection.js';
import { buildCatalog } from './catalog.js';

const TOKEN_KEY = 'session-token';

export class Bridge {
  constructor({ wsUrl, fetchImpl, storage, WebSocketImpl, page } = {}) {
    this.fetch = fetchImpl;
    this.storage = storage;
    this.page = page || {};
    this.strings = new StringTable();
    this.snaps = new SnapshotQueue(this.strings);
    this.messages = [];
    this.view = null;
    this.matchId = '';
    this.newSocket = true;
    this.catalog = '';
    this.connection = new Connection({ url: wsUrl, onMessage: (m) => this.receive(m), WebSocketImpl });
    this.motor = new Motor((m) => this.connection.send(m));
  }

  setData(data) {
    this.catalog = JSON.stringify(buildCatalog(data));
  }

  // ---- messages

  receive(msg) {
    switch (msg.t) {
      case 'welcome':
        this.newSocket = true;
        break;
      case 'snap':
        this._snapshot(msg);
        return;
      case 'match':
        this._match(msg);
        break;
      case 'move':
        this.motor.onMove(msg);
        break;
      default:
    }
    this.messages.push(JSON.stringify(msg));
  }

  // Sent when a match starts, again when a late player takes over a bot (only the roster is new then), and
  // again after a reconnect: the server then starts its snapshot deltas from nothing, so the client has to
  // forget the entities it knows. `fresh` tells C# to do that.
  _match(msg) {
    const again = this.matchId === msg.matchId && this.view;
    msg.fresh = !again || this.newSocket;
    this.matchId = msg.matchId;
    this.newSocket = false;
    if (!msg.fresh) return;
    this.snaps.clear();
    this.motor.reset();
    if (again) this.motor.begin(this.view.world, msg.you);
    else this.motor.you = msg.you;
  }

  _snapshot(snap) {
    this.motor.onSnapshot(snap);
    const build = this.snaps.buildMessage(snap.me);
    if (build) this.messages.push(JSON.stringify(build));
    this.snaps.push(snap);
  }

  nextMessage() {
    return this.messages.length ? this.messages.shift() : '';
  }

  send(json) {
    return this.connection.send(JSON.parse(json));
  }

  // ---- account requests: the answer arrives as {t:'_http', id, status, body}

  async request(id, method, path, body) {
    const headers = { Accept: 'application/json' };
    const token = this.token();
    // Signing in replaces a guest's token. It is kept for this visit, only to add the guest's progress to the account.
    if (path === '/api/auth/login') this.guestToken = token;
    if (path === '/api/auth/merge') {
      body = JSON.stringify({ guestToken: this.guestToken || '' });
    }
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body) headers['Content-Type'] = 'application/json';
    let status = 0;
    let text = '';
    try {
      const res = await this.fetch(path, { method, headers, body: body || undefined, credentials: 'same-origin' });
      status = res.status;
      text = await res.text();
    } catch (err) {
      console.warn(`${method} ${path} failed: ${err.message}`);
    }
    this.messages.push(JSON.stringify({ t: '_http', id, status, body: text }));
  }

  token() {
    try {
      return this.storage?.getItem(TOKEN_KEY) || '';
    } catch {
      return this.volatileToken || ''; // storage blocked by the browser: keep it for this visit
    }
  }

  setToken(token) {
    this.volatileToken = token;
    try {
      if (token) this.storage?.setItem(TOKEN_KEY, token);
      else this.storage?.removeItem(TOKEN_KEY);
    } catch {
      console.warn('This browser blocks storage; you will have to sign in again next time.');
    }
  }

  copy(text) {
    navigator.clipboard?.writeText(text).catch((err) => console.warn(`Copying failed: ${err.message}`));
  }

  connect() {
    this.connection.open(this.token());
  }

  disconnect() {
    this.connection.close();
  }

  // ---- world

  loadWorld(mapId, seed) {
    this.view = new WorldView(mapId, seed);
    this.motor.begin(this.view.world, this.motor.you);
  }

  heightAt(x, z) {
    return this.view ? this.view.world.heightAt(x, z) : 0;
  }

  groundAt(x, z, y) {
    return this.view ? this.view.world.groundAt(x, z, y) : 0;
  }

  raycast(ox, oy, oz, dx, dy, dz, max, ignoreThin) {
    return this.view ? this.view.world.raycast(ox, oy, oz, dx, dy, dz, max, ignoreThin) : -1;
  }
}
