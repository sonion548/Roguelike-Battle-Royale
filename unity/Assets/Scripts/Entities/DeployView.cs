using UnityEngine;

namespace Game
{
    // Turrets, traps, totems and other placed things.
    public sealed class DeployView : EntityView
    {
        Rig _rig;
        Transform _head;           // the part that aims, if the model has one
        Quaternion _headRest;
        int _seq;
        float _recoil, _grow, _pulse, _yaw, _headYaw, _scale, _height;
        bool _shadow;              // Nyx's dark double: her own model and clips
        float _actionLeft;

        static readonly Color Gloom = new Color(0.16f, 0.09f, 0.3f);

        public DeployView(MatchContext match) : base(match, "Deploy") { }

        protected override void OnBind()
        {
            string id = Match.Catalog.DefId(Kind.Deploy, Entity.Def);
            _shadow = id == "shadow";
            _rig = Match.Services.Models.Rent(_shadow ? "characters" : "deploy", _shadow ? "nyx" : id, Root);
            _scale = id == "banner" ? 0.65f : 1f; // the camp's tall banner, planted by hand
            _height = _shadow ? 1.8f : _rig.Size.y * _scale;
            _actionLeft = 0f;
            if (_shadow)
            {
                _rig.SetTint(Gloom);
                _rig.SetRim(Palette.Alpha(Palette.Shadow, 1f));
                _rig.SetOpacity(0.72f);
            }
            _head = Rig.FindDeep(_rig.Transform, "Head");
            _yaw = _headYaw = Entity.Yaw * Mathf.Rad2Deg;
            if (_head) _headRest = Quaternion.Inverse(_rig.Transform.rotation) * _head.rotation;
            _seq = Entity.AnimSeq;
            _recoil = _grow = 0f;
            _pulse = Random.value;
        }

        protected override void OnUnbind()
        {
            if (_head) _head.rotation = _rig.Transform.rotation * _headRest;
            Match.Services.Models.Return(_rig);
            _rig = null;
        }

        public override float Height => _height;
        public override Vector3 Centre => Entity.Position + Vector3.up * (_height * 0.5f);
        public override void Hit(bool crit) => _rig.Hit(Color.white, 0.6f);

        public override void Tick(float dt)
        {
            var e = Entity;
            if (e.AnimSeq != _seq)
            {
                _seq = e.AnimSeq;
                _recoil = 1f;
                if (_shadow) Strike();
            }
            _recoil = Mathf.MoveTowards(_recoil, 0f, dt * 6f);
            _grow = Mathf.MoveTowards(_grow, 1f, dt * 4f);
            float aim = e.Yaw * Mathf.Rad2Deg;
            _headYaw = Mathf.LerpAngle(_headYaw, aim, Ease.Damp(14f, dt));
            // With a head the body stays as it was placed and only the head turns.
            Root.SetPositionAndRotation(e.Position, _head ? Quaternion.Euler(0f, _yaw, 0f) : Quaternion.Euler(_shadow ? 0f : -_recoil * 9f, _shadow ? _headYaw : aim, 0f));
            Root.localScale = Vector3.one * (_scale * Mathf.Max(0.01f, Ease.OutBack(_grow)));
            if (_head) _head.rotation = Quaternion.Euler(-_recoil * 9f, _headYaw, 0f) * _headRest;
            if (_shadow) Move(dt);
            _rig.Tick(dt);

            _pulse += dt;
            if (_pulse < 1.6f) return;
            _pulse = 0f;
            Match.Fx.Ring(e.Position + Vector3.up * 0.08f, 0.3f, 1.2f, Palette.Alpha(e.Team == Match.Team ? Palette.Tide : Palette.Blood, 0.45f), 1f);
        }

        void Strike()
        {
            _actionLeft = _rig.ClipLength(Anim.Attack1) * 0.92f;
            _rig.Action(Anim.Attack1);
        }

