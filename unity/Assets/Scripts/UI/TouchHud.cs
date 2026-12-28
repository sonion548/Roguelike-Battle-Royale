using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // What a match shows on a phone or tablet beyond the normal HUD: the stick, jump, reload, menu and players.
    // Their places are in Assets/UI/Touch.uss. Hidden while the player uses mouse and keyboard.
    public sealed class TouchHud
    {
        readonly MatchRunner _run;
        readonly Controls _controls;
        readonly VisualElement _root, _stick, _knob, _reload, _jump;
        readonly Label _reloadText;

        public TouchHud(VisualElement parent, MatchRunner run, Controls controls)
        {
            _run = run;
            _controls = controls;
            _root = Ui.Box(parent, "layer touch-hud");
            _stick = Ui.Box(_root, "stick");
            Ui.Box(_stick, "stick-ring");
            _knob = Ui.Box(_stick, "stick-knob");
            _jump = Button("leap", "touch-jump", "Jump", out _);
            _reload = Button("reload", "touch-reload", "Reload", out _reloadText);
            var pads = controls.Pads;
            pads.Add(_jump, jump: true);
            pads.Add(_reload, Btn.Reload);
            pads.Add(Button("menu", "touch-menu", "", out _), tap: controls.TapMenu);
            pads.Add(Button("alive", "touch-scores", "", out _), tap: controls.TapScores);
        }

        VisualElement Button(string glyph, string classes, string text, out Label label)
        {
            var b = Ui.Panel(_root, "touch-button " + classes);
            Ui.Icon(b, glyph, "touch-glyph");
            label = Ui.Text(b, text, "touch-text");
            label.Show(text.Length > 0);
            return b;
        }

        public void Tick(bool covered)
        {
            bool fingers = Controls.Touch && !Controls.Pad;
            _root.Show(fingers && !covered);
            if (!fingers) return;
            bool play = _run.Alive;
            _stick.Show(play);
            _jump.Show(play);
            _reload.Show(play && _controls.Magazine);
            string word = _run.Pack != null ? "Recall" : "Reload";
            if (_reloadText.text != word) _reloadText.text = word;
            // At rest it waits bottom left; under a thumb it is where the thumb landed.
            bool on = _controls.Pads.OnStick;
            _stick.Toggle("held", on);
            var home = new Vector2(165f, _root.resolvedStyle.height - 150f);
            var at = on ? _controls.Pads.Center : home;
            if (float.IsNaN(at.y)) return;
            _stick.MoveTo(at);
            var move = _controls.Pads.Move;
            _knob.MoveTo(new Vector2(move.x, -move.y) * 62f);
        }
    }
}
