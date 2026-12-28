using UnityEngine;

namespace Game
{
    // Keeps the game smooth by itself: when frames take too long for a few seconds the world is drawn a step coarser (names and
    // buttons stay sharp), in the end without shadows and glow; when there is room for long enough it goes one step back up.
    public sealed class FrameKeeper
    {
        static readonly float[] Scales = { 1f, 0.85f, 0.72f, 0.6f, 0.5f };
        public const int Bare = 3; // from this step on: no shadows, no glow

        float _time, _good;
        int _frames, _best; // `_best`: a step that was too slow once is not tried again
        public int Step { get; private set; }
        public float Fps { get; private set; } = 60f;
        public float Scale => Scales[Step];

        public void Reset() { Step = _best = 0; _time = _good = 0f; _frames = 0; }

        // True when the step changed.
        public bool Tick(float dt)
        {
            if (dt > 0.4f) return false; // loading, or the tab was away
            _time += dt;
            _frames++;
            if (_time < 2f) return false;
            Fps = _frames / _time;
            _time = 0f;
            _frames = 0;
            if (Fps < 47f && Step < Scales.Length - 1)
            {
                Step++;
                _best = Step;
                if (Fps < 28f && Step < Scales.Length - 1) _best = ++Step;
                _good = 0f;
                return true;
            }
            _good = Fps > 57f ? _good + 2f : 0f;
            if (_good < 40f || Step == 0) return false;
            _good = 0f;
            if (Step <= _best && _tries >= 2) return false;
            if (Step <= _best) _tries++;
            Step--;
            return true;
        }
        int _tries;
    }
}
