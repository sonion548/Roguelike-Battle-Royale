using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // First screen: sign in, create an account, play as a guest, or get back in with the recovery code.
    // Guests use it again to keep their progress. A new recovery code is shown here once, before the menu.
    public sealed class AuthScreen : Screen
    {
        enum Form { SignIn, Register, Upgrade, Recover }

        readonly CutButton _loginTab, _registerTab, _submit, _guest, _back, _forgot, _merge, _done;
        readonly TextField _name, _password, _code;
        readonly Label _heading, _message, _hint, _secret, _notice, _passwordLabel;
        readonly VisualElement _tabs, _form, _codeBox, _after, _secretBox;
        Form _mode;
        bool _isGuest, _busy;
        Form _next = Form.SignIn; // what the next OnShow opens

        public AuthScreen(UiContext context) : base(context, "auth")
        {
            var side = Ui.Panel(Root, "auth-card");
            Ui.Text(side, "Galebreak", "brand brand-large");
            Ui.Text(side, "Raid camps. Crack chests. Outlast the storm.", "text muted");

            _form = Ui.Box(side, "column");
            _tabs = Ui.Box(_form, "row tabs");
            _loginTab = Ui.Button(_tabs, "Sign in", () => SetMode(Form.SignIn), "tab");
            _registerTab = Ui.Button(_tabs, "New account", () => SetMode(_isGuest ? Form.Upgrade : Form.Register), "tab");
            _heading = Ui.Text(_form, "", "h2 auth-heading");
            _name = Ui.Field(_form, "Name", 16);
            _codeBox = Ui.Box(_form, "column");
            _code = Ui.Field(_codeBox, "Recovery code", 64);
            _passwordLabel = Ui.Text(_form, "Password", "field-label");
            _password = Ui.Add(_form, new TextField { maxLength = 128, isPasswordField = true }, "field");
            _hint = Ui.Text(_form, "", "text small muted");
            _message = Ui.Text(_form, "", "text error");
            _submit = Ui.Button(_form, "Sign in", Submit, "primary wide");
            _guest = Ui.Button(_form, "Play as guest", PlayAsGuest, "wide");
            _forgot = Ui.Button(_form, "Forgot your password?", () => SetMode(Form.Recover), "wide small");
            _back = Ui.Button(_form, "Back", Back, "wide");
            // Enter in any field submits.
            foreach (var f in new[] { _name, _code, _password })
                f.RegisterCallback<KeyDownEvent>(e => { if (e.keyCode == KeyCode.Return || e.keyCode == KeyCode.KeypadEnter) Submit(); }, TrickleDown.TrickleDown);

            _after = Ui.Box(side, "column auth-after");
            _notice = Ui.Text(_after, "", "text");
            _secretBox = Ui.Box(_after, "column");
            _secret = Ui.Text(_secretBox, "", "secret-code");
            Ui.Button(_secretBox, "Copy the code", () => context.Services.Bridge.Copy(_secret.text), "wide small");
            _merge = Ui.Button(_after, "Add it to this account", MergeGuest, "primary wide");
            _done = Ui.Button(_after, "Continue", () => context.Root.ShowPage("menu"), "wide");
        }

        // Turns the running guest account into a real one.
        public void AskUpgrade()
        {
            _next = Form.Upgrade;
            Context.Root.ShowPage("auth");
        }

        public override void OnShow()
        {
            Context.Stage.Frame(1.1f, 5.4f);
            _isGuest = Session.SignedIn && Session.Profile.guest;
            _form.Show(true);
            _after.Show(false);
            _password.value = _code.value = "";
            SetMode(_next);
        }

        public override void OnHide()
        {
            _next = Form.SignIn;
            _secret.text = "";
            _password.value = _code.value = "";
        }

        public void Explain(string text) => _message.text = text;

        void SetMode(Form mode)
        {
            _mode = mode;
            bool recover = mode == Form.Recover, fresh = mode == Form.Register || mode == Form.Upgrade;
            _tabs.Show(!recover);
            _loginTab.Toggle("active", mode == Form.SignIn);
            _registerTab.Toggle("active", fresh);
            _heading.Show(recover || _isGuest);
            _heading.text = recover ? "Set a new password" : "Keep your progress";
            _codeBox.Show(recover);
            _passwordLabel.text = recover ? "New password" : "Password";
            _hint.text = recover ? "You were given the code when you made the account. All devices are signed out, and you get a new code."
                : fresh ? "3 to 16 letters, numbers, - or _. Passwords need at least 8 characters."
                : _isGuest ? "Sign in to an account you already have. You can then add this guest's progress to it." : "";
            _hint.Show(_hint.text.Length > 0);
            _submit.Caption.text = recover ? "Set password and sign in" : mode == Form.Upgrade ? "Save my progress" : fresh ? "Create account" : "Sign in";
            _guest.Show(!_isGuest && !recover);
            _forgot.Show(mode == Form.SignIn);
            _back.Show(_isGuest || recover);
            _message.text = "";
        }

        void Back()
        {
            if (_mode == Form.Recover) SetMode(Form.SignIn);
            else Context.Root.ShowPage("menu");
        }

        void Submit()
        {
            if (_busy) return;
            string name = _name.value.Trim(), password = _password.value, code = _code.value.Trim();
            if (name.Length < 3 || password.Length == 0 || (_mode == Form.Recover && code.Length == 0))
            {
                Fail(_mode == Form.Recover ? "Enter your name, the recovery code and a new password." : "Enter your name and password.");
                return;
            }
            Wait(true);
            if (_mode == Form.Recover) Context.Api.Recover(name, code, password, Finish);
            else if (_mode == Form.Upgrade) Context.Api.Upgrade(name, password, Finish);
            else if (_mode == Form.Register) Context.Api.Register(name, password, Finish);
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
            _password.value = _code.value = "";
            if (!string.IsNullOrEmpty(reply.recoveryCode)) ShowCode(reply.recoveryCode);
            else if (reply.guest != null && reply.guest.found) OfferMerge(reply.guest);
            else Context.Root.ShowPage("menu");
        }

        void ShowCode(string code)
        {
            After("This is your recovery code. Write it down or save it somewhere safe. If you forget your password, it is the only way back into "
                + "your account. It is not shown again.", false, "I have saved it");
            _secret.text = code;
            _secretBox.Show(true);
        }

        void OfferMerge(GuestFound g)
        {
            string matches = g.matches == 1 ? "1 match" : $"{g.matches:N0} matches", wins = g.wins == 1 ? "1 win" : $"{g.wins:N0} wins";
            After($"You played as {g.name} on this device: {matches}, {wins}, {g.xp:N0} experience. Do you want to add that to {Session.Profile.name}? "
                + "If you leave it, the guest's progress cannot be reached again.", true, "Leave it");
        }

        void After(string text, bool merge, string done)
        {
            _form.Show(false);
            _after.Show(true);
            _secretBox.Show(false);
            _notice.text = text;
            _merge.Show(merge);
            _done.Caption.text = done;
            _done.Toggle("primary", !merge);
        }

        void MergeGuest()
        {
            if (_busy) return;
            Wait(true);
            Context.Api.Merge((reply, error) =>
            {
                Wait(false);
                if (reply == null)
                {
                    _notice.text = error;
                    Context.Services.Audio.Play(Sfx.UiDeny, 0.6f);
                    return;
                }
                Session.Update(reply.user);
                Context.Root.ShowPage("menu");
            });
        }

        void Fail(string text)
        {
            _message.text = text;
            Context.Services.Audio.Play(Sfx.UiDeny, 0.6f);
        }

        void Wait(bool on)
        {
            _busy = on;
            foreach (var b in new[] { _submit, _guest, _merge, _done, _loginTab, _registerTab, _forgot, _back }) b.SetEnabled(!on);
            if (on) _message.text = "";
        }
    }
}
