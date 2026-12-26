using System;
using System.Collections.Generic;

namespace Game
{
    // All entities the server has told us about, and their views.
    public sealed class EntityStore
    {
        readonly Dictionary<int, Entity> _byId = new Dictionary<int, Entity>();
        readonly List<Entity> _list = new List<Entity>();
        readonly Stack<Entity> _free = new Stack<Entity>();
        readonly Dictionary<int, Stack<EntityView>> _freeViews = new Dictionary<int, Stack<EntityView>>();
        readonly Func<int, EntityView> _createView;

        public IReadOnlyList<Entity> All => _list;

        public EntityStore(Func<int, EntityView> createView)
        {
            _createView = createView;
        }

        public Entity Find(int id) => _byId.TryGetValue(id, out var e) ? e : null;

        public void Read(GameBridge b)
        {
            int tick = b.Header[SnapHeader.Tick];
            int count = b.Header[SnapHeader.Ents];
            for (int i = 0; i < count; i++)
            {
                int o = i * SnapField.Stride;
                int id = (int)b.Entities[o + SnapField.Id];
                if (!_byId.TryGetValue(id, out var e))
                {
                    e = _free.Count > 0 ? _free.Pop() : new Entity();
                    e.Reset(id);
                    _byId[id] = e;
                    _list.Add(e);
                }
                e.Read(b.Entities, o, tick);
            }
            int gone = b.Header[SnapHeader.Gone];
            for (int i = 0; i < gone; i++)
                if (_byId.TryGetValue(b.Gone[i], out var e)) e.GoneTick = tick;
        }

        // An entity leaves when the screen reaches the tick it was removed in,
        // so projectiles fly all the way to what they hit.
        public void Tick(SnapshotClock clock, float dt, int localId)
        {
            for (int i = _list.Count - 1; i >= 0; i--)
            {
                var e = _list[i];
                if (e.GoneTick >= 0 && clock.Tick >= e.GoneTick)
                {
                    Remove(i);
                    continue;
                }
                if (e.Id != localId) e.Interpolate(clock.Tick, clock.Newest, dt);
                if (e.View == null)
                {
                    e.View = RentView(e.Kind);
                    e.View?.Bind(e);
                }
                e.View?.Tick(dt);
            }
        }

        public void LateTick(float dt)
        {
            foreach (var e in _list) e.View?.LateTick(dt);
        }

        EntityView RentView(int kind)
        {
            if (_freeViews.TryGetValue(kind, out var free) && free.Count > 0) return free.Pop();
            return _createView(kind);
        }

        void Remove(int index)
        {
            var e = _list[index];
            if (e.View != null)
            {
                e.View.Unbind();
                if (!_freeViews.TryGetValue(e.Kind, out var free)) _freeViews[e.Kind] = free = new Stack<EntityView>();
                free.Push(e.View);
                e.View = null;
            }
            _byId.Remove(e.Id);
            _list[index] = _list[_list.Count - 1];
            _list.RemoveAt(_list.Count - 1);
            _free.Push(e);
        }

        public void Clear()
        {
            for (int i = _list.Count - 1; i >= 0; i--) Remove(i);
        }
    }
}
