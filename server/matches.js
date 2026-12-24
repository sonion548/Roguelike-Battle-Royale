// Runs the matches: creates them, steps them at a fixed 20 Hz, connects players to them and hands
// finished results to the account layer. A Match never sees a socket and never sees the database.
import { randomInt, randomUUID } from 'node:crypto';
import { DT, MODES } from '../shared/constants.js';
import { cleanResult } from './progress.js';
import { pickBotNames } from './botnames.js';

const STEP = DT * 1000;
const MAX_CATCH_UP = 4; // ticks run back to back after a hiccup; anything beyond is skipped
const REPLAYED = ['storm', 'chests', 'round']; // latest one of each is sent again after a reconnect

export class MatchHost {
  // sendToUser(userId, msg) delivers to the user's current socket, if any.
  constructor({ Match, catalog, saver, config, log, sendToUser }) {
    Object.assign(this, { Match, catalog, saver, config, log, sendToUser });
    this.matches = new Map(); // id -> record
    this.byUser = new Map(); // userId -> {rec, human}
    this.timer = null;
    this.stats = { ticks: 0, skipped: 0, tickMs: 0, worstMs: 0 };
    this.stopping = false;
  }

  hasRoom() {
    return !this.stopping && this.matches.size < this.config.maxMatches;
  }

  // Still playing (not dead, not left): such a user may not queue for another match.
  isPlaying(userId) {
    const e = this.byUser.get(userId);
    return !!e && !e.human.done;
  }

  // teams: [[{userId, name, charId, loadout, mastery}]]. Bots fill every remaining slot.
  create(mode, teams) {
    const def = MODES[mode];
    const count = def.players / def.teamSize;
    const humans = teams.flat();
    const names = pickBotNames(def.players - humans.length, humans.map((h) => h.name));
    const players = [];
    const rec = {
      id: randomUUID(), mode, seed: randomInt(1, 2 ** 31 - 1), match: null, startedAt: Date.now(),
      humans: new Map(), errors: 0, handleErrors: 0, over: false, total: count,
    };
    for (let team = 0; team < count; team++) {
      for (let i = 0; i < def.teamSize; i++) {
        const h = teams[team]?.[i];
        const id = players.length + 1; // numbers, because snapshots are flat number arrays
        if (h) {
          players.push({ id, name: h.name, human: true, charId: h.charId, loadout: h.loadout, mastery: h.mastery, team });
          this._addHuman(rec, id, h);
        } else {
          const charId = this.catalog.charIds[randomInt(this.catalog.charIds.length)];
          players.push({
            id, name: names.pop(), human: false, charId, loadout: this.catalog.randomLoadout(charId), mastery: Math.random() < 0.1, team,
          });
        }
      }
    }
    rec.players = players;
    this.matches.set(rec.id, rec);
    const t0 = performance.now();
    try {
      rec.match = new this.Match({
        id: rec.id, mode, seed: rec.seed, players,
        send: (pid, msg) => this._send(rec, pid, msg),
        onPlayerDone: (pid, result) => this._playerDone(rec, pid, result),
        onEnd: () => {
          rec.over = true;
        },
      });
      rec.match.start();
    } catch (err) {
      this._abort(rec, 'the match could not start', err);
      return null;
    }
    rec.startedAt = Date.now();
    for (const [pid, h] of rec.humans) if (!h.replay.match) this._sendMatch(rec, pid);
    this.log.info('match started', { matchId: rec.id, mode, humans: humans.length, bots: players.length - humans.length, setupMs: Math.round(performance.now() - t0) });
    this._startLoop();
    return rec;
  }

  _addHuman(rec, pid, h) {
    const human = {
      pid, userId: h.userId, name: h.name, charId: h.charId, connected: true, done: false, left: false, grace: null,
      lastInput: null, replay: {}, offers: new Map(),
    };
    rec.humans.set(pid, human);
    this.byUser.set(h.userId, { rec, human });
    return human;
  }

  // Lets a human take over a living bot in a battle royale that has only just started.
  // Optional Match method: replaceBot({name, human, charId, loadout, mastery}) -> player id, or -1 when
  // no bot is left. The match uses the bot's id, team and position.
  lateJoin(mode, h) {
    if (!MODES[mode].br || this.stopping) return false;
    for (const rec of this.matches.values()) {
      if (rec.mode !== mode || rec.over || !rec.match || typeof rec.match.replaceBot !== 'function') continue;
      if (Date.now() - rec.startedAt >= this.config.lateJoinMs) continue;
      let pid;
      try {
        pid = rec.match.replaceBot({ name: h.name, human: true, charId: h.charId, loadout: h.loadout, mastery: h.mastery });
      } catch (err) {
        this.log.error('replaceBot failed', { matchId: rec.id, err });
        continue;
      }
      if (!Number.isInteger(pid) || pid < 0 || rec.humans.has(pid)) continue;
      const slot = rec.players.find((p) => p.id === pid);
      if (slot) Object.assign(slot, { name: h.name, human: true, charId: h.charId, loadout: h.loadout, mastery: h.mastery });
      this._addHuman(rec, pid, h);
      this._sendMatch(rec, pid);
      this._resync(rec, pid);
      // Everyone else keeps their world and only learns who took over the bot.
      const { roster } = rec.humans.get(pid).replay.match;
      for (const o of rec.humans.values()) {
        if (o.pid === pid || o.left) continue;
        o.replay.match = { ...o.replay.match, roster };
        if (o.connected) this.sendToUser(o.userId, { t: 'roster', roster });
      }
      this.log.info('late join', { matchId: rec.id, mode });
      return true;
    }
    return false;
  }

