using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    // Draws every static prop with GPU instancing. Matrices are sorted by model and by 64 m map square,
    // so a frame only copies the runs of the squares that are close enough and in view.
    public sealed class PropRenderer
    {
        const float SquareSize = 64f;
        const int MaxBatch = 500; // about what a WebGL 2 uniform buffer holds

        sealed class Layer
        {
            public StaticModel Model;
            public Matrix4x4[] Instances;
            public int[] Start; // first instance of each square; one extra entry closes the last run
            public float DrawDistance;
            public Batch Close, Near, Far;
        }

        // Collects matrices and draws whenever the buffer is full.
        sealed class Batch
        {
            readonly Matrix4x4[] _buffer = new Matrix4x4[MaxBatch];
            readonly Mesh _mesh;
            RenderParams _params;
            int _count;

            public Batch(Mesh mesh, Material material, bool shadows)
            {
                _mesh = mesh;
                _params = new RenderParams(material)
                {
                    shadowCastingMode = shadows ? ShadowCastingMode.On : ShadowCastingMode.Off,
                    receiveShadows = true,
                    lightProbeUsage = LightProbeUsage.Off,
                    worldBounds = new Bounds(Vector3.zero, Vector3.one * 4000f),
                };
            }

            public void Add(Matrix4x4[] source, int from, int count)
            {
                while (count > 0)
                {
                    int n = Mathf.Min(count, MaxBatch - _count);
                    System.Array.Copy(source, from, _buffer, _count, n);
                    _count += n;
                    from += n;
                    count -= n;
                    if (_count == MaxBatch) Flush();
                }
            }

            public void Flush()
            {
                if (_count == 0) return;
                for (int s = 0; s < _mesh.subMeshCount; s++) Graphics.RenderMeshInstanced(_params, _mesh, s, _buffer, _count);
                _count = 0;
            }
        }

        readonly WorldData _world;
        readonly int _side;
        readonly Bounds[] _bounds;
        readonly float[] _distance;
        readonly bool[] _visible;
        readonly List<Layer> _layers = new List<Layer>();
        readonly Dictionary<Material, Material> _seeThrough = new Dictionary<Material, Material>();
        readonly Plane[] _frustum = new Plane[6];

        public float DistanceScale { get; set; } = 1f;

        public PropRenderer(WorldData world, ModelLibrary models)
        {
            _world = world;
            _side = Mathf.CeilToInt(world.Size / SquareSize);
            int squares = _side * _side;
            _bounds = new Bounds[squares];
            _distance = new float[squares];
            _visible = new bool[squares];
            for (int s = 0; s < squares; s++)
            {
                float x = -world.Half + (s % _side + 0.5f) * SquareSize, z = -world.Half + (s / _side + 0.5f) * SquareSize;
                _bounds[s] = new Bounds(new Vector3(x, 25f, z), new Vector3(SquareSize + 12f, 100f, SquareSize + 12f));
            }
            for (int type = 0; type < world.Meta.props.Length; type++) AddType(type, models);
        }

        void AddType(int type, ModelLibrary models)
        {
            var p = _world.Props;
            var start = new int[_side * _side + 1];
            int total = 0;
            for (int o = 0; o < p.Length; o += PropRow.Stride)
            {
                if ((int)p[o + PropRow.Type] != type) continue;
                start[SquareAt(p[o + PropRow.X], p[o + PropRow.Z]) + 1]++;
                total++;
            }
            if (total == 0) return;
            for (int s = 1; s < start.Length; s++) start[s] += start[s - 1];

            var instances = new Matrix4x4[total];
            var next = (int[])start.Clone();
            for (int o = 0; o < p.Length; o += PropRow.Stride)
            {
                if ((int)p[o + PropRow.Type] != type) continue;
                float x = p[o + PropRow.X], z = p[o + PropRow.Z];
                instances[next[SquareAt(x, z)]++] = Matrix4x4.TRS(
                    new Vector3(x, p[o + PropRow.Y], z),
                    Quaternion.Euler(0f, p[o + PropRow.Rot] * Mathf.Rad2Deg, 0f),
                    Vector3.one * p[o + PropRow.Scale]);
            }

            var model = models.Static(_world.Meta.props[type].model);
            float size = model.Near.bounds.size.magnitude;
            _layers.Add(new Layer
            {
                Model = model,
                Instances = instances,
                Start = start,
                DrawDistance = Mathf.Clamp(50f + size * 42f, 95f, 430f),
                Close = new Batch(model.Near, SeeThrough(model.Material), size > 1.2f),
                Near = new Batch(model.Near, model.Material, size > 1.2f),
                Far = new Batch(model.Far, model.Material, false),
            });
        }

        // The same look, but it dissolves where it would hide the player.
        Material SeeThrough(Material source)
        {
            if (_seeThrough.TryGetValue(source, out var copy)) return copy;
            copy = new Material(source);
            copy.EnableKeyword("_SEE_THROUGH");
            _seeThrough[source] = copy;
            return copy;
        }

        public void Dispose()
        {
            foreach (var copy in _seeThrough.Values) Object.Destroy(copy);
        }

        int SquareAt(float x, float z)
        {
            int i = Mathf.Clamp((int)((x + _world.Half) / SquareSize), 0, _side - 1);
            int j = Mathf.Clamp((int)((z + _world.Half) / SquareSize), 0, _side - 1);
            return j * _side + i;
        }

        public void Draw(Camera camera, float lodDistance)
        {
            GeometryUtility.CalculateFrustumPlanes(camera, _frustum);
            var eye = camera.transform.position;
            for (int s = 0; s < _bounds.Length; s++)
            {
                var c = _bounds[s].center;
                float dx = Mathf.Max(0f, Mathf.Abs(c.x - eye.x) - SquareSize * 0.5f);
                float dz = Mathf.Max(0f, Mathf.Abs(c.z - eye.z) - SquareSize * 0.5f);
                _distance[s] = Mathf.Sqrt(dx * dx + dz * dz);
                // Squares next to the camera stay in even when out of view: they still cast shadows into it.
                _visible[s] = _distance[s] < 1f || GeometryUtility.TestPlanesAABB(_frustum, _bounds[s]);
            }
            foreach (var layer in _layers)
            {
                float limit = layer.DrawDistance * DistanceScale;
                for (int s = 0; s < _visible.Length; s++)
                {
                    int count = layer.Start[s + 1] - layer.Start[s];
                    if (count == 0 || !_visible[s] || _distance[s] > limit) continue;
                    (_distance[s] < 8f ? layer.Close : _distance[s] < lodDistance ? layer.Near : layer.Far).Add(layer.Instances, layer.Start[s], count);
                }
                layer.Close.Flush();
                layer.Near.Flush();
                layer.Far.Flush();
            }
        }
    }
}
