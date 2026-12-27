// Everything on the E key: helping a teammate up, opening chests, taking loot. Also what dropped loot does by itself.
//
// Rules a player can rely on:
//   - Reviving takes 4 s with a hand on the teammate, who does not bleed meanwhile. A direct hit on either of the two
//     sets it back by 1 s and stops it for half a second. Burns, poison, bleeding and the storm do not.
//   - Bleeding out takes 35 s the first time, then 25 s, then 15 s. Whoever gets up cannot be hurt for 1 s, or until
//     their first attack.
//   - A Chest opens at once, a Large Chest after 0.8 s and a Legendary Chest after 2 s of holding E; a direct hit starts
//     that again. A Large Chest puts two items down: take one and the other is gone.
//   - Common and rare loot is picked up by walking over it, by whoever is closest. Epic and legendary loot, and the
//     choice from a Large Chest, needs a press of E. Computer players leave those to a human teammate for 10 s.
import { BTN, CHEST_TYPES, LIFE, RARITIES } from '../../shared/constants.js';
import { ITEMS, ITEM_IDS, ITEMS_BY_RARITY } from '../../shared/data/index.js';
import { makeEvent } from '../../shared/protocol.js';
import { applyStatus, clearStatus } from './combat.js';
import { resetDeck } from './deck.js';
import { runHooks } from './items.js';

export const REVIVE_TIME = 4;
export const BLEED_TIMES = [35, 25, 15];
export const PICKUP_LIFE = 90;
const CHOICE_LIFE = 25;
const RESERVED = 8; // seconds a Large Chest's choice belongs to the team that paid
const SET_BACK = 1 / REVIVE_TIME;
const STOP = 0.5;
const REACH = 3;

export function interact(m, p, btn, dt) {
  const held = !!(btn & BTN.INTERACT);
  const press = held && !p.eHeld;
  p.eHeld = held;
  if (!held) {
    p.reviveP = 0;
    p.opening = null;
    return;
  }
  const mate = downedMate(m, p);
  if (mate) return help(m, p, mate, dt);
  p.reviveP = 0;
  if (press && takeNearest(m, p)) return;
  if (m.mode.br) openChest(m, p, press, dt);
}

// ---- reviving --------------------------------------------------------------------------------

function downedMate(m, p) {
  const mates = m.teams[p.team].members;
  if (mates.length < 2) return null;
  let best = null;
  let bd = REACH;
  for (const q of mates) {
    if (q.life !== LIFE.DOWNED) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < bd && Math.abs(q.y - p.y) < 3) {
      bd = d;
      best = q;
    }
  }
  return best;
}

function help(m, p, mate, dt) {
  mate.helpedAt = m.time; // stops the bleeding
  p.helping = mate;
  p.helpAt = m.time;
  if (m.time >= p.stopT && m.time >= mate.stopT && m.time - p.lastAttack >= 0.3) mate.reviveP += dt / REVIVE_TIME;
  p.reviveP = Math.min(1, mate.reviveP);
  if (mate.reviveP >= 1 - 1e-6) revive(m, mate, p);
}

export function revive(m, u, by) {
  u.life = LIFE.ALIVE;
  u.hp = u.maxHp * 0.35;
  u.reviveP = 0;
  by.reviveP = 0;
  by.helping = null;
  u.downedBy = null;
  u.lastHurt = m.time;
  u.lastHitBy = null;
  u.riseT = m.time + 1;
  applyStatus(m, u, 'invuln', 1, 0, u);
  resetDeck(m, u);
  m.stats(by, 'revives', 1);
  m.push(makeEvent('revive', by.id, u.id, u.x, u.y, u.z), 0);
  m.fx('revive', by.id, u.x, u.y, u.z, u.x, u.y, u.z, 2);
}

export function goDown(m, u) {
  u.life = LIFE.DOWNED;
  u.hp = 100;
  u.bleedMax = BLEED_TIMES[Math.min(u.timesDown++, BLEED_TIMES.length - 1)];
  u.bleedT = u.bleedMax;
  u.reviveP = 0;
}

// Once per tick while downed. Returns true when they have bled out.
export function bleed(m, p, dt) {
  if (m.time - p.helpedAt > 0.11) {
    p.bleedT -= dt;
    p.reviveP = Math.max(0, p.reviveP - dt * 0.05);
  }
  p.hp = Math.min(p.hp, (p.bleedT / p.bleedMax) * 100);
  return p.hp <= 0;
}

// The second of safety after getting up is not for attacking.
export function endRise(m, p) {
  if (p.riseT > m.time && p.lastAttack >= m.time - 1e-6) {
    p.riseT = 0;
    clearStatus(p, 'invuln');
  }
}

