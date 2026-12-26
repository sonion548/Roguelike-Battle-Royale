using System.Collections.Generic;

namespace Game
{
    // Where a game id and the file name of its model differ. Several ids may share one model.
    public static class ModelNames
    {
        static readonly Dictionary<string, string> Files = new Dictionary<string, string>
        {
            { "projectiles/heavy_arrow", "projectiles/arrow" },
            { "projectiles/nail", "projectiles/bolt" },
            { "projectiles/seeker", "projectiles/bolt" },
            { "projectiles/meteor", "projectiles/fireball" },
            { "projectiles/rock", "projectiles/rock_shard" },
            { "projectiles/waterbolt", "projectiles/water_orb" },
            { "projectiles/spit", "projectiles/spit_glob" },
            { "projectiles/grenade", "deploy/mine" },
            { "deploy/banner", "props/banner" },
            { "deploy/repair_beacon", "deploy/beacon" },
            { "deploy/flame_totem", "deploy/totem" },
            { "deploy/tide_spring", "deploy/healing_font" },
        };

        public static string Resolve(string key) => Files.TryGetValue(key, out var file) ? file : key;
    }
}
