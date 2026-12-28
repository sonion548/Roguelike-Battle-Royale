// Computer players. `new BotBrain(match, player)`; `think(dt)` writes player.input like a human's messages would.
//
//   look()    what it sees and hears, a few times a second: a field of view, line of sight, a chance to miss things
//   decide()  what to do about it: storm > run > revive > fight > keep with the team > loot, camps, resting
//   act       every tick: walk, aim (with lag and error), press buttons
//
// Rules kept on purpose: a brain only acts on what it has seen or heard itself or a teammate called out, it never
// checks whether another player is human, and it uses abilities by kind and numbers (botKit.js), never by name.
// Costs: look and decide are staggered, nothing is allocated per tick, wall-to-wall path searches are capped.
import { BTN, CHEST_TYPES, LIFE } from '../../shared/constants.js';
import { MONSTER_SCALING } from '../../shared/data/index.js';
import { RNG } from '../../shared/rng.js';
import { Nav } from './botNav.js';
import { followUp } from './abilities.js';
import { ATTACK } from './beasts.js';
import { cardValue, itemValue, studyKit } from './botKit.js';
import { M_ROOT, M_STEALTH, M_STUN } from './combat.js';

const BTNS = [BTN.PRIMARY, BTN.SECONDARY, BTN.UTILITY, BTN.SPECIAL];
const CONTACTS = 5;
const FORGET = 9; // seconds until an unseen enemy is no longer worth thinking about
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const dist = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);

// How threatening a player looks: health times damage, a little extra for upgrades.
const power = (u) => (u.hp + u.barrier) * u.dmg * (1 + 0.05 * (u.level - 1));

const contact = () => ({ u: null, first: -99, last: -99, x: 0, y: 0, z: 0, vis: false, ignore: -99 });

// Seconds until the storm reaches a point, judged from the current and the announced next circle.
export function stormEta(s, x, z) {
  const inside = (cx, cz, r) => (x - cx) ** 2 + (z - cz) ** 2 < r * r;
  if (!inside(s.x, s.z, s.r)) return 0;
  const ph = s.phases[s.phase];
  if (!ph) return 0;
  const wait = s.state === 'wait' ? s.t : 0;
  const k0 = s.state === 'wait' ? 0 : 1 - s.t / ph.shrink;
  if (inside(s.nx, s.nz, s.nr)) return wait + (1 - k0) * ph.shrink + 25;
  let a = k0;
  let b = 1;
  for (let i = 0; i < 5; i++) {
    const k = (a + b) / 2;
    if (inside(s.sx + (s.nx - s.sx) * k, s.sz + (s.nz - s.sz) * k, s.sr + (s.nr - s.sr) * k)) a = k;
    else b = k;
  }
  return wait + (a - k0) * ph.shrink;
}

export class BotBrain {
  constructor(match, player) {
    this.m = match;
    this.p = player;
    const r = (this.rng = new RNG(Math.floor(match.rng.next() * 4294967296)));
    // Who this bot is. Skill clusters around the middle, the rest is free.
    this.skill = clamp01((r.next() + r.next() + r.next()) / 3 + (r.next() - 0.5) * 0.35);
    this.aggression = r.next();
    this.caution = r.next();
    this.greed = r.next(); // saves up for better chests
    this.nerve = r.next(); // jumpy, changes direction often
    this.wobble = 1; // how unsteady the hand is (tools/dev/characters.mjs makes some as unsteady as a person)
    this.reaction = 0.62 - 0.36 * this.skill + r.next() * 0.12;

    this.specs = null;
    this.kit = null;
    this.mode = 'go'; // go | fight | flee | revive | rest
    this.lookT = r.next() * 0.35;
    this.mindT = r.next() * 0.4;
    this.contacts = Array.from({ length: CONTACTS }, contact);
    this.prey = contact(); // the monster or enemy machine being fought
    this.foe = null; // the contact (a player) being fought
    this.foeSince = 0;
    this.lastDamage = 0; // our damage total when it last went up during this fight
    this.lastDamageT = 0;
    this.fleeT = 0;
    this.fleeX = 0;
    this.fleeZ = 0;
    this.braveT = 0; // no running away until then

    this.nav = new Nav();
    this.goal = { kind: '', x: 0, z: 0, near: 1.5, id: -1, until: 0, best: 1e9, bestT: 0 };
    this.goalT = 0;
    this.bad = { kind: '', id: -1, until: 0 };
    this.cleared = new Float32Array(match.world.camps.length).fill(-1e3); // when each camp was last seen empty
    this.mate = null; // the downed teammate being helped

    this.yaw = r.next() * 6.283;
    this.aimX = 0;
    this.aimY = 0;
    this.aimZ = 0;
    this.wantX = 0;
    this.wantZ = 0;
    this.aimOf = null;
    this.errA = 0;
    this.errB = 0;
    this.errT = 0;
    this.side = r.chance(0.5) ? 1 : -1;
    this.sideT = 0;
    this.hopT = 1 + r.next() * 3;
    this.dodgeT = 0;
    this.dodgeX = 0;
    this.dodgeZ = 0;
    this.glanceT = r.next() * 4;
    this.glance = 0;
    this.pressT = [0, 0, 0, 0]; // when the bot will next consider a ready ability
    this.useT = 0;
    this.threatened = 0;
    this.hintT = 0;
    this.grudge = 0; // share of our health lost to players lately; stray hits are not an attack
    this.grudgeT = 0;
    this.taken = 0;
    this.dropX = 0;
    this.dropZ = 0;
    this.dropSet = false;
  }

  study() {
    this.specs = this.p.specs;
    this.kit = studyKit(this.p);
    const k = this.kit.main;
    this.ideal = this.kit.melee ? Math.max(1.6, k.reach * 0.72) : Math.min(24, Math.max(6, k.reach * (0.3 + 0.2 * (1 - this.aggression))));
    if (this.kit.slots[0].kind === 'point') this.ideal = 20 + 6 * (1 - this.aggression); // his beasts do the walking: he keeps away
  }

  // ---- falling in ----------------------------------------------------------------------------

  // Called instead of think() while still in the air: glide towards something worth landing at.
  drop() {
    const { m, p } = this;
    const i = p.input;
    if (!this.dropSet) {
      this.dropSet = true;
      const lead = this.leader();
      this.dropX = p.x;
      this.dropZ = p.z;
      if (lead && lead !== p && lead.brain && lead.brain.dropSet) {
        this.dropX = lead.brain.dropX + (this.rng.next() - 0.5) * 8;
        this.dropZ = lead.brain.dropZ + (this.rng.next() - 0.5) * 8;
      } else {
        let best = 0;
        for (const c of m.world.chests) {
          const d = Math.hypot(c.x - p.x, c.z - p.z);
          if (d < 45 && 1.2 - d / 60 + this.rng.next() * 0.4 > best && !this.claimed(c.x, c.z)) {
            best = 1.2 - d / 60;
            this.dropX = c.x;
            this.dropZ = c.z;
          }
        }
        for (const c of m.world.camps) {
          // beside a camp rather than in it, and not on a boss
          const d = Math.hypot(c.x - p.x, c.z - p.z) || 1;
          if (c.tier > 2 || d > 70 || 1.3 - d / 80 + this.rng.next() * 0.4 < best || this.claimed(c.x, c.z)) continue;
          best = 1.3 - d / 80;
          this.dropX = c.x + ((p.x - c.x) / d) * 24;
          this.dropZ = c.z + ((p.z - c.z) / d) * 24;
        }
      }
    }
    const dx = this.dropX - p.x;
    const dz = this.dropZ - p.z;
    const d = Math.sqrt(dx * dx + dz * dz) || 1;
    const k = Math.min(1, d / 6);
    i.mx = (dx / d) * k;
    i.mz = (dz / d) * k;
    i.btn = 0;
    i.jump = false;
    this.yaw = i.yaw = Math.atan2(dx, dz);
    this.faceAlong(i);
  }

