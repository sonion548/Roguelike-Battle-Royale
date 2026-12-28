using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // The Beastcaller's pack above his abilities: health, rage, orders and which one the next click sends. Attackers are
    // large; guards, mounts and wild beasts come when they are called and stand smaller beside them. Hidden for everybody else.
    public sealed class BeastRow
    {
        sealed class Tile
        {
            public VisualElement Root;
            public Bar Health, Rage;
            public Label Back, Order, Time;
            public float Left;
            public int Shown = -1;
        }

        // orders as in shared/protocol.js; 0 = at his heel needs no word
        static readonly string[] Orders = { "", "Sent", "Hunts", "Guards", "Runs", "Carries" };

        readonly MatchRunner _run;
        readonly Catalog _catalog;
        readonly VisualElement _root, _attack, _rest;
        readonly List<Tile> _tiles = new List<Tile>();
        readonly TouchPads _pads;
        PackMsg _pack;
        string _key = "";

        public BeastRow(VisualElement parent, MatchRunner run, Catalog catalog, TouchPads pads)
        {
            _run = run;
            _pads = pads;
            _catalog = catalog;
            _root = Ui.Box(parent, "beast-row");
            _attack = Ui.Box(_root, "row");
            _rest = Ui.Box(_root, "row beast-rest");
            _root.Show(false);
        }

        public void Tick(float dt)
        {
            var p = _run.Watching ? null : _run.Pack;
            _root.Show(p != null);
            if (p == null) return;
            if (p != _pack)
            {
                _pack = p;
                string key = string.Join(" ", p.beasts);
                if (key != _key) Build(key);
                for (int i = 0; i < _tiles.Count; i++) Fill(_tiles[i], i);
            }
            for (int i = 0; i < _tiles.Count; i++)
            {
                var t = _tiles[i];
                t.Root.Toggle("lit", i == p.light); // the wheel moves it before the server answers
                if (t.Left <= 0f) continue;
                t.Left = Mathf.Max(0f, t.Left - dt);
                Count(t);
            }
        }

        void Build(string key)
        {
            _key = key;
            _pads.Remove(p => _tiles.Exists(t => t.Root == p.Element));
            _tiles.Clear();
            _attack.Clear();
            _rest.Clear();
            foreach (string id in _pack.beasts)
            {
                bool fights = _catalog.Attacks(id);
                var t = new Tile { Root = Ui.Panel(fights ? _attack : _rest, fights ? "beast" : "beast small") };
                Ui.Icon(t.Root, "beast_" + id, "beast-icon");
                t.Back = Ui.Text(t.Root, "", "beast-back");
                t.Order = Ui.Text(t.Root, "", "beast-order");
                t.Time = Ui.Text(t.Root, "", "beast-time");
                t.Time.Show(false);
                t.Health = Ui.Bar(t.Root, "beast-health");
                if (fights && _pack.rage.Length > 0) t.Rage = Ui.Bar(t.Root, "beast-rage");
                int index = _tiles.Count;
                if (fights) _pads.Add(t.Root, tap: () => _run.ChooseBeastAt(index));
                _tiles.Add(t);
            }
        }

        void Fill(Tile t, int i)
        {
            bool here = _pack.units[i] != 0;
            float share = here ? _pack.hp[i] / Mathf.Max(1f, _pack.maxHp[i]) : 0f;
            t.Root.Toggle("away", !here);
            t.Root.Toggle("fallen", !here && _pack.back[i] > 0);
            t.Root.Toggle("weak", here && share < 0.35f);
            t.Health.Show(here);
            t.Health.Set(share);
            t.Order.text = here ? Orders[Mathf.Clamp(_pack.orders[i], 0, Orders.Length - 1)] : _pack.back[i] > 0 ? "" : "Call"; // a helper waits until its ability calls it
            t.Order.Show(t.Order.text.Length > 0);
            if (!here && Mathf.Abs(t.Left - _pack.back[i]) > 1f || here) t.Left = here ? 0f : _pack.back[i];
            Count(t);
            if (t.Rage == null) return;
            int rage = i < _pack.rage.Length ? _pack.rage[i] : 0;
            t.Rage.Set(rage > 20 ? (rage - 20) / 8f : rage / 20f);
            t.Root.Toggle("true-form", rage > 20);
            t.Time.text = rage > 20 ? (rage - 20).ToString() : "";
            t.Time.Show(rage > 20);
        }

        void Count(Tile t)
        {
            int s = Mathf.CeilToInt(t.Left);
            if (s == t.Shown) return;
            t.Shown = s;
            t.Back.text = s > 0 ? s.ToString() : "";
            t.Back.style.display = s > 0 ? DisplayStyle.Flex : DisplayStyle.None;
        }
    }
}
