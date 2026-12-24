// Minimal bot used only while server/game/bots.js does not exist. Same interface: think(dt) fills player.input.
import { BTN, LIFE, CHEST_TYPES } from '../../shared/constants.js';
import { outside } from './storm.js';

export class FallbackBrain {
  constructor(match, player) {
    this.m = match;
    this.p = player;
    this.t = match.rng.next() * 0.3;
    this.goal = null;
    this.goalT = 0;
    this.foe = null;
    this.side = 1;
    this.jumpT = 0;
    this.roll = 0;
  }
  think(dt) {
    const { m, p } = this;
    const i = p.input;
    this.t -= dt;
    this.goalT -= dt;
    this.jumpT -= dt;
    if (this.t <= 0) {
      this.t = 0.25 + m.rng.next() * 0.1;
      this.decide();
    }
    i.btn = 0;
    i.jump = false;
    const f = this.foe;
    if (f && !f.dead && f.life !== LIFE.DEAD && !m.hiddenFrom(f, p)) {
      const ex = f.x - p.x;
      const ez = f.z - p.z;
      const d = Math.hypot(ex, ez) || 1;
      const lead = d / 60;
      i.ax = f.x + (f.vx || 0) * lead + (m.rng.next() - 0.5) * 1.6;
      i.ay = f.y + f.height * 0.55;
      i.az = f.z + (f.vz || 0) * lead + (m.rng.next() - 0.5) * 1.6;
      i.yaw = Math.atan2(ex, ez);
      const P = p.specs[0].P;
      const reach = ['melee', 'cone'].includes(p.specs[0].kind) ? P.range : Math.min(28, (P.range || 20) * 0.7);
      const k = d > reach * 0.85 ? 1 : d < reach * 0.4 && reach > 6 ? -0.8 : 0.1;
      i.mx = (ex / d) * k + (ez / d) * this.side * 0.6;
      i.mz = (ez / d) * k - (ex / d) * this.side * 0.6;
      if (d < reach + 1) i.btn |= BTN.PRIMARY;
      if (this.roll < 0.3 && d < 25) i.btn |= BTN.SECONDARY;
      if (this.roll > 0.75 && d < 20) i.btn |= BTN.SPECIAL;
      if (this.roll > 0.5 && this.roll < 0.6) i.btn |= BTN.UTILITY;
    } else if (this.goal) {
      const ex = this.goal.x - p.x;
      const ez = this.goal.z - p.z;
      const d = Math.hypot(ex, ez) || 1;
      i.yaw = Math.atan2(ex, ez);
      i.ax = this.goal.x;
      i.ay = p.y + 1;
      i.az = this.goal.z;
      if (d < 2) {
        i.mx = i.mz = 0;
        i.btn |= BTN.INTERACT;
        if (!this.goal.hold) this.goalT = Math.min(this.goalT, 0.6);
      } else {
        i.mx = ex / d;
        i.mz = ez / d;
        if (Math.hypot(p.vx, p.vz) < 1.5 && this.jumpT <= 0) {
          i.jump = true;
          this.jumpT = 0.8;
          i.mx += (ez / d) * this.side * 1.5;
          i.mz -= (ex / d) * this.side * 1.5;
        }
      }
    }
  }
  decide() {
    const { m, p } = this;
    this.roll = m.rng.next();
    if (m.rng.chance(0.15)) this.side = -this.side;
    // Loot first: early on only pick fights that are close by.
    this.foe = m.nearestHostile(p, p.x, p.y + 1.5, p.z, m.mode.br ? Math.min(40, 14 + m.time * 0.12) : 60, [], true);
    const s = m.storm;
    if (outside(s, p) || (s.state === 'shrink' && Math.hypot(p.x - s.nx, p.z - s.nz) > s.nr)) {
      if (outside(s, p)) this.foe = null;
      this.goal = { x: s.nx, z: s.nz };
      return;
    }
    for (const q of m.teams[p.team].members) {
      if (q.life === LIFE.DOWNED && Math.hypot(q.x - p.x, q.z - p.z) < 50) {
        this.goal = { x: q.x, z: q.z, hold: true };
        if (Math.hypot(q.x - p.x, q.z - p.z) < 6) this.foe = null;
        return;
      }
    }
    if (this.goal && this.goalT > 0) return;
    this.goalT = 12;
    let best = null;
    let bd = 1e9;
    for (const c of m.world.chests) {
      if (m.opened[c.id] || p.gold < CHEST_TYPES[c.type].cost) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < bd && d < 200) {
        bd = d;
        best = { x: c.x + 1.2, z: c.z };
      }
    }
    if (!best) {
      for (const c of m.camps) {
        if (c.off || !c.alive) continue;
        const d = Math.hypot(c.x - p.x, c.z - p.z) + c.tier * 40;
        if (d < bd) {
          bd = d;
          best = { x: c.x, z: c.z };
        }
      }
    }
    this.goal = best || { x: s.nx + (m.rng.next() - 0.5) * s.nr, z: s.nz + (m.rng.next() - 0.5) * s.nr };
  }
}
