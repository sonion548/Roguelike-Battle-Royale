// Kestrel: the archer. Distance and rhythm: how far away is the target, and am I moving?
// Vocabulary: see the comment at the top of server/game/abilities.js.

const up = (id, name, desc, mods) => ({ id, name, desc, mods });
const RAIN = [{ do: 'status', id: 'chill', dur: 0.6, power: 0.25 }];

export default {
  id: 'kestrel', name: 'Kestrel', title: 'The High Wind', desc: 'Never stands where the arrow came from.',
  hp: 165, speed: 7.5, damage: 14.2, hunt: 1,
  abilities: [
    [
      {
        id: 'kestrel_longshot', name: 'Longshot', slot: 0, cd: 0.6, charges: 1, kind: 'projectile',
        desc: 'Loose an arrow for 100% damage, up to 30% more at 40m.',
        params: { projectile: 'arrow', dmg: 1, speed: 72, range: 95, r: 0.25, gravity: 5, bonusFar: 0.3, lock: 0.15 },
        upgrades: {
          1: [
            up('sky', 'From Above', 'Arrows that hit while your feet are off the ground deal 35% extra damage. Jump, then shoot.', { onHit: [{ do: 'dmg', dmg: 0.35, if: 'air', perCast: 1 }] }),
            up('opener', 'Opening Shot', 'An enemy that nobody has hurt for 3s takes 80% more damage from your arrow.', { set: { bonusFresh: 0.8 } }),
            up('feet', 'Quick Feet', 'Every arrow that hits brings your next utility 0.4s closer.', { onHit: [{ do: 'cd', slot: 2, sec: 0.4, perCast: 1 }] }),
          ],
          2: [
            up('needle', 'Through the Needle', 'Arrows pass through 3 enemies and deal 25% more after each. An enemy with nobody within 9m takes 15% more instead.', { set: { pierce: 3, pierceRamp: 0.25, bonusLone: 0.15 } }),
            up('beat', 'Fourth Beat', 'Every 4th arrow is a heavy one: 120% more damage, a flat path and twice as wide. It glints when it is next.', { set: { finisher: { every: 4, set: { projectile: 'heavy_arrow', gravity: 0, r: 0.5 }, mul: { dmg: 2.2 } } } }),
            up('ham', 'Hamstring', 'Every 3rd arrow that hits the same enemy stops its dash or leap and pins it to the spot for 0.6s. On players each further pin is half as long; one that would no longer hold deals 40% damage instead.', { onHit: [{ do: 'halt', every: 3, per: 'target' }, { do: 'status', id: 'root', dur: 0.6, every: 3, per: 'target', orDmg: 0.4 }] }),
          ],
          3: [
            up('gone', 'Already Gone', 'The bonus for distance grows to 70% at 40m. A hit from beyond 25m makes you 20% faster for 2s.', { set: { bonusFar: 0.7 }, onHit: [{ do: 'buff', id: 'haste', dur: 2, power: 0.2, if: 'far' }] }),
            up('never', 'Never Still', 'While you shoot, every 6m you move, dashes included, make your next arrow 60% stronger.', { onCast: [{ do: 'stride', dur: 2.5, metres: 6, onStep: [{ do: 'empower', slot: 0, mul: 1.6, n: 1, dur: 4 }] }] }),
            up('splinter', 'Splinterwood', 'Arrows burst on what they hit: 4 splinters fly at enemies within 12m for 20% damage each, or back into a lone one.', { onHit: [{ do: 'shards', projectile: 'nail', count: 4, dmg: 0.2, speed: 34, range: 14, homing: 9, cap: 2, perCast: 1 }] }),
          ],
          4: [
            up('shrike', 'Called Shot', 'Every 3rd arrow that hits calls a volley out of the sky: 0.4s later it strikes everyone within 2.5m of that spot for 190% damage.', { onHit: [{ do: 'zone', zone: 'arrows', r: 2.5, delay: 0.4, dur: 0.3, dmg: 1.9, dps: 0, every: 3 }] }),
            up('straight', 'Straight as Light', 'Your arrow arrives the moment you loose it, and passes through everyone within 90m. Distance adds only half as much damage.', { set: { kind: 'hitscan', range: 90, pierce: 9, fx: 'tracer' }, mul: { bonusFar: 0.5 }, with: { needle: {}, beat: { set: { 'finisher.set.r': 0.5 } } } }),
            up('twice', 'Twice on the Wing', 'For 3s after your utility every arrow is followed by another at 70% damage.', { other: { slot: 2, onCast: [{ do: 'double', slot: 0, dur: 3, mul: 0.7 }] } }),
          ],
        },
      },
      {
        id: 'kestrel_rattlebow', name: 'Rattlebow', slot: 0, cd: 0.5, charges: 1, kind: 'projectile', unlock: 'kestrel_ach0',
        desc: 'Loose 3 quick darts up to 34m for 28% damage each. Every dart that hits the same enemy within 4s makes the next deal 4% more, up to 40%.',
        params: { projectile: 'nail', dmg: 0.28, speed: 60, range: 34, r: 0.28, burst: 3, burstGap: 0.07, scatter: 1.2, ramp: 0.04, rampMax: 10, rampDur: 4, lock: 0.2, proc: 0.45 },
        upgrades: {
          1: [
            up('curl', 'Curling Feathers', 'Darts curve towards the enemy nearest to your aim.', { set: { homing: 3 } }),
            up('light', 'Light Load', 'You run 18% faster while you shoot and for a moment after.', { onCast: [{ do: 'buff', id: 'haste', dur: 0.8, power: 0.18 }] }),
            up('stitch', 'Three Stitches', 'If all three darts of an attack hit the same enemy, the seam tears for 22% extra damage.', { onHit: [{ do: 'mark', id: 'stitch', max: 3, dur: 0.35, full: [{ do: 'dmg', dmg: 0.22 }] }] }),
          ],
          2: [
            up('skip', 'Skipping Darts', 'Darts skip on to one more enemy within 12m. An enemy with nobody within 9m takes 18% more damage instead.', { set: { ricochet: 1, bonusLone: 0.18 } }),
            up('drum', 'Drumroll', 'Every 4th attack looses 7 darts instead of 3.', { set: { finisher: { every: 4, set: { burst: 7, burstGap: 0.045 } } } }),
            up('trail', 'Blood Trail', 'Darts leave wounds: 5% damage per second over 3s, up to 8 at once.', { onHit: [{ do: 'status', id: 'bleed', dur: 3, power: 0.05 }] }),
          ],
          3: [
            up('break', 'Break Contact', 'When you hit an enemy within 5m you spring 6m away from your aim, once every 4s. For 2s after it you shoot 40% faster.', { onHit: [{ do: 'step', dist: 6, dur: 0.2, dir: 'back', if: 'close', icd: 4 }, { do: 'buff', id: 'swift', dur: 2, power: 0.4, if: 'close', icd: 4 }] }),
            up('grudge', 'Score to Settle', 'The bonus for staying on one enemy grows to 80%.', { set: { rampMax: 20 } }),
            up('quiver', 'Rattling Quiver', 'Every 12th dart that hits refills a charge of your utility and heals you for 3% of maximum health.', { onHit: [{ do: 'charge', slot: 2, every: 12 }, { do: 'heal', pct: 0.03, every: 12 }] }),
          ],
          4: [
            up('hand', 'Loose Fingers', 'Every dart becomes a fan of three, each at 55% damage. Strong up close; beyond about 7m only one of the three hits.', { set: { count: 3, spread: 15 }, mul: { dmg: 0.55 } }),
            up('wheel', 'Pinwheel', 'Your utility throws 12 homing darts around the place you leave, 45% damage each. At most 4 hit the same enemy.', { other: { slot: 2, onCast: [{ do: 'shards', projectile: 'nail', count: 12, dmg: 0.45, speed: 36, range: 22, homing: 7, cap: 4 }] } }),
            up('line', 'Hooked Line', 'Every 3rd attack that hits the same enemy hooks a line into it for 3s: 45% damage per second, and 120% while it moves away from you.', { onHit: [{ do: 'attach', dur: 3, tick: 0.5, len: 0, dps: 0.45, flee: 0.75, every: 3, per: 'target' }] }),
          ],
        },
      },
    ],
    [
      {
        id: 'kestrel_volley', name: 'Fan Volley', slot: 1, cd: 6, charges: 1, kind: 'projectile',
        desc: 'Fire 5 arrows in a fan for 65% damage each. Within 4m all of them hit the same enemy.',
        params: { projectile: 'arrow', dmg: 0.65, count: 5, spread: 20, speed: 60, range: 40, r: 0.3, lock: 0.3, anim: 'Attack2' },
        upgrades: {
          1: [
            up('recoil', 'Recoil', 'The shot throws you 7m backwards.', { onCast: [{ do: 'step', dist: 7, dur: 0.22, dir: 'back' }], with: { ranks: { set: { spread: 11 } }, hundred: { set: { spread: 7 } } } }),
            up('tight', 'Tight Grip', 'The arrows fly side by side in a narrow fan of 7 degrees, 20m further and a third faster.', { set: { spread: 7 }, add: { range: 20, speed: 20 } }),
            up('clip', 'Clipped Wings', 'Enemies you hit cannot dash, leap or blink for 2s and are 20% slower.', { onHit: [{ do: 'ground', dur: 2 }, { do: 'status', id: 'chill', dur: 2, power: 0.2 }] }),
          ],
          2: [
            up('ranks', 'Two Ranks', 'Press again within 2.5s for a second fan at 50% damage.', { set: { follow: { window: 2.5, mul: { dmg: 0.5 } } } }),
            up('caltrops', 'Caltrops', 'Arrows that hit nobody come down just behind the spot you aimed at and stay in the ground for 6s. Whoever comes within 2m of one takes 80% damage and is 30% slower for 1.5s. An arrow that flew through somebody first does the same for 40%.', { set: { endAim: 1.5 }, onEnd: [{ do: 'deploy', kind: 'trap', deploy: 'snare', arm: 0.2, triggerR: 2, r: 2, dmg: 0.8, dur: 6, max: 10, if: 'miss', onHit: [{ do: 'status', id: 'chill', dur: 1.5, power: 0.3 }] }, { do: 'deploy', kind: 'trap', deploy: 'snare', arm: 0.2, triggerR: 2, r: 2, dmg: 0.4, dur: 6, max: 10, if: 'flown', onHit: [{ do: 'status', id: 'chill', dur: 1.5, power: 0.3 }] }] }),
            up('count', 'Counted Arrows', 'Each arrow that hits the same enemy deals 20% more than the one before it.', { set: { ramp: 0.2, rampMax: 4 } }),
          ],
          3: [
            up('return', 'Borrowed Arrows', 'At the end of their flight the arrows return to you and hit everyone on the way again for 55% damage.', { set: { returns: true, returnMul: 0.55, pierce: 3 }, with: { caltrops: {} } }),
            up('season', 'Open Season', 'Enemies you hit take 20% more damage from everyone for 4s.', { onHit: [{ do: 'status', id: 'vuln', dur: 4, power: 0.2 }] }),
            up('blown', 'Blown Back', 'Enemies you hit are thrown about 3m back. Against a wall they take 120% extra damage.', { onHit: [{ do: 'knock', v: 13, up: 4, wallDmg: 1.2, perCast: 1, per: 'target' }] }),
          ],
          4: [
            up('hundred', 'A Hundred Feathers', 'Three fans in half a second, each arrow at 65% of its damage.', { set: { burst: 3, burstGap: 0.18 }, mul: { dmg: 0.65 } }),
            up('one', 'The Big One', 'All five arrows become one: 420% damage through everyone in its way, up to 60% more at 40m.', { set: { count: 1, projectile: 'heavy_arrow', pierce: 9, r: 0.6, speed: 85, range: 70, dmg: 4.2, bonusFar: 0.6, knock: 8 }, with: { return: {}, tight: { mul: { dmg: 1.12 } }, count: { set: { ramp: 0 }, mul: { dmg: 1.2 } }, caltrops: { set: {} } } }),
            up('burst', 'Bursting Shafts', 'Every arrow also explodes where it strikes, on its way back as well: 60% damage in 3m, up to 3 times on the same enemy.', { onHit: [{ do: 'explode', r: 3, dmg: 0.6, fx: 'explode', perCast: 3, per: 'target' }], onEnd: [{ do: 'explode', r: 3, dmg: 0.6, fx: 'explode', perCast: 3, if: 'miss' }] }),
          ],
        },
      },
      {
        id: 'kestrel_headwind', name: 'Headwind', slot: 1, cd: 6, charges: 1, kind: 'cone', unlock: 'kestrel_ach1',
        desc: 'A gust from your cloak: 190% damage to everyone within 9m in front of you. They are thrown about 4m away, you glide 4m back.',
        params: { dmg: 1.9, range: 9, arc: 70, lock: 0.3, knock: 15, knockUp: 5, fx: 'cone', anim: 'Cast', onCast: [{ do: 'step', dist: 4, dur: 0.18, dir: 'back', perCast: 1 }] },
        upgrades: {
          1: [
            up('wall', 'Hard Landing', 'An enemy that is blown against a wall takes 130% extra damage. In the open it is dazed for 0.4s instead.', { onHit: [{ do: 'knock', v: 1, up: 0, wallDmg: 1.3, perCast: 1, per: 'target' }, { do: 'status', id: 'stun', dur: 0.4 }] }),
            up('still', 'Still Air', 'For 1.5s after the gust, enemy projectiles stop before they reach you, and you take 25% less damage from everything else.', { onCast: [{ do: 'ward', dur: 1.5, r: 2.2, n: 0 }, { do: 'buff', id: 'armor', dur: 1.5, power: 0.25 }] }),
            up('lee', 'Lee Side', 'You and allies within 10m run 30% faster for 3s.', { onCast: [{ do: 'buff', id: 'haste', dur: 3, power: 0.3, r: 10 }] }),
          ],
          2: [
            up('gust', 'Loaded Gust', 'Your next 3 primary attacks within 5s deal 60% more damage.', { onCast: [{ do: 'empower', slot: 0, mul: 1.6, n: 3, dur: 5 }] }),
            up('thermal', 'Thermal', 'The gust also lifts you 4m into the air and heals you for 6% of maximum health.', { onCast: [{ do: 'hop', v: 15 }, { do: 'heal', pct: 0.06 }] }),
            up('three', 'Arrows on the Wind', 'Three arrows ride on the gust side by side, 34m far: 55% damage each.', { onCast: [{ do: 'shards', projectile: 'arrow', count: 3, dmg: 0.55, speed: 55, range: 34, aim: 'forward', fan: 0.12, cap: 3 }] }),
          ],
          3: [
            up('cut', 'Cutting Wind', 'The gust leaves cuts that bleed for 35% damage per second over 4s.', { onHit: [{ do: 'status', id: 'bleed', dur: 4, power: 0.35 }] }),
            up('breath', 'Long Breath', 'The gust reaches 16m in a narrower cone. In the last third of its reach it deals 60% more.', { set: { range: 16, arc: 42, tip: 0.6 } }),
            up('ring', 'Ring of Wind', 'The gust blows in every direction, 8m far (12m with Long Breath), and deals 20% more damage. You stay where you are.', { set: { kind: 'nova', r: 8, fx: 'cone', onCast: [] }, mul: { dmg: 1.2 }, with: { breath: { set: { r: 12 } } } }),
          ],
          4: [
            up('tempest', 'Tempest', 'Two more gusts follow at 60% damage. Only the last one throws enemies away.', { set: { echo: 2, echoMul: 0.6, echoDelay: 0.35, knock: 0, knockUp: 0, echoWith: { add: { range: 4 } } }, onHit: [{ do: 'knock', v: 15, up: 5, if: 'last' }] }),
            up('front', 'Storm Front', 'The gust rolls on as a wall of wind, 32m far: 180% damage to everyone it passes through.', { onCast: [{ do: 'shards', projectile: 'shockwave', count: 1, dmg: 1.8, speed: 24, range: 32, r: 1.8, pierce: 9, aim: 'forward', hug: true }] }),
            up('slip', 'Riding the Gust', 'Your utility has all its charges again, and after your next one you shoot 50% faster for 3s.', { onCast: [{ do: 'charge', slot: 2, n: 3 }], other: { slot: 2, onCast: [{ do: 'buff', id: 'swift', dur: 3, power: 0.5 }] } }),
          ],
        },
      },
    ],
    [
      {
        id: 'kestrel_windstep', name: 'Windstep', slot: 2, cd: 5.5, charges: 2, kind: 'dash',
        desc: 'Dart 8m in the direction you are moving. 2 charges.',
        params: { dist: 8, dur: 0.2, dir: 'move', hitR: 0 },
        upgrades: {
          1: [
            up('parting', 'Parting Arrow', 'Each dash looses an arrow at the nearest enemy within 26m: 75% damage.', { onCast: [{ do: 'shards', projectile: 'arrow', count: 1, dmg: 0.75, speed: 60, range: 28, aim: 'nearest', homing: 4 }] }),
            up('rise', 'Rising Step', 'The dash also carries you 3m up, over rocks and fences.', { set: { up: 15 } }),
            up('slippery', 'Slippery', 'You can dash while you are rooted. The dash frees you from slows, roots, burns and poison and heals 3% of maximum health.', { set: { unroot: true }, onCast: [{ do: 'cleanse', pct: 0 }, { do: 'heal', pct: 0.03 }] }),
          ],
          2: [
            up('clean', 'Clean Getaway', 'If no enemy is within 6m where you arrive, you gain a barrier of 8% of maximum health.', { onEnd: [{ do: 'barrier', pct: 0.08, if: 'alone' }] }),
            up('pass', 'Talon Pass', 'You can dash through enemies: 100% damage, and they take 20% more from everyone for 3s.', { set: { hitR: 1.5, dmg: 1 }, onHit: [{ do: 'status', id: 'vuln', dur: 3, power: 0.2 }] }),
            up('dust', 'Dust in the Eyes', 'You kick up dust as you leave: enemies within 5m deal 30% less damage for 3s and take 40% damage.', { onCast: [{ do: 'explode', r: 5, dmg: 0.4, fx: 'land', onHit: [{ do: 'status', id: 'weak', dur: 3, power: 0.3 }] }] }),
          ],
          3: [
            up('running', 'Running Start', 'After a dash your next primary attack within 3s deals 100% more damage.', { onCast: [{ do: 'empower', slot: 0, mul: 2, n: 1, dur: 3 }] }),
            up('breakaway', 'Breakaway', 'The dash takes you 13m far, and nothing can hurt you on the way.', { add: { dist: 5, dur: 0.06 }, set: { invuln: 0.28 } }),
            up('reload', 'Hands Free', 'Each dash brings your secondary 1.5s and your special 1s closer.', { onCast: [{ do: 'cd', slot: 1, sec: 1.5 }, { do: 'cd', slot: 3, sec: 1 }] }),
          ],
          4: [
            up('twister', 'Whirlwind', 'A whirlwind stands where you left for 2.5s: it drags enemies within 5m in and deals 80% damage per second.', { onCast: [{ do: 'zone', zone: 'gravity', r: 5, dur: 2.5, dps: 0.8, pull: 6 }] }),
            up('straw', 'Straw Kestrel', 'You leave a straw bird for 3.5s that monsters attack. It shoots arrows at enemies within 26m: 55% damage, twice a second.', { onCast: [{ do: 'deploy', deploy: 'decoy', hp: 4, dur: 3.5, height: 1.8, taunt: true, max: 2, attack: { dmg: 0.55, every: 0.5, range: 26, projectile: 'arrow', speed: 55 } }] }),
            up('quick', 'Four Winds', 'You have 4 charges, and they come back 40% faster. Each dash is only 6m far.', { add: { charges: 2 }, mul: { cd: 0.6, dist: 0.75 } }),
          ],
        },
      },
      {
        id: 'kestrel_kitejump', name: 'Kite Jump', slot: 2, cd: 7.5, charges: 1, kind: 'leap', unlock: 'kestrel_ach2',
        desc: 'Sail 13m through the air in a high arc of 1.1s. You can shoot all the way.',
        params: { dist: 13, dur: 1.1, r: 0, landDmg: 0, toAim: false },
        upgrades: {
          1: [
            up('gust', 'Parting Gust', 'You take off with a blast of air: 80% damage within 5m, throwing enemies about 2m back.', { onCast: [{ do: 'explode', r: 5, dmg: 0.8, knock: 11, knockUp: 4, fx: 'land' }] }),
            up('soft', 'Soft Feathers', 'Landing heals you for 8% of maximum health.', { onEnd: [{ do: 'heal', pct: 0.08 }] }),
            up('far', 'Fair Wind', 'You sail 7m further.', { add: { dist: 7, dur: 0.25 } }),
          ],
          2: [
            up('shed', 'Shed Feathers', 'Sharp feathers rain where you took off: 110% damage per second within 5.5m for 2.5s.', { onCast: [{ do: 'zone', zone: 'arrows', r: 5.5, dur: 2.5, tick: 0.25, dps: 1.1 }] }),
            up('dive', 'Stoop', 'You come down like a falcon: 150% damage within 4m of where you land, and enemies are stunned for 0.4s.', { set: { r: 4, landDmg: 1.5 }, onHit: [{ do: 'status', id: 'stun', dur: 0.4 }] }),
            up('calm', 'Sure Landing', 'For 3s after you land your primary attacks come 35% faster.', { onEnd: [{ do: 'buff', id: 'swift', dur: 3, power: 0.35 }] }),
          ],
          3: [
            up('again', 'Kite String', 'Press again within 2.5s for a second jump, 10m far.', { set: { follow: { window: 2.5, mul: { dist: 0.77, dur: 0.8 } } } }),
            up('skin', 'Hollow Bones', 'For 2s from take-off you have a barrier of 14% of maximum health, and the first 2 projectiles miss you.', { onCast: [{ do: 'barrier', pct: 0.14 }, { do: 'ward', dur: 2, r: 1.8, n: 2 }] }),
            up('eyes', 'Eyes Above', 'Your next secondary within 4s deals 70% more damage.', { onCast: [{ do: 'empower', slot: 1, mul: 1.7, n: 1, dur: 4 }] }),
          ],
          4: [
            up('strafe', 'Strafing Run', 'Arrows rain down along your flight, 3m wide on either side: 130% damage, once per enemy and jump.', { onCast: [{ do: 'stride', dur: 1.3, metres: 3, onStep: [{ do: 'zone', zone: 'arrows', r: 3, delay: 0.25, dur: 0.3, dmg: 1.3, dps: 0 }] }] }),
            up('thunder', 'Bring the Weather', 'Your landing drags a storm along for 3s: 130% damage per second within 5m, and enemies in it are 30% slower.', { onEnd: [{ do: 'zone', zone: 'storm', r: 5, dur: 3, dps: 1.3, onTick: [{ do: 'status', id: 'chill', dur: 0.6, power: 0.3 }] }] }),
            up('endless', 'Endless Sky', 'Every primary attack that hits while you are in the air brings Kite Jump 1.5s closer.', { other: { slot: 0, onHit: [{ do: 'cd', slot: 2, sec: 1.5, if: 'air', perCast: 1 }] } }),
          ],
        },
      },
    ],
    [
      {
        id: 'kestrel_arrowfall', name: 'Arrowfall', slot: 3, cd: 22, charges: 1, kind: 'zone',
        desc: 'Arrows rain within 6m of the target for 4s, dealing 140% damage per second and slowing by 25%.',
        params: { zone: 'arrows', range: 50, r: 6, delay: 0.7, dur: 4, tick: 0.25, dps: 1.4, onTick: RAIN },
        upgrades: {
          1: [
            up('follow', 'Following Rain', 'The rain moves towards your aim at 3.5m a second.', { set: { drift: 3.5 } }),
            up('first', 'First Drops', 'The first arrows nail everyone to the ground: 120% damage and a root of 0.9s.', { set: { dmg: 1.2 }, onHit: [{ do: 'status', id: 'root', dur: 0.9 }] }),
            up('cover', 'Cloud Cover', 'The rain is so thick that enemy projectiles cannot pass into it. You and allies inside run 25% faster.', { set: { blocks: true }, onAlly: [{ do: 'buff', id: 'haste', dur: 0.8, power: 0.25 }] }),
          ],
          2: [
            up('gather', 'Gathering Clouds', 'The rain lasts 2s longer and grows by 3m while it falls.', { add: { dur: 2 }, set: { grow: 3 } }),
            up('eagle', 'Eye of the Rain', 'In the inner 2.4m the rain falls 60% harder.', { set: { core: 0.6 } }),
            up('hunt', 'Hunting Weather', 'Enemies in the rain take 20% more damage from your team.', { onTick: [{ do: 'status', id: 'vuln', dur: 0.6, power: 0.2 }] }),
          ],
          3: [
            up('cross', 'Sharpened Rain', 'While the rain falls your primary attacks come 40% faster, wherever you stand.', { onCast: [{ do: 'buff', id: 'swift', dur: 0, power: 0.4 }] }),
            up('fetch', 'Gleaned Arrows', 'Twice a second, the first enemy in the rain takes 1s off the rain\'s own cooldown and the next two 0.4s each.', { onTick: [{ do: 'cd', slot: 'self', sec: 0.6, icd: 0.5 }, { do: 'cd', slot: 'self', sec: 0.4, icd: 0.5, all: true, atOnce: 3 }] }),
            up('hail', 'Hailstones', 'Every second a heavy arrow falls on one enemy in the rain, the one you hit last if you can: 110% damage.', { onTick: [{ do: 'dmg', dmg: 1.1, one: true, icd: 1 }] }),
          ],
          4: [
            up('black', 'Black Sky', 'The rain covers 9m instead of 6m and falls 30% harder.', { add: { r: 3 }, mul: { dps: 1.3 } }),
            up('with', 'Walking Storm', 'The rain falls around you and moves with you, for 7s instead of 4s.', { set: { range: 0, withYou: true, delay: 0.2 }, add: { dur: 3 }, with: { follow: { set: { drift: 0 }, add: { r: 1.5 } } } }),
            up('last', 'The Last Arrow', 'When the rain ends, one great arrow strikes the middle: 420% damage in 5m and a stun of 0.8s.', { onEnd: [{ do: 'explode', r: 5, dmg: 4.2, knock: 6, fx: 'slam', onHit: [{ do: 'status', id: 'stun', dur: 0.8 }] }] }),
          ],
        },
      },
      {
        id: 'kestrel_fullgale', name: 'Full Gale', slot: 3, cd: 26, charges: 1, kind: 'buff', unlock: 'kestrel_ach3',
        desc: 'The wind takes you for 7s: you run 30% faster, shoot 45% faster, and your utility recharges twice as fast.',
        params: { dur: 7, r: 0, fx: 'buff', onCast: [{ do: 'buff', id: 'haste', dur: 7, power: 0.3 }, { do: 'buff', id: 'swift', dur: 7, power: 0.45 }], onPulse: [{ do: 'cd', slot: 2, sec: 0.5 }] },
        upgrades: {
          1: [
            up('up', 'Upwind', 'It begins with all charges of your utility back.', { onCast: [{ do: 'charge', slot: 2, n: 3 }] }),
            up('squall', 'Squall', 'It begins with a blast: 150% damage within 7m, throwing enemies about 4m away.', { onCast: [{ do: 'explode', r: 7, dmg: 1.5, knock: 15, knockUp: 5, fx: 'cone' }] }),
            up('coat', 'Wind Coat', 'It begins with a barrier of 16% of maximum health.', { onCast: [{ do: 'barrier', pct: 0.16 }] }),
          ],
          2: [
            up('carried', 'Carried Arrows', 'During the gale your primary attacks deal 45% extra damage to enemies further than 25m away, once per attack.', { onCast: [{ do: 'imbue', slot: 0, dur: 7, onHit: [{ do: 'dmg', dmg: 0.45, if: 'far', perCast: 1 }] }] }),
            up('static', 'Static', 'During the gale every 4th primary attack that hits sends lightning through up to 3 enemies: 90% damage.', { onCast: [{ do: 'imbue', slot: 0, dur: 7, onHit: [{ do: 'chain', dmg: 0.9, jumps: 3, r: 10, self: true, every: 4, perCast: 1 }] }] }),
            up('share', 'Shared Wind', 'Allies within 12m run 30% and shoot 30% faster as well. Without an ally near, you heal 2% of maximum health every second.', { onAlly: [], onCast: [{ do: 'buff', id: 'swift', dur: 7, power: 0.3, r: 12 }, { do: 'buff', id: 'haste', dur: 7, power: 0.3, r: 12 }], onPulse: [{ do: 'heal', pct: 0.01, if: 'solo' }] }),
          ],
          3: [
            up('keep', 'Keep It Blowing', 'Every primary attack that hits makes the gale last 0.35s longer, up to 5s more.', { onCast: [{ do: 'imbue', slot: 0, dur: 7, onHit: [{ do: 'prolong', slot: 3, sec: 0.35, max: 5, perCast: 1 }] }] }),
            up('miss', 'Hard to Hit', 'The gale turns the first 5 projectiles aside that would hit you, and all other damage is 15% weaker.', { onCast: [{ do: 'ward', dur: 7, r: 2, n: 5 }, { do: 'buff', id: 'armor', dur: 7, power: 0.15 }] }),
            up('drink', 'Drink the Wind', 'During the gale your primary attacks heal you for 1.2% of maximum health, once per attack.', { onCast: [{ do: 'imbue', slot: 0, dur: 7, onHit: [{ do: 'heal', pct: 0.012, perCast: 1 }] }] }),
          ],
          4: [
            up('double', 'Double Draw', 'During the gale you shoot every primary attack twice, the second time at 50% damage.', { onCast: [{ do: 'double', slot: 0, dur: 7, mul: 0.5 }] }),
            up('wallw', 'Eye of the Gale', 'The gale rages around you as well: 150% damage per second within 7m, and enemies there are 35% slower.', { set: { r: 7, dps: 1.5 }, onTick: [{ do: 'status', id: 'chill', dur: 0.7, power: 0.35 }] }),
            up('fall', 'Dead Calm', 'When the gale ends, arrows rain within 9m of you for 3s: 220% damage per second.', { onEnd: [{ do: 'zone', zone: 'arrows', r: 9, dur: 3, tick: 0.25, dps: 2.2, withYou: true }] }),
          ],
        },
      },
    ],
  ],
  mastery: {
    id: 'kestrel_mastery', name: 'Tailwind',
    desc: 'You move 6% faster and have one more jump in the air. A hit from beyond 25m brings your utility 0.6s closer, once a second.',
    stats: { speed: 0.06, jumps: 1 },
    on: { hit: [{ do: 'cd', slot: 2, sec: 0.6, if: 'far', icd: 1 }] },
  },
};
