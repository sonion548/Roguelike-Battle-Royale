// Single entry point for game data. Pure data and pure functions: safe in the browser and on the server.
import { CHAR_IDS, COMING_IDS } from './ids.js';
import { ACHIEVEMENT_BY_ID } from './achievements.js';
import warden from './characters/warden.js';
import kestrel from './characters/kestrel.js';
import cinder from './characters/cinder.js';
import rivet from './characters/rivet.js';
import nyx from './characters/nyx.js';
import maren from './characters/maren.js';
import blackjack from './characters/blackjack.js';
import beastcaller from './characters/beastcaller.js';

export * from './ids.js';
export * from './items.js';
export * from './boosts.js';
export * from './monsters.js';
export * from './beasts.js';
export * from './achievements.js';

export const CHARACTERS = { warden, kestrel, cinder, rivet, nyx, maren, blackjack, beastcaller };

export const ABILITIES = {};
for (const cid of [...CHAR_IDS, ...COMING_IDS]) {
  for (const list of CHARACTERS[cid].abilities) for (const a of list) {
    ABILITIES[a.id] = a;
    if (a.unlock && ACHIEVEMENT_BY_ID[a.unlock]) ACHIEVEMENT_BY_ID[a.unlock].unlocks = a.id;
  }
}

export function defaultLoadout(charId) {
  return CHARACTERS[charId].abilities.map((list) => list[0].id);
}

// Returns a legal loadout for the character: wrong, unknown or still locked abilities fall back to the
// default of that slot. `unlocked` = achievement ids the account owns, or null to allow everything.
export function sanitizeLoadout(charId, loadout, unlocked = null) {
  return CHARACTERS[charId].abilities.map((list, slot) => {
    const a = Array.isArray(loadout) ? list.find((x) => x.id === loadout[slot]) : undefined;
    if (!a || (a.unlock && unlocked && !unlocked.includes(a.unlock))) return list[0].id;
    return a.id;
  });
}
