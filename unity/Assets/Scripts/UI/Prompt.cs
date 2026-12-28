using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // What the E key does right now: revive, take an item, open a chest. Shows the progress while it is held.
    public sealed class Prompt
    {
        readonly MatchRunner _run;
        readonly Catalog _catalog;
        readonly VisualElement _root, _price;
        readonly Label _text, _note, _key;
        readonly NumberLabel _cost;
        readonly Bar _progress;
        int _shown = -1;
        float _broken; // seconds the action stands still after a hit

        public Prompt(VisualElement parent, MatchRunner run, Catalog catalog, TouchPads pads)
        {
            _run = run;
            _catalog = catalog;
            _root = Ui.Panel(parent, "prompt");
            pads.Add(_root, Btn.Interact); // on a phone the sign itself is the button
            var row = Ui.Box(_root, "row");
            _key = Ui.Text(row, "E", "key-cap inline");
            _text = Ui.Text(row, "", "text strong");
            _price = Ui.Box(row, "row price");
            Ui.Icon(_price, "gold", "price-glyph").Color = Palette.Gold;
            _cost = Ui.Number(_price, "text strong");
            _note = Ui.Text(_root, "", "text small prompt-note");
            _progress = Ui.Bar(_root, "prompt-bar");
        }

        public void Interrupt(float seconds) => _broken = seconds;

        public void NeedGold()
        {
            _price.AddToClassList("deny");
            _price.schedule.Execute(() => _price.RemoveFromClassList("deny")).StartingIn(260);
        }

        public void Tick(float dt)
        {
            var you = _run.You;
            bool over = _run.Context.Mode.cup && _run.Round != null && (_run.Round.phase == "wait" || _run.Round.phase == "end");
            bool downed = !over && _run.Alive && you != null && you.Has(Flag.Downed);
            var chest = _run.NearChest;
            bool any = downed || _run.NearDowned != null || _run.NearPickup != null || chest != null;
            _root.Show(any && (_run.Offer == null || downed));
            if (!any)
            {
                _shown = -1;
                _broken = 0f;
                return;
            }
            float progress = Mathf.Max(_run.Me[MeField.Revive], _run.Me[MeField.Open]);
            _broken = Mathf.Max(0f, _broken - dt);
            _root.Toggle("broken", _broken > 0f);
            _progress.Show(progress > 0f || _broken > 0f);
            _progress.Set(progress);
            if (chest != null) _price.Toggle("poor", _run.Me[MeField.Gold] < Info(chest).cost);

            int now = downed ? 0 : _run.NearDowned != null ? _run.NearDowned.Id * 4 + 1 : _run.NearPickup != null ? _run.NearPickup.Id * 4 + 2 : chest.Id * 4 + 3;
            if (now == _shown) return;
            _shown = now;
            _key.Show(!downed);
            _key.text = Controls.Pad ? "X" : "E";
            if (downed) Set("Hang on. A teammate can revive you", "");
            else if (_run.NearDowned != null) Set($"Hold to revive {_run.Context.NameOf(_run.NearDowned.Id)}", "");
            else if (_run.NearPickup != null) SetLoot(_run.NearPickup);
            else Set($"{(Info(chest).open > 0f ? "Hold to open" : "Open")} {Info(chest).name}", "", Info(chest).cost);
        }

        ChestInfo Info(ChestField.Chest c) => _catalog.chests[c.Type];

        void SetLoot(Entity e)
        {
            var item = e.Def >= 0 && e.Def < _catalog.items.Length ? _catalog.items[e.Def] : null;
            if (item == null) return;
            Set($"Take {item.name}", e.AnimSeq == 2 ? $"{item.desc}\nYou can take one of the two." : item.desc);
            _text.style.color = _catalog.RarityColor(item.rarity);
        }

        void Set(string text, string note, int cost = 0)
        {
            _text.text = text;
            _text.style.color = StyleKeyword.Null;
            _note.text = note;
            _note.Show(note.Length > 0);
            _price.Show(cost > 0);
            if (cost > 0) _cost.Set(cost);
        }
    }
}
