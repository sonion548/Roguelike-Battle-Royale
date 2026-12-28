using System;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.UIElements;

namespace Game
{
    // Everything on screen during a match. Each part is its own class; this one places them and passes on
    // what the match reports.
    public sealed class Hud
    {
        readonly MatchRunner _run;
        readonly UiContext _context;
        readonly Label _guide;
        readonly VisualElement _root, _live, _vignette, _storm, _spectate;
        readonly Label _spectateName, _spectateNote, _spectateHint, _click;
        readonly Vitals _vitals;
        readonly AbilityBar _abilities;
        readonly DeckPanel _deck;
        readonly BeastRow _beasts;
        readonly ItemStrip _items;
        readonly TopRight _corner;
        readonly TeamPanel _team;
        readonly WorldOverlay _overlay;
        readonly Crosshair _crosshair;
        readonly Prompt _prompt;
        readonly TouchHud _touch;
        readonly Announcer _announcer;
        readonly CardRow _cards;
        readonly DuelHeader _duel;
        readonly FoePanel _foe;
        readonly Scoreboard _scores;
        readonly BracketPanel _bracket;
        float _hurt;

        public bool WantsPointer => _cards.IsDraft;

        public Hud(UiContext context, MatchRunner run)
        {
            _context = context;
            _run = run;
            var s = context.Services;
            _root = Ui.Box(context.Root.HudLayer, "hud");
            _storm = Ui.Box(_root, "vignette storm-vignette");
            _guide = Ui.Text(_root, "", "storm-guide");
            _vignette = Ui.Box(_root, "vignette hurt-vignette");
            _overlay = new WorldOverlay(_root, run, s);
            _live = Ui.Box(_root, "layer");
            _crosshair = new Crosshair(_live, run);
            _vitals = new Vitals(_live, run);
            _abilities = new AbilityBar(_live, run, context.Catalog, context.Controls.Pads);
            _deck = new DeckPanel(_live, _root, run, context.Catalog);
            _beasts = new BeastRow(_live, run, context.Catalog, context.Controls.Pads);
            _items = new ItemStrip(_live, context.Catalog);
            _prompt = new Prompt(_live, run, context.Catalog, context.Controls.Pads);
            _corner = new TopRight(_root, run, context.Catalog);
            _team = new TeamPanel(_root, run, context.Catalog);
            _duel = new DuelHeader(_root, run);

            _spectate = Ui.Panel(_root, run.Context.Mode.br ? "spectate" : "spectate below-score");
            _spectateNote = Ui.Text(_spectate, "", "text muted");
            _spectateName = Ui.Text(_spectate, "", "h2");
            _spectateHint = Ui.Text(_spectate, "", "text small muted");
            if (run.Context.Mode.cup) Ui.Text(_spectate, Controls.Pad ? "Hold Select: bracket" : Controls.Touch ? "Bracket: the button at the top" : $"Hold {ScoresKey()}: bracket", "text small spectate-key");

            _click = Ui.Text(_root, "Click to take control", "click-hint");
            _announcer = new Announcer(_root);
            _cards = new CardRow(_root, run, context.Catalog);
            _touch = new TouchHud(_root, run, context.Controls);
            _foe = new FoePanel(_root, run, context.Catalog);
            _scores = new Scoreboard(_root, run, context.Catalog);
            _bracket = new BracketPanel(_root, run, s.Settings);

            var sig = run.Signals;
            sig.Number = _overlay.Number;
            sig.HitMarker = _crosshair.Hit;
            sig.HurtFrom = p => { _crosshair.Hurt(p); _hurt = s.Settings.ReduceFlashes ? 0.35f : 0.8f; };
            sig.Feed = _corner.Feed;
            sig.Announce = _announcer.Show;
            sig.Fallen = _announcer.Below;
            sig.Eliminated = name => _announcer.Eliminated(name);
            sig.LevelUp = level => _announcer.Small($"Level {level}");
            sig.ItemGained = (item, count) => { if (item != null) _announcer.Item(item, count, context.Catalog); };
            sig.Offer = _cards.Show;
            sig.Round = OnRound;
            sig.NeedGold = missing =>
            {
                _announcer.Small($"{missing} more gold needed");
                _prompt.NeedGold();
                s.Audio.Play(Sfx.UiDeny);
            };
            sig.Interrupted = _prompt.Interrupt;
            sig.Build = _items.Apply;
            _items.Apply(run.Build);
        }

