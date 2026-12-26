// Id lists. Snapshots send the INDEX into these arrays (SNAP.DEF), so only ever append to them.

export const CHAR_IDS = ['warden', 'kestrel', 'cinder', 'rivet', 'nyx', 'maren', 'blackjack'];

export const MONSTER_IDS = ['gloop', 'stalker', 'spitter', 'wisp', 'golem', 'warlord'];

// Looks of flying things (`projectile` in ability params).
export const PROJECTILE_IDS = [
  'arrow', 'heavy_arrow', 'firebolt', 'fireball', 'ember', 'meteor', 'hammer', 'shockwave', 'rock',
  'nail', 'rocket', 'grenade', 'dagger', 'shadow_bolt', 'waterbolt', 'bubble', 'wave', 'spit',
  'wisp_flame', 'seeker', 'spark', 'frost_shard',
  // Blackjack. Cards: one look per suit; SNAP.BARRIER = tier of the card (0 starting card, 1-4, 5 = golden edge)
  'card_spade', 'card_heart', 'card_club', 'card_diamond', 'card_crown', 'card_joker', 'dice', 'coin', 'chip', 'crown', 'dove',
];

// Looks of ground areas (`zone`). In snapshots SIZE = radius, ANIM 0 = telegraph / arming, 1 = active,
// HP = seconds left, MAXHP = total seconds.
export const ZONE_IDS = [
  'telegraph', 'fire', 'firestorm', 'quake', 'sanctuary', 'poison', 'smoke', 'frost', 'storm',
  'whirlpool', 'tide', 'gravity', 'shadow', 'arrows', 'felt', 'gold',
];

// Looks of placed or summoned objects (`deploy`).
export const DEPLOY_IDS = [
  'turret', 'drone', 'mine', 'snare', 'repair_beacon', 'banner', 'decoy', 'flame_totem', 'tide_spring', 'rampart', 'bandit',
  'shadow', // Nyx: a dark double of herself, stands and moves on the ground; ANIM.SEQ counts its cuts and throws
];

// Every value the `s` field of an 'fx' event can take. a = caster id, v = radius or arc size,
// (x,y,z) -> (x2,y2,z2) is a line for beams, chains and hitscan and equal points for bursts.
export const FX_IDS = [
  'swing', 'slam', 'shoot', 'cone_fire', 'cone', 'explode', 'fire_burst', 'frost_burst', 'water_burst',
  'shadow_burst', 'shock_burst', 'poison_burst', 'chain', 'beam', 'beam_fire', 'tracer', 'dash', 'blink',
  'leap', 'land', 'buff', 'barrier', 'heal', 'stealth', 'deploy', 'trap', 'pull', 'revive', 'block',
  'levelup', 'cull', 'telegraph', 'monster_slam', 'monster_die', 'drop_land', 'execute',
  'telegraph_line', 'telegraph_cone', 'warn', 'interrupt', 'chest_open', 'frost_ring', 'blood', 'flare', 'clank', 'freeze_shots',
  // Blackjack, see protocol.js
  'shuffle', 'hand', 'joker', 'finale', 'twentyone', 'dice', 'dice_small', 'jackpot', 'coin', 'trick', 'reel', 'count', 'stand', 'bust', 'deal',
];