  // Is someone else visibly heading for the same landing spot?
  claimed(x, z) {
    for (const q of this.m.players) {
      if (q.team === this.p.team) continue;
      const b = q.brain;
      const tx = b && b.dropSet ? b.dropX : q.x;
      const tz = b && b.dropSet ? b.dropZ : q.z;
      if ((tx - x) ** 2 + (tz - z) ** 2 < 45 * 45) return true;
    }
    return false;
  }

  // ---- drafting ------------------------------------------------------------------------------

  // [which of the three cards to take, which upgrade to give up for it]. Better players choose more consistently.
  choose(offer) {
    if (this.p.specs !== this.specs) this.study();
    let best = [0, 0];
    let bv = -1e9;
    offer.cards.forEach((c, i) => {
      const [value, out] = cardValue(this.p, this.kit, c, !this.m.mode.br);
      const v = value * (1 + (this.rng.next() - 0.5) * (0.6 - 0.4 * this.skill));
      if (v > bv) {
        bv = v;
        best = [i, out];
      }
    });
    return best;
  }

  // ---- senses --------------------------------------------------------------------------------

  note(u, x, y, z, vis) {
    const t = this.m.time;
    let c = null;
    let old = null;
    for (const q of this.contacts) {
      if (q.u === u) c = q;
      if (!old || q.last < old.last) old = q;
    }
    if (!c) {
      if (old === this.foe) return null;
      c = old;
      c.u = u;
      c.first = t;
      c.ignore = -99;
    } else if (t - c.last > 5) c.first = t;
    c.last = t;
    c.x = x;
    c.y = y;
    c.z = z;
    c.vis = vis;
    return c;
  }

  sees(u) {
    const p = this.p;
    return this.m.world.los(p.x, p.y + 1.55, p.z, u.x, u.y + u.height * 0.75, u.z);
  }

  look() {
    const { m, p, rng } = this;
    const t = m.time;
    for (const c of this.contacts) {
      c.vis = false;
      if (c.u && (c.u.life !== LIFE.ALIVE || t - c.last > FORGET || m.byId.get(c.u.id) !== c.u)) {
        c.u = null;
        c.last = -99;
      }
    }
    this.prey.vis = false;
    const sight = 48 + 22 * this.skill;
    const fx = Math.sin(p.yaw);
    const fz = Math.cos(p.yaw);
    const buf = m.grab();
    m.query(p.x, p.z, sight, buf);
    let prey = null;
    let preyV = -1e9;
    const camp = this.goal.kind === 'camp' ? this.goal.id : -1;
    for (let i = 0; i < buf.length; i++) {
      const u = buf[i];
      if (u.team === p.team || u.dead) continue;
      const dx = u.x - p.x;
      const dz = u.z - p.z;
      const d = Math.sqrt(dx * dx + dz * dz) || 0.01;
      if (u.isPlayer) {
        if (u.life !== LIFE.ALIVE || u.dropping || m.hiddenFrom(u, p)) continue;
        const known = this.contactOf(u);
        const front = (dx * fx + dz * fz) / d;
        const loud = t - u.lastAttack < 1;
        if (!known) {
          // Notice: always when close, in view with a chance that falls with distance, by ear when they fight.
          let chance = d < 8 ? 1 : front > -0.1 ? (1.15 - d / sight) * (0.35 + 0.5 * this.skill) * (loud ? 1.6 : 1) : 0;
          if (loud && d < 45 && chance < 0.3) {
            if (rng.chance(0.25)) this.note(u, u.x + (rng.next() - 0.5) * d * 0.4, u.y, u.z + (rng.next() - 0.5) * d * 0.4, false);
            continue;
          }
          if (chance <= 0 || !rng.chance(chance)) continue;
        } else if (front < -0.25 && d > 12 && !loud) continue;
        if (this.sees(u)) this.note(u, u.x, u.y, u.z, true);
        continue;
      }
      if (d > 32) continue;
      // Monsters and machines: whatever is after us first, then the camp we came for.
      let v = -d;
      if (u.isMonster) {
        const mine = u.target && u.target.team === p.team;
        if (u.target === p) v += 14;
        else if (mine) v += 9;
        else if (!u.camp || u.camp.id !== camp) continue;
        v += (1 - u.hp / u.maxHp) * 8;
        if (u === this.prey.u) v += 5;
      } else if (u.isBeast) {
        // a Beastcaller's animal: worth a shot once it comes for us, but its caller is the better answer
        if (d > 18 || !u.prey || u.prey.team !== p.team) continue;
        v += u.prey === p ? 8 : 3;
      } else if (u.isDeploy) {
        if (d > 18 || !(u.P.attack || (u.P.aura && u.P.aura.heal))) continue;
        v -= 4;
      } else continue;
      if (v > preyV) {
        preyV = v;
        prey = u;
      }
    }
    m.free(buf);
    if (prey) {
      const q = this.prey;
      if (q.u !== prey) {
        q.u = prey;
        q.first = t;
      }
      q.vis = this.sees(prey);
      if (q.vis || q.first === t) {
        q.last = t;
        q.x = prey.x;
        q.y = prey.y;
        q.z = prey.z;
      }
    } else if (this.prey.u && (this.prey.u.dead || t - this.prey.last > 3)) this.prey.u = null;

    // Being shot tells you roughly where from.
    if (p.lastHitBy && t - p.lastHitT < 0.6 && p.lastHitBy.life === LIFE.ALIVE && !m.hiddenFrom(p.lastHitBy, p)) {
      const u = p.lastHitBy;
      const c = this.contactOf(u);
      if (!c || !c.vis) {
        const e = dist(u, p) * 0.15;
        this.note(u, u.x + (rng.next() - 0.5) * e, u.y, u.z + (rng.next() - 0.5) * e, this.sees(u));
      }
    }
    // A duel has one opponent in a small arena: you always know roughly where they are.
    if (!m.mode.br && m.phase === 'fight' && t > this.hintT) {
      this.hintT = t + 2.5 + 2 * rng.next();
      for (const u of m.players) {
        if (u.team === p.team || u.fight !== p.fight || u.life !== LIFE.ALIVE || m.hiddenFrom(u, p) || this.contactOf(u)) continue;
        const e = dist(u, p) * 0.3;
        this.note(u, u.x + (rng.next() - 0.5) * e, u.y, u.z + (rng.next() - 0.5) * e, false);
      }
    }
    // Teammates call out what they see.
    const mates = m.teams[p.team].members;
    if (mates.length > 1) {
      for (const q of mates) {
        if (q === p || !q.brain || !q.brain.contacts || q.life !== LIFE.ALIVE || dist(p, q) > 60) continue;
        for (const c of q.brain.contacts) if (c.u && c.vis && !this.contactOf(c.u) && rng.chance(0.4)) this.note(c.u, c.x, c.y, c.z, false);
      }
    }
    this.watchOut();
  }

  contactOf(u) {
    for (const c of this.contacts) if (c.u === u) return c;
    return null;
  }

  // Step out of fire and telegraphed slams, sometimes, after a moment.
  watchOut() {
    const { m, p, rng } = this;
    if (this.dodgeT > 0) return;
    const care = 0.2 + 0.55 * this.skill;
    for (const q of m.zones) {
      if (q.team === p.team || !(q.P.dps > 0 || q.P.dmg > 0)) continue;
      const dx = p.x - q.x;
      const dz = p.z - q.z;
      const r = q.r + 0.6;
      const d2 = dx * dx + dz * dz;
      if (d2 > r * r || (q.delay < 0.35 && !q.active) || !rng.chance(care)) continue;
      const d = Math.sqrt(d2) || 1;
      return this.dodge(dx / d, dz / d, Math.min(0.9, (r - d) / 6 + 0.15));
    }
    const u = this.prey.u;
    if (u && u.isMonster && u.atk && u.atk.r > 1.5 && u.state === 2 && rng.chance(care)) {
      const dx = p.x - u.tx;
      const dz = p.z - u.tz;
      const d = Math.sqrt(dx * dx + dz * dz) || 1;
      if (d < u.atk.r + 0.8) this.dodge(dx / d, dz / d, Math.min(1, (u.atk.r + 1 - d) / 6 + 0.1));
    }
  }
  dodge(x, z, dur) {
    this.dodgeX = x;
    this.dodgeZ = z;
    this.dodgeT = dur;
  }

