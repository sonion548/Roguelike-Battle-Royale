// Queues and parties. Each mode has a list of open lobbies; the first human to queue starts a countdown
// and everyone who queues for that mode before it ends is in the same match. Without an open lobby, a
// newcomer takes over bots in a match that started a moment ago.
//
// The server tells every player when their queue state changes: `queued` with a mode while they wait,
// `queued` with mode '' as soon as they no longer do, `match` when it starts.
import { randomInt } from 'node:crypto';
import { MODES } from '../shared/constants.js';
import { hasMastery } from './progress.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;
const PARTY_MAX = Math.max(...Object.values(MODES).map((m) => m.teamSize));
// Team modes: one team. Duel: both sides, so two friends can fight each other.
const partyLimit = (mode) => (MODES[mode].duel ? MODES[mode].players : MODES[mode].teamSize);
const clock = () => performance.now(); // monotonic

// Fits groups (arrays of players who must stay together) into teams, largest first.
// Returns the teams, or null when they do not fit.
export function packTeams(groups, teamSize, teamCount) {
  const teams = [];
  for (const g of [...groups].sort((a, b) => b.length - a.length)) {
    if (g.length > teamSize) return null;
    let team = teams.find((t) => t.length + g.length <= teamSize);
    if (!team) {
      if (teams.length >= teamCount) return null;
      teams.push((team = []));
    }
    team.push(...g);
  }
  return teams;
}

export class Matchmaker {
  constructor({ host, store, catalog, config, log, sendToUser, isOnline }) {
    Object.assign(this, { host, store, catalog, config, log, sendToUser, isOnline });
    this.lobbies = new Map(Object.keys(MODES).map((m) => [m, []]));
    // code -> {code, former, mode, nextId, members: Map(userId -> {id, userId, name, entry, timer})}
    // entry: what the member queues with, null while they are not ready. mode: '' while nobody is ready.
    this.parties = new Map();
    this.partyOf = new Map(); // userId -> party
    this.lobbyOf = new Map(); // userId -> lobby
    this.held = new Map(); // userId -> timer: disconnected, but still in the queue
    this.requests = new Map(); // userId -> number of the latest queue request
    this.requestSeq = 0;
    this.interval = null;
    this.stopping = false;
  }

  error(userId, code, msg) {
    this.sendToUser(userId, { t: 'error', code, msg });
  }

  // ---- queue ----

  async queue(user, msg) {
    const { userId } = user;
    if (this.stopping) return this.error(userId, 'restarting', 'The server is restarting, try again in a minute.');
    const n = ++this.requestSeq;
    this.requests.set(userId, n);
    let profile;
    try {
      profile = await this.store.getProfile(userId);
    } catch (err) {
      this.log.error('could not load a profile for the queue', { err });
      if (this.requests.get(userId) === n) this.requests.delete(userId);
      return this.error(userId, 'server_error', 'Your account could not be loaded, try again.');
    }
    // A newer request or an unqueue happened while the database was working.
    if (this.requests.get(userId) !== n || this.stopping) return undefined;
    this.requests.delete(userId);
    if (!profile) return this.error(userId, 'auth', 'This account no longer exists.');
    if (this.host.isPlaying(userId)) return this.error(userId, 'in_match', 'You are already in a match.');
    const check = this.catalog.checkLoadout(msg.charId, msg.loadout, profile.achievements);
    if (check.error) return this.error(userId, 'bad_loadout', check.error);

    const { mode } = msg;
    let party = this.partyOf.get(userId);
    if (!msg.party) {
      this._leaveParty(userId, true, false);
      party = null;
    } else if (!party || (party.code !== msg.party && !party.former.has(msg.party))) {
      if (!this._join({ userId, name: profile.name }, msg.party)) return undefined;
      party = this.partyOf.get(userId);
    }
    if (party) {
      if (party.members.size > partyLimit(mode)) {
        return this.error(userId, 'party_too_big', `Your party has ${party.members.size} players, ${MODES[mode].name} allows ${partyLimit(mode)}.`);
      }
      if (party.mode && party.mode !== mode && [...party.members.values()].some((m) => m.entry && m.userId !== userId)) {
        return this.error(userId, 'party_mode', `Your party is queuing for ${MODES[party.mode].name}.`);
      }
    }

    this._dequeue(userId);
    this.host.leave(userId); // stops spectating a match this player is already out of
    this.host.forgetResult(userId);
    const entry = {
      userId, name: profile.name, charId: msg.charId, loadout: check.loadout, mastery: hasMastery(profile, msg.charId),
    };
    if (party) {
      party.mode = mode;
      party.members.get(userId).entry = entry;
      this._syncParty(party);
    } else this._place(mode, [entry]);
    if (!this.isOnline(userId)) this._hold(userId); // the connection dropped meanwhile
    return undefined;
  }

