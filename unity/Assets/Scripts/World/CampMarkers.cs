using System.Collections.Generic;
using UnityEngine;

namespace Game
{
    // Camps on the ground: a drifting rim of embers whose colour tells how dangerous the camp is.
    // The tents, fires and banners themselves are props from the world generator.
    public sealed class CampMarkers
    {
        const float ShowDistance = 110f;

        public struct Camp { public Vector3 Position; public float Radius; public int Tier; }

        static readonly Color[] TierColors = { Palette.Leaf, Palette.Leaf, Palette.Gold, Palette.Blood };

        readonly List<Camp> _camps = new List<Camp>();
        readonly MatchContext _match;
        float _emit;

        public IReadOnlyList<Camp> All => _camps;
        public static Color ColorOf(int tier) => TierColors[Mathf.Clamp(tier, 0, TierColors.Length - 1)];

        public CampMarkers(WorldData w, MatchContext match)
        {
            _match = match;
            for (int o = 0; o < w.Camps.Length; o += CampRow.Stride)
            {
                float x = w.Camps[o + CampRow.X], z = w.Camps[o + CampRow.Z];
                _camps.Add(new Camp { Position = new Vector3(x, w.HeightAt(x, z), z), Radius = w.Camps[o + CampRow.R], Tier = (int)w.Camps[o + CampRow.Tier] });
            }
        }

        public void Tick(Vector3 eye, float dt)
        {
            _emit += dt;
            if (_emit < 0.05f) return;
            _emit = 0f;
            foreach (var c in _camps)
            {
                float dx = c.Position.x - eye.x, dz = c.Position.z - eye.z;
                if (dx * dx + dz * dz > ShowDistance * ShowDistance) continue;
                float a = Random.value * Mathf.PI * 2f;
                float x = c.Position.x + Mathf.Sin(a) * c.Radius, z = c.Position.z + Mathf.Cos(a) * c.Radius;
                _match.Fx.Particles.Emit(Puff.Glow, new Vector3(x, _match.World.HeightAt(x, z) + 0.15f, z), Vector3.up * Random.Range(0.4f, 1.2f), Palette.Alpha(ColorOf(c.Tier), 0.8f), 0.22f, 1.6f);
            }
        }
    }
}
