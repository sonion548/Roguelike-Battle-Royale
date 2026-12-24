// Damage, healing, barrier, status effects and forced movement. Every source of damage goes through hit() or hurt().
import { FLAG } from '../../shared/protocol.js';
import { LIFE } from '../../shared/constants.js';
import { addImpulse } from '../../shared/movement.js';
import { runEffects } from './abilities.js';
import { runHooks } from './items.js';

// Order matters: the first HOSTILE_COUNT are negative, the rest friendly.
export const STATUS_IDS = ['burn', 'poison', 'bleed', 'chill', 'stun', 'root', 'vuln', 'weak', 'haste', 'power', 'swift', 'armor', 'regen', 'stealth', 'invuln'];
const HOSTILE_COUNT = 8;
const S = {};
STATUS_IDS.forEach((id, i) => (S[id] = i));
const DEFAULT_POWER = [0.4, 0.25, 0.25, 0.3, 0, 0, 0.2, 0.25, 0.3, 0.25, 0.3, 0.25, 0.5, 0, 0];
const MAX_STACKS = [1, 5, 8, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
const FLAGS = [FLAG.BURN, FLAG.POISON, FLAG.BLEED, FLAG.CHILL, FLAG.STUN, FLAG.ROOT, FLAG.VULN, FLAG.WEAK, FLAG.HASTE, FLAG.POWER, 0, 0, 0, FLAG.STEALTH, FLAG.INVULN];

export const M_STUN = 1 << S.stun;
export const M_ROOT = (1 << S.root) | (1 << S.stun);
export const M_STEALTH = 1 << S.stealth;
export const M_INVULN = 1 << S.invuln;
const M_DOT = (1 << S.burn) | (1 << S.poison) | (1 << S.bleed);
const M_HOSTILE = (1 << HOSTILE_COUNT) - 1;
export const DOT_TICK = 0.5;

export function initStatuses(u) {
  u.st = STATUS_IDS.map(() => ({ t: 0, p: 0, raw: 0, n: 0, tk: 0, src: null, slot: -1 }));
  u.sm = 0;
}
export function clearStatuses(u) {
  for (const s of u.st) {
    s.t = 0;
    s.n = 0;
    s.src = null;
  }
  u.sm = 0;
}
export function clearStatus(u, id) {
  const i = S[id];
  u.st[i].t = 0;
  u.st[i].n = 0;
  u.sm &= ~(1 << i);
}
export function cleanse(u) {
  for (let i = 0; i < HOSTILE_COUNT; i++) if (u.sm & (1 << i)) clearStatus(u, STATUS_IDS[i]);
}
export function hasStatus(u, id) {
  return !!(u.sm & (1 << S[id]));
}
// Also true for something that had the status when it died, so on-kill conditions work.
export function hadStatus(u, id) {
  return hasStatus(u, id) || (u.isPlayer && u.life !== LIFE.ALIVE && !!(u.lastSm & (1 << S[id])));
}
export function statusPower(u, id) {
  const i = S[id];
  return u.sm & (1 << i) ? u.st[i].p : 0;
}
export function stacksLeft(u, id) {
  const i = S[id];
  return u.sm & (1 << i) ? u.st[i].t * u.st[i].n : 0;
}
export function statusFlags(u) {
  let f = 0;
  let m = u.sm;
  for (let i = 0; m; i++, m >>= 1) if (m & 1) f |= FLAGS[i];
  return f;
}
export function speedMul(u) {
  if (!u.sm) return 1;
  let k = 1 + statusPower(u, 'haste');
  k *= 1 - Math.min(0.75, statusPower(u, 'chill'));
  return k;
}

export function isHostile(m, a, u) {
  if (u.team === a.team) return false;
  if (u.isPlayer) return u.life === LIFE.ALIVE ? !u.dropping : u.life === LIFE.DOWNED && !a.isMonster;
  return !u.dead;
}

export function applyStatus(m, u, id, dur, power, src, slot = -1, mul = 1) {
  if (u.isDeploy || u.dead || !(dur > 0) || (u.isPlayer && u.life !== LIFE.ALIVE)) return;
  const i = S[id];
  const hostile = i < HOSTILE_COUNT;
  if (hostile && (u.sm & M_INVULN || u.dropping || u.team === src.team)) return;
  if (id === 'stun' || id === 'root') {
    if (u.cc !== undefined) dur *= u.cc;
    if (u.isPlayer) {
      // Repeated crowd control inside 5 seconds gets shorter each time, so nobody is locked down forever.
      if (m.time - u.ccTime > 5) u.ccCount = 0;
      dur = Math.min(dur, 2.5) * Math.pow(0.5, u.ccCount++);
      u.ccTime = m.time;
      if (dur < 0.1) return;
      m.sendMove(u, 'root', 0, 0, 0, dur, false);
    }
    if (src.isPlayer) m.stats(src, 'stuns', 1);
  } else if (id === 'chill' && src.isPlayer && !(u.sm & (1 << i))) m.stats(src, 'slows', 1);
  if (power < 0) power = DEFAULT_POWER[i];
  const raw = power;
  if ((1 << i) & M_DOT || id === 'regen') power *= src.dmg * (hostile ? mul : 1);
  const s = u.st[i];
  if (!(u.sm & (1 << i))) {
    s.t = 0;
    s.p = 0;
    s.raw = 0;
    s.n = 0;
    s.tk = DOT_TICK;
  }
  u.sm |= 1 << i;
  if (power >= s.p) {
    s.p = power;
    s.raw = raw;
    s.src = src;
    s.slot = slot;
  }
  s.t = Math.max(s.t, dur);
  s.n = Math.min(MAX_STACKS[i], s.n + 1);
  if (i === S.stealth) m.fx('stealth', u.id, u.x, u.y, u.z, u.x, u.y, u.z, 1);
}

// Counts statuses down and applies damage / healing over time.
export function tickStatuses(m, u, dt) {
  for (let i = 0; i < u.st.length; i++) {
    if (!(u.sm & (1 << i))) continue;
    const s = u.st[i];
    s.t -= dt;
    if ((1 << i) & M_DOT || i === S.regen) {
      s.tk -= dt;
      if (s.tk <= 1e-6) {
        s.tk += DOT_TICK;
        if (i === S.regen) healUnit(m, u, s.p * DOT_TICK, s.src);
        else {
          dotOpts.slot = s.slot;
          hurt(m, s.src, u, s.p * s.n * DOT_TICK, dotOpts);
          if (u.dead || u.life === LIFE.DEAD) return;
        }
      }
    }
    if (s.t <= 1e-6) {
      u.sm &= ~(1 << i);
      s.n = 0;
      s.src = null;
      if (i === S.stealth && u.isPlayer) {
        u.stealthEnd = m.time;
        u.ambushUntil = m.time + 1;
      }
    }
  }
}
const dotOpts = { slot: -1, crit: false, dot: true, depth: 1, deploy: false, raw: false };

// One ability hit: multipliers, crit, damage, knockback, on-hit effects and item hooks.
//   c     cast context (see makeCtx)   coef  damage coefficient (0 = effects only)
//   proc  scales item chances          sx/sz where a knockback pushes away from (default: the attacker)
//   tick  true for zones and auras: no on-hit effects, no knockback
export function hit(m, c, u, coef, x, y, z, proc = 1, sx, sz, tick = false) {
  const P = c.P;
  const p = c.p;
  if (u.dead || u.life === LIFE.DEAD || u.sm & M_INVULN || u.dropping || m.frozen) return 0;
  let crit = false;
  let dealt = 0;
  if (coef > 0) {
    let k = c.mul;
    if (P.execute && u.hp < u.maxHp * 0.35) k *= 1 + P.execute;
    if (P.bonusFull && u.hp > u.maxHp * 0.9) k *= 1 + P.bonusFull;
    if (P.bonusSelfLow) k *= 1 + P.bonusSelfLow * (1 - p.hp / p.maxHp);
    if (P.bonusFar || P.bonusClose) {
      const d = Math.hypot(u.x - p.x, u.z - p.z);
      k *= 1 + P.bonusFar * Math.min(1, d / 40) + (d < 5 ? P.bonusClose : 0);
    }
    if (u.sm & M_HOSTILE) for (const id in P.bonus) if (hasStatus(u, id)) k *= 1 + P.bonus[id];
    if (P.ramp && p.isPlayer) {
      let r = p.ramp.get(u.id);
      if (!r) {
        if (p.ramp.size > 24) p.ramp.clear();
        p.ramp.set(u.id, (r = { n: 0, t: -9 }));
      }
      if (m.time - r.t < 3) r.n = Math.min(P.rampMax, r.n + (tick ? 0 : 1));
      else r.n = 0;
      r.t = m.time;
      k *= 1 + P.ramp * r.n;
    }
    if (p.isPlayer) {
      if (!tick && m.rng.chance(p.stats.crit + P.critAdd)) {
        crit = true;
        k *= p.stats.critDmg + P.critMul;
      }
      if (p.ambush && !tick && m.time <= p.ambushUntil) {
        k *= 1 + p.ambush;
        p.ambush = 0;
      }
      const mods = p.hooks.mod;
      for (let i = 0; i < mods.length; i++) k *= mods[i].fn(m, p, u, mods[i].n);
    }
    opts.slot = c.slot;
    opts.crit = crit;
    opts.depth = c.depth;
    opts.deploy = c.deploy;
    dealt = hurt(m, p, u, p.dmg * coef * k * outgoing(p), opts, x, y, z);
    if (dealt < 0) return 0; // blocked
  }
  if (!tick) {
    if (P.knock || P.knockUp) {
      if (P.knock < 0) pullTo(m, u, sx === undefined ? p.x : sx, sz === undefined ? p.z : sz, -P.knock, P.knockUp);
      else knock(m, u, sx === undefined ? p.x : sx, sz === undefined ? p.z : sz, P.knock, P.knockUp);
    }
    if (P.onHit.length) runEffects(m, P.onHit, c, u, x, y, z, { crit });
    if (crit && P.onCrit.length) runEffects(m, P.onCrit, c, u, x, y, z, { crit });
  }
  if (coef > 0 && p.isPlayer) {
    if (crit) m.stats(p, 'crits', 1);
    const ls = p.stats.lifesteal + P.lifesteal;
    if (ls > 0 && dealt > 0) healUnit(m, p, dealt * ls, p);
    if (c.depth === 0 && P.proc * proc > 0) {
      const e = { c, tgt: u, crit, dealt, x, y, z, proc: P.proc * proc, slot: c.slot };
      runHooks(m, p, 'hit', e);
      if (crit) runHooks(m, p, 'crit', e);
    }
  }
  return dealt;
}
const opts = { slot: -1, crit: false, dot: false, depth: 0, deploy: false, raw: false };

function outgoing(p) {
  if (!p.sm) return 1;
  return (1 + statusPower(p, 'power')) * (1 - Math.min(0.8, statusPower(p, 'weak')));
}

// Applies an amount of damage. src may be null (storm). Returns damage dealt, or -1 if it was blocked.
export function hurt(m, src, u, amount, o, x = u.x, y = u.y + 1, z = u.z) {
  if (u.dead || u.life === LIFE.DEAD || m.frozen || !(amount > 0)) return 0;
  const { crit, dot, slot, raw, depth, deploy } = o; // `o` is reused by nested calls, so copy it first
  if (!raw) {
    if (u.sm & M_INVULN || u.dropping) return 0;
    amount *= 1 + statusPower(u, 'vuln');
    const armor = Math.min(0.7, (u.armor || 0) + statusPower(u, 'armor'));
    amount *= 1 - armor;
    if (u.isPlayer && u.life === LIFE.ALIVE && !dot) {
      const g = u.hooks.guard;
      for (let i = 0; i < g.length; i++) {
        amount = g[i].fn(m, u, src, amount, g[i].n);
        if (amount <= 0) return -1;
      }
    }
  }
  const before = u.hp;
  let left = amount;
  if (u.barrier > 0) {
    const b = Math.min(u.barrier, left);
    u.barrier -= b;
    left -= b;
  }
  u.hp -= left;
  const dealt = Math.min(amount, amount - left + before);
  u.lastHurt = m.time;
  if (u.isPlayer) {
    m.stats(u, 'damageTaken', dealt);
    if (u.revive) u.revive = null;
  }
  if (src && src.isPlayer && src !== u) {
    if (u.isPlayer) {
      src.damage += dealt;
      u.hitters.set(src.id, m.time);
      u.lastHitBy = src;
      u.lastHitSlot = deploy ? 4 : slot;
      u.lastHitT = m.time;
    } else m.stats(src, 'monsterDamage', dealt);
    if (dot) m.stats(src, 'dotDamage', dealt);
    src.lastFight = m.time;
  }
  if (u.isPlayer) u.lastFight = m.time;
  m.hitEvent(src, u, dealt, crit ? 'crit' : dot ? 'dot' : '', x, y, z);
  if (u.isMonster && src) u.alert(m, src);
  if (u.hp <= 0) {
    if (u.isMonster) m.killMonster(u, src, slot, depth, deploy);
    else if (u.isDeploy) m.destroyDeploy(u, src);
    else m.fatal(u, src, slot, depth, deploy);
  } else if (u.isPlayer && src) runHooks(m, u, 'hurt', { tgt: src, dealt, dot, slot });
  return dealt;
}

export function healUnit(m, u, amount, src) {
  if (!(amount > 0) || u.dead || (u.isPlayer && u.life !== LIFE.ALIVE)) return 0;
  if (hasStatus(u, 'poison')) amount *= 0.5;
  if (u.isPlayer) amount *= u.stats.healGain;
  const h = Math.min(amount, u.maxHp - u.hp);
  if (h <= 0) return 0;
  u.hp += h;
  if (src && src.isPlayer) {
    m.stats(src, 'healing', h);
    if (src !== u) m.stats(src, 'healingAllies', h);
    if (h >= 1) m.healEvent(src, u, h);
  }
  if (u.isPlayer && h >= 2) runHooks(m, u, 'heal', { tgt: null, dealt: h, slot: -1 });
  return h;
}

export function addBarrier(m, u, amount, src) {
  if (!(amount > 0) || (u.isPlayer && u.life !== LIFE.ALIVE)) return;
  if (u.isPlayer) amount *= u.stats.barrierGain;
  const before = u.barrier;
  u.barrier = Math.min(u.maxHp * 0.75, u.barrier + amount);
  if (src && src.isPlayer) m.stats(src, 'barrier', u.barrier - before);
  if (u.barrier - before > u.maxHp * 0.05) m.fx('barrier', u.id, u.x, u.y, u.z, u.x, u.y, u.z, 1);
}

export function cullUnit(m, src, u, below, slot, depth) {
  if (u.dead || u.boss || u.isDeploy || (u.isPlayer && u.life !== LIFE.ALIVE) || u.sm & M_INVULN || u.hp <= 0) return;
  if (u.hp > u.maxHp * below) return;
  m.fx('cull', src.id, u.x, u.y, u.z, u.x, u.y, u.z, 1.5);
  hurt(m, src, u, u.hp + u.barrier + 1, { slot, crit: true, dot: false, depth: depth + 1, deploy: false, raw: true });
}

// Pushes a unit away from (x, z). Pushes always lift a little, otherwise ground friction eats them.
export function knock(m, u, x, z, v, up = 0) {
  if (u.isDeploy || u.dead || u.sm & M_INVULN || (!v && !up)) return;
  let dx = u.x - x;
  let dz = u.z - z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.05) {
    dx = 1;
    dz = 0;
  } else {
    dx /= d;
    dz /= d;
  }
  const k = 1 / (u.mass || 1);
  push(m, u, dx * v * k, Math.max(up, Math.min(5, v * 0.4)) * Math.min(1, k), dz * v * k);
}

// Drags a unit towards (x, z) without throwing it past the point.
export function pullTo(m, u, x, z, v, up = 0) {
  if (u.isDeploy || u.dead || u.sm & M_INVULN) return;
  const dx = x - u.x;
  const dz = z - u.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.8) return;
  const k = Math.min(v / (u.mass || 1), d * 2) / d;
  push(m, u, dx * k, Math.max(up, 2.5), dz * k);
}

function push(m, u, x, y, z) {
  if (u.isPlayer) m.impulse(u, x, y, z);
  else addImpulse(u, x, y, z);
}