  // The one rule for parties: the group is in the queue exactly while every member is ready.
  _syncParty(party) {
    const members = [...party.members.values()];
    const ready = members.filter((m) => m.entry);
    if (!ready.length) party.mode = '';
    this._sendParty(party);
    if (!ready.length) return;
    const inQueue = this.lobbyOf.has(ready[0].userId);
    if (ready.length === members.length) {
      if (!inQueue) this._place(party.mode, ready.map((m) => m.entry));
      return;
    }
    if (inQueue) this._removeGroup(ready[0].userId);
    for (const m of ready) this.tellState(m.userId);
  }

  // People who queue at the same time belong together, so an open lobby comes first, then a match that is
  // still young, then a new lobby. While no match can start, the rules for joining a running one are wider.
  _place(mode, group) {
    const def = MODES[mode];
    if (def.duel && group.length > 1) { // friends who want to fight each other
      this._enter(this._open(mode, this.config.fullStartMs, true), group);
      return;
    }
    const teams = def.players / def.teamSize;
    const lobby = this.lobbies.get(mode).find((l) => !l.friends && packTeams([...l.groups, group], def.teamSize, teams));
    const full = !this.host.hasRoom(mode);
    if (lobby && !(full && clock() >= lobby.deadline)) this._enter(lobby, group);
    else if (this._lateJoin(mode, group, false)) return;
    else if (full && !this.host.makeRoom(mode) && this._lateJoin(mode, group, true)) return;
    else this._enter(lobby || this._open(mode, def.duel ? this.config.duelQueueMs : this.config.queueMs), group);
  }

  _lateJoin(mode, group, wide) {
    if (!group.every((e) => this.isOnline(e.userId)) || !this.host.lateJoin(mode, group, wide)) return false;
    this._started(group);
    return true;
  }

  // These players are in a match now, so nobody in their party is ready any more.
  _started(group) {
    for (const e of group) {
      this.lobbyOf.delete(e.userId);
      const party = this.partyOf.get(e.userId);
      if (!party) continue;
      party.members.get(e.userId).entry = null;
      party.mode = '';
    }
    const party = this.partyOf.get(group[0].userId);
    if (party) this._sendParty(party);
  }

  _open(mode, wait, friends = false) {
    const now = clock();
    const lobby = { mode, friends, groups: [], created: now, deadline: now + wait, announced: 0 };
    this.lobbies.get(mode).push(lobby);
    this.interval ||= setInterval(() => this.update(), 200);
    this.host.expect(mode); // the map can be made while they wait
    return lobby;
  }

  _enter(lobby, group) {
    const def = MODES[lobby.mode];
    const now = clock();
    if (!def.duel && lobby.groups.length) {
      // Give people who arrive one after another a little more time, but not for ever.
      const cap = Math.max(lobby.deadline, lobby.created + this.config.queueCapMs);
      lobby.deadline = Math.min(cap, Math.max(lobby.deadline, now + Math.min(this.config.queueJoinMs, this.config.queueMs)));
    }
    lobby.groups.push(group);
    for (const e of group) this.lobbyOf.set(e.userId, lobby);
    if (this._humans(lobby) >= def.players) lobby.deadline = Math.min(lobby.deadline, now + this.config.fullStartMs);
    this._announce(lobby);
  }

