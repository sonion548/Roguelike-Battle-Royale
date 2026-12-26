using System.Collections.Generic;
using UnityEngine;

namespace Game
{
    // The chests on the map: shows the near ones and swings their lids open.
    public sealed class ChestField
    {
        const float ShowDistance = 160f;
        const float OpenSeconds = 0.5f;
        const float OpenAngle = -108f;
        const int Legendary = 2;
        static readonly Color LegendaryLight = Palette.Hex("#FFB53D");
        static readonly string[] ModelIds = { "chest_small", "chest_large", "chest_legendary" };

        public sealed class Chest
        {
            public int Id, Type;
            public Vector3 Position;
            public Quaternion Rotation;
            public bool Open;
            internal Rig Rig;
            internal Transform Lid;
            internal Quaternion LidRest;
            internal float Swing; // 0 closed, 1 open
        }

        readonly List<Chest> _all = new List<Chest>();
        readonly Dictionary<int, Chest> _byId = new Dictionary<int, Chest>();
        readonly ModelLibrary _models;
        readonly Transform _parent;
        int _next;
        float _glow;

        public FxPlayer Fx { private get; set; }

        public ChestField(WorldData w, ModelLibrary models, Transform parent)
        {
            _models = models;
            _parent = parent;
            for (int o = 0; o < w.Chests.Length; o += ChestRow.Stride)
            {
                var c = new Chest
                {
                    Id = (int)w.Chests[o + ChestRow.Id],
                    Type = Mathf.Clamp((int)w.Chests[o + ChestRow.Type], 0, ModelIds.Length - 1),
                    Position = new Vector3(w.Chests[o + ChestRow.X], w.Chests[o + ChestRow.Y], w.Chests[o + ChestRow.Z]),
                    Rotation = Quaternion.Euler(0f, w.Chests[o + ChestRow.Rot] * Mathf.Rad2Deg, 0f),
                };
                _all.Add(c);
                _byId[c.Id] = c;
            }
        }

        public IReadOnlyList<Chest> All => _all;

        // Returns the chest, or null for an unknown id. `instant` skips the lid animation (late join).
        public Chest Open(int id, bool instant)
        {
            if (!_byId.TryGetValue(id, out var c)) return null;
            c.Open = true;
            if (instant)
            {
                c.Swing = 1f;
                PoseLid(c);
            }
            return c;
        }

        // Late in a match the server fills chests again: whatever it no longer lists as opened gets its lid back.
        public void CloseAllBut(ICollection<int> open)
        {
            foreach (var c in _all)
            {
                if (!c.Open || open.Contains(c.Id)) continue;
                c.Open = false;
                c.Swing = 0f;
                if (c.Rig != null) PoseLid(c);
            }
        }

        public Chest NearestClosed(Vector3 p, float range)
        {
            Chest best = null;
            float bestSqr = range * range;
            foreach (var c in _all)
            {
                if (c.Open) continue;
                float d = (c.Position - p).sqrMagnitude;
                if (d >= bestSqr) continue;
                bestSqr = d;
                best = c;
            }
            return best;
        }

        public void Tick(Vector3 eye, float dt)
        {
            // Checking a few per frame is plenty: nobody crosses the show distance in a second.
            for (int i = 0; i < 12 && _all.Count > 0; i++)
            {
                _next = (_next + 1) % _all.Count;
                UpdateVisibility(_all[_next], eye);
            }
            Glow(dt);
            foreach (var c in _all)
            {
                if (!c.Open || c.Swing >= 1f || c.Rig == null) continue;
                c.Swing = Mathf.Min(1f, c.Swing + dt / OpenSeconds);
                PoseLid(c);
            }
        }

        // Legendary chests stand in an orange light. Violet, the colour of their wood, means epic elsewhere.
        void Glow(float dt)
        {
            _glow -= dt;
            if (_glow > 0f) return;
            _glow = 0.3f;
            foreach (var c in _all)
            {
                if (c.Type != Legendary || c.Open || c.Rig == null) continue;
                Fx.Shaft(c.Position, 9f, LegendaryLight, 0.6f);
                Fx.Ring(c.Position + Vector3.up * 0.1f, 1.5f, 1.5f, LegendaryLight, 0.6f);
                var side = Random.insideUnitCircle * 1.1f;
                Fx.Particles.Emit(Puff.Glow, c.Position + new Vector3(side.x, 0.3f, side.y), Vector3.up * 1.4f, LegendaryLight, 0.24f, 1.4f);
            }
        }

        void UpdateVisibility(Chest c, Vector3 eye)
        {
            float d = (c.Position - eye).sqrMagnitude;
            if (c.Rig == null && d < ShowDistance * ShowDistance)
            {
                c.Rig = _models.Rent("chests", ModelIds[c.Type], _parent);
                c.Rig.Transform.localPosition = c.Position;
                c.Rig.Transform.localRotation = c.Rotation;
                if (c.Type == Legendary) c.Rig.SetRim(LegendaryLight);
                c.Lid = FindLid(c.Rig.Transform);
                if (c.Lid) c.LidRest = c.Lid.localRotation;
                PoseLid(c);
            }
            else if (c.Rig != null && d > ShowDistance * ShowDistance * 1.2f) Hide(c);
        }

        void Hide(Chest c)
        {
            if (c.Rig == null) return;
            if (c.Lid) c.Lid.localRotation = c.LidRest;
            _models.Return(c.Rig);
            c.Rig = null;
            c.Lid = null;
        }

        static void PoseLid(Chest c)
        {
            if (!c.Lid) return;
            c.Lid.localRotation = c.LidRest * Quaternion.Euler(OpenAngle * Ease.OutBack(c.Swing), 0f, 0f);
        }

        static Transform FindLid(Transform t)
        {
            if (t.name.IndexOf("lid", System.StringComparison.OrdinalIgnoreCase) >= 0) return t;
            for (int i = 0; i < t.childCount; i++)
            {
                var found = FindLid(t.GetChild(i));
                if (found) return found;
            }
            return null;
        }

        public void Dispose()
        {
            foreach (var c in _all) Hide(c);
        }
    }
}
