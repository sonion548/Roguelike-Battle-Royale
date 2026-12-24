using UnityEngine;

namespace Game
{
    // What the crosshair is on: a point in the world, and the enemy there if any.
    public sealed class Aim
    {
        const float MaxRange = 180f;
        readonly MatchContext _match;

        public Vector3 Point { get; private set; }
        public Entity Target { get; private set; }

        public Aim(MatchContext match) { _match = match; }

        public void Tick(CameraRig camera, Vector3 player)
        {
            var origin = camera.Position;
            var dir = camera.Forward;
            // Start level with the player, so nothing between camera and player can be aimed at.
            float skip = Mathf.Max(0f, Vector3.Dot(player + Vector3.up * 1.3f - origin, dir)) + 0.4f;
            origin += dir * skip;

            float wall = _match.Services.Bridge.Raycast(origin, dir, MaxRange, false);
            float best = wall < 0f ? MaxRange : wall;
            Target = null;
            var all = _match.Entities.All;
            for (int i = 0; i < all.Count; i++)
            {
                var e = all[i];
                if (e.View == null || !_match.IsEnemy(e) || e.Id == _match.You) continue;
                float t = HitCapsule(origin, dir, e.Position, e.View.Height, 0.65f);
                if (t < 0f || t >= best) continue;
                best = t;
                Target = e;
            }
            Point = origin + dir * best;
        }

        // Distance along the ray to an upright capsule, good enough for a crosshair.
        static float HitCapsule(Vector3 o, Vector3 d, Vector3 feet, float height, float radius)
        {
            float ex = o.x - feet.x, ez = o.z - feet.z;
            float a = d.x * d.x + d.z * d.z;
            if (a < 1e-5f) return -1f;
            float b = ex * d.x + ez * d.z;
            float c = ex * ex + ez * ez - radius * radius;
            float disc = b * b - a * c;
            if (disc < 0f) return -1f;
            float t = (-b - Mathf.Sqrt(disc)) / a;
            if (t < 0f) return -1f;
            float y = o.y + d.y * t - feet.y;
            return y > -0.2f && y < height + 0.25f ? t : -1f;
        }
    }
}
