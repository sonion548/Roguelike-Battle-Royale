using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    public enum TelegraphShape { Circle, Strip, Wedge }

    // Warning areas on the ground before a monster's blow lands, draped over the terrain.
    public sealed class TelegraphPool
    {
        const int Cells = 18;
        const float Hold = 0.12f, FadeOut = 0.18f;
        static readonly int Shape = Shader.PropertyToID("_Shape");
        static readonly int Reach = Shader.PropertyToID("_Reach");
        static readonly int Width = Shader.PropertyToID("_Width");
        static readonly int Fill = Shader.PropertyToID("_Fill");
        static readonly int Alpha = Shader.PropertyToID("_Alpha");

        sealed class Item
        {
            public GameObject Object;
            public Mesh Mesh;
            public Material Material;
            public float Age, Seconds;
        }

        readonly Material _source;
        readonly WorldData _world;
        readonly Transform _parent;
        readonly List<Item> _live = new List<Item>();
        readonly Stack<Item> _free = new Stack<Item>();
        readonly Vector3[] _vertices = new Vector3[(Cells + 1) * (Cells + 1)];
        readonly Vector2[] _uv = new Vector2[(Cells + 1) * (Cells + 1)];
        static int[] _triangles;

        public TelegraphPool(Material source, WorldData world, Transform parent)
        {
            _source = source;
            _world = world;
            _parent = new GameObject("Telegraphs").transform;
            _parent.SetParent(parent, false);
        }

        // reach = radius, or length of a strip. width = half width of a strip in metres, half angle of a wedge in radians.
        // The fill arrives at the edge after `seconds`.
        public void Show(TelegraphShape shape, Vector3 at, Vector3 forward, float reach, float width, float seconds)
        {
            var i = _free.Count > 0 ? _free.Pop() : Create();
            i.Age = 0f;
            i.Seconds = seconds;
            i.Material.SetFloat(Shape, (float)shape);
            i.Material.SetFloat(Reach, reach);
            i.Material.SetFloat(Width, width);
            i.Object.transform.position = at;
            bool strip = shape == TelegraphShape.Strip;
            float side = strip ? width : reach;
            Drape(i.Mesh, at, forward, new Rect(-side, strip ? -width : -reach, side * 2f, strip ? reach + width * 2f : reach * 2f));
            i.Object.SetActive(true);
            Apply(i);
            _live.Add(i);
        }

        void Drape(Mesh mesh, Vector3 at, Vector3 forward, Rect area)
        {
            forward.y = 0f;
            forward = forward.sqrMagnitude > 0.0001f ? forward.normalized : Vector3.forward;
            var right = new Vector3(forward.z, 0f, -forward.x);
            for (int a = 0, o = 0; a <= Cells; a++)
            for (int b = 0; b <= Cells; b++, o++)
            {
                var uv = new Vector2(area.x + area.width * b / Cells, area.y + area.height * a / Cells);
                var p = right * uv.x + forward * uv.y;
                float y = _world.HeightAt(at.x + p.x, at.z + p.z) - at.y;
                p.y = (y < -2.5f ? 0f : y) + 0.12f; // flat on a roof, as in ZoneView
                _vertices[o] = p;
                _uv[o] = uv;
            }
            mesh.SetVertices(_vertices);
            mesh.SetUVs(0, _uv);
            if (mesh.GetIndexCount(0) == 0) mesh.SetTriangles(_triangles ??= Grid(), 0);
            mesh.RecalculateBounds();
        }

        static int[] Grid()
        {
            var t = new int[Cells * Cells * 6];
            for (int a = 0, o = 0; a < Cells; a++)
            for (int b = 0; b < Cells; b++)
            {
                int i = a * (Cells + 1) + b, j = i + Cells + 1;
                t[o++] = i; t[o++] = j; t[o++] = i + 1;
                t[o++] = i + 1; t[o++] = j; t[o++] = j + 1;
            }
            return t;
        }

        Item Create()
        {
            var i = new Item { Object = new GameObject("Telegraph"), Mesh = new Mesh { name = "Telegraph", hideFlags = HideFlags.DontSave }, Material = new Material(_source) };
            i.Mesh.MarkDynamic();
            i.Object.transform.SetParent(_parent, false);
            i.Object.AddComponent<MeshFilter>().sharedMesh = i.Mesh;
            var r = i.Object.AddComponent<MeshRenderer>();
            r.sharedMaterial = i.Material;
            r.shadowCastingMode = ShadowCastingMode.Off;
            r.receiveShadows = false;
            return i;
        }

        public void Tick(float dt)
        {
            for (int n = _live.Count - 1; n >= 0; n--)
            {
                var i = _live[n];
                i.Age += dt;
                if (i.Age < i.Seconds + Hold + FadeOut)
                {
                    Apply(i);
                    continue;
                }
                i.Object.SetActive(false);
                _live[n] = _live[_live.Count - 1];
                _live.RemoveAt(_live.Count - 1);
                _free.Push(i);
            }
        }

        static void Apply(Item i)
        {
            i.Material.SetFloat(Fill, Mathf.Clamp01(i.Age / i.Seconds));
            float appear = Mathf.Clamp01(i.Age / 0.08f), gone = Mathf.Clamp01((i.Seconds + Hold + FadeOut - i.Age) / FadeOut);
            i.Material.SetFloat(Alpha, appear * gone);
        }

        public void Clear() => Tick(1000f);
    }
}
