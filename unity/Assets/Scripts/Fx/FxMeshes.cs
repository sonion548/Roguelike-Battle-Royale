using System.Collections.Generic;
using UnityEngine;

namespace Game
{
    // Small procedural meshes for effects. UVs match Shaders/Fx.shader and Shaders/Zone.shader.
    public static class FxMeshes
    {
        // Unit quad on the ground, for rings.
        public static Mesh GroundQuad()
        {
            var m = New("Ground quad");
            m.SetVertices(new[] { new Vector3(-1, 0, -1), new Vector3(-1, 0, 1), new Vector3(1, 0, 1), new Vector3(1, 0, -1) });
            m.SetNormals(new[] { Vector3.up, Vector3.up, Vector3.up, Vector3.up });
            m.SetUVs(0, new[] { new Vector2(0, 0), new Vector2(0, 1), new Vector2(1, 1), new Vector2(1, 0) });
            m.SetColors(White(4));
            m.SetTriangles(new[] { 0, 1, 2, 0, 2, 3 }, 0);
            return m;
        }

        // Flat arc opening towards +Z with outer radius 1: the sweep of a melee swing.
        public static Mesh Slash(float degrees)
        {
            const int n = 24;
            var v = new Vector3[(n + 1) * 2];
            var uv = new Vector2[v.Length];
            var c = new Color[v.Length];
            var t = new int[n * 6];
            for (int i = 0; i <= n; i++)
            {
                float k = i / (float)n, a = (k - 0.5f) * degrees * Mathf.Deg2Rad;
                var dir = new Vector3(Mathf.Sin(a), 0f, Mathf.Cos(a));
                float width = 0.42f * Mathf.Pow(Mathf.Max(0f, Mathf.Sin(Mathf.Pow(k, 1.35f) * Mathf.PI)), 0.8f); // crescent, widest behind the point
                v[i * 2] = dir * (1f - width);
                v[i * 2 + 1] = dir;
                uv[i * 2] = new Vector2(k, 0f);
                uv[i * 2 + 1] = new Vector2(k, 1f);
                c[i * 2] = new Color(1f, 1f, 1f, k); // brightest at the edge, where the blade is now
                c[i * 2 + 1] = new Color(1f, 1f, 1f, k);
            }
            for (int i = 0, o = 0; i < n; i++)
            {
                int a = i * 2;
                t[o++] = a; t[o++] = a + 1; t[o++] = a + 2;
                t[o++] = a + 2; t[o++] = a + 1; t[o++] = a + 3;
            }
            var m = New("Slash");
            m.SetVertices(v);
            m.SetUVs(0, uv);
            m.SetColors(c);
            m.SetTriangles(t, 0);
            m.RecalculateNormals();
            return m;
        }

        // Low sphere with radius 1.
        public static Mesh Ball(int rings = 6, int segments = 9)
        {
            var v = new Vector3[(rings + 1) * (segments + 1)];
            var t = new int[rings * segments * 6];
            for (int r = 0, o = 0; r <= rings; r++)
            for (int s = 0; s <= segments; s++, o++)
            {
                float a = Mathf.PI * r / rings, b = 2f * Mathf.PI * s / segments;
                v[o] = new Vector3(Mathf.Sin(a) * Mathf.Sin(b), Mathf.Cos(a), Mathf.Sin(a) * Mathf.Cos(b));
            }
            for (int r = 0, o = 0; r < rings; r++)
            for (int s = 0; s < segments; s++)
            {
                int a = r * (segments + 1) + s, b = a + segments + 1;
                t[o++] = a; t[o++] = a + 1; t[o++] = b;
                t[o++] = b; t[o++] = a + 1; t[o++] = b + 1;
            }
            return Solid("Ball", v, t);
        }

        // Pointed shaft along Z, length 1, radius `r`: arrows, nails, shards.
        public static Mesh Dart(float r, float headAt)
        {
            var v = new[]
            {
                new Vector3(0, 0, 0.5f),
                new Vector3(r, 0, headAt), new Vector3(0, r, headAt), new Vector3(-r, 0, headAt), new Vector3(0, -r, headAt),
                new Vector3(0, 0, -0.5f),
            };
            var t = new int[24];
            for (int i = 0, o = 0; i < 4; i++)
            {
                int a = 1 + i, b = 1 + (i + 1) % 4;
                t[o++] = 0; t[o++] = a; t[o++] = b;
                t[o++] = 5; t[o++] = b; t[o++] = a;
            }
            return Solid("Dart", v, t);
        }

