// The Beastcaller's animals. Design: docs/design/beastcaller.md. What they do on the field: server/game/beasts.js.
//   role     'attack' (left mouse: always with him) | 'guard' (right mouse) | 'mount' (third ability) | 'wild' (fourth ability)
//            Of guards and mounts only the first is always there. Those recruited by upgrades, and all wild ones, are guests: they come
//            out of the undergrowth when their ability is used, do their part and leave (server/game/beastGuests.js).
//   hp       share of the caller's maximum health; it grows with his level and items
//   speed    metres a second while hunting; at his heel they keep up with him
//   attack   { dmg, every, reach, proc, knock }: dmg = share of HIS base damage, every = seconds between two bites, reach = metres
//            between the bodies, proc = share of his items' chances. knock, knockUp, onHit work as for any hit (see COMMON in abilities.js). Also
//            keep 0 (metres it stays away from its prey), jaws 1 (enemies per bite), ambush 0 (the first bite after 4 s without one deals this much
//            more, and it is unseen until then), execute 0 (+damage below 35% health), trail null (ZONE it leaves while hunting), rush null:
//            { from, to (metres), every, windup 0.35, speed 22, dmg, knock, knockUp, onHit, leap false, r (burst where a leap lands), fx }
//   aid      (guards) what it does for whoever is guarded: barrier, heal (once, share of health), mend (per second, for the team within r), cleanse,
//            weak, vuln, chill (on enemies within r), reveal, paw { dmg, every, reach }, thorns (coefficient), wall (metres; stops `shots`), shove (blast on
//            arrival within r), saves (share of health after a deadly hit; then it rests `rest` s)
//   ride     (mounts) haste, hasteDur; land { dmg, r, knock, knockUp }; quills (ZONE at the start); ram { dmg, knock, onHit }; veil (s unseen after arriving); decoy (s);
//            gallop { dur, haste, trail }; burrow only: nest (ZONE at the exit)
//   run      (wild) its part in a stampede: dmg, knock (along the lane), onHit, trail (ZONE), late (s behind the others), shell (the runners take this much
//            less), barrier (for him), roar { power, dur }. In a den it hunts with `attack` like any other animal; armor = share by which the den is harder.
// Effects in here must not use icd, every or perCast: all players share them.
export const BEAST_RULES = {
  most: { attack: 5, guard: 1, mount: 1 }, // always with him; the other guards, mounts and wild beasts only come for their ability
  back: 12, // seconds until a fallen beast returns
  leash: 35, // metres from him
  guard: 7, // at his heel they go for enemies this near to him
  hold: 9, // where they were sent they go for enemies this near
  stay: 5, // seconds they wait where they were sent once nobody is left there
  wait: 2.5, // the same for guards and mounts after a stampede
  heal: 0.04, // of their health per second, after 6 s without a scratch
  // True Form, the mastery: rage from every second of biting and from every whole life lost; one beast of a pack at a time
  truth: { dur: 8, bite: 0.07, hurt: 0.7, hp: 1.5, dmg: 1.4, reach: 0.6, jaws: 4, size: 1.4, wide: 1.2 },
  all: 0.35, // seconds of holding the button until all of them are sent
};

