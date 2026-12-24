// Accounts: passwords, sessions and the limits around them. No email, no cookies: the client keeps a
// bearer token, so other sites cannot make a browser act for a signed-in player.
import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { WindowLimiter } from './ratelimit.js';
import { ipKey } from './clientip.js';

const DAY = 86400000;
const MIN = 60000;

const LIMITS = {
  loginIp: [40, 15 * MIN], // failed logins per address
  loginPair: [8, 15 * MIN], // failed logins per account from one address
  loginAccount: [60, 15 * MIN], // failed logins per account from everywhere
  registerIp: [20, 60 * MIN],
  guestIp: [60, 60 * MIN],
  tokenIp: [60, 5 * MIN], // unknown tokens per address
};

export class ApiError extends Error {
  constructor(status, code, msg, retryAfter = 0) {
    super(msg);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{2,15}$/;
const RESERVED = /^(guest|admin|administrator|moderator|mod|server|system|support|bot)([-_0-9]|$)/i;
const COMMON = new Set([
  'password', 'password1', 'passw0rd', '12345678', '123456789', '1234567890', 'qwertyui', 'qwerty123', '11111111',
  '00000000', 'iloveyou', 'abcdefgh', 'abcd1234', 'football', 'baseball', 'sunshine', 'princess', 'minecraft', 'fortnite',
]);

export function checkName(name) {
  if (typeof name !== 'string' || !NAME.test(name)) {
    throw new ApiError(400, 'bad_username', 'Usernames are 3 to 16 letters, digits, _ or -, starting with a letter or digit.');
  }
  if (RESERVED.test(name)) throw new ApiError(400, 'bad_username', 'That username is reserved.');
  return name;
}

export function checkPassword(password, name) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    throw new ApiError(400, 'bad_password', 'Passwords need 8 to 128 characters.');
  }
  const p = password.toLowerCase();
  if (COMMON.has(p) || p === name.toLowerCase()) {
    throw new ApiError(400, 'bad_password', 'That password is too easy to guess.');
  }
  return password;
}

export const hashToken = (token) => createHash('sha256').update(token).digest('hex');

export class Auth {
  constructor(store, config, log) {
    this.store = store;
    this.log = log;
    this.params = config.scrypt;
    this.days = [config.sessionDays, config.guestSessionDays];
    this.lim = {};
    for (const [k, def] of Object.entries(LIMITS)) this.lim[k] = new WindowLimiter(...(config.limits[k] || def));
    this.busy = 0;
    this.waiting = [];
    this.onSessionEnd = () => {}; // (tokenHash) -> closes sockets that used the session
    this.onPasswordChange = () => {}; // (userId) -> closes every socket of the account
  }

  async init() {
    // Checked when the name does not exist, so that both cases take the same time.
    this.dummyHash = await this.hashPassword(randomBytes(16).toString('hex'));
  }

  // ---- passwords ----

  // Hashing is deliberately slow, so only two run at once and a flood is refused instead of queued:
  // the same small CPU also runs the matches.
  async _scrypt(password, salt, { N, r, p }) {
    if (this.busy >= 2) {
      if (this.waiting.length >= 20) throw new ApiError(503, 'busy', 'The server is busy, try again in a moment.', 5);
      await new Promise((go) => this.waiting.push(go));
    } else {
      this.busy++;
    }
    try {
      return await new Promise((ok, fail) => {
        scrypt(password.normalize('NFKC'), salt, 32, { N, r, p, maxmem: 256 * N * r }, (e, k) => (e ? fail(e) : ok(k)));
      });
    } finally {
      const next = this.waiting.shift();
      if (next) next(); // hands over its place
      else this.busy--;
    }
  }

