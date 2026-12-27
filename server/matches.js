// Runs the matches: creates them, steps them at a fixed 20 Hz, connects players to them and hands
// finished results to the account layer. A Match never sees a socket and never sees the database.
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { DT, MODES } from '../shared/constants.js';

const isDuel = (mode) => !!MODES[mode].duel;
import { cleanResult, publicResult } from './progress.js';
import { pickBotNames } from './botnames.js';
import { WorldStock } from './prepare.js';

const STEP = DT * 1000;
const MAX_CATCH_UP = 4; // ticks a match may run late after a hiccup; anything beyond is skipped
const REPLAYED = ['storm', 'chests', 'round']; // latest one of each is sent again after a reconnect
const BREATHER = 2; // ms for the network between two ticks when the loop is behind
const UNSURE_MS = 2000; // a result sent this shortly before the last sign of life may not have arrived
const clock = () => performance.now(); // monotonic

// Tells the addresses of one player's opponents apart without storing them: only 24 bits are kept, so
// hundreds of IPv4 addresses share each value.
const netTag = (address) => (address ? createHash('sha256').update(address).digest('hex').slice(0, 6) : '');

// What a match needs to know about a human in one of its places.
const seat = (h) => ({ name: h.name, human: true, charId: h.charId, loadout: h.loadout, mastery: h.mastery });

export class MatchHost {
  // sendToUser(userId, msg) delivers to the user's current socket, if any. addressOf(userId) is where that
  // socket comes from, '' when there is none.
  constructor({ Match, catalog, saver, config, log, sendToUser, isOnline = () => true, addressOf = () => '' }) {
    Object.assign(this, { Match, catalog, saver, config, log, sendToUser, isOnline, addressOf });
    this.matches = new Map(); // id -> record
    this.byUser = new Map(); // userId -> {rec, human}
    this.results = new Map(); // userId -> {msg, at, sent, timer}: the last result, in case it did not arrive
    this.marks = new Map(); // userId -> promise: "seen" marks being written, in order
    this.timer = null; // {cancel()} of the next loop pass
    this.stats = { ticks: 0, skipped: 0, tickMs: 0, worstMs: 0 }; // tickMs: all matches together, per 50 ms step
    this.stopping = false;
    this.worlds = new WorldStock({ size: config.readyMaps, delayMs: 1000, log });
  }

  // Makes maps in advance while nothing runs.
  prepare() {
    this.worlds.refill(() => !this.matches.size);
  }

  // Somebody entered the queue for a new match of this mode.
  expect(mode) {
    if (MODES[mode].br && !this.stopping) this.worlds.need();
  }

  _count(duel) {
    let n = 0;
    for (const rec of this.matches.values()) if (isDuel(rec.mode) === duel) n++;
    return n;
  }

  // Whether a new match may start. Duels have places of their own, because one costs a small part of a
  // battle royale. Nothing starts while the running matches already use most of the time there is.
  hasRoom(mode) {
    const duel = isDuel(mode);
    return !this.stopping && this._count(duel) < (duel ? this.config.maxDuels : this.config.maxMatches) && this.stats.tickMs < this.config.maxTickMs;
  }

  // Somebody waits for a place: ends a match in which every human is out and has had a while to watch.
  // Their results are already saved. Returns whether a match was closed.
  makeRoom(mode) {
    const duel = isDuel(mode);
    for (const rec of this.matches.values()) {
      if (isDuel(rec.mode) !== duel || this._living(rec) || clock() - rec.watchedSince < this.config.watchedMs) continue;
      for (const h of rec.humans.values()) {
        if (!h.left) this.sendToUser(h.userId, { t: 'error', code: 'match_closed', msg: 'Everyone here is out, so this match made room for waiting players.' });
      }
      this._remove(rec, 'watched only');
      return true;
    }
    return false;
  }

