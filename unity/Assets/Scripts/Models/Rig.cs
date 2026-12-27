using System;
using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    // One instance of a model: its look (flash, tint, opacity) and its animation.
    public sealed class Rig
    {
        public const string FarName = "Far"; // renderers with this name are the simpler model for a distance
        const float Fade = 0.12f;
        const float FarFrom = 42f, NearFrom = 38f; // metres; the gap keeps a model from flickering between both
        static readonly int Flash = Shader.PropertyToID("_Flash");
        static readonly int Rim = Shader.PropertyToID("_Rim");
        static readonly int BaseColor = Shader.PropertyToID("_BaseColor");
        static readonly int SrcBlend = Shader.PropertyToID("_SrcBlend");
        static readonly int DstBlend = Shader.PropertyToID("_DstBlend");
        static readonly int ZWrite = Shader.PropertyToID("_ZWrite");
        static readonly int MoveSpeed = Animator.StringToHash("MoveSpeed"); // multiplies the Run state's speed
        static readonly int[] States = Hashes();
        static readonly int Edge = Shader.PropertyToID("_Edge");
        static readonly int ReloadState = Animator.StringToHash("Reload"); // not in the protocol: only Blackjack has it
        public static readonly Color DefaultRim = new Color(1f, 0.92f, 0.78f, 0.18f);

        public readonly string PoolKey;
        public readonly GameObject Root;
        public readonly Transform Transform;
        public readonly bool HasUpperLayer;
        public readonly Vector3 Size; // metres, at scale 1

        readonly Renderer[] _renderers;
        readonly Material[] _materials;
        readonly Animator _animator;
        readonly Transform _spine;
        readonly float[] _lengths = new float[Anim.AnimNames.Length];
        int _state = -1;
        float _upper;
        float _flash;
        Color _flashColor;
        float _opacity = 1f;
        Color _tint = Color.white;
        bool _hasFar, _far, _visible = true;

        public Rig(string poolKey, GameObject root, bool upperLayer)
        {
            PoolKey = poolKey;
            Root = root;
            Transform = root.transform;
            _renderers = root.GetComponentsInChildren<Renderer>(true);
            _materials = new Material[_renderers.Length];
            // Own material per renderer: keeps the SRP batcher, which property blocks would switch off.
            for (int i = 0; i < _renderers.Length; i++)
            {
                _materials[i] = _renderers[i].material;
                _materials[i].EnableKeyword("_SEE_THROUGH");
                _hasFar |= IsFar(_renderers[i]);
            }
            _animator = root.GetComponentInChildren<Animator>(true);
            if (_animator)
            {
                _animator.keepAnimatorStateOnDisable = false;
                _animator.applyRootMotion = false;
                _animator.cullingMode = AnimatorCullingMode.CullUpdateTransforms;
            }
            HasUpperLayer = upperLayer && _animator && _animator.layerCount > 1;
            _spine = FindDeep(Transform, "Spine");
            for (int i = 0; i < _lengths.Length; i++) _lengths[i] = -1f;
            Size = Measure();
            Refresh();
        }

        static bool IsFar(Renderer r) => r.name == FarName;

        // Chooses between the full and the simple model.
        public void SetDistance(float metres)
        {
            bool far = _hasFar && metres > (_far ? NearFrom : FarFrom);
            if (far == _far) return;
            _far = far;
            Refresh();
        }

        void Refresh()
        {
            foreach (var r in _renderers) r.enabled = _visible && (!_hasFar || IsFar(r) == _far);
        }

        // Called while the new object still stands at the origin with no rotation.
        Vector3 Measure()
        {
            if (_renderers.Length == 0) return Vector3.one;
            var b = _renderers[0].bounds;
            foreach (var r in _renderers) b.Encapsulate(r.bounds);
            return Vector3.Max(b.size, Vector3.one * 0.05f);
        }

        static int[] Hashes()
        {
            var h = new int[Anim.AnimNames.Length];
            for (int i = 0; i < h.Length; i++) h[i] = Animator.StringToHash(Anim.AnimNames[i]);
            return h;
        }

        public static Transform FindDeep(Transform t, string name)
        {
            if (t.name == name) return t;
            for (int i = 0; i < t.childCount; i++)
            {
                var found = FindDeep(t.GetChild(i), name);
                if (found) return found;
            }
            return null;
        }

        // ---- look

        public void ResetLook()
        {
            _state = -1;
            _upper = 0f;
            _flash = 0f;
            SetTint(Color.white);
            SetOpacity(1f);
            SetRim(DefaultRim);
            SetEdge(Color.clear);
            foreach (var m in _materials) m.SetColor(Flash, Color.clear);
            if (HasUpperLayer) _animator.SetLayerWeight(1, 0f);
        }

        public void Hit(Color color, float amount)
        {
            _flashColor = color;
            _flash = Mathf.Max(_flash, amount);
        }

        public void SetRim(Color rim)
        {
            foreach (var m in _materials) m.SetColor(Rim, rim);
        }

        public void SetTint(Color tint)
        {
            _tint = tint;
            foreach (var m in _materials) m.SetColor(BaseColor, Palette.Alpha(tint, _opacity));
        }

        // The rim of a playing card.
        public void SetEdge(Color edge)
        {
            foreach (var m in _materials) m.SetColor(Edge, edge);
        }

        // Below 1 the material switches to alpha blending (stealth, camera inside the player).
        public void SetOpacity(float a)
        {
            if (Mathf.Abs(a - _opacity) < 0.01f) return;
            bool blend = a < 0.99f;
            bool was = _opacity < 0.99f;
            _opacity = blend ? a : 1f;
            foreach (var m in _materials)
            {
                m.SetColor(BaseColor, Palette.Alpha(_tint, _opacity));
                if (blend == was) continue;
                m.SetFloat(SrcBlend, (float)(blend ? BlendMode.SrcAlpha : BlendMode.One));
                m.SetFloat(DstBlend, (float)(blend ? BlendMode.OneMinusSrcAlpha : BlendMode.Zero));
                m.SetFloat(ZWrite, blend ? 0f : 1f);
                m.renderQueue = blend ? (int)RenderQueue.Transparent : -1;
            }
            foreach (var r in _renderers) r.shadowCastingMode = blend ? ShadowCastingMode.Off : ShadowCastingMode.On;
        }

        public void SetVisible(bool visible)
        {
            _visible = visible;
            Refresh();
        }

        // ---- animation

        // Seconds, 0 when the model has no such clip.
        public float ClipLength(int anim)
        {
            if (_lengths[anim] < 0f) _lengths[anim] = FindLength(anim);
            return _lengths[anim];
        }

        float FindLength(int anim)
        {
            if (!_animator || !_animator.runtimeAnimatorController) return 0f;
            foreach (var clip in _animator.runtimeAnimatorController.animationClips)
                if (clip.name.EndsWith(Anim.AnimNames[anim], StringComparison.Ordinal)) return clip.length;
            return 0f;
        }

        // Continuous states: restarts only when the state changes.
        // `moveSpeed` scales the Run clip; below zero it plays backwards.
        public void Loop(int anim, float moveSpeed = 1f)
        {
            if (!_animator || !_animator.runtimeAnimatorController) return;
            _animator.SetFloat(MoveSpeed, moveSpeed);
            if (_state == anim) return;
            Cross(anim, 0, _state < 0 ? 0f : Fade);
            _state = anim;
        }

        // One-shot on the whole body. The next Loop call fades out of it.
        public void Action(int anim)
        {
            if (!_animator) return;
            Cross(anim, 0, 0.06f);
            _state = -2;
        }

        // One-shot on the upper body while the legs keep running.
        public void UpperAction(int anim)
        {
            if (!HasUpperLayer) return;
            Cross(anim, 1, _upper > 0.1f ? 0.05f : 0f);
        }

        // Shuffles the deck with both hands while the legs go on, in exactly `seconds`. False if the model cannot.
        public bool Reload(float seconds)
        {
            if (!HasUpperLayer || !_animator.isActiveAndEnabled || !_animator.HasState(1, ReloadState)) return false;
            _animator.SetFloat(ReloadSpeed, ReloadLength() / Mathf.Max(0.1f, seconds));
            _animator.CrossFadeInFixedTime(ReloadState, 0.08f, 1, 0f);
            return true;
        }
        static readonly int ReloadSpeed = Animator.StringToHash("ReloadSpeed");

        float ReloadLength()
        {
            foreach (var clip in _animator.runtimeAnimatorController.animationClips)
                if (clip.name.EndsWith("Reload", StringComparison.Ordinal)) return clip.length;
            return 1.4f;
        }

        public void SetUpperWeight(float goal, float dt)
        {
            if (!HasUpperLayer) return;
            _upper = Mathf.MoveTowards(_upper, goal, dt * 9f);
            _animator.SetLayerWeight(1, _upper);
        }

        void Cross(int anim, int layer, float fade)
        {
            if (!_animator.isActiveAndEnabled || !_animator.HasState(layer, States[anim])) return;
            if (fade <= 0f) _animator.Play(States[anim], layer, 0f);
            else _animator.CrossFadeInFixedTime(States[anim], fade, layer, 0f);
        }

        // After the animator has written its pose: turns the chest from the running direction to the aim.
        public void TwistSpine(float yawDegrees, float pitchDegrees)
        {
            if (!_spine || (Mathf.Abs(yawDegrees) < 0.5f && Mathf.Abs(pitchDegrees) < 0.5f)) return;
            var up = Vector3.up;
            _spine.rotation = Quaternion.AngleAxis(yawDegrees, up) * _spine.rotation;
            var side = Quaternion.AngleAxis(yawDegrees, up) * Transform.right;
            _spine.rotation = Quaternion.AngleAxis(pitchDegrees, side) * _spine.rotation;
        }

        public void Tick(float dt)
        {
            if (_flash <= 0f) return;
            _flash = Mathf.Max(0f, _flash - dt * 7f);
            _flashColor.a = _flash;
            foreach (var m in _materials) m.SetColor(Flash, _flashColor);
        }
    }
}
