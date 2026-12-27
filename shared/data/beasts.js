// The Beastcaller's animals. Design: docs/design/beastcaller.md. What they do on the field: server/game/beasts.js.
//   role     'attack' (left mouse) | 'guard' (right mouse) | 'mount' (third ability)
//   hp       share of the caller's maximum health; it grows with his level and items
//   speed    metres a second while hunting; at his heel they keep up with him
//   attack   { dmg, every, reach, proc, knock }: dmg = share of HIS base damage, every = seconds between two bites, reach = metres
//            between the bodies, proc = share of his items' chances. Any other parameter of a hit works too (see COMMON in abilities.js)
export const BEAST_RULES = {
  most: { attack: 4, guard: 1, mount: 1 }, // on the field at once; whoever is recruited beyond that takes over when one falls
  back: 12, // seconds until a fallen beast returns
  leash: 35, // metres from him
  guard: 7, // at his heel they go for enemies this near to him
  hold: 9, // where they were sent they go for enemies this near
  stay: 5, // seconds they wait where they were sent once nobody is left there
  wait: 2.5, // the same for guards and mounts after a stampede
  heal: 0.04, // of their health per second, after 6 s without a scratch
  all: 0.35, // seconds of holding the button until all of them are sent
};

export const BEASTS = {
  scrub_hound: {
    id: 'scrub_hound', name: 'Scrub Hound', role: 'attack', desc: 'Lean and quick. Bites twice a second.',
    hp: 0.7, speed: 14, radius: 0.45, height: 1.0, mass: 0.8,
    attack: { dmg: 0.6, every: 0.5, reach: 1.3, proc: 0.4 },
  },
  mossback: {
    id: 'mossback', name: 'Mossback', role: 'guard', desc: 'Broad and patient. Takes blows meant for others.',
    hp: 0.9, speed: 9.5, radius: 0.7, height: 1.3, mass: 1.8,
  },
  long_elk: {
    id: 'long_elk', name: 'Long-Legged Elk', role: 'mount', desc: 'Leaps over what others walk around.',
    hp: 0.6, speed: 12, radius: 0.6, height: 1.9, mass: 1.3,
  },
  loam_digger: {
    id: 'loam_digger', name: 'Loam Digger', role: 'mount', desc: 'Knows the way under every wall.',
    hp: 0.6, speed: 10, radius: 0.55, height: 0.9, mass: 1.3,
  },
};
