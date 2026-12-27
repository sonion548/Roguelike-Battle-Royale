using UnityEngine;

namespace Game
{
    // Plays visual effects. Everything is pooled; callers never create objects.
    public sealed class FxPlayer
    {
        static readonly Color SmokeDark = new Color(0.16f, 0.13f, 0.13f, 0.5f);
        static readonly Color Scorch = new Color(0.07f, 0.05f, 0.05f, 0.8f);
        static readonly Color Volt = new Color(0.62f, 0.36f, 1f);
        static readonly Color Churned = new Color(0.27f, 0.19f, 0.13f, 0.75f);
        static readonly Color Rime = new Color(0.86f, 0.96f, 1f, 0.75f);
        static readonly Color Damp = new Color(0.1f, 0.3f, 0.4f, 0.45f);
        static readonly Color Gloom = new Color(0.13f, 0.05f, 0.25f, 0.65f);
        static readonly Color SmokeShadow = new Color(0.17f, 0.08f, 0.3f, 0.65f);
        static readonly Color SmokeFrost = new Color(0.85f, 0.96f, 1f, 0.45f);

        readonly ShapePool _marks, _rings, _slashes, _orbs, _flashes, _flames, _puffs, _burning, _solids;
        readonly BeamPool _beams;
        readonly TelegraphPool _telegraphs;
        readonly IEffectRenderer _authored;
        readonly Mesh _quad, _slashMesh, _gustMesh, _ball, _plate, _card, _fan, _fanRim, _chevron, _double, _cross, _shield;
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
            _gustMesh = FxMeshes.Gust(76f, 0.26f);
            _ball = FxMeshes.Ball(8, 12);
            _plate = FxMeshes.Plate(0f);
            _fan = FxMeshes.Fan(40f);
            _fanRim = FxMeshes.FanRim(40f, 0.028f);
            _chevron = FxMeshes.Chevron();
            _double = FxMeshes.Double();
            _cross = FxMeshes.Cross();
            _shield = FxMeshes.Shield();
            _card = FxMeshes.Plate(-0.5f);
            _marks = new ShapePool(assets.fxBlend, 6f, 1f, "Marks", parent);
            _rings = new ShapePool(assets.fxBlend, 1f, 1.8f, "Rings", parent);
            _flames = new ShapePool(assets.fxBlend, 8f, 1.12f, "Flames", parent);
            _burning = new ShapePool(assets.fxBlend, 10f, 1.15f, "Burning ground", parent) { Queue = -1 };
            _solids = new ShapePool(assets.fxBlend, 3f, 1.25f, "Solids", parent) { Queue = 1 };
            _puffs = new ShapePool(assets.fxBlend, 9f, 1.25f, "Puffs", parent);
            _orbs = new ShapePool(assets.fxBlend, 5f, 1.3f, "Orbs", parent);
            _slashes = new ShapePool(assets.fxBlend, 7f, 1.5f, "Slashes", parent);
            _flashes = new ShapePool(assets.fxAdditive, 5f, 2f, "Flashes", parent);
            _beams = new BeamPool(assets.fxAdditive, assets.fxBlend, parent);
            _telegraphs = new TelegraphPool(assets.telegraph, world, parent);
            Particles = new Particles(assets, parent);
            Debris = new DebrisPool(assets, world);
            _authored = new AuthoredEffects(assets.effects);
        }

