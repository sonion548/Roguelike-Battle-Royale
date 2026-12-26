using UnityEngine;

namespace Game
{
    public static class Ease
    {
        public static float OutCubic(float t) { t = 1f - Mathf.Clamp01(t); return 1f - t * t * t; }

        public static float OutBack(float t)
        {
            const float c = 1.70158f;
            t = Mathf.Clamp01(t) - 1f;
            return 1f + (c + 1f) * t * t * t + c * t * t;
        }

        // Frame-rate independent smoothing factor: x = Lerp(x, goal, Damp(rate, dt)).
        public static float Damp(float rate, float dt) => 1f - Mathf.Exp(-rate * dt);
    }

    // Small integers as strings without making garbage every frame.
    public static class IntText
    {
        static readonly string[] Cache = new string[2000];

        public static string Get(int v)
        {
            if (v < 0 || v >= Cache.Length) return v.ToString();
            return Cache[v] ??= v.ToString();
        }

        // 1.4 style text for cooldowns below 10 seconds.
        static readonly string[] Tenths = new string[100];

        public static string Seconds(float s)
        {
            if (s >= 9.95f) return Get(Mathf.CeilToInt(s));
            int i = Mathf.Clamp(Mathf.CeilToInt(s * 10f), 0, 99);
            return Tenths[i] ??= (i / 10) + "." + (i % 10);
        }

        static readonly string[] Clocks = new string[1200];

        public static string Clock(float seconds)
        {
            int s = Mathf.Max(0, Mathf.CeilToInt(seconds));
            if (s >= Clocks.Length) return $"{s / 60}:{s % 60:00}";
            return Clocks[s] ??= $"{s / 60}:{s % 60:00}";
        }
    }
}