  // ---- decisions -----------------------------------------------------------------------------

  // 0 in the opening minute, 1 once the match has thinned out: people loot first and fight later.
  heat() {
    const { m } = this;
    if (!m.mode.br) return 1;
    return Math.max(clamp01((m.time - 120) / 420), clamp01((80 - m.storm.r) / 60));
  }

  huntersOf(u) {
    let n = 0;
    for (const q of this.m.players) if (q.brain && q !== this.p && q.team !== this.p.team && q.life === LIFE.ALIVE && q.brain.foe && q.brain.foe.u === u) n++;
    return n;
  }

  // Would this bot like to fight that player? Positive means yes.
  // Share of our health somebody may take before it counts as an attack: two people clearing the same camp in the
  // opening will catch each other with a stray blow.
  slack() {
    return this.m.mode.br && this.m.time < 45 ? 0.34 : 0.12;
  }

  // Early on nobody fights over a camp: whoever sees somebody else nearer to it goes elsewhere.
  contested(x, z, d) {
    if (!this.m.mode.br || this.m.time > 60) return false;
    for (const c of this.contacts) if (c.u && c.vis && c.u.team !== this.p.team && Math.hypot(c.x - x, c.z - z) < Math.min(20, d)) return true;
    return false;
  }

  appetite(c) {
    const { m, p, kit } = this;
    const u = c.u;
    const t = m.time;
    const d = Math.hypot(c.x - p.x, c.z - p.z);
    const heat = this.heat();
    let mine = power(p);
    let theirs = power(u);
    const mates = m.teams[p.team].members;
    if (mates.length > 1) {
      for (const q of mates) if (q !== p && q.life === LIFE.ALIVE && dist(p, q) < 35) mine += power(q) * 0.8;
      for (const q of this.contacts) if (q.u && q.u !== u && q.u.team === u.team && t - q.last < 4) theirs += power(q.u) * 0.8;
    }
    const odds = mine / (mine + theirs);
    let w = (this.aggression - 0.52) * 1.2 + Math.min(0.22, (odds - 0.5) * 2.4);
    // The fewer are left the more careful people get, until the last circle forces the issue.
    if (m.mode.br) w += 1.1 * clamp01((60 - m.storm.r) / 40) - (1 - m.teamsLeft / m.totalTeams);
    else w += 2;
    // The opening: leave people alone unless they are in the way.
    const far = m.mode.br ? (t < 45 ? 12 : 14 + 30 * heat) : 200;
    if (d > far) w -= 0.15 + (d - far) / 14;
    if (m.mode.br && t < 45) w -= d > 12 ? 2 : 0.7;
    if (this.grudge > this.slack() && p.lastHitBy === u && t - p.lastHitT < 4) w += 0.45;
    if (this.foe === c) {
      w += 0.3;
      if (u.hp < u.maxHp * 0.4) w += 0.3;
      // Getting away: most people have something better to do than run after them.
      if (d > 9 && ((u.vx * (c.x - p.x) + u.vz * (c.z - p.z)) / d > 3.5 || t - this.lastDamageT > 3)) w -= (0.3 + 0.6 * (1 - this.aggression)) * (1.2 - heat);
    } else if (m.teamsLeft > 4) {
      // Somebody else's fight. Most people keep out of it until it is over.
      const n = this.huntersOf(u);
      if (n) w -= n * (0.95 - 0.5 * this.aggression * heat);
    }
    for (const q of mates) if (q !== p && q.life === LIFE.ALIVE && q.brain && q.brain.foe && q.brain.foe.u === u) w += 0.4;
    if (t < c.ignore) w -= 1.2;
    if (!c.vis) w -= 0.1 * (t - c.last);
    if (kit.melee && d > 25) w -= 0.25;
    return w;
  }

  decide() {
    const { m, p, rng } = this;
    const t = m.time;
    if (p.damage > this.lastDamage) {
      this.lastDamage = p.damage;
      this.lastDamageT = t;
    }
    const lost = p.rec.damageTaken - this.taken;
    this.taken = p.rec.damageTaken;
    this.grudge *= Math.exp((this.grudgeT - t) / 5);
    this.grudgeT = t;
    if (lost > 0 && t - p.lastHitT < 0.6) this.grudge += (lost / p.maxHp) * (p.lastHitSlot === 4 ? 0.4 : 1);
    // --- enemies
    let best = null;
    let bw = 0;
    let threat = null;
    let td = 1e9;
    for (const c of this.contacts) {
      if (!c.u || c.u.life !== LIFE.ALIVE) continue;
      if (t - c.first < this.reaction) continue; // still registering what they see
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (c.vis && d < td) {
        td = d;
        threat = c;
      }
      const w = this.appetite(c);
      if (w > bw) {
        bw = w;
        best = c;
      }
    }
    const attacked = this.grudge > this.slack();
    const hurtBy = attacked && p.lastHitBy && t - p.lastHitT < 3 ? this.contactOf(p.lastHitBy) : null;
    const hp = (p.hp + p.barrier) / p.maxHp;
    this.threatened = threat ? td : 1e9;

    // --- the storm
    const s = m.stormOf(p);
    const eta = stormEta(s, p.x, p.z);
    const toSafe = Math.max(0, Math.hypot(p.x - s.nx, p.z - s.nz) - s.nr * 0.8);
    const lateBy = toSafe / 7.5 + 5 + 16 * this.caution - eta;
    const inStorm = eta <= 0;

    // --- run?
    if (this.mode === 'flee') {
      if (t > this.fleeT || (!threat && t > this.fleeT - 2.5)) {
        this.mode = 'go';
        this.braveT = t + 5;
        this.goal.kind = '';
      } else if (td < 5 && t > this.fleeT - 4 && !m.world.isSwimming(p.x, p.z)) {
        this.mode = 'go'; // caught: turn and fight
        this.braveT = t + 8;
      } else {
        // Keep turning away from whoever is chasing.
        if (hurtBy && rng.chance(0.3)) {
          const until = this.fleeT;
          this.flee(hurtBy, 4);
          this.fleeT = Math.max(until, this.fleeT);
        }
        return;
      }
    }
    // Whoever is hurting us comes first: get away from them or answer, never ignore it.
    const scare = hurtBy || (threat && this.foe === threat ? threat : null);
    if (scare && m.mode.br && t > this.braveT && s.r > 45) {
      const odds = power(p) / (power(p) + power(scare.u));
      const limit = 0.24 + 0.28 * this.caution;
      const outmatched = (hp < limit && odds < 0.48) || (odds < 0.3 + 0.08 * this.caution && !this.foe);
      if (outmatched) {
        if (rng.chance(0.8)) return this.flee(scare, 5 + rng.next() * 4);
        this.braveT = t + 6;
      }
    }
    if (hurtBy && !best) {
      // Not looking for a fight: in the opening walk away from it, later shoot back.
      if (m.mode.br && t > this.braveT && rng.chance(0.75 - 0.6 * this.heat() - 0.3 * this.aggression)) return this.flee(hurtBy, 3 + rng.next() * 2);
      best = hurtBy;
    }

    // --- a teammate is down
    this.mate = this.downedMate(threat, td);
    if (this.mate && !(inStorm && this.mate.bleedT > 15 && hp < 0.4)) {
      this.setFoe(null);
      this.mode = 'revive';
      return;
    }

    // --- fight
    if (best && inStorm && lateBy > 6 && Math.hypot(best.x - p.x, best.z - p.z) > 14) best = null;
    if (best) {
      // Give up on someone who cannot be caught or hit.
      if (this.foe === best && t - Math.max(this.foeSince, this.lastDamageT) > 9 + 5 * this.aggression && m.mode.br && hurtBy !== best) {
        best.ignore = t + 14;
        best = null;
      }
    }
    this.setFoe(best);
    if (best) {
      this.mode = 'fight';
      return;
    }

    // --- monsters at our heels
    const q = this.prey;
    const lead = this.leader();
    const behind = lead && lead !== p && dist(lead, p) > 42; // the team has moved on: leave the monsters and catch up
    if (q.u && !q.u.dead && lateBy < 3 && !behind) {
      const d = Math.hypot(q.u.x - p.x, q.u.z - p.z);
      const chased = q.u.target === p && d < 14;
      if (chased || this.goal.kind === 'camp' || (q.u.isDeploy && d < 14) || (q.u.target && q.u.target.team === p.team && d < 24)) {
        if (hp < 0.28 && m.mode.br && t > this.braveT && !q.u.isDeploy) return this.flee(q, 5);
        this.mode = 'fight';
        return;
      }
    }

    // --- everything else is a place to be
    this.mode = 'go';
    if (lateBy > 0) {
      if (this.goal.kind !== 'storm' || (this.goal.x - s.nx) ** 2 + (this.goal.z - s.nz) ** 2 > s.nr * s.nr) this.rotate();
      return;
    }
    if (lead && lead !== p) {
      const d = dist(lead, p);
      if (d > (this.goal.kind === 'team' ? 12 : 34)) return this.setGoal('team', lead.x, lead.z, 7, lead.id, 3);
    }
    if (this.goal.kind && this.goalValid()) return;
    if (t >= this.goalT) {
      this.goalT = t + 0.8 + rng.next() * 0.5;
      this.pickGoal();
    }
  }