        // One `fx` event from the server. `seconds`: how long a warning lasts until the blow lands.
        public void Play(string id, Vector3 from, Vector3 to, float size, float seconds = 0.8f, Color? tint = null)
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
                case FxShape.Swing: Slash(from, line, r, tint ?? def.Color); break;
                case FxShape.Muzzle: Muzzle(from, line, def.Color); break;
                case FxShape.Cone: Cone(from, line, r, def.Color, def.Element); break;
                case FxShape.Line when id == "pull": Haul(from, to, size, def.Color); break;
                case FxShape.Line: Beam(from, to, Mathf.Clamp(size, 0.08f, 0.8f), def.Color); break;
                case FxShape.Lightning: Lightning(from, to, def.Color); break;
                case FxShape.Trail: Streak(from, to, def.Color); break;
                case FxShape.Aura: Aura(at, def.Color, id == "heal" ? _cross : id == "buff" ? _double : id == "barrier" || id == "block" ? _shield : null); break;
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
            _slashes.Tick(dt); _orbs.Tick(dt); _flames.Tick(dt); _puffs.Tick(dt); _burning.Tick(dt); _solids.Tick(dt);
            _flashes.Tick(dt);
            _beams.Tick(dt);
            _telegraphs.Tick(dt);
            Debris.Tick(dt);
        }

        public void Clear()
        {
            _marks.Clear();
            _rings.Clear();
            _slashes.Clear(); _orbs.Clear(); _flames.Clear(); _puffs.Clear(); _burning.Clear(); _solids.Clear();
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
                    Crown(p, r, 1.1f, Palette.Fire, Palette.Gold, 0.42f, 0f);
                    P.Burst(Puff.Flame, p, n + 6, r * 3.2f, r * 0.3f, Palette.FireCore, 0.6f + r * 0.2f, 0.5f, 1.6f);
                    P.Burst(Puff.Flame, p, n / 2, r * 1.1f, r * 0.2f, Palette.FireCore, 0.6f + r * 0.3f, 0.7f, 3.2f);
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
                    Crown(p, r, 0.75f, c, Palette.Foam, 0.45f, r * 0.35f);
                    P.Burst(Puff.Wisp, p, n / 2, r * 2f, r * 0.2f, c, 0.4f + r * 0.12f, 0.45f, 3.4f);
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
                    P.Burst(Puff.Glow, p, 5, r * 0.8f, r * 0.2f, Volt, r * 0.7f, 0.25f);
                    P.Burst(Puff.Spark, p, n + 8, r * 4f + 6f, 0.1f, c, 0.13f, 0.35f, 1f);
                    for (int i = 0; i < 5; i++) // bolts that jump out in arcs: white, in a violet glow that shows on grass and on snow
                    {
                        var end = Ground(p + Quaternion.Euler(0f, i * 72f + Random.value * 40f, 0f) * Vector3.forward * r * Random.Range(0.8f, 1f));
                        _beams.Show(p, end, Volt, 0.62f, 0.3f, 0.3f, r * 0.35f);
                        _beams.Show(p, end, i % 2 == 0 ? Color.white : c, 0.2f, 0.24f, 0.2f, r * 0.35f);
                    }
                    break;
                case Element.Poison:
                    Mark(p, r, new Color(0.17f, 0.10f, 0.22f, 0.85f), 3f);
                    Ring(p, r * 0.35f, r, new Color(0.50f, 0.20f, 0.80f), 0.7f);
                    int puffs = Mathf.Clamp(Mathf.RoundToInt(12 * P.Density), 6, 12);
                    for (int i = 0; i < puffs; i++) // violet all round, bright green in the middle, where one stands up highest
                    {
                        bool inside = i >= puffs * 0.6f, plume = i == puffs - 1;
                        float around = i * (inside ? 2.4f : 6.283f / (puffs * 0.6f)), wide = plume ? 0f : r * (inside ? 0.35f : 0.8f);
                        float big = (1.1f + r * 0.4f) * (plume ? 1.5f : Random.Range(0.75f, 1.15f)), life = Random.Range(0.75f, 1.05f);
                        var at = Ground(p + new Vector3(Mathf.Cos(around) * wide, 0f, Mathf.Sin(around) * wide)) + Vector3.up * big * (plume ? 0.42f : 0.3f);
                        _puffs.Show(_card, at, _eye.rotation, big * 0.45f, big, inside ? new Color(0.74f, 0.86f, 0.20f) : new Color(0.56f, 0.30f, 0.80f), life);
                    }
                    P.Skirt(Ground(p), 10, r * 1.2f, r * 0.4f, new Color(0.45f, 0.22f, 0.68f, 0.6f), 0.7f + r * 0.15f, 0.9f); // a low haze closes the gaps
                    for (int i = 0; i < 6; i++) // bubbles that swell and burst: the hard edge that the clouds do not have
                    {
                        var side = Random.insideUnitCircle * (r * 0.8f);
                        float big = Mathf.Lerp(0.12f, 0.5f, Random.value * Random.value) * (0.7f + r * 0.2f);
                        float life = Random.Range(0.5f, 0.95f);
                        var at = Ground(p + new Vector3(side.x, 0f, side.y)) + Vector3.up * (big * 0.9f + Random.Range(0.3f, 0.9f)) - _eye.forward * 0.8f; // in front of the clouds
                        _orbs.Show(_ball, at, Quaternion.identity, big * 0.2f, big, Palette.Alpha(i % 3 == 0 ? new Color(0.55f, 0.26f, 0.80f) : c, 0.95f), life);
                        _orbs.Show(_ball, at + (_eye.up * 0.42f - _eye.right * 0.38f - _eye.forward * 0.75f) * big, Quaternion.identity, 0f, big * 0.24f, Color.white, life * 0.9f); // the light on it
                    }
                    P.Burst(Puff.Spark, p, n / 2, r * 1.6f + 2f, r * 0.2f, c, 0.12f, 0.6f, 5f); // drops
                    break;
                case Element.Earth:
                    Mark(p, r * 0.9f, Churned, 5f);
                    for (int i = 0; r > 1.8f && i < 7; i++) // the ground cracks
                    {
                        var end = Quaternion.Euler(0f, i * 51f + Random.value * 24f, 0f) * Vector3.forward * (r * Random.Range(0.75f, 1.05f));
                        _beams.Show(Ground(p) + Vector3.up * 0.06f + end * 0.12f, Ground(p + end) + Vector3.up * 0.06f, new Color(0.08f, 0.05f, 0.04f), 0.10f + r * 0.05f, 1.6f, r * 0.05f, 0f, true);
                    }
                    P.Skirt(Ground(p), n + 6, r * 1.9f, r * 0.35f, Palette.Alpha(Palette.Dust, 0.65f), 0.7f + r * 0.2f, 0.9f);
                    P.Burst(Puff.Smoke, p, n / 3, r * 0.9f, r * 0.2f, Palette.Alpha(Palette.Cliff, 0.6f), 0.6f + r * 0.2f, 0.8f, 3f);
                    Debris.Throw(p, Mathf.Min(16, n), r, Palette.Cliff, 1.25f);
                    if (r > 1.8f) Debris.Spikes(p, Mathf.Clamp(Mathf.RoundToInt(r * 2.4f), 5, 14), r * 0.9f, 0.6f + r * 0.32f, Palette.Cliff, 34f, 0.9f);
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
            look *= Quaternion.Euler(-16f, 0f, Random.value < 0.5f ? 14f : -14f); // rises ahead and leans to one side, so its owner sees the flat of it
            _slashes.Show(_slashMesh, p, look, range * 0.8f, range, Palette.Alpha(c, 0.95f), 0.24f, 75f);
            var tip = look * Quaternion.Euler(0f, 60f, 0f) * Vector3.forward; // sparks fly off where the blade is
            for (int i = 0; i < 5; i++) Particles.Emit(Puff.Spark, p + tip * range * Random.Range(0.8f, 1f), (tip + Random.insideUnitSphere) * Random.Range(1f, 3f), Color.Lerp(c, Color.white, 0.5f), 0.05f, 0.25f);
        }

        // Tongues of fire: each a pointed blade of colour with a brighter one inside.
        // Pointed tongues thrown out all round, long ones and short ones in turn: the shape of a blast of fire, or (bent) of a splash.
        void Crown(Vector3 p, float r, float steep, Color c, Color core, float life, float arch)
        {
            if (r < 0.8f) return;
            int n = Mathf.Clamp(Mathf.RoundToInt((6 + r * 1.5f) * Particles.Density), 4, 13);
            float turn = Random.value * 360f;
            for (int i = 0; i < n; i++)
            {
                var way = Quaternion.Euler(0f, turn + i * 360f / n, 0f) * Vector3.forward;
                float far = r * (i % 2 == 0 ? 1f : 0.68f) * Random.Range(0.85f, 1.1f);
                Vector3 from = p + way * r * 0.12f, to = p + (way + Vector3.up * steep * Random.Range(0.4f, 1f)) * far;
                _beams.Show(from, to, c, 0.35f + r * 0.2f, life * Random.Range(0.8f, 1.2f), 0f, arch, true);
                _beams.Show(from, Vector3.Lerp(from, to, 0.7f), core, 0.18f + r * 0.1f, life * 0.8f, 0f, arch * 0.6f, true);
            }
        }

        // Fire breath: how far out (0 to 1), where across (-0.5 to 0.5) and how high each flame stands. Big ones in the middle, small ones between.
        static readonly Vector3[] Flames =
        {
            new Vector3(0.86f, -0.06f, 1.9f), new Vector3(0.62f, 0.26f, 1.55f), new Vector3(0.55f, -0.28f, 1.45f),
            new Vector3(0.88f, 0.38f, 1.0f), new Vector3(0.86f, -0.4f, 1.05f), new Vector3(0.42f, 0.04f, 0.95f),
            new Vector3(0.72f, 0.06f, 0.6f), new Vector3(0.3f, -0.12f, 0.5f), new Vector3(0.7f, -0.2f, 0.55f), new Vector3(0.4f, 0.34f, 0.5f),
        };

        public void Tuft(Vector3 foot, float high, float lean = 0f, float life = 0.5f) // three tongues of fire on one plate, turned towards the eye
        {
            var look = Vector3.ProjectOnPlane(_eye.forward, Vector3.up);
            if (look.sqrMagnitude < 0.01f) look = _eye.up;
            high *= Random.Range(0.75f, 1.25f);
            if (Random.value < 0.5f) look = -look; // the other side of the plate: mirrored
            _flames.Show(_plate, foot + Vector3.down * high * 0.14f, Quaternion.AngleAxis(-lean, _eye.forward) * Quaternion.LookRotation(look), high * 0.7f, high, Color.white, life);
        }

        // A finishing blow: two cuts crossed over the victim, always facing the player.
        void Reap(Vector3 p, float r, Color c)
        {
            p.y += 1f;
            float s = Mathf.Clamp(r, 1f, 2.2f);
            var red = new Color(1f, 0.08f, 0.10f);
            for (int i = -1; i <= 1; i += 2) // the second cut stays a little longer
            {
                var cut = (_eye.right * i + _eye.up * 0.9f) * s;
                float life = i < 0 ? 0.26f : 0.38f;
                _beams.Show(p - cut, p + cut, red, 1f, life, 0f, 0f, true);
                _beams.Show(p - cut * 0.95f, p + cut * 0.95f, Color.white, 0.3f, life * 0.7f, 0f, 0f, true);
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
            if (!fire) // a gust: three fronts of wind run out to where it ends, one behind the other, over a low veil of dust
            {
                var look = Quaternion.LookRotation(dir);
                for (int i = 0; i < 3; i++)
                    _slashes.Show(_gustMesh, Ground(p), look, range * (0.40f - 0.12f * i), range * (1f - 0.24f * i), Palette.Alpha(Color.Lerp(c, Palette.Frost, 0.35f), 0.9f - 0.2f * i), 0.34f + 0.05f * i, 0f);
                for (int i = 0; i < 9; i++) // tapered streaks run along with it
                {
                    var way = Quaternion.AngleAxis(-34f + i * 8.5f + Random.Range(-3f, 3f), Vector3.up) * dir;
                    var start = Ground(p) + way * range * Random.Range(0.12f, 0.4f) + Vector3.up * Random.Range(0.2f, 1.1f);
                    _beams.Show(start, start + way * range * Random.Range(0.25f, 0.45f), Color.Lerp(c, Color.white, 0.6f), 0.16f, 0.3f, 0f, 0f, true);
                }
                for (int i = 0; i < 26; i++) // small ragged puffs of dust, thrown up one by one
                {
                    var way = Quaternion.AngleAxis(-37f + i * 2.9f, Vector3.up) * dir;
                    Particles.Emit(Puff.Wisp, Ground(p) + way * range * Random.Range(0.2f, 0.75f) + Vector3.up * 0.15f, way * (range * 0.8f) + Vector3.up * 0.8f, Palette.Alpha(Palette.Dust, 0.8f), Random.Range(0.25f, 0.5f), 0.5f);
                }
                return;
            }
            var ahead = Quaternion.LookRotation(Vector3.ProjectOnPlane(dir, Vector3.up).sqrMagnitude > 0.01f ? Vector3.ProjectOnPlane(dir, Vector3.up) : _eye.forward);
            Vector3 near = Ground(p), rise = Ground(p + ahead * Vector3.forward * range) - near;
            if (Mathf.Abs(rise.y) < range) ahead = Quaternion.LookRotation(rise); // it lies on the slope
            const float life = 0.26f; // the breath comes five times a second: hardly any overlap
            _burning.Show(_fan, near, ahead, range * 0.85f, range, Color.white, life);
            _solids.Show(_fanRim, near, ahead, range * 0.85f, range, new Color(1f, 0.55f, 0.04f), life); // its edge lies over the feet of the flames // the ground that burns, exactly as wide and as far as it hurts
            foreach (var f in Flames)
            {
                var way = ahead * Quaternion.Euler(0f, f.y * 27f, 0f) * Vector3.forward;
                Tuft(Ground(p) + way * range * f.x * 0.94f, f.z, 10f * Vector3.Dot(way, _eye.right) + 36f * f.y, life);
            }
            // Out of the hand comes the same drawn flame, laid along the breath.
            var jet = Ground(p) + ahead * Vector3.forward * range * 0.62f + Vector3.up * 0.5f - p;
            var face = Vector3.ProjectOnPlane(_eye.forward, jet); // it turns to the eye only around its own direction, so that it keeps its perspective
            var turned = Quaternion.LookRotation(face.sqrMagnitude > 0.001f ? face : _eye.up, jet);
            for (int i = 0; i < 3; i++) // small at the hand, larger further out
                _flames.Show(_plate, p + jet * (0.1f + 0.22f * i), turned, 0.35f + 0.25f * i, 0.5f + 0.35f * i, Color.white, life, 0f, jet * 0.15f);
            int n = Mathf.CeilToInt((fire ? 9 : 24) * Particles.Density);
            for (int i = 0; i < n; i++)
            {
                var v = (dir + Random.insideUnitSphere * (fire ? 0.2f : 0.32f)) * (range * Random.Range(1.7f, 3f));
                if (!fire) Particles.Emit(Puff.Wisp, p + v.normalized * range * 0.25f, v, c, Random.Range(0.3f, 0.7f), Random.Range(0.32f, 0.62f));
                if (fire) Particles.Emit(Puff.Spark, p + dir, v * 1.3f, Palette.Shock, 0.1f, 0.5f);
            }
        }

        // Something drags the target in: a thick tether with big arrowheads that point the way it goes, and dust where it is torn loose.
        // from = to: everybody around is drawn to the middle, `r` metres wide.
        void Haul(Vector3 from, Vector3 to, float r, Color c)
        {
            var line = to - from;
            if (line.sqrMagnitude < 0.25f)
            {
                r = Mathf.Clamp(r, 1.5f, 8f);
                Ring(from, r, r * 0.15f, c, 0.45f);
                float turn = Random.value * 90f;
                for (int i = 0; i < 6; i++)
                {
                    var rim = Quaternion.Euler(0f, turn + i * 60f, 0f) * Vector3.forward * r;
                    Tether(from + rim + Vector3.up * 0.3f, from + rim * 0.15f + Vector3.up * 0.8f, 1, c);
                }
                return;
            }
            Vector3 a = from - _eye.position, b = to - _eye.position;
            float seen = Vector3.Angle(a, b) * Mathf.Deg2Rad * (a.magnitude + b.magnitude) * 0.5f; // how long the cord looks, in metres
            Tether(from, to, Mathf.Clamp(Mathf.FloorToInt(seen / 1.4f), 2, 5), c); // never so many that the heads cover each other
            for (int i = 0; i < 3; i++) // puffs of dust where it is torn loose
                _puffs.Show(_card, Ground(from) + Quaternion.Euler(0f, 60f + i * 120f, 0f) * Vector3.forward * 0.55f + Vector3.up * 0.2f, _eye.rotation, 0.3f, 0.75f, new Color(0.80f, 0.68f, 0.48f), 0.5f);
        }

        void Tether(Vector3 from, Vector3 to, int heads, Color c)
        {
            var way = (to - from).normalized;
            var bright = Color.Lerp(c, Color.white, 0.55f);
            var flat = Vector3.ProjectOnPlane(way, _eye.forward); // always seen from the front, also when it flies away from the eye
            var look = Quaternion.LookRotation(_eye.forward, flat.sqrMagnitude > 0.01f ? flat : _eye.up);
            float near = Mathf.Max(1f, Vector3.Distance(_eye.position, from)), far = Mathf.Max(1f, Vector3.Distance(_eye.position, to));
            var end = to - way * 0.35f; // inside the last head
            _beams.Show(from, end, Color.Lerp(c, Color.black, 0.5f), 0.36f, 0.5f, 0f, 0f, false, true, 0.8f, heads, near / far); // a taut cord with a dark rim
            _beams.Show(from, end, Color.Lerp(c, Color.white, 0.3f), 0.18f, 0.5f, 0f, 0f, false, true, 0.8f, heads, near / far);
            for (int i = 1; i <= heads; i++) // the last one sits on the end; the others run up to the next
            {
                float s = i / (float)heads, k = s / far / ((1f - s) / near + s / far); // even steps on the screen, not in the world
                var run = i == heads ? Vector3.zero : (to - from) * (0.12f / heads);
                float size = i == heads ? 1f : 0.7f;
                var tip = Vector3.Lerp(from, to, k) - way * 0.3f;
                _solids.Show(_chevron, tip, look, 0.9f * size, 1.05f * size, Color.Lerp(c, Color.black, 0.5f), 0.5f, 0f, run); // a dark rim, so that it shows on grass and on snow
                _solids.Show(_chevron, tip - _eye.forward * 0.05f, look, 0.64f * size, 0.76f * size, bright, 0.5f, 0f, run);
            }
        }

        void Beam(Vector3 from, Vector3 to, float width, Color c)
        {
            if (width > 0.15f) _beams.Show(from, Vector3.LerpUnclamped(from, to, 1.03f), c, width * 1.5f, 0.24f, 0f, 0f, true); // a pointed afterglow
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

        // Something good happens to somebody. `sign` rises round them and says what: plus signs heal, shields protect, arrowheads make stronger.
        void Aura(Vector3 p, Color c, Mesh sign)
        {
            Ring(p, 0.4f, 1.5f, c, 0.4f);
            for (int i = 0; i < 4 && sign != null; i++)
            {
                float size = i % 2 == 0 ? 0.44f : 0.36f, life = 0.7f + 0.1f * i; // side by side in front of the body, never one behind the other
                var at = p + _eye.right * (-0.6f + 0.4f * i) - Vector3.ProjectOnPlane(_eye.forward, Vector3.up).normalized * 0.6f + Vector3.up * (i % 2 == 0 ? 0.35f : 0.85f);
                var up = Vector3.up * 1.2f;
                Color fill = sign == _cross ? new Color(0.42f, 0.98f, 0.60f) : sign == _double ? new Color(1f, 0.74f, 0.06f) : Color.Lerp(c, Color.white, 0.12f);
                Color rim = sign == _cross ? new Color(0.01f, 0.22f, 0.20f) : sign == _double ? new Color(0.34f, 0.14f, 0.02f) : Color.Lerp(c, Color.black, 0.6f);
                _solids.Show(sign, at, _eye.rotation, size * 0.7f, size * 1.35f, rim, life, 0f, up);
                _solids.Show(sign, at - _eye.forward * 0.05f, _eye.rotation, size * 0.45f, size, fill, life, 0f, up);
            }
            int n = Mathf.CeilToInt((sign != null ? 6 : 12) * Particles.Density);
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
            Aura(p, c, null);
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
