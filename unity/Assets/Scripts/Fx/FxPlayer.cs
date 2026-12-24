using UnityEngine;

namespace Game
{
    // Plays visual effects. Everything is pooled; callers never create objects.
    public sealed class FxPlayer
    {
        static readonly Color SmokeDark = new Color(0.16f, 0.13f, 0.13f, 0.5f);
        static readonly Color SmokeShadow = new Color(0.17f, 0.08f, 0.3f, 0.65f);
        static readonly Color SmokeFrost = new Color(0.85f, 0.96f, 1f, 0.45f);

        readonly ShapePool _rings, _slashes, _flashes;
        readonly BeamPool _beams;
        readonly Mesh _quad, _slashMesh, _ball;
        readonly WorldData _world;
        readonly AudioDirector _audio;
        readonly CameraShake _shake;

        public readonly Particles Particles;
        public readonly DebrisPool Debris;

        public FxPlayer(GameAssets assets, WorldData world, AudioDirector audio, CameraShake shake, Transform parent)
        {
            _world = world;
            _audio = audio;
            _shake = shake;
            _quad = FxMeshes.GroundQuad();
            _slashMesh = FxMeshes.Slash(150f);
            _ball = FxMeshes.Ball(8, 12);
            _rings = new ShapePool(assets.fxAdditive, 1f, "Rings", parent);
            _slashes = new ShapePool(assets.fxAdditive, 3f, "Slashes", parent);
            _flashes = new ShapePool(assets.fxAdditive, 5f, "Flashes", parent);
            _beams = new BeamPool(assets.fxAdditive, parent);
            Particles = new Particles(assets, parent);
            Debris = new DebrisPool(assets, world);
        }

        // One `fx` event from the server.
        public void Play(string id, Vector3 from, Vector3 to, float size)
        {
            var def = FxTable.Get(id);
            if (def.Sound != Sfx.None) _audio.Play(def.Sound, from);
            if (def.Shake > 0f) _shake.AddAt(from, def.Shake, 26f);
            float r = Mathf.Clamp(size, 0.5f, 20f);
            var line = to - from;
            switch (def.Shape)
            {
                case FxShape.Burst: Burst(from, r, def.Color, def.Element); break;
                case FxShape.Swing: Slash(from, line, r, def.Color); break;
                case FxShape.Muzzle: Muzzle(from, line, def.Color); break;
                case FxShape.Cone: Cone(from, line, r, def.Color, def.Element); break;
                case FxShape.Line: Beam(from, to, Mathf.Clamp(size, 0.08f, 0.8f), def.Color); break;
                case FxShape.Lightning: Lightning(from, to, def.Color); break;
                case FxShape.Trail: Streak(from, to, def.Color); break;
                case FxShape.Aura: Aura(line.sqrMagnitude > 0.5f ? to : from, def.Color); break;
                case FxShape.Pillar: Pillar(from, def.Color); break;
                case FxShape.Dust: Particles.Skirt(Ground(from), 12, 3.5f, 0.4f, Palette.Alpha(def.Color, 0.5f), 0.9f, 0.7f); break;
                case FxShape.Telegraph: Ring(Ground(from), r * 1.05f, r, def.Color, 0.6f); break;
            }
        }

        public void Tick(float dt)
        {
            _rings.Tick(dt);
            _slashes.Tick(dt);
            _flashes.Tick(dt);
            _beams.Tick(dt);
            Debris.Tick(dt);
        }

        public void Clear()
        {
            _rings.Clear();
            _slashes.Clear();
            _flashes.Clear();
            _beams.Clear();
            Particles.Clear();
            Debris.Clear();
        }

        // Snaps points near the terrain onto it, a little above so rings do not flicker.
        Vector3 Ground(Vector3 p)
        {
            float h = _world.HeightAt(p.x, p.z);
            if (p.y - h < 2f) p.y = h;
            p.y += 0.08f;
            return p;
        }

        // ---- shapes

