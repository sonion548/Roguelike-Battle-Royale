using UnityEngine;

namespace Game
{
    // Decides which server tick is on screen: about 100 ms behind the newest snapshot, moving evenly even
    // when snapshots arrive unevenly.
    public sealed class SnapshotClock
    {
        const float DelayTicks = 2f;
        const float SnapTicks = 12f; // further off than this (stall, hidden tab): jump instead of catching up

        readonly float _rate;
        float _sinceNewest;

        public float Tick { get; private set; }
        public int Newest { get; private set; }
        public bool Started { get; private set; }

        public SnapshotClock(float tickRate) { _rate = tickRate; }

        public void Reset() { Started = false; }

        public void OnSnapshot(int tick)
        {
            if (!Started)
            {
                Started = true;
                Tick = tick - DelayTicks;
                Newest = tick;
            }
            if (tick < Newest) return;
            Newest = tick;
            _sinceNewest = 0f;
        }

        public void Advance(float dt)
        {
            if (!Started) return;
            _sinceNewest += dt;
            float goal = Newest + Mathf.Min(_sinceNewest * _rate, 4f) - DelayTicks;
            Tick += dt * _rate;
            float error = goal - Tick;
            Tick = Mathf.Abs(error) > SnapTicks ? goal : Tick + error * Ease.Damp(3f, dt);
        }
    }
}
