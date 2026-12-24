// Cinder: the fire mage. Sets things alight from range, then cashes the flames in. Fragile, so position is everything.
// Vocabulary: see the comment at the top of server/game/abilities.js.
export default {
  id: 'cinder', name: 'Cinder', title: 'The Last Spark', desc: 'Burns bright, burns quick, and leaves nothing standing.',
  hp: 150, speed: 7, damage: 13,
  abilities: [
    [
      {
        id: 'cinder_bolt', name: 'Ember Bolt', slot: 0, cd: 0.55, charges: 1, kind: 'projectile',
        desc: 'Flick a bolt for 95% damage that sets its target burning for 20% damage per second over 3s.',
        params: { projectile: 'firebolt', dmg: 0.95, speed: 50, range: 55, r: 0.3, lock: 0.15, onHit: [{ do: 'status', id: 'burn', dur: 3, power: 0.2 }] },
        upgrades: {
          1: [
            { id: 'split', name: 'Split Flame', desc: 'Throw a fan of three bolts, each at 50% damage. Deadly up close.', mods: { set: { count: 3, spread: 11 }, mul: { dmg: 0.5 } } },
            { id: 'kindle', name: 'Kindling', desc: 'Bolts deal 35% more damage to enemies that are already burning.', mods: { add: { 'bonus.burn': 0.35 } } },
            { id: 'skip', name: 'Skipping Spark', desc: 'The bolt jumps to another enemy within 12m.', mods: { set: { ricochet: 1 } } },
          ],
          2: [
            { id: 'seek', name: 'Hungry Embers', desc: 'Bolts curve towards enemies, but fly 25% slower.', mods: { set: { homing: 6 }, mul: { speed: 0.75 } } },
            { id: 'flash', name: 'Flashpoint', desc: 'Every 4th hit explodes for 110% damage in 3.5m.', mods: { onHit: [{ do: 'explode', r: 3.5, dmg: 1.1, fx: 'fire_burst', every: 4 }] } },
            { id: 'pierce', name: 'White-hot Core', desc: 'Bolts burn straight through 2 enemies.', mods: { set: { pierce: 2 } } },
          ],
          3: [
            { id: 'cash', name: 'Cash In', desc: 'Every 5th hit consumes the burn, dealing 45% damage per second left on it in 3m.', mods: { onHit: [{ do: 'detonate', id: 'burn', dmg: 0.45, r: 3, every: 5 }] } },
            { id: 'litter', name: 'Scattered Coals', desc: 'Once a second, a bolt leaves a patch of fire where it lands: 50% damage per second for 2.5s.', mods: { onEnd: [{ do: 'zone', zone: 'fire', r: 2.2, dur: 2.5, dps: 0.5, icd: 1 }] } },
            { id: 'fever', name: 'Fever Pitch', desc: 'Hitting a burning enemy makes your bolts come back 45% faster for 2s.', mods: { onHit: [{ do: 'buff', id: 'swift', dur: 2, power: 0.45, if: 'burn' }] } },
          ],
          4: [
            { id: 'sunburst', name: 'Sunburst', desc: 'Every bolt bursts into 5 sparks that fly on for 45% damage each.', mods: { set: { split: 5, splitDmg: 0.45 } } },
            { id: 'rapid', name: 'Rapid Ignition', desc: 'Fire three bolts in quick succession instead of one, each at 60% damage.', mods: { set: { burst: 3, burstGap: 0.08 }, mul: { dmg: 0.6 } } },
            { id: 'ever', name: 'Everflame', desc: 'Kills release 5 seeking fireballs for 90% damage and spread the burn to enemies within 8m.', mods: { onKill: [{ do: 'spread', id: 'burn', r: 8 }, { do: 'shards', projectile: 'fireball', count: 5, dmg: 0.9, homing: 8, speed: 24, range: 32 }] } },
          ],
        },
      },
      {
        id: 'cinder_flamelash', name: 'Flame Breath', slot: 0, cd: 0.2, charges: 1, kind: 'cone', unlock: 'cinder_ach0',
        desc: 'Hold to pour fire over everything within 8.5m, 5 times a second, for 32% damage plus a 15% per second burn.',
        params: { dmg: 0.32, range: 8.5, arc: 40, lock: 0.1, proc: 0.4, moveMul: 0.85, fx: 'cone_fire', onHit: [{ do: 'status', id: 'burn', dur: 2.5, power: 0.15 }] },
        upgrades: {
          1: [
            { id: 'tongue', name: 'Long Tongue', desc: 'The flames reach 4.5m further, but narrow to 24 degrees.', mods: { add: { range: 4.5 }, set: { arc: 24 } } },
            { id: 'near', name: 'Too Close', desc: 'Enemies within 5m take 40% more damage.', mods: { add: { bonusClose: 0.4 } } },
            { id: 'walk', name: 'Firewalker', desc: 'Hitting anything gives you 25% speed for 1.5s.', mods: { onHit: [{ do: 'buff', id: 'haste', dur: 1.5, power: 0.25 }] } },
          ],
          2: [
            { id: 'melt', name: 'Melt', desc: 'Enemies in the flames take 18% more damage from everyone for 2s.', mods: { onHit: [{ do: 'status', id: 'vuln', dur: 2, power: 0.18 }] } },
            { id: 'leap', name: 'Leaping Flames', desc: 'Every 9th hit arcs to 3 more enemies for 70% damage.', mods: { onHit: [{ do: 'chain', dmg: 0.7, jumps: 3, r: 10, every: 9 }] } },
            { id: 'drink', name: 'Drink the Fire', desc: 'Heal for 11% of the damage your flames deal.', mods: { add: { lifesteal: 0.11 } } },
          ],
          3: [
            { id: 'wide', name: 'Furnace Door', desc: 'The flames spread to a 110 degree wall of fire and shove enemies back.', mods: { set: { arc: 110, knock: 2.5 } } },
            { id: 'white', name: 'White Heat', desc: 'Every further hit on the same enemy deals 6% more, up to 72%. Fades 3s after you last hit it.', mods: { add: { ramp: 0.06 }, set: { rampMax: 12 } } },
            { id: 'scorch', name: 'Scorched Earth', desc: 'The ground ahead catches fire for 3s, dealing 65% damage per second.', mods: { onEnd: [{ do: 'zone', zone: 'fire', r: 2.8, dur: 3, dps: 0.65, icd: 0.9 }] } },
          ],
          4: [
            { id: 'blue', name: 'Blue Flame', desc: 'Your breath becomes a cutting beam: 26m reach, passing through everything, for 50% damage per hit.', mods: { set: { kind: 'beam', range: 26, r: 0.5, dur: 4, tick: 0.2, dmg: 0.5, pierce: 9, fx: 'beam_fire', moveMul: 0.8 } } },
            { id: 'wild', name: 'Wildfire', desc: 'Burning jumps to enemies within 6m of your target. Kills explode for 200% damage in 5m.', mods: { onHit: [{ do: 'spread', id: 'burn', r: 6, icd: 0.5 }], onKill: [{ do: 'explode', r: 5, dmg: 2, fx: 'fire_burst' }] } },
            { id: 'hiccup', name: "Dragon's Hiccup", desc: 'Every 8th breath also coughs up a fireball that explodes for 190% damage in 4m.', mods: { onCast: [{ do: 'shards', projectile: 'fireball', count: 1, dmg: 1.9, splash: 4, speed: 30, range: 28, aim: 'forward', every: 8 }] } },
          ],
        },
      },
    ],
    [
      {
        id: 'cinder_fireball', name: 'Fireball', slot: 1, cd: 6.5, charges: 1, kind: 'projectile',
        desc: 'Lob a fireball that explodes for 210% damage in 4m and burns for 40% damage per second over 4s.',
        params: { projectile: 'fireball', dmg: 2.1, speed: 32, range: 48, r: 0.45, gravity: 9, splash: 4, lock: 0.3, anim: 'Attack2', onHit: [{ do: 'status', id: 'burn', dur: 4, power: 0.4 }] },
        upgrades: {
          1: [
            { id: 'line', name: 'Line Drive', desc: 'Flies flat and twice as fast, with 30% more critical chance.', mods: { set: { gravity: 0 }, mul: { speed: 2 }, add: { critAdd: 0.3 } } },
            { id: 'slag', name: 'Slag', desc: 'Leaves a pool of fire for 4s that deals 60% damage per second.', mods: { onEnd: [{ do: 'zone', zone: 'fire', r: 4, dur: 4, dps: 0.6 }] } },
            { id: 'concuss', name: 'Concussive Blast', desc: 'The explosion throws enemies away and high into the air.', mods: { set: { knock: 13, knockUp: 8 } } },
          ],
          2: [
            { id: 'cluster', name: 'Cluster Ember', desc: 'The explosion scatters 6 embers that burst 4m further out for 50% damage in 2.2m.', mods: { onEnd: [{ do: 'shards', projectile: 'ember', count: 6, dmg: 0.5, speed: 16, range: 4, splash: 2.2 }] } },
            { id: 'twice', name: 'Two in Hand', desc: '+1 charge.', mods: { add: { charges: 1 } } },
            { id: 'opener', name: 'Grand Opening', desc: 'Deals 70% more damage to enemies above 90% health.', mods: { add: { bonusFull: 0.7 } } },
          ],
          3: [
            { id: 'roll', name: 'Rolling Inferno', desc: 'Burns through up to 6 enemies and leaves a trail of fire that deals 80% damage per second.', mods: { set: { pierce: 6, gravity: 0, trail: { zone: 'fire', r: 2.2, dur: 3, dps: 0.8 } } } },
            { id: 'implode', name: 'Implosion', desc: 'Explodes 2m wider and sucks enemies to the centre instead.', mods: { add: { splash: 2 }, set: { knock: -13, knockUp: 2 } } },
            { id: 'combust', name: 'Combustion', desc: 'Burning enemies hit lose the burn at once and take 50% damage for every second it had left.', mods: { onHit: [{ do: 'detonate', id: 'burn', dmg: 0.5 }] } },
          ],
          4: [
            { id: 'meteor', name: 'Meteor', desc: 'Call down a meteor instead: after 0.9s it lands for 450% damage in 7m and leaves a firestorm for 4s.', mods: { set: { kind: 'zone', zone: 'firestorm', range: 42, r: 7, delay: 0.9, dmg: 4.5, dur: 4, dps: 0.8 } } },
            { id: 'barrage', name: 'Barrage', desc: 'Throw 4 fireballs in a loose spray, each at 50% damage.', mods: { set: { burst: 4, burstGap: 0.14, scatter: 9 }, mul: { dmg: 0.5 } } },
            { id: 'chain', name: 'Chain Detonation', desc: 'Enemies it kills explode for 220% damage in 6m, and the kill readies another Fireball.', mods: { onKill: [{ do: 'explode', r: 6, dmg: 2.2, fx: 'fire_burst' }, { do: 'charge', slot: 'self' }] } },
          ],
        },
      },
      {
        id: 'cinder_sunlance', name: 'Sunlance', slot: 1, cd: 7.5, charges: 1, kind: 'hitscan', unlock: 'cinder_ach1',
        desc: 'After 0.45s, fire an instant ray for 270% damage, and up to 40% more at long range.',
        params: { dmg: 2.7, range: 85, windup: 0.45, r: 0.3, bonusFar: 0.4, moveMul: 0.55, lock: 0.2, anim: 'Cast' },
        upgrades: {
          1: [
            { id: 'steady', name: 'Steady Hands', desc: 'Charge up in 0.18s and keep your full speed while doing it.', mods: { set: { windup: 0.18, moveMul: 1 } } },
            { id: 'brand', name: 'Branding Light', desc: 'Whoever is hit takes 22% more damage from everyone for 5s.', mods: { onHit: [{ do: 'status', id: 'vuln', dur: 5, power: 0.22 }] } },
            { id: 'after', name: 'Afterglow', desc: 'Sets the target burning for 70% damage per second over 4s.', mods: { onHit: [{ do: 'status', id: 'burn', dur: 4, power: 0.7 }] } },
          ],
          2: [
            { id: 'prism', name: 'Prism', desc: 'Splits into three rays in a narrow fan, each at 55% damage.', mods: { set: { count: 3, spread: 9 }, mul: { dmg: 0.55 } } },
            { id: 'through', name: 'Through and Through', desc: 'Passes through every enemy in line and heals you for 14% of the damage.', mods: { set: { pierce: 20 }, add: { lifesteal: 0.14 } } },
            { id: 'nail', name: 'Pin of Light', desc: 'Roots whoever it hits for 1.1s.', mods: { onHit: [{ do: 'status', id: 'root', dur: 1.1 }] } },
          ],
          3: [
            { id: 'flare', name: 'Solar Flare', desc: 'The target bursts for 150% damage in 5m, blinding those nearby into dealing 30% less damage for 3s.', mods: { onHit: [{ do: 'explode', r: 5, dmg: 1.5, fx: 'fire_burst', onHit: [{ do: 'status', id: 'weak', dur: 3, power: 0.3 }] }] } },
            { id: 'mercy', name: 'Mercy Stroke', desc: 'Deals twice the damage to enemies below 35% health.', mods: { add: { execute: 1 } } },
            { id: 'twin', name: 'Twin Suns', desc: '+1 charge, and each hit takes 2s off your utility.', mods: { add: { charges: 1 }, onHit: [{ do: 'cd', slot: 2, sec: 2 }] } },
          ],
          4: [
            { id: 'orbital', name: 'Eye of Noon', desc: 'Where the ray ends, a pillar of sun strikes for 260% damage in 5m and scorches the ground for 3s.', mods: { onEnd: [{ do: 'zone', zone: 'firestorm', r: 5, delay: 0.5, dur: 3, dps: 0.9, dmg: 2.6 }] } },
            { id: 'dawn', name: 'Dawnbreaker', desc: 'Hold to sweep a continuous sunbeam for 2.4s: 65% damage 6 times a second, through everything within 45m.', mods: { set: { kind: 'beam', dur: 2.4, tick: 0.165, dmg: 0.65, range: 45, r: 0.7, pierce: 20, windup: 0.2, bonusFar: 0, moveMul: 0.6, fx: 'beam_fire', proc: 0.5 } } },
            { id: 'noon', name: "Assassin's Noon", desc: 'Kills ready Sunlance again and make the next one deal 60% more damage.', mods: { onKill: [{ do: 'charge', slot: 'self' }, { do: 'empower', slot: 'self', mul: 1.6, n: 1, dur: 8 }] } },
          ],
        },
      },
    ],
    [
      {
        id: 'cinder_flamestep', name: 'Flamestep', slot: 2, cd: 7.5, charges: 1, kind: 'blink',
        desc: 'Vanish and reappear 10m away, leaving a fire behind that deals 60% damage per second for 3s.',
        params: { range: 10, onCast: [{ do: 'zone', zone: 'fire', r: 3, dur: 3, dps: 0.6 }] },
        upgrades: {
          1: [
            { id: 'goodbye', name: 'Parting Gift', desc: 'Explode as you leave: 130% damage in 4m, throwing enemies back.', mods: { onCast: [{ do: 'explode', r: 4, dmg: 1.3, knock: 8, fx: 'fire_burst' }] } },
            { id: 'heat', name: 'Heat Haze', desc: 'Arrive running: 45% speed for 3s.', mods: { onEnd: [{ do: 'buff', id: 'haste', dur: 3, power: 0.45 }] } },
            { id: 'cauter', name: 'Cauterise', desc: 'Heal 9% of maximum health and shake off harmful effects.', mods: { onEnd: [{ do: 'heal', pct: 0.09 }, { do: 'cleanse' }] } },
          ],
          2: [
            { id: 'two', name: 'Two Steps', desc: '+1 charge.', mods: { add: { charges: 1 } } },
            { id: 'smoke', name: 'Up in Smoke', desc: 'You are invisible for 1.6s after reappearing.', mods: { onEnd: [{ do: 'buff', id: 'stealth', dur: 1.6 }] } },
            { id: 'land', name: 'Hot Landing', desc: 'Arrive in a burst of flame: 160% damage in 4.5m.', mods: { set: { r: 4.5, dmg: 1.6 } } },
          ],
          3: [
            { id: 'effigy', name: 'Burning Effigy', desc: 'Leave a decoy for 4s that monsters attack. It explodes for 230% damage in 5m when it breaks or fades.', mods: { onCast: [{ do: 'deploy', deploy: 'decoy', hp: 5, dur: 4, height: 1.8, taunt: true, onEnd: [{ do: 'explode', r: 5, dmg: 2.3, fx: 'fire_burst' }] }] } },
            { id: 'focus', name: 'Spark of Focus', desc: 'Your next 3 attacks deal 50% more damage.', mods: { onEnd: [{ do: 'empower', slot: 'any', mul: 1.5, n: 3, dur: 5 }] } },
            { id: 'far', name: 'Far Horizon', desc: 'Travel 9m further and take no damage for 0.8s.', mods: { add: { range: 9 }, set: { invuln: 0.8 } } },
          ],
          4: [
            { id: 'swarm', name: 'Firefly Swarm', desc: 'Release 4 homing embers when you leave and 4 when you arrive, for 110% damage each.', mods: { onCast: [{ do: 'shards', projectile: 'ember', count: 4, dmg: 1.1, homing: 8, speed: 24, range: 32 }], onEnd: [{ do: 'shards', projectile: 'ember', count: 4, dmg: 1.1, homing: 8, speed: 24, range: 32 }] } },
            { id: 'comet', name: 'Comet Trail', desc: 'Become a comet: rush 15m through enemies for 200% damage, leaving a burning trail.', mods: { set: { kind: 'dash', dist: 15, dur: 0.4, dir: 'aim', hitR: 2, dmg: 2, invuln: 0.4, trail: { zone: 'fire', r: 2.4, dur: 3, dps: 0.6 } } } },
            { id: 'time', name: 'Borrowed Time', desc: 'Your secondary is ready again and your special recharges 5s sooner.', mods: { onEnd: [{ do: 'charge', slot: 1 }, { do: 'cd', slot: 3, sec: 5 }] } },
          ],
        },
      },
      {
        id: 'cinder_phoenix', name: 'Phoenix Dive', slot: 2, cd: 8.5, charges: 1, kind: 'leap', unlock: 'cinder_ach2',
        desc: 'Soar up to 14m and dive down in flames for 130% damage in 4m.',
        params: { dist: 14, dur: 0.75, r: 4, landDmg: 1.3 },
        upgrades: {
          1: [
            { id: 'feathers', name: 'Warm Feathers', desc: 'Regenerate 130% of your base damage as health each second for 3s after landing.', mods: { onEnd: [{ do: 'buff', id: 'regen', dur: 3, power: 1.3 }] } },
            { id: 'wings', name: 'Shedding Fire', desc: 'Rain fire below your flight path: patches that deal 70% damage per second for 3s.', mods: { set: { trail: { zone: 'fire', r: 2.2, dur: 3, dps: 0.7 } } } },
            { id: 'brand', name: 'Branding Dive', desc: 'Enemies hit burn for 60% damage per second over 4s.', mods: { onHit: [{ do: 'status', id: 'burn', dur: 4, power: 0.6 }] } },
          ],
          2: [
            { id: 'again', name: 'Second Flight', desc: '+1 charge.', mods: { add: { charges: 1 } } },
            { id: 'talons', name: 'Talons', desc: 'The landing stuns for 0.8s.', mods: { onHit: [{ do: 'status', id: 'stun', dur: 0.8 }] } },
            { id: 'thermal', name: 'Thermals', desc: 'Fly 7m further. Primary attacks come back 40% faster for 4s after landing.', mods: { add: { dist: 7, dur: 0.15 }, onEnd: [{ do: 'buff', id: 'swift', dur: 4, power: 0.4 }] } },
          ],
          3: [
            { id: 'ash', name: 'Ash Cloud', desc: 'Land in a cloud of ash for 5s. Enemies inside are slowed by 40% and deal 25% less damage.', mods: { onEnd: [{ do: 'zone', zone: 'smoke', r: 5.5, dur: 5, onTick: [{ do: 'status', id: 'chill', dur: 0.8, power: 0.4 }, { do: 'status', id: 'weak', dur: 0.8, power: 0.25 }] }] } },
            { id: 'shell', name: 'Eggshell', desc: 'You cannot be hurt in the air, and take off with a barrier worth 12% of maximum health.', mods: { set: { invuln: 0.85 }, onCast: [{ do: 'barrier', pct: 0.12 }] } },
            { id: 'prey', name: 'Bird of Prey', desc: 'Deals 80% more damage to enemies below 35% health, and kills ready it again.', mods: { add: { execute: 0.8 }, onKill: [{ do: 'charge', slot: 'self' }] } },
          ],
          4: [
            { id: 'rebirth', name: 'Rebirth', desc: 'Landing heals 10% of maximum health, or 35% if you are below 40% health.', mods: { onEnd: [{ do: 'heal', pct: 0.25, if: 'selfLow' }, { do: 'heal', pct: 0.1 }] } },
            { id: 'nova', name: 'Falling Sun', desc: 'The landing reaches 8m and deals 340% damage.', mods: { set: { r: 8, landDmg: 3.4, knock: 8, knockUp: 6 } } },
            { id: 'flock', name: 'The Flock', desc: 'Seven burning birds scatter from the landing and hunt enemies for 85% damage each.', mods: { onEnd: [{ do: 'shards', projectile: 'ember', count: 7, dmg: 0.85, homing: 8, speed: 22, range: 34 }] } },
          ],
        },
      },
    ],
    [
      {
        id: 'cinder_firestorm', name: 'Firestorm', slot: 3, cd: 25, charges: 1, kind: 'zone',
        desc: 'Call a firestorm up to 38m away. For 6s it burns everything within 7m for 100% damage per second.',
        params: { zone: 'firestorm', range: 38, r: 7, delay: 0.7, dur: 6, tick: 0.5, dps: 1, anim: 'Cast', lock: 0.4, onTick: [{ do: 'status', id: 'burn', dur: 2, power: 0.2 }] },
        upgrades: {
          1: [
            { id: 'draught', name: 'Rising Draught', desc: 'The storm drags enemies towards its centre.', mods: { set: { pull: 6 } } },
            { id: 'choke', name: 'Choking Smoke', desc: 'Enemies inside deal 30% less damage.', mods: { onTick: [{ do: 'status', id: 'weak', dur: 1, power: 0.3 }] } },
            { id: 'stoked', name: 'Stoked', desc: 'Casting it makes your primary attacks come back 45% faster for 7s.', mods: { onCast: [{ do: 'buff', id: 'swift', dur: 7, power: 0.45 }] } },
          ],
          2: [
            { id: 'three', name: 'Three Fronts', desc: 'Three storms spread around the spot instead of one, each reaching 5m and burning for 75% as much.', mods: { set: { strikes: 3, strikeGap: 0.35, scatter: 7, r: 5 }, mul: { dps: 0.75 } } },
            { id: 'tar', name: 'Boiling Tar', desc: 'The ground turns to tar: enemies inside are slowed by 45%.', mods: { onTick: [{ do: 'status', id: 'chill', dur: 0.8, power: 0.45 }] } },
            { id: 'furnace', name: 'Soul Furnace', desc: 'Heal 14% of your base damage each time the storm burns an enemy, twice a second.', mods: { onTick: [{ do: 'heal', heal: 0.14 }] } },
          ],
          3: [
            { id: 'eye', name: 'Eye of the Storm', desc: 'The storm forms around you, follows you and burns 35% hotter.', mods: { set: { range: 0, follow: true, delay: 0.2 }, mul: { dps: 1.35 } } },
            { id: 'finale', name: 'Finale', desc: 'The storm ends in an explosion for 320% damage in 9m.', mods: { onEnd: [{ do: 'explode', r: 9, dmg: 3.2, knock: 8, fx: 'fire_burst' }] } },
            { id: 'crem', name: 'Crematorium', desc: 'Each kill readies your secondary and recharges the storm 5s sooner.', mods: { onKill: [{ do: 'charge', slot: 1 }, { do: 'cd', slot: 'self', sec: 5 }] } },
          ],
          4: [
            { id: 'world', name: 'World on Fire', desc: 'The storm covers 13m, and enemies inside take 25% more damage from everyone.', mods: { set: { r: 13 }, onTick: [{ do: 'status', id: 'vuln', dur: 1, power: 0.25 }] } },
            { id: 'thunder', name: 'Dry Thunder', desc: 'Lightning strikes inside the storm: every 0.7s a bolt chains through 4 enemies for 130% damage.', mods: { onTick: [{ do: 'chain', dmg: 1.3, jumps: 4, r: 9, icd: 0.7 }] } },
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
            { id: 'stoke', name: 'Running Hot', desc: 'Move 30% faster while ignited.', mods: { onCast: [{ do: 'buff', id: 'haste', dur: 8, power: 0.3 }] } },
            { id: 'blood', name: 'Warm Blood', desc: 'Regenerate 70% of your base damage as health each second while ignited.', mods: { onCast: [{ do: 'buff', id: 'regen', dur: 8, power: 0.7 }] } },
            { id: 'bonfire', name: 'Bonfire', desc: 'The flames reach 3.5m further.', mods: { add: { r: 3.5 } } },
          ],
          2: [
            { id: 'shield', name: 'Shield of Flame', desc: 'Ignite with a barrier worth 18% of maximum health and take 20% less damage for 8s.', mods: { onCast: [{ do: 'barrier', pct: 0.18 }, { do: 'buff', id: 'armor', dur: 8, power: 0.2 }] } },
            { id: 'spit', name: 'Spitting Fire', desc: 'Twice a second, the flames spit a homing ember at a nearby enemy for 65% damage.', mods: { onTick: [{ do: 'shards', projectile: 'ember', count: 1, dmg: 0.65, homing: 9, speed: 26, range: 20, icd: 0.45, at: 'self' }] } },
            { id: 'moths', name: 'Moths', desc: 'Enemies near you are drawn in towards the flame and slowed by 30%.', mods: { onTick: [{ do: 'pull', v: 5 }, { do: 'status', id: 'chill', dur: 0.8, power: 0.3 }] } },
          ],
          3: [
            { id: 'burnout', name: 'Burnout', desc: 'When the fire dies you explode for 380% damage in 8m.', mods: { onEnd: [{ do: 'explode', r: 8, dmg: 3.8, knock: 8, fx: 'fire_burst' }] } },
            { id: 'fed', name: 'Fed by Fire', desc: 'Enemies your flames kill heal you for 12% of maximum health and grant 30% damage for 6s.', mods: { onKill: [{ do: 'heal', pct: 0.12 }, { do: 'buff', id: 'power', dur: 6, power: 0.3 }] } },
            { id: 'overheat', name: 'Overheat', desc: 'Your secondary is ready again, and your next 6 attacks deal 40% more damage.', mods: { onCast: [{ do: 'charge', slot: 1 }, { do: 'empower', slot: 'any', mul: 1.4, n: 6, dur: 8 }] } },
          ],
          4: [
            { id: 'avatar', name: 'Ash Avatar', desc: 'While ignited you deal 40% more damage, and twice a second harmful effects on you and nearby allies are burnt away.', mods: { onCast: [{ do: 'buff', id: 'power', dur: 8, power: 0.4 }], onAlly: [{ do: 'cleanse' }] } },
            { id: 'unburnt', name: 'The Unburnt', desc: 'When the fire dies, heal 30% of maximum health and take no damage for 1.5s.', mods: { onEnd: [{ do: 'heal', pct: 0.3 }, { do: 'buff', id: 'invuln', dur: 1.5 }] } },
            { id: 'pyre', name: 'Chain Pyre', desc: 'Burning enemies near you flare up every 2s: the burn is consumed for 65% damage per second left on it, in 3m.', mods: { onTick: [{ do: 'detonate', id: 'burn', dmg: 0.65, r: 3, icd: 2, all: true }] } },
          ],
        },
      },
    ],
  ],
  mastery: {
    id: 'cinder_mastery', name: 'Funeral Pyre',
    desc: 'Enemies that die while burning explode for 140% damage in 5m and recharge your secondary 2s sooner. Your critical hits ignite.',
    stats: { crit: 0.05 },
    on: {
      kill: [{ do: 'explode', r: 5, dmg: 1.4, fx: 'fire_burst', if: 'burn' }, { do: 'cd', slot: 1, sec: 2, if: 'burn' }],
      crit: [{ do: 'status', id: 'burn', dur: 3, power: 0.4 }],
    },
  },
};
