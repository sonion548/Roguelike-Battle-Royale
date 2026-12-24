using UnityEngine;

namespace Game
{
    // The player on this computer: turns controls into prediction input and puts the result on screen.
    // Movement itself is shared/movement.js, run by public/shell/motor.js.
    public sealed class LocalPlayer
    {
        readonly MatchContext _match;
        readonly GameBridge _bridge;
        readonly Controls _controls;
        readonly Vector3 _offscreen = new Vector3(0f, 60f, 0f);
        bool _grounded = true;

        public Vector3 Position { get; private set; }
        public Vector3 Velocity { get; private set; }
        public bool Ready { get; private set; }
        public bool Dashing { get; private set; }
        public bool Warped { get; private set; }

        public LocalPlayer(MatchContext match, Controls controls)
        {
            _match = match;
            _bridge = match.Services.Bridge;
            _controls = controls;
            Position = _offscreen;
        }

        // `active` is false while a menu is open or the pointer is free.
        public void Tick(float dt, bool active, CameraRig camera, Aim aim)
        {
            var c = _bridge.Control;
            var move = active ? _controls.Move : Vector2.zero;
            float yaw = camera.Yaw * Mathf.Deg2Rad, sin = Mathf.Sin(yaw), cos = Mathf.Cos(yaw);
            c[ControlField.Mx] = move.x * cos + move.y * sin;
            c[ControlField.Mz] = move.y * cos - move.x * sin;
            c[ControlField.Jump] = active && _controls.Jump ? 1f : 0f;
            c[ControlField.JumpEdge] = active && _controls.JumpPressed ? 1f : 0f;
            c[ControlField.Yaw] = yaw;
            c[ControlField.Pitch] = camera.Pitch * Mathf.Deg2Rad;
            c[ControlField.Btn] = active ? _controls.Buttons : 0;
            c[ControlField.Ax] = aim.Point.x;
            c[ControlField.Ay] = aim.Point.y;
            c[ControlField.Az] = aim.Point.z;
            c[ControlField.Active] = active ? 1f : 0f;
            _bridge.StepMotor(dt);

            var m = _bridge.Motor;
            Ready = m[MotorField.Ready] > 0f;
            if (!Ready) return;
            Position = new Vector3(m[MotorField.X], m[MotorField.Y], m[MotorField.Z]);
            Velocity = new Vector3(m[MotorField.Vx], m[MotorField.Vy], m[MotorField.Vz]);
            Dashing = m[MotorField.Dash] > 0f;
            Warped = m[MotorField.Warp] > 0f;

            bool grounded = m[MotorField.Grounded] > 0f;
            if (_grounded && !grounded && Velocity.y > 5f) _match.Audio.Play(Sfx.Jump, 0.6f);
            _grounded = grounded;

            var e = _match.Entities.Find(_match.You);
            if (e == null || e.Dead) return;
            // The body reacts to the prediction, not to the echo from the server.
            e.Flags = grounded ? e.Flags & ~Flag.Air : e.Flags | Flag.Air;
            e.Drive(Position, Velocity, yaw, camera.Pitch * Mathf.Deg2Rad);
        }
    }
}
