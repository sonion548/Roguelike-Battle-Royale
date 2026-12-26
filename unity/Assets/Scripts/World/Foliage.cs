using UnityEngine;

namespace Game
{
    // Small plants grown by rule instead of modelled: every fern, reed or shrub gets its own number of leaves, bend,
    // size and colour. They are written into the mesh of the grass around them, so they cost no draw call of their own.
    // Only for the eye: nothing here collides, and everything but a reed stays below the knee.
    public sealed class Foliage
    {
        public const int MaxVertices = 8400; // per square of grass
        const int LargestPlant = 300;

        enum Kind { Fern, Mushrooms, BroadLeaf, Reeds, Succulent, Shrub, Heather }

        struct Habitat
        {
            public Kind Kind;
            public float PerSquare;
        }

        // Indexed by Biome.
        static readonly Habitat[][] Habitats =
        {
            new[] { new Habitat { Kind = Kind.Shrub, PerSquare = 1.2f } },
            new[] { new Habitat { Kind = Kind.BroadLeaf, PerSquare = 12.5f }, new Habitat { Kind = Kind.Shrub, PerSquare = 0.8f } },
            new[] { new Habitat { Kind = Kind.Fern, PerSquare = 22.5f }, new Habitat { Kind = Kind.Mushrooms, PerSquare = 4f } },
            new[] { new Habitat { Kind = Kind.Succulent, PerSquare = 4.5f }, new Habitat { Kind = Kind.Shrub, PerSquare = 3.5f } },
            new[] { new Habitat { Kind = Kind.Heather, PerSquare = 15f }, new Habitat { Kind = Kind.Fern, PerSquare = 2.5f } },
            new[] { new Habitat { Kind = Kind.Shrub, PerSquare = 4f } },
        };
        const float ReedsPerSquare = 40f;
        const int Snow = 5;

        static readonly Color FernGreen = Palette.Hex("#86C455"), LeafGreen = Palette.Hex("#86B04A"), ReedGreen = Palette.Hex("#93A857"),
            ReedHead = Palette.Hex("#7A5233"), Agave = Palette.Hex("#6FA184"), AgaveTip = Palette.Hex("#D8A25A"), Twig = Palette.Hex("#8A6A48"),
            DryLeaf = Palette.Hex("#C08A45"), Frost = Palette.Hex("#EAF3F2"), HeatherStem = Palette.Hex("#6E8450"), Stalk = Palette.Hex("#EADFC4");
        static readonly Color[] Caps = { Palette.Hex("#C9533F"), Palette.Hex("#D79A4B"), Palette.Hex("#8E6A9E") };
        static readonly Color[] Bells = { Palette.Hex("#B36AA8"), Palette.Hex("#8F6BB8"), Palette.Hex("#D58CA9") };

        readonly WorldData _world;
        readonly TerrainMeshes _terrain;
        readonly Vector3[] _v, _n, _roots;
        readonly Color32[] _c;
        uint _random;
        int _at, _end;
        Vector3 _root, _up;

        public Foliage(WorldData world, TerrainMeshes terrain, Vector3[] v, Vector3[] n, Color32[] c, Vector3[] roots)
        {
            _world = world;
            _terrain = terrain;
            _v = v;
            _n = n;
            _c = c;
            _roots = roots;
        }

        // Plants a square of ground, writing from vertex `at` on. Returns where it stopped.
        public int Fill(float x0, float z0, float size, uint seed, float density, int at)
        {
            _random = seed * 2654435761u | 1u;
            _at = at;
            _end = Mathf.Min(at + MaxVertices, _v.Length);
            int biome = _world.BiomeAt(x0 + size * 0.5f, z0 + size * 0.5f);
            foreach (var h in Habitats[biome]) Sow(h.Kind, h.PerSquare * density, x0, z0, size, biome);
            Sow(Kind.Reeds, ReedsPerSquare * density, x0, z0, size, biome);
            return _at;
        }

        void Sow(Kind kind, float amount, float x0, float z0, float size, int biome)
        {
            bool shore = kind == Kind.Reeds;
            for (float left = amount * 2f; left > 0f; left--)
            {
                float x = x0 + Next() * size, z = z0 + Next() * size, chance = Next();
                if (_at + LargestPlant > _end) return;
                if (left < 1f && Next() > left) return;
                if (Mathf.Abs(x) >= _world.Half || Mathf.Abs(z) >= _world.Half) continue;
                // Plants of a kind stand together: about half of the places are taken, all of them in the same patches.
                float patch = Mathf.PerlinNoise(x * 0.13f + 11f * (int)kind + 70f, z * 0.13f + 20f);
                if (chance > Mathf.Clamp01(patch * 3f - 1f)) continue;
                if (!shore && _world.BiomeAt(x, z) != biome) continue;
                float y = _world.HeightAt(x, z), dry = y - _world.WaterLevel;
                if (shore ? dry < -0.35f || dry > 0.55f : dry < 0.9f) continue;
                _up = _terrain.NormalAt(x, z);
                if (_up.y < 0.86f || OnCamp(x, z)) continue;
                _root = new Vector3(x, y - 0.03f, z);
                Grow(kind, _terrain.ColorAt(x, z), biome == Snow);
            }
        }