        public BracketPanel Bracket => _bracket;

        // The key as the controls have it.
        static string ScoresKey()
        {
            foreach (var action in InputSystem.ListEnabledActions())
                if (action.name == "Scores") return action.GetBindingDisplayString();
            return "Tab";
        }

        float _waited;

        // `idle`: the pointer is free and nothing is open, so a click is needed.
        public void Quiet() => _announcer.Clear();

        public void Tick(float dt, bool active, bool idle, bool scores, bool covered)
        {
            _bracket.Tick(dt, scores, covered); // first: what would lie behind it is hidden
            bool tree = _bracket.Shown;
            _click.Show(idle && !tree);
            var me = _run.Me;
            bool alive = _run.Alive;
            _live.Show(alive || _run.Watching);
            _crosshair.Show(alive);
            bool cup = _run.Context.Mode.cup;
            bool waiting = !alive && _run.Context.Mode.Watchable;
            _waited = waiting ? _waited + dt : 0f;
            _spectate.Show(waiting && _run.Context.ViewId != _run.Context.You && !covered && !tree && !_run.Decided && (_run.Context.Mode.br || _waited > 1f) && !_announcer.Busy); // "Knocked out" comes first
            if (waiting) Spectating();

            _overlay.Tick(dt);
            _crosshair.Tick(dt);
            _vitals.Tick();
            _abilities.Tick(dt);
            _deck.Tick(scores);
            _beasts.Tick(dt);
            _items.Tick(_run);
            _corner.Tick(dt);
            _team.Tick();
            _prompt.Tick(dt);
            _touch.Tick(_cards.IsDraft || covered || tree || scores);
            _announcer.Hide(tree, _cards.IsDraft, !alive);
            _announcer.Tick(dt);
            _duel.Tick(tree);
            _cards.Tick(dt, _context.Controls, active);
            _root.Toggle("drafting", _cards.IsDraft || _foe.Drafting);
            _scores.Tick(scores && !cup);

            _hurt = Mathf.MoveTowards(_hurt, 0f, dt * 2.2f);
            float health = me[MeField.MaxHp] > 0f ? me[MeField.Hp] / me[MeField.MaxHp] : 1f;
            float low = alive && health < 0.3f ? (0.3f - health) * 2f : 0f;
            _vignette.style.opacity = Mathf.Max(_hurt, low);
            float outside = _run.Storm.Active ? Mathf.Clamp01(-_run.Storm.Margin(_run.ViewPosition) * 0.2f) : 0f;
            _storm.style.opacity = outside;
            StormGuide(alive);
        }

        int _guideShown = -1;

        // Outside the circle: how far it is and where to turn.
        void StormGuide(bool alive)
        {
            var storm = _run.Storm;
            float margin = storm.Active && alive ? storm.Margin(_run.ViewPosition) : 0f;
            _guide.Show(margin < -1f);
            if (margin >= -1f) return;
            float x = storm.Circle.x - _run.ViewPosition.x, z = storm.Circle.y - _run.ViewPosition.z;
            float turn = Mathf.DeltaAngle(_run.Camera.Yaw, Mathf.Atan2(x, z) * Mathf.Rad2Deg);
            int side = Mathf.Abs(turn) < 30f ? 0 : Mathf.Abs(turn) > 140f ? 3 : turn < 0f ? 1 : 2;
            int metres = Mathf.CeilToInt(-margin), key = metres * 4 + side;
            if (key == _guideShown) return;
            _guideShown = key;
            _guide.text = $"Safe in {metres} m, " + (side == 0 ? "straight ahead" : side == 1 ? "to your left" : side == 2 ? "to your right" : "behind you");
        }

        bool _decided; // this stage's own fight, already announced

