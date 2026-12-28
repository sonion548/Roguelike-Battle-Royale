using UnityEngine;

namespace Game
{
    // Players, monsters and the Beastcaller's animals: picks animations from what the body is doing and shows status effects.
    public sealed class ActorView : EntityView
    {
        const float StepLength = 2.1f;
        static readonly Color BurnRim = Palette.Alpha(Palette.Fire, 0.9f);
        static readonly Color ChillRim = Palette.Alpha(Palette.Frost, 0.9f);
        static readonly Color PoisonRim = Palette.Alpha(Palette.Poison, 0.7f);
        static readonly Color ShadowRim = Palette.Alpha(Palette.Shadow, 0.9f);
        static readonly Color GuardRim = Palette.Alpha(Palette.Gold, 0.9f);
        static readonly Color ShellRim = Palette.Alpha(Palette.Steel, 1f);
        static readonly Color PowerRim = Palette.Alpha(Palette.Ember, 0.6f);
        static readonly Color TrueRim = Palette.Alpha(Palette.Gold, 1f); // a beast in its true form
        static readonly Color PlainRim = new Color(1f, 0.92f, 0.78f, 0.18f);

        Rig _rig;
        int _seq, _flags;
        float _reload; // seconds of shuffling left to show
        Gait _gait;
        float _actionLeft, _bodyYaw, _twist, _height, _stepped, _emit, _opacity;
        bool _backwards, _wasAir;
        Extra _glider, _marker;
        float _voiceAt;
        bool _true;
        string _id;
        float _pulse, _dust;
        float _scale = 1f, _growFrom, _growTo, _growth;
        DeckCard _deck; // only Blackjack has one

        public ActorView(MatchContext match) : base(match, "Actor") { }

        public override float Height => _height;
        public override Vector3 Centre => Entity.Position + Vector3.up * (_height * 0.55f);
        float Scale => Entity.Kind != Kind.Player && Entity.Size > 0f ? Entity.Size : 1f; // the halves of a split Gloop are smaller, a beast in its true form is larger
        bool IsYou => Entity.Id == Match.You;

        protected override void OnBind()
        {
            var e = Entity;
            string id = _id = Match.Catalog.DefId(e.Kind, e.Def);
            _rig = Match.Services.Models.Rent(e.Kind == Kind.Player ? "characters" : e.Kind == Kind.Beast ? "beasts" : "monsters", id, Root);
            var info = Match.Catalog.Character(id);
            _gait = new Gait(id, info != null ? info.speed * 1.15f : 5f, Scale, e.Kind == Kind.Beast ? 2.4f : 4f);
            _height = e.Kind == Kind.Player ? 1.8f : MonsterHeight(id) * Scale;
            Root.localScale = Vector3.one * (_scale = Scale);
            _seq = e.AnimSeq;
            _bodyYaw = e.Yaw * Mathf.Rad2Deg;
            _actionLeft = _twist = _stepped = _reload = 0f;
            _flags = -1;
            _opacity = 1f;
            _growTo = _scale;
            _true = false;
            _wasAir = false;
            _deck = DeckCard.For(Match, _rig, Root);
            _deck?.Show((int)e.Size, false);
        }

        float MonsterHeight(string id)
        {
            foreach (var m in Entity.Kind == Kind.Beast ? Match.Catalog.beasts : Match.Catalog.monsters) if (m.id == id && m.height > 0f) return m.height;
            return 1.5f;
        }

        protected override void OnUnbind()
        {
            _deck?.Clear();
            _deck = null;
            Match.Services.Models.Return(_rig);
            _rig = null;
        }

        public override void Hit(bool crit)
        {
            _rig.Hit(Color.white, crit ? 0.85f : 0.6f);
            if (_actionLeft <= 0f && _rig.HasUpperLayer) Begin(Anim.Hit);
        }

        // Blackjack shuffles his deck. An attack takes the hands over.
        public void Reload(float seconds)
        {
            if (_rig.Reload(seconds)) _reload = seconds;
        }

