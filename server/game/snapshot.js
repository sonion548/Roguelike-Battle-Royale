// Interest management and snapshot building. One snapshot per connected human per tick.
//
// Snapshots are deltas: an entity whose 16 numbers did not change since it was last sent to this client is left
// out (and refreshed every 2 s), and far entities update at a third of the rate. The client keeps an entity
// until its id shows up in `gone`. Enemies in stealth and hidden traps are not sent at all, so a modified
// client has nothing to reveal.
import { FLAG, GOLD_CARD, SNAP_STRIDE } from '../../shared/protocol.js';
import { KIND, LIFE, MAX_LEVEL, xpForLevel } from '../../shared/constants.js';
import { effectiveCd, followUp, maxCharges, upgradeCodes } from './abilities.js';
import { statusFlags } from './combat.js';
import { openProgress } from './interact.js';
import { canMove, currentSpeed } from './players.js';
import { CARD_IDS } from '../../shared/data/ids.js';
import { BEAST_RULES } from '../../shared/data/beasts.js';
import { isTrue } from './beasts.js';

const VIEW = { player: 190, monster: 130, beast: 130, projectile: 150, zone: 140, deploy: 130, pickup: 90 };
const NEAR = 75;
const REFRESH_TICKS = 40;
const MAX_EVENTS = 72;
const FX_RANGE = 120;

const r2 = (v) => Math.round(v * 100) / 100;

function pack(u, tick, kind, def, x, y, z, yaw, pitch, hp, maxHp, barrier, team, flags, anim, animSeq, size) {
  const a = u.pk || (u.pk = new Array(SNAP_STRIDE).fill(0));
  a[0] = u.id;
  a[1] = kind;
  a[2] = def;
  a[3] = r2(x);
  a[4] = r2(y);
  a[5] = r2(z);
  a[6] = r2(yaw);
  a[7] = r2(pitch);
  a[8] = Math.max(0, Math.ceil(hp));
  a[9] = Math.ceil(maxHp);
  a[10] = Math.ceil(barrier);
  a[11] = team;
  a[12] = flags;
  a[13] = anim;
  a[14] = animSeq;
  a[15] = r2(size);
  u.pkT = tick;
}

export function playerAnim(m, p) {
  if (p.life === LIFE.DEAD) return 10;
  if (p.life === LIFE.DOWNED) return 9;
  if (m.winner === p.team) return 11;
  if (p.dash) return 7;
  if (p.animT > 0) return p.anim;
  if (!p.grounded && !p.swim) return p.vy > 0.5 ? 2 : 3;
  return p.vx * p.vx + p.vz * p.vz > 1 ? 1 : 0;
}

// Which of Blackjack's cards, + 1; a golden one + GOLD_CARD.
const CARD_NO = new Map(CARD_IDS.map((id, i) => [id, i + 1]));
const topCard = (d) => (d && d.left.length ? CARD_NO.get(d.left[0].id) + (d.left[0].gold ? GOLD_CARD : 0) : 0);

function packPlayer(m, p) {
  let f = statusFlags(p);
  const down = p.life === LIFE.DOWNED;
  if (down) f |= FLAG.DOWNED;
  if (p.dropping) f |= FLAG.DROPPING;
  if (!p.grounded) f |= FLAG.AIR;
  if (p.swim) f |= FLAG.SWIM;
  pack(p, m.tickNo, KIND.PLAYER, p.defIdx, p.x, p.y, p.z, p.yaw, p.pitch, p.life === LIFE.DEAD ? 0 : p.hp, down ? 100 : p.maxHp, p.barrier, p.team, f, playerAnim(m, p), p.animSeq, p.life === LIFE.ALIVE ? topCard(p.deck) : 0);
}
function packMonster(m, u) {
  const moving = u.vx * u.vx + u.vz * u.vz > 0.5;
  const anim = u.dead ? 10 : u.leapT > 0 ? 2 : u.animT > 0 ? u.anim : moving ? 1 : 0;
  pack(u, m.tickNo, KIND.MONSTER, u.defIdx, u.x, u.y, u.z, u.yaw, 0, u.dead ? 0 : u.hp, u.maxHp, u.barrier, -1, statusFlags(u) | (u.guarded ? FLAG.GUARD : 0), anim, u.animSeq, u.size);
}