        // A curved wall on the ground at radius 1 towards +Z, highest in the middle: the front of a gust.
        public static Mesh Gust(float degrees, float height)
        {
            const int n = 44;
            var v = new Vector3[(n + 1) * 2];
            var uv = new Vector2[v.Length];
            var c = new Color[v.Length];
            var t = new int[n * 6];
            for (int i = 0; i <= n; i++)
            {
                float k = i / (float)n, a = (k - 0.5f) * degrees * Mathf.Deg2Rad, high = Mathf.Pow(Mathf.Max(0f, Mathf.Sin(k * Mathf.PI)), 0.7f) * (1f + 0.05f * Mathf.Sin(i * 2.4f) + 0.03f * Mathf.Sin(i * 5.3f)); // (a wavy crest)
                var dir = new Vector3(Mathf.Sin(a), 0f, Mathf.Cos(a));
                v[i * 2] = dir * 0.97f;
                v[i * 2 + 1] = dir * (1f - 0.10f * high) + Vector3.up * (height * high); // it leans back
                uv[i * 2] = new Vector2(0.25f + 0.75f * k, 0f);
                uv[i * 2 + 1] = new Vector2(0.25f + 0.75f * k, 1f);
                c[i * 2] = c[i * 2 + 1] = new Color(1f, 1f, 1f, Mathf.Clamp01(high * 1.5f));
            }
            for (int i = 0, o = 0; i < n; i++)
            {
                int a = i * 2;
                t[o++] = a; t[o++] = a + 1; t[o++] = a + 2;
                t[o++] = a + 2; t[o++] = a + 1; t[o++] = a + 3;
            }
            var m = New("Gust");
            m.SetVertices(v);
            m.SetUVs(0, uv);
            m.SetColors(c);
            m.SetTriangles(t, 0);
            m.RecalculateNormals();
            return m;
        }

        // An uneven lump of rock, about 1 across, with flat sides.
        public static Mesh Rock()
        {
            const int Sides = 6;
            var ring = new float[] { 0f, 0.42f, 0.55f, 0.36f, 0f };
            var high = new float[] { 0f, 0.12f, 0.48f, 0.82f, 0.95f };
            Vector3 At(int r, int s)
            {
                s %= Sides;
                float a = (s + 0.5f * (r % 2)) * 6.2832f / Sides, k = ring[r] * (0.72f + 0.5f * Mathf.Abs(Mathf.Sin(r * 12.9f + s * 7.7f)));
                return new Vector3(Mathf.Sin(a) * k, high[r] + 0.08f * Mathf.Sin(s * 5.1f + r), Mathf.Cos(a) * k);
            }
            var v = new System.Collections.Generic.List<Vector3>();
            for (int r = 0; r < ring.Length - 1; r++)
            for (int s = 0; s < Sides; s++)
            {
                Vector3 a = At(r, s), b = At(r, s + 1), c = At(r + 1, s), d = At(r + 1, s + 1);
                if (r > 0) v.AddRange(new[] { a, b, c });
                if (r < ring.Length - 2) v.AddRange(new[] { b, d, c });
            }
            var t = new int[v.Count];
            for (int i = 0; i < t.Length; i++) t[i] = i;
            return Solid("Rock", v.ToArray(), t);
        }

        // A fan flat on the ground, 1 long: bright at its front edge, torn towards the hand.
        public static Mesh Fan(float degrees)
        {
            const int n = 14, rows = 5;
            var v = new Vector3[(n + 1) * (rows + 1)];
            var uv = new Vector2[v.Length];
            var t = new List<int>();
            for (int i = 0; i <= n; i++)
            for (int k = 0; k <= rows; k++)
            {
                float a = (i / (float)n - 0.5f) * degrees * Mathf.Deg2Rad, r = 0.08f + 0.92f * k / rows;
                int at = i * (rows + 1) + k;
                v[at] = new Vector3(Mathf.Sin(a) * r, 0.06f, Mathf.Cos(a) * r);
                uv[at] = new Vector2(i / (float)n, k / (float)rows);
                if (i < n && k < rows) t.AddRange(new[] { at, at + 1, at + rows + 1, at + 1, at + rows + 2, at + rows + 1 });
            }
            var m = New("Fan");
            m.SetVertices(v);
            m.SetUVs(0, uv);
            m.SetColors(White(v.Length));
            m.SetTriangles(t, 0);
            m.RecalculateNormals();
            return m;
        }

