// Id lists. Snapshots send the INDEX into these arrays (SNAP.DEF), so only ever append to them.

export const CHAR_IDS = ['warden', 'kestrel', 'cinder', 'rivet', 'nyx', 'maren', 'blackjack'];

// Characters the simulation knows but nobody can pick yet: not in menus, bots or accounts. When one is finished its name moves up.
export const COMING_IDS = ['beastcaller'];

export const MONSTER_IDS = ['gloop', 'stalker', 'spitter', 'wisp', 'golem', 'warlord'];

// The Beastcaller's animals, see beasts.js.
export const BEAST_IDS = [
  'scrub_hound', 'mossback', 'long_elk', 'loam_digger', 'bristle_boar', 'marsh_lynx', 'yap_jackal', 'twin_adders',
  'tusk_ram', 'emberhorn', 'glass_panther', 'stormmane', 'three_jawed_wyrm', 'moss_toad', 'shell_crab',
  'stripe_skunk', 'quill_badger', 'lantern_moth', 'dawn_stag', 'frost_bear', 'old_mountain', 'white_hind',
  'dust_hare', 'river_otter', 'thistle_hog', 'cliff_goat', 'rhino_calf', 'mist_heron', 'shadow_fox', 'sky_serpent',
  'comet_horse', 'snap_mole', 'stone_worm', 'wild_aurochs', 'mud_hog', 'starling_cloud', 'nettle_bees',
  'boulder_tortoise', 'ghost_bison', 'grave_vultures', 'mammoth', 'sun_lion',
];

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

// Blackjack's playing cards. SNAP sends the position in this list + 1: the card on top of his deck (players) and the card
// that flies (projectiles). Each has a model of its own, public/assets/models/cards/<id>.glb.
export const CARD_IDS = [
  'spades_7', 'spades_9', 'hearts_4', 'clubs_5', 'diamonds_6', 'spades_J', 'hearts_8', 'clubs_10', 'hearts_Q',
  'clubs_K', 'diamonds_A', 'wild', 'spades_8', 'spades_A', 'marked', 'joker', 'crowns_10', 'crowns_J',
  'crowns_Q', 'crowns_K', 'crowns_A', 'clubs_A', 'diamonds_2', 'clubs_2', 'hearts_6', 'spades_3', 'diamonds_8',
  'clubs_9', 'spades_Q', 'hearts_J', 'clubs_J', 'diamonds_J', 'clubs_Q', 'diamonds_Q', 'spades_K', 'hearts_K',
  'clubs_7', 'diamonds_K', 'diamonds_10', 'spades_5', 'hearts_A', 'spades_10', 'clubs_8', 'diamonds_7', 'clubs_4',
];