// A direct hit on u: called by combat.js.
export function disturb(m, u) {
  let any = false;
  if (u.life === LIFE.DOWNED && m.time - u.helpedAt < 0.2) {
    u.reviveP = Math.max(0, u.reviveP - SET_BACK);
    any = true;
  } else if (u.helping && m.time - u.helpAt < 0.2 && u.helping.life === LIFE.DOWNED) {
    u.helping.reviveP = Math.max(0, u.helping.reviveP - SET_BACK);
    any = true;
  }
  if (u.opening) {
    u.opening.t = 0;
    any = true;
  }
  if (!any) return;
  u.stopT = m.time + STOP;
  m.fx('interrupt', u.id, u.x, u.y, u.z, u.x, u.y, u.z, STOP);
}

// ---- chests ----------------------------------------------------------------------------------

function nearestChest(m, p) {
  let best = null;
  let bd = REACH * REACH;
  for (const c of m.world.chests) {
    if (m.opened[c.id]) continue;
    const dx = c.x - p.x;
    const dz = c.z - p.z;
    const d = dx * dx + dz * dz;
    if (d < bd && Math.abs(c.y - p.y) < 3) {
      bd = d;
      best = c;
    }
  }
  return best;
}

// Share of the opening done, 0 to 1, for the HUD.
export function openProgress(m, p) {
  return p.opening ? Math.min(1, p.opening.t / p.opening.need) : 0;
}

function openChest(m, p, press, dt) {
  // Looking for a chest costs a walk over the whole list, so once every quarter second is enough.
  if (!p.opening) {
    p.interactT -= dt;
    if (!press && p.interactT > 0) return;
    p.interactT = 0.25;
  }
  const chest = p.opening ? m.world.chests[p.opening.id] : nearestChest(m, p);
  if (!chest || m.opened[chest.id] || Math.hypot(chest.x - p.x, chest.z - p.z) > REACH + 0.5) {
    p.opening = null;
    return;
  }
  const type = CHEST_TYPES[chest.type];
  if (p.gold < type.cost) {
    p.opening = null;
    if (press) m.push(makeEvent('need', p.id, chest.id, chest.x, chest.y, chest.z, 0, 0, 0, type.cost - Math.floor(p.gold), 'gold'), p.id);
    return;
  }
  if (type.open > 0) {
    if (!p.opening) {
      p.opening = { id: chest.id, t: 0, need: type.open };
      m.fx('chest_open', p.id, chest.x, chest.y, chest.z, chest.x, chest.y, chest.z, type.open);
    }
    if (m.time >= p.stopT && m.time - p.lastAttack >= 0.3) p.opening.t += dt;
    if (p.opening.t < type.open - 1e-6) return;
  }
  p.opening = null;
  p.gold -= type.cost;
  m.stats(p, 'goldSpent', type.cost);
  m.stats(p, 'chests', 1);
  if (chest.type >= 1) m.stats(p, 'bigChests', 1);
  if (chest.type >= 2) m.stats(p, 'legendChests', 1);
  m.opened[chest.id] = 1;
  m.chestsDirty = true;
  let item = rollItem(m, type);
  if (chest.type === 1) {
    let other = rollItem(m, type);
    while (other === item) other = rollItem(m, type);
    if (p.human) {
      offerChoice(m, p, chest, item, other);
      item = '';
    } else if (rank(other) > rank(item)) item = other;
  }
  m.push(makeEvent('chest', p.id, chest.id, chest.x, chest.y, chest.z, chest.x, chest.y, chest.z, chest.type, item), 0);
  if (item) m.giveItem(p, item);
  m.giveXp(p, 12);
  runHooks(m, p, 'chest', { tgt: null, cost: type.cost, slot: -1 });
}

function rollItem(m, type) {
  const rarity = m.rng.weighted(RARITIES.map((r) => [r, type.odds[r]]).filter((e) => e[1] > 0));
  return m.rng.pick(ITEMS_BY_RARITY[rarity]);
}
const rank = (id) => RARITIES.indexOf(ITEMS[id].rarity);

function offerChoice(m, p, chest, a, b) {
  const l = Math.hypot(p.x - chest.x, p.z - chest.z) || 1;
  const nx = (p.x - chest.x) / l;
  const nz = (p.z - chest.z) / l;
  const group = m.newId();
  [a, b].forEach((id, i) => {
    const s = i ? 1.2 : -1.2;
    const at = clearSpot(m, p.x, p.z, chest.x + nx * 1.4 + nz * s, chest.z + nz * 1.4 - nx * s, chest.y);
    const k = dropItem(m, id, at.x, at.z, chest.y);
    Object.assign(k, { group, team: p.team, free: m.time + RESERVED, left: CHOICE_LIFE, life: CHOICE_LIFE });
  });
}