        // Two thick arrowheads, one above the other.
        public static Mesh Double()
        {
            var v = new List<Vector3>();
            var t = new List<int>();
            for (int k = 0; k < 2; k++)
            {
                float y = k * 0.44f - 0.3f;
                int o = v.Count;
                v.AddRange(new[] { new Vector3(-0.5f, y - 0.16f, 0), new Vector3(-0.5f, y + 0.14f, 0), new Vector3(0, y + 0.5f, 0), new Vector3(0.5f, y + 0.14f, 0), new Vector3(0.5f, y - 0.16f, 0), new Vector3(0, y + 0.18f, 0) });
                foreach (int i in new[] { 0, 1, 2, 0, 2, 5, 5, 2, 3, 5, 3, 4 }) t.Add(o + i);
            }
            return Solid("Double", v.ToArray(), t.ToArray());
        }

        // A plus sign, 1 wide.
        public static Mesh Cross()
        {
            const float w = 0.17f, h = 0.5f;
            var v = new[]
            {
                new Vector3(-w, -h, 0), new Vector3(-w, h, 0), new Vector3(w, h, 0), new Vector3(w, -h, 0),
                new Vector3(-h, -w, 0), new Vector3(-h, w, 0), new Vector3(-w, w, 0), new Vector3(-w, -w, 0),
                new Vector3(w, -w, 0), new Vector3(w, w, 0), new Vector3(h, w, 0), new Vector3(h, -w, 0),
            };
            return Solid("Cross", v, new[] { 0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11 });
        }

        // A small heater shield, 1 high.
        public static Mesh Shield()
        {
            var v = new[]
            {
                new Vector3(0, 0.02f, 0), new Vector3(0, 0.5f, 0), new Vector3(0.42f, 0.38f, 0), new Vector3(0.4f, -0.02f, 0), new Vector3(0.24f, -0.32f, 0),
                new Vector3(0, -0.52f, 0), new Vector3(-0.24f, -0.32f, 0), new Vector3(-0.4f, -0.02f, 0), new Vector3(-0.42f, 0.38f, 0),
            };
            var t = new List<int>();
            for (int i = 1; i <= 8; i++) t.AddRange(new[] { 0, i, i % 8 + 1 });
            return Solid("Shield", v, t.ToArray());
        }

        // An arrowhead: a thick V that points up, 1 wide, one-sided flat.
        public static Mesh Chevron()
        {
            var v = new[] { new Vector3(-0.5f, -0.35f, 0), new Vector3(0, 0.45f, 0), new Vector3(0.5f, -0.35f, 0), new Vector3(0.28f, -0.42f, 0), new Vector3(0, 0.03f, 0), new Vector3(-0.28f, -0.42f, 0) };
            return Solid("Chevron", v, new[] { 0, 1, 4, 0, 4, 5, 1, 2, 3, 1, 3, 4 });
        }

        // The outline of such a fan, `wide` thick: both sides and the front, slightly uneven.
        public static Mesh FanRim(float degrees, float wide)
        {
            var inner = new List<Vector3>();
            var outer = new List<Vector3>();
            float half = degrees * 0.5f * Mathf.Deg2Rad;
            void Point(float a, float r, Vector3 into)
            {
                var p = new Vector3(Mathf.Sin(a) * r, 0.05f, Mathf.Cos(a) * r);
                outer.Add(p - into.normalized * wide * (outer.Count % 2 == 0 ? 0.45f : -0.25f)); // licking out and in: no ruler was used
                inner.Add(p + into.normalized * wide * (outer.Count % 3 == 0 ? 0.55f : outer.Count % 3 == 1 ? 1.7f : 1f));
            }
            for (int k = 0; k <= 8; k++) Point(-half, 0.12f + 0.11f * k * 0.98f, new Vector3(Mathf.Cos(half), 0f, Mathf.Sin(half)));
            for (int i = 0; i <= 12; i++) { float a = (-half + 2f * half * i / 12f) * 0.97f; Point(a, i == 0 || i == 12 ? 0.94f : 1f, new Vector3(-Mathf.Sin(a), 0f, -Mathf.Cos(a))); }
            for (int k = 8; k >= 0; k--) Point(half, 0.12f + 0.11f * k * 0.98f, new Vector3(-Mathf.Cos(half), 0f, Mathf.Sin(half)));
            var v = new List<Vector3>(outer);
            v.AddRange(inner);
            var t = new List<int>();
            for (int i = 0; i < outer.Count - 1; i++) t.AddRange(new[] { i, i + 1, outer.Count + i, i + 1, outer.Count + i + 1, outer.Count + i });
            return Solid("Fan rim", v.ToArray(), t.ToArray());
        }

