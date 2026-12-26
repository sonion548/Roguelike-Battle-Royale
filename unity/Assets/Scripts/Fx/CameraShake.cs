using UnityEngine;

namespace Game
{
    // Trauma based shake: strong moments add up, squaring keeps small ones subtle.
    public sealed class CameraShake
    {
        const float Decay = 1.9f;
        float _trauma;
        Vector3 _listener;

        public float Scale = 1f; // setting, 0 switches it off
        public Vector3 Angles { get; private set; }

        public void Add(float amount) => _trauma = Mathf.Min(0.8f, _trauma + amount);

        public void AddAt(Vector3 where, float amount, float reach)
        {
            float k = 1f - Vector3.Distance(where, _listener) / reach;
            if (k > 0f) Add(amount * k * k);
        }

        public void Tick(Vector3 listener, float dt)
        {
            _listener = listener;
            _trauma = Mathf.Max(0f, _trauma - dt * Decay);
            float k = _trauma * _trauma * Scale, t = Time.unscaledTime * 24f;
            Angles = k <= 0f ? Vector3.zero : new Vector3(Noise(t, 0f) * 3.5f, Noise(t, 7f) * 3f, Noise(t, 13f) * 2.5f) * k;
        }

        static float Noise(float t, float row) => Mathf.PerlinNoise(t, row) * 2f - 1f;
    }
}
