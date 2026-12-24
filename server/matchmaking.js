// Queues and parties. Each mode has a list of open lobbies; the first human to queue starts a countdown
// and everyone who queues for that mode before it ends is in the same match.
import { randomInt } from 'node:crypto';
import { MODES } from '../shared/constants.js';
import { hasMastery } from './progress.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;
const PARTY_MAX = Math.max(...Object.values(MODES).map((m) => m.teamSize));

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
    this.parties = new Map(); // code -> {code, mode, members: Map(userId -> {userId, name, entry, timer})}
    this.partyOf = new Map(); // userId -> party
    this.lobbyOf = new Map(); // userId -> lobby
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
      return this.error(userId, 'server_error', 'Your account could not be loaded, try again.');
    }
    // A newer request, an unqueue or a disconnect happened while the database was working.
    if (this.requests.get(userId) !== n || !this.isOnline(userId) || this.stopping) return undefined;
    this.requests.delete(userId);
    if (!profile) return this.error(userId, 'auth', 'This account no longer exists.');
    if (this.host.isPlaying(userId)) return this.error(userId, 'in_match', 'You are already in a match.');
    const check = this.catalog.checkLoadout(msg.charId, msg.loadout, profile.achievements);
    if (check.error) return this.error(userId, 'bad_loadout', check.error);

    const def = MODES[msg.mode];
    if (msg.party) {
      if (this.partyOf.get(userId)?.code !== msg.party && !this._join({ userId, name: profile.name }, msg.party)) return undefined;
    } else {
      this._leaveParty(userId);
    }
    const party = this.partyOf.get(userId);
    if (party) {
      if (party.members.size > def.teamSize) {
        return this.error(userId, 'party_too_big', `Your party has ${party.members.size} players, ${def.name} allows ${def.teamSize} per team.`);
      }
      const other = [...party.members.values()].find((m) => m.entry && m.userId !== userId);
      if (other && party.mode !== msg.mode) {
        return this.error(userId, 'party_mode', `Your party is queuing for ${MODES[party.mode].name}.`);
      }
    }

    this._dequeue(userId);
    this.host.leave(userId); // stops spectating a match this player is already out of
    const entry = {
      userId, name: profile.name, charId: msg.charId, loadout: check.loadout, mastery: hasMastery(profile, msg.charId),
    };
    if (party) {
      party.mode = msg.mode;
      party.members.get(userId).entry = entry;
      this._sendParty(party);
      this._partyReady(party);
    } else if (!this.host.lateJoin(msg.mode, entry)) {
      this._enter(msg.mode, [entry]);
    }
    return undefined;
  }

  // The party enters the queue once every member has queued, so that nobody is left behind.
  _partyReady(party) {
    const members = [...party.members.values()];
    const waiting = members.filter((m) => !m.entry).length;
    if (waiting) {
      for (const m of members) {
        if (m.entry) this.sendToUser(m.userId, { t: 'queued', mode: party.mode, humans: members.length - waiting, need: members.length, eta: -1 });
      }
      return;
    }
    if (members.some((m) => this.lobbyOf.has(m.userId))) return;
    const group = members.map((m) => m.entry);
    if (group.length === 1 && this.host.lateJoin(party.mode, group[0])) {
      party.members.get(group[0].userId).entry = null;
      this._sendParty(party);
      return;
    }
    this._enter(party.mode, group);
  }

  _enter(mode, group) {
    const def = MODES[mode];
    const teams = def.players / def.teamSize;
    const list = this.lobbies.get(mode);
    const now = Date.now();
    let lobby = list.find((l) => packTeams([...l.groups, group], def.teamSize, teams));
    if (!lobby) {
      lobby = { mode, groups: [], created: now, deadline: now + (def.br ? this.config.queueMs : this.config.duelQueueMs) };
      list.push(lobby);
    } else if (def.br) {
      // Give people who arrive one after another a little more time, but not for ever.
      const cap = Math.max(lobby.deadline, lobby.created + this.config.queueCapMs);
      lobby.deadline = Math.min(cap, Math.max(lobby.deadline, now + Math.min(this.config.queueJoinMs, this.config.queueMs)));
    }
    lobby.groups.push(group);
    for (const e of group) this.lobbyOf.set(e.userId, lobby);
    if (this._humans(lobby) >= def.players) lobby.deadline = Math.min(lobby.deadline, now + this.config.fullStartMs);
    this._announce(lobby);
    if (!this.interval) this.interval = setInterval(() => this.update(), 200);
  }

  _humans(lobby) {
    return lobby.groups.reduce((n, g) => n + g.length, 0);
  }

  _announce(lobby) {
    lobby.announced = Date.now();
    const left = Math.max(0, Math.ceil((lobby.deadline - lobby.announced) / 1000));
    const msg = {
      t: 'queued', mode: lobby.mode, humans: this._humans(lobby), need: MODES[lobby.mode].players,
      eta: left === 0 && !this.host.hasRoom() ? -1 : left,
    };
    for (const g of lobby.groups) for (const e of g) this.sendToUser(e.userId, msg);
  }

  update() {
    const now = Date.now();
    let open = 0;
    for (const list of this.lobbies.values()) {
      for (const lobby of [...list]) {
        if (now >= lobby.deadline && this.host.hasRoom()) this._start(lobby);
        else {
          open++;
          if (now - lobby.announced >= 1000) this._announce(lobby);
        }
      }
    }
    if (!open) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  _start(lobby) {
    const def = MODES[lobby.mode];
    this._close(lobby);
    const teams = packTeams(lobby.groups, def.teamSize, def.players / def.teamSize);
    // Random team numbers, so that humans do not always sit at the same end of the roster.
    const seats = Array.from({ length: def.players / def.teamSize }, (_, i) => teams[i] || []);
    for (let i = seats.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [seats[i], seats[j]] = [seats[j], seats[i]];
    }
    for (const e of lobby.groups.flat()) {
      this.lobbyOf.delete(e.userId);
      const party = this.partyOf.get(e.userId);
      if (party) party.members.get(e.userId).entry = null;
    }
    this.host.create(lobby.mode, seats);
  }

  _close(lobby) {
    const list = this.lobbies.get(lobby.mode);
    const i = list.indexOf(lobby);
    if (i >= 0) list.splice(i, 1);
  }

  // Takes the player, and with them the whole party group, out of the lobby.
  _dequeue(userId) {
    const party = this.partyOf.get(userId);
    const member = party?.members.get(userId);
    const wasReady = !!member?.entry;
    if (member) member.entry = null;
    const lobby = this.lobbyOf.get(userId);
    if (lobby) {
      const g = lobby.groups.find((x) => x.some((e) => e.userId === userId));
      lobby.groups.splice(lobby.groups.indexOf(g), 1);
      for (const e of g) this.lobbyOf.delete(e.userId);
      if (lobby.groups.length) this._announce(lobby);
      else this._close(lobby);
    }
    if (wasReady) {
      this._sendParty(party);
      this._partyReady(party); // the others are waiting again
    }
    return !!lobby || wasReady;
  }

  unqueue(userId) {
    this.requests.delete(userId);
    this._dequeue(userId);
    this.sendToUser(userId, { t: 'queued', mode: '', humans: 0, need: 0, eta: -1 });
  }

  // ---- parties ----

  party(user, msg) {
    const { userId } = user;
    if (this.stopping) return;
    if (msg.op === 'leave') {
      if (!this._leaveParty(userId)) this.sendToUser(userId, { t: 'party', code: '', members: [] });
      return;
    }
    if (msg.op === 'join') {
      this._join(user, msg.code);
      return;
    }
    this._leaveParty(userId, false);
    let code;
    do {
      code = Array.from({ length: CODE_LENGTH }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
    } while (this.parties.has(code));
    const party = { code, mode: '', members: new Map() };
    this.parties.set(code, party);
    this._addMember(party, user);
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
    if (party.members.size >= PARTY_MAX) {
      this.error(userId, 'party_full', 'That party is full.');
      return false;
    }
    this._leaveParty(userId, false);
    // A group that is already queuing goes back to waiting, so that the new member can come along.
    const queued = [...party.members.values()].find((m) => this.lobbyOf.has(m.userId));
    if (queued) {
      const lobby = this.lobbyOf.get(queued.userId);
      const g = lobby.groups.find((x) => x.some((e) => e.userId === queued.userId));
      lobby.groups.splice(lobby.groups.indexOf(g), 1);
      for (const e of g) this.lobbyOf.delete(e.userId);
      if (lobby.groups.length) this._announce(lobby);
      else this._close(lobby);
    }
    this._addMember(party, user);
    if (party.mode && party.members.size > MODES[party.mode].teamSize) {
      for (const m of party.members.values()) {
        if (!m.entry) continue;
        m.entry = null;
        this.error(m.userId, 'party_too_big', `Your party is now too big for ${MODES[party.mode].name}.`);
        this.sendToUser(m.userId, { t: 'queued', mode: '', humans: 0, need: 0, eta: -1 });
      }
      this._sendParty(party);
    } else if ([...party.members.values()].some((m) => m.entry)) {
      this._partyReady(party);
    }
    return true;
  }

  _addMember(party, user) {
    this._dequeue(user.userId);
    party.members.set(user.userId, { userId: user.userId, name: user.name, entry: null, timer: null });
    this.partyOf.set(user.userId, party);
    this._sendParty(party);
  }

  _leaveParty(userId, notify = true) {
    const party = this.partyOf.get(userId);
    if (!party) return false;
    this._dequeue(userId);
    clearTimeout(party.members.get(userId).timer);
    party.members.delete(userId);
    this.partyOf.delete(userId);
    if (notify) this.sendToUser(userId, { t: 'party', code: '', members: [] });
    if (!party.members.size) this.parties.delete(party.code);
    else {
      this._sendParty(party);
      if ([...party.members.values()].some((m) => m.entry)) this._partyReady(party);
    }
    return true;
  }

  // charId is '' for a member who has not queued yet.
  _sendParty(party) {
    const msg = { t: 'party', code: party.code, members: [...party.members.values()].map((m) => ({ name: m.name, charId: m.entry?.charId || '' })) };
    for (const m of party.members.values()) this.sendToUser(m.userId, msg);
  }

  // ---- connection changes ----

  connected(user) {
    const m = this.partyOf.get(user.userId)?.members.get(user.userId);
    if (!m) return;
    clearTimeout(m.timer);
    m.name = user.name;
    this._sendParty(this.partyOf.get(user.userId));
  }

  disconnected(userId) {
    this.requests.delete(userId);
    this._dequeue(userId);
    const m = this.partyOf.get(userId)?.members.get(userId);
    if (!m) return;
    clearTimeout(m.timer);
    const check = () => {
      if (this.isOnline(userId)) return;
      if (this.host.isPlaying(userId)) m.timer = setTimeout(check, this.config.reconnectMs);
      else this._leaveParty(userId);
    };
    m.timer = setTimeout(check, this.config.reconnectMs);
  }

  waiting() {
    return this.lobbyOf.size;
  }

  stop() {
    this.stopping = true;
    clearInterval(this.interval);
    this.interval = null;
    for (const p of this.parties.values()) for (const m of p.members.values()) clearTimeout(m.timer);
    for (const userId of this.lobbyOf.keys()) this.error(userId, 'restarting', 'The server is restarting, try again in a minute.');
  }
}