        void Burst(Vector3 p, float r, Color c, Element element)
        {
            _flashes.Show(_ball, p, Quaternion.identity, r * 0.2f, r * 0.62f, Palette.Alpha(Color.Lerp(c, Color.white, 0.55f), 0.9f), 0.16f);
            Ring(Ground(p), r * 0.25f, r * 1.05f, c, 0.38f);
            int n = Mathf.Clamp(Mathf.RoundToInt(6f + r * 3f), 8, 30);
            var P = Particles;
            switch (element)
            {
                case Element.Fire:
                    P.Burst(Puff.Flame, p, n, r * 2.6f, r * 0.25f, c, 0.9f + r * 0.22f, 0.5f, 1.5f);
                    P.Burst(Puff.Flame, p, n / 2, r * 1.4f, r * 0.15f, Palette.Shock, 0.7f + r * 0.16f, 0.32f, 1f);
                    P.Burst(Puff.Spark, p, n, r * 3.5f + 4f, 0.1f, Palette.Shock, 0.12f, 0.8f, 4f);
                    P.Burst(Puff.Smoke, p, n / 3, r * 1.1f, r * 0.3f, SmokeDark, 0.9f + r * 0.28f, 1.1f, 1.8f);
                    break;
                case Element.Frost:
                    P.Burst(Puff.Smoke, p, n / 2, r * 1.5f, r * 0.2f, SmokeFrost, 0.8f + r * 0.2f, 0.9f);
                    P.Burst(Puff.Spark, p, n, r * 3f + 2f, 0.1f, c, 0.16f, 0.6f, 3f);
                    Debris.Throw(p, n / 3, r, Palette.Frost, 0.8f);
                    break;
                case Element.Water:
                    P.Burst(Puff.Glow, p, n, r * 2.4f, r * 0.2f, c, 0.4f + r * 0.08f, 0.5f, 3f);
                    P.Burst(Puff.Spark, p, n + 6, r * 2f + 3f, r * 0.2f, Palette.Foam, 0.13f, 0.7f, 5f);
                    P.Skirt(Ground(p), n / 2, r * 1.8f, r * 0.3f, Palette.Alpha(Palette.Foam, 0.4f), 0.6f + r * 0.1f, 0.6f);
                    break;
                case Element.Shadow:
                    P.Burst(Puff.Smoke, p, n / 2, r * 1.5f, r * 0.2f, SmokeShadow, 0.8f + r * 0.25f, 0.9f, 0.5f);
                    P.Burst(Puff.Flame, p, n, r * 2.2f, r * 0.2f, c, 0.6f + r * 0.15f, 0.55f, 0.6f);
                    break;
                case Element.Shock:
                    P.Burst(Puff.Spark, p, n + 8, r * 4f + 6f, 0.1f, c, 0.13f, 0.35f, 1f);
                    for (int i = 0; i < 4; i++)
                        Lightning(p, Ground(p + Quaternion.Euler(0f, i * 90f + Random.value * 60f, 0f) * Vector3.forward * r), c);
                    break;
                case Element.Poison:
                    P.Burst(Puff.Smoke, p, n / 2, r * 1.2f, r * 0.2f, Palette.Alpha(c * 0.75f, 0.5f), 0.7f + r * 0.2f, 1f, 0.6f);
                    P.Burst(Puff.Glow, p, n, r * 2f, r * 0.2f, c, 0.28f, 0.6f, 3f);
                    break;
                case Element.Earth:
                    P.Skirt(Ground(p), n, r * 1.9f, r * 0.35f, Palette.Alpha(Palette.Dust, 0.6f), 0.7f + r * 0.2f, 0.9f);
                    Debris.Throw(p, Mathf.Min(10, n / 2), r, Palette.Cliff, 1f);
                    break;
                default:
                    P.Burst(Puff.Glow, p, n, r * 3f, r * 0.2f, c, 0.35f + r * 0.1f, 0.45f, 1f);
                    P.Burst(Puff.Spark, p, n, r * 4f + 3f, 0.1f, c, 0.12f, 0.6f, 3f);
                    break;
            }
        }

        public void Ring(Vector3 p, float from, float to, Color c, float life)
        {
            _rings.Show(_quad, p, Quaternion.identity, from, to, Palette.Alpha(c, 0.9f), life);
        }

        void Slash(Vector3 p, Vector3 dir, float range, Color c)
        {
            if (dir.sqrMagnitude < 0.001f) dir = Vector3.forward;
            var look = Quaternion.LookRotation(dir) * Quaternion.AngleAxis(Random.Range(-24f, 24f), Vector3.forward);
            _slashes.Show(_slashMesh, p, look, range * 0.75f, range, Palette.Alpha(c, 0.75f), 0.2f, 70f);
            _slashes.Show(_slashMesh, p, look, range * 0.68f, range * 0.92f, new Color(1f, 1f, 1f, 0.5f), 0.12f, 70f);
        }

