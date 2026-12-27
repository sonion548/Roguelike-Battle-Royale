using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    // Chunks thrown up by slams and shattering ice. Decoration only: they bounce on the height field and are
    // drawn with one instanced call. PhysX would need colliders for the whole terrain and every prop.
    public sealed class DebrisPool
    {
        const int Max = 160, MaxSpikes = 96;
        static readonly int ColorId = Shader.PropertyToID("_Color");

        struct Chunk { public Vector3 P, V, Axis; public float Angle, Spin, Size, Left; public Vector4 Color; public bool Card; }

        readonly Chunk[] _chunks = new Chunk[Max];
        readonly Matrix4x4[] _matrices = new Matrix4x4[Max];
        readonly Vector4[] _colors = new Vector4[Max];
        readonly MaterialPropertyBlock _block = new MaterialPropertyBlock();
        readonly Mesh _mesh = Placeholder.Block(), _rock = FxMeshes.Rock();
        readonly Matrix4x4[] _cards = new Matrix4x4[Max];
        readonly Vector4[] _cardColors = new Vector4[Max];
        readonly MaterialPropertyBlock _cardBlock = new MaterialPropertyBlock();
        RenderParams _cardParams;
        struct Spike { public Vector3 P; public Quaternion Turn; public float Height, Thick, Age, Life; public Vector4 Color; }

        readonly Spike[] _spikes = new Spike[MaxSpikes];
        readonly Matrix4x4[] _spikeMatrices = new Matrix4x4[MaxSpikes];
        readonly Vector4[] _spikeColors = new Vector4[MaxSpikes];
        readonly MaterialPropertyBlock _spikeBlock = new MaterialPropertyBlock();
        readonly Mesh _crystal = FxMeshes.Crystal();
        RenderParams _spikeParams;
        int _nextSpike;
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
            _spikeParams = _params;
            _spikeParams.matProps = _spikeBlock;
            _cardParams = _params;
            _cardParams.matProps = _cardBlock;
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

        // Crystals or rocks that shoot out of the ground in a ring, stand for `life` seconds and sink back. `lean` > 0: outwards, < 0: like a closing claw.
        public void Spikes(Vector3 p, int count, float radius, float height, Color color, float lean, float life)
        {
            for (int i = 0; i < count; i++)
            {
                float a = (i + Random.Range(-0.3f, 0.3f)) / count * Mathf.PI * 2f, far = radius * Random.Range(0.55f, 1f);
                var side = new Vector3(Mathf.Sin(a), 0f, Mathf.Cos(a));
                var at = p + side * far;
                float ground = _world.HeightAt(at.x, at.z);
                if (p.y - ground > 2f) continue; // in the air nothing grows
                at.y = Mathf.Abs(p.y - ground) < 2f ? ground - 0.05f : p.y;
                float h = height * Random.Range(0.6f, 1.1f);
                _spikes[_nextSpike] = new Spike
                {
                    P = at,
                    Turn = Quaternion.AngleAxis(lean * Random.Range(0.6f, 1.2f), Vector3.Cross(Vector3.up, side)) * Quaternion.Euler(0f, Random.value * 360f, 0f),
                    Height = h,
                    Thick = h * Random.Range(0.75f, 1.15f),
                    Life = life * Random.Range(0.8f, 1.1f),
                    Color = (color * Random.Range(0.82f, 1.15f)).linear,
                };
                _nextSpike = (_nextSpike + 1) % MaxSpikes;
            }
        }

        void DrawSpikes(float dt)
        {
            int n = 0;
            for (int i = 0; i < MaxSpikes; i++)
            {
                ref var s = ref _spikes[i];
                if (s.Life <= 0f) continue;
                s.Age += dt;
                if (s.Age >= s.Life)
                {
                    s.Life = 0f;
                    continue;
                }
                float up = Ease.OutCubic(Mathf.Clamp01(s.Age / 0.12f)) * Mathf.Clamp01((s.Life - s.Age) * 5f);
                _spikeMatrices[n] = Matrix4x4.TRS(s.P, s.Turn, new Vector3(s.Thick, Mathf.Max(0.01f, s.Height * up), s.Thick));
                _spikeColors[n++] = s.Color;
            }
            if (n == 0) return;
            _spikeBlock.SetVectorArray(ColorId, _spikeColors);
            Graphics.RenderMeshInstanced(_spikeParams, _crystal, 0, _spikeMatrices, n);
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
            DrawSpikes(dt);
            int n = 0, cards = 0;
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
                var turn = Quaternion.AngleAxis(c.Angle, c.Axis);
                if (c.Card)
                {
                    _cards[cards] = Matrix4x4.TRS(c.P, turn, new Vector3(s, s * 0.05f, s * 1.45f));
                    _cardColors[cards++] = c.Color;
                    continue;
                }
                _matrices[n] = Matrix4x4.TRS(c.P, turn, new Vector3(s, s * 0.85f, s * 1.3f));
                _colors[n++] = c.Color;
            }
            if (cards > 0)
            {
                _cardBlock.SetVectorArray(ColorId, _cardColors);
                Graphics.RenderMeshInstanced(_cardParams, _mesh, 0, _cards, cards);
            }
            if (n == 0) return;
            _block.SetVectorArray(ColorId, _colors);
            Graphics.RenderMeshInstanced(_params, _rock, 0, _matrices, n);
        }

        public void Clear()
        {
            for (int i = 0; i < Max; i++) _chunks[i].Left = 0f;
            for (int i = 0; i < MaxSpikes; i++) _spikes[i].Life = 0f;
        }
    }
}
