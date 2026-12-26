using System.Collections.Generic;
using UnityEngine;

namespace Game
{
    // Buildings whose roof or cloth reaches further than the shape the game rules collide with. The camera
    // has to stay outside of what you see, so it is tested against the box around the model as well.
    public sealed class CameraBlockers
    {
        const float Reach = 16f; // no camera distance is longer

        struct Box
        {
            public Vector3 Centre, Half;
            public Quaternion Inverse;
            public float Radius;
        }

        readonly List<Box> _boxes = new List<Box>();

        public CameraBlockers(WorldData world, ModelLibrary models)
        {
            var p = world.Props;
            for (int o = 0; o < p.Length; o += PropRow.Stride)
            {
                string model = world.Meta.props[(int)p[o + PropRow.Type]].model;
                if (model != "tent" && model != "hut" && model != "watchtower") continue;
                var bounds = models.Static(model).Near.bounds;
                var turn = Quaternion.Euler(0f, p[o + PropRow.Rot] * Mathf.Rad2Deg, 0f);
                float scale = p[o + PropRow.Scale];
                _boxes.Add(new Box
                {
                    Centre = new Vector3(p[o + PropRow.X], p[o + PropRow.Y], p[o + PropRow.Z]) + turn * (bounds.center * scale),
                    Half = bounds.extents * scale,
                    Inverse = Quaternion.Inverse(turn),
                    Radius = bounds.extents.magnitude * scale,
                });
            }
        }

        // Metres to the first box, or `max`. A box that `from` is already in does not count.
        public float Free(Vector3 from, Vector3 dir, float max)
        {
            foreach (var b in _boxes)
            {
                var to = b.Centre - from;
                if (to.sqrMagnitude > (Reach + b.Radius) * (Reach + b.Radius)) continue;
                float hit = Enter(b.Inverse * -to, b.Inverse * dir, b.Half);
                if (hit > 0f && hit < max) max = hit;
            }
            return max;
        }

        // Where a ray enters the box around the origin; 0 when it starts inside, -1 when it misses.
        static float Enter(Vector3 from, Vector3 dir, Vector3 half)
        {
            float near = 0f, far = float.MaxValue;
            for (int i = 0; i < 3; i++)
            {
                if (Mathf.Abs(dir[i]) < 1e-5f)
                {
                    if (Mathf.Abs(from[i]) > half[i]) return -1f;
                    continue;
                }
                float a = (-half[i] - from[i]) / dir[i], b = (half[i] - from[i]) / dir[i];
                near = Mathf.Max(near, Mathf.Min(a, b));
                far = Mathf.Min(far, Mathf.Max(a, b));
            }
            return near > far ? -1f : near;
        }
    }
}
