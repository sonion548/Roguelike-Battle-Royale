// Every environment variable the server reads, in one place. See .env.example for descriptions.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function int(env, name, def, min, max) {
  const raw = env[name];
  if (raw === undefined || raw === '') return def;
  const v = Number(raw);
  if (!Number.isInteger(v) || v < min || v > max) {
    throw new Error(`${name} must be a whole number between ${min} and ${max}, got "${raw}"`);
  }
  return v;
}

const list = (s) => (s || '').split(',').map((x) => x.trim()).filter(Boolean);

export function loadConfig(env = process.env, overrides = {}) {
  const production = env.NODE_ENV === 'production';
  const onRender = env.RENDER === 'true';
  return {
    production,
    onRender,
    host: env.HOST || '0.0.0.0',
    port: int(env, 'PORT', 3000, 0, 65535),
    databaseUrl: env.DATABASE_URL || '',
    pgPoolMax: int(env, 'PG_POOL_MAX', 4, 1, 50),
    dataFile: env.DATA_FILE || join(ROOT, 'data', 'db.json'),
    publicDir: join(ROOT, 'public'),
    sharedDir: join(ROOT, 'shared'),
    // Which proxies may set X-Forwarded-For: '' (none), 'render', a hop count or a list of ranges.
    trustProxy: env.TRUST_PROXY ?? (onRender ? 'render' : ''),
    // Extra origins (scheme://host) that may open a WebSocket, besides the page's own host.
    allowedOrigins: [...list(env.ALLOWED_ORIGINS), ...list(env.RENDER_EXTERNAL_URL)],
    // '' = built-in policy, 'off' = no header, anything else is sent as it is.
    csp: env.CONTENT_SECURITY_POLICY || '',
    wsCompression: env.WS_COMPRESSION !== 'off',
    maxConnections: int(env, 'MAX_CONNECTIONS', 300, 1, 100000),
    maxConnectionsPerIp: int(env, 'MAX_CONNECTIONS_PER_IP', 40, 1, 100000),
    maxMatches: int(env, 'MAX_MATCHES', 6, 1, 1000),

    // Matchmaking (milliseconds).
    queueMs: int(env, 'QUEUE_SECONDS', 12, 0, 600) * 1000, // battle royale: from the first human
    queueJoinMs: 6000, // a human joining late guarantees at least this much time is left...
    queueCapMs: int(env, 'QUEUE_MAX_SECONDS', 25, 0, 600) * 1000, // ...but never beyond this in total
    duelQueueMs: int(env, 'DUEL_QUEUE_SECONDS', 10, 0, 600) * 1000,
    fullStartMs: 2000, // once every slot is taken by a human
    lateJoinMs: 20000,
    reconnectMs: 30000,
    maxMatchMs: 45 * 60 * 1000,

    // Sockets.
    maxPayload: 4096,
    helloTimeoutMs: 10000,
    heartbeatMs: 15000,
    snapBufferLimit: 96 * 1024, // skip snapshots above this many unsent bytes
    hardBufferLimit: 2 * 1024 * 1024, // and drop the connection above this many

    // Accounts.
    sessionDays: 30,
    guestSessionDays: 90,
    scrypt: { N: 16384, r: 8, p: 5 }, // OWASP password storage cheat sheet, 16 MB variant
    limits: {}, // overrides for LIMITS in auth.js

    quiet: false,
    ...overrides,
  };
}

// Minimal .env support for local development. Variables that are already set win.
export function loadDotEnv() {
  const file = join(ROOT, '.env');
  if (existsSync(file) && process.loadEnvFile) process.loadEnvFile(file);
}
