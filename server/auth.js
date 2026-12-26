// Accounts: passwords, sessions and the limits around them. No email, no cookies: the client keeps a
// bearer token, so other sites cannot make a browser act for a signed-in player.
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { NAME, checkLogin, checkName, checkPassword, hashRecoveryCode, newRecoveryCode } from './credentials.js';
import { ApiError, waitText } from './errors.js';
import { Backoff, WindowLimiter } from './ratelimit.js';
import { ipKey, lineKey } from './clientip.js';
import { Hasher } from './hasher.js';

const DAY = 86400000;
const HOUR = 3600000;
const MIN = 60000;

// [how many, in what time]. An address can be a whole school, so limits per address are generous; what
// protects one account is `guess` below.
const LIMITS = {
  register: [60, HOUR], // new names per address
  registerTry: [300, HOUR], // attempts, including names that turn out to be taken
  guestIp: [150, HOUR],
  loginOk: [10, 15 * MIN], // successful logins per account from one address
  loginOkIp: [90, 15 * MIN], // and from one address in total
  tokenIp: [60, 5 * MIN], // unknown tokens per address
};
// Wrong passwords (and recovery codes) before the next attempt has to wait 2, 4, 8 ... 60 seconds.
const GUESSES = {
  pair: 8, // for one account from one address
  stranger: 2, // the same while the account is under attack and the address has never signed in to it
  attack: 40, // failures from all addresses together that count as an attack
  address: 60, // for any accounts from one address
};
const HASH_JOBS = 1; // password hashes at the same time: the same small CPU also runs the matches
const HASH_QUEUE = 60;
const HASH_QUEUE_PER_IP = 20;
const HASH_KNOWN = 20; // places on top of HASH_QUEUE for players at an address they signed in from before
const HASH_WAIT = 12000; // ms: refuse at once rather than let somebody wait longer than this

export const hashToken = (token) => createHash('sha256').update(token).digest('hex');
// What a player can tell their sessions apart by. Nothing exact, and never the whole header.
export function deviceLabel(ua = '') {
  const browser = [['Edg/', 'Edge'], ['OPR/', 'Opera'], ['Firefox/', 'Firefox'], ['CrOS', 'Chrome'], ['Chrome/', 'Chrome'], ['Safari/', 'Safari']]
    .find(([k]) => ua.includes(k))?.[1] || 'Unknown browser';
  const os = [['CrOS', 'Chromebook'], ['Windows', 'Windows'], ['Android', 'Android'], ['iPhone', 'iPhone'], ['iPad', 'iPad'], ['Mac OS', 'Mac'], ['Linux', 'Linux']]
    .find(([k]) => ua.includes(k))?.[1];
  return os ? `${browser} on ${os}` : browser;
}

export class Auth {
  constructor(store, config, log) {
    this.store = store;
    this.log = log;
    this.params = config.scrypt;
    this.days = [config.sessionDays, config.guestSessionDays];
    this.lim = {};
    for (const [k, def] of Object.entries(LIMITS)) this.lim[k] = new WindowLimiter(...(config.limits[k] || def));
    this.guesses = { ...GUESSES, ...config.limits.guesses };
    this.pairs = new Backoff(this.guesses.pair);
    this.addresses = new Backoff(this.guesses.address, { maxMs: 10000 });
    this.accounts = new Backoff(this.guesses.attack);
    this.homes = new Map(); // account -> addresses that signed in to it, newest last
    this.hasher = new Hasher({ cores: config.cpuCores, log });
    this.busy = 0;
    // address -> [start], addresses served in turn. Known players have a line of their own; the two lines alternate,
    // so that a flood of strangers with wrong passwords does not keep them out.
    this.lines = [false, true].map((known) => ({ known, waiting: new Map(), count: 0 }));
    this.lastLine = 0;
    this.onSessionEnd = () => {}; // (tokenHash, message) -> closes sockets that used the session
    this.onSessionsReplaced = () => {}; // (userId, oldHash, newHash, message) -> moves one socket, closes the others
    this.onAccountDeleted = () => {}; // (userId, message)
  }

  async init() {
    // Checked when the name does not exist, so that both cases take the same time.
    this.dummyHash = await this.hashPassword(randomBytes(16).toString('hex'));
  }

  // ---- passwords ----

