// Starts everything: storage, HTTP, WebSocket, matchmaking and the match loop.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { loadConfig, loadDotEnv } from './config.js';
import { makeLogger } from './log.js';
import { openStore } from './db/index.js';
import { loadCatalog } from './catalog.js';
import { Auth } from './auth.js';
import { ResultSaver } from './progress.js';
import { MatchHost } from './matches.js';
import { warmUp } from './prepare.js';
import { Matchmaker } from './matchmaking.js';
import { Net } from './net.js';
import { createApp } from './http.js';

const PRUNE_EVERY = 12 * 3600 * 1000;

// `deps` lets tests replace the game: {Match, catalog, store}. Returns {port, url, stop(), ...}.
export async function startServer(config = loadConfig(), deps = {}) {
  const log = deps.log || makeLogger(config);
  const catalog = deps.catalog || (await loadCatalog());
  const Match = deps.Match || (await import('./game/match.js')).Match;
  const store = deps.store || (await openStore(config, log));

  const auth = new Auth(store, config, log);
  await auth.init();
  const saver = new ResultSaver(store, catalog, log, config.saver);

  const runtime = {
    ready: false,
    stopping: false,
    online: () => net.byUser.size,
    isPlaying: (userId) => host.isPlaying(userId),
    renamed: (userId, name) => net.rename(userId, name),
    isBusy: (userId) => host.isPlaying(userId) || saver.busy(userId),
    deleted: (userId, msg) => {
      matchmaker.forget(userId);
      host.leave(userId);
      host.forgetResult(userId);
      net.endSessions((u) => u.userId === userId, msg);
    },
    lastSaved: (userId) => saver.savedAt.get(userId) || 0,
    status: () => ({
      online: net.byUser.size, queuing: matchmaker.waiting(), matches: host.matches.size, maxMatches: config.maxMatches,
      tickMs: Math.round(host.stats.tickMs * 100) / 100, worstTickMs: Math.round(host.stats.worstMs * 100) / 100, skippedTicks: host.stats.skipped,
    }),
  };
  const { app, clientIp } = createApp({ config, log, store, auth, catalog, runtime });
  const server = createServer({ requestTimeout: 30000, headersTimeout: 15000 }, app);
  const net = new Net({ server, auth, config, log, clientIp });
  const sendToUser = (userId, msg) => net.sendToUser(userId, msg);
  const isOnline = (userId) => net.isOnline(userId);
  const host = new MatchHost({ Match, catalog, saver, config, log, sendToUser, isOnline, addressOf: (userId) => net.addressOf(userId) });
  const matchmaker = new Matchmaker({ host, store, catalog, config, log, sendToUser, isOnline });
  net.attach(host, matchmaker);
  auth.hasher.busy = () => host.matches.size > 0;
  auth.onSessionEnd = (tokenHash, msg) => net.endSessions((u) => u.tokenHash === tokenHash, msg);
  auth.onSessionsReplaced = (userId, oldHash, newHash, msg) => net.replaceSessions(userId, oldHash, newHash, msg);
  auth.onAccountDeleted = runtime.deleted;

  // Before the port opens: until then the host's health check fails and no player is sent here.
  await warmUp({ Match, catalog, log, ms: config.warmUpMs });
  if (config.readyMaps) host.worlds.make();
  host.prepare();

  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(config.port, config.host, ok);
  });
  const { port } = server.address();
  runtime.ready = true;
  log.info('listening', { host: config.host, port, storage: store.kind, cpuCores: Math.round(config.cpuCores * 100) / 100 });

  const prune = () => store.prune()
    .then((n) => n.sessions + n.guests + n.results > 0 && log.info('removed old rows', n))
    .catch((err) => log.warn('clean-up failed', { err }));
  prune();
  const pruneTimer = setInterval(prune, PRUNE_EVERY);
  pruneTimer.unref();

  let stopped = null;
  const stop = () => {
    stopped ||= (async () => {
      runtime.stopping = true;
      clearInterval(pruneTimer);
      net.stop();
      matchmaker.stop();
      const closed = new Promise((r) => {
        server.close(r);
      });
      host.stop(); // every running match reports its results now
      const lost = await saver.flush(config.shutdownFlushMs ?? 15000);
      await net.closeAll();
      server.closeIdleConnections();
      const force = setTimeout(() => server.closeAllConnections(), 2000);
      await closed;
      clearTimeout(force);
      await auth.hasher.stop();
      await store.close().catch((err) => log.warn('closing the store failed', { err }));
      log.info('stopped', { unsavedResults: lost });
      return lost;
    })();
    return stopped;
  };

  return { port, url: `http://127.0.0.1:${port}`, config, store, auth, host, matchmaker, net, saver, server, stop };
}

async function main() {
  loadDotEnv();
  const config = loadConfig();
  const log = makeLogger(config);
  let app = null;
  let quitting = false;
  const quit = async (signal) => {
    if (quitting) return;
    quitting = true;
    log.info('shutting down', { signal });
    // Hosts send SIGKILL some time after SIGTERM: Render after 30 seconds, others can be set.
    setTimeout(() => process.exit(1), 25000).unref();
    const lost = app ? await app.stop() : 0;
    process.exit(lost ? 1 : 0);
  };
  process.on('SIGTERM', () => quit('SIGTERM'));
  process.on('SIGINT', () => quit('SIGINT'));
  process.on('unhandledRejection', (err) => log.error('unhandled rejection', { err }));
  process.on('uncaughtException', (err) => {
    // The state may be broken, so save what can be saved and let the platform start a new process.
    log.error('uncaught exception', { err });
    if (quitting) return;
    quitting = true;
    setTimeout(() => process.exit(1), 10000).unref();
    Promise.resolve(app?.stop()).catch(() => {}).finally(() => process.exit(1));
  });
  try {
    app = await startServer(config, { log });
  } catch (err) {
    log.error('could not start', { err });
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
