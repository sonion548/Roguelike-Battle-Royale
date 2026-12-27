// The Beastcaller: hardly fights himself, his beasts do. Where do they stand, and who gets to him? Design: docs/design/beastcaller.md.
// NOT PLAYABLE YET (ids.js, COMING_IDS): upgrades, mastery, achievements, models and icons are steps 3 to 5.
// Vocabulary: see the comment at the top of server/game/abilities.js. `pack` = the animal an ability brings along from the start.

export default {
  id: 'beastcaller', name: 'Beastcaller', title: 'The Antlered One', desc: 'He points. They do the rest.',
  hp: 135, speed: 7.2, damage: 16,
  todo: ['upgrades', 'mastery', 'achievements', 'models'],
  abilities: [
    [
      {
        id: 'beastcaller_point', name: 'Point', slot: 0, cd: 0.55, charges: 1, kind: 'point', pack: 'scrub_hound',
        desc: 'Click to send the next beast at the enemy or place you point at; hold to send them all. Your Scrub Hound bites twice a second for 60% damage. You throw a bone yourself for 25% damage.',
        params: { projectile: 'rock', dmg: 0.25, speed: 48, range: 36, r: 0.25, lock: 0.12 },
        upgrades: {},
      },
      {
        id: 'beastcaller_hawk', name: 'Hawk Whistle', slot: 0, cd: 0.9, charges: 1, kind: 'point', unlock: 'beastcaller_ach0',
        desc: 'A hawk dives at the enemy you point at, over everybody in between, for 65% damage. On its way back it strikes all it meets for 33%. It cannot be killed, and in a Stampede it flies ahead down the middle for 120%. You have no hound; beasts you recruit are sent as with Point.',
        params: { projectile: 'dove', dmg: 0.65, speed: 36, range: 34, r: 0.45, homing: 5, seek: 'aim', returns: true, returnMul: 0.5, dives: true, lock: 0.2 },
        upgrades: {},
      },
    ],
    [
      {
        id: 'beastcaller_shelter', name: 'Shelter', slot: 1, cd: 12, charges: 1, kind: 'shelter', pack: 'mossback',
        desc: 'Your Mossback stands in front of the teammate you aim at within 24m, or in front of you. For 5s it takes half of their damage on itself and heals them by 16% of maximum health.',
        params: { range: 24, dur: 5, share: 0.5, healPct: 0.16, lock: 0.15 },
        upgrades: {},
      },
      {
        id: 'beastcaller_lick', name: 'Lick Wounds', slot: 1, cd: 13, charges: 1, kind: 'shelter', pack: 'mossback', unlock: 'beastcaller_ach1',
        desc: 'Your Mossback licks the wounds of the teammate you aim at within 24m, or yours: 35% of maximum health over 5s. The next blow against them ends it.',
        params: { range: 24, dur: 5, share: 0, healPct: 0.35, breaks: true, lock: 0.15 },
        upgrades: {},
      },
    ],
    [
      {
        id: 'beastcaller_ride', name: 'Run With Me', slot: 2, cd: 8, charges: 1, kind: 'ride', pack: 'long_elk',
        desc: 'Your Long-Legged Elk leaps 12m with you, over low walls and rocks. Aim at a teammate within 24m and it runs to them, frees them from roots and carries them up to 12m: the way they are running, or to you if they stand.',
        params: { dist: 12, dur: 0.9, dir: 'move', range: 24, lock: 0.1 },
        upgrades: {},
      },
      {
        id: 'beastcaller_burrow', name: 'Burrow', slot: 2, cd: 10, charges: 1, kind: 'burrow', pack: 'loam_digger', unlock: 'beastcaller_ach2',
        desc: 'Your Loam Digger pulls you underground for 1s, where no enemy can touch you, and brings you up where you aim within 14m, even behind a wall. The earth moves there. A teammate you aim at within 24m comes up beside you.',
        params: { dist: 14, under: 1, range: 24, lock: 0.1 },
        upgrades: {},
      },
    ],
    [
      {
        id: 'beastcaller_stampede', name: 'Stampede', slot: 3, cd: 20, charges: 1, kind: 'stampede',
        desc: 'All your beasts that are not busy with somebody run through a lane 7m wide and 26m long. The first attacker tramples for 220% damage and each further one for less, guards strike for 110% and push aside, runners strike for 110% and slow by 40% for 2s. They stay at the far end: you are alone.',
        params: { dmg: 2.2, more: 0.6, guardDmg: 1.1, mountDmg: 1.1, birds: 1.2, aside: 11, slow: 0.4, slowDur: 2, wide: 7, len: 26, gather: 0.45, run: 24, lock: 0.45 },
        upgrades: {},
      },
      {
        id: 'beastcaller_den', name: 'The Den', slot: 3, cd: 28, charges: 1, kind: 'den', unlock: 'beastcaller_ach3',
        desc: 'A den for 10s. Fallen beasts return from it at once with 40% of their health, those that fall while it stands after 4s. Once the den is gone or torn down, beasts take their usual 12s again. Beasts within 12m of it heal 8% of their health per second and bite 15% harder. Enemies can tear it down.',
        params: { deploy: 'repair_beacon', range: 6, hp: 1.4, dur: 10, max: 1, radius: 0.9, height: 1.4, revive: 4, half: 0.4, mend: 0.08, wild: 0.15, denR: 12, lock: 0.3 },
        upgrades: {},
      },
    ],
  ],
};
