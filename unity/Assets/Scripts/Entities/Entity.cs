using UnityEngine;

namespace Game
{
    // One networked thing: the newest state from the server plus a short history to interpolate in.
    public sealed class Entity
    {
        const int History = 6;
        const float FarPeriod = 3f; // distant entities are sent every third tick

        struct Sample { public float Tick; public Vector3 Position; public float Yaw, Pitch; }

        readonly Sample[] _samples = new Sample[History];
        int _count, _head;

        public int Id, Kind, Def, Team, Flags, AnimId, AnimSeq;
        public float Hp, MaxHp, Barrier, Size;

        // On screen
        public Vector3 Position;
        public Vector3 Velocity;
        public float Yaw, Pitch; // radians
        public int GoneTick = -1;
        public EntityView View;

        public bool Has(int flag) => (Flags & flag) != 0;
        public bool IsActor => Kind == Game.Kind.Player || Kind == Game.Kind.Monster || Kind == Game.Kind.Beast;
        public bool Dead => IsActor && AnimId == Anim.Death;

        public void Reset(int id)
        {
            Id = id;
            _count = _head = 0;
            GoneTick = -1;
            Velocity = Vector3.zero;
            View = null;
        }

        public void Read(float[] a, int o, int tick)
        {
            Kind = (int)a[o + SnapField.Kind];
            Def = (int)a[o + SnapField.Def];
            Hp = a[o + SnapField.Hp];
            MaxHp = a[o + SnapField.MaxHp];
            Barrier = a[o + SnapField.Barrier];
            Team = (int)a[o + SnapField.Team];
            Flags = (int)a[o + SnapField.Flags];
            AnimId = (int)a[o + SnapField.Anim];
            AnimSeq = (int)a[o + SnapField.AnimSeq];
            Size = a[o + SnapField.Size];
            GoneTick = -1;

            var s = new Sample
            {
                Tick = tick,
                Position = new Vector3(a[o + SnapField.X], a[o + SnapField.Y], a[o + SnapField.Z]),
                Yaw = a[o + SnapField.Yaw],
                Pitch = a[o + SnapField.Pitch],
            };
            if (_count > 0)
            {
                var last = At(0);
                // Snapshots leave out what did not change: after a silence it stood still until just now.
                if (s.Tick - last.Tick > FarPeriod)
                {
                    last.Tick = s.Tick - 1f;
                    Push(last);
                }
                if (Jumped(last, s)) _count = 0;
            }
            Push(s);
            if (_count == 1) Place(s);
        }

        void Push(in Sample s)
        {
            _head = (_head + 1) % History;
            _samples[_head] = s;
            _count = Mathf.Min(_count + 1, History);
        }

        // Too far to have walked: a blink or a teleport.
        bool Jumped(in Sample last, in Sample now)
        {
            float limit = (Kind == Game.Kind.Projectile ? 8f : 4.5f) * Mathf.Max(1f, now.Tick - last.Tick);
            return (now.Position - last.Position).sqrMagnitude > limit * limit;
        }

        // Sample `back` steps before the newest.
        Sample At(int back) => _samples[(_head - back + History) % History];

        void Place(in Sample s)
        {
            Position = s.Position;
            Yaw = s.Yaw;
            Pitch = s.Pitch;
        }

        // `tick` is the moment on screen, `newestTick` the last snapshot received.
        public void Interpolate(float tick, int newestTick, float dt)
        {
            if (_count == 0) return;
            var before = Position;
            var newest = At(0);
            if (_count == 1) Place(newest);
            else if (tick >= newest.Tick)
            {
                Place(newest);
                // Guess ahead only when an update is really due; otherwise silence means standing still.
                var prev = At(1);
                float period = newest.Tick - prev.Tick;
                if (newestTick - newest.Tick < period)
                    Position += (newest.Position - prev.Position) * (Mathf.Min(tick - newest.Tick, 2f) / Mathf.Max(1f, period));
            }
            else
            {
                int i = 1;
                while (i < _count - 1 && At(i).Tick > tick) i++;
                Sample a = At(i), b = At(i - 1);
                float t = Mathf.Clamp01((tick - a.Tick) / Mathf.Max(0.001f, b.Tick - a.Tick));
                Position = Vector3.LerpUnclamped(a.Position, b.Position, t);
                Yaw = Mathf.LerpAngle(a.Yaw * Mathf.Rad2Deg, b.Yaw * Mathf.Rad2Deg, t) * Mathf.Deg2Rad;
                Pitch = Mathf.Lerp(a.Pitch, b.Pitch, t);
            }
            if (dt > 0f) Velocity = Vector3.Lerp(Velocity, Vector3.ClampMagnitude((Position - before) / dt, 80f), Ease.Damp(18f, dt));
        }

        // The local player is predicted, not interpolated.
        public void Drive(Vector3 position, Vector3 velocity, float yaw, float pitch)
        {
            Position = position;
            Velocity = velocity;
            Yaw = yaw;
            Pitch = pitch;
        }
    }
}
