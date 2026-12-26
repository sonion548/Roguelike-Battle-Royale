// Kestrel: the archer. Long range and constant movement.
// TODO(kits): only the four default abilities are authored. Still missing: upgrades (tiers 1-4, three options each),
// one alternate ability per slot (set `unlock: 'kestrel_ach0'`..'kestrel_ach3') and the mastery's effects. The match runs
// without them: level-up offers fall back to stat boosts. Vocabulary: top of server/game/abilities.js.
export default {
  id: 'kestrel', name: 'Kestrel', title: 'The High Wind', desc: 'Never stands where the arrow came from.',
  hp: 155, speed: 7.5, damage: 12, todo: ['upgrades', 'alternates', 'mastery'],
  abilities: [
    [{ id: 'kestrel_longshot', name: 'Longshot', slot: 0, cd: 0.6, charges: 1, kind: 'projectile', desc: 'Loose an arrow for 100% damage, up to 30% more at long range.',
      params: { projectile: 'arrow', dmg: 1, speed: 72, range: 95, r: 0.25, gravity: 5, bonusFar: 0.3, lock: 0.15 }, upgrades: {} }],
    [{ id: 'kestrel_volley', name: 'Fan Volley', slot: 1, cd: 6, charges: 1, kind: 'projectile', desc: 'Fire 5 arrows in a fan for 65% damage each.',
      params: { projectile: 'arrow', dmg: 0.65, count: 5, spread: 20, speed: 60, range: 40, r: 0.3, lock: 0.3, anim: 'Attack2' }, upgrades: {} }],
    [{ id: 'kestrel_windstep', name: 'Windstep', slot: 2, cd: 5.5, charges: 2, kind: 'dash', desc: 'Dart 8m in the direction you are moving. 2 charges.',
      params: { dist: 8, dur: 0.2, dir: 'move', hitR: 0 }, upgrades: {} }],
    [{ id: 'kestrel_arrowfall', name: 'Arrowfall', slot: 3, cd: 22, charges: 1, kind: 'zone', desc: 'Arrows rain within 6m of the target for 4s, dealing 140% damage per second and slowing by 25%.',
      params: { zone: 'arrows', range: 50, r: 6, delay: 0.7, dur: 4, tick: 0.25, dps: 1.4, onTick: [{ do: 'status', id: 'chill', dur: 0.6, power: 0.25 }] }, upgrades: {} }],
  ],
  mastery: { id: 'kestrel_mastery', name: 'Tailwind', desc: '+10% movement speed and +1 air jump.', stats: { speed: 0.1, jumps: 1 }, on: {} },
};
