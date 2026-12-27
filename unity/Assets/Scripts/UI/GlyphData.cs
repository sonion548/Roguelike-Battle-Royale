using System.Collections.Generic;

namespace Game
{
    // Every icon in the UI. Keys are item, boost and ability ids, ability kinds, and names used by the UI.
    public static class GlyphData
    {
        const string Unknown = "S M 12 3 L 21 12 L 12 21 L 3 12 Z|F O 12 12 2.4";
        const string Heart = "F M 12 21 L 3.6 12.4 Q 1 9.4 3.4 6 Q 6 3 9.4 4.4 Q 11.2 5.2 12 7 Q 12.8 5.2 14.6 4.4 Q 18 3 20.6 6 Q 23 9.4 20.4 12.4 Z";
        const string Shield = "F M 12 2 L 21 5 L 21 12 Q 21 18.6 12 22 Q 3 18.6 3 12 L 3 5 Z";
        const string Skull = "F M 12 2 Q 21 2 21 11 Q 21 15 17 16.5 L 17 21 L 7 21 L 7 16.5 Q 3 15 3 11 Q 3 2 12 2 Z|K O 8.6 11 2.2 O 15.4 11 2.2|K M 12 13.6 L 13.4 16.2 L 10.6 16.2 Z";

        static readonly Dictionary<string, string> Data = new Dictionary<string, string>
        {
            // ---- interface
            { "health", "F M 9 3 L 15 3 L 15 9 L 21 9 L 21 15 L 15 15 L 15 21 L 9 21 L 9 15 L 3 15 L 3 9 L 9 9 Z" },
            { "gold", "F O 12 12 9|K O 12 12 6.4|F M 12 7 L 16 12 L 12 17 L 8 12 Z" },
            { "kills", Skull },
            { "alive", "F O 12 7 4.8|F M 3 22 L 5 16 L 9 13.4 L 15 13.4 L 19 16 L 21 22 Z" },
            { "lock", "S M 7.5 11 L 7.5 7.5 Q 7.5 3 12 3 Q 16.5 3 16.5 7.5 L 16.5 11|F M 4.5 11 L 19.5 11 L 19.5 21 L 4.5 21 Z|K O 12 15.6 1.8" },
            { "check", "S M 4 13 L 9.5 18.5 L 20 6" },
            { "crown", "F M 3 19 L 2 7 L 7.4 11 L 12 3.5 L 16.6 11 L 22 7 L 21 19 Z" },
            { "storm", "S M 3 9 L 14 9 Q 18 9 18 5.8 Q 18 3 15.4 3 Q 13 3 13 5|S M 3 13 L 19 13|S M 3 17 L 15 17 Q 18 17 18 19.4 Q 18 21.6 15.8 21.6 Q 14 21.6 14 20" },
            { "revive", Heart + "|K M 11 8.6 L 13 8.6 L 13 11 L 15.4 11 L 15.4 13 L 13 13 L 13 15.4 L 11 15.4 L 11 13 L 8.6 13 L 8.6 11 L 11 11 Z" },
            { "friend", "F O 12 12 10|K M 5.4 12.4 L 7.8 10 L 10.8 13 L 16.4 7.2 L 18.8 9.6 L 10.8 17.6 Z" },
            { "foe", "F M 12 1 L 23 12 L 12 23 L 1 12 Z|K M 10.4 5.6 L 13.6 5.6 L 13 13.4 L 11 13.4 Z|K O 12 16.6 1.7" },
            { "arrow", "F M 12 2 L 20 21 L 12 16.6 L 4 21 Z" },

            // ---- suits of playing cards
            { "suit_spades", "F M 12 1.6 Q 13.4 5 18 8.8 Q 22 12.4 20 15.8 Q 17.6 19 13.4 16.4 L 16 22 L 8 22 L 10.6 16.4 Q 6.4 19 4 15.8 Q 2 12.4 6 8.8 Q 10.6 5 12 1.6 Z" },
            { "suit_hearts", Heart },
            { "suit_clubs", "F O 12 6.8 4.6|F O 6.6 13.6 4.6|F O 17.4 13.6 4.6|F M 10.6 11 L 13.4 11 L 16 22 L 8 22 Z" },
            { "suit_diamonds", "F M 12 1.6 L 20 12 L 12 22.4 L 4 12 Z" },
            { "suit_crowns", "F M 3 19 L 2 7 L 7.4 11 L 12 3.5 L 16.6 11 L 22 7 L 21 19 Z" },
            { "suit_joker", "F M 12 1.6 L 14.8 8.6 L 22.4 9.2 L 16.6 14 L 18.4 21.4 L 12 17.4 L 5.6 21.4 L 7.4 14 L 1.6 9.2 L 9.2 8.6 Z" },

            // ---- ability kinds, used when an ability has no icon of its own
            { "melee", "F M 21 3 L 20 8 L 10.5 17 L 7 13.5 L 16 4 Z|F M 5.6 12.4 L 11.6 18.4 L 9.8 20 L 7.8 18.4 L 4.6 21.6 L 2.4 19.4 L 5.6 16.2 L 4 14.2 Z" },
            { "projectile", "F M 22 2 L 15 22 L 11 13 L 2 9 Z" },
            { "hitscan", "F M 2 10.8 L 15 10.8 L 15 13.2 L 2 13.2 Z|S O 18 12 3.6" },
            { "beam", "F M 2 15 L 20 6 L 22 10 L 4 19 Z|K M 6 15.4 L 19 9 L 19.4 9.8 L 6.4 16.2 Z" },
            { "cone", "F M 3 12 L 21 3 Q 23.6 12 21 21 Z|K M 8 12 L 16 8 Q 17 12 16 16 Z" },
            { "zone", "S O 12 12 9.5|S O 12 12 5|F O 12 12 1.8" },
            { "dash", "F M 10 4 L 22 12 L 10 20 L 13 12 Z|S M 2 7.6 L 7 7.6|S M 1.6 12 L 8.4 12|S M 2 16.4 L 7 16.4" },
            { "blink", "F M 17 2 L 22 12 L 17 22 L 12 12 Z|S M 7 5.6 L 3.8 12 L 7 18.4" },
            { "leap", "F M 12 2 L 20 11 L 15 11 L 15 16 L 9 16 L 9 11 L 4 11 Z|F M 4 19 L 20 19 L 20 21.6 L 4 21.6 Z" },
            { "buff", "F M 12 2 L 21 10 L 21 14.6 L 12 6.8 L 3 14.6 L 3 10 Z|F M 12 10.4 L 21 18.4 L 21 22 L 12 14.8 L 3 22 L 3 18.4 Z" },
            { "stealth", "F M 1.6 12 Q 12 1.6 22.4 12 Q 12 22.4 1.6 12 Z|K O 12 12 4" },
            { "deploy", "F M 4 10 L 14 10 L 14 7.6 L 22 7.6 L 22 11.6 L 14 11.6 L 14 15 L 4 15 Z|S M 9 15 L 5 22|S M 9 15 L 13 22" },
            { "pull", "S M 12 2 L 12 13|F O 12 3 2.4|S M 4 12 Q 4 21 12 21 Q 20 21 20 12|F M 20 7.6 L 23 13.4 L 17 13.4 Z" },

            // ---- Warden
            { "warden_hammer", "F M 3 3 L 16 3 L 16 11 L 3 11 Z|F M 16 5 L 20 5 L 20 9 L 16 9 Z|F M 8 11 L 11 11 L 11 22 L 8 22 Z" },
            { "warden_quakefist", "F M 5 4 L 17 4 L 19 7 L 19 13 L 16 16 L 7 16 L 5 13 Z|S M 2 21 L 7 18.6 L 11 21.4 L 15 18.6 L 22 21" },
            { "warden_throw", "F M 12.6 2 L 21.6 7 L 18 13.4 L 9 8.4 Z|F M 12 11.6 L 14 12.8 L 9 21.6 L 6.6 20.2 Z|S M 2 6.6 L 5.4 6.6|S M 2 11 L 5 11" },
            { "warden_chainhook", "S O 5 5 2.6|S O 9.6 9.6 2.6|S M 12 12 L 15 15 Q 20.6 9.6 21.4 14.6 Q 21.6 21.4 14.4 21.4" },
            { "warden_charge", "F M 12 2 L 20 5 L 20 12 Q 20 18.6 12 22 Q 4 18.6 4 12 L 4 5 Z|K M 9 7 L 16 12 L 9 17 L 11 12 Z" },
            { "warden_bastion", Shield + "|K M 10.6 6.6 L 13.4 6.6 L 13.4 10.4 L 17 10.4 L 17 13.2 L 13.4 13.2 L 13.4 17.4 L 10.6 17.4 L 10.6 13.2 L 7 13.2 L 7 10.4 L 10.6 10.4 Z" },
            { "warden_titanfall", "F M 7 2 L 17 2 L 17 9 L 7 9 Z|F M 10.6 9 L 13.4 9 L 13.4 14 L 10.6 14 Z|F M 12 20 L 7 14.6 L 17 14.6 Z|S M 2 21.6 L 6 18.6|S M 22 21.6 L 18 18.6" },
            { "warden_oathbanner", "F M 5 2 L 7.4 2 L 7.4 22 L 5 22 Z|F M 8.6 3 L 21 3 L 17 8.5 L 21 14 L 8.6 14 Z" },

            // ---- Kestrel
            { "kestrel_rattlebow", "S M 4 3 Q 15 5 16 20|S M 4 3 L 16 20|F M 22 5 L 15.4 6 L 19.6 10.4 Z|S M 10 15 L 18 8|F M 22 13 L 16.4 13.4 L 19.6 17.6 Z|S M 8 21 L 18 15.6" },
            { "kestrel_headwind", "S M 2 8 L 13 8 Q 17 8 17 5 Q 17 2.6 14.6 2.6|S M 2 12.5 L 20 12.5|S M 2 17 L 12 17 Q 16 17 16 19.4 Q 16 21.6 13.8 21.6|F M 23 12.5 L 17.6 8.6 L 17.6 16.4 Z" },
            { "kestrel_kitejump", "F M 14 2 L 21 9 L 12 14 L 8 6 Z|S M 12 14 Q 14 18 9 18 Q 5 18 5 22|K M 14 2 L 12 14|S M 2 12 L 6 9" },
            { "kestrel_fullgale", "S M 12 12 Q 12 8 15 8 Q 19 8 19 12.4 Q 19 18 12.6 18 Q 5 18 5 11 Q 5 3 13 3 Q 18 3 21 6|F O 12 12 2.2|S M 8 22 L 17 22" },
            { "kestrel_longshot", "S M 5 2.6 Q 19 5 21.4 19|S M 5 2.6 L 21.4 19|F M 2 22 L 4 14.6 L 9.4 20 Z|S M 4 20 L 14.4 9.6" },
            { "kestrel_volley", "S M 4 20 L 9 7|S M 12 21 L 12 7|S M 20 20 L 15 7|F M 8 2 L 11.6 7.4 L 6.4 6.6 Z|F M 12 1.6 L 14.4 7 L 9.6 7 Z|F M 16 2 L 17.6 6.6 L 12.4 7.4 Z" },
            { "kestrel_windstep", "F M 8 3 Q 22 4 21 17 Q 17 9 8 9 Z|S M 2 13 L 9 13|S M 4 17 L 13 17|S M 8 21 L 17 21" },
            { "kestrel_arrowfall", "S M 5 2 L 5 12|F M 5 17 L 2 11 L 8 11 Z|S M 12 5 L 12 17|F M 12 22 L 9 16 L 15 16 Z|S M 19 2 L 19 10|F M 19 15 L 16 9 L 22 9 Z" },

            // ---- Cinder
            { "cinder_bolt", "F M 14 2 Q 22 9 18 16 Q 15 22 9 20 Q 3 17 6 11 Q 8 13 10 11.6 Q 9 6 14 2 Z" },
            { "cinder_flamelash", "S M 3 21 Q 3 12 10 13 Q 18 14 14 7 Q 12 3 18 4.4|F M 17 1 L 23 5 L 17 8 Z" },
            { "cinder_fireball", "F O 10 14 8|K O 10 14 4|F M 12 5 Q 17 4 21 1.6 Q 19 6 19.6 11 Q 16.6 6.6 12 5 Z" },
            { "cinder_sunlance", "F M 2 20 L 16 6 L 18 8 L 4 22 Z|F O 18.6 5.4 4|S M 11 3 L 12.4 4.4|S M 21 13 L 19.6 11.6" },
            { "cinder_flamestep", "F M 16 2 Q 22 8 19 13 Q 17 17 13 15 Q 9.6 13 12 9 Q 13.6 10 14.6 8.8 Q 14 5 16 2 Z|S M 2 20 L 15 20|S M 4 16 L 9 16" },
            { "cinder_phoenix", "F M 12 7 L 15 2 L 16 8 Q 22 6 23 3 Q 23 13 15 15 L 17 21 L 12 18 L 7 21 L 9 15 Q 1 13 1 3 Q 2 6 8 8 L 9 2 Z" },
            { "cinder_firestorm", "S M 3 18 Q 12 23 21 18|F M 12 4 Q 18 10 15.6 15 Q 12 19.6 8.4 15 Q 6 10 12 4 Z|F M 4 5 Q 7 8.6 5.6 11 Q 3.6 12.6 2.2 10.6 Q 1.6 8 4 5 Z|F M 20 5 Q 17 8.6 18.4 11 Q 20.4 12.6 21.8 10.6 Q 22.4 8 20 5 Z" },
            { "cinder_pyreheart", Heart + "|K M 12 9 Q 16 13 12 17 Q 8 13 12 9 Z" },

            // ---- Rivet
            { "rivet_nailgun", "F M 2 6 L 15 6 L 15 12 L 9 12 L 8 20 L 3 20 L 4 12 L 2 12 Z|F M 16.4 7.8 L 23 7.8 L 23 10.2 L 16.4 10.2 Z" },
            { "rivet_bouncer", "F O 17 6 4.4|S M 2 9 Q 5 20 8.6 20 Q 12 20 14 12" },
            { "rivet_boosters", "F M 6 2 L 11 2 L 11 14 L 6 14 Z|F M 13 2 L 18 2 L 18 14 L 13 14 Z|F M 6.6 16 L 10.4 16 L 8.5 22 Z|F M 13.6 16 L 17.4 16 L 15.5 22 Z" },
            { "rivet_turret", "F M 3 7 L 13 7 L 13 4.6 L 22 4.6 L 22 7.4 L 15 7.4 L 15 9.4 L 22 9.4 L 22 12.2 L 13 12.2 L 13 14 L 3 14 Z|S M 8 14 L 4 22|S M 8 14 L 12 22" },
            { "rivet_sparkcoil", "S M 4 22 L 4 12|S M 1.6 12 L 6.4 12|F O 4 8 3|F M 10 9 L 16 3 L 14.6 8 L 22 6 L 15 14 L 16.4 9.6 Z|S M 9 20 L 13 16 L 15 20 L 20 16" },
            { "rivet_jawtrap", "S M 2 14 Q 4 4 12 4 Q 20 4 22 14|F M 5 12 L 7 7 L 9 11.6 Z|F M 10 11 L 12 5.6 L 14 11 Z|F M 15 11.6 L 17 7 L 19 12 Z|F M 2 16 L 22 16 L 20 20 L 4 20 Z" },
            { "rivet_steamskates", "F M 6 4 L 12 4 L 12 11 L 20 13 L 20 17 L 6 17 Z|F O 8.6 20 2|F O 17 20 2|S M 1 8 Q 3 6 4 8|S M 0.8 14 Q 2.6 12 4 14" },
            { "rivet_drones", "F M 8 9 L 16 9 L 18 14 L 12 18 L 6 14 Z|S M 1 6 L 9 6|S M 15 6 L 23 6|S M 5 6 L 8 10|S M 19 6 L 16 10|K O 12 13 1.7" },

            // ---- Blackjack
            { "beastcaller_point", "F M 13 21 Q 6 21 6 15 L 6 11 L 9 11 L 9 3.4 Q 9 1.4 10.8 1.4 Q 12.6 1.4 12.6 3.4 L 12.6 9 L 17 9.8 Q 20 10.4 19.6 13.4 L 18.8 18 Q 18 21 15 21 Z|S M 3 6 L 5.6 7|S M 18.6 6 L 16 7|S M 4.6 1.6 L 6.6 3.6|S M 17 1.6 L 15 3.6" },
            { "beastcaller_hawk", "F M 12 6 Q 14 4 14.6 7 L 14 9 Q 19 5 23 8 L 21 11 L 22 12.6 L 18.6 13 L 19 15 L 15 14.6 L 14 17 L 16 22 L 12 20.6 L 8 22 L 10 17 L 9 14.6 L 5 15 L 5.4 13 L 2 12.6 L 3 11 L 1 8 Q 5 5 10 9 L 9.4 7 Q 10 4 12 6 Z|F M 12 1 L 13.4 3.4 L 10.6 3.4 Z" },
            { "beastcaller_shelter", "F M 12 2 L 21 5 L 21 12 Q 21 18.6 12 22 Q 3 18.6 3 12 L 3 5 Z|K M 12 11.4 Q 17 13 15.6 17 Q 14 18.6 12 17 Q 10 18.6 8.4 17 Q 7 13 12 11.4 Z|K O 9.8 8 1.5|K O 14.2 8 1.5|K O 6.7 11 1.3|K O 17.3 11 1.3" },
            { "beastcaller_lick", "F M 3 4 Q 12 8 21 4 Q 20 10 16.4 11 L 16.4 17 Q 16 22 12 22 Q 8 22 7.6 17 L 7.6 11 Q 4 10 3 4 Z|K M 11.3 11 L 12.7 11 L 12.7 17 L 11.3 17 Z|S M 20 14 L 20 20|S M 17 17 L 23 17" },
            { "beastcaller_ride", "S M 10 15 Q 4 13 4 3|S M 4.4 9 L 1.4 6|S M 5.6 12 L 9 6|S M 14 15 Q 20 13 20 3|S M 19.6 9 L 22.6 6|S M 18.4 12 L 15 6|F M 8 13 L 16 13 L 14.6 20 Q 12 23.4 9.4 20 Z" },
            { "beastcaller_burrow", "F M 1 21 Q 3 13 12 12 Q 21 13 23 21 Z|K M 7 21 Q 8 15.4 12 15.4 Q 16 15.4 17 21 Z|F M 8 10 L 6 4 L 9 7.6 L 10 1.6 L 12 7 L 14 1.6 L 15 7.6 L 18 4 L 16 10 Z" },
            { "beastcaller_stampede", "F M 9 10 Q 2 11 1 3 Q 5 7 10 6.6 L 14 6.6 Q 19 7 23 3 Q 22 11 15 10 L 16.4 14 L 14 21 Q 12 23 10 21 L 7.6 14 Z|K O 10 13 1|K O 14 13 1|S M 2 15 L 5.4 15|S M 1 19 L 7 19|S M 18.6 15 L 22 15|S M 17 19 L 23 19" },
            { "beastcaller_den", "F M 1 21 Q 1 4 12 3 Q 23 4 23 21 Z|K M 6 21 Q 6 9.6 12 9.6 Q 18 9.6 18 21 Z|F O 10 16 1.3|F O 14.2 16 1.3|F M 6 3.6 L 4 0.6 L 8.6 2.4 Z|F M 18 3.6 L 20 0.6 L 15.4 2.4 Z" },
            { "blackjack_deal", "F M 5 3 L 15 3 L 15 17 L 5 17 Z|K M 10 5.6 L 13 10 L 10 14.4 L 7 10 Z|S M 18.5 7 L 18.5 21 L 9 21" },
            { "blackjack_draw", "F M 9 3 L 15 3 L 15 16 L 9 16 Z|F M 6.6 4.6 L 7.4 16.4 L 4.4 17 L 1.6 6 Z|F M 17.4 4.6 L 16.6 16.4 L 19.6 17 L 22.4 6 Z|K M 12 6 L 13.8 9.4 L 12 12.8 L 10.2 9.4 Z" },
            { "blackjack_dice", "F M 3 9 L 14 9 L 14 20 L 3 20 Z|K O 6 12 1.3|K O 8.5 14.5 1.3|K O 11 17 1.3|F M 15.6 2.6 L 22 6.4 L 18.4 12.8 L 16 11.4 L 16 7 L 13 7 Z" },
            { "blackjack_coin", "F O 12 12 9.4|K O 12 12 6.8|F M 12 6.6 L 13.6 10.4 L 17.4 12 L 13.6 13.6 L 12 17.4 L 10.4 13.6 L 6.6 12 L 10.4 10.4 Z" },
            { "blackjack_sleight", "F M 2 21 L 7 11 L 14 15 L 10 22 Z|S M 8 12 L 13.6 15.4|F M 12 9 L 17 2 L 22 5.4 L 17 12.6 Z|S M 9 6 L 11 7.4|S M 12 2.4 L 13 4.6" },
            { "blackjack_shuffle", "S M 2 7 L 7 7 L 15 17 L 20 17|S M 2 17 L 7 17 L 15 7 L 20 7|F M 18.4 3.4 L 23 7 L 18.4 10.6 Z|F M 18.4 13.4 L 23 17 L 18.4 20.6 Z" },
            { "blackjack_jackpot", "F M 2 5 L 19 5 L 19 19 L 2 19 Z|K M 4 8 L 8 8 L 8 16 L 4 16 Z|K M 9 8 L 12.6 8 L 12.6 16 L 9 16 Z|K M 13.6 8 L 17.4 8 L 17.4 16 L 13.6 16 Z|S M 19 13 L 22 13 L 22 6|F O 22 4.6 1.9" },
            { "blackjack_stand", "F M 2 8 L 9 3 L 15.4 12 L 8.4 17 Z|S M 13 5 L 18 5 L 18 14|S M 4 21 L 20 21|K M 8.6 7 L 10.4 10 L 8.6 12.6 L 6.8 10 Z" },

            // ---- Nyx
            { "nyx_twinfang", "F M 3 2 L 8 4 L 12.4 13 L 10 14.6 Z|F M 21 2 L 16 4 L 11.6 13 L 14 14.6 Z|S M 8 18 L 5 21.6|S M 16 18 L 19 21.6|S M 7 14 L 10 18|S M 17 14 L 14 18" },
            { "nyx_needles", "F M 20 2 L 22 4 L 6 14 Z|F M 22 9 L 22.6 11.8 L 4 18 Z|F M 12 2 L 14.6 2 L 5 9.6 Z" },
            { "nyx_shadowstep", "F M 14 3 Q 23 7 20 15 Q 18 21 10 21 Q 15 18 15 13 Q 15 8 14 3 Z|S M 2 8 L 9 8|S M 4 13 L 10 13" },
            { "nyx_vanish", "F M 12 2 Q 20 2 20 11 L 20 21 L 16 18.6 L 12 21.4 L 8 18.6 L 4 21 L 4 11 Q 4 2 12 2 Z|K M 7 9 L 11 11 L 7 12.4 Z|K M 17 9 L 13 11 L 17 12.4 Z" },
            { "nyx_knives", "F M 12 1.6 L 14 9 L 12 12 L 10 9 Z|F M 4 5 L 9.4 10.4 L 9 13.4 L 6 12 Z|F M 20 5 L 14.6 10.4 L 15 13.4 L 18 12 Z|S M 12 15 L 12 21|S M 7.4 15.6 L 4 19.6|S M 16.6 15.6 L 20 19.6" },
            { "nyx_thread", "F M 21 2 L 23 6 L 15 11 L 13 8.6 Z|S M 13.6 10 Q 4 10 6 15 Q 8 19 13 16 Q 17 13 12 12 Q 5 12 2 22" },
            { "nyx_smoke", "F O 8 15 5|F O 15.6 14 5.6|F O 11.6 9 4.6|S M 2 21.6 L 20 21.6|K O 14.6 13 2" },
            { "nyx_double", "F O 8 6 3.4|F M 3 21 Q 3 11 8 11 Q 13 11 13 21 Z|S O 17 6 3|S M 15.4 11 Q 21 11 21 21 L 16 21" },

            // ---- Maren
            { "maren_waterbolt", "F M 12 2 Q 20 11 19 15.6 Q 17.6 21.8 12 21.8 Q 6.4 21.8 5 15.6 Q 4 11 12 2 Z|K M 8.4 14 Q 8.8 18.6 13 19 Q 9 21 7.4 16.6 Z" },
            { "maren_bubble", "S O 12 12 9.4|S M 7 10 Q 8 7 11 6.4|F O 16.6 15.6 1.6" },
            { "maren_riptide", "F M 2 13 Q 8 2 17 6 Q 23 9 21 15 Q 18 9 13.4 12 Q 11 14 13.6 17 Q 6 19 2 13 Z|S M 4 21 L 20 21" },
            { "maren_spring", "S M 12 18 L 12 9 Q 12 3 7 3 Q 3 3 3 8|S M 12 9 Q 12 3 17 3 Q 21 3 21 8|F M 4 18 L 20 18 L 17.6 22.4 L 6.4 22.4 Z" },
            { "maren_ebbwave", "F M 2 14 Q 4 5 12 5 Q 18 5 18 10 Q 14 7.6 11.6 11 Q 10 14 13 16 L 2 16 Z|S M 21 20 L 5 20|F M 2 20 L 7 16.8 L 7 23.2 Z" },
            { "maren_whirlpool", "S M 21 9 Q 20 3 12 3 Q 3 3 3 11 Q 3 20 12 20 Q 19 20 19 14 Q 19 8 13 8 Q 8 8 8 12.4 Q 8 16 12 15.6|F O 13 12 1.8" },
            { "maren_tideshell", "F M 12 3 Q 22 5 21.6 13 L 14.6 20 L 9.4 20 L 2.4 13 Q 2 5 12 3 Z|K M 11.3 5 L 12.7 5 L 12.5 18 L 11.5 18 Z|K M 6 7 L 7.4 6.4 L 10.4 18 L 9.6 18 Z|K M 18 7 L 16.6 6.4 L 13.6 18 L 14.4 18 Z" },
            { "maren_greatwave", "F M 1 22 Q 2 3 14 2 Q 23 2.6 22 10 Q 18.6 5.6 14.6 8 Q 10.6 11.6 15 16 Q 18 18.6 23 18.6 L 23 22 Z|F O 21 14 1.4" },

            // ---- stat boosts
            { "boost_vigor", Heart },
            { "boost_might", "F M 4 9 L 8 5 L 19 5 L 20 8 L 20 14 L 16 20 L 7 20 L 4 15 Z|K M 8 5 L 9.4 5 L 9.4 12 L 8 12 Z|K M 12 5 L 13.4 5 L 13.4 12 L 12 12 Z|K M 16 5 L 17.4 5 L 17.4 12 L 16 12 Z" },
            { "boost_swiftness", "F M 10 3 L 16 3 L 15 11 L 22 15 L 22 20 L 6 20 Z|S M 2 8 L 7 8|S M 2 13 L 6 13" },
            { "boost_focus", "S O 12 12 9|S M 12 6 L 12 12 L 16.4 14.6" },
            { "boost_precision", "S O 12 12 7.4|S M 12 1.6 L 12 7|S M 12 17 L 12 22.4|S M 1.6 12 L 7 12|S M 17 12 L 22.4 12" },
            { "boost_resolve", Shield },
            { "boost_tempo", "F M 2 4 L 11 12 L 2 20 Z|F M 12 4 L 21 12 L 12 20 Z" },

            // ---- common items
            { "notched_whetstone", "F M 2 14 L 14 6 L 22 9 L 22 14 L 10 21 L 2 18 Z|K M 8 11.6 L 10 13.6 L 12 9 Z|K M 13 8.4 L 14.6 10.8 L 16.4 7.6 Z" },
            { "ember_vial", "F M 9 2 L 15 2 L 15 4.6 L 13.8 4.6 L 13.8 9 L 19 18 Q 19.6 22 16 22 L 8 22 Q 4.4 22 5 18 L 10.2 9 L 10.2 4.6 L 9 4.6 Z|K M 12 12 Q 15.6 16 12 19.6 Q 8.4 16 12 12 Z" },
            { "trail_boots", "F M 7 2 L 14 2 L 14 12 L 21 15 L 22 20 L 5 20 L 5 14 Z|F M 5 21 L 22 21 L 22 22.6 L 5 22.6 Z|K M 7 6 L 11 6 L 11 7.6 L 7 7.6 Z|K M 7 9.4 L 11 9.4 L 11 11 L 7 11 Z" },
            { "field_ration", "F M 4 7 L 20 7 L 20 21 L 4 21 Z|F M 6 3 L 18 3 L 18 5.6 L 6 5.6 Z|K M 10.8 10 L 13.2 10 L 13.2 12.8 L 16 12.8 L 16 15.2 L 13.2 15.2 L 13.2 18 L 10.8 18 L 10.8 15.2 L 8 15.2 L 8 12.8 L 10.8 12.8 Z" },
            { "gold_tooth", "F M 6 3 Q 9 1.6 12 3.6 Q 15 1.6 18 3 Q 22 6 19.6 12 L 17 21.6 L 14.4 21.6 L 12 14.6 L 9.6 21.6 L 7 21.6 L 4.4 12 Q 2 6 6 3 Z" },
            { "iron_scale", "F M 12 2 L 20 7 L 20 15 Q 17 21 12 22.6 Q 7 21 4 15 L 4 7 Z|K M 12 6 L 16.4 9 L 12 18.6 L 7.6 9 Z" },
            { "quick_band", "S O 12 14 7.6|F M 8 2 L 16 2 L 18 5 L 12 9.6 L 6 5 Z" },
            { "rime_bead", "S M 12 2 L 12 22|S M 3.4 7 L 20.6 17|S M 20.6 7 L 3.4 17|F O 12 12 3.6" },
            { "cracked_lens", "S O 12 12 9.4|S M 8 3.6 L 11 10 L 8.6 13 L 14 21|S M 11 10 L 16 8.6" },
            { "thistle_charm", "F O 12 13 5|S M 12 8 L 12 2|S M 16 10 L 20.6 5.6|S M 8 10 L 3.4 5.6|S M 17 14 L 22.4 14|S M 7 14 L 1.6 14|S M 15.6 17 L 19 21.4|S M 8.4 17 L 5 21.4" },
            { "scholars_quill", "F M 21 2 Q 10 3 7 13 L 6 17 L 9.6 16 Q 19 13 21 2 Z|S M 3 22 L 10 13" },
            { "lucky_lockpick", "F O 6.4 6.4 4.6|K O 6.4 6.4 2|S M 9.6 9.6 L 20.6 20.6|S M 16 16 L 19 13|S M 19.6 19.6 L 22 17" },
            { "stone_heart", "F M 12 21.6 L 2.6 12 L 3 6 L 8 3 L 12 7 L 16 3 L 21 6 L 21.4 12 Z|K M 12 7 L 14 11 L 10.6 14 L 12.4 17.6 L 10.8 17.6 L 8.4 14 L 11.6 11 Z" },

            // ---- rare items
            { "storm_conduit", "F M 13.6 1.6 L 4 13.6 L 10.6 13.6 L 8.4 22.4 L 20 9.4 L 13 9.4 Z" },
            { "leech_fang", "F M 5 2 Q 17 2 19 8 Q 19 17 11 22.4 Q 13.6 13 5 9 Z|F O 5 17 2.6" },
            { "coil_spring", "S M 5 21 L 19 21|S M 6 17.6 L 18 14.6|S M 6 13.6 L 18 10.6|S M 6 9.6 L 18 6.6|S M 5 3 L 19 3" },
            { "funeral_powder", "F O 11 15 7.4|F M 9 5 L 13 5 L 13 8.6 L 9 8.6 Z|S M 13 5 Q 15 1.6 18 3.6|F M 19 1 L 20 4 L 23 5 L 20 6 L 19 9 L 18 6 L 15.4 5 L 18 4 Z" },
            { "second_wind", "S M 2 8 L 13 8 Q 17 8 17 5 Q 17 2 14.4 2 Q 12.4 2 12.4 4|S M 2 12.4 L 20 12.4|F M 12 22.6 L 7 17.8 Q 6 15.4 8.6 15 Q 11 15 12 17 Q 13 15 15.4 15 Q 18 15.4 17 17.8 Z" },
            { "glass_compass", "S O 12 12 9.6|F M 16.6 6.4 L 13.4 13.4 L 7.4 17.6 L 10.6 10.6 Z|K O 12 12 1.5" },
            { "frost_lantern", "S M 8 4 Q 12 0 16 4|F M 6 5 L 18 5 L 18 8 L 6 8 Z|F M 7 9.6 L 17 9.6 L 18.4 19 L 5.6 19 Z|F M 6 20.4 L 18 20.4 L 18 22.4 L 6 22.4 Z|K M 12 11 L 14.6 14.4 L 12 17.8 L 9.4 14.4 Z" },
            { "spare_coil", "S O 12 12 9.4|S O 12 12 5.4|F O 12 12 2|S M 12 2.6 L 12 6.6" },
            { "hunters_tally", "S M 5 4 L 5 20|S M 10 4 L 10 20|S M 15 4 L 15 20|S M 20 4 L 20 20|S M 2 17 L 22.4 7" },
            { "red_ledger", "F M 4 2 L 18 2 L 20 4 L 20 22 L 4 22 Z|K M 8 6 L 16 6 L 16 7.6 L 8 7.6 Z|K M 8 10 L 14 10 L 14 11.6 L 8 11.6 Z|K M 12 13.6 Q 15.4 17.6 12 19.8 Q 8.6 17.6 12 13.6 Z" },
            { "bulwark_plate", "F M 3 4 L 21 4 L 21 13 L 16 21 L 8 21 L 3 13 Z|K O 6.4 7.4 1.3 O 17.6 7.4 1.3|K M 8 11 L 16 11 L 16 13 L 8 13 Z" },

            // ---- epic items
            { "mirror_mask", "F M 3 5 Q 12 0 21 5 Q 22 15 12 22.4 Q 2 15 3 5 Z|K M 6 9 L 11 10.6 L 10 13 L 6.6 12 Z|K M 18 9 L 13 10.6 L 14 13 L 17.4 12 Z|K M 11.4 2.6 L 12.6 2.6 L 12.6 21 L 11.4 21 Z" },
            { "echo_bell", "F M 12 2 Q 18 3 18 11 L 20 17 L 4 17 L 6 11 Q 6 3 12 2 Z|F O 12 19.6 2.4|S M 1.6 7 Q 0.6 10 1.6 13|S M 22.4 7 Q 23.4 10 22.4 13" },
            { "seeker_hive", "F M 12 1.6 L 16.6 4.4 L 16.6 9.6 L 12 12.4 L 7.4 9.6 L 7.4 4.4 Z|F M 6.4 11.6 L 11 14.4 L 11 19.6 L 6.4 22.4 L 1.8 19.6 L 1.8 14.4 Z|F M 17.6 11.6 L 22.2 14.4 L 22.2 19.6 L 17.6 22.4 L 13 19.6 L 13 14.4 Z" },
            { "gravity_pearl", "F O 12 12 4.4|S M 2 12 Q 2 3 12 3 Q 18 3 19.6 7.6|S M 22 12 Q 22 21 12 21 Q 6 21 4.4 16.4" },
            { "overclock_core", "F M 6 6 L 18 6 L 18 18 L 6 18 Z|K M 12.8 7.6 L 9 13 L 11.4 13 L 11 16.6 L 15 11 L 12.4 11 Z|S M 9 3 L 9 1.8|S M 15 3 L 15 1.8|S M 9 21 L 9 22.2|S M 15 21 L 15 22.2|S M 3 9 L 1.8 9|S M 3 15 L 1.8 15|S M 21 9 L 22.2 9|S M 21 15 L 22.2 15" },
            { "gilded_idol", "F O 12 6 4.4|F M 5 11 L 19 11 L 16.6 18 L 7.4 18 Z|F M 4 19.4 L 20 19.4 L 20 22.4 L 4 22.4 Z|K O 10.4 6 0.9 O 13.6 6 0.9|K M 12 12.6 L 14 15 L 12 17 L 10 15 Z" },
            { "static_mantle", "F M 8 2 L 16 2 L 22 22 L 2 22 Z|K M 13 6 L 8.6 13.4 L 11.6 13.4 L 10.6 19.6 L 15.6 11.4 L 12.4 11.4 Z" },

            // ---- legendary items
            { "undying_ember", "F M 12 1.6 Q 20 8 18 15.4 Q 16 22.4 12 22.4 Q 8 22.4 6 15.4 Q 4 8 12 1.6 Z|K M 12 9 Q 16 13.4 14.6 17 Q 12 20.6 9.4 17 Q 8 13.4 12 9 Z|F O 12 16 1.7" },
            { "twin_moon", "F M 10 2 Q 2 6 4 14 Q 6 21.6 14 21.6 Q 7.6 17 7.6 11 Q 7.6 6 10 2 Z|F M 17 5 Q 11 8 12.6 13.6 Q 14 18 20 18 Q 15.6 15.4 15.6 11 Q 15.6 7.6 17 5 Z" },
            { "titan_engine", "F M 4 7 L 20 7 L 20 18 L 4 18 Z|F M 7 3 L 10 3 L 10 6 L 7 6 Z|F M 14 3 L 17 3 L 17 6 L 14 6 Z|K O 12 12.5 3.6|F O 12 12.5 1.6|F M 1 10 L 3 10 L 3 15 L 1 15 Z|F M 21 10 L 23 10 L 23 15 L 21 15 Z|F M 6 19.4 L 18 19.4 L 18 21.6 L 6 21.6 Z" },
            { "void_crown", "F M 3 16 L 1.6 5 L 7.4 9.4 L 12 2 L 16.6 9.4 L 22.4 5 L 21 16 Z|F M 3 17.6 L 21 17.6 L 21 21 L 3 21 Z|K O 12 12 2.4" },
            { "broken_hourglass", "F M 4 2 L 20 2 L 20 4.6 L 4 4.6 Z|F M 4 19.4 L 20 19.4 L 20 22 L 4 22 Z|F M 6 5.6 L 18 5.6 L 12.6 12 L 18 18.4 L 6 18.4 L 11.4 12 Z|K M 12 13.4 L 10 15 L 13 16 L 11 18.4 L 9.6 18.4 L 11 16.4 L 8.6 15 Z" },
            { "oathbreaker_seal", "F O 12 12 10|K M 13.4 4.6 L 9.4 11 L 13.4 12.4 L 10.4 19.4 L 11.8 19.6 L 15.6 11.8 L 11.8 10.4 L 15 5 Z" },
        };

        public static bool Has(string id) => id != null && Data.ContainsKey(id);
        public static string Get(string id) => id != null && Data.TryGetValue(id, out var d) ? d : Unknown;

        // An ability's own icon, or the one for its kind.
        public static string ForAbility(AbilityInfo a) => a == null ? "" : Has(a.id) ? a.id : a.kind;
    }
}
