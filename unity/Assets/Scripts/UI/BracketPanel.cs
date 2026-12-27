using System.Collections.Generic;
using UnityEngine.UIElements;

namespace Game
{
    // The tournament tree: one column for each stage, winners move to the right. Shown between fights and with the scores key.
    public sealed class BracketPanel
    {
        readonly MatchRunner _run;
        readonly VisualElement _root, _columns;
        readonly List<Label> _slots = new List<Label>();
        readonly int _teams;

        public BracketPanel(VisualElement parent, MatchRunner run)
        {
            _run = run;
            _root = Ui.Panel(parent, "bracket");
            _root.Show(false);
            var mode = run.Context.Mode;
            if (!mode.cup) return;
            _teams = mode.players / mode.teamSize;
            Ui.Text(_root, mode.name, "h2 bracket-title");
            _columns = Ui.Box(_root, "row bracket-columns");
            for (int n = _teams; n >= 1; n /= 2)
            {
                var column = Ui.Box(_columns, "bracket-column");
                Ui.Text(column, Stage(n), "text small muted bracket-head");
                for (int i = 0; i < n; i++)
                {
                    var cell = Ui.Box(column, "bracket-cell");
                    _slots.Add(Ui.Text(cell, "", "text bracket-slot"));
                }
            }
        }

        static string Stage(int teams) =>
            teams == 1 ? "Winner" : teams == 2 ? "Final" : teams == 4 ? "Semi-finals" : teams == 8 ? "Quarter-finals" : $"Round of {teams}";

        public void Apply(RoundMsg m)
        {
            if (_teams == 0 || m.bracket.Length != _slots.Count) return;
            for (int at = 0, n = _teams; n >= 1; at += n, n /= 2)
                for (int i = 0; i < n; i++)
                {
                    int team = m.bracket[at + i];
                    int next = n > 1 ? m.bracket[at + n + i / 2] : -1;
                    var slot = _slots[at + i];
                    slot.text = team < 0 ? "" : Name(team);
                    slot.Toggle("own", team == _run.Context.Team);
                    slot.Toggle("lost", team >= 0 && next >= 0 && next != team);
                    slot.Toggle("won", team >= 0 && (next == team || n == 1));
                }
        }

        string Name(int team)
        {
            if (team == _run.Context.Team) return _run.Context.Mode.teamSize > 1 ? "Your team" : "You";
            return TeamName(_run.Context, team);
        }

        // One player: their name. A team: whoever is first in it, a person before a bot, "and friends".
        public static string TeamName(MatchContext context, int team)
        {
            RosterEntry best = null;
            foreach (var r in context.Roster)
                if (r.team == team && (best == null || r.human && !best.human)) best = r;
            return best == null ? "" : context.Mode.teamSize > 1 ? $"Team {best.name}" : best.name;
        }

        const float VerdictTime = 1.8f; // "You are through" stands alone first
        float _between;

        // `covered`: a dialog such as the result card is open.
        public void Tick(float dt, bool asked, bool covered)
        {
            var r = _run.Round;
            bool between = r != null && (r.phase == "end" || r.phase == "wait") && _run.Offer == null;
            _between = between ? _between + dt : 0f;
            _root.Show(_teams > 0 && r != null && !covered && (asked || _between > VerdictTime));
        }
    }
}
