using System;
using UnityEngine;

namespace Game
{
    // Where trees, rocks and tents meet the ground little daylight gets in. Painted once per match into a small map
    // over the whole world, which the ground and the grass read.
    public sealed class GroundShade : IDisposable
    {
        static readonly int Map = Shader.PropertyToID("_GroundShade");
        static readonly int Size = Shader.PropertyToID("_GroundShadeSize");
        const float Margin = 0.9f, Strength = 0.55f;

        readonly Texture2D _map;

        public GroundShade(WorldData world, ModelLibrary models)
        {
            int n = world.Size > 512f ? 2048 : 512;
            float perMetre = n / world.Size;
            var shade = new byte[n * n];
            var feet = new Vector2[world.Meta.props.Length];
            for (int t = 0; t < feet.Length; t++) feet[t] = Foot(world.Meta.props[t].model, models);

            var p = world.Props;
            for (int o = 0; o < p.Length; o += PropRow.Stride)
            {
                var foot = feet[(int)p[o + PropRow.Type]] * p[o + PropRow.Scale] + Vector2.one * Margin;
                float turn = p[o + PropRow.Rot], sin = Mathf.Sin(turn), cos = Mathf.Cos(turn);
                float cx = (p[o + PropRow.X] + world.Half) * perMetre - 0.5f, cz = (p[o + PropRow.Z] + world.Half) * perMetre - 0.5f;
                float reach = Mathf.Max(foot.x, foot.y) * perMetre;
                int x1 = Mathf.Min(n - 1, Mathf.CeilToInt(cx + reach)), z1 = Mathf.Min(n - 1, Mathf.CeilToInt(cz + reach));
                for (int z = Mathf.Max(0, Mathf.FloorToInt(cz - reach)); z <= z1; z++)
                for (int x = Mathf.Max(0, Mathf.FloorToInt(cx - reach)); x <= x1; x++)
                {
                    float dx = (x - cx) / perMetre, dz = (z - cz) / perMetre;
                    float u = (dx * cos - dz * sin) / foot.x, v = (dx * sin + dz * cos) / foot.y;
                    float k = 1f - Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.4f, 1f, Mathf.Sqrt(u * u + v * v)));
                    var value = (byte)(k * Strength * 255f);
                    if (value > shade[z * n + x]) shade[z * n + x] = value;
                }
            }

            _map = new Texture2D(n, n, TextureFormat.R8, false, true) { name = "Ground shade", wrapMode = TextureWrapMode.Clamp };
            _map.SetPixelData(shade, 0);
            _map.Apply(false, true);
            Shader.SetGlobalTexture(Map, _map);
            Shader.SetGlobalFloat(Size, world.Size);
        }

        // Half width and half depth of what stands on the ground. Of a tree that is the trunk, not the crown.
        static Vector2 Foot(string id, ModelLibrary models)
        {
            var size = models.Static(id).Near.bounds.extents;
            return id.StartsWith("tree_", StringComparison.Ordinal) ? Vector2.one * 0.7f : new Vector2(size.x, size.z);
        }

        public void Dispose()
        {
            Shader.SetGlobalFloat(Size, 0f);
            UnityEngine.Object.Destroy(_map);
        }
    }
}
