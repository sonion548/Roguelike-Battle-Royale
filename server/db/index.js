// Storage with one interface and two implementations: Postgres (DATABASE_URL) and a JSON file.
//
//   init()  close()  ping()  prune()
//   createUser({id, name, nameKey|null, isGuest, passHash|null, recoveryHash|null, session})  -> false if the name is taken
//   upgradeGuest(userId, {name, nameKey, passHash, recoveryHash, session})  -> 'ok' | 'taken' | 'not_guest'
//   getCredentials(nameKey)  getCredentialsById(userId)                     -> {id, name, passHash} | null
//   replacePassHash(userId, oldHash, newHash)                               the same password, hashed better
//   changePassword(userId, {passHash, oldHash, session})                    -> false if oldHash is no longer current; ends every other session
//   recover(nameKey, codeHash, {passHash, recoveryHash, session})           -> userId | null if the code is wrong; ends every session
//   setRecovery(userId, recoveryHash)
//   deleteUser(userId)                                                      with everything that belongs to it
//   mergeGuest(guestId, userId, reducer)                                    -> {outcome} | {error: 'gone' | 'too_soon'}
//                                       reducer(guestProfile, profile) -> {profile, outcome}; the guest is deleted
//
//   session = {tokenHash, expiresAt: Date, label}
//   createSession(userId, session, passHash)   -> {ok, evicted: [tokenHash]}; ok = false if passHash is no longer current
//   getSession(tokenHash)                      -> {userId, name, isGuest, expiresAt, lastUsedAt} | null
//   touchSession(tokenHash, expiresAt)         used now, valid until then
//   listSessions(userId)                       -> [{tokenHash, createdAt, lastUsedAt, label}], last used first
//   deleteSession(tokenHash)  deleteOtherSessions(userId, keepHash)          -> [tokenHash]
//
//   getProfile(userId)                                                      -> profile | null
//   applyResult(userId, matchId, reducer, {seen})                           -> {duplicate, outcome}
//   setSeen(userId, matchId, seen)
//   takeUnseen(userId, limit)                  -> results the player has not seen, oldest first; marks them as seen
//   recentResults(userId, limit)               -> newest first
//       both: {matchId, at, mode, charId, place, total, won, kills, damage, level, seconds, xp, counted, outcome}
//   board({by, kind, days}, limit)             -> [{id, name, wins, matches, kills, xp, bestPlace}]
//   around({by, kind, days}, userId, n)        -> {rank, rows} with n rows before and after, or null when not on the board
//       by: wins | kills | xp      kind: all | br | duel | cup      days: 0 = all time
//
// profile = {id, name, isGuest, createdAt, hasRecovery, mergedAt ('' = never), wins, matches, kills, bestPlace (0 = none), xp,
//            lifetime: {} (see mergeLifetime in shared/data/achievements.js; progress.js adds `attempts` and `duels`),
//            chars: {charId: {wins, masteryWins, matches, kills, bestPlace, xp}},
//            modes: {br | duel: {wins, matches, kills, bestPlace, xp}},
//            achievements: [id], unlockedAt: {id: ISO date}}
//
// applyResult runs `reducer(profile) -> {profile, record, outcome}` in one transaction and at most once
// per (match, user). A repeated call changes nothing and returns the outcome saved the first time.
import { PostgresStore } from './postgres.js';
import { FileStore } from './file.js';

export async function openStore(config, log) {
  let store;
  if (config.databaseUrl) {
    store = new PostgresStore(config, log);
  } else {
    if (config.production && !config.allowFileStore) {
      // The disk of a web service is wiped by every restart, so sign-ups would be accepted and then lost.
      throw new Error('DATABASE_URL is not set. Accounts need a Postgres database: create one and put its connection string into '
        + 'the environment variable DATABASE_URL (Northflank: link the PostgreSQL addon to this service and give the connection URI the alias DATABASE_URL; '
        + 'Neon or Render: copy the connection string). To run without accounts that last, set ALLOW_FILE_STORE=1.');
    }
    if (config.production) log.warn('ALLOW_FILE_STORE=1: accounts are kept in a local file and WILL BE LOST on every restart, sleep or deploy');
    store = new FileStore(config, log);
  }
  await store.init();
  return store;
}
