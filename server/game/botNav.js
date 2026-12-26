// How computer players get somewhere: walk straight, slip around trees and rocks, hop over low things, and only
// when a wall or a cluster is in the way search a small grid around them (A*, 56 x 56 m, shared scratch memory).
// There is no whole-map navmesh on purpose: the island is open ground, and building one costs about a second here
// and ten times that on a small server, for every match.
const N = 56; // grid cells per side, 1 m each
const R = 0.62; // body radius plus a little air
const CELLS = N * N;
const blocked = new Uint8Array(CELLS);
const height = new Float32Array(CELLS);
const g = new Float32Array(CELLS);
const from = new Int16Array(CELLS);
const state = new Uint32Array(CELLS); // search number * 2, +1 when closed
const heap = new Int16Array(CELLS * 5);
const heapF = new Float32Array(CELLS * 5);
let heapN = 0;
let search = 0;
const trace = new Int16Array(CELLS);
const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DZ = [0, 0, 1, -1, 1, -1, 1, -1];

const MAX_POINTS = 24;
const SEARCHES_PER_TICK = 3;
let budgetMatch = null;
let budgetTick = -1;
let budget = 0;
export const navStats = { searches: 0, probes: 0 };

// First collider a body walking from (x, z) along (dx, dz) would touch within len. hitT = distance to it.
let hitT = 0;
function firstBlock(w, x, y, z, dx, dz, len, skip = null) {
  const gc = w.gcell;
  const ex = x + dx * len;
  const ez = z + dz * len;
  const pad = R + 0.2;
  const x0 = Math.max(0, ((Math.min(x, ex) - pad + w.half) / gc) | 0);
  const x1 = Math.min(w.gn - 1, ((Math.max(x, ex) + pad + w.half) / gc) | 0);
  const z0 = Math.max(0, ((Math.min(z, ez) - pad + w.half) / gc) | 0);
  const z1 = Math.min(w.gn - 1, ((Math.max(z, ez) + pad + w.half) / gc) | 0);
  let best = null;
  let bt = len;
  for (let j = z0; j <= z1; j++) {
    for (let i = x0; i <= x1; i++) {
      const cell = w.grid[j * w.gn + i];
      if (!cell) continue;
      for (let k = 0; k < cell.length; k++) {
        const c = w.colliders[cell[k]];
        if (c === skip || y >= c.top - 0.55 || y + 1.8 <= c.base) continue;
        const cx = c.x - x;
        const cz = c.z - z;
        let t;
        if (c.circle) {
          const rr = c.r + R;
          t = cx * dx + cz * dz;
          if (t <= 0) continue;
          const off = cx * dz - cz * dx;
          if (off * off >= rr * rr) continue;
          t = Math.max(0, t - Math.sqrt(rr * rr - off * off));
        } else {
          const hx = c.hx + R;
          const hz = c.hz + R;
          let a = -1e9;
          let b = 1e9;
          if (Math.abs(dx) > 1e-6) {
            const t1 = (cx - hx) / dx;
            const t2 = (cx + hx) / dx;
            a = Math.max(a, Math.min(t1, t2));
            b = Math.min(b, Math.max(t1, t2));
          } else if (Math.abs(cx) > hx) continue;
          if (Math.abs(dz) > 1e-6) {
            const t1 = (cz - hz) / dz;
            const t2 = (cz + hz) / dz;
            a = Math.max(a, Math.min(t1, t2));
            b = Math.min(b, Math.max(t1, t2));
          } else if (Math.abs(cz) > hz) continue;
          if (a > b || b <= 0.05) continue;
          if (a < 0 && b < Math.max(hx, hz)) continue; // already touching it and on the way out
          t = Math.max(0, a);
        }
        if (t < bt) {
          bt = t;
          best = c;
        }
      }
    }
  }
  hitT = bt;
  return best;
}

