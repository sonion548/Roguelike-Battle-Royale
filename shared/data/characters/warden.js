// Warden: the hammer tank. Wants to be in the middle of the fight, and turns being hit into barrier and stuns.
// Vocabulary: see the comment at the top of server/game/abilities.js.
export default {
  id: 'warden', name: 'Warden', title: 'The Unmoved', desc: 'A hammer, a promise, and no intention of stepping back.',
  hp: 215, speed: 6.8, damage: 12,
  abilities: [
    [
      {
        id: 'warden_hammer', name: 'Hammer Swing', slot: 0, cd: 0.75, charges: 1, kind: 'melee',
        desc: 'Swing in a wide arc for 135% damage, nudging enemies back.',
        params: { dmg: 1.35, range: 3.6, arc: 130, knock: 3, lock: 0.3, moveMul: 0.85 },
        upgrades: {
          1: [
            { id: 'haft', name: 'Long Haft', desc: 'Reach grows by 1.6m, but the arc narrows to 80 degrees.', mods: { add: { range: 1.6 }, set: { arc: 80 } } },
            { id: 'rattle', name: 'Rattling Blows', desc: 'Every 4th enemy you hit is stunned for 0.7s.', mods: { onHit: [{ do: 'status', id: 'stun', dur: 0.7, every: 4 }] } },
            { id: 'skin', name: 'Second Skin', desc: 'Each enemy hit grants a barrier worth 2.5% of your maximum health.', mods: { onHit: [{ do: 'barrier', pct: 0.025 }] } },
          ],
          2: [
            { id: 'after', name: 'Aftershock', desc: 'Every 3rd swing sends a shockwave 14m forward for 100% damage, passing through enemies.', mods: { onCast: [{ do: 'shards', projectile: 'shockwave', count: 1, dmg: 1, speed: 28, range: 14, r: 1.2, pierce: 9, aim: 'forward', every: 3 }] } },
            { id: 'crack', name: 'Cracked Plate', desc: 'Hits expose enemies: they take 15% more damage from everyone for 4s.', mods: { onHit: [{ do: 'status', id: 'vuln', dur: 4, power: 0.15 }] } },
            { id: 'grudge', name: 'Grudge', desc: 'Every further hit on the same enemy deals 10% more, up to 50%. Fades 3s after you last hit it.', mods: { add: { ramp: 0.1 } } },
          ],
          3: [
            { id: 'whirl', name: 'Millstone', desc: 'Swing all the way round, striking twice for 70% of the damage each.', mods: { set: { arc: 360, hits: 2 }, mul: { dmg: 0.7 } } },
            { id: 'toll', name: 'Funeral Toll', desc: 'Kills ring out, dealing 160% damage and stunning for 0.6s within 5m.', mods: { onKill: [{ do: 'explode', r: 5, dmg: 1.6, fx: 'slam', onHit: [{ do: 'status', id: 'stun', dur: 0.6 }] }] } },
            { id: 'oath', name: 'Blood Oath', desc: 'Heal for 12% of hammer damage. The lower your health, the harder you hit, up to 60%.', mods: { add: { lifesteal: 0.12, bonusSelfLow: 0.6 } } },
          ],
          4: [
            { id: 'split', name: 'Worldsplitter', desc: 'Every 4th swing splits the ground ahead: 260% damage in 5m, launching everyone upward.', mods: { onEnd: [{ do: 'explode', r: 5, dmg: 2.6, knock: 3, knockUp: 10, fx: 'slam', every: 4 }] } },
            { id: 'perpetual', name: 'Perpetual Motion', desc: 'Every swing is followed by a second one at 65% power.', mods: { set: { echo: 1, echoMul: 0.65, echoDelay: 0.3 } } },
            { id: 'verdict', name: 'Final Verdict', desc: 'Instantly finish enemies below 16% health. Every kill gives back a charge of your utility.', mods: { onHit: [{ do: 'cull', below: 0.16 }], onKill: [{ do: 'charge', slot: 2 }] } },
          ],
        },
      },
      {
        id: 'warden_quakefist', name: 'Quakefist', slot: 0, cd: 0.95, charges: 1, kind: 'projectile', unlock: 'warden_ach0',
        desc: 'Punch the ground, sending a 16m shockwave that passes through 3 enemies for 130% damage.',
        params: { projectile: 'shockwave', dmg: 1.3, speed: 30, range: 16, r: 1.3, pierce: 2, lock: 0.3, moveMul: 0.85, fx: 'slam' },
        upgrades: {
          1: [
            { id: 'twin', name: 'Twin Tremors', desc: 'Send two shockwaves side by side, each at 65% damage.', mods: { set: { count: 2, spread: 13 }, mul: { dmg: 0.65 } } },
            { id: 'rumble', name: 'Deep Rumble', desc: 'Enemies hit are slowed by 35% for 1.5s.', mods: { onHit: [{ do: 'status', id: 'chill', dur: 1.5, power: 0.35 }] } },
            { id: 'knuckle', name: 'Bare Knuckle', desc: 'The punch itself hits everything within 3.5m of you for 70% damage.', mods: { onCast: [{ do: 'explode', at: 'self', r: 3.5, dmg: 0.7, fx: 'slam' }] } },
          ],
          2: [
            { id: 'fault', name: 'Fault Line', desc: 'The wave leaves broken ground for 2.5s that slows and deals 35% damage per second.', mods: { set: { trail: { zone: 'quake', r: 2, dur: 2.5, dps: 0.35, onTick: [{ do: 'status', id: 'chill', dur: 0.7, power: 0.25 }] } } } },
            { id: 'rebound', name: 'Rebound', desc: 'The shockwave rolls back to you, hitting everything again for half damage.', mods: { set: { returns: true, returnMul: 0.5 } } },
            { id: 'ram', name: 'Point Blank', desc: 'Enemies within 5m take 45% more damage and are thrown away from you.', mods: { add: { bonusClose: 0.45, knock: 9, knockUp: 2 } } },
          ],
          3: [
            { id: 'erupt', name: 'Eruption', desc: 'The wave ends in an eruption: 100% damage in 4.5m, tossing enemies up.', mods: { onEnd: [{ do: 'explode', r: 4.5, dmg: 1, knockUp: 8, fx: 'slam' }] } },
            { id: 'grip', name: 'Grip of Stone', desc: 'Every 3rd enemy hit is rooted for 1.3s and exposed for 3s.', mods: { onHit: [{ do: 'status', id: 'root', dur: 1.3, every: 3 }, { do: 'status', id: 'vuln', dur: 3, every: 3 }] } },
            { id: 'reson', name: 'Resonance', desc: 'Each enemy hit takes 0.5s off all your other cooldowns.', mods: { onHit: [{ do: 'cd', slot: 'others', sec: 0.5 }] } },
          ],
          4: [
            { id: 'plates', name: 'Moving Plates', desc: 'Send five waves in a wide fan, each at 65% damage.', mods: { set: { count: 5, spread: 75 }, mul: { dmg: 0.65 } } },
            { id: 'hunt', name: 'Seismic Hunt', desc: 'Waves chase enemies, travel 12m further and never stop for a body.', mods: { set: { homing: 5, pierce: 20 }, add: { range: 12 } } },
            { id: 'drum', name: 'War Drum', desc: 'Two more waves follow each punch, at 45% power, wherever you are aiming.', mods: { set: { echo: 2, echoMul: 0.45, echoDelay: 0.22 } } },
          ],
        },
      },
    ],
    [
      {
        id: 'warden_throw', name: 'Hammer Throw', slot: 1, cd: 7, charges: 1, kind: 'projectile',
        desc: 'Hurl your hammer for 180% damage. It flies back to your hand, hitting again on the way.',
        params: { projectile: 'hammer', dmg: 1.8, speed: 36, range: 22, r: 0.6, returns: true, lock: 0.35, anim: 'Attack2' },
        upgrades: {
          1: [
            { id: 'magnet', name: 'Magnet Grip', desc: 'Catching the hammer takes 2.5s off its cooldown.', mods: { onCatch: [{ do: 'cd', slot: 'self', sec: 2.5 }] } },
            { id: 'jagged', name: 'Jagged Rim', desc: 'Hits open a wound that bleeds for 40% damage per second over 4s.', mods: { onHit: [{ do: 'status', id: 'bleed', dur: 4, power: 0.4 }] } },
            { id: 'daze', name: 'Dazing Iron', desc: 'The hammer stuns for 0.6s.', mods: { onHit: [{ do: 'status', id: 'stun', dur: 0.6 }] } },
          ],
          2: [
            { id: 'skip', name: 'Skipping Iron', desc: 'The hammer bounces to 2 more enemies before it returns.', mods: { set: { ricochet: 2, ricochetR: 13 } } },
            { id: 'tether', name: 'Tether', desc: 'Everything the hammer hits is dragged towards you.', mods: { onHit: [{ do: 'pull', v: 15 }] } },
            { id: 'rivets', name: 'Thunder Rivets', desc: 'Each hit arcs lightning through 3 more enemies for 80% damage.', mods: { onHit: [{ do: 'chain', dmg: 0.8, jumps: 3, r: 9 }] } },
          ],
          3: [
            { id: 'pair', name: 'Matched Pair', desc: 'Carry a second hammer: +1 charge.', mods: { add: { charges: 1 } } },
            { id: 'falling', name: 'Falling Star', desc: 'The hammer explodes where it turns around: 170% damage in 4.5m.', mods: { onEnd: [{ do: 'explode', r: 4.5, dmg: 1.7, knock: 5, fx: 'slam' }] } },
            { id: 'shelter', name: 'Sheltering Catch', desc: 'Catching the hammer grants a barrier worth 16% of maximum health and 30% speed for 3s.', mods: { onCatch: [{ do: 'barrier', pct: 0.16 }, { do: 'buff', id: 'haste', dur: 3, power: 0.3 }] } },
          ],
          4: [
            { id: 'storm', name: 'Stormpath', desc: 'The hammer ploughs through everyone, and its flight path crackles for 3s, dealing 110% damage per second.', mods: { set: { pierce: 20, trail: { zone: 'storm', r: 2.4, dur: 3, dps: 1.1 } } } },
            { id: 'judge', name: 'Swift Judgement', desc: 'Finishes enemies below 20% health. Kills give the throw straight back.', mods: { onHit: [{ do: 'cull', below: 0.2 }], onKill: [{ do: 'charge', slot: 'self' }] } },
            { id: 'colossal', name: 'Colossal Head', desc: 'A hammer the size of a cart: triple width, 60% more damage, passes through enemies and launches them.', mods: { mul: { dmg: 1.6, speed: 0.8, r: 3 }, set: { pierce: 20 }, add: { knockUp: 8, knock: 4 } } },
          ],
        },
      },
      {
        id: 'warden_chainhook', name: 'Chain Hook', slot: 1, cd: 9, charges: 1, kind: 'pull', unlock: 'warden_ach1',
        desc: 'Lash a chain 17m ahead and yank enemies to your feet for 120% damage.',
        params: { dmg: 1.2, range: 17, arc: 12, strength: 22, lock: 0.35, anim: 'Attack2' },
        upgrades: {
          1: [
            { id: 'barbs', name: 'Barbed Links', desc: 'Hooked enemies bleed for 45% damage per second over 4s.', mods: { onHit: [{ do: 'status', id: 'bleed', dur: 4, power: 0.45 }] } },
            { id: 'long', name: 'Long Chain', desc: 'Reaches 8m further, and deals up to 60% more to distant targets.', mods: { add: { range: 8, bonusFar: 0.96 } } },
            { id: 'cold', name: 'Heavy Shackle', desc: 'Hooked enemies deal 30% less damage for 4s.', mods: { onHit: [{ do: 'status', id: 'weak', dur: 4, power: 0.3 }] } },
          ],
          2: [
            { id: 'sweep', name: 'Dragnet', desc: 'The chain fans out over 75 degrees and drags in everyone it touches.', mods: { set: { arc: 75 } } },
            { id: 'follow', name: 'Wind-up', desc: 'Your next 2 primary attacks deal 80% more damage.', mods: { onCast: [{ do: 'empower', slot: 0, mul: 1.8, n: 2, dur: 4 }] } },
            { id: 'pin', name: 'Pinned', desc: 'Hooked enemies are rooted for 1.1s.', mods: { onHit: [{ do: 'status', id: 'root', dur: 1.1 }] } },
          ],
          3: [
            { id: 'crush', name: 'Welcome Mat', desc: 'Half a second later you stamp the ground where you cast it: 200% damage in 5m.', mods: { onCast: [{ do: 'zone', zone: 'quake', at: 'self', r: 5, delay: 0.5, dur: 0, dmg: 2 }] } },
            { id: 'links', name: 'Bulwark Links', desc: 'Gain a barrier worth 11% of maximum health for each enemy hooked.', mods: { onHit: [{ do: 'barrier', pct: 0.11 }] } },
            { id: 'spare', name: 'Second Chain', desc: '+1 charge, and using it takes 1.5s off your utility.', mods: { add: { charges: 1 }, onCast: [{ do: 'cd', slot: 2, sec: 1.5 }] } },
          ],
          4: [
            { id: 'well', name: 'Undertow of Iron', desc: 'Chains whirl around you for 3s, dragging in everyone within 8m for 90% damage per second.', mods: { onCast: [{ do: 'zone', zone: 'gravity', at: 'self', r: 8, dur: 3, dps: 0.9, pull: 9, follow: true }] } },
            { id: 'invite', name: 'Last Invitation', desc: 'Hooked enemies take 40% more damage for 4s, and your utility is ready again.', mods: { onHit: [{ do: 'status', id: 'vuln', dur: 4, power: 0.4 }, { do: 'charge', slot: 2, icd: 1 }] } },
            { id: 'endless', name: 'Endless Chain', desc: 'Deals 80% more damage and finishes enemies below 15% health. A kill readies it again.', mods: { mul: { dmg: 1.8 }, onKill: [{ do: 'charge', slot: 'self' }], onHit: [{ do: 'cull', below: 0.15 }] } },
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
            { id: 'guard', name: "Runner's Guard", desc: 'Take 35% less damage for 2.5s after charging.', mods: { onCast: [{ do: 'buff', id: 'armor', dur: 2.5, power: 0.35 }] } },
            { id: 'barge', name: 'Concussive Barge', desc: 'Enemies you run into are stunned for 0.7s.', mods: { onHit: [{ do: 'status', id: 'stun', dur: 0.7 }] } },
            { id: 'stride', name: 'Long Stride', desc: 'Keep running: 40% speed for 3s after the charge.', mods: { onEnd: [{ do: 'buff', id: 'haste', dur: 3, power: 0.4 }] } },
          ],
          2: [
            { id: 'trample', name: 'Trampled Earth', desc: 'Leave broken ground for 3s that slows and deals 50% damage per second.', mods: { set: { trail: { zone: 'quake', r: 2.2, dur: 3, dps: 0.5, onTick: [{ do: 'status', id: 'chill', dur: 0.7, power: 0.3 }] } } } },
            { id: 'again', name: 'Second Rush', desc: '+1 charge.', mods: { add: { charges: 1 } } },
            { id: 'breach', name: 'Breach', desc: 'The charge stops at the first enemy it meets and ends in a slam: 160% damage in 4.5m.', mods: { set: { stopOnHit: true, r: 4.5, landDmg: 1.6 } } },
          ],
          3: [
            { id: 'rally', name: 'Rallying Charge', desc: 'You and allies within 12m gain a barrier worth 15% of maximum health.', mods: { onCast: [{ do: 'barrier', pct: 0.15, r: 12 }] } },
            { id: 'unstop', name: 'Unstoppable', desc: 'Shake off every harmful effect and take no damage for 0.6s.', mods: { set: { invuln: 0.6 }, onCast: [{ do: 'cleanse' }] } },
            { id: 'bowling', name: 'Human Skittles', desc: 'Every enemy you hit crashes into those around it for 90% damage in 3.5m.', mods: { onHit: [{ do: 'explode', r: 3.5, dmg: 0.9, knock: 6, fx: 'slam' }] } },
          ],
          4: [
            { id: 'warpath', name: 'Warpath', desc: 'Each enemy hit takes 2s off this cooldown and empowers your next 3 primary attacks by 50%.', mods: { onHit: [{ do: 'cd', slot: 'self', sec: 2 }, { do: 'empower', slot: 0, mul: 1.5, n: 3, dur: 6 }] } },
            { id: 'skyfall', name: 'Skyfall', desc: 'The charge becomes a 17m leap that lands for 290% damage in 6m.', mods: { set: { kind: 'leap', dist: 17, dur: 0.7, r: 6, landDmg: 2.9 } } },
            { id: 'aegis', name: 'Aegis Reborn', desc: 'Kills with the charge ready it again and grant a barrier worth 25% of maximum health. Damage +50%.', mods: { mul: { dmg: 1.5 }, onKill: [{ do: 'charge', slot: 'self' }, { do: 'barrier', pct: 0.25 }] } },
          ],
        },
      },
      {
        id: 'warden_bastion', name: 'Bastion', slot: 2, cd: 13, charges: 1, kind: 'buff', unlock: 'warden_ach2',
        desc: 'Brace: gain a barrier worth 24% of maximum health and take 30% less damage for 4s.',
        params: { dur: 4, fx: 'barrier', onCast: [{ do: 'barrier', pct: 0.24 }, { do: 'buff', id: 'armor', dur: 4, power: 0.3 }] },
        upgrades: {
          1: [
            { id: 'march', name: 'Marching Orders', desc: 'Also gain 35% speed while braced.', mods: { onCast: [{ do: 'buff', id: 'haste', dur: 4, power: 0.35 }] } },
            { id: 'thorn', name: 'Thorned Wall', desc: 'Enemies within 4.5m take 90% damage per second while you brace.', mods: { set: { r: 4.5, dps: 0.9 } } },
            { id: 'breath', name: 'Deep Breath', desc: 'When the brace ends, heal 12% of maximum health.', mods: { onEnd: [{ do: 'heal', pct: 0.12 }] } },
          ],
          2: [
            { id: 'shared', name: 'Shared Shield', desc: 'You and allies within 14m gain a further 12% barrier and lose all harmful effects.', mods: { onCast: [{ do: 'barrier', pct: 0.12, r: 14 }, { do: 'cleanse', r: 14 }] } },
            { id: 'shout', name: 'Cowing Shout', desc: 'Enemies within 8m deal 35% less damage while you brace.', mods: { set: { r: 8 }, onTick: [{ do: 'status', id: 'weak', dur: 1, power: 0.35 }] } },
            { id: 'plate', name: 'Shockplate', desc: 'Bracing slams enemies within 5.5m away for 130% damage.', mods: { onCast: [{ do: 'explode', at: 'self', r: 5.5, dmg: 1.3, knock: 13, knockUp: 4, fx: 'slam' }] } },
          ],
          3: [
            { id: 'burst', name: 'Pressure Release', desc: 'The brace ends in a blast: 280% damage in 6.5m.', mods: { onEnd: [{ do: 'explode', r: 6.5, dmg: 2.8, knock: 6, fx: 'slam' }] } },
            { id: 'stone', name: 'Living Stone', desc: 'Regenerate 150% of your base damage as health each second, for 6s.', mods: { set: { dur: 6 }, onCast: [{ do: 'buff', id: 'regen', dur: 6, power: 1.5 }] } },
            { id: 'counter', name: 'Counterweight', desc: 'Your next 3 abilities deal 60% more damage.', mods: { onCast: [{ do: 'empower', slot: 'any', mul: 1.6, n: 3, dur: 7 }] } },
          ],
          4: [
            { id: 'absolute', name: 'Absolute Defence', desc: 'Nothing can hurt you for the first 1.8s.', mods: { set: { invuln: 1.8 } } },
            { id: 'rampart', name: 'Raise the Rampart', desc: 'A stone rampart rises in front of you for 8s. It soaks up shots and slows enemies within 6m.', mods: { onCast: [{ do: 'deploy', deploy: 'rampart', hp: 16, dur: 8, radius: 1.8, height: 2.6, taunt: true, aura: { r: 6, every: 0.5, onTick: [{ do: 'status', id: 'chill', dur: 0.8, power: 0.35 }] } }] } },
            { id: 'second', name: 'Second Wall', desc: '+1 charge, and each brace takes 3s off your other cooldowns.', mods: { add: { charges: 1 }, onCast: [{ do: 'cd', slot: 'others', sec: 3 }] } },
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
            { id: 'crater', name: 'Smouldering Crater', desc: 'The impact leaves a crater for 5s that slows and deals 70% damage per second.', mods: { onEnd: [{ do: 'zone', zone: 'quake', r: 6, dur: 5, dps: 0.7, onTick: [{ do: 'status', id: 'chill', dur: 0.7, power: 0.3 }] }] } },
            { id: 'absorb', name: 'Shock Absorber', desc: 'Landing grants a barrier worth 9% of maximum health, plus 6% for each enemy hit.', mods: { onEnd: [{ do: 'barrier', pct: 0.09 }], onHit: [{ do: 'barrier', pct: 0.06 }] } },
            { id: 'descent', name: "Hunter's Descent", desc: 'Deals 60% more damage to enemies below 35% health.', mods: { add: { execute: 0.6 } } },
          ],
          2: [
            { id: 'rubble', name: 'Flying Rubble', desc: 'Eight boulders burst outward for 80% damage each.', mods: { onEnd: [{ do: 'shards', projectile: 'rock', count: 8, dmg: 0.8, speed: 26, range: 15 }] } },
            { id: 'sunder', name: 'Sunder', desc: 'Enemies hit take 25% more damage for 6s.', mods: { onHit: [{ do: 'status', id: 'vuln', dur: 6, power: 0.25 }] } },
            { id: 'fury', name: 'Rising Fury', desc: 'Land angry: 30% more damage and 35% faster primary attacks for 6s.', mods: { onEnd: [{ do: 'buff', id: 'power', dur: 6, power: 0.3 }, { do: 'buff', id: 'swift', dur: 6, power: 0.35 }] } },
          ],
          3: [
            { id: 'second', name: 'Second Impact', desc: 'A wider shockwave follows 0.8s later: 220% damage in 9m.', mods: { onEnd: [{ do: 'zone', zone: 'quake', r: 9, delay: 0.8, dur: 0, dmg: 2.2 }] } },
            { id: 'inward', name: 'Collapse', desc: 'The landing reaches 3m further and drags enemies in instead of throwing them up.', mods: { add: { r: 3 }, set: { knock: -14, knockUp: 2 } } },
            { id: 'arrival', name: "Champion's Arrival", desc: 'You and allies within 12m heal 22% of maximum health on landing and lose all harmful effects.', mods: { onEnd: [{ do: 'heal', pct: 0.22, r: 12 }, { do: 'cleanse', r: 12 }] } },
          ],
          4: [
            { id: 'cataclysm', name: 'Cataclysm', desc: 'Ten shockwaves race out from the impact, each passing through enemies for 140% damage.', mods: { onEnd: [{ do: 'shards', projectile: 'shockwave', count: 10, dmg: 1.4, speed: 24, range: 20, pierce: 9 }] } },
            { id: 'kings', name: 'Kingslayer', desc: 'Finish enemies below 25% health. A kill readies Titanfall again.', mods: { onHit: [{ do: 'cull', below: 0.25 }], onKill: [{ do: 'charge', slot: 'self' }] } },
            { id: 'mountain', name: 'Living Mountain', desc: 'For 8s after landing take 40% less damage, deal 35% more, and cannot be hurt at all for the first 1.2s.', mods: { onEnd: [{ do: 'buff', id: 'armor', dur: 8, power: 0.4 }, { do: 'buff', id: 'power', dur: 8, power: 0.35 }, { do: 'buff', id: 'invuln', dur: 1.2 }] } },
          ],
        },
      },
      {
        id: 'warden_oathbanner', name: 'Oath Banner', slot: 3, cd: 26, charges: 1, kind: 'deploy', unlock: 'warden_ach3',
        desc: 'Plant a banner for 10s. Within 9m, you and allies deal 25% more damage and heal 55% of your base damage per second.',
        params: { deploy: 'banner', range: 4, hp: 14, dur: 10, height: 2.6, aura: { r: 9, every: 0.5, heal: 0.55, onAlly: [{ do: 'buff', id: 'power', dur: 1, power: 0.25 }] } },
        upgrades: {
          1: [
            { id: 'drum', name: 'Drumbeat', desc: 'Primary attacks come back 30% faster near the banner.', mods: { push: { 'aura.onAlly': [{ do: 'buff', id: 'swift', dur: 1, power: 0.3 }] } } },
            { id: 'dread', name: 'Dread Colours', desc: 'Enemies near the banner are slowed by 35%.', mods: { push: { 'aura.onTick': [{ do: 'status', id: 'chill', dur: 1, power: 0.35 }] } } },
            { id: 'muster', name: 'Muster', desc: 'The banner covers 13m and grants 20% speed.', mods: { add: { 'aura.r': 4 }, push: { 'aura.onAlly': [{ do: 'buff', id: 'haste', dur: 1, power: 0.2 }] } } },
          ],
          2: [
            { id: 'plant', name: 'Driven Deep', desc: 'Planting the banner hits everything within 6m for 190% damage and stuns for 0.6s.', mods: { onCast: [{ do: 'explode', at: 'self', r: 6, dmg: 1.9, fx: 'slam', onHit: [{ do: 'status', id: 'stun', dur: 0.6 }] }] } },
            { id: 'burning', name: 'Burning Colours', desc: 'Enemies near the banner take 90% damage per second.', mods: { add: { 'aura.dps': 0.9 } } },
            { id: 'plated', name: 'Shield Wall', desc: 'Take 25% less damage near the banner.', mods: { push: { 'aura.onAlly': [{ do: 'buff', id: 'armor', dur: 1, power: 0.25 }] } } },
          ],
          3: [
            { id: 'last', name: 'Last Word', desc: 'When the banner falls or fades it explodes for 320% damage in 9m.', mods: { onEnd: [{ do: 'explode', r: 9, dmg: 3.2, knock: 8, fx: 'slam' }] } },
            { id: 'marked', name: 'Marked Ground', desc: 'Enemies near the banner take 25% more damage from everyone.', mods: { push: { 'aura.onTick': [{ do: 'status', id: 'vuln', dur: 1, power: 0.25 }] } } },
            { id: 'renew', name: 'Renewed Vows', desc: 'Near the banner, gain a barrier worth 3% of maximum health every half second.', mods: { push: { 'aura.onAlly': [{ do: 'barrier', pct: 0.03 }] } } },
          ],
          4: [
            { id: 'two', name: 'Two Oaths', desc: '+1 charge, and two banners can stand at once.', mods: { add: { charges: 1, max: 1 } } },
            { id: 'rod', name: 'Stormcaller Standard', desc: 'The banner hurls lightning at enemies within 18m: 100% damage every 0.8s, bouncing to 2 more.', mods: { set: { attack: { dmg: 1, every: 0.8, range: 18, projectile: 'spark', speed: 40, ricochet: 2 } } } },
            { id: 'refuse', name: 'Refuse to Fall', desc: 'Every 3.5s, you and allies near the banner cannot be hurt for 1s.', mods: { push: { 'aura.onAlly': [{ do: 'buff', id: 'invuln', dur: 1, icd: 3.5, all: true }] } } },
          ],
        },
      },
    ],
  ],
  mastery: {
    id: 'warden_mastery', name: 'Answer in Kind',
    desc: 'Being hurt winds up your next primary attack to deal 70% more damage (once every 3s). Kills grant a barrier worth 14% of maximum health.',
    stats: {},
    on: { hurt: [{ do: 'empower', slot: 0, mul: 1.7, n: 1, dur: 5, icd: 3 }], kill: [{ do: 'barrier', pct: 0.14 }] },
  },
};
