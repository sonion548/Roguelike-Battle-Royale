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

        // Metres per second, measured by the model builder.
        static readonly Dictionary<string, float> Measured = new Dictionary<string, float>
        {
        };

        readonly float _speed, _fastest;

        // `guess` is used for a model that has not been measured.
        public Gait(string modelId, float guess, float scale)
        {
            bool known = Measured.TryGetValue(modelId, out float speed);
            _speed = (known ? speed : guess) * scale;
            _fastest = known ? 4f : 1.7f;
        }

        public float Run(float metresPerSecond) => Mathf.Clamp(metresPerSecond / _speed, 0.45f, _fastest);

        // Holds still when the player does.
        public static float Crawling(float metresPerSecond) => metresPerSecond < 0.15f ? 0f : metresPerSecond / Crawl;
    }
}