        void Grow(Kind kind, Color ground, bool snow)
        {
            float turn = Next() * Mathf.PI * 2f, scale = Range(0.9f, 1.5f);
            switch (kind)
            {
                case Kind.Fern:
                {
                    int fronds = 6 + (int)(Next() * 4f);
                    var green = Vary(FernGreen, 0.12f);
                    for (int i = 0; i < fronds; i++)
                        Frond(Dir(turn + (i + Range(-0.25f, 0.25f)) * Mathf.PI * 2f / fronds), Range(0.5f, 0.75f) * scale, Range(0.35f, 0.6f), 5, green);
                    break;
                }
                case Kind.BroadLeaf:
                {
                    int leaves = 5 + (int)(Next() * 4f);
                    var green = Vary(Color.Lerp(LeafGreen, ground, 0.25f), 0.1f);
                    for (int i = 0; i < leaves; i++)
                        Leaf(Vector3.zero, Dir(turn + i * 2.4f), Range(0.24f, 0.4f) * scale, 0.085f * scale, Range(0.25f, 0.9f), 0.5f, green * 0.72f, green);
                    break;
                }
                case Kind.Reeds:
                {
                    int blades = 5 + (int)(Next() * 5f);
                    var green = Vary(ReedGreen, 0.1f);
                    for (int i = 0; i < blades; i++)
                    {
                        var out_ = Dir(turn + i * 2.4f);
                        var foot = out_ * Range(0.02f, 0.2f);
                        float tall = Range(0.6f, 1.05f) * scale;
                        Leaf(foot, out_, tall, 0.018f, 3.2f, 0.2f, green * 0.7f, green);
                        if (i % 3 == 0) Head(foot + (out_ * 0.05f + Vector3.up) * tall * 0.98f, 0.026f, 0.15f, ReedHead);
                    }
                    break;
                }
                case Kind.Succulent:
                {
                    var green = Vary(Agave, 0.1f);
                    for (int ring = 0; ring < 2; ring++)
                    {
                        int leaves = 7 - ring * 2;
                        for (int i = 0; i < leaves; i++)
                            Leaf(Vector3.zero, Dir(turn + (i + ring * 0.5f) * Mathf.PI * 2f / leaves), Range(0.32f, 0.42f) * scale, 0.05f * scale, 0.6f + ring * 1.2f, -0.12f,
                                green * 0.7f, Color.Lerp(green, AgaveTip, 0.45f));
                    }
                    break;
                }
                case Kind.Shrub:
                {
                    int stems = 3 + (int)(Next() * 3f);
                    for (int i = 0; i < stems; i++)
                        Branch(Vector3.zero, (Dir(turn + i * 2.4f) * Range(0.5f, 1f) + Vector3.up).normalized, Range(0.2f, 0.3f) * scale, 0.016f, 2, snow ? Frost : Vary(DryLeaf, 0.12f));
                    break;
                }
                case Kind.Heather:
                {
                    int stems = 7 + (int)(Next() * 6f);
                    var bell = Vary(Bells[(int)(Next() * Bells.Length) % Bells.Length], 0.08f);
                    for (int i = 0; i < stems; i++)
                    {
                        var out_ = Dir(turn + i * 2.4f);
                        float tall = Range(0.16f, 0.32f) * scale;
                        Leaf(out_ * 0.03f, out_, tall, 0.014f, 1.8f, 0.1f, HeatherStem * 0.8f, HeatherStem);
                        Head(out_ * (0.03f + tall * 0.4f) + Vector3.up * tall * 0.85f, 0.034f, 0.11f, bell);
                    }
                    break;
                }
                case Kind.Mushrooms:
                {
                    int count = 2 + (int)(Next() * 4f);
                    var cap = Caps[(int)(Next() * Caps.Length) % Caps.Length];
                    for (int i = 0; i < count; i++) Mushroom(Dir(turn + i * 2.4f) * (0.05f + 0.05f * i), Range(0.07f, 0.17f) * scale, cap);
                    break;
                }
            }
        }

        // An arching stem with pairs of leaflets that get shorter towards the tip.
        void Frond(Vector3 dir, float length, float rise, int pairs, Color green)
        {
            var side = new Vector3(dir.z, 0f, -dir.x);
            for (int k = 0; k < pairs; k++)
            {
                float t = (k + 0.6f) / pairs, t1 = Mathf.Min(1f, t + 0.75f / pairs);
                Vector3 a = Arc(dir, length, rise, t - 0.5f / pairs), b = Arc(dir, length, rise, t1);
                float reach = length * 0.30f * Mathf.Sin(Mathf.PI * Mathf.Lerp(0.28f, 0.97f, t));
                Color dark = green * Mathf.Lerp(0.6f, 0.85f, t), light = green * Mathf.Lerp(0.85f, 1.15f, t);
                for (int s = -1; s <= 1; s += 2)
                    Triangle(a, b, Vector3.Lerp(a, b, 0.9f) + side * (s * reach) + Vector3.down * (reach * 0.25f), dark, dark, light, side * (s * 0.3f));
            }
        }