        public override void Tick(float dt)
        {
            var e = Entity;
            var flat = new Vector3(e.Velocity.x, 0f, e.Velocity.z);
            float speed = flat.magnitude;
            UpdateFacing(flat, speed, dt);
            Root.SetPositionAndRotation(e.Position, Quaternion.Euler(0f, _bodyYaw, 0f));
            bool dealt = e.AnimSeq != _seq && e.AnimId == Anim.Attack1;
            if (e.Kind == Kind.Beast && _scale != Scale) Grow(dt);
            UpdateAnimation(speed, dt);
            _deck?.Show((int)e.Size, dealt);
            UpdateLook(dt);
            Extras();
            Footsteps(speed, dt);
            if (e.Kind == Kind.Beast) Dust(flat, speed, dt);
            _rig.SetDistance((Match.Eye - e.Position).magnitude);
            _rig.Tick(dt);
        }

        // Another model on the same bones: a beast in its true form and back. The burst of the change covers the moment.
        void Wear(string model)
        {
            var models = Match.Services.Models;
            if (!models.Has("beasts", model)) return;
            models.Return(_rig);
            _rig = models.Rent("beasts", model, Root);
            _rig.SetOpacity(_opacity);
            _actionLeft = 0f;
            _flags = -1;
        }

        // Into the true form in a third of a second, with a little too much at the end.
        void Grow(float dt)
        {
            _growth = _growTo != Scale ? 0f : Mathf.Min(1f, _growth + dt / 0.35f);
            if (_growTo != Scale) { _growFrom = _scale; _growTo = Scale; _flags = -1; }
            _scale = _growth >= 1f ? Scale : Mathf.LerpUnclamped(_growFrom, _growTo, _growth * _growth * (3f - 2f * _growth) + 0.22f * Mathf.Sin(_growth * Mathf.PI) * _growth);
            Root.localScale = Vector3.one * _scale;
            _height = MonsterHeight(Match.Catalog.DefId(Entity.Kind, Entity.Def)) * _scale;
        }

        public override void LateTick(float dt)
        {
            if (Entity.Kind == Kind.Player && !Anim.Still(Entity.AnimId))
            {
                float pitch = -Mathf.Clamp(Entity.Pitch * Mathf.Rad2Deg, -50f, 50f) * 0.6f;
                _rig.TwistSpine(_twist, pitch);
            }
            // The hands are busy with the cards during a shuffle; beyond 42 m nobody can read it.
            _deck?.Tick(Entity.Yaw * Mathf.Rad2Deg, _opacity, !Anim.Still(Entity.AnimId) && _reload <= 0f && (Match.Eye - Entity.Position).sqrMagnitude < 42f * 42f, dt);
        }

        // Legs point where the body goes, the chest where it aims. Moving away from the aim runs backwards.
        // The colour of a swing of its weapon.
        public Color Blade => Entity.Kind != Kind.Player ? Palette.Bone : _id == "nyx" ? Palette.Shadow : _id == "warden" ? Palette.Gold : Palette.Steel;

        // A beast at full speed throws up dust; in a stampede that makes one long cloud.
        void Dust(Vector3 flat, float speed, float dt)
        {
            _dust -= dt;
            if (_dust > 0f || speed < 9f || Entity.Dead || Entity.Has(Flag.Air) || Entity.Has(Flag.Stealth)) return;
            _dust = speed > 13f ? 0.07f : 0.16f;
            var back = -flat / speed;
            Match.Fx.Particles.Emit(Puff.Smoke, Entity.Position + back * (_height * 0.5f) + new Vector3(Random.Range(-0.3f, 0.3f), 0.15f, Random.Range(-0.3f, 0.3f)),
                back * 1.2f + Vector3.up * Random.Range(0.4f, 1.1f), Palette.Alpha(Palette.Dust, speed > 13f ? 0.55f : 0.3f), 0.3f + _height * Random.Range(0.25f, 0.45f), Random.Range(0.45f, 0.75f));
        }

