// Rivet: the engineer. Turrets, gadgets and explosives.
// TODO(kits): only the four default abilities are authored. Still missing: upgrades (tiers 1-4, three options each),
// one alternate ability per slot (set `unlock: 'rivet_ach0'`..'rivet_ach3') and the mastery's effects. The match runs
// without them: level-up offers fall back to stat boosts. Vocabulary: top of server/game/abilities.js.
export default {
  id: 'rivet', name: 'Rivet', title: 'The Tinkerer', desc: 'If it can be bolted down, it can be weaponised.',
  hp: 170, speed: 6.9, damage: 12, todo: ['upgrades', 'alternates', 'mastery'],
  abilities: [
    [{ id: 'rivet_nailgun', name: 'Nail Gun', slot: 0, cd: 0.2, charges: 1, kind: 'projectile', desc: 'Rapid nails for 36% damage each.',
      params: { projectile: 'nail', dmg: 0.36, speed: 60, range: 42, r: 0.25, scatter: 3.5, lock: 0.08, proc: 0.5 }, upgrades: {} }],
    [{ id: 'rivet_bouncer', name: 'Bouncer', slot: 1, cd: 6, charges: 1, kind: 'projectile', desc: 'Lob a grenade that bounces twice and explodes for 210% damage in 4.5m.',
      params: { projectile: 'grenade', dmg: 2.1, speed: 24, range: 34, r: 0.4, gravity: 20, bounce: 2, splash: 4.5, lock: 0.3, anim: 'Attack2' }, upgrades: {} }],
    [{ id: 'rivet_boosters', name: 'Boot Boosters', slot: 2, cd: 8, charges: 1, kind: 'leap', desc: 'Rocket up to 13m, blasting where you land for 80% damage in 3.5m.',
      params: { dist: 13, dur: 0.7, r: 3.5, landDmg: 0.8, knock: 6 }, upgrades: {} }],
    [{ id: 'rivet_turret', name: 'Nail Turret', slot: 3, cd: 18, charges: 1, kind: 'deploy', desc: 'Build a turret for 20s that fires for 32% damage, 5 times every 2 seconds. Up to 2 at once.',
      params: { deploy: 'turret', range: 6, hp: 9, dur: 20, max: 2, attack: { dmg: 0.32, every: 0.4, range: 26, projectile: 'nail', speed: 60 } }, upgrades: {} }],
  ],
  mastery: { id: 'rivet_mastery', name: 'Spare Parts', desc: 'Carry one more special charge.', stats: { charge3: 1 }, on: {} },
};
