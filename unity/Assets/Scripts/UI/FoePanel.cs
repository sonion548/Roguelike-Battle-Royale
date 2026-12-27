using System.Collections.Generic;
using UnityEngine.UIElements;

namespace Game
{
    // During a duel draft: what the rival has picked so far, so that you can draft against it.
    public sealed class FoePanel
    {
        readonly MatchRunner _run;
        readonly Catalog _catalog;
        readonly VisualElement _root, _cards;
        readonly Label _title, _empty;

        public FoePanel(VisualElement parent, MatchRunner run, Catalog catalog)
        {
            _run = run;
            _catalog = catalog;
            _root = Ui.Panel(parent, "foe");
            _title = Ui.Text(_root, "", "h3");
            _empty = Ui.Text(_root, "Nothing drafted yet", "text muted");
            _cards = Ui.Box(_root, "foe-cards");
            _root.Show(false);
        }

        // True for the whole draft, also while you wait for the rival to pick.
        public bool Drafting { get; private set; }

        public void Apply(RoundMsg m)
        {
            bool draft = Drafting = m.phase == "pick" && !(_run.Context.Mode.cup && m.foeTeam < 0);
            _root.Show(draft);
            if (!draft) return;
            var foes = new List<string>();
            foreach (var r in _run.Context.Roster)
                if (_run.Context.Mode.cup ? r.team == m.foeTeam : r.team != _run.Context.Team) foes.Add($"{r.name} plays {_catalog.Character(r.charId)?.name}");
            _title.text = string.Join(", ", foes);
            _cards.Clear();
            for (int i = 0; i < m.foeItems.Length; i++) AddItem(m.foeItems[i], i < m.foeItemCount.Length ? m.foeItemCount[i] : 1);
            foreach (var u in m.foeUpgrades) AddUpgrade(u);
            foreach (var pair in Counted(m.foeBoosts)) AddBoost(pair.Key, pair.Value);
            _empty.Show(_cards.childCount == 0 && foes.Count == 1);
        }

        static Dictionary<string, int> Counted(string[] ids)
        {
            var n = new Dictionary<string, int>();
            foreach (var id in ids) n[id] = n.TryGetValue(id, out var k) ? k + 1 : 1;
            return n;
        }

        void AddItem(string id, int count)
        {
            var item = _catalog.Item(id);
            if (item != null) Add(id, item.name, _catalog.RarityName(item.rarity), _catalog.RarityColor(item.rarity), count);
        }

        void AddBoost(string id, int count)
        {
            var b = System.Array.Find(_catalog.boosts, x => x.id == id);
            if (b != null) Add(id, b.name, "Boost", Palette.Mist, count);
        }

        // 'abilityId:tier:option'
        void AddUpgrade(string code)
        {
            var parts = code.Split(':');
            var ability = _catalog.Ability(parts[0]);
            var up = _catalog.Upgrade(code);
            if (up != null) Add(UpgradeGlyphs.Icons.ContainsKey(code) ? code : GlyphData.ForAbility(ability), up.name, ability.name, _catalog.TierColor(up.tier), 1);
        }

        void Add(string glyph, string name, string note, UnityEngine.Color color, int count)
        {
            var card = Ui.Panel(_cards, "foe-card");
            card.Accent = color;
            Ui.Icon(card, glyph, "foe-glyph").Color = color;
            var text = Ui.Box(card, "column");
            Ui.Text(text, count > 1 ? $"{name}  x{count}" : name, "text strong foe-name");
            Ui.Text(text, note, "text small muted");
        }
    }
}
