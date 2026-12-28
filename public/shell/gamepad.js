// Controllers. Unity only knows one that the browser recognises ("standard" mapping); any other arrives as a joystick with an
// order of its own, and nothing in the game listens to that. So every controller goes through here: a known one as it is, an
// unknown one after a short "press A, press B" that is remembered. Unity then sees a standard one in both cases.

export const STEPS = [
  { b: 0, text: 'A', note: 'the bottom one of the four buttons on the right' }, { b: 1, text: 'B', note: 'the right one of the four' },
  { b: 2, text: 'X', note: 'the left one of the four' }, { b: 3, text: 'Y', note: 'the top one of the four' },
  { b: 4, text: 'LB', note: 'the upper left shoulder button' }, { b: 5, text: 'RB', note: 'the upper right shoulder button' },
  { b: 6, text: 'LT', note: 'the lower left trigger, all the way in' }, { b: 7, text: 'RT', note: 'the lower right trigger, all the way in' },
  { b: 8, text: 'Select', note: 'the small button left of the middle' }, { b: 9, text: 'Start', note: 'the small button right of the middle' },
  { b: 12, text: 'D-pad up', note: 'the cross' }, { b: 13, text: 'D-pad down', note: 'the cross' },
  { b: 14, text: 'D-pad left', note: 'the cross' }, { b: 15, text: 'D-pad right', note: 'the cross' },
  { a: 0, text: 'Left stick to the right', note: 'push it and let go' }, { a: 1, text: 'Left stick down', note: 'push it and let go' },
  { a: 2, text: 'Right stick to the right', note: 'push it and let go' }, { a: 3, text: 'Right stick down', note: 'push it and let go' },
];

export const read = (pad) => ({ buttons: pad.buttons.map((b) => (typeof b === 'number' ? b : Math.max(b.value, b.pressed ? 1 : 0))), axes: [...pad.axes] });

// What is moved the most, compared with `rest`; null when nothing is. A source is {b} a button, {x, s, r} an axis with its
// direction and rest, or {h, v} a cross that is one axis with eight places on it (it rests outside -1 to 1).
export function moved(now, rest, wantAxis) {
  let best = null, most = 0.5;
  if (!wantAxis) now.buttons.forEach((v, i) => { const d = v - (rest.buttons[i] ?? 0); if (d > most) { most = d; best = { b: i }; } });
  if (best) return best;
  now.axes.forEach((v, i) => {
    const r = rest.axes[i] ?? 0, d = Math.abs(v - r);
    if (d <= most) return;
    most = d;
    best = Math.abs(r) > 1.05 ? { h: i, v } : { x: i, s: Math.sign(v - r), r: Math.abs(r) > 0.6 ? Math.sign(r) : 0 };
  });
  return best;
}

export const sameSource = (p, q) => !!p && !!q && p.b === q.b && p.x === q.x && p.s === q.s && p.h === q.h && (p.h === undefined || Math.abs(p.v - q.v) < 0.1);

// 0 to 1, or for a stick (`both`) -1 to 1
export function valueOf(src, raw, both) {
  if (!src) return 0;
  if (src.b !== undefined) return raw.buttons[src.b] ?? 0;
  if (src.h !== undefined) {
    const v = raw.axes[src.h] ?? 9;
    if (Math.abs(v) > 1.05) return 0;
    const steps = Math.abs(Math.round((v - src.v) * 3.5)); // eight places, 2/7 apart, in a circle
    return Math.min(steps, 8 - steps) <= 1 ? 1 : 0;        // the corners count for both sides
  }
  const v = (((raw.axes[src.x] ?? src.r) - src.r) * src.s) / (src.r ? 2 : 1);
  return Math.max(both ? -1 : 0, Math.min(1, v));
}

// A known controller needs no questions.
const AS_IS = { buttons: Object.fromEntries(Array.from({ length: 17 }, (_, b) => [b, { b }])), axes: [0, 1, 2, 3].map((x) => ({ x, s: 1, r: 0 })) };

// A controller as the browser would describe a known one. Always with our own clock: Unity throws away what is older than
// what it has seen, and some controllers say 0 or a time long ago, so that nothing they do arrives.
export function standard(pad, map) {
  const raw = map && read(pad);
  return {
    id: pad.id, index: pad.index, connected: pad.connected, mapping: 'standard', timestamp: performance.now(), vibrationActuator: null,
    axes: [0, 1, 2, 3].map((i) => (map ? valueOf(map.axes[i], raw, true) : 0)),
    buttons: Array.from({ length: 17 }, (_, i) => { const value = map ? valueOf(map.buttons[i], raw) : 0; return { value, pressed: value > 0.5, touched: value > 0 }; }),
  };
}

const KEY = 'controllers';

export class Controllers {
  constructor(win = window) {
    this.win = win;
    this.native = win.navigator.getGamepads?.bind(win.navigator);
    if (!this.native) return;
    try { this.maps = JSON.parse(win.localStorage.getItem(KEY)) || {}; } catch { this.maps = {}; }
    this.told = new Set(); // what Unity knows about
    this.refused = new Set();
    for (const name of ['gamepadconnected', 'gamepaddisconnected']) {
      win.addEventListener(name, (e) => {
        if (e.fromHere) return;
        e.stopImmediatePropagation();
        if (name === 'gamepaddisconnected') {
          this.refused.delete(e.gamepad.id);
          if (this.setup?.index === e.gamepad.index) this.close();
          if (this.told.delete(e.gamepad.index)) this.tell(name, { ...standard(e.gamepad, null), connected: false });
        } else this.look();
      });
    }
    win.navigator.getGamepads = () => this.list();
  }