        void OnRound(RoundMsg m)
        {
            _duel.Apply(m);
            _foe.Apply(m);
            _bracket.Apply(m);
            if (_run.Context.Mode.cup)
            {
                bool decided = m.phase == "wait" || m.phase == "end";
                if (decided && !_decided && m.last.Length > 0)
                    _announcer.Show(m.last == "draw" ? "Draw. The round is played again" : m.toWin > 1 ? m.last == "won" ? "Round won" : "Round lost" : m.last == "won" ? "You are through" : "Knocked out");
                else if (m.phase == "countdown" && m.foeTeam >= 0) _announcer.Show(m.stage);
                _decided = decided;
                return;
            }
            if (m.phase == "end" && m.last.Length > 0)
                _announcer.Show(m.last == "won" ? "Round won" : m.last == "lost" ? "Round lost" : "Draw. The round is played again");
        }

        void Spectating()
        {
            var t = _run.Target;
            bool known = _run.Watching;
            Set(_spectateName, known ? t.name : _run.Context.NameOf(_run.Context.ViewId));
            bool team = _run.Result != null ? false : known ? t.scope == "team" : _run.Context.Mode.teamSize > 1 && _team.AnyoneStanding;
            Set(_spectateNote, team ? "You are out. The result comes when your team is done" : "You are out. Watching");
            Set(_spectateHint, !known ? "" : t.count > 1 ? (Controls.Pad ? "RT and LT" : Controls.Touch ? "Tap right or left" : "Mouse buttons") + $": next or previous player ({t.index + 1} of {t.count})" :
                team ? "The last of your team still standing" : "The last one to watch");
        }

        static void Set(Label label, string text)
        {
            if (label.text != text) label.text = text;
        }

        public void Dispose()
        {
            _bracket.Pin(null);
            _root.RemoveFromHierarchy();
        }
    }

    // Crosshair, hit marker, and arcs that point to whoever hurt you.
    public sealed class Crosshair : VisualElement
    {
        const int Arcs = 4;
        readonly MatchRunner _run;
        readonly Vector3[] _from = new Vector3[Arcs];
        readonly float[] _age = { 9f, 9f, 9f, 9f };
        float _hit, _spread;
        bool _crit, _onTarget, _dirty = true;

        public Crosshair(VisualElement parent, MatchRunner run)
        {
            _run = run;
            Ui.Add(parent, this, "crosshair");
            pickingMode = PickingMode.Ignore;
            generateVisualContent += Draw;
        }

        public void Hit(bool crit)
        {
            _hit = 1f;
            _crit = crit;
        }

        public void Hurt(Vector3 from)
        {
            int oldest = 0;
            for (int i = 1; i < Arcs; i++) if (_age[i] > _age[oldest]) oldest = i;
            _from[oldest] = from;
            _age[oldest] = 0f;
        }

        public void Tick(float dt)
        {
            bool target = _run.Aim.Target != null;
            float spread = new Vector2(_run.Player.Velocity.x, _run.Player.Velocity.z).magnitude * 0.5f;
            bool animating = _hit > 0f || _age[0] < 1.2f || _age[1] < 1.2f || _age[2] < 1.2f || _age[3] < 1.2f;
            _hit = Mathf.Max(0f, _hit - dt * 5f);
            for (int i = 0; i < Arcs; i++) _age[i] += dt;
            _spread = Mathf.Lerp(_spread, spread, Ease.Damp(14f, dt));
            if (animating || target != _onTarget || Mathf.Abs(spread - _spread) > 0.1f || _dirty) MarkDirtyRepaint();
            _dirty = false;
            _onTarget = target;
        }

