// WebSocket with automatic reconnection. Reports its state as `_net` messages.
import { PROTOCOL_VERSION } from '../../shared/protocol.js';

const PING_MS = 5000;
const MAX_DELAY = 8000;

export class Connection {
  // onMessage(msg) gets every decoded server message plus {t:'_net', state, attempt, delay, ping}.
  constructor({ url, onMessage, WebSocketImpl = globalThis.WebSocket }) {
    this.url = url;
    this.onMessage = onMessage;
    this.WebSocketImpl = WebSocketImpl;
    this.socket = null;
    this.token = '';
    this.wanted = false;
    this.attempt = 0;
    this.ping = 0;
    this.timer = 0;
    this.pinger = 0;
  }

  open(token) {
    this.close();
    this.token = token;
    this.wanted = true;
    this.attempt = 0;
    this._dial();
  }

  close() {
    this.wanted = false;
    clearTimeout(this.timer);
    clearInterval(this.pinger);
    const s = this.socket;
    this.socket = null;
    if (s) s.close();
  }

  send(msg) {
    const s = this.socket;
    if (!s || s.readyState !== 1) return false;
    s.send(JSON.stringify(msg));
    return true;
  }

  _state(state, delay = 0) {
    this.onMessage({ t: '_net', state, attempt: this.attempt, delay: delay / 1000, ping: this.ping });
  }

  _dial() {
    this._state(this.attempt ? 'retrying' : 'connecting');
    const s = new this.WebSocketImpl(this.url);
    this.socket = s;
    s.onopen = () => {
      if (s !== this.socket) return;
      this.send({ t: 'hello', v: PROTOCOL_VERSION, token: this.token });
      clearInterval(this.pinger);
      this.pinger = setInterval(() => this.send({ t: 'ping', c: Date.now() }), PING_MS);
    };
    s.onmessage = (e) => {
      if (s === this.socket) this._receive(e.data);
    };
    s.onclose = (e) => {
      if (s === this.socket) this._lost(e);
    };
    s.onerror = () => {}; // a close event always follows
  }

  _receive(data) {
    let msg;
    try {
      msg = JSON.parse(data);
    } catch {
      console.warn('Ignored a malformed server message');
      return;
    }
    if (msg.t === 'pong') {
      this.ping = Math.max(0, Date.now() - msg.c);
      this._state('ping');
      return;
    }
    if (msg.t === 'welcome') {
      this.attempt = 0;
      this._state('open');
    }
    this.onMessage(msg);
  }

  _lost(event) {
    this.socket = null;
    clearInterval(this.pinger);
    if (!this.wanted) return;
    this.attempt++;
    const delay = Math.min(MAX_DELAY, 500 * 2 ** (this.attempt - 1));
    this.lastClose = event && event.code;
    this._state('lost', delay);
    this.timer = setTimeout(() => this._dial(), delay);
  }
}
