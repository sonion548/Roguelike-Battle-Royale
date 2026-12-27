using UnityEngine;

namespace Game
{
    // Plays visual effects. Everything is pooled; callers never create objects.
    public sealed class FxPlayer
    {
        static readonly Color SmokeDark = new Color(0.16f, 0.13f, 0.13f, 0.5f);
        static readonly Color Scorch = new Color(0.07f, 0.05f, 0.05f, 0.8f);
        static readonly Color Churned = new Color(0.27f, 0.19f, 0.13f, 0.75f);
        static readonly Color Rime = new Color(0.86f, 0.96f, 1f, 0.75f);
        static readonly Color Damp = new Color(0.1f, 0.3f, 0.4f, 0.45f);
        static readonly Color Gloom = new Color(0.13f, 0.05f, 0.25f, 0.65f);
        static readonly Color SmokeShadow = new Color(0.17f, 0.08f, 0.3f, 0.65f);
        static readonly Color SmokeFrost = new Color(0.85f, 0.96f, 1f, 0.45f);

        readonly ShapePool _marks, _rings, _slashes, _flashes;
        readonly BeamPool _beams;
        readonly TelegraphPool _telegraphs;
        readonly IEffectRenderer _authored;
        readonly Mesh _quad, _slashMesh, _ball;
        readonly WorldData _world;
        readonly AudioDirector _audio;
        readonly CameraShake _shake;
        readonly Transform _eye;
        readonly GameSettings _settings;

        public readonly Particles Particles;
        public readonly DebrisPool Debris;

        public FxPlayer(GameAssets assets, WorldData world, AudioDirector audio, CameraShake shake, Transform eye, Transform parent, GameSettings settings)
        {
            _settings = settings;
            _eye = eye;
            _world = world;
            _audio = audio;
            _shake = shake;
            _quad = FxMeshes.GroundQuad();
            _slashMesh = FxMeshes.Slash(150f);
            _ball = FxMeshes.Ball(8, 12);
            _marks = new ShapePool(assets.fxBlend, 6f, 1f, "Marks", parent);
            _rings = new ShapePool(assets.fxBlend, 1f, 1.8f, "Rings", parent);
            _slashes = new ShapePool(assets.fxBlend, 3f, 1.9f, "Slashes", parent);
            _flashes = new ShapePool(assets.fxAdditive, 5f, 2f, "Flashes", parent);
            _beams = new BeamPool(assets.fxAdditive, parent);
            _telegraphs = new TelegraphPool(assets.telegraph, world, parent);
            Particles = new Particles(assets, parent);
            Debris = new DebrisPool(assets, world);
            _authored = new AuthoredEffects(assets.effects);
        }

        // One `fx` event from the server. `seconds`: how long a warning lasts until the blow lands.
        public void Play(string id, Vector3 from, Vector3 to, float size, float seconds = 0.8f)
        {
            _age = 0f;
            if (_hold > 0f) Speed = 0.12f;
            var def = FxTable.Get(id);
            if (def.Sound != Sfx.None) _audio.Play(def.Sound, from);
            if (def.Shake > 0f) _shake.AddAt(from, def.Shake, 26f);
            float r = Mathf.Clamp(size, 0.5f, 20f);
            var line = to - from;
            var at = def.Shape == FxShape.Aura && line.sqrMagnitude > 0.5f ? to : from;
            var facing = line.sqrMagnitude > 0.01f ? Quaternion.LookRotation(line) : Quaternion.identity;
            if (_authored.Play(id, at, def.Shape == FxShape.Pillar ? Quaternion.identity : facing, def.Shape == FxShape.Burst ? r : 1f)) return;
            switch (def.Shape)
            {
                case FxShape.Burst: Burst(from, r, def.Color, def.Element); break;
                case FxShape.Reap: Reap(from, r, def.Color); break;
                case FxShape.Swing: Slash(from, line, r, def.Color); break;
                case FxShape.Muzzle: Muzzle(from, line, def.Color); break;
                case FxShape.Cone: Cone(from, line, r, def.Color, def.Element); break;
                case FxShape.Line: Beam(from, to, Mathf.Clamp(size, 0.08f, 0.8f), def.Color); break;
                case FxShape.Lightning: Lightning(from, to, def.Color); break;
                case FxShape.Trail: Streak(from, to, def.Color); break;
                case FxShape.Aura: Aura(at, def.Color); break;
                case FxShape.Pillar: Pillar(from, def.Color); break;
                case FxShape.Dust: Particles.Skirt(Ground(from), 12, 3.5f, 0.4f, Palette.Alpha(def.Color, 0.5f), 0.9f, 0.7f); break;
                case FxShape.Telegraph: _telegraphs.Show(TelegraphShape.Circle, to, Vector3.forward, r, 0f, seconds); break;
                case FxShape.Strip: _telegraphs.Show(TelegraphShape.Strip, from, line, line.magnitude, size, seconds); break;
                case FxShape.Wedge: _telegraphs.Show(TelegraphShape.Wedge, from, line, line.magnitude, size * 0.5f * Mathf.Deg2Rad, seconds); break;
                case FxShape.Cards: Debris.Cards(from, 9, def.Color); break;
                case FxShape.Glint: Glint(from, def.Color); break;
                case FxShape.Opening: Opening(from, def.Color, Mathf.Max(0.3f, size)); break;
                case FxShape.Reach: Ring(from, r, r, Palette.Alpha(def.Color, 0.55f), 1.05f); break;
                case FxShape.Dome: Dome(from, r, def.Color); break;
                case FxShape.BloodTrail: BloodTrail(from, to, def.Color, size); break;
                case FxShape.Clank: Clank(from + Vector3.up * (id == "interrupt" ? 1.1f : 0f), def.Color); break;
            }
        }