  setFoe(c) {
    if (c !== this.foe) {
      this.foe = c;
      this.foeSince = this.lastDamageT = this.m.time;
      if (c) this.nav.reset();
    }
  }

  flee(from, secs) {
    const { p, m, rng } = this;
    this.mode = 'flee';
    this.setFoe(null);
    this.fleeT = m.time + secs;
    let dx = p.x - from.x;
    let dz = p.z - from.z;
    const d = Math.sqrt(dx * dx + dz * dz) || 1;
    const s = m.stormOf(p);
    const sx = s.nx - p.x;
    const sz = s.nz - p.z;
    const sd = Math.sqrt(sx * sx + sz * sz) || 1;
    const edge = clamp01((sd - s.nr * 0.5) / Math.max(20, s.nr)); // do not run into the storm
    dx = dx / d + (sx / sd) * edge * 1.2;
    dz = dz / d + (sz / sd) * edge * 1.2;
    const l = Math.sqrt(dx * dx + dz * dz) || 1;
    // Of a few ways out take one that puts something solid in between, and away from the others in sight.
    let best = -1e9;
    for (let k = 0; k < 5; k++) {
      const a = (k - 2) * 0.55 + (rng.next() - 0.5) * 0.3;
      const ux = (dx * Math.cos(a) - dz * Math.sin(a)) / l;
      const uz = (dx * Math.sin(a) + dz * Math.cos(a)) / l;
      const x = p.x + ux * 13;
      const z = p.z + uz * 13;
      const y = m.world.heightAt(x, z);
      let v = -Math.abs(a) * 0.35 - Math.max(0, y - p.y) * 0.06 + rng.next() * 0.2;
      if (!m.world.los(from.x, from.y + 1.5, from.z, x, y + 1.2, z)) v += 1;
      for (const c of this.contacts) if (c.u && c !== from && (c.x - x) ** 2 + (c.z - z) ** 2 < 400) v -= 0.5;
      if (v > best) {
        best = v;
        this.fleeX = p.x + ux * 45;
        this.fleeZ = p.z + uz * 45;
        if (v > 0.6) {
          this.fleeX = p.x + ux * 24;
          this.fleeZ = p.z + uz * 24;
        }
      }
    }
    this.nav.reset();
  }

  // ---- team ----------------------------------------------------------------------------------

  // Bots gather around a human teammate if there is one, otherwise around the first one alive.
  leader() {
    const mates = this.m.teams[this.p.team].members;
    if (mates.length < 2) return null;
    let first = null;
    for (const q of mates) {
      if (q.life !== LIFE.ALIVE || q.left) continue;
      if (q.human) return q;
      if (!first) first = q;
    }
    return first;
  }

  downedMate(threat, td) {
    const { m, p } = this;
    const mates = m.teams[p.team].members;
    if (mates.length < 2) return null;
    let best = null;
    let bd = 70;
    for (const q of mates) {
      if (q.life !== LIFE.DOWNED) continue;
      const d = dist(p, q);
      if (d / 8 + 4 > q.bleedT || d >= bd) continue;
      // The nearest helper goes, the others keep covering.
      let closer = false;
      for (const o of mates) if (o !== p && o !== q && o.brain && o.life === LIFE.ALIVE && o.brain.mate === q && dist(o, q) < d + 2) closer = true;
      if (closer) continue;
      best = q;
      bd = d;
    }
    if (!best) return null;
    // Under fire: shoot back first, unless the revive is nearly done or time is running out.
    if (threat && td < 26 && best.reviveP < 0.55 && best.bleedT > 9 && (this.mode !== 'revive' || m.time - this.p.lastHurt < 1.2)) return null;
    return best;
  }

  // ---- places to go --------------------------------------------------------------------------

  setGoal(kind, x, z, near, id = -1, secs = 45) {
    const g = this.goal;
    g.kind = kind;
    g.x = x;
    g.z = z;
    g.near = near;
    g.id = id;
    g.until = this.m.time + secs;
    g.best = 1e9;
    g.bestT = this.m.time;
    this.nav.reset();
  }

  goalValid() {
    const { m, p, goal: g } = this;
    const t = m.time;
    if (t > g.until) return false;
    const d = Math.hypot(g.x - p.x, g.z - p.z);
    if (d < g.best - 2) {
      g.best = d;
      g.bestT = t;
    }
    if (d > g.near && (t - g.bestT > 11 || this.nav.stuck > 5)) {
      this.bad.kind = g.kind;
      this.bad.id = g.id;
      this.bad.until = t + 40;
      return false;
    }
    switch (g.kind) {
      case 'chest':
        return !m.opened[g.id] && p.gold >= CHEST_TYPES[m.world.chests[g.id].type].cost;
      case 'camp': {
        const c = m.camps[g.id];
        if (this.contested(g.x, g.z, d)) {
          this.bad.kind = 'camp';
          this.bad.id = g.id;
          this.bad.until = t + 30;
          return false;
        }
        if (d > 34) return true;
        if (c.alive > 0 && !c.off) return p.hp > p.maxHp * 0.3;
        this.cleared[g.id] = t;
        return false;
      }
      case 'pickup':
        return d > 1 && m.pickups.some((k) => k.id === g.id);
      case 'rest':
        return p.hp < p.maxHp * 0.92;
      case 'team': {
        const lead = this.leader();
        return !!lead && dist(lead, p) > 11;
      }
      default:
        return d > g.near + 1;
    }
  }

  // Into the next circle: not all to the middle, and not all to the same edge.
  rotate() {
    const { m, p, rng } = this;
    const s = m.stormOf(p);
    const lead = this.leader();
    if (lead && lead !== p && lead.brain && lead.brain.goal.kind === 'storm') {
      const g = lead.brain.goal;
      return this.setGoal('storm', g.x + (rng.next() - 0.5) * 10, g.z + (rng.next() - 0.5) * 10, 6, -1, 40);
    }
    const a = Math.atan2(p.x - s.nx, p.z - s.nz) + (rng.next() - 0.5) * 1.6;
    const r = s.nr * (0.15 + 0.6 * rng.next());
    this.setGoal('storm', s.nx + Math.sin(a) * r, s.nz + Math.cos(a) * r, Math.min(10, 2 + s.nr * 0.2), -1, 40);
  }