  // Takes the group this player belongs to out of its lobby.
  _removeGroup(userId) {
    const lobby = this.lobbyOf.get(userId);
    if (!lobby) return null;
    const i = lobby.groups.findIndex((g) => g.some((e) => e.userId === userId));
    const [group] = lobby.groups.splice(i, 1);
    for (const e of group) this.lobbyOf.delete(e.userId);
    if (lobby.groups.length) this._announce(lobby);
    else this._close(lobby);
    return group;
  }

  _close(lobby) {
    const list = this.lobbies.get(lobby.mode);
    const i = list.indexOf(lobby);
    if (i >= 0) list.splice(i, 1);
  }

  _humans(lobby) {
    return lobby.groups.reduce((n, g) => n + g.length, 0);
  }

  // Lobbies whose countdown is over, the longest wait first, whatever the mode.
  _overdue(now = clock()) {
    return [...this.lobbies.values()].flat().filter((l) => now >= l.deadline).sort((a, b) => a.created - b.created);
  }

  _queued(lobby) {
    const now = clock();
    const left = Math.max(0, Math.ceil((lobby.deadline - now) / 1000));
    const full = !this.host.hasRoom(lobby.mode);
    const { duel } = MODES[lobby.mode];
    const ahead = full ? this._overdue(now).filter((l) => MODES[l.mode].duel === duel && l.created < lobby.created).length : 0;
    return {
      t: 'queued', mode: lobby.mode, humans: this._humans(lobby), need: MODES[lobby.mode].players,
      eta: left === 0 && full ? -1 : left, reason: full ? 'full' : '', ahead,
    };
  }

  _announce(lobby) {
    lobby.announced = clock();
    const msg = this._queued(lobby);
    for (const g of lobby.groups) for (const e of g) this.sendToUser(e.userId, msg);
  }

  // Where this player stands: in a lobby, waiting for the party, or not in the queue at all.
  tellState(userId) {
    const lobby = this.lobbyOf.get(userId);
    const party = this.partyOf.get(userId);
    if (lobby) this.sendToUser(userId, this._queued(lobby));
    else if (party?.members.get(userId).entry) {
      const members = [...party.members.values()];
      this.sendToUser(userId, {
        t: 'queued', mode: party.mode, humans: members.filter((m) => m.entry).length, need: members.length, eta: -1, reason: 'party', ahead: 0,
      });
    } else this.sendToUser(userId, { t: 'queued', mode: '', humans: 0, need: 0, eta: -1, reason: '', ahead: 0 });
  }

