using UnityEngine;

namespace Game
{
    // Players and monsters: picks animations from what the body is doing and shows status effects.
    public sealed class ActorView : EntityView
    {
        const float StepLength = 2.1f;
        static readonly Color BurnRim = Palette.Alpha(Palette.Fire, 0.9f);
        static readonly Color ChillRim = Palette.Alpha(Palette.Frost, 0.9f);
        static readonly Color PoisonRim = Palette.Alpha(Palette.Poison, 0.7f);
        static readonly Color ShadowRim = Palette.Alpha(Palette.Shadow, 0.9f);
        static readonly Color GuardRim = Palette.Alpha(Palette.Gold, 0.9f);
        static readonly Color PowerRim = Palette.Alpha(Palette.Ember, 0.6f);
        static readonly Color PlainRim = new Color(1f, 0.92f, 0.78f, 0.18f);

        Rig _rig;
        int _seq, _flags;
        float _actionLeft, _bodyYaw, _twist, _runSpeed = 7f, _height, _stepped, _emit, _opacity;
        bool _backwards, _wasAir;

        public ActorView(MatchContext match) : base(match, "Actor") { }

        public override float Height => _height;
        public override Vector3 Centre => Entity.Position + Vector3.up * (_height * 0.55f);
        bool IsYou => Entity.Id == Match.You;

        protected override void OnBind()
        {
            var e = Entity;
            string id = Match.Catalog.DefId(e.Kind, e.Def);
            _rig = Match.Services.Models.Rent(e.Kind == Kind.Player ? "characters" : "monsters", id, Root);
            var info = Match.Catalog.Character(id);
            _runSpeed = info != null ? info.speed * 1.15f : 5f;
            _height = e.Kind == Kind.Player ? 1.8f : MonsterHeight(id);
            _seq = e.AnimSeq;
            _bodyYaw = e.Yaw * Mathf.Rad2Deg;
            _actionLeft = _twist = _stepped = 0f;
            _flags = -1;
            _opacity = 1f;
            _wasAir = false;
        }

        float MonsterHeight(string id)
        {
            foreach (var m in Match.Catalog.monsters) if (m.id == id && m.height > 0f) return m.height;
            return 1.5f;
        }

        protected override void OnUnbind()
        {
            Match.Services.Models.Return(_rig);
            _rig = null;
        }

        public override void Hit(bool crit)
        {
            _rig.Hit(Color.white, crit ? 0.85f : 0.6f);
            if (_actionLeft <= 0f && _rig.HasUpperLayer) Begin(Anim.Hit);
        }

        public override void Tick(float dt)
        {
            var e = Entity;
            var flat = new Vector3(e.Velocity.x, 0f, e.Velocity.z);
            float speed = flat.magnitude;
            UpdateFacing(flat, speed, dt);
            Root.SetPositionAndRotation(e.Position, Quaternion.Euler(0f, _bodyYaw, 0f));
            UpdateAnimation(speed, dt);
            UpdateLook(dt);
            Footsteps(speed, dt);
            _rig.Tick(dt);
        }

        public override void LateTick(float dt)
        {
            if (Entity.Kind != Kind.Player || Entity.AnimId >= Anim.Downed) return;
            float pitch = -Mathf.Clamp(Entity.Pitch * Mathf.Rad2Deg, -50f, 50f) * 0.6f;
            _rig.TwistSpine(_twist, pitch);
        }

