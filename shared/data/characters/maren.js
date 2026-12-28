// Maren: the tide-caller. Decides where a fight takes place: everybody is slowed, dragged or held, and her side heals.
// Vocabulary: see the comment at the top of server/game/abilities.js.

const up = (id, name, desc, mods) => ({ id, name, desc, mods });
const slow = (power, dur = 0.8) => ({ do: 'status', id: 'chill', dur, power });
const WAKE = { zone: 'tide', r: 2.4, dur: 3, heal: 0.5, onTick: [slow(0.35)] };

export default {
  id: 'maren', name: 'Maren', title: 'The Slow Tide', desc: 'Patient as the sea, and just as hard to argue with.',
  hp: 168, speed: 7, damage: 11.4, hunt: 1.8,
  abilities: [
    [
      {
        id: 'maren_waterbolt', name: 'Water Bolt', slot: 0, cd: 0.6, charges: 1, kind: 'projectile',
        desc: 'A bolt for 100% damage that turns towards the enemy nearest to your aim. Heal for 8% of the damage dealt.',
        params: { projectile: 'waterbolt', dmg: 1, speed: 42, range: 48, r: 0.4, homing: 2.5, seek: 'aim', lifesteal: 0.08, lock: 0.15 },
        upgrades: {
          1: [
            up('soak', 'Soaked Boots', 'Bolts slow enemies by 22% for 1.5s.', { onHit: [slow(0.22, 1.5)] }),
            up('sip', 'Long Draught', 'Bolts heal you for 20% of their damage instead of 8%. At full health this becomes a barrier, up to 12% of maximum health.', { set: { lifesteal: 0.2, overheal: 0.12 } }),
            up('skip', 'Skipping Stone', 'A bolt skips on to one more enemy within 12m.', { set: { ricochet: 1 } }),
          ],
          2: [
            up('still', 'Still Waters', 'Hold back for 1.5s and the next bolt runs deep: 240% damage, and it roots for 0.6s. A glint shows that it is ready.', { set: { patient: { after: 1.5, mul: { dmg: 2.4 }, onHit: [{ do: 'status', id: 'root', dur: 0.6 }] } } }),
            up('salt', 'Salt in the Wound', 'Bolts deal 30% more damage to enemies that are slowed.', { set: { 'bonus.chill': 0.3 } }),
            up('third', 'Third Wave', 'Every 3rd bolt breaks like a wave: 150% damage in 3m.', { set: { finisher: { every: 3, mul: { dmg: 1.5 }, set: { splash: 3 } } } }),
          ],
          3: [
            up('twin', 'Twin Streams', 'Two bolts at a time, each at 63% damage.', { set: { count: 2, spread: 7 }, mul: { dmg: 0.63 } }),
            up('puddle', 'Puddle Jumper', 'Every 5th cast that hits leaves a pool, 3m wide, for 4s: it heals you and allies for 90% of your base damage per second and hurts enemies for 60%.', { onHit: [{ do: 'zone', zone: 'tide', r: 3, dur: 4, heal: 0.9, dps: 0.6, every: 5 }] }),
            up('mark', 'High-water Mark', 'Every hit raises the water around an enemy. At the 6th it closes over their head: 190% damage and a stun of 0.5s.', { onHit: [{ do: 'mark', id: 'water', max: 6, dur: 6, full: [{ do: 'dmg', dmg: 1.9 }, { do: 'status', id: 'stun', dur: 0.5 }] }] }),
          ],
          4: [
            up('rain', 'Three Drops', 'Each cast pours three smaller bolts in quick succession: 48% damage each.', { set: { burst: 3, burstGap: 0.09 }, mul: { dmg: 0.48 } }),
            up('rising', 'Rising Tide', 'Every hit on the same enemy makes the next one 8% stronger, up to 56%. Three seconds without a hit and the water falls again.', { set: { ramp: 0.08, rampMax: 7 } }),
            up('shoal', 'Shoal', 'Every 5th cast sends out 4 water spirits as well. They hunt enemies within 24m for 50% damage each.', { onCast: [{ do: 'shards', projectile: 'spark', count: 4, dmg: 0.5, speed: 22, range: 34, homing: 7, arm: 0.15, up: 0.6, cap: 0, every: 5 }] }),
          ],
        },
      },
      {
        id: 'maren_ebbwave', name: 'Ebb and Flow', slot: 0, cd: 0.85, charges: 1, kind: 'projectile', unlock: 'maren_ach0',
        desc: 'A wave rolls 17m out and back again, through everybody: 110% damage each way. Heal for 8% of the damage dealt.',
        params: { projectile: 'wave', dmg: 1.1, speed: 40, range: 17, r: 1.6, lifesteal: 0.08, pierce: 9, returns: true, hug: true, lock: 0.2, proc: 0.7 },
        upgrades: {
          1: [
            up('broad', 'Broad Crest', 'The wave is half as wide again and rolls 4m further.', { mul: { r: 1.5 }, add: { range: 4 } }),
            up('fresh', 'Fresh Water', 'Every wave that comes home heals you for 1.5% of maximum health.', { onCatch: [{ do: 'heal', pct: 0.015 }] }),
            up('brine', 'Brine', 'Every 4th wave that hits the same enemy marks it for 3s: it takes 15% more damage from you and your team.', { onHit: [{ do: 'status', id: 'vuln', dur: 3, power: 0.15, every: 4, per: 'target' }] }),
          ],
          2: [
            up('ebb', 'Strong Ebb', 'The way back hits 60% harder.', { set: { returnMul: 1.6 } }),
            up('haul', 'Haul In', 'On its way back the wave tugs enemies about 1m towards you.', { onHit: [{ do: 'pull', v: 9, stop: 3, if: 'back' }] }),
            up('chop', 'Choppy Sea', 'Waves come 22% faster.', { mul: { cd: 0.82 } }),
          ],
          3: [
            up('cross', 'Cross Sea', 'Two waves side by side, each at 64% damage. Both can hit the same enemy.', { set: { count: 2, spread: 9 }, mul: { dmg: 0.64 } }),
            up('deep', 'Knee-deep', 'Waves slow by 25% for 1.5s, and every 3rd wave that hits the same enemy roots it for 0.6s.', { onHit: [slow(0.25, 1.5), { do: 'status', id: 'root', dur: 0.6, every: 3, per: 'target' }] }),
            up('seventh', 'The Seventh Wave', 'Every 4th wave is the big one that sailors warn of: twice the size and 90% more damage. (They cannot count.)', { set: { finisher: { every: 4, mul: { r: 2, dmg: 1.9 } } } }),
          ],
          4: [
            up('again', 'Restless Sea', 'A wave that comes home rolls out once more at 55% damage.', { set: { rally: 1, rallyMul: 0.55 } }),
            up('break', 'Breakers', 'Where the wave turns it breaks: 80% damage in 3.5m.', { onEnd: [{ do: 'explode', r: 3.5, dmg: 0.8, fx: 'water_burst' }] }),
            up('swell', 'Long Swell', 'Every hit on the same enemy makes the next one 7% stronger, up to 56%, and the wave rolls 3m further.', { set: { ramp: 0.07, rampMax: 8 }, add: { range: 3 } }),
          ],
        },
      },
    ],
    [
      {
        id: 'maren_bubble', name: 'Snare Bubble', slot: 1, cd: 8, charges: 1, kind: 'projectile',
        desc: 'A slow bubble that bursts for 130% damage in 3.5m and roots for 1.1s.',
        params: { projectile: 'bubble', dmg: 1.3, speed: 22, range: 36, r: 0.7, splash: 3.5, lock: 0.3, anim: 'Attack2', onHit: [{ do: 'status', id: 'root', dur: 1.1 }] },
        upgrades: {
          1: [
            up('big', 'Deep Breath In', 'A bigger bubble: it bursts 2m wider and is easier to hit with.', { add: { splash: 2, r: 0.4 } }),
            up('brisk', 'Brisk Current', 'The bubble flies 80% faster and turns towards the enemy nearest to your aim.', { mul: { speed: 1.8 }, set: { homing: 2.5, seek: 'aim' } }),
            up('film', 'Soap Film', 'Every enemy caught gives you a barrier of 6% of maximum health, up to 3 times.', { onHit: [{ do: 'barrier', pct: 0.06, foes: 3 }] }),
          ],
          2: [
            up('under', 'Held Under', 'Whoever is caught drowns: 140% extra damage over 2s.', { onHit: [{ do: 'attach', dur: 2.1, dps: 0.7, free: true }] }),
            up('gather', 'Undertow', 'The burst drags everyone about 2.5m to its middle before it holds them.', { set: { knock: -13.5, knockUp: 2 } }),
            up('log', 'Waterlogged', 'Whoever is caught deals 30% less damage and is 30% slower for 3s.', { onHit: [{ do: 'status', id: 'weak', dur: 3, power: 0.3 }, slow(0.3, 3)] }),
          ],
          3: [
            up('foam', 'Slippery Foam', 'It leaves foam for 4s, 5.5m to every side. Enemies in it take 60% damage per second and cannot dash, leap or blink.', { onEnd: [{ do: 'zone', zone: 'tide', r: 5.5, dur: 4, dps: 0.6, onTick: [{ do: 'ground', dur: 0.7 }] }] }),
            up('pop', 'Pop Pop', 'Everybody caught pops once more after 0.7s: 100% damage in 3.5m, twice into the same enemy at most.', { onHit: [{ do: 'later', after: 0.7, then: [{ do: 'explode', r: 3.5, dmg: 1, cap: 2, fx: 'water_burst' }] }] }),
            up('drink', 'Drink Up', 'Every enemy caught heals you and allies within 12m for 6% of maximum health, up to 3 times.', { onHit: [{ do: 'heal', pct: 0.06, r: 12, foes: 3 }] }),
          ],
          4: [
            up('bath', 'Bubble Bath', 'Blow three bubbles side by side, each at 65% damage. They burst at your aim point at the latest.', { set: { count: 3, spread: 12, endAim: true }, mul: { dmg: 0.65 } }),
            up('float', 'Floating Prison', 'The bubble closes round everyone caught: they float up and are stunned for 1.2s, and take 40% more damage from the burst.', { mul: { dmg: 1.4 }, set: { knockUp: 9, onHit: [{ do: 'status', id: 'stun', dur: 1.2 }] }, with: { gather: {} } }),
            up('second', 'Second Breath', 'Carry a second bubble, and bubbles come back a fifth faster.', { add: { charges: 1 }, mul: { cd: 0.8 } }),
          ],
        },
      },
      {
        id: 'maren_whirlpool', name: 'Whirlpool', slot: 1, cd: 9, charges: 1, kind: 'zone', unlock: 'maren_ach1',
        desc: 'After 0.5s a whirlpool opens within 28m for 4s: it draws enemies within 5m to its middle and deals 70% damage per second.',
        params: { zone: 'whirlpool', range: 28, r: 5, delay: 0.5, dur: 4, tick: 0.5, dps: 0.7, pull: 8, lock: 0.3, anim: 'Cast' },
        upgrades: {
          1: [
            up('wide', 'Wider Rings', 'The whirlpool reaches 1.8m further on every side.', { add: { r: 1.8 } }),
            up('sudden', 'Sudden Depth', 'It opens at once and hits everybody in it for 70% damage.', { set: { delay: 0.1, dmg: 0.7 } }),
            up('eddy', 'Healing Eddy', 'You and allies in it heal 120% of your base damage per second.', { set: { heal: 1.2 } }),
          ],
          2: [
            up('eye', 'The Eye', 'It hurts twice as much in the inner 3m.', { set: { core: 1 } }),
            up('heavy', 'Heavy Skirts', 'Enemies in it are 35% slower and cannot dash, leap or blink.', { onTick: [slow(0.35, 0.7), { do: 'ground', dur: 0.7 }] }),
            up('silt', 'Silt', 'Enemies in it take 18% more damage from everyone.', { onTick: [{ do: 'status', id: 'vuln', dur: 0.8, power: 0.18 }] }),
          ],
          3: [
            up('drift', 'Drifting Mouth', 'The whirlpool follows your aim at 5m per second.', { set: { drift: 5 } }),
            up('spout', 'Waterspout', 'When it closes a waterspout throws everyone in it into the air: 180% damage.', { onEnd: [{ do: 'explode', r: 5, dmg: 1.8, knock: 1, knockUp: 12, fx: 'water_burst' }], with: { wide: { set: { r: 6.8 } } } }),
            up('drain', 'Down the Drain', 'Every half second an enemy spends in it brings your utility and your special 0.25s closer.', { onTick: [{ do: 'cd', slot: 2, sec: 0.25, icd: 0.5 }, { do: 'cd', slot: 3, sec: 0.25, icd: 0.5 }] }),
          ],
          4: [
            up('abyss', 'The Abyss', 'It lasts 2s longer, pulls harder and deals 60% more damage.', { add: { dur: 2 }, mul: { pull: 2.2, dps: 1.6 } }),
            up('two', 'Two Mouths', 'Carry a second whirlpool.', { add: { charges: 1 } }),
            up('rim', 'No Way Out', 'Whoever reaches its rim slides back to the middle, once every 1.5s, and takes 80% damage each time. Dashes and leaps still get out.', { set: { rim: 1.5, rimDmg: 0.8 } }),
          ],
        },
      },
    ],
    [
      {
        id: 'maren_riptide', name: 'Riptide', slot: 2, cd: 7, charges: 1, kind: 'dash',
        desc: 'Surf 10m on a wave, leaving water for 3s that slows enemies by 35% and heals allies.',
        params: { dist: 10, dur: 0.32, dir: 'move', hitR: 0, trail: WAKE },
        upgrades: {
          1: [
            up('cold', 'Cold Current', 'The water slows by 55%, and enemies in it deal 15% less damage.', { set: { 'trail.onTick': [slow(0.55), { do: 'status', id: 'weak', dur: 0.8, power: 0.15 }] } }),
            up('balm', 'Kind Water', 'The water heals two and a half times as much.', { mul: { 'trail.heal': 2.5 } }),
            up('long', 'Longshore', 'You surf 5m further.', { add: { dist: 5, dur: 0.14 } }),
          ],
          2: [
            up('rinse', 'Rinse', 'Setting off washes every harmful effect from you and heals 6% of maximum health.', { onCast: [{ do: 'cleanse' }, { do: 'heal', pct: 0.06 }] }),
            up('slip', 'Slipstream', 'You and allies in the water run 35% faster, and for 1.5s after leaving it.', { push: { 'trail.onAlly': [{ do: 'buff', id: 'haste', dur: 1.5, power: 0.35 }] } }),
            up('bowl', 'Bowled Over', 'The wave hits enemies in your way for 120% damage and throws them about 2m.', { set: { hitR: 1.8, dmg: 1.2, knock: 11, knockUp: 4 } }),
          ],
          3: [
            up('twice', 'Ebb Tide', 'Press again within 3s to surf once more, 7m far.', { set: { follow: { window: 3, mul: { dist: 0.7, dur: 0.7 } } } }),
            up('crest', 'On the Crest', 'You arrive behind a barrier of 10% of maximum health, and your next 2 primary casts deal 60% more damage.', { onEnd: [{ do: 'barrier', pct: 0.1 }, { do: 'empower', slot: 0, mul: 1.6, n: 2, dur: 5 }] }),
            up('jelly', 'Jellyfish', 'The water stings: 130% damage at the first touch, then 80% per second.', { set: { 'trail.dps': 0.8 }, push: { 'trail.onTick': [{ do: 'dmg', dmg: 1.3, tcd: 4 }] } }),
          ],
          4: [
            up('plain', 'Flood Plain', 'The water spreads 4m to each side and stays for 7s.', { set: { 'trail.r': 4, 'trail.dur': 7 } }),
            up('tow', 'Tow Line', 'The wave takes up to 3 enemies along. They take 40% damage, and where it breaks 130% more and a stun of 0.6s.', { set: { carry: 3, hitR: 1.8, dmg: 0.4 }, onArrive: [{ do: 'dmg', dmg: 1.3 }, { do: 'status', id: 'stun', dur: 0.6 }], with: { bowl: { set: { dmg: 1.6, knock: 0, knockUp: 0 } } } }),
            up('wall', 'Breakwater', 'The water stands up as a wall: enemy projectiles stop at it, and whoever touches it first is hit for 110% damage.', { set: { 'trail.blocks': true }, push: { 'trail.onTick': [{ do: 'dmg', dmg: 1.1, tcd: 4 }] } }),
          ],
        },
      },
      {
        id: 'maren_tideshell', name: 'Tide Shell', slot: 2, cd: 8, charges: 1, kind: 'buff', unlock: 'maren_ach2',
        desc: 'Water closes round you for 3s: a barrier of 18% of maximum health and 30% speed.',
        params: { dur: 3, r: 0, onCast: [{ do: 'barrier', pct: 0.18 }, { do: 'buff', id: 'haste', dur: 0, power: 0.3 }] },
        upgrades: {
          1: [
            up('thick', 'Mother of Pearl', 'Another 9% barrier, and the water stays 1s longer.', { add: { dur: 1 }, onCast: [{ do: 'barrier', pct: 0.09 }] }),
            up('deflect', 'Smooth Shell', 'The first 4 projectiles that would hit you slide off.', { onCast: [{ do: 'ward', dur: 4, r: 1.8, n: 4 }] }),
            up('swim', 'Let It Carry You', 'You start with a dash of 7m in the direction you are moving.', { onCast: [{ do: 'step', dist: 7, dur: 0.24, dir: 'move' }] }),
          ],
          2: [
            up('share', 'Room for Two', 'Allies within 10m get the barrier and the speed too. With nobody near, you heal 8% of maximum health instead.', { onCast: [{ do: 'barrier', pct: 0.18, r: 10, if: 'company' }, { do: 'buff', id: 'haste', dur: 3, power: 0.3, r: 10, if: 'company' }, { do: 'heal', pct: 0.08, if: 'solo' }] }),
            up('clear', 'Clear Water', 'The water washes harmful effects away as you cast and twice a second while it lasts.', { onCast: [{ do: 'cleanse' }], onPulse: [{ do: 'cleanse' }] }),
            up('cold', 'Cold Spray', 'Enemies within 6m are 40% slower and take 60% damage per second.', { set: { r: 6, dps: 0.6 }, onTick: [slow(0.4)] }),
          ],
          3: [
            up('burst', 'Burst Shell', 'When the water falls it bursts: 160% damage in 5m, throwing enemies about 2m back.', { onEnd: [{ do: 'explode', r: 5, dmg: 1.6, knock: 11, knockUp: 4, fx: 'water_burst' }] }),
            up('sting', 'Urchin', 'Whoever hurts you while it lasts is hurt for 25% of that damage.', { onHurt: [{ do: 'thorns', share: 0.25 }] }),
            up('sleep', 'Breathing Space', 'When the water falls you heal 9% of maximum health.', { onEnd: [{ do: 'heal', pct: 0.09 }] }),
          ],
          4: [
            up('pearl', 'Black Pearl', 'While it lasts a blow that should kill you breaks the shell instead, and you keep fighting.', { set: { saves: true }, add: { dur: 1 } }),
            up('flow', 'Go with the Flow', 'For 5s your primary attacks come 35% faster and deal 25% more damage.', { onCast: [{ do: 'buff', id: 'swift', dur: 5, power: 0.35 }, { do: 'empower', slot: 0, mul: 1.25, n: 99, dur: 5 }] }),
            up('springs', 'Water Everywhere', 'You leave a small spring where you cast it: for 6s it heals you and allies within 5m for 110% of your base damage per second and deals 70% damage per second to enemies.', { onCast: [{ do: 'zone', zone: 'tide', r: 5, dur: 6, heal: 1.1, dps: 0.7 }] }),
          ],
        },
      },
    ],
    [
      {
        id: 'maren_spring', name: 'Tidespring', slot: 3, cd: 24, charges: 1, kind: 'deploy',
        desc: 'Raise a spring for 10s that heals allies within 7m for 110% of your base damage per second and slows enemies by 30%.',
        params: { deploy: 'tide_spring', range: 10, hp: 12, dur: 10, aura: { r: 7, every: 0.5, heal: 1.1, onTick: [slow(0.3)] } },
        upgrades: {
          1: [
            up('deep', 'Deep Source', 'The spring lasts 6s longer and has 60% more health.', { add: { dur: 6 }, mul: { hp: 1.6 } }),
            up('icy', 'Meltwater', 'It slows by 50%, and enemies near it deal 15% less damage.', { set: { 'aura.onTick': [slow(0.5), { do: 'status', id: 'weak', dur: 0.8, power: 0.15 }] } }),
            up('broad', 'Broad Basin', 'It reaches 2.5m further and heals 20% more.', { add: { 'aura.r': 2.5 }, mul: { 'aura.heal': 1.2 } }),
          ],
          2: [
            up('salt', 'Salt Spring', 'Enemies near it take 90% damage per second.', { set: { 'aura.dps': 0.9 } }),
            up('bless', 'Sailors\' Blessing', 'You and allies near it deal 20% more damage.', { push: { 'aura.onAlly': [{ do: 'buff', id: 'power', dur: 0.8, power: 0.2 }] } }),
            up('over', 'Overflow', 'As it rises it gives you and allies within 8m a barrier of 14% of maximum health.', { onCast: [{ do: 'barrier', pct: 0.14, r: 8 }] }),
          ],
          3: [
            up('carry', 'Come Along', 'Press again to call the spring to you, twice.', { set: { calls: 2 } }),
            up('spit', 'Spitting Spring', 'The spring spits water at enemies within 20m: 55% damage every 0.8s.', { set: { attack: { dmg: 0.55, every: 0.8, range: 20, projectile: 'waterbolt', speed: 38, homing: 3 } } }),
            up('last', 'Last Gush', 'Press again to make it erupt; it also does when it dries up or is broken: 300% damage in 7m, and you and allies within 12m heal 14% of maximum health. With Come Along the first press erupts and brings it to you.', { set: { break: true }, with: { carry: { set: { calls: 1 } } }, onEnd: [{ do: 'explode', r: 7, dmg: 3, knock: 6, knockUp: 6, fx: 'water_burst' }, { do: 'heal', pct: 0.14, r: 12 }] }),
          ],
          4: [
            up('pull', 'Maelstrom', 'The spring draws enemies towards it and deals 110% damage per second.', { set: { 'aura.pull': 3.2 }, add: { 'aura.dps': 1.1 } }),
            up('twins', 'Twin Springs', 'Carry a second spring. Both can stand at once.', { add: { charges: 1, max: 1 } }),
            up('nobody', 'Nobody Drowns', 'It lifts fallen allies within 8m of it to their feet as it rises. You and allies near it take 30% less damage.', { onCast: [{ do: 'lift', r: 8, frac: 1 }], push: { 'aura.onAlly': [{ do: 'buff', id: 'armor', dur: 0.8, power: 0.3 }] } }),
          ],
        },
      },
      {
        id: 'maren_greatwave', name: 'The Great Wave', slot: 3, cd: 18, charges: 1, kind: 'projectile', unlock: 'maren_ach3',
        desc: 'A wall of water 6m wide rolls 32m over everything: 340% damage, and it washes enemies about 3m away. You and allies within 10m heal 14% of maximum health.',
        params: { projectile: 'wave', dmg: 3.4, speed: 17, range: 32, r: 3, pierce: 30, hug: true, knock: 13, knockUp: 5, lock: 0.4, anim: 'Cast', onCast: [{ do: 'heal', pct: 0.14, r: 10 }] },
        upgrades: {
          1: [
            up('cold', 'Winter Sea', 'Whoever it hits is 50% slower for 3s.', { onHit: [slow(0.5, 3)] }),
            up('foam', 'Riding Foam', 'You run 45% faster for 4s, so that you can follow your wave.', { onCast: [{ do: 'buff', id: 'haste', dur: 4, power: 0.45 }] }),
            up('life', 'Lifeline', 'Every enemy hit gives you and allies within 14m a barrier of 6% of maximum health, up to 4 times.', { onHit: [{ do: 'barrier', pct: 0.06, r: 14, foes: 4 }] }),
          ],
          2: [
            up('crash', 'Crashing Down', 'Whoever it hits is stunned for 0.7s.', { onHit: [{ do: 'status', id: 'stun', dur: 0.7, perCast: 1, per: 'target' }] }),
            up('ocean', 'Open Ocean', 'It rolls 18m further, and hits harder the further it has come, up to 70% at 40m.', { add: { range: 18 }, set: { bonusFar: 0.7 } }),
            up('strip', 'Strip the Decks', 'It tears off half the barrier of whoever it hits, and they take 20% more damage from everyone for 4s.', { onHit: [{ do: 'strip', frac: 0.5 }, { do: 'status', id: 'vuln', dur: 4, power: 0.2 }] }),
          ],
          3: [
            up('wake', 'Standing Water', 'It leaves water behind for 4s: 75% damage per second to enemies, and as much healing for you and allies.', { set: { trail: { zone: 'tide', r: 3, dur: 4, dps: 0.75, heal: 0.75 } } }),
            up('after', 'Aftermath', 'A smaller wave follows after 0.8s at 50% damage.', { set: { echo: 1, echoMul: 0.5, echoDelay: 0.8 } }),
            up('beach', 'Shipwreck', 'The first enemy it hits is dashed to pieces: 160% damage to everyone within 5m of it.', { onHit: [{ do: 'explode', r: 5, dmg: 1.6, fx: 'water_burst', perCast: 1 }] }),
          ],
          4: [
            up('wall', 'Wall of the World', 'The wave is 3m wider and deals 70% more damage.', { add: { r: 1.5 }, mul: { dmg: 1.7 } }),
            up('home', 'What the Sea Takes', 'At the end the wave turns and rolls home, dragging enemies towards you instead: another 65% of its damage.', { set: { returns: true, returnMul: 0.65 }, onHit: [{ do: 'pull', v: 14, if: 'back' }] }),
            up('all', 'Sea on All Sides', 'Seven waves roll out in every direction, each 15m far at 75% damage.', { set: { count: 7, spread: 308.6, range: 15 }, mul: { dmg: 0.75 }, with: { ocean: { set: { range: 7 } } } }),
          ],
        },
      },
    ],
  ],
  mastery: {
    id: 'maren_mastery', name: 'Deep Current',
    desc: '25% more healing received and 20% more barrier. After your secondary or your utility the next primary cast deals 40% more damage.',
    stats: { healGain: 0.25, barrierGain: 0.2 },
    on: { cast: [{ do: 'empower', slot: 0, mul: 1.4, n: 1, dur: 6, ofSlot: 1 }, { do: 'empower', slot: 0, mul: 1.4, n: 1, dur: 6, ofSlot: 2 }] },
  },
};
