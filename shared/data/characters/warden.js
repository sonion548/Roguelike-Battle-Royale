// Warden: the hammer tank. Wants to be in the middle of the fight, and turns being hit into barrier and stuns.
// Vocabulary: see the comment at the top of server/game/abilities.js.

// Five cracks break an enemy's guard. Hammer, shockwave and Titanfall cards all crack, so they add up.
const SHATTER = [{ do: 'explode', r: 1.6, dmg: 1.4, fx: 'slam' }, { do: 'strip', frac: 1 }];
const crack = (n, dur = 7) => ({ do: 'mark', id: 'crack', n, max: 5, dur, full: SHATTER });

export default {
  id: 'warden', name: 'Warden', title: 'The Unmoved', desc: 'A hammer, a promise, and no intention of stepping back.',
  hp: 215, speed: 6.8, damage: 12,
  abilities: [
    [
      {
        id: 'warden_hammer', name: 'Hammer Swing', slot: 0, cd: 0.75, charges: 1, kind: 'melee',
        desc: 'Swing in a wide arc for 135% damage. Every third swing is an overhead blow: a step forward, 215% damage and double knockback.',
        params: {
          dmg: 1.35, range: 3.6, arc: 130, knock: 3, lock: 0.3, moveMul: 0.85,
          finisher: { every: 3, mul: { dmg: 1.6, knock: 2 }, add: { range: 1 }, min: { arc: 90 }, set: { anim: 'Attack2' }, onCast: [{ do: 'step', dist: 1.5, dur: 0.1, dir: 'aim' }] },
        },
        upgrades: {
          1: [
            { id: 'haft', name: 'Long Haft', desc: 'Reach grows by 1.6m, but the arc narrows to 80 degrees.', mods: { add: { range: 1.6 }, set: { arc: 80 } } },
            { id: 'rattle', name: 'Rattling Blows', desc: 'Every 4th swing that hits the same enemy stuns it for 0.7s. If it was stunned too recently for that, it takes 60% extra damage instead.', mods: { onHit: [{ do: 'status', id: 'stun', dur: 0.7, orDmg: 0.6, every: 4, per: 'target' }] } },
            { id: 'skin', name: 'Second Skin', desc: 'Each enemy hit grants a barrier worth 1% of maximum health, or 2.2% on the overhead blow. Counts up to 3 enemies per swing.', mods: { onHit: [{ do: 'barrier', pct: 0.01, atOnce: 3 }, { do: 'barrier', pct: 0.012, atOnce: 3, if: 'finisher' }] } },
          ],
          2: [
            { id: 'after', name: 'Aftershock', desc: 'Every 3rd swing sends a shockwave 14m forward for 100% damage, passing through enemies.', mods: { onCast: [{ do: 'shards', projectile: 'shockwave', count: 1, dmg: 1, speed: 28, range: 14, r: 1.2, pierce: 9, aim: 'forward', every: 3 }] } },
            { id: 'crack', name: 'Cracked Plate', desc: 'Every hit puts a crack in an enemy. The 5th one shatters its guard for 140% damage and destroys its barrier.', mods: { onHit: [crack(1)] } },
            { id: 'grudge', name: 'Grudge', desc: 'Every further hit on the same enemy deals 4% more, up to 20%. The 5th hit in a row also makes your next secondary deal 35% more.', mods: { add: { ramp: 0.04 }, onHit: [{ do: 'mark', id: 'grudge', max: 5, dur: 3, full: [{ do: 'empower', slot: 1, mul: 1.35, n: 1, dur: 8 }] }] } },
          ],
          3: [
            { id: 'whirl', name: 'Millstone', desc: 'Swing all the way round, striking twice for 70% of the damage each.', mods: { set: { arc: 360, hits: 2, 'finisher.min.arc': 360 }, mul: { dmg: 0.7 }, with: { haft: {} } } },
            { id: 'toll', name: 'Funeral Toll', desc: 'The bell tolls when you strike an enemy that has fallen below half health: 120% damage within 5m. Kills toll for 160% and stun for 0.6s.', mods: { onHit: [{ do: 'explode', r: 5, dmg: 1.2, fx: 'slam', if: 'half' }], onKill: [{ do: 'explode', r: 5, dmg: 1.6, fx: 'slam', onHit: [{ do: 'status', id: 'stun', dur: 0.6 }] }] } },
            { id: 'oath', name: 'Blood Oath', desc: 'Heal for 12% of hammer damage. The lower your health, the harder you hit, up to 60%.', mods: { add: { lifesteal: 0.12, bonusSelfLow: 0.6 } } },
          ],
          4: [
            { id: 'split', name: 'Worldsplitter', desc: 'Every 4th swing splits the ground ahead: 260% damage in 5m, launching everyone upward.', mods: { onEnd: [{ do: 'explode', r: 5, dmg: 2.6, knock: 3, knockUp: 10, fx: 'slam', every: 4 }] } },
            { id: 'perpetual', name: 'Perpetual Motion', desc: 'The hammer never stops: every swing is followed by a backswing all the way around you at 55% power, which counts as a swing of its own.', mods: { set: { echo: 1, echoCounts: true, echoMul: 0.55, echoDelay: 0.3, echoWith: { set: { arc: 360 } } } } },
            { id: 'verdict', name: 'Final Verdict', desc: 'Instantly finish enemies below 16% health. Every kill gives back a charge of your utility.', mods: { onHit: [{ do: 'cull', below: 0.16 }], onKill: [{ do: 'charge', slot: 2 }] } },
          ],
        },
      },
      {
        id: 'warden_quakefist', name: 'Quakefist', slot: 0, cd: 0.95, charges: 1, kind: 'projectile', unlock: 'warden_ach0',
        desc: 'Punch the ground: a shockwave runs 14m along it, growing wider as it goes, and hits up to 3 enemies for 130% damage.',
        params: { projectile: 'shockwave', dmg: 1.3, speed: 30, range: 14, r: 1, widen: 0.6, hug: true, pierce: 2, lock: 0.3, moveMul: 0.85, fx: 'slam' },
        upgrades: {
          1: [
            { id: 'twin', name: 'Twin Tremors', desc: 'Send two waves that cross 8m ahead of you, each at 62% damage. Whoever stands on the crossing takes both.', mods: { add: { count: 1 }, set: { cross: 8 }, mul: { dmg: 0.62 } } },
            { id: 'rumble', name: 'Deep Rumble', desc: 'Every 3rd punch that hits the same enemy trips it for 0.5s. If it tripped too recently for that, it takes 100% extra damage instead.', mods: { onHit: [{ do: 'status', id: 'stun', dur: 0.5, orDmg: 1, every: 3, per: 'target' }] } },
            { id: 'knuckle', name: 'Bare Knuckle', desc: 'The punch itself hits everything within 3.5m of you for 70% damage.', mods: { onCast: [{ do: 'explode', at: 'self', r: 3.5, dmg: 0.7, fx: 'slam' }] } },
          ],
          2: [
            { id: 'fault', name: 'Fault Line', desc: 'The wave tears open a fault for 2.5s. Standing on it costs 30% damage per second and adds 2 cracks a second; the 5th crack shatters for 140% damage.', mods: { set: { trail: { zone: 'quake', r: 2, dur: 2.5, dps: 0.3, onTick: [crack(1)] } } } },
            { id: 'rebound', name: 'Rebound', desc: 'At the end of its run the wave rolls all the way back to you, hitting everything again for half damage and tugging it towards you.', mods: { set: { returns: true, returnMul: 0.5 }, onHit: [{ do: 'pull', v: 6, if: 'back' }] } },
            { id: 'ram', name: 'Point Blank', desc: 'Enemies within 5m take 70% more damage and are shoved back 1m, once every 3s. A wall within 3m behind them adds another 80%.', mods: { add: { bonusClose: 0.7 }, onHit: [{ do: 'knock', v: 8, up: 2, wallDmg: 0.8, tcd: 3, if: 'close' }] } },
          ],
          3: [
            { id: 'erupt', name: 'Eruption', desc: 'The wave erupts as it passes your aim point: 60% damage in 4.5m.', mods: { set: { endAim: 'pass' }, onEnd: [{ do: 'explode', r: 4.5, dmg: 0.6, knockUp: 4, icd: 0.4, fx: 'slam' }] } },
            { id: 'grip', name: 'Grip of Stone', desc: 'Every 3rd punch that hits the same enemy shackles it: rooted for 1.2s, less if repeated. The shackles then burst for 130% damage.', mods: { onHit: [{ do: 'status', id: 'root', dur: 1.2, every: 3, per: 'target' }, { do: 'later', after: 1.2, every: 3, per: 'target', then: [{ do: 'explode', r: 2, dmg: 1.3, fx: 'slam' }] }] } },
            { id: 'reson', name: 'Resonance', desc: 'Each enemy hit takes 0.5s off all your other cooldowns, once per punch.', mods: { onHit: [{ do: 'cd', slot: 'others', sec: 0.5, perCast: 1, per: 'target' }] } },
          ],
          4: [
            { id: 'plates', name: 'Moving Plates', desc: 'Four more waves swing out to both sides and close in on your aim point like jaws, each for 20% of the damage.', mods: { set: { wings: 2, wingSpread: 110, wingMul: 0.2 } } },
            { id: 'hunt', name: 'Seismic Hunt', desc: 'Waves chase enemies for 26m and never stop for a body, gaining 20% damage for each one passed. They turn round once to hit the last one again at 60%.', mods: { set: { homing: 6, pierce: 20, pierceRamp: 0.2, rehit: 1, rehitMul: 0.5 }, add: { range: 12 } } },
            { id: 'drum', name: 'War Drum', desc: 'Two more waves follow every punch, slower and half as wide again, at 40% power each and wherever you are aiming by then. The last one trips whoever it hits for 0.6s, once every 5s.', mods: { set: { echo: 2, echoMul: 0.4, echoDelay: 0.25, echoWith: { mul: { r: 1.5, speed: 0.75 }, onHit: [{ do: 'status', id: 'stun', dur: 0.6, if: 'last', tcd: 5 }] } } } },
          ],
        },
      },
    ],
    [
      {
        id: 'warden_throw', name: 'Hammer Throw', slot: 1, cd: 7, charges: 1, kind: 'projectile',
        desc: 'Hurl your hammer up to 22m for 160% damage. It always flies back to you and hits everything in its way again for another 160%.',
        params: { projectile: 'hammer', dmg: 1.6, speed: 36, range: 22, r: 0.6, returns: true, lock: 0.35, anim: 'Attack2' },
        upgrades: {
          1: [
            { id: 'magnet', name: 'Magnet Grip', desc: 'When the hammer returns, its cooldown drops by 1.5s. Catch it in mid-air and it is 3.5s.', mods: { onCatch: [{ do: 'cd', slot: 'self', sec: 1.5, icd: 1 }, { do: 'cd', slot: 'self', sec: 2, icd: 1, if: 'air' }] } },
            { id: 'jagged', name: 'Jagged Rim', desc: 'Each hit opens a wound that bleeds for 60% damage over 4s. Your next primary hit tears the wounds open and deals what is left at once, a third higher.', mods: { onHit: [{ do: 'status', id: 'bleed', dur: 4, power: 0.15 }], other: { slot: 0, onHit: [{ do: 'detonate', id: 'bleed', dmg: 0.2 }] } } },
            { id: 'daze', name: 'Dazing Iron', desc: 'A blow to the back of the head: on its way back to you the hammer stuns for 0.9s.', mods: { onHit: [{ do: 'status', id: 'stun', dur: 0.9, if: 'back' }] } },
          ],
          2: [
            { id: 'skip', name: 'Skipping Iron', desc: 'The hammer bounces on to 2 more enemies before it returns. An enemy with nobody else within 9m is hit 30% harder instead.', mods: { set: { ricochet: 2, ricochetR: 13, bonusLone: 0.3 } } },
            { id: 'tether', name: 'Tether', desc: 'On its way back the hammer drags everything it hits to your feet, where they crash together for 80% damage.', mods: { onHit: [{ do: 'drag', stop: 2.4, if: 'back', onArrive: [{ do: 'explode', r: 2.5, dmg: 0.8, cap: 1, fx: 'slam' }] }] } },
            { id: 'rivets', name: 'Red-hot Rivets', desc: 'Every hit drives a glowing rivet into the enemy. A second later it bursts for 60% damage within 3m.', mods: { onHit: [{ do: 'later', after: 1, then: [{ do: 'explode', r: 3, dmg: 0.6, fx: 'explode' }] }] } },
          ],
          3: [
            { id: 'pair', name: 'Matched Pair', desc: 'Throw two hammers, each at 65% damage, whose paths cross at your aim point. Where they clash, sparks fly for 110% damage in 4m.', mods: { add: { count: 1 }, set: { cross: -1 }, mul: { dmg: 0.65 }, onCross: [{ do: 'explode', r: 4, dmg: 1.1, fx: 'explode' }] } },
            { id: 'falling', name: 'Falling Star', desc: 'The hammer explodes where it turns around: 170% damage in 4.5m.', mods: { onEnd: [{ do: 'explode', r: 4.5, dmg: 1.7, knock: 5, fx: 'slam' }] } },
            { id: 'shelter', name: 'Sheltering Catch', desc: 'When the hammer returns to you, gain a barrier worth 5% of maximum health, up to 15% if it struck 3 times on its way, and 25% speed for 3s.', mods: { onCatch: [{ do: 'barrier', pct: 0.05, scale: 'hits', top: 3, icd: 1 }, { do: 'buff', id: 'haste', dur: 3, power: 0.25 }] } },
          ],
          4: [
            { id: 'storm', name: 'Stormpath', desc: 'The hammer ploughs through everyone, 5m past your aim point, and strikes each of them again on its way back. Its path crackles for 3s, dealing 110% damage per second.', mods: { set: { pierce: 20, endAim: 5, recall: true, trail: { zone: 'storm', r: 2.4, dur: 3, dps: 1.1 } } } },
            { id: 'wheel', name: 'Wheel of Iron', desc: 'Instead of landing in your hand, the hammer circles you for 4s and hits everyone within 4m for 60% damage every 0.6s. Kills with the throw ready it again.', mods: { set: { orbit: 4, orbitDmg: 0.6 }, onKill: [{ do: 'charge', slot: 'self' }] } },
            { id: 'colossal', name: 'Colossal Head', desc: 'A hammer the size of a cart: triple width and 60% more damage. It flies 20% slower to your aim point, passes through enemies and launches them.', mods: { mul: { dmg: 1.6, speed: 0.8, r: 3 }, set: { pierce: 20, endAim: true }, add: { knockUp: 8, knock: 4 } } },
          ],
        },
      },
      {
        id: 'warden_chainhook', name: 'Chain Hook', slot: 1, cd: 12, charges: 1, kind: 'pull', unlock: 'warden_ach1',
        desc: 'Lash a chain 10m ahead for 80% damage and drag whoever it catches right to your feet, out of any dash or leap.',
        params: { dmg: 0.8, range: 10, arc: 14, stop: 2, lock: 0.35, anim: 'Attack2' },
        upgrades: {
          1: [
            { id: 'barbs', name: 'Barbed Links', desc: 'Barbs stay in hooked enemies for 4s: 12% damage per second, or 45% while they move away from you.', mods: { onHit: [{ do: 'attach', dur: 4, tick: 0.5, dps: 0.12, flee: 0.33 }] } },
            { id: 'long', name: 'Long Chain', desc: 'Reaches 8m further. If it catches nobody, it bites into the ground and hauls you 11m forward.', mods: { add: { range: 8 }, onMiss: [{ do: 'step', dist: 10, dur: 0.3, dir: 'aim' }] } },
            { id: 'cold', name: 'Heavy Shackle', desc: 'Hooked enemies drag an iron ball for 4s: they deal 30% less damage and cannot dash, leap or blink.', mods: { onHit: [{ do: 'status', id: 'weak', dur: 4, power: 0.3 }, { do: 'ground', dur: 4 }] } },
          ],
          2: [
            { id: 'sweep', name: 'Dragnet', desc: 'The chain fans out over 75 degrees and gathers everyone it touches on one spot in front of you. They crash together for 60% damage.', mods: { set: { arc: 75, gather: 2.5 }, onArrive: [{ do: 'explode', r: 3, dmg: 0.6, cap: 1, fx: 'slam' }] } },
            { id: 'follow', name: 'Wind-up', desc: 'Your next primary attack within 4s deals 90% more damage.', mods: { onCast: [{ do: 'empower', slot: 0, mul: 1.9, n: 1, dur: 4 }] } },
            { id: 'pin', name: 'Pinned', desc: 'Dragged enemies are nailed to the ground at your feet: rooted for 1.1s. Meanwhile you take 25% less damage.', mods: { onArrive: [{ do: 'status', id: 'root', dur: 1.1 }, { do: 'buff', id: 'armor', dur: 1.1, power: 0.25 }] } },
          ],
          3: [
            { id: 'crush', name: 'Welcome Mat', desc: 'The moment the first victim arrives you stamp the ground: 170% damage in 5m.', mods: { onArrive: [{ do: 'explode', at: 'self', r: 5, dmg: 1.7, fx: 'slam', icd: 1 }] } },
            { id: 'links', name: 'Bulwark Links', desc: 'Gain a barrier worth 9% of maximum health for each enemy hooked, and tear half of their own barrier off for yourself.', mods: { onHit: [{ do: 'barrier', pct: 0.09, atOnce: 3 }, { do: 'strip', frac: 0.5, keep: 1 }] } },
            { id: 'spare', name: 'Second Chain', desc: 'Press again within 3s to lash out with your other hand at 70% damage. Whoever it brings is slammed down for 110% damage in 3.5m.', mods: { set: { follow: { window: 3, mul: { dmg: 0.7 }, onArrive: [{ do: 'explode', r: 3.5, dmg: 1.1, cap: 1, fx: 'slam' }] } } } },
          ],
          4: [
            { id: 'well', name: 'Undertow of Iron', desc: 'Chains whirl around you for 3s, tugging everyone within 8m towards you twice a second and dealing 90% damage per second.', mods: { onCast: [{ do: 'zone', zone: 'gravity', at: 'self', r: 8, dur: 3, dps: 0.9, pull: 9, withYou: true }] } },
            { id: 'invite', name: 'Last Invitation', desc: 'Hooked enemies take 40% more damage for 4s, and your utility is ready again.', mods: { onHit: [{ do: 'status', id: 'vuln', dur: 4, power: 0.4 }, { do: 'charge', slot: 2, icd: 1 }] } },
            { id: 'endless', name: 'Endless Chain', desc: 'The chain holds for 5s. Hooked enemies cannot get further than 6m from you, are dragged along wherever you go and take 55% damage per second.', mods: { onHit: [{ do: 'attach', dur: 5, tick: 0.5, len: 6, dps: 0.55 }] } },
          ],
        },
      },
    ],
    [
      {
        id: 'warden_charge', name: 'Shoulder Charge', slot: 2, cd: 7, charges: 1, kind: 'dash',
        desc: 'Charge 11m forward, hitting enemies in your path for 140% damage and shoving them aside.',
        params: { dist: 11, dur: 0.38, dir: 'aim', hitR: 1.5, dmg: 1.4, knock: 9, knockUp: 3 },
        upgrades: {
          1: [
            { id: 'guard', name: "Runner's Guard", desc: 'From the moment you charge take 20% less damage for 2s. The first projectile to reach you in that time is thrown back at its owner.', mods: { onCast: [{ do: 'buff', id: 'armor', dur: 2, power: 0.2 }, { do: 'ward', dur: 2, r: 2, n: 1, reflect: 1 }] } },
            { id: 'barge', name: 'Concussive Barge', desc: 'Carry up to 3 enemies you hit to the end of the charge. They are dazed for 0.3s, or stunned for 1.2s if you ram them into a wall.', mods: { set: { carry: 3 }, onArrive: [{ do: 'status', id: 'stun', dur: 1.2, if: 'wall' }, { do: 'status', id: 'stun', dur: 0.3, if: 'open' }] } },
            { id: 'stride', name: 'Long Stride', desc: 'Keep running: 45% speed for 3s after the charge. Every primary hit in that time adds half a second.', mods: { onEnd: [{ do: 'buff', id: 'haste', dur: 3, power: 0.45 }], other: { slot: 0, onHit: [{ do: 'extend', id: 'haste', sec: 0.5, max: 3 }] } } },
          ],
          2: [
            { id: 'trample', name: 'Thrown-up Ridge', desc: 'The charge throws up a ridge of earth for 3s. It stops enemy projectiles and deals 80% damage per second to anyone standing on it.', mods: { set: { trail: { zone: 'quake', r: 1.9, dur: 3, dps: 0.8, blocks: true } } } },
            { id: 'again', name: 'Second Rush', desc: 'Press again within 2.5s to charge back or in any other direction at full damage, taking half damage on the way.', mods: { set: { follow: { window: 2.5, onCast: [{ do: 'buff', id: 'armor', dur: 0.5, power: 0.5 }] } } } },
            { id: 'breach', name: 'Breach', desc: 'The charge stops at the first enemy it meets and ends in a slam: 230% damage in 4.5m.', mods: { set: { stopOnHit: true, r: 4.5, landDmg: 2.3 } } },
          ],
          3: [
            { id: 'rally', name: 'Rallying Charge', desc: 'Gain a barrier worth 9% of maximum health, plus 4% for each of up to 3 enemies hit. Allies you run past within 3m gain 25%.', mods: { onCast: [{ do: 'barrier', pct: 0.09 }], onHit: [{ do: 'barrier', pct: 0.04, perCast: 3 }], onAlly: [{ do: 'barrier', pct: 0.25 }] } },
            { id: 'unstop', name: 'Unstoppable', desc: 'Shake off every harmful effect and take no damage for 0.6s.', mods: { set: { invuln: 0.6 }, onCast: [{ do: 'cleanse' }] } },
            { id: 'bowling', name: 'Human Skittles', desc: 'Every enemy you run into goes off like a skittle: 90% damage to it and everyone within 3.5m. One enemy takes at most 3 of these.', mods: { onHit: [{ do: 'explode', r: 3.5, dmg: 0.9, knock: 6, cap: 3, fx: 'slam' }] } },
          ],
          4: [
            { id: 'warpath', name: 'Warpath', desc: 'Each enemy hit takes 2s off this cooldown and empowers your next 3 primary attacks by 50%.', mods: { onHit: [{ do: 'cd', slot: 'self', sec: 2 }, { do: 'empower', slot: 0, mul: 1.5, n: 3, dur: 6 }] } },
            { id: 'runaway', name: 'Runaway', desc: 'Nothing stops you, not even Breach: run for 26m in 1.3s, steering sharply with your aim. Turn round and you hit the same enemies again.', mods: { set: { dist: 26, dur: 1.3, steer: 11, rehit: 0.4 }, with: { barge: {}, breach: { set: { stopOnHit: false } } } } },
            { id: 'aegis', name: 'Aegis Reborn', desc: 'Each enemy hit adds a barrier worth 14% of maximum health. The charge ends in a burst that grows with your barrier: 180% to 400% damage in 5m.', mods: { onHit: [{ do: 'barrier', pct: 0.14 }], onEnd: [{ do: 'explode', r: 5, dmg: 1.8, knock: 5, fx: 'slam', scale: 'barrier', top: 2.222 }] } },
          ],
        },
      },
      {
        id: 'warden_bastion', name: 'Bastion', slot: 2, cd: 11, charges: 1, kind: 'buff', unlock: 'warden_ach2',
        desc: 'Step 8m and brace for 4s with a 16% barrier, taking 25% less damage. Press again, or wait, to throw back what hit you: 60% to 180% damage in 5m.',
        params: {
          dur: 4, fx: 'barrier', press: true, endR: 5, endDmg: 0.6, endTop: 3, endBy: 'soak', endKnock: 5,
          onCast: [{ do: 'step', dist: 7, dur: 0.2 }, { do: 'barrier', pct: 0.16 }, { do: 'buff', id: 'armor', dur: 0, power: 0.25 }],
        },
        upgrades: {
          1: [
            { id: 'march', name: 'Marching Orders', desc: 'Walk 25% faster while braced. Once a second you shoulder everyone within 3m away: 40% damage and about 3m back.', mods: { onCast: [{ do: 'buff', id: 'haste', dur: 0, power: 0.25 }, { do: 'zone', zone: 'quake', at: 'self', r: 3, dur: 4, withYou: true, onTick: [{ do: 'knock', v: 14, up: 4, tcd: 1 }, { do: 'dmg', dmg: 0.4, tcd: 1 }] }] } },
            { id: 'thorn', name: 'Thorned Wall', desc: '40% of the damage enemies deal to you while you are braced is dealt back to them.', mods: { onHurt: [{ do: 'thorns', share: 0.4 }] } },
            { id: 'breath', name: 'Deep Breath', desc: 'Heal 5% of maximum health now. When the brace ends heal another 5%, up to 15% the more barrier you still have.', mods: { onCast: [{ do: 'heal', pct: 0.05 }], onEnd: [{ do: 'heal', pct: 0.05, scale: 'barrier', top: 3 }] } },
          ],
          2: [
            { id: 'shared', name: 'Sworn Shield', desc: 'While you are braced, 40% of the damage dealt to allies within 14m goes to you and feeds your brace. With nobody near, gain 10% more barrier instead.', mods: { onCast: [{ do: 'oath', dur: 4, r: 14, share: 0.4 }, { do: 'barrier', pct: 0.1, if: 'solo' }] } },
            { id: 'shout', name: 'Cowing Shout', desc: 'Shout as you brace: everyone within 12m deals 30% less damage for 4s, and monsters cower for 1s.', mods: { onCast: [{ do: 'explode', at: 'self', r: 12, dmg: 0, fx: 'cone', onHit: [{ do: 'status', id: 'weak', dur: 4, power: 0.3 }, { do: 'status', id: 'stun', dur: 1, if: 'monster' }] }] } },
            { id: 'plate', name: 'Shockplate', desc: 'Bracing slams enemies within 5.5m away for 130% damage.', mods: { onCast: [{ do: 'explode', at: 'self', r: 5.5, dmg: 1.3, knock: 13, knockUp: 4, fx: 'slam' }] } },
          ],
          3: [
            { id: 'burst', name: 'Pressure Release', desc: 'What you throw back reaches 8m and deals 150% to 450% damage. A store worth 30% of your maximum health fills it.', mods: { add: { endR: 3, endDmg: 0.9 } } },
            { id: 'stone', name: 'Living Stone', desc: 'Brace for 6s and heal 35% of your base damage each second, or 95% while you stand perfectly still.', mods: { set: { dur: 6 }, onPulse: [{ do: 'heal', heal: 0.175 }, { do: 'heal', heal: 0.3, if: 'still' }] } },
            { id: 'counter', name: 'Counterweight', desc: 'Each hit you take while braced adds 35% to your next primary attack, up to 140%. It keeps for 6s.', mods: { onHurt: [{ do: 'empower', slot: 0, mul: 1.35, pile: 4, n: 1, dur: 6, icd: 0.2 }] } },
          ],
          4: [
            { id: 'absolute', name: 'Absolute Defence', desc: 'For the first 1.8s nothing can hurt you, and every projectile that reaches you flies back at whoever fired it.', mods: { set: { invuln: 1.8 }, onCast: [{ do: 'ward', dur: 1.8, r: 2.2, reflect: 1 }] } },
            { id: 'rampart', name: 'Raise the Rampart', desc: 'A stone rampart rises in front of you for 8s. It soaks up shots and slows enemies within 6m.', mods: { onCast: [{ do: 'deploy', deploy: 'rampart', hp: 16, dur: 8, radius: 1.8, height: 2.6, taunt: true, aura: { r: 6, every: 0.5, onTick: [{ do: 'status', id: 'chill', dur: 0.8, power: 0.35 }] } }] } },
            { id: 'harbour', name: 'Safe Harbour', desc: 'Where your step ends, a dome rises 6m around you for 6s. Enemy projectiles break on it, and you and allies inside take 45% less damage.', mods: { onCast: [{ do: 'later', after: 0.3, then: [{ do: 'zone', zone: 'sanctuary', at: 'self', r: 6, dur: 6, blocks: true, onAlly: [{ do: 'buff', id: 'armor', dur: 1, power: 0.45 }] }] }] } },
          ],
        },
      },
    ],
    [
      {
        id: 'warden_titanfall', name: 'Titanfall', slot: 3, cd: 24, charges: 1, kind: 'leap',
        desc: 'Leap up to 18m and crash down for 320% damage in 6m, stunning for 0.7s.',
        params: { dist: 18, dur: 0.8, r: 6, landDmg: 3.2, knockUp: 6, onHit: [{ do: 'status', id: 'stun', dur: 0.7 }] },
        upgrades: {
          1: [
            { id: 'crater', name: 'Smouldering Crater', desc: 'The impact leaves a crater for 5s that deals 70% damage per second. Whoever steps on its steep rim slides back to the middle, once every 2.5s.', mods: { onEnd: [{ do: 'zone', zone: 'quake', r: 6, dur: 5, dps: 0.7, rim: 2.5 }] } },
            { id: 'absorb', name: 'Shock Absorber', desc: 'Landing grants a barrier worth 9% of maximum health, plus 6% for each enemy hit.', mods: { onEnd: [{ do: 'barrier', pct: 0.09 }], onHit: [{ do: 'barrier', pct: 0.06 }] } },
            { id: 'descent', name: "Hunter's Descent", desc: 'Pick your spot: enemies within 3.5m of where you land take 80% more damage. A kill takes 6s off the cooldown.', mods: { add: { bonusClose: 0.8 }, set: { closeR: 3.5 }, onKill: [{ do: 'cd', slot: 'self', sec: 6 }] } },
          ],
          2: [
            { id: 'rubble', name: 'Flying Rubble', desc: 'Eight boulders burst outward for 110% damage each; one enemy is hit by two at most. Where they land they stop enemy projectiles for 3s.', mods: { onEnd: [{ do: 'shards', projectile: 'rock', count: 8, dmg: 1.1, speed: 26, range: 9, r: 0.5, cap: 2, onEnd: [{ do: 'zone', zone: 'quake', r: 1.3, dur: 3, blocks: true }] }] } },
            { id: 'sunder', name: 'Sunder', desc: 'The landing puts 3 cracks in everyone hit, and for 8s your primary attacks add one each. The 5th crack shatters for 140% damage.', mods: { onHit: [crack(3, 9)], onEnd: [{ do: 'imbue', slot: 0, dur: 8, onHit: [crack(1, 9)] }] } },
            { id: 'fury', name: 'Rising Fury', desc: 'Land angry: 10% more damage and 20% faster primary attacks for 5s. Each primary hit in that time adds a quarter of a second.', mods: { onEnd: [{ do: 'buff', id: 'power', dur: 5, power: 0.1 }, { do: 'buff', id: 'swift', dur: 5, power: 0.2 }], other: { slot: 0, onHit: [{ do: 'extend', id: 'power', sec: 0.25, max: 5 }, { do: 'extend', id: 'swift', sec: 0.25, max: 5 }] } } },
          ],
          3: [
            { id: 'second', name: 'Second Impact', desc: 'A wider shockwave follows 0.8s later: 220% damage in 9m.', mods: { onEnd: [{ do: 'zone', zone: 'quake', r: 9, delay: 0.8, dur: 0, dmg: 2.2 }] } },
            { id: 'inward', name: 'Collapse', desc: 'The landing reaches 3m further, sucks everyone in to its centre and stuns them there for 1.4s instead of 0.7s.', mods: { add: { r: 3 }, set: { knock: 0, knockUp: 0, onHit: [{ do: 'drag', stop: 1.6 }, { do: 'status', id: 'stun', dur: 1.4 }] } } },
            { id: 'arrival', name: "Champion's Arrival", desc: 'On landing, you and allies within 12m heal 20% of maximum health and lose harmful effects, and your utility returns 4s sooner. Downed allies within 4m are half revived.', mods: { onEnd: [{ do: 'heal', pct: 0.2, r: 12 }, { do: 'cleanse', r: 12 }, { do: 'cd', slot: 2, sec: 4 }, { do: 'lift', r: 4, frac: 0.5 }] } },
          ],
          4: [
            { id: 'cataclysm', name: 'Cataclysm', desc: 'Ten shockwaves race 18m outward and then roll back to you through everything in between. Each enemy is hit by two at most, for 130% damage each.', mods: { onEnd: [{ do: 'shards', projectile: 'shockwave', count: 10, dmg: 1.3, speed: 24, range: 18, r: 0.9, pierce: 50, hug: true, returns: true, cap: 2 }] } },
            { id: 'kings', name: 'Kingslayer', desc: 'Finish enemies below 25% health. A kill readies Titanfall again.', mods: { onHit: [{ do: 'cull', below: 0.25 }], onKill: [{ do: 'charge', slot: 'self' }] } },
            { id: 'mountain', name: 'Living Mountain', desc: 'For 8s after landing you are heavy as a hill: every 4m you walk shakes the ground for 45% damage in 5m.', mods: { onEnd: [{ do: 'stride', dur: 8, metres: 4, onStep: [{ do: 'explode', r: 5, dmg: 0.45, knock: 3, fx: 'slam' }] }] } },
          ],
        },
      },
      {
        id: 'warden_oathbanner', name: 'Oath Banner', slot: 3, cd: 20, charges: 1, kind: 'deploy', unlock: 'warden_ach3',
        desc: 'Plant a banner for 10s; within 9m you and allies deal 35% more damage and heal 80% of your base damage per second. Press again to call it to your side once. Enemies can break it: it has twice your health.',
        params: { deploy: 'banner', range: 4, hp: 3.6, dur: 10, height: 2.6, calls: 1, onCast: [{ do: 'buff', id: 'haste', dur: 3, power: 0.25 }], aura: { r: 9, every: 0.5, heal: 0.8, onAlly: [{ do: 'buff', id: 'power', dur: 1, power: 0.35 }] } },
        upgrades: {
          1: [
            { id: 'drum', name: 'Drumbeat', desc: 'Every 2s the banner beats: for you and each ally near it, the next primary attack deals 40% more damage.', mods: { push: { 'aura.onAlly': [{ do: 'empower', slot: 0, mul: 1.4, n: 1, dur: 2, icd: 2, all: true }] } } },
            { id: 'dread', name: 'Dread Colours', desc: 'The sight of the banner freezes each enemy for 0.5s the first time it comes near.', mods: { push: { 'aura.onTick': [{ do: 'status', id: 'stun', dur: 0.5, tcd: 12 }] } } },
            { id: 'muster', name: 'Muster', desc: 'The banner covers 13m and grants 20% speed, which lasts until 3s after you leave it.', mods: { add: { 'aura.r': 4 }, push: { 'aura.onAlly': [{ do: 'buff', id: 'haste', dur: 3, power: 0.2 }] } } },
          ],
          2: [
            { id: 'plant', name: 'Driven Deep', desc: 'Planting the banner hits everything within 6m for 190% damage and stuns for 0.6s.', mods: { onCast: [{ do: 'explode', at: 'self', r: 6, dmg: 1.9, fx: 'slam', onHit: [{ do: 'status', id: 'stun', dur: 0.6 }] }] } },
            { id: 'burning', name: 'Burning Colours', desc: 'Near the banner your hammer and those of your allies burn: primary hits set enemies alight for 45% damage per second over 3s.', mods: { push: { 'aura.onAlly': [{ do: 'imbue', slot: 0, dur: 1, onHit: [{ do: 'status', id: 'burn', dur: 3, power: 0.45 }] }] } } },
            { id: 'plated', name: 'Shield Wall', desc: 'Near the banner you and allies take 10% less damage, and every 4s it stops one enemy projectile for each of you.', mods: { push: { 'aura.onAlly': [{ do: 'buff', id: 'armor', dur: 1, power: 0.1 }, { do: 'ward', dur: 4, r: 1.8, n: 1, icd: 4, all: true }] } } },
          ],
          3: [
            { id: 'last', name: 'Last Word', desc: 'When the banner falls, fades or is called away it explodes in 9m: 200% damage at once, up to 400% the longer it stood.', mods: { onEnd: [{ do: 'explode', r: 9, dmg: 2, knock: 8, fx: 'slam', scale: 'held', top: 2 }] } },
            { id: 'marked', name: 'Called Out', desc: 'The banner calls out the enemy within 9m that you hit last, or the one nearest to it. That enemy takes 35% more damage from everyone and cannot dash, leap or blink.', mods: { push: { 'aura.onTick': [{ do: 'status', id: 'vuln', dur: 0.6, power: 0.35, one: true }, { do: 'ground', dur: 0.6, one: true }] } } },
            { id: 'renew', name: 'Renewed Vows', desc: 'Near the banner gain a barrier worth 3% of maximum health each second, or 5% while an ally stands within 9m of you.', mods: { push: { 'aura.onAlly': [{ do: 'barrier', pct: 0.015 }, { do: 'barrier', pct: 0.01, if: 'company' }] } } },
          ],
          4: [
            { id: 'two', name: 'Two Oaths', desc: '+1 charge, and two banners can stand at once. A line of light joins them and deals 140% damage per second to enemies on it.', mods: { add: { charges: 1, max: 1 }, set: { link: 1.4 } } },
            { id: 'rod', name: 'Stormcaller Standard', desc: 'The banner hurls lightning at enemies within 18m: 100% damage every 0.8s, bouncing to 2 more.', mods: { set: { attack: { dmg: 1, every: 0.8, range: 18, projectile: 'spark', speed: 40, ricochet: 2 } } } },
            { id: 'refuse', name: 'Refuse to Fall', desc: 'Every 3.5s, you and allies near the banner cannot be hurt for 1s.', mods: { push: { 'aura.onAlly': [{ do: 'buff', id: 'invuln', dur: 1, icd: 3.5, all: true }] } } },
          ],
        },
      },
    ],
  ],
  mastery: {
    id: 'warden_mastery', name: 'Answer in Kind',
    desc: 'When an enemy hits you, your next primary attack within 5s deals 25% more damage, once every 3s. Burns, bleeding and the storm do not count. Kills grant a barrier worth 8% of maximum health.',
    stats: {},
    on: { hurt: [{ do: 'empower', slot: 0, mul: 1.25, n: 1, dur: 5, icd: 3, if: 'direct' }], kill: [{ do: 'barrier', pct: 0.08 }] },
  },
};
