using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    // How one projectile id looks when it has no model of its own.
    public readonly struct ProjectileLook
    {
        public readonly bool Dart;    // pointed shaft instead of a ball
        public readonly float Size;   // length of a dart, diameter of a ball
        public readonly Color Color;
        public readonly float Trail;  // width at the head
        public readonly Puff Puff;    // what it sheds in flight
        public readonly float Shed;   // particles per second
        public readonly float Spin;   // degrees per second

        public ProjectileLook(bool dart, float size, Color color, float trail, Puff puff, float shed, float spin = 0f)
        {
            Dart = dart;
            Size = size;
            Color = color;
            Trail = trail;
            Puff = puff;
            Shed = shed;
            Spin = spin;
        }

        static readonly ProjectileLook Default = new ProjectileLook(false, 0.35f, Palette.Bone, 0.2f, Puff.Glow, 10f);

        static readonly Dictionary<string, ProjectileLook> Looks = new Dictionary<string, ProjectileLook>
        {
            { "arrow", new ProjectileLook(true, 1f, Palette.Bone, 0.09f, Puff.Glow, 0f) },
            { "heavy_arrow", new ProjectileLook(true, 1.5f, Palette.Gold, 0.2f, Puff.Spark, 25f) },
            { "firebolt", new ProjectileLook(false, 0.35f, Palette.Fire, 0.28f, Puff.Flame, 40f) },
            { "fireball", new ProjectileLook(false, 0.7f, Palette.Fire, 0.55f, Puff.Flame, 60f) },
            { "ember", new ProjectileLook(false, 0.2f, Palette.Ember, 0.14f, Puff.Spark, 20f) },
            { "meteor", new ProjectileLook(false, 1.3f, Palette.Fire, 1f, Puff.Flame, 80f) },
            { "hammer", new ProjectileLook(false, 0.6f, Palette.Steel, 0.35f, Puff.Glow, 8f, 900f) },
            { "shockwave", new ProjectileLook(false, 0.7f, Palette.Dust, 0.8f, Puff.Smoke, 45f) },
            { "rock", new ProjectileLook(false, 0.8f, Palette.Cliff, 0.2f, Puff.Smoke, 14f, 300f) },
            { "nail", new ProjectileLook(true, 0.6f, Palette.Shock, 0.06f, Puff.Glow, 0f) },
            { "rocket", new ProjectileLook(true, 0.9f, Palette.Blood, 0.22f, Puff.Smoke, 45f) },
            { "grenade", new ProjectileLook(false, 0.35f, Palette.Leaf, 0.12f, Puff.Spark, 12f, 500f) },
            { "dagger", new ProjectileLook(true, 0.7f, Palette.Shadow, 0.14f, Puff.Glow, 8f) },
            { "shadow_bolt", new ProjectileLook(false, 0.4f, Palette.Shadow, 0.3f, Puff.Flame, 30f) },
            { "waterbolt", new ProjectileLook(false, 0.4f, Palette.Water, 0.25f, Puff.Glow, 25f) },
            { "bubble", new ProjectileLook(false, 0.7f, Palette.Frost, 0.1f, Puff.Glow, 6f) },
            { "wave", new ProjectileLook(false, 1f, Palette.Water, 0.9f, Puff.Glow, 50f) },
            { "spit", new ProjectileLook(false, 0.4f, Palette.Poison, 0.2f, Puff.Glow, 22f) },
            { "wisp_flame", new ProjectileLook(false, 0.32f, Palette.Tide, 0.22f, Puff.Flame, 28f) },
            { "seeker", new ProjectileLook(true, 0.6f, Palette.Gold, 0.16f, Puff.Spark, 18f) },
            { "spark", new ProjectileLook(false, 0.2f, Palette.Shock, 0.12f, Puff.Spark, 25f) },
            { "frost_shard", new ProjectileLook(true, 0.8f, Palette.Frost, 0.16f, Puff.Glow, 16f) },
        };

        public static IEnumerable<string> Ids => Looks.Keys;
        public static ProjectileLook Get(string id) => Looks.TryGetValue(id, out var l) ? l : Default;
    }

    public sealed class ProjectileView : EntityView
    {
        static readonly string[] Groups = { "projectiles", "items", "deploy" };
        static readonly int ColorId = Shader.PropertyToID("_Color");
        static Mesh _ball, _dart;

        readonly Transform _shape;
        readonly MeshFilter _filter;
        readonly MeshRenderer _renderer;
        readonly TrailRenderer _trail;
        readonly Material _material;
        ProjectileLook _look;
        Rig _rig;
        float _shed;

        public ProjectileView(MatchContext match) : base(match, "Projectile")
        {
            if (!_ball) _ball = FxMeshes.Ball();
            if (!_dart) _dart = FxMeshes.Dart(0.07f, 0.28f);
            var go = new GameObject("Shape");
            _shape = go.transform;
            _shape.SetParent(Root, false);
            _filter = go.AddComponent<MeshFilter>();
            _renderer = go.AddComponent<MeshRenderer>();
            _material = new Material(match.Services.Assets.fxAdditive);
            _material.SetFloat("_Shape", 5f);
            _material.SetFloat("_Boost", 2.2f);
            _renderer.sharedMaterial = _material;
            _renderer.shadowCastingMode = ShadowCastingMode.Off;
            _renderer.receiveShadows = false;

            _trail = Root.gameObject.AddComponent<TrailRenderer>();
            var trailMaterial = new Material(match.Services.Assets.fxAdditive);
            trailMaterial.SetFloat("_Shape", 2f);
            _trail.sharedMaterial = trailMaterial;
            _trail.time = 0.16f;
            _trail.minVertexDistance = 0.15f;
            _trail.shadowCastingMode = ShadowCastingMode.Off;
            _trail.widthCurve = AnimationCurve.Linear(0f, 1f, 1f, 0f);
        }

        public override Vector3 Centre => Entity.Position;

        protected override void OnBind()
        {
            string id = Match.Catalog.DefId(Kind.Projectile, Entity.Def);
            _look = ProjectileLook.Get(id);
            _rig = RentModel(id);
            _renderer.enabled = _rig == null;
            _filter.sharedMesh = _look.Dart ? _dart : _ball;
            float size = Mathf.Max(_look.Size, _look.Dart ? 0f : Entity.Size);
            _shape.localScale = Vector3.one * (_look.Dart ? size : size * 0.5f);
            _material.SetColor(ColorId, _look.Color);
            Root.position = Entity.Position;
            _trail.Clear();
            _trail.widthMultiplier = _look.Trail;
            _trail.startColor = _look.Color;
            _trail.endColor = Palette.Alpha(_look.Color, 0f);
            _shed = 0f;
        }

        Rig RentModel(string id)
        {
            var models = Match.Services.Models;
            foreach (var group in Groups)
                if (models.Has(group, id)) return models.Rent(group, id, _shape.parent);
            return null;
        }

        protected override void OnUnbind()
        {
            if (_rig != null) Match.Services.Models.Return(_rig);
            _rig = null;
        }

        public override void Tick(float dt)
        {
            var e = Entity;
            var facing = Quaternion.Euler(-e.Pitch * Mathf.Rad2Deg, e.Yaw * Mathf.Rad2Deg, 0f);
            if (_look.Spin > 0f) facing *= Quaternion.Euler(Time.time * _look.Spin, 0f, 0f);
            Root.SetPositionAndRotation(e.Position, facing);
            if (_look.Shed <= 0f) return;
            _shed += dt * _look.Shed * Match.Fx.Particles.Density;
            for (; _shed >= 1f; _shed -= 1f)
                Match.Fx.Particles.Emit(_look.Puff, e.Position + Random.insideUnitSphere * (_look.Size * 0.25f), e.Velocity * 0.08f + Random.insideUnitSphere * 0.6f,
                    _look.Puff == Puff.Smoke ? new Color(0.6f, 0.55f, 0.5f, 0.4f) : _look.Color, _look.Size * Random.Range(0.6f, 1.1f), Random.Range(0.2f, 0.45f));
        }

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void ResetStatics() => _ball = _dart = null;
    }
}