        void Move(float dt)
        {
            _rig.SetDistance((Match.Eye - Entity.Position).magnitude);
            _actionLeft -= dt;
            if (_actionLeft > 0f) return;
            float speed = new Vector2(Entity.Velocity.x, Entity.Velocity.z).magnitude;
            _rig.Loop(speed > 0.8f ? Anim.Run : Anim.Idle, ShadowGait.Run(speed));
        }
        static readonly Gait ShadowGait = new Gait("nyx", 7.7f, 1f);
    }

    // An item lying on the ground: its own turning model over a ring in its rarity's colour (a gem if it has no model), bigger and with a light above it when
    // it is worth stopping for. Its name is shown by UI/WorldTags.cs.
    public sealed class PickupView : EntityView
    {
        static readonly int ColorId = Shader.PropertyToID("_Color");
        readonly Material _material;
        readonly Transform _gem;
        readonly MeshFilter _mesh;
        static readonly Mesh _ball = FxMeshes.Ball(2, 6), _ring = FxMeshes.GroundQuad();
        Rig _rig;
        Color _color;
        float _motes, _shaft;

        public PickupView(MatchContext match) : base(match, "Pickup")
        {
            var go = new GameObject("Gem");
            _gem = go.transform;
            _gem.SetParent(Root, false);
            _mesh = go.AddComponent<MeshFilter>();
            _material = new Material(match.Services.Assets.fxAdditive);
            go.AddComponent<MeshRenderer>().sharedMaterial = _material;
        }

        protected override void OnBind()
        {
            var items = Match.Catalog.items;
            var item = Entity.Def >= 0 && Entity.Def < items.Length ? items[Entity.Def] : null;
            _color = item != null ? Match.Catalog.RarityColor(item.rarity) : Palette.Gold;
            _material.SetColor(ColorId, _color);
            bool model = item != null && Match.Services.Models.Has("items", item.id);
            _rig = model ? Match.Services.Models.Rent("items", item.id, Root) : null;
            // Under a model it is a ring on the ground: light in front of the model would wash out its colours.
            _mesh.sharedMesh = model ? _ring : _ball;
            _gem.localScale = model ? new Vector3(1.1f, 1f, 1.1f) : new Vector3(0.28f, 0.4f, 0.28f);
            _gem.localPosition = Vector3.zero;
            _material.SetFloat("_Shape", model ? 1f : 5f);
            _material.SetFloat("_Boost", model ? 1.4f : 1.05f);
            _shaft = 0f;
        }

        protected override void OnUnbind()
        {
            if (_rig != null) Match.Services.Models.Return(_rig);
            _rig = null;
        }

        public override Vector3 Centre => Entity.Position + Vector3.up * 0.8f;

        public override void Tick(float dt)
        {
            float t = Time.time + Entity.Id;
            // Blinks before it disappears.
            bool visible = Entity.Hp > 6f || Entity.MaxHp <= 0f || t * 3f % 1f < 0.7f;
            Root.localScale = Vector3.one * (!visible ? 0.01f : Entity.AnimSeq > 0 ? 1.5f : 1.3f);
            Root.SetPositionAndRotation(Entity.Position + Vector3.up * (0.8f + 0.12f * Mathf.Sin(t * 2.2f)), Quaternion.Euler(0f, t * 70f, 0f));
            if (_rig != null) _gem.position = Entity.Position + Vector3.up * 0.1f;
            _shaft -= dt;
            if (_shaft <= 0f && (Entity.AnimSeq > 0 || Entity.AnimId == 1))
            {
                _shaft = 0.25f;
                Match.Fx.Shaft(Entity.Position, Entity.AnimId == 1 ? 12f : 3.5f, _color, 0.5f);
            }
            _motes += dt * 7f;
            if (_motes < 1f) return;
            _motes = 0f;
            Match.Fx.Particles.Emit(Puff.Glow, Entity.Position + new Vector3(Random.Range(-0.4f, 0.4f), 0.1f, Random.Range(-0.4f, 0.4f)), Vector3.up * 1.6f, _color, 0.16f, 0.9f);
        }
    }
}