  pads() { return [...(this.native?.() || [])].filter((p) => p && p.connected); }

  // The game listens now. What was connected during the download is told now.
  ready() {
    if (!this.native) return;
    this.listening = true;
    this.look();
  }

  look() {
    if (!this.listening || this.setup) return;
    for (const p of this.pads()) {
      if (this.told.has(p.index)) continue;
      if (p.mapping === 'standard' || this.maps[p.id]) {
        this.told.add(p.index);
        this.tell('gamepadconnected', this.shown(p));
      } else if (!this.refused.has(p.id)) return this.open(p);
    }
  }

  tell(name, gamepad) {
    const e = new Event(name);
    e.gamepad = gamepad;
    e.fromHere = true;
    this.win.dispatchEvent(e);
  }

  shown(p) {
    if (this.setup) return standard(p, null); // nothing happens in the game meanwhile
    return standard(p, this.maps[p.id] || AS_IS);
  }

  list() {
    const out = [null, null, null, null];
    for (const p of this.pads()) if (this.told.has(p.index)) out[p.index] = this.shown(p);
    return out;
  }

  // From the settings. Works for known controllers too, for when the browser is wrong about one.
  again() {
    const p = this.pads().sort((a, b) => b.timestamp - a.timestamp)[0];
    this.open(p || null);
  }

  open(pad) {
    if (this.setup) return;
    const doc = this.win.document;
    doc.exitPointerLock?.();
    const box = doc.createElement('div');
    box.id = 'pad';
    box.innerHTML = '<div><h2>Set up your controller</h2><p id="pad-count"></p><p id="pad-step"></p><p id="pad-note"></p>' +
      '<button id="pad-skip">Mine has no such button</button> <button id="pad-close">Not now</button> <button id="pad-plain">Use the normal layout</button></div>';
    doc.body.append(box);
    const $ = (id) => box.querySelector('#' + id);
    this.setup = { box, index: pad?.index, id: pad?.id, at: 0, map: { buttons: {}, axes: {} }, rest: null, hit: 0, used: [] };
    $('pad-close').onclick = () => { this.refused.add(this.setup.id); this.close(); };
    $('pad-skip').onclick = () => this.next(null);
    $('pad-plain').onclick = () => { delete this.maps[this.setup.id]; this.save(); this.close(); };
    $('pad-plain').hidden = pad?.mapping !== 'standard';
    $('pad-skip').hidden = !pad;
    this.show(pad ? '' : 'Connect a controller and press any button on it, then open this again.');
    if (pad) this.timer = setInterval(() => this.poll(), 16);
  }

  show(message) {
    const { box, at } = this.setup, step = STEPS[at];
    box.querySelector('#pad-count').textContent = message ? '' : `${at + 1} of ${STEPS.length}. You only do this once.`;
    box.querySelector('#pad-step').textContent = message || (step.a === undefined ? `Press ${step.text}` : step.text);
    box.querySelector('#pad-note').textContent = message ? '' : step.note;
  }

  poll() {
    const s = this.setup, pad = this.pads().find((p) => p.index === s.index);
    if (!pad) return;
    const now = read(pad), time = performance.now();
    // first everything has to be let go: the same numbers for a moment, and the last thing back where it was
    if (!s.rest) {
      const still = s.last && !moved(now, s.last) && now.axes.every((v, i) => Math.abs(v - s.last.axes[i]) < 0.08);
      const free = !now.buttons.some((v) => v > 0.5) && (!s.before || !moved(now, s.before));
      if (!still || !free) s.since = time;
      s.last = now;
      // some rest elsewhere after their first use (a trigger from 0 to -1): after two quiet seconds that counts as rest
      if (time - s.since > 120 || (still && time - (s.stuck ??= time) > 2000 && !now.buttons.some((v) => v > 0.5))) s.rest = s.before = now;
      return;
    }
    let src = moved(now, s.rest, STEPS[s.at].a !== undefined);
    if (src) {
      s.hit ||= time;
      s.seen = src;
      if (time - s.hit < 90) return; // the biggest movement counts, not the first
    } else if (s.seen) src = s.seen; // a quick tap, already over
    else return;
    if (s.used.some((u) => sameSource(u, src))) {
      s.box.querySelector('#pad-note').textContent = 'You already used that one. ' + STEPS[s.at].note;
      s.rest = s.seen = null;
      s.hit = 0;
      s.since = time;
      return;
    }
    this.next(src);
  }

  next(src) {
    const s = this.setup, step = STEPS[s.at];
    if (src) {
      s.used.push(src);
      if (step.a !== undefined) s.map.axes[step.a] = src;
      else s.map.buttons[step.b] = src;
    }
    Object.assign(s, { rest: null, last: null, seen: null, hit: 0, since: performance.now(), stuck: undefined });
    if (++s.at < STEPS.length) return this.show('');
    this.maps[s.id] = s.map;
    this.save();
    this.close();
  }

  save() { try { this.win.localStorage.setItem(KEY, JSON.stringify(this.maps)); } catch { /* private window: until the page is closed */ } }

  close() {
    clearInterval(this.timer);
    this.setup.box.remove();
    this.setup = null;
    this.win.document.getElementById('game')?.focus();
    this.look();
  }
}
