using UnityEngine;

namespace Game
{
    public enum Wave { Sine, Triangle, Square, Saw }

    // One synthesised layer: an oscillator that slides in pitch, mixed with filtered noise.
    public readonly struct Tone
    {
        public readonly Wave Wave;
        public readonly float From, To;      // Hz
        public readonly float Attack, Decay; // seconds
        public readonly float Volume;
        public readonly float Noise;         // 0 = pure tone, 1 = pure noise
        public readonly float Cutoff;        // 0..1 low-pass on the noise, 1 = bright
        public readonly float Delay;         // seconds before this layer starts
        public readonly float Vibrato;       // Hz of pitch wobble

        public Tone(Wave wave, float from, float to, float decay, float volume, float noise, float cutoff, float delay, float attack, float vibrato)
        {
            Wave = wave;
            From = from;
            To = to;
            Decay = decay;
            Volume = volume;
            Noise = noise;
            Cutoff = cutoff;
            Delay = delay;
            Attack = attack;
            Vibrato = vibrato;
        }
    }

    // Renders sound effects into AudioClips. Everything audible in the game is made here; there are no
    // audio files.
    public static class Synth
    {
        public const int Rate = 32000;

        public static AudioClip Render(string name, params Tone[] layers)
        {
            float length = 0f;
            foreach (var l in layers) length = Mathf.Max(length, l.Delay + l.Attack + l.Decay);
            var data = new float[Mathf.CeilToInt((length + 0.02f) * Rate)];
            uint seed = 2463534242u;
            foreach (var l in layers) Mix(data, l, ref seed);
            Finish(data);
            return ToClip(name, data);
        }

        public static AudioClip ToClip(string name, float[] data)
        {
            var clip = AudioClip.Create(name, data.Length, 1, Rate, false);
            clip.SetData(data, 0);
            return clip;
        }

        static void Mix(float[] data, in Tone l, ref uint seed)
        {
            int start = Mathf.RoundToInt(l.Delay * Rate), n = Mathf.RoundToInt((l.Attack + l.Decay) * Rate);
            float phase = 0f, low = 0f, k = Mathf.Lerp(0.02f, 1f, l.Cutoff * l.Cutoff);
            for (int i = 0; i < n && start + i < data.Length; i++)
            {
                float t = i / (float)Rate;
                float u = Mathf.Clamp01((t - l.Attack) / l.Decay);
                float env = t < l.Attack ? t / l.Attack : (1f - u) * (1f - u);
                float hz = l.From * Mathf.Pow(l.To / l.From, Mathf.Clamp01(t / (l.Attack + l.Decay)));
                if (l.Vibrato > 0f) hz *= 1f + 0.03f * Mathf.Sin(t * l.Vibrato * 6.2832f);
                phase = Mathf.Repeat(phase + hz / Rate, 1f);
                seed ^= seed << 13;
                seed ^= seed >> 17;
                seed ^= seed << 5;
                low += ((seed / 4294967295f) * 2f - 1f - low) * k;
                data[start + i] += (Osc(l.Wave, phase) * (1f - l.Noise) + low * l.Noise * (3f - 2f * l.Cutoff)) * env * l.Volume;
            }
        }

        public static float Osc(Wave w, float p)
        {
            switch (w)
            {
                case Wave.Sine: return Mathf.Sin(p * 6.2832f);
                case Wave.Triangle: return 1f - 4f * Mathf.Abs(p - 0.5f);
                case Wave.Square: return p < 0.5f ? 0.6f : -0.6f;
                default: return (p * 2f - 1f) * 0.7f;
            }
        }

        // Soft clip and a short fade so no clip ends with a click.
        static void Finish(float[] d)
        {
            int fade = Mathf.Min(200, d.Length);
            for (int i = 0; i < d.Length; i++)
            {
                float x = d[i];
                x = x / (1f + Mathf.Abs(x) * 0.35f);
                int left = d.Length - 1 - i;
                d[i] = left < fade ? x * left / fade : x;
            }
        }
    }
}
