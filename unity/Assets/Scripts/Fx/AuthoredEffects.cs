using System.Collections.Generic;
using Effekseer;
using UnityEngine;

namespace Game
{
    // Draws an effect id in some way. FxPlayer asks this first and draws the built-in look itself when it says no,
    // so one effect at a time can be moved to another renderer.
    public interface IEffectRenderer
    {
        bool Play(string id, Vector3 position, Quaternion rotation, float scale);
        void SetSpeed(float speed);
        void Clear();
    }

    // Effects made with Effekseer: Assets/Effects/<effect id>.efkproj or .efkefc. Adding a file there is all it
    // takes to replace the built-in look of that id. Bursts are drawn for a radius of 1 metre and scaled up.
    public sealed class AuthoredEffects : IEffectRenderer
    {
        const int MaxPlaying = 64; // decoration: with more than this at once nobody misses one

        readonly Dictionary<string, EffekseerEffectAsset> _assets = new Dictionary<string, EffekseerEffectAsset>();
        readonly List<EffekseerHandle> _playing = new List<EffekseerHandle>(MaxPlaying);
        float _speed = 1f;

        public AuthoredEffects(EffekseerEffectAsset[] assets)
        {
            foreach (var a in assets) if (a) _assets[a.name] = a;
        }

        public bool Play(string id, Vector3 position, Quaternion rotation, float scale)
        {
            if (!_assets.TryGetValue(id, out var asset)) return false;
            for (int i = _playing.Count - 1; i >= 0; i--)
            {
                if (_playing[i].exists) continue;
                _playing[i] = _playing[_playing.Count - 1];
                _playing.RemoveAt(_playing.Count - 1);
            }
            if (_playing.Count >= MaxPlaying) return true;
            var handle = EffekseerSystem.PlayEffect(asset, position);
            handle.SetRotation(rotation);
            handle.SetScale(Vector3.one * scale);
            handle.speed = _speed;
            _playing.Add(handle);
            return true;
        }

        public void SetSpeed(float speed) => _speed = speed;

        public void Clear()
        {
            foreach (var h in _playing) h.Stop();
            _playing.Clear();
        }
    }
}