        // 1 = normal; less is slow motion, for looking at an effect.
        public float Speed
        {
            set
            {
                _speed = value;
                Particles.SetSpeed(value);
                _authored.SetSpeed(value);
            }
        }
        float _speed = 1f, _hold, _age;

        // For looking at an effect: slow motion until it is this old, then it stands still. 0 = off.
        public void HoldAt(float seconds)
        {
            _hold = seconds;
            _age = 0f;
        }

        public void Tick(float dt)
        {
            dt *= _speed;
            _age += dt;
            if (_hold > 0f && _age >= _hold) Speed = 0f;
            _marks.Tick(dt);
            _rings.Tick(dt);
            _slashes.Tick(dt);
            _flashes.Tick(dt);
            _beams.Tick(dt);
            _telegraphs.Tick(dt);
            Debris.Tick(dt);
        }

        public void Clear()
        {
            _marks.Clear();
            _rings.Clear();
            _slashes.Clear();
            _flashes.Clear();
            _beams.Clear();
            _telegraphs.Clear();
            Particles.Clear();
            _authored.Clear();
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
            // Only a spark in the middle: the ring shows how far it reaches. It must never hide the fight, least of all up close.
            float seen = _settings.ReduceFlashes ? 0f : Mathf.Clamp01((Vector3.Distance(_eye.position, p) - 3f) / 5f);
            if (seen > 0f)
                _flashes.Show(_ball, p, Quaternion.identity, Mathf.Min(r * 0.1f, 0.5f), Mathf.Min(r * 0.25f, 1.2f), Palette.Alpha(Color.Lerp(c, Color.white, 0.2f), 0.45f * seen), 0.1f);
            Ring(p, r * 0.25f, r * 1.05f, c, 0.38f);
            int n = Mathf.Clamp(Mathf.RoundToInt(6f + r * 3f), 8, 30);
            var P = Particles;
            switch (element)
            {
                case Element.Fire:
                    Mark(p, r * 0.95f, Scorch, 6f);
                    P.Burst(Puff.Smoke, p, n / 2, r * 1.3f, r * 0.3f, SmokeDark, 0.9f + r * 0.3f, 1.5f, 2.4f);
                    P.Burst(Puff.Flame, p, n + 6, r * 2.8f, r * 0.3f, Palette.FireCore, 0.9f + r * 0.34f, 0.62f, 1.6f);
                    P.Burst(Puff.Flame, p, n / 2, r * 1.1f, r * 0.2f, Palette.FireCore, 0.8f + r * 0.4f, 0.8f, 3.2f);
                    P.Burst(Puff.Glow, p, 4, r * 0.6f, r * 0.2f, c, r * 1.1f, 0.28f);
                    P.Burst(Puff.Spark, p, n, r * 3.5f + 4f, 0.1f, Palette.Shock, 0.12f, 0.9f, 4f);
                    if (r > 1.5f) Debris.Throw(p, n / 4, r, SmokeDark, 0.7f);
                    break;
                case Element.Frost:
                    Mark(p, r, Rime, 3f);
                    P.Skirt(Ground(p), n / 2, r * 1.6f, r * 0.3f, Palette.Alpha(SmokeFrost, 0.45f), 0.6f + r * 0.12f, 0.8f);
                    Debris.Spikes(p, Mathf.Clamp(4 + Mathf.RoundToInt(r * 2f), 5, 14), r * 0.8f, 0.5f + r * 0.28f, Color.Lerp(Palette.Frost, Color.white, 0.25f), 28f, 1.1f);
                    P.Burst(Puff.Spark, p, n, r * 3f + 2f, 0.1f, c, 0.16f, 0.6f, 3f);
                    P.Burst(Puff.Wisp, p, n / 2, r * 2.4f, r * 0.2f, Color.Lerp(c, Color.white, 0.4f), 0.5f + r * 0.16f, 0.4f, 0.8f);
                    Debris.Throw(p, n / 4, r, Palette.Frost, 0.8f);
                    break;
                case Element.Water:
                    Mark(p, r * 0.9f, Damp, 2.5f);
                    P.Burst(Puff.Wisp, p, n, r * 2f, r * 0.2f, c, 0.6f + r * 0.2f, 0.5f, 3.4f);
                    Ring(p, r * 0.1f, r * 0.7f, Palette.Foam, 0.55f);
                    P.Burst(Puff.Spark, p, n + 6, r * 2f + 3f, r * 0.2f, Palette.Foam, 0.13f, 0.7f, 5f);
                    P.Skirt(Ground(p), n / 2, r * 1.8f, r * 0.3f, Palette.Alpha(Palette.Foam, 0.4f), 0.6f + r * 0.1f, 0.6f);
                    break;
                case Element.Shadow:
                    Mark(p, r * 0.9f, Gloom, 2.5f);
                    P.Skirt(Ground(p), n / 2, r * 1.3f, r * 0.4f, Palette.Alpha(SmokeShadow, 0.55f), 0.6f + r * 0.14f, 0.8f);
                    Debris.Spikes(p, Mathf.Clamp(4 + Mathf.RoundToInt(r * 1.6f), 5, 12), r * 0.85f, 0.6f + r * 0.32f, Color.Lerp(Palette.Shadow, Color.black, 0.45f), -38f, 0.6f); // claws that close
                    P.Burst(Puff.Wisp, p, n / 2, r * 2.2f, r * 0.2f, c, 0.4f + r * 0.12f, 0.45f, 1.4f);
                    P.Burst(Puff.Spark, p, n, r * 2.6f + 2f, 0.1f, c, 0.13f, 0.5f, 2f);
                    break;
                case Element.Shock:
                    Mark(p, r * 0.6f, Scorch, 2.5f);
                    P.Burst(Puff.Glow, p, 5, r * 0.8f, r * 0.2f, c, r * 0.9f, 0.25f);
                    P.Burst(Puff.Spark, p, n + 8, r * 4f + 6f, 0.1f, c, 0.13f, 0.35f, 1f);
                    for (int i = 0; i < 4; i++)
                        Lightning(p, Ground(p + Quaternion.Euler(0f, i * 90f + Random.value * 60f, 0f) * Vector3.forward * r), c);
                    break;
                case Element.Poison:
                    Mark(p, r * 0.85f, Palette.Alpha(c * 0.7f, 0.6f), 2.5f);
                    P.Burst(Puff.Smoke, p, n / 3, r * 1.2f, r * 0.2f, Palette.Alpha(c * 0.75f, 0.4f), 0.6f + r * 0.15f, 0.9f, 0.6f);
                    P.Burst(Puff.Wisp, p, n / 2, r * 1.8f, r * 0.2f, c, 0.4f + r * 0.12f, 0.55f, 2.6f);
                    P.Burst(Puff.Glow, p, n, r * 2f, r * 0.2f, c, 0.28f, 0.6f, 3f);
                    break;
                case Element.Earth:
                    Mark(p, r * 0.9f, Churned, 5f);
                    P.Skirt(Ground(p), n + 6, r * 1.9f, r * 0.35f, Palette.Alpha(Palette.Dust, 0.65f), 0.7f + r * 0.2f, 0.9f);
                    P.Burst(Puff.Smoke, p, n / 3, r * 0.9f, r * 0.2f, Palette.Alpha(Palette.Cliff, 0.6f), 0.6f + r * 0.2f, 0.8f, 3f);
                    Debris.Throw(p, Mathf.Min(16, n), r, Palette.Cliff, 1.25f);
                    if (r > 1.8f) Debris.Spikes(p, Mathf.Clamp(Mathf.RoundToInt(r * 2.4f), 5, 14), r * 0.95f, 0.3f + r * 0.16f, Palette.Cliff, 34f, 0.9f);
                    break;
                default:
                    P.Burst(Puff.Glow, p, n, r * 3f, r * 0.2f, c, 0.35f + r * 0.1f, 0.45f, 1f);
                    P.Burst(Puff.Spark, p, n, r * 4f + 3f, 0.1f, c, 0.12f, 0.6f, 3f);
                    break;
            }
        }

