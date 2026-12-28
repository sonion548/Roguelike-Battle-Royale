using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem.EnhancedTouch;
using UnityEngine.UIElements;
using Finger = UnityEngine.InputSystem.EnhancedTouch.Touch;

namespace Game
{
    // Fingers on the match screen: a stick that starts wherever the left thumb lands, buttons on parts of the HUD, and
    // everything else turns the view. A finger that holds a button turns the view too, so one thumb can fire and aim.
    public sealed class TouchPads
    {
        public sealed class Pad
        {
            public VisualElement Element;
            public int Button;      // Btn bits, held while the finger is down
            public bool Jump;
            public Action Tap;
            internal float Until;   // a short tap still lasts long enough for the server to see it
            internal int Fingers;
            internal bool Lit;
        }

        const float Reach = 85f;     // from the middle of the stick to full speed, in panel units
        const float LeftSide = 0.42f;
        const float ShortestHold = 0.12f;

        sealed class Held
        {
            public int Id;
            public bool Stick, Look, Seen;
            public Pad Pad;
            public Vector2 At;
        }

        readonly List<Pad> _pads = new List<Pad>();
        readonly List<Held> _held = new List<Held>();
        Vector2 _center;

        public Vector2 Move { get; private set; }
        public Vector2 Look { get; private set; } // panel units this frame, y up
        public int Buttons { get; private set; }
        public bool Jump { get; private set; }
        public bool JumpPressed { get; private set; }
        public int Side { get; private set; } // -1 or 1 in the frame a finger lands on the free left or right of the screen
        public bool AnyBegan { get; private set; }
        public Vector2 Center => _center;
        public bool OnStick { get; private set; }

        public TouchPads() { EnhancedTouchSupport.Enable(); }

        public Pad Add(VisualElement element, int button = 0, Action tap = null, bool jump = false)
        {
            var p = new Pad { Element = element, Button = button, Tap = tap, Jump = jump };
            _pads.Add(p);
            return p;
        }

        public void Remove(Predicate<Pad> which) => _pads.RemoveAll(which);

        public void Clear()
        {
            _pads.Clear();
            Drop();
        }

        void Drop()
        {
            foreach (var p in _pads)
            {
                p.Fingers = 0;
                p.Until = 0f;
            }
            _held.Clear();
            Move = Look = Vector2.zero;
            OnStick = false;
        }

        // `playing`: the match has the fingers; otherwise they belong to the menus.
        public void Tick(IPanel panel, bool playing)
        {
            Look = Vector2.zero;
            Side = 0;
            AnyBegan = JumpPressed = false;
            var touches = Finger.activeTouches;
            for (int i = 0; i < touches.Count; i++) AnyBegan |= touches[i].began;
            if (!playing || panel == null) Drop();
            else
            {
                foreach (var h in _held) h.Seen = false;
                for (int i = 0; i < touches.Count; i++) Follow(panel, touches[i]);
                for (int i = _held.Count - 1; i >= 0; i--) if (!_held[i].Seen) Lift(i);
            }

            Buttons = 0;
            Jump = false;
            float now = Time.unscaledTime;
            foreach (var p in _pads)
            {
                bool on = p.Fingers > 0 || now < p.Until;
                if (on)
                {
                    Buttons |= p.Button;
                    Jump |= p.Jump;
                }
                if (on == p.Lit) continue;
                p.Lit = on;
                p.Element.EnableInClassList("pressed", on);
            }
        }

        void Follow(IPanel panel, Finger t)
        {
            var at = RuntimePanelUtils.ScreenToPanel(panel, new Vector2(t.screenPosition.x, UnityEngine.Screen.height - t.screenPosition.y));
            var h = _held.Find(x => x.Id == t.touchId);
            if (h == null)
            {
                if (!t.began) return;
                h = Land(panel, t.touchId, at);
                if (h == null) return; // a card or another part of the interface has it
                _held.Add(h);
            }
            h.Seen = !t.ended;
            if (h.Stick)
            {
                var d = at - _center;
                if (d.magnitude > Reach) _center = at - d.normalized * Reach; // the stick follows a thumb that wanders
                d = Vector2.ClampMagnitude((at - _center) / Reach, 1f);
                float size = Mathf.InverseLerp(0.14f, 0.75f, d.magnitude);
                Move = size > 0f ? new Vector2(d.x, -d.y).normalized * size : Vector2.zero;
            }
            if (h.Look) Look += new Vector2(at.x - h.At.x, h.At.y - at.y);
            h.At = at;
        }

        Held Land(IPanel panel, int id, Vector2 at)
        {
            var h = new Held { Id = id, At = at };
            Pad best = null;
            float nearest = float.MaxValue;
            foreach (var p in _pads)
            {
                if (!Visible(p.Element)) continue;
                var r = p.Element.worldBound;
                var grown = new Rect(r.x - 10f, r.y - 10f, r.width + 20f, r.height + 20f);
                float far = (r.center - at).sqrMagnitude;
                if (!grown.Contains(at) || far >= nearest) continue;
                nearest = far;
                best = p;
            }
            if (best != null)
            {
                h.Pad = best;
                h.Look = best.Button != 0;
                best.Fingers++;
                best.Until = Time.unscaledTime + ShortestHold;
                JumpPressed |= best.Jump;
                best.Tap?.Invoke();
                return h;
            }
            if (panel.Pick(at) != null) return null;
            float width = panel.visualTree.worldBound.width;
            Side = at.x < width * 0.5f ? -1 : 1;
            if (at.x < width * LeftSide && !OnStick)
            {
                h.Stick = OnStick = true;
                _center = at;
            }
            else h.Look = true;
            return h;
        }

        void Lift(int i)
        {
            var h = _held[i];
            if (h.Pad != null) h.Pad.Fingers = Mathf.Max(0, h.Pad.Fingers - 1);
            if (h.Stick)
            {
                OnStick = false;
                Move = Vector2.zero;
            }
            _held.RemoveAt(i);
        }

        static bool Visible(VisualElement e)
        {
            if (e.panel == null) return false;
            for (; e != null; e = e.parent) if (e.resolvedStyle.display == DisplayStyle.None) return false;
            return true;
        }
    }
}
