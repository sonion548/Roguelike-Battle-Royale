using UnityEngine;
using UnityEngine.Rendering;

namespace Game
{
    public enum Puff { Glow, Smoke, Spark, Flame }

    // Shared particle systems that everything emits into. No system per effect means no instantiation, no
    // garbage and four draw calls at most.
    public sealed class Particles
    {
        static readonly int Shape = Shader.PropertyToID("_Shape");
        static readonly int Boost = Shader.PropertyToID("_Boost");

        readonly ParticleSystem[] _systems = new ParticleSystem[4];
        ParticleSystem.EmitParams _p;

        public float Density = 1f; // quality setting

        public Particles(GameAssets assets, Transform parent)
        {
            var shrink = AnimationCurve.EaseInOut(0f, 1f, 1f, 0f);
            var grow = new AnimationCurve(new Keyframe(0f, 0.45f, 0f, 2.5f), new Keyframe(1f, 1.5f, 0.3f, 0f));
            _systems[(int)Puff.Glow] = Create("Glow", assets.fxAdditive, 0f, 1.5f, 1200, false, shrink, 2.5f, parent);
            _systems[(int)Puff.Smoke] = Create("Smoke", assets.fxBlend, 4f, 1f, 700, false, grow, 2.2f, parent);
            _systems[(int)Puff.Spark] = Create("Sparks", assets.fxAdditive, 2f, 2.4f, 900, true, shrink, 0.6f, parent);
            _systems[(int)Puff.Flame] = Create("Flames", assets.fxAdditive, 4f, 1.7f, 900, false, shrink, 3f, parent);
        }

        static ParticleSystem Create(string name, Material source, float shape, float boost, int max, bool stretch, AnimationCurve size, float drag, Transform parent)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var ps = go.AddComponent<ParticleSystem>();
            ps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            var main = ps.main;
            main.playOnAwake = false;
            main.loop = true;
            main.maxParticles = max;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.gravityModifier = stretch ? 1.4f : 0f;
            main.startSpeed = 0f;
            var emission = ps.emission;
            emission.enabled = false;
            var shapeModule = ps.shape;
            shapeModule.enabled = false;

            var over = ps.sizeOverLifetime;
            over.enabled = true;
            over.size = new ParticleSystem.MinMaxCurve(1f, size);
            var color = ps.colorOverLifetime;
            color.enabled = true;
            var fade = new Gradient();
            fade.SetKeys(
                new[] { new GradientColorKey(Color.white, 0f), new GradientColorKey(Color.white, 1f) },
                new[] { new GradientAlphaKey(1f, 0f), new GradientAlphaKey(0.85f, 0.4f), new GradientAlphaKey(0f, 1f) });
            color.color = fade;
            var limit = ps.limitVelocityOverLifetime;
            limit.enabled = true;
            limit.limit = 1000f;
            limit.dampen = 0f;
            limit.drag = drag;

            var r = go.GetComponent<ParticleSystemRenderer>();
            var material = new Material(source);
            material.SetFloat(Shape, shape);
            material.SetFloat(Boost, boost);
            r.sharedMaterial = material;
            r.shadowCastingMode = ShadowCastingMode.Off;
            r.receiveShadows = false;
            r.renderMode = stretch ? ParticleSystemRenderMode.Stretch : ParticleSystemRenderMode.Billboard;
            r.velocityScale = 0.05f;
            r.lengthScale = 1.5f;
            ps.Play();
            return ps;
        }

        public void Emit(Puff kind, Vector3 position, Vector3 velocity, Color color, float size, float life)
        {
            _p.position = position;
            _p.velocity = velocity;
            _p.startColor = color;
            _p.startSize = size;
            _p.startLifetime = life;
            _p.rotation = Random.value * 360f;
            _systems[(int)kind].Emit(_p, 1);
        }

        // Particles flying apart, more sideways than up.
        public void Burst(Puff kind, Vector3 position, int count, float speed, float radius, Color color, float size, float life, float up = 0f)
        {
            count = Mathf.CeilToInt(count * Density);
            for (int i = 0; i < count; i++)
            {
                var dir = Random.onUnitSphere;
                dir.y = Mathf.Abs(dir.y) * 0.8f;
                Emit(kind, position + dir * (radius * Random.value),
                    dir * (speed * Random.Range(0.4f, 1f)) + Vector3.up * up, color,
                    size * Random.Range(0.6f, 1.2f), life * Random.Range(0.6f, 1.1f));
            }
        }

        // Ring of dust along the ground.
        public void Skirt(Vector3 position, int count, float speed, float radius, Color color, float size, float life)
        {
            count = Mathf.CeilToInt(count * Density);
            for (int i = 0; i < count; i++)
            {
                float a = (i + Random.value) / count * Mathf.PI * 2f;
                var dir = new Vector3(Mathf.Sin(a), 0f, Mathf.Cos(a));
                Emit(Puff.Smoke, position + dir * radius + Vector3.up * 0.2f, dir * speed + Vector3.up * 0.7f, color,
                    size * Random.Range(0.7f, 1.3f), life * Random.Range(0.7f, 1.1f));
            }
        }

        public void Clear()
        {
            foreach (var ps in _systems) ps.Clear();
        }
    }
}