  update() {
    for (const lobby of this._overdue()) {
      const { br, duel } = MODES[lobby.mode];
      // Somebody whose connection just dropped still has a place. A battle royale starts and lets them
      // catch up; a duel waits, because it would be over before it began. The hold ends by itself.
      const online = lobby.groups.flat().filter((e) => this.isOnline(e.userId)).length;
      if (!duel ? online === 0 : online < this._humans(lobby)) continue;
      if (this.host.hasRoom(lobby.mode) || (this.host.makeRoom(lobby.mode) && this.host.hasRoom(lobby.mode))) this._start(lobby);
      else if (br) this._spreadOut(lobby);
    }
    const now = clock();
    let open = 0;
    for (const list of this.lobbies.values()) {
      for (const lobby of list) {
        open++;
        if (now - lobby.announced >= 1000) this._announce(lobby);
      }
    }
    if (!open) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  // No match can start: whoever fits takes over bots in a running one. The first group in makes that
  // match the one with the most humans, so the others follow as long as there is space.
  _spreadOut(lobby) {
    for (const group of [...lobby.groups].sort((a, b) => b.length - a.length)) {
      if (!this._lateJoin(lobby.mode, group, true)) continue;
      lobby.groups.splice(lobby.groups.indexOf(group), 1);
    }
    if (!lobby.groups.length) this._close(lobby);
  }

  _start(lobby) {
    const def = MODES[lobby.mode];
    this._close(lobby);
    const count = def.players / def.teamSize;
    const groups = lobby.groups.map((g) => g.map((e) => ({ ...e, offline: !this.isOnline(e.userId) })));
    const teams = lobby.friends ? groups[0].map((e) => [e]) : packTeams(groups, def.teamSize, count);
    // Random team numbers, so that humans do not always sit at the same end of the roster.
    const seats = Array.from({ length: count }, (_, i) => teams[i] || []);
    for (let i = seats.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [seats[i], seats[j]] = [seats[j], seats[i]];
    }
    for (const g of lobby.groups) this._started(g);
    if (!this.host.create(lobby.mode, seats)) for (const e of lobby.groups.flat()) this.tellState(e.userId);
  }

  // Returns whether the player was in the queue. The rest of their party goes back to waiting.
  _dequeue(userId) {
    const party = this.partyOf.get(userId);
    const member = party?.members.get(userId);
    const was = this.lobbyOf.has(userId) || !!member?.entry;
    this._removeGroup(userId);
    if (member?.entry) {
      member.entry = null;
      this._syncParty(party);
    }
    return was;
  }

  unqueue(userId) {
    this.requests.delete(userId);
    this._dequeue(userId);
    this.tellState(userId);
  }

  // ---- parties ----

  party(user, msg) {
    const { userId } = user;
    if (this.stopping) return;
    // A queue request that still waits for the database is older than this message and must not undo it.
    if (msg.op !== 'kick' && this.requests.delete(userId)) this.tellState(userId);
    if (msg.op === 'leave') {
      if (!this._leaveParty(userId)) this._sendNoParty(userId);
    } else if (msg.op === 'join') this._join(user, msg.code);
    else if (msg.op === 'kick') this._kick(userId, msg.member);
    else {
      this._leaveParty(userId, false);
      const party = { code: this._newCode(), former: new Set(), mode: '', nextId: 1, members: new Map() };
      this.parties.set(party.code, party);
      this._addMember(party, user);
    }
  }

  _newCode() {
    for (;;) {
      const code = Array.from({ length: CODE_LENGTH }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
      if (!this.parties.has(code)) return code;
    }
  }

  _join(user, code) {
    const { userId } = user;
    const party = this.parties.get(code);
    if (!party) {
      this.error(userId, 'party_not_found', 'There is no party with that code.');
      return false;
    }
    if (party.members.has(userId)) {
      this._sendParty(party);
      return true;
    }
    // A party that is searching must not lose its search to somebody it has no place for.
    if (party.members.size >= (party.mode ? partyLimit(party.mode) : PARTY_MAX)) {
      this.error(userId, 'party_full', party.mode && party.members.size < PARTY_MAX
        ? `That party is queuing for ${MODES[party.mode].name} and has no place left.` : 'That party is full.');
      return false;
    }
    this._leaveParty(userId, false);
    this._addMember(party, user);
    return true;
  }

  _addMember(party, user) {
    const was = this._dequeue(user.userId);
    party.members.set(user.userId, { id: party.nextId++, userId: user.userId, name: user.name, entry: null, timer: null });
    this.partyOf.set(user.userId, party);
    if (was) this.tellState(user.userId);
    this._syncParty(party);
  }

  // Returns false when the player had no party.
  _leaveParty(userId, notify = true, tell = true) {
    const party = this.partyOf.get(userId);
    if (!party) return false;
    const was = this._dequeue(userId);
    clearTimeout(party.members.get(userId).timer);
    party.members.delete(userId);
    this.partyOf.delete(userId);
    if (notify) this._sendNoParty(userId);
    if (was && tell) this.tellState(userId);
    if (party.members.size) this._syncParty(party);
    else this.parties.delete(party.code);
    return true;
  }

  // The leader is whoever has been in the party longest: first the player who created it, and when they
  // leave, the next one. Only the leader may remove others.
  _leader(party) {
    return party.members.values().next().value;
  }

  _kick(userId, memberId) {
    const party = this.partyOf.get(userId);
    if (!party || this._leader(party).userId !== userId) {
      this.error(userId, 'not_leader', 'Only the party leader can remove players.');
      return;
    }
    const target = [...party.members.values()].find((m) => m.id === memberId);
    if (!target || target.userId === userId) return; // already gone
    // The old code stops working, or the player could walk straight back in. Members who still send it
    // with `queue` are not affected.
    this.parties.delete(party.code);
    party.former.add(party.code);
    party.code = this._newCode();
    this.parties.set(party.code, party);
    this._leaveParty(target.userId);
    this.error(target.userId, 'party_kicked', 'The party leader removed you from the party.');
  }

  _sendNoParty(userId) {
    this.sendToUser(userId, { t: 'party', code: '', mode: '', you: 0, members: [] });
  }

  // charId is '' for a member who is not ready.
  _sendParty(party) {
    const leader = this._leader(party);
    const members = [...party.members.values()].map((m) => ({
      id: m.id, name: m.name, charId: m.entry?.charId || '', leader: m === leader, online: this.isOnline(m.userId),
    }));
    for (const m of party.members.values()) this.sendToUser(m.userId, { t: 'party', code: party.code, mode: party.mode, you: m.id, members });
  }

  renamed(userId, name) {
    for (const e of this.lobbyOf.get(userId)?.groups.flat() || []) if (e.userId === userId) e.name = name;
    const party = this.partyOf.get(userId);
    if (!party) return;
    const m = party.members.get(userId);
    m.name = name;
    if (m.entry) m.entry.name = name;
    this._sendParty(party);
  }

  // ---- connection changes ----

  connected(user) {
    clearTimeout(this.held.get(user.userId));
    this.held.delete(user.userId);
    const party = this.partyOf.get(user.userId);
    const m = party?.members.get(user.userId);
    if (!m) return;
    clearTimeout(m.timer);
    m.name = user.name;
    this._sendParty(party);
  }

  // A short interruption costs neither the place in the queue nor the party.
  _hold(userId) {
    clearTimeout(this.held.get(userId));
    this.held.set(userId, setTimeout(() => {
      this.held.delete(userId);
      this._dequeue(userId);
    }, this.config.queueHoldMs));
  }

  disconnected(userId) {
    const party = this.partyOf.get(userId);
    const m = party?.members.get(userId);
    if (this.lobbyOf.has(userId) || m?.entry) this._hold(userId);
    if (!m) return;
    this._sendParty(party); // shows them as offline
    clearTimeout(m.timer);
    const check = () => {
      if (this.isOnline(userId)) return;
      if (this.host.isPlaying(userId)) m.timer = setTimeout(check, this.config.reconnectMs);
      else this._leaveParty(userId);
    };
    m.timer = setTimeout(check, this.config.reconnectMs);
  }

  // The account was deleted.
  forget(userId) {
    clearTimeout(this.held.get(userId));
    this.held.delete(userId);
    this.requests.delete(userId);
    this._dequeue(userId);
    this._leaveParty(userId, false, false);
  }

  waiting() {
    return this.lobbyOf.size;
  }

  stop() {
    this.stopping = true;
    clearInterval(this.interval);
    this.interval = null;
    for (const t of this.held.values()) clearTimeout(t);
    for (const p of this.parties.values()) for (const m of p.members.values()) clearTimeout(m.timer);
    for (const userId of this.lobbyOf.keys()) this.error(userId, 'restarting', 'The server is restarting, try again in a minute.');
  }
}
