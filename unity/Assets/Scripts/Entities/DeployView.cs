using UnityEngine;

namespace Game
{
    // Turrets, traps, totems and other placed things.
    public sealed class DeployView : EntityView
    {
        Rig _rig;
        int _seq;
        float _recoil, _grow, _pulse;

        public DeployView(MatchContext match) : base(match, "Deploy") { }

        protected override void OnBind()
        {
            _rig = Match.Services.Models.Rent("deploy", Match.Catalog.DefId(Kind.Deploy, Entity.Def), Root);
            _seq = Entity.AnimSeq;
            _recoil = _grow = 0f;
            _pulse = Random.value;
        }

        protected override void OnUnbind()
        {
            Match.Services.Models.Return(_rig);
            _rig = null;
        }

        public override float Height => 1.2f;
        public override Vector3 Centre => Entity.Position + Vector3.up * 0.6f;
        public override void Hit(bool crit) => _rig.Hit(Color.white, 0.6f);

        public override void Tick(float dt)
        {
            var e = Entity;
            if (e.AnimSeq != _seq)
            {
                _seq = e.AnimSeq;
                _recoil = 1f;
            }
            _recoil = Mathf.MoveTowards(_recoil, 0f, dt * 6f);
            _grow = Mathf.MoveTowards(_grow, 1f, dt * 4f);
            var facing = Quaternion.Euler(-_recoil * 9f, e.Yaw * Mathf.Rad2Deg, 0f);
            Root.SetPositionAndRotation(e.Position, facing);
            Root.localScale = Vector3.one * Mathf.Max(0.01f, Ease.OutBack(_grow));
            _rig.Tick(dt);

            _pulse += dt;
            if (_pulse < 1.6f) return;
            _pulse = 0f;
            Match.Fx.Ring(e.Position + Vector3.up * 0.08f, 0.3f, 1.2f, Palette.Alpha(e.Team == Match.Team ? Palette.Tide : Palette.Blood, 0.45f), 1f);
        }
    }

    // An item lying on the ground: a turning gem in the colour of its rarity.
    public sealed class PickupView : EntityView
    {
        static readonly int ColorId = Shader.PropertyToID("_Color");
        readonly Material _material;
        readonly Transform _gem;
        Rig _rig;
        Color _color;
        float _motes;

        public PickupView(MatchContext match) : base(match, "Pickup")
        {
            var go = new GameObject("Gem");
            _gem = go.transform;
            _gem.SetParent(Root, false);
            go.AddComponent<MeshFilter>().sharedMesh = FxMeshes.Ball(2, 6);
            _material = new Material(match.Services.Assets.fxAdditive);
            _material.SetFloat("_Shape", 5f);
            _material.SetFloat("_Boost", 1.8f);
            go.AddComponent<MeshRenderer>().sharedMaterial = _material;
            _gem.localScale = new Vector3(0.28f, 0.4f, 0.28f);
        }

        protected override void OnBind()
        {
            var items = Match.Catalog.items;
            var item = Entity.Def >= 0 && Entity.Def < items.Length ? items[Entity.Def] : null;
            _color = item != null ? Match.Catalog.RarityColor(item.rarity) : Palette.Gold;
            _material.SetColor(ColorId, _color);
            bool model = item != null && Match.Services.Models.Has("items", item.id);
            _rig = model ? Match.Services.Models.Rent("items", item.id, Root) : null;
            _gem.gameObject.SetActive(!model);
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
            Root.SetPositionAndRotation(Entity.Position + Vector3.up * (0.8f + 0.12f * Mathf.Sin(t * 2.2f)), Quaternion.Euler(0f, t * 70f, 0f));
            _motes += dt * 7f;
            if (_motes < 1f) return;
            _motes = 0f;
            Match.Fx.Particles.Emit(Puff.Glow, Entity.Position + new Vector3(Random.Range(-0.4f, 0.4f), 0.1f, Random.Range(-0.4f, 0.4f)), Vector3.up * 1.6f, _color, 0.16f, 0.9f);
        }
    }
}
