// Rivet: the engineer. Prepares the ground and lets machines do the work: where do I build, and how do I lure them there?
// Vocabulary: see the comment at the top of server/game/abilities.js.

const up = (id, name, desc, mods) => ({ id, name, desc, mods });
// lies where it is put and goes off when an enemy comes near
const mine = (dmg, r, dur) => ({ do: 'deploy', kind: 'trap', deploy: 'mine', arm: 0.6, triggerR: 2.6, r, dmg, dur, max: 3 });
const STEAM = { zone: 'smoke', r: 2.2, dur: 3, dps: 0.6 };

export default {
  id: 'rivet', name: 'Rivet', title: 'The Tinkerer', desc: 'If it can be bolted down, it can be weaponised.',
  hp: 182, speed: 6.9, damage: 14.5,
  abilities: [
    [
      {
        id: 'rivet_nailgun', name: 'Nail Gun', slot: 0, cd: 0.2, charges: 1, kind: 'projectile',
        desc: 'Rapid nails for 36% damage each.',
        params: { projectile: 'nail', dmg: 0.36, speed: 60, range: 42, r: 0.25, scatter: 3.5, lock: 0.08, proc: 0.5 },
        upgrades: {
          1: [
            up('paint', 'Chalk Mark', 'Every 8th nail that hits the same enemy marks it for 3s: it takes 15% more damage from you, your machines and your team.', { onHit: [{ do: 'status', id: 'vuln', dur: 3, power: 0.15, every: 8, per: 'target' }] }),
            up('bank', 'Bank Shots', 'Nails bounce off walls and ground twice and fly straighter.', { set: { bounce: 2, scatter: 2 } }),
            up('scrap', 'Scrap Plating', 'Every 12th nail that hits welds a plate onto you: a barrier of 3% of maximum health.', { onHit: [{ do: 'barrier', pct: 0.03, every: 12 }] }),
          ],
          2: [
            up('eighth', 'The Big Rivet', 'Every 8th nail is a red-hot rivet: 180% damage through up to 4 enemies.', { set: { finisher: { every: 8, set: { projectile: 'heavy_arrow', pierce: 4, r: 0.45, scatter: 0 }, mul: { dmg: 5 } } } }),
            up('arm', 'Within Arm\'s Reach', 'Nails deal 75% more damage to enemies within 7m.', { set: { bonusClose: 0.75, closeR: 7 } }),
            up('overtime', 'Overtime', 'While your nails hit, your special recharges 60% faster.', { onHit: [{ do: 'cd', slot: 3, sec: 0.24, icd: 0.4 }] }),
          ],
          3: [
            up('feed', 'Double Feed', 'Two nails at a time, side by side, each at 64% damage.', { set: { count: 2, spread: 3 }, mul: { dmg: 0.64 } }),
            up('wire', 'Live Wire', 'Every 10th nail that hits sends a shock through up to 3 enemies: 100% damage.', { onHit: [{ do: 'chain', dmg: 1, jumps: 3, r: 9, self: true, every: 10 }] }),
            up('ten', 'Ten Nails Deep', 'Nails stay in the enemy for 4s. The 10th makes them all burst: 120% damage in 3m.', { onHit: [{ do: 'mark', id: 'nails', max: 10, dur: 4, full: [{ do: 'explode', r: 3, dmg: 1.2, fx: 'explode' }] }] }),
          ],
          4: [
            up('auto', 'Full Automatic', 'The gun fires 55% faster, but sprays wider.', { mul: { cd: 0.645 }, add: { scatter: 2.5 } }),
            up('rocket', 'Pocket Rockets', 'Every 6th shot also launches a small rocket: 120% damage in 2.5m.', { onCast: [{ do: 'shards', projectile: 'rocket', count: 1, dmg: 1.2, splash: 2.5, speed: 42, range: 42, aim: 'forward', every: 6 }] }),
            up('escort', 'Drone Hatch', 'Every 18th nail that hits launches a drone for 9s. It shoots enemies within 20m for 30% damage, twice a second. Up to 2 at once.', { onHit: [{ do: 'deploy', kind: 'summon', deploy: 'drone', hp: 3, dur: 9, max: 2, speed: 8, height: 1.6, attack: { dmg: 0.3, every: 0.5, range: 20, projectile: 'nail', speed: 55 }, every: 18 }] }),
          ],
        },
      },
      {
        id: 'rivet_sparkcoil', name: 'Spark Coil', slot: 0, cd: 0.32, charges: 1, kind: 'chain', unlock: 'rivet_ach0',
        desc: 'Lightning leaps to the enemy nearest your aim within 15m for 50% damage, then on to 2 more, each time at 75%.',
        params: { range: 15, dmg: 0.5, jumps: 2, jumpR: 8, falloff: 0.75, lock: 0.12, proc: 0.6, fx: 'none' },
        upgrades: {
          1: [
            up('leads', 'Longer Leads', 'The coil reaches 5m further, and each leap 3m.', { add: { range: 5, jumpR: 3 } }),
            up('ground', 'Earthed', 'Every 6th hit on the same enemy stops its dash or leap and pins it for 0.4s. On players each further pin is half as long; one that would no longer hold deals 50% damage instead.', { onHit: [{ do: 'halt', every: 6, per: 'target' }, { do: 'status', id: 'root', dur: 0.4, every: 6, per: 'target', orDmg: 0.5 }] }),
            up('back', 'Feedback', 'Every enemy struck gives you a barrier of 0.5% of maximum health.', { onHit: [{ do: 'barrier', pct: 0.005 }] }),
          ],
          2: [
            up('jar', 'Storm in a Jar', 'Hold back for 1.2s and the next spark deals 280% damage and leaps 3 more times. A glint shows that it is ready.', { set: { patient: { after: 1.2, mul: { dmg: 5.6 }, add: { jumps: 3 } } } }),
            up('contact', 'Loose Contact', 'Every 7th spark ends in a crack of thunder: 90% damage within 3m of the first enemy it hits.', { onHit: [{ do: 'explode', r: 3, dmg: 0.9, fx: 'shock_burst', every: 7, perCast: 1 }] }),
            up('insul', 'Burnt Insulation', 'Sparks set enemies alight: 35% damage per second over 3s. They leap twice as far to an enemy that already burns.', { set: { jumpBurn: 2 }, onHit: [{ do: 'status', id: 'burn', dur: 3, power: 0.35 }] }),
          ],
          3: [
            up('relay', 'Relay', 'The spark leaps to 3 more enemies and loses no strength. A lone enemy takes 25% more damage instead.', { add: { jumps: 3 }, set: { falloff: 1, bonusLone: 0.25 } }),
            up('charge', 'Trickle Charge', 'While your sparks hit, your secondary and your special recharge 45% faster.', { onHit: [{ do: 'cd', slot: 1, sec: 0.225, icd: 0.5 }, { do: 'cd', slot: 3, sec: 0.225, icd: 0.5 }] }),
            up('scramble', 'Scrambled', 'Every 5th spark that hits the same enemy scrambles it: for 2.5s it deals 25% less damage and is 25% slower.', { onHit: [{ do: 'status', id: 'weak', dur: 2.5, power: 0.25, every: 5, per: 'target' }, { do: 'status', id: 'chill', dur: 2.5, power: 0.25, every: 5, per: 'target' }] }),
          ],
          4: [
            up('balll', 'Ball Lightning', 'Every 8th spark sends out a slow ball of lightning that hunts enemies within 24m: 320% damage in 3.5m.', { onCast: [{ do: 'shards', projectile: 'seeker', count: 1, dmg: 3.2, splash: 3.5, speed: 13, range: 40, homing: 6, aim: 'forward', every: 8 }] }),
            up('fork', 'Forked', 'Every spark is followed by a second one at 55% damage.', { set: { echo: 1, echoMul: 0.55, echoDelay: 0.1 } }),
            up('short', 'Short Circuit', 'Every 9th hit on the same enemy overloads it: 170% extra damage and a stun of 0.5s.', { onHit: [{ do: 'dmg', dmg: 1.7, every: 9, per: 'target' }, { do: 'status', id: 'stun', dur: 0.5, every: 9, per: 'target' }] }),
          ],
        },
      },
    ],
    [
      {
        id: 'rivet_bouncer', name: 'Bouncer', slot: 1, cd: 6, charges: 1, kind: 'projectile',
        desc: 'Lob a grenade at the spot you aim at. It hops on a little and explodes 0.6s later, or at the first enemy it touches: 210% damage in 4.5m.',
        params: { projectile: 'grenade', dmg: 2.1, speed: 24, range: 34, r: 0.4, gravity: 20, bounce: 2, grip: 0.15, fuse: 0.6, splash: 4.5, lock: 0.3, anim: 'Attack2' },
        upgrades: {
          1: [
            up('fuse', 'Cut Fuse', 'The grenade flies faster and explodes the first time it touches anything, 1m wider.', { set: { bounce: 0 }, mul: { speed: 1.5 }, add: { splash: 1 } }),
            up('grease', 'Grease Filling', 'It leaves a puddle of grease, 5m wide, for 4s. Enemies in it are 35% slower.', { onEnd: [{ do: 'zone', zone: 'tide', r: 5, dur: 4, onTick: [{ do: 'status', id: 'chill', dur: 0.7, power: 0.35 }] }] }),
            up('kick', 'Kicking Charge', 'The blast throws enemies about 4m away, or straight up if you also have Lamp Oil. Anyone already in the air takes 40% more damage.', { set: { knock: 15, knockUp: 6, bonusAir: 0.4 }, with: { fire: { set: { knock: 0, knockUp: 12 } } } }),
          ],
          2: [
            up('nails', 'Nail Filling', 'The blast throws out 10 nails that seek the enemies around it: 40% damage each, at most 3 into the same one.', { onEnd: [{ do: 'shards', projectile: 'nail', count: 10, dmg: 0.4, speed: 34, range: 11, homing: 6, cap: 3 }] }),
            up('second', 'One for the Road', 'Press again within 3s to throw a second grenade at 55% damage.', { set: { follow: { window: 3, mul: { dmg: 0.55 } } } }),
            up('magnet', 'Magnet Core', 'Before it goes off, the grenade drags everyone within 6m to its middle. Together with Kicking Charge it also deals 15% more damage.', { set: { implode: 0.35 }, add: { splash: 1.5 }, with: { kick: { mul: { dmg: 1.15 } } } }),
          ],
          3: [
            up('daze', 'Bell Ringer', 'Enemies in the blast are stunned for 0.7s.', { onHit: [{ do: 'status', id: 'stun', dur: 0.7, perCast: 1, per: 'target' }] }),
            up('salvage', 'Salvage', 'Each enemy hit brings your special 2.5s closer, for up to 3 enemies.', { onHit: [{ do: 'cd', slot: 3, sec: 2.5, foes: 3 }] }),
            up('fire', 'Lamp Oil', 'The spot burns for 4s: 75% damage per second within 4m.', { onEnd: [{ do: 'zone', zone: 'fire', r: 4, dur: 4, dps: 0.75 }] }),
          ],
          4: [
            up('crate', 'By the Crate', 'Throw three grenades at once in a narrow fan, each at 60% damage. They go off at your aim point.', { set: { count: 3, spread: 10, endAim: true, bounce: 0 }, mul: { dmg: 0.6 } }),
            up('bertha', 'Big Betty', 'One huge charge: 95% more damage in 7m. It takes 2s longer to come back.', { mul: { dmg: 1.95 }, add: { splash: 2.5, cd: 2 }, set: { r: 0.6 } }),
            up('parcel', 'Left Luggage', 'Where the grenade goes off it leaves a hidden mine for 20s: 240% damage in 4.5m to whoever steps near. Up to 3 at once.', { onEnd: [mine(2.4, 4.5, 20)] }),
          ],
        },
      },
      {
        id: 'rivet_jawtrap', name: 'Jaw Trap', slot: 1, cd: 6.5, charges: 2, kind: 'trap', unlock: 'rivet_ach1',
        desc: 'Throw a steel trap up to 11m. It snaps shut when an enemy comes within 2.4m: 170% damage and a root of 1.1s. 2 charges, up to 4 traps for 40s.',
        params: { deploy: 'snare', range: 11, arm: 0.5, triggerR: 2.4, r: 2.6, dmg: 1.7, max: 4, dur: 40, onHit: [{ do: 'status', id: 'root', dur: 1.1 }] },
        upgrades: {
          1: [
            up('wide', 'Wide Jaws', 'It snaps at enemies within 3.6m and catches everyone within 4m.', { add: { triggerR: 1.2, r: 1.4 } }),
            up('rust', 'Rusty Teeth', 'Its bite bleeds for 30% damage per second over 4s.', { onHit: [{ do: 'status', id: 'bleed', dur: 4, power: 0.3 }] }),
            up('alarm', 'Trip Alarm', 'When it snaps you run 35% faster for 3s and your utility comes 2s closer.', { onHit: [{ do: 'buff', id: 'haste', dur: 3, power: 0.35, perCast: 1 }, { do: 'cd', slot: 2, sec: 2, perCast: 1 }] }),
          ],
          2: [
            up('hinges', 'Oiled Hinges', 'You throw it 20m far, and it is ready almost at once.', { add: { range: 9 }, set: { arm: 0.1 } }),
            up('spring', 'Loaded Spring', 'It also flings its catch 3m straight up, for 60% extra damage.', { onHit: [{ do: 'knock', v: 1, up: 13, perCast: 1, per: 'target' }, { do: 'dmg', dmg: 0.6, perCast: 1, per: 'target' }] }),
            up('weak', 'Weak Spot', 'Whoever is caught takes 25% more damage from everyone for 4s.', { onHit: [{ do: 'status', id: 'vuln', dur: 4, power: 0.25 }] }),
          ],
          3: [
            up('chain', 'Chained Down', 'After the root a chain holds the enemy within 4m of the trap for 3s more.', { onHit: [{ do: 'attach', dur: 4.1, len: 4, stake: true }] }),
            up('reuse', 'Reusable', 'Every time a trap snaps, a charge comes 4s sooner.', { onHit: [{ do: 'cd', slot: 1, sec: 4, perCast: 1 }] }),
            up('sentry', 'Flying Teeth', 'The trap spits its teeth at everyone it catches: 6 nails each, 30% damage per nail.', { onHit: [{ do: 'shards', projectile: 'nail', count: 6, dmg: 0.3, speed: 30, range: 12, homing: 9, cap: 6, perCast: 1, per: 'target' }] }),
          ],
          4: [
            up('field', 'Trap Line', 'Each throw lays 3 traps next to each other. Up to 9 can lie around.', { set: { count: 3, max: 9 }, mul: { dmg: 0.75 } }),
            up('keg', 'Powder Keg', 'When it snaps a keg goes off underneath: 260% damage in 5m.', { onHit: [{ do: 'explode', r: 5, dmg: 2.6, knock: 4, fx: 'explode', perCast: 1 }] }),
            up('drag', 'Scrap Magnet', 'When it snaps a magnet drags enemies within 7m to it for 2s and deals 110% damage per second.', { onHit: [{ do: 'zone', zone: 'gravity', r: 7, dur: 2, dps: 1.1, pull: 7, perCast: 1 }] }),
          ],
        },
      },
    ],
    [
      {
        id: 'rivet_boosters', name: 'Boot Boosters', slot: 2, cd: 8, charges: 1, kind: 'leap',
        desc: 'Rocket up to 13m, blasting where you land for 80% damage in 3.5m.',
        params: { dist: 13, dur: 0.7, r: 3.5, landDmg: 0.8, knock: 6 },
        upgrades: {
          1: [
            up('exhaust', 'Hot Exhaust', 'The start scorches the ground: 80% damage per second within 3.5m for 2.5s.', { onCast: [{ do: 'zone', zone: 'fire', r: 3.5, dur: 2.5, dps: 0.8 }] }),
            up('patch', 'Patch Kit', 'Landing heals you for 7% of maximum health.', { onEnd: [{ do: 'heal', pct: 0.07 }] }),
            up('burn', 'Long Burn', 'You fly 7m further.', { add: { dist: 7, dur: 0.2 } }),
          ],
          2: [
            up('drop', 'Air Drop', 'You drop a mine where you take off: 170% damage in 4m to whoever follows you within 12s.', { onCast: [{ ...mine(1.7, 4, 12), arm: 0.3 }] }),
            up('hop', 'Reserve Tank', 'Press again within 2.5s for a second flight, 8m far.', { set: { follow: { window: 2.5, mul: { dist: 0.62, landDmg: 0.7 } } } }),
            up('belt', 'Tool Belt', 'Landing brings your special 3s closer.', { onEnd: [{ do: 'cd', slot: 3, sec: 3 }] }),
          ],
          3: [
            up('heat', 'Still Glowing', 'For 3s after landing your primary attacks deal 40% more damage.', { onEnd: [{ do: 'empower', slot: 0, mul: 1.4, n: 99, dur: 3 }] }),
            up('plate', 'Landing Gear', 'You land behind a steel plate: a barrier of 11% of maximum health, and for 2s projectiles from everywhere stop at it.', { onEnd: [{ do: 'barrier', pct: 0.11 }, { do: 'ward', dur: 2, r: 2.2, n: 0 }] }),
            up('shock', 'Shock Soles', 'Enemies you land on are 40% slower and deal 20% less damage for 2.5s.', { onHit: [{ do: 'status', id: 'chill', dur: 2.5, power: 0.4 }, { do: 'status', id: 'weak', dur: 2.5, power: 0.2 }] }),
          ],
          4: [
            up('piledriver', 'Piledriver', 'You come down like a hammer: 260% damage in 5.5m and a stun of 0.6s.', { set: { landDmg: 2.6, r: 5.5 }, onHit: [{ do: 'status', id: 'stun', dur: 0.6 }], with: { hop: { set: { 'follow.mul.landDmg': 0.5 } } } }),
            up('pocket', 'Pocket Turret', 'A small turret stays where you took off for 8s: 30% damage, 5 shots every 2 seconds, 22m far.', { onCast: [{ do: 'deploy', deploy: 'turret', hp: 4, dur: 8, max: 2, attack: { dmg: 0.3, every: 0.4, range: 22, projectile: 'nail', speed: 60 } }] }),
            up('volley', 'Rocket Salute', 'At the start 5 rockets fan out and hunt enemies within 24m: 65% damage each in 2m.', { onCast: [{ do: 'shards', projectile: 'rocket', count: 5, dmg: 0.65, splash: 2, speed: 24, range: 40, homing: 8, arm: 0.2, up: 0.6, cap: 0 }] }),
          ],
        },
      },
      {
        id: 'rivet_steamskates', name: 'Steam Skates', slot: 2, cd: 7, charges: 1, kind: 'dash', unlock: 'rivet_ach2',
        desc: 'Skate 13m, steering with your aim, and leave a wall of scalding steam for 3s: 60% damage per second.',
        params: { dist: 13, dur: 0.45, dir: 'move', hitR: 0, steer: 3, trail: STEAM },
        upgrades: {
          1: [
            up('wet', 'Wet Tiles', 'Enemies in the steam are 35% slower.', { push: { 'trail.onTick': [{ do: 'status', id: 'chill', dur: 0.7, power: 0.35 }] } }),
            up('valve', 'Pressure Valve', 'The start frees you from every harmful effect and heals 5% of maximum health.', { onCast: [{ do: 'cleanse', pct: 0 }, { do: 'heal', pct: 0.05 }] }),
            up('fog', 'Fogged Glass', 'Enemies in the steam deal 25% less damage.', { push: { 'trail.onTick': [{ do: 'status', id: 'weak', dur: 0.7, power: 0.25 }] } }),
          ],
          2: [
            up('ram', 'Ramming Speed', 'You run enemies over: 130% damage, thrown about 2m aside.', { set: { hitR: 1.6, dmg: 1.3, knock: 11, knockUp: 4 } }),
            up('rails', 'Long Rails', 'You skate 6m further.', { add: { dist: 6, dur: 0.18 } }),
            up('rail', 'Safety Rail', 'You gain a barrier of 9% of maximum health.', { onCast: [{ do: 'barrier', pct: 0.09 }] }),
          ],
          3: [
            up('over', 'Overdrive', 'You keep rolling: 40% speed for 3s, and your primary attacks come 20% faster.', { onEnd: [{ do: 'buff', id: 'haste', dur: 3, power: 0.4 }, { do: 'buff', id: 'swift', dur: 3, power: 0.2 }] }),
            up('burst', 'Boiler Burst', 'You stop with a blast of steam: 170% damage in 4.5m.', { set: { r: 4.5, landDmg: 1.7 } }),
            up('errand', 'Quick Errand', 'Press again within 3s to skate once more, 8m far.', { set: { follow: { window: 3, mul: { dist: 0.62, dur: 0.62 } } } }),
          ],
          4: [
            up('engine', 'Steam Engine', 'The steam is 3.4m wide on each side, lasts 6s and burns twice as hot.', { set: { 'trail.r': 3.4, 'trail.dur': 6 }, mul: { 'trail.dps': 2 } }),
            up('boiler', 'Runaway Boiler', 'At the end your boiler comes loose and rolls after the nearest enemy, up to 28m. It explodes there: 330% damage in 4.5m.', { onEnd: [{ do: 'shards', projectile: 'rock', count: 1, dmg: 3.3, splash: 4.5, speed: 22, range: 28, r: 0.8, aim: 'nearest', homing: 4, hug: true }] }),
            up('crew', 'Repair Crew', 'You leave a beacon for 6s that heals you and allies within 6m for 110% of your base damage per second.', { onEnd: [{ do: 'deploy', deploy: 'repair_beacon', hp: 5, dur: 6, max: 1, aura: { r: 6, every: 0.5, heal: 1.1 } }] }),
          ],
        },
      },
    ],
    [
      {
        id: 'rivet_turret', name: 'Nail Turret', slot: 3, cd: 16, charges: 1, kind: 'deploy',
        desc: 'Build a turret for 20s that fires for 40% damage, 5 times every 2 seconds. Up to 2 at once.',
        params: { deploy: 'turret', range: 6, hp: 9, dur: 20, max: 2, attack: { dmg: 0.4, every: 0.4, range: 26, projectile: 'nail', speed: 90 } },
        upgrades: {
          1: [
            up('tripod', 'Taller Tripod', 'The turret sees 10m further, and its nails fly half as fast again.', { add: { 'attack.range': 10 }, mul: { 'attack.speed': 1.5 } }),
            up('armour', 'Boiler Plate', 'The turret has twice the health, draws the attention of monsters and takes every projectile that comes within 2.5m of it, so you can stand behind it.', { mul: { hp: 2 }, set: { taunt: true, cover: 2.5 } }),
            up('scrapv', 'Scrap Value', 'When a turret breaks or runs down it explodes: 200% damage in 5m.', { onEnd: [{ do: 'explode', r: 5, dmg: 2, fx: 'explode' }] }),
          ],
          2: [
            up('cold', 'Cooling Fluid', 'Its nails slow enemies by 25% for 1s.', { push: { 'attack.onHit': [{ do: 'status', id: 'chill', dur: 1, power: 0.25 }] } }),
            up('station', 'Repair Station', 'You and allies within 6m of a turret heal 45% of your base damage per second.', { set: { 'aura.r': 6, 'aura.heal': 0.45 } }),
            up('coil', 'Fence Post', 'The turret shocks enemies within 6m for 70% damage per second.', { set: { 'aura.r': 6, 'aura.dps': 0.7 } }),
          ],
          3: [
            up('through', 'Hardened Tips', 'Its nails pass through 2 enemies. An enemy with nobody else within 8m takes a second nail every other shot instead.', { set: { 'attack.pierce': 2 }, push: { 'attack.onHit': [{ do: 'dmg', dmg: 0.4, every: 2, if: 'lone' }] } }),
            up('legs', 'Walking Frame', 'The turret gets legs: it walks up to the nearest enemy it can see and has 20% more health. With nobody in sight it waits.', { set: { speed: 4, hunts: true, walks: true }, mul: { hp: 1.2 } }),
            up('hurry', 'Hurry Up', 'Every nail of a turret that hits takes 0.25s off its own recharge.', { push: { 'attack.onHit': [{ do: 'cd', slot: 3, sec: 0.25 }] } }),
          ],
          4: [
            up('mortar', 'Mortar', 'The turret lobs grenades instead: 130% damage in 4.5m, one every 1.1 seconds.', { set: { 'attack.projectile': 'rocket', 'attack.splash': 4.5, 'attack.every': 1.1, 'attack.dmg': 1.3, 'attack.speed': 55 } }),
            up('line', 'Assembly Line', 'You carry one more turret, 4 can stand at once, and it comes back a quarter faster.', { add: { charges: 1, max: 2 }, mul: { cd: 0.75 } }),
            up('fortress', 'Fortress', 'Only one can stand, but what a turret: three times the health, two nails at a time, each at 25% more damage.', { set: { max: 1, 'attack.count': 2, 'attack.spread': 3 }, mul: { hp: 3, 'attack.dmg': 1.25 } }),
          ],
        },
      },
      {
        id: 'rivet_drones', name: 'Drone Wing', slot: 3, cd: 22, charges: 1, kind: 'summon', unlock: 'rivet_ach3',
        desc: 'Two drones follow you for 16s and shoot enemies within 22m: 28% damage, twice a second each.',
        params: { deploy: 'drone', range: 3, hp: 4, dur: 16, max: 2, count: 2, speed: 8, height: 1.6, attack: { dmg: 0.28, every: 0.5, range: 22, projectile: 'nail', speed: 55 } },
        upgrades: {
          1: [
            up('prop', 'Spare Propellers', 'The drones fly 7s longer and have twice the health.', { add: { dur: 7 }, mul: { hp: 2 } }),
            up('screen', 'Flying Shields', 'As they take off the drones catch the next 3 projectiles meant for you, for up to 6s, and give you a barrier of 3% of maximum health.', { onCast: [{ do: 'ward', dur: 6, r: 2, n: 3 }, { do: 'barrier', pct: 0.03 }] }),
            up('medic', 'Medic Drones', 'Each drone heals you and allies within 5m for 22% of your base damage per second.', { set: { 'aura.r': 5, 'aura.heal': 0.22 } }),
          ],
          2: [
            up('spot', 'Spotters', 'Enemies your drones hit take 12% more damage from everyone for 1.5s.', { push: { 'attack.onHit': [{ do: 'status', id: 'vuln', dur: 1.5, power: 0.12 }] } }),
            up('tang', 'Tangle Wire', 'Every 6th hit of a drone pins the enemy for 0.5s, once every 4s for each enemy.', { push: { 'attack.onHit': [{ do: 'status', id: 'root', dur: 0.5, every: 6, tcd: 4 }] } }),
            up('third', 'Third Wheel', 'Three drones instead of two.', { add: { count: 1, max: 1 } }),
          ],
          3: [
            up('crash', 'Crash Course', 'A drone that breaks or runs down dives at the nearest enemy within 24m and explodes: 140% damage in 4m.', { onEnd: [{ do: 'shards', projectile: 'rocket', count: 1, dmg: 1.4, splash: 4, speed: 22, range: 30, aim: 'nearest', homing: 9, cap: 0 }] }),
            up('wolves', 'Off the Leash', 'The drones hunt on their own, up to 28m from their target, and shoot 10% faster.', { set: { hunts: true, 'attack.range': 28 }, mul: { 'attack.every': 0.9 } }),
            up('arcs', 'Arc Tips', 'Every 5th hit of a drone sends a shock through up to 3 enemies: 70% damage.', { push: { 'attack.onHit': [{ do: 'chain', dmg: 0.7, jumps: 3, r: 9, self: true, every: 5 }] } }),
          ],
          4: [
            up('swarm', 'The Whole Hangar', 'Five drones take off, each at 60% damage.', { add: { count: 3, max: 3 }, mul: { 'attack.dmg': 0.6 } }),
            up('bombers', 'Bombers', 'The drones drop rockets instead: 95% damage in 3m, one every 1.2 seconds.', { set: { 'attack.projectile': 'rocket', 'attack.splash': 3, 'attack.every': 1.2, 'attack.dmg': 0.95, 'attack.speed': 32 }, with: { wolves: { mul: { 'attack.every': 0.77 } } } }),
            up('sync', 'In Formation', 'While they fly, your own primary attacks deal 35% more damage and come 20% faster.', { onCast: [{ do: 'buff', id: 'power', dur: 16, power: 0.35 }, { do: 'buff', id: 'swift', dur: 16, power: 0.2 }] }),
          ],
        },
      },
    ],
  ],
  mastery: {
    id: 'rivet_mastery', name: 'Spare Parts',
    desc: 'You carry one more charge of your special. Kills bring it 4s closer and give you a barrier of 5% of maximum health.',
    stats: { charge3: 1 },
    on: { kill: [{ do: 'cd', slot: 3, sec: 4 }, { do: 'barrier', pct: 0.05 }] },
  },
};
