using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    public enum ProjectileShape { Ball, Dart, Hammer, Card, Upright }

    // How one projectile id looks. The size also scales its model, if it has one.
    public readonly struct ProjectileLook
    {
        public readonly ProjectileShape Shape;
        public readonly float Size;   // length of a dart; smallest diameter of a ball, which is as wide as it hits
        public readonly Color Color;
        public readonly float Trail;  // width at the head
        public readonly Puff Puff;    // what it sheds in flight
        public readonly float Shed;   // particles per second
        public readonly float Spin;   // degrees per second

        public ProjectileLook(ProjectileShape shape, float size, Color color, float trail, Puff puff, float shed, float spin = 0f)
        {
            Shape = shape;
            Size = size;
            Color = color;
            Trail = trail;
            Puff = puff;
            Shed = shed;
            Spin = spin;
        }

        static ProjectileLook Card(Color suit) => new ProjectileLook(ProjectileShape.Card, 0.8f, suit, 0.24f, Puff.Glow, 8f, 1100f);

        static readonly ProjectileLook Default = new ProjectileLook(ProjectileShape.Ball, 0.35f, Palette.Bone, 0.2f, Puff.Glow, 10f);

        static readonly Dictionary<string, ProjectileLook> Looks = new Dictionary<string, ProjectileLook>
        {
            { "arrow", new ProjectileLook(ProjectileShape.Dart, 1f, Palette.Bone, 0.09f, Puff.Glow, 0f) },
            { "heavy_arrow", new ProjectileLook(ProjectileShape.Dart, 1.5f, Palette.Gold, 0.2f, Puff.Spark, 25f) },
            { "firebolt", new ProjectileLook(ProjectileShape.Ball, 0.35f, Palette.Fire, 0.28f, Puff.Flame, 40f) },
            { "fireball", new ProjectileLook(ProjectileShape.Ball, 0.7f, Palette.Fire, 0.55f, Puff.Flame, 60f) },
            { "ember", new ProjectileLook(ProjectileShape.Ball, 0.2f, Palette.Ember, 0.14f, Puff.Spark, 20f) },
            { "meteor", new ProjectileLook(ProjectileShape.Ball, 1.3f, Palette.Fire, 1f, Puff.Flame, 80f) },
            { "hammer", new ProjectileLook(ProjectileShape.Hammer, 1.3f, Palette.Gold, 0.35f, Puff.Glow, 8f, 900f) },
            { "shockwave", new ProjectileLook(ProjectileShape.Ball, 0.7f, Palette.Dust, 0.8f, Puff.Smoke, 45f) },
            { "rock", new ProjectileLook(ProjectileShape.Ball, 0.8f, Palette.Cliff, 0.2f, Puff.Smoke, 14f, 300f) },
            { "nail", new ProjectileLook(ProjectileShape.Dart, 0.6f, Palette.Shock, 0.06f, Puff.Glow, 0f) },
            { "rocket", new ProjectileLook(ProjectileShape.Dart, 0.9f, Palette.Blood, 0.22f, Puff.Smoke, 45f) },
            { "grenade", new ProjectileLook(ProjectileShape.Dart, 0.5f, Palette.Leaf, 0.12f, Puff.Spark, 12f, 500f) },
            { "dagger", new ProjectileLook(ProjectileShape.Dart, 0.7f, Palette.Shadow, 0.14f, Puff.Glow, 8f) },
            { "shadow_bolt", new ProjectileLook(ProjectileShape.Ball, 0.4f, Palette.Shadow, 0.3f, Puff.Wisp, 30f) },
            { "waterbolt", new ProjectileLook(ProjectileShape.Ball, 0.4f, Palette.Water, 0.25f, Puff.Wisp, 25f) },
            { "bubble", new ProjectileLook(ProjectileShape.Ball, 0.7f, Palette.Frost, 0.1f, Puff.Glow, 6f) },
            { "wave", new ProjectileLook(ProjectileShape.Ball, 1f, Palette.Water, 0.9f, Puff.Wisp, 50f) },
            { "spit", new ProjectileLook(ProjectileShape.Ball, 0.4f, Palette.Poison, 0.2f, Puff.Glow, 22f) },
            { "wisp_flame", new ProjectileLook(ProjectileShape.Ball, 0.32f, Palette.Tide, 0.22f, Puff.Wisp, 28f) },
            { "seeker", new ProjectileLook(ProjectileShape.Dart, 0.6f, Palette.Gold, 0.16f, Puff.Spark, 18f) },
            { "spark", new ProjectileLook(ProjectileShape.Ball, 0.2f, Palette.Shock, 0.12f, Puff.Spark, 25f) },
            // Blackjack. Cards fly flat and turn like a disc; crown and dove stay upright; coin and chip tumble towards the target.
            { "card_spade", Card(Palette.Bone) },
            { "card_heart", Card(Palette.Blood) },
            { "card_club", Card(Palette.Leaf) },
            { "card_diamond", Card(Palette.Tide) },
            { "card_crown", Card(Palette.Gold) },
            { "card_joker", Card(Palette.Shadow) },
            { "dice", new ProjectileLook(ProjectileShape.Dart, 0.6f, Palette.Bone, 0.14f, Puff.Glow, 8f, 620f) },
            { "coin", new ProjectileLook(ProjectileShape.Ball, 0.34f, Palette.Gold, 0.16f, Puff.Spark, 16f) },
            { "chip", new ProjectileLook(ProjectileShape.Ball, 0.34f, Palette.Blood, 0.14f, Puff.Glow, 8f) },
            { "crown", new ProjectileLook(ProjectileShape.Upright, 0.5f, Palette.Gold, 0.2f, Puff.Spark, 20f, 200f) },
            { "dove", new ProjectileLook(ProjectileShape.Upright, 0.7f, Palette.Bone, 0.1f, Puff.Glow, 10f) },
            // Beastcaller. The bone turns over and over; hawk and eagle look where they fly.
            { "beast_bone", new ProjectileLook(ProjectileShape.Dart, 0.55f, Palette.Bone, 0.12f, Puff.Glow, 6f, 760f) },
            { "hawk", new ProjectileLook(ProjectileShape.Dart, 1.25f, Palette.Bone, 0.14f, Puff.Glow, 8f) },
            { "storm_eagle", new ProjectileLook(ProjectileShape.Dart, 2.6f, Palette.Shock, 0.5f, Puff.Spark, 45f) },
            { "frost_shard", new ProjectileLook(ProjectileShape.Dart, 0.8f, Palette.Frost, 0.16f, Puff.Glow, 16f) },
        };

        public static IEnumerable<string> Ids => Looks.Keys;
        public static ProjectileLook Get(string id) => Looks.TryGetValue(id, out var l) ? l : Default;
    }

    public sealed class ProjectileView : EntityView
    {
        public const string CardGroup = "cards"; // one model per playing card
        static readonly string[] Groups = { "projectiles", "items", "deploy" };
        static readonly int ColorId = Shader.PropertyToID("_Color");
        static Mesh _ball, _dart, _hammer;

        readonly Transform _shape;
        readonly MeshFilter _filter;
        readonly MeshRenderer _renderer;
        readonly TrailRenderer _trail;
        readonly Material _material;
        ProjectileLook _look;
        Rig _rig;
        float _shed, _size;
        bool _golden;

        public ProjectileView(MatchContext match) : base(match, "Projectile")
        {
            if (!_ball) _ball = FxMeshes.Ball();
            if (!_hammer) _hammer = FxMeshes.Hammer();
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
            // A card of Blackjack's deck looks like the one that lay on top of it.
            string card = Match.Catalog.CardId(Entity.AnimId);
            _rig = card.Length > 0 && Match.Services.Models.Has(CardGroup, card) ? Match.Services.Models.Rent(CardGroup, card, _shape.parent) : RentModel(id);
            _renderer.enabled = _rig == null;
            bool ball = _look.Shape == ProjectileShape.Ball;
            _filter.sharedMesh = ball ? _ball : _look.Shape == ProjectileShape.Hammer ? _hammer : _dart;
            _size = ball ? Mathf.Max(_look.Size, Entity.Size * 2f) : _look.Size;
            _shape.localScale = Vector3.one * (ball ? _size * 0.5f : _size);
            // A ball fills its width, a dart its length.
            if (_rig != null) _rig.Transform.localScale = Vector3.one * (_size / (ball ? Mathf.Max(_rig.Size.x, _rig.Size.y) : Mathf.Max(_rig.Size.x, _rig.Size.z)));
            // The server sends the tier of a card as its barrier; 5 is golden.
            _golden = _look.Shape == ProjectileShape.Card && Entity.Barrier >= 5f;
            if (_rig != null && _look.Shape == ProjectileShape.Card)
                _rig.SetEdge(Palette.Alpha(_golden ? Palette.Gold : Match.Catalog.TierColor(Mathf.Clamp((int)Entity.Barrier, 1, 4)), 1f));
            _material.SetColor(ColorId, _look.Color);
            Root.position = Entity.Position;
            _trail.Clear();
            _trail.widthMultiplier = _look.Trail;
            // A trail in ember and twice as wide: this shooter's primary attack is faster right now.
            bool swift = Swift();
            var trail = _golden ? Palette.Gold : swift ? Palette.Ember : _look.Color;
            if (swift || _golden) _trail.widthMultiplier *= 2f;
            _trail.startColor = trail;
            _trail.endColor = Palette.Alpha(trail, 0f);
            _shed = 0f;
        }

        // Projectiles do not say who fired them: look for a hasty player of that team where this one appeared.
        bool Swift()
        {
            foreach (var e in Match.Entities.All)
                if (e.Kind == Kind.Player && e.Has(Flag.Swift) && e.Team == Entity.Team && (e.Position - Entity.Position).sqrMagnitude < 16f) return true;
            return false;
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
            float turn = Time.time * _look.Spin % 360f;
            if (_look.Shape == ProjectileShape.Upright) facing = Quaternion.Euler(0f, e.Yaw * Mathf.Rad2Deg + turn, 0f);
            else if (_look.Shape == ProjectileShape.Card) facing *= Quaternion.Euler(-24f, 0f, 0f) * Quaternion.Euler(0f, turn + e.Id * 47f, 0f); // tilted, so that its face shows from behind
            else if (_look.Spin > 0f) facing *= Quaternion.Euler(turn, 0f, 0f);
            Root.SetPositionAndRotation(e.Position, facing);
            if (_look.Shed <= 0f) return;
            _shed += dt * _look.Shed * Match.Fx.Particles.Density;
            for (; _shed >= 1f; _shed -= 1f)
                Match.Fx.Particles.Emit(_look.Puff, e.Position + Random.insideUnitSphere * (_size * 0.25f), e.Velocity * 0.08f + Random.insideUnitSphere * 0.6f,
                    _look.Puff == Puff.Smoke ? new Color(0.6f, 0.55f, 0.5f, 0.4f) : _look.Puff == Puff.Flame ? Palette.FireCore : _look.Color, _size * Random.Range(0.6f, 1.1f), Random.Range(0.2f, 0.45f));
        }

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void ResetStatics() => _ball = _dart = _hammer = null;
    }
}
