using System;
using System.Globalization;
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
            Row(play, Controls.Touch ? "Look sensitivity" : "Mouse sensitivity", 0.1f, 3f, s.Sensitivity, s.SetSensitivity, v => v.ToString("0.00"));
            Switch(play, "Invert vertical look", s.InvertY, s.SetInvertY);
            Row(play, "Screen shake", 0f, 1f, s.Shake, s.SetShake, Ui.Percent);
            Switch(play, Controls.Touch ? "Keep the chosen beast" : "Beastcaller: keep the chosen beast", s.KeepBeast, s.SetKeepBeast);
            Switch(play, "Aim assist", s.AimAssist, s.SetAimAssist);
            var pad = Ui.Box(play, "row between setting");
            Ui.Text(pad, "Controller", "text");
            Ui.Button(pad, "Set up", Native.GB_SetUpPad, "switch");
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
            Ui.Text(media, "Low turns off shadows and glow. The picture also gets coarser by itself when the game is not smooth.", "text small muted");
            Switch(media, "Show frame rate", s.ShowSpeed, s.SetShowSpeed);
            ShowQuality();

            _keys = Ui.Box(this, "column settings-column");
            ShowKeys();
            schedule.Execute(() => { if (_scheme != Controls.Scheme) ShowKeys(); }).Every(400);
        }

        readonly VisualElement _keys;
        int _scheme;

        void ShowKeys()
        {
            _scheme = Controls.Scheme;
            var keys = _keys;
            keys.Clear();
            Ui.Text(keys, "Controls", "h3");
            foreach (var (key, what) in Controls.Pad ? Pad : Controls.Touch ? Fingers : Keys)
            {
                var line = Ui.Box(keys, "row between setting-key");
                Ui.Text(line, what, "text");
                Ui.Text(line, key, "text strong");
            }
        }

        // Names as on an Xbox controller; on others the same places.
        static readonly (string, string)[] Pad =
        {
            ("Left stick", "Move"), ("Right stick", "Look"), ("RT", "Main attack"), ("LT", "Second ability"), ("RB", "Movement ability"), ("LB", "Special ability"),
            ("A", "Jump"), ("X", "Open, take, revive"), ("Y", "Reload, call back"), ("D-pad", "Cards and beasts"), ("Select", "Players or bracket"), ("Start", "Menu"),
        };

        static readonly (string, string)[] Fingers =
        {
            ("Left thumb", "Move"), ("Right side, drag", "Look around"), ("Large button", "Attack and aim"), ("Tap a sign", "Open, take, revive"),
            ("Tap a beast", "Send it next"), ("Tap a card", "Upgrade"),
        };

        static readonly (string, string)[] Keys =
        {
            ("W A S D", "Move"), ("Space", "Jump"), ("Left mouse button", "Main attack"), ("Right mouse button", "Second ability"),
            ("Shift", "Movement ability"), ("R", "Special ability"), ("F, and R reloads", "Special, Blackjack"),
            ("F, and R calls back", "Special, Beastcaller"), ("Mouse wheel", "Choose a beast"),
            ("E", "Open, take, revive"), ("1 2 3", "Choose a card"), ("Tab", "Players or bracket"), ("Esc", "Menu"),
        };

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
        readonly Label _account, _message, _secret;
        readonly CutButton _upgrade, _signOut, _others, _delete;
        readonly VisualElement _named, _devices, _secretBox;
        readonly TextField _old, _new;
        CutButton _asked; // waits for a second press
        string _askedCaption;

        public SettingsTab(UiContext context) : base(context, "records")
        {
            var panel = Ui.Panel(Root, "record-panel");
            Ui.Text(panel, "Settings", "h1");
            var scroll = Ui.Scroll(panel, "record-list");
            scroll.Add(new SettingsPanel(context.Services.Settings));
            Ui.Text(scroll, "Account", "h3 spaced");
            _account = Ui.Text(scroll, "", "text muted");

            _named = Ui.Box(scroll, "column");
            var row = Ui.Box(_named, "row password-row");
            var a = Ui.Box(row, "column grow");
            _old = Ui.Field(a, "Current password", 128, true);
            var b = Ui.Box(row, "column grow");
            _new = Ui.Field(b, "New password", 128, true);
            Ui.Button(row, "Change", ChangePassword, "small");
            _message = Ui.Text(scroll, "", "text small");
            _secretBox = Ui.Box(scroll, "row account-actions");
            _secret = Ui.Text(_secretBox, "", "secret-code");
            Ui.Button(_secretBox, "Copy", () => context.Services.Bridge.Copy(_secret.text), "small");

            row = Ui.Box(scroll, "row account-actions");
            _upgrade = Ui.Button(row, "Create an account", () => context.Root.Get<AuthScreen>("auth").AskUpgrade(), "primary small");
            _signOut = Ui.Button(row, "Sign out", SignOut, "small");
            _delete = Ui.Button(row, "Delete account", DeleteAccount, "small");

            var safety = Ui.Box(_named, "column");
            Ui.Text(safety, "Recovery code", "h3 spaced");
            Ui.Text(safety, "The code sets a new password if you forget yours. Enter your current password above to get a new one; the old code then stops working.",
                "text small muted");
            row = Ui.Box(safety, "row account-actions");
            Ui.Button(row, "Make a new code", NewCode, "small");
            Ui.Text(safety, "Signed in on", "h3 spaced");
            _devices = Ui.Box(safety, "column");
            _others = Ui.Button(safety, "Sign out everywhere else", EndOthers, "small end others");
        }

        public override void OnOpen()
        {
            Context.Stage.Frame(1.9f, 5f);
            _old.value = _new.value = "";
            Say("");
            LoadDevices();
        }

        public override void Refresh()
        {
            var p = Session.Profile;
            _account.text = p.guest
                ? $"You play as {p.name}. A guest's progress is lost when this browser forgets it. An account keeps it."
                : $"Signed in as {p.name}.";
            _upgrade.Show(p.guest);
            _named.Show(!p.guest);
            Calm();
            _delete.Caption.text = p.guest ? "Delete this guest" : "Delete account";
        }

        void Say(string text, string code = "")
        {
            Calm();
            _message.text = text;
            _secret.text = code;
            _secretBox.Show(code.Length > 0);
        }

        // The first press asks, the second one does it.
        bool Sure(CutButton button, string question, string warning)
        {
            if (_asked == button)
            {
                Calm();
                return true;
            }
            Say(warning);
            _asked = button;
            _askedCaption = button.Caption.text;
            button.Caption.text = question;
            return false;
        }

        void Calm()
        {
            if (_asked != null) _asked.Caption.text = _askedCaption;
            _asked = null;
        }

        void SignOut()
        {
            if (Session.Profile.guest && !Sure(_signOut, "Sign out and lose it?", "Nobody can sign in to a guest again. Create an account first to keep your progress.")) return;
            Context.Actions.SignOut();
        }

        void DeleteAccount()
        {
            bool guest = Session.Profile.guest;
            if (!guest && _old.value.Length == 0)
            {
                Say("Enter your current password first, then press Delete account again.");
                return;
            }
            if (!Sure(_delete, "Delete for good?", "This deletes your name, wins, unlocks and match history. It cannot be undone.")) return;
            Context.Api.DeleteAccount(_old.value, (reply, error) =>
            {
                if (reply == null) Say(error);
                else Context.Actions.SignOut();
            });
        }

        void ChangePassword()
        {
            Context.Api.ChangePassword(_old.value, _new.value, (reply, error) =>
            {
                Say(reply != null ? "Password changed. Other devices have been signed out." : error);
                if (reply == null) return;
                _old.value = _new.value = "";
                Session.Accept(reply);
                LoadDevices();
            });
        }

        void NewCode()
        {
            if (_old.value.Length == 0)
            {
                Say("Enter your current password first.");
                return;
            }
            Context.Api.NewRecoveryCode(_old.value, (reply, error) =>
            {
                if (reply == null)
                {
                    Say(error);
                    return;
                }
                _old.value = "";
                Say("Your new recovery code. Save it now, it is not shown again.", reply.recoveryCode);
            });
        }

        void LoadDevices()
        {
            _devices.Clear();
            _others.Show(false);
            if (Session.Profile.guest) return;
            Context.Api.Devices((reply, error) =>
            {
                _devices.Clear();
                if (reply == null)
                {
                    Ui.Text(_devices, error, "text small muted");
                    return;
                }
                foreach (var d in reply.sessions)
                {
                    var row = Ui.Box(_devices, "row between setting device-row");
                    Ui.Text(row, d.current ? $"{d.device}, this device" : $"{d.device}, last used {Day(d.lastUsedAt)}", "text");
                    if (!d.current) Ui.Button(row, "Sign out", () => Context.Api.EndDevice(d.id, Ended), "small");
                }
                _others.Show(reply.sessions.Length > 1);
            });
        }

        void EndOthers() => Context.Api.EndOtherDevices(Ended);

        void Ended(ErrorReply reply, string error)
        {
            if (reply == null) Say(error);
            LoadDevices();
        }

        static string Day(string iso) =>
            DateTime.TryParse(iso, CultureInfo.InvariantCulture, DateTimeStyles.None, out var at)
                ? at.ToString("d MMMM yyyy", CultureInfo.InvariantCulture) : "some time ago";
    }
}
