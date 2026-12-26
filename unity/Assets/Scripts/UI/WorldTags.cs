using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // Names over loot and chests, and a friend or foe sign over placed things. The signs differ in shape as well
    // as in colour, and keep their size at any distance.
    public sealed class WorldTags
    {
        const int Count = 16;
        const float LootRange = 14f, DropRange = 45f, ChestRange = 14f, LegendaryRange = 55f, SignRange = 70f;
        static readonly string[] ChestRarity = { "common", "rare", "legendary" };

        sealed class Tag
        {
            public VisualElement Root;
            public Glyph Sign;
            public Label Name, Note;
            public int Key; // 0 = free
            public bool Used;
        }

        readonly MatchRunner _run;
        readonly List<Tag> _tags = new List<Tag>();
        Camera _camera;
        Vector2 _size;

        public WorldTags(VisualElement parent, MatchRunner run)
        {
            _run = run;
            for (int i = 0; i < Count; i++)
            {
                var t = new Tag { Root = Ui.Box(parent, "tag") };
                t.Root.usageHints = UsageHints.DynamicTransform;
                t.Sign = Ui.Icon(t.Root, "friend", "tag-sign");
                t.Name = Ui.Text(t.Root, "", "tag-name");
                t.Note = Ui.Text(t.Root, "", "tag-note");
                t.Root.Show(false);
                _tags.Add(t);
            }
        }

        public void Tick(Camera camera, Vector2 size)
        {
            _camera = camera;
            _size = size;
            foreach (var t in _tags) t.Used = false;
            var eye = _run.ViewPosition;
            foreach (var e in _run.Context.Entities.All)
            {
                if (e.Kind == Kind.Pickup) Loot(e, eye);
                else if (e.Kind == Kind.Deploy) Sign(e, eye);
            }
            if (_run.Context.Mode.br) foreach (var c in _run.Chests.All) Chest(c, eye);
            foreach (var t in _tags)
            {
                if (t.Used || t.Key == 0) continue;
                t.Key = 0;
                t.Root.Show(false);
            }
        }

        static bool Near(Vector3 a, Vector3 b, float range) => (a - b).sqrMagnitude < range * range;

        void Loot(Entity e, Vector3 eye)
        {
            var catalog = _run.Context.Catalog;
            if (e.Def < 0 || e.Def >= catalog.items.Length || !Near(e.Position, eye, e.AnimId == 1 ? DropRange : LootRange)) return;
            var t = Place(e.Id * 2 + 1, e.Position + Vector3.up * 1.7f, out bool fresh);
            if (!fresh) return;
            var item = catalog.items[e.Def];
            Fill(t, "", item.name, catalog.RarityName(item.rarity), catalog.RarityColor(item.rarity));
        }

        void Chest(ChestField.Chest c, Vector3 eye)
        {
            if (c.Open || !Near(c.Position, eye, c.Type == 2 ? LegendaryRange : ChestRange)) return;
            var t = Place(-c.Id - 1, c.Position + Vector3.up * (c.Type == 0 ? 1.3f : 1.8f), out bool fresh);
            if (!fresh) return;
            var info = _run.Context.Catalog.chests[c.Type];
            Fill(t, "", info.name, $"{info.cost} gold", _run.Context.Catalog.RarityColor(ChestRarity[c.Type]));
        }

        void Sign(Entity e, Vector3 eye)
        {
            if (!Near(e.Position, eye, SignRange)) return;
            var t = Place(e.Id * 2 + 1, e.Position + Vector3.up * (e.View.Height + 0.7f), out bool fresh);
            if (!fresh) return;
            bool friend = e.Team == _run.Context.Team;
            Fill(t, friend ? "friend" : "foe", "", "", friend ? Palette.Tide : Palette.Blood);
        }

        // The tag for a thing, moved to it; null when it is off screen or none is free. `fresh`: it needs its text.
        Tag Place(int key, Vector3 world, out bool fresh)
        {
            fresh = false;
            if (!WorldOverlay.Project(_camera, _size, world, out var at)) return null;
            Tag found = null;
            foreach (var t in _tags)
            {
                if (t.Key == key)
                {
                    found = t;
                    break;
                }
                if (t.Key == 0) found ??= t;
            }
            if (found == null) return null;
            fresh = found.Key != key;
            found.Key = key;
            found.Used = true;
            found.Root.MoveTo(at);
            return found;
        }

        static void Fill(Tag t, string sign, string name, string note, Color color)
        {
            t.Sign.Show(sign.Length > 0);
            if (sign.Length > 0) t.Sign.Set(sign);
            t.Sign.Color = color;
            t.Name.Show(name.Length > 0);
            t.Name.text = name;
            t.Name.style.color = color;
            t.Note.Show(note.Length > 0);
            t.Note.text = note;
            t.Root.Show(true);
        }
    }
}
