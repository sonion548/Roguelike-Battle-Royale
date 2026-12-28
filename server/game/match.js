// One match, transport-agnostic: no sockets, no database.
//
//   const match = new Match({ id, mode, seed, players, send, onPlayerDone, onEnd });
//     players: [{ id, name, human, charId, loadout: [4 ability ids], mastery: bool, team }]
//     send(playerId, msg)            for humans only; msg is a fresh object, serialise it whenever you like
//     onPlayerDone(playerId, result) once per human, when their team is eliminated, wins, or they are abandoned
//     onEnd(match)                   once, after a short victory lap
//   match.start(); then match.tick() 20 times a second until match.over
//   match.handle(playerId, msg)      any client message; junk is ignored
//   match.leave(playerId)            disconnect: the character is eliminated
//   match.resync(playerId)           after a reconnect: resends storm, chests, round, offer, position, all entities
//   match.replaceBot({name, human, charId, loadout, mastery}) -> player id or -1: a late human takes over a bot
//   match.replaceBots([info, ...]) -> player ids in the same order, all in one team without humans, or []
//
// Ids: positive integer player ids are used as entity ids; anything else gets a number (see the 'match' roster).
// Match sends 'match', 'snap', 'storm', 'chests', 'move', 'offer' and 'round'. The 'result' message needs
// account data (xp, unlocks), so the caller sends that from onPlayerDone.
//
// For bot brains (server/game/bots.js, which must not import this file): m.time, m.world, m.storm, m.players,
// m.monsters, m.camps, m.opened[chestId], m.teams[team].members, m.query(x, z, r, buffer),
// m.nearestHostile(p, x, y, z, r, skipIds, true), m.hiddenFrom(unit, viewer), m.rng, m.phase.
import { ANIM, makeEvent } from '../../shared/protocol.js';
import { DT, GRAVITY, JUMP_SPEED, LIFE, MAX_LEVEL, MODES, clamp, xpForLevel } from '../../shared/constants.js';
import { RNG, hashString } from '../../shared/rng.js';
import { generateWorld } from '../../shared/worldgen.js';
import { addImpulse, startDash } from '../../shared/movement.js';
import { DEPLOY_IDS, ITEMS, MONSTER_SCALING } from '../../shared/data/index.js';
import { handleCasting, runEffects, tickCooldowns, updateAuras, updateChannel, updateDash } from './abilities.js';
import { sendCharge } from './itemCharge.js';
import { chooseBeast, clearBeasts, dropPack, sendPack, updateBeasts } from './beasts.js';
import { BotBrain } from './bots.js';
import { clearStatus, clearStatuses, isHostile, tickStatuses, M_STEALTH, keepInPit } from './combat.js';
import { sendDeck, tickDeck } from './deck.js';
import { endRound, sendRound, settleRound, startRound, updateDuel } from './duel.js';
import { sendBracket, sendStorms, startTournament, updateTournament } from './tournament.js';
import { expireDeploy, updateDeploys, updateProjectiles, updateZones } from './entities.js';
import { bleed, dropItem, dropLoot, endRise, goDown, interact, updatePickups } from './interact.js';
import { runHooks } from './items.js';
import { createCamps, monsterDied, updateCamps, updateMonsters } from './monsters.js';
import { clearOffers, pick, queueOffer, sendOffer, updateOffers } from './offers.js';
import { acked, allowMove, allowShove, createPlayer, fling, moveBot, moveHuman, readInput, standAt, trackPush } from './players.js';
import { buildSnapshot, targetMsg } from './snapshot.js';
import { SpatialHash } from './spatial.js';
import { recompute } from './stats.js';
import { initStorm, stormMsg, updateStorm } from './storm.js';

const ANIM_IDX = {};
ANIM.forEach((n, i) => (ANIM_IDX[n] = i));

const MAX_TIMERS = 5000; // a full match has a few hundred
const DROP_HEIGHT = 150; // about 3.6 s in the air, enough to steer to a landing spot of your own up to 80 m away
const SHARE_RANGE = 45;
const NEAR_CAMP = 90;
const VICTORY_LAP = 6;
const SLOT_KILLS = ['killsPrimary', 'killsSecondary', 'killsUtility', 'killsSpecial'];

