// Small in-memory limiters. The game runs as one process, so nothing has to be shared.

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
  // Seconds until the key may try again, 0 when it is allowed now.
  blocked(key, now = Date.now()) {
    const e = this._entry(key, now);
    return e && e.n >= this.max ? Math.ceil((e.until - now) / 1000) : 0;
  }
  hit(key, now = Date.now()) {
    const e = this._entry(key, now);
    if (e) {
      e.n++;
      return;
    }
    if (this.map.size >= this.maxKeys) this._shrink(now);
    this.map.set(key, { n: 1, until: now + this.windowMs });
  }
  // Checks and counts in one step.
  take(key, now = Date.now()) {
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
  constructor(rate, burst, now = Date.now()) {
    this.rate = rate;
    this.burst = burst;
    this.tokens = burst;
    this.last = now;
  }
  take(now = Date.now()) {
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 1000) * this.rate);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }
}
