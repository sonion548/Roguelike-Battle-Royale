using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // Health, barrier, level and experience, bottom left.
    public sealed class Vitals
    {
        readonly MatchRunner _run;
        readonly Bar _hp, _lost, _barrier, _xp;
        readonly NumberLabel _hpText, _maxText, _barrierText, _level, _gold;
        readonly VisualElement _root, _barrierRow;
        float _shownLost = 1f;

        public Vitals(VisualElement parent, MatchRunner run)
        {
            _run = run;
            _root = Ui.Panel(parent, "vitals");
            var level = Ui.Box(_root, "level");
            Ui.Text(level, "Level", "text small muted");
            _level = Ui.Number(level, "level-number");
            var bars = Ui.Box(_root, "column grow");
            var top = Ui.Box(bars, "row between");
            var numbers = Ui.Box(top, "row baseline");
            _hpText = Ui.Number(numbers, "hp-number");
            Ui.Text(numbers, "/", "text muted hp-slash");
            _maxText = Ui.Number(numbers, "text muted");
            _barrierRow = Ui.Box(numbers, "row barrier-row");
            Ui.Icon(_barrierRow, "boost_resolve", "barrier-glyph").Color = Palette.Barrier;
            _barrierText = Ui.Number(_barrierRow, "barrier-number");
            var purse = Ui.Box(top, "row purse");
            Ui.Icon(purse, "gold", "purse-glyph").Color = Palette.Gold;
            _gold = Ui.Number(purse, "gold-number");
            purse.Show(run.Context.Mode.br);
            var stack = Ui.Box(bars, "hp-stack");
            _lost = Ui.Bar(stack, "hp-lost");
            _hp = Ui.Bar(stack, "hp-bar");
            _barrier = Ui.Bar(stack, "hp-barrier");
            _xp = Ui.Bar(bars, "xp-bar");
        }

        public void Tick()
        {
            var me = _run.Shown;
            float max = Mathf.Max(1f, me[MeField.MaxHp]), hp = Mathf.Max(0f, me[MeField.Hp]), barrier = me[MeField.Barrier];
            _hpText.Set(Mathf.CeilToInt(hp));
            _maxText.Set(Mathf.RoundToInt(max));
            _hp.Set(hp / max);
            // The pale strip shows what the last blows took.
            _shownLost = hp / max > _shownLost ? hp / max : Mathf.MoveTowards(_shownLost, hp / max, Time.unscaledDeltaTime * 0.45f);
            _lost.Set(_shownLost);
            _barrier.Set(barrier / max);
            _barrierRow.Show(barrier >= 1f);
            _barrierText.Set(Mathf.CeilToInt(barrier));
            _level.Set((int)me[MeField.Level]);
            _xp.Show(!_run.Watching);
            _xp.Set(me[MeField.XpNext] > 0f ? me[MeField.Xp] / me[MeField.XpNext] : 1f);
            if (_gold.Set((int)me[MeField.Gold])) Pop(_gold);
            var you = _run.You;
            _root.Toggle("low", hp / max < 0.3f || _run.Alive && you != null && you.Has(Flag.Downed));
        }

        static void Pop(VisualElement e)
        {
            e.AddToClassList("pop");
            e.schedule.Execute(() => e.RemoveFromClassList("pop")).StartingIn(90);
        }
    }

    // The four abilities, bottom middle.
    public sealed class AbilityBar
    {
        sealed class Tile
        {
            public VisualElement Root;
            public Glyph Glyph;
            public Radial Radial;
            public Label Time, Key;
            public NumberLabel Charges;
            public VisualElement[] Tiers;
            public string AbilityId = "";
            public bool Ready = true;
        }

        readonly MatchRunner _run;
        readonly Catalog _catalog;
        static readonly int[] Slots = { Btn.Primary, Btn.Secondary, Btn.Utility, Btn.Special };
        readonly Tile[] _tiles = new Tile[4];
        BuildMsg _build;
        int _scheme = -1;
        bool _magazine;

        public AbilityBar(VisualElement parent, MatchRunner run, Catalog catalog, TouchPads pads)
        {
            _run = run;
            _catalog = catalog;
            var row = Ui.Box(parent, "abilities");
            for (int i = 0; i < 4; i++)
            {
                var t = new Tile();
                var column = Ui.Box(row, "ability-column slot-" + i);
                t.Root = Ui.Panel(column, "hud-ability");
                pads.Add(t.Root, Slots[i]);
                t.Glyph = Ui.Icon(t.Root, "", "hud-ability-glyph");
                var clip = Ui.Box(t.Root, "radial-clip");
                t.Radial = Ui.Add(clip, new Radial());
                t.Time = Ui.Text(t.Root, "", "cooldown");
                t.Charges = Ui.Number(t.Root, "charges");
                var foot = Ui.Box(column, "row ability-foot");
                t.Key = Ui.Text(foot, catalog.SlotKey(i, false), "key-cap inline");
                t.Tiers = new VisualElement[4];
                for (int k = 0; k < 4; k++) t.Tiers[k] = Ui.Box(foot, "tier-pip");
                _tiles[i] = t;
            }
        }

        public void Tick(float dt)
        {
            var me = _run.Shown;
            if (_build != _run.ShownBuild) ApplyBuild();
            bool magazine = _run.Watching ? Catalog.UsesR(_catalog.Character(_run.Target.charId)) : _run.Hand != null || _run.Pack != null;
            if (magazine != _magazine || Controls.Scheme != _scheme)
            {
                _magazine = magazine;
                _scheme = Controls.Scheme;
                for (int i = 0; i < 4; i++) _tiles[i].Key.text = _catalog.SlotKey(i, magazine);
            }
            for (int i = 0; i < 4; i++)
            {
                var t = _tiles[i];
                float left = Mathf.Max(0f, me[MeField.Cd + i] -= dt), max = me[MeField.CdMax + i];
                int charges = Mathf.RoundToInt(me[MeField.Charges + i]);
                bool ready = charges > 0;
                t.Radial.Set(ready || max <= 0f ? 0f : left / max);
                bool showTime = !ready && left > 0.05f;
                t.Time.Show(showTime);
                if (showTime) t.Time.text = IntText.Seconds(left);
                t.Charges.Show(charges > 1);
                t.Charges.Set(charges);
                if (ready == t.Ready) continue;
                t.Ready = ready;
                t.Root.Toggle("waiting", !ready);
                if (ready && max > 1.5f)
                {
                    t.Root.AddToClassList("flash");
                    t.Root.schedule.Execute(() => t.Root.RemoveFromClassList("flash")).StartingIn(60);
                }
            }
        }

        // Icons come from the upgrades and from the loadout the player queued with.
        void ApplyBuild()
        {
            _build = _run.ShownBuild;
            for (int i = 0; i < 4; i++)
            {
                var a = _run.Loadout(i);
                var t = _tiles[i];
                if (a != null && t.AbilityId != a.id)
                {
                    t.AbilityId = a.id;
                    t.Glyph.Set(GlyphData.ForAbility(a));
                }
                // One mark per upgrade it holds, in the colour of its tier; the server sends them sorted.
                int n = 0;
                foreach (var u in _build.upgrades)
                    if (a != null && n < 4 && u.StartsWith(a.id + ":", System.StringComparison.Ordinal))
                        t.Tiers[n++].style.backgroundColor = _catalog.TierColor(u[a.id.Length + 1] - '0');
                for (; n < 4; n++) t.Tiers[n].style.backgroundColor = Palette.SlateLight;
            }
        }
    }

    // Collected items, bottom right.
    public sealed class ItemStrip
    {
        readonly VisualElement _root;
        readonly Catalog _catalog;
        readonly Dictionary<string, (CutPanel tile, Bar bar)> _tiles = new Dictionary<string, (CutPanel, Bar)>();
        readonly HashSet<string> _waiting = new HashSet<string>();
        readonly Dictionary<string, float> _before = new Dictionary<string, float>(); // how full each bar was

        public ItemStrip(VisualElement parent, Catalog catalog)
        {
            _catalog = catalog;
            _root = Ui.Box(parent, "items");
        }

        public void Apply(BuildMsg build)
        {
            _root.Clear();
            _tiles.Clear();
            for (int i = 0; i < build.items.Length; i++)
            {
                var item = _catalog.Item(build.items[i]);
                if (item == null) continue;
                var color = _catalog.RarityColor(item.rarity);
                var tile = Ui.Panel(_root, "item");
                tile.Accent = color;
                Ui.Icon(tile, item.id, "item-glyph").Color = color;
                if (i < build.itemCount.Length && build.itemCount[i] > 1) Ui.Text(tile, "x" + build.itemCount[i], "item-count");
                var bar = Ui.Bar(tile, "item-wait");
                bar.Show(false);
                _tiles[item.id] = (tile, bar);
            }
        }

        // A bar at the foot of an item that recharges (then it is dim, too) or counts hits, metres or uses.
        public void Tick(MatchRunner run)
        {
            _waiting.Clear();
            var c = run.Charge;
            float past = Time.time - run.ChargeAt;
            for (int i = 0; i < c.ids.Length && !run.Watching; i++)
            {
                string id = c.ids[i];
                if (!_tiles.TryGetValue(id, out var t)) continue;
                bool counts = c.of[i] > 0;
                float left = c.left[i] - past;
                if (!counts && left <= 0f) continue;
                _waiting.Add(id);
                float share = counts ? (float)c.n[i] / c.of[i] : 1f - left / Mathf.Max(0.1f, c.full[i]);
                if (_before.TryGetValue(id, out float before) && share < before - 0.02f) Jump(t.tile); // it was full and starts again at once
                _before[id] = share;
                t.bar.Set(share);
                t.tile.Toggle("resting", !counts);
                t.bar.Toggle("counts", counts);
            }
            foreach (var t in _tiles)
            {
                bool on = _waiting.Contains(t.Key);
                t.Value.bar.Show(on);
                if (on) continue;
                bool waited = _before.Remove(t.Key);
                t.Value.tile.Toggle("resting", false);
                if (waited && !run.Watching) Jump(t.Value.tile);
            }
        }

        // It is ready, or has just done its work.
        static void Jump(VisualElement tile)
        {
            tile.AddToClassList("ready");
            tile.schedule.Execute(() => tile.RemoveFromClassList("ready")).StartingIn(260);
        }
    }

    // Minimap, storm clock, players left and the kill feed, top right.
    public sealed class TopRight
    {
        readonly MatchRunner _run;
        readonly Minimap _map;
        readonly Label _place, _storm, _clock;
        readonly NumberLabel _alive, _teams, _kills;
        readonly VisualElement _feed, _stormRow;

        public TopRight(VisualElement parent, MatchRunner run, Catalog catalog)
        {
            _run = run;
            var root = Ui.Box(parent, "corner");
            _map = Ui.Add(root, new Minimap(run), "minimap");
            _place = Ui.Text(root, "", "place");
            _stormRow = Ui.Panel(root, "storm-row");
            Ui.Icon(_stormRow, "storm", "storm-glyph").Color = Palette.StormGlow;
            _storm = Ui.Text(_stormRow, "", "text grow");
            _clock = Ui.Text(_stormRow, "", "storm-clock");
            var counts = Ui.Box(root, "row counts");
            bool teams = run.Context.Mode.teamSize > 1; // three boxes have no room for words
            _alive = Count(counts, "alive", teams ? "" : "left");
            _teams = Count(counts, "crown", "");
            _teams.parent.Show(teams);
            _kills = Count(counts, "kills", teams ? "" : "kills");
            counts.Show(run.Context.Mode.br);
            _feed = Ui.Box(parent, "feed");
        }

        static NumberLabel Count(VisualElement row, string glyph, string name)
        {
            var box = Ui.Panel(row, "count");
            Ui.Icon(box, glyph, "count-glyph");
            var n = Ui.Number(box, "count-number");
            if (name.Length > 0) Ui.Text(box, name, "text small muted");
            return n;
        }

        public void Feed(string line, bool you)
        {
            var row = Ui.Text(_feed, line, "feed-line" + (you ? " you" : ""));
            row.schedule.Execute(() => row.AddToClassList("old")).StartingIn(6500);
            row.schedule.Execute(row.RemoveFromHierarchy).StartingIn(7000);
            while (_feed.childCount > 6) _feed.RemoveAt(0);
        }

        public void Tick(float dt)
        {
            var me = _run.Me;
            _alive.Set((int)me[MeField.Left]);
            _teams.Set((int)me[MeField.Teams]);
            _kills.Set((int)me[MeField.Kills]);
            _map.Tick(dt);
            string place = _run.Context.World.PlaceAt(_run.ViewPosition.x, _run.ViewPosition.z) ?? "";
            if (_place.text != place) _place.text = place;
            _place.Show(place.Length > 0);

            var s = _run.Storm;
            // Before a round it stands still, and would be taken for the time to choose.
            bool waiting = _run.Round != null && (_run.Round.phase == "pick" || _run.Round.phase == "countdown");
            _stormRow.Show(s.Active && !waiting);
            if (!s.Active || waiting) return;
            float margin = s.Margin(_run.ViewPosition);
            string text = margin < 0f ? "Leave the storm" : s.Shrinking ? "Closing" : "Storm in";
            if (_storm.text != text) _storm.text = text;
            _stormRow.Toggle("danger", margin < 0f);
            string clock = margin < 0f ? $"{Mathf.CeilToInt(-margin)} m" : IntText.Clock(s.TimeLeft);
            if (_clock.text != clock) _clock.text = clock;
        }
    }

    // Teammates with their health, left side.
    public sealed class TeamPanel
    {
        sealed class Row { public int Id; public VisualElement Root; public Bar Hp; public Label State; public string Text = ""; }

        readonly MatchRunner _run;
        readonly Catalog _catalog;
        readonly VisualElement _root;
        readonly List<Row> _rows = new List<Row>();
        int _version = -1;

        public bool AnyoneStanding { get; private set; }

        public TeamPanel(VisualElement parent, MatchRunner run, Catalog catalog)
        {
            _run = run;
            _catalog = catalog;
            _root = Ui.Box(parent, "team");
        }

        void Build()
        {
            _version = _run.Context.RosterVersion;
            _root.Clear();
            _rows.Clear();
            if (_run.Context.Mode.teamSize < 2) return;
            foreach (var r in _run.Context.Roster)
            {
                if (r.team != _run.Context.Team || r.id == _run.Context.You) continue;
                var panel = Ui.Panel(_root, "mate");
                var c = _catalog.Character(r.charId);
                Ui.Icon(panel, GlyphData.ForAbility(c != null ? System.Array.Find(c.abilities, a => a.slot == 0) : null), "mate-glyph");
                var column = Ui.Box(panel, "column grow");
                var head = Ui.Box(column, "row between");
                Ui.Text(head, r.name, "text strong");
                var state = Ui.Text(head, "", "text small");
                _rows.Add(new Row { Id = r.id, Root = panel, State = state, Hp = Ui.Bar(column, "mate-bar") });
            }
        }

        public void Tick()
        {
            if (_version != _run.Context.RosterVersion) Build();
            AnyoneStanding = false;
            foreach (var row in _rows)
            {
                var e = _run.Context.Entities.Find(row.Id);
                bool dead = _run.Context.IsOut(row.Id) || e != null && e.Dead;
                bool downed = !dead && e != null && e.Has(Flag.Downed);
                if (!dead) AnyoneStanding = true;
                if (e != null) row.Hp.Set(dead ? 0f : e.Hp / Mathf.Max(1f, e.MaxHp));
                string text = dead ? "Out" : downed ? "Down" : e == null ? "Far away" : "";
                if (text == row.Text) continue;
                row.Text = text;
                row.State.text = text;
                row.Root.Toggle("out", dead);
                row.Root.Toggle("downed", downed);
            }
        }
    }
}
