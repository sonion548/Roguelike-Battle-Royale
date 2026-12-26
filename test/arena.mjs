// Shared by the sim-*.test.mjs files about loot, monsters and rules: a flat arena where nothing moves by itself.
import { DT, LIFE, MODES } from '../shared/constants.js';
import { defaultLoadout } from '../shared/data/index.js';
import { RNG } from '../shared/rng.js';
import { itemCtx } from '../server/game/items.js';
import { Match } from '../server/game/match.js';
import { recompute } from '../server/game/stats.js';

export { BTN, CHEST_TYPES, DT, LIFE, MASTERY_WINS, MODES } from '../shared/constants.js';

// chars: one per player. o: { teams, items: [{id: n}], level, human: [bool], loadouts, mode, map, seed, send, onPlayerDone }
export function arena(chars, o = {}) {
  const mode = o.mode || { ...MODES.solo, id: 'solo', map: o.map || 'arena', players: chars.length, teamSize: 1 };
  const players = chars.map((charId, i) => ({ id: i + 1, name: `P${i + 1}`, human: !!(o.human && o.human[i]), charId, loadout: (o.loadouts && o.loadouts[i]) || defaultLoadout(charId), mastery: false, team: o.teams ? o.teams[i] : i }));
  const m = new Match({ id: 'arena', mode, seed: 7, players, send: o.send || (() => {}), onPlayerDone: o.onPlayerDone });
  for (const p of m.players) if (!p.human) p.brain = { think() {}, choose: (offer) => [o.choose ? o.choose(offer) : 0, 0] };
  m.rng = new RNG(o.seed || 5);
  m.start();
  m.log = [];
  const fx = m.fx.bind(m);
  m.fx = (s, a, x, y, z, x2, y2, z2, v) => {
    m.log.push({ s, a, x, y, z, x2, y2, z2, v, t: m.time });
    fx(s, a, x, y, z, x2, y2, z2, v);
  };
  if (!mode.br) return m;
  m.storm.t = 1e9;
  m.storm.r = 1e4;
  m.players.forEach((p, i) => {
    p.dropping = false;
    p.gold = 0;
    p.level = o.level || 1;
    for (const id in (o.items && o.items[i]) || {}) p.items.set(id, o.items[i][id]);
    recompute(p);
    p.hp = p.maxHp;
    p.charges = p.specs.map((s, k) => s.charges + p.stats.charge[k]);
    if (mode.map === 'arena') put(m, p, i * 4, 0);
  });
  m.rebuildHash();
  return m;
}

export function put(m, p, x, z, y = null) {
  p.x = x;
  p.z = z;
  p.y = y === null ? m.world.groundAt(x, z, 1e3) : y;
  p.vx = p.vy = p.vz = 0;
  p.grounded = true;
}
export function run(m, secs, each) {
  for (let i = 0, n = Math.round(secs / DT); i < n && !m.over; i++) {
    if (each) each(i);
    m.tick();
  }
}
export function aim(p, u, btn = 0) {
  Object.assign(p.input, { ax: u.x, ay: u.y + 1, az: u.z, yaw: Math.atan2(u.x - p.x, u.z - p.z), btn });
}
export const near = (a, b, tol = 0.02) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
export const direct = (o = {}) => ({ slot: 0, crit: false, dot: false, depth: 0, deploy: false, raw: false, ...o });
// A cast context whose hits trigger items for certain (when m.rng.chance is forced).
export const attack = (p, slot = 0) => ({ ...itemCtx(p, 0), slot, P: { ...itemCtx(p).P, proc: 1 } });
export const alive = (p) => p.life === LIFE.ALIVE;
