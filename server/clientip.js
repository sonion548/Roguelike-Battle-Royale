// Finds the real client address behind the host's proxies.
//
// X-Forwarded-For is only ever *appended* to, so its left part can be forged. Express therefore walks
// it from the right and stops at the first address that is not one of our proxies. On Render those
// are private addresses (Render's own load balancer) and Cloudflare, which fronts every service.
// Cloudflare also overwrites CF-Connecting-IP itself, so on Render that header is used first.
// On other container hosts, Northflank for example, the proxies normally have private addresses.
//
// When no real address can be found, all players would seem to share one and limits per address would
// lock out honest people. In production a private address therefore counts as "unknown" (''), and
// AddressCheck says so once in the log and permanently in GET /api/status.
import { BlockList, isIP, isIPv6 } from 'node:net';

// https://www.cloudflare.com/ips/
const CLOUDFLARE = [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18',
  '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17',
  '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32',
  '2a06:98c0::/29', '2c0f:f248::/32',
];

// Value for Express' "trust proxy" setting.
export function trustProxySetting(value) {
  if (!value || value === 'none' || value === 'false') return false;
  if (value === 'render') return ['loopback', 'linklocal', 'uniquelocal', ...CLOUDFLARE];
  if (/^\d+$/.test(value)) return Number(value);
  return value.split(',').map((s) => s.trim()).filter(Boolean);
}

const PRIVATE = new BlockList();
for (const range of ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.0/8', '169.254.0.0/16', '100.64.0.0/10']) {
  PRIVATE.addSubnet(range.split('/')[0], Number(range.split('/')[1]), 'ipv4');
}
for (const range of ['::1/128', 'fc00::/7', 'fe80::/10']) PRIVATE.addSubnet(range.split('/')[0], Number(range.split('/')[1]), 'ipv6');
// Also true for anything that is not an address at all.
export function isPrivate(ip) {
  const bare = ip.split('%')[0];
  return !isIP(bare) || PRIVATE.check(bare, isIPv6(bare) ? 'ipv6' : 'ipv4');
}

// Notices when the addresses cannot be right. `state` is safe to publish:
//   'none'     nobody has connected yet
//   'ok'       players have public addresses
//   'unknown'  only private addresses arrive: limits per address are off
//   'shared'   public, but it seems to be a proxy's: limits per address hit everybody together
export class AddressCheck {
  constructor(log) {
    this.log = log;
    this.state = 'none';
    this.said = new Set();
    this.good = 0;
    this.bad = 0;
    this.behind = new Map(); // address -> what the header names behind it
  }

  // header: X-Forwarded-For was there; peerTrusted: TRUST_PROXY covers whoever is connected to us;
  // behind: the next entry of the header, which was not used because `ip` is not a trusted proxy.
  see(ip, { header, peerTrusted, behind }) {
    if (isPrivate(ip)) {
      this.bad++;
      if (this.bad > this.good) {
        this._say('unknown', !header
          ? 'The proxy in front of this server sends no X-Forwarded-For header. Look up in the documentation of your host how to get the client address, or ask its support.'
          : !peerTrusted ? 'X-Forwarded-For is ignored, because TRUST_PROXY does not cover the proxy. Set TRUST_PROXY=loopback,linklocal,uniquelocal'
            : 'X-Forwarded-For holds nothing but private addresses. Look up in the documentation of your host how to get the client address.');
      }
      return;
    }
    this.good++;
    if (behind) {
      // Everybody can write something into the header, so this only leads to a warning.
      const set = this.behind.get(ip) || new Set();
      this.behind.delete(ip);
      this.behind.set(ip, set);
      if (this.behind.size > 50) this.behind.delete(this.behind.keys().next().value);
      if (set.size < 10) set.add(behind);
      if (set.size >= 5 && set.size > this.behind.size) {
        this._say('shared', 'Many players seem to come from one public address, which is probably a proxy of your host. '
          + 'Add its address range to TRUST_PROXY, for example TRUST_PROXY=loopback,linklocal,uniquelocal,203.0.113.0/24');
        return;
      }
    }
    if (this.good >= this.bad && this.state !== 'shared') this._say('ok');
  }

  _say(state, advice) {
    this.state = state;
    if (this.said.has(state)) return;
    this.said.add(state);
    if (state === 'ok') this.log.info('client addresses: ok, players have public addresses');
    else if (state === 'unknown') this.log.warn(`client addresses: UNKNOWN, limits per address are off. ${advice}`);
    else this.log.warn(`client addresses: SHARED, limits per address may lock out honest players. ${advice}`);
  }
}

// Works for Express requests and for the raw request of a WebSocket upgrade. '' = unknown.
export function makeClientIp(app, { trustProxy, production }, check) {
  const trust = app.get('trust proxy fn');
  const find = (req) => {
    let ip = req.socket.remoteAddress || '';
    const chain = String(req.headers['x-forwarded-for'] || '').split(',')
      .map((s) => s.trim().replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, '$1')).filter(Boolean); // some proxies add the port
    const info = { header: chain.length > 0, peerTrusted: trust(ip, 0), behind: '' };
    if (info.peerTrusted) {
      const cf = trustProxy === 'render' ? req.headers['cf-connecting-ip'] : undefined;
      if (typeof cf === 'string' && cf) ip = cf.trim();
      else {
        for (let i = 1; chain.length; i++) {
          ip = chain.pop();
          if (!trust(ip, i)) break;
        }
        info.behind = chain.at(-1) || '';
      }
    } else info.behind = chain.at(-1) || '';
    return [ip.replace(/^::ffff:/i, '').slice(0, 45), info];
  };
  return (req) => {
    const [ip, info] = find(req);
    if (!production) return ip;
    check.see(ip, info);
    return isPrivate(ip) ? '' : ip;
  };
}

const groups = (ip) => {
  const [head, tail] = ip.split('%')[0].split('::');
  const a = head ? head.split(':') : [];
  const b = tail ? tail.split(':') : [];
  const full = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return full.slice(0, 4).map((x) => parseInt(x || '0', 16));
};
const hex = (list) => list.map((x) => x.toString(16)).join(':');

// One IPv6 customer usually owns a whole /64, so limits count per /64.
// An unknown address ('') stays ''; see WindowLimiter for what that means.
export const ipKey = (ip) => (isIPv6(ip) ? `${hex(groups(ip))}::/64` : ip);

// Many home lines get a /56, which is 256 of those. Wrong passwords and the queue for checking them count per line.
export function lineKey(ip) {
  if (!isIPv6(ip)) return ip;
  const g = groups(ip);
  g[3] &= 0xff00;
  return `${hex(g)}::/56`;
}
