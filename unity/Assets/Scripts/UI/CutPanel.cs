using System;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // The shape language of the whole UI: a slate card with two clipped corners and an accent edge.
    // Colours come from USS: --fill, --edge, --accent, --cut, --accent-width.
    sealed class CutShape
    {
        static readonly CustomStyleProperty<Color> FillProp = new CustomStyleProperty<Color>("--fill");
        static readonly CustomStyleProperty<Color> EdgeProp = new CustomStyleProperty<Color>("--edge");
        static readonly CustomStyleProperty<Color> AccentProp = new CustomStyleProperty<Color>("--accent");
        static readonly CustomStyleProperty<float> CutProp = new CustomStyleProperty<float>("--cut");
        static readonly CustomStyleProperty<float> AccentWidthProp = new CustomStyleProperty<float>("--accent-width");

        readonly VisualElement _owner;
        Color _fill, _edge, _accent;
        Color? _accentOverride;
        float _cut = 14f, _accentWidth;

        public CutShape(VisualElement owner)
        {
            _owner = owner;
            owner.RegisterCallback<CustomStyleResolvedEvent>(OnStyle);
            owner.generateVisualContent += Draw;
        }

        // For colours that come from data, such as a rarity.
        public Color Accent
        {
            set
            {
                _accentOverride = value;
                _owner.MarkDirtyRepaint();
            }
        }

        void OnStyle(CustomStyleResolvedEvent e)
        {
            var s = e.customStyle;
            _fill = s.TryGetValue(FillProp, out var f) ? f : Color.clear;
            _edge = s.TryGetValue(EdgeProp, out var d) ? d : Color.clear;
            _accent = s.TryGetValue(AccentProp, out var a) ? a : Color.clear;
            _cut = s.TryGetValue(CutProp, out var c) ? c : 14f;
            _accentWidth = s.TryGetValue(AccentWidthProp, out var w) ? w : 0f;
            _owner.MarkDirtyRepaint();
        }

        void Draw(MeshGenerationContext ctx)
        {
            float width = _owner.layout.width, height = _owner.layout.height;
            if (!(width >= 2f) || !(height >= 2f)) return; // also false for NaN
            float c = Mathf.Min(_cut, height * 0.5f);
            var accent = _accentOverride ?? _accent;
            bool hasAccent = _accentWidth > 0f && accent.a > 0f;
            CutMesh.Draw(ctx, width, height, c, _fill, _edge, hasAccent ? accent : Color.clear, _accentWidth);
        }
    }

    // The clipped rectangle as a plain mesh. Painter2D would do, but its tessellator leaves stray pixels
    // along long edges, and there are dozens of these on screen.
    static class CutMesh
    {
        const float EdgeWidth = 2f, Feather = 0.8f;
        static readonly Vector2[] Ring = new Vector2[6];

        // Clockwise from the top left. `inset` moves every side inwards.
        public static void Outline(Vector2[] ring, float width, float height, float cut, float inset)
        {
            float x1 = width - inset, y1 = height - inset, k = Mathf.Max(0f, cut - inset * 0.414f);
            ring[0] = new Vector2(inset, inset);
            ring[1] = new Vector2(x1 - k, inset);
            ring[2] = new Vector2(x1, inset + k);
            ring[3] = new Vector2(x1, y1);
            ring[4] = new Vector2(inset + k, y1);
            ring[5] = new Vector2(inset, y1 - k);
        }

        public static void Draw(MeshGenerationContext ctx, float width, float height, float cut, Color fill, Color edge, Color accent, float accentWidth)
        {
            if (fill.a > 0f)
            {
                var mesh = ctx.Allocate(12, 12 + 36);
                Outline(Ring, width, height, cut, Feather);
                Add(mesh, fill);
                Outline(Ring, width, height, cut, 0f);
                Add(mesh, Palette.Alpha(fill, 0f));
                for (ushort i = 1; i < 5; i++) Triangle(mesh, 0, i, (ushort)(i + 1));
                Band(mesh, 6, 0);
            }
            if (edge.a > 0f)
            {
                var mesh = ctx.Allocate(24, 108);
                var clear = Palette.Alpha(edge, 0f);
                Outline(Ring, width, height, cut, 0f);
                Add(mesh, clear);
                Outline(Ring, width, height, cut, Feather);
                Add(mesh, edge);
                Outline(Ring, width, height, cut, EdgeWidth);
                Add(mesh, edge);
                Outline(Ring, width, height, cut, EdgeWidth + Feather);
                Add(mesh, clear);
                Band(mesh, 0, 6);
                Band(mesh, 6, 12);
                Band(mesh, 12, 18);
            }
            if (accent.a <= 0f) return;
            var bar = ctx.Allocate(4, 6);
            Vertex(bar, new Vector2(0f, 0f), accent);
            Vertex(bar, new Vector2(accentWidth, 0f), accent);
            Vertex(bar, new Vector2(accentWidth, height - Mathf.Max(0f, cut - accentWidth)), accent);
            Vertex(bar, new Vector2(0f, height - cut), accent);
            Triangle(bar, 0, 1, 2);
            Triangle(bar, 0, 2, 3);
        }

        public static void Vertex(MeshWriteData mesh, Vector2 at, Color color)
        {
            mesh.SetNextVertex(new Vertex { position = new Vector3(at.x, at.y, UnityEngine.UIElements.Vertex.nearZ), tint = color });
        }

        public static void Triangle(MeshWriteData mesh, int a, int b, int c)
        {
            mesh.SetNextIndex((ushort)a);
            mesh.SetNextIndex((ushort)b);
            mesh.SetNextIndex((ushort)c);
        }

        static void Add(MeshWriteData mesh, Color color)
        {
            foreach (var v in Ring) Vertex(mesh, v, color);
        }

        // The strip between two outlines, given by their first vertices; `outer` encloses `inner`.
        static void Band(MeshWriteData mesh, int outer, int inner)
        {
            for (int i = 0; i < 6; i++)
            {
                int j = (i + 1) % 6;
                Triangle(mesh, outer + i, outer + j, inner + j);
                Triangle(mesh, outer + i, inner + j, inner + i);
            }
        }
    }

    public class CutPanel : VisualElement
    {
        readonly CutShape _shape;
        public CutPanel() { _shape = new CutShape(this); }
        public Color Accent { set => _shape.Accent = value; }
    }

    // The text is a child label, because the shape would otherwise be painted over it.
    public class CutButton : Button
    {
        readonly CutShape _shape;
        readonly Action _press;
        Label _caption;
        public void Press() => _press(); // the controller
        /// Made when somebody first needs it, so a button that started without a text can still get one.
        public Label Caption => _caption ??= Ui.Text(this, "", "button-text");

        public CutButton(string text, Action onClick)
        {
            RemoveFromClassList(ussClassName);
            AddToClassList("button");
            _shape = new CutShape(this);
            if (!string.IsNullOrEmpty(text)) Caption.text = text;
            _press = () =>
            {
                Ui.Audio?.Play(Sfx.UiClick, 0.6f);
                onClick?.Invoke();
            };
            clicked += _press;
            RegisterCallback<PointerEnterEvent>(_ => { if (enabledInHierarchy) Ui.Audio?.Play(Sfx.UiMove, 0.35f); });
        }

        public Color Accent { set => _shape.Accent = value; }
    }

    // Clock-wipe over an ability tile while it recharges.
    public sealed class Radial : VisualElement
    {
        const float Cut = 16f;
        static readonly Vector2[] Corners = new Vector2[6], Rim = new Vector2[8];
        readonly Color _shade = Palette.Alpha(Palette.Ink, 0.82f);
        float _value;

        public Radial()
        {
            pickingMode = PickingMode.Ignore;
            AddToClassList("radial");
            generateVisualContent += Draw;
        }

        // 1 = just used, 0 = ready.
        public void Set(float v)
        {
            v = Mathf.Clamp01(v);
            if (v == _value || (Mathf.Abs(v - _value) < 0.004f && v > 0f)) return;
            _value = v;
            MarkDirtyRepaint();
        }

        // A fan from the centre to the tile's outline, over the last `_value` of a clockwise turn.
        void Draw(MeshGenerationContext ctx)
        {
            if (_value <= 0f) return;
            float width = layout.width, height = layout.height;
            var centre = new Vector2(width * 0.5f, height * 0.5f);
            CutMesh.Outline(Corners, width, height, Cut, 0f);
            float from = 1f - _value;
            int count = 0;
            Rim[count++] = OnOutline(centre, from);
            // Corners in the order a clock hand meets them, starting at twelve.
            for (int i = 0; i < 6; i++)
            {
                var corner = Corners[(i + 1) % 6];
                if (Turn(corner - centre) > from) Rim[count++] = corner;
            }
            Rim[count++] = new Vector2(centre.x, 0f);
            var mesh = ctx.Allocate(count + 1, (count - 1) * 3);
            CutMesh.Vertex(mesh, centre, _shade);
            for (int i = 0; i < count; i++) CutMesh.Vertex(mesh, Rim[i], _shade);
            for (int i = 1; i < count; i++) CutMesh.Triangle(mesh, 0, i, i + 1);
        }

        // 0..1 clockwise from twelve o'clock.
        static float Turn(Vector2 d) => Mathf.Repeat(Mathf.Atan2(d.x, -d.y) / (2f * Mathf.PI), 1f);

        static Vector2 OnOutline(Vector2 centre, float turn)
        {
            float a = turn * 2f * Mathf.PI;
            var dir = new Vector2(Mathf.Sin(a), -Mathf.Cos(a));
            float best = float.MaxValue;
            for (int i = 0; i < 6; i++)
            {
                Vector2 p = Corners[i] - centre, side = Corners[(i + 1) % 6] - Corners[i];
                float cross = dir.x * side.y - dir.y * side.x;
                if (Mathf.Abs(cross) < 1e-5f) continue;
                float t = (p.x * side.y - p.y * side.x) / cross;
                float u = (p.x * dir.y - p.y * dir.x) / cross;
                if (t > 0f && u >= -0.001f && u <= 1.001f) best = Mathf.Min(best, t);
            }
            return centre + dir * best;
        }
    }
}
