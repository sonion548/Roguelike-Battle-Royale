using System.Collections.Generic;
using UnityEngine;

namespace Game
{
    // How fast a model covers ground when its Run clip plays at normal speed. The clip is played faster or
    // slower to match the real speed, so that the feet stay where they touch the ground.
    public readonly struct Gait
    {
        // The Downed clip is a crawl made for this speed.
        const float Crawl = 1.8f;

        // Metres per second: `node tools/dev/gait.mjs` measures the exported clips. Characters are built for the
        // speed in tools/blender/characters/clips.py. Gloop hops and Wisp floats, so they have no entry.
        static readonly Dictionary<string, float> Measured = new Dictionary<string, float>
        {
            { "warden", 6.8f }, { "cinder", 7f }, { "kestrel", 7.5f }, { "rivet", 6.9f }, { "nyx", 7.7f }, { "maren", 7f }, { "blackjack", 7.2f },
            { "beastcaller", 6.9f },
            { "scrub_hound", 6.7f }, { "mossback", 4.2f }, { "long_elk", 10f }, { "loam_digger", 4.4f }, { "domehead", 4.1f }, { "glass_raptor", 5f }, { "ember_drake", 13f }, // the drake flies: one beat of its wings at full speed
            { "bristle_boar", 5.4f }, { "marsh_lynx", 8.1f }, { "yap_jackal", 6.9f }, { "stripe_skunk", 2.9f }, { "dust_hare", 3.8f }, { "river_otter", 3.5f }, { "thistle_hog", 1.6f }, { "moss_toad", 2.1f },
            { "nine_tails", 7.5f }, { "white_unicorn", 9.7f }, { "three_horn", 3.9f },
            { "wild_aurochs", 6.4f }, { "mud_hog", 4.2f }, { "club_tail", 2.7f }, { "sun_manticore", 8.3f }, { "mist_kelpie", 9.6f }, { "comet_pegasus", 9.6f }, { "storm_griffin", 7.7f }, { "tyrant_king", 6.7f },
            { "bone_dragon", 6.3f }, { "hydra", 4f }, { "old_mountain", 4.2f }, { "plateback", 2.4f }, { "shell_crab", 1.7f }, { "snap_mole", 1.5f }, { "stone_worm", 3.4f }, { "twin_adders", 4f }, // worm and adders: how fast the wave runs down the body
            { "frost_wyvern", 12f }, { "crag_wing", 14f }, { "dawn_phoenix", 14f }, { "harpies", 15f }, { "sky_dragon", 15f }, { "lantern_moth", 14f }, { "starling_cloud", 16f }, { "nettle_bees", 15f }, // these fly: a beat of the wings at their full speed
            { "stalker", 3.8f }, { "spitter", 3f }, { "golem", 3.2f }, { "warlord", 5.2f },
        };

        readonly float _speed, _fastest;

        // `guess` is used for a model that has not been measured. `fastest`: small animals at a sprint would only flicker, so they may slide a little instead.
        public Gait(string modelId, float guess, float scale, float fastest = 4f)
        {
            bool known = Measured.TryGetValue(modelId, out float speed);
            _speed = (known ? speed : guess) * scale;
            _fastest = known ? fastest : 1.7f;
        }

        public float Run(float metresPerSecond) => Mathf.Clamp(metresPerSecond / _speed, 0.45f, _fastest);

        // Holds still when the player does.
        public static float Crawling(float metresPerSecond) => metresPerSecond < 0.15f ? 0f : metresPerSecond / Crawl;
    }
}
