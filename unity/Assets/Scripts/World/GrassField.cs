using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    // Grass and flowers around the camera. The ground is divided into squares; each frame at most one
    // square that came near is filled, and squares left behind are used again.
    public sealed class GrassField
    {
        const float SquareSize = 12f;
        const int Blades = 6, VerticesPerTuft = Blades * 3, MaxTufts = 210, MaxVertices = MaxTufts * VerticesPerTuft + Foliage.MaxVertices;
        const float Bare = 0.25f; // no grass where a camp has trampled it, up to this far beyond its radius

        sealed class Square
        {
            public long Key;
            public Mesh Mesh;
            public GameObject Object;
            public bool Used;
        }

        // How a biome grows: tufts per square, height, how much lighter the tips are, flowers per tuft.
        struct Growth
        {
            public int Tufts;
            public float Height;
            public Color Tip;
            public float Flowers;
        }

        // Indexed by Biome.
        static readonly Growth[] Growths =
        {
            new Growth { Tufts = 14, Height = 0.5f, Tip = Palette.Hex("#E6D58E") },
            new Growth { Tufts = 210, Height = 0.42f, Tip = Palette.Hex("#C6D860"), Flowers = 0.035f },
            new Growth { Tufts = 150, Height = 0.5f, Tip = Palette.Hex("#7DB254"), Flowers = 0.012f },
            new Growth { Tufts = 12, Height = 0.36f, Tip = Palette.Hex("#D9B25F") },
            new Growth { Tufts = 80, Height = 0.32f, Tip = Palette.Hex("#B5B678"), Flowers = 0.015f },
            new Growth { Tufts = 8, Height = 0.26f, Tip = Palette.Hex("#C9D6CF") },
        };
        static readonly Color[] Petals = { Palette.Hex("#F6C04D"), Palette.Hex("#F1E7D2"), Palette.Hex("#E46A7A"), Palette.Hex("#8E9BF0") };

        readonly WorldData _world;
        readonly TerrainMeshes _terrain;
        readonly Material _material;
        readonly Transform _parent;
        readonly Dictionary<long, Square> _near = new Dictionary<long, Square>();
        readonly Stack<Square> _free = new Stack<Square>();
        readonly List<long> _gone = new List<long>();
        readonly Vector3[] _v = new Vector3[MaxVertices], _n = new Vector3[MaxVertices], _root = new Vector3[MaxVertices];
        readonly Color32[] _c = new Color32[MaxVertices];
        readonly int[] _t = new int[MaxVertices];
        readonly Foliage _plants;
        uint _random;

        // 0 switches the grass off.
        public float Density { get; set; } = 1f;
        public float Range { get; set; } = 46f;

        public GrassField(WorldData world, TerrainMeshes terrain, Material material, Transform parent)
        {
            _world = world;
            _terrain = terrain;
            _material = material;
            _parent = parent;
            _plants = new Foliage(world, terrain, _v, _n, _c, _root);
            for (int i = 0; i < _t.Length; i++) _t[i] = i;
        }

        public void Tick(Vector3 eye)
        {
            float range = Density > 0f ? Range : 0f;
            _material.SetVector("_Range", new Vector4(range * 0.6f, range, 0f, 0f));
            foreach (var s in _near.Values) s.Used = false;

            int reach = Mathf.CeilToInt(range / SquareSize);
            int ci = Mathf.FloorToInt(eye.x / SquareSize), cj = Mathf.FloorToInt(eye.z / SquareSize);
            int bestI = 0, bestJ = 0;
            float bestDistance = float.MaxValue;
            for (int j = cj - reach; j <= cj + reach; j++)
            for (int i = ci - reach; i <= ci + reach; i++)
            {
                float dx = Mathf.Max(0f, Mathf.Abs((i + 0.5f) * SquareSize - eye.x) - SquareSize * 0.5f);
                float dz = Mathf.Max(0f, Mathf.Abs((j + 0.5f) * SquareSize - eye.z) - SquareSize * 0.5f);
                float d = dx * dx + dz * dz;
                if (d >= range * range) continue;
                if (_near.TryGetValue(Key(i, j), out var s)) s.Used = true;
                else if (d < bestDistance)
                {
                    bestDistance = d;
                    bestI = i;
                    bestJ = j;
                }
            }
            Recycle();
            if (bestDistance < float.MaxValue) Fill(bestI, bestJ);
        }

        static long Key(int i, int j) => ((long)i << 32) ^ (uint)j;

        void Recycle()
        {
            _gone.Clear();
            foreach (var p in _near) if (!p.Value.Used) _gone.Add(p.Key);
            foreach (var key in _gone)
            {
                var s = _near[key];
                _near.Remove(key);
                s.Object.SetActive(false);
                _free.Push(s);
            }
        }

        Square Take()
        {
            if (_free.Count > 0) return _free.Pop();
            var s = new Square { Mesh = new Mesh { name = "Grass" }, Object = new GameObject("Grass") };
            s.Mesh.MarkDynamic();
            s.Object.transform.SetParent(_parent, false);
            s.Object.AddComponent<MeshFilter>().sharedMesh = s.Mesh;
            var r = s.Object.AddComponent<MeshRenderer>();
            r.sharedMaterial = _material;
            r.shadowCastingMode = ShadowCastingMode.Off;
            r.lightProbeUsage = LightProbeUsage.Off;
            r.reflectionProbeUsage = ReflectionProbeUsage.Off;
            return s;
        }

        void Fill(int i, int j)
        {
            var s = Take();
            s.Key = Key(i, j);
            _near[s.Key] = s;
            _random = (uint)(i * 73856093 ^ j * 19349663) | 1u; // the same square always grows the same grass
            int count = 0;
            for (int k = 0; k < MaxTufts; k++)
            {
                float x = (i + Next()) * SquareSize, z = (j + Next()) * SquareSize;
                float lottery = Next() * MaxTufts;
                if (Mathf.Abs(x) >= _world.Half || Mathf.Abs(z) >= _world.Half) continue;
                var g = Growths[_world.BiomeAt(x, z)];
                // Patches instead of an even carpet.
                float patch = Mathf.PerlinNoise(x * 0.09f + 40f, z * 0.09f + 40f);
                if (lottery > g.Tufts * Density * Mathf.Clamp01(patch * 2.4f - 0.35f)) continue;
                float y = _world.HeightAt(x, z);
                if (y < _world.WaterLevel + 0.7f || Trampled(x, z)) continue;
                var normal = _terrain.NormalAt(x, z);
                if (normal.y < 0.86f) continue;
                Tuft(count++ * VerticesPerTuft, new Vector3(x, y - 0.03f, z), normal, g, 0.6f + patch * 0.8f);
            }
            int n = _plants.Fill(i * SquareSize, j * SquareSize, SquareSize, (uint)(i * 73856093 ^ j * 19349663), Density, count * VerticesPerTuft);
            s.Object.SetActive(n > 0);
            s.Mesh.Clear();
            if (n == 0) return;
            const MeshUpdateFlags fast = MeshUpdateFlags.DontValidateIndices | MeshUpdateFlags.DontRecalculateBounds;
            s.Mesh.SetVertices(_v, 0, n, fast);
            s.Mesh.SetNormals(_n, 0, n, fast);
            s.Mesh.SetColors(_c, 0, n, fast);
            s.Mesh.SetUVs(0, _root, 0, n, fast);
            s.Mesh.SetTriangles(_t, 0, n, 0, false);
            s.Mesh.RecalculateBounds(fast);
        }

        void Tuft(int o, Vector3 root, Vector3 normal, in Growth g, float scale)
        {
            var ground = _terrain.ColorAt(root.x, root.z);
            bool flower = Next() < g.Flowers;
            var petal = Petals[(int)(Next() * Petals.Length) % Petals.Length];
            float height = g.Height * scale * (0.75f + 0.5f * Next());
            float turn = Next() * Mathf.PI * 2f;
            var head = root + new Vector3(Mathf.Sin(turn) * 0.06f, height * 1.15f, Mathf.Cos(turn) * 0.06f);
            for (int b = 0; b < Blades; b++, o += 3)
            {
                if (flower && b >= Blades - 2)
                {
                    // The last two triangles are the petals: a small three-cornered star, crossed.
                    Petal(o, head, petal, normal, turn + (b - Blades) * Mathf.PI / 3f, root);
                    continue;
                }
                float a = turn + b * (Mathf.PI * 2f / Blades) + Next() * 0.6f;
                var dir = new Vector3(Mathf.Sin(a), 0f, Mathf.Cos(a));
                var side = new Vector3(dir.z, 0f, -dir.x) * (0.035f + 0.025f * Next());
                float tall = height * (0.7f + 0.5f * Next());
                var foot = root + dir * (0.05f + 0.1f * Next());
                bool stem = flower && b == 0;
                var tip = stem ? head : root + dir * (0.12f + tall * 0.45f) + Vector3.up * tall;
                if (stem) side *= 0.4f;
                Color dark = ground * 0.86f, light = Color.Lerp(ground, g.Tip, 0.2f + 0.3f * Next());
                dark.a = 0f;
                light.a = tall;
                Set(o, foot - side, normal, dark, root);
                Set(o + 1, foot + side, normal, dark, root);
                Set(o + 2, tip, normal, light, root);
            }
        }

        void Petal(int o, Vector3 head, Color c, Vector3 normal, float turn, Vector3 root)
        {
            c.a = head.y - root.y;
            for (int i = 0; i < 3; i++)
            {
                float a = turn + i * Mathf.PI * 2f / 3f;
                Set(o + i, head + new Vector3(Mathf.Sin(a) * 0.075f, 0.02f + 0.02f * i, Mathf.Cos(a) * 0.075f), normal, c, root);
            }
        }

        void Set(int o, Vector3 p, Vector3 n, Color c, Vector3 root)
        {
            _v[o] = p;
            _n[o] = n;
            _c[o] = c;
            _root[o] = root;
        }

        bool Trampled(float x, float z)
        {
            var c = _world.Camps;
            for (int o = 0; o < c.Length; o += CampRow.Stride)
            {
                float dx = c[o + CampRow.X] - x, dz = c[o + CampRow.Z] - z, r = c[o + CampRow.R] * (0.55f + Bare * Next());
                if (dx * dx + dz * dz < r * r) return true;
            }
            return false;
        }

        // xorshift; Unity's own generator would disturb everyone else who uses it.
        float Next()
        {
            _random ^= _random << 13;
            _random ^= _random >> 17;
            _random ^= _random << 5;
            return (_random & 0xFFFFFF) / 16777216f;
        }

        public void Dispose()
        {
            foreach (var s in _near.Values) Object.Destroy(s.Mesh);
            foreach (var s in _free) Object.Destroy(s.Mesh);
        }
    }
}