        public void Ring(Vector3 p, float from, float to, Color c, float life)
        {
            _rings.Show(_quad, Ground(p), Lie(p, to), from, to, Palette.Alpha(c, 0.9f * c.a), life);
        }

        // What an impact leaves on the ground for a few seconds.
        void Mark(Vector3 p, float radius, Color c, float life)
        {
            if (p.y - _world.HeightAt(p.x, p.z) > 2f) return;
            _marks.Show(_quad, Ground(p), Lie(p, radius) * Quaternion.Euler(0f, Random.value * 360f, 0f), radius * 0.8f, radius, c, life);
        }

        // Turns something flat so that it lies on the slope below it.
        Quaternion Lie(Vector3 p, float radius)
        {
            float h = _world.HeightAt(p.x, p.z);
            if (p.y - h > 2f) return Quaternion.identity;
            float d = Mathf.Clamp(radius, 1f, 4f);
            var normal = new Vector3(_world.HeightAt(p.x - d, p.z) - _world.HeightAt(p.x + d, p.z), 2f * d, _world.HeightAt(p.x, p.z - d) - _world.HeightAt(p.x, p.z + d));
            return Quaternion.FromToRotation(Vector3.up, normal);
        }

        void Slash(Vector3 p, Vector3 dir, float range, Color c)
        {
            if (dir.sqrMagnitude < 0.001f) dir = Vector3.forward;
            var look = Quaternion.LookRotation(dir) * Quaternion.AngleAxis(Random.Range(-24f, 24f), Vector3.forward);
            _slashes.Show(_slashMesh, p, look, range * 0.75f, range, Palette.Alpha(c, 0.8f), 0.2f, 75f);
            _slashes.Show(_slashMesh, p, look, range * 0.68f, range * 0.92f, new Color(1f, 1f, 1f, 0.6f), 0.13f, 75f);
        }

