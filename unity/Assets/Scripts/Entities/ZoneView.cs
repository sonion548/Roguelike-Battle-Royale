using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    // Colour and motes of one ground area.
    public readonly struct ZoneLook
    {
        public readonly Color Color;
        public readonly float Swirl;
        public readonly Puff Puff;
        public readonly float Motes; // per second and square metre
        public readonly float Rise;  // how fast they go up
        public readonly bool Falls;  // they come from above instead

        public ZoneLook(Color color, float swirl, Puff puff, float motes, float rise, bool falls = false)
        {
            Color = color;
            Swirl = swirl;
            Puff = puff;
            Motes = motes;
            Rise = rise;
            Falls = falls;
        }

        static readonly ZoneLook Default = new ZoneLook(Palette.Bone, 0.2f, Puff.Glow, 0.3f, 1f);

        static readonly Dictionary<string, ZoneLook> Looks = new Dictionary<string, ZoneLook>
        {
            { "telegraph", new ZoneLook(Palette.Blood, 0f, Puff.Glow, 0f, 0f) },
            { "fire", new ZoneLook(Palette.Fire, 0.5f, Puff.Flame, 1.6f, 2f) },
            { "firestorm", new ZoneLook(Palette.Fire, 1f, Puff.Flame, 2f, 14f, true) },
            { "quake", new ZoneLook(Palette.Dust, 0.2f, Puff.Smoke, 0.5f, 1.2f) },
            { "sanctuary", new ZoneLook(Palette.Gold, 0.15f, Puff.Glow, 0.7f, 1.4f) },
            { "poison", new ZoneLook(Palette.Poison, 0.3f, Puff.Smoke, 0.5f, 0.6f) },
            { "smoke", new ZoneLook(Palette.Mist, 0.1f, Puff.Smoke, 1.5f, 0.5f) },
            { "frost", new ZoneLook(Palette.Frost, 0.2f, Puff.Glow, 0.8f, 3f, true) },
            { "storm", new ZoneLook(Palette.Shock, 1.2f, Puff.Spark, 0.8f, 10f, true) },
            { "whirlpool", new ZoneLook(Palette.Water, 2f, Puff.Glow, 1f, 1f) },
            { "tide", new ZoneLook(Palette.Tide, 0.8f, Puff.Glow, 0.8f, 1.2f) },
            { "gravity", new ZoneLook(Palette.Shadow, 2.5f, Puff.Wisp, 0.8f, -0.5f) },
            { "shadow", new ZoneLook(Palette.Shadow, 0.4f, Puff.Wisp, 0.7f, 1f) },
            { "arrows", new ZoneLook(Palette.Bone, 0f, Puff.Spark, 1.2f, 26f, true) },
        };

        public static IEnumerable<string> Ids => Looks.Keys;
        public static ZoneLook Get(string id) => Looks.TryGetValue(id, out var l) ? l : Default;
    }

    // Ground areas, draped over the terrain. While arming, the fill grows from the centre to the rim, so
    // everybody can see how long is left.
    public sealed class ZoneView : EntityView
    {
        const int Rings = 7, Segments = 36;
        static readonly int ColorId = Shader.PropertyToID("_Color");
        static readonly int Fill = Shader.PropertyToID("_Fill");
        static readonly int Body = Shader.PropertyToID("_Body");
        static readonly int Swirl = Shader.PropertyToID("_Swirl");

        readonly Mesh _mesh;
        readonly Vector3[] _vertices = new Vector3[(Rings + 1) * (Segments + 1)];
        readonly Material _material;
        ZoneLook _look;
        Vector3 _draped;
        float _drapedSize, _left, _armTime, _armed, _motes, _fade;

        public ZoneView(MatchContext match) : base(match, "Zone")
        {
            _mesh = NewDisc();
            _material = new Material(match.Services.Assets.zone);
            Root.gameObject.AddComponent<MeshFilter>().sharedMesh = _mesh;
            var r = Root.gameObject.AddComponent<MeshRenderer>();
            r.sharedMaterial = _material;
            r.shadowCastingMode = ShadowCastingMode.Off;
            r.receiveShadows = false;
        }

        static Mesh NewDisc()
        {
            var uv = new Vector2[(Rings + 1) * (Segments + 1)];
            var t = new int[Rings * Segments * 6];
            for (int r = 0, o = 0; r <= Rings; r++)
            for (int s = 0; s <= Segments; s++, o++)
                uv[o] = new Vector2(s / (float)Segments, r / (float)Rings);
            for (int r = 0, o = 0; r < Rings; r++)
            for (int s = 0; s < Segments; s++)
            {
                int a = r * (Segments + 1) + s, b = a + Segments + 1;
                t[o++] = a; t[o++] = b; t[o++] = a + 1;
                t[o++] = a + 1; t[o++] = b; t[o++] = b + 1;
            }
            var m = new Mesh { name = "Zone", hideFlags = HideFlags.DontSave };
            m.MarkDynamic();
            m.SetVertices(new Vector3[uv.Length]);
            m.SetUVs(0, uv);
            m.SetTriangles(t, 0);
            return m;
        }

        public override Vector3 Centre => Entity.Position;

        protected override void OnBind()
        {
            _look = ZoneLook.Get(Match.Catalog.DefId(Kind.Zone, Entity.Def));
            _drapedSize = 0f;
            _left = Entity.Hp;
            _armed = _motes = _fade = 0f;
            _armTime = Entity.MaxHp > 0f && Entity.MaxHp < 1.5f ? Entity.MaxHp : 0.6f;
            // Enemy areas keep their element's colour but lean towards the danger colour.
            var c = Entity.Team == Match.Team ? _look.Color : Color.Lerp(_look.Color, Palette.Blood, 0.35f);
            _material.SetColor(ColorId, c);
            _material.SetFloat(Swirl, _look.Swirl);
        }

        protected override void OnUnbind() { }

        public override void Tick(float dt)
        {
            var e = Entity;
            Drape(e.Position, e.Size);
            bool active = e.AnimId != 0;
            _armed += dt;
            _fade = Mathf.MoveTowards(_fade, 1f, dt * 8f);
            _material.SetFloat(Fill, active ? 1f : Mathf.Clamp01(_armed / _armTime));
            _material.SetFloat(Body, (active ? 0.42f : 0.3f) * _fade);
            if (active) Motes(dt);
        }

        void Motes(float dt)
        {
            var e = Entity;
            _motes += dt * Mathf.Min(60f, _look.Motes * e.Size * e.Size) * Match.Fx.Particles.Density;
            for (; _motes >= 1f; _motes -= 1f)
            {
                var side = Random.insideUnitCircle * e.Size;
                float x = e.Position.x + side.x, z = e.Position.z + side.y;
                float ground = Mathf.Max(Match.World.HeightAt(x, z), e.Position.y - 2f);
                var from = new Vector3(x, ground + (_look.Falls ? 6f : 0.2f), z);
                float life = _look.Falls ? 6f / Mathf.Max(1f, _look.Rise) : Random.Range(0.6f, 1.2f);
                float size = _look.Puff == Puff.Smoke ? 1.6f : _look.Puff == Puff.Flame || _look.Puff == Puff.Wisp ? 0.9f : 0.24f;
                var color = _look.Puff == Puff.Smoke ? Palette.Alpha(_look.Color, 0.35f) : _look.Puff == Puff.Flame ? Palette.FireCore : _look.Color;
                Match.Fx.Particles.Emit(_look.Puff, from, (_look.Falls ? Vector3.down : Vector3.up) * _look.Rise, color, size * Random.Range(0.7f, 1.2f), life);
            }
        }

        void Drape(Vector3 centre, float size)
        {
            if ((centre - _draped).sqrMagnitude < 0.04f && Mathf.Abs(size - _drapedSize) < 0.01f) return;
            _draped = centre;
            _drapedSize = size;
            Root.position = centre;
            for (int r = 0, o = 0; r <= Rings; r++)
            for (int s = 0; s <= Segments; s++, o++)
            {
                float d = size * r / Rings, a = s / (float)Segments * Mathf.PI * 2f;
                float x = Mathf.Sin(a) * d, z = Mathf.Cos(a) * d;
                float y = Match.World.HeightAt(centre.x + x, centre.z + z) - centre.y;
                // On a roof or a bridge the area is flat instead of falling to the ground below.
                _vertices[o] = new Vector3(x, (y < -2.5f ? 0f : y) + 0.09f, z);
            }
            _mesh.SetVertices(_vertices);
            _mesh.bounds = new Bounds(Vector3.zero, new Vector3(size * 2f, 12f, size * 2f));
        }
    }
}
