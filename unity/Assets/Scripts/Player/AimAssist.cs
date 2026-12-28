using UnityEngine;

namespace Game
{
    // A little help for thumbs and sticks, never for a mouse. Close to an enemy the view turns slower, follows part of how
    // the enemy moves across the screen, and drifts gently towards the body. It never picks a target by itself: the player
    // has to aim near one and be doing something, it does not see through walls, and it leaves hidden enemies alone.
    public sealed class AimAssist
    {
        const float Range = 60f;
        const float Slow = 0.5f;    // the speed of the view right on the enemy
        const float Follow = 0.4f;  // the share of the enemy's movement across the screen
        const float Pull = 1.4f;    // of the distance that is left, per second
        const float PullMost = 9f, FollowMost = 45f; // degrees per second

        public static bool Off { private get; set; } // to measure it (DebugView)
        readonly MatchContext _match;
        int _target = -1;
        Vector2 _was;

        public AimAssist(MatchContext match) { _match = match; }

        // `look`: what the player asks for, in degrees. Returns what the camera should do.
        public Vector2 Bend(Vector2 look, bool busy, CameraRig camera, float dt)
        {
            if (Off || Controls.Scheme == 0 || !_match.Services.Settings.AimAssist || dt <= 0f)
            {
                _target = -1;
                return look;
            }
            Entity best = null;
            Vector2 bestOff = default, bestAt = default;
            float bestShare = 1f, bestBody = 0f;
            var eye = camera.Position;
            var all = _match.Entities.All;
            for (int i = 0; i < all.Count; i++)
            {
                var e = all[i];
                if (e.View == null || !_match.IsEnemy(e) || e.Id == _match.You || e.Has(Flag.Stealth)) continue;
                var d = e.Position + Vector3.up * (e.View.Height * 0.6f) - eye;
                float far = d.magnitude;
                if (far < 2f || far > Range) continue;
                var at = new Vector2(Mathf.Atan2(d.x, d.z), Mathf.Asin(d.y / far)) * Mathf.Rad2Deg;
                var off = new Vector2(Mathf.DeltaAngle(camera.Yaw, at.x), at.y - camera.Pitch);
                float body = Mathf.Atan2(0.45f, far) * Mathf.Rad2Deg;
                float reach = Mathf.Clamp(body * 2.6f, 3f, 9f) * (e.Id == _target ? 1.3f : 1f); // the one it has it keeps a little longer
                float share = off.magnitude / reach;
                if (share >= bestShare) continue;
                float wall = _match.Services.Bridge.Raycast(eye, d / far, far, true);
                if (wall >= 0f && wall < far - 1f) continue;
                best = e;
                bestShare = share;
                bestOff = off;
                bestAt = at;
                bestBody = body;
            }
            if (best == null)
            {
                _target = -1;
                return look;
            }
            var result = look * Mathf.Lerp(Slow, 1f, bestShare);
            if (busy || look.sqrMagnitude > 0f)
            {
                if (best.Id == _target)
                {
                    var moved = new Vector2(Mathf.DeltaAngle(_was.x, bestAt.x), bestAt.y - _was.y);
                    result += Vector2.ClampMagnitude(moved * Follow, FollowMost * dt);
                }
                float left = bestOff.magnitude - bestBody * 0.5f; // on the body it leaves the aim alone
                if (left > 0f) result += bestOff.normalized * (Mathf.Min(left * Pull, PullMost) * dt);
            }
            _target = best.Id;
            _was = bestAt;
            return result;
        }
    }
}