  // ---- messages from the match ----

  _send(rec, pid, msg) {
    const h = rec.humans.get(pid);
    if (!h || h.left) return;
    const t = msg.t;
    if (t === 'result') return; // sent by _playerDone, which knows XP and unlocks
    if (t === 'match') h.replay.match = msg;
    else {
      if (!h.replay.match) this._sendMatch(rec, pid);
      if (REPLAYED.includes(t)) h.replay[t] = { msg, at: Date.now() };
      else if (t === 'offer') h.offers.set(msg.offerId, { msg, at: Date.now() });
    }
    if (h.connected) this.sendToUser(h.userId, msg);
  }

  _sendMatch(rec, pid) {
    const h = rec.humans.get(pid);
    const you = rec.players.find((p) => p.id === pid);
    h.replay.match = {
      t: 'match', matchId: rec.id, mode: rec.mode, map: MODES[rec.mode].map, seed: rec.seed, you: pid, team: you ? you.team : 0,
      tick: rec.match?.tickNo ?? 0,
      roster: rec.players.map(({ id, name, charId, team, human }) => ({ id, name, charId, team, human })),
    };
    if (h.connected) this.sendToUser(h.userId, h.replay.match);
  }

  // Optional Match method: resync(playerId) sends the player everything that is normally sent only
  // once or only on change. Without it the last known messages are repeated.
  _resync(rec, pid) {
    const h = rec.humans.get(pid);
    if (typeof rec.match.resync === 'function') {
      try {
        rec.match.resync(pid);
        return;
      } catch (err) {
        this.log.error('resync failed', { matchId: rec.id, err });
      }
    }
    const aged = ({ msg, at }) => {
      if (!(msg.left > 0)) return msg;
      return { ...msg, left: Math.max(0, msg.left - (Date.now() - at) / 1000) };
    };
    for (const t of REPLAYED) if (h.replay[t]) this.sendToUser(h.userId, aged(h.replay[t]));
    for (const [id, o] of h.offers) {
      const m = aged(o);
      if (o.msg.left > 0 && m.left <= 0) h.offers.delete(id);
      else this.sendToUser(h.userId, m);
    }
  }

  _playerDone(rec, pid, raw) {
    const h = rec.humans.get(pid);
    if (!h || h.done) return;
    h.done = true;
    const r = cleanResult(raw || {}, { mode: rec.mode, charId: h.charId, total: rec.total });
    if (rec.closing && r.won) {
      // Everyone is being removed because the server stops: the last one out has not won anything.
      r.won = false;
      r.place = Math.min(r.total, 2);
    }
    const { userId } = h;
    this.saver.save(userId, rec.id, r).then((outcome) => {
      const now = this.byUser.get(userId);
      if (now && now.rec !== rec) return; // already in the next match
      if (!outcome) this.sendToUser(userId, { t: 'error', code: 'not_saved', msg: 'This result could not be saved.' });
      const o = outcome || { xp: 0, unlocked: [], masteryWins: 0 };
      this.sendToUser(userId, {
        t: 'result', place: r.place, total: r.total, won: r.won, kills: r.kills, damage: r.damage, level: r.level, seconds: r.seconds,
        xp: o.xp, unlocked: o.unlocked, masteryWins: o.masteryWins,
      });
    }).catch((err) => this.log.error('result handling failed', { err }));
  }

  // ---- messages from the player ----

  handle(userId, msg) {
    const e = this.byUser.get(userId);
    if (!e) return false;
    const { rec, human } = e;
    if (msg.t === 'input') human.lastInput = msg;
    else if (msg.t === 'pick') human.offers.delete(msg.offerId);
    this._call(rec, 'handle', human.pid, msg);
    return true;
  }

  _call(rec, method, ...args) {
    try {
      rec.match[method](...args);
    } catch (err) {
      if (++rec.handleErrors <= 20) this.log.error(`match.${method} threw`, { matchId: rec.id, args, err });
    }
  }

