// The closing storm. Island: STORM_PHASES; arena: one late, slow squeeze so rounds cannot stall.
import { STORM_PHASES, LIFE } from '../../shared/constants.js';
import { hurt } from './combat.js';

const ARENA_PHASES = [{ wait: 40, shrink: 45, frac: 0, pct: 0.06, flat: 4 }];
const opts = { slot: -1, crit: false, dot: true, depth: 9, deploy: false, raw: true };

// From the second circle on, each time the storm starts or stops moving, the chests where everybody is heading are filled
// again: gold keeps its worth to the end. One chest for every player left, at least four, the best kinds first.
const REFILL_FROM = 1;
function refillChests(m, s) {
  const far = (c) => Math.hypot(c.x - s.nx, c.z - s.nz);
  const spent = m.world.chests.filter((c) => m.opened[c.id] && far(c) < Math.max(s.nr, 45));
  spent.sort((a, b) => b.type - a.type || far(a) - far(b));
  const n = Math.max(4, m.players.filter((p) => p.life !== LIFE.DEAD).length);
  if (!spent.length) return;
  for (const c of spent.slice(0, n)) m.opened[c.id] = 0;
  m.chestsDirty = true;
  m.announce('Chests in the next circle have been refilled');
}

export function initStorm(m) {
  m.storm = newStorm(m);
}

// at: the middle of the ground it closes in on.
export function newStorm(m, at = { x: 0, z: 0 }) {
  const r = m.world.stormRadius;
  const { x, z } = at;
  const s = { x, z, r, sx: x, sz: z, sr: r, nx: x, nz: z, nr: r, phase: 0, state: 'wait', t: 0, dmgT: 0, over: 0, sendT: 0, phases: m.mode.br ? STORM_PHASES : ARENA_PHASES };
  planNext(m, s);
  return s;
}

function planNext(m, s) {
  const ph = s.phases[s.phase];
  s.t = ph.wait;
  s.state = 'wait';
  s.sx = s.x;
  s.sz = s.z;
  s.sr = s.r;
  s.nr = m.world.stormRadius * ph.frac;
  s.nx = s.x;
  s.nz = s.z;
  if (!m.mode.br) return;
  const room = Math.max(0, s.r - s.nr) * 0.8;
  for (let k = 0; k < 40; k++) {
    const a = m.rng.next() * 6.283;
    const d = Math.sqrt(m.rng.next()) * room;
    const x = s.x + Math.cos(a) * d;
    const z = s.z + Math.sin(a) * d;
    if (Math.abs(x) > m.world.half * 0.75 || Math.abs(z) > m.world.half * 0.75) continue;
    s.nx = x;
    s.nz = z;
    if (m.world.heightAt(x, z) > 2.5 && m.world.slopeAt(x, z) < 0.6) break;
  }
}

export function stormMsg(m, s = m.storm) {
  const r2 = (v) => Math.round(v * 100) / 100;
  return { t: 'storm', x: r2(s.x), z: r2(s.z), r: r2(s.r), nx: r2(s.nx), nz: r2(s.nz), nr: r2(s.nr), phase: s.phase + 1, state: s.state, left: r2(Math.max(0, s.t)) };
}

export function updateStorm(m, dt) {
  const s = m.storm;
  s.sendT -= dt;
  const changed = stepStorm(m, dt, s, m.players);
  if (changed || s.sendT <= 0) {
    s.sendT = 1;
    m.broadcast(stormMsg(m));
  }
}

// Moves one storm and hurts those of `players` who are in it. Returns whether it started or stopped moving.
export function stepStorm(m, dt, s, players) {
  let changed = false;
  if (s.phase < s.phases.length) {
    const ph = s.phases[s.phase];
    s.t -= dt;
    if (s.state === 'wait') {
      if (s.t <= 0) {
        s.state = 'shrink';
        s.t = ph.shrink;
        changed = true;
        if (m.mode.br) m.announce('The storm is closing in');
        if (m.mode.br && s.phase >= REFILL_FROM) refillChests(m, s);
      }
    } else {
      const k = Math.min(1, 1 - s.t / ph.shrink);
      s.x = s.sx + (s.nx - s.sx) * k;
      s.z = s.sz + (s.nz - s.sz) * k;
      s.r = s.sr + (s.nr - s.sr) * k;
      if (s.t <= 0) {
        s.r = s.nr;
        changed = true;
        if (s.phase + 1 < s.phases.length) {
          s.phase++;
          planNext(m, s);
          if (m.mode.br && s.phase >= REFILL_FROM) refillChests(m, s);
        } else {
          s.phase = s.phases.length;
          s.t = 0;
        }
      }
    }
  } else s.over += dt;

  s.dmgT += dt;
  if (s.dmgT < 1) return changed;
  s.dmgT -= 1;
  const ph = s.phases[Math.min(s.phase, s.phases.length - 1)];
  const pct = ph.pct + s.over * 0.01; // nobody out-heals the final storm for long
  for (const p of players) {
    if (p.life === LIFE.DEAD || p.dropping || !outside(s, p)) continue;
    m.stats(p, 'stormSeconds', 1);
    hurt(m, null, p, p.life === LIFE.DOWNED ? 100 * pct + ph.flat : p.maxHp * pct + ph.flat, opts);
    if (m.frozen) break;
  }
  return changed;
}

export function outside(s, p) {
  const dx = p.x - s.x;
  const dz = p.z - s.z;
  return dx * dx + dz * dz > s.r * s.r;
}
