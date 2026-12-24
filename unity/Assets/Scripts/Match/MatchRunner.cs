using System;
using Cysharp.Threading.Tasks;
using UnityEngine;

namespace Game
{
    // One match from the first frame of the world to the results.
    public sealed class MatchRunner : IDisposable
    {
        const float DropDistance = 8.5f, WalkDistance = 4.6f;

        readonly Services _s;
        readonly Controls _controls;
        readonly SnapshotClock _clock;
        readonly Transform _worldRoot;

        TerrainMeshes _terrain;
        WaterPlane _water;
        PropRenderer _props;
        EventPlayer _events;
        LocalPlayer _player;
        bool _spectating;

        public readonly MatchContext Context;
        public readonly MatchSignals Signals = new MatchSignals();
        public CameraRig Camera { get; private set; }
        public Aim Aim { get; private set; }
        public ChestField Chests { get; private set; }
        public StormWall Storm { get; private set; }
        public CampMarkers Camps { get; private set; }
        public OfferMsg Offer { get; private set; }
        public RoundMsg Round { get; private set; }
        public BuildMsg Build { get; private set; } = new BuildMsg { items = Array.Empty<string>(), itemCount = Array.Empty<int>(), upgrades = Array.Empty<string>() };
        public ResultMsg Result { get; private set; }
        public bool Loaded { get; private set; }
        public float RoundLeft { get; private set; }

        public float[] Me => _s.Bridge.Me;
        public bool Alive => Me[MeField.Alive] > 0f;
        public Entity You => Context.Entities.Find(Context.You);
        public Entity Viewed => Context.Entities.Find(Context.ViewId);
        public LocalPlayer Player => _player;

        // The chest in reach, or null.
        public ChestField.Chest NearChest { get; private set; }
        // A downed teammate in reach, or null.
        public Entity NearDowned { get; private set; }

        public MatchRunner(Services services, Controls controls, MatchMsg info)
        {
            _s = services;
            _controls = controls;
            Context = new MatchContext(services, info);
            _clock = new SnapshotClock(services.Catalog.tickRate);
            Context.Entities = new EntityStore(CreateView);
            _worldRoot = new GameObject("World").transform;
            _worldRoot.SetParent(Context.Root, false);
            Array.Clear(Me, 0, Me.Length);
            Me[MeField.Alive] = 1f;
        }

        // Spread over several frames so the loading screen keeps moving.
        public async UniTask Load(Action<float> progress)
        {
            var assets = _s.Assets;
            progress(0.05f);
            await UniTask.NextFrame();
            var world = Context.World = WorldData.Load(_s.Bridge, Context.Info.map, Context.Info.seed);
            progress(0.3f);
            await UniTask.NextFrame();

            _terrain = new TerrainMeshes(world, assets.terrain, _worldRoot);
            while (_terrain.BuildNext())
            {
                progress(0.3f + 0.4f * _terrain.Progress);
                if (_terrain.Built % 6 == 0) await UniTask.NextFrame();
            }
            _water = new WaterPlane(world, assets.water, _worldRoot);
            _props = new PropRenderer(world, _s.Models);
            progress(0.8f);
            await UniTask.NextFrame();

            Chests = new ChestField(world, _s.Models, _worldRoot);
            Storm = new StormWall(assets.storm, _worldRoot);
            Storm.PhaseChanged += OnStormPhase;
            Context.Shake = new CameraShake();
            Context.Fx = new FxPlayer(assets, world, _s.Audio, Context.Shake, Context.Root);
            Camps = new CampMarkers(world, Context);
            Camera = new CameraRig(_s.Camera, _s.Bridge, Context.Shake);
            Aim = new Aim(Context);
            _player = new LocalPlayer(Context, _controls);
            _events = new EventPlayer(Context, Signals, Chests);
            ApplySettings();
            _s.Settings.Changed += ApplySettings;
            progress(1f);
            Loaded = true;
        }

        void ApplySettings()
        {
            Context.Shake.Scale = _s.Settings.Shake;
            Context.Fx.Particles.Density = _s.Settings.Quality == GameSettings.QualityLow ? 0.5f : 1f;
            _props.DistanceScale = _s.Settings.Quality == GameSettings.QualityLow ? 0.6f : _s.Settings.Quality == GameSettings.QualityHigh ? 1.35f : 1f;
        }

        EntityView CreateView(int kind)
        {
            switch (kind)
            {
                case Kind.Player:
                case Kind.Monster: return new ActorView(Context);
                case Kind.Projectile: return new ProjectileView(Context);
                case Kind.Zone: return new ZoneView(Context);
                case Kind.Deploy: return new DeployView(Context);
                case Kind.Pickup: return new PickupView(Context);
                default: return null;
            }
        }

        // ---- messages from the server

        // The same match again: a new roster, or a fresh start after a reconnect.
        public void Rejoin(MatchMsg m)
        {
            Context.SetRoster(m.roster);
            if (!m.fresh) return;
            Context.Entities.Clear();
            _events?.Clear();
            _clock.Reset();
            Offer = null;
        }

        public void OnStorm(StormMsg m) => Storm.Apply(m);

        public void OnChests(ChestsMsg m)
        {
            if (m.open == null) return;
            foreach (int id in m.open) Chests.Open(id, _clock.Tick < 40f);
        }