        static Vector3 Arc(Vector3 dir, float length, float rise, float t) =>
            dir * (length * t * 0.9f) + Vector3.up * (length * rise * 1.9f * t * (1f - 0.62f * t));

        // A folded leaf of two halves. steep: rise per metre outwards. droop: how far the tip hangs again.
        void Leaf(Vector3 foot, Vector3 dir, float length, float width, float steep, float droop, Color dark, Color light)
        {
            var side = new Vector3(dir.z, 0f, -dir.x);
            var way = (dir + Vector3.up * steep).normalized;
            var middle = foot + way * (length * 0.55f);
            var tip = foot + way * length + Vector3.down * (droop * length * 0.5f);
            for (int s = -1; s <= 1; s += 2)
            {
                var edge = middle + side * (s * width) + Vector3.up * (width * 0.45f);
                Triangle(foot, middle, edge, dark, light * 0.85f, light, side * (s * -0.3f));
                Triangle(middle, tip, edge, light * 0.85f, light, light, side * (s * -0.3f));
            }
        }

        // Splits in two until `forks` runs out; leaves sit on the last twigs.
        void Branch(Vector3 from, Vector3 way, float length, float width, int forks, Color leaf)
        {
            var to = from + way * length;
            var side = Vector3.Cross(way, Dir(Next() * 6.28f)).normalized * width;
            Triangle(from - side, from + side, to, Twig * 0.7f, Twig * 0.7f, Twig, Vector3.zero);
            if (forks == 0)
            {
                Head(to, 0.035f, 0.08f, leaf);
                return;
            }
            for (int s = 0; s < 2; s++)
                Branch(to, (way + Dir(Next() * 6.28f) * 0.65f + Vector3.up * 0.15f).normalized, length * Range(0.6f, 0.8f), width * 0.65f, forks - 1, leaf);
        }

        // A spindle of three sides: the head of a reed, a bell of heather, a leaf bud.
        void Head(Vector3 at, float radius, float height, Color c)
        {
            Vector3 top = at + Vector3.up * height * 0.6f, low = at + Vector3.down * height * 0.4f;
            float turn = Next() * 6.28f;
            for (int i = 0; i < 3; i++)
            {
                Vector3 a = Dir(turn + i * 2.094f), b = Dir(turn + (i + 1) * 2.094f);
                Triangle(at + a * radius, at + b * radius, top, c * 0.9f, c * 0.9f, c, (a + b) * 0.35f);
                Triangle(at + a * radius, at + b * radius, low, c * 0.9f, c * 0.9f, c * 0.65f, (a + b) * 0.35f);
            }
        }

        void Mushroom(Vector3 at, float tall, Color cap)
        {
            float r = tall * Range(0.45f, 0.65f), turn = Next() * 6.28f;
            var top = at + Vector3.up * (tall + r * 0.55f);
            for (int i = 0; i < 3; i++)
                Triangle(at + Dir(turn + i * 2.094f) * r * 0.32f, at + Dir(turn + (i + 1) * 2.094f) * r * 0.32f, at + Vector3.up * (tall + r * 0.2f), Stalk * 0.7f, Stalk * 0.7f, Stalk,
                    Dir(turn + i * 2.094f + 1.047f) * 0.5f);
            for (int i = 0; i < 6; i++)
            {
                Vector3 a = Dir(turn + i * 1.0472f), b = Dir(turn + (i + 1) * 1.0472f), rim = at + Vector3.up * tall;
                Triangle(rim + a * r, rim + b * r, top, cap * 0.75f, cap * 0.75f, cap * 1.1f, (a + b) * 0.4f);
            }
        }

        void Triangle(Vector3 a, Vector3 b, Vector3 c, Color ca, Color cb, Color cc, Vector3 lean)
        {
            if (_at + 3 > _end) return;
            var normal = (_up + lean).normalized;
            Set(a, ca, normal);
            Set(b, cb, normal);
            Set(c, cc, normal);
        }

        void Set(Vector3 local, Color c, Vector3 normal)
        {
            c.a = Mathf.Clamp01(local.y * 0.8f); // how far the wind moves it
            _v[_at] = _root + local;
            _n[_at] = normal;
            _c[_at] = c;
            _roots[_at++] = _root;
        }

        bool OnCamp(float x, float z)
        {
            var c = _world.Camps;
            for (int o = 0; o < c.Length; o += CampRow.Stride)
            {
                float dx = c[o + CampRow.X] - x, dz = c[o + CampRow.Z] - z, r = c[o + CampRow.R] * 0.9f;
                if (dx * dx + dz * dz < r * r) return true;
            }
            return false;
        }

        Color Vary(Color c, float much) => c * Range(1f - much, 1f + much);

        static Vector3 Dir(float a) => new Vector3(Mathf.Sin(a), 0f, Mathf.Cos(a));

        float Range(float a, float b) => a + (b - a) * Next();

        float Next()
        {
            _random ^= _random << 13;
            _random ^= _random >> 17;
            _random ^= _random << 5;
            return (_random & 0xFFFFFF) / 16777216f;
        }
    }
}
