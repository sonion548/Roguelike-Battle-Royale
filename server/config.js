// Every environment variable the server reads, in one place. See .env.example for descriptions.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpuCores } from './hasher.js';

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
    allowFileStore: env.ALLOW_FILE_STORE === '1',
    dataFile: env.DATA_FILE || join(ROOT, 'data', 'db.json'),
    publicDir: join(ROOT, 'public'),
    sharedDir: join(ROOT, 'shared'),
    // Which proxies may set X-Forwarded-For: '' (none), 'render', a hop count or a list of ranges. The
    // Dockerfile sets private ranges, for hosts such as Northflank.
    trustProxy: env.TRUST_PROXY ?? (onRender ? 'render' : ''),
    // Extra origins (scheme://host) that may open a WebSocket, besides the page's own host.
    allowedOrigins: [...list(env.ALLOWED_ORIGINS), ...list(env.RENDER_EXTERNAL_URL)],
    // '' = built-in policy, 'off' = no header, anything else is sent as it is.
    csp: env.CONTENT_SECURITY_POLICY || '',
    wsCompression: env.WS_COMPRESSION !== 'off',
    maxConnections: int(env, 'MAX_CONNECTIONS', 300, 1, 100000),
    maxConnectionsPerIp: int(env, 'MAX_CONNECTIONS_PER_IP', 40, 1, 100000),
    maxMatches: int(env, 'MAX_MATCHES', 6, 1, 1000), // battle royales
    maxDuels: int(env, 'MAX_DUELS', 12, 1, 1000), // counted apart: a duel costs a small part of a battle royale
    maxTickMs: 35, // no new match while all matches together need more than this of every 50 ms

    warmUpMs: int(env, 'WARM_UP_SECONDS', 5, 0, 60) * 1000, // at most this long before the first player is let in
    readyMaps: 2, // battle royale maps made in advance

    // Matchmaking (milliseconds).
    queueMs: int(env, 'QUEUE_SECONDS', 12, 0, 600) * 1000, // battle royale: from the first human
    queueJoinMs: 6000, // a human joining late guarantees at least this much time is left...
    queueCapMs: int(env, 'QUEUE_MAX_SECONDS', 25, 0, 600) * 1000, // ...but never beyond this in total
    duelQueueMs: int(env, 'DUEL_QUEUE_SECONDS', 10, 0, 600) * 1000,
    fullStartMs: 2000, // once every slot is taken by a human
    lateJoinMs: 75000, // a human may take over a bot this long; the storm starts to move at 95 s
    lateJoinFullMs: 4 * 60 * 1000, // and this long while no new match can start, if half the teams still live
    watchedMs: 20000, // a match with only spectators ends after this when somebody waits for its place
    reconnectMs: 30000,
    queueHoldMs: 8000, // a place in the queue survives a lost connection for this long
    resultKeepMs: 5 * 60 * 1000, // a result the player did not receive is sent again within this time
    pendingResultMs: 8000, // tell the player that saving the result takes longer than this
    maxMatchMs: 45 * 60 * 1000,

    // Sockets.
    maxPayload: 4096,
    helloTimeoutMs: 10000,
    heartbeatMs: 5000,
    heartbeatMisses: 2, // silent for longer than this many beats: the connection is dead (10 to 15 s)
    // New connections. An address may be a whole school; one account needs far fewer.
    connectIp: [2, 60], // per second, burst
    connectUser: [20 / 60, 10],
    snapBufferLimit: 96 * 1024, // skip snapshots above this many unsent bytes
    hardBufferLimit: 2 * 1024 * 1024, // and drop the connection above this many

    // Accounts.
    sessionDays: 30,
    guestSessionDays: 90,
    scrypt: { N: 16384, r: 8, p: 5 }, // OWASP password storage cheat sheet, 16 MB variant
    limits: {}, // overrides for LIMITS in auth.js

    cpuCores: Number(env.CPU_CORES) || cpuCores(), // below 1, sign-ins are spread out while a match runs

    quiet: false,
    ...overrides,
  };
}

// Minimal .env support for local development. Variables that are already set win.
export function loadDotEnv() {
  const file = join(ROOT, '.env');
  if (existsSync(file) && process.loadEnvFile) process.loadEnvFile(file);
}