function packBeast(m, b) {
  const moving = b.vx * b.vx + b.vz * b.vz > 0.5;
  const anim = b.dead ? 10 : b.animT > 0 ? b.anim : !b.grounded ? 2 : moving ? 1 : 0;
  pack(b, m.tickNo, KIND.BEAST, b.defIdx, b.x, b.y, b.z, b.yaw, 0, b.dead ? 0 : b.hp, b.maxHp, b.barrier, b.team, statusFlags(b), anim, b.animSeq, isTrue(b) ? BEAST_RULES.truth.size : 1);
}

export function buildSnapshot(m, p) {
  const tick = m.tickNo;
  const v = m.viewOf(p);
  const known = p.known;
  const ents = [];
  const gone = [];
  const vx = v.x;
  const vz = v.z;

  const add = (u, d2) => {
    let k = known.get(u.id);
    if (!k) {
      k = { seen: tick, sent: -1000, a: new Array(SNAP_STRIDE).fill(-1e9) };
      known.set(u.id, k);
    }
    k.seen = tick;
    const age = tick - k.sent;
    if (d2 > NEAR * NEAR && age < 3) return;
    const a = u.pk;
    if (age < REFRESH_TICKS) {
      let same = true;
      for (let i = 1; i < SNAP_STRIDE; i++) {
        if (a[i] !== k.a[i]) {
          same = false;
          break;
        }
      }
      if (same) return;
    }
    k.sent = tick;
    for (let i = 0; i < SNAP_STRIDE; i++) {
      k.a[i] = a[i];
      ents.push(a[i]);
    }
  };
  const near = (u, r) => {
    const dx = u.x - vx;
    const dz = u.z - vz;
    const d2 = dx * dx + dz * dz;
    return d2 <= r * r ? d2 : -1;
  };

  for (const u of m.players) {
    if (u.life === LIFE.DEAD && u.deadT > 3.5) continue;
    const mate = u.team === v.team;
    const d2 = near(u, mate ? 1e6 : VIEW.player);
    if (d2 < 0 || (!mate && m.hiddenFrom(u, v))) continue;
    if (u.pkT !== tick) packPlayer(m, u);
    add(u, u === v ? 0 : d2);
  }
  for (const u of m.monsters) {
    const d2 = near(u, VIEW.monster);
    if (d2 < 0) continue;
    u.seen = m.time;
    if (u.pkT !== tick) packMonster(m, u);
    add(u, d2);
  }
  for (const u of m.beasts) {
    const d2 = near(u, VIEW.beast);
    if (d2 < 0 || (u.sm && m.hiddenFrom(u, v))) continue;
    if (u.pkT !== tick) packBeast(m, u);
    add(u, d2);
  }
  for (const u of m.projectiles) {
    const d2 = near(u, VIEW.projectile);
    if (d2 < 0) continue;
    if (u.pkT !== tick) {
      const h = Math.sqrt(u.vx * u.vx + u.vz * u.vz);
      pack(u, tick, KIND.PROJECTILE, u.def, u.x, u.y, u.z, Math.atan2(u.vx, u.vz), Math.atan2(u.vy, h), 1, 1, u.c.card ? u.c.card.tier : 0, u.team, 0, u.c.card ? CARD_NO.get(u.c.card.id) : 0, 0, u.r);
    }
    add(u, 0);
  }
  for (const u of m.zones) {
    const d2 = near(u, VIEW.zone + u.r);
    if (d2 < 0) continue;
    if (u.pkT !== tick) pack(u, tick, KIND.ZONE, u.def, u.x, u.y, u.z, 0, 0, u.left + Math.max(0, u.delay), u.dur, 0, u.team, 0, u.active ? 1 : 0, 0, u.r);
    add(u, d2);
  }
  for (const u of m.deploys) {
    const d2 = near(u, VIEW.deploy);
    if (d2 < 0 || (u.trap && u.team !== v.team && d2 > 81)) continue;
    if (u.pkT !== tick) pack(u, tick, KIND.DEPLOY, u.def, u.x, u.y, u.z, u.yaw, 0, u.hp, u.maxHp, 0, u.team, 0, u.trap && u.armT > 0 ? 0 : 1, u.animSeq, u.trap ? u.P.r : 1);
    add(u, d2);
  }
  for (const u of m.pickups) {
    const d2 = near(u, VIEW.pickup);
    if (d2 < 0) continue;
    if (u.pkT !== tick) {
      const age = m.time - u.born;
      pack(u, tick, KIND.PICKUP, u.def, u.x, u.y, u.z, 0, 0, u.left, u.life, 0, m.time < u.free ? u.team : -1, 0, age < 5 ? 1 : 0, u.group ? 2 : u.hand ? 1 : 0, 1);
    }
    add(u, d2);
  }
  for (const [id, k] of known) {
    if (k.seen !== tick) {
      gone.push(id);
      known.delete(id);
    }
  }
  return { t: 'snap', tick, ack: p.ack, ents, gone, me: buildMe(m, p, v), ev: pickEvents(m, p, v) };
}

