// Stat boosts: filler cards for offers when there are not enough ability upgrades left to show three.
// They stack without limit. `stats` uses the same keys as items.
export const BOOSTS = [
  { id: 'boost_vigor', name: 'Vigor', desc: '+8% maximum health.', stats: { hp: 0.08 } },
  { id: 'boost_might', name: 'Might', desc: '+6% damage.', stats: { damage: 0.06 } },
  { id: 'boost_swiftness', name: 'Swiftness', desc: '+4% movement speed.', stats: { speed: 0.04 } },
  { id: 'boost_focus', name: 'Focus', desc: '-5% cooldowns.', stats: { cdr: 0.05 } },
  { id: 'boost_precision', name: 'Precision', desc: '+6% critical chance.', stats: { crit: 0.06 } },
  { id: 'boost_resolve', name: 'Resolve', desc: 'Take 4% less damage.', stats: { armor: 0.04 } },
  { id: 'boost_tempo', name: 'Tempo', desc: 'Primary abilities come back 7% faster.', stats: { haste: 0.07 } },
];
export const BOOST_BY_ID = {};
for (const b of BOOSTS) BOOST_BY_ID[b.id] = b;