export const BEASTS = {
  scrub_hound: {
    id: 'scrub_hound', name: 'Scrub Hound', role: 'attack', desc: 'Lean and quick. Bites twice a second, and hangs on to your heels.',
    hp: 0.9, speed: 14, radius: 0.45, height: 1.0, mass: 0.8,
    attack: { dmg: 0.6, every: 0.5, reach: 1.3, proc: 0.4, onHit: [{ do: 'status', id: 'chill', dur: 0.8, power: 0.3 }] },
  },
  mossback: {
    id: 'mossback', name: 'Mossback', role: 'guard', desc: 'Broad and patient. Takes blows meant for others.',
    hp: 0.9, speed: 9.5, radius: 0.7, height: 1.3, mass: 1.8,
  },
  long_elk: {
    id: 'long_elk', name: 'Long-Legged Elk', role: 'mount', desc: 'Leaps over what others walk around.',
    hp: 0.6, speed: 12, radius: 0.6, height: 1.9, mass: 1.3,
  },
  loam_digger: {
    id: 'loam_digger', name: 'Loam Digger', role: 'mount', desc: 'Knows the way under every wall.',
    hp: 0.6, speed: 10, radius: 0.55, height: 0.9, mass: 1.3,
  },

  // ---- left mouse ----
  bristle_boar: {
    id: 'bristle_boar', name: 'Bristle Boar', role: 'attack', desc: 'Lowers its head and runs.',
    hp: 0.9, speed: 11, radius: 0.5, height: 1.0, mass: 1.4,
    attack: { dmg: 0.5, every: 0.9, reach: 1.3, proc: 0.4, rush: { from: 3.5, to: 11, every: 6, dmg: 1.1, knock: 11, knockUp: 3 } },
  },
  marsh_lynx: {
    id: 'marsh_lynx', name: 'Marsh Lynx', role: 'attack', desc: 'Quick paws, open wounds.',
    hp: 0.6, speed: 15.5, radius: 0.4, height: 0.9, mass: 0.7,
    attack: { dmg: 0.25, every: 0.6, reach: 1.3, proc: 0.3, onHit: [{ do: 'status', id: 'bleed', dur: 2.5, power: 0.05 }] },
  },
  yap_jackal: {
    id: 'yap_jackal', name: 'Yapping Jackal', role: 'attack', desc: 'Never bites if it can bark.',
    hp: 0.6, speed: 14, radius: 0.4, height: 0.9, mass: 0.7,
    attack: { dmg: 0.15, every: 1, reach: 6.5, keep: 5, proc: 0.2, onHit: [{ do: 'status', id: 'vuln', dur: 1.6, power: 0.12 }] },
  },
  twin_adders: {
    id: 'twin_adders', name: 'Twin Adders', role: 'attack', desc: 'Two heads, one thought.',
    hp: 0.55, speed: 12.5, radius: 0.3, height: 0.5, mass: 0.6,
    attack: { dmg: 0.25, every: 0.8, reach: 1.4, proc: 0.3, onHit: [{ do: 'status', id: 'poison', dur: 3, power: 0.08 }] },
  },
  domehead: {
    id: 'domehead', name: 'Domehead', role: 'attack', desc: 'Doors, walls, people: all the same to it.',
    hp: 1.05, speed: 11.5, radius: 0.55, height: 1.2, mass: 1.5,
    attack: { dmg: 0.55, every: 0.9, reach: 1.3, proc: 0.4, rush: { from: 4, to: 13, every: 7, windup: 0.5, speed: 24, dmg: 1.4, onHit: [{ do: 'status', id: 'stun', dur: 0.7, orDmg: 0.5 }] } },
  },
  ember_drake: {
    id: 'ember_drake', name: 'Ember Drake', role: 'attack', desc: 'Grass does not grow back where it flew.',
    hp: 1.05, speed: 13, radius: 0.55, height: 1.4, mass: 1.4,
    attack: { dmg: 0.6, every: 0.8, reach: 1.4, proc: 0.4, trail: { zone: 'fire', r: 1.7, dur: 2.5, dps: 0.35 } },
  },
  glass_raptor: {
    id: 'glass_raptor', name: 'Glass Raptor', role: 'attack', desc: 'You see it when it is too late.',
    hp: 0.75, speed: 15, radius: 0.45, height: 1.0, mass: 0.9,
    attack: { dmg: 0.55, every: 0.7, reach: 1.4, proc: 0.4, ambush: 4 },
  },
  storm_griffin: {
    id: 'storm_griffin', name: 'Storm Griffin', role: 'attack', desc: 'Thunder on four feet and two wings.',
    hp: 1.4, speed: 14, radius: 0.6, height: 1.5, mass: 1.5,
    attack: { dmg: 0.8, every: 0.7, reach: 1.5, proc: 0.5, rush: { from: 3, to: 16, every: 5, windup: 0.4, speed: 20, dmg: 2.25, leap: true, r: 3.5, knockUp: 4, fx: 'shock_burst' } },
  },
  hydra: {
    id: 'hydra', name: 'Three-Headed Hydra', role: 'attack', desc: 'It never has to choose.',
    hp: 2, speed: 11.5, radius: 0.7, height: 1.6, mass: 2,
    attack: { dmg: 1.1, every: 0.8, reach: 2.3, proc: 0.5, jaws: 3 },
  },
  // ---- right mouse: guests ----
  moss_toad: { id: 'moss_toad', name: 'Moss Toad', role: 'guard', desc: 'Its croak closes wounds.', hp: 0.4, speed: 12, radius: 0.5, height: 0.8, mass: 1, aid: { r: 4, mend: 0.018 } },
  shell_crab: { id: 'shell_crab', name: 'Shell Crab', role: 'guard', desc: 'Lends out its shell.', hp: 0.5, speed: 12, radius: 0.5, height: 0.7, mass: 1.4, aid: { barrier: 0.14 } },
  stripe_skunk: { id: 'stripe_skunk', name: 'Striped Skunk', role: 'guard', desc: 'Nobody aims well with watering eyes.', hp: 0.35, speed: 13, radius: 0.35, height: 0.6, mass: 0.6, aid: { r: 5.5, weak: 0.2 } },
  plateback: { id: 'plateback', name: 'Plateback', role: 'guard', desc: 'Takes every blow personally.', hp: 0.5, speed: 12, radius: 0.45, height: 0.8, mass: 1.1, aid: { thorns: 0.5 } },
  lantern_moth: { id: 'lantern_moth', name: 'Lantern Moth', role: 'guard', desc: 'There is no dark around it.', hp: 0.35, speed: 14, radius: 0.4, height: 1.4, mass: 0.5, aid: { r: 10, vuln: 0.15, reveal: true } },
  dawn_phoenix: { id: 'dawn_phoenix', name: 'Dawn Phoenix', role: 'guard', desc: 'Where it lands, the night is over.', hp: 0.6, speed: 14, radius: 0.55, height: 1.9, mass: 1.3, aid: { heal: 0.15, cleanse: true } },
  frost_wyvern: { id: 'frost_wyvern', name: 'Frost Wyvern', role: 'guard', desc: 'Its breath stops people in their tracks.', hp: 0.9, speed: 12, radius: 0.75, height: 1.6, mass: 2.2, aid: { r: 5.5, chill: 0.35, paw: { dmg: 0.6, every: 1, reach: 5 } } },
  old_mountain: { id: 'old_mountain', name: 'Old Mountain', role: 'guard', desc: 'It was a hill until he called.', hp: 1.4, speed: 9, radius: 0.9, height: 2.6, mass: 4, aid: { r: 4.5, wall: 2.8, shots: 14, shove: 1.6 } },
  white_unicorn: { id: 'white_unicorn', name: 'White Unicorn', role: 'guard', desc: 'Goes in your place, once.', hp: 0.6, speed: 15, radius: 0.5, height: 1.6, mass: 1, aid: { r: 4, mend: 0.012, saves: 0.35, rest: 45 } },
  // ---- Shift: guests ----
  dust_hare: { id: 'dust_hare', name: 'Dust Hare', role: 'mount', desc: 'Always one hop more.', hp: 0.35, speed: 16, radius: 0.4, height: 1.0, mass: 0.7, ride: {} },
  river_otter: { id: 'river_otter', name: 'River Otter', role: 'mount', desc: 'Slides where others stumble.', hp: 0.35, speed: 14, radius: 0.35, height: 0.6, mass: 0.7, ride: { haste: 0.35, hasteDur: 2.5 } },
  thistle_hog: { id: 'thistle_hog', name: 'Thistle Hedgehog', role: 'mount', desc: 'Leaves something for whoever follows.', hp: 0.35, speed: 9, radius: 0.35, height: 0.5, mass: 0.7, ride: { quills: { zone: 'quake', r: 3.2, dur: 4, dps: 0.6, onTick: [{ do: 'status', id: 'chill', dur: 0.7, power: 0.3 }] } } },
  crag_wing: { id: 'crag_wing', name: 'Crag Wing', role: 'mount', desc: 'Knows only one direction: up.', hp: 0.45, speed: 13, radius: 0.5, height: 1.2, mass: 1.2, ride: { land: { dmg: 1.1, r: 3.2, knock: 5, knockUp: 6 } } },
  three_horn: { id: 'three_horn', name: 'Three-Horn Calf', role: 'mount', desc: 'Has not learned to go around things.', hp: 0.8, speed: 12, radius: 0.65, height: 1.1, mass: 2, ride: { ram: { dmg: 0.9, knock: 12, onHit: [{ do: 'status', id: 'chill', dur: 1.5, power: 0.3 }] } } },
  mist_kelpie: { id: 'mist_kelpie', name: 'Mist Kelpie', role: 'mount', desc: 'Brings its own fog.', hp: 0.35, speed: 15, radius: 0.45, height: 1.6, mass: 0.7, ride: { veil: 1.6 } },
  nine_tails: { id: 'nine_tails', name: 'Nine-Tailed Fox', role: 'mount', desc: 'Wears your shape and enjoys it.', hp: 0.4, speed: 14, radius: 0.4, height: 0.9, mass: 0.7, ride: { decoy: 4 } },
  sky_dragon: { id: 'sky_dragon', name: 'Sky Dragon', role: 'mount', desc: 'Room for the whole family.', hp: 0.9, speed: 20, radius: 0.7, height: 1.4, mass: 2, ride: {} },
  comet_pegasus: { id: 'comet_pegasus', name: 'Comet Pegasus', role: 'mount', desc: 'Its hooves leave sparks that do not go out.', hp: 0.8, speed: 20, radius: 0.6, height: 1.9, mass: 1.5, ride: { gallop: { dur: 4, haste: 0.6, trail: { zone: 'fire', r: 1.8, dur: 2.5, dps: 0.7 } } } },
  snap_mole: { id: 'snap_mole', name: 'Snapping Mole', role: 'mount', desc: 'Dislikes feet on its roof.', hp: 0.35, speed: 9, radius: 0.35, height: 0.5, mass: 0.7, ride: { nest: { zone: 'quake', r: 4, dur: 4, dps: 0.8, onTick: [{ do: 'status', id: 'chill', dur: 0.7, power: 0.4 }] } } },
  stone_worm: { id: 'stone_worm', name: 'Stone Worm', role: 'mount', desc: 'The ground was its back all along.', hp: 1.2, speed: 9, radius: 0.9, height: 2.4, mass: 4, ride: { land: { dmg: 2.6, r: 4.8, knockUp: 11 } } },
  // ---- F: wild ones ----
  wild_aurochs: {
    id: 'wild_aurochs', name: 'Wild Aurochs', role: 'wild', desc: 'Nobody ever stood in its way twice.', hp: 0.9, speed: 12, radius: 0.7, height: 1.6, mass: 2,
    attack: { dmg: 0.7, every: 1, reach: 1.6, proc: 0.4, knock: 5 }, run: { dmg: 1.1, knock: 13 },
  },
  mud_hog: {
    id: 'mud_hog', name: 'Mud Hog', role: 'wild', desc: 'Brings its puddle along.', hp: 0.7, speed: 11, radius: 0.6, height: 1.1, mass: 1.6,
    attack: { dmg: 0.55, every: 0.9, reach: 1.4, proc: 0.4, onHit: [{ do: 'status', id: 'chill', dur: 1.5, power: 0.3 }] },
    run: { dmg: 0.5, trail: { zone: 'tide', r: 2.6, dur: 4, onTick: [{ do: 'status', id: 'chill', dur: 0.7, power: 0.35 }] } },
  },
  starling_cloud: {
    id: 'starling_cloud', name: 'Starling Cloud', role: 'wild', desc: 'A thousand birds, one opinion.', hp: 0.4, speed: 16, radius: 0.6, height: 1.8, mass: 0.5,
    attack: { dmg: 0.3, every: 0.5, reach: 1.6, proc: 0.2, onHit: [{ do: 'status', id: 'weak', dur: 1.5, power: 0.2 }] }, run: { dmg: 0.4, onHit: [{ do: 'status', id: 'weak', dur: 4, power: 0.25 }] },
  },
  nettle_bees: {
    id: 'nettle_bees', name: 'Nettle Bees', role: 'wild', desc: 'Do not run. It makes them happy.', hp: 0.4, speed: 15, radius: 0.5, height: 1.6, mass: 0.4,
    attack: { dmg: 0.25, every: 0.5, reach: 1.6, proc: 0.2, onHit: [{ do: 'status', id: 'poison', dur: 3, power: 0.1 }] }, run: { dmg: 0.4, onHit: [{ do: 'status', id: 'poison', dur: 5, power: 0.35 }] },
  },
  club_tail: {
    id: 'club_tail', name: 'Club-Tail', role: 'wild', desc: 'Late, but always there.', hp: 1.6, speed: 9, radius: 0.8, height: 1.3, mass: 3,
    armor: 0.4, attack: { dmg: 0.9, every: 1.4, reach: 1.6, proc: 0.4 }, run: { dmg: 0.8, shell: 0.6, barrier: 0.18 },
  },
  bone_dragon: {
    id: 'bone_dragon', name: 'Bone Dragon', role: 'wild', desc: 'It has come this way before.', hp: 0.9, speed: 13, radius: 0.7, height: 1.7, mass: 2,
    attack: { dmg: 0.75, every: 1, reach: 1.6, proc: 0.4, rush: { from: 3, to: 14, every: 3.5, dmg: 1.6, knock: 10, knockUp: 4 } }, run: { dmg: 1.7, late: 1.1, onHit: [{ do: 'status', id: 'root', dur: 0.7, orDmg: 0.5 }] },
  },
  harpies: {
    id: 'harpies', name: 'Harpies', role: 'wild', desc: 'They know before you do.', hp: 0.5, speed: 16, radius: 0.5, height: 1.8, mass: 0.6,
    attack: { dmg: 0.55, every: 0.6, reach: 1.6, proc: 0.3, execute: 1 }, run: { dmg: 0.5 },
  },
  tyrant_king: {
    id: 'tyrant_king', name: 'Tyrant King', role: 'wild', desc: 'The ground remembers it.', hp: 2.4, speed: 10, radius: 1.1, height: 3, mass: 5,
    attack: { dmg: 2.5, every: 1.8, reach: 2.8, proc: 0.6, jaws: 9, knock: 8 }, run: { dmg: 2.6, onHit: [{ do: 'status', id: 'stun', dur: 0.8, orDmg: 0.6 }] },
  },
  sun_manticore: {
    id: 'sun_manticore', name: 'Sun Manticore', role: 'wild', desc: 'When it roars, everybody is brave.', hp: 1.2, speed: 14, radius: 0.7, height: 1.6, mass: 2,
    attack: { dmg: 0.8, every: 0.8, reach: 1.6, proc: 0.5 }, run: { dmg: 1.3, roar: { power: 0.3, dur: 7, den: { power: 0.2, dur: 6 } } },
  },
};
