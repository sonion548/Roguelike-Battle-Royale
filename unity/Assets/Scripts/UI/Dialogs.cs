using System;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // Waiting for a match.
    public sealed class QueueScreen : Screen
    {
        static readonly string[] Tips =
        {
            "Camps with a red rim hold the best gold, and something big guarding it.",
            "An ability holds four upgrades of any tier, but only one Legendary. A full one can swap.",
            "Gold is only worth something in a chest. Spend it before a fight, not after.",
            "The storm hurts more with every circle. Leave early with a full pack.",
            "Barrier soaks up damage before your health does, but it fades.",
            "A downed teammate can be revived by holding E. So can you.",
            "Win ten battle royales with a character to unlock their mastery passive. 1v1 wins do not count.",
        };

        readonly Label _mode, _count, _time, _note, _tip;
        readonly Bar _bar;
        float _waited, _eta, _tipIn;
        int _tipIndex;

        public QueueScreen(UiContext context) : base(context, "queue")
        {
            var card = Ui.Panel(Root, "queue-card");
            var head = Ui.Box(card, "row between");
            _mode = Ui.Text(head, "", "h2");
            _time = Ui.Text(head, "0:00", "h2 muted");
            _count = Ui.Text(card, "Joining the queue", "text");
            _bar = Ui.Bar(card, "queue-bar");
            _note = Ui.Text(card, "", "text small muted");
            Ui.Button(card, "Cancel", () => Actions.CancelQueue(), "small end");
            var tip = Ui.Panel(Root, "tip-card");
            Ui.Text(tip, "Field note", "h3 ember");
            _tip = Ui.Text(tip, "", "text");
        }

        public override void OnShow()
        {
            _waited = 0f;
            _eta = 0f;
            _tipIn = 0f;
            _tipIndex = UnityEngine.Random.Range(0, Tips.Length);
            _mode.text = Session.Mode?.name ?? "";
            _count.text = "Joining the queue";
            _note.text = "";
            _bar.Set(0f);
        }

        public void Apply(QueuedMsg m)
        {
            _mode.text = Catalog.Mode(m.mode)?.name ?? "";
            _eta = m.eta;
            if (m.reason == "party")
            {
                _count.text = $"Waiting for your party: {m.humans} of {m.need} ready";
                _note.text = "Everyone in the party has to press play.";
            }
            else if (m.reason == "full")
            {
                _count.text = "Every match is running at the moment";
                _note.text = m.ahead == 0 ? "You are next in line." : m.ahead == 1 ? "One group is before you." : $"{m.ahead} groups are before you.";
            }
            else
            {
                _count.text = m.humans == 1 ? "1 player so far" : $"{m.humans} players so far";
                _note.text = "Bots take the empty places when the timer runs out.";
            }
        }

        public override void Tick(float dt)
        {
            _waited += dt;
            _time.text = IntText.Clock(_waited);
            if (_eta > 0f)
            {
                _eta = Mathf.Max(0.01f, _eta - dt);
                _bar.Set(_waited / (_waited + _eta));
            }
            _tipIn -= dt;
            if (_tipIn > 0f) return;
            _tipIn = 7f;
            _tip.text = Tips[_tipIndex++ % Tips.Length];
        }
    }

    // Building the island after a match was found.
    public sealed class LoadingScreen : Screen
    {
        readonly Label _mode;
        readonly Bar _bar;

        public LoadingScreen(UiContext context) : base(context, "loading")
        {
            var card = Ui.Box(Root, "loading-card");
            Ui.Text(card, "Match found", "text muted");
            _mode = Ui.Text(card, "", "h1");
            _bar = Ui.Bar(card, "queue-bar");
        }

        public void Begin(ModeInfo mode)
        {
            _mode.text = mode.name;
            _bar.Set(0f);
        }

        public void Set(float progress) => _bar.Set(progress);
    }

    // Escape during a match. The match goes on.
    public sealed class PauseScreen : Screen
    {
        readonly CutButton _leave;
        bool _sure;

        public PauseScreen(UiContext context) : base(context, "pause scrim")
        {
            var card = Ui.Panel(Root, "pause-card");
            var head = Ui.Box(card, "row between");
            Ui.Text(head, "Menu", "h1");
            Ui.Text(head, "The match keeps running", "text muted");
            var scroll = Ui.Scroll(card, "pause-scroll");
            scroll.Add(new SettingsPanel(context.Services.Settings));
            var row = Ui.Box(card, "row between");
            _leave = Ui.Button(row, "Leave match", Leave, "danger");
            Ui.Button(row, "Back to the match", () => Actions.Resume(), "primary");
        }

        public override void OnShow() => Ask(false);

        void Leave()
        {
            if (_sure) Actions.LeaveMatch();
            else Ask(true);
        }

        void Ask(bool sure)
        {
            _sure = sure;
            _leave.Caption.text = sure ? "Really leave?" : "Leave match";
        }
    }

    // Connection trouble. While retrying it is only information; a final state needs the player.
    public sealed class ConnectionScreen : Screen
    {
        readonly Label _title, _text;
        readonly CutButton _button;
        readonly VisualElement _pulse;
        Action _action;
        string _lost = "";
        float _retryIn;
        bool _counting;

        public ConnectionScreen(UiContext context) : base(context, "connection scrim")
        {
            var card = Ui.Panel(Root, "connection-card");
            _pulse = Ui.Box(card, "pulse");
            _title = Ui.Text(card, "", "h2");
            _text = Ui.Text(card, "", "text");
            _button = Ui.Button(card, "", () => _action?.Invoke(), "primary");
        }

        public void Retrying(float delay, bool inMatch, string reason)
        {
            _lost = reason == "restarting" ? "The server is restarting" : reason == "busy" ? "The server is busy" : reason == "slow" ? "Your connection is too slow" : "Connection lost";
            _title.text = _lost;
            _counting = true;
            _retryIn = delay;
            _text.text = inMatch ? "Your place in the match is kept for a short while. Trying again." : "Trying again.";
            _pulse.Show(true);
            _button.Show(false);
        }

        public void Final(string state)
        {
            _counting = false;
            _pulse.Show(false);
            _button.Show(true);
            _action = () => Actions.Reconnect();
            switch (state)
            {
                case "replaced":
                    Set("Playing somewhere else", "Your account was opened in another tab or on another device, so this one was disconnected.", "Play here");
                    break;
                case "auth":
                    Set("Signed out", "Your session has expired. Sign in again to continue.", "Sign in");
                    _action = () => Actions.SignOut();
                    break;
                case "version":
                    Set("New version available", "The game was updated while you were playing. Reload to get the new version.", "Reload");
                    _action = () => Context.Services.Bridge.Reload();
                    break;
                default:
                    Set("Disconnected by the server", "The server closed this connection. Wait a moment before you try again.", "Try again");
                    break;
            }
        }

        void Set(string title, string text, string button)
        {
            _title.text = title;
            _text.text = text;
            _button.Caption.text = button;
        }

        public override void Tick(float dt)
        {
            if (!_counting) return;
            _retryIn = Mathf.Max(0f, _retryIn - dt);
            _title.text = _retryIn > 0.5f ? $"{_lost}, retrying in {Mathf.CeilToInt(_retryIn)}" : "Reconnecting";
        }
    }

    // End of a match.
    public sealed class ResultsScreen : Screen
    {
        readonly Label _headline, _sub, _fallen, _xp, _note, _mastery;
        readonly VisualElement _stats, _unlocks, _pips;
        readonly CutPanel _card;
        readonly CutButton _spectate, _tree;

        public BracketPanel Bracket { private get; set; } // of the match that is running

        public ResultsScreen(UiContext context) : base(context, "results")
        {
            _card = Ui.Panel(Root, "results-card");
            _headline = Ui.Text(_card, "", "headline");
            _sub = Ui.Text(_card, "", "h3 muted");
            _fallen = Ui.Text(_card, "", "text result-fallen");
            _stats = Ui.Box(_card, "row result-stats");
            _xp = Ui.Text(_card, "", "h2 ember");
            _note = Ui.Text(_card, "", "text");
            _unlocks = Ui.Box(_card, "column");
            _mastery = Ui.Text(_card, "", "text");
            _pips = Ui.Box(_card, "row pips");
            for (int i = 0; i < Catalog.masteryWins; i++) Ui.Box(_pips, "pip");
            var row = Ui.Box(_card, "row between result-actions");
            Ui.Button(row, "Back to menu", () => Actions.LeaveMatch(), "");
            _spectate = Ui.Button(row, "Keep watching", () => Actions.Resume(), "");
            _tree = Ui.Button(row, "Bracket", () => Bracket?.Pin(Root), "");
            Ui.Button(row, "Play again", () => { Actions.LeaveMatch(); Actions.Play(); }, "primary");
        }

        public override void OnHide() => Bracket?.Pin(null);

        public void Fill(ResultMsg r, MatchContext match, string fallen)
        {
            _fallen.text = fallen;
            _fallen.Show(!r.won && fallen.Length > 0);
            bool duel = match.Mode.duel, cup = match.Mode.cup;
            _headline.text = r.won ? "Victory" : duel ? "Defeat" : $"#{r.place}";
            _headline.Toggle("won", r.won);
            _card.Accent = r.won ? Palette.Gold : Palette.Mist;
            _sub.text = duel ? (r.won ? "The island is yours" : "Your rival won the duel") :
                r.won ? cup ? $"Winner of the {match.Mode.name}" : $"Last of {r.total} standing" : $"of {r.total} in {match.Mode.name}";
            _stats.Clear();
            Stat("Eliminations", r.kills.ToString());
            Stat("Damage to players", r.damage.ToString("N0"));
            Stat("Level", r.level.ToString());
            Stat("Time", IntText.Clock(r.seconds));
            _xp.text = r.pending ? "Saving" : $"+{r.xp:N0} experience";
            _note.text = r.note;
            _note.Show(r.note.Length > 0);
            _unlocks.Clear();
            if (r.unlocked != null)
                foreach (var name in r.unlocked)
                {
                    var line = Ui.Panel(_unlocks, "unlock-line");
                    Ui.Icon(line, "check", "unlock-glyph");
                    Ui.Text(line, $"Unlocked: {name}", "text strong");
                }
            var me = match.Player(match.You);
            string who = Catalog.Character(me?.charId)?.name ?? "";
            int wins = Mathf.Clamp(r.masteryWins, 0, Catalog.masteryWins);
            _mastery.text = wins >= Catalog.masteryWins ? $"{who} mastered" : $"{who} mastery: {wins} of {Catalog.masteryWins} battle royale wins";
            _mastery.Show(match.Mode.br);
            _pips.Show(match.Mode.br);
            for (int i = 0; i < _pips.childCount; i++) _pips[i].Toggle("on", i < wins);
            _spectate.Show(!r.won && !duel);
            _tree.Show(cup);
            _card.Toggle("cup", cup);
        }

        // Nothing is left to watch.
        public void MatchOver(string winner)
        {
            _spectate.Show(false);
            if (winner.Length > 0) _sub.text += $", won by {winner}";
        }

        void Stat(string name, string value)
        {
            var box = Ui.Box(_stats, "result-stat");
            Ui.Text(box, value, "result-value");
            Ui.Text(box, name, "text small muted");
        }
    }
}