export class Match {
  constructor({ id, mode, seed, players, send, onPlayerDone, onEnd, world }) {
    this.id = id;
    this.mode = typeof mode === 'string' ? MODES[mode] : mode;
    if (!this.mode) throw new Error(`unknown mode ${mode}`);
    this.seed = (Number.isFinite(seed) ? seed : hashString(String(id))) >>> 0;
    this.sendFn = send || (() => {});
    this.onPlayerDone = onPlayerDone || (() => {});
    this.onEnd = onEnd || (() => {});
    this.rng = new RNG(this.seed ^ 0x5bd1e995);
    this.world = world || generateWorld(this.mode.map, this.seed, true);
    this.hash = new SpatialHash(this.world.half);
    this.time = 0;
    this.tickNo = 0;
    this.over = false;
    this.settling = false; // true while a tick runs: whoever falls is only collected in `fallen`
    this.fallen = [];
    this.losers = null;
    this.frozen = false; // true once the winner is decided: no more damage
    this.locked = false; // true while duellists are held at their spawns
    this.winner = -1;
    this.endT = 0;
    this.round = 0;
    this.phase = this.mode.br ? 'fight' : 'pick';
    this.phaseT = 0;
    this.nextId = 1;
    this.hookDepth = 0;
    this.players = [];
    this.monsters = [];
    this.beasts = [];
    this.projectiles = [];
    this.projPool = [];
    this.zones = [];
    this.deploys = [];
    this.pickups = [];
    // Players deal less to each other in a full battle royale, so that fights last long enough to react (measured with
    // tools/dev/fights.mjs). Not in duels, and not in the small matches of the tests. Monsters are not touched.
    this.fullRoyale = !!this.mode.br && players.length > 12; // shared/data/royale.js
    this.camps = [];
    this.opened = new Uint8Array(this.world.chests.length);
    this.chestsDirty = false;
    this.timers = [];
    this.meanLevel = 1; // of the living
    this.reacting = false; // an item or buff is answering a hit, see hurt()
    this.events = [];
    this.bufs = [];
    this.secT = 0;
    this.byPid = new Map();
    this.byId = new Map();
    this.tickMs = 0;

    const own = (v) => Number.isInteger(v) && v > 0 && v < 1e6;
    for (const info of players) if (own(info.id)) this.nextId = Math.max(this.nextId, info.id + 1);
    // Team numbers from the caller can be anything; inside the match they are 0..n-1 in order of appearance.
    const teamIdx = new Map();
    this.teams = [];
    for (const info of players) {
      const key = info.team === undefined ? `solo:${info.id}` : info.team;
      if (!teamIdx.has(key)) {
        teamIdx.set(key, this.teams.length);
        this.teams.push({ id: this.teams.length, members: [], out: false, place: 0 });
      }
      const p = createPlayer(this, own(info.id) ? info.id : this.newId(), info, teamIdx.get(key));
      p.brain = p.human ? null : new BotBrain(this, p);
      this.players.push(p);
      this.teams[p.team].members.push(p);
      this.byPid.set(info.id, p);
      this.byId.set(p.id, p);
    }
    this.score = this.teams.map(() => 0);
    this.totalTeams = this.teams.length;
    this.teamsLeft = this.teams.length;
    this.aliveCount = this.players.length;
    this.hadHumans = this.players.some((p) => p.human);
  }

  newId() {
    return this.nextId++;
  }

  // ---- lifecycle -----------------------------------------------------------------------------

  start() {
    initStorm(this);
    if (this.mode.br) {
      createCamps(this);
      const spawns = this.pickSpawns(this.teams.length);
      this.teams.forEach((t, i) => {
        const s = spawns[i];
        t.members.forEach((p, k) => {
          const a = (k / t.members.length) * 6.283;
          const r = t.members.length > 1 ? 3 : 0;
          p.x = s.x + Math.cos(a) * r;
          p.z = s.z + Math.sin(a) * r;
          p.y = this.world.groundAt(p.x, p.z, 1e3) + DROP_HEIGHT;
          p.dropping = true;
          p.gold = 25; // one small chest: nobody has to start with nothing to do
          p.input.x = p.x;
          p.input.y = p.y;
          p.input.z = p.z;
        });
      });
    }
    for (const p of this.players) if (p.human) this.sendIntro(p, true);
    if (this.mode.cup) startTournament(this);
    else if (!this.mode.br) startRound(this);
    else if (this.teams.length < 2) this.finish(0);
  }

