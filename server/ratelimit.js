// Small in-memory limiters. The game runs as one process, so nothing has to be shared.
// They use a monotonic clock: the wall clock can jump when the machine corrects its time.
const clock = () => performance.now();

// At most `max` hits per `windowMs` for each key.
export class WindowLimiter {
  constructor(max, windowMs, maxKeys = 50000) {
    this.max = max;
    this.windowMs = windowMs;
    this.maxKeys = maxKeys;
    this.map = new Map();
  }
  _entry(key, now) {
    let e = this.map.get(key);
    if (e && e.until <= now) {
      this.map.delete(key);
      e = undefined;
    }
    return e;
  }
  // Seconds until the key may try again, 0 when it is allowed now. '' stands for everybody whose address is
  // unknown, together: that only stops a flood, it is not a limit anyone reaches by playing.
  blocked(key, now = clock()) {
    const e = this._entry(key, now);
    return e && e.n >= (key === '' ? this.max * 20 : this.max) ? Math.ceil((e.until - now) / 1000) : 0;
  }
  hit(key, now = clock()) {
    const e = this._entry(key, now);
    if (e) {
      e.n++;
      return;
    }
    if (this.map.size >= this.maxKeys) this._shrink(now);
    this.map.set(key, { n: 1, until: now + this.windowMs });
  }
  // Checks and counts in one step.
  take(key, now = clock()) {
    const wait = this.blocked(key, now);
    if (!wait) this.hit(key, now);
    return wait;
  }
  undo(key) {
    const e = this.map.get(key);
    if (e && e.n > 0) e.n--;
  }
  _shrink(now) {
    for (const [k, e] of this.map) if (e.until <= now) this.map.delete(k);
    // Still full: forget the oldest entries rather than growing without bound.
    for (const k of this.map.keys()) {
      if (this.map.size < this.maxKeys * 0.9) break;
      this.map.delete(k);
    }
  }
}

export class TokenBucket {
  constructor(rate, burst, now = clock()) {
    this.rate = rate; // tokens per second
    this.burst = burst;
    this.tokens = burst;
    this.last = now;
  }
  take(now = clock()) {
    // Time never takes tokens away, whatever clock the caller uses.
    this.tokens = Math.min(this.burst, this.tokens + (Math.max(0, now - this.last) / 1000) * this.rate);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }
}

// One bucket for each key. A bucket that is full again carries no information, so it can be forgotten.
export class KeyedBuckets {
  constructor(rate, burst, maxKeys = 20000) {
    Object.assign(this, { rate, burst, maxKeys });
    this.map = new Map();
  }
  take(key, now = clock()) {
    let b = this.map.get(key);
    if (!b) {
      if (this.map.size >= this.maxKeys) this._shrink(now);
      this.map.set(key, (b = new TokenBucket(this.rate, this.burst, now)));
    }
    return b.take(now);
  }
  _shrink(now) {
    const full = (this.burst / this.rate) * 1000;
    for (const [k, b] of this.map) if (now - b.last >= full) this.map.delete(k);
    for (const k of this.map.keys()) {
      if (this.map.size < this.maxKeys * 0.9) break;
      this.map.delete(k);
    }
  }
}

// Slows guessing down instead of locking anybody out: after `free` failures every further attempt has to
// wait twice as long as the one before, up to `maxMs`. Forgotten after `forgetMs` without a failure.
export class Backoff {
  constructor(free, { maxMs = 60000, forgetMs = 15 * 60000, maxKeys = 50000 } = {}) {
    Object.assign(this, { free, maxMs, forgetMs, maxKeys });
    this.map = new Map();
  }
  _entry(key, now) {
    const e = this.map.get(key);
    if (e && now - e.last >= this.forgetMs) {
      this.map.delete(key);
      return undefined;
    }
    return e;
  }
  count(key, now = clock()) {
    return this._entry(key, now)?.n || 0;
  }
  // Seconds until the next attempt is allowed, 0 = now. `free` can be lowered for a suspicious caller.
  wait(key, free = this.free, now = clock()) {
    const e = this._entry(key, now);
    if (!e || e.n < free) return 0;
    const until = e.last + Math.min(this.maxMs, 1000 * 2 ** Math.min(20, e.n - free + 1));
    return Math.max(0, Math.ceil((until - now) / 1000));
  }
  fail(key, now = clock()) {
    const e = this._entry(key, now);
    if (this.map.size >= this.maxKeys && !e) this.map.delete(this.map.keys().next().value);
    this.map.delete(key); // to the end: the map is ordered by the last failure
    this.map.set(key, { n: (e?.n || 0) + 1, last: now });
  }
  undo(key) {
    const e = this.map.get(key);
    if (e && --e.n <= 0) this.map.delete(key);
  }
  clear(key) {
    this.map.delete(key);
  }
}
