// Maren: the tide-caller. Healing and control.
// TODO(kits): only the four default abilities are authored. Still missing: upgrades (tiers 1-4, three options each),
// one alternate ability per slot (set `unlock: 'maren_ach0'`..'maren_ach3') and the mastery's effects. The match runs
// without them: level-up offers fall back to stat boosts. Vocabulary: top of server/game/abilities.js.
export default {
  id: 'maren', name: 'Maren', title: 'The Slow Tide', desc: 'Patient as the sea, and just as hard to argue with.',
  hp: 168, speed: 7, damage: 11.5, todo: ['upgrades', 'alternates', 'mastery'],
  abilities: [
    [{ id: 'maren_waterbolt', name: 'Water Bolt', slot: 0, cd: 0.6, charges: 1, kind: 'projectile', desc: 'A gently homing bolt for 100% damage. Heal for 8% of the damage dealt.',
      params: { projectile: 'waterbolt', dmg: 1, speed: 42, range: 48, r: 0.4, homing: 2.5, lifesteal: 0.08, lock: 0.15 }, upgrades: {} }],
    [{ id: 'maren_bubble', name: 'Snare Bubble', slot: 1, cd: 8, charges: 1, kind: 'projectile', desc: 'A slow bubble that bursts for 130% damage in 3.5m and roots for 1.1s.',
      params: { projectile: 'bubble', dmg: 1.3, speed: 22, range: 36, r: 0.7, splash: 3.5, lock: 0.3, anim: 'Attack2', onHit: [{ do: 'status', id: 'root', dur: 1.1 }] }, upgrades: {} }],
    [{ id: 'maren_riptide', name: 'Riptide', slot: 2, cd: 7, charges: 1, kind: 'dash', desc: 'Surf 10m on a wave, leaving water for 3s that slows enemies by 35% and heals allies.',
      params: { dist: 10, dur: 0.32, dir: 'move', hitR: 0, trail: { zone: 'tide', r: 2.4, dur: 3, heal: 0.5, onTick: [{ do: 'status', id: 'chill', dur: 0.8, power: 0.35 }] } }, upgrades: {} }],
    [{ id: 'maren_spring', name: 'Tidespring', slot: 3, cd: 24, charges: 1, kind: 'deploy', desc: 'Raise a spring for 10s that heals allies within 7m for 110% of your base damage per second and slows enemies by 30%.',
      params: { deploy: 'tide_spring', range: 10, hp: 12, dur: 10, aura: { r: 7, every: 0.5, heal: 1.1, onTick: [{ do: 'status', id: 'chill', dur: 0.8, power: 0.3 }] } }, upgrades: {} }],
  ],
  mastery: { id: 'maren_mastery', name: 'Deep Current', desc: '+25% healing received and +20% barrier gained.', stats: { healGain: 0.25, barrierGain: 0.2 }, on: {} },
};
