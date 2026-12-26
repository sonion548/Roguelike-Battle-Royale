// WebSocket with automatic reconnection. Reports its state as `_net` messages.
import { CLOSE, CLOSE_FINAL, PROTOCOL_VERSION } from '../../shared/protocol.js';

const PING_MS = 5000;
const MAX_DELAY = 8000;
// Closes after which only the player may dial again (Bridge.connect), and the `_net` state the UI gets.
// Two tabs with one account would otherwise kick each other forever.
const REASONS = { [CLOSE.REPLACED]: 'replaced', [CLOSE.AUTH]: 'auth', [CLOSE.VERSION]: 'version', [CLOSE.ABUSE]: 'kicked' };
// Closes that say why, or that ask for more patience.
const RETRY = {
  [CLOSE.RESTARTING]: { reason: 'restarting', wait: 2000 },
  [CLOSE.TOO_SLOW]: { reason: 'slow', wait: 1000 },
  [CLOSE.TRY_LATER]: { reason: 'busy', wait: 5000 },
};
const isFinal = (code) => CLOSE_FINAL.includes(code) || code === CLOSE.ABUSE;

export class Connection {
  // onMessage(msg) gets every decoded server message plus {t:'_net', state, reason, attempt, delay, ping}.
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

  _state(state, delay = 0, reason = '') {
    this.onMessage({ t: '_net', state, reason, attempt: this.attempt, delay: delay / 1000, ping: this.ping });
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
    const code = event ? event.code : 0;
    if (isFinal(code)) {
      this.wanted = false;
      this._state(REASONS[code] || 'kicked');
      return;
    }
    this.attempt++;
    const why = RETRY[code] || { reason: '', wait: 0 };
    const delay = Math.max(why.wait, Math.min(MAX_DELAY, 500 * 2 ** (this.attempt - 1)));
    this._state('lost', delay, why.reason);
    this.timer = setTimeout(() => this._dial(), delay);
  }
}
