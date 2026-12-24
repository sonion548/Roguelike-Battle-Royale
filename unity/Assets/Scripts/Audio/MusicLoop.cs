using UnityEngine;

namespace Game
{
    // Two loops of the same eight bars: a calm pad with plucks, and a pulse that fades in when it gets
    // dangerous. Rendered one beat per frame so loading does not hitch.
    public sealed class MusicLoop
    {
        const float Bpm = 84f;
        const int Bars = 8;
        // D minor: Dm, Bb, F, C (two bars each); semitones from A4
        static readonly int[][] Chords = { new[] { -19, -7, -4, 0 }, new[] { -23, -11, -7, -4 }, new[] { -16, -4, 0, 3 }, new[] { -21, -9, -5, -2 } };
        static readonly int[] Scale = { 5, 8, 10, 12, 15 };

        readonly float[] _calm, _pulse;
        readonly int _beat;
        int _step;

        public AudioClip Calm { get; private set; }
        public AudioClip Pulse { get; private set; }
        public bool Ready => Pulse != null;

        public MusicLoop()
        {
            _beat = Mathf.RoundToInt(60f / Bpm * Synth.Rate);
            _calm = new float[_beat * 4 * Bars];
            _pulse = new float[_calm.Length];
        }

        // Call until Ready.
        public void RenderStep()
        {
            if (Ready) return;
            if (_step < 4 * Bars)
            {
                RenderBeat(_step++);
                return;
            }
            Calm = Synth.ToClip("Music calm", _calm);
            Pulse = Synth.ToClip("Music pulse", _pulse);
        }

        void RenderBeat(int beat)
        {
            var chord = Chords[beat / 8 % Chords.Length];
            if (beat % 8 == 0)
                foreach (int note in chord) Note(_calm, beat * _beat, 8.6f, Hz(note), 0.055f, Wave.Triangle, 1.2f);

            // Sparse melody, the same every time round.
            int roll = (beat * 7 + beat / 3 * 5) % 11;
            if (roll < 5) Note(_calm, beat * _beat + (roll % 2) * _beat / 2, 1.6f, Hz(Scale[roll]), 0.05f, Wave.Sine, 0.01f);

            Note(_pulse, beat * _beat, 0.45f, Hz(chord[0] - 12), 0.22f, Wave.Triangle, 0.005f);
            Note(_pulse, beat * _beat + _beat / 2, 0.3f, Hz(chord[0]), 0.09f, Wave.Triangle, 0.005f);
            Drum(beat * _beat, beat % 4 == 0 ? 0.35f : 0.18f);
        }

        static float Hz(int semitones) => 440f * Mathf.Pow(2f, semitones / 12f);

        // Notes ring past the loop point into the start, so the loop has no seam.
        void Note(float[] d, int at, float beats, float hz, float volume, Wave wave, float attack)
        {
            int n = (int)(beats * _beat);
            float phase = 0f, step = hz / Synth.Rate, detuned = 0f;
            for (int i = 0; i < n; i++)
            {
                float t = i / (float)Synth.Rate, left = 1f - i / (float)n;
                float env = Mathf.Min(1f, t / attack) * left * left;
                phase = Mathf.Repeat(phase + step, 1f);
                detuned = Mathf.Repeat(detuned + step * 1.004f, 1f);
                d[(at + i) % d.Length] += (Synth.Osc(wave, phase) + Synth.Osc(wave, detuned)) * 0.5f * env * volume;
            }
        }

        void Drum(int at, float volume)
        {
            int n = Synth.Rate / 6;
            float phase = 0f;
            for (int i = 0; i < n; i++)
            {
                float u = i / (float)n;
                phase += Mathf.Lerp(95f, 42f, u) / Synth.Rate;
                _pulse[(at + i) % _pulse.Length] += Mathf.Sin(phase * 6.2832f) * (1f - u) * (1f - u) * volume;
            }
        }
    }
}