  async hashPassword(password) {
    const { N, r, p } = this.params;
    const salt = randomBytes(16);
    const key = await this._scrypt(password, salt, this.params);
    return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${key.toString('base64')}`;
  }

  async verifyPassword(password, stored) {
    const [kind, N, r, p, salt, key] = String(stored).split('$');
    if (kind !== 'scrypt') return false;
    const want = Buffer.from(key, 'base64');
    const got = await this._scrypt(password, Buffer.from(salt, 'base64'), { N: +N, r: +r, p: +p });
    return want.length === got.length && timingSafeEqual(want, got);
  }

  // ---- sessions ----

  _newSession(isGuest) {
    const token = randomBytes(32).toString('base64url');
    return { token, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + this.days[isGuest ? 1 : 0] * DAY) };
  }

  // -> {userId, name, isGuest, tokenHash} | null
  async authenticate(token, ip) {
    if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) return null;
    const key = ipKey(ip);
    const wait = this.lim.tokenIp.blocked(key);
    if (wait) throw new ApiError(429, 'rate_limited', 'Too many attempts, try again later.', wait);
    const tokenHash = hashToken(token);
    const s = await this.store.getSession(tokenHash);
    if (!s) {
      this.lim.tokenIp.hit(key);
      return null;
    }
    const ttl = this.days[s.isGuest ? 1 : 0] * DAY;
    if (s.expiresAt.getTime() - Date.now() < ttl - DAY) {
      // Sliding expiry, written at most once a day.
      this.store.extendSession(tokenHash, new Date(Date.now() + ttl))
        .catch((err) => this.log.warn('could not extend a session', { err }));
    }
    return { userId: s.userId, name: s.name, isGuest: s.isGuest, tokenHash };
  }

  _limit(name, key) {
    const wait = this.lim[name].take(key);
    if (wait) throw new ApiError(429, 'rate_limited', 'Too many attempts, try again later.', wait);
  }

  async guest(ip) {
    this._limit('guestIp', ipKey(ip));
    const session = this._newSession(true);
    const user = { id: randomUUID(), name: `Guest-${randomInt(10000, 100000)}`, nameKey: null, isGuest: true, passHash: null };
    await this.store.createUser({ ...user, session });
    return { token: session.token, expiresAt: session.expiresAt, userId: user.id };
  }

  async register(body, ip) {
    const name = checkName(body.username);
    const password = checkPassword(body.password, name);
    this._limit('registerIp', ipKey(ip));
    const nameKey = name.toLowerCase();
    const taken = () => new ApiError(409, 'username_taken', 'That username is taken.');
    if (await this.store.getCredentials(nameKey)) throw taken(); // cheaper than hashing first
    const session = this._newSession(false);
    const user = { id: randomUUID(), name, nameKey, isGuest: false, passHash: await this.hashPassword(password) };
    if (!(await this.store.createUser({ ...user, session }))) throw taken();
    return { token: session.token, expiresAt: session.expiresAt, userId: user.id };
  }

  // Turns the signed-in guest into a named account. The user id stays, and so does all progress.
  async upgrade(who, body, ip) {
    if (!who.isGuest) throw new ApiError(409, 'not_guest', 'This account already has a username.');
    const name = checkName(body.username);
    const password = checkPassword(body.password, name);
    this._limit('registerIp', ipKey(ip));
    const taken = () => new ApiError(409, 'username_taken', 'That username is taken.');
    const nameKey = name.toLowerCase();
    if (await this.store.getCredentials(nameKey)) throw taken();
    const session = this._newSession(false);
    const r = await this.store.upgradeGuest(who.userId, { name, nameKey, passHash: await this.hashPassword(password), session });
    if (r === 'taken') throw taken();
    if (r !== 'ok') throw new ApiError(409, 'not_guest', 'This account already has a username.');
    return { token: session.token, expiresAt: session.expiresAt, userId: who.userId };
  }

  async login(body, ip) {
    // Same answer and same work whether the name is unknown, malformed or the password is wrong.
    const wrong = () => new ApiError(401, 'bad_login', 'Wrong username or password.');
    const { username, password } = body;
    if (typeof username !== 'string' || typeof password !== 'string') throw new ApiError(400, 'bad_request', 'Username and password are required.');
    if (username.length > 64 || password.length > 128) throw wrong();
    const nameKey = username.toLowerCase();
    const ipk = ipKey(ip);
    const keys = [['loginIp', ipk], ['loginPair', `${ipk}|${nameKey}`], ['loginAccount', nameKey]];
    for (const [k, key] of keys) {
      const wait = this.lim[k].blocked(key);
      if (wait) throw new ApiError(429, 'rate_limited', 'Too many attempts, try again later.', wait);
    }
    // Counted before the slow part, so parallel guesses cannot slip past; given back on success.
    for (const [k, key] of keys) this.lim[k].hit(key);
    const giveBack = () => keys.forEach(([k, key]) => this.lim[k].undo(key));
    let cred;
    let ok;
    try {
      cred = await this.store.getCredentials(nameKey);
      ok = await this.verifyPassword(password, cred?.passHash || this.dummyHash);
    } catch (err) {
      giveBack(); // our failure, not a wrong guess
      throw err;
    }
    if (!cred || !ok) throw wrong();
    giveBack();
    const { N, r, p } = this.params;
    if (!cred.passHash.startsWith(`scrypt$${N}$${r}$${p}$`)) {
      await this.store.setPassHash(cred.id, await this.hashPassword(password));
    }
    const session = this._newSession(false);
    await this.store.createSession(cred.id, session);
    return { token: session.token, expiresAt: session.expiresAt, userId: cred.id };
  }

  // Ends every session of the account and starts a new one: the way to throw out someone else.
  async changePassword(who, body, ip) {
    if (who.isGuest) throw new ApiError(409, 'guest', 'Guests have no password. Choose a username first.');
    const { password } = body;
    const next = checkPassword(body.newPassword, who.name);
    if (typeof password !== 'string' || password.length > 128) throw new ApiError(400, 'bad_request', 'The current password is required.');
    const nameKey = who.name.toLowerCase();
    const pair = `${ipKey(ip)}|${nameKey}`;
    this._limit('loginPair', pair); // same budget as guessing at the login
    const cred = await this.store.getCredentials(nameKey);
    if (!cred || !(await this.verifyPassword(password, cred.passHash))) throw new ApiError(403, 'bad_login', 'The current password is wrong.');
    this.lim.loginPair.undo(pair);
    const session = this._newSession(false);
    await this.store.changePassword(who.userId, await this.hashPassword(next), session);
    this.onPasswordChange(who.userId);
    return { token: session.token, expiresAt: session.expiresAt, userId: who.userId };
  }

  async logout(who) {
    await this.store.deleteSession(who.tokenHash);
    this.onSessionEnd(who.tokenHash);
  }
}
