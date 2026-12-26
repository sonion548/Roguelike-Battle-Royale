using System.Collections.Generic;
using System.Globalization;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // Draws one icon from GlyphData.
    // Format: groups separated by '|'. A group starts with F (fill), K (fill in the dark colour) or
    // S (stroke), followed by path commands on a 24 x 24 grid with absolute points: M x y, L x y,
    // Q cx cy x y, Z, and O x y r for a circle. Everything is separated by single spaces.
    public sealed class Glyph : VisualElement
    {
        struct Op { public char Code; public Vector2 A, B; }

        static readonly Dictionary<string, List<Op>> Parsed = new Dictionary<string, List<Op>>();
        string _id;
        List<Op> _ops;
        Color _color = Palette.Bone;

        public Glyph(string id = "")
        {
            pickingMode = PickingMode.Ignore;
            AddToClassList("glyph");
            generateVisualContent += Draw;
            Set(id);
        }

        public Color Color
        {
            set
            {
                if (_color == value) return;
                _color = value;
                MarkDirtyRepaint();
            }
        }

        public void Set(string id)
        {
            if (id == _id) return;
            _id = id;
            string data = GlyphData.Get(id);
            if (!Parsed.TryGetValue(data, out _ops)) Parsed[data] = _ops = Parse(data);
            MarkDirtyRepaint();
        }

        static List<Op> Parse(string data)
        {
            var ops = new List<Op>();
            foreach (var group in data.Split('|'))
            {
                var t = group.Split(' ');
                int i = 0;
                float Next() => float.Parse(t[i++], CultureInfo.InvariantCulture);
                Vector2 Point() { float x = Next(); return new Vector2(x, Next()); }
                while (i < t.Length)
                {
                    var op = new Op { Code = t[i++][0] };
                    if (op.Code == 'M' || op.Code == 'L') op.A = Point();
                    else if (op.Code == 'Q') { op.A = Point(); op.B = Point(); }
                    else if (op.Code == 'O') { op.A = Point(); op.B = new Vector2(Next(), 0f); }
                    ops.Add(op);
                }
            }
            return ops;
        }

        void Draw(MeshGenerationContext ctx)
        {
            var box = contentRect;
            float size = Mathf.Min(box.width, box.height);
            if (!(size >= 2f)) return;
            float k = size / 24f;
            var origin = box.position + new Vector2(box.width - size, box.height - size) * 0.5f;
            var p = ctx.painter2D;
            p.lineWidth = 2.1f * k;
            p.lineCap = LineCap.Round;
            p.lineJoin = LineJoin.Round;
            char mode = ' ';
            foreach (var op in _ops)
            {
                switch (op.Code)
                {
                    case 'F':
                    case 'K':
                    case 'S':
                        Finish(p, mode);
                        mode = op.Code;
                        p.fillColor = mode == 'K' ? Palette.Ink : _color;
                        p.strokeColor = _color;
                        p.BeginPath();
                        break;
                    case 'M': p.MoveTo(origin + op.A * k); break;
                    case 'L': p.LineTo(origin + op.A * k); break;
                    case 'Q': p.QuadraticCurveTo(origin + op.A * k, origin + op.B * k); break;
                    case 'Z': p.ClosePath(); break;
                    case 'O':
                        p.MoveTo(origin + (op.A + op.B) * k);
                        p.Arc(origin + op.A * k, op.B.x * k, 0f, 360f);
                        p.ClosePath();
                        break;
                }
            }
            Finish(p, mode);
        }

        static void Finish(Painter2D p, char mode)
        {
            if (mode == 'S') p.Stroke();
            else if (mode != ' ') p.Fill();
        }
    }
}
