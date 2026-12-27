// Small helpers shared by the item files.
import { COMMON } from './abilities.js';
import { isHostile } from './combat.js';

let itemParams = null;
// Context for damage dealt by an item: counts as depth 1, so items never trigger other items' on-hit effects.
export function itemCtx(p, depth = 1) {
  if (!itemParams) itemParams = { ...COMMON, proc: 0 };
  return { p, spec: null, P: itemParams, slot: -1, mul: 1, depth, ox: p.x, oy: p.y + 1.3, oz: p.z, dx: Math.sin(p.yaw), dy: 0, dz: Math.cos(p.yaw), ax: p.x, ay: p.y, az: p.z, deploy: false };
}

export const ready = (m, p, key, cd) => {
  if (m.time < (p.itemCd[key] || 0)) return false;
  p.itemCd[key] = m.time + cd;
  p.itemPause[key] = cd; // for the HUD
  return true;
};
export const each = (m, p, x, z, r, fn) => {
  const buf = m.grab();
  m.query(x, z, r, buf);
  for (let i = 0; i < buf.length; i++) {
    const u = buf[i];
    if (isHostile(m, p, u) && Math.hypot(u.x - x, u.z - z) <= r) fn(u);
  }
  m.free(buf);
};

// Cuts what is left of the running cooldown of one ability.
export const refund = (p, slot, sec) => {
  if (p.cds[slot] > 0) p.cds[slot] = Math.max(0.01, p.cds[slot] - sec);
};
// The next uses of an ability deal more or less damage; the same item never piles up.
export const empower = (m, p, key, slot, mul, n, dur) => {
  const old = p.empower.findIndex((q) => q.e === key);
  if (old >= 0) p.empower.splice(old, 1);
  p.empower.push({ e: key, slot, mul, n, until: m.time + dur });
};
