// Monster definitions. Damage is absolute (not a coefficient) and scales gently with match time:
//   hp * (1 + hpPerMin * minutes), dmg * (1 + dmgPerMin * minutes)
// An attack: {kind, range, minRange?, windup, cd, dmg, ...}. Every attack is announced before it can hurt: the monster
// plays its attack animation for `windup` seconds and one of these events is sent (see 'fx' in shared/protocol.js):
//   'telegraph' a circle on the ground, 'telegraph_line' a strip, 'telegraph_cone' a wedge, 'warn' a ranged shot.
//   melee      hits everything in `arc` degrees within `range`; shown as a wedge when `cone` is set
//   lunge      springs `dist` metres along a strip, biting whoever is in it (half width `r`)
//   projectile {projectile, speed, count, spread, r, splash, status, lead, arc}  `lead`: how much of the target's
//              movement it allows for, 1 = all of it. `spot`: aims at the ground and shows where it will land.
//              `puddle` {r, dur, dps}: what it leaves on the ground
//   slam       area of radius `r` around itself (self:true) or at the target's position when it began;
//              `second` {below, r, delay, dmg}: under that share of health a wider ring follows, announced as well
//   leap       jumps at the target and hits radius `r` on landing; leads the target by a random amount within `lead`
//   summon     calls `count` monsters of `type` (they give reduced rewards)
//   snipedOnly an attack kept for targets that hurt it from far away
// `split` {after, hp, size, dmg}: falls apart into two small ones once the match is `after` seconds old.
export const MONSTER_SCALING = { hpPerMin: 0.11, dmgPerMin: 0.05, respawn: 100 };

// Camps cannot be picked off from safety.
//   far     hits from further than `angryAt` metres lose strength, down to `farHit` of their damage at `far` metres
//   angry   a hit from further than `angryAt` metres makes the whole camp hunt the shooter for `angry` seconds, with
//           its leash `angryLeash` times as long `angrySpeed` times as fast, attacks ready `angryHaste` times as soon
//   home    on the way home and for a moment after, monsters take only `homeHit` and heal 20% per second
//   sleepers in a camp, half the pack is slow to get up: it joins `sleepers` seconds after the first
export const CAMP_RULES = { far: 40, farHit: 0.35, angryAt: 24, angry: 9, angryLeash: 1.8, angrySpeed: 1.3, angryHaste: 1.6, homeHit: 0.25, homeTime: 2.5, sleepers: 2.5 };

export const MONSTERS = {
  gloop: {
    id: 'gloop', name: 'Gloop', desc: 'A bouncing blob of marsh jelly. It jumps to where you are going; later in the match it splits in two when it bursts.',
    hp: 52, speed: 4.6, radius: 0.6, height: 1.0, aggro: 15, leash: 30, gold: 7, xp: 17, mass: 0.8,
    attacks: [{ kind: 'leap', range: 6.5, windup: 0.55, cd: 2.2, dmg: 5, r: 1.7, lead: [0.35, 1.05] }],
    split: { after: 180, hp: 0.35, size: 0.6, dmg: 0.6 },
  },
  stalker: {
    id: 'stalker', name: 'Stalker', desc: 'Lean pack hunter. Growls, then springs in a straight line; while one has your eye, the next comes from behind.',
    hp: 60, speed: 7.4, radius: 0.55, height: 1.2, aggro: 20, leash: 36, gold: 8, xp: 20, mass: 0.9, pack: true,
    attacks: [{ kind: 'lunge', range: 4.6, windup: 0.5, cd: 2.1, dmg: 5, dist: 6.5, r: 0.55, lead: [0.45, 1.1] }],
  },
  spitter: {
    id: 'spitter', name: 'Spitter', desc: 'Lobs globs of caustic spit from a distance. Where one lands, a puddle burns for 2 seconds.',
    hp: 46, speed: 4.4, radius: 0.55, height: 1.5, aggro: 24, leash: 34, gold: 9, xp: 22, mass: 1, keep: 12,
    attacks: [{ kind: 'projectile', range: 22, windup: 0.6, cd: 2.6, dmg: 4, projectile: 'spit', speed: 19, r: 0.4, arc: 12, lead: [0.65, 0.65], status: { id: 'poison', dur: 2, power: 1 }, puddle: { zone: 'poison', r: 1.5, dur: 2, dps: 2 } }],
  },
  wisp: {
    id: 'wisp', name: 'Wisp', desc: 'A drifting flame that circles its prey.',
    hp: 40, speed: 6.4, radius: 0.5, height: 1.4, aggro: 24, leash: 38, gold: 9, xp: 23, mass: 0.6, keep: 9, strafe: true,
    attacks: [{ kind: 'projectile', range: 18, windup: 0.45, cd: 2.1, dmg: 4, projectile: 'wisp_flame', speed: 22, r: 0.35, count: 3, spread: 22 }],
  },
  golem: {
    id: 'golem', name: 'Golem', desc: 'Walking masonry. Slow and sturdy. Below half health a second, wider shock follows each slam.',
    hp: 260, speed: 3.7, radius: 1.1, height: 2.9, aggro: 18, leash: 30, gold: 30, xp: 80, mass: 4, armor: 0.1, cc: 0.5, big: true,
    attacks: [
      { kind: 'slam', range: 4.2, windup: 0.85, cd: 3, dmg: 12, r: 4.2, self: true, knock: 7, second: { below: 0.5, r: 6.8, delay: 0.75, dmg: 7 } },
      { kind: 'projectile', range: 36, minRange: 8, windup: 0.8, cd: 4.5, dmg: 10, projectile: 'rock', speed: 28, r: 0.6, splash: 2.2, spot: true, lead: [0.5, 1.05] },
    ],
  },
  warlord: {
    id: 'warlord', name: 'Warlord', desc: 'Keeper of the shrine. The more of you come, the stronger it gets. Bring patience. Do not try it from a hill far away.',
    hp: 900, speed: 5, radius: 1.3, height: 3.6, aggro: 22, leash: 34, gold: 130, xp: 300, mass: 8, armor: 0.15, cc: 0.25, boss: true, big: true,
    attacks: [
      { kind: 'melee', range: 4.4, arc: 140, windup: 0.6, cd: 1.9, dmg: 12, knock: 5, cone: true },
      { kind: 'slam', range: 20, minRange: 4, windup: 1.0, cd: 6, dmg: 16, r: 4.5, knock: 8 },
      { kind: 'projectile', range: 26, minRange: 7, windup: 0.7, cd: 5, dmg: 7, projectile: 'shockwave', speed: 22, r: 0.7, count: 5, spread: 60, cone: true },
      { kind: 'summon', range: 30, windup: 0.9, cd: 26, type: 'stalker', count: 2, dmg: 0 },
      { kind: 'projectile', range: 66, minRange: 20, windup: 0.9, cd: 3, dmg: 14, projectile: 'rock', speed: 48, r: 0.6, splash: 3, spot: true, lead: [0.5, 0.9], snipedOnly: true },
    ],
  },
};
