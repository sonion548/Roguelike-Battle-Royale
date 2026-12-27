using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    // Pooled line effects: tracers, beams, lightning, tethers.
    public sealed class BeamPool
    {
        const int JaggedPoints = 9;

        sealed class Item {
            public bool Flat;
            public float Wave, Bend;
            public int Knots;
            public Vector3 From, To; public LineRenderer Line; public float Age, Life, Width; public Color Color; }

        readonly Material _material, _solid, _flat; // light, and colour that also covers a bright ground
        readonly Transform _parent;
        readonly List<Item> _live = new List<Item>();
        readonly Stack<Item> _free = new Stack<Item>();

        public BeamPool(Material source, Material blend, Transform parent)
        {
            _flat = new Material(blend); // even colour from edge to edge
            _flat.SetFloat("_Shape", 3f);
            _flat.SetFloat("_Boost", 1.1f);
            _solid = new Material(blend);
            _solid.SetFloat("_Shape", 2f);
            _solid.SetFloat("_Boost", 1.4f);
            _material = new Material(source);
            _material.SetFloat("_Shape", 2f);
            _parent = new GameObject("Beams").transform;
            _parent.SetParent(parent, false);
        }

        public void Show(Vector3 from, Vector3 to, Color color, float width, float life, float jag = 0f, float arch = 0f, bool cut = false, bool flat = false, float wave = 0f, int knots = 1, float bend = 1f)
        {
            var i = _free.Count > 0 ? _free.Pop() : Create();
            i.Age = 0f;
            i.Life = life;
            i.Width = width;
            i.Color = color;
            i.Flat = flat;
            i.Wave = wave;
            i.Knots = knots;
            i.Bend = bend;
            i.From = from;
            i.To = to;
            i.Line.enabled = true;
            int points = jag > 0f ? JaggedPoints : wave > 0f ? 25 : cut || flat ? 9 : 2;
            i.Line.positionCount = points;
            for (int p = 0; p < points; p++)
            {
                bool end = p == 0 || p == points - 1;
                i.Line.SetPosition(p, Vector3.Lerp(from, to, p / (points - 1f)) + (end ? Vector3.zero : Random.insideUnitSphere * jag + Vector3.up * (arch * Mathf.Sin(p / (points - 1f) * Mathf.PI))));
            i.Line.sharedMaterial = flat ? _flat : cut ? _solid : _material;
            i.Line.widthCurve = cut ? Pointed : flat ? Thinning : Even; // a cut is thick in the middle and pointed at both ends
            }
            Apply(i);
            _live.Add(i);
        }

        static readonly AnimationCurve Thinning = AnimationCurve.Linear(0f, 1f, 1f, 0.55f), Even = AnimationCurve.Constant(0f, 1f, 1f), Pointed = new AnimationCurve(new Keyframe(0f, 0f), new Keyframe(0.45f, 1f), new Keyframe(1f, 0f));

        Item Create()
        {
            var go = new GameObject("Beam");
            go.transform.SetParent(_parent, false);
            var line = go.AddComponent<LineRenderer>();
            line.sharedMaterial = _material;
            line.shadowCastingMode = ShadowCastingMode.Off;
            line.receiveShadows = false;
            line.textureMode = LineTextureMode.Stretch;
            line.alignment = LineAlignment.View;
            return new Item { Line = line };
        }

        public void Tick(float dt)
        {
            for (int n = _live.Count - 1; n >= 0; n--)
            {
                var i = _live[n];
                i.Age += dt;
                if (i.Age < i.Life)
                {
                    Apply(i);
                    continue;
                }
                i.Line.enabled = false;
                _live[n] = _live[_live.Count - 1];
                _live.RemoveAt(_live.Count - 1);
                _free.Push(i);
            }
        }

        static void Apply(Item i)
        {
            float k = 1f - i.Age / i.Life;
            i.Line.widthMultiplier = i.Width * (0.35f + 0.65f * k);
            if (i.Wave > 0f) // it swings like a plucked string and is tight after a third of its life; it stands still in the `knots`, where the arrowheads sit
            {
                var way = i.To - i.From;
                var side = Vector3.Cross(way, Vector3.up).normalized;
                var up = side.sqrMagnitude > 0.01f ? Vector3.Cross(side, way).normalized : Vector3.up;
                for (int p = 0; p < i.Line.positionCount; p++)
                {
                    float s = p / (i.Line.positionCount - 1f);
                    float seen = s * i.Bend / (1f - s + s * i.Bend); // the knots are spread evenly on the screen, like the heads
                    float loose = Mathf.Max(0f, 1f - i.Age / (i.Life * 0.5f));
                    float off = i.Wave * loose * Mathf.Cos(i.Age * 14f) * Mathf.Sin(seen * i.Knots * 2f * Mathf.PI);
                    i.Line.SetPosition(p, i.From + way * s + (side + up) * (off * 0.7f));
                }
            }
            if (i.Flat) k = Mathf.Min(1f, k * 3f); // solid until the last third, then gone quickly
            var c = Palette.Alpha(i.Color, i.Color.a * k);
            i.Line.startColor = c;
            i.Line.endColor = c;
        }

        public void Clear() => Tick(1000f);
    }
}
