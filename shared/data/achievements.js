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
//   test: { scope: 'match' | 'char', stat, min, won?, mode? }
//     scope 'match'  value reached inside one match played as `char`
//     scope 'char'   value accumulated over all matches played as `char`
//     stat           a MATCH_STATS key, or 'kills' | 'damage' | 'level' | 'wins' | 'matches' | 'topPercent'
//                    ('topPercent': placed in the best `min` percent of the lobby, battle royale only)
//     won            the match must also have been won
import { MASTERY_WINS, MODES } from '../constants.js';

export const MATCH_STATS = [
  'monsterKills', 'bossKills', 'golemKills', 'monsterDamage', 'chests', 'goldEarned', 'goldSpent',
  'damageTaken', 'healing', 'healingAllies', 'barrier', 'assists', 'downs', 'revives', 'crits', 'dotDamage',
  'killsPrimary', 'killsSecondary', 'killsUtility', 'killsSpecial', 'killsItems', 'killsDeploy',
  'longestKill', 'closeKills', 'lowHealthKills', 'stealthKills', 'airKills', 'bestStreak', 'stuns', 'slows',
  'multiHit', 'distance', 'stormSeconds', 'items', 'legendaries', 'upgrades', 'roundsWon',
];

// Ids are `<char>_ach<slot>`; the alternate ability for that slot sets `unlock` to it. `unlocks` (the ability
// id) is filled in by index.js from the character files.
const A = (char, slot, name, desc, test) => ({ id: `${char}_ach${slot}`, name, desc, char, slot, unlocks: '', test });

export const ACHIEVEMENTS = [
  A('warden', 0, 'Crowd Control', 'As Warden, hit 4 or more enemies with a single attack.', { scope: 'match', stat: 'multiHit', min: 4 }),
  A('warden', 1, 'Up Close', 'As Warden, defeat 10 players from within 6 metres.', { scope: 'char', stat: 'closeKills', min: 10 }),
  A('warden', 2, 'Immovable', 'As Warden, gain 400 barrier in one match.', { scope: 'match', stat: 'barrier', min: 400 }),
  A('warden', 3, 'Usurper', 'As Warden, defeat 3 Warlords.', { scope: 'char', stat: 'bossKills', min: 3 }),

  A('kestrel', 0, 'Long Goodbye', 'As Kestrel, defeat a player from 45 metres or more.', { scope: 'match', stat: 'longestKill', min: 45 }),
  A('kestrel', 1, 'Game Hunter', 'As Kestrel, defeat 80 monsters.', { scope: 'char', stat: 'monsterKills', min: 80 }),
  A('kestrel', 2, 'Never Land', 'As Kestrel, defeat 5 players while airborne.', { scope: 'char', stat: 'airKills', min: 5 }),
  A('kestrel', 3, 'Far Wanderer', 'As Kestrel, travel 2500 metres in one match.', { scope: 'match', stat: 'distance', min: 2500 }),

  A('cinder', 0, 'Slow Roast', 'As Cinder, deal 1500 damage over time.', { scope: 'char', stat: 'dotDamage', min: 1500 }),
  A('cinder', 1, 'Chain Reaction', 'As Cinder, defeat 2 players within 10 seconds of each other.', { scope: 'match', stat: 'bestStreak', min: 2 }),
  A('cinder', 2, 'Playing With Fire', 'As Cinder, defeat 3 players while below 30% health.', { scope: 'char', stat: 'lowHealthKills', min: 3 }),
  A('cinder', 3, 'Clear the Camps', 'As Cinder, defeat 30 monsters in one match.', { scope: 'match', stat: 'monsterKills', min: 30 }),

  A('rivet', 0, 'Field Engineer', 'As Rivet, defeat 40 enemies with your deployables.', { scope: 'char', stat: 'killsDeploy', min: 40 }),
  A('rivet', 1, 'Safecracker', 'As Rivet, open 8 chests in one match.', { scope: 'match', stat: 'chests', min: 8 }),
  A('rivet', 2, 'Big Spender', 'As Rivet, spend 2500 gold.', { scope: 'char', stat: 'goldSpent', min: 2500 }),
  A('rivet', 3, 'Demolition', 'As Rivet, defeat 5 Golems.', { scope: 'char', stat: 'golemKills', min: 5 }),

  A('nyx', 0, 'Precision Work', 'As Nyx, land 200 critical hits.', { scope: 'char', stat: 'crits', min: 200 }),
  A('nyx', 1, 'Unseen', 'As Nyx, defeat 5 players within 3 seconds of leaving stealth.', { scope: 'char', stat: 'stealthKills', min: 5 }),
  A('nyx', 2, 'Knife Edge', 'As Nyx, finish in the top 20% of a battle royale.', { scope: 'match', stat: 'topPercent', min: 20 }),
  A('nyx', 3, 'Reaper', 'As Nyx, defeat 5 players in one match.', { scope: 'match', stat: 'kills', min: 5 }),

  A('maren', 0, 'Undertow', 'As Maren, slow or chill enemies 100 times.', { scope: 'char', stat: 'slows', min: 100 }),
  A('maren', 1, 'Wellspring', 'As Maren, restore 1500 health.', { scope: 'char', stat: 'healing', min: 1500 }),
  A('maren', 2, 'Collector', 'As Maren, hold 8 items at the end of a match.', { scope: 'match', stat: 'items', min: 8 }),
  A('maren', 3, 'High Tide', 'As Maren, win a match.', { scope: 'char', stat: 'wins', min: 1 }),
];

export const ACHIEVEMENT_BY_ID = {};
for (const a of ACHIEVEMENTS) ACHIEVEMENT_BY_ID[a.id] = a;

const num = (v) => (Number.isFinite(v) ? v : 0);
const newTotals = () => ({ matches: 0, wins: 0, kills: 0, damage: 0, stats: {} });

export function newLifetime() {
  return { ...newTotals(), seconds: 0, best: { place: 0, kills: 0, level: 0 }, chars: {} };
}

// Stats where a career total makes no sense keep their best value instead of a sum.
const MAX_STATS = new Set(['longestKill', 'bestStreak', 'multiHit', 'items', 'legendaries', 'upgrades']);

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

export function achievementProgress(a, result, lifetime) {
  const t = a.test;
  let value = 0;
  if (t.scope === 'match') {
    if (!result || result.charId !== a.char) return { value: 0, min: t.min, done: false };
    if (t.mode && result.mode !== t.mode) return { value: 0, min: t.min, done: false };
    if (t.won && !result.won) return { value: 0, min: t.min, done: false };
    if (t.stat === 'topPercent') {
      const br = MODES[result.mode] && MODES[result.mode].br;
      const pct = br && result.total > 0 ? (result.place / result.total) * 100 : 101;
      return { value: pct, min: t.min, done: pct <= t.min };
    }
    value = t.stat === 'kills' || t.stat === 'damage' || t.stat === 'level' ? num(result[t.stat]) : num(result.stats && result.stats[t.stat]);
  } else {
    const c = lifetime && lifetime.chars && lifetime.chars[a.char];
    if (c) value = t.stat in c && t.stat !== 'stats' ? num(c[t.stat]) : num(c.stats && c.stats[t.stat]);
  }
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

export function masteryWins(lifetime, charId) {
  const c = lifetime && lifetime.chars && lifetime.chars[charId];
  return c ? num(c.wins) : 0;
}
export function hasMastery(lifetime, charId) {
  return masteryWins(lifetime, charId) >= MASTERY_WINS;
}
