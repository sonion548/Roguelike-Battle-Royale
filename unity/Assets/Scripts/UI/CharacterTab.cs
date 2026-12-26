using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // Character select and loadout editor.
    public sealed class CharacterTab : MenuTab
    {
        readonly Dictionary<string, CutButton> _picks = new Dictionary<string, CutButton>();
        readonly Dictionary<string, Label> _pickWins = new Dictionary<string, Label>();
        readonly Label _name, _title, _desc, _abilityName, _abilityMeta, _abilityDesc, _lockText, _masteryName, _masteryDesc, _masteryCount;
        readonly Bar _hp, _speed, _power, _lockBar;
        readonly VisualElement _slots, _pips, _lock, _upgrades;
        readonly CutButton _equip;
        AbilityInfo _shown;
        string _shownFor = "";

        public CharacterTab(UiContext context) : base(context, "characters")
        {
            var list = Ui.Box(Root, "column char-list");
            foreach (var c in Catalog.characters)
            {
                var b = Ui.Button(list, "", () => Session.ChooseCharacter(c.id), "char-pick");
                var first = System.Array.Find(c.abilities, a => a.slot == 0);
                Ui.Icon(b, GlyphData.ForAbility(first), "char-glyph");
                var text = Ui.Box(b, "column");
                Ui.Text(text, c.name, "char-name");
                _pickWins[c.id] = Ui.Text(text, "", "text small muted");
                _picks[c.id] = b;
            }

            var scroll = Ui.Scroll(Root, "char-sheet-scroll");
            var sheet = Ui.Panel(scroll, "char-sheet");
            _name = Ui.Text(sheet, "", "h1");
            _title = Ui.Text(sheet, "", "h3 ember");
            _desc = Ui.Text(sheet, "", "text muted");
            var stats = Ui.Box(sheet, "row stats");
            _hp = Stat(stats, "Health");
            _speed = Stat(stats, "Speed");
            _power = Stat(stats, "Damage");

            Ui.Text(sheet, "Loadout", "h3 spaced");
            _slots = Ui.Box(sheet, "row slots");

            var detail = Ui.Box(sheet, "ability-detail");
            var head = Ui.Box(detail, "row between");
            _abilityName = Ui.Text(head, "", "h3");
            _abilityMeta = Ui.Text(head, "", "text small muted");
            _abilityDesc = Ui.Text(detail, "", "text");
            _lock = Ui.Box(detail, "lock-box");
            _lockText = Ui.Text(_lock, "", "text small");
            _lockBar = Ui.Bar(_lock, "lock-bar");
            _equip = Ui.Button(detail, "Equip", Equip, "small end");
            _upgrades = Ui.Box(detail, "column");

            Ui.Text(sheet, "Mastery", "h3 spaced");
            var mastery = Ui.Box(sheet, "row between");
            _masteryName = Ui.Text(mastery, "", "text strong");
            _masteryCount = Ui.Text(mastery, "", "text small muted");
            _pips = Ui.Box(sheet, "row pips");
            for (int i = 0; i < Catalog.masteryWins; i++) Ui.Box(_pips, "pip");
            _masteryDesc = Ui.Text(sheet, "", "text muted");
        }

        static Bar Stat(VisualElement parent, string name)
        {
            var box = Ui.Box(parent, "stat");
            Ui.Text(box, name, "text small muted");
            return Ui.Bar(box, "stat-bar");
        }

        public override void OnOpen() => Context.Stage.Frame(-0.15f, 4.4f);

        public override void Refresh()
        {
            var c = Session.Character;
            if (c == null) return;
            foreach (var pair in _picks)
            {
                var r = Session.Record(pair.Key);
                pair.Value.Toggle("active", pair.Key == c.id);
                pair.Value.Toggle("mastered", r.mastery);
                _pickWins[pair.Key].text = r.mastery ? "Mastered" : r.wins == 1 ? "1 win" : $"{r.wins} wins";
            }
            _name.text = c.name;
            _title.text = c.title;
            _desc.text = c.desc;
            // Relative to the roster, so the bars tell characters apart.
            _hp.Set(Relative(c, x => x.hp));
            _speed.Set(Relative(c, x => x.speed));
            _power.Set(Relative(c, x => x.damage));
            if (_shownFor != c.id)
            {
                _shownFor = c.id;
                _shown = Session.Equipped(c, 0);
            }
            BuildSlots(c);
            ShowAbility(c);

            var record = Session.Record(c.id);
            int wins = Mathf.Min(record.masteryWins, Catalog.masteryWins);
            _masteryName.text = c.masteryName;
            _masteryCount.text = record.mastery ? "Unlocked" : $"{wins} of {Catalog.masteryWins} battle royale wins as {c.name}";
            _masteryDesc.text = c.masteryDesc;
            for (int i = 0; i < _pips.childCount; i++) _pips[i].Toggle("on", i < wins);
        }

        float Relative(CharacterInfo c, System.Func<CharacterInfo, float> stat)
        {
            float lo = float.MaxValue, hi = float.MinValue;
            foreach (var x in Catalog.characters)
            {
                lo = Mathf.Min(lo, stat(x));
                hi = Mathf.Max(hi, stat(x));
            }
            return Mathf.Lerp(0.25f, 1f, Mathf.InverseLerp(lo, hi, stat(c)));
        }

        void BuildSlots(CharacterInfo c)
        {
            _slots.Clear();
            for (int slot = 0; slot < 4; slot++)
            {
                var column = Ui.Box(_slots, "slot");
                Ui.Text(column, $"{Catalog.slotNames[slot]}", "text small muted");
                Ui.Text(column, Catalog.SlotKey(slot, c.cards.Length > 0), "slot-key");
                foreach (var a in c.abilities)
                {
                    if (a.slot != slot) continue;
                    bool open = Session.IsUnlocked(a);
                    var b = Ui.Button(column, "", () => { _shown = a; Refresh(); }, "ability-tile");
                    Ui.Icon(b, GlyphData.ForAbility(a), "ability-glyph");
                    b.Toggle("equipped", Session.Equipped(c, slot) == a);
                    b.Toggle("locked", !open);
                    b.Toggle("active", _shown == a);
                    if (!open) Ui.Icon(b, "lock", "lock-glyph");
                }
            }
        }

        void ShowAbility(CharacterInfo c)
        {
            var a = _shown;
            if (a == null) return;
            bool open = Session.IsUnlocked(a), equipped = Session.Equipped(c, a.slot) == a;
            _abilityName.text = a.name;
            _abilityMeta.text = (a.charges > 1 ? $"{a.charges} charges, " : "") + $"{a.cd:0.##}s cooldown";
            _abilityDesc.text = a.desc;
            _equip.Show(open);
            _equip.SetEnabled(!equipped);
            _equip.Caption.text = equipped ? "Equipped" : "Equip";
            _lock.Show(!open);
            _upgrades.Clear();
            if (open)
            {
                Ui.Text(_upgrades, $"{a.upgrades.Length} upgrades to find in a match. It holds four of them, one of them Legendary.", "text small muted");
                return;
            }
            var need = Catalog.Achievement(a.unlock);
            var progress = Session.Progress(a.unlock);
            if (need == null) return;
            string count = progress != null && progress.min > 1f ? $"  ({progress.value:0} of {progress.min:0})" : "";
            _lockText.text = $"Locked. {need.name}: {need.desc}{count}";
            _lockBar.Set(progress != null && progress.min > 0f ? progress.value / progress.min : 0f);
        }

        void Equip()
        {
            if (_shown != null) Session.Equip(Session.Character, _shown);
        }
    }
}
