// Where password hashes are computed. Normally crypto.scrypt on its own thread. With less than one CPU core
// and a match running, slowscrypt.js in slices, so that a sign-in never holds up the match. Both give the same hash.
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { scrypt } from 'node:crypto';
import { Worker } from 'node:worker_threads';

const TICK = 50; // ms

// How many cores this container may use. Node only sees how many the machine has.
export function cpuCores(read = (f) => readFileSync(f, 'utf8')) {
  const attempt = (fn) => {
    try {
      const v = fn();
      return v > 0 ? v : Infinity;
    } catch {
      return Infinity;
    }
  };
  const v2 = attempt(() => {
    const [quota, period] = read('/sys/fs/cgroup/cpu.max').trim().split(' ').map(Number); // "max 100000" = no limit
    return quota / period;
  });
  const v1 = attempt(() => Number(read('/sys/fs/cgroup/cpu/cpu.cfs_quota_us')) / Number(read('/sys/fs/cgroup/cpu/cpu.cfs_period_us')));
  return Math.min(v2, v1, availableParallelism());
}

export class Hasher {
  // busy() -> whether a match is running
  constructor({ cores, busy = () => false, log }) {
    Object.assign(this, { cores, busy, log });
    this.worker = null;
    this.jobs = new Map(); // id -> {ok, fail}
    this.lastId = 0;
    this.ms = { direct: 0, sliced: 0 };
  }

  get slow() {
    return this.cores < 1 && this.busy();
  }

  // About how long the next hash will take (ms).
  expected() {
    return this.slow ? this.ms.sliced || this.ms.direct * 4 : this.ms.direct;
  }

  async hash(password, salt, keyLength, params) {
    const way = this.slow ? 'sliced' : 'direct';
    const t0 = performance.now();
    const key = await this[`_${way}`](password, salt, keyLength, params);
    const ms = performance.now() - t0;
    this.ms[way] += (ms - this.ms[way]) * (this.ms[way] ? 0.3 : 1);
    return key;
  }

  _direct(password, salt, keyLength, { N, r, p }) {
    return new Promise((ok, fail) => {
      scrypt(password, salt, keyLength, { N, r, p, maxmem: 256 * N * r }, (e, k) => (e ? fail(e) : ok(k)));
    });
  }

  async _sliced(password, salt, keyLength, params) {
    try {
      this.worker ||= this._start();
      const id = ++this.lastId;
      // At most four tenths of what the host allows; the match needs the rest.
      const sliceMs = Math.max(1, this.cores * TICK * 0.4);
      const key = await new Promise((ok, fail) => {
        this.jobs.set(id, { ok, fail });
        this.worker.postMessage({ id, password, salt, keyLength, params, sliceMs, pauseMs: TICK - sliceMs });
      });
      return Buffer.from(key);
    } catch (err) {
      this.log.warn('hashing in slices failed, doing it in one go', { err });
      return this._direct(password, salt, keyLength, params);
    }
  }

  _start() {
    const w = new Worker(new URL('./slowscrypt.js', import.meta.url));
    w.unref();
    const end = (err) => {
      if (this.worker === w) this.worker = null;
      for (const j of this.jobs.values()) j.fail(err);
      this.jobs.clear();
    };
    w.on('message', ({ id, key, error }) => {
      const job = this.jobs.get(id);
      this.jobs.delete(id);
      if (error) job?.fail(new Error(error));
      else job?.ok(key);
    });
    w.on('error', end);
    w.on('exit', () => end(new Error('the hashing thread ended')));
    return w;
  }

  async stop() {
    await this.worker?.terminate();
  }
}
