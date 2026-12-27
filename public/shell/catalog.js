// Turns shared/data into the fixed-field shape Unity's JsonUtility can read. The game data itself
// stays in shared/data; nothing here knows a character, ability or item by name.
import * as K from '../../shared/constants.js';

const str = (v) => (v === undefined || v === null ? '' : String(v));
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const values = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);

function upgrades(ability) {
  const out = [];
  for (const [tier, options] of Object.entries(ability.upgrades || {})) {
    values(options).forEach((u, option) => {
      out.push({ id: str(u.id), name: str(u.name), desc: str(u.desc), tier: Number(tier), option });
    });
  }
  return out;
}

function ability(a, slot, index) {
  return {
    id: str(a.id), name: str(a.name), desc: str(a.desc), slot, cd: num(a.cd), kind: str(a.kind), charges: num(a.charges, 1),
    unlock: str(a.unlock), isDefault: index === 0 || !a.unlock, upgrades: upgrades(a),
  };
}

function character(c) {
  return {
    id: str(c.id), name: str(c.name), title: str(c.title), desc: str(c.desc),
    hp: num(c.hp), speed: num(c.speed), damage: num(c.damage),
    abilities: (c.abilities || []).flatMap((slot, s) => values(slot).map((a, i) => ability(a, s, i))),
    cards: Object.entries(c.cards || {}).map(([id, q]) => ({ id, name: str(q.name), suit: str(q.suit), rank: str(q.rank), tier: num(q.tier, 1), desc: str(q.desc) })),
    masteryName: str(c.mastery?.name), masteryDesc: str(c.mastery?.desc),
  };
}

// First export that exists under one of the given names; id lists are required, prose lists are not.
function pick(data, ...names) {
  for (const n of names) if (data[n] !== undefined) return data[n];
  return [];
}

export function buildCatalog(data) {
  const ids = (name) => values(data[name]).map(str);
  return {
    tickRate: K.TICK_RATE,
    masteryWins: K.MASTERY_WINS,
    maxLevel: K.MAX_LEVEL,
    waterLevel: K.WATER_LEVEL,
    eyeHeight: K.EYE_HEIGHT,
    muzzleHeight: K.MUZZLE_HEIGHT,
    slotNames: K.SLOT_NAMES,
    slotKeys: K.SLOT_KEYS,
    tierNumerals: K.TIER_NUMERALS,
    tierLabels: K.TIER_LABELS,
    tierColors: K.TIER_COLORS.map((c) => c || '#ffffff'),
    rarities: K.RARITIES.map((id) => ({ id, name: K.RARITY_LABELS[id], color: K.RARITY_COLORS[id] })),
    modes: Object.values(K.MODES).map((m) => ({
      id: m.id, name: m.name, blurb: m.blurb, teamSize: m.teamSize, players: m.players, map: m.map, br: m.br, duel: !!m.duel, cup: !!m.cup,
      roundsToWin: m.roundsToWin || 0,
    })),
    chests: K.CHEST_TYPES.map((c) => ({ id: c.id, name: c.name, cost: c.cost, open: num(c.open) })),
    boosts: values(data.BOOSTS).map((b) => ({ id: str(b.id), name: str(b.name) })),
    charIds: [...ids('CHAR_IDS'), ...ids('COMING_IDS')], // the same order as in server/game/players.js
    monsterIds: ids('MONSTER_IDS'),
    beastIds: ids('BEAST_IDS'),
    projectileIds: ids('PROJECTILE_IDS'),
    cardIds: ids('CARD_IDS'),
    zoneIds: ids('ZONE_IDS'),
    deployIds: ids('DEPLOY_IDS'),
    characters: values(pick(data, 'CHARACTERS', 'characters')).filter((c) => !ids('COMING_IDS').includes(c.id)).map(character),
    items: values(pick(data, 'ITEMS', 'items')).map((i) => ({
      id: str(i.id), name: str(i.name), desc: str(i.desc), rarity: str(i.rarity), icon: str(i.icon),
    })),
    monsters: values(pick(data, 'MONSTERS', 'monsters')).map((m) => ({ id: str(m.id), name: str(m.name), boss: !!m.boss, height: num(m.height, 1.5) })),
    beasts: values(pick(data, 'BEASTS', 'beasts')).map((b) => ({ id: str(b.id), name: str(b.name), boss: false, height: num(b.height, 1), role: str(b.role) })),
    achievements: values(pick(data, 'ACHIEVEMENTS', 'achievements')).filter((a) => !ids('COMING_IDS').includes(a.char)).map((a) => ({
      id: str(a.id), name: str(a.name), desc: str(a.desc), charId: str(a.char), unlocks: str(a.unlocks),
      goal: num(a.test?.min, 1), lifetime: a.test?.scope === 'char',
    })),
  };
}
