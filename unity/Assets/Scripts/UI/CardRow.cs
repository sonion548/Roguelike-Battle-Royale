using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // Three cards to choose from: upgrades on a level up, powerup and item in a duel draft.
    // A card for a full ability asks in a second step which upgrade goes for it.
    // In a battle royale the match goes on, so they are a narrow column at the right edge and only the keys 1, 2 and 3 work.
    public sealed class CardRow
    {
        readonly MatchRunner _run;
        readonly Catalog _catalog;
        readonly VisualElement _root, _row;
        readonly Label _title, _note;
        readonly Bar _time;
        OfferMsg _offer;
        float _left, _total;
        bool _draft;
        int _chosen = -1; // the card that waits for its second step

        // During a draft the pointer is free and the cards can be clicked.
        public bool IsDraft => _offer != null && _run.Round != null && _run.Round.phase == "pick";

        public CardRow(VisualElement parent, MatchRunner run, Catalog catalog)
        {
            _run = run;
            _catalog = catalog;
            _root = Ui.Box(parent, "offer");
            var head = Ui.Box(_root, "offer-head");
            _title = Ui.Text(head, "", "offer-title");
            _note = Ui.Text(head, "", "text muted");
            _row = Ui.Box(_root, "offer-row");
            _time = Ui.Bar(_root, "offer-time");
            _root.Show(false);
        }

        public void Show(OfferMsg offer)
        {
            _offer = offer;
            _root.RemoveFromClassList("shown");
            _root.Show(offer != null);
            if (offer == null) return;
            _left = _total = offer.left;
            _time.Show(offer.left > 0f);
            Step(-1);
            _root.schedule.Execute(() => _root.AddToClassList("shown")).StartingIn(16);
        }

        // -1: the cards themselves; otherwise what the chosen card can replace.
        void Step(int chosen)
        {
            _chosen = chosen;
            _title.text = chosen >= 0 ? "Replace which one?" : _offer.kind == "item" ? "Choose an item" : _offer.kind == "powerup" ? "Choose a powerup" : "Level up";
            Arrange();
            _row.Clear();
            if (chosen < 0)
            {
                for (int i = 0; i < _offer.cards.Length; i++) AddCard(_offer.cards[i], i);
                return;
            }
            var card = _offer.cards[chosen];
            for (int i = 0; i < card.over.Length; i++)
            {
                var u = _catalog.Upgrade(card.over[i]);
                AddCard(new CardData { id = card.over[i], name = u?.name ?? "", desc = u?.desc ?? "", tier = u?.tier ?? 1, rarity = "", slot = card.slot, icon = card.icon }, i);
            }
        }

        void Choose(int index)
        {
            if (_offer == null) return;
            if (_chosen >= 0)
            {
                if (index < _offer.cards[_chosen].over.Length) _run.Pick(_chosen, index);
            }
            else if (index < _offer.cards.Length && _offer.cards[index].over.Length > 1) Step(index);
            else _run.Pick(index);
        }

        // The first offer of a draft can arrive before the message that opens the draft.
        void Arrange()
        {
            _draft = IsDraft;
            _root.Toggle("draft", _draft);
            _note.text = Controls.Pad ? (_chosen >= 0 ? "Down: back" : _draft ? "Choose with the stick, take it with A" + Seconds() : "Left, up or right on the D-pad") : Controls.Touch ? "Tap a card" + (_draft ? Seconds() : "") : _chosen >= 0 ? "4: back" : _draft ? "Click a card or press 1, 2 or 3" + Seconds() : "Press 1, 2 or 3";
        }

        int _second = -1;
        string Seconds() => _left > 0f ? $"   {Mathf.CeilToInt(_left)} s" : "";

        void AddCard(CardData c, int index)
        {
            bool item = c.rarity.Length > 0;
            var color = item ? _catalog.RarityColor(c.rarity) : c.slot >= 0 ? _catalog.TierColor(c.tier) : Palette.Mist;
            var card = Ui.Button(_row, "", () => Choose(index), "card tier-" + Mathf.Clamp(c.tier, 1, 4));
            card.Accent = color;
            var top = Ui.Box(card, "row between card-top");
            var badge = Ui.Text(top, item ? _catalog.RarityName(c.rarity) : c.slot >= 0 ? _catalog.TierName(c.tier) : "Boost", "card-badge");
            badge.style.color = color;
            if (c.over.Length > 0) Ui.Text(top, c.over.Length > 1 ? "Full: swaps one" : "Replaces " + (_catalog.Upgrade(c.over[0])?.name ?? "one"), "card-swap");
            Ui.Text(top, Controls.Pad ? Controls.PadCards[Mathf.Min(index, 2)] : IntText.Get(index + 1), "key-cap inline");
            var middle = Ui.Box(card, "row card-middle");
            var ability = c.slot >= 0 ? _run.Loadout(c.slot) : null;
            Ui.Icon(middle, ability == null ? c.icon : UpgradeGlyphs.Icons.ContainsKey(c.id) ? c.id : GlyphData.ForAbility(ability), ability != null ? "card-glyph upgrade" : "card-glyph").Color = color;
            var names = Ui.Box(middle, "card-names");
            Ui.Text(names, c.name, "card-name");
            if (ability != null) Ui.Text(names, $"{_catalog.SlotKey(c.slot, _run.Deck != null || _run.Pack != null)}: {ability.name}", "text small muted");
            Ui.Text(card, c.desc, "card-desc");
        }

        public void Tick(float dt, Controls controls, bool active)
        {
            if (_offer == null) return;
            if (_draft != IsDraft) Arrange();
            if (_left > 0f)
            {
                _left = Mathf.Max(0f, _left - dt);
                _time.Set(_left / _total);
                int second = Mathf.CeilToInt(_left);
                if (_draft && second != _second)
                {
                    _second = second;
                    Arrange();
                }
            }
            if (!active && !IsDraft) return;
            for (int i = 0; i < 3; i++)
            {
                if (!controls.CardPressed(i)) continue;
                Choose(i);
                return;
            }
            if (_chosen >= 0 && controls.CardBack) Step(-1);
        }
    }

    // Tab: who is in the match.
    public sealed class Scoreboard
    {
        readonly MatchRunner _run;
        readonly Catalog _catalog;
        readonly VisualElement _root, _columns;
        readonly Label _title;
        bool _shown;

        public Scoreboard(VisualElement parent, MatchRunner run, Catalog catalog)
        {
            _run = run;
            _catalog = catalog;
            _root = Ui.Panel(parent, "scoreboard");
            _title = Ui.Text(_root, "", "h2");
            _columns = Ui.Box(_root, "score-columns");
            _root.Show(false);
        }

        public void Tick(bool wanted)
        {
            if (wanted == _shown) return;
            _shown = wanted;
            _root.Show(wanted);
            if (wanted) Fill();
        }

        void Fill()
        {
            var m = _run.Context;
            _title.text = $"{m.Mode.name}: {(int)_run.Me[MeField.Left]} players left";
            _columns.Clear();
            // Your team first, then the others in order of eliminations.
            var list = new System.Collections.Generic.List<RosterEntry>(m.Roster);
            list.Sort((a, b) => Rank(b).CompareTo(Rank(a)));
            foreach (var r in list)
            {
                bool gone = m.IsOut(r.id);
                var row = Ui.Box(_columns, "row score-row" + (gone ? " out" : "") + (r.team == m.Team ? " friend" : ""));
                Ui.Icon(row, gone ? "kills" : "alive", "score-glyph");
                Ui.Text(row, r.name, "score-name");
                Ui.Text(row, _catalog.Character(r.charId)?.name ?? "", "score-char");
                Ui.Text(row, IntText.Get(m.KillsOf(r.id)), "score-kills");
            }
        }

        int Rank(RosterEntry r)
        {
            var m = _run.Context;
            return (r.team == m.Team ? 10000 : 0) + (m.IsOut(r.id) ? 0 : 1000) + m.KillsOf(r.id) * 10 - r.team % 10;
        }
    }
}
