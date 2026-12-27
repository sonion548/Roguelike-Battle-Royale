using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // The tournament tree: one column for each stage, winners move to the right. Shown between fights, with the scores key, and from the result card.
    public sealed class BracketPanel
    {
        const int FinalWins = 2;
        const float Line = 2f, GoldLine = 3f;
        static readonly Color Joint = Palette.Alpha(Palette.Mist, 0.45f);

        sealed class Slot
        {
            public VisualElement Box, Dot, Wins;
            public Label Name;
        }

        readonly MatchRunner _run;
        readonly GameSettings _settings;
        readonly VisualElement _home, _root, _columns;
        readonly CutButton _close;
        readonly List<Slot> _slots = new List<Slot>();
        readonly int _teams;
        int[] _bracket;
        float _pulse, _between;
        bool _dim;

        public bool Shown { get; private set; }
        public bool Pinned { get; private set; } // opened from the result card

        public BracketPanel(VisualElement parent, MatchRunner run, GameSettings settings)
        {
            _run = run;
            _settings = settings;
            _home = parent;
            _root = Ui.Panel(parent, "bracket");
            _root.Show(false);
            var mode = run.Context.Mode;
            if (!mode.cup) return;
            _teams = mode.players / mode.teamSize;
            Ui.Text(_root, mode.name, "h2 bracket-title");
            _close = Ui.Button(_root, "Close", () => Pin(null), "small bracket-close");
            _close.Show(false);
            _columns = Ui.Box(_root, $"row bracket-columns teams-{_teams}");
            for (int n = _teams; n >= 1; n /= 2)
            {
                var column = Ui.Box(_columns, "bracket-column");
                Ui.Text(column, Stage(n), "text small muted bracket-head");
                VisualElement pair = null;
                for (int i = 0; i < n; i++)
                {
                    if (i % 2 == 0) pair = Ui.Box(column, n == _teams ? "bracket-pair first" : "bracket-pair");
                    _slots.Add(MakeSlot(Ui.Box(pair, "bracket-cell"), n == 2));
                }
            }
            _columns.generateVisualContent += DrawLines;
            _columns.RegisterCallback<GeometryChangedEvent>(_ => _columns.MarkDirtyRepaint());
        }

        static Slot MakeSlot(VisualElement cell, bool final)
        {
            var slot = new Slot { Box = Ui.Box(cell, "bracket-slot") };
            slot.Dot = Ui.Box(slot.Box, "bracket-dot");
            slot.Dot.Show(false);
            slot.Name = Ui.Text(slot.Box, "?", "text bracket-name");
            if (!final) return slot;
            slot.Wins = Ui.Box(slot.Box, "row bracket-wins");
            for (int i = 0; i < FinalWins; i++) Ui.Box(slot.Wins, "bracket-win");
            slot.Wins.Show(false);
            return slot;
        }

        // Over the result card, inside `host`; null puts it back into the HUD.
        public void Pin(VisualElement host)
        {
            if (_teams == 0 || Pinned == (host != null)) return;
            Pinned = host != null;
            (host ?? _home).Add(_root);
            _close.Show(Pinned);
            Shown = Pinned;
            _root.Show(Shown);
        }

        static string Stage(int teams) =>
            teams == 1 ? "Winner" : teams == 2 ? "Final" : teams == 4 ? "Semi-finals" : teams == 8 ? "Quarter-finals" : $"Round of {teams}";

        public void Apply(RoundMsg m)
        {
            if (_teams == 0 || m.bracket.Length != _slots.Count) return;
            _bracket = m.bracket;
            bool live = (m.phase == "fight" || m.phase == "wait") && m.fights > 0;
            for (int at = 0, n = _teams; n > 1; at += n, n /= 2)
            {
                bool open = false;
                for (int i = 0; i < n; i += 2)
                {
                    int a = m.bracket[at + i], b = m.bracket[at + i + 1], next = m.bracket[at + n + i / 2];
                    if (next < 0) open = true;
                    if (at == 0)
                    {
                        Fill(_slots[i], a, false);
                        Fill(_slots[i + 1], b, false);
                    }
                    Fill(_slots[at + n + i / 2], next, live && a >= 0 && b >= 0 && next < 0);
                    Outcome(_slots[at + i], a, next);
                    Outcome(_slots[at + i + 1], b, next);
                }
                if (open) live = false; // the first stage with an open fight is the one being played
            }
            _slots[_slots.Count - 1].Box.Toggle("won", m.bracket[_slots.Count - 1] >= 0);
            for (int side = 0; side < 2; side++)
            {
                var wins = _slots[_slots.Count - 3 + side].Wins;
                bool known = m.finalWins.Length == 2;
                wins.Show(known);
                for (int i = 0; i < FinalWins; i++) wins[i].Toggle("on", known && i < m.finalWins[side]);
            }
            _columns.MarkDirtyRepaint();
        }

        void Fill(Slot slot, int team, bool running)
        {
            slot.Name.text = team >= 0 ? Name(team) : running ? "Fighting" : "?";
            slot.Dot.Show(running);
            slot.Box.Toggle("own", team >= 0 && team == _run.Context.Team);
            slot.Box.Toggle("unknown", team < 0);
            slot.Box.Toggle("running", running);
        }

        static void Outcome(Slot slot, int team, int next)
        {
            slot.Box.Toggle("lost", team >= 0 && next >= 0 && next != team);
            slot.Box.Toggle("won", team >= 0 && next == team);
        }

        // From each pair to the cell of its winner; the winner's half is gold and lies on top.
        void DrawLines(MeshGenerationContext ctx)
        {
            if (_bracket == null || !(_columns.layout.width >= 2f)) return; // also false for NaN
            int quads = (_teams - 1) * 5, vertex = 0;
            var mesh = ctx.Allocate(quads * 4, quads * 6);
            for (int at = 0, n = _teams; n > 1; at += n, n /= 2)
                for (int i = 0; i < n; i += 2)
                {
                    int next = _bracket[at + n + i / 2];
                    int top = at + i, winner = next < 0 ? -1 : next == _bracket[top] ? 0 : 1;
                    Rect a = Place(_slots[top].Box), b = Place(_slots[top + 1].Box), to = Place(_slots[at + n + i / 2].Box);
                    float middle = (a.xMax + to.xMin) * 0.5f, y = to.center.y;
                    int first = winner == 0 ? 1 : 0;
                    for (int k = 0; k < 2; k++)
                    {
                        int side = k == 0 ? first : 1 - first;
                        var from = side == 0 ? a : b;
                        bool gold = side == winner;
                        float half = (gold ? GoldLine : Line) * 0.5f, start = from.center.y;
                        var color = gold ? Palette.Gold : Joint;
                        Quad(mesh, ref vertex, from.xMax, start - half, middle + half, start + half, color);
                        // The vertical part starts where the horizontal one ends, so that see-through lines do not overlap.
                        if (side == 0) Quad(mesh, ref vertex, middle - half, start + half, middle + half, y + (gold ? half : 0f), color);
                        else Quad(mesh, ref vertex, middle - half, y - (gold ? half : 0f), middle + half, start - half, color);
                    }
                    float thick = (winner >= 0 ? GoldLine : Line) * 0.5f;
                    Quad(mesh, ref vertex, middle + thick, y - thick, to.xMin, y + thick, winner >= 0 ? Palette.Gold : Joint);
                }
        }

        Rect Place(VisualElement e)
        {
            var rect = e.layout;
            float x = 0f, y = 0f;
            for (var p = e; p != null && p != _columns; p = p.parent)
            {
                x += p.layout.x;
                y += p.layout.y;
            }
            return new Rect(x, y, rect.width, rect.height);
        }

        static void Quad(MeshWriteData mesh, ref int vertex, float x0, float y0, float x1, float y1, Color color)
        {
            CutMesh.Vertex(mesh, new Vector2(x0, y0), color);
            CutMesh.Vertex(mesh, new Vector2(x1, y0), color);
            CutMesh.Vertex(mesh, new Vector2(x1, y1), color);
            CutMesh.Vertex(mesh, new Vector2(x0, y1), color);
            CutMesh.Triangle(mesh, vertex, vertex + 1, vertex + 2);
            CutMesh.Triangle(mesh, vertex, vertex + 2, vertex + 3);
            vertex += 4;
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
        const float ResultTime = 3f;    // after your last fight the result card comes instead

        // `covered`: a dialog such as the result card is open.
        public void Tick(float dt, bool asked, bool covered)
        {
            if (_teams == 0) return;
            var r = _run.Round;
            bool between = r != null && (r.phase == "end" || r.phase == "wait") && _run.Offer == null;
            _between = between ? _between + dt : 0f;
            bool ownLast = r != null && _run.Result != null && r.last.Length > 0;
            Shown = Pinned || r != null && !covered && (asked || _between > (ownLast ? ResultTime : VerdictTime));
            _root.Show(Shown);
            if (Shown) Pulse(dt);
        }

        void Pulse(float dt)
        {
            _pulse = Mathf.Repeat(_pulse + dt, 1.4f);
            bool dim = !_settings.ReduceFlashes && _pulse > 0.7f;
            if (dim == _dim) return;
            _dim = dim;
            foreach (var slot in _slots) slot.Dot.Toggle("dim", dim); // the style sheet fades it
        }
    }
}
