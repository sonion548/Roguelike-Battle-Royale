// The real server for tools/dev/record.cjs, with a clock that can run slower: GET http://127.0.0.1:<PORT+1>/?k=10 makes everything ten times slower.
// The human starts next to a camp with some levels, powerups and items, so that a short clip shows something. Never used by the game itself.
import { createServer } from 'node:http';
const real = { now: performance.now.bind(performance), date: Date.now, set: setTimeout, clear: clearTimeout };
let k = 1, r0 = real.now(), v0 = r0;
const d0 = real.date() - r0;
const now = () => v0 + (real.now() - r0) / k;
performance.now = now;
Date.now = () => Math.round(d0 + now());
const live = new Set();
class Timer {
  constructor(fn, ms, args, every) { Object.assign(this, { fn, args, every, ms: Math.max(every ? 1 : 0, +ms || 0), held: true }); this.at = now() + this.ms; live.add(this); this.arm(); }
  arm() { real.clear(this.t); this.t = real.set(() => this.ring(), Math.max(0, (this.at - now()) * k)); if (!this.held) this.t.unref(); }
  ring() { if (this.at - now() > 0.5) return this.arm(); if (this.every) { this.at = Math.max(now(), this.at + this.ms); this.arm(); } else live.delete(this); this.fn(...this.args); }
  stop() { real.clear(this.t); live.delete(this); }
  unref() { this.held = false; this.t.unref(); return this; }
  ref() { this.held = true; this.t.ref(); return this; }
  hasRef() { return this.held; }
  refresh() { this.at = now() + this.ms; live.add(this); this.arm(); return this; }
}
globalThis.setTimeout = (fn, ms, ...a) => new Timer(fn, ms, a, false);
globalThis.setInterval = (fn, ms, ...a) => new Timer(fn, ms, a, true);
globalThis.clearTimeout = globalThis.clearInterval = (t) => (t instanceof Timer ? t.stop() : real.clear(t));

const { loadConfig } = await import('../../server/config.js');
const { loadCatalog } = await import('../../server/catalog.js');
const { startServer } = await import('../../server/index.js');
const { Match } = await import('../../server/game/match.js');
const { takeUpgrade } = await import('../../server/game/offers.js');
const { recompute } = await import('../../server/game/stats.js');
const data = await import('../../shared/data/index.js');
const catalog = await loadCatalog();
const check = catalog.checkLoadout.bind(catalog);
catalog.checkLoadout = (c, l, o) => (data.COMING_IDS.includes(c) ? { loadout: l } : check(c, l, o));
const LEVEL = +process.env.LEVEL || 7;

class Staged extends Match {
  start() {
    super.start();
    const p = this.players.find((q) => q.human);
    if (!p || !this.mode.br) return;
    // a camp on open, fairly flat ground, away from the water
    const flat = (c) => { const h = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => this.world.groundAt(c.x + 14 * Math.cos(i * 0.785), c.z + 14 * Math.sin(i * 0.785), 1e3)); return Math.max(...h) - Math.min(...h) + (Math.min(...h) < 1.5 ? 50 : 0); };
    const camp = [...this.camps].sort((a, b) => flat(a) - flat(b))[(+process.env.SPOT || 0) % this.camps.length];
    const at = (q, a, r, up) => { q.x = q.input.x = camp.x + Math.cos(a) * r; q.z = q.input.z = camp.z + Math.sin(a) * r; q.y = q.input.y = this.world.groundAt(q.x, q.z, 1e3) + up; };
    at(p, 0.6, 24, 14);
    this.players.filter((q) => !q.human).slice(0, 3).forEach((q, i) => at(q, 0.6 + 1.6 * (i + 1), 46, 14));
    p.level = LEVEL;
    p.modeHealth = +process.env.HEALTH || 1; // more health, so that he does not die in the middle of a clip
    for (let n = 0, i = 0; n < LEVEL - 1 && i < 200; i++) n += takeUpgrade(this, p, i % 4, n < 4 ? 1 : 2, this.rng.int(0, 7)) ? 1 : 0;
    for (const id of [...data.ITEM_IDS].sort(() => this.rng.next?.() - 0.5 || 0).slice(0, 4)) p.items.set(id, 1);
    recompute(p);
    p.hp = p.maxHp;
  }
}
const port = +process.env.PORT || 3300;
await startServer(loadConfig({ ...process.env, PORT: String(port), HOST: '127.0.0.1' }), { Match: Staged, catalog });
createServer((q, s) => { const n = +new URL(q.url, 'http://x').searchParams.get('k'); if (n > 0) { v0 = now(); r0 = real.now(); k = n; for (const t of live) t.arm(); } s.end(String(k)); }).listen(port + 1, '127.0.0.1');
console.log('recording server ready');