        // An upright plate, 1 wide and 1 high, with its foot (or its middle) at the origin; it is turned towards the eye.
        public static Mesh Plate(float foot)
        {
            var m = New("Plate");
            m.SetVertices(new[] { new Vector3(-0.5f, foot, 0), new Vector3(-0.5f, foot + 1f, 0), new Vector3(0.5f, foot + 1f, 0), new Vector3(0.5f, foot, 0) });
            m.SetUVs(0, new[] { new Vector2(0, 0), new Vector2(0, 1), new Vector2(1, 1), new Vector2(1, 0) });
            m.SetNormals(new[] { Vector3.back, Vector3.back, Vector3.back, Vector3.back });
            m.SetColors(White(4));
            m.SetTriangles(new[] { 0, 1, 2, 0, 2, 3 }, 0);
            return m;
        }

        // A pointed crystal that stands on its foot, 1 high, every side with its own light.
        public static Mesh Crystal()
        {
            const int Sides = 5;
            var v = new System.Collections.Generic.List<Vector3>();
            Vector3 At(int i, float r, float y) => new Vector3(Mathf.Sin(i * 6.2832f / Sides) * r, y, Mathf.Cos(i * 6.2832f / Sides) * r);
            for (int i = 0; i < Sides; i++)
            {
                Vector3 a = At(i, 0.13f, 0f), b = At(i + 1, 0.13f, 0f), c = At(i, 0.17f, 0.55f), d = At(i + 1, 0.17f, 0.55f);
                v.AddRange(new[] { a, b, c, b, d, c, c, d, Vector3.up });
            }
            var t = new int[v.Count];
            for (int i = 0; i < t.Length; i++) t[i] = i;
            return Solid("Crystal", v.ToArray(), t);
        }

        // War hammer along Z with its head in front, 1 long.
        public static Mesh Hammer()
        {
            var v = new List<Vector3>();
            var t = new List<int>();
            Box(v, t, new Vector3(0f, 0f, -0.14f), new Vector3(0.035f, 0.035f, 0.36f));
            Box(v, t, new Vector3(0f, 0f, 0.33f), new Vector3(0.12f, 0.26f, 0.15f));
            Box(v, t, new Vector3(0f, 0.29f, 0.33f), new Vector3(0.15f, 0.05f, 0.18f));
            Box(v, t, new Vector3(0f, -0.29f, 0.33f), new Vector3(0.15f, 0.05f, 0.18f));
            return Solid("Hammer", v.ToArray(), t.ToArray());
        }

        static void Box(List<Vector3> v, List<int> t, Vector3 centre, Vector3 half)
        {
            for (int axis = 0; axis < 3; axis++)
            for (int side = -1; side <= 1; side += 2)
            {
                Vector3 n = Vector3.zero, a = Vector3.zero, b = Vector3.zero;
                n[axis] = side;
                a[(axis + 1) % 3] = 1f;
                b[(axis + 2) % 3] = side;
                int o = v.Count;
                foreach (var corner in new[] { -a - b, a - b, a + b, b - a }) v.Add(centre + Vector3.Scale(n + corner, half));
                t.AddRange(new[] { o, o + 1, o + 2, o, o + 2, o + 3 });
            }
        }

        static Mesh Solid(string name, Vector3[] v, int[] t)
        {
            var uv = new Vector2[v.Length];
            for (int i = 0; i < uv.Length; i++) uv[i] = new Vector2(0.5f, 0.5f);
            var m = New(name);
            m.SetVertices(v);
            m.SetUVs(0, uv);
            m.SetColors(White(v.Length));
            m.SetTriangles(t, 0);
            m.RecalculateNormals();
            return m;
        }

        static Mesh New(string name) => new Mesh { name = name, hideFlags = HideFlags.DontSave };

        static Color[] White(int n)
        {
            var c = new Color[n];
            for (int i = 0; i < n; i++) c[i] = Color.white;
            return c;
        }
    }
}