  campWorth(c) {
    // Expected seconds and health it costs, from what the monsters are and how hard we hit.
    const { m, p, kit } = this;
    let hp = 0;
    let hurt = 0;
    let pay = 0;
    const min = m.time / 60;
    const mates = m.teams[p.team].members;
    let helpers = 1;
    for (const q of mates) if (q !== p && q.life === LIFE.ALIVE && dist(p, q) < 45) helpers++;
    for (const u of c.members) {
      if (u.dead) continue;
      hp += u.maxHp;
      const a = u.def.attacks[0];
      hurt += (a.dmg * (a.count ? 1.5 : 1)) / a.cd;
      pay += u.def.xp + u.def.gold * 1.3;
    }
    if (!hp) return 0;
    const secs = 3 + hp / Math.max(5, kit.dps * p.dmg * p.hunt * 0.55 * helpers);
    const loss = (hurt * (1 + MONSTER_SCALING.dmgPerMin * min) * secs * 0.42) / helpers / (p.hp + p.maxHp * 0.04 * kit.heal * secs * 0.2);
    this.campSecs = secs;
    if (loss > 0.42 + 0.25 * this.aggression) return 0;
    return pay * (1 - loss * 0.7);
  }

  pickGoal() {
    const { m, p, rng } = this;
    const t = m.time;
    const s = m.stormOf(p);
    const lead = this.leader();
    const follow = lead && lead !== p ? lead : null;
    const human = follow && follow.human ? follow : null;
    const speed = 8.6;
    const hp = p.hp / p.maxHp;
    let best = 0;
    let kind = '';
    let gx = 0;
    let gz = 0;
    let id = -1;
    let near = 1.5;
    const consider = (k, x, z, value, work, nr, i) => {
      if (this.bad.kind === k && this.bad.id === i && t < this.bad.until) return;
      if (follow && Math.hypot(x - follow.x, z - follow.z) > (human ? 24 : 30)) return;
      const d = Math.hypot(x - p.x, z - p.z);
      const travel = d / speed;
      let v = (value / (travel + work + 4)) * (0.8 + rng.next() * 0.4);
      if (v <= best) return;
      const eta = stormEta(s, x, z);
      const out = Math.max(0, Math.hypot(x - s.nx, z - s.nz) - s.nr * 0.8) / 7.5;
      if (eta < travel + work + out + 4 + 8 * this.caution) return;
      // Someone dangerous was seen there.
      for (const c of this.contacts) if (c.u && Math.hypot(c.x - x, c.z - z) < 28) v *= power(c.u) > power(p) * 0.9 ? 0.4 : 0.8;
      if (v <= best) return;
      best = v;
      kind = k;
      gx = x;
      gz = z;
      near = nr;
      id = i;
    };

    for (const c of m.world.chests) {
      if (m.opened[c.id]) continue;
      const type = CHEST_TYPES[c.type];
      if (p.gold < type.cost) continue;
      const d2 = (c.x - p.x) ** 2 + (c.z - p.z) ** 2;
      if (d2 > 170 * 170) continue;
      if (human && human.gold >= type.cost && dist(human, c) < 14) continue; // theirs
      // Savers skip the cheap ones when they nearly have enough for a big one.
      const save = c.type === 0 && p.gold > 38 && this.greed > 0.6 ? 0.5 : 1;
      consider('chest', c.x, c.z, [95, 170, 330][c.type] * save, 1, 2.3, c.id);
    }
    for (const k of m.pickups) {
      const d2 = (k.x - p.x) ** 2 + (k.z - p.z) ** 2;
      if (d2 > 45 * 45 || (human && dist(human, k) < 10)) continue;
      if (k.group && k.team !== p.team && t < k.free) continue; // paid for by somebody else
      consider('pickup', k.x, k.z, 70 * itemValue(this.kit, k.item, false), 0, 0.4, k.id);
    }
    if (hp > 0.45) {
      for (const c of m.camps) {
        if (c.off || t - this.cleared[c.id] < 95) continue;
        const d = Math.hypot(c.x - p.x, c.z - p.z);
        if (d > 210) continue;
        if (d < 34 && c.alive <= 0) {
          this.cleared[c.id] = t; // plain to see from here
          continue;
        }
        const pay = c.alive > 0 ? this.campWorth(c) : 70; // walking to a camp someone else emptied is an honest mistake
        if (pay > 0) consider('camp', c.x, c.z, pay * (hp > 0.7 ? 1 : 0.6) * (p.level >= 14 ? 0.7 : 1), c.alive > 0 ? this.campSecs : 8, this.kit.melee ? 6 : 9, c.id);
      }
    }
    if (hp < 0.8 && this.threatened > 40) consider('rest', p.x, p.z, (0.85 - hp) * 260, 4, 2, 0);

    if (kind) return this.setGoal(kind, gx, gz, near, id, kind === 'camp' ? 70 : kind === 'rest' ? 14 : 40);
    // Nothing worth it: stay with the leader, or prowl the next circle, towards noise if this one likes trouble.
    if (follow) {
      const a = rng.next() * 6.283;
      return this.setGoal('walk', follow.x + Math.sin(a) * 9, follow.z + Math.cos(a) * 9, 2, -1, 4);
    }
    if (rng.next() < this.heat() * (0.4 + this.aggression)) {
      for (const c of this.contacts) if (c.u && t > c.ignore) return this.setGoal('walk', c.x, c.z, 8, -1, 12);
    }
    const a = rng.next() * 6.283;
    const r = Math.sqrt(rng.next()) * s.nr * 0.8;
    this.setGoal('walk', s.nx + Math.sin(a) * r, s.nz + Math.cos(a) * r, 5, -1, 14);
  }

  // ---- every tick ----------------------------------------------------------------------------

  think(dt) {
    const { m, p } = this;
    const i = p.input;
    if (p.specs !== this.specs) this.study();
    this.lookT -= dt;
    if (this.lookT <= 0) {
      this.lookT = (this.mode === 'fight' || this.mode === 'flee' ? 0.17 : 0.34) + this.rng.next() * 0.08;
      this.look();
    }
    this.mindT -= dt;
    if (this.mindT <= 0) {
      this.mindT = 0.26 + this.rng.next() * 0.14;
      this.decide();
    }
    i.btn = 0;
    i.jump = false;
    i.mx = i.mz = 0;
    if (p.sm & M_STUN) return;
    if (this.dodgeT > 0) this.dodgeT -= dt;
    if (this.mode === 'fight') {
      const c = this.foe && this.foe.u ? this.foe : this.prey.u ? this.prey : null;
      if (c) this.fight(c, dt);
      else this.travel(dt);
    } else if (this.mode === 'flee') this.run(dt);
    else if (this.mode === 'revive') this.help(dt);
    else this.travel(dt);
  }

  faceAlong(i) {
    const { p } = this;
    i.pitch = 0;
    i.ax = p.x + Math.sin(i.yaw) * 20;
    i.ay = p.y + 1.3;
    i.az = p.z + Math.cos(i.yaw) * 20;
    this.aimX = i.ax;
    this.aimY = i.ay;
    this.aimZ = i.az;
    this.aimOf = null;
  }
  turnTo(yaw, dt, rate = 9) {
    let d = yaw - this.yaw;
    d -= Math.round(d / 6.28319) * 6.28319;
    this.yaw += d * Math.min(1, dt * rate);
    if (this.yaw > 3.1416) this.yaw -= 6.28319;
    else if (this.yaw < -3.1416) this.yaw += 6.28319;
  }

  travel(dt) {
    const { m, p, goal: g } = this;
    const i = p.input;
    this.selfCare();
    if (!g.kind) {
      i.yaw = this.yaw;
      return this.faceAlong(i);
    }
    let gx = g.x;
    let gz = g.z;
    if (g.kind === 'team') {
      const lead = m.byId.get(g.id);
      if (lead) {
        gx = lead.x;
        gz = lead.z;
      }
    }
    const there = this.nav.steer(m, p, gx, gz, dt, this.rng, g.near);
    i.mx = this.nav.mx;
    i.mz = this.nav.mz;
    i.jump = this.nav.jump;
    if (g.kind === 'chest' && (g.x - p.x) ** 2 + (g.z - p.z) ** 2 < 2.8 * 2.8) i.btn |= BTN.INTERACT;
    if (this.dodgeT > 0) {
      i.mx = this.dodgeX;
      i.mz = this.dodgeZ;
    }
    // Look where you walk, and over your shoulder now and then.
    this.glanceT -= dt;
    if (this.glanceT <= 0) {
      this.glanceT = this.glance ? 2.5 + this.rng.next() * 5 : 0.7;
      this.glance = this.glance ? 0 : (this.rng.next() - 0.5) * 4;
    }
    if (there) this.turnTo(this.yaw + dt * 1.2 * this.side, dt);
    else this.turnTo(Math.atan2(i.mx, i.mz) + this.glance, dt, 7);
    i.yaw = this.yaw;
    this.faceAlong(i);
    // Hurry with a movement ability when the storm is on us or the way is long.
    if (!there && g.kind === 'storm' && stormEta(m.stormOf(p), p.x, p.z) <= 0) this.leapAlong(i.mx, i.mz);
  }