// Items, upgrades and cooldowns, for the player's own HUD and for whoever watches them.
function kitOf(p, time) {
  const items = [];
  const itemCount = [];
  for (const [id, n] of p.items) {
    items.push(id);
    itemCount.push(n);
  }
  const cd = [];
  const cdMax = [];
  const charges = [];
  for (let s = 0; s < 4; s++) {
    cd.push(p.charges[s] >= maxCharges(p, s) ? 0 : r2(Math.max(0, p.cds[s])));
    cdMax.push(r2(effectiveCd(p, s)));
    charges.push(p.charges[s] + (followUp(p, s, time) ? 1 : 0)); // a free second use counts as one
  }
  return { cd, cdMax, charges, items, itemCount, upgrades: upgradeCodes(p) };
}

function buildMe(m, p, v) {
  return {
    hp: Math.max(0, Math.ceil(p.hp)), maxHp: p.life === LIFE.DOWNED ? 100 : p.maxHp, barrier: Math.ceil(p.barrier), gold: Math.floor(p.gold), level: p.level, xp: Math.floor(p.xp),
    xpNext: p.level >= MAX_LEVEL ? 0 : xpForLevel(p.level), alive: p.life !== LIFE.DEAD, kills: p.kills,
    speed: r2(currentSpeed(m, p)), jumpMul: r2(p.stats.jump), extraJumps: p.stats.jumps, canMove: canMove(m, p), ...kitOf(p, m.time),
    view: v.id, revive: r2(p.reviveP), open: r2(openProgress(m, p)), left: m.aliveCount, teams: m.teamsLeft,
  };
}

// What a dead player's HUD shows about the player they are watching, or null while they still look at themselves.
export function targetMsg(m, p) {
  const v = m.viewOf(p);
  if (v === p) return null;
  const list = m.viewable(p);
  return {
    t: 'target', id: v.id, name: v.name, charId: v.charId, scope: list.some((q) => q.team === p.team) ? 'team' : 'all', count: list.length, index: Math.max(0, list.indexOf(v)),
    hp: Math.max(0, Math.ceil(v.hp)), maxHp: v.life === LIFE.DOWNED ? 100 : v.maxHp, barrier: Math.ceil(v.barrier), level: v.level, gold: Math.floor(v.gold), kills: v.kills, ...kitOf(v, m.time),
    // Blackjack: how much of his magazine is left; his next card only for his own team. deckSize 0 = has no deck
    cards: v.deck ? v.deck.left.length : 0, deckSize: v.deck ? v.deck.all.length : 0, shuffling: !!v.deck && v.deck.reload > 0, nextCard: v.deck && v.deck.left.length ? v.deck.left[0].id : '',
  };
}

function pickEvents(m, p, v) {
  const out = [];
  for (const q of m.events) {
    if (q.p1 === -1) out.push(q.e);
    else if (q.p1 === 0) {
      const dx = q.e.x - v.x;
      const dz = q.e.z - v.z;
      if (dx * dx + dz * dz < FX_RANGE * FX_RANGE) out.push(q.e);
    } else if (q.p1 === p.id || q.p2 === p.id || q.p1 === v.id || q.p2 === v.id) out.push(q.e);
    if (out.length >= MAX_EVENTS) break;
  }
  return out;
}
