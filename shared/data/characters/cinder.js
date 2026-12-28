// Cinder: the fire mage. Sets things alight from range, then cashes the flames in. Fragile, so position is everything.
// Vocabulary: see the comment at the top of server/game/abilities.js.

// Her fires on the ground set light to whoever stands in them.
const KINDLES = [{ do: 'status', id: 'burn', dur: 1.5, power: 0.2 }];

export default {
  id: 'cinder', name: 'Cinder', title: 'The Last Spark', desc: 'Burns bright, burns quick, and leaves nothing standing.',
  hp: 150, speed: 7, damage: 13, hunt: 1.35,
  abilities: [
    [
      {
        id: 'cinder_bolt', name: 'Ember Bolt', slot: 0, cd: 0.55, charges: 1, kind: 'projectile',
        desc: 'Flick a bolt for 80% damage that burns for 20% damage per second over 3s. Embers stick to the target, and the 4th one pops them all for 60% damage.',
        params: {
          projectile: 'firebolt', dmg: 0.8, speed: 50, range: 55, r: 0.3, lock: 0.15,
          onHit: [{ do: 'status', id: 'burn', dur: 3, power: 0.2 }, { do: 'mark', id: 'ember', max: 4, dur: 5, tcd: 0.3, full: [{ do: 'explode', r: 1.2, dmg: 0.6, cap: 1, fx: 'fire_burst' }] }],
        },
        upgrades: {
          1: [
            { id: 'split', name: 'Split Flame', desc: 'Throw a fan of three bolts, each at 50% damage. Deadly up close.', mods: { set: { count: 3, spread: 11 }, mul: { dmg: 0.5 } } },
            { id: 'kindle', name: 'Kindling', desc: 'Bolts deal 35% more damage to enemies set alight by one of your other abilities.', mods: { add: { bonusCross: 0.35 } } },
            { id: 'skip', name: 'Skipping Spark', desc: 'The bolt jumps to another enemy within 12m and sets it alight as well. An enemy with nobody else within 9m is hit 15% harder instead.', mods: { set: { ricochet: 1, bonusLone: 0.15 } } },
          ],
          2: [
            { id: 'seek', name: 'Hungry Embers', desc: 'A bolt that would miss turns towards the enemy nearest to your aim: hard if it is already burning, gently if not.', mods: { set: { homing: 9, seek: 'burn' } } },
            { id: 'flash', name: 'Flashpoint', desc: 'Every 4th hit explodes for 110% damage in 3.5m. An attack counts once for each enemy.', mods: { onHit: [{ do: 'explode', r: 3.5, dmg: 1.1, fx: 'fire_burst', every: 4 }] } },
            { id: 'pierce', name: 'White-hot Core', desc: 'Bolts go through 2 enemies, dealing 25% more for each one passed, and their burn is hotter: 50% damage per second.', mods: { set: { pierce: 2, pierceRamp: 0.25 }, onHit: [{ do: 'status', id: 'burn', dur: 3, power: 0.5 }] } },
          ],
          3: [
            { id: 'cash', name: 'Cash In', desc: 'Every 5th hit, and the first hit of your secondary on each enemy, set off the whole fire on it at once: up to 180% damage in 3m, or 60% if nothing burns. An attack counts once for each enemy.', mods: { onHit: [{ do: 'detonate', id: 'burn', dmg: 0.45, r: 3, every: 5, cap: 2 }], other: { slot: 1, onHit: [{ do: 'detonate', id: 'burn', dmg: 0.45, r: 3, cap: 2, orDmg: 0.6, perCast: 1, per: 'target' }] } } },
            { id: 'litter', name: 'Rolling Coals', desc: 'Once a second a bolt drops a glowing coal that rolls after the nearest enemy and bursts for 45% damage in 2m, leaving a small fire for 2s.', mods: { onEnd: [{ do: 'shards', projectile: 'ember', count: 1, dmg: 0.45, speed: 9, range: 14, r: 0.4, homing: 6, splash: 2, arm: 0.25, up: 0.3, icd: 1, onEnd: [{ do: 'zone', zone: 'fire', r: 1.8, dur: 2, dps: 0.2, onTick: KINDLES }] }] } },
            { id: 'fever', name: 'Fever Pitch', desc: 'Your bolts come back 30% faster while an enemy near you burns, and 10% faster for each further one, up to 60%.', mods: { onHit: [{ do: 'buff', id: 'swift', dur: 2, power: 0.3, scale: 'burning', top: 2 }] } },
          ],
          4: [
            { id: 'sunburst', name: 'Sunburst', desc: 'Every bolt bursts into 5 sparks that swarm out and hunt enemies within 14m for 28% damage each. One enemy is hit by two at most.', mods: { onEnd: [{ do: 'shards', projectile: 'spark', count: 5, dmg: 0.28, speed: 26, range: 14, homing: 10, arm: 0.12, cap: 2 }] } },
            { id: 'rapid', name: 'Rapid Ignition', desc: 'Fire three bolts in quick succession instead of one, each at 60% damage.', mods: { set: { burst: 3, burstGap: 0.08 }, mul: { dmg: 0.6 } } },
            { id: 'ever', name: 'Everflame', desc: 'Kills release 5 seeking fireballs for 90% damage each and pass the burn to everyone within 8m. An enemy that falls below half health sets free 2 as well.', mods: { onKill: [{ do: 'spread', id: 'burn', r: 8 }, { do: 'shards', projectile: 'fireball', count: 5, dmg: 0.9, homing: 8, speed: 24, range: 32, cap: 0 }], onHit: [{ do: 'shards', projectile: 'fireball', count: 2, dmg: 0.9, homing: 8, speed: 20, range: 32, arm: 0.2, up: 0.6, if: 'half' }] } },
          ],
        },
      },
      {
        id: 'cinder_flamelash', name: 'Flame Breath', slot: 0, cd: 0.2, charges: 1, kind: 'cone', unlock: 'cinder_ach0',
        desc: 'Hold to pour fire over everything within 10m for 180% damage per second, plus a burn of 15% per second. While you breathe you take 25% less damage.',
        params: { dmg: 0.36, range: 10, arc: 40, lock: 0.1, proc: 0.4, moveMul: 0.9, fx: 'cone_fire', onCast: [{ do: 'buff', id: 'armor', dur: 0.4, power: 0.25 }], onHit: [{ do: 'status', id: 'burn', dur: 2.5, power: 0.15 }] },
        upgrades: {
          1: [
            { id: 'tongue', name: 'Long Tongue', desc: 'The flames shoot 4.5m further in a tight jet of 24 degrees, and hit 25% harder in the last third of their reach.', mods: { add: { range: 4.5, tip: 0.25 }, set: { arc: 24 } } },
            { id: 'near', name: 'Too Close', desc: 'Enemies within 5m take 40% more damage.', mods: { add: { bonusClose: 0.4 } } },
            { id: 'walk', name: 'Firewalker', desc: 'Hitting anything gives you 25% speed for 1.5s.', mods: { onHit: [{ do: 'buff', id: 'haste', dur: 1.5, power: 0.25 }] } },
          ],
          2: [
            { id: 'melt', name: 'Melt', desc: 'Two seconds in the flames melt an enemy: every 10th hit destroys its barrier and deals 90% damage.', mods: { onHit: [{ do: 'explode', r: 0.6, dmg: 0.9, cap: 1, fx: 'fire_burst', every: 10, per: 'target' }, { do: 'strip', frac: 1, every: 10, per: 'target' }] } },
            { id: 'leap', name: 'Leaping Flames', desc: 'Every 9th hit a small fire beast jumps out of the flames, bites the nearest enemy for 75% damage and leaps on to two more.', mods: { onHit: [{ do: 'shards', projectile: 'wisp_flame', count: 1, dmg: 0.75, speed: 16, range: 26, r: 0.6, homing: 9, pierce: 2, arm: 0.15, up: 0.5, every: 9 }] } },
            { id: 'drink', name: 'Drink the Fire', desc: 'Heal for 16% of the damage your flames deal. At full health it becomes a barrier instead, up to 15% of your maximum health.', mods: { add: { lifesteal: 0.16, overheal: 0.15 } } },
          ],
          3: [
            { id: 'wide', name: 'Furnace Door', desc: 'The flames open into a 110 degree wall that shoves enemies back. Once a second it burns up a projectile coming at you.', mods: { set: { arc: 110, knock: 2.5 }, with: { tongue: {} }, onCast: [{ do: 'ward', dur: 1, r: 2.5, n: 1, icd: 1 }] } },
            { id: 'white', name: 'White Heat', desc: 'Every further hit on the same enemy deals 4% more, up to 48%. Twelve hits in a row also set it ablaze for 50% damage per second over 6s.', mods: { add: { ramp: 0.04 }, set: { rampMax: 12 }, onHit: [{ do: 'mark', id: 'heat', max: 12, dur: 3, full: [{ do: 'status', id: 'burn', dur: 6, power: 0.5 }] }] } },
            { id: 'scorch', name: 'Creeping Fire', desc: 'Once a second a line of fire runs 10m along the ground ahead of you. It burns for 3s and deals 60% damage per second to anyone standing on it.', mods: { onCast: [{ do: 'shards', projectile: 'ember', count: 1, dmg: 0, speed: 12, range: 10, r: 0.5, pierce: 50, aim: 'forward', hug: true, icd: 1, trail: { zone: 'fire', r: 1.9, dur: 3, dps: 0.6, onTick: KINDLES } }] } },
          ],
          4: [
            { id: 'blue', name: 'Blue Flame', desc: 'Your breath narrows to a cutting beam: 26m of reach, straight through everything in line, at 250% damage per second. Attack speed makes it cut faster.', mods: { set: { kind: 'beam', range: 26, r: 0.8, dur: 4, tick: 0.2, dmg: 0.5, pierce: 9, fx: 'beam_fire', moveMul: 0.8 }, with: { wide: { add: { r: 0.9 } }, tongue: { set: { tip: 0 }, mul: { dmg: 1.12 } } } } },
            { id: 'wild', name: 'Wildfire', desc: 'Your burn jumps to enemies within 6m of the target. With nobody to jump to it feeds on itself instead, up to 90% damage per second. Kills explode for 200% in 5m.', mods: { onHit: [{ do: 'spread', id: 'burn', r: 6, icd: 0.5, lone: 0.15, loneMax: 0.9 }], onKill: [{ do: 'explode', r: 5, dmg: 2, fx: 'fire_burst' }] } },
            { id: 'hiccup', name: "Dragon's Hiccup", desc: 'Every 8th breath also coughs up a fireball that turns after burning enemies and explodes for 190% damage in 4m.', mods: { onCast: [{ do: 'shards', projectile: 'fireball', count: 1, dmg: 1.9, splash: 4, speed: 30, range: 28, aim: 'forward', homing: 9, seek: 'burn', every: 8 }] } },
          ],
        },
      },
    ],
    [
      {
        id: 'cinder_fireball', name: 'Fireball', slot: 1, cd: 6.5, charges: 1, kind: 'projectile',
        desc: 'Lob a fireball that explodes for 210% damage in 4m and burns for 40% damage per second over 4s. Each enemy already burning in the blast makes it 1m wider, up to 3m.',
        params: { projectile: 'fireball', dmg: 2.1, speed: 32, range: 48, r: 0.45, gravity: 9, splash: 4, fuel: 1, lock: 0.3, anim: 'Attack2', onHit: [{ do: 'status', id: 'burn', dur: 4, power: 0.4 }] },
        upgrades: {
          1: [
            { id: 'line', name: 'Line Drive', desc: 'Flies flat and twice as fast, with 30% more critical chance.', mods: { set: { gravity: 0 }, mul: { speed: 2 }, add: { critAdd: 0.3 } } },
            { id: 'slag', name: 'Slag', desc: 'Leaves a pool of slag for 4s that deals 75% damage per second. Its grip is heavy: enemies in it cannot dash, leap or blink.', mods: { onEnd: [{ do: 'zone', zone: 'fire', r: 4, dur: 4, dps: 0.75, onTick: [...KINDLES, { do: 'ground', dur: 0.7 }] }] } },
            { id: 'concuss', name: 'Concussive Blast', desc: 'The explosion throws enemies 2m straight up, and deals 40% more damage to anyone already in the air. Later fireballs follow them up there. Aim at your feet and it launches you 5m away, unharmed.', mods: { set: { knock: 2, knockUp: 12, bonusAir: 0.4 }, onEnd: [{ do: 'launch', r: 4, v: 17, up: 12 }], with: { implode: { set: { knockUp: 10 } }, barrage: { set: { homing: 5 } }, twice: { set: { 'follow.set.homing': 5 } } } } },
          ],
          2: [
            { id: 'cluster', name: 'Cluster Ember', desc: 'The explosion throws out 6 embers that hunt enemies within 9m for 70% damage each, two per enemy at most.', mods: { onEnd: [{ do: 'shards', projectile: 'ember', count: 6, dmg: 0.7, speed: 18, range: 14, homing: 9, arm: 0.2, up: 0.4, cap: 2 }] } },
            { id: 'twice', name: 'Two in Hand', desc: 'Press again within 2.5s to throw a second fireball at 75% damage. If it lands within 4m of the first, the two flare up for 80% damage in 6m.', mods: { set: { follow: { window: 2.5, mul: { dmg: 0.75 }, onEnd: [{ do: 'explode', r: 6, dmg: 0.8, fx: 'fire_burst', if: 'spot', perCast: 1 }] } } } },
            { id: 'opener', name: 'Grand Opening', desc: 'Deals 20% more damage, or 80% more to enemies that nobody has hurt in the last 3s.', mods: { mul: { dmg: 1.2 }, add: { bonusFresh: 0.5 } } },
          ],
          3: [
            { id: 'roll', name: 'Rolling Inferno', desc: 'The fireball rolls flat through up to 6 enemies and explodes at your aim point, hitting each only once. It leaves a trail of fire for 3s: 45% damage per second.', mods: { set: { pierce: 6, gravity: 0, endAim: true, trail: { zone: 'fire', r: 2.2, dur: 3, dps: 0.45, onTick: KINDLES } } } },
            { id: 'implode', name: 'Implosion', desc: 'Explodes 2m wider and sucks enemies up to 2m towards its centre instead. Whoever stands within 2.5m of the centre takes 25% more damage.', mods: { add: { splash: 2 }, set: { knock: -13.5, knockUp: 2, bonusCore: 0.25 } } },
            { id: 'combust', name: 'Combustion', desc: 'Everyone in the blast burns out at once: their whole fire goes off for up to 280% damage instead of burning for 4s. Once per enemy and throw.', mods: { onHit: [{ do: 'detonate', id: 'burn', dmg: 0.7, perCast: 1, per: 'target' }] } },
          ],
          4: [
            { id: 'meteor', name: 'Meteor', desc: 'Call down a meteor instead: after 0.9s it lands for 380% damage in 7m and leaves a firestorm for 4s that deals 80% damage per second.', mods: { set: { kind: 'zone', zone: 'firestorm', range: 42, r: 7, delay: 0.9, dmg: 3.8, endOnLand: true, dur: 4, dps: 0.8 }, with: { roll: { set: { drift: 4, dur: 6 } }, line: { set: { delay: 0.5 } }, implode: { add: { r: 2 } } } } },
            { id: 'barrage', name: 'Barrage', desc: 'Throw 4 fireballs in a loose spray, each at 50% damage.', mods: { set: { burst: 4, burstGap: 0.14, scatter: 9 }, mul: { dmg: 0.5 } } },
            { id: 'chain', name: 'Chain Detonation', desc: 'Everyone caught in the blast goes off like a second bomb 0.4s later: 170% damage in 4.5m, two per enemy at most. Kills ready another Fireball.', mods: { onHit: [{ do: 'later', after: 0.4, then: [{ do: 'explode', r: 4.5, dmg: 1.7, cap: 2, fx: 'fire_burst' }] }], onKill: [{ do: 'charge', slot: 'self' }] } },
          ],
        },
      },
      {
        id: 'cinder_sunlance', name: 'Sunlance', slot: 1, cd: 7.5, charges: 1, kind: 'hitscan', unlock: 'cinder_ach1',
        desc: 'After 0.45s, fire an instant ray for 270% damage, and up to 40% more at long range.',
        params: { dmg: 2.7, range: 85, windup: 0.45, r: 0.3, bonusFar: 0.4, moveMul: 0.55, lock: 0.2, anim: 'Cast' },
        upgrades: {
          1: [
            { id: 'steady', name: 'Steady Hands', desc: 'Charge up in 0.18s instead of 0.45s and keep your full walking speed while aiming.', mods: { set: { windup: 0.18, moveMul: 1 }, with: { dawn: { set: { windup: 0.05, moveMul: 0.99 }, mul: { dmg: 1.12 } } } } },
            { id: 'brand', name: 'Branding Light', desc: 'Brands whoever it hits for 6s. Your next 3 primary hits on them flare up for 40% extra damage each.', mods: { onHit: [{ do: 'mark', id: 'brand', n: 3, max: 3, dur: 6 }], other: { slot: 0, onHit: [{ do: 'dmg', dmg: 0.4, use: 'brand', tcd: 0.15 }] } } },
            { id: 'after', name: 'Afterglow', desc: 'Sets the target burning for 4s. The further the light travelled the hotter it burns: 35% damage per second up close, up to 105% at 40m.', mods: { onHit: [{ do: 'status', id: 'burn', dur: 4, power: 0.35, scale: 'far', top: 3 }] } },
          ],
          2: [
            { id: 'prism', name: 'Prism', desc: 'Splits into three rays that start apart and meet exactly at your aim point, each at 45% damage.', mods: { set: { count: 3, focus: 1.6 }, mul: { dmg: 0.45 } } },
            { id: 'through', name: 'Through and Through', desc: 'Passes through every enemy in line, hitting each one 20% harder than the last, and heals you for 50% of the damage.', mods: { set: { pierce: 20, pierceRamp: 0.2 }, add: { lifesteal: 0.5 } } },
            { id: 'nail', name: 'Pin of Light', desc: 'Nails its target to the spot, even in the middle of a leap or dash: rooted for 0.5s up close, up to 1s at 40m.', mods: { onHit: [{ do: 'halt' }, { do: 'status', id: 'root', dur: 0.5, scale: 'far', top: 2 }] } },
          ],
          3: [
            { id: 'flare', name: 'Solar Flare', desc: 'The first enemy hit bursts for 150% damage in 5m, blinding those nearby into dealing 30% less damage for 3s.', mods: { onHit: [{ do: 'explode', r: 5, dmg: 1.5, fx: 'fire_burst', perCast: 1, onHit: [{ do: 'status', id: 'weak', dur: 3, power: 0.3 }] }] } },
            { id: 'mercy', name: 'Mercy Stroke', desc: 'Deals 1.5% more damage for every 1% of health its target is missing. A kill takes 3s off all your other cooldowns.', mods: { add: { bonusLow: 1.5 }, onKill: [{ do: 'cd', slot: 'others', sec: 3 }] } },
            { id: 'twin', name: 'Twin Suns', desc: 'Press again within 2.5s for a second, quick ray at 80% damage. If it strikes where the first one did, the light bursts for 160% damage in 4m.', mods: { set: { follow: { window: 2.5, mul: { dmg: 0.8 }, min: { windup: 0.05, lock: 0.1 }, onEnd: [{ do: 'explode', r: 4, dmg: 1.6, fx: 'fire_burst', if: 'spot', perCast: 1 }] } }, with: { dawn: { set: { 'follow.window': 5 } } } } },
          ],
          4: [
            { id: 'orbital', name: 'Eye of Noon', desc: 'A pillar of sun strikes the first enemy hit, or the spot where the ray ends: 300% damage in 5m after 0.5s, then 120% damage per second for 3s.', mods: { onEnd: [{ do: 'zone', zone: 'firestorm', r: 5, delay: 0.5, dur: 3, dps: 1.2, dmg: 3, perCast: 1 }] } },
            { id: 'dawn', name: 'Dawnbreaker', desc: 'Hold to sweep a sunbeam through everything within 45m for up to 2.4s: 440% damage per second. Let go early and you get back most of the unused cooldown.', mods: { set: { kind: 'beam', dur: 2.4, tick: 0.165, dmg: 0.725, range: 45, r: 0.7, pierce: 20, windup: 0.2, bonusFar: 0, moveMul: 0.9, fx: 'beam_fire', proc: 0.5 } } },
            { id: 'noon', name: "Assassin's Noon", desc: 'Deals 30% more damage. Kills ready Sunlance again and make the next one 60% stronger. Every hit gives back 3s of its cooldown, 4.5s from 25m or further.', mods: { mul: { dmg: 1.3 }, onHit: [{ do: 'cd', slot: 'self', sec: 3, icd: 0.5 }, { do: 'cd', slot: 'self', sec: 1.5, if: 'far', icd: 0.5 }], onKill: [{ do: 'charge', slot: 'self' }, { do: 'empower', slot: 'self', mul: 1.6, n: 1, dur: 8 }] } },
          ],
        },
      },
    ],
    [
      {
        id: 'cinder_flamestep', name: 'Flamestep', slot: 2, cd: 7.5, charges: 1, kind: 'blink',
        desc: 'Vanish and reappear 11.5m away in the direction you are moving, or towards your aim if you stand still. Leaves a fire for 3s: 50% damage per second, and it ignites.',
        params: { range: 11.5, dir: 'move', onCast: [{ do: 'zone', zone: 'fire', r: 3, dur: 3, dps: 0.5, onTick: KINDLES }] },
        upgrades: {
          1: [
            { id: 'goodbye', name: 'Parting Gift', desc: 'Explode as you leave: 130% damage in 4m, throwing enemies back.', mods: { onCast: [{ do: 'explode', r: 4, dmg: 1.3, knock: 8, fx: 'fire_burst' }] } },
            { id: 'heat', name: 'Heat Haze', desc: 'Arrive in shimmering air: 25% speed for 3s, and the first projectile that would hit you in that time burns up.', mods: { onEnd: [{ do: 'buff', id: 'haste', dur: 3, power: 0.25 }, { do: 'ward', dur: 3, r: 1.8, n: 1 }] } },
            { id: 'cauter', name: 'Cauterise', desc: 'Heal 12% of maximum health and burn away every harmful effect on you, healing another 5% for each.', mods: { onEnd: [{ do: 'heal', pct: 0.12 }, { do: 'cleanse', pct: 0.05 }] } },
          ],
          2: [
            { id: 'two', name: 'Two Steps', desc: 'Press again within 3s to step back to where you started. The fire you left there erupts for 110% damage in 4.5m.', mods: { set: { follow: { window: 3, set: { back: true }, onEnd: [{ do: 'explode', r: 4.5, dmg: 1.1, knock: 6, fx: 'fire_burst' }] } } } },
            { id: 'smoke', name: 'Up in Smoke', desc: 'Reappear invisible for 2s, until you attack. An attack from the smoke deals 70% more damage.', mods: { onEnd: [{ do: 'buff', id: 'stealth', dur: 2, ambush: 0.7 }] } },
            { id: 'land', name: 'Hot Pursuit', desc: 'For 3s after you arrive, your primary attacks deal 35% more damage and their hits bring your next Flamestep 0.5s closer, up to three times a second.', mods: { onEnd: [{ do: 'empower', slot: 0, mul: 1.35, n: 99, dur: 3 }, { do: 'imbue', slot: 0, dur: 3, onHit: [{ do: 'cd', slot: 2, sec: 0.5, icd: 0.33 }] }] } },
          ],
          3: [
            { id: 'effigy', name: 'Burning Effigy', desc: 'Leave a decoy for 4s that monsters attack. It explodes for 230% damage in 5m when it breaks or fades.', mods: { onCast: [{ do: 'deploy', deploy: 'decoy', hp: 5, dur: 4, height: 1.8, taunt: true, onEnd: [{ do: 'explode', r: 5, dmg: 2.3, fx: 'fire_burst' }] }] } },
            { id: 'focus', name: 'Spark of Focus', desc: 'Your next attack within 5s, basic ones included, passes through 5 enemies and deals 200% extra damage to the first one it hits.', mods: { onEnd: [{ do: 'empower', slot: 'any', mul: 1, flat: 2, n: 1, dur: 5, pierce: 5 }] } },
            { id: 'far', name: 'Far Horizon', desc: 'Travel 8m further, straight through walls and rocks, and leave a second fire where you arrive.', mods: { add: { range: 8 }, set: { phase: true }, onEnd: [{ do: 'zone', zone: 'fire', r: 3, dur: 3, dps: 0.5, onTick: KINDLES }], with: { comet: { add: { dist: 8 }, set: { dur: 0.55 } } } } },
          ],
          4: [
            { id: 'swarm', name: 'Firefly Swarm', desc: 'Release 4 fireflies where you leave and 4 where you arrive. They hunt enemies within 18m for 75% damage each.', mods: { onCast: [{ do: 'shards', projectile: 'ember', count: 4, dmg: 0.75, homing: 9, speed: 20, range: 42, arm: 0.35, up: 0.7, cap: 0 }], onEnd: [{ do: 'shards', projectile: 'ember', count: 4, dmg: 0.75, homing: 9, speed: 20, range: 42, arm: 0.35, up: 0.7, cap: 0 }] } },
            { id: 'comet', name: 'Comet Trail', desc: 'Become a comet: rush 16m through enemies towards your aim for 240% damage and leave a burning trail for 3s that deals 60% damage per second.', mods: { set: { kind: 'dash', dist: 15, dur: 0.4, dir: 'aim', hitR: 2, dmg: 2.4, trail: { zone: 'fire', r: 2.4, dur: 3, dps: 0.6, onTick: KINDLES } } } },
            { id: 'time', name: 'Borrowed Time', desc: 'Your secondary is ready again and your special recharges 5s sooner.', mods: { onEnd: [{ do: 'charge', slot: 1 }, { do: 'cd', slot: 3, sec: 5 }] } },
          ],
        },
      },
      {
        id: 'cinder_phoenix', name: 'Phoenix Dive', slot: 2, cd: 8.5, charges: 1, kind: 'leap', unlock: 'cinder_ach2',
        desc: 'Soar up to 14m for 0.75s and dive down in flames: 190% damage in 4m, throwing enemies about 4m away from you. Heals 10% of maximum health.',
        params: { dist: 14, dur: 0.75, r: 4, landDmg: 1.9, knock: 16, knockUp: 7, onEnd: [{ do: 'heal', pct: 0.1 }] },
        upgrades: {
          1: [
            { id: 'feathers', name: 'Warm Feathers', desc: 'Land in a drift of glowing feathers. For 4s, you and allies within 4m of it heal 150% of your base damage each second.', mods: { onEnd: [{ do: 'zone', zone: 'sanctuary', r: 4, dur: 4, heal: 1.5 }] } },
            { id: 'wings', name: 'Shedding Fire', desc: 'Rain fire below your flight path: patches that deal 70% damage per second for 3s.', mods: { set: { trail: { zone: 'fire', r: 2.2, dur: 3, dps: 0.7 } } } },
            { id: 'brand', name: 'Branding Dive', desc: 'Enemies hit burn for 60% damage per second over 4s. Those already burning flare up at once for 110% damage.', mods: { onHit: [{ do: 'explode', r: 1.5, dmg: 1.1, cap: 1, fx: 'fire_burst', if: 'burn' }, { do: 'status', id: 'burn', dur: 4, power: 0.6 }] } },
          ],
          2: [
            { id: 'again', name: 'Second Flight', desc: 'Press again within 3s, even in mid-air, to change direction and fly on. A dive from the second flight reaches 1.5m further.', mods: { set: { follow: { window: 3, air: true, add: { r: 1.5 } } } } },
            { id: 'talons', name: 'Talons', desc: 'Grab the nearest enemy within 6m as you take off and carry it to where you land. The landing stuns it for 1.1s and others for 0.4s.', mods: { set: { grab: 6 }, onHit: [{ do: 'status', id: 'stun', dur: 1.1, if: 'carried' }, { do: 'status', id: 'stun', dur: 0.4, if: 'loose' }] } },
            { id: 'thermal', name: 'Thermals', desc: 'Fly 7m further. Primary attacks come back 40% faster for 4s after landing.', mods: { add: { dist: 7, dur: 0.15 }, onEnd: [{ do: 'buff', id: 'swift', dur: 4, power: 0.4 }] } },
          ],
          3: [
            { id: 'ash', name: 'Ash Cloud', desc: 'Land in a cloud of ash for 5s. Enemies inside are slowed by 40% and deal 25% less damage.', mods: { onEnd: [{ do: 'zone', zone: 'smoke', r: 5.5, dur: 5, onTick: [{ do: 'status', id: 'chill', dur: 0.8, power: 0.4 }, { do: 'status', id: 'weak', dur: 0.8, power: 0.25 }] }] } },
            { id: 'shell', name: 'Eggshell', desc: 'You cannot be hurt in the air, and take off with a barrier worth 12% of maximum health.', mods: { set: { invuln: 0.85 }, onCast: [{ do: 'barrier', pct: 0.12 }] } },
            { id: 'prey', name: 'Bird of Prey', desc: 'Diving on a burning enemy deals 100% more damage and gives back half the cooldown. A kill readies the dive at once.', mods: { set: { 'bonus.burn': 1 }, onHit: [{ do: 'cd', slot: 'self', frac: 0.5, if: 'burn', icd: 1 }], onKill: [{ do: 'charge', slot: 'self' }] } },
          ],
          4: [
            { id: 'rebirth', name: 'Rebirth', desc: 'Landing heals 10% of maximum health, or 35% if you are below 40% health.', mods: { onEnd: [{ do: 'heal', pct: 0.25, if: 'selfLow' }, { do: 'heal', pct: 0.1 }] } },
            { id: 'nova', name: 'Falling Sun', desc: 'The landing reaches 8m and deals 340% damage.', mods: { set: { r: 8, landDmg: 3.4, knock: 8, knockUp: 6 } } },
            { id: 'flock', name: 'The Flock', desc: 'Seven burning birds rise from the landing and hunt for 80% damage each, three per enemy at most. Every bird then flies back and heals you for 2% of maximum health.', mods: { onEnd: [{ do: 'shards', projectile: 'ember', count: 7, dmg: 0.8, homing: 8, speed: 22, range: 34, arm: 0.35, up: 1.1, cap: 3, returns: true, onCatch: [{ do: 'heal', pct: 0.02 }] }] } },
          ],
        },
      },
    ],
    [
      {
        id: 'cinder_firestorm', name: 'Firestorm', slot: 3, cd: 25, charges: 1, kind: 'zone',
        desc: 'Call a firestorm up to 38m away: 60% damage as it lands, then 95% damage per second within 7m for 6s, and it ignites. It drifts slowly towards your aim point.',
        params: { zone: 'firestorm', range: 38, r: 7, delay: 0.7, dur: 6, tick: 0.5, dmg: 0.6, dps: 0.95, drift: 2, anim: 'Cast', lock: 0.4, onTick: [{ do: 'status', id: 'burn', dur: 2, power: 0.2 }] },
        upgrades: {
          1: [
            { id: 'draught', name: 'Rising Draught', desc: 'The landing sucks everyone inside up to 4m towards the centre, and the storm drags them on by 1m a second. In the inner 3m it burns 35% hotter.', mods: { set: { knock: -10, pull: 6, core: 0.35 } } },
            { id: 'choke', name: 'Choking Smoke', desc: 'The smoke swallows enemy projectiles that fly into the storm. Enemies inside deal 20% less damage until 3s after they get out.', mods: { set: { blocks: true }, onTick: [{ do: 'status', id: 'weak', dur: 3, power: 0.2 }] } },
            { id: 'stoked', name: 'Stoked', desc: 'Casting it stokes you for 7s: primary attacks come back 30% faster while one enemy near you burns, up to 55% with four.', mods: { onCast: [{ do: 'buff', id: 'swift', dur: 7, power: 0.3 }], onTick: [{ do: 'buff', id: 'swift', dur: 2, power: 0.3, scale: 'burning', top: 1.84, icd: 0.5 }] } },
          ],
          2: [
            { id: 'three', name: 'Three Fronts', desc: 'Three storms of 5m stand in a triangle around the spot, each at 80% strength. Where they overlap, two of them burn at once.', mods: { set: { strikes: 3, strikeGap: 0.1, ring: 3.2, r: 5, stack: 2 }, mul: { dps: 0.8, dmg: 0.8 }, with: { eye: { set: { strikes: 1, r: 9, ring: 0 }, mul: { dps: 1.25, dmg: 1.25 } } } } },
            { id: 'tar', name: 'Boiling Tar', desc: 'The storm melts the ground to tar that sticks: until 2.5s after leaving it, enemies are 20% slower and burn for 30% damage per second.', mods: { onTick: [{ do: 'status', id: 'chill', dur: 2.5, power: 0.2 }, { do: 'status', id: 'burn', dur: 2.5, power: 0.3 }] } },
            { id: 'furnace', name: 'Soul Furnace', desc: 'Every enemy in the storm feeds you: heal 45% of your base damage per second for each, counting up to 4.', mods: { onTick: [{ do: 'heal', heal: 0.225, atOnce: 4 }] } },
          ],
          3: [
            { id: 'eye', name: 'Eye of the Storm', desc: 'One storm forms around you, moves with you and burns 50% hotter. While you wear it you take 25% less damage.', mods: { set: { range: 0, withYou: true, delay: 0.2 }, mul: { dps: 1.5 }, onCast: [{ do: 'buff', id: 'armor', dur: 6, power: 0.25 }] } },
            { id: 'finale', name: 'Finale', desc: 'As it burns, the storm tightens from 7m to 4m and drags enemies in with it. It ends in an explosion for 340% damage in 8m.', mods: { add: { grow: -3, pull: 5 }, onEnd: [{ do: 'explode', r: 8, dmg: 3.4, knock: 8, fx: 'fire_burst' }] } },
            { id: 'crem', name: 'Crematorium', desc: 'While the storm burns anyone, your secondary recharges three times as fast and the storm twice as fast. A kill in the storm readies the secondary and saves another 5s on the storm.', mods: { onTick: [{ do: 'cd', slot: 1, sec: 1, icd: 0.5 }, { do: 'cd', slot: 'self', sec: 0.5, icd: 0.5 }], onKill: [{ do: 'charge', slot: 1 }, { do: 'cd', slot: 'self', sec: 5 }] } },
          ],
          4: [
            { id: 'world', name: 'World on Fire', desc: 'The fire spreads for as long as it burns, 7m further by the end. It lasts 8s and burns 60% hotter.', mods: { add: { grow: 7, dur: 2 }, mul: { dps: 1.6 } } },
            { id: 'thunder', name: 'Dry Thunder', desc: 'Every second, lightning strikes an enemy inside the storm for 90% damage and jumps on to up to 3 more within 9m.', mods: { onTick: [{ do: 'chain', dmg: 0.9, jumps: 4, r: 9, icd: 1, self: true }] } },
            { id: 'rolling', name: 'Rolling Front', desc: 'Two more storms follow at 2s intervals wherever you are aiming, at 65% power.', mods: { set: { echo: 2, echoDelay: 2, echoMul: 0.65 } } },
          ],
        },
      },
      {
        id: 'cinder_pyreheart', name: 'Pyreheart', slot: 3, cd: 27, charges: 1, kind: 'buff', unlock: 'cinder_ach3',
        desc: 'Ignite yourself for 8s: enemies within 6m take 85% damage per second and burn, and your primary attacks come back 35% faster.',
        params: { dur: 8, r: 6, pulse: 0.5, dps: 0.85, fx: 'fire_burst', onCast: [{ do: 'buff', id: 'swift', dur: 8, power: 0.35 }], onTick: [{ do: 'status', id: 'burn', dur: 2, power: 0.2 }] },
        upgrades: {
          1: [
            { id: 'stoke', name: 'Running Hot', desc: 'Move 25% faster while ignited, and your utility recharges twice as fast.', mods: { onCast: [{ do: 'buff', id: 'haste', dur: 8, power: 0.25 }], onPulse: [{ do: 'cd', slot: 2, sec: 0.5 }] } },
            { id: 'blood', name: 'Warm Blood', desc: 'Heal 35% of your base damage per second for each enemy in your flames, counting up to 3.', mods: { onTick: [{ do: 'heal', heal: 0.175, atOnce: 3 }] } },
            { id: 'bonfire', name: 'Bonfire', desc: 'The flames grow from 6m to 11m while you burn, and deal 35% more damage within 4m of you.', mods: { add: { grow: 5, bonusClose: 0.35 }, set: { closeR: 4 } } },
          ],
          2: [
            { id: 'shield', name: 'Shield of Flame', desc: 'Ignite with a barrier worth 9% of maximum health. Every 2s the flames burn up a projectile that comes within 2.5m of you.', mods: { onCast: [{ do: 'barrier', pct: 0.09 }], onPulse: [{ do: 'ward', dur: 2.1, r: 2.5, n: 1, icd: 2 }] } },
            { id: 'spit', name: 'Spitting Fire', desc: 'Once a second the flames spit a seeking ember at the nearest enemy within 20m for 50% damage.', mods: { onPulse: [{ do: 'shards', projectile: 'ember', count: 1, dmg: 0.5, homing: 9, speed: 26, range: 22, aim: 'nearest', icd: 1 }] } },
            { id: 'moths', name: 'Moths', desc: 'Enemies near you are drawn towards the flame by nearly 1m a second and slowed by 30%.', mods: { onTick: [{ do: 'pull', v: 5 }, { do: 'status', id: 'chill', dur: 0.8, power: 0.3 }] } },
          ],
          3: [
            { id: 'burnout', name: 'Burnout', desc: 'Press again, or let the fire die, to explode in 8m: 200% damage at once, up to 500% the longer you have burned.', mods: { set: { press: true, endR: 8, endDmg: 2, endTop: 2.5, endBy: 'held', endKnock: 8, endFx: 'fire_burst' } } },
            { id: 'fed', name: 'Fed by Fire', desc: 'Your flames are 25% hotter and last up to 4s longer: they burn down half as fast while an enemy stands in them. Kills with them heal 12% of maximum health and grant 30% damage for 6s.', mods: { mul: { dps: 1.25 }, onTick: [{ do: 'prolong', sec: 0.25, max: 4, icd: 0.5 }], onKill: [{ do: 'heal', pct: 0.12 }, { do: 'buff', id: 'power', dur: 6, power: 0.3 }] } },
            { id: 'overheat', name: 'Overheat', desc: 'Your secondary is ready again at once, and for the first 4s everything you do deals 25% more damage.', mods: { onCast: [{ do: 'charge', slot: 1 }, { do: 'buff', id: 'power', dur: 4, power: 0.25 }] } },
          ],
          4: [
            { id: 'avatar', name: 'Ash Avatar', desc: 'While ignited, every primary attack is thrown a second time at 45% power, and harmful effects on you are burnt away twice a second.', mods: { onCast: [{ do: 'double', slot: 0, dur: 0, mul: 0.45 }], onPulse: [{ do: 'cleanse' }] } },
            { id: 'unburnt', name: 'The Unburnt', desc: 'When the fire dies, heal 8% of maximum health and take no damage for 0.5s. A blow that would kill you while ignited puts the fire out instead.', mods: { set: { saves: true }, onEnd: [{ do: 'heal', pct: 0.08 }, { do: 'buff', id: 'invuln', dur: 0.5 }] } },
            { id: 'pyre', name: 'Chain Pyre', desc: 'Every 2s each burning enemy near you flares up: its burn goes off for about 120% damage in 3m. One enemy is caught by two flares at most.', mods: { onTick: [{ do: 'detonate', id: 'burn', dmg: 0.65, r: 3, icd: 2, all: true, cap: 2 }] } },
          ],
        },
      },
    ],
  ],
  mastery: {
    id: 'cinder_mastery', name: 'Funeral Pyre',
    desc: 'You have 8% more critical chance, and critical hits ignite for 40% damage per second over 3s. Enemies that die burning explode for 100% damage in 5m and take 2s off your secondary.',
    stats: { crit: 0.08 },
    on: {
      kill: [{ do: 'explode', r: 5, dmg: 1, fx: 'fire_burst', if: 'burn' }, { do: 'cd', slot: 1, sec: 2, if: 'burn' }],
      crit: [{ do: 'status', id: 'burn', dur: 3, power: 0.4 }],
    },
  },
};