  run(dt) {
    const { m, p } = this;
    const i = p.input;
    if (this.nav.steer(m, p, this.fleeX, this.fleeZ, dt, this.rng, 3)) this.fleeT = Math.min(this.fleeT, m.time + 0.5);
    i.mx = this.nav.mx;
    i.mz = this.nav.mz;
    i.jump = this.nav.jump;
    // Weave a little.
    this.sideT -= dt;
    if (this.sideT <= 0) {
      this.sideT = 0.5 + this.rng.next();
      this.side = -this.side;
    }
    const w = 0.35 * this.skill * this.side;
    const { mx, mz } = i;
    i.mx = mx + mz * w;
    i.mz = mz - mx * w;
    this.turnTo(Math.atan2(i.mx, i.mz), dt, 10);
    i.yaw = this.yaw;
    this.faceAlong(i);
    this.selfCare(true);
    if (this.threatened < 25) this.leapAlong(mx, mz);
  }

  help(dt) {
    const { m, p } = this;
    const i = p.input;
    const q = this.mate;
    if (!q || q.life !== LIFE.DOWNED) {
      this.mode = 'go';
      return;
    }
    const d = dist(p, q);
    if (d > 2 || Math.abs(q.y - p.y) > 2.5) {
      this.nav.steer(m, p, q.x, q.z, dt, this.rng, 1.4);
      i.mx = this.nav.mx;
      i.mz = this.nav.mz;
      i.jump = this.nav.jump;
    }
    if (d < 2.8) i.btn |= BTN.INTERACT;
    else if (d > 14) this.leapAlong(i.mx, i.mz);
    this.turnTo(Math.atan2(q.x - p.x, q.z - p.z), dt);
    i.yaw = this.yaw;
    this.faceAlong(i);
    this.selfCare();
  }

  // ---- abilities -----------------------------------------------------------------------------

  ready(s) {
    const p = this.p;
    if ((s === 1 || s === 3) && p.hushT >= this.m.time) return false;
    if (p.charges[s] < 1 && !followUp(p, s, this.m.time)) {
      this.pressT[s] = 0;
      return false;
    }
    // A cooldown that has just come back is noticed after a moment.
    if (this.pressT[s] === 0) this.pressT[s] = this.m.time + this.rng.next() * (1.3 - 0.9 * this.skill);
    return this.m.time >= this.pressT[s];
  }

  // Movement ability along a direction (escape, rotation, reaching a teammate).
  // Is it time to press a spent ability a second time? Either to set off a charged-up buff while somebody is in reach,
  // or to call a machine over that was left behind.
  again(s, gap) {
    const { m, p } = this;
    const P = p.specs[s].P;
    if (P.press) {
      if (gap > P.endR * 0.8 + P.endStep) return false;
      for (const a of p.auras) if (!a.e && a.c.slot === s && a.t > 0.4 && a.left < P.dur * 0.35) return true;
    } else if (P.swaps > 0) {
      // Trades places with the shadow: to get at an enemy it stands next to, or away from one.
      const u = this.foe && this.foe.u;
      const near = !!this.kit && this.kit.melee;
      if (u) for (const d of m.deploys) if (!d.dead && d.owner === p && d.c.slot === s && d.age > 1 && (d.swapped || 0) < P.swaps) {
        const there = dist(d, u);
        if (near && gap > 6 && there < 4 && p.hp > p.maxHp * 0.4) return true;
        if (p.hp < p.maxHp * 0.35 && gap < 5 && there > gap + 6) return true;
      }
    } else if (P.break && this.foe && this.foe.u) {
      // set off when an enemy stands in the blast and most of the healing is done
      for (const d of m.deploys) if (!d.dead && d.owner === p && d.c.slot === s && d.age > 4 && dist(d, this.foe.u) < 6) return true;
    } else if (P.calls > 0 && gap < 22) {
      for (const d of m.deploys) if (!d.dead && d.owner === p && d.c.slot === s && d.age > 2 && (d.called || 0) < P.calls && dist(d, p) > 11) return true;
    }
    return false;
  }

  leapAlong(x, z) {
    const { p } = this;
    if (p.sm & M_ROOT || p.dash || (x === 0 && z === 0)) return false;
    for (const k of this.kit.slots) {
      if (!k.move || !this.ready(k.slot) || (k.slot !== 2 && p.lock > 0)) continue;
      const i = p.input;
      i.mx = x;
      i.mz = z;
      i.ax = this.aimX = p.x + x * (k.move + 4);
      i.az = this.aimZ = p.z + z * (k.move + 4);
      i.ay = this.aimY = this.m.world.groundAt(i.ax, i.az, p.y + 3) + 0.5;
      i.btn |= BTNS[k.slot];
      this.pressT[k.slot] = this.m.time + 0.6;
      return true;
    }
    return false;
  }

  // Healing, shields and cover for ourselves and friends outside of shooting range.
  selfCare(running = false) {
    const { m, p } = this;
    // on the run his fighters are worth more at his side
    if (running && p.pack && !(p.btnWas & BTN.RELOAD) && p.pack.members.some((q) => q.unit && q.unit.order === ATTACK && dist(q.unit, p) > 14)) p.input.btn |= BTN.RELOAD;
    if (p.deck && p.deck.reload <= 0 && p.deck.left.length < p.deck.all.length * 0.6) p.input.btn |= BTN.RELOAD;
    if (m.time < this.useT || p.lock > 0) return;
    this.useT = m.time + 0.35;
    const hp = p.hp / p.maxHp;
    if (this.helpMate()) return;
    for (const k of this.kit.slots) {
      if (!this.ready(k.slot) || (k.breaks && m.time - p.lastHurt < 0.7)) continue;
      const helps = k.heal > 0.8 && (hp < 0.6 || this.friendHurt(k, 0.55));
      const hides = running && (k.stealth || (k.guard > 1 && this.threatened < 18) || (k.trap && this.threatened < 16));
      if (!(helps || hides) || (k.offense && !k.deploy && !k.self && helps && !hides)) continue;
      if (k.move && !k.heal) continue;
      this.press(k, p.x + Math.sin(this.yaw) * 1.5, p.y, p.z + Math.cos(this.yaw) * 1.5);
      return;
    }
  }
  // ---- Beastcaller ----
  // The button goes up for a moment when a beast that could fight does not go for this enemy: only a new click sends it.
  pointAnew(u) {
    const { p, m } = this;
    if (!p.pack || this.kit.slots[0].kind !== 'point' || m.time < (this.pointT || 0)) return false;
    if (!p.pack.members.some((q) => q.unit && q.unit.def.role === 'attack' && !q.unit.job && q.unit.prey !== u)) return false;
    if (p.btnWas & BTN.PRIMARY) return true; // let go first
    this.pointT = m.time + 0.9 - 0.4 * this.skill;
    return false;
  }
  // Is a den worth it: beasts have fallen, or are about to?
  packWeak() {
    let n = 0;
    for (const q of this.p.pack.members) n += q.unit ? (q.unit.hp < q.unit.maxHp * 0.5 ? 0.6 : 0) : q.back > this.m.time + 2 ? 1 : 0;
    return n >= 0.6;
  }
  // Abilities that go to the teammate under the crosshair: to one who is worse off than we are.
  helpMate() {
    const { m, p } = this;
    if (m.teams[p.team].members.length < 2) return false;
    for (const k of this.kit.slots) {
      if (!k.mate || !this.ready(k.slot) || (k.slot !== 2 && p.lock > 0)) continue;
      for (const q of m.teams[p.team].members) {
        if (q === p || q.life !== LIFE.ALIVE || q.dropping || dist(p, q) > k.mate - 1) continue;
        const hp = q.hp / q.maxHp;
        const hurt = m.time - q.lastHurt < 1.2;
        if (hp > (k.move ? 0.35 : 0.65) || hp > p.hp / p.maxHp || (k.breaks ? hurt : !hurt)) continue;
        if (!m.world.los(p.x, p.y + 1.5, p.z, q.x, q.y + 1.2, q.z)) continue;
        this.press(k, q.x, q.y + 0.9, q.z);
        return true;
      }
    }
    return false;
  }
  friendHurt(k, below) {
    if (!k.ally && !k.heal) return false;
    const { p } = this;
    for (const q of this.m.teams[p.team].members) if (q !== p && q.life === LIFE.ALIVE && q.hp < q.maxHp * below && dist(p, q) < Math.max(6, k.ally)) return true;
    return false;
  }

