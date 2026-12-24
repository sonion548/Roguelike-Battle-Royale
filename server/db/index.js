// Storage with one interface and two implementations: Postgres (DATABASE_URL) and a JSON file.
//
//   init()  close()  ping()  prune()
//   createUser({id, name, nameKey|null, isGuest, passHash|null, session})  -> false if the name is taken
//   upgradeGuest(userId, {name, nameKey, passHash, session})               -> 'ok' | 'taken' | 'not_guest'
//   getCredentials(nameKey)                                                -> {id, name, passHash} | null
//   setPassHash(userId, passHash)
//   changePassword(userId, passHash, session)                              ends every other session
//   createSession(userId, session)          session = {tokenHash, expiresAt: Date}
//   getSession(tokenHash)                                                  -> {userId, name, isGuest, expiresAt} | null
//   extendSession(tokenHash, expiresAt)     deleteSession(tokenHash)
//   getProfile(userId)                                                     -> profile | null
//   applyResult(userId, matchId, reducer)                                  -> {duplicate, outcome}
//   leaderboard(by, limit)                                                 -> [{name, wins, matches, kills, xp, bestPlace}]
//   rank(by, userId)                                                       -> position on that board, 0 = not on it
//
// profile = {id, name, isGuest, createdAt, wins, matches, kills, bestPlace (0 = none), xp,
//            lifetime: {} (see mergeLifetime in shared/data/achievements.js), chars: {charId: {wins, matches, kills, bestPlace, xp}}, achievements: [id]}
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
    if (config.production) {
      log.warn('=================================================================');
      log.warn('DATABASE_URL IS NOT SET. Accounts, wins and unlocks are being kept');
      log.warn('in a local file and WILL BE LOST on every restart, sleep or deploy.');
      log.warn('Create a Postgres database and set DATABASE_URL (see README).');
      log.warn('=================================================================');
    }
    store = new FileStore(config, log);
  }
  await store.init();
  return store;
}
