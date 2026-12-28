using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // A page inside the main menu.
    public abstract class MenuTab
    {
        protected readonly UiContext Context;
        public readonly VisualElement Root = new VisualElement { pickingMode = PickingMode.Ignore };

        protected MenuTab(UiContext context, string classes)
        {
            Context = context;
            foreach (var c in ("tab-page " + classes).Split(' ')) if (c.Length > 0) Root.AddToClassList(c);
        }

        protected Catalog Catalog => Context.Catalog;
        protected Session Session => Context.Session;
        public abstract void Refresh();
        public virtual void OnOpen() { }
        public virtual void Tick(float dt) { }
    }

    // Top bar with the tabs, and the page below it.
    public sealed class MenuScreen : Screen
    {
        static readonly string[] Names = { "Play", "Characters", "Achievements", "Leaderboard", "Settings" };

        readonly List<MenuTab> _tabs = new List<MenuTab>();
        readonly List<CutButton> _buttons = new List<CutButton>();
        readonly VisualElement _body;
        readonly Label _name, _record;
        int _open = -1;

        public MenuScreen(UiContext context) : base(context, "menu")
        {
            var bar = Ui.Box(Root, "topbar");
            Ui.Text(bar, "Galebreak", "brand");
            var nav = Ui.Box(bar, "row nav");
            for (int i = 0; i < Names.Length; i++)
            {
                int index = i;
                _buttons.Add(Ui.Button(nav, Names[i], () => Open(index), "nav-button"));
            }
            var who = Ui.Box(bar, "who");
            _name = Ui.Text(who, "", "who-name");
            _record = Ui.Text(who, "", "text small muted");

            _body = Ui.Box(Root, "menu-body");
            _tabs.Add(new PlayTab(context, () => Open(1)));
            _tabs.Add(new CharacterTab(context));
            _tabs.Add(new AchievementsTab(context));
            _tabs.Add(new LeaderboardTab(context));
            _tabs.Add(new SettingsTab(context));
            Session.Changed += Refresh;

            // Dragging the background turns the character.
            var drag = new VisualElement();
            drag.AddToClassList("drag");
            Root.Insert(0, drag);
            drag.RegisterCallback<PointerDownEvent>(e => drag.CapturePointer(e.pointerId));
            drag.RegisterCallback<PointerUpEvent>(e => drag.ReleasePointer(e.pointerId));
            drag.RegisterCallback<PointerMoveEvent>(e => { if (drag.HasPointerCapture(e.pointerId)) context.Stage.Spin(e.deltaPosition.x * 0.5f); });
        }

        public override void OnShow() => Open(Mathf.Max(0, _open));

        public void Turn(int by) => Open((Mathf.Max(0, _open) + by + _tabs.Count) % _tabs.Count);

        public void Open(int index)
        {
            _open = index;
            _body.Clear();
            _body.Add(_tabs[index].Root);
            for (int i = 0; i < _buttons.Count; i++) _buttons[i].Toggle("active", i == index);
            Refresh();
            _tabs[index].OnOpen();
        }

        void Refresh()
        {
            if (_open < 0) return;
            var p = Session.Profile;
            _name.text = p.name.Length > 0 ? p.name : "Guest";
            _record.text = p.guest ? "Guest, progress is not saved to an account" : $"{p.wins} wins in {p.matches} matches";
            Context.Stage.Show(Session.CharId);
            _tabs[_open].Refresh();
        }

        public override void Tick(float dt)
        {
            if (_open >= 0) _tabs[_open].Tick(dt);
        }
    }

    // Mode choice, party and the big button.
    public sealed class PlayTab : MenuTab
    {
        readonly List<(ModeInfo mode, CutButton card)> _modes = new List<(ModeInfo, CutButton)>();
        readonly List<(ModeInfo mode, CutButton size)> _cups = new List<(ModeInfo, CutButton)>();
        readonly CutButton _cupCard;
        readonly Label _cupBlurb;
        ModeInfo _cup; // the size that the card stands for
        readonly Label _charName, _charTitle, _partyCode, _partyNote, _online;
        readonly VisualElement _kit, _members, _joinRow;
        readonly CutButton _partyButton, _play;
        readonly TextField _code;
        float _poll;

        public PlayTab(UiContext context, Action changeCharacter) : base(context, "play")
        {
            var left = Ui.Box(Root, "column play-left");
            Ui.Text(left, "Choose a mode", "h2");
            foreach (var m in Catalog.modes)
            {
                if (m.cup) continue; // one card for all sizes, below
                var card = Ui.Button(left, "", () => Session.ChooseMode(m.id), "mode");
                var head = Ui.Box(card, "row between");
                Ui.Text(head, m.name, "mode-name");
                var size = Ui.Box(head, "row");
                for (int i = 0; i < m.teamSize; i++) Ui.Icon(size, "alive", "mode-pip");
                Ui.Text(card, m.blurb, "text muted mode-blurb");
                _modes.Add((m, card));
            }
            var cups = Array.FindAll(Catalog.modes, m => m.cup);
            if (cups.Length > 0)
            {
                _cupCard = Ui.Button(left, "", () => Session.ChooseMode(_cup.id), "mode");
                Ui.Text(Ui.Box(_cupCard, "row between"), "Tournament", "mode-name");
                _cupBlurb = Ui.Text(_cupCard, "", "text muted mode-blurb");
                var sizes = Ui.Box(left, "row cup-sizes");
                foreach (var m in cups)
                {
                    var size = Ui.Button(sizes, "", () => Session.ChooseMode(m.id), "cup-size");
                    for (int i = 0; i < m.teamSize; i++) Ui.Icon(size, "alive", "mode-pip");
                    _cups.Add((m, size));
                }
                _cup = cups[0];
            }

            var party = Ui.Panel(left, "party");
            var top = Ui.Box(party, "row between");
            Ui.Text(top, "Party", "h3");
            _partyCode = Ui.Text(top, "", "party-code");
            _members = Ui.Box(party, "party-members");
            _partyNote = Ui.Text(party, "", "text small muted");
            _joinRow = Ui.Box(party, "row party-actions");
            _code = Ui.Add(_joinRow, new TextField { maxLength = 8 }, "field code-field");
            _code.textEdition.placeholder = "Party code";
            _code.RegisterCallback<KeyDownEvent>(e => { if (e.keyCode == KeyCode.Return) Join(); }, TrickleDown.TrickleDown);
            Ui.Button(_joinRow, "Join", Join, "small");
            _partyButton = Ui.Button(party, "Create a party", () => context.Actions.PartyCreateOrLeave(Session.InParty ? "leave" : "create"), "small");

            var right = Ui.Box(Root, "column play-right");
            var hero = Ui.Panel(right, "hero");
            _charName = Ui.Text(hero, "", "h1");
            _charTitle = Ui.Text(hero, "", "text muted");
            _kit = Ui.Box(hero, "row kit-row");
            Ui.Button(hero, "Change character", changeCharacter, "small");
            _play = Ui.Button(right, "Play", () => context.Actions.Play(), "primary play-button");
            _online = Ui.Text(right, "", "text small online");
        }

        void AddMember(PartyMember m, bool youLead)
        {
            var row = Ui.Box(_members, "row party-member");
            if (m.leader) Ui.Icon(row, "crown", "party-crown").Color = Palette.Gold;
            Ui.Text(row, m.name, "text grow");
            var character = Catalog.Character(m.charId);
            string state = !m.online ? "Reconnecting" : character != null ? $"{character.name}, ready" : "Choosing";
            Ui.Text(row, state, m.online && character != null ? "text small ready" : "text small muted");
            if (youLead && m.id != Session.Party.you) Ui.Button(row, "Remove", () => Context.Actions.PartyKick(m.id), "tiny");
        }

        void Join()
        {
            string code = _code.value.Trim().ToUpperInvariant();
            if (code.Length > 0) Context.Actions.PartyJoin(code);
        }

        public override void OnOpen()
        {
            Context.Stage.Frame(0f, 5.2f);
            _poll = 0f;
        }

        public override void Tick(float dt)
        {
            _poll -= dt;
            if (_poll > 0f) return;
            _poll = 15f;
            Context.Api.Status((r, _) =>
            {
                if (r != null) _online.text = r.online == 1 ? "You are the only one online. Bots fill every match." : $"{r.online} online, {r.queuing} looking for a match";
            });
        }

        // Whether the party has room in this mode and nobody in it is ready for another one.
        bool Allowed(ModeInfo mode)
        {
            var p = Session.Party;
            bool fits = p.members.Length <= (mode.duel ? mode.players : mode.teamSize); // two friends can duel each other
            return !Session.InParty || fits && (p.mode.Length == 0 || p.mode == mode.id);
        }

        public override void Refresh()
        {
            foreach (var (mode, card) in _modes)
            {
                card.Toggle("active", mode.id == Session.ModeId);
                card.SetEnabled(Allowed(mode));
            }
            foreach (var (mode, size) in _cups)
            {
                bool active = mode.id == Session.ModeId;
                size.Toggle("active", active);
                size.SetEnabled(Allowed(mode));
                if (active || !Allowed(_cup) && Allowed(mode)) _cup = mode;
            }
            if (_cupCard != null)
            {
                _cupCard.Toggle("active", _cup.id == Session.ModeId);
                _cupCard.SetEnabled(Allowed(_cup));
                _cupBlurb.text = _cup.blurb;
            }
            var c = Session.Character;
            if (c != null)
            {
                _charName.text = c.name;
                _charTitle.text = c.title;
                _kit.Clear();
                for (int i = 0; i < 4; i++)
                {
                    var tile = Ui.Panel(_kit, "kit-tile");
                    Ui.Icon(tile, GlyphData.ForAbility(Session.Equipped(c, i)), "kit-glyph");
                    Ui.Text(tile, Catalog.SlotKey(i, Catalog.UsesR(c)), "key-cap");
                }
            }

            bool inParty = Session.InParty;
            _partyCode.text = Session.Party.code;
            _joinRow.Show(!inParty);
            _partyButton.Caption.text = inParty ? "Leave party" : "Create a party";
            string queued = Catalog.Mode(Session.Party.mode)?.name;
            _partyNote.text = !inParty ? "Play with friends on one team, or duel one of them." :
                queued != null ? $"Someone is ready for {queued}. The match starts when everyone presses play." :
                "Friends join with this code. The match starts when everyone presses play.";
            _members.Clear();
            bool leader = Array.Exists(Session.Party.members, m => m.leader && m.id == Session.Party.you);
            foreach (var m in Session.Party.members) AddMember(m, leader);
        }
    }
}
