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
    // An upgrade id ('ability:tier:option') draws its own full-colour icon from UpgradeGlyphs instead; Color does not change it.
    public sealed class Glyph : VisualElement
    {
        struct Op { public char Code; public Vector2 A, B; }

        sealed class Layer { public Color Color; public Vector2[][] Rings; }
        struct Placed { public Layer[] Layers; public Vector2 At, X, Y; }

        static readonly Dictionary<string, Layer[]> Motifs = new Dictionary<string, Layer[]>();
        static readonly Dictionary<string, Placed[]> Icons = new Dictionary<string, Placed[]>();
        static readonly Dictionary<string, List<Op>> Parsed = new Dictionary<string, List<Op>>();
        string _id;
        List<Op> _ops;
        Placed[] _icon;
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
            _icon = Icon(id);
            string data = GlyphData.Get(id);
            if (!Parsed.TryGetValue(data, out _ops)) Parsed[data] = _ops = Parse(data);
            MarkDirtyRepaint();
        }

        static float Number(string s) => float.Parse(s, CultureInfo.InvariantCulture);

        static Placed[] Icon(string id)
        {
            if (id == null || !UpgradeGlyphs.Icons.TryGetValue(id, out var text)) return null;
            if (Icons.TryGetValue(id, out var icon)) return icon;
            var parts = text.Split('|');
            icon = new Placed[parts.Length];
            for (int i = 0; i < parts.Length; i++)
            {
                var t = parts[i].Split(' ');
                float scale = Number(t[3]), turn = Number(t[4]) * Mathf.Deg2Rad;
                var x = new Vector2(Mathf.Cos(turn), Mathf.Sin(turn)) * scale;
                icon[i] = new Placed { Layers = Motif(t[0]), At = new Vector2(Number(t[1]), Number(t[2])), X = x, Y = new Vector2(-x.y, x.x) };
            }
            return Icons[id] = icon;
        }

        // Points are kept around the middle of the picture, ready to be turned and scaled.
        static Layer[] Motif(string name)
        {
            if (Motifs.TryGetValue(name, out var layers)) return layers;
            var parts = UpgradeGlyphs.Motifs[name].Split('|');
            layers = new Layer[parts.Length];
            for (int i = 0; i < parts.Length; i++)
            {
                int rgb = int.Parse(parts[i].Substring(0, 6), NumberStyles.HexNumber, CultureInfo.InvariantCulture);
                var rings = parts[i].Substring(7).Split('Z');
                var layer = layers[i] = new Layer { Color = new Color32((byte)(rgb >> 16), (byte)(rgb >> 8), (byte)rgb, 255), Rings = new Vector2[rings.Length][] };
                for (int r = 0; r < rings.Length; r++)
                {
                    var t = rings[r].Split(' ');
                    var points = layer.Rings[r] = new Vector2[t.Length / 2];
                    for (int p = 0; p < points.Length; p++) points[p] = new Vector2(Number(t[2 * p]) * 0.1f - 12f, Number(t[2 * p + 1]) * 0.1f - 12f);
                }
            }
            return Motifs[name] = layers;
        }

        static void DrawIcon(Painter2D p, Placed[] icon, Vector2 origin, float k)
        {
            foreach (var part in icon)
            {
                Vector2 at = origin + part.At * k, x = part.X * k, y = part.Y * k;
                foreach (var layer in part.Layers)
                {
                    p.fillColor = layer.Color;
                    p.BeginPath();
                    foreach (var ring in layer.Rings)
                    {
                        p.MoveTo(at + x * ring[0].x + y * ring[0].y);
                        for (int i = 1; i < ring.Length; i++) p.LineTo(at + x * ring[i].x + y * ring[i].y);
                        p.ClosePath();
                    }
                    p.Fill(FillRule.OddEven);
                }
            }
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
            if (_icon != null)
            {
                DrawIcon(p, _icon, origin, k);
                return;
            }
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
            else if (mode != ' ') p.Fill(FillRule.OddEven);
        }
    }
}