        void UpdateFacing(Vector3 flat, float speed, float dt)
        {
            float aim = Entity.Yaw * Mathf.Rad2Deg;
            float goal = aim;
            _backwards = false;
            if (Entity.Kind == Kind.Player && speed > 1f && !Entity.Dead)
            {
                float travel = Mathf.Atan2(flat.x, flat.z) * Mathf.Rad2Deg;
                float off = Mathf.DeltaAngle(aim, travel);
                _backwards = Mathf.Abs(off) > 112f;
                goal = aim + (_backwards ? Mathf.DeltaAngle(0f, off + 180f) : off);
            }
            _bodyYaw = Mathf.LerpAngle(_bodyYaw, goal, Ease.Damp(14f, dt));
            _twist = Mathf.Clamp(Mathf.DeltaAngle(_bodyYaw, aim), -75f, 75f);
        }

        void UpdateAnimation(float speed, float dt)
        {
            var e = Entity;
            if (e.AnimSeq != _seq)
            {
                _seq = e.AnimSeq;
                if (e.AnimId >= Anim.Attack1 && e.AnimId <= Anim.Cast || e.AnimId == Anim.Slam)
                {
                    Begin(e.AnimId);
                }
            }
            _actionLeft -= dt;
            _reload -= dt;
            if (Anim.Still(e.AnimId))
            {
                _rig.Loop(e.AnimId, e.AnimId == Anim.Downed ? Gait.Crawling(speed) : 1f);
                _rig.SetUpperWeight(0f, dt);
                return;
            }
            bool moving = speed > 1f || e.Has(Flag.Air);
            bool upper = _rig.HasUpperLayer && (moving && _actionLeft > 0f || _reload > 0f);
            _rig.SetUpperWeight(upper ? 1f : 0f, dt);
            if (_actionLeft > 0f && (!moving || !_rig.HasUpperLayer)) return; // the action owns the whole body
            _rig.Loop(Locomotion(speed), _gait.Run(speed) * (_backwards ? -1f : 1f));
        }

        int Locomotion(float speed)
        {
            var e = Entity;
            if (e.AnimId == Anim.Dash) return Anim.Dash;
            if (e.Has(Flag.Dropping)) return Anim.Fall;
            if (e.Has(Flag.Air) && !e.Has(Flag.Swim)) return e.Velocity.y > 1f ? Anim.Jump : Anim.Fall;
            if (e.Kind != Kind.Player && e.AnimId == Anim.Jump) return Anim.Jump;
            return speed > 0.8f ? Anim.Run : Anim.Idle;
        }

        void Begin(int anim)
        {
            float length = _rig.ClipLength(anim);
            if (length <= 0f) return;
            _reload = 0f;
            _actionLeft = length * 0.92f;
            _rig.UpperAction(anim);
            if (Entity.Kind == Kind.Beast && anim == Anim.Attack1 && Time.time > _voiceAt)
            {
                _voiceAt = Time.time + Random.Range(1.2f, 3f); // it bites twice a second, but does not bark every time
                Match.Audio.Play(_height > 1.15f || Scale > 1f ? Sfx.Snarl : Sfx.Bark, Entity.Position, 0.45f);
            }
            var v = Entity.Velocity;
            if (!_rig.HasUpperLayer || v.x * v.x + v.z * v.z < 1f) _rig.Action(anim);
        }

        // A wing over the head while dropping in, and a marker over teammates who can be revived.
        void Extras()
        {
            var e = Entity;
            if (e.Kind != Kind.Player) return;
            Extra.Show(ref _glider, this, "drop_glider", new Vector3(0f, 2.05f, 0.1f), e.Has(Flag.Dropping));
            Extra.Show(ref _marker, this, "revive_marker", new Vector3(0f, 0.1f, 0f), e.Has(Flag.Downed) && e.Team == Match.Team && !IsYou);
        }

        // A prop that hangs on a character for a while. Made the first time it is needed.
        sealed class Extra
        {
            GameObject _object;

