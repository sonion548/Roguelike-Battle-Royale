using UnityEngine;

namespace Game
{
    // Pooled sound playback and music. Volumes: master x effects or music.
    public sealed class AudioDirector
    {
        const int Voices = 24;
        const float MaxDistance = 85f;

        readonly AudioClip[][] _takes = new AudioClip[(int)Sfx.Count][];
        readonly float[] _lastPlayed = new float[(int)Sfx.Count];
        readonly AudioSource[] _voices = new AudioSource[Voices];
        readonly AudioSource _calm, _pulse, _wind, _gale;
        readonly MusicLoop _music = new MusicLoop();
        readonly GameSettings _settings;
        int _next, _warm = 1;
        float _tension, _tensionGoal;
        Vector3 _listener;

        public AudioDirector(GameSettings settings, SoundEntry[] sounds, Transform parent)
        {
            foreach (var s in sounds)
                if (System.Enum.TryParse(s.sfx, out Sfx id)) _takes[(int)id] = s.takes;
            _settings = settings;
            for (int i = 0; i < Voices; i++) _voices[i] = Source("Voice", parent);
            _calm = Source("Music calm", parent);
            _pulse = Source("Music pulse", parent);
            _wind = Source("Wind", parent);
            _gale = Source("Storm wind", parent);
            _calm.loop = _pulse.loop = _wind.loop = _gale.loop = true;
            for (int i = 0; i < _lastPlayed.Length; i++) _lastPlayed[i] = -10f;
        }

        static AudioSource Source(string name, Transform parent)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var s = go.AddComponent<AudioSource>();
            s.playOnAwake = false;
            s.dopplerLevel = 0f;
            s.rolloffMode = AudioRolloffMode.Linear;
            s.minDistance = 4f;
            s.maxDistance = MaxDistance;
            return s;
        }

        // 0 = exploring, 1 = fighting or the storm is on top of the player.
        public void SetTension(float t) => _tensionGoal = Mathf.Clamp01(t);

        // Loudness of the open air and of the storm, 0..1.
        public void SetWeather(float wind, float storm)
        {
            float effects = _settings.Master * _settings.Effects;
            Loop(_wind, Sfx.WindLoop, wind * effects);
            Loop(_gale, Sfx.StormLoop, storm * effects);
        }

        void Loop(AudioSource source, Sfx s, float volume)
        {
            source.volume = Mathf.MoveTowards(source.volume, volume, Time.unscaledDeltaTime * 0.6f);
            bool on = source.volume > 0.005f && Takes(s)[0];
            if (on == source.isPlaying) return;
            source.clip = on ? _takes[(int)s][0] : null;
            if (on) source.Play();
            else source.Stop();
        }

        // Interface and first-person sounds.
        public void Play(Sfx s, float volume = 1f, float pitch = 1f) => Start(s, Vector3.zero, volume, pitch, 0f, 0.03f);

        public void Play(Sfx s, Vector3 position, float volume = 1f)
        {
            if ((position - _listener).sqrMagnitude > MaxDistance * MaxDistance) return;
            Start(s, position, volume, Random.Range(0.93f, 1.07f), 1f, 0.045f);
        }

        void Start(Sfx s, Vector3 position, float volume, float pitch, float spatial, float minGap)
        {
            if (s == Sfx.None || _settings.Master * _settings.Effects <= 0.001f) return;
            float now = Time.unscaledTime;
            if (now - _lastPlayed[(int)s] < minGap) return; // twenty hits in one frame are one sound
            _lastPlayed[(int)s] = now;
            var v = _voices[_next];
            _next = (_next + 1) % Voices;
            v.Stop();
            var takes = Takes(s);
            v.clip = takes[Random.Range(0, takes.Length)];
            v.transform.position = position;
            v.spatialBlend = spatial;
            v.volume = volume * _settings.Master * _settings.Effects;
            v.pitch = pitch;
            v.Play();
        }

        // Rendered takes where there are some, otherwise the sound is computed here.
        AudioClip[] Takes(Sfx s) => _takes[(int)s] ?? (_takes[(int)s] = new[] { SoundBank.Create(s) });

        public void Tick(Vector3 listener, float dt)
        {
            _listener = listener;
            if (_warm < (int)Sfx.Count) Takes((Sfx)_warm++); // one recipe per frame
            else if (!_music.Ready) _music.RenderStep();
            else TickMusic(dt);
        }

        void TickMusic(float dt)
        {
            if (!_calm.clip)
            {
                _calm.clip = _music.Calm;
                _pulse.clip = _music.Pulse;
                _calm.Play();
                _pulse.Play();
            }
            _tension = Mathf.MoveTowards(_tension, _tensionGoal, dt * 0.35f);
            float volume = _settings.Master * _settings.Music;
            _calm.volume = volume * 0.8f;
            _pulse.volume = volume * 0.7f * _tension;
        }
    }
}
