using UnityEngine;

namespace Game
{
    // Third-person camera over the right shoulder. It collides with the same world the movement code uses.
    public sealed class CameraRig
    {
        const float PivotHeight = 1.72f;
        const float Shoulder = 1.02f;
        const float Skin = 0.25f;  // keeps the near plane out of walls
        const float Floor = 0.55f; // and the grass below the lens

        readonly Camera _camera;
        readonly GameBridge _bridge;
        readonly CameraShake _shake;
        readonly CameraBlockers _blockers;
        static readonly int ViewTarget = Shader.PropertyToID("_ViewTarget");
        float _distance = 4.6f, _pivotY, _fov = 62f, _punch;
        bool _placed;

        public float Yaw { get; set; }   // degrees
        public float Pitch { get; set; } // degrees, up is positive
        public float DistanceGoal { get; set; } = 4.6f;
        public float FovGoal { get; set; } = 62f;

        // 1 when the player is clearly visible, 0 when the camera is inside them.
        public float Clearance { get; private set; } = 1f;
        public Vector3 Position => _camera.transform.position;
        public Vector3 Forward => _camera.transform.forward;

        public CameraRig(Camera camera, GameBridge bridge, CameraShake shake, CameraBlockers blockers)
        {
            _camera = camera;
            _bridge = bridge;
            _shake = shake;
            _blockers = blockers;
        }

        public void Turn(Vector2 degrees)
        {
            Yaw = Mathf.Repeat(Yaw + degrees.x, 360f);
            Pitch = Mathf.Clamp(Pitch + degrees.y, -72f, 78f);
        }

        // Next Tick jumps instead of gliding.
        public void Cut() => _placed = false;

        // Small zoom kick for heavy hits.
        public void Punch(float degrees) => _punch = Mathf.Max(_punch, degrees);

        public void Tick(Vector3 target, float dt)
        {
            float y = target.y + PivotHeight;
            // Absorbs steps and bumps without letting the player leave the frame.
            _pivotY = _placed ? Mathf.Clamp(Mathf.Lerp(_pivotY, y, Ease.Damp(16f, dt)), y - 1.1f, y + 1.1f) : y;
            var pivot = new Vector3(target.x, _pivotY, target.z);
            var rotation = Quaternion.Euler(-Pitch, Yaw, 0f);

            // Looking up from the ground: bring the camera in and up instead of into the floor.
            float goal = Pitch > 20f ? Mathf.Lerp(DistanceGoal, DistanceGoal * 0.62f, (Pitch - 20f) / 50f) : DistanceGoal;
            var side = rotation * Vector3.right;
            float shoulder = Free(pivot, side, Shoulder);
            var from = pivot + side * shoulder;
            float free = Free(from, rotation * Vector3.back, goal);
            // In at once, out gently.
            _distance = !_placed || free < _distance ? free : Mathf.Lerp(_distance, free, Ease.Damp(7f, dt));
            _placed = true;

            var position = from + rotation * Vector3.back * _distance;
            float floor = _bridge.HeightAt(position.x, position.z) + Floor;
            if (position.y < floor) position.y = floor;
            _camera.transform.SetPositionAndRotation(position, rotation * Quaternion.Euler(_shake.Angles));
            Shader.SetGlobalVector(ViewTarget, new Vector4(target.x, _pivotY - 0.6f, target.z, 1f));
            Clearance = Mathf.InverseLerp(0.6f, 1.7f, _distance);

            _punch = Mathf.MoveTowards(_punch, 0f, dt * 22f);
            _fov = Mathf.Lerp(_fov, FovGoal, Ease.Damp(6f, dt));
            _camera.fieldOfView = _fov - _punch;
        }

        float Free(Vector3 from, Vector3 dir, float max)
        {
            float hit = _bridge.Raycast(from, dir, max + Skin, true);
            float free = _blockers.Free(from, dir, hit < 0f ? max + Skin : hit);
            return Mathf.Clamp(free - Skin, 0.05f, max);
        }

        // Outside a match nothing is cut open.
        public static void Release() => Shader.SetGlobalVector(ViewTarget, Vector4.zero);
    }
}
