// Nyx: the assassin. Chooses the moment and the side she strikes from, and has very little health if she chose wrong.
// Vocabulary: see the comment at the top of server/game/abilities.js.

// Hides whoever stands in her smoke and has not attacked for a second.
const LURK = { do: 'buff', id: 'stealth', dur: 0.7, ambush: 0.4, if: 'calm' };
const smoke = (more) => ({ do: 'zone', zone: 'smoke', r: 4, dur: 4, onAlly: [LURK], ...more });

export default {
  id: 'nyx', name: 'Nyx', title: 'The Quiet Knife', desc: 'You will hear about her afterwards.',
  hp: 195, speed: 7.7, damage: 15.4, hunt: 0.7, royale: 0.88,
  abilities: [
    [
      {
        id: 'nyx_twinfang', name: 'Twin Fang', slot: 0, cd: 0.55, charges: 1, kind: 'melee',
        desc: 'Two quick cuts for 65% damage each. Cuts from behind deal 40% more.',
        params: { dmg: 0.65, range: 3, arc: 100, hits: 2, hitGap: 0.12, lock: 0.2, bonusBack: 0.4 },
        upgrades: {
          1: [
            { id: 'wound', name: 'Deep Cuts', desc: 'Cuts from behind leave wounds that bleed for 12% damage per second over 3s, up to 8 at once.', mods: { onHit: [{ do: 'status', id: 'bleed', dur: 3, power: 0.12, if: 'behind' }] } },
            { id: 'pounce', name: 'Pounce', desc: 'If nobody is in reach, your attack leaps at an enemy up to 4m further away. Once every 3s.', mods: { set: { pounce: 4 } } },
            { id: 'steal', name: 'Stolen Steps', desc: 'Every 3rd attack that hits the same enemy steals 25% of its speed for 2s and gives it to you.', mods: { onHit: [{ do: 'status', id: 'chill', dur: 2, power: 0.25, every: 3, per: 'target' }, { do: 'buff', id: 'haste', dur: 2, power: 0.25, every: 3, per: 'target' }] } },
          ],
          2: [
            { id: 'gap', name: 'Find the Gap', desc: 'After 6 cuts you have found the gap in an enemy\'s guard: your next cut within 5s deals 90% extra damage, or 200% from behind.', mods: { onHit: [{ do: 'dmg', dmg: 2, use: 'gap', if: 'behind' }, { do: 'dmg', dmg: 0.9, use: 'gap', if: 'front' }, { do: 'mark', id: 'cuts', max: 6, dur: 4, full: [{ do: 'mark', id: 'gap', max: 1, dur: 5 }] }] } },
            { id: 'breath', name: 'Stolen Breath', desc: 'Every cut heals you for 0.4% of maximum health, or 1.2% from behind.', mods: { onHit: [{ do: 'heal', pct: 0.012, if: 'behind', atOnce: 1 }, { do: 'heal', pct: 0.004, if: 'front', atOnce: 1 }] } },
            { id: 'short', name: 'Cut Short', desc: 'Every 4th attack that hits the same enemy silences it: no secondary and no special for 1.5s. Once every 5s; monsters are stunned for 0.5s instead.', mods: { onHit: [{ do: 'hush', dur: 1.5, every: 4, per: 'target', tcd: 5 }] } },
          ],
          3: [
            { id: 'blood', name: 'Smell of Blood', desc: 'When an enemy you strike falls below half health, heal 12% of maximum health and your utility is ready again. Once every 2s.', mods: { onHit: [{ do: 'heal', pct: 0.12, if: 'half', icd: 2 }, { do: 'charge', slot: 2, if: 'half', icd: 2 }] } },
            { id: 'round', name: 'Round the Back', desc: 'Your first cut into an enemy\'s front carries you behind it, once every 2.3s. For 1s it cannot guard its back, even if it turns round. Cuts from behind deal another 35% more.', mods: { add: { bonusBack: 0.35 }, onHit: [{ do: 'flank', if: 'front', icd: 2.3, open: 1 }] } },
            { id: 'bitter', name: 'Bitter Edge', desc: 'Cuts poison for 8% damage per second over 3s, up to 5 doses, and deal 25% more to poisoned enemies.', mods: { set: { 'bonus.poison': 0.25 }, onHit: [{ do: 'status', id: 'poison', dur: 3, power: 0.08 }] } },
          ],
          4: [
            { id: 'more', name: 'Never Just Two', desc: 'Every attack that hits adds one more cut to the next, up to 5 cuts. Two seconds without a hit and you start again.', mods: { set: { flurry: 3, hitGap: 0.1 } } },
            { id: 'other', name: 'The Other Side', desc: 'A moment after each attack your shadow repeats it from the enemy\'s other side at 50% power. Its cuts always count as from behind.', mods: { set: { echo: 1, echoMul: 0.5, echoDelay: 0.25, echoWith: { set: { flip: true, arc: 200 } } } } },
            { id: 'flicker', name: 'Flicker', desc: 'Every 3rd attack that hits makes you invisible for 1.5s. The attack you break it with deals 160% more damage.', mods: { onHit: [{ do: 'buff', id: 'stealth', dur: 1.5, ambush: 1.6, every: 3 }] } },
          ],
        },
      },
      {
        id: 'nyx_knives', name: 'Patient Knives', slot: 0, cd: 0.42, charges: 1, kind: 'projectile', unlock: 'nyx_ach0',
        desc: 'Throw a dagger up to 24m for 58% damage. Hold back for a second and the next one deals 150%; a glint shows that it is ready.',
        params: { projectile: 'dagger', dmg: 0.58, speed: 60, range: 24, r: 0.3, lock: 0.15, patient: { after: 1, set: { anim: 'Attack2' }, mul: { dmg: 2.586 } } },
        upgrades: {
          1: [
            { id: 'held', name: 'Held Breath', desc: 'A knife you held back flies nearly twice as fast, passes through everyone in its way and deals 20% more.', mods: { set: { 'patient.set.pierce': 9, 'patient.mul.speed': 1.8 }, mul: { 'patient.mul.dmg': 1.2 } } },
            { id: 'driven', name: 'Driven In', desc: 'A knife you held back sticks in the wound for 4s. The next one that hits drives it in for 70% extra damage.', mods: { onHit: [{ do: 'dmg', dmg: 0.7, use: 'stuck' }], push: { 'patient.onHit': [{ do: 'mark', id: 'stuck', max: 1, dur: 4 }] } } },
            { id: 'thread', name: 'On a Thread', desc: 'A throw that hits nobody is jerked back on its thread: the next one counts as held back for a second.', mods: { onEnd: [{ do: 'ready', slot: 0, if: 'missAll', perCast: 1 }] } },
          ],
          2: [
            { id: 'fan', name: 'Open Fan', desc: 'When you hold back you throw five knives in a wide fan, each at half damage. Deadly up close.', mods: { set: { 'patient.set.count': 5, 'patient.set.spread': 34 }, mul: { 'patient.mul.dmg': 0.5 } } },
            { id: 'tongue', name: 'Cut the Tongue', desc: 'A knife you held back silences: no secondary and no special for 1.5s. Once every 5s for each enemy; monsters are stunned for 0.5s instead.', mods: { push: { 'patient.onHit': [{ do: 'hush', dur: 1.5, tcd: 5 }] } } },
            { id: 'coil', name: 'Coiled', desc: 'The moment you have held back long enough you gain 30% speed for 2.5s and a barrier worth 3% of maximum health.', mods: { onReady: [{ do: 'buff', id: 'haste', dur: 2.5, power: 0.3 }, { do: 'barrier', pct: 0.03 }] } },
          ],
          3: [
            { id: 'nail', name: 'Nailed Shadow', desc: 'A knife you held back nails the enemy\'s shadow to the ground: for 2.5s it cannot get further than 4m from that spot. Once every 6s.', mods: { push: { 'patient.onHit': [{ do: 'attach', dur: 2.5, len: 4, stake: true, tcd: 6 }] } } },
            { id: 'loose', name: 'Let Loose', desc: 'After a hit with a knife you held back, your knives come 70% faster for 2s.', mods: { push: { 'patient.onHit': [{ do: 'buff', id: 'swift', dur: 2, power: 0.7 }] } } },
            { id: 'spine', name: 'Between the Shoulders', desc: 'Knives from behind deal 50% more damage and take 0.6s off your utility.', mods: { add: { bonusBack: 0.5 }, onHit: [{ do: 'cd', slot: 2, sec: 0.6, if: 'behind', perCast: 1 }] } },
          ],
          4: [
            { id: 'long', name: 'The Long Wait', desc: 'Held-back knives deal 35% more. Hold back for 3s and the knife flies through everyone for three times that damage.', mods: { set: { 'patient.late': { after: 3, set: { pierce: 9 }, mul: { dmg: 3, r: 1.6 } } }, mul: { 'patient.mul.dmg': 1.35 } } },
            { id: 'home', name: 'Called Home', desc: 'Knives stay in the enemy for 8s, up to 8 of them. Use your utility and they all tear free and fly back to you: 60% damage each.', mods: { onHit: [{ do: 'mark', id: 'blade', max: 8, dur: 8 }], other: { slot: 2, onCast: [{ do: 'tear', id: 'blade', dmg: 0.6 }] } } },
            { id: 'nowhere', name: 'From Nowhere', desc: 'A hit with a knife you held back makes you invisible for 2s. The attack you break it with deals 90% more damage. Once every 4s.', mods: { push: { 'patient.onHit': [{ do: 'buff', id: 'stealth', dur: 2, ambush: 0.9, icd: 4 }] } } },
          ],
        },
      },
    ],
    [
      {
        id: 'nyx_needles', name: 'Venom Needles', slot: 1, cd: 5.5, charges: 1, kind: 'projectile',
        desc: 'Throw 3 needles for 70% damage each. Every one leaves a dose of poison: 25% damage per second over 4s, up to 5 doses, and healing is halved.',
        params: { projectile: 'dagger', dmg: 0.7, count: 3, spread: 9, speed: 55, range: 32, r: 0.3, lock: 0.25, anim: 'Attack2', onHit: [{ do: 'status', id: 'poison', dur: 4, power: 0.25 }] },
        upgrades: {
          1: [
            { id: 'legs', name: 'Numb Legs', desc: 'If all three needles strike the same enemy, it is rooted for 0.8s.', mods: { onHit: [{ do: 'mark', id: 'needle', max: 3, dur: 0.4, full: [{ do: 'status', id: 'root', dur: 0.8 }] }] } },
            { id: 'slow', name: 'Slow Poison', desc: 'The poison works for 7s instead of 4s, long enough for the next needles to add to it.', mods: { set: { 'onHit.0.dur': 7 } } },
            { id: 'back', name: 'Parting Throw', desc: 'Throwing carries you 5m backwards, away from where you aim.', mods: { onCast: [{ do: 'step', dist: 5.5, dur: 0.18, dir: 'back' }] } },
          ],
          2: [
            { id: 'sleep', name: 'Sleeping Draught', desc: 'An enemy that nobody has hurt in the last 3s nods off: stunned for 1s.', mods: { onHit: [{ do: 'status', id: 'stun', dur: 1, if: 'fresh' }] } },
            { id: 'hollow', name: 'Hollow Needles', desc: 'The poison drinks for you: you heal for 60% of the damage it deals.', mods: { set: { 'onHit.0.leech': 0.6 } } },
            { id: 'floor', name: 'Left on the Floor', desc: 'A needle that hits nobody stays in the ground for 8s and pricks the first enemy within 1.5m for the same damage and poison.', mods: { onEnd: [{ do: 'deploy', kind: 'trap', deploy: 'snare', if: 'miss', arm: 0.2, triggerR: 1.5, r: 1.6, dmg: 0.7, max: 6, dur: 8, onHit: [{ do: 'status', id: 'poison', dur: 4, power: 0.25 }] }] } },
          ],
          3: [
            { id: 'barb', name: 'Barbed Thread', desc: 'Press again within 3s to rip the needles back out: 60% damage for each, and the enemy is tugged 3m towards you.', mods: { set: { follow: { window: 3, set: { kind: 'buff', dur: 0.05, onHit: [], onEnd: [], fx: 'pull' } } }, onHit: [{ do: 'mark', id: 'barb', max: 12, dur: 4 }], push: { 'follow.onCast': [{ do: 'tear', id: 'barb', dmg: 0.6, pull: 16 }] } } },
            { id: 'nerve', name: 'Nerve Toxin', desc: 'Every secondary, utility or special a poisoned enemy uses costs it 80% damage. Monsters pay for each attack.', mods: { set: { 'onHit.0.toll': 0.8 } } },
            { id: 'flow', name: 'Keep It Flowing', desc: 'Each primary attack that hits a poisoned enemy adds another dose. If it already has all 5, the attack deals 50% extra damage instead.', mods: { other: { slot: 0, onHit: [{ do: 'dmg', dmg: 0.5, if: 'laced', perCast: 1, per: 'target' }, { do: 'status', id: 'poison', dur: 4, power: 0.25, if: 'poison', perCast: 1, per: 'target' }] } } },
          ],
          4: [
            { id: 'vipers', name: 'Nest of Vipers', desc: 'The needles turn into shadow vipers that hunt your enemies. Each bites every enemy up to twice, at half a needle\'s damage, and poisons it both times. They are slower than needles.', mods: { set: { projectile: 'shadow_bolt', speed: 16, homing: 6, range: 32, pierce: 20, rehit: 1, spread: 50 }, mul: { dmg: 0.5 } } },
            { id: 'plague', name: 'Walking Plague', desc: 'Every enemy hit carries the plague for 4s: twice a second it deals 35% damage to it and everyone within 3.5m.', mods: { onHit: [{ do: 'attach', dur: 4, tick: 0.5, free: true, perCast: 1, per: 'target', onTick: [{ do: 'explode', r: 3.5, dmg: 0.35, fx: 'poison_burst' }] }] } },
            { id: 'sleeve', name: 'Up Her Sleeve', desc: 'Every primary attack also flicks a needle at your aim point: 35% damage and 10% poison damage per second over 4s.', mods: { other: { slot: 0, onCast: [{ do: 'shards', projectile: 'dagger', count: 1, dmg: 0.35, speed: 55, range: 20, r: 0.3, aim: 'forward', onHit: [{ do: 'status', id: 'poison', dur: 4, power: 0.1 }] }] } } },
          ],
        },
      },
      {
        id: 'nyx_thread', name: 'Silver Thread', slot: 1, cd: 8, charges: 1, kind: 'projectile', unlock: 'nyx_ach1',
        desc: 'Throw a threaded dagger up to 24m for 110% damage. Press again within 3s to fly along the thread: right behind the enemy it stuck in, or to where it landed.',
        params: {
          projectile: 'dagger', dmg: 1.1, speed: 60, range: 24, r: 0.4, lock: 0.2, anim: 'Attack2',
          onHit: [{ do: 'mark', id: 'silk', max: 1, dur: 3 }, { do: 'attach', dur: 3 }],
          follow: { window: 3, set: { kind: 'blink', to: 'silk', phase: true, r: 0, dmg: 0, anim: 'Dash', fx: 'none', onHit: [], onEnd: [{ do: 'tear', id: 'silk', dmg: 0 }] } },
        },
        upgrades: {
          1: [
            { id: 'cut', name: 'Cut the Line', desc: 'If you do not follow the thread, it snaps after 3s and tears the dagger out: 130% damage.', mods: { onHit: [{ do: 'later', after: 2.9, then: [{ do: 'dmg', dmg: 1.3, use: 'silk' }] }] } },
            { id: 'long', name: 'Long Thread', desc: 'The dagger flies 10m further and the thread holds for 6s.', mods: { add: { range: 10 }, set: { 'follow.window': 6, 'onHit.0.dur': 6, 'onHit.1.dur': 6 }, with: { cut: { set: { 'onHit.2.after': 5.9 } } } } },
            { id: 'wrap', name: 'Silk Wrap', desc: 'Following the thread wraps you in silk: a barrier worth 10% of maximum health.', mods: { push: { 'follow.onCast': [{ do: 'barrier', pct: 0.1 }] } } },
          ],
          2: [
            { id: 'tangle', name: 'Tangle', desc: 'When you arrive the thread winds around the enemy: rooted for 0.8s.', mods: { push: { 'follow.onArrive': [{ do: 'status', id: 'root', dur: 0.8 }] } } },
            { id: 'first', name: 'Blade First', desc: 'You arrive blade first: 130% damage to the enemy at the end of the thread.', mods: { push: { 'follow.onArrive': [{ do: 'dmg', dmg: 1.3 }] } } },
            { id: 'ticket', name: 'Return Ticket', desc: 'Press a third time within 3s after arriving to be back where you flew from.', mods: { set: { 'follow.set.follow': { window: 3, set: { to: '', back: true, onCast: [], onArrive: [], onEnd: [] } } } } },
          ],
          3: [
            { id: 'unseen', name: 'Unseen Hand', desc: 'You arrive invisible for 1.5s. The attack you break it with deals 80% more damage.', mods: { push: { 'follow.onArrive': [{ do: 'buff', id: 'stealth', dur: 1.5, ambush: 0.8 }] } } },
            { id: 'choke', name: 'Strangle', desc: 'On arrival you throw the thread around the enemy\'s neck: for 2s it cannot get further than 3m from you, takes 60% damage per second and is silenced.', mods: { push: { 'follow.onArrive': [{ do: 'hush', dur: 2 }, { do: 'attach', dur: 2, len: 3, dps: 0.6 }] } } },
            { id: 'errand', name: 'One After Another', desc: 'Primary hits from behind take 0.6s off the thread. A kill with your primary readies the thread and your utility.', mods: { other: { slot: 0, onHit: [{ do: 'cd', slot: 1, sec: 0.6, if: 'behind', perCast: 1 }], onKill: [{ do: 'charge', slot: 1 }, { do: 'charge', slot: 2 }] } } },
          ],
          4: [
            { id: 'stitch', name: 'Stitching', desc: 'You sew the enemy up: after arriving you pass through it three more times from side to side, 110% damage each. Nothing can hurt you for that 0.7s.', mods: { push: { 'follow.onArrive': [{ do: 'buff', id: 'invuln', dur: 0.7 }, { do: 'later', after: 0.2, then: [{ do: 'flank', through: true }, { do: 'dmg', dmg: 1.1 }] }, { do: 'later', after: 0.4, then: [{ do: 'flank', through: true }, { do: 'dmg', dmg: 1.1 }] }, { do: 'later', after: 0.6, then: [{ do: 'flank', through: true }, { do: 'dmg', dmg: 1.1 }] }] } } },
            { id: 'unravel', name: 'Unravel', desc: 'The dagger passes through everyone. When you follow the thread it is ripped out of all of them: 260% damage each.', mods: { set: { pierce: 20, 'follow.set.onEnd.0.dmg': 2.6 } } },
            { id: 'road', name: "Spider's Road", desc: 'The thread is ready again after 3.5s, and each time you arrive your next primary attack within 2s deals 60% more damage.', mods: { mul: { cd: 0.4375 }, push: { 'follow.onCast': [{ do: 'empower', slot: 0, mul: 1.6, n: 1, dur: 2 }] } } },
          ],
        },
      },
    ],
    [
      {
        id: 'nyx_shadowstep', name: 'Shadowstep', slot: 2, cd: 6, charges: 1, kind: 'blink',
        desc: 'Step through shadow to the point you aim at, up to 12m away. Aim at an enemy and you arrive right behind it.',
        params: { range: 12, toAim: true, behind: 2 },
        upgrades: {
          1: [
            { id: 'time', name: 'Just in Time', desc: 'Step within 0.6s of being hurt and half the cooldown comes back.', mods: { onCast: [{ do: 'cd', slot: 'self', frac: 0.5, if: 'hurt' }] } },
            { id: 'through', name: 'Follow Through', desc: 'Your next primary attack within 2s of stepping deals 50% more damage.', mods: { onEnd: [{ do: 'empower', slot: 0, mul: 1.5, n: 1, dur: 2 }] } },
            { id: 'pass', name: 'Cut in Passing', desc: 'Everybody between where you leave and where you arrive is cut for 90% damage.', mods: { set: { cut: 0.9 } } },
          ],
          2: [
            { id: 'moving', name: 'Keep Moving', desc: 'A primary hit from behind takes 2s off Shadowstep, once every 3s.', mods: { other: { slot: 0, onHit: [{ do: 'cd', slot: 2, sec: 2, if: 'behind', icd: 3 }] } } },
            { id: 'tap', name: 'Tap on the Shoulder', desc: 'An enemy you arrive behind is stunned for 0.6s, once every 8s for each.', mods: { onArrive: [{ do: 'status', id: 'stun', dur: 0.6, tcd: 8, if: 'loose' }] } },
            { id: 'drink', name: 'Drink the Night', desc: 'Each step heals 5% of maximum health, and 4% more for each poisoned and each bleeding enemy within 14m, up to 3 of each.', mods: { onEnd: [{ do: 'heal', pct: 0.05 }, { do: 'explode', r: 14, dmg: 0, fx: 'none', onHit: [{ do: 'heal', pct: 0.04, if: 'poison', foes: 3 }, { do: 'heal', pct: 0.04, if: 'bleed', foes: 3 }] }] } },
          ],
          3: [
            { id: 'late', name: 'Late Shadow', desc: 'Your shadow takes the same step 0.8s after you and cuts everyone within 3.5m of where you arrived for 190% damage.', mods: { onEnd: [{ do: 'zone', zone: 'shadow', r: 3.5, delay: 0.8, dur: 0, dmg: 1.9 }] } },
            { id: 'open', name: 'No Front', desc: 'For 3s after you arrive behind an enemy, everything you do to it counts as from behind and deals 20% extra primary damage.', mods: { onArrive: [{ do: 'mark', id: 'openback', max: 1, dur: 3 }], other: { slot: 0, onHit: [{ do: 'dmg', dmg: 0.2, if: 'mark:openback' }] } } },
            { id: 'exit', name: 'Clean Exit', desc: 'Arrive with no enemy within 6m and you are invisible for 1.5s and gain a barrier worth 12% of maximum health.', mods: { onEnd: [{ do: 'buff', id: 'stealth', dur: 1.5, ambush: 0.3, if: 'alone' }, { do: 'barrier', pct: 0.12, if: 'alone' }] } },
          ],
          4: [
            { id: 'door', name: 'Open Door', desc: 'For 5s the way stays open: press again to step back and forth between both ends, up to 4 times. Every arrival cuts everyone within 3m for 90% damage.', mods: { onEnd: [{ do: 'explode', r: 3, dmg: 0.9, fx: 'shadow_burst' }], set: { follow: { window: 5, times: 4, set: { back: true, onCast: [], onEnd: [], onArrive: [] }, onEnd: [{ do: 'explode', r: 3, dmg: 0.9, fx: 'shadow_burst' }] } } } },
            { id: 'nobody', name: 'Nobody There', desc: 'You arrive invisible for 2.5s, and your first attack does not reveal you. It and the next one deal 60% more damage.', mods: { onEnd: [{ do: 'buff', id: 'stealth', dur: 2.5, ambush: 0.6, quiet: 1 }] } },
            { id: 'taken', name: 'Taken', desc: 'An enemy within 3.5m of you is dragged along to where you step: 180% damage, and it is stunned for 1s with its back to you.', mods: { set: { take: 3.5 }, onArrive: [{ do: 'dmg', dmg: 1.8, if: 'carried' }, { do: 'status', id: 'stun', dur: 1, if: 'carried' }] } },
          ],
        },
      },
      {
        id: 'nyx_smoke', name: 'Smoke Roll', slot: 2, cd: 9, charges: 1, kind: 'dash', unlock: 'nyx_ach2',
        desc: 'Roll 8m and drop a smoke cloud of 4m for 4s where you come up. In it you and allies are invisible until you attack, and again a second later. An attack out of the smoke deals 40% more.',
        params: { dist: 7, dur: 0.25, dir: 'move', hitR: 0, onEnd: [smoke()] },
        upgrades: {
          1: [
            { id: 'billow', name: 'Billowing', desc: 'The cloud is 2m wider and stays 2s longer.', mods: { add: { 'onEnd.0.r': 2, 'onEnd.0.dur': 2 }, with: { road: { add: { 'trail.r': 1, 'trail.dur': 2 } } } } },
            { id: 'itch', name: 'Itching Powder', desc: 'Every half second in the smoke gives enemies a dose of poison: 10% damage per second over 3s, up to 5 doses.', mods: { push: { 'onEnd.0.onTick': [{ do: 'status', id: 'poison', dur: 3, power: 0.1 }] } } },
            { id: 'ready', name: 'Make Ready', desc: 'While you lurk in the smoke, your secondary and special recharge twice as fast.', mods: { push: { 'onEnd.0.onAlly': [{ do: 'cd', slot: 1, sec: 0.5, if: 'calm' }, { do: 'cd', slot: 3, sec: 0.5, if: 'calm' }] } } },
          ],
          2: [
            { id: 'two', name: 'Two Clouds', desc: 'A second cloud goes up where you started. Let them guess which one you are in.', mods: { set: { 'onEnd.0.both': true } } },
            { id: 'breath', name: 'Catch Your Breath', desc: 'While you lurk in the smoke you heal 5% of maximum health per second.', mods: { push: { 'onEnd.0.onAlly': [{ do: 'heal', pct: 0.025, if: 'calm' }] } } },
            { id: 'stumble', name: 'Stumble', desc: 'An enemy that enters the smoke stumbles in the dark: rooted for 0.7s, once per cloud.', mods: { push: { 'onEnd.0.onTick': [{ do: 'status', id: 'root', dur: 0.7, tcd: 8 }] } } },
          ],
          3: [
            { id: 'dark', name: 'Knife in the Dark', desc: 'An attack out of the smoke deals 130% more damage instead of 40%.', mods: { set: { 'onEnd.0.onAlly.0.ambush': 1.3 } } },
            { id: 'cling', name: 'Clinging Smoke', desc: 'The smoke clings to you: the cloud goes wherever you go.', mods: { set: { 'onEnd.0.withYou': true } } },
            { id: 'again', name: 'Back into the Smoke', desc: 'Press again within 4s to be back where your roll ended, from wherever you are. Heals 6% of maximum health.', mods: { set: { follow: { window: 4, set: { kind: 'blink', to: 'none', phase: true, onCast: [], onEnd: [{ do: 'heal', pct: 0.06 }] } } } } },
          ],
          4: [
            { id: 'house', name: 'House of Smoke', desc: 'The cloud stays 3s longer, and attacks from inside it do not reveal you: every one of them comes out of hiding.', mods: { add: { 'onEnd.0.dur': 3 }, set: { 'onEnd.0.onAlly.0.if': '', 'onEnd.0.onAlly.0.quiet': 1 } } },
            { id: 'shapes', name: 'Shapes in the Smoke', desc: 'Two shadows of you step out of the smoke and hunt for 5s, each throwing a knife every 0.6s for 40% damage.', mods: { onEnd: [{ do: 'deploy', kind: 'summon', deploy: 'shadow', hp: 2.5, dur: 5, count: 2, max: 2, height: 1.8, attack: { dmg: 0.4, every: 0.6, range: 14, projectile: 'dagger', speed: 45 } }] } },
            { id: 'road', name: 'Ghost Road', desc: 'Roll 16m straight through your enemies, cutting them for 200% damage, and leave smoke along the whole way.', mods: { set: { dist: 15, dur: 0.4, hitR: 1.8, dmg: 2, trail: { zone: 'smoke', r: 2.6, dur: 4, like: true } } } },
          ],
        },
      },
    ],
    [
      {
        id: 'nyx_vanish', name: 'Vanish', slot: 3, cd: 22, charges: 1, kind: 'stealth',
        desc: 'Become invisible and 35% faster for 5s; only enemies within 5.5m still see you. The attack that reveals you deals 120% more damage to the first enemy it hits.',
        params: { dur: 5, haste: 0.35, ambush: 1.2 },
        upgrades: {
          1: [
            { id: 'build', name: 'Let It Build', desc: 'Vanish lasts 2s longer. Every second you stay hidden adds 25% to the attack that ends it.', mods: { add: { dur: 2 }, set: { ripen: 0.25 } } },
            { id: 'lick', name: 'Lick Your Wounds', desc: 'Heal 4% of maximum health per second while you are hidden.', mods: { onPulse: [{ do: 'heal', pct: 0.02, if: 'self:stealth' }] } },
            { id: 'coat', name: 'Empty Coat', desc: 'Leave your coat standing for 4s; monsters attack it. When it falls, everyone within 4m takes 30% damage and gets three doses of poison: 25% damage per second each over 4s.', mods: { onCast: [{ do: 'deploy', deploy: 'decoy', hp: 3, dur: 4, height: 1.8, taunt: true, onEnd: [{ do: 'explode', r: 4, dmg: 0.3, fx: 'poison_burst', onHit: [{ do: 'status', id: 'poison', dur: 4, power: 0.25 }, { do: 'status', id: 'poison', dur: 4, power: 0.25 }, { do: 'status', id: 'poison', dur: 4, power: 0.25 }] }] }] } },
          ],
          2: [
            { id: 'later', name: 'Another Time', desc: 'If you let Vanish run out without attacking, half of its cooldown comes back.', mods: { onEnd: [{ do: 'cd', slot: 'self', frac: 0.5, if: 'unspent' }] } },
            { id: 'twist', name: 'Twist the Knife', desc: 'An attack out of hiding leaves a deep wound: 200% damage over 5s.', mods: { other: [0, 1].map((slot) => ({ slot, onHit: [{ do: 'status', id: 'bleed', dur: 5, power: 0.4, if: 'ambush', perCast: 1 }] })) } },
            { id: 'thin', name: 'Thin as Smoke', desc: 'While you are hidden you take 50% less damage and harmful effects fall off you.', mods: { onPulse: [{ do: 'buff', id: 'armor', dur: 0.6, power: 0.5, if: 'self:stealth' }, { do: 'cleanse', if: 'self:stealth' }] } },
          ],
          3: [
            { id: 'encore', name: 'Encore', desc: 'A second after an attack out of hiding you vanish again for 2.5s; the attack that ends it deals 100% more damage. Once every 10s.', mods: { other: [0, 1].map((slot) => ({ slot, onHit: [{ do: 'later', after: 1, if: 'ambush', perCast: 1, icd: 10, then: [{ do: 'buff', id: 'stealth', dur: 2.5, ambush: 1 }] }] })) } },
            { id: 'blind', name: 'Blindside', desc: 'An attack out of hiding stuns for 0.4s, or 1.3s from behind.', mods: { other: [0, 1].map((slot) => ({ slot, onHit: [{ do: 'status', id: 'stun', dur: 0.4, if: 'ambush', and: 'front', perCast: 1 }, { do: 'status', id: 'stun', dur: 1.3, if: 'ambush', and: 'behind', perCast: 1 }] })) } },
            { id: 'edge', name: 'Fresh Blades', desc: 'Vanish readies your secondary and utility, and the attack that ends it leaves your primary attacks 40% faster for 4s.', mods: { onCast: [{ do: 'charge', slot: 1 }, { do: 'charge', slot: 2 }], other: [0, 1].map((slot) => ({ slot, onHit: [{ do: 'buff', id: 'swift', dur: 4, power: 0.4, if: 'ambush', perCast: 1 }] })) } },
          ],
          4: [
            { id: 'hand', name: 'Invisible Hand', desc: 'Your first two attacks do not reveal you. They and the third each deal 120% more damage.', mods: { set: { quiet: 2 } } },
            { id: 'paid', name: 'Paid in Full', desc: 'An attack out of hiding takes 9s off the cooldown and adds 60% to its damage. Kills with your primary or secondary ready Vanish at once.', mods: { add: { ambush: 0.6 }, other: [0, 1].map((slot) => ({ slot, onHit: [{ do: 'cd', slot: 3, sec: 9, if: 'ambush', perCast: 1, icd: 5 }], onKill: [{ do: 'charge', slot: 3 }] })) } },
            { id: 'once', name: 'Everything at Once', desc: 'A primary attack out of hiding throws your secondary along with it for free, twice, at full damage. Once every 5s.', mods: { other: { slot: 0, onHit: [{ do: 'recast', slot: 1, mul: 1, delay: 0.15, if: 'ambush', perCast: 1, icd: 5 }, { do: 'recast', slot: 1, mul: 1, delay: 0.5, if: 'ambush', perCast: 1, icd: 5 }] } } },
          ],
        },
      },
      {
        id: 'nyx_double', name: 'Second Shadow', slot: 3, cd: 20, charges: 1, kind: 'deploy', unlock: 'nyx_ach3',
        desc: 'Your shadow stands up where you aim, up to 14m away, for 8s. From there it repeats every primary attack of yours at 50%; blades cut everyone within 3m of it. Press again to trade places with it, once.',
        params: { deploy: 'shadow', range: 14, hp: 4, dur: 8, height: 1.8, mirror: 0.5, swaps: 1 },
        upgrades: {
          1: [
            { id: 'door', name: 'Revolving Door', desc: 'Trade places up to 4 times instead of once. Each time heals 3% of maximum health.', mods: { set: { swaps: 4 }, onSwap: [{ do: 'heal', pct: 0.03 }] } },
            { id: 'cold', name: 'Cold Company', desc: 'The shadow chills to the bone: enemies within 3.5m of it take 50% damage per second and are 25% slower.', mods: { set: { aura: { r: 3.5, every: 0.5, dps: 0.5, onTick: [{ do: 'status', id: 'chill', dur: 0.8, power: 0.25 }] } } } },
            { id: 'under', name: 'Understudy', desc: 'Monsters attack the shadow instead of you, and it takes twice as much. When it falls or fades you heal 10% of maximum health.', mods: { set: { taunt: true }, mul: { hp: 2 }, onEnd: [{ do: 'heal', pct: 0.1 }] } },
          ],
          2: [
            { id: 'study', name: 'Quick Study', desc: 'The shadow repeats your secondary as well.', mods: { set: { mirrorAll: true } } },
            { id: 'blows', name: 'Trading Blows', desc: 'When you trade places, everyone within 3.5m of either place is cut for 170% damage.', mods: { set: { swapDmg: 1.7 } } },
            { id: 'skin', name: 'Someone Else\'s Skin', desc: 'When you trade places, whatever ails you stays behind: harmful effects end and you gain a barrier worth 12% of maximum health.', mods: { onSwap: [{ do: 'cleanse' }, { do: 'barrier', pct: 0.12, icd: 2 }] } },
          ],
          3: [
            { id: 'heels', name: 'On Its Heels', desc: 'The shadow no longer stands still: it follows the nearest enemy within 22m and stays right behind it.', mods: { set: { speed: 10, hunts: true } } },
            { id: 'half', name: 'Better Half', desc: 'The shadow strikes at 90% instead of 50%.', mods: { set: { mirror: 0.9 } } },
            { id: 'home', name: 'Come Home', desc: 'When the shadow falls or fades it returns into you: 40% more damage and 20% speed for 6s.', mods: { onEnd: [{ do: 'buff', id: 'power', dur: 6, power: 0.4 }, { do: 'buff', id: 'haste', dur: 6, power: 0.2 }] } },
          ],
          4: [
            { id: 'three', name: 'Three of Me', desc: 'Three shadows stand up in a triangle, each at 70% of the strength. Trading places takes you to one after the other.', mods: { set: { count: 3, max: 3 }, mul: { mirror: 0.7 } } },
            { id: 'mind', name: 'A Mind of Its Own', desc: 'The shadow also fights by itself: it throws a knife at the nearest enemy within 16m every 0.5s for 55% damage.', mods: { set: { attack: { dmg: 0.55, every: 0.5, range: 16, projectile: 'dagger', speed: 50 } } } },
            { id: 'mirror', name: 'Through the Mirror', desc: 'Trading places makes you invisible for 2s, and the attack you break it with deals 150% more damage. You can trade once more.', mods: { add: { swaps: 1 }, onSwap: [{ do: 'buff', id: 'stealth', dur: 2, ambush: 1.5 }] } },
          ],
        },
      },
    ],
  ],
  mastery: {
    id: 'nyx_mastery', name: 'Cold Blood',
    desc: 'You have 6% more critical chance. A hit from behind makes your next attack within 4s deal 40% more damage, once every 5s. Kills give 40% speed for 3s and take 3s off your utility.',
    stats: { crit: 0.06 },
    on: { hit: [{ do: 'empower', slot: 'any', mul: 1.4, n: 1, dur: 4, if: 'behind', icd: 5 }], kill: [{ do: 'buff', id: 'haste', dur: 3, power: 0.4 }, { do: 'cd', slot: 2, sec: 3 }] },
  },
};
