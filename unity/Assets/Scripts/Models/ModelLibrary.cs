using System.Collections.Generic;
using UnityEngine;

namespace Game
{
    public sealed class StaticModel
    {
        public Mesh Near;
        public Mesh Far;
        public Material Material;
    }

    // Models by group and id, with pooling. A model that is missing becomes a loud magenta stand-in and one
    // console warning, so the game stays playable while artwork is still being made.
    public sealed class ModelLibrary
    {
        readonly Dictionary<string, ModelEntry> _entries = new Dictionary<string, ModelEntry>();
        readonly Dictionary<string, StaticModel> _static = new Dictionary<string, StaticModel>();
        readonly Dictionary<string, Stack<Rig>> _pool = new Dictionary<string, Stack<Rig>>();
        readonly HashSet<string> _reported = new HashSet<string>();
        readonly Material _placeholder;
        readonly Transform _poolRoot;

        public ModelLibrary(GameAssets assets, Transform poolRoot)
        {
            foreach (var e in assets.models) _entries[Key(e.group, e.id)] = e;
            _placeholder = assets.placeholder;
            _poolRoot = poolRoot;
        }

        static string Key(string group, string id) => ModelNames.Resolve(group + "/" + id);

        public bool Has(string group, string id) => _entries.ContainsKey(Key(group, id));

        // Meshes for instanced drawing.
        public StaticModel Static(string id)
        {
            if (_static.TryGetValue(id, out var model)) return model;
            var near = Find("props", id);
            _entries.TryGetValue(Key("props", id + "_lod1"), out var far);
            model = new StaticModel();
            if (near != null && near.mesh)
            {
                model.Near = near.mesh;
                model.Far = far != null && far.mesh ? far.mesh : near.mesh;
                model.Material = near.material;
            }
            else
            {
                model.Near = model.Far = Placeholder.Block();
                model.Material = _placeholder;
            }
            _static[id] = model;
            return model;
        }

        public Rig Rent(string group, string id, Transform parent)
        {
            string key = Key(group, id);
            Rig rig;
            if (_pool.TryGetValue(key, out var free) && free.Count > 0) rig = free.Pop();
            else rig = Create(group, id, key);
            rig.Transform.SetParent(parent, false);
            rig.Transform.localPosition = Vector3.zero;
            rig.Transform.localRotation = Quaternion.identity;
            rig.Transform.localScale = Vector3.one;
            rig.Root.SetActive(true);
            rig.ResetLook();
            return rig;
        }

        public void Return(Rig rig)
        {
            if (rig == null) return;
            rig.Root.SetActive(false);
            rig.Transform.SetParent(_poolRoot, false);
            if (!_pool.TryGetValue(rig.PoolKey, out var free)) _pool[rig.PoolKey] = free = new Stack<Rig>();
            free.Push(rig);
        }

        Rig Create(string group, string id, string key)
        {
            var e = Find(group, id);
            if (e != null && e.prefab) return new Rig(key, Object.Instantiate(e.prefab), e.upperLayer);
            if (e != null && e.mesh) return new Rig(key, Single(e), false);
            return new Rig(key, Placeholder.Create(group, id, _placeholder), false);
        }

        // A prop used as a thing of its own.
        static GameObject Single(ModelEntry e)
        {
            var go = new GameObject(e.id);
            go.AddComponent<MeshFilter>().sharedMesh = e.mesh;
            go.AddComponent<MeshRenderer>().sharedMaterial = e.material;
            return go;
        }

        ModelEntry Find(string group, string id)
        {
            string key = Key(group, id);
            if (_entries.TryGetValue(key, out var e)) return e;
            if (_reported.Add(key)) Debug.LogWarning($"Model '{key}' is missing, showing a placeholder.");
            return null;
        }
    }
}