        // A finishing blow: two cuts crossed over the victim, always facing the player.
        void Reap(Vector3 p, float r, Color c)
        {
            p.y += 1f;
            float s = Mathf.Clamp(r, 1f, 2.2f);
            for (int i = -1; i <= 1; i += 2)
            {
                var cut = (_eye.right * i + _eye.up * 0.9f) * s;
                _beams.Show(p - cut, p + cut, c, 0.34f, 0.32f);
                _beams.Show(p - cut * 0.9f, p + cut * 0.9f, Color.white, 0.1f, 0.2f);
            }
            Ring(p, r * 0.4f, r * 1.2f, c, 0.4f);
            Particles.Burst(Puff.Spark, p, 14, 8f, 0.1f, c, 0.14f, 0.5f, 4f);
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
            bool fire = element == Element.Fire;
            if (!fire) // a fan of blades: three thin arcs one behind the other, and sparks
            {
                var look = Quaternion.LookRotation(dir);
                for (int i = 0; i < 3; i++) _slashes.Show(_slashMesh, p, look * Quaternion.AngleAxis(i * 9f - 9f, Vector3.forward), range * (0.3f + 0.2f * i), range * (0.55f + 0.22f * i), Palette.Alpha(i == 1 ? Color.white : c, 0.7f), 0.2f + 0.05f * i, 40f);
                for (int i = 0; i < 12; i++) Particles.Emit(Puff.Spark, p + dir, (dir + Random.insideUnitSphere * 0.5f) * (range * Random.Range(1.5f, 3f)), c, 0.09f, 0.28f);
                return;
            }
            int n = Mathf.CeilToInt(28 * Particles.Density);
            for (int i = 0; i < n; i++)
            {
                var v = (dir + Random.insideUnitSphere * 0.32f) * (range * Random.Range(1.7f, 3f));
                Particles.Emit(fire ? Puff.Flame : Puff.Wisp, p + dir * 0.6f, v, fire ? Palette.FireCore : c, Random.Range(0.8f, 1.7f), Random.Range(0.32f, 0.62f));
                if (fire && i % 4 == 0) Particles.Emit(Puff.Spark, p + dir, v * 1.3f, Palette.Shock, 0.1f, 0.5f);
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
            Ring(p, 0.4f, 1.5f, c, 0.4f);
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
            Ring(p, 0.5f, 3f, c, 0.6f);
        }

        // The eye of a monster that is about to strike: a sharp cross of light.
        void Glint(Vector3 p, Color c)
        {
            var side = _eye.right;
            _beams.Show(p - side * 1.3f, p + side * 1.3f, c, 0.22f, 0.3f);
            _beams.Show(p - Vector3.up * 0.6f, p + Vector3.up * 0.6f, c, 0.16f, 0.24f);
            _beams.Show(p - side * 0.7f, p + side * 0.7f, Color.white, 0.09f, 0.2f);
            _flashes.Show(_ball, p, Quaternion.identity, 0.3f, 0.06f, Palette.Alpha(Color.white, 0.9f), 0.2f);
        }

        // A chest being worked on: the ring closes when the lid opens.
        void Opening(Vector3 p, Color c, float seconds)
        {
            Ring(p, 2.4f, 0.7f, c, seconds);
            for (int i = 0; i < 12; i++)
            {
                float a = i / 12f * Mathf.PI * 2f;
                Particles.Emit(Puff.Glow, p + new Vector3(Mathf.Sin(a), 0.2f, Mathf.Cos(a)), Vector3.up * 0.9f, c, 0.2f, seconds);
            }
        }

        void Dome(Vector3 p, float r, Color c)
        {
            _flashes.Show(_ball, p, Quaternion.identity, r * 0.3f, r, Palette.Alpha(c, 0.28f), 0.7f);
            Ring(p, r * 0.3f, r, c, 1f);
            int n = Mathf.CeilToInt(26 * Particles.Density);
            for (int i = 0; i < n; i++)
            {
                var d = Random.onUnitSphere;
                d.y = Mathf.Abs(d.y);
                Particles.Emit(Puff.Spark, p + d * r * Random.Range(0.6f, 1f), Vector3.down * 0.6f, c, 0.16f, 1f);
            }
        }

        // Drops on the ground and a thin line above them, so that the way can be followed through grass.
        void BloodTrail(Vector3 from, Vector3 to, Color c, float seconds)
        {
            float length = Vector3.Distance(from, to);
            int n = Mathf.Clamp(Mathf.CeilToInt(length / 1.1f), 1, 14);
            for (int i = 0; i < n; i++) Mark(Vector3.Lerp(from, to, (i + 0.5f) / n) + Vector3.up * 0.05f, Random.Range(0.7f, 1f), Palette.Alpha(c, 1f), seconds);
            _beams.Show(from + Vector3.up * 0.35f, to + Vector3.up * 0.35f, Palette.Alpha(c, 1f), 0.3f, seconds);
        }

        // Metal on metal: a short hard ring facing the camera, and sparks.
        void Clank(Vector3 p, Color c)
        {
            _rings.Show(_quad, p, _eye.rotation * Quaternion.Euler(-90f, 0f, 0f), 0.35f, 1.1f, Palette.Alpha(c, 0.9f), 0.25f);
            Particles.Burst(Puff.Spark, p, 10, 7f, 0.1f, Color.Lerp(c, Palette.Shock, 0.4f), 0.13f, 0.35f, 5f);
            _flashes.Show(_ball, p, Quaternion.identity, 0.45f, 0.1f, Palette.Alpha(Color.white, 0.8f), 0.1f);
        }

        // A column of light over something worth walking to. Lasts when it is shown again after half its life.
        public void Shaft(Vector3 p, float height, Color c, float life)
        {
            _beams.Show(p, p + Vector3.up * height, Palette.Alpha(c, 0.45f), 1f, life);
            _beams.Show(p, p + Vector3.up * height, Palette.Alpha(Color.white, 0.25f), 0.2f, life);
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