  press(k, x, y, z) {
    const i = this.p.input;
    i.btn |= BTNS[k.slot];
    i.ax = x;
    i.ay = y;
    i.az = z;
    this.pressT[k.slot] = this.m.time + 0.3;
  }

  // ---- fighting ------------------------------------------------------------------------------

  fight(c, dt) {
    const { m, p, kit, rng } = this;
    const i = p.input;
    const u = c.u;
    const t = m.time;
    if (c.vis && u.isPlayer && m.hiddenFrom(u, p)) c.vis = false;
    // Believed position: the real one only while in sight.
    if (c.vis) {
      c.x = u.x;
      c.y = u.y;
      c.z = u.z;
    }
    const dx = c.x - p.x;
    const dz = c.z - p.z;
    const d = Math.sqrt(dx * dx + dz * dz) || 0.01;
    const nx = dx / d;
    const nz = dz / d;

    this.aim(c, u, d, nx, nz, dt);
    this.turnTo(Math.atan2(this.aimX - p.x, this.aimZ - p.z), dt, 16);
    i.yaw = this.yaw;
    i.ax = this.aimX;
    i.ay = this.aimY;
    i.az = this.aimZ;
    i.pitch = Math.atan2(this.aimY - p.y - 1.3, d);

    // --- feet
    let ideal = this.ideal;
    for (const a of p.auras) if (a.c.P.r > 0 && a.c.P.dps > 0) ideal = Math.min(ideal, a.c.P.r * 0.6);
    if (u.isMonster && !kit.melee) ideal = Math.min(ideal, 14);
    // Hit or Stand goes off around him: walk in while it is ready or running
    if (p.luck && kit.slots[3].kind === 'stand' && u.isPlayer && (p.luck.stand || (d < 14 && p.charges[3] > 0 && p.hp > p.maxHp * 0.4))) ideal = Math.min(ideal, 4.5);
    // A secondary that only reaches a few metres: go in while it is ready and health allows, then back out
    const near = kit.slots[1];
    this.dive = !kit.melee && near.offense && near.reach < 11 && ['cone', 'nova', 'melee'].includes(near.kind) && p.charges[1] > 0 && p.hp > p.maxHp * 0.4 && d < 20;
    if (this.dive) ideal = Math.min(ideal, near.reach * 0.7);
    const gap = d - (u.radius - 0.5);
    this.sideT -= dt;
    if (this.sideT <= 0) {
      this.sideT = 0.4 + rng.next() * (1.7 - this.nerve);
      if (rng.chance(0.62)) this.side = -this.side;
      this.still = rng.chance(0.28 * (1 - this.skill));
    }
    if (!c.vis && t - c.last > 0.3) {
      // Lost sight: go and look where they were last seen.
      if (this.nav.steer(m, p, c.x, c.z, dt, rng, 2.5) && t - c.last > 1) {
        if (c === this.prey) c.u = null;
        else {
          c.last = Math.min(c.last, t - FORGET + 1.5);
          this.yaw += dt * 3 * this.side; // look around
        }
      }
      i.mx = this.nav.mx;
      i.mz = this.nav.mz;
      i.jump = this.nav.jump;
    } else {
      let fwd = 0;
      if (gap > ideal * 1.12) fwd = 1;
      else if (!kit.melee && gap < ideal * 0.55) fwd = -0.85;
      else if (kit.melee && gap < 1) fwd = -0.3;
      let side = this.still ? 0 : this.side * (kit.melee ? (gap < 7 ? 0.45 : 0.25) : u.isMonster ? 0.55 : 0.85);
      if (fwd > 0 && gap > ideal * 1.8 && gap > 9) {
        // Closing in over a distance: let the walker deal with obstacles, weave a little.
        this.nav.steer(m, p, c.x, c.z, dt, rng, 1);
        i.mx = this.nav.mx + nz * side * 0.4;
        i.mz = this.nav.mz - nx * side * 0.4;
        i.jump = this.nav.jump;
      } else {
        i.mx = nx * fwd + nz * side;
        i.mz = nz * fwd - nx * side;
        // Pressed against something: go the other way round.
        if (p.grounded && !this.still && p.vx * p.vx + p.vz * p.vz < 1 && t - this.foeSince > 0.5 && this.sideT < 0.9 && !(p.sm & M_ROOT)) {
          this.side = -this.side;
          this.sideT = 1 + rng.next() * 0.5;
          if (fwd > 0) i.jump = true;
        }
      }
      this.hopT -= dt;
      if (this.hopT <= 0 && u.isPlayer && d < 30) {
        this.hopT = 1.2 + rng.next() * (6 - 4 * this.nerve);
        i.jump = true;
      }
    }
    // Do not dance into the storm.
    const s = m.stormOf(p);
    const ox = p.x - s.x;
    const oz = p.z - s.z;
    const od = Math.sqrt(ox * ox + oz * oz);
    if (od > s.r - 5 && s.r > 3) {
      i.mx -= (ox / od) * 1.6;
      i.mz -= (oz / od) * 1.6;
    }
    if (this.dodgeT > 0) {
      i.mx = this.dodgeX;
      i.mz = this.dodgeZ;
    }
    this.useKit(c, u, d, gap, nx, nz);
  }

  // Aim lags behind and wobbles: more with distance, sideways speed and surprise, less with skill.
  aim(c, u, d, nx, nz, dt) {
    const { m, p, rng, kit } = this;
    const lateral = c.vis ? Math.abs((u.vx || 0) * nz - (u.vz || 0) * nx) : 0;
    if (this.aimOf !== u) {
      this.aimOf = u;
      this.errT = 0;
    }
    this.errT -= dt;
    if (this.errT <= 0) {
      this.errT = 0.25 + rng.next() * 0.45;
      const fresh = Math.max(0, 1 - (m.time - c.first) / 1.6);
      const base = (0.09 - 0.055 * this.skill) * (u.isMonster ? 0.7 : 1);
      const sigma = base * (1 + lateral / 7) * (1 + fresh) * this.wobble;
      this.errA = (rng.next() + rng.next() + rng.next() - 1.5) * 1.4 * sigma;
      this.errB = (rng.next() + rng.next() - 1) * sigma * 0.5;
    }
    const main = kit.main;
    const rate = 7 + 9 * this.skill;
    // Lead the target, and make up for part of the hand's own lag.
    const lead = c.vis ? ((main.speed ? d / main.speed : 0) + main.delay + 0.05) * (0.45 + 0.55 * this.skill) + (0.5 + 0.4 * this.skill) / rate : 0;
    const e = this.errA * d;
    const wx = c.x + (u.vx || 0) * lead + nz * e;
    const wz = c.z + (u.vz || 0) * lead - nx * e;
    // Splash weapons aim at the feet.
    const wy = c.y + (main.splash > 1.5 ? 0.25 : u.height * 0.6) + this.errB * d;
    this.wantX = wx;
    this.wantZ = wz;
    const k = 1 - Math.exp(-dt * rate);
    this.aimX += (wx - this.aimX) * k;
    this.aimY += (wy - this.aimY) * k;
    this.aimZ += (wz - this.aimZ) * k;
  }

