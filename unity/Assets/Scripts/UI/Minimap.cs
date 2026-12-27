using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // North-up map around the player, drawn from the same heights and biomes as the terrain.
    public sealed class Minimap : VisualElement
    {
        const int Pixels = 512;
        const float Refresh = 0.05f;

        readonly MatchRunner _run;
        readonly VisualElement _image, _marks;
        readonly float _span; // metres across the visible window
        float _wait;

        public Minimap(MatchRunner run)
        {
            _run = run;
            pickingMode = PickingMode.Ignore;
            _span = run.Context.Mode.br ? 300f : run.Context.Mode.cup ? 150f : run.Context.World.Size;
            _image = Ui.Box(this, "minimap-image");
            _image.style.backgroundImage = new StyleBackground(Paint(run.Context.World));
            _image.usageHints = UsageHints.DynamicTransform;
            _marks = Ui.Box(this, "minimap-marks");
            _marks.generateVisualContent += Draw;
            RegisterCallback<DetachFromPanelEvent>(_ => Object.Destroy(_image.style.backgroundImage.value.texture));
        }

        static Texture2D Paint(WorldData w)
        {
            var pixels = new Color32[Pixels * Pixels];
            float step = w.Size / Pixels;
            for (int j = 0, o = 0; j < Pixels; j++)
            for (int i = 0; i < Pixels; i++, o++)
            {
                float x = -w.Half + (i + 0.5f) * step, z = -w.Half + (j + 0.5f) * step;
                float h = w.HeightAt(x, z);
                if (h < w.WaterLevel)
                {
                    pixels[o] = Color.Lerp(Palette.WaterShallow, Palette.WaterDeep, Mathf.Clamp01((w.WaterLevel - h) / 7f));
                    continue;
                }
                int gx = Mathf.Clamp(Mathf.RoundToInt((x + w.Half) / w.Cell), 0, w.N - 1), gz = Mathf.Clamp(Mathf.RoundToInt((z + w.Half) / w.Cell), 0, w.N - 1);
                var c = Palette.Biomes[Mathf.Min(w.Biomes[gz * w.N + gx], Palette.Biomes.Length - 1)];
                // Light from the north-west, as on a printed map.
                float slope = (w.HeightAt(x + 3f, z - 3f) - h) * 0.09f;
                float shade = Mathf.Clamp(0.88f - slope, 0.55f, 1.2f);
                pixels[o] = new Color(c.r * shade, c.g * shade, c.b * shade);
            }
            var t = new Texture2D(Pixels, Pixels, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp, name = "Minimap" };
            t.SetPixels32(pixels);
            t.Apply(false, true);
            return t;
        }

        public void Tick(float dt)
        {
            _wait -= dt;
            if (_wait > 0f || !(layout.width > 1f)) return;
            _wait = Refresh;
            float scale = layout.width / _span, size = _run.Context.World.Size * scale;
            var p = _run.ViewPosition;
            _image.style.width = _image.style.height = size;
            _image.MoveTo(new Vector2(layout.width * 0.5f - size * 0.5f - p.x * scale, layout.height * 0.5f - size * 0.5f + p.z * scale));
            _marks.MarkDirtyRepaint();
        }

        Vector2 At(float x, float z)
        {
            float scale = layout.width / _span;
            var p = _run.ViewPosition;
            return new Vector2(layout.width * 0.5f + (x - p.x) * scale, layout.height * 0.5f - (z - p.z) * scale);
        }

        void Draw(MeshGenerationContext ctx)
        {
            var p = ctx.painter2D;
            float scale = layout.width / _span;
            var s = _run.Storm;
            if (s.Active)
            {
                Ring(p, At(s.Circle.x, s.Circle.y), s.Circle.z * scale, Palette.StormGlow, 4f);
                Ring(p, At(s.NextCircle.x, s.NextCircle.y), s.NextCircle.z * scale, Palette.Bone, 2f);
            }
            foreach (var c in _run.Camps.All)
            {
                var at = At(c.Position.x, c.Position.z);
                if (Inside(at)) Dot(p, at, 4f + c.Tier, CampMarkers.ColorOf(c.Tier));
            }
            foreach (var c in _run.Chests.All)
            {
                if (c.Open) continue;
                var at = At(c.Position.x, c.Position.z);
                if (!Inside(at)) continue;
                p.fillColor = Palette.Gold;
                p.BeginPath();
                p.MoveTo(at + new Vector2(-3.5f, -2.5f));
                p.LineTo(at + new Vector2(3.5f, -2.5f));
                p.LineTo(at + new Vector2(3.5f, 2.5f));
                p.LineTo(at + new Vector2(-3.5f, 2.5f));
                p.ClosePath();
                p.Fill();
            }
            foreach (var e in _run.Context.Entities.All)
            {
                if (e.Kind != Kind.Player || e.Dead || e.Team != _run.Context.Team || e.Id == _run.Context.ViewId) continue;
                var at = At(e.Position.x, e.Position.z);
                at.x = Mathf.Clamp(at.x, 8f, layout.width - 8f);
                at.y = Mathf.Clamp(at.y, 8f, layout.height - 8f);
                Dot(p, at, 6f, Palette.Tide);
            }
            Arrow(p, new Vector2(layout.width * 0.5f, layout.height * 0.5f), _run.Camera.Yaw * Mathf.Deg2Rad);
        }

        bool Inside(Vector2 v) => v.x > 4f && v.y > 4f && v.x < layout.width - 4f && v.y < layout.height - 4f;

        static void Ring(Painter2D p, Vector2 c, float r, Color color, float width)
        {
            if (r < 1f) return;
            p.strokeColor = color;
            p.lineWidth = width;
            p.BeginPath();
            p.Arc(c, r, 0f, 360f);
            p.ClosePath();
            p.Stroke();
        }

        static void Dot(Painter2D p, Vector2 c, float r, Color color)
        {
            p.fillColor = Palette.Ink;
            p.BeginPath();
            p.Arc(c, r + 1.5f, 0f, 360f);
            p.Fill();
            p.fillColor = color;
            p.BeginPath();
            p.Arc(c, r, 0f, 360f);
            p.Fill();
        }

        static void Arrow(Painter2D p, Vector2 c, float yaw)
        {
            var f = new Vector2(Mathf.Sin(yaw), -Mathf.Cos(yaw));
            var r = new Vector2(-f.y, f.x);
            p.fillColor = Palette.Bone;
            p.strokeColor = Palette.Ink;
            p.lineWidth = 2f;
            p.BeginPath();
            p.MoveTo(c + f * 11f);
            p.LineTo(c - f * 8f + r * 7f);
            p.LineTo(c - f * 4f);
            p.LineTo(c - f * 8f - r * 7f);
            p.ClosePath();
            p.Fill();
            p.Stroke();
        }
    }
}
