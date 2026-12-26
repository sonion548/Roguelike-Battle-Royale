using Cysharp.Threading.Tasks;
using UnityEngine;

namespace Game
{
    // The live backdrop of the menus: the chosen character somewhere on an island, looking out over it.
    public sealed class MenuStage
    {
        const string Map = "island";
        const double Seed = 4242;

        readonly Services _s;
        readonly Transform _root;
        WorldScene _world;
        Rig _rig;
        string _shown = "";
        Vector3 _spot;
        float _yaw;
        float _turn = 200f, _spin, _gesture = 4f, _offset = 0.9f, _offsetGoal = 0.9f, _distance = 5f, _distanceGoal = 5f, _time, _holding;
        bool _loading, _active;

        public MenuStage(Services services)
        {
            _s = services;
            _root = new GameObject("Menu stage").transform;
        }

        // `side` shifts the character across the screen, in metres to the right of the middle.
        public void Frame(float side, float distance)
        {
            _offsetGoal = side;
            _distanceGoal = distance;
        }

        public async UniTask Open()
        {
            _active = true;
            _root.gameObject.SetActive(true);
            if (_world != null || _loading) return;
            _loading = true;
            _world = await WorldScene.Load(_s, Map, Seed, _root, null);
            _loading = false;
            FindSpot(_world.Data);
            if (!_active) Close();
            else Place();
        }

        // Frees the island: matches use another one, and the page can only hold one at a time.
        public void Close()
        {
            _active = false;
            if (_loading) return;
            _world?.Dispose();
            _world = null;
            _s.Models.Return(_rig);
            _rig = null;
            _root.gameObject.SetActive(false);
        }

        // Level ground above its surroundings, with the sun on the character's face and a wide view behind him.
        void FindSpot(WorldData w)
        {
            const int step = 24;
            float bestScore = float.MinValue;
            var sun = _s.Sun.transform.forward;
            for (int r = step; r < w.Half * 0.8f; r += step)
            for (int a = 0; a < 360; a += 1440 / r + 4)
            {
                float x = Mathf.Sin(a * Mathf.Deg2Rad) * r, z = Mathf.Cos(a * Mathf.Deg2Rad) * r;
                float h = w.HeightAt(x, z);
                int biome = w.BiomeAt(x, z);
                if (h < w.WaterLevel + 5f || biome != Biome.Plains && biome != Biome.Forest && biome != Biome.Highland) continue;
                float slope = Mathf.Abs(w.HeightAt(x + 3f, z) - w.HeightAt(x - 3f, z)) + Mathf.Abs(w.HeightAt(x, z + 3f) - w.HeightAt(x, z - 3f));
                if (slope > 2f) continue;
                float ground = -slope * 2f - Crowding(w, x, z) * 1.5f + Mathf.Min(h, 30f) * 0.05f;
                for (int yaw = 0; yaw < 360; yaw += 24)
                {
                    float facing = Mathf.Sin(yaw * Mathf.Deg2Rad) * sun.x + Mathf.Cos(yaw * Mathf.Deg2Rad) * sun.z;
                    if (facing < 0.1f) continue;
                    float score = ground + View(w, x, h + 1.6f, z, yaw);
                    if (score <= bestScore) continue;
                    bestScore = score;
                    _spot = new Vector3(x, h, z);
                    _yaw = yaw;
                }
            }
        }

        // Good: the land falls away nearby, and water and hills lie further out. Bad: a slope that fills the picture.
        static float View(WorldData w, float x, float y, float z, float yaw)
        {
            float score = 0f;
            for (int side = -24; side <= 24; side += 16)
            {
                float a = (yaw + side) * Mathf.Deg2Rad, dx = Mathf.Sin(a), dz = Mathf.Cos(a), top = -1f;
                bool water = false;
                for (float d = 8f; d < 360f; d *= 1.22f)
                {
                    float px = x + dx * d, pz = z + dz * d;
                    if (Mathf.Abs(px) > w.Half || Mathf.Abs(pz) > w.Half) break;
                    float h = w.HeightAt(px, pz);
                    water |= d > 60f && h < w.WaterLevel;
                    top = Mathf.Max(top, (Mathf.Max(h, w.WaterLevel) - y) / d);
                }
                score -= Mathf.Abs(top - 0.07f) * 16f;
                if (water) score += 0.8f;
            }
            return score;
        }

        // Tall things near the spot or between it and the camera are in the way.
        static float Crowding(WorldData w, float x, float z)
        {
            float sum = 0f;
            for (int i = 0; i < w.PropCount; i++)
            {
                int o = i * PropRow.Stride;
                string type = w.Meta.props[(int)w.Props[o + PropRow.Type]].type;
                if (type == "grass" || type == "flower") continue;
                float dx = w.Props[o + PropRow.X] - x, dz = w.Props[o + PropRow.Z] - z;
                float d = dx * dx + dz * dz;
                if (d < 64f) sum += 1f - d / 64f;
            }
            return sum;
        }

        public void Show(string charId)
        {
            if (charId == _shown && _rig != null) return;
            _shown = charId;
            if (_world != null) Place();
        }

        void Place()
        {
            if (string.IsNullOrEmpty(_shown)) return;
            _s.Models.Return(_rig);
            _rig = _s.Models.Rent("characters", _shown, _root);
            _gesture = 0.6f;
        }

        public void Spin(float degrees) => _spin -= degrees;

        public void Tick(float dt)
        {
            if (_world == null || !_active) return;
            _time += dt;
            _turn += _spin * Ease.Damp(12f, dt);
            _spin -= _spin * Ease.Damp(12f, dt);
            _offset = Mathf.Lerp(_offset, _offsetGoal, Ease.Damp(5f, dt));
            _distance = Mathf.Lerp(_distance, _distanceGoal, Ease.Damp(5f, dt));
            float yaw = _yaw + Mathf.Sin(_time * 0.13f) * 1.5f;
            var look = Quaternion.Euler(4f + Mathf.Sin(_time * 0.2f) * 0.4f, yaw, 0f);
            var focus = _spot + Vector3.up * 1.05f;
            var eye = focus - look * Vector3.forward * _distance - look * Vector3.right * _offset;
            eye.y = Mathf.Max(eye.y, _world.Data.HeightAt(eye.x, eye.z) + 0.4f);
            _s.Camera.transform.SetPositionAndRotation(eye, look);
            _s.Camera.fieldOfView = 36f;
            if (_rig == null) return;
            _rig.Transform.SetPositionAndRotation(_spot, Quaternion.Euler(0f, yaw + _turn, 0f));
            _gesture -= dt;
            if (_gesture <= 0f)
            {
                _gesture = 11f;
                _rig.Loop(Anim.Idle);
                _rig.Action(Anim.Cast);
                _holding = _rig.ClipLength(Anim.Cast);
            }
            _holding -= dt;
            if (_holding <= 0f) _rig.Loop(Anim.Idle);
            _rig.Tick(dt);
        }

        public void Draw()
        {
            if (_world != null && _active) _world.Draw(_s.Camera);
        }
    }
}
