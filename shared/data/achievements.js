// Achievements that unlock the alternate abilities, plus the pure functions the account layer needs.
//
// Result (from Match's onPlayerDone): {place,total,won,kills,damage,level,seconds,charId,mode,stats:{}}
// `stats` only holds numbers; the full key list is MATCH_STATS.
//
// Lifetime (store it as JSON per account; start from newLifetime()):
//   { matches, wins, kills, damage, seconds, best:{place, kills, level}, stats:{<MATCH_STATS>: total},
//     chars: { <charId>: { matches, wins, kills, damage, stats:{<MATCH_STATS>: total} } } }
//
// Achievement: { id, name, desc, char, unlocks: abilityId, test }
//   test: { scope: 'match' | 'char', stat, min, also?, br?, top?, won? }
//     scope 'match'  value reached inside one match played as `char`; 1v1 duels count unless `br` is set
//     scope 'char'   value accumulated over all matches played as `char`, duels included
//     also           [{stat, min}]: further things the SAME match must have reached (scope 'match' only)
//     br             battle royale matches only
//     stat           a MATCH_STATS key, or 'kills' | 'damage' | 'level' | 'wins' | 'matches'
//     top            the match only counts when they placed in the best `top` percent of the lobby
//     won            the match must also have been won
//
// Mastery is separate: MASTERY_WINS battle royale wins as a character (any team size). 1v1 wins never count. The rule
// is countsForMastery(); the count itself is stored once, by the account layer, as `chars[charId].masteryWins`.
import { MASTERY_WINS, MODES } from '../constants.js';

// What each number means, where the name does not say it:
//   bossKills, golemKills   shared: everyone who dealt 15% of its health gets one      farMonsterKills  from 25 m or more
//   golemBlasts             a Golem that took 15% of its health from your secondary and utility
//   campsCleared            you defeated the last monster of a camp      campsBurned   ...while it was burning
//   closeTaken              damage from direct hits by enemies within 8 m (no storm, no damage over time)
//   multiHit                most enemies in one hit of an ability (items do not count); multiSpecial: of the special
//   burning                 most enemies on fire by your hand at the same moment
//   dashHits                utility uses followed by a hit of yours within 2 s      backHits   hits on players from behind
//   bestDeploy              most enemies defeated by a single deployable
//   utilitySlows            most enemies slowed by one use of your utility
//   springHealing           health restored to anyone by your utility and special
//   springWins              matches won while your Tidespring stood
//   fullDecks               magazines of which every card hit     deckSize   most cards in the deck (both Blackjack)
//   doublesHit              enemies struck by doubles of his dice        jackpots   three of a kind or better
//   farBeastKills           players defeated by a beast that stood 15 m or more from its Beastcaller
//   sheltered               damage his guards took for somebody      ridden   metres people were carried by his mounts
//   herd                    most beasts in one stampede
//   bigChests, legendChests Large or better, Legendary only      rarities   different item rarities held at the end
export const MATCH_STATS = [
  'monsterKills', 'bossKills', 'golemKills', 'monsterDamage', 'chests', 'goldEarned', 'goldSpent',
  'damageTaken', 'healing', 'healingAllies', 'barrier', 'assists', 'downs', 'revives', 'crits', 'dotDamage',
  'killsPrimary', 'killsSecondary', 'killsUtility', 'killsSpecial', 'killsItems', 'killsDeploy',
  'longestKill', 'closeKills', 'lowHealthKills', 'stealthKills', 'airKills', 'bestStreak', 'stuns', 'slows',
  'multiHit', 'distance', 'stormSeconds', 'items', 'legendaries', 'upgrades', 'roundsWon',
  'farMonsterKills', 'golemBlasts', 'campsCleared', 'campsBurned', 'closeTaken', 'multiSpecial', 'burning', 'dashHits',
  'backHits', 'bestDeploy', 'utilitySlows', 'springHealing', 'springWins', 'bigChests', 'legendChests', 'rarities',
  'fullDecks', 'doublesHit', 'deckSize', 'jackpots', 'farBeastKills', 'sheltered', 'ridden', 'herd',
];

// Ids are `<char>_ach<slot>`; the alternate ability for that slot sets `unlock` to it. `unlocks` (the ability
// id) is filled in by index.js from the character files.
const A = (char, slot, name, desc, test) => ({ id: `${char}_ach${slot}`, name, desc, char, slot, unlocks: '', test });

