using UnityEngine;
using UnityEngine.InputSystem;

namespace Game
{
    // Keyboard and mouse, and the fingers of a phone (TouchPads). All bindings are in this one file.
    public sealed class Controls
    {
        const float DegreesPerCount = 0.085f;
        const float MaxCounts = 250f; // browsers sometimes report one huge jump after locking the pointer

        readonly InputActionMap _map = new InputActionMap("Game");
        readonly InputAction _move, _look, _jump, _primary, _secondary, _utility, _r, _f, _interact, _scores, _menu, _wheel;
        float _wheelRest;
        readonly InputAction[] _cards = new InputAction[4]; // three cards, and 4 for back
        readonly GameSettings _settings;
        bool _held;

        // True while the game is played with fingers. Starts with what the device mainly has and follows what is really used.
        public static bool Touch { get; private set; } = Native.GB_Touch() != 0;
        const float DegreesPerUnit = 0.2f; // a finger moves in panel units, about 1400 of them across a phone
        static readonly bool _touchFirst = Touch;
        public readonly TouchPads Pads = new TouchPads();
        public bool OnTarget { get; set; } // the view turns slower while an enemy is under the crosshair: a thumb is no mouse
        bool _playing, _menuTapped, _scoresOpen;
        float _lastTouch = -9f;

        // First thing in a frame.
        public void Tick(UnityEngine.UIElements.IPanel panel)
        {
            _menuTapped = false;
            bool wasOpen = _scoresOpen;
            Pads.Tick(panel, Touch && _playing);
            if (Pads.AnyBegan)
            {
                _lastTouch = Time.unscaledTime;
                if (wasOpen) _scoresOpen = false; // any tap closes the list again
                if (!Touch)
                {
                    _playing = Captured;
                    Touch = true;
                }
            }
            else if (Touch && !_touchFirst && Time.unscaledTime - _lastTouch > 1f && _primary.WasPressedThisFrame()) Touch = false;
        }

        public void TapMenu() => _menuTapped = true;
        public void TapScores() => _scoresOpen = true;
        int _capturedFrames;

        public Controls(GameSettings settings)
        {
            _settings = settings;
            _move = _map.AddAction("Move", InputActionType.Value);
            _move.AddCompositeBinding("2DVector")
                .With("Up", "<Keyboard>/w").With("Down", "<Keyboard>/s").With("Left", "<Keyboard>/a").With("Right", "<Keyboard>/d");
            _move.AddCompositeBinding("2DVector")
                .With("Up", "<Keyboard>/upArrow").With("Down", "<Keyboard>/downArrow").With("Left", "<Keyboard>/leftArrow").With("Right", "<Keyboard>/rightArrow");
            _look = _map.AddAction("Look", InputActionType.Value, "<Mouse>/delta");
            _jump = Button("Jump", "<Keyboard>/space");
            _primary = Button("Primary", "<Mouse>/leftButton");
            _secondary = Button("Secondary", "<Mouse>/rightButton");
            _utility = Button("Utility", "<Keyboard>/leftShift");
            _r = Button("Special or reload", "<Keyboard>/r");
            _f = Button("Special with a magazine", "<Keyboard>/f");
            _interact = Button("Interact", "<Keyboard>/e");
            _scores = Button("Scores", "<Keyboard>/tab");
            _menu = Button("Menu", "<Keyboard>/escape");
            for (int i = 0; i < _cards.Length; i++)
            {
                _cards[i] = Button("Card " + (i + 1), $"<Keyboard>/{i + 1}");
                _cards[i].AddBinding($"<Keyboard>/numpad{i + 1}");
            }
            _wheel = _map.AddAction("Next beast", InputActionType.Value, "<Mouse>/scroll/y");
            _map.Enable();
        }

        InputAction Button(string name, string binding) => _map.AddAction(name, InputActionType.Button, binding);

        // True while the pointer is captured. The browser frees it on Escape or when the tab loses focus.
        public bool Captured => Touch ? _playing : Cursor.lockState == CursorLockMode.Locked;

        // True once when the browser took the pointer away without the game asking for it.
        public bool TakeLostCapture()
        {
            bool lost = _held && !Captured;
            _capturedFrames = Captured ? _capturedFrames + 1 : 0;
            _held = Captured && Application.isFocused;
            return lost;
        }

        // Must be called from a click: browsers refuse pointer lock otherwise.
        public void Capture()
        {
            _held = false;
            _playing = true;
            if (Touch) return;
            Cursor.lockState = CursorLockMode.Locked;
            Cursor.visible = false;
        }

        public void Release()
        {
            _held = _playing = _scoresOpen = false;
            Cursor.lockState = CursorLockMode.None;
            Cursor.visible = true;
        }

        public Vector2 Move => Vector2.ClampMagnitude(_move.ReadValue<Vector2>() + Pads.Move, 1f);
        public bool Jump => _jump.IsPressed() || Pads.Jump;
        public bool JumpPressed => _jump.WasPressedThisFrame() || Pads.JumpPressed;
        // -1, 0 or 1 per notch: a trackpad sends many small steps, so it rests a moment after each.
        public int Wheel
        {
            get
            {
                float v = _wheel.ReadValue<float>();
                if (Mathf.Abs(v) < 0.01f || Time.unscaledTime < _wheelRest) return 0;
                _wheelRest = Time.unscaledTime + 0.12f;
                return v > 0f ? -1 : 1;
            }
        }
        public bool Interact => _interact.IsPressed() || (Pads.Buttons & Btn.Interact) != 0;
        public bool Scores => _scores.IsPressed() || _scoresOpen;
        public bool MenuPressed => _menu.WasPressedThisFrame() || _menuTapped;
        public bool PrimaryPressed => Touch ? Pads.Side > 0 : _primary.WasPressedThisFrame();
        public bool SecondaryPressed => Touch ? Pads.Side < 0 : _secondary.WasPressedThisFrame();
        public bool CardPressed(int i) => _cards[i].WasPressedThisFrame();
        public bool CardBack => _cards[3].WasPressedThisFrame();

        // Yaw and pitch change in degrees; positive pitch looks up.
        public Vector2 Look
        {
            get
            {
                if (Touch)
                {
                    var t = Pads.Look * (DegreesPerUnit * _settings.Sensitivity * (OnTarget ? 0.55f : 1f));
                    return new Vector2(t.x, _settings.InvertY ? -t.y : t.y);
                }
                if (_capturedFrames < 3) return Vector2.zero; // how the mouse got to the click must not turn the view
                var d = Vector2.ClampMagnitude(_look.ReadValue<Vector2>(), MaxCounts) * (DegreesPerCount * _settings.Sensitivity);
                return new Vector2(d.x, _settings.InvertY ? -d.y : d.y);
            }
        }

        // Characters with a magazine reload with R, as everywhere, and a Beastcaller calls his beasts back with it; their special is on F.
        public bool Magazine { get; set; }

        public int Buttons
        {
            get
            {
                if (Touch) return Pads.Buttons;
                int b = 0;
                if (_primary.IsPressed()) b |= Btn.Primary;
                if (_secondary.IsPressed()) b |= Btn.Secondary;
                if (_utility.IsPressed()) b |= Btn.Utility;
                if ((Magazine ? _f : _r).IsPressed()) b |= Btn.Special;
                if (Magazine && _r.IsPressed()) b |= Btn.Reload;
                if (_interact.IsPressed()) b |= Btn.Interact;
                return b;
            }
        }
    }
}
