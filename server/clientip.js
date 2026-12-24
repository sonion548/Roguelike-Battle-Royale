// Finds the real client address behind Render's proxies.
//
// X-Forwarded-For is only ever *appended* to, so its left part can be forged. Express therefore walks
// it from the right and stops at the first address that is not one of our proxies. On Render those
// are private addresses (Render's own load balancer) and Cloudflare, which fronts every service.
// Cloudflare also overwrites CF-Connecting-IP itself, so on Render that header is used first.
import { isIPv6 } from 'node:net';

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

// Works for Express requests and for the raw request of a WebSocket upgrade.
export function makeClientIp(app, { trustProxy }) {
  const trust = app.get('trust proxy fn');
  return (req) => {
    let ip = req.socket.remoteAddress || '';
    if (trust(ip, 0)) {
      const cf = trustProxy === 'render' ? req.headers['cf-connecting-ip'] : undefined;
      if (typeof cf === 'string' && cf) ip = cf.trim();
      else {
        const chain = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
        for (let i = 1; chain.length; i++) {
          ip = chain.pop();
          if (!trust(ip, i)) break;
        }
      }
    }
    return ip.replace(/^::ffff:/, '').slice(0, 45);
  };
}

// One IPv6 customer usually owns a whole /64, so limits count per /64.
export function ipKey(ip) {
  if (!isIPv6(ip)) return ip;
  const [head, tail] = ip.split('%')[0].split('::');
  const a = head ? head.split(':') : [];
  const b = tail ? tail.split(':') : [];
  const full = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return full.slice(0, 4).map((x) => parseInt(x || '0', 16).toString(16)).join(':') + '::/64';
}
