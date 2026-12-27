using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    // Pool of short-lived meshes (rings, slashes, flashes) that scale and fade by themselves.
    public sealed class ShapePool
    {
        static readonly int ColorId = Shader.PropertyToID("_Color");

        sealed class Item
        {
            public Transform Transform;
            public MeshRenderer Renderer;
            public MeshFilter Filter;
            public Material Material;
            public Color Color;
            public float Age, Life, From, To, Spin;
            public Quaternion Rotation;
            public Vector3 At, Move;
        }

        readonly Material _source;
        readonly Transform _parent;
        readonly List<Item> _live = new List<Item>();
        readonly Stack<Item> _free = new Stack<Item>();
        readonly float _shape, _boost;
        public int Queue; // added to the render queue: -1 lies under the others

        public ShapePool(Material source, float shape, float boost, string name, Transform parent)
        {
            _source = source;
            _shape = shape;
            _boost = boost;
            _parent = new GameObject(name).transform;
            _parent.SetParent(parent, false);
        }

        // Grows from scale `from` to `to` while fading out; `spin` degrees are turned and `move` metres are gone on the way.
        public void Show(Mesh mesh, Vector3 position, Quaternion rotation, float from, float to, Color color, float life, float spin = 0f, Vector3 move = default)
        {
            var i = _free.Count > 0 ? _free.Pop() : Create();
            i.Filter.sharedMesh = mesh;
            i.At = position;
            i.Move = move;
            i.Rotation = rotation;
            i.Spin = spin;
            i.Color = color;
            i.Age = 0f;
            i.Life = life;
            i.From = from;
            i.To = to;
            i.Renderer.enabled = true;
            Apply(i);
            _live.Add(i);
        }

        Item Create()
        {
            var go = new GameObject("Shape");
            go.transform.SetParent(_parent, false);
            var i = new Item { Transform = go.transform, Filter = go.AddComponent<MeshFilter>(), Renderer = go.AddComponent<MeshRenderer>() };
            i.Material = new Material(_source);
            i.Material.SetFloat("_Shape", _shape);
            i.Material.renderQueue = _source.renderQueue + Queue;
            i.Material.SetFloat("_Boost", _boost);
            i.Renderer.sharedMaterial = i.Material;
            i.Renderer.shadowCastingMode = ShadowCastingMode.Off;
            i.Renderer.receiveShadows = false;
            return i;
        }

        public void Tick(float dt)
        {
            for (int n = _live.Count - 1; n >= 0; n--)
            {
                var i = _live[n];
                i.Age += dt;
                if (i.Age < i.Life)
                {
                    Apply(i);
                    continue;
                }
                i.Renderer.enabled = false;
                _live[n] = _live[_live.Count - 1];
                _live.RemoveAt(_live.Count - 1);
                _free.Push(i);
            }
        }

        static void Apply(Item i)
        {
            float t = i.Age / i.Life, k = Ease.OutCubic(t);
            i.Transform.position = i.At + i.Move * k;
            i.Transform.localScale = Vector3.one * Mathf.Lerp(i.From, i.To, k);
            i.Transform.rotation = i.Spin == 0f ? i.Rotation : i.Rotation * Quaternion.AngleAxis(i.Spin * (k - 0.5f), Vector3.up);
            i.Material.SetColor(ColorId, Palette.Alpha(i.Color, i.Color.a * (1f - t * t)));
        }

        public void Clear() => Tick(1000f);
    }
}
