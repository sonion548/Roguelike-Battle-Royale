using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // First screen: sign in, create an account, or play as a guest. Guests use it again to keep their progress.
    public sealed class AuthScreen : Screen
    {
        readonly CutButton _loginTab, _registerTab, _submit, _guest, _back;
        readonly TextField _name, _password;
        readonly Label _heading, _message, _hint;
        readonly VisualElement _tabs;
        bool _register, _upgrade, _busy;

        public AuthScreen(UiContext context) : base(context, "auth")
        {
            var side = Ui.Panel(Root, "auth-card");
            Ui.Text(side, "Galebreak", "brand brand-large");
            Ui.Text(side, "Raid camps. Crack chests. Outlast the storm.", "text muted");
            _tabs = Ui.Box(side, "row tabs");
            _loginTab = Ui.Button(_tabs, "Sign in", () => SetMode(false), "tab");
            _registerTab = Ui.Button(_tabs, "New account", () => SetMode(true), "tab");
            _heading = Ui.Text(side, "Keep your progress", "h2");
            _name = Ui.Field(side, "Name", 16);
            _password = Ui.Field(side, "Password", 128, true);
            _hint = Ui.Text(side, "3 to 16 letters, numbers, - or _. Passwords need at least 8 characters.", "text small muted");
            _message = Ui.Text(side, "", "text error");
            _submit = Ui.Button(side, "Sign in", Submit, "primary wide");
            _guest = Ui.Button(side, "Play as guest", PlayAsGuest, "wide");
            _back = Ui.Button(side, "Back", () => context.Root.ShowPage("menu"), "wide");
            // Enter in either field submits.
            foreach (var f in new[] { _name, _password })
                f.RegisterCallback<KeyDownEvent>(e => { if (e.keyCode == KeyCode.Return || e.keyCode == KeyCode.KeypadEnter) Submit(); }, TrickleDown.TrickleDown);
        }

        // Turns the running guest account into a real one.
        public void AskUpgrade()
        {
            _upgrade = true;
            Context.Root.ShowPage("auth");
        }

        public override void OnShow()
        {
            Context.Stage.Frame(1.1f, 5.4f);
            _tabs.Show(!_upgrade);
            _heading.Show(_upgrade);
            _guest.Show(!_upgrade);
            _back.Show(_upgrade);
            _password.value = "";
            SetMode(_upgrade);
        }

        public override void OnHide() => _upgrade = false;

        public void Explain(string text) => _message.text = text;

        void SetMode(bool register)
        {
            _register = register;
            _loginTab.Toggle("active", !register);
            _registerTab.Toggle("active", register);
            _hint.Show(register);
            _submit.Caption.text = _upgrade ? "Save my progress" : register ? "Create account" : "Sign in";
            _message.text = "";
        }

        void Submit()
        {
            if (_busy) return;
            string name = _name.value.Trim(), password = _password.value;
            if (name.Length < 3 || password.Length == 0)
            {
                Fail("Enter your name and password.");
                return;
            }
            Wait(true);
            if (_upgrade) Context.Api.Upgrade(name, password, Finish);
            else if (_register) Context.Api.Register(name, password, Finish);
            else Context.Api.Login(name, password, Finish);
        }

        void PlayAsGuest()
        {
            if (_busy) return;
            Wait(true);
            Context.Api.Guest(Finish);
        }

        void Finish(AuthReply reply, string error)
        {
            Wait(false);
            if (reply == null)
            {
                Fail(error);
                return;
            }
            Session.Accept(reply);
            Context.Root.ShowPage("menu");
        }

        void Fail(string text)
        {
            _message.text = text;
            Context.Services.Audio.Play(Sfx.UiDeny, 0.6f);
        }

        void Wait(bool on)
        {
            _busy = on;
            _submit.SetEnabled(!on);
            _guest.SetEnabled(!on);
            if (on) _message.text = "";
        }
    }
}
