// The Beastcaller: hardly fights himself, his beasts do. Where do they stand, and who gets to him? Design: docs/design/beastcaller.md.
// Vocabulary: see the comment at the top of server/game/abilities.js. `pack` = the animal an ability brings along from the start, `beast` in an
// upgrade = the one it recruits (shared/data/beasts.js holds what each does; the numbers in the texts here must match it).
// Of the 96 upgrades 76 are animals (and two are birds of Hawk Whistle). Both abilities of a slot recruit the same ones; the rest change what the whole pack does.

const up = (id, name, desc, mods) => ({ id, name, desc, mods });

export default {
  id: 'beastcaller', name: 'Beastcaller', title: 'The Antlered One', desc: 'He points. They do the rest.',
  hp: 156, speed: 7.2, damage: 8.5, hunt: 1.8,
  abilities: [
    [
      {
        id: 'beastcaller_point', name: 'Point', slot: 0, cd: 0.55, charges: 1, kind: 'point', pack: 'scrub_hound',
        desc: 'Click to send the next beast at the enemy or place you point at; hold to send them all. Your Scrub Hound bites twice a second for 60% damage and hangs on to its prey: 30% slower for 0.8s. You throw a bone yourself for 25% damage.',
        params: { projectile: 'beast_bone', dmg: 0.25, speed: 48, range: 36, r: 0.25, lock: 0.12 },
        upgrades: {
          1: [
            up('boar', 'Bristle Boar', 'A boar joins your pack for good. Every 6s it charges up to 11m: 110% damage, and it throws the enemy back about 2m. In between it bites for 50%.', { beast: 'bristle_boar' }),
            up('lynx', 'Marsh Lynx', 'A lynx joins your pack for good, faster than anybody can run. Its claws hit for 25% every 0.6s, and each hit bleeds for 5% per second over 2.5s, up to 8 times at once.', { beast: 'marsh_lynx' }),
            up('jackal', 'Yapping Jackal', 'A jackal joins your pack for good. It stays 5m away and barks at its prey: that enemy takes 12% more damage from everyone.', { beast: 'yap_jackal' }),
          ],
          2: [
            up('adders', 'Twin Adders', 'Two adders join your pack for good, small and hard to hit. They bite for 25% and leave poison: 8% per second each over 3s, up to 5 times at once. Poisoned enemies heal half as much.', { beast: 'twin_adders' }),
            up('dome', 'Domehead', 'A dome-headed dinosaur joins your pack for good. Every 7s it lowers its skull for half a second and charges up to 13m: 140% damage and a stun of 0.7s. In between it hits for 55%.', { beast: 'domehead' }),
            up('closing', 'Closing In', 'Your beasts surround their prey. Each one bites 10% faster, and 12% more for every other beast at the same enemy.', { set: { swarm: 0.12 } }),
          ],
          3: [
            up('ember', 'Ember Drake', 'A young fire dragon joins your pack for good. It bites for 60% and leaves a trail of fire behind while it hunts: 35% damage per second.', { beast: 'ember_drake' }),
            up('glass', 'Glass Raptor', 'A raptor with a skin like glass joins your pack for good. Enemies cannot see it until it is right next to them, and its first bite deals 220% damage. After 4s without a fight it is unseen again. Otherwise it bites for 55%.', { beast: 'glass_raptor' }),
            up('scent', 'Blood Scent', 'Your beasts bite 40% harder at enemies below half health and run 20% faster towards them.', { set: { scent: 0.4 } }),
          ],
          4: [
            up('storm', 'Storm Griffin', 'A mythical griffin joins your pack for good. Every 5s it leaps up to 16m, and lightning strikes where it lands: 225% damage within 3.5m. In between it bites for 80%.', { beast: 'storm_griffin' }),
            up('hydra', 'Three-Headed Hydra', 'A mythical hydra joins your pack for good. It bites up to three enemies at once for 110% each and has twice your health.', { beast: 'hydra' }),
            up('alpha', 'Alpha', 'Your Scrub Hound becomes the leader: 60% more health, 50% more damage, and all beasts within 10m of it, itself included, bite 20% faster. Each click sends two beasts.', { set: { alpha: 0.2, clicks: 2 } }),
          ],
        },
      },
      {
        id: 'beastcaller_hawk', name: 'Hawk Whistle', slot: 0, cd: 0.9, charges: 1, kind: 'point', unlock: 'beastcaller_ach0',
        desc: 'A hawk dives at the enemy you point at, over everybody in between, for 80% damage and beats its wings in their face: 40% slower for 1.2s. On its way back it does the same to all it meets, for half the damage. It cannot be killed, and in a Stampede it flies ahead down the middle for 120%. You have no hound; beasts you recruit are sent as with Point.',
        onHit: [{ do: 'status', id: 'chill', dur: 1.2, power: 0.4 }],
        params: { projectile: 'hawk', dmg: 0.8, speed: 36, range: 34, r: 0.45, homing: 5, seek: 'aim', returns: true, returnMul: 0.5, dives: true, lock: 0.2 },
        upgrades: {
          1: [
            up('boar', 'Bristle Boar', 'A boar joins your pack for good. Every 6s it charges up to 11m: 110% damage, and it throws the enemy back about 2m. In between it bites for 50%.', { beast: 'bristle_boar' }),
            up('lynx', 'Marsh Lynx', 'A lynx joins your pack for good, faster than anybody can run. Its claws hit for 25% every 0.6s, and each hit bleeds for 5% per second over 2.5s, up to 8 times at once.', { beast: 'marsh_lynx' }),
            up('jackal', 'Yapping Jackal', 'A jackal joins your pack for good. It stays 5m away and barks at its prey: that enemy takes 12% more damage from everyone.', { beast: 'yap_jackal' }),
          ],
          2: [
            up('adders', 'Twin Adders', 'Two adders join your pack for good, small and hard to hit. They bite for 25% and leave poison: 8% per second each over 3s, up to 5 times at once. Poisoned enemies heal half as much.', { beast: 'twin_adders' }),
            up('dome', 'Domehead', 'A dome-headed dinosaur joins your pack for good. Every 7s it lowers its skull for half a second and charges up to 13m: 140% damage and a stun of 0.7s. In between it hits for 55%.', { beast: 'domehead' }),
            up('second', 'Its Sister', 'A second hawk follows the first on every whistle, at 45% of the damage.', { set: { echo: 1, echoMul: 0.45, echoDelay: 0.18 } }),
          ],
          3: [
            up('ember', 'Ember Drake', 'A young fire dragon joins your pack for good. It bites for 60% and leaves a trail of fire behind while it hunts: 35% damage per second.', { beast: 'ember_drake' }),
            up('glass', 'Glass Raptor', 'A raptor with a skin like glass joins your pack for good. Enemies cannot see it until it is right next to them, and its first bite deals 220% damage. After 4s without a fight it is unseen again. Otherwise it bites for 55%.', { beast: 'glass_raptor' }),
            up('share', 'Shared Prey', 'Every whistle with which the hawk hits brings something home: you and all your beasts heal by 2% of maximum health.', { onHit: [{ do: 'feed', pct: 0.02, perCast: 1 }] }),
          ],
          4: [
            up('storm', 'Storm Griffin', 'A mythical griffin joins your pack for good. Every 5s it leaps up to 16m, and lightning strikes where it lands: 225% damage within 3.5m. In between it bites for 80%.', { beast: 'storm_griffin' }),
            up('hydra', 'Three-Headed Hydra', 'A mythical hydra joins your pack for good. It bites up to three enemies at once for 110% each and has twice your health.', { beast: 'hydra' }),
            up('eagle', 'Storm Eagle', 'Every 4th whistle calls a mythical eagle in place of the hawk: 320% damage to everyone within 3m of the enemy it dives at.', { set: { finisher: { every: 4, set: { projectile: 'storm_eagle', splash: 3, r: 0.8 }, mul: { dmg: 4 } } } }),
          ],
        },
      },
    ],
    [
      {
        id: 'beastcaller_shelter', name: 'Shelter', slot: 1, cd: 12, charges: 1, kind: 'shelter', pack: 'mossback',
        desc: 'Your Mossback stands in front of the teammate you aim at within 24m, or in front of you. For 5s it takes half of their damage on itself and heals them by 16% of maximum health.',
        params: { range: 24, dur: 5, share: 0.5, healPct: 0.16, lock: 0.15 },
        upgrades: {
          1: [
            up('toad', 'Moss Toad', 'With every call a toad comes along. Its croak heals the one you protect and all teammates within 4m by 9% of maximum health over 5s.', { beast: 'moss_toad' }),
            up('crab', 'Shell Crab', 'With every call a crab comes along and lends its shell: a barrier of 14% of maximum health.', { beast: 'shell_crab' }),
            up('skunk', 'Striped Skunk', 'With every call a skunk comes along. Enemies within 5.5m of the one you protect deal 20% less damage.', { beast: 'stripe_skunk' }),
          ],
          2: [
            up('plate', 'Plateback', 'With every call a plated dinosaur comes along. Whoever hits the one you protect gets a tail spike back for 50% damage, up to three times a second and from any distance.', { beast: 'plateback' }),
            up('moth', 'Lantern Moth', 'With every call a great moth comes along. In its light, within 10m, hidden enemies are seen and all enemies take 15% more damage.', { beast: 'lantern_moth' }),
            up('watch', 'Watchful', 'They need no call: if you or a teammate within 24m falls below 35% health in a fight, your Mossback and your other guards come by themselves, at most every 20s and without using up the ability.', { set: { watch: 0.35 } }),
          ],
          3: [
            up('phoenix', 'Dawn Phoenix', 'With every call a phoenix comes along. It heals 15% of maximum health at once and takes away burns, poison, slows and all other ills, when it comes and again when it goes.', { beast: 'dawn_phoenix' }),
            up('frost', 'Frost Wyvern', 'With every call an ice dragon comes along. Enemies within 5.5m are 35% slower, and it strikes the nearest one for 60% damage every second.', { beast: 'frost_wyvern' }),
            up('blood', 'Shared Blood', 'Your Mossback heals half as much again. Half of its healing also goes to every beast on the field, and to you when it guards a teammate.', { set: { blood: 0.5 }, mul: { healPct: 1.5 } }),
          ],
          4: [
            up('mountain', 'Old Mountain', 'With every call a mythical stone giant comes along. Its arrival deals 160% damage within 4.5m and throws enemies back. Then it stops the next 14 shots, from every side.', { beast: 'old_mountain' }),
            up('unicorn', 'White Unicorn', 'With every call a mythical unicorn comes along and heals 6% over 5s. A deadly blow takes her instead: the one you protect stays up with 35% of their health. After that she rests for 45s.', { beast: 'white_unicorn' }),
            up('herd', 'Herd', 'A second Mossback comes with every call, and both stay 3s longer. Together they take 80% of the damage, and every 1.5s they shove back enemies within 3.5m. If you protect a teammate, one of them stands before you as well.', { beast: 'mossback', set: { herd: 0.3 }, add: { dur: 3 } }),
          ],
        },
      },
      {
        id: 'beastcaller_lick', name: 'Lick Wounds', slot: 1, cd: 13, charges: 1, kind: 'shelter', pack: 'mossback', unlock: 'beastcaller_ach1',
        desc: 'Your Mossback licks the wounds of the teammate you aim at within 24m, or yours: 42% of maximum health over 5s. The next blow that hurts them ends it.',
        params: { range: 24, dur: 5, share: 0, healPct: 0.42, breaks: true, lock: 0.15 },
        upgrades: {
          1: [
            up('toad', 'Moss Toad', 'With every call a toad comes along. Its croak heals the one you protect and all teammates within 4m by 9% of maximum health over 5s.', { beast: 'moss_toad' }),
            up('crab', 'Shell Crab', 'With every call a crab comes along and lends its shell: a barrier of 14% of maximum health.', { beast: 'shell_crab' }),
            up('skunk', 'Striped Skunk', 'With every call a skunk comes along. Enemies within 5.5m of the one you protect deal 20% less damage. With their eyes watering they need one blow more to end the licking.', { beast: 'stripe_skunk' }),
          ],
          2: [
            up('plate', 'Plateback', 'With every call a plated dinosaur comes along. Whoever hits the one you protect gets a tail spike back for 50% damage, up to three times a second and from any distance.', { beast: 'plateback' }),
            up('moth', 'Lantern Moth', 'With every call a great moth comes along. In its light, within 10m, hidden enemies are seen and all enemies take 15% more damage.', { beast: 'lantern_moth' }),
            up('stubborn', 'Stubborn Tongue', 'Your Mossback does not give up so soon: the licking only ends with the third blow.', { set: { nerve: 2 } }),
          ],
          3: [
            up('phoenix', 'Dawn Phoenix', 'With every call a phoenix comes along. It heals 15% of maximum health at once and takes away burns, poison, slows and all other ills, when it comes and again when it goes.', { beast: 'dawn_phoenix' }),
            up('frost', 'Frost Wyvern', 'With every call an ice dragon comes along. Enemies within 5.5m are 35% slower, and it strikes the nearest one for 60% damage every second.', { beast: 'frost_wyvern' }),
            up('feet', 'Back on Your Feet', 'When the licking ends, whether by itself or by a blow, the one you healed deals 20% more damage and runs 20% faster for 5s. If it is you, your beasts deal more as well.', { set: { rise: 0.2 } }),
          ],
          4: [
            up('mountain', 'Old Mountain', 'With every call a mythical stone giant comes along. Its arrival deals 160% damage within 4.5m and throws enemies back. Then it stops the next 14 shots, from every side.', { beast: 'old_mountain' }),
            up('unicorn', 'White Unicorn', 'With every call a mythical unicorn comes along and heals 6% over 5s. A deadly blow takes her instead: the one you protect stays up with 35% of their health. After that she rests for 45s.', { beast: 'white_unicorn' }),
            up('litter', 'Whole Litter', 'Four pups help: the licking heals 50% more, and all your beasts and every teammate within 8m heal half as much.', { set: { litter: 0.5 }, mul: { healPct: 1.5 } }),
          ],
        },
      },
    ],
    [
      {
        id: 'beastcaller_ride', name: 'Run With Me', slot: 2, cd: 8, charges: 1, kind: 'ride', pack: 'long_elk',
        desc: 'Your Long-Legged Elk leaps 12m with you, over low walls and rocks. Aim at a teammate within 24m and it runs to them, frees them from roots and carries them up to 12m: the way they are running, or to you if they stand.',
        params: { dist: 12, dur: 0.9, dir: 'move', range: 24, lock: 0.1 },
        upgrades: {
          1: [
            up('hare', 'Dust Hare', 'A hare waits where you arrive. Press again within 2.5s of arriving and it carries you 7m further.', { beast: 'dust_hare', set: { follow: { window: 2.5, set: { dist: 7, dur: 0.5, bare: true } } } }),
            up('otter', 'River Otter', 'An otter runs along and slides on with you: for 2.5s after you arrive you are 35% faster and take 20% less damage.', { beast: 'river_otter' }),
            up('hog', 'Thistle Hedgehog', 'A hedgehog stays where you started and spreads its quills: for 4s enemies within 3.2m take 60% damage per second and are 30% slower.', { beast: 'thistle_hog' }),
          ],
          2: [
            up('crag', 'Crag Wing', 'A winged dinosaur lifts you: you leap twice as high, up onto roofs, and land with a blow: 110% damage within 3.2m.', { beast: 'crag_wing', set: { up: 18.5 } }),
            up('horn', 'Three-Horn Calf', 'A young three-horned dinosaur runs ahead of you the whole way: enemies in its path take 90% damage, are thrown aside and limp: 30% slower for 1.5s.', { beast: 'three_horn' }),
            up('fresh', 'Fresh Legs', 'Calling your beasts back (R) also makes this ability ready 3s sooner and heals the beasts by 12% of their health, at most every 6s.', { set: { fresh: 3 } }),
          ],
          3: [
            up('kelpie', 'Mist Kelpie', 'A water horse brings fog: you cannot be seen during the leap and for 1.6s after it, unless you attack.', { beast: 'mist_kelpie' }),
            up('fox', 'Nine-Tailed Fox', 'A spirit fox takes your shape and runs on in that direction for 4s. Monsters go for it, and so may people.', { beast: 'nine_tails' }),
            up('slip', 'Slipstream', 'Each ride drags the pack along: for about 5s all your beasts run and bite 35% faster, and you run 15% faster.', { set: { slip: 0.35 } }),
          ],
          4: [
            up('dragon', 'Sky Dragon', 'A mythical dragon carries you 26m in place of 12m, together with every teammate within 6m of you.', { beast: 'sky_dragon', set: { dist: 26, dur: 1.5, caravan: 6 } }),
            up('comet', 'Comet Pegasus', 'You arrive on the back of a mythical winged horse and ride on for 4s: 60% faster, able to do everything, with a trail of star fire behind you that burns for 70% damage per second.', { beast: 'comet_pegasus' }),
            up('caravan', 'Caravan', 'A second elk runs with you: you can ride twice in a row, it carries you if the first has fallen, and teammates within 6m of you are carried along.', { beast: 'long_elk', set: { caravan: 6 }, add: { charges: 1 } }),
          ],
        },
      },
      {
        id: 'beastcaller_burrow', name: 'Burrow', slot: 2, cd: 10, charges: 1, kind: 'burrow', pack: 'loam_digger', unlock: 'beastcaller_ach2',
        desc: 'Your Loam Digger pulls you underground for 1s, where no enemy can touch you, and brings you up where you aim within 14m, even behind a wall. The earth moves there. A teammate you aim at within 24m comes up beside you.',
        params: { dist: 14, under: 1, range: 24, lock: 0.1 },
        upgrades: {
          1: [
            up('hare', 'Dust Hare', 'A hare waits where you arrive. Press again within 2.5s of arriving and it carries you 7m further.', { beast: 'dust_hare', set: { follow: { window: 2.5, set: { kind: 'ride', dist: 7, dur: 0.5, bare: true } } } }),
            up('otter', 'River Otter', 'An otter runs along and slides on with you: for 2.5s after you arrive you are 35% faster and take 20% less damage.', { beast: 'river_otter' }),
            up('hog', 'Thistle Hedgehog', 'A hedgehog stays where you started and spreads its quills: for 4s enemies within 3.2m take 60% damage per second and are 30% slower.', { beast: 'thistle_hog' }),
          ],
          2: [
            up('crag', 'Crag Wing', 'A winged dinosaur bursts out of the ground with you: enemies within 3.2m take 110% damage and are thrown into the air.', { beast: 'crag_wing' }),
            up('horn', 'Three-Horn Calf', 'A young three-horned dinosaur runs ahead of you the whole way: enemies in its path take 90% damage, are thrown aside and limp: 30% slower for 1.5s.', { beast: 'three_horn' }),
            up('dig', 'Digging Together', 'Your attack beasts dig along and come up beside you. Your Loam Digger bites as well. Each strikes everyone within 3m for 80% damage, and for each one you heal by 3%.', { set: { dig: 0.8 } }),
          ],
          3: [
            up('kelpie', 'Mist Kelpie', 'A water horse brings fog: you cannot be seen for 1.6s after you come up, unless you attack.', { beast: 'mist_kelpie' }),
            up('fox', 'Nine-Tailed Fox', 'A spirit fox takes your shape and runs on in your direction for 4s. Monsters go for it, and so may people.', { beast: 'nine_tails' }),
            up('moles', 'Mole Town', 'Moles live where you come up: for 4s they snap at enemies within 4m, for 80% damage per second, and hold them back by 40%.', { beast: 'snap_mole' }),
          ],
          4: [
            up('dragon', 'Sky Dragon', 'A mythical dragon carries you 28m deep under the earth in place of 14m, together with every teammate within 6m of you.', { beast: 'sky_dragon', set: { dist: 28, caravan: 6 } }),
            up('comet', 'Comet Pegasus', 'You arrive on the back of a mythical winged horse and ride on for 4s: 60% faster, able to do everything, with a trail of star fire behind you that burns for 70% damage per second.', { beast: 'comet_pegasus' }),
            up('worm', 'Stone Worm', 'A mythical worm breaks through the ground where you come up: 260% damage within 4.8m, and everyone there is thrown high into the air.', { beast: 'stone_worm' }),
          ],
        },
      },
    ],
    [
      {
        id: 'beastcaller_stampede', name: 'Stampede', slot: 3, cd: 20, charges: 1, kind: 'stampede',
        desc: 'All your beasts that are not busy with somebody run through a lane 7m wide and 26m long. The first attacker tramples for 260% damage and each further one for less, guards strike for 110% and push aside, runners strike for 110% and slow by 40% for 2s. They stay at the far end: you are alone.',
        params: { dmg: 2.6, more: 0.6, guardDmg: 1.1, mountDmg: 1.1, birds: 1.2, aside: 11, slow: 0.4, slowDur: 2, wide: 7, len: 26, gather: 0.45, run: 24, lock: 0.45 },
        upgrades: {
          1: [
            up('aurochs', 'Wild Aurochs', 'A wild aurochs runs at the front of every stampede: 110% damage, and it drives enemies about 3m down the lane.', { beast: 'wild_aurochs' }),
            up('mud', 'Mud Hog', 'A mud hog runs along for 50% damage. The whole lane stays muddy for 4s: enemies in it are 35% slower.', { beast: 'mud_hog' }),
            up('starlings', 'Starling Cloud', 'A cloud of starlings flies along for 40% damage. Whoever it meets sees nothing but feathers and deals 25% less damage for 4s.', { beast: 'starling_cloud' }),
          ],
          2: [
            up('bees', 'Nettle Bees', 'A swarm of bees flies along for 40% damage and stays with everyone it meets: 35% damage per second over 5s, and they heal half as much.', { beast: 'nettle_bees' }),
            up('club', 'Club-Tail', 'An armoured dinosaur runs along for 80% damage. Behind its plates all beasts take 60% less damage during the stampede, and you get a barrier of 18% of maximum health.', { beast: 'club_tail' }),
            up('thunder', 'Thunder of Hooves', 'For each beast in the stampede all of them deal 6% more damage and the lane is 0.3m wider.', { set: { thunder: 0.06 } }),
          ],
          3: [
            up('bone', 'Bone Dragon', 'About a second later the bones of a dragon storm through the same lane: 170% damage and a root of 0.7s for everyone who is still there.', { beast: 'bone_dragon' }),
            up('harpies', 'Harpies', 'Harpies fly along for 50% damage. The whole stampede deals 50% more to enemies below 35% health, and each one it brings down takes 40% off its cooldown.', { beast: 'harpies', set: { execute: 0.5 }, onKill: [{ do: 'cd', frac: 0.4 }] }),
            up('turn', 'And Back Again', 'At the end of the lane the herd turns round and runs back to you, for 55% of the damage. You are not alone any more.', { set: { turn: 0.55 } }),
          ],
          4: [
            up('tyrant', 'Tyrant King', 'The greatest of all dinosaurs leads the herd: 260% damage and a stun of 0.8s for everyone in the lane.', { beast: 'tyrant_king' }),
            up('manticore', 'Sun Manticore', 'A mythical manticore runs along for 130% damage. Its roar opens the stampede: for 7s you and your beasts deal 30% more damage, and they run and bite 30% faster.', { beast: 'sun_manticore' }),
            up('rally', 'No One Stays Behind', 'Beasts that have fallen get up with 60% of their health and run along. Each further attacker now deals 90% of the one before it, in place of 60%.', { set: { rally: true, more: 0.9 } }),
          ],
        },
      },
      {
        id: 'beastcaller_den', name: 'The Den', slot: 3, cd: 28, charges: 1, kind: 'den', unlock: 'beastcaller_ach3',
        desc: 'A den for 9s. Fallen beasts of your pack return from it at once with 40% of their health, those that fall while it stands after 4s. Once the den is gone or torn down, beasts take their usual 12s again. Beasts within 12m of it heal 6% of their health per second and bite 10% harder. Enemies can tear it down.',
        params: { deploy: 'beast_den', range: 6, hp: 1.1, dur: 9, max: 1, radius: 0.9, height: 1.4, revive: 4, half: 0.4, mend: 0.06, wild: 0.1, denR: 12, lock: 0.3 },
        upgrades: {
          1: [
            up('aurochs', 'Wild Aurochs', 'A wild aurochs lives in the den. It attacks everyone who comes near: 70% damage every second, and each blow pushes them away.', { beast: 'wild_aurochs' }),
            up('mud', 'Mud Hog', 'A mud hog lives in the den and attacks everyone who comes near: 55% damage, and they are 30% slower for 1.5s.', { beast: 'mud_hog' }),
            up('starlings', 'Starling Cloud', 'Starlings live in the den and fall upon everyone who comes near: 30% damage twice a second, and they deal 20% less damage.', { beast: 'starling_cloud' }),
          ],
          2: [
            up('bees', 'Nettle Bees', 'Bees live in the den and swarm around everyone who comes near: 25% damage twice a second, and poison of 10% per second each, up to 5 times at once.', { beast: 'nettle_bees' }),
            up('club', 'Club-Tail', 'An armoured dinosaur lives in the den. While it lives the den takes 40% less damage. Its club hits hard and slowly: 90% damage, and it has 160% of your health.', { beast: 'club_tail' }),
            up('straw', 'Warm Straw', 'Beasts return from the den with 80% of their health in place of 40%, and near it they heal 10% per second in place of 6%.', { set: { half: 0.8, mend: 0.1 } }),
          ],
          3: [
            up('bone', 'Bone Dragon', 'The bones of a dragon live in the den. Every 3.5s it charges at an enemy near the den: 160% damage and a hard push. In between it hits for 75%.', { beast: 'bone_dragon' }),
            up('harpies', 'Harpies', 'Harpies live in the den. They claw at everyone who comes near for 55% damage, and twice as hard at enemies below 35% health.', { beast: 'harpies' }),
            up('moon', 'Moonlit Den', 'Near the den your beasts bite 30% faster, and a fifth of the damage they deal there heals you.', { set: { howl: 0.3, milk: 0.2 } }),
          ],
          4: [
            up('tyrant', 'Tyrant King', 'The greatest of all dinosaurs lives in the den. Every 1.8s it snaps at all enemies in front of it: 250% damage and a push. It has 240% of your health.', { beast: 'tyrant_king' }),
            up('manticore', 'Sun Manticore', 'A mythical manticore lives in the den and bites for 80%. When the den goes up it roars: for 6s you and your beasts deal 20% more damage, and they run and bite 20% faster.', { beast: 'sun_manticore' }),
            up('walking', 'Walking Den', 'The den lies on the back of something very old. It follows you almost as fast as you run, stays 4s longer, and beasts near it bite 25% harder in place of 10%.', { set: { pace: 9.5, wild: 0.25 }, add: { dur: 4 } }),
          ],
        },
      },
    ],
  ],
  mastery: {
    id: 'beastcaller_mastery', name: 'True Form',
    desc: 'Your attack beasts gain rage when they bite and when they are hurt. At full rage a beast takes its true form for 8s: larger, with 50% more health and 40% more damage, and it strikes up to 4 enemies at once. One beast at a time.',
  },
};
