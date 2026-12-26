using System;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // The controls themselves, shared by the menu tab and the pause menu.
    public sealed class SettingsPanel : VisualElement
    {
        static readonly string[] Qualities = { "Low", "Medium", "High" };
        readonly CutButton[] _quality = new CutButton[3];
        readonly GameSettings _s;

        public SettingsPanel(GameSettings s)
        {
            _s = s;
            pickingMode = PickingMode.Ignore;
            AddToClassList("settings-grid");
            var play = Ui.Box(this, "column settings-column");
            Ui.Text(play, "Camera", "h3");
            Row(play, "Mouse sensitivity", 0.1f, 3f, s.Sensitivity, s.SetSensitivity, v => v.ToString("0.00"));
            Switch(play, "Invert vertical look", s.InvertY, s.SetInvertY);
            Row(play, "Screen shake", 0f, 1f, s.Shake, s.SetShake, Ui.Percent);
            Switch(play, "Reduce flashes", s.ReduceFlashes, s.SetReduceFlashes);

            var media = Ui.Box(this, "column settings-column");
            Ui.Text(media, "Sound", "h3");
            Row(media, "Master volume", 0f, 1f, s.Master, s.SetMaster, Ui.Percent);
            Row(media, "Effects", 0f, 1f, s.Effects, s.SetEffects, Ui.Percent);
            Row(media, "Music", 0f, 1f, s.Music, s.SetMusic, Ui.Percent);
            Ui.Text(media, "Graphics", "h3 spaced");
            var row = Ui.Box(media, "row tabs");
            for (int i = 0; i < 3; i++)
            {
                int q = i;
                _quality[i] = Ui.Button(row, Qualities[i], () => { _s.SetQuality(q); ShowQuality(); }, "tab");
            }
            Ui.Text(media, "Low turns off shadows and glow. Choose it if the game does not feel smooth.", "text small muted");
            ShowQuality();
        }

        void ShowQuality()
        {
            for (int i = 0; i < 3; i++) _quality[i].Toggle("active", _s.Quality == i);
        }

        static void Row(VisualElement parent, string name, float min, float max, float value, Action<float> set, Func<float, string> show)
        {
            var head = Ui.Box(parent, "row between setting");
            Ui.Text(head, name, "text");
            var number = Ui.Text(head, show(value), "text strong");
            var slider = Ui.Add(parent, new Slider(min, max) { value = value }, "slider");
            slider.RegisterValueChangedCallback(e =>
            {
                set(e.newValue);
                number.text = show(e.newValue);
            });
        }

        static void Switch(VisualElement parent, string name, bool value, Action<bool> set)
        {
            var row = Ui.Box(parent, "row between setting");
            Ui.Text(row, name, "text");
            CutButton b = null;
            b = Ui.Button(row, value ? "On" : "Off", () =>
            {
                value = !value;
                b.Caption.text = value ? "On" : "Off";
                b.Toggle("active", value);
                set(value);
            }, "switch");
            b.Toggle("active", value);
        }
    }

    public sealed class SettingsTab : MenuTab
    {
        readonly Label _account;
        readonly CutButton _upgrade;
        readonly VisualElement _password;
        readonly TextField _old, _new;
        readonly Label _message;

        public SettingsTab(UiContext context) : base(context, "records")
        {
            var panel = Ui.Panel(Root, "record-panel");
            Ui.Text(panel, "Settings", "h1");
            var scroll = Ui.Scroll(panel, "record-list");
            scroll.Add(new SettingsPanel(context.Services.Settings));
            Ui.Text(scroll, "Account", "h3 spaced");
            _account = Ui.Text(scroll, "", "text muted");

            _password = Ui.Box(scroll, "row password-row");
            var a = Ui.Box(_password, "column grow");
            _old = Ui.Field(a, "Current password", 128, true);
            var b = Ui.Box(_password, "column grow");
            _new = Ui.Field(b, "New password", 128, true);
            Ui.Button(_password, "Change", ChangePassword, "small");
            _message = Ui.Text(scroll, "", "text small");

            var row = Ui.Box(scroll, "row account-actions");
            _upgrade = Ui.Button(row, "Create an account", () => context.Root.Get<AuthScreen>("auth").AskUpgrade(), "primary small");
            Ui.Button(row, "Sign out", () => context.Actions.SignOut(), "small");
        }

        public override void OnOpen()
        {
            Context.Stage.Frame(1.9f, 5f);
            _message.text = "";
        }

        public override void Refresh()
        {
            var p = Session.Profile;
            _account.text = p.guest
                ? $"You play as {p.name}. A guest's progress is lost when this browser forgets it. An account keeps it."
                : $"Signed in as {p.name}.";
            _upgrade.Show(p.guest);
            _password.Show(!p.guest);
        }

        void ChangePassword()
        {
            Context.Api.ChangePassword(_old.value, _new.value, (reply, error) =>
            {
                _message.text = reply != null ? "Password changed. Other devices have been signed out." : error;
                if (reply == null) return;
                _old.value = _new.value = "";
                Session.Accept(reply);
            });
        }
    }
}