        void Draw(MeshGenerationContext ctx)
        {
            var c = new Vector2(layout.width * 0.5f, layout.height * 0.5f);
            var p = ctx.painter2D;
            float gap = 7f + _spread;
            Cross(p, c, gap + 1f, 9f, 5f, Palette.Alpha(Palette.Ink, 0.55f));
            Cross(p, c, gap, 9f, 2.5f, _onTarget ? Palette.Blood : Palette.Bone);
            if (_hit > 0f)
            {
                var color = Palette.Alpha(_crit ? Palette.Gold : Palette.Bone, _hit);
                float r0 = 12f + 6f * (1f - _hit), r1 = r0 + (_crit ? 15f : 11f);
                p.lineWidth = _crit ? 4.5f : 3f;
                p.strokeColor = color;
                for (int i = 0; i < 4; i++)
                {
                    var d = new Vector2(i < 2 ? 0.7071f : -0.7071f, i % 2 == 0 ? 0.7071f : -0.7071f);
                    p.BeginPath();
                    p.MoveTo(c + d * r0);
                    p.LineTo(c + d * r1);
                    p.Stroke();
                }
            }
            for (int i = 0; i < Arcs; i++)
            {
                if (_age[i] > 1.2f) continue;
                var to = _from[i] - _run.ViewPosition;
                float a = Mathf.Atan2(to.x, to.z) * Mathf.Rad2Deg - _run.Camera.Yaw - 90f;
                p.strokeColor = Palette.Alpha(Palette.Blood, 1f - _age[i] / 1.2f);
                p.lineWidth = 9f;
                p.BeginPath();
                p.Arc(c, 128f, a - 17f, a + 17f);
                p.Stroke();
            }
        }

        static void Cross(Painter2D p, Vector2 c, float gap, float length, float width, Color color)
        {
            p.strokeColor = color;
            p.lineWidth = width;
            p.lineCap = LineCap.Butt;
            for (int i = 0; i < 4; i++)
            {
                var d = i == 0 ? Vector2.up : i == 1 ? Vector2.down : i == 2 ? Vector2.left : Vector2.right;
                p.BeginPath();
                p.MoveTo(c + d * gap);
                p.LineTo(c + d * (gap + length));
                p.Stroke();
            }
            p.fillColor = color;
            p.BeginPath();
            p.Arc(c, width * 0.7f, 0f, 360f);
            p.Fill();
        }
    }

    // Big lines in the upper middle, small notes under the crosshair, and items you just got.
    public sealed class Announcer
    {
        readonly Label _big, _below, _small;
        readonly VisualElement _item;
        readonly CutPanel _itemCard;
        readonly Label _itemName, _itemDesc;
        readonly Glyph _itemGlyph;
        float _bigLeft, _belowLeft, _smallLeft, _itemLeft;

        public bool Busy => _bigLeft > 0f || _belowLeft > 0f;

        public Announcer(VisualElement root)
        {
            _big = Ui.Text(root, "", "announce");
            _below = Ui.Text(root, "", "announce-below");
            _small = Ui.Text(root, "", "announce-small");
            _item = Ui.Box(root, "item-toast");
            _itemCard = Ui.Panel(_item, "item-toast-card");
            _itemGlyph = Ui.Icon(_itemCard, "", "item-toast-glyph");
            var text = Ui.Box(_itemCard, "column grow");
            _itemName = Ui.Text(text, "", "h3");
            _itemDesc = Ui.Text(text, "", "text small");
        }

        public void Show(string text)
        {
            if (string.IsNullOrEmpty(text)) return;
            _big.text = text;
            _big.AddToClassList("shown");
            _bigLeft = 3.2f;
        }

        // Under the big text: who put you out. Long enough to read.
        public void Below(string text)
        {
            _below.text = text;
            _below.AddToClassList("shown");
            _belowLeft = 4.5f;
        }

        // The result card says the same again, so nothing may stand behind it.
        public void Clear()
        {
            _big.RemoveFromClassList("shown");
            _below.RemoveFromClassList("shown");
            _bigLeft = _belowLeft = 0f;
        }

        public void Hide(bool hidden, bool draft, bool dead)
        {
            _big.Show(!hidden && !draft);
            _below.Show(!hidden && !draft);
            _small.Show(!hidden);
            _item.Show(!hidden && !dead);
        }

        public void Eliminated(string name) => Small(name.Length > 0 ? $"Eliminated {name}" : "Eliminated");

        public void Small(string text)
        {
            _small.text = text;
            _small.AddToClassList("shown");
            _smallLeft = 2.2f;
        }

        public void Item(ItemInfo item, int count, Catalog catalog)
        {
            var color = catalog.RarityColor(item.rarity);
            _itemCard.Accent = color;
            _itemGlyph.Set(item.id);
            _itemGlyph.Color = color;
            _itemName.text = count > 1 ? $"{item.name}  x{count}" : item.name;
            _itemName.style.color = color;
            _itemDesc.text = item.desc;
            _item.AddToClassList("shown");
            _itemLeft = 5f;
        }

