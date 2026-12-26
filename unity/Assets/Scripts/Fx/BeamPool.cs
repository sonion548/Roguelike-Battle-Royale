using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    // Pooled line effects: tracers, beams, lightning, tethers.
    public sealed class BeamPool
    {
        const int JaggedPoints = 9;

        sealed class Item { public LineRenderer Line; public float Age, Life, Width; public Color Color; }

        readonly Material _material;
        readonly Transform _parent;
        readonly List<Item> _live = new List<Item>();
        readonly Stack<Item> _free = new Stack<Item>();

        public BeamPool(Material source, Transform parent)
        {
            _material = new Material(source);
            _material.SetFloat("_Shape", 2f);
            _parent = new GameObject("Beams").transform;
            _parent.SetParent(parent, false);
        }

        public void Show(Vector3 from, Vector3 to, Color color, float width, float life, float jag = 0f)
        {
            var i = _free.Count > 0 ? _free.Pop() : Create();
            i.Age = 0f;
            i.Life = life;
            i.Width = width;
            i.Color = color;
            i.Line.enabled = true;
            int points = jag > 0f ? JaggedPoints : 2;
            i.Line.positionCount = points;
            for (int p = 0; p < points; p++)
            {
                bool end = p == 0 || p == points - 1;
                i.Line.SetPosition(p, Vector3.Lerp(from, to, p / (points - 1f)) + (end ? Vector3.zero : Random.insideUnitSphere * jag));
            }
            Apply(i);
            _live.Add(i);
        }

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
            var c = Palette.Alpha(i.Color, i.Color.a * k);
            i.Line.startColor = c;
            i.Line.endColor = c;
        }

        public void Clear() => Tick(1000f);
    }
}
