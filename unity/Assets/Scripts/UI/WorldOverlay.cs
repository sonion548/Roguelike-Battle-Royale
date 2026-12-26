using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // UI that sticks to things in the world: damage numbers and health plates.
    public sealed class WorldOverlay
    {
        const int MaxNumbers = 40, MaxPlates = 24;
        const float PlateRange = 45f, MergeTime = 0.12f;

        sealed class Floating
        {
            public Label Label;
            public Vector3 World;
            public Vector2 Drift;
            public float Age = 99f, Life = 1f;
            public int Value;
            public NumberKind Kind;
        }

        sealed class Plate
        {
            public VisualElement Root;
            public Label Name;
            public Bar Hp, Barrier;
            public Glyph Guard;
            public int EntityId = -1;
            public bool Used;
        }

        static readonly string[] Classes = { "dealt", "crit", "dot", "taken", "heal", "coin" };

        readonly MatchRunner _run;
        readonly Camera _camera;
        readonly VisualElement _root;
        readonly Floating[] _numbers = new Floating[MaxNumbers];
        readonly List<Plate> _plates = new List<Plate>();
        readonly WorldTags _tags;
        int _next;

        public WorldOverlay(VisualElement parent, MatchRunner run, Services services)
        {
            _run = run;
            _camera = services.Camera;
            _root = Ui.Box(parent, "layer");
            _tags = new WorldTags(_root, run);
            for (int i = 0; i < MaxPlates; i++) _plates.Add(NewPlate());
            for (int i = 0; i < MaxNumbers; i++)
            {
                var n = _numbers[i] = new Floating { Label = Ui.Text(_root, "", "number") };
                n.Label.usageHints = UsageHints.DynamicTransform;
                n.Label.Show(false);
            }
        }

        Plate NewPlate()
        {
            var p = new Plate { Root = Ui.Box(_root, "plate") };
            p.Root.usageHints = UsageHints.DynamicTransform;
            var head = Ui.Box(p.Root, "row plate-head");
            p.Guard = Ui.Icon(head, "boost_resolve", "plate-guard");
            p.Guard.Color = Palette.Steel;
            p.Name = Ui.Text(head, "", "plate-name");
            var stack = Ui.Box(p.Root, "plate-stack");
            p.Hp = Ui.Bar(stack, "plate-hp");
            p.Barrier = Ui.Bar(stack, "plate-barrier");
            p.Root.Show(false);
            return p;
        }

        public void Number(Vector3 at, int value, NumberKind kind)
        {
            if (value <= 0) return;
            // Pellets and multi-hits that land together become one bigger number.
            foreach (var old in _numbers)
            {
                if (old.Kind != kind || old.Age > MergeTime || (old.World - at).sqrMagnitude > 1f) continue;
                old.Value += value;
                old.Label.text = TextFor(old.Value, kind);
                return;
            }
            var n = _numbers[_next++ % MaxNumbers];
            foreach (var c in Classes) n.Label.RemoveFromClassList(c);
            n.Label.AddToClassList(Classes[(int)kind]);
            n.Label.text = TextFor(value, kind);
            n.Label.Show(true);
            n.Value = value;
            n.Kind = kind;
            n.World = at;
            n.Age = 0f;
            n.Life = kind == NumberKind.Crit ? 1f : 0.75f;
            n.Drift = new Vector2(Random.Range(-46f, 46f), Random.Range(-95f, -70f));
        }

        static string TextFor(int value, NumberKind kind)
        {
            return kind == NumberKind.Heal || kind == NumberKind.Gold ? "+" + IntText.Get(value) : IntText.Get(value);
        }

        // Position on the panel; false when behind the camera.
        bool Project(Vector3 world, out Vector2 panel)
        {
            return Project(_camera, _root.layout.size, world, out panel);
        }

        public static bool Project(Camera camera, Vector2 size, Vector3 world, out Vector2 panel)
        {
            var v = camera.WorldToViewportPoint(world);
            panel = new Vector2(v.x * size.x, (1f - v.y) * size.y);
            return v.z > 0.3f && v.x > -0.05f && v.x < 1.05f && v.y > -0.05f && v.y < 1.05f;
        }

        public void Tick(float dt)
        {
            if (!(_root.layout.width > 1f)) return;
            foreach (var n in _numbers) TickNumber(n, dt);
            TickPlates();
            _tags.Tick(_camera, _root.layout.size);
        }

        void TickNumber(Floating n, float dt)
        {
            if (n.Age > n.Life) return;
            n.Age += dt;
            if (n.Age > n.Life || !Project(n.World, out var at))
            {
                n.Label.Show(false);
                n.Age = 99f;
                return;
            }
            float t = n.Age / n.Life;
            // Pops in large, settles, then rises and fades.
            float scale = n.Kind == NumberKind.Crit ? Mathf.Lerp(1.9f, 1f, Ease.OutCubic(t * 4f)) : Mathf.Lerp(1.35f, 1f, Ease.OutCubic(t * 5f));
            n.Label.MoveTo(at + n.Drift * Ease.OutCubic(t));
            n.Label.style.scale = new Scale(new Vector3(scale, scale, 1f));
            n.Label.style.opacity = t < 0.6f ? 1f : 1f - (t - 0.6f) / 0.4f;
        }

        void TickPlates()
        {
            foreach (var p in _plates) p.Used = false;
            var eye = _camera.transform.position;
            foreach (var e in _run.Context.Entities.All)
            {
                if (!WantsPlate(e, eye)) continue;
                var top = e.Position + Vector3.up * (e.View.Height + 0.35f);
                if (!Project(top, out var at)) continue;
                var p = Take(e);
                if (p == null) break;
                p.Root.MoveTo(at);
                p.Hp.Set(e.Hp / Mathf.Max(1f, e.MaxHp));
                p.Guard.Show(e.Has(Flag.Guard));
                p.Root.Toggle("guarded", e.Has(Flag.Guard));
                p.Barrier.Set(e.Barrier / Mathf.Max(1f, e.MaxHp));
            }
            foreach (var p in _plates)
            {
                if (p.Used || p.EntityId < 0) continue;
                p.EntityId = -1;
                p.Root.Show(false);
            }
        }

        // Teammates always; enemies when hurt, aimed at, or a rival in a duel.
        bool WantsPlate(Entity e, Vector3 eye)
        {
            if (e.View == null || e.Dead || e.Id == _run.Context.ViewId) return false;
            if (!e.IsActor && e.Kind != Kind.Deploy) return false;
            float range = (e.Position - eye).sqrMagnitude;
            bool friend = e.Team == _run.Context.Team;
            if (friend) return e.Kind == Kind.Player && range < 120f * 120f;
            if (range > PlateRange * PlateRange && _run.Aim.Target != e) return false;
            return _run.Aim.Target == e || e.Hp < e.MaxHp - 0.5f;
        }

        Plate Take(Entity e)
        {
            Plate free = null;
            foreach (var p in _plates)
            {
                if (p.EntityId == e.Id)
                {
                    p.Used = true;
                    return p;
                }
                if (p.EntityId < 0) free ??= p;
            }
            if (free == null) return null;
            free.EntityId = e.Id;
            free.Used = true;
            free.Name.text = _run.Context.NameOf(e.Id);
            bool friend = e.Team == _run.Context.Team;
            free.Root.Toggle("friend", friend);
            free.Root.Toggle("monster", e.Kind == Kind.Monster);
            free.Root.Show(true);
            return free;
        }
    }
}
