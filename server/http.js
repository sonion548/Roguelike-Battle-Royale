// REST API, static files and the health check.
import { statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import express from 'express';
import { ApiError } from './auth.js';
import { WindowLimiter } from './ratelimit.js';
import { ipKey, makeClientIp, trustProxySetting } from './clientip.js';
import { publicProfile } from './progress.js';

// Unity's loader compiles WebAssembly and starts workers from blob: URLs. Page scripts must be files.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' ws: wss: data: blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

const TYPES = {
  '.wasm': 'application/wasm',
  '.data': 'application/octet-stream',
  '.unityweb': 'application/octet-stream',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.webp': 'image/webp',
};
const ENCODINGS = { '.br': 'br', '.gz': 'gzip' };

function staticHeaders(res, path) {
  let name = path;
  const enc = ENCODINGS[extname(name)];
  if (enc) {
    name = name.slice(0, -3);
    res.setHeader('Content-Encoding', enc);
    // Otherwise Express would announce the type of the archive.
    res.setHeader('Content-Type', 'application/octet-stream');
  }
  const type = TYPES[extname(name).toLowerCase()];
  if (type) res.setHeader('Content-Type', type);
  // Names with a content hash (Unity: "Name Files As Hashes") never change. Everything else is checked
  // with its ETag every time, which costs one small 304 and never serves a stale build.
  const file = name.slice(name.lastIndexOf(sep) + 1);
  const hashed = /(^|[.\-_])[0-9a-f]{16,}([.\-_]|$)/i.test(file);
  res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
}

// Serves foo.wasm from foo.wasm.br / foo.wasm.gz when only (or also) the compressed file exists.
function precompressed(root) {
  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (!/\.(wasm|data|js|json|glb|symbols)$/.test(req.path)) return next();
    let rel;
    try {
      rel = normalize(decodeURIComponent(req.path));
    } catch {
      return next();
    }
    const base = join(root, rel);
    if (!base.startsWith(root + sep) || base.includes('\0') || /[/\\]\./.test(rel)) return next();
    let any = false;
    for (const [ext, enc] of [['.br', 'br'], ['.gz', 'gzip']]) {
      if (!statSync(base + ext, { throwIfNoEntry: false })?.isFile()) continue;
      any = true;
      if (req.acceptsEncodings(enc) !== enc) continue;
      const q = req.url.indexOf('?');
      const p = q < 0 ? req.url : req.url.slice(0, q);
      req.url = p + ext + (q < 0 ? '' : req.url.slice(q));
      break;
    }
    if (any) res.vary('Accept-Encoding');
    return next();
  };
}