export const ACHIEVEMENTS = [
  A('warden', 0, 'Crowd Control', 'As Warden, catch 4 enemies in the landing of one Titanfall.', { scope: 'match', stat: 'multiSpecial', min: 4 }),
  A('warden', 1, 'Up Close', 'As Warden, defeat 10 players from within 6 metres.', { scope: 'char', stat: 'closeKills', min: 10 }),
  A('warden', 2, 'Immovable', 'As Warden, take 700 damage in one match from enemies who hit you from within 8 metres.', { scope: 'match', stat: 'closeTaken', min: 700 }),
  A('warden', 3, 'Usurper', 'As Warden, bring down 3 Warlords. Dealing 15% of its health is enough; the last hit does not matter.', { scope: 'char', stat: 'bossKills', min: 3 }),

  A('kestrel', 0, 'Long Goodbye', 'As Kestrel, defeat a player from 45 metres or more.', { scope: 'match', stat: 'longestKill', min: 45 }),
  A('kestrel', 1, 'Game Hunter', 'As Kestrel, defeat 20 monsters from 25 metres or more.', { scope: 'char', stat: 'farMonsterKills', min: 20 }),
  A('kestrel', 2, 'Never Land', 'As Kestrel, defeat 3 players while your feet are off the ground: jumping, falling and dashing off a ledge all count.', { scope: 'char', stat: 'airKills', min: 3 }),
  A('kestrel', 3, 'Hit and Run', 'As Kestrel, hit an enemy within 2 seconds of dashing. Do it for 40 dashes.', { scope: 'char', stat: 'dashHits', min: 40 }),

  A('cinder', 0, 'Slow Roast', 'As Cinder, have 5 enemies on fire at the same time.', { scope: 'match', stat: 'burning', min: 5 }),
  A('cinder', 1, 'Chain Reaction', 'As Cinder, defeat 2 players within 10 seconds of each other.', { scope: 'match', stat: 'bestStreak', min: 2 }),
  A('cinder', 2, 'Playing With Fire', 'As Cinder, defeat 3 players while below 30% health.', { scope: 'char', stat: 'lowHealthKills', min: 3 }),
  A('cinder', 3, 'Scorched Earth', 'As Cinder, clear 3 camps in one match, with the last monster of each on fire when it falls.', { scope: 'match', stat: 'campsBurned', min: 3 }),

  A('rivet', 0, 'Field Engineer', 'As Rivet, let a single Nail Turret defeat 3 enemies before it runs out.', { scope: 'match', stat: 'bestDeploy', min: 3 }),
  A('rivet', 1, 'Safecracker', 'As Rivet, open 6 chests in one match, at least one of them a Large Chest or better.', { scope: 'match', stat: 'chests', min: 6, also: [{ stat: 'bigChests', min: 1 }] }),
  A('rivet', 2, 'Big Spender', 'As Rivet, open a Legendary Chest. They stand in the shrines, next to the Warlord.', { scope: 'char', stat: 'legendChests', min: 1 }),
  A('rivet', 3, 'Demolition', 'As Rivet, bring down 3 Golems after blasting away 15% of their health with your grenades and booster landings.', { scope: 'char', stat: 'golemBlasts', min: 3 }),

  A('nyx', 0, 'Precision Work', 'As Nyx, hit players from behind 30 times.', { scope: 'char', stat: 'backHits', min: 30 }),
  A('nyx', 1, 'Unseen', 'As Nyx, defeat 4 players from stealth or within 3 seconds of leaving it.', { scope: 'char', stat: 'stealthKills', min: 4 }),
  A('nyx', 2, 'Knife Edge', 'As Nyx, finish in the top 25% of a battle royale with at least 3 eliminations.', { scope: 'match', stat: 'kills', min: 3, br: true, top: 25 }),
  A('nyx', 3, 'Reaper', 'As Nyx, defeat 4 players in one battle royale.', { scope: 'match', stat: 'kills', min: 4, br: true }),

  A('maren', 0, 'Undertow', 'As Maren, slow 4 enemies with one Riptide.', { scope: 'match', stat: 'utilitySlows', min: 4 }),
  A('maren', 1, 'Wellspring', 'As Maren, restore 800 health with Riptide and Tidespring. Your own health counts too.', { scope: 'char', stat: 'springHealing', min: 800 }),
  A('maren', 2, 'Collector', 'As Maren, hold 8 items of at least 3 rarities when your match ends, however it ends.', { scope: 'match', stat: 'items', min: 8, also: [{ stat: 'rarities', min: 3 }] }),
  A('maren', 3, 'High Tide', 'As Maren, win a battle royale or a 1v1 with your Tidespring standing as the last enemy falls.', { scope: 'char', stat: 'springWins', min: 1 }),

  A('blackjack', 0, 'Full Deck', 'As Blackjack, hit an enemy with every single card of one magazine.', { scope: 'match', stat: 'fullDecks', min: 1 }),
  A('blackjack', 1, 'Seeing Double', 'As Blackjack, hit 15 enemies with doubles from your Loaded Dice.', { scope: 'char', stat: 'doublesHit', min: 15 }),
  A('blackjack', 2, 'Card Collector', 'As Blackjack, grow your deck to 16 cards in one match.', { scope: 'match', stat: 'deckSize', min: 16 }),
  A('blackjack', 3, 'Three of a Kind', 'As Blackjack, hit the jackpot of your slot machine twice.', { scope: 'char', stat: 'jackpots', min: 2 }),

  A('beastcaller', 0, 'Long Arm', 'As Beastcaller, defeat 3 players with the bites of beasts that stand 15 metres or more away from you.', { scope: 'char', stat: 'farBeastKills', min: 3 }),
  A('beastcaller', 1, 'Broad Back', 'As Beastcaller, let your guards take 500 damage that was meant for you or a teammate.', { scope: 'char', stat: 'sheltered', min: 500 }),
  A('beastcaller', 2, 'In the Saddle', 'As Beastcaller, travel 150 metres on your mounts in one match. Teammates you send for count too.', { scope: 'match', stat: 'ridden', min: 150 }),
  A('beastcaller', 3, 'The Whole Herd', 'As Beastcaller, start a Stampede with 6 beasts in it. Wild ones count too.', { scope: 'match', stat: 'herd', min: 6 }),
];

