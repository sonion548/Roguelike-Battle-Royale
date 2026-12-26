using UnityEngine;

namespace Game
{
    // Art bible
    //   Style: a hand-painted frontier at the edge of a storm. Chunky shapes, flat facets, gradients
    //          painted into the colour ramps, nothing glossy.
    //   Mood:  low warm sun through salt haze; shadows fall cool and blue-green, never black.
    //   UI:    a surveyor's field kit. Dark slate cards with clipped corners, bone text, one ember accent.
    // Every colour the client picks itself comes from here. Model colours are in the palette textures.
    public static class Palette
    {
        public static readonly Color Ink = Hex("#0F1A20");
        public static readonly Color Slate = Hex("#1A2A32");
        public static readonly Color SlateLight = Hex("#2B414B");
        public static readonly Color Bone = Hex("#F1E7D2");
        public static readonly Color Mist = Hex("#9DB3B5");
        public static readonly Color Ember = Hex("#FF7A3D");
        public static readonly Color Tide = Hex("#4FD0C8");
        public static readonly Color Gold = Hex("#F6C04D");
        public static readonly Color Blood = Hex("#E5484D");
        public static readonly Color Leaf = Hex("#7CCB5B");
        public static readonly Color Barrier = Hex("#8FD3FF");

        // Sky, sun and fog
        public static readonly Color Sun = Hex("#FFE3B3");
        public static readonly Color SkyTop = Hex("#2C6FA8");
        public static readonly Color SkyMid = Hex("#7CC4D6");
        public static readonly Color SkyHorizon = Hex("#F6DDB4");
        public static readonly Color Haze = Hex("#B9D8D6");
        public static readonly Color AmbientSky = Hex("#7FA6BE");
        public static readonly Color AmbientSide = Hex("#8C9288");
        public static readonly Color AmbientGround = Hex("#5E4F46");

        // Terrain, indexed by BIOME in shared/worldgen.js: beach, plains, forest, desert, highland, snow
        public static readonly Color[] Biomes =
        {
            Hex("#E3C88F"), Hex("#8DAC58"), Hex("#56844C"), Hex("#DDA45E"), Hex("#8B8F73"), Hex("#EAF1F5"),
        };
        public static readonly Color Cliff = Hex("#8A7763");
        public static readonly Color SeaBed = Hex("#B79F74");
        public static readonly Color WaterDeep = Hex("#17566E");
        public static readonly Color WaterShallow = Hex("#5CC4B8");
        public static readonly Color Foam = Hex("#F2FBF4");
        public static readonly Color Storm = Hex("#8E4FD6");
        public static readonly Color StormGlow = Hex("#E58BFF");

        // Elements used by effects
        public static readonly Color Fire = Hex("#FF8A2B");
        public static readonly Color FireCore = Hex("#FFEFB0"); // flames start here and burn down to red
        public static readonly Color Frost = Hex("#9FE7FF");
        public static readonly Color Water = Hex("#46B8F0");
        public static readonly Color Shadow = Hex("#8A5BE0");
        public static readonly Color Shock = Hex("#FFE45C");
        public static readonly Color Poison = Hex("#A5E03A");
        public static readonly Color Steel = Hex("#D7E3EA");
        public static readonly Color Dust = Hex("#CDB48A");

        public static Color Hex(string html)
        {
            return ColorUtility.TryParseHtmlString(html, out var c) ? c : new Color(1f, 0f, 1f);
        }

        public static Color Alpha(Color c, float a) => new Color(c.r, c.g, c.b, a);
    }
}