        // Legs point where the body goes, the chest where it aims. Moving away from the aim runs backwards.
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
                if (e.AnimId >= Anim.Attack1 && e.AnimId <= Anim.Cast) Begin(e.AnimId);
            }
            _actionLeft -= dt;
            if (e.AnimId >= Anim.Downed)
            {
                _rig.Loop(e.AnimId);
                _rig.SetUpperWeight(0f, dt);
                return;
            }
            bool moving = speed > 1f || e.Has(Flag.Air);
            bool upper = _rig.HasUpperLayer && moving && _actionLeft > 0f;
            _rig.SetUpperWeight(upper ? 1f : 0f, dt);
            if (_actionLeft > 0f && (!moving || !_rig.HasUpperLayer)) return; // the action owns the whole body
            _rig.Loop(Locomotion(speed), Mathf.Clamp(speed / _runSpeed, 0.45f, 1.7f) * (_backwards ? -1f : 1f));
        }

        int Locomotion(float speed)
        {
            var e = Entity;
            if (e.AnimId == Anim.Dash) return Anim.Dash;
            if (e.Has(Flag.Dropping)) return Anim.Fall;
            if (e.Has(Flag.Air) && !e.Has(Flag.Swim)) return e.Velocity.y > 1f ? Anim.Jump : Anim.Fall;
            if (e.Kind == Kind.Monster && e.AnimId == Anim.Jump) return Anim.Jump;
            return speed > 0.8f ? Anim.Run : Anim.Idle;
        }

        void Begin(int anim)
        {
            float length = _rig.ClipLength(anim);
            if (length <= 0f) return;
            _actionLeft = length * 0.92f;
            _rig.UpperAction(anim);
            var v = Entity.Velocity;
            if (!_rig.HasUpperLayer || v.x * v.x + v.z * v.z < 1f) _rig.Action(anim);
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
            _opacity = Mathf.MoveTowards(_opacity, goal, dt * 5f);
            _rig.SetOpacity(_opacity);

            _emit -= dt;
            if (_emit > 0f || (_flags & (Flag.Burn | Flag.Poison | Flag.Bleed | Flag.Chill | Flag.Stun | Flag.Dropping)) == 0) return;
            _emit = 0.07f;
            var p = e.Position + new Vector3(Random.Range(-0.35f, 0.35f), Random.Range(0.3f, _height), Random.Range(-0.35f, 0.35f));
            var fx = Match.Fx.Particles;
            if (e.Has(Flag.Dropping)) fx.Emit(Puff.Glow, p + Vector3.up, Vector3.up * 6f, Palette.Alpha(Palette.Bone, 0.5f), 0.35f, 0.5f);
            else if (e.Has(Flag.Burn)) fx.Emit(Puff.Flame, p, Vector3.up * 1.8f, Palette.Fire, 0.5f, 0.45f);
            else if (e.Has(Flag.Poison)) fx.Emit(Puff.Glow, p, Vector3.up * 1.1f, Palette.Poison, 0.2f, 0.7f);
            else if (e.Has(Flag.Bleed)) fx.Emit(Puff.Spark, p, Vector3.down, Palette.Blood, 0.1f, 0.4f);
            else if (e.Has(Flag.Chill)) fx.Emit(Puff.Glow, p, Vector3.down * 0.6f, Palette.Frost, 0.15f, 0.8f);
            else fx.Emit(Puff.Glow, e.Position + Vector3.up * (_height + 0.25f) + Random.insideUnitSphere * 0.4f, Vector3.zero, Palette.Shock, 0.25f, 0.4f);
        }

        static Color RimFor(Entity e)
        {
            if (e.Has(Flag.Invuln)) return GuardRim;
            if (e.Has(Flag.Burn)) return BurnRim;
            if (e.Has(Flag.Chill) || e.Has(Flag.Root)) return ChillRim;
            if (e.Has(Flag.Poison)) return PoisonRim;
            if (e.Has(Flag.Stealth)) return ShadowRim;
            if (e.Has(Flag.Power) || e.Has(Flag.Haste)) return PowerRim;
            return PlainRim;
        }

        void Footsteps(float speed, float dt)
        {
            var e = Entity;
            bool air = e.Has(Flag.Air) || e.Has(Flag.Dropping);
            if (_wasAir && !air && e.Kind == Kind.Player) Match.Audio.Play(Sfx.Land, e.Position, 0.5f);
            _wasAir = air;
            if (air || speed < 2f || e.AnimId >= Anim.Downed) return;
            _stepped += speed * dt;
            if (_stepped < StepLength) return;
            _stepped = 0f;
            if (e.Has(Flag.Swim))
            {
                Match.Fx.Ring(new Vector3(e.Position.x, Match.World.WaterLevel + 0.06f, e.Position.z), 0.3f, 1.3f, Palette.Alpha(Palette.Foam, 0.4f), 0.7f);
                return;
            }
            Match.Audio.Play(Sfx.Step, e.Position, IsYou ? 0.35f : 0.6f);
            Match.Fx.Particles.Emit(Puff.Smoke, e.Position + Vector3.up * 0.1f, Vector3.up * 0.5f, Palette.Alpha(Palette.Dust, 0.3f), 0.5f, 0.5f);
        }
    }
}