  // Landing spots as far apart as possible, so nobody is shot while still finding their feet, and never far from a camp:
  // the map's own spawn points plus other open ground. First each spot is the candidate furthest from all chosen so
  // far, then every spot gets a few chances to move somewhere lonelier.
  pickSpawns(n) {
    const w = this.world;
    const nearCamp = (x, z) => !w.camps.length || w.camps.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < NEAR_CAMP * NEAR_CAMP);
    const pool = w.spawns.filter((s) => nearCamp(s.x, s.z)).map((s) => ({ x: s.x, z: s.z, d: 1e9 }));
    const lim = w.half * 0.76;
    for (let k = 0; k < 2500 && pool.length < 480; k++) {
      const x = this.rng.range(-lim, lim);
      const z = this.rng.range(-lim, lim);
      const h = w.heightAt(x, z);
      if (x * x + z * z < lim * lim && h > 3 && h < 44 && w.slopeAt(x, z) < 0.5 && w.isClear(x, z, 12) && nearCamp(x, z)) pool.push({ x, z, d: 1e9 });
    }
    const out = [];
    let next = pool[this.rng.int(0, pool.length - 1)];
    while (out.length < n) {
      out.push(next);
      let best = pool[0];
      for (const q of pool) {
        q.d = Math.min(q.d, (q.x - next.x) ** 2 + (q.z - next.z) ** 2);
        if (q.d > best.d) best = q;
      }
      next = best;
    }
    const room = (q, skip) => {
      let d = 1e9;
      for (let i = 0; i < out.length; i++) if (i !== skip) d = Math.min(d, (q.x - out[i].x) ** 2 + (q.z - out[i].z) ** 2);
      return d;
    };
    for (let pass = 0; pass < 3 && n > 1; pass++) {
      for (let i = 0; i < n; i++) {
        let best = out[i];
        let bd = room(best, i);
        for (const q of pool) {
          const d = room(q, i);
          if (d > bd) {
            bd = d;
            best = q;
          }
        }
        out[i] = best;
      }
    }
    return this.rng.shuffle(out);
  }

  sendIntro(p, first) {
    if (first) {
      this.sendTo(p, {
        t: 'match', matchId: String(this.id), mode: this.mode.id, map: this.mode.map, seed: this.seed, you: p.id, team: p.team, tick: this.tickNo,
        roster: this.players.map((q) => ({ id: q.id, name: q.name, charId: q.charId, team: q.team, human: q.human })),
      });
    }
    if (first && !p.dropping) standAt(p, p.y);
    this.sendTo(p, stormMsg(this));
    if (this.mode.br) this.sendTo(p, this.chestsMsg());
    if (this.mode.br || !first) this.sendMove(p, 'teleport', p.x, p.y, p.z, 0, false);
  }

  resync(playerId) {
    const p = this.byPid.get(playerId);
    if (!p || p.left) return false;
    p.known.clear();
    p.ack = 0;
    this.sendIntro(p, false);
    if (this.mode.cup) {
      if (this.fights) sendBracket(this, p), sendStorms(this, p);
    } else if (!this.mode.br) sendRound(this, p);
    sendOffer(this, p);
    if (p.deck) p.deck.sent = p.deck.sentDeck = ''; // both messages again
    if (p.pack) p.pack.sent = '';
    p.chargeSent = '-';
    return true;
  }

  replaceBot(info) {
    const ids = this.replaceBots([info]);
    return ids.length ? ids[0] : -1;
  }

  // A group takes over bots of ONE team that has no human in it, or nobody does: [] and nothing changed.
  replaceBots(infos) {
    if (!infos.length || !this.mode.br || this.winner >= 0) return [];
    const living = (t) => t.members.filter((q) => q.life === LIFE.ALIVE);
    const free = this.teams.filter((t) => !t.members.some((q) => q.human) && living(t).length >= infos.length);
    if (!free.length) return [];
    // Rather a team that is healthy and not in a fight, so that nobody arrives only to fall.
    const calm = free.filter((t) => living(t).slice(0, infos.length).every((q) => q.hp > q.maxHp * 0.6 && this.time - (q.lastHurt ?? -99) > 5));
    const from = calm.length ? calm : free;
    const bots = living(from[this.rng.int(0, from.length - 1)]);
    return infos.map((info, i) => this.takeOver(bots[i], info));
  }

  // The newcomer keeps the bot's place, health share, gold, level and items, but plays their own character.
  // Upgrades belong to the old character's abilities, so they come back as fresh offers.
  takeOver(bot, info) {
    const p = createPlayer(this, bot.id, { ...info, id: bot.pid, human: true }, bot.team);
    const frac = bot.hp / bot.maxHp;
    for (const k of ['x', 'y', 'z', 'grounded', 'dropping', 'gold', 'level', 'xp', 'kills', 'damage', 'items', 'boosts', 'rec', 'travelled']) p[k] = bot[k];
    p.input.x = p.x;
    p.input.y = p.y;
    p.input.z = p.z;
    p.brain = null;
    recompute(p);
    p.hp = p.maxHp * frac;
    this.players[this.players.indexOf(bot)] = p;
    const mates = this.teams[p.team].members;
    mates[mates.indexOf(bot)] = p;
    this.byPid.set(bot.pid, p);
    this.byId.set(p.id, p);
    for (const u of this.monsters) if (u.target === bot) u.target = p;
    dropPack(bot);
    for (const d of this.deploys) if (d.owner === bot) d.dead = true;
    for (const z of this.zones) if (z.c.p === bot) z.dead = true;
    for (const q of this.projectiles) if (q.c.p === bot || q.target === bot) q.dead = true;
    bot.life = LIFE.DEAD; // anything still holding the old object must see it as gone
    this.hadHumans = true;
    for (let l = 2; l <= p.level; l++) queueOffer(this, p, 'upgrade');
    return bot.pid;
  }

  tick() {
    if (this.over) return;
    const t0 = performance.now();
    this.tickNo++;
    this.time = this.tickNo * DT;
    this.settling = true;
    this.runTimers();
    this.rebuildHash();
    for (const p of this.players) this.updatePlayer(p, DT);
    updateMonsters(this, DT);
    updateBeasts(this, DT);
    updateProjectiles(this, DT);
    updateZones(this, DT);
    updateDeploys(this, DT);
    if (this.pickups.length) updatePickups(this, DT);
    updateOffers(this);
    if (!this.mode.cup && (this.mode.br || this.phase === 'fight')) updateStorm(this, DT);
    this.settleFalls();
    if (this.mode.cup) updateTournament(this, DT);
    else if (!this.mode.br) updateDuel(this, DT);
    this.secT += DT;
    if (this.secT >= 1) {
      this.secT -= 1;
      this.settling = true;
      this.everySecond();
      this.settleFalls();
    }
    if (this.hadHumans) {
      for (const p of this.players) {
        if (!p.human || p.left) continue;
        this.sendTo(p, buildSnapshot(this, p));
        if (p.deck) sendDeck(this, p);
        if (p.pack) sendPack(this, p);
        if (this.tickNo % 5 === 0) sendCharge(this, p);
        if (p.life === LIFE.DEAD && this.tickNo % 4 === 0) {
          const t = targetMsg(this, p);
          if (t) this.sendTo(p, t);
        }
      }
    }
    this.events.length = 0;
    if (this.winner >= 0 && this.time >= this.endT) this.close();
    this.tickMs = performance.now() - t0;
  }

  // Everybody who fell in this tick, at once: two players who kill each other with the same tick's blows both fall,
  // whatever order they are listed in. Where only one can be left, the one who was hit less far below zero outlives the
  // other; if that is equal too, chance decides. In a duel it is a draw (see settleRound).
  settleFalls() {
    this.settling = false;
    const list = this.fallen;
    if (!list.length) return;
    this.fallen = [];
    if (list.length > 1) {
      for (const u of list) {
        u.falling.over = Math.round(u.falling.over * 200);
        u.falling.luck = this.rng.next();
      }
      list.sort((a, b) => a.falling.over - b.falling.over || a.falling.luck - b.falling.luck);
    }
    this.losers = [];
    for (const u of list) {
      const f = u.falling;
      u.falling = null;
      if (this.winner >= 0) {
        u.hp = 1;
        continue;
      }
      u.hp = 0;
      this.fatal(u, f.src, f.slot, f.depth, f.deploy);
    }
    const losers = this.losers;
    this.losers = null;
    if (losers.length) settleRound(this, losers);
  }

  everySecond() {
    if (this.mode.br) {
      updateCamps(this);
      let n = 0;
      let sum = 0;
      for (const p of this.players) if (p.life === LIFE.ALIVE) (sum += p.level), n++;
      this.meanLevel = n ? sum / n : 1;
    }
    if (this.chestsDirty) {
      this.chestsDirty = false;
      this.broadcast(this.chestsMsg());
    }
    for (const p of this.players) {
      if (p.life !== LIFE.ALIVE || this.locked || this.frozen) continue;
      runHooks(this, p, 'second', { tgt: null, dealt: 0, slot: -1 });
      if (this.mode.br && !p.dropping) this.giveXp(p, 1 + this.time / 200); // surviving teaches a little, later on more
    }
  }

  close() {
    if (this.over) return;
    this.over = true;
    for (const p of this.players) if (p.human && !p.done) this.report(p);
    this.onEnd(this);
  }

  // Decides the match. The victory lap keeps snapshots flowing for a few seconds.
  finish(team) {
    if (this.winner >= 0) return;
    this.winner = team;
    this.frozen = true;
    this.teamsLeft = 1;
    const w = this.teams[team];
    w.place = 1;
    for (const t of this.teams) if (t !== w && !t.place) t.place = 2;
    this.announce(w.members.length > 1 ? `${w.members.map((p) => p.name).join(', ')} win!` : `${w.members[0].name} wins!`);
    for (const p of w.members) {
      p.animSeq++;
      if (this.mode.br ? this.hasSpring(p) : p.springRound === this.round) this.stats(p, 'springWins', 1);
    }
    this.endT = this.time + (this.players.some((p) => p.human && !p.left) ? VICTORY_LAP : 0);
    for (const p of this.players) {
      p.place = this.teams[p.team].place;
      if (p.human && !p.done) this.report(p);
    }
  }

  hasSpring(p) {
    const spring = DEPLOY_IDS.indexOf('tide_spring');
    return this.deploys.some((d) => d.owner === p && !d.dead && d.def === spring);
  }

  report(p) {
    p.done = true;
    const place = this.teams[p.team].place || Math.max(1, this.teamsLeft);
    let held = 0;
    let legends = 0;
    const kinds = new Set();
    for (const [id, n] of p.items) {
      held += n;
      kinds.add(ITEMS[id].rarity);
      if (ITEMS[id].rarity === 'legendary') legends += n;
    }
    p.rec.items = held;
    p.rec.legendaries = legends;
    p.rec.rarities = kinds.size;
    p.rec.distance = p.travelled;
    const stats = {};
    for (const k in p.rec) stats[k] = Math.round(p.rec[k] * 10) / 10;
    this.onPlayerDone(p.pid, {
      place, total: this.totalTeams, won: this.winner === p.team, kills: p.kills, damage: Math.round(p.damage), level: p.level,
      seconds: Math.round(p.diedAt || this.time), left: p.left, charId: p.charId, mode: this.mode.id, stats,
    });
  }

  leave(playerId) {
    const p = this.byPid.get(playerId);
    if (!p || p.left) return;
    p.left = true;
    clearOffers(p);
    if (this.winner < 0) {
      if (this.mode.cup) {
        if (p.life !== LIFE.DEAD) this.die(p, this.phase === 'fight' ? this.creditFor(p) : null);
      } else if (!this.mode.br) {
        const foe = this.players.find((q) => q.team !== p.team);
        p.life = LIFE.DEAD;
        this.finish(foe ? foe.team : p.team);
      } else if (p.life !== LIFE.DEAD) this.die(p, this.creditFor(p));
    }
    // Nobody is watching any more: stop simulating instead of letting bots play it out.
    if (this.hadHumans && !this.over && !this.players.some((q) => q.human && !q.left)) this.close();
  }

  // ---- messages ------------------------------------------------------------------------------

  handle(playerId, msg) {
    const p = this.byPid.get(playerId);
    if (!p || p.left || this.over || !msg || typeof msg !== 'object') return;
    switch (msg.t) {
      case 'input':
        if (p.human && p.life !== LIFE.DEAD) readInput(this, p, msg);
        break;
      case 'moveAck':
        if (Number.isInteger(msg.id) && msg.id > p.ackedMove && msg.id <= p.moveSeq) acked(this, p, msg.id);
        break;
      case 'pick':
        pick(this, p, msg.offerId, msg.index, msg.over);
        break;
      case 'light':
        chooseBeast(p, msg.i, !!msg.stay);
        break;
      case 'spectate':
        if (p.life === LIFE.DEAD && (msg.dir === 1 || msg.dir === -1)) this.cycleView(p, msg.dir);
        break;
      case 'leave':
        this.leave(playerId);
        break;
      default:
    }
  }

  sendTo(p, msg) {
    if (p.human && !p.left) this.sendFn(p.pid, msg);
  }
  broadcast(msg) {
    for (const p of this.players) this.sendTo(p, msg);
  }
  chestsMsg() {
    const open = [];
    for (let i = 0; i < this.opened.length; i++) if (this.opened[i]) open.push(i);
    return { t: 'chests', open };
  }

  // ---- spectating ----------------------------------------------------------------------------

  viewOf(p) {
    if (p.life !== LIFE.DEAD || p.deadT < 2.5 || !(this.mode.br || this.mode.cup)) return p;
    let v = this.byId.get(p.viewId);
    if (!v || v.life === LIFE.DEAD) {
      if (v && v !== p && this.time - v.diedAt < 1.5) return v; // see how it ended, then follow whoever won
      const list = this.viewable(p);
      const from = v || p;
      const killer = this.byId.get(from.killerId);
      const far = (q) => Math.hypot(q.x - from.x, q.z - from.z);
      v = killer && list.includes(killer) ? killer : list.reduce((a, q) => (a && far(a) <= far(q) ? a : q), undefined);
      p.viewId = v ? v.id : 0;
    }
    return v || p;
  }
  // While teammates live you may only watch them, otherwise a dead friend could scout for the team.
  viewable(p) {
    const mates = this.teams[p.team].members.filter((q) => q.life !== LIFE.DEAD);
    return mates.length ? mates : this.players.filter((q) => q.life !== LIFE.DEAD);
  }
  cycleView(p, dir) {
    const list = this.viewable(p);
    if (!list.length) return;
    let i = list.findIndex((q) => q.id === p.viewId);
    if (i < 0 && dir < 0) i = 0; // whoever they watched has just died
    p.viewId = list[(i + dir + list.length) % list.length].id;
  }

  // ---- per player tick -----------------------------------------------------------------------

  updatePlayer(p, dt) {
    if (p.life === LIFE.DEAD) {
      p.deadT += dt;
      p.vx = p.vz = 0;
      return;
    }
    p.animT -= dt;
    if (p.lock > 0) p.lock -= dt;
    if (p.lockMulT > 0) p.lockMulT -= dt;
    if (p.brain) {
      if (p.life === LIFE.ALIVE && !p.dropping && !this.locked && !this.frozen) {
        p.brain.think(dt);
        this.cleanBotInput(p);
      } else if (p.dropping && p.life === LIFE.ALIVE && p.brain.drop) {
        p.brain.drop();
        this.cleanBotInput(p);
      } else {
        p.input.mx = p.input.mz = 0;
        p.input.btn = 0;
        p.input.jump = false;
      }
      if (!p.left) moveBot(this, p, dt);
    } else moveHuman(this, p, dt);
    if (p.dropping) {
      if (p.grounded || p.dropT > 12) {
        p.dropping = false;
        if (p.grounded) allowMove(p, 0, 4, 1);
        else this.teleport(p, p.x, this.world.groundAt(p.x, p.z, p.y) + 0.05, p.z); // nobody stays up there
        this.fx('drop_land', p.id, p.x, p.y, p.z, p.x, p.y, p.z, 2);
      }
      p.btnLatch = 0;
      return;
    }
    let btn = p.input.btn;
    if (p.human) {
      btn |= p.btnLatch;
      p.btnLatch = 0;
    }
    if (p.life === LIFE.DOWNED) {
      if (!p.falling && bleed(this, p, dt)) this.die(p, p.downedBy || this.creditFor(p));
      return;
    }
    if (p.sm) tickStatuses(this, p, dt);
    if (p.life !== LIFE.ALIVE) return;
    if (p.dash) updateDash(this, p, dt);
    if (p.life !== LIFE.ALIVE) return;
    tickCooldowns(p, dt);
    if (p.deck) tickDeck(this, p, dt);
    if (p.auras.length) updateAuras(this, p, dt);
    if (p.channel) updateChannel(this, p, dt);
    if (!this.locked && !this.frozen) handleCasting(this, p, btn);
    if (p.riseT > 0) endRise(this, p);
    if (p.life !== LIFE.ALIVE || p.falling) return;
    // passive recovery
    let regen = p.stats.regen;
    if (this.time - p.lastHurt > 7 && this.time - p.lastFight > 4) regen += 0.018;
    if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * regen * dt);
    if (p.barrier > 0 && this.time - Math.max(p.lastHurt, p.fedT || 0) > 1) p.barrier = Math.max(0, p.barrier - p.maxHp * 0.025 * dt);
    if (!this.frozen) interact(this, p, btn, dt);
  }

  // A brain bug must not poison the simulation with NaN.
  cleanBotInput(p) {
    const i = p.input;
    if (Number.isFinite(i.mx + i.mz + i.ax + i.ay + i.az + i.yaw + i.pitch)) return;
    i.mx = i.mz = i.pitch = 0;
    i.yaw = p.yaw;
    i.ax = p.x;
    i.ay = p.y + 1;
    i.az = p.z + 5;
  }

  // ---- economy -------------------------------------------------------------------------------

  giveItem(p, id) {
    if (!ITEMS[id]) return;
    p.items.set(id, (p.items.get(id) || 0) + 1);
    recompute(p);
    this.push(makeEvent('item', p.id, p.items.get(id), p.x, p.y, p.z, 0, 0, 0, 0, id), p.id);
  }
  removeItem(p, id) {
    const n = p.items.get(id) || 0;
    if (n > 1) p.items.set(id, n - 1);
    else p.items.delete(id);
    recompute(p);
  }
  giveGold(p, n) {
    n = Math.round(n * p.stats.gold);
    if (n <= 0) return;
    p.gold += n;
    this.stats(p, 'goldEarned', n);
    this.push(makeEvent('gold', p.id, 0, p.x, p.y, p.z, 0, 0, 0, n), p.id);
  }
  giveXp(p, n) {
    if (p.life === LIFE.DEAD || p.level >= MAX_LEVEL || !this.mode.br) return;
    n *= p.stats.xp * (1 + clamp((this.meanLevel - p.level) * 0.12, 0, 0.5)); // whoever lags behind catches up
    p.xp += n;
    if (n >= 5) this.push(makeEvent('xp', p.id, 0, p.x, p.y, p.z, 0, 0, 0, Math.round(n)), p.id);
    while (p.level < MAX_LEVEL && p.xp >= xpForLevel(p.level)) {
      p.xp -= xpForLevel(p.level);
      p.level++;
      recompute(p);
      if (p.life === LIFE.ALIVE) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.12);
      this.push(makeEvent('level', p.id, p.level, p.x, p.y, p.z), 0);
      runHooks(this, p, 'level', { tgt: null, slot: -1, level: p.level });
      queueOffer(this, p, 'upgrade');
    }
    if (p.level >= MAX_LEVEL) p.xp = 0;
  }
  // Split between living teammates close to the killer; a full squad earns about twice what one player would.
  share(p, gold, xp) {
    const near = this.teams[p.team].members.filter((q) => q.life !== LIFE.DEAD && (q === p || Math.hypot(q.x - p.x, q.z - p.z) < SHARE_RANGE));
    const k = near.length > 1 ? (1 + 0.35 * (near.length - 1)) / near.length : 1;
    for (const q of near) {
      this.giveGold(q, gold * k);
      this.giveXp(q, xp * k);
    }
  }

  dropItem(id, x, z, y) {
    return dropItem(this, id, x, z, y);
  }

  // ---- death ---------------------------------------------------------------------------------

  // Everything a kill triggers for the killer: on-kill effects of the ability used, items, mastery.
  creditKill(src, u, slot, depth) {
    if (src.life !== LIFE.ALIVE || depth > 3) return;
    const spec = slot >= 0 && slot < 4 ? src.specs[slot] : null;
    if (spec && spec.P.onKill.length) {
      runEffects(this, spec.P.onKill, { p: src, spec, P: spec.P, slot, mul: 1, depth: depth + 1, ox: u.x, oy: u.y, oz: u.z, dx: Math.sin(src.yaw), dy: 0, dz: Math.cos(src.yaw), ax: u.x, ay: u.y, az: u.z, deploy: false }, u, u.x, u.y, u.z, null);
    }
    runHooks(this, src, 'kill', { tgt: u, x: u.x, y: u.y, z: u.z, slot, depth });
  }

  killMonster(u, src, slot, depth, deploy) {
    if (u.dead) return;
    u.dead = true;
    u.hp = 0;
    u.animSeq++;
    if (u.camp && --u.camp.alive <= 0) u.camp.respawnAt = this.time + MONSTER_SCALING.respawn * (u.camp.tier === 3 ? 2.5 : 1);
    monsterDied(this, u, src);
    this.fx('monster_die', u.id, u.x, u.y, u.z, u.x, u.y, u.z, u.radius);
    if (!src || !src.isPlayer) return;
    this.stats(src, 'monsterKills', 1);
    this.stats(src, slot >= 0 ? SLOT_KILLS[slot] : 'killsItems', 1);
    if (deploy) this.deployKill(src, deploy);
    const k = u.summoned ? 0.3 : 1;
    this.share(src, u.def.gold * k, u.def.xp * k * (1 + (0.08 * this.time) / 60));
    if (u.boss) this.announce(`${src.name} toppled the ${u.def.name}`);
    this.creditKill(src, u, slot, depth);
  }

  deployKill(p, d) {
    this.stats(p, 'killsDeploy', 1);
    if (d.isDeploy) this.statMax(p, 'bestDeploy', ++d.kills);
  }

  destroyDeploy(d) {
    if (d.dead) return;
    this.fx('explode', d.owner.id, d.x, d.y, d.z, d.x, d.y, d.z, 1);
    expireDeploy(this, d);
  }

  // Kills by the storm or by monsters go to whoever fought the victim in the last 12 seconds.
  creditFor(u) {
    return u.lastHitBy && this.time - u.lastHitT < 12 && u.lastHitBy.team !== u.team ? u.lastHitBy : null;
  }

  fatal(u, src, slot, depth, deploy) {
    if (u.life === LIFE.DOWNED) {
      u.hp = 0;
      this.die(u, u.downedBy || (src && src.isPlayer ? src : this.creditFor(u)));
      return;
    }
    if (u.life !== LIFE.ALIVE) return;
    if (runHooks(this, u, 'death', { tgt: src, slot }) && u.hp > 0) return;
    u.hp = 0;
    u.lastSm = u.sm;
    const killer = src && src.isPlayer && src !== u ? src : this.creditFor(u);
    if (killer) {
      if (src === killer) {
        this.stats(killer, slot >= 0 ? SLOT_KILLS[slot] : 'killsItems', 1);
        if (deploy) this.deployKill(killer, deploy);
        if (deploy && deploy.isBeast && Math.hypot(deploy.x - killer.x, deploy.z - killer.z) >= 15) this.stats(killer, 'farBeastKills', 1);
      }
      this.killStats(killer, u, src === killer);
    }
    if (this.teams[u.team].members.some((q) => q !== u && q.life === LIFE.ALIVE)) {
      this.resetAction(u);
      goDown(this, u);
      u.downedBy = killer;
      this.push(makeEvent('down', killer ? killer.id : 0, u.id, u.x, u.y, u.z), 0);
      if (killer) this.stats(killer, 'downs', 1);
    } else this.die(u, killer, src);
    if (killer) this.creditKill(killer, u, src === killer ? slot : -1, depth);
  }

  resetAction(u) {
    if (u.sm) u.lastSm = u.sm; // on-kill effects still ask "was it burning?"
    clearStatuses(u);
    u.barrier = 0;
    u.auras.length = 0;
    u.empower.length = 0;
    u.channel = null;
    u.dash = null;
    u.dashT = 0;
    u.animSeq++;
  }

  // Style statistics, counted when the victim goes down.
  killStats(k, u, own) {
    const d = Math.hypot(k.x - u.x, k.y - u.y, k.z - u.z);
    if (own) this.statMax(k, 'longestKill', d); // not when the storm or a monster finished them
    if (d <= 6) this.stats(k, 'closeKills', 1);
    if (k.hp < k.maxHp * 0.3) this.stats(k, 'lowHealthKills', 1);
    if (!k.grounded) this.stats(k, 'airKills', 1);
    if (this.time - k.stealthEnd < 3 || k.sm & M_STEALTH) this.stats(k, 'stealthKills', 1);
    k.streak = k.streak.filter((t) => this.time - t < 10);
    k.streak.push(this.time);
    this.statMax(k, 'bestStreak', k.streak.length);
  }

  // Why you lost: who it was, with what, and how close it was.
  tellFallen(u, killer) {
    if (!killer || killer === u) return;
    const list = [];
    for (const [key, dmg] of u.hurtBy) {
      if (key >> 3 !== killer.id || dmg < 1) continue;
      const a = killer.abilities[key & 7];
      list.push({ name: a ? a.name : 'items and devices', dmg: Math.round(dmg) });
    }
    list.sort((a, b) => b.dmg - a.dmg);
    list.length = Math.min(3, list.length);
    this.sendTo(u, {
      t: 'fallen', by: killer.name, charId: killer.charId, hp: Math.max(0, Math.ceil(killer.hp)), maxHp: killer.maxHp,
      what: list.map((q) => q.name), dmg: list.map((q) => q.dmg),
    });
  }

  die(u, killer, src = null) {
    if (u.life === LIFE.DEAD || this.winner >= 0) return;
    u.life = LIFE.DEAD;
    u.hp = 0;
    u.deadT = 0;
    u.killerId = killer ? killer.id : 0;
    this.resetAction(u);
    this.push(makeEvent('kill', killer ? killer.id : 0, u.id, u.x, u.y, u.z), -1);
    const text = killer ? `${killer.name} eliminated ${u.name}` : u.left ? `${u.name} left` : src && src.isMonster ? `${u.name} was slain by a ${src.def.name}` : `${u.name} was lost to the storm`;
    this.push(makeEvent('feed', killer ? killer.id : 0, u.id, 0, 0, 0, 0, 0, 0, 0, text), -1);
    if (killer) killer.kills++;
    if (u.human && !u.left) this.tellFallen(u, killer);
    for (const [id, t] of u.hitters) {
      const q = this.byId.get(id);
      if (q && q !== killer && this.time - t < 15) this.stats(q, 'assists', 1);
    }
    if (this.mode.cup) { // who is out, and what comes next: tournament.js
      u.diedAt = this.time;
      this.aliveCount--;
      const mates = this.teams[u.team].members;
      if (!mates.some((q) => q.life === LIFE.ALIVE)) for (const q of mates) if (q.life === LIFE.DOWNED) this.die(q, q.downedBy);
      return;
    }
    if (!this.mode.br) {
      endRound(this, u);
      return;
    }
    clearOffers(u);
    u.diedAt = this.time;
    this.aliveCount--;
    if (killer && killer.life !== LIFE.DEAD) this.share(killer, 30 + u.gold * 0.5, 55 + 18 * u.level);
    dropLoot(this, u);
    const team = this.teams[u.team];
    if (team.out || team.members.some((q) => q.life === LIFE.ALIVE)) return;
    // Last one standing fell: anyone still crawling goes with them.
    team.out = true;
    team.place = this.teamsLeft;
    for (const q of team.members) if (q.life === LIFE.DOWNED) this.die(q, q.downedBy);
    this.teamsLeft--;
    for (const q of team.members) {
      q.place = team.place;
      if (q.human && !q.done) this.report(q);
    }
    if (this.teamsLeft <= 1) this.finish(this.teams.findIndex((t) => !t.out));
    else if (this.teamsLeft === 10) this.announce(this.mode.teamSize === 1 ? '10 players left' : '10 teams left');
  }

  // The storm that matters to a player: in a tournament every pit has its own.
  stormOf(p) {
    return (p.fight && p.fight.storm) || this.storm;
  }

  // Duel: wipe everything between rounds.
  resetField() {
    this.timers.length = 0;
    this.projectiles.length = 0;
    this.zones.length = 0;
    this.deploys.length = 0;
    this.pickups.length = 0;
    clearBeasts(this);
  }

  // ---- services for the other modules --------------------------------------------------------

  after(delay, fn) {
    if (this.timers.length >= MAX_TIMERS) return; // something feeds itself: lose effects rather than the server
    this.timers.push({ t: this.time + delay, fn });
  }
  runTimers() {
    const list = this.timers;
    if (!list.length) return;
    const due = [];
    let k = 0;
    for (let i = 0; i < list.length; i++) {
      if (list[i].t <= this.time + 1e-6) due.push(list[i]);
      else list[k++] = list[i];
    }
    list.length = k;
    for (const q of due) q.fn();
  }

  rebuildHash() {
    const h = this.hash;
    h.clear();
    for (const p of this.players) if (p.life !== LIFE.DEAD) h.add(p);
    for (const u of this.monsters) if (!u.dead) h.add(u);
    for (const b of this.beasts) if (!b.dead) h.add(b);
    for (const d of this.deploys) if (!d.dead && !d.trap) h.add(d);
  }
  query(x, z, r, buf) {
    return this.hash.query(x, z, r, buf);
  }
  // Query buffers nest (an explosion inside an explosion), so they are borrowed and returned.
  grab() {
    return this.bufs.pop() || [];
  }
  free(buf) {
    buf.length = 0;
    this.bufs.push(buf);
  }

  hiddenFrom(u, viewer) {
    if (u.team === viewer.team) return false;
    if (u.isBeast) return !!(u.sm & M_STEALTH) && Math.hypot(u.x - viewer.x, u.z - viewer.z) > 5.5;
    if (!u.isPlayer) return false;
    if (u.buriedT > this.time) return true;
    if (!(u.sm & M_STEALTH)) return false;
    const dx = u.x - viewer.x;
    const dz = u.z - viewer.z;
    return dx * dx + dz * dz > 30;
  }

  // Closest enemy of p to a point that is visible from it. `skip` holds units, or ids when idsOnly is set.
  nearestHostile(p, x, y, z, r, skip, idsOnly = false, ignoreDeploys = false) {
    const buf = this.grab();
    this.query(x, z, r, buf);
    let best = null;
    let bd = r;
    for (let i = 0; i < buf.length; i++) {
      const u = buf[i];
      if (!isHostile(this, p, u) || (ignoreDeploys && u.isDeploy) || u.life === LIFE.DOWNED) continue;
      if (skip.length && skip.includes(idsOnly ? u.id : u)) continue;
      const ey = u.y + u.height * 0.5;
      const d = Math.hypot(u.x - x, ey - y, u.z - z) - u.radius;
      if (d >= bd || this.hiddenFrom(u, p)) continue;
      if (!this.world.los(x, y, z, u.x, u.y + u.height * 0.7, u.z)) continue;
      bd = d;
      best = u;
    }
    this.free(buf);
    return best;
  }

  stats(p, key, v) {
    if (p.isPlayer) p.rec[key] = (p.rec[key] || 0) + v;
  }
  statMax(p, key, v) {
    if (p.isPlayer && v > (p.rec[key] || 0)) p.rec[key] = v;
  }

  playAnim(p, name, dur, keep = false) {
    const a = ANIM_IDX[name];
    if (!keep || p.anim !== a || p.animT <= 0) p.animSeq++;
    p.anim = a;
    p.animT = dur;
  }

  breakStealth(p) {
    clearStatus(p, 'stealth');
    p.stealthEnd = this.time;
    p.ambushUntil = this.time + 1.5;
  }

  // ---- forced movement -----------------------------------------------------------------------

  // kind 'dash': (x,y,z) is a velocity held for `dur`; 'impulse': velocity to add once; 'teleport': position;
  // 'root': cannot move for `dur`. The client answers with moveAck.
  sendMove(p, kind, x, y, z, dur, fly, yaw) {
    if (!p.human) return 0;
    const id = ++p.moveSeq;
    if (kind === 'teleport') p.tpId = id;
    if (p.sent.length < 32) p.sent.push({ id, at: this.time });
    const r = (v) => Math.round(v * 1000) / 1000;
    this.sendTo(p, { t: 'move', id, kind, x: r(x), y: r(y), z: r(z), dur: r(dur), fly: !!fly, turn: yaw !== undefined, yaw: r(yaw || 0) });
    return id;
  }
  forceDash(p, vx, vy, vz, dur, fly) {
    if (!p.human) {
      startDash(p, vx, vy, vz, dur, fly);
      return 0;
    }
    allowMove(p, Math.hypot(vx, vz) * dur * 1.15 + 2, fly ? vy * dur : (vy * vy) / 56, dur + 1.2);
    p.push = null;
    return this.sendMove(p, 'dash', vx, vy, vz, dur, fly);
  }
  impulse(p, x, y, z) {
    if (!p.human) {
      addImpulse(p, x, y, z);
      return;
    }
    p.lift = y + (p.flung && this.time - p.flungAt < 0.5 ? p.lift : 0); // two at once lift higher
    const up = p.lift + JUMP_SPEED * p.stats.jump; // it may come on top of a jump
    allowMove(p, 0, y > 0 ? (up * up) / (2 * GRAVITY) : 0, 1.3);
    allowShove(p, x, z, y > 0 ? (2 * (y + Math.max(0, p.vy))) / GRAVITY + 0.1 : 0, 1.3);
    const id = this.sendMove(p, 'impulse', x, y, z, 0, false);
    if (y > 0) fling(p, id, this.time);
    trackPush(this, p, id, x, y, z);
  }
  // yaw: turns the player as well (arriving behind somebody)
  teleport(p, x, y, z, yaw) {
    const lim = this.world.half - 3;
    p.x = clamp(x, -lim, lim);
    p.z = clamp(z, -lim, lim);
    p.y = y;
    if (keepInPit(p, p)) p.y = y = this.world.groundAt(p.x, p.z, 1e3) + 0.05;
    p.vx = p.vy = p.vz = 0;
    p.grounded = true;
    standAt(p, y);
    allowMove(p, 0, 2, 1);
    p.push = null;
    if (yaw !== undefined) {
      p.yaw = p.input.yaw = yaw;
      if (p.brain) p.brain.yaw = yaw;
    }
    this.sendMove(p, 'teleport', p.x, p.y, p.z, 0, false, yaw);
  }

  // ---- events --------------------------------------------------------------------------------
  // p1: -1 everyone, 0 everyone nearby, otherwise the player it concerns (p2 = a second one).

  push(e, p1, p2 = 0) {
    if (!this.hadHumans) return;
    e.x = Math.round(e.x * 100) / 100;
    e.y = Math.round(e.y * 100) / 100;
    e.z = Math.round(e.z * 100) / 100;
    this.events.push({ e, p1, p2 });
  }
  fx(id, src, x, y, z, x2, y2, z2, r) {
    if (!this.hadHumans) return;
    const q = (v) => Math.round(v * 100) / 100;
    this.events.push({ e: makeEvent('fx', src, 0, q(x), q(y), q(z), q(x2), q(y2), q(z2), q(r), id), p1: 0, p2: 0 });
  }
  hitEvent(src, u, amount, s, x, y, z) {
    if (!this.hadHumans) return;
    const a = src && src.isDeploy ? src.owner : src;
    this.push(makeEvent('hit', a ? a.id : 0, u.id, x, y, z, 0, 0, 0, Math.max(1, Math.round(amount)), s), a && a.isPlayer ? a.id : u.id, u.id);
  }
  healEvent(src, u, amount) {
    this.push(makeEvent('heal', src.id, u.id, u.x, u.y + 1.5, u.z, 0, 0, 0, Math.round(amount)), src.id, u.id);
  }
  announce(text) {
    this.push(makeEvent('announce', 0, 0, 0, 0, 0, 0, 0, 0, 0, text), -1);
  }
}