function push(node, f) {
  let i = heapN++;
  while (i > 0) {
    const up = (i - 1) >> 1;
    if (heapF[up] <= f) break;
    heap[i] = heap[up];
    heapF[i] = heapF[up];
    i = up;
  }
  heap[i] = node;
  heapF[i] = f;
}
function popMin() {
  const top = heap[0];
  const node = heap[--heapN];
  const f = heapF[heapN];
  let i = 0;
  for (;;) {
    let c = i * 2 + 1;
    if (c >= heapN) break;
    if (c + 1 < heapN && heapF[c + 1] < heapF[c]) c++;
    if (heapF[c] >= f) break;
    heap[i] = heap[c];
    heapF[i] = heapF[c];
    i = c;
  }
  heap[i] = node;
  heapF[i] = f;
  return top;
}

const cellClear = (a, b) => {
  // straight walk between two cells of the current grid?
  const ax = a % N;
  const az = (a / N) | 0;
  const dx = (b % N) - ax;
  const dz = ((b / N) | 0) - az;
  const steps = Math.max(Math.abs(dx), Math.abs(dz)) * 2;
  let last = height[a];
  for (let s = 1; s <= steps; s++) {
    const k = Math.round(az + (dz * s) / steps) * N + Math.round(ax + (dx * s) / steps);
    if (blocked[k]) return false;
    if (height[k] > 1e8) continue; // never looked at: open ground next to the route
    if (height[k] - last > 1.1) return false;
    last = height[k];
  }
  return true;
};

export class Nav {
  constructor() {
    this.path = new Float32Array(MAX_POINTS * 2);
    this.n = 0; // points in path
    this.i = 0;
    this.px = 0; // where the path was meant to lead
    this.pz = 0;
    this.probeT = 0;
    this.side = 1;
    this.sideOf = null; // collider we are slipping around
    this.offX = 0;
    this.offZ = 0;
    this.off = false;
    this.hop = false;
    this.wantPath = false;
    this.checkT = 0;
    this.cx = 0;
    this.cz = 0;
    this.stuck = 0; // failed progress checks in a row
    this.sideT = 0;
    this.sx = 0;
    this.sz = 0;
    this.mx = 0; // result of steer()
    this.mz = 0;
    this.jump = false;
  }
  reset() {
    this.n = 0;
    this.off = false;
    this.wantPath = false;
    this.stuck = 0;
    this.checkT = 0.8;
    this.sideT = 0;
    this.probeT = 0;
  }

  // Writes the direction to walk in to mx/mz (and jump). `near`: how close to the goal counts as there.
  steer(m, p, gx, gz, dt, rng, near = 1) {
    this.jump = false;
    const gdx = gx - p.x;
    const gdz = gz - p.z;
    const gd = Math.sqrt(gdx * gdx + gdz * gdz);
    if (gd <= near) {
      this.mx = this.mz = 0;
      this.stuck = 0;
      return true;
    }
    if (this.n && (gx - this.px) ** 2 + (gz - this.pz) ** 2 > 36) this.n = 0;

    // progress check
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 0.7;
      const moved = Math.hypot(p.x - this.cx, p.z - this.cz);
      this.cx = p.x;
      this.cz = p.z;
      if (moved < 0.9 && p.dashT <= 0) {
        this.stuck++;
        this.n = 0;
        this.off = false;
        if (this.stuck % 2 === 1) this.wantPath = true;
        if (this.stuck >= 2) {
          const a = rng.next() * 6.283;
          this.sx = Math.sin(a);
          this.sz = Math.cos(a);
          this.sideT = 0.5 + rng.next() * 0.5;
          this.jump = true;
        }
      } else this.stuck = 0;
    }
    if (this.sideT > 0) {
      this.sideT -= dt;
      this.mx = this.sx;
      this.mz = this.sz;
      this.jump = this.jump || this.sideT < 0.2;
      return false;
    }