  _living(rec) {
    let n = 0;
    for (const h of rec.humans.values()) if (!h.done && !h.left) n++;
    return n;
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
    const { seed, world } = this.worlds.take(def.map);
    const rec = {
      id: randomUUID(), mode, seed, match: null, startedAt: clock(),
      humans: new Map(), errors: 0, handleErrors: 0, over: false, total: count, watchedSince: Infinity, next: clock() + STEP, last: 0, ms: 0,
    };
    for (let team = 0; team < count; team++) {
      for (let i = 0; i < def.teamSize; i++) {
        const h = teams[team]?.[i];
        const id = players.length + 1; // numbers, because snapshots are flat number arrays
        if (h) {
          players.push({ id, ...seat(h), team });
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
        id: rec.id, mode, seed, world, players,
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
    rec.startedAt = clock();
    for (const [pid, h] of rec.humans) if (!h.replay.match) this._sendMatch(rec, pid);
    this.log.info('match started', { matchId: rec.id, mode, humans: humans.length, bots: players.length - humans.length, setupMs: Math.round(performance.now() - t0) });
    rec.next = clock() + STEP;
    this._wake();
    return rec;
  }

  // h.offline: the connection dropped while the place in the queue was held. The player has the usual
  // time to come back; `arrived` stays false until then.
  _addHuman(rec, pid, h) {
    const human = {
      pid, userId: h.userId, name: h.name, charId: h.charId, connected: !h.offline, arrived: !h.offline, done: false, left: false, address: this.addressOf(h.userId),
      grace: h.offline ? setTimeout(() => this.leave(h.userId), this.config.reconnectMs) : null,
      lastInput: null, replay: {}, offers: new Map(),
    };
    rec.humans.set(pid, human);
    this.byUser.set(h.userId, { rec, human });
    rec.watchedSince = Infinity;
    return human;
  }

  // Lets a group (one player or a whole party) take over bots of one team in a running battle royale.
  // Never one that a member has already been in: that would be a second life, and a second result that
  // cannot count. `wide` is for a full server, see lateJoinFullMs.
  // Optional Match methods:
  //   replaceBot(info) -> player id, or -1 when no bot is left
  //   replaceBots([info, ...]) -> player ids in the same order, all in one team that had no human,
  //                               or [] (and nothing changed) when no team has that many living bots
  lateJoin(mode, group, wide = false) {
    if (!MODES[mode].br || this.stopping) return false;
    const now = clock();
    const open = [...this.matches.values()].filter((rec) => {
      if (rec.mode !== mode || rec.over || !rec.match || rec.match.over) return false;
      if (now - rec.startedAt >= (wide ? this.config.lateJoinFullMs : this.config.lateJoinMs)) return false;
      if (wide && rec.match.teamsLeft <= rec.match.totalTeams / 2) return false;
      for (const h of rec.humans.values()) if (group.some((g) => g.userId === h.userId)) return false;
      return true;
    });
    open.sort((a, b) => this._living(b) - this._living(a) || b.startedAt - a.startedAt); // where the people are
    return open.some((rec) => this._takeSeats(rec, group));
  }

  _takeSeats(rec, group) {
    const { match } = rec;
    let pids;
    try {
      if (typeof match.replaceBots === 'function') pids = match.replaceBots(group.map(seat));
      else if (group.length === 1 && typeof match.replaceBot === 'function') pids = [match.replaceBot(seat(group[0]))];
      else return false;
    } catch (err) {
      this.log.error('taking over bots failed', { matchId: rec.id, err });
      return false;
    }
    if (pids.length !== group.length || !pids.every((pid) => Number.isInteger(pid) && pid >= 0 && !rec.humans.has(pid))) return false;
    const newcomers = group.map((h, i) => {
      const slot = rec.players.find((p) => p.id === pids[i]);
      if (slot) Object.assign(slot, seat(h));
      return this._addHuman(rec, pids[i], h);
    });
    for (const n of newcomers) {
      this._sendMatch(rec, n.pid);
      this._resync(rec, n.pid);
    }
    // Everyone else keeps their world and only learns who took over the bots.
    const { roster } = newcomers[0].replay.match;
    for (const o of rec.humans.values()) {
      if (newcomers.includes(o) || o.left) continue;
      o.replay.match = { ...o.replay.match, roster };
      if (o.connected) this.sendToUser(o.userId, { t: 'roster', roster });
    }
    this.log.info('late join', { matchId: rec.id, mode: rec.mode, players: group.length, seconds: Math.round((clock() - rec.startedAt) / 1000) });
    return true;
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
      if (REPLAYED.includes(t)) h.replay[t] = { msg, at: clock() };
      else if (t === 'offer') h.offers.set(msg.offerId, { msg, at: clock() });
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
      return { ...msg, left: Math.max(0, msg.left - (clock() - at) / 1000) };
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
    if (!this._living(rec)) rec.watchedSince = clock();
    if (!h.arrived) return; // the connection was lost in the queue and never came back: they did not play
    const r = cleanResult(raw || {}, { mode: rec.mode, charId: h.charId, total: rec.total, duel: this._duelInfo(rec, h) });
    if (rec.closing && r.won) {
      // Everyone is being removed because the server stops: the last one out has not won anything.
      r.won = false;
      r.place = Math.min(r.total, 2);
    }
    const { userId } = h;
    // Shown now, or kept for later: a result that arrives during another match would end that one's screen.
    let shown = false;
    const canShow = () => {
      const now = this.byUser.get(userId);
      shown = this.isOnline(userId) && (!now || now.rec === rec);
      return shown;
    };
    const message = (outcome, extra) => ({ t: 'result', ...publicResult({ ...r, matchId: rec.id, outcome }, { missed: false, pending: false, ...extra }) });
    const slow = setTimeout(() => {
      if (canShow()) {
        const note = 'Your result is safe, but saving it takes longer than usual. XP and unlocks follow.';
        this.sendToUser(userId, message({ note }, { pending: true }));
      }
    }, this.config.pendingResultMs);
    slow.unref();
    this.saver.save(userId, rec.id, r, canShow).then((outcome) => {
      clearTimeout(slow);
      const markedSeen = shown;
      if (canShow()) {
        if (!outcome) this.sendToUser(userId, { t: 'error', code: 'not_saved', msg: 'This result could not be saved.' });
        this._deliver(userId, message(outcome || { counted: false, note: 'This result could not be saved.' }), !!outcome);
        if (outcome && !markedSeen) this._mark(userId, rec.id, true);
      } else if (outcome) {
        if (markedSeen) this._mark(userId, rec.id, false);
        const now = this.byUser.get(userId);
        if (!now || now.rec === rec) this._keep(userId, message(outcome), false, true);
      }
    }).catch((err) => this.log.error('result handling failed', { err }));
  }

  // What the account layer needs to tell a real duel from one that was thrown away. foeId '' = a bot.
  _duelInfo(rec, h) {
    if (!isDuel(rec.mode)) return null;
    const round = h.replay.round?.msg;
    const foe = [...rec.humans.values()].find((x) => x !== h);
    return { you: round?.scoreYou ?? 0, foe: round?.scoreFoe ?? 0, foeId: foe?.userId || '', foeNet: netTag(foe?.address) };
  }

  // ---- results that may not have arrived ----

  // The database keeps what a player has not seen for their next sign-in, however late that is.
  _mark(userId, matchId, seen) {
    const p = (this.marks.get(userId) || Promise.resolve())
      .then(() => this.saver.store.setSeen(userId, matchId, seen))
      .catch((err) => this.log.warn('could not mark a result as seen', { reason: err.message }))
      .finally(() => this.marks.get(userId) === p && this.marks.delete(userId));
    this.marks.set(userId, p);
  }

  _keep(userId, msg, sent, stored) {
    this.forgetResult(userId);
    const entry = { msg, at: clock(), sent, stored };
    entry.timer = setTimeout(() => this.results.delete(userId), this.config.resultKeepMs);
    entry.timer.unref();
    this.results.set(userId, entry);
  }

  _deliver(userId, msg, stored) {
    this._keep(userId, msg, this.sendToUser(userId, msg), stored);
  }

  // After a sign-in: sends every result the player cannot have seen.
  async missedResults(userId) {
    const now = this.byUser.get(userId);
    const e = this.results.get(userId);
    if (now && now.rec.id !== e?.msg.matchId) return; // back in a running match: later
    if (e && !e.sent) {
      e.at = clock();
      e.sent = this.sendToUser(userId, { ...e.msg, missed: true });
      if (e.sent && e.stored) this._mark(userId, e.msg.matchId, true);
    }
    if (now) return;
    await this.marks.get(userId);
    for (const row of await this.saver.store.takeUnseen(userId, 5)) {
      if (row.matchId === e?.msg.matchId && e.sent) continue;
      const msg = { t: 'result', ...publicResult(row, { missed: true, pending: false }) };
      if (this.byUser.has(userId) || !this.sendToUser(userId, msg)) this._mark(userId, row.matchId, false);
    }
  }

  forgetResult(userId) {
    clearTimeout(this.results.get(userId)?.timer);
    this.results.delete(userId);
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

  // heardAt: when the connection last gave a sign of life. A result sent after that was probably lost.
  disconnect(userId, heardAt = Infinity) {
    const result = this.results.get(userId);
    if (result?.sent && result.at > heardAt - UNSURE_MS) {
      result.sent = false;
      if (result.stored) this._mark(userId, result.msg.matchId, false);
    }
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
    human.arrived = true;
    human.address = this.addressOf(userId) || human.address;
    this.sendToUser(userId, { ...human.replay.match, tick: rec.match.tickNo ?? human.replay.match.tick });
    this._resync(rec, human.pid);
    return true;
  }

  // ---- loop ----

  // Every match keeps its own schedule and only one is ticked per pass. Between two passes the sockets
  // always get a turn, so that input and snapshots keep flowing however late the ticks are.
  _wake() {
    if (this.stopping || !this.matches.size) return;
    this.timer?.cancel();
    let next = Infinity;
    for (const rec of this.matches.values()) next = Math.min(next, rec.next);
    const wait = next - clock();
    // An overdue timer set from here would run in this same timer phase, before any socket is served.
    // setImmediate gets past that, and the short pause lets compressed messages finish.
    const t = {};
    if (wait < 1) t.immediate = setImmediate(() => (t.timeout = setTimeout(() => this._loop(), BREATHER)));
    else t.timeout = setTimeout(() => this._loop(), wait);
    t.cancel = () => {
      clearImmediate(t.immediate);
      clearTimeout(t.timeout);
    };
    this.timer = t;
  }

  // Duels go first: they are cheap, and a battle royale that overloads the machine should slow only itself
  // down. Otherwise they take turns.
  _due(now) {
    let best = null;
    for (const rec of this.matches.values()) {
      if (rec.next - now >= 1) continue;
      const duel = rec.mode === 'duel';
      if (!best || (duel && best.mode !== 'duel') || (duel === (best.mode === 'duel') && rec.last < best.last)) best = rec;
    }
    return best;
  }

  // `next` advances by exactly one step per tick, so timer jitter never adds up. When the machine
  // cannot keep up, ticks are skipped (the game slows down) rather than piling up without end.
  _loop() {
    this.timer = null;
    const t0 = clock();
    const rec = this._due(t0);
    if (rec) {
      rec.last = t0;
      this._tick(rec);
      const ms = clock() - t0;
      rec.ms = rec.ms ? rec.ms + (ms - rec.ms) * 0.05 : ms;
      rec.next += STEP;
      const late = clock() - rec.next;
      if (late > STEP * MAX_CATCH_UP) {
        const skip = Math.floor(late / STEP);
        this.stats.skipped += skip;
        rec.next += skip * STEP;
      }
      this.stats.ticks++;
      this.stats.worstMs = Math.max(this.stats.worstMs * 0.999, ms);
      this._load();
    }
    this._wake();
  }

  _load() {
    let sum = 0;
    for (const rec of this.matches.values()) sum += rec.ms || 0;
    this.stats.tickMs = sum;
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
      if (clock() - rec.startedAt > this.config.maxMatchMs) {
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
      if (!h.done && h.arrived && why !== 'aborted') this.log.error('a match ended without a result for a player', { matchId: rec.id, userId: h.userId, why });
    }
    if (why !== 'aborted') this.log.info('match removed', { matchId: rec.id, mode: rec.mode, why, seconds: Math.round((clock() - rec.startedAt) / 1000) });
    this._load();
    if (!this.matches.size) {
      this.timer?.cancel();
      this.timer = null;
      if (!this.stopping) this.prepare();
    }
  }

  // Ends every match now, so that kills and achievements made so far are saved.
  stop() {
    this.stopping = true;
    this.worlds.stop();
    this.timer?.cancel();
    this.timer = null;
    for (const rec of [...this.matches.values()]) {
      rec.closing = true;
      for (const h of rec.humans.values()) if (!h.left) this.leave(h.userId);
    }
  }
}