export const ACHIEVEMENT_BY_ID = {};
for (const a of ACHIEVEMENTS) ACHIEVEMENT_BY_ID[a.id] = a;

const num = (v) => (Number.isFinite(v) ? v : 0);
const newTotals = () => ({ matches: 0, wins: 0, kills: 0, damage: 0, stats: {} });

export function newLifetime() {
  return { ...newTotals(), seconds: 0, best: { place: 0, kills: 0, level: 0 }, chars: {} };
}

// Stats where a career total makes no sense keep their best value instead of a sum.
const MAX_STATS = new Set(['longestKill', 'bestStreak', 'multiHit', 'items', 'legendaries', 'upgrades', 'multiSpecial', 'burning', 'bestDeploy', 'utilitySlows', 'rarities', 'deckSize', 'herd']);

function addTotals(prev, r) {
  const p = prev || newTotals();
  const stats = { ...(p.stats || {}) };
  for (const k of MATCH_STATS) {
    const v = num(r.stats && r.stats[k]);
    if (!v) continue;
    stats[k] = MAX_STATS.has(k) ? Math.max(num(stats[k]), v) : num(stats[k]) + v;
  }
  return { matches: num(p.matches) + 1, wins: num(p.wins) + (r.won ? 1 : 0), kills: num(p.kills) + num(r.kills), damage: num(p.damage) + num(r.damage), stats };
}

// Returns a NEW lifetime object with this result added; does not modify its arguments.
export function mergeLifetime(lifetime, result) {
  const l = lifetime || newLifetime();
  const best = l.best || { place: 0, kills: 0, level: 0 };
  const br = MODES[result.mode] && MODES[result.mode].br;
  return {
    ...addTotals(l, result),
    seconds: num(l.seconds) + num(result.seconds),
    best: {
      place: br ? (best.place ? Math.min(best.place, result.place) : result.place) : num(best.place),
      kills: Math.max(num(best.kills), num(result.kills)),
      level: Math.max(num(best.level), num(result.level)),
    },
    chars: { ...(l.chars || {}), [result.charId]: addTotals((l.chars || {})[result.charId], result) },
  };
}

const isBr = (result) => !!(MODES[result.mode] && MODES[result.mode].br);
const TOP = ['kills', 'damage', 'level']; // fields of the result itself, everything else is in result.stats
const inMatch = (result, stat) => (TOP.includes(stat) ? num(result[stat]) : num(result.stats && result.stats[stat]));

export function achievementProgress(a, result, lifetime) {
  const t = a.test;
  let value = 0;
  if (t.scope === 'match') {
    const no = { value: 0, min: t.min, done: false };
    if (!result || result.charId !== a.char || (t.won && !result.won) || (t.br && !isBr(result))) return no;
    if (t.top && !(result.total > 0 && (result.place / result.total) * 100 <= t.top)) return no;
    const rest = (t.also || []).every((q) => inMatch(result, q.stat) >= q.min);
    value = inMatch(result, t.stat);
    if (!rest) value = Math.min(value, t.min - 1); // never shown as complete while something else is missing
    return { value, min: t.min, done: rest && value >= t.min };
  }
  const c = lifetime && lifetime.chars && lifetime.chars[a.char];
  if (c) value = t.stat in c && t.stat !== 'stats' ? num(c[t.stat]) : num(c.stats && c.stats[t.stat]);
  return { value, min: t.min, done: value >= t.min };
}

// Pure: ids of achievements completed by this result that are not in `already`.
// `lifetime` must be the value AFTER mergeLifetime(lifetime, result).
export function completedAchievements(result, lifetime, already = []) {
  const have = new Set(already);
  const out = [];
  for (const a of ACHIEVEMENTS) {
    if (!have.has(a.id) && achievementProgress(a, result, lifetime).done) out.push(a.id);
  }
  return out;
}

// ---- mastery ---------------------------------------------------------------------------------
// Whether this result is one of the MASTERY_WINS wins: battle royale of any team size, never a 1v1 duel.
export function countsForMastery(result) {
  return !!result && result.won === true && isBr(result);
}
// Both read the one stored count. `account` is anything with chars[charId].masteryWins, such as a server profile.
export function masteryWins(account, charId) {
  const c = account && account.chars && account.chars[charId];
  return c ? num(c.masteryWins) : 0;
}
export function hasMastery(account, charId) {
  return masteryWins(account, charId) >= MASTERY_WINS;
}