  // The player gives up (or watched enough). The match keeps running for the others.
  leave(userId) {
    const e = this.byUser.get(userId);
    if (!e) return false;
    const { rec, human } = e;
    clearTimeout(human.grace);
    this._call(rec, 'leave', human.pid); // reports the result through onPlayerDone
    human.left = true;
    human.connected = false;
    this.byUser.delete(userId);
    // Nobody is playing or watching any more: do not simulate bots for an empty room.
    if ([...rec.humans.values()].every((h) => h.left)) this._remove(rec, 'empty');
    return true;
  }

  disconnect(userId) {
    const e = this.byUser.get(userId);
    if (!e) return;
    const { rec, human } = e;
    if (human.done) {
      this.leave(userId);
      return;
    }
    human.connected = false;
    if (human.lastInput) {
      // Stand still instead of running on with the last keys held down.
      this._call(rec, 'handle', human.pid, { ...human.lastInput, seq: human.lastInput.seq + 1, btn: 0, vx: 0, vy: 0, vz: 0 });
    }
    clearTimeout(human.grace);
    human.grace = setTimeout(() => this.leave(userId), this.config.reconnectMs);
  }

  // Returns true when the user was put back into a running match.
  resume(userId) {
    const e = this.byUser.get(userId);
    if (!e) return false;
    const { rec, human } = e;
    clearTimeout(human.grace);
    human.connected = true;
    this.sendToUser(userId, { ...human.replay.match, tick: rec.match.tickNo ?? human.replay.match.tick });
    this._resync(rec, human.pid);
    return true;
  }

  // ---- loop ----

  _startLoop() {
    if (this.timer || !this.matches.size) return;
    this.next = performance.now() + STEP;
    this._schedule();
  }

  _schedule() {
    this.timer = setTimeout(() => this._loop(), Math.max(0, this.next - performance.now()));
  }

  // `next` advances by exactly one step per tick, so timer jitter never adds up. When the machine
  // cannot keep up, ticks are skipped (the game slows down) rather than piling up without end.
  _loop() {
    this.timer = null;
    const t0 = performance.now();
    for (const rec of [...this.matches.values()]) this._tick(rec);
    const ms = performance.now() - t0;
    this.stats.ticks++;
    this.stats.tickMs += (ms - this.stats.tickMs) * 0.05;
    this.stats.worstMs = Math.max(this.stats.worstMs * 0.999, ms);
    if (!this.matches.size) return;
    this.next += STEP;
    const late = performance.now() - this.next;
    if (late > STEP * MAX_CATCH_UP) {
      const skip = Math.floor(late / STEP);
      this.stats.skipped += skip;
      this.next += skip * STEP;
    }
    this._schedule();
  }

  _tick(rec) {
    if (!rec.over && !rec.match.over) {
      try {
        rec.match.tick();
        rec.errors = 0;
      } catch (err) {
        rec.errors++;
        rec.totalErrors = (rec.totalErrors || 0) + 1;
        this.log.error('match.tick threw', { matchId: rec.id, mode: rec.mode, seed: rec.seed, err });
        if (rec.errors >= 3 || rec.totalErrors >= 20) {
          this._abort(rec, 'the simulation failed', err);
          return;
        }
      }
      if (Date.now() - rec.startedAt > this.config.maxMatchMs) {
        this._abort(rec, 'the match ran too long');
        return;
      }
    }
    if (rec.over || rec.match.over) this._remove(rec, 'finished');
  }

  _abort(rec, reason, err) {
    this.log.error('match aborted', { matchId: rec.id, mode: rec.mode, reason, ...(err ? { err } : {}) });
    for (const h of rec.humans.values()) {
      if (!h.left && !h.done) this.sendToUser(h.userId, { t: 'error', code: 'match_aborted', msg: 'The match had to be stopped because of a server problem. It does not count.' });
    }
    this._remove(rec, 'aborted');
  }

  _remove(rec, why) {
    if (!this.matches.delete(rec.id)) return;
    rec.over = true;
    for (const h of rec.humans.values()) {
      clearTimeout(h.grace);
      if (this.byUser.get(h.userId)?.rec === rec) this.byUser.delete(h.userId);
      if (!h.done && why !== 'aborted') this.log.error('a match ended without a result for a player', { matchId: rec.id, userId: h.userId, why });
    }
    if (why !== 'aborted') this.log.info('match removed', { matchId: rec.id, mode: rec.mode, why, seconds: Math.round((Date.now() - rec.startedAt) / 1000) });
    if (!this.matches.size && this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  // Ends every match now, so that kills and achievements made so far are saved.
  stop() {
    this.stopping = true;
    clearTimeout(this.timer);
    this.timer = null;
    for (const rec of [...this.matches.values()]) {
      rec.closing = true;
      for (const h of rec.humans.values()) if (!h.left) this.leave(h.userId);
    }
  }
}