        public void OnOffer(OfferMsg m)
        {
            Offer = m;
            _s.Audio.Play(Sfx.CardOffer);
            Signals.Offer?.Invoke(m);
        }

        public void OnRound(RoundMsg m)
        {
            Round = m;
            RoundLeft = m.left;
            if (m.phase == "fight") _s.Audio.Play(Sfx.Fight);
            if (m.phase == "pick")
            {
                Context.Fx.Clear();
                Camera.Cut();
            }
            else if (Offer != null) CloseOffer();
            Signals.Round?.Invoke(m);
        }

        public void OnBuild(BuildMsg m)
        {
            Build = m;
            Signals.Build?.Invoke(m);
        }

        public void OnResult(ResultMsg m)
        {
            Result = m;
            _s.Audio.Play(m.won ? Sfx.Victory : Sfx.Defeat);
            Signals.Result?.Invoke(m);
        }

        void OnStormPhase(StormWall storm)
        {
            if (!storm.Shrinking) return;
            _s.Audio.Play(Sfx.StormWarning, 0.8f);
            Signals.Announce?.Invoke("The storm is closing in");
        }

        // ---- actions

        public void Pick(int index)
        {
            if (Offer == null || index < 0 || index >= Offer.cards.Length) return;
            _s.Bridge.Send(new PickOut { offerId = Offer.offerId, index = index });
            _s.Audio.Play(Sfx.CardPick);
            CloseOffer();
        }

        void CloseOffer()
        {
            Offer = null;
            Signals.Offer?.Invoke(null);
        }

        public void Spectate(int dir) => _s.Bridge.Send(new SpectateOut { dir = dir });

        // ---- frame

        // `active`: the pointer is captured and no window is open.
        public void Tick(float dt, bool active)
        {
            while (_s.Bridge.NextSnapshot()) ReadSnapshot();
            _clock.Advance(dt);
            RoundLeft = Mathf.Max(0f, RoundLeft - dt);

            if (active) Camera.Turn(_controls.Look);
            if (active && !Alive && !Context.Mode.br) active = false;
            _player.Tick(dt, active && Alive, Camera, Aim);
            Context.Entities.Tick(_clock, dt, Alive ? Context.You : -1);
            _events.Tick(_clock.Tick, dt);
            UpdateView(active);
            Storm.Tick(dt);
            Context.Fx.Tick(dt);
            Camps.Tick(ViewPosition, dt);
            FindInteraction();
        }

        // After the animators.
        public void LateTick(float dt)
        {
            Context.Entities.LateTick(dt);
            Context.Shake.Tick(ViewPosition, dt);
            Camera.Tick(ViewPosition, dt);
            Context.OwnOpacity = Mathf.Lerp(0.15f, 1f, Camera.Clearance);
            Aim.Tick(Camera, ViewPosition);
            Chests.Tick(Camera.Position, dt);
            _props.Draw(_s.Camera, 60f * _props.DistanceScale);
            float danger = Storm.Active && Storm.Margin(ViewPosition) < 0f ? 1f : _events.Calm < 6f ? 1f : 0f;
            _s.Audio.SetTension(Context.Mode.br ? danger : 1f);
        }

        public Vector3 ViewPosition { get; private set; }

        void ReadSnapshot()
        {
            _clock.OnSnapshot(_s.Bridge.Header[SnapHeader.Tick]);
            Context.Entities.Read(_s.Bridge);
            _events.Read(_s.Bridge);
        }

        void UpdateView(bool active)
        {
            int view = Alive ? Context.You : (int)Me[MeField.View];
            if (view != 0 && view != Context.ViewId)
            {
                Context.ViewId = view;
                Camera.Cut();
            }
            _spectating = !Alive;
            if (_spectating && active)
            {
                if (_controls.PrimaryPressed) Spectate(1);
                if (_controls.SecondaryPressed) Spectate(-1);
            }
            if (_player.Warped && Alive) Camera.Cut();
            var target = Viewed;
            if (Alive && _player.Ready) ViewPosition = _player.Position;
            else if (target != null) ViewPosition = target.Position;
            bool dropping = target != null && target.Has(Flag.Dropping);
            Camera.DistanceGoal = dropping ? DropDistance : WalkDistance;
            Camera.FovGoal = dropping ? 74f : _player.Dashing ? 72f : FastRun() ? 66f : 62f;
        }

        bool FastRun()
        {
            var v = _player.Velocity;
            return v.x * v.x + v.z * v.z > 75f;
        }

        void FindInteraction()
        {
            NearChest = null;
            NearDowned = null;
            var you = You;
            if (!Alive || you == null || you.Has(Flag.Downed)) return;
            foreach (var e in Context.Entities.All)
            {
                if (e.Kind != Kind.Player || e.Team != Context.Team || e.Id == you.Id || !e.Has(Flag.Downed)) continue;
                if ((e.Position - you.Position).sqrMagnitude < 9f) NearDowned = e;
            }
            if (NearDowned == null && Context.Mode.br) NearChest = Chests.NearestClosed(you.Position, 3f);
        }

        public void Dispose()
        {
            _s.Settings.Changed -= ApplySettings;
            Context.Entities.Clear();
            Chests?.Dispose();
            Storm?.Dispose();
            _water?.Dispose();
            _terrain?.Dispose();
            _s.Audio.SetTension(0f);
            UnityEngine.Object.Destroy(Context.Root.gameObject);
        }
    }
}