            public static void Show(ref Extra extra, ActorView owner, string prop, Vector3 at, bool visible)
            {
                if (extra == null)
                {
                    if (!visible) return;
                    var model = owner.Match.Services.Models.Static(prop);
                    var go = new GameObject(prop);
                    go.transform.SetParent(owner.Root, false);
                    go.transform.localPosition = at;
                    go.AddComponent<MeshFilter>().sharedMesh = model.Near;
                    go.AddComponent<MeshRenderer>().sharedMaterial = model.Material;
                    extra = new Extra { _object = go };
                }
                if (extra._object.activeSelf != visible) extra._object.SetActive(visible);
            }
        }

        // 0 while the camera is inside this body.
        float OutsideLens()
        {
            var d = Match.Eye - Entity.Position;
            d.y -= Mathf.Clamp(d.y, 0f, _height);
            float radius = 0.35f * _height;
            return Mathf.InverseLerp(radius, radius + 0.8f, d.magnitude);
        }

        void UpdateLook(float dt)
        {
            var e = Entity;
            if (e.Flags != _flags)
            {
                _flags = e.Flags;
                _rig.SetRim(RimFor(e));
            }
            float goal = e.Has(Flag.Stealth) ? 0.35f : 1f;
            if (Match.ViewId == e.Id) goal = Mathf.Min(goal, Match.OwnOpacity);
            else goal = Mathf.Min(goal, OutsideLens());
            _opacity = Mathf.MoveTowards(_opacity, goal, dt * 5f);
            _rig.SetOpacity(_opacity);

            _emit -= dt;
            if (True(e) != _true)
            {
                _true = !_true;
                Wear(_true ? _id + "_true" : _id);
                if (!_true) _rig.SetRim(Rig.DefaultRim);
                _pulse = 0f;
            }
            if (_true)
            {
                float beat = 0.5f + 0.5f * Mathf.Sin(Time.time * 7f);
                _rig.SetRim(Palette.Alpha(Color.Lerp(Palette.Ember, Palette.Gold, beat), 0.7f + 0.4f * beat));
            }
            if (_true && _emit <= 0f && !e.Dead)
            {
                _emit = 0.2f / Mathf.Max(0.4f, Match.Fx.Particles.Density);
                bool close = (Match.Eye - e.Position).sqrMagnitude < 900f;
                for (int i = 0; i < Mathf.Clamp(Mathf.CeilToInt(dt / 0.2f), 1, 3); i++) // (as many at a low frame rate) tongues of fire, drawn out upwards, in a ring round its feet
                {
                    float around = Random.value * 6.283f, wide = _height * Random.Range(0.45f, 0.7f);
                    var from = e.Position + new Vector3(Mathf.Cos(around) * wide, 0.1f, Mathf.Sin(around) * wide);
                    var up = new Vector3(-Mathf.Sin(around) * 0.3f, 1f, Mathf.Cos(around) * 0.3f);
                    if (close) Match.Fx.Tuft(from, _height * Random.Range(0.25f, 0.45f)); // low: the model itself is what to look at
                    if (i == 0) Match.Fx.Particles.Emit(Puff.Spark, from, up * 3f, Palette.Gold, 0.12f, 0.7f);
                }
                _pulse -= Mathf.Max(0.06f, dt);
                if (_pulse <= 0f) // a ring of light on the ground says from any side which one it is
                {
                    _pulse = 0.55f;
                    for (int i = 0; i < 3; i++) // it stays: the next one comes before this one is gone
                        Match.Fx.Ring(e.Position, _height * (0.92f - 0.07f * i), _height * (0.96f - 0.07f * i), i == 1 ? Palette.Gold : Palette.Fire, 1.1f);
                }
                var at = e.Position + new Vector3(Random.Range(-0.5f, 0.5f), Random.Range(0.1f, _height), Random.Range(-0.5f, 0.5f));
                Match.Fx.Particles.Emit(Puff.Glow, at, Vector3.up * 1.6f, Random.value < 0.5f ? Palette.Gold : Palette.FireCore, 0.32f, 0.6f);
                return;
            }
            if (_emit > 0f || (_flags & (Flag.Burn | Flag.Poison | Flag.Bleed | Flag.Chill | Flag.Stun | Flag.Dropping)) == 0) return;
            _emit = 0.07f;
            var p = e.Position + new Vector3(Random.Range(-0.35f, 0.35f), Random.Range(0.3f, _height), Random.Range(-0.35f, 0.35f));
            var fx = Match.Fx.Particles;
            if (e.Has(Flag.Dropping)) fx.Emit(Puff.Glow, p + Vector3.up, Vector3.up * 6f, Palette.Alpha(Palette.Bone, 0.5f), 0.35f, 0.5f);
            else if (e.Has(Flag.Burn)) fx.Emit(Puff.Flame, p, Vector3.up * 1.8f, Palette.FireCore, 0.55f, 0.5f);
            else if (e.Has(Flag.Poison)) fx.Emit(Puff.Glow, p, Vector3.up * 1.1f, Palette.Poison, 0.2f, 0.7f);
            else if (e.Has(Flag.Bleed)) fx.Emit(Puff.Spark, p, Vector3.down, Palette.Blood, 0.1f, 0.4f);
            else if (e.Has(Flag.Chill)) fx.Emit(Puff.Glow, p, Vector3.down * 0.6f, Palette.Frost, 0.15f, 0.8f);
            else fx.Emit(Puff.Glow, e.Position + Vector3.up * (_height + 0.25f) + Random.insideUnitSphere * 0.4f, Vector3.zero, Palette.Shock, 0.25f, 0.4f);
        }