    let tx = gx;
    let tz = gz;
    while (this.n) {
      tx = this.path[this.i * 2];
      tz = this.path[this.i * 2 + 1];
      if ((tx - p.x) ** 2 + (tz - p.z) ** 2 > 0.9) break;
      if (++this.i >= this.n) {
        this.n = 0;
        tx = gx;
        tz = gz;
      }
    }
    this.probeT -= dt;
    if (this.probeT <= 0) {
      this.probeT = 0.16 + rng.next() * 0.06;
      this.probe(m, p, tx, tz, gx, gz);
    }
    if (this.wantPath) this.plan(m, p, gx, gz, gd);
    if (this.off) {
      tx = this.offX;
      tz = this.offZ;
    }
    const dx = tx - p.x;
    const dz = tz - p.z;
    const d = Math.sqrt(dx * dx + dz * dz) || 1;
    this.mx = dx / d;
    this.mz = dz / d;
    if (this.hop) {
      this.hop = false;
      this.jump = true;
    }
    return false;
  }

  probe(m, p, tx, tz, gx, gz) {
    navStats.probes++;
    const w = m.world;
    const dx = tx - p.x;
    const dz = tz - p.z;
    const d = Math.sqrt(dx * dx + dz * dz) || 1;
    const ux = dx / d;
    const uz = dz / d;
    const look = Math.min(d, 5);
    const c = firstBlock(w, p.x, p.y, p.z, ux, uz, look);
    if (!c) {
      this.off = false;
      this.sideOf = null;
      return;
    }
    const dist = hitT;
    if (c.circle && (c.x - gx) ** 2 + (c.z - gz) ** 2 < (c.r + 0.3) ** 2) {
      this.off = false; // the thing in the way is what we want to reach (a chest)
      return;
    }
    // Low and narrow: hop over it like anyone would.
    if (c.stand && c.top - p.y < 1.6 && (c.circle ? c.r < 1.35 : Math.min(c.hx, c.hz) < 0.9)) {
      this.off = false;
      if (dist < 1.9 && p.grounded) this.hop = true;
      return;
    }
    if (!c.circle && c.hx + c.hz > 1.6) {
      this.off = false;
      if (!this.n) this.wantPath = true;
      return;
    }
    if (this.sideOf !== c) {
      this.sideOf = c;
      this.side = (c.x - p.x) * uz - (c.z - p.z) * ux > 0 ? -1 : 1;
    }
    for (let k = 0; k < 2; k++) {
      const rr = (c.circle ? c.r : Math.max(c.hx, c.hz) * 1.3) + R + 0.3;
      const ox = c.x + uz * this.side * rr;
      const oz = c.z - ux * this.side * rr;
      const ex = ox - p.x;
      const ez = oz - p.z;
      const l = Math.sqrt(ex * ex + ez * ez) || 1;
      if (!firstBlock(w, p.x, p.y, p.z, ex / l, ez / l, l, c)) {
        this.offX = ox;
        this.offZ = oz;
        this.off = true;
        return;
      }
      this.side = -this.side;
    }
    this.off = false;
    if (!this.n) this.wantPath = true;
  }

  plan(m, p, gx, gz, gd) {
    if (budgetMatch !== m || budgetTick !== m.tickNo) {
      budgetMatch = m;
      budgetTick = m.tickNo;
      budget = SEARCHES_PER_TICK;
    }
    if (budget <= 0) return;
    budget--;
    this.wantPath = false;
    navStats.searches++;
    const w = m.world;
    const k = gd > 25 ? 25 / gd : 1;
    const ex = p.x + (gx - p.x) * k;
    const ez = p.z + (gz - p.z) * k;
    const ox = Math.round((p.x + ex) / 2 - N / 2);
    const oz = Math.round((p.z + ez) / 2 - N / 2);
    this.rasterise(w, p, ox, oz, gx, gz);
    const cell = (x, z) => Math.max(1, Math.min(N - 2, Math.round(z - oz))) * N + Math.max(1, Math.min(N - 2, Math.round(x - ox)));
    const start = cell(p.x, p.z);
    let goal = cell(ex, ez);
    blocked[start] = 0;
    if (blocked[goal]) goal = nearestFree(goal);
    const gcx = goal % N;
    const gcz = (goal / N) | 0;
    search++;
    heapN = 0;
    g[start] = 0;
    from[start] = -1;
    state[start] = search * 2;
    let best = start;
    let bestH = 1e9;
    push(start, 0);
    let guard = 0;
    while (heapN > 0 && guard++ < 1600) {
      const a = popMin();
      if (state[a] === search * 2 + 1) continue;
      state[a] = search * 2 + 1;
      const ax = a % N;
      const az = (a / N) | 0;
      const hx = Math.abs(ax - gcx);
      const hz = Math.abs(az - gcz);
      const h = Math.max(hx, hz) + 0.414 * Math.min(hx, hz);
      if (h < bestH) {
        bestH = h;
        best = a;
      }
      if (a === goal) break;
      for (let q = 0; q < 8; q++) {
        const bx = ax + DX[q];
        const bz = az + DZ[q];
        if (bx < 0 || bz < 0 || bx >= N || bz >= N) continue;
        const b = bz * N + bx;
        if (blocked[b] || state[b] === search * 2 + 1) continue;
        if (q > 3 && (blocked[az * N + bx] || blocked[bz * N + ax])) continue;
        const len = q > 3 ? 1.414 : 1;
        if (height[b] > 1e8) height[b] = w.heightAt(bx + ox, bz + oz);
        if (height[b] - height[a] > len * 1.35) continue; // too steep to climb
        const cost = g[a] + len;
        if (state[b] === search * 2 && cost >= g[b]) continue;
        state[b] = search * 2;
        g[b] = cost;
        from[b] = a;
        const ix = Math.abs(bx - gcx);
        const iz = Math.abs(bz - gcz);
        push(b, cost + Math.max(ix, iz) + 0.414 * Math.min(ix, iz));
      }
    }
    // Back from the goal, keeping only the corners.
    let len = 0;
    for (let a = best; a >= 0 && len < CELLS; a = from[a]) trace[len++] = a;
    this.n = 0;
    this.i = 0;
    this.px = gx;
    this.pz = gz;
    let at = len - 1;
    while (at > 0 && this.n < MAX_POINTS) {
      let to = at - 1;
      for (let q = Math.max(0, at - 24); q < at - 1; q++) {
        if (cellClear(trace[at], trace[q])) {
          to = q;
          break;
        }
      }
      this.path[this.n * 2] = (trace[to] % N) + ox;
      this.path[this.n * 2 + 1] = ((trace[to] / N) | 0) + oz;
      this.n++;
      at = to;
    }
    this.off = false;
  }

  rasterise(w, p, ox, oz, gx, gz) {
    blocked.fill(0);
    height.fill(1e9);
    height[Math.max(1, Math.min(N - 2, Math.round(p.z - oz))) * N + Math.max(1, Math.min(N - 2, Math.round(p.x - ox)))] = p.y;
    const gc = w.gcell;
    const x0 = Math.max(0, ((ox - 2 + w.half) / gc) | 0);
    const x1 = Math.min(w.gn - 1, ((ox + N + 2 + w.half) / gc) | 0);
    const z0 = Math.max(0, ((oz - 2 + w.half) / gc) | 0);
    const z1 = Math.min(w.gn - 1, ((oz + N + 2 + w.half) / gc) | 0);
    for (let j = z0; j <= z1; j++) {
      for (let i = x0; i <= x1; i++) {
        const cell = w.grid[j * w.gn + i];
        if (!cell) continue;
        for (let k = 0; k < cell.length; k++) {
          const c = w.colliders[cell[k]];
          if (c.circle && (c.x - gx) ** 2 + (c.z - gz) ** 2 < (c.r + 0.3) ** 2) continue; // the goal itself
          const hx = (c.circle ? c.r : c.hx) + R;
          const hz = (c.circle ? c.r : c.hz) + R;
          const a0 = Math.max(0, Math.ceil(c.x - hx - ox));
          const a1 = Math.min(N - 1, Math.floor(c.x + hx - ox));
          const b0 = Math.max(0, Math.ceil(c.z - hz - oz));
          const b1 = Math.min(N - 1, Math.floor(c.z + hz - oz));
          for (let b = b0; b <= b1; b++) {
            for (let a = a0; a <= a1; a++) {
              if (c.circle && (a + ox - c.x) ** 2 + (b + oz - c.z) ** 2 > hx * hx) continue;
              blocked[b * N + a] = 1;
            }
          }
        }
      }
    }
  }
}

function nearestFree(cell) {
  const cx = cell % N;
  const cz = (cell / N) | 0;
  for (let r = 1; r < 6; r++) {
    for (let b = -r; b <= r; b++) {
      for (let a = -r; a <= r; a++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
        const x = cx + a;
        const z = cz + b;
        if (x > 0 && z > 0 && x < N - 1 && z < N - 1 && !blocked[z * N + x]) return z * N + x;
      }
    }
  }
  return cell;
}
