// How strong everybody is against other players in a full battle royale, 1 = normal. Duels and tournaments do not use this.
// `all` keeps fights long enough to react. The rest comes from hundreds of whole matches (tools/dev/characters.mjs), where
// abilities that hit many at once are worth much more than in a duel. The numbers
// were found with `characters.mjs tune`, 28 December.
export const ROYALE = {
  all: 0.58,
  characters: { warden: 0.82, kestrel: 1.41, cinder: 0.87, rivet: 0.8, nyx: 0.87, maren: 0.76, blackjack: 0.8, beastcaller: 1.85 },
  abilities: {
    // Warden
    warden_hammer: 0.92, warden_quakefist: 0.99, warden_throw: 0.81, warden_chainhook: 1.11, warden_charge: 1.25, warden_bastion: 0.73, warden_titanfall: 1.5, warden_oathbanner: 0.65,
    // Kestrel
    kestrel_longshot: 1.14, kestrel_rattlebow: 0.75, kestrel_volley: 1.2, kestrel_headwind: 0.73, kestrel_windstep: 0.83, kestrel_kitejump: 1.05, kestrel_arrowfall: 0.87, kestrel_fullgale: 0.95,
    // Cinder
    cinder_bolt: 1.5, cinder_flamelash: 0.65, cinder_fireball: 0.75, cinder_sunlance: 1.23, cinder_flamestep: 1.47, cinder_phoenix: 0.67, cinder_firestorm: 1.46, cinder_pyreheart: 0.68,
    // Rivet
    rivet_nailgun: 1.5, rivet_sparkcoil: 0.65, rivet_bouncer: 0.99, rivet_jawtrap: 0.92, rivet_boosters: 1.16, rivet_steamskates: 0.8, rivet_turret: 1.05, rivet_drones: 0.87,
    // Nyx
    nyx_twinfang: 0.84, nyx_knives: 1.07, nyx_needles: 0.73, nyx_thread: 1.24, nyx_shadowstep: 0.87, nyx_smoke: 0.99, nyx_vanish: 1.09, nyx_double: 0.81,
    // Maren
    maren_waterbolt: 1.5, maren_ebbwave: 0.65, maren_bubble: 0.99, maren_whirlpool: 0.91, maren_riptide: 1.35, maren_tideshell: 0.71, maren_spring: 1.18, maren_greatwave: 0.79,
    // Blackjack
    blackjack_deal: 1.21, blackjack_draw: 0.78, blackjack_dice: 0.93, blackjack_coin: 0.95, blackjack_sleight: 1.2, blackjack_shuffle: 0.77, blackjack_jackpot: 0.87, blackjack_stand: 1.04,
    // Beastcaller
    beastcaller_point: 0.68, beastcaller_hawk: 1.02, beastcaller_shelter: 0.73, beastcaller_lick: 0.94, beastcaller_ride: 0.87, beastcaller_burrow: 0.78, beastcaller_stampede: 0.84, beastcaller_den: 0.79,
  },
};