export function createApp({ config, log, store, auth, catalog, runtime }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxySetting(config.trustProxy));
  const clientIp = makeClientIp(app, config);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    if (config.csp !== 'off') res.setHeader('Content-Security-Policy', config.csp || CSP);
    if (config.production && req.secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    next();
  });

  // 200 while this process can serve. A database outage is reported in the body but does not fail the
  // check: Render restarts instances that fail it, which would end running matches and fix nothing.
  // The database is only asked when it was used recently or was failing, so that health checks do not
  // keep a Neon database awake around the clock (it sleeps after 5 idle minutes).
  let probing = null;
  let lastProbe = 0;
  app.get('/healthz', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (runtime.stopping || !runtime.ready) {
      res.status(503).json({ ok: false, db: 'unknown', status: runtime.stopping ? 'stopping' : 'starting' });
      return;
    }
    const now = Date.now();
    const inUse = runtime.online() > 0;
    if ((store.lastError || inUse) && now - lastProbe > 30000 && !probing) {
      lastProbe = now;
      probing = store.ping().catch((err) => log.warn('health check: database ping failed', { reason: err.message })).finally(() => {
        probing = null;
      });
      let t;
      await Promise.race([probing, new Promise((r) => {
        t = setTimeout(r, 2500); // Render allows five seconds
      })]);
      clearTimeout(t);
    }
    res.json({ ok: true, db: store.lastError ? 'down' : 'up', status: store.lastError ? 'degraded' : 'ok', storage: store.kind });
  });

  // ---- API ----

  const api = express.Router();
  const perIp = new WindowLimiter(...(config.limits.api || [300, 60000]));
  api.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    req.clientIp = clientIp(req);
    const wait = perIp.take(ipKey(req.clientIp));
    if (wait) return next(new ApiError(429, 'rate_limited', 'Too many requests, slow down.', wait));
    if (runtime.stopping) return next(new ApiError(503, 'restarting', 'The server is restarting, try again in a minute.', 30));
    return next();
  });
  api.use(express.json({ limit: '2kb' }));
  api.use((req, res, next) => {
    if (req.method === 'POST' && (!req.body || typeof req.body !== 'object' || Array.isArray(req.body))) req.body = {};
    next();
  });

  const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
  const bearer = (req) => /^Bearer ([\w-]+)$/.exec(req.headers.authorization || '')?.[1];
  const need = async (req) => {
    const who = await auth.authenticate(bearer(req), req.clientIp);
    if (!who) throw new ApiError(401, 'auth', 'Sign in first.');
    return who;
  };
  const session = async (s) => {
    const p = await store.getProfile(s.userId);
    return { token: s.token, expiresAt: s.expiresAt.toISOString(), user: publicProfile(p, catalog) };
  };

  api.post('/auth/register', h(async (req, res) => res.status(201).json(await session(await auth.register(req.body, req.clientIp)))));
  api.post('/auth/login', h(async (req, res) => res.json(await session(await auth.login(req.body, req.clientIp)))));
  api.post('/auth/guest', h(async (req, res) => res.status(201).json(await session(await auth.guest(req.clientIp)))));
  api.post('/auth/upgrade', h(async (req, res) => {
    const who = await need(req);
    const s = await session(await auth.upgrade(who, req.body, req.clientIp));
    runtime.renamed(who.userId, s.user.name);
    res.json(s);
  }));
  api.post('/auth/password', h(async (req, res) => res.json(await session(await auth.changePassword(await need(req), req.body, req.clientIp)))));
  api.post('/auth/logout', h(async (req, res) => {
    await auth.logout(await need(req));
    res.json({ ok: true });
  }));
  api.get('/me', h(async (req, res) => {
    const who = await need(req);
    const p = await store.getProfile(who.userId);
    if (!p) throw new ApiError(401, 'auth', 'Sign in first.');
    res.json({ user: publicProfile(p, catalog), inMatch: runtime.isPlaying(who.userId) });
  }));

  const boards = new Map(); // short cache: the table changes slowly and everyone looks at it
  api.get('/leaderboard', h(async (req, res) => {
    const by = req.query.by ?? 'wins';
    if (!['wins', 'kills', 'xp'].includes(by)) throw new ApiError(400, 'bad_request', 'by must be wins, kills or xp.');
    const limit = Number(req.query.limit ?? 50);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new ApiError(400, 'bad_request', 'limit must be 1 to 100.');
    let b = boards.get(by);
    if (!b || b.until < Date.now()) {
      b = { until: Date.now() + (config.leaderboardCacheMs ?? 15000), rows: store.leaderboard(by, 100) };
      boards.set(by, b);
      b.rows.catch(() => boards.delete(by));
    }
    const rows = (await b.rows).slice(0, limit);
    // With a token the answer also says where the player stands: rank -1 = guest or no match yet.
    const who = req.headers.authorization ? await auth.authenticate(bearer(req), req.clientIp) : null;
    const you = who && !who.isGuest ? await store.rank(by, who.userId) : 0;
    res.json({ by, you: you || -1, rows: rows.map((r, i) => ({ rank: i + 1, ...r, bestPlace: r.bestPlace || -1 })) });
  }));

  api.get('/status', (req, res) => res.json(runtime.status()));
  api.use((req, res, next) => next(new ApiError(404, 'not_found', 'No such endpoint.')));
  app.use('/api', api);

  // ---- files ----

  const files = (root) => express.static(root, { dotfiles: 'ignore', setHeaders: staticHeaders, redirect: true });
  const shared = files(config.sharedDir);
  app.use('/shared', (req, res, next) => (req.path.endsWith('.js') ? shared(req, res, next) : next()), (req, res) => {
    res.status(404).type('text').send('Not found');
  });
  app.use(precompressed(config.publicDir), files(config.publicDir));
  app.use((req, res) => res.status(404).type('text').send('Not found'));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    let e = err;
    if (!(e instanceof ApiError)) {
      if (e.type === 'entity.too.large') e = new ApiError(413, 'too_large', 'The request is too large.');
      else if (e.status >= 400 && e.status < 500) e = new ApiError(e.status, 'bad_request', 'The request could not be read.');
      else {
        log.error('request failed', { method: req.method, path: req.path, err });
        e = new ApiError(500, 'server_error', 'Something went wrong, try again.');
      }
    }
    if (e.retryAfter) res.setHeader('Retry-After', String(e.retryAfter));
    res.status(e.status).json({ error: e.code, msg: e.message });
  });

  return { app, clientIp };
}