  // Hashing is deliberately slow. Few run at once, addresses take turns so that one busy (or hostile)
  // address does not hold up everybody else, and a flood is refused instead of queued.
  async _scrypt(password, salt, params, ip = '', known = false) {
    if (this.busy >= HASH_JOBS) {
      const line = this.lines[known ? 1 : 0];
      const mine = line.waiting.get(ip) || [];
      const full = mine.length >= (ip ? HASH_QUEUE_PER_IP : HASH_QUEUE) || line.count >= (known ? HASH_KNOWN : HASH_QUEUE);
      // How many go first: for a known player at most as many strangers as known players.
      const other = this.lines[known ? 0 : 1].count;
      const ahead = line.count + Math.min(other, line.count + 1);
      if (full || (ahead + 1) * this.hasher.expected() > HASH_WAIT) {
        const wait = Math.max(3, Math.ceil((ahead * this.hasher.expected()) / 1000));
        throw new ApiError(503, 'busy', `Many players are signing in right now. Try again in ${waitText(wait)}.`, wait);
      }
      line.waiting.set(ip, mine);
      line.count++;
      await new Promise((go) => mine.push(go));
    } else {
      this.busy++;
    }
    try {
      return await this.hasher.hash(password.normalize('NFKC'), salt, 32, params);
    } finally {
      if (this.lines[1 - this.lastLine].count) this.lastLine = 1 - this.lastLine;
      const line = this.lines[this.lastLine];
      const next = line.waiting.entries().next().value;
      if (next) {
        const [key, list] = next;
        const go = list.shift();
        line.count--;
        line.waiting.delete(key);
        if (list.length) line.waiting.set(key, list); // to the end of the line
        go(); // hands over its place
      } else this.busy--;
    }
  }