        public void Tick(float dt)
        {
            Fade(_big, ref _bigLeft, dt);
            Fade(_below, ref _belowLeft, dt);
            Fade(_small, ref _smallLeft, dt);
            Fade(_item, ref _itemLeft, dt);
        }

        static void Fade(VisualElement e, ref float left, float dt)
        {
            if (left <= 0f) return;
            left -= dt;
            if (left <= 0f) e.RemoveFromClassList("shown");
        }
    }

    // Score, round and countdown of a duel.
    public sealed class DuelHeader
    {
        readonly MatchRunner _run;
        readonly VisualElement _root;
        readonly NumberLabel _you, _foe, _count;
        readonly Label _phase, _youName, _foeName, _goal;
        readonly VisualElement _left, _right;
        int _lastBeep = -1;

        public DuelHeader(VisualElement parent, MatchRunner run)
        {
            _run = run;
            _root = Ui.Panel(parent, run.Context.Mode.cup ? "duel cup" : "duel");
            var left = _left = Ui.Box(_root, "duel-side");
            _youName = Ui.Text(left, "You", "text small muted duel-name");
            _you = Ui.Number(left, "duel-score");
            var middle = Ui.Box(_root, "duel-middle");
            _phase = Ui.Text(middle, "", "h3");
            _goal = Ui.Text(middle, run.Context.Mode.roundsToWin > 0 ? $"First to {run.Context.Mode.roundsToWin}" : "", "text small muted");
            var right = _right = Ui.Box(_root, "duel-side");
            _foeName = Ui.Text(right, "Rival", "text small muted duel-name");
            _foe = Ui.Number(right, "duel-score");
            _count = Ui.Number(parent, "countdown");
            _root.Show(!run.Context.Mode.br);
            _count.Show(false);
            foreach (var r in run.Context.Roster) if (r.team != run.Context.Team) _foeName.text = r.name;
        }

        public void Apply(RoundMsg m)
        {
            _you.Set(m.scoreYou);
            _foe.Set(m.scoreFoe);
            if (_run.Context.Mode.cup)
            {
                bool playing = m.foeTeam >= 0;
                bool final = !playing && m.finalWins.Length == 2 && m.bracket.Length >= 3; // you watch: name both sides
                bool sides = playing || final;
                _left.Show(sides);
                _right.Show(sides);
                _root.style.justifyContent = sides ? Justify.SpaceBetween : Justify.Center;
                _youName.text = final ? BracketPanel.TeamName(_run.Context, m.bracket[m.bracket.Length - 3]) : "You";
                if (playing) _foeName.text = BracketPanel.TeamName(_run.Context, m.foeTeam);
                if (final)
                {
                    _foeName.text = BracketPanel.TeamName(_run.Context, m.bracket[m.bracket.Length - 2]);
                    _you.Set(m.finalWins[0]);
                    _foe.Set(m.finalWins[1]);
                }
                _phase.text = m.stage;
                _goal.text = (m.phase == "wait" || !playing) && !final && m.fights > 0 ? m.fights == 1 ? "1 fight still going" : $"{m.fights} fights still going" :
                    m.phase == "pick" && playing ? "Draft" : m.toWin > 1 ? $"First to {m.toWin}" : playing ? "Lose and you are out" : "";
                return;
            }
            _phase.text = m.phase == "pick" ? $"Round {m.n}: draft" : m.phase == "end" ? "Round over" : $"Round {m.n}";
        }

        // `hidden`: the bracket lies over it.
        public void Tick(bool hidden)
        {
            var r = _run.Round;
            bool counting = r != null && r.phase == "countdown" && _run.RoundLeft > 0.02f;
            _root.Show(!_run.Context.Mode.br && !hidden);
            _count.Show(counting && !hidden);
            if (!counting) return;
            int left = Mathf.CeilToInt(_run.RoundLeft);
            _count.Set(left);
            if (left == _lastBeep) return;
            _lastBeep = left;
            _run.Context.Audio.Play(Sfx.Countdown, 0.7f);
        }
    }
}