// ---- loot on the ground ----------------------------------------------------------------------

// The furthest place from (ox, oz) towards (x, z) that is not inside a wall and not behind one.
const spot = { x: 0, z: 0 };
function clearSpot(m, ox, oz, x, z, y) {
  const l = Math.hypot(x - ox, z - oz);
  for (let k = 1; k > 0.05 && l > 0; k -= 0.2) {
    spot.x = ox + (x - ox) * k;
    spot.z = oz + (z - oz) * k;
    const { x: ax, z: az } = spot;
    m.world.collideCircle(spot, 0.45, y + 0.1, 1.2);
    if (Math.hypot(spot.x - ax, spot.z - az) < 0.02 && m.world.raycast(ox, y + 0.6, oz, (x - ox) / l, 0, (z - oz) / l, l * k, true) < 0) return spot;
  }
  spot.x = ox;
  spot.z = oz;
  return spot;
}

export function dropItem(m, id, x, z, y) {
  const k = { id: m.newId(), item: id, def: ITEM_IDS.indexOf(id), x, y: m.world.groundAt(x, z, y + 1), z, left: PICKUP_LIFE, life: PICKUP_LIFE, born: m.time, group: 0, team: -1, free: 0, hand: rank(id) >= 2 };
  m.pickups.push(k);
  return k;
}

// The best item and two others at random stay behind; the rest is lost with its owner.
export function dropLoot(m, u) {
  const list = [];
  for (const [id, n] of u.items) for (let i = 0; i < n; i++) list.push(id);
  if (!list.length) return;
  m.rng.shuffle(list);
  let best = 0;
  for (let i = 1; i < list.length; i++) if (rank(list[i]) > rank(list[best])) best = i;
  const out = [list.splice(best, 1)[0], ...list.slice(0, 2)];
  out.forEach((id, i) => {
    // Not on top of something that already lies there: next to a wall, or where two fell on one spot.
    let at = null;
    for (let k = 0; k < 9; k++) {
      const a = (i / out.length) * 6.283 + k * 0.7;
      const d = 1.8 + (k > 4 ? 1.2 : 0);
      const c = clearSpot(m, u.x, u.z, u.x + Math.cos(a) * d, u.z + Math.sin(a) * d, u.y);
      at = at || { x: c.x, z: c.z };
      if (m.pickups.some((q) => q.left > 0 && Math.hypot(q.x - c.x, q.z - c.z) < 1)) continue;
      at = { x: c.x, z: c.z };
      break;
    }
    dropItem(m, id, at.x, at.z, u.y);
  });
}

const mayTake = (m, p, k) => p.life === LIFE.ALIVE && !p.dropping && !p.falling && k.left > 0 && (!k.group || p.team === k.team || m.time >= k.free);

function take(m, p, k) {
  k.left = 0;
  m.giveItem(p, k.item);
  if (k.group) for (const q of m.pickups) if (q.group === k.group) q.left = 0;
}

function takeNearest(m, p) {
  let best = null;
  let bd = 2.4;
  for (const k of m.pickups) {
    if (Math.abs(k.y - p.y) > 2.5 || !mayTake(m, p, k)) continue;
    const far = Math.hypot(k.x - p.x, k.z - p.z);
    if (far >= 2.4) continue;
    const d = k.hand || k.group ? far - 2.4 : far; // what waits for the key comes before what is picked up in passing
    if (d < bd) {
      bd = d;
      best = k;
    }
  }
  if (best) take(m, p, best);
  return !!best;
}

function wantsHuman(m, p, k) {
  if (m.time - k.born > 10) return false;
  return m.teams[p.team].members.some((q) => q.human && !q.left && q.life === LIFE.ALIVE && Math.hypot(q.x - k.x, q.z - k.z) < 30);
}

export function updatePickups(m, dt) {
  const list = m.pickups;
  for (const k of list) {
    k.left -= dt;
    if (k.left <= 0 || m.time - k.born < 0.6) continue;
    const hand = k.hand || k.group;
    let best = null;
    let bd = 1.7;
    for (const p of m.players) {
      if (Math.abs(p.x - k.x) > 1.7 || Math.abs(p.z - k.z) > 1.7 || Math.abs(p.y - k.y) > 2.5 || !mayTake(m, p, k)) continue;
      if (hand && (p.human || wantsHuman(m, p, k))) continue;
      const d = Math.hypot(p.x - k.x, p.z - k.z);
      if (d < bd - 1e-6 || (best && Math.abs(d - bd) <= 1e-6 && m.rng.chance(0.5))) {
        bd = d;
        best = p;
      }
    }
    if (best) take(m, best, k);
  }
  let n = 0;
  for (const k of list) if (k.left > 0) list[n++] = k;
  list.length = n;
}
