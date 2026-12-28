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

        WorldScene _scene;
        EventPlayer _events;
        LocalPlayer _player;
        readonly string[] _loadout; // what the player queued with
        bool _disposed;

        public readonly MatchContext Context;
        public readonly MatchSignals Signals = new MatchSignals();
        public CameraRig Camera { get; private set; }
        public Aim Aim { get; private set; }
        AimAssist _assist;
        public ChestField Chests { get; private set; }
        public StormWall Storm { get; private set; }
        public CampMarkers Camps { get; private set; }
        public OfferMsg Offer { get; private set; }
        public RoundMsg Round { get; private set; }
        public BuildMsg Build { get; private set; } = new BuildMsg { items = Array.Empty<string>(), itemCount = Array.Empty<int>(), upgrades = Array.Empty<string>() };
        public ResultMsg Result { get; private set; }
        public bool Loaded { get; private set; }
        public float RoundLeft { get; private set; }
        public bool Decided { get; private set; }

        public float[] Me => _s.Bridge.Me;
        public bool Alive => Me[MeField.Alive] > 0f;

        // While you watch somebody: their state, in the same layout as your own.
        public TargetMsg Target { get; private set; }
        readonly float[] _targetState = new float[MeField.Size];
        BuildMsg _targetBuild;
        bool _watching;
        public bool Watching => !Alive && Target != null && Target.id == Context.ViewId;
        public float[] Shown => Watching ? _targetState : Me;
        public BuildMsg ShownBuild => Watching ? _targetBuild : Build;

        // The ability in a slot of the player on screen. After a reload the queued loadout is unknown, and a watched
        // player's is never sent, but upgrades name their ability.
        public AbilityInfo Loadout(int slot)
        {
            foreach (var u in ShownBuild.upgrades)
            {
                var a = _s.Catalog.Ability(u.Substring(0, u.IndexOf(':')));
                if (a != null && a.slot == slot) return a;
            }
            if (Watching) return DefaultAbility(Target.charId, slot);
            return _loadout != null && slot < _loadout.Length ? _s.Catalog.Ability(_loadout[slot]) : null;
        }

        AbilityInfo DefaultAbility(string charId, int slot)
        {
            var c = _s.Catalog.Character(charId);
            return c == null ? null : Array.Find(c.abilities, a => a.slot == slot);
        }

        public Entity You => Context.Entities.Find(Context.You);
        public Entity Viewed => Context.Entities.Find(Context.ViewId);
        public LocalPlayer Player => _player;

        // The chest in reach, or null.
        public ChestField.Chest NearChest { get; private set; }
        // A downed teammate in reach, or null.
        public Entity NearDowned { get; private set; }
        // An item in reach that is only taken with E, or null.
        public Entity NearPickup { get; private set; }

        public MatchRunner(Services services, Controls controls, MatchMsg info, string[] loadout)
        {
            _loadout = loadout;
            _s = services;
            _controls = controls;
            Context = new MatchContext(services, info);
            _clock = new SnapshotClock(services.Catalog.tickRate);
            Context.Entities = new EntityStore(CreateView);
            Array.Clear(Me, 0, Me.Length);
            Me[MeField.Alive] = 1f;
        }

        public async UniTask Load(Action<float> progress)
        {
            var assets = _s.Assets;
            _scene = await WorldScene.Load(_s, Context.Info.map, Context.Info.seed, Context.Root, p => progress(p * 0.95f));
            if (_disposed)
            {
                _scene.Dispose();
                return;
            }
            var world = Context.World = _scene.Data;
            Chests = new ChestField(world, _s.Models, _scene.Root);
            Storm = new StormWall(assets.storm, _scene.Root) { Quiet = !Context.Mode.br };
            Storm.PhaseChanged += OnStormPhase;
            Context.Shake = new CameraShake();
            Context.Fx = new FxPlayer(assets, world, _s.Audio, Context.Shake, _s.Camera.transform, Context.Root, _s.Settings);
            Chests.Fx = Context.Fx;
            Camps = new CampMarkers(world, Context);
            Camera = new CameraRig(_s.Camera, _s.Bridge, Context.Shake, new CameraBlockers(world, _s.Models));
            Aim = new Aim(Context);
            _assist = new AimAssist(Context);
            _player = new LocalPlayer(Context, _controls);
            _events = new EventPlayer(Context, Signals, Chests);
            ApplySettings();
            _s.Settings.Changed += ApplySettings;
            progress(1f);
            Loaded = true;
        }

        // An ability that puts you behind somebody turns you to face them.
        public void OnMove(MoveMsg m)
        {
            if (Loaded && m.turn) Camera.Yaw = Mathf.Repeat(m.yaw * Mathf.Rad2Deg, 360f);
        }

        void ApplySettings()
        {
            Context.Shake.Scale = _s.Settings.Shake;
            Context.Fx.Particles.Density = _s.Settings.Quality == GameSettings.QualityLow ? 0.5f : 1f;
            _scene.DistanceScale = _s.Settings.Quality == GameSettings.QualityLow ? 0.6f : _s.Settings.Quality == GameSettings.QualityHigh ? 1.35f : 1f;
            _scene.Grass = _s.Settings.Quality == GameSettings.QualityLow ? 0f : 1f;
        }

        EntityView CreateView(int kind)
        {
            switch (kind)
            {
                case Kind.Player:
                case Kind.Beast:
                case Kind.Monster: return new ActorView(Context);
                case Kind.Projectile: return new ProjectileView(Context);
                case Kind.Zone: return new ZoneView(Context);
                case Kind.Deploy: return new DeployView(Context);
                case Kind.Pickup: return new PickupView(Context);
                default: return null;
            }
        }

        // ---- messages from the server

        // The same match again after a reconnect: the server starts its snapshots from nothing.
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
            Chests.CloseAllBut(m.open);
        }

        public void OnOffer(OfferMsg m)
        {
            Offer = m;
            _s.Audio.Play(Sfx.CardOffer);
            Signals.Offer?.Invoke(m);
        }

        public void OnRound(RoundMsg m)
        {
            bool changed = Round == null || Round.phase != m.phase; // a tournament also reports every fight that ends elsewhere
            Round = m;
            RoundLeft = m.left;
            if (Context.Mode.cup) Context.ReadBracket(m.bracket);
            if (m.phase == "fight" && changed && !(Context.Mode.cup && m.foeTeam < 0)) _s.Audio.Play(Sfx.Fight);
            if (m.phase == "pick")
            {
                Context.Fx.Clear();
                Camera.Cut();
            }
            else if (Offer != null && (!Context.Mode.cup || m.phase == "countdown")) CloseOffer(); // tournament winners draft while others fight
            Signals.Round?.Invoke(m);
        }

        public void OnBuild(BuildMsg m)
        {
            Build = m;
            if (!Watching) Signals.Build?.Invoke(m);
        }

        // Blackjack only; null for everybody else.
        public DeckMsg Deck { get; private set; }
        public HandMsg Hand { get; private set; }
        public float ShuffleLeft { get; private set; } // seconds; the server says it once, then it is counted down here

        public void OnDeck(DeckMsg m) => Deck = m;

        public void OnHand(HandMsg m)
        {
            Hand = m;
            ShuffleLeft = m.reload;
        }

        // What the player's items wait for; `ChargeAt` = when it was said, so that the seconds can be counted down here.
        public ChargeMsg Charge { get; private set; } = new ChargeMsg();
        public float ChargeAt { get; private set; }

        public void OnCharge(ChargeMsg m)
        {
            Charge = m;
            ChargeAt = Time.time;
        }

        // Beastcaller only; null for everybody else.
        public PackMsg Pack { get; private set; }

        public void OnPack(PackMsg m)
        {
            Pack = m;
            if (m.stay != _s.Settings.KeepBeast) _s.Bridge.Send(new LightOut { i = Mathf.Max(0, m.light), stay = _s.Settings.KeepBeast });
        }

        // The wheel moves the light to the next attacker that is out.
        void ChooseBeast(int step)
        {
            int n = Pack.beasts.Length;
            for (int k = 1; k < n; k++)
            {
                int i = ((Pack.light + step * k) % n + n) % n;
                if (Pack.units[i] == 0 || !_s.Catalog.Attacks(Pack.beasts[i])) continue;
                ChooseBeastAt(i);
                return;
            }
        }

        public void ChooseBeastAt(int i)
        {
            if (Pack == null || i >= Pack.units.Length || Pack.units[i] == 0) return;
            Pack.light = i; // shown at once, the server answers with the same
            _s.Bridge.Send(new LightOut { i = i, stay = _s.Settings.KeepBeast });
        }

        public string FallenText { get; private set; } = "";

        public void OnFallen(FallenMsg m)
        {
            var text = new System.Text.StringBuilder();
            text.Append(m.by).Append(" (").Append(_s.Catalog.Character(m.charId)?.name ?? "").Append(") had ").Append(m.hp).Append(" of ").Append(m.maxHp).Append(" health left");
            for (int i = 0; i < m.what.Length && i < m.dmg.Length; i++)
                text.Append(i == 0 ? "\nHit you with " : ", ").Append(m.what[i]).Append(' ').Append(m.dmg[i]);
            FallenText = text.ToString();
            Signals.Fallen?.Invoke(FallenText);
        }

        public void OnTarget(TargetMsg m)
        {
            bool sameBuild = Target != null && Target.id == m.id && _targetBuild != null && Same(_targetBuild, m);
            Target = m;
            var s = _targetState;
            s[MeField.Hp] = m.hp;
            s[MeField.MaxHp] = m.maxHp;
            s[MeField.Barrier] = m.barrier;
            s[MeField.Gold] = m.gold;
            s[MeField.Level] = m.level;
            s[MeField.Kills] = m.kills;
            for (int i = 0; i < 4; i++)
            {
                s[MeField.Cd + i] = i < m.cd.Length ? m.cd[i] : 0f;
                s[MeField.CdMax + i] = i < m.cdMax.Length ? m.cdMax[i] : 0f;
                s[MeField.Charges + i] = i < m.charges.Length ? m.charges[i] : 0f;
            }
            if (sameBuild) return;
            _targetBuild = new BuildMsg { items = m.items, itemCount = m.itemCount, upgrades = m.upgrades };
            Signals.Build?.Invoke(_targetBuild);
        }

        static bool Same(BuildMsg b, TargetMsg m)
        {
            return b.items.AsSpan().SequenceEqual(m.items) && b.itemCount.AsSpan().SequenceEqual(m.itemCount) && b.upgrades.AsSpan().SequenceEqual(m.upgrades);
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

        // over: which of the card's `over` goes for it
        public void Pick(int index, int over = 0)
        {
            if (Offer == null || index < 0 || index >= Offer.cards.Length) return;
            _s.Bridge.Send(new PickOut { offerId = Offer.offerId, index = index, over = over });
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

            if (active) Camera.Turn(Alive ? _assist.Bend(_controls.Look, _controls.Buttons != 0 || _controls.Move.sqrMagnitude > 0.02f, Camera, dt) : _controls.Look);
            if (active && !Alive && !Context.Mode.Watchable) active = false;
            _controls.Magazine = Hand != null || Pack != null;
            if (active && Alive && Pack != null && Pack.light >= 0)
            {
                _controls.PadBeasts = Offer == null;
                int step = _controls.Wheel;
                if (step != 0) ChooseBeast(step);
            }
            _player.Tick(dt, active && Alive, Camera, Aim);
            Context.Entities.Tick(_clock, dt, Alive ? Context.You : -1);
            ShuffleLeft = Mathf.Max(0f, ShuffleLeft - dt);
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
            Context.Eye = Camera.Position;
            Context.OwnOpacity = Mathf.Lerp(0.15f, 1f, Camera.Clearance);
            Aim.Tick(Camera, ViewPosition);
            Chests.Tick(Camera.Position, dt);
            _scene.Draw(_s.Camera);
            float danger = Storm.Active && Storm.Margin(ViewPosition) < 0f ? 1f : _events.Calm < 6f ? 1f : 0f;
            _s.Audio.SetTension(Context.Mode.br ? danger : 1f);
            float near = Storm.Active ? Mathf.InverseLerp(60f, 0f, Storm.Margin(ViewPosition)) : 0f;
            _s.Audio.SetWeather(Mathf.Lerp(0.35f, 0.9f, ViewPosition.y / 60f), near);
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
            if (Watching != _watching)
            {
                _watching = Watching;
                Signals.Build?.Invoke(ShownBuild);
            }
            if (!Alive && active)
            {
                if (_controls.PrimaryPressed) Spectate(1);
                if (_controls.SecondaryPressed) Spectate(-1);
            }
            if (!Decided && Result != null && Context.Mode.Watchable && !Alive && Me[MeField.Left] > 0f && Me[MeField.Teams] <= 1f) Decide();
            if (!Alive && Offer != null && Context.Mode.br) CloseOffer(); // the dead choose nothing
            if (_player.Warped && Alive) Camera.Cut();
            var target = Viewed;
            if (Alive && _player.Ready) ViewPosition = _player.Position;
            else if (target != null) ViewPosition = target.Position;
            bool dropping = target != null && target.Has(Flag.Dropping);
            Camera.DistanceGoal = dropping ? DropDistance : WalkDistance;
            Camera.FovGoal = dropping ? 74f : _player.Dashing ? 72f : FastRun() ? 66f : 62f;
        }

        // The server ends the match without a word to those who only watch.
        void Decide()
        {
            Decided = true;
            string name = Context.NameOf(Context.ViewId);
            if (name.Length > 0 && Context.Mode.teamSize > 1) name += "'s team";
            if (name.Length > 0) Signals.Announce?.Invoke($"{name} wins the match");
            Signals.Decided?.Invoke(name);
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
            NearPickup = null;
            var you = You;
            if (!Alive || you == null || you.Has(Flag.Downed)) return;
            foreach (var e in Context.Entities.All)
            {
                if (e.Kind != Kind.Player || e.Team != Context.Team || e.Id == you.Id || !e.Has(Flag.Downed)) continue;
                if ((e.Position - you.Position).sqrMagnitude < 9f) NearDowned = e;
            }
            // The same order as on the server: a teammate, then loot, then a chest.
            if (NearDowned != null || !Context.Mode.br) return;
            NearPickup = NearestLoot(you.Position);
            if (NearPickup == null) NearChest = Chests.NearestClosed(you.Position, 3f);
        }

        Entity NearestLoot(Vector3 p)
        {
            Entity best = null;
            float bestSqr = 2.4f * 2.4f;
            foreach (var e in Context.Entities.All)
            {
                if (e.Kind != Kind.Pickup || e.AnimSeq == 0 || e.Team >= 0 && e.Team != Context.Team) continue;
                float dx = e.Position.x - p.x, dz = e.Position.z - p.z, d = dx * dx + dz * dz;
                if (d >= bestSqr || Mathf.Abs(e.Position.y - p.y) > 2.5f) continue;
                bestSqr = d;
                best = e;
            }
            return best;
        }

        public void Dispose()
        {
            _disposed = true;
            CameraRig.Release();
            _s.Settings.Changed -= ApplySettings;
            Context.Entities.Clear();
            if (Loaded) _scene.Dispose();
            Chests?.Dispose();
            Storm?.Dispose();
            _s.Audio.SetTension(0f);
            _s.Audio.SetWeather(0f, 0f);
            UnityEngine.Object.Destroy(Context.Root.gameObject);
        }
    }
}