        static bool True(Entity e) => e.Kind == Kind.Beast && e.Size > 1.01f;

        static Color RimFor(Entity e)
        {
            if (True(e)) return TrueRim;
            if (e.Has(Flag.Invuln)) return GuardRim;
            if (e.Has(Flag.Guard)) return ShellRim;
            if (e.Has(Flag.Burn)) return BurnRim;
            if (e.Has(Flag.Chill) || e.Has(Flag.Root)) return ChillRim;
            if (e.Has(Flag.Poison)) return PoisonRim;
            if (e.Has(Flag.Stealth)) return ShadowRim;
            if (e.Has(Flag.Power) || e.Has(Flag.Haste) || e.Has(Flag.Swift)) return PowerRim;
            return PlainRim;
        }

        void Footsteps(float speed, float dt)
        {
            var e = Entity;
            bool air = e.Has(Flag.Air) || e.Has(Flag.Dropping);
            if (_wasAir && !air && e.Kind == Kind.Player) Match.Audio.Play(Sfx.Land, e.Position, 0.5f);
            _wasAir = air;
            if (air || speed < 2f || Anim.Still(e.AnimId)) return;
            _stepped += speed * dt;
            if (_stepped < StepLength) return;
            _stepped = 0f;
            if (e.Has(Flag.Swim))
            {
                Match.Fx.Ring(new Vector3(e.Position.x, Match.World.WaterLevel + 0.06f, e.Position.z), 0.3f, 1.3f, Palette.Alpha(Palette.Foam, 0.4f), 0.7f);
                return;
            }
            Match.Audio.Play(StepSound(e.Position), e.Position, IsYou ? 0.35f : 0.6f);
            Match.Fx.Particles.Emit(Puff.Smoke, e.Position + Vector3.up * 0.1f, Vector3.up * 0.5f, Palette.Alpha(Palette.Dust, 0.3f), 0.5f, 0.5f);
        }

        Sfx StepSound(Vector3 at)
        {
            var world = Match.World;
            if (at.y > world.HeightAt(at.x, at.z) + 0.4f) return Sfx.StepStone; // on top of something
            switch (world.BiomeAt(at.x, at.z))
            {
                case Biome.Beach:
                case Biome.Desert: return Sfx.StepSand;
                case Biome.Highland: return Sfx.StepStone;
                case Biome.Snow: return Sfx.StepSnow;
                default: return Sfx.Step;
            }
        }
    }
}