  async hashPassword(password, ip) {
    const { N, r, p } = this.params;
    const salt = randomBytes(16);
    const key = await this._scrypt(password, salt, this.params, ip);
    return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${key.toString('base64')}`;
  }

  async verifyPassword(password, stored, ip, known = false) {
    const [kind, N, r, p, salt, key] = String(stored).split('$');
    if (kind !== 'scrypt') return false;
    const want = Buffer.from(key, 'base64');
    const got = await this._scrypt(password, Buffer.from(salt, 'base64'), { N: +N, r: +r, p: +p }, ip, known);
    return want.length === got.length && timingSafeEqual(want, got);
  }

  // ---- limits ----

  _tooMany(seconds) {
    return new ApiError(429, 'rate_limited', `Too many attempts. Try again in ${waitText(seconds)}.`, seconds);
  }

  _limit(name, key) {
    const wait = this.lim[name].take(key);
    if (wait) throw this._tooMany(wait);
  }

  _knows(account, ipk) {
    return !!ipk && !!this.homes.get(account)?.includes(ipk);
  }

  // Runs `check`, which returns something falsy for a wrong secret. Somebody who guesses is slowed down at
  // the address they guess from. The owner is never locked out by guesses made elsewhere: a known address
  // is not affected at all, and any other still has a few attempts of its own.
  async _guarded(account, ip, check) {
    const ipk = ipKey(ip);
    const line = lineKey(ip);
    const pair = `${ipk}|${account}`;
    const attacked = this.accounts.count(account) >= this.guesses.attack && !!ipk && !this._knows(account, ipk);
    let wait = Math.max(this.pairs.wait(pair, attacked ? this.guesses.stranger : this.guesses.pair), ipk ? this.addresses.wait(line) : 0);
    // Without addresses the owner and whoever guesses look the same, so nobody waits long.
    if (!ipk) wait = Math.min(wait, 5);
    if (wait) throw this._tooMany(wait);
    // Counted before the slow part, so that parallel guesses cannot slip past.
    const counters = [[this.pairs, pair], [this.accounts, account], ...(ipk ? [[this.addresses, line]] : [])];
    for (const [c, key] of counters) c.fail(key);
    let r;
    try {
      r = await check();
    } catch (err) {
      for (const [c, key] of counters) c.undo(key); // our failure, not a wrong guess
      throw err;
    }
    if (!r) return r;
    this.pairs.clear(pair);
    for (const [c, key] of counters.slice(1)) c.undo(key);
    if (!ipk) return r;
    const home = (this.homes.get(account) || []).filter((x) => x !== ipk);
    this.homes.delete(account);
    if (this.homes.size > 20000) this.homes.delete(this.homes.keys().next().value);
    this.homes.set(account, [...home.slice(-9), ipk]);
    return r;
  }

  // ---- sessions ----

  _newSession(isGuest, label = '') {
    const token = randomBytes(32).toString('base64url');
    return { token, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + this.days[isGuest ? 1 : 0] * DAY), label };
  }

  _answer(session, userId, extra = {}) {
    return { token: session.token, expiresAt: session.expiresAt, userId, recoveryCode: '', ...extra };
  }

  // -> {userId, name, isGuest, tokenHash} | null
  async authenticate(token, ip) {
    if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) return null;
    const key = ipKey(ip);
    const wait = this.lim.tokenIp.blocked(key);
    if (wait) throw this._tooMany(wait);
    const tokenHash = hashToken(token);
    const s = await this.store.getSession(tokenHash);
    if (!s) {
      this.lim.tokenIp.hit(key);
      return null;
    }
    if (Date.now() - s.lastUsedAt.getTime() > HOUR) {
      // Sliding expiry and "last used", written at most once an hour.
      this.store.touchSession(tokenHash, new Date(Date.now() + this.days[s.isGuest ? 1 : 0] * DAY))
        .catch((err) => this.log.warn('could not extend a session', { err }));
    }
    return { userId: s.userId, name: s.name, isGuest: s.isGuest, tokenHash };
  }

  async guest(ip, label) {
    this._limit('guestIp', ipKey(ip));
    const session = this._newSession(true, label);
    const user = { id: randomUUID(), name: `Guest-${randomInt(10000, 100000)}`, nameKey: null, isGuest: true, passHash: null };
    await this.store.createUser({ ...user, session });
    return this._answer(session, user.id);
  }

  // Shared by register and upgrade: everything a new named account needs, or an error.
  async _newAccount(body, ip, label) {
    const name = checkName(body.username);
    const password = checkPassword(body.password, name);
    const ipk = ipKey(ip);
    this._limit('registerTry', ipk);
    const full = this.lim.register.blocked(ipk); // counted on success, so that a taken name costs nothing
    if (full) throw this._tooMany(full);
    const nameKey = name.toLowerCase();
    if (await this.store.getCredentials(nameKey)) throw this._taken(); // cheaper than hashing first
    const recovery = newRecoveryCode();
    return {
      name, nameKey, passHash: await this.hashPassword(password, ipk), recoveryHash: recovery.hash, recoveryCode: recovery.code,
      session: this._newSession(false, label), created: () => this.lim.register.hit(ipk),
    };
  }

  _taken() {
    return new ApiError(409, 'username_taken', 'That username is taken.');
  }

  async register(body, ip, label) {
    const a = await this._newAccount(body, ip, label);
    const id = randomUUID();
    if (!(await this.store.createUser({ id, isGuest: false, ...a }))) throw this._taken();
    a.created();
    return this._answer(a.session, id, { recoveryCode: a.recoveryCode });
  }

  // Turns the signed-in guest into a named account. The user id stays, and so does all progress.
  async upgrade(who, body, ip, label) {
    const notGuest = () => new ApiError(409, 'not_guest', 'This account already has a username.');
    if (!who.isGuest) throw notGuest();
    const a = await this._newAccount(body, ip, label);
    const r = await this.store.upgradeGuest(who.userId, a);
    if (r === 'taken') throw this._taken();
    if (r !== 'ok') throw notGuest();
    a.created();
    this.onSessionsReplaced(who.userId, who.tokenHash, a.session.tokenHash, 'This account now has a username. Sign in with it.');
    return this._answer(a.session, who.userId, { recoveryCode: a.recoveryCode });
  }

  async login(body, ip, label) {
    // Same answer and same work whether the name is unknown, malformed or the password is wrong.
    const { username, password } = body;
    checkLogin(username, password);
    const wrong = () => new ApiError(401, 'bad_login', 'Wrong username or password.');
    if (username.length > 64 || password.length > 128) throw wrong();
    const nameKey = username.toLowerCase();
    const ipk = ipKey(ip);
    const okPair = `${ipk}|${nameKey}`;
    const wait = Math.max(this.lim.loginOk.blocked(okPair), this.lim.loginOkIp.blocked(ipk));
    if (wait) throw this._tooMany(wait);
    // Only successful logins count here, but they are booked in advance, so that parallel ones do too.
    const booked = [[this.lim.loginOk, okPair], [this.lim.loginOkIp, ipk]];
    for (const [l, key] of booked) l.hit(key);
    let cred = null;
    try {
      cred = await this._guarded(nameKey, ip, async () => {
        const c = NAME.test(username) ? await this.store.getCredentials(nameKey) : null;
        return (await this.verifyPassword(password, c?.passHash || this.dummyHash, lineKey(ip), this._knows(nameKey, ipk))) && c;
      });
    } finally {
      if (!cred) for (const [l, key] of booked) l.undo(key);
    }
    if (!cred) throw wrong();
    const session = this._newSession(false, label);
    // Only while the password is still the one that was just checked: it may have been changed meanwhile.
    const { ok, evicted } = await this.store.createSession(cred.id, session, cred.passHash);
    if (!ok) throw wrong();
    for (const h of evicted) this.onSessionEnd(h, 'You signed in on too many devices, so this one was signed out.');
    const { N, r, p } = this.params;
    if (!cred.passHash.startsWith(`scrypt$${N}$${r}$${p}$`)) {
      await this.store.replacePassHash(cred.id, cred.passHash, await this.hashPassword(password, ipk));
    }
    return this._answer(session, cred.id);
  }

  // For things only the owner may do: asks for the password again.
  async _confirm(who, password, ip) {
    if (typeof password !== 'string' || password.length > 128) throw new ApiError(400, 'bad_request', 'The current password is required.');
    const cred = await this._guarded(who.name.toLowerCase(), ip, async () => {
      const c = await this.store.getCredentialsById(who.userId);
      return c?.passHash && (await this.verifyPassword(password, c.passHash, ipKey(ip), true)) && c;
    });
    if (!cred) throw new ApiError(403, 'bad_login', 'The current password is wrong.');
    return cred;
  }

  // Ends every other session of the account: the way to throw out someone else.
  async changePassword(who, body, ip, label) {
    if (who.isGuest) throw new ApiError(409, 'guest', 'Guests have no password. Choose a username first.');
    const next = checkPassword(body.newPassword, who.name);
    const cred = await this._confirm(who, body.password, ip);
    const session = this._newSession(false, label);
    const passHash = await this.hashPassword(next, ipKey(ip));
    if (!(await this.store.changePassword(who.userId, { passHash, oldHash: cred.passHash, session }))) {
      throw new ApiError(409, 'changed', 'The password was changed somewhere else at the same moment. Sign in again.');
    }
    this.onSessionsReplaced(who.userId, who.tokenHash, session.tokenHash, 'The password of this account was changed. Sign in again.');
    return this._answer(session, who.userId);
  }

  // ---- recovery ----

  // The recovery code sets a new password. It works once: the answer contains the next one.
  async recover(body, ip, label) {
    const { username, code } = body;
    checkLogin(username, code, 'recovery code');
    const name = username.slice(0, 64);
    const password = checkPassword(body.newPassword, name);
    const nameKey = name.toLowerCase();
    const next = newRecoveryCode();
    const session = this._newSession(false, label);
    const userId = await this._guarded(nameKey, ip, async () => {
      const passHash = await this.hashPassword(password, ipKey(ip)); // always, so that the time says nothing
      if (!NAME.test(username)) return null;
      return this.store.recover(nameKey, hashRecoveryCode(code), { passHash, recoveryHash: next.hash, session });
    });
    if (!userId) throw new ApiError(401, 'bad_code', 'That username and recovery code do not belong together.');
    this.onSessionsReplaced(userId, '', session.tokenHash, 'The password of this account was reset. Sign in again.');
    return this._answer(session, userId, { recoveryCode: next.code });
  }

  // A new code for somebody who lost theirs, or whose account is older than recovery codes.
  async newRecovery(who, body, ip) {
    if (who.isGuest) throw new ApiError(409, 'guest', 'Choose a username first.');
    await this._confirm(who, body.password, ip);
    const next = newRecoveryCode();
    await this.store.setRecovery(who.userId, next.hash);
    return { recoveryCode: next.code };
  }

  // ---- signing out ----

  async logout(who) {
    await this.store.deleteSession(who.tokenHash);
    this.onSessionEnd(who.tokenHash, 'You signed out.');
  }

  // Everywhere else, or with `self` really everywhere. Returns how many sessions ended.
  async logoutAll(who, self) {
    const ended = await this.store.deleteOtherSessions(who.userId, self ? '' : who.tokenHash);
    for (const h of ended) this.onSessionEnd(h, 'You signed out on all devices.');
    return ended.length;
  }

  // The id is the start of the stored hash: enough to name a session, useless for signing in.
  async sessions(who) {
    return (await this.store.listSessions(who.userId)).map((s) => ({
      id: s.tokenHash.slice(0, 16), current: s.tokenHash === who.tokenHash, device: s.label || 'Unknown device',
      createdAt: s.createdAt.toISOString(), lastUsedAt: s.lastUsedAt.toISOString(),
    }));
  }

  async endSession(who, id) {
    const s = (await this.store.listSessions(who.userId)).find((x) => typeof id === 'string' && x.tokenHash.slice(0, 16) === id);
    if (!s) throw new ApiError(404, 'not_found', 'That session has already ended.');
    await this.store.deleteSession(s.tokenHash);
    this.onSessionEnd(s.tokenHash, 'You signed out on this device.');
  }

  // Deletes the account and everything stored about it, at once and for good.
  async deleteAccount(who, body, ip) {
    if (!who.isGuest) await this._confirm(who, body.password, ip);
    else if (body.confirm !== true) throw new ApiError(400, 'bad_request', 'Send confirm: true to delete a guest and its progress.');
    await this.store.deleteUser(who.userId);
    this.onAccountDeleted(who.userId, 'This account was deleted.');
  }
}
