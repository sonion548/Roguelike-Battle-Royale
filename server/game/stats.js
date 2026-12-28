// Player stats: base values from the character and level, plus additive bonuses from items, boosts and mastery.
// Stat keys usable in items.js, boosts.js and mastery `stats` (all additive, 0.1 = +10%):
//   hp, damage, speed, crit, critDmg, haste (primary attack speed), cdr (cooldowns, capped at 60%), armor (capped
//   at 70%), lifesteal, regen (fraction of max health per second), jumps, jump (height), gold, xp,
//   charge0..charge3 (extra charges), barrierGain, healGain
import { CHARACTERS, ITEMS, BOOST_BY_ID } from '../../shared/data/index.js';
import { buildHooks } from './items.js';

export const STAT_KEYS = ['hp', 'damage', 'speed', 'crit', 'critDmg', 'haste', 'cdr', 'armor', 'lifesteal', 'regen', 'jumps', 'jump', 'gold', 'xp', 'charge0', 'charge1', 'charge2', 'charge3', 'barrierGain', 'healGain'];
export const HP_PER_LEVEL = 0.09;
export const DMG_PER_LEVEL = 0.07;

const sum = {};
function add(stats, n) {
  for (const k in stats) sum[k] += stats[k] * n;
}

// Call after any change to level, items, boosts or mastery. Keeps the health fraction.
export function recompute(p) {
  const ch = CHARACTERS[p.charId];
  for (const k of STAT_KEYS) sum[k] = 0;
  for (const [id, n] of p.items) if (ITEMS[id].stats) add(ITEMS[id].stats, n);
  for (const [id, n] of p.boosts) add(BOOST_BY_ID[id].stats, n);
  if (p.mastery && ch.mastery && ch.mastery.stats) add(ch.mastery.stats, 1);
  const l = p.level - 1;
  const s = p.stats;
  s.speed = ch.speed * (1 + sum.speed);
  s.crit = 0.05 + sum.crit;
  s.critDmg = 2 + sum.critDmg;
  s.haste = 1 + sum.haste;
  s.cdr = Math.min(0.6, sum.cdr);
  s.lifesteal = sum.lifesteal;
  s.regen = 0.002 + sum.regen;
  s.jumps = Math.round(sum.jumps);
  s.jump = 1 + sum.jump;
  s.gold = 1 + sum.gold;
  s.xp = 1 + sum.xp;
  s.barrierGain = 1 + sum.barrierGain;
  s.healGain = 1 + sum.healGain;
  for (let i = 0; i < 4; i++) s.charge[i] = Math.round(sum[`charge${i}`]);
  p.dmg = ch.damage * (1 + DMG_PER_LEVEL * l) * (1 + sum.damage) * (p.modeDamage ?? 1);
  p.armor = Math.min(0.7, sum.armor);
  const max = Math.round(ch.hp * (1 + HP_PER_LEVEL * l) * (1 + sum.hp) * p.modeHealth);
  const frac = p.maxHp > 0 ? p.hp / p.maxHp : 1;
  p.maxHp = max;
  if (p.life === 0) p.hp = Math.min(max, Math.max(1, frac * max));
  buildHooks(p);
}
