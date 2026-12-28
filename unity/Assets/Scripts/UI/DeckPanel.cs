using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // Blackjack's magazine: the next card, how many are left, the shuffle, and what his luck is up to. Holding Tab
    // opens the whole deck with the copies still to come. Hidden for everybody else.
    public sealed class DeckPanel
    {
        static readonly string[] CoinNames = { "", "Heads", "Tails", "Edge" };
        static readonly string[] ReelNames = { "Bomb", "Heart", "Bolt", "Crown", "Star" };

        readonly MatchRunner _run;
        readonly Catalog _catalog;
        readonly VisualElement _root, _face, _list, _view, _over;
        readonly Label _rank, _name, _left, _luck, _hint;
        readonly Glyph _suit;
        readonly Bar _bar;
        readonly List<Label> _counts = new List<Label>();
        readonly System.Text.StringBuilder _text = new System.Text.StringBuilder();
        HandMsg _hand;
        DeckMsg _deck;
        TargetMsg _target;
        bool _open;

        public DeckPanel(VisualElement parent, VisualElement over, MatchRunner run, Catalog catalog)
        {
            _run = run;
            _catalog = catalog;
            _over = over;
            _root = Ui.Panel(parent, "deck");
            _face = Ui.Box(_root, "deck-face");
            _rank = Ui.Text(_face, "", "deck-rank");
            _suit = Ui.Icon(_face, "", "deck-suit");
            var side = Ui.Box(_root, "deck-side");
            _name = Ui.Text(side, "", "text strong");
            var row = Ui.Box(side, "row between");
            _left = Ui.Text(row, "", "text small muted");
            _hint = Ui.Text(row, "R  Reload", "key-cap inline wide");
            _bar = Ui.Bar(side, "deck-bar");
            _luck = Ui.Text(side, "", "text small deck-luck");
            _view = Ui.Panel(over, "deck-view");
            Ui.Text(_view, "Your deck", "h3");
            Ui.Text(_view, "Left in this magazine / owned", "text small muted");
            _list = Ui.Box(_view, "deck-list");
            _root.Show(false);
            _view.Show(false);
        }

        public static Color SuitColor(string suit)
        {
            switch (suit)
            {
                case "hearts": return Palette.Blood;
                case "clubs": return Palette.Leaf;
                case "diamonds": return Palette.Tide;
                case "crowns": return Palette.Gold;
                case "joker": return Palette.Shadow;
                default: return Palette.Bone;
            }
        }

        public void Tick(bool wantsDeck)
        {
            _over.Toggle("gambler", _run.Watching ? _run.Target.deckSize > 0 : _run.Hand != null);
            if (_run.Watching)
            {
                _view.Show(_open = false);
                _root.Show(_run.Target.deckSize > 0);
                if (_target == _run.Target || _run.Target.deckSize <= 0) return;
                _target = _run.Target;
                _hand = null;
                Face(_target.nextCard, false, _target.shuffling);
                _left.text = $"{_target.cards} of {_target.deckSize}";
                _hint.Show(false);
                _luck.Show(false);
                _bar.Set(_target.deckSize > 0 ? _target.cards / (float)_target.deckSize : 0f);
                return;
            }
            _target = null;
            var h = _run.Hand;
            _root.Show(h != null);
            if (_open != (wantsDeck && h != null && _run.Deck != null)) _view.Show(_open = !_open);
            if (h == null) return;
            if (_deck != _run.Deck) BuildList();
            if (h != _hand)
            {
                _hand = h;
                Face(h.next, h.gold, h.reload > 0f);
                _hint.Show(true);
                string key = Controls.Pad ? "Y  Reload" : "R  Reload";
                if (_hint.text != key) _hint.text = key;
                Luck(h);
                for (int i = 0; i < _counts.Count && i < h.remain.Length; i++)
                {
                    _counts[i].text = $"{h.remain[i]}/{_deck.copies[i]}";
                    _counts[i].parent.Toggle("spent", h.remain[i] == 0);
                }
            }
            bool busy = _run.ShuffleLeft > 0f;
            _left.text = busy ? "Shuffling" : $"{h.left} of {h.size}";
            _bar.Set(busy ? 1f - _run.ShuffleLeft / Mathf.Max(0.01f, h.reloadMax) : h.size > 0 ? h.left / (float)h.size : 0f);
        }

        void Face(string id, bool gold, bool shuffling)
        {
            var card = _catalog.Card(id);
            _face.Toggle("gold", gold);
            _face.Toggle("back", card == null);
            _rank.text = card != null ? card.rank : "";
            _suit.Show(card != null);
            if (card != null)
            {
                _suit.Set("suit_" + card.suit);
                var color = card.suit == "spades" || card.suit == "clubs" ? Palette.Ink : SuitColor(card.suit) * 0.85f;
                color.a = 1f;
                _suit.Color = color;
                _rank.style.color = color;
            }
            _name.text = card != null ? (gold ? "Golden " + card.name : card.name) : shuffling ? "Shuffling" : "Hidden card";
        }

        // Only what is running right now, so the line stays short.
        void Luck(HandMsg h)
        {
            _text.Clear();
            if (h.stand > 0) Add($"Hand {h.stand} of {(h.limit > 0 ? h.limit : 21)}");
            if (h.count > 0) Add($"Count {h.count} of 21");
            if (h.crowns > 0) Add($"Crowns {h.crowns}");
            if (h.run > 0) Add($"Raise {h.run}");
            if (h.hot > 0f) Add($"Hot hand +{Ui.Percent(h.hot)}");
            if (h.coin.Length > 0)
            {
                var names = "";
                foreach (int c in h.coin) names += (names.Length > 0 ? ", " : "Coin: ") + CoinNames[Mathf.Clamp(c, 0, 3)];
                Add(names);
            }
            if (h.pot > 0f) Add($"Pot {h.pot:0}");
            bool spinning = false;
            foreach (int r in h.reels) spinning |= r < 0;
            if (spinning)
            {
                var reels = "";
                foreach (int r in h.reels) reels += (reels.Length > 0 ? "  " : "") + (r < 0 ? "?" : ReelNames[Mathf.Clamp(r, 0, 4)]);
                Add(reels);
            }
            if (h.rolling > 0f) Add($"Next spin +{Ui.Percent(h.rolling)}");
            if (h.bonus > 0f && _text.Length == 0) Add($"Deck size +{Ui.Percent(h.bonus)} damage");
            _luck.text = _text.ToString();
            _luck.Show(_text.Length > 0);
        }

        void Add(string part) => _text.Append(_text.Length > 0 ? "   " : "").Append(part);

        void BuildList()
        {
            _deck = _run.Deck;
            _hand = null;
            _list.Clear();
            _counts.Clear();
            if (_deck == null) return;
            for (int i = 0; i < _deck.ids.Length; i++)
            {
                var card = _catalog.Card(_deck.ids[i]);
                var row = Ui.Box(_list, "deck-row" + (_deck.ids[i] == _deck.added ? " new" : ""));
                Ui.Icon(row, card != null ? "suit_" + card.suit : "", "deck-row-suit").Color = SuitColor(card?.suit);
                Ui.Text(row, card?.rank ?? "", "deck-row-rank");
                Ui.Text(row, card?.name ?? _deck.ids[i], "text small deck-row-name");
                _counts.Add(Ui.Text(row, "", "text small muted"));
            }
        }
    }
}
