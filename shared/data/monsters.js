// Monster definitions. Damage is absolute (not a coefficient) and scales gently with match time:
//   hp * (1 + hpPerMin * minutes), dmg * (1 + dmgPerMin * minutes)
// An attack: {kind, range, windup, cd, dmg, ...}. `windup` is the telegraph: the monster stops, plays
// its attack animation and (for area attacks) a telegraph fx is sent before any damage is dealt.
//   melee      hits everything in `arc` degrees within `range`
//   projectile {projectile, speed, count, spread, r, splash, status}
//   slam       area of radius `r` around itself (self:true) or at the target's position when it began
//   leap       jumps at the target and hits radius `r` on landing
//   summon     calls `count` monsters of `type` (they give reduced rewards)
export const MONSTER_SCALING = { hpPerMin: 0.11, dmgPerMin: 0.05, respawn: 100 };

export const MONSTERS = {
  gloop: {
    id: 'gloop', name: 'Gloop', desc: 'A bouncing blob of marsh jelly.',
    hp: 52, speed: 4.6, radius: 0.6, height: 1.0, aggro: 15, leash: 30, gold: 7, xp: 17, mass: 0.8,
    attacks: [{ kind: 'leap', range: 5, windup: 0.55, cd: 2.2, dmg: 5, r: 1.7 }],
  },
  stalker: {
    id: 'stalker', name: 'Stalker', desc: 'Lean pack hunter that lunges at ankles.',
    hp: 60, speed: 7.4, radius: 0.55, height: 1.2, aggro: 20, leash: 36, gold: 8, xp: 20, mass: 0.9,
    attacks: [{ kind: 'melee', range: 2.3, arc: 110, windup: 0.4, cd: 1.5, dmg: 5 }],
  },
  spitter: {
    id: 'spitter', name: 'Spitter', desc: 'Lobs globs of caustic spit from a distance.',
    hp: 46, speed: 4.4, radius: 0.55, height: 1.5, aggro: 24, leash: 34, gold: 9, xp: 22, mass: 1, keep: 12,
    attacks: [{ kind: 'projectile', range: 22, windup: 0.55, cd: 2.4, dmg: 5, projectile: 'spit', speed: 19, r: 0.4, status: { id: 'poison', dur: 2, power: 1.2 } }],
  },
  wisp: {
    id: 'wisp', name: 'Wisp', desc: 'A drifting flame that circles its prey.',
    hp: 40, speed: 6.4, radius: 0.5, height: 1.4, aggro: 24, leash: 38, gold: 9, xp: 23, mass: 0.6, keep: 9, strafe: true,
    attacks: [{ kind: 'projectile', range: 18, windup: 0.45, cd: 2.1, dmg: 4, projectile: 'wisp_flame', speed: 22, r: 0.35, count: 3, spread: 22 }],
  },
  golem: {
    id: 'golem', name: 'Golem', desc: 'Walking masonry. Slow, sturdy, and hard to miss.',
    hp: 260, speed: 3.7, radius: 1.1, height: 2.9, aggro: 18, leash: 30, gold: 30, xp: 80, mass: 4, armor: 0.1, cc: 0.5,
    attacks: [
      { kind: 'slam', range: 4.2, windup: 0.85, cd: 3, dmg: 12, r: 4.2, self: true, knock: 7 },
      { kind: 'projectile', range: 24, minRange: 8, windup: 0.8, cd: 4.5, dmg: 10, projectile: 'rock', speed: 24, r: 0.6, splash: 2 },
    ],
  },
  warlord: {
    id: 'warlord', name: 'Warlord', desc: 'Keeper of the shrine. Bring friends, or patience.',
    hp: 900, speed: 5, radius: 1.3, height: 3.6, aggro: 22, leash: 34, gold: 130, xp: 300, mass: 8, armor: 0.15, cc: 0.25, boss: true,
    attacks: [
      { kind: 'melee', range: 4.4, arc: 140, windup: 0.6, cd: 1.9, dmg: 12, knock: 5 },
      { kind: 'slam', range: 20, minRange: 4, windup: 1.0, cd: 6, dmg: 16, r: 4.5, knock: 8 },
      { kind: 'projectile', range: 26, minRange: 7, windup: 0.7, cd: 5, dmg: 7, projectile: 'shockwave', speed: 22, r: 0.7, count: 5, spread: 60 },
      { kind: 'summon', range: 30, windup: 0.9, cd: 22, type: 'stalker', count: 2, dmg: 0 },
    ],
  },
};
