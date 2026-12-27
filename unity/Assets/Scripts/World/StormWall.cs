using System;
using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    // The storm circle. Between `storm` messages the radius is worked out here from the time left.
    public sealed class StormWall
    {
        const int Segments = 96;
        const float Height = 160f;
        static readonly int StormCircle = Shader.PropertyToID("_StormCircle");
        static readonly int StormTint = Shader.PropertyToID("_StormTint");

        readonly Transform _wall;
        Vector3 _from, _to; // x, z, radius
        float _duration;

        public Vector3 Circle { get; private set; }
        public Vector3 NextCircle => _to;
        public bool Shrinking { get; private set; }
        public float TimeLeft { get; private set; }
        public int Phase { get; private set; }
        public bool Active { get; private set; }

        // In a pit the first circle lies on the wall around it: nothing to see until it moves.
        public bool Quiet { private get; set; }

        public event Action<StormWall> PhaseChanged;

        public StormWall(Material material, Transform parent)
        {
            var go = new GameObject("Storm wall");
            go.transform.SetParent(parent, false);
            go.AddComponent<MeshFilter>().sharedMesh = Cylinder();
            var r = go.AddComponent<MeshRenderer>();
            r.sharedMaterial = material;
            r.shadowCastingMode = ShadowCastingMode.Off;
            r.receiveShadows = false;
            _wall = go.transform;
            go.SetActive(false);
            Shader.SetGlobalVector(StormTint, Palette.Storm.linear);
            Shader.SetGlobalVector(StormCircle, Vector4.zero);
        }

        public void Apply(StormMsg m)
        {
            bool shrinking = m.state == "shrink";
            bool changed = !Active || m.phase != Phase || shrinking != Shrinking;
            Active = true;
            Phase = m.phase;
            Shrinking = shrinking;
            TimeLeft = _duration = Mathf.Max(0f, m.left);
            _from = new Vector3(m.x, m.z, m.r);
            _to = new Vector3(m.nx, m.nz, m.nr);
            Circle = _from;
            if (changed) PhaseChanged?.Invoke(this);
        }

        public void Tick(float dt)
        {
            if (!Active) return;
            TimeLeft = Mathf.Max(0f, TimeLeft - dt);
            if (Shrinking && _duration > 0f) Circle = Vector3.Lerp(_to, _from, TimeLeft / _duration);
            float r = Mathf.Max(0.05f, Circle.z);
            bool seen = !Quiet || Shrinking || Phase > 1; // the first phase is 1
            _wall.gameObject.SetActive(seen);
            _wall.localPosition = new Vector3(Circle.x, -12f, Circle.y);
            _wall.localScale = new Vector3(r, 1f, r);
            Shader.SetGlobalVector(StormCircle, new Vector4(Circle.x, Circle.y, Circle.z, seen ? 1f : 0f));
        }

        // Metres to the edge: positive inside the safe circle.
        public float Margin(Vector3 p)
        {
            float dx = p.x - Circle.x, dz = p.z - Circle.y;
            return Circle.z - Mathf.Sqrt(dx * dx + dz * dz);
        }

        public void Dispose() => Shader.SetGlobalVector(StormCircle, Vector4.zero);

        static Mesh Cylinder()
        {
            var v = new Vector3[(Segments + 1) * 2];
            var uv = new Vector2[v.Length];
            var t = new int[Segments * 6];
            for (int i = 0; i <= Segments; i++)
            {
                float a = i / (float)Segments, s = Mathf.Sin(a * Mathf.PI * 2f), c = Mathf.Cos(a * Mathf.PI * 2f);
                v[i * 2] = new Vector3(s, 0f, c);
                v[i * 2 + 1] = new Vector3(s, Height, c);
                uv[i * 2] = new Vector2(a, 0f);
                uv[i * 2 + 1] = new Vector2(a, 1f);
            }
            for (int i = 0, o = 0; i < Segments; i++)
            {
                int a = i * 2;
                t[o++] = a; t[o++] = a + 1; t[o++] = a + 2;
                t[o++] = a + 2; t[o++] = a + 1; t[o++] = a + 3;
            }
            var mesh = new Mesh { name = "Storm wall" };
            mesh.SetVertices(v);
            mesh.SetUVs(0, uv);
            mesh.SetTriangles(t, 0);
            mesh.bounds = new Bounds(new Vector3(0f, Height * 0.5f, 0f), new Vector3(2f, Height, 2f));
            return mesh;
        }
    }
}
