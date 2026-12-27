using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // Achievements grouped by character, with what each one unlocks.
    public sealed class AchievementsTab : MenuTab
    {
        readonly Label _count;
        readonly ScrollView _list;
        readonly VisualElement _filters;
        readonly Dictionary<string, CutButton> _filterButtons = new Dictionary<string, CutButton>();
        string _filter = "";

        public AchievementsTab(UiContext context) : base(context, "records")
        {
            var panel = Ui.Panel(Root, "record-panel");
            var head = Ui.Box(panel, "row between");
            Ui.Text(head, "Achievements", "h1");
            _count = Ui.Text(head, "", "h3 ember");
            Ui.Text(panel, "Each one unlocks another ability for its character.", "text muted");
            _filters = Ui.Box(panel, "row tabs");
            AddFilter("", "All");
            foreach (var c in Catalog.characters) AddFilter(c.id, c.name);
            _list = Ui.Scroll(panel, "record-list");
        }

        void AddFilter(string id, string name)
        {
            _filterButtons[id] = Ui.Button(_filters, name, () => { _filter = id; Refresh(); }, "tab");
        }

        public override void OnOpen() => Context.Stage.Frame(1.9f, 5f);

        public override void Refresh()
        {
            foreach (var f in _filterButtons) f.Value.Toggle("active", f.Key == _filter);
            _list.Clear();
            int done = 0;
            foreach (var a in Catalog.achievements)
            {
                var p = Session.Progress(a.id);
                bool has = p != null && p.done;
                if (has) done++;
                if (_filter.Length > 0 && a.charId != _filter) continue;
                Row(a, p, has);
            }
            _count.text = $"{done} of {Catalog.achievements.Length}";
        }

        void Row(AchievementInfo a, AchievementRecord p, bool done)
        {
            var row = Ui.Panel(_list, "achievement" + (done ? " done" : ""));
            var ability = Catalog.Ability(a.unlocks);
            Ui.Icon(row, GlyphData.ForAbility(ability), "achievement-glyph");
            var text = Ui.Box(row, "column grow");
            Ui.Text(text, a.name, "h3");
            Ui.Text(text, a.desc, "text muted");
            float min = p != null && p.min > 0f ? p.min : Mathf.Max(1f, a.goal), value = p != null ? p.value : 0f;
            if (!done && min > 1f)
            {
                var line = Ui.Box(text, "row progress-line");
                Ui.Bar(line, "progress").Set(value / min);
                Ui.Text(line, $"{value:0} / {min:0}", "text small muted");
            }
            var reward = Ui.Box(row, "reward");
            Ui.Text(reward, done ? "Unlocked" : "Unlocks", done ? "text small ready" : "text small muted");
            Ui.Text(reward, ability != null ? ability.name : "", "text strong right-text");
            Ui.Text(reward, Catalog.Character(a.charId)?.name ?? "", "text small muted");
        }
    }

    public sealed class LeaderboardTab : MenuTab
    {
        static readonly string[] Keys = { "wins", "kills", "xp" };
        static readonly string[] Titles = { "Wins", "Eliminations", "Experience" };

        static readonly string[] Modes = { "all", "br", "duel", "cup" };
        static readonly string[] ModeTitles = { "All modes", "Battle royale", "1v1", "Tournament" };
        static readonly string[] Periods = { "all", "month", "week" };
        static readonly string[] PeriodTitles = { "All time", "30 days", "7 days" };

        readonly CutButton[] _buttons = new CutButton[3], _modes = new CutButton[4], _periods = new CutButton[3];
        readonly ScrollView _list;
        readonly Label _note;
        int _by, _mode, _period;
        int _request;

        public LeaderboardTab(UiContext context) : base(context, "records")
        {
            var panel = Ui.Panel(Root, "record-panel");
            Ui.Text(panel, "Leaderboard", "h1");
            Tabs(Ui.Box(panel, "row tabs"), _buttons, Titles, "tab", i => _by = i);
            var filters = Ui.Box(panel, "row between board-filters");
            Tabs(Ui.Box(filters, "row"), _modes, ModeTitles, "tab small", i => _mode = i);
            Tabs(Ui.Box(filters, "row"), _periods, PeriodTitles, "tab small", i => _period = i);
            var head = Ui.Box(panel, "row leader-row leader-head");
            Cells(head, "", "Player", "Wins", "Matches", "Elim.", "XP");
            _list = Ui.Scroll(panel, "record-list");
            _note = Ui.Text(panel, "", "text muted");
        }

        void Tabs(VisualElement row, CutButton[] buttons, string[] titles, string classes, System.Action<int> choose)
        {
            for (int i = 0; i < titles.Length; i++)
            {
                int index = i;
                buttons[i] = Ui.Button(row, titles[i], () => { choose(index); Load(); }, classes);
            }
        }

        static void Mark(CutButton[] buttons, int active)
        {
            for (int i = 0; i < buttons.Length; i++) buttons[i].Toggle("active", i == active);
        }

        static void Cells(VisualElement row, string rank, string name, string wins, string matches, string kills, string xp)
        {
            Ui.Text(row, rank, "leader-rank");
            Ui.Text(row, name, "leader-name");
            Ui.Text(row, wins, "leader-cell");
            Ui.Text(row, matches, "leader-cell");
            Ui.Text(row, kills, "leader-cell");
            Ui.Text(row, xp, "leader-cell");
        }

        public override void OnOpen()
        {
            Context.Stage.Frame(1.9f, 5f);
            Load();
        }

        public override void Refresh() { }

        void Load()
        {
            Mark(_buttons, _by);
            Mark(_modes, _mode);
            Mark(_periods, _period);
            _note.text = "Loading";
            int request = ++_request;
            Context.Api.Leaderboard(Keys[_by], Modes[_mode], Periods[_period], (reply, error) =>
            {
                if (request != _request) return; // another tab was opened meanwhile
                _list.Clear();
                if (reply == null)
                {
                    _note.text = error;
                    return;
                }
                foreach (var r in reply.rows)
                {
                    var row = Ui.Box(_list, "row leader-row" + (r.name == Session.Profile.name ? " you" : r.rank <= 3 ? " top" : ""));
                    Cells(row, IntText.Get(r.rank), r.name, r.wins.ToString("N0"), r.matches.ToString("N0"), r.kills.ToString("N0"), r.xp.ToString("N0"));
                }
                _note.text = reply.rows.Length == 0 ? "Nobody is on this board yet. Win a match and be the first." :
                    reply.you > 0 ? $"You are number {reply.you}, with {reply.youRow.wins:N0} wins, {reply.youRow.kills:N0} eliminations and {reply.youRow.xp:N0} experience." :
                    Session.Profile.guest ? "Guests are not listed. Create an account in Settings to take part." : "Play a match to get on the board.";
            });
        }
    }
}