        void Muzzle(Vector3 p, Vector3 dir, Color c)
        {
            dir = dir.normalized;
            var tip = p + dir * 0.4f;
            _flashes.Show(_ball, tip, Quaternion.identity, 0.28f, 0.06f, Palette.Alpha(c, 0.9f), 0.08f);
            for (int i = 0; i < 5; i++) Particles.Emit(Puff.Spark, tip, dir * Random.Range(4f, 11f) + Random.insideUnitSphere * 2f, c, 0.08f, 0.2f);
            Particles.Emit(Puff.Smoke, tip, dir * 2f + Vector3.up * 0.6f, new Color(0.8f, 0.8f, 0.8f, 0.25f), 0.35f, 0.4f);
        }

        void Cone(Vector3 p, Vector3 dir, float range, Color c, Element element)
        {
            dir = dir.normalized;
            var kind = element == Element.Fire ? Puff.Flame : Puff.Glow;
            int n = Mathf.CeilToInt(20 * Particles.Density);
            for (int i = 0; i < n; i++)
            {
                var v = (dir + Random.insideUnitSphere * 0.32f) * (range * Random.Range(1.7f, 3f));
                Particles.Emit(kind, p + dir * 0.6f, v, Color.Lerp(c, Palette.Shock, Random.value * 0.4f), Random.Range(0.6f, 1.3f), Random.Range(0.28f, 0.55f));
            }
        }

        void Beam(Vector3 from, Vector3 to, float width, Color c)
        {
            _beams.Show(from, to, c, width * 1.7f, 0.12f);
            _beams.Show(from, to, Color.white, width * 0.5f, 0.09f);
            Particles.Burst(Puff.Spark, to, 3, 5f, 0.05f, c, 0.08f, 0.25f);
        }

        void Lightning(Vector3 from, Vector3 to, Color c)
        {
            float jag = Mathf.Min(0.6f, Vector3.Distance(from, to) * 0.08f);
            _beams.Show(from, to, c, 0.28f, 0.22f, jag);
            _beams.Show(from, to, Color.white, 0.1f, 0.16f, jag * 0.8f);
            Particles.Burst(Puff.Spark, to, 5, 6f, 0.1f, c, 0.09f, 0.3f);
        }

        void Streak(Vector3 from, Vector3 to, Color c)
        {
            int n = Mathf.CeilToInt(9 * Particles.Density);
            for (int i = 0; i < n; i++)
                Particles.Emit(Puff.Glow, Vector3.Lerp(from, to, i / (float)n) + Random.insideUnitSphere * 0.5f, Vector3.up * 0.5f, Palette.Alpha(c, 0.7f), 0.55f, 0.35f);
            Particles.Skirt(Ground(from), 6, 2.5f, 0.2f, Palette.Alpha(Palette.Dust, 0.4f), 0.6f, 0.5f);
        }

        void Aura(Vector3 p, Color c)
        {
            Ring(p + Vector3.up * 0.1f, 0.4f, 1.5f, c, 0.4f);
            int n = Mathf.CeilToInt(12 * Particles.Density);
            for (int i = 0; i < n; i++)
            {
                float a = i / (float)n * Mathf.PI * 2f;
                var side = new Vector3(Mathf.Sin(a), 0f, Mathf.Cos(a)) * 0.7f;
                Particles.Emit(Puff.Glow, p + side + Vector3.up * Random.value, Vector3.up * Random.Range(1f, 2.8f), c, 0.24f, 0.75f);
            }
        }

        void Pillar(Vector3 p, Color c)
        {
            _beams.Show(p, p + Vector3.up * 9f, Palette.Alpha(c, 0.7f), 1.8f, 0.7f);
            _beams.Show(p, p + Vector3.up * 9f, Palette.Alpha(Color.white, 0.6f), 0.5f, 0.5f);
            Aura(p, c);
            Ring(Ground(p), 0.5f, 3f, c, 0.6f);
        }

        // Spark and flash where a hit landed.
        public void HitSpark(Vector3 p, Color c, bool crit)
        {
            Particles.Burst(Puff.Spark, p, crit ? 9 : 4, crit ? 9f : 6f, 0.05f, c, crit ? 0.13f : 0.09f, 0.3f);
            _flashes.Show(_ball, p, Quaternion.identity, crit ? 0.4f : 0.2f, 0.05f, Palette.Alpha(crit ? Palette.Gold : c, 0.9f), 0.1f);
        }

        // Coins or motes that fly up out of something.
        public void Fountain(Vector3 p, Color c, int count)
        {
            for (int i = 0; i < count; i++)
                Particles.Emit(Puff.Spark, p, new Vector3(Random.Range(-2f, 2f), Random.Range(4f, 8f), Random.Range(-2f, 2f)), c, 0.14f, Random.Range(0.6f, 1f));
        }
    }
}
