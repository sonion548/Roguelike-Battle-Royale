using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    // Chunks thrown up by slams and shattering ice. Decoration only: they bounce on the height field and are
    // drawn with one instanced call. PhysX would need colliders for the whole terrain and every prop.
    public sealed class DebrisPool
    {
        const int Max = 160;
        static readonly int ColorId = Shader.PropertyToID("_Color");

        struct Chunk { public Vector3 P, V, Axis; public float Angle, Spin, Size, Left; public Vector4 Color; public bool Card; }

        readonly Chunk[] _chunks = new Chunk[Max];
        readonly Matrix4x4[] _matrices = new Matrix4x4[Max];
        readonly Vector4[] _colors = new Vector4[Max];
        readonly MaterialPropertyBlock _block = new MaterialPropertyBlock();
        readonly Mesh _mesh = Placeholder.Block();
        readonly WorldData _world;
        RenderParams _params;
        int _next;

        public DebrisPool(GameAssets assets, WorldData world)
        {
            _world = world;
            _params = new RenderParams(assets.debris)
            {
                shadowCastingMode = ShadowCastingMode.Off,
                receiveShadows = true,
                worldBounds = new Bounds(Vector3.zero, Vector3.one * 4000f),
                matProps = _block,
            };
        }

        public void Throw(Vector3 p, int count, float radius, Color color, float size)
        {
            for (int i = 0; i < count; i++)
            {
                var side = Random.insideUnitCircle;
                _chunks[_next] = new Chunk
                {
                    P = p + new Vector3(side.x, 0.1f, side.y) * (radius * 0.4f),
                    V = new Vector3(side.x * (3f + radius), Random.Range(4f, 8.5f), side.y * (3f + radius)),
                    Axis = Random.onUnitSphere,
                    Spin = Random.Range(200f, 700f),
                    Size = size * Random.Range(0.1f, 0.3f),
                    Left = Random.Range(0.9f, 1.6f),
                    Color = (color * Random.Range(0.75f, 1.15f)).linear,
                };
                _next = (_next + 1) % Max;
            }
        }

        // Playing cards that fly up and flutter down.
        public void Cards(Vector3 p, int count, Color color)
        {
            for (int i = 0; i < count; i++)
            {
                float a = (i + Random.value) / count * Mathf.PI * 2f;
                _chunks[_next] = new Chunk
                {
                    P = p,
                    V = new Vector3(Mathf.Sin(a) * 1.8f, Random.Range(4f, 6f), Mathf.Cos(a) * 1.8f),
                    Axis = Random.onUnitSphere,
                    Spin = Random.Range(400f, 900f),
                    Size = 0.24f,
                    Left = Random.Range(0.8f, 1.2f),
                    Color = (i % 3 == 0 ? Palette.Blood : color).linear,
                    Card = true,
                };
                _next = (_next + 1) % Max;
            }
        }

        public void Tick(float dt)
        {
            int n = 0;
            for (int i = 0; i < Max; i++)
            {
                ref var c = ref _chunks[i];
                if (c.Left <= 0f) continue;
                c.Left -= dt;
                c.V.y = c.Card ? Mathf.Max(-2.2f, c.V.y - 14f * dt) : c.V.y - 22f * dt; // a card sails down
                c.P += c.V * dt;
                c.Angle += c.Spin * dt;
                float ground = _world.HeightAt(c.P.x, c.P.z);
                if (c.P.y < ground)
                {
                    c.P.y = ground;
                    c.V = new Vector3(c.V.x * 0.5f, -c.V.y * 0.35f, c.V.z * 0.5f);
                    c.Spin *= 0.5f;
                }
                float s = c.Size * Mathf.Clamp01(c.Left * 4f);
                _matrices[n] = Matrix4x4.TRS(c.P, Quaternion.AngleAxis(c.Angle, c.Axis), c.Card ? new Vector3(s, s * 0.05f, s * 1.45f) : new Vector3(s, s * 0.8f, s * 1.2f));
                _colors[n++] = c.Color;
            }
            if (n == 0) return;
            _block.SetVectorArray(ColorId, _colors);
            Graphics.RenderMeshInstanced(_params, _mesh, 0, _matrices, n);
        }

        public void Clear()
        {
            for (int i = 0; i < Max; i++) _chunks[i].Left = 0f;
        }
    }
}
