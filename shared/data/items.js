// Items: what the player reads, plus the passive stats. Behaviour hooks live in server/game/items.js
// under the same id. `stats` are per stack and additive; keys are listed in server/game/stats.js.
// `br: true` marks economy items that make no sense in a duel, so they are never offered there.
const list = [
  // ---- common
  { id: 'notched_whetstone', rarity: 'common', name: 'Notched Whetstone', desc: '+8% critical chance. A critical hit speeds you up by 12% for 2s; use your utility in that time and it is ready 25% sooner.', stats: { crit: 0.08 } },
  { id: 'ember_vial', rarity: 'common', name: 'Ember Vial', desc: '10% chance on hit (+10% per stack) to ignite for 105% damage over 3s. If the target is already burning, the fire flares up for another 40% at once.' },
  { id: 'trail_boots', rarity: 'common', name: 'Trail Boots', desc: '+7% movement speed. Another +14% after 4s without fighting, and always while you are outside the circle.', stats: { speed: 0.07 } },
  { id: 'field_ration', rarity: 'common', name: 'Field Ration', desc: 'Two seconds after being hurt, heal 5% of maximum health. 4s cooldown.' },
  { id: 'gold_tooth', rarity: 'common', name: 'Gold Tooth', desc: '+20% gold. Kills restore 2% health.', stats: { gold: 0.2 }, br: true },
  { id: 'iron_scale', rarity: 'common', name: 'Iron Scale', desc: 'Every 6th direct hit against you clanks off for half damage (every 5th with 2 stacks, every 4th with 3). Damage over time and the storm do not count.' },
  { id: 'quick_band', rarity: 'common', name: 'Quick Band', desc: 'Primary attacks come back 5% faster, and another 7% for 3s after any other ability.', stats: { haste: 0.05 } },
  { id: 'rime_bead', rarity: 'common', name: 'Rime Bead', desc: '20% chance on hit (+20% per stack) to slow by 30% for 2s. Every third time on the same enemy also roots it for 0.5s.' },
  { id: 'cracked_lens', rarity: 'common', name: 'Cracked Lens', desc: 'Deal 25% more damage to targets above 90% health.' },
  { id: 'thistle_charm', rarity: 'common', name: 'Thistle Charm', desc: 'An enemy within 12m that hits you is struck by a thorn for 50% damage, at most once every 2.5s per attacker. Turrets and damage over time do not trigger it.' },
  { id: 'scholars_quill', rarity: 'common', name: "Scholar's Quill", desc: '+15% experience. Levelling up heals 25% of maximum health.', stats: { xp: 0.15 }, br: true },
  { id: 'lucky_lockpick', rarity: 'common', name: 'Lucky Lockpick', desc: 'Opening a chest refunds 20% of its cost and grants 25% damage and speed for 8s.', br: true },
  { id: 'stone_heart', rarity: 'common', name: 'Stone Heart', desc: '+5% maximum health. After 6s without fighting, the first hit you take is halved.', stats: { hp: 0.05 } },
  // ---- rare
  { id: 'storm_conduit', rarity: 'rare', name: 'Storm Conduit', desc: '18% chance on hit to arc lightning through 3 enemies for 60% damage (+1 enemy per stack).' },
  { id: 'leech_fang', rarity: 'rare', name: 'Leech Fang', desc: 'Heal for 8% of the damage you deal. At full health it becomes a barrier instead, up to 10% of maximum health.', stats: { lifesteal: 0.08 } },
  { id: 'coil_spring', rarity: 'rare', name: 'Coil Spring', desc: '+1 air jump and 8% higher jumps.', stats: { jumps: 1, jump: 0.08 } },
  { id: 'funeral_powder', rarity: 'rare', name: 'Funeral Powder', desc: 'Enemies you kill explode for 180% damage in a 5m radius. An enemy player you bring below half health bursts for 100%, once every 10s per player.' },
  { id: 'second_wind', rarity: 'rare', name: 'Second Wind', desc: 'Dropping below 35% health restores 30% over 3s. 40s cooldown, shorter with stacks.' },
  { id: 'glass_compass', rarity: 'rare', name: 'Glass Compass', desc: 'Using your utility makes your next 2 primary attacks deal 45% more damage.' },
  { id: 'frost_lantern', rarity: 'rare', name: 'Frost Lantern', desc: 'Enemies within 8m that you could see are slowed by 25% and take 30% damage per second. It never touches hidden enemies, and goes dark while you are hidden.' },
  { id: 'spare_coil', rarity: 'rare', name: 'Spare Coil', desc: '+1 charge of your secondary ability. A second use within 2.5s of the first deals 60% damage, also over time.', stats: { charge1: 1 } },
  { id: 'hunters_tally', rarity: 'rare', name: "Hunter's Tally", desc: 'Every 5th hit exposes the target, raising the damage it takes by 20% for 4s.' },
  { id: 'red_ledger', rarity: 'rare', name: 'Red Ledger', desc: '+5% critical chance. Critical hits cause bleeding for 75% damage over 3s, stacking up to 8 times. Bleeding enemies leave a trail that shows for 3s, even when they are hidden.', stats: { crit: 0.05 } },
  { id: 'bulwark_plate', rarity: 'rare', name: 'Bulwark Plate', desc: 'After 5s without taking damage, gain a barrier worth 14% of maximum health.' },
  // ---- epic
  { id: 'mirror_mask', rarity: 'epic', name: 'Mirror Mask', desc: 'Every 13s (sooner with stacks), the next hit against you is negated and answered for 100% damage. Hits under 4% of your maximum health and damage over time do not use it up.' },
  { id: 'echo_bell', rarity: 'epic', name: 'Echo Bell', desc: 'Your special ability happens a second time at 55% power (+20% per stack), next to the first: a leap lands twice, a turret or spring gets a twin, and stealth returns for 55% of its time once it ends.' },
  { id: 'seeker_hive', rarity: 'epic', name: 'Seeker Hive', desc: '14% chance on hit to launch a homing seeker for 160% damage.' },
  { id: 'gravity_pearl', rarity: 'epic', name: 'Gravity Pearl', desc: 'Killing an enemy, or bringing a player below half health, opens a 7m well for 2.5s. It drags enemies in for 40% damage per second and makes them take 20% more. 1.5s cooldown.' },
  { id: 'overclock_core', rarity: 'epic', name: 'Overclock Core', desc: 'Killing an enemy, or bringing a player below half health, takes 2s off every cooldown and grants 30% attack speed for 4s.' },
  { id: 'gilded_idol', rarity: 'epic', name: 'Gilded Idol', desc: '+1% damage for every 8 gold you carry, up to 30%.', br: true },
  { id: 'static_mantle', rarity: 'epic', name: 'Static Mantle', desc: 'Moving stores charge. Every 25m, lightning strikes the nearest enemy within 14m for 180% damage.' },
  // ---- legendary
  { id: 'undying_ember', rarity: 'legendary', name: 'Undying Ember', desc: 'A killing blow instead leaves you at 50% health in a burst of flame. Consumed on use.' },
  { id: 'twin_moon', rarity: 'legendary', name: 'Twin Moon', desc: 'Every primary attack is followed by a ghostly copy at 55% power (+25% per stack).' },
  { id: 'titan_engine', rarity: 'legendary', name: 'Titan Engine', desc: '+35% maximum health. Being hurt releases a 220% damage shockwave, once every 3s.', stats: { hp: 0.35 } },
  { id: 'void_crown', rarity: 'legendary', name: 'Void Crown', desc: 'Your hits instantly finish enemies below 20% health (+4% per stack, not the Warlord) and heal you for 10% of maximum health when they do.' },
  { id: 'broken_hourglass', rarity: 'legendary', name: 'Broken Hourglass', desc: '-35% cooldowns, except for your primary. Using your special stops enemy shots within 14m in the air for 1s, slows enemies there by 50% for 4s and takes 40% off your secondary and utility cooldowns.', stats: { cdr: 0.35 } },
  { id: 'oathbreaker_seal', rarity: 'legendary', name: 'Oathbreaker Seal', desc: 'Up to +60% damage and +12% healing from damage as your health falls.' },
];

export const ITEMS = {};
for (const it of list) ITEMS[it.id] = it;
export const ITEM_IDS = list.map((i) => i.id);
export const ITEMS_BY_RARITY = { common: [], rare: [], epic: [], legendary: [] };
for (const it of list) ITEMS_BY_RARITY[it.rarity].push(it.id);
