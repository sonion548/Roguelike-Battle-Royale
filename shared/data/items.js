// Items: what the player reads, plus the passive stats. Behaviour hooks live in server/game/items.js
// under the same id. `stats` are per stack and additive; keys are listed in server/game/stats.js.
// `br: true` marks economy items that make no sense in a duel, so they are never offered there.
const list = [
  // ---- common
  { id: 'notched_whetstone', rarity: 'common', name: 'Notched Whetstone', desc: '+8% critical chance. Critical hits speed you up by 12% for 2s.', stats: { crit: 0.08 } },
  { id: 'ember_vial', rarity: 'common', name: 'Ember Vial', desc: '12% chance on hit to ignite for 3s (+12% per stack).' },
  { id: 'trail_boots', rarity: 'common', name: 'Trail Boots', desc: '+7% movement speed, and as much again while out of combat.', stats: { speed: 0.07 } },
  { id: 'field_ration', rarity: 'common', name: 'Field Ration', desc: 'Two seconds after being hurt, heal 5% of maximum health. 4s cooldown.' },
  { id: 'gold_tooth', rarity: 'common', name: 'Gold Tooth', desc: '+20% gold. Kills restore 2% health.', stats: { gold: 0.2 }, br: true },
  { id: 'iron_scale', rarity: 'common', name: 'Iron Scale', desc: 'Every hit you take is reduced by 2 (never below 1).' },
  { id: 'quick_band', rarity: 'common', name: 'Quick Band', desc: 'Primary attacks come back 10% faster, and another 15% for 3s after any other ability.', stats: { haste: 0.1 } },
  { id: 'rime_bead', rarity: 'common', name: 'Rime Bead', desc: '15% chance on hit to chill for 2s (+15% per stack).' },
  { id: 'cracked_lens', rarity: 'common', name: 'Cracked Lens', desc: 'Deal 25% more damage to targets above 90% health.' },
  { id: 'thistle_charm', rarity: 'common', name: 'Thistle Charm', desc: 'Attackers within 12m take 35% of your base damage when they hurt you.' },
  { id: 'scholars_quill', rarity: 'common', name: "Scholar's Quill", desc: '+15% experience. Levelling up heals 25% of maximum health.', stats: { xp: 0.15 }, br: true },
  { id: 'lucky_lockpick', rarity: 'common', name: 'Lucky Lockpick', desc: 'Opening a chest refunds 20% of its cost and grants 25% damage and speed for 8s.', br: true },
  { id: 'stone_heart', rarity: 'common', name: 'Stone Heart', desc: '+9% maximum health. After 6s without fighting, recover 2% of it each second.', stats: { hp: 0.09 } },
  // ---- rare
  { id: 'storm_conduit', rarity: 'rare', name: 'Storm Conduit', desc: '18% chance on hit to arc lightning through 3 enemies for 60% damage (+1 enemy per stack).' },
  { id: 'leech_fang', rarity: 'rare', name: 'Leech Fang', desc: 'Heal for 5% of the damage you deal.', stats: { lifesteal: 0.05 } },
  { id: 'coil_spring', rarity: 'rare', name: 'Coil Spring', desc: '+1 air jump and 8% higher jumps.', stats: { jumps: 1, jump: 0.08 } },
  { id: 'funeral_powder', rarity: 'rare', name: 'Funeral Powder', desc: 'Enemies you kill explode for 180% damage in a 5m radius.' },
  { id: 'second_wind', rarity: 'rare', name: 'Second Wind', desc: 'Dropping below 35% health restores 30% over 3s. 40s cooldown, shorter with stacks.' },
  { id: 'glass_compass', rarity: 'rare', name: 'Glass Compass', desc: 'Using your utility makes your next 2 primary attacks deal 45% more damage.' },
  { id: 'frost_lantern', rarity: 'rare', name: 'Frost Lantern', desc: 'Enemies within 8m are chilled and take 30% damage per second.' },
  { id: 'spare_coil', rarity: 'rare', name: 'Spare Coil', desc: '+1 charge of your secondary ability.', stats: { charge1: 1 } },
  { id: 'hunters_tally', rarity: 'rare', name: "Hunter's Tally", desc: 'Every 5th hit exposes the target, raising the damage it takes by 20% for 4s.' },
  { id: 'red_ledger', rarity: 'rare', name: 'Red Ledger', desc: '+5% critical chance. Critical hits cause bleeding for 3s.', stats: { crit: 0.05 } },
  { id: 'bulwark_plate', rarity: 'rare', name: 'Bulwark Plate', desc: 'After 5s without taking damage, gain a barrier worth 14% of maximum health.' },
  // ---- epic
  { id: 'mirror_mask', rarity: 'epic', name: 'Mirror Mask', desc: 'Every 9s, the next hit against you is negated and reflected for 100% damage.' },
  { id: 'echo_bell', rarity: 'epic', name: 'Echo Bell', desc: 'Your special ability is cast a second time at 45% power (+20% per stack).' },
  { id: 'seeker_hive', rarity: 'epic', name: 'Seeker Hive', desc: '14% chance on hit to launch a homing seeker for 160% damage.' },
  { id: 'gravity_pearl', rarity: 'epic', name: 'Gravity Pearl', desc: 'Kills open a well that drags nearby enemies in for 2.5s and exposes them.' },
  { id: 'overclock_core', rarity: 'epic', name: 'Overclock Core', desc: 'Kills take 2s off every cooldown and grant 30% attack speed for 4s.' },
  { id: 'gilded_idol', rarity: 'epic', name: 'Gilded Idol', desc: '+1% damage for every 8 gold you carry, up to 30%.', br: true },
  { id: 'static_mantle', rarity: 'epic', name: 'Static Mantle', desc: 'Moving stores charge. Every 25m, lightning strikes the nearest enemy within 14m for 180% damage.' },
  // ---- legendary
  { id: 'undying_ember', rarity: 'legendary', name: 'Undying Ember', desc: 'A killing blow instead leaves you at 50% health in a burst of flame. Consumed on use.' },
  { id: 'twin_moon', rarity: 'legendary', name: 'Twin Moon', desc: 'Every primary attack is followed by a ghostly copy at 55% power (+25% per stack).' },
  { id: 'titan_engine', rarity: 'legendary', name: 'Titan Engine', desc: '+35% maximum health. Being hurt releases a 220% damage shockwave, once every 3s.', stats: { hp: 0.35 } },
  { id: 'void_crown', rarity: 'legendary', name: 'Void Crown', desc: 'Your hits instantly finish enemies below 13% health.' },
  { id: 'broken_hourglass', rarity: 'legendary', name: 'Broken Hourglass', desc: '-25% cooldowns. Using your special slows everything within 14m by 50% for 4s.', stats: { cdr: 0.25 } },
  { id: 'oathbreaker_seal', rarity: 'legendary', name: 'Oathbreaker Seal', desc: 'Up to +60% damage and +12% healing from damage as your health falls.' },
];

export const ITEMS = {};
for (const it of list) ITEMS[it.id] = it;
export const ITEM_IDS = list.map((i) => i.id);
export const ITEMS_BY_RARITY = { common: [], rare: [], epic: [], legendary: [] };
for (const it of list) ITEMS_BY_RARITY[it.rarity].push(it.id);
