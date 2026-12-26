// Uniform grid over the map, rebuilt every tick with counting-free linked lists (no allocation).
const CELL = 16;

export class SpatialHash {
  constructor(half) {
    this.half = half;
    this.n = Math.ceil((half * 2) / CELL) + 1;
    this.heads = new Int32Array(this.n * this.n).fill(-1);
    this.next = new Int32Array(1024);
    this.items = [];
    this.used = [];
  }
  clear() {
    for (let i = 0; i < this.used.length; i++) this.heads[this.used[i]] = -1;
    this.used.length = 0;
    this.items.length = 0;
  }
  add(u) {
    const i = this.items.length;
    if (i >= this.next.length) {
      const bigger = new Int32Array(this.next.length * 2);
      bigger.set(this.next);
      this.next = bigger;
    }
    this.items.push(u);
    const k = this._k(u.z) * this.n + this._k(u.x);
    if (this.heads[k] < 0) this.used.push(k);
    this.next[i] = this.heads[k];
    this.heads[k] = i;
  }
  _k(v) {
    const k = ((v + this.half) / CELL) | 0;
    return k < 0 ? 0 : k >= this.n ? this.n - 1 : k;
  }
  // Fills `out` with units whose centre is within about r of (x, z). Slack covers movement since the rebuild.
  query(x, z, r, out) {
    out.length = 0;
    r += 1.5;
    const x0 = this._k(x - r);
    const x1 = this._k(x + r);
    const z0 = this._k(z - r);
    const z1 = this._k(z + r);
    const r2 = r * r;
    for (let j = z0; j <= z1; j++) {
      for (let i = x0; i <= x1; i++) {
        for (let q = this.heads[j * this.n + i]; q >= 0; q = this.next[q]) {
          const u = this.items[q];
          const dx = u.x - x;
          const dz = u.z - z;
          if (dx * dx + dz * dz <= r2) out.push(u);
        }
      }
    }
    return out;
  }
}
