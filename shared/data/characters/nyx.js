// Nyx: the assassin. Stealth, daggers, and very little health.
// TODO(kits): only the four default abilities are authored. Still missing: upgrades (tiers 1-4, three options each),
// one alternate ability per slot (set `unlock: 'nyx_ach0'`..'nyx_ach3') and the mastery's effects. The match runs
// without them: level-up offers fall back to stat boosts. Vocabulary: top of server/game/abilities.js.
export default {
  id: 'nyx', name: 'Nyx', title: 'The Quiet Knife', desc: 'You will hear about her afterwards.',
  hp: 145, speed: 7.7, damage: 12.5, todo: ['upgrades', 'alternates', 'mastery'],
  abilities: [
    [{ id: 'nyx_twinfang', name: 'Twin Fang', slot: 0, cd: 0.55, charges: 1, kind: 'melee', desc: 'Two quick cuts for 60% damage each.',
      params: { dmg: 0.6, range: 3, arc: 100, hits: 2, hitGap: 0.12, lock: 0.2, critAdd: 0.1 }, upgrades: {} }],
    [{ id: 'nyx_needles', name: 'Venom Needles', slot: 1, cd: 5.5, charges: 1, kind: 'projectile', desc: 'Throw 3 daggers for 70% damage each that poison for 25% damage per second over 4s, stacking.',
      params: { projectile: 'dagger', dmg: 0.7, count: 3, spread: 9, speed: 55, range: 32, r: 0.3, lock: 0.25, anim: 'Attack2', onHit: [{ do: 'status', id: 'poison', dur: 4, power: 0.25 }] }, upgrades: {} }],
    [{ id: 'nyx_shadowstep', name: 'Shadowstep', slot: 2, cd: 6, charges: 1, kind: 'blink', desc: 'Step through shadow to the point you aim at, up to 12m away.',
      params: { range: 12, toAim: true }, upgrades: {} }],
    [{ id: 'nyx_vanish', name: 'Vanish', slot: 3, cd: 22, charges: 1, kind: 'stealth', desc: 'Become invisible and 35% faster for 5s. Your first attack out of stealth deals 120% more damage.',
      params: { dur: 5, haste: 0.35, ambush: 1.2 }, upgrades: {} }],
  ],
  mastery: { id: 'nyx_mastery', name: 'Cold Blood', desc: '+12% critical chance and +30% critical damage.', stats: { crit: 0.12, critDmg: 0.3 }, on: {} },
};