  useKit(c, u, d, gap, nx, nz) {
    const { m, p, kit, rng } = this;
    const i = p.input;
    const t = m.time;
    // Channelled ability: keep the button down while it can still hit.
    if (p.channel) {
      const k = kit.slots[p.channel.c.slot];
      if (c.vis && gap < k.reach + 2) i.btn |= BTNS[k.slot];
      return;
    }
    if (t - c.first < this.reaction) return;
    // Hold fire until the hand has caught up with the point this bot means to hit (ahead of a moving target).
    const main = kit.main;
    const on = (this.aimX - this.wantX) ** 2 + (this.aimZ - this.wantZ) ** 2 < (0.6 + d * 0.04) ** 2;
    // An attack that is stronger after a pause is worth the wait, except face to face.
    const hold = main.wait > 0 && gap > 7 && t - p.castAt[main.slot] < main.wait;
    if (c.vis && gap < main.reach && on && !hold && !this.pointAnew(u) && !(p.sm & M_STEALTH && kit.melee && gap > main.reach * 0.8)) i.btn |= BTNS[main.slot];
    if (t < this.useT || p.lock > 0.05) return;
    this.useT = t + 0.1;

    const hp = p.hp / p.maxHp;
    const real = u.isPlayer;
    const hurtNow = t - p.lastHurt < 1.2;
    const near = kit.slots[1];
    const tough = u.isMonster && (u.maxHp > 200 || (u.camp && u.camp.alive >= 3));
    if (this.helpMate()) return;
    for (let q = 3; q >= 0; q--) {
      const k = kit.slots[q];
      if (k === main) continue;
      if (q === 3 && p.luck && p.luck.stand) {
        // one more card? Stops about five short of the limit, later if a bust is forgiven
        const s = p.luck.stand;
        if (s.total <= s.limit - (s.soft ? 3 : 6) + (s.aces ? 2 : 0) && !(p.btnWas & BTN.SPECIAL)) return this.press(k, this.aimX, this.aimY, this.aimZ);
        continue;
      }
      // out of cards: slide, which shuffles at once
      if (k.kind === 'slide' && real && p.deck && (p.deck.reload > 0.4 || p.deck.left.length < p.deck.all.length * 0.7) && this.ready(q)) {
        this.leapAlong(nz * this.side, -nx * this.side);
        return;
      }
      if (!this.ready(q)) {
        if (this.again(q, gap)) return this.press(k, this.aimX, this.aimY, this.aimZ);
        continue;
      }
      if (k.den) {
        if (real && gap < 34 && this.packWeak()) return this.press(k, p.x - nx * 2, p.y, p.z - nz * 2);
        // near enough that the whole fight happens around it: for the harder bites
        if (real && gap < 23 && hp > 0.4 && rng.chance(0.06) && p.pack.members.some((b) => b.unit && b.unit.prey === u)) return this.press(k, p.x + nx * 5, p.y, p.z + nz * 5);
        continue;
      }
      if (k.breaks && t - p.lastHurt < 0.7) continue; // the next blow would end it
      // Shields and heals
      if (k.guard > 0.8 && !k.move && (hp < 0.75 || (real && this.aggression > 0.5)) && hurtNow && gap < (p.pack ? 34 : 25)) return this.press(k, this.aimX, this.aimY, this.aimZ);
      if (k.heal > 0.8 && !k.offense && (hp < 0.6 || this.friendHurt(k, 0.5))) return this.press(k, p.x + nx, p.y, p.z + nz);
      if (k.stealth) {
        if (real && !(p.sm & M_STEALTH) && gap > (kit.melee ? 5 : 3) && gap < 26 && (hp < 0.5 || rng.chance(0.1))) return this.press(k, this.aimX, this.aimY, this.aimZ);
        continue;
      }
      if (k.move && q === 2 && p.dash) continue;
      if (k.move) {
        if (p.sm & M_ROOT && !p.specs[q].P.unroot) continue;
        // Close the gap, land on them, or side-step.
        const chase = this.dive ? real && gap > near.reach && gap < k.move + near.reach * 0.7 : kit.melee && gap > main.reach + 2 && gap < k.move + main.reach + 1 && (real || tough);
        const slamIt = k.offense && gap < k.reach && gap > 2 && (kit.melee || k.slot !== 2 || gap < 7) && (real || tough);
        if (c.vis && (chase || slamIt) && (k.dmg < 2 || on)) {
          i.mx = nx;
          i.mz = nz;
          const over = kit.melee && !k.ground ? 1 : 0;
          return this.press(k, c.x + nx * over + (u.vx || 0) * k.delay * 0.5 * this.skill, c.y + 0.4, c.z + nz * over + (u.vz || 0) * k.delay * 0.5 * this.skill);
        }
        const crowded = !kit.melee && !this.dive && gap < (p.pack ? 10 : Math.min(6, this.ideal * 0.5));
        if ((hurtNow && real && rng.chance(0.05 + 0.1 * this.skill)) || (crowded && rng.chance(0.25))) {
          let x = nz * this.side - nx * (crowded ? 1.2 : 0.2);
          let z = -nx * this.side - nz * (crowded ? 1.2 : 0.2);
          const l = Math.sqrt(x * x + z * z) || 1;
          x /= l;
          z /= l;
          const st = m.stormOf(p);
          if (Math.hypot(p.x + x * k.move - st.x, p.z + z * k.move - st.z) < st.r - 2) {
            this.leapAlong(x, z);
            return;
          }
        }
        continue;
      }
      if (!c.vis) continue;
      // Worth it on this target? Big cooldowns are kept for players and sturdy monsters.
      const worth = real ? u.hp > u.maxHp * 0.08 : u.isDeploy ? k.cd < 9 : tough || (k.cd < 10 && u.hp > p.dmg * main.dmg * 1.5);
      if (!worth) continue;
      if (k.trap) {
        if (gap < 14) return this.press(k, p.x + nx * 3, p.y, p.z + nz * 3);
        continue;
      }
      if (k.deploy) {
        if (gap < k.reach + 2) return p.specs[q].P.mirror ? this.press(k, c.x + nx, c.y, c.z + nz) : this.press(k, p.x + nx * 2.5, p.y, p.z + nz * 2.5);
        continue;
      }
      if (k.boost > 0.5 && (k.self || !k.offense)) {
        if (gap < Math.max(main.reach + 1, k.reach)) return this.press(k, this.aimX, this.aimY, this.aimZ);
        continue;
      }
      if (!k.offense || gap > k.reach || gap < k.min) continue;
      if (k.self) return this.press(k, this.aimX, this.aimY, this.aimZ);
      if (k.ground || k.splash > 1.5) {
        // Lead by the time it takes to arrive, on the ground, with this moment's error.
        const lag = (k.delay + (k.speed ? d / k.speed : 0)) * (0.3 + 0.55 * this.skill);
        const e = this.errA * d * 0.8;
        return this.press(k, c.x + (u.vx || 0) * lag + nz * e, c.y + (k.gravity ? 0.5 : 0.2), c.z + (u.vz || 0) * lag - nx * e);
      }
      if (on) {
        const fix = k.speed || k.delay ? (d / (k.speed || 1e9) + k.delay - (main.speed ? d / main.speed : 0)) * (0.35 + 0.6 * this.skill) : 0;
        return this.press(k, this.aimX + (u.vx || 0) * fix, this.aimY, this.aimZ + (u.vz || 0) * fix);
      }
    }
  }

  // One line for debugging and tests.
  describe() {
    const c = this.foe ? `foe ${this.foe.u && this.foe.u.id}` : this.prey.u ? `prey ${this.prey.u.def ? this.prey.u.def.id || 'machine' : 'machine'}` : '';
    return `${this.mode} ${this.goal.kind}${this.goal.id >= 0 ? `#${this.goal.id}` : ''} ${c}`;
  }
}
