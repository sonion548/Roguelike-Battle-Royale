using System.Collections.Generic;
using UnityEngine;

namespace Game
{
    // Plays match events. What you did yourself happens at once; what others did waits for the delayed
    // picture of the world, so an explosion never comes before its rocket.
    public sealed class EventPlayer
    {
        struct Pending
        {
            public int Tick;
            public EventKind Kind;
            public int A, B, Text;
            public Vector3 From, To;
            public float V;
            public float Seconds; // of a warning area: until the blow
        }

        const float OwnRange = 5f; // your own effects near your body are immediate, distant impacts are not

        readonly MatchContext _match;
        readonly MatchSignals _signals;
        readonly ChestField _chests;
        readonly List<Pending> _waiting = new List<Pending>();

        // Seconds since you last dealt or took damage, for the music.
        public float Calm { get; private set; } = 100f;

        public EventPlayer(MatchContext match, MatchSignals signals, ChestField chests)
        {
            _match = match;
            _signals = signals;
            _chests = chests;
        }

        public void Read(GameBridge b)
        {
            int tick = b.Header[SnapHeader.Tick], count = b.Header[SnapHeader.Events];
            for (int i = 0; i < count; i++)
            {
                int o = i * EventField.Stride;
                var e = b.Events;
                var p = new Pending
                {
                    Tick = tick,
                    Kind = (EventKind)(int)e[o + EventField.Kind],
                    A = (int)e[o + EventField.A],
                    B = (int)e[o + EventField.B],
                    Text = (int)e[o + EventField.S],
                    From = new Vector3(e[o + EventField.X], e[o + EventField.Y], e[o + EventField.Z]),
                    To = new Vector3(e[o + EventField.X2], e[o + EventField.Y2], e[o + EventField.Z2]),
                    V = e[o + EventField.V],
                };
                if (p.Kind == EventKind.Fx) TimeWarnings(p);
                if (IsImmediate(p)) Play(p);
                else _waiting.Add(p);
            }
        }

        // `warn` says when a blow lands and comes right behind the area it belongs to.
        void TimeWarnings(in Pending warn)
        {
            if (_match.Services.Bridge.Text(warn.Text) != "warn" || _waiting.Count == 0) return;
            var area = _waiting[_waiting.Count - 1];
            if (area.A != warn.A || area.Tick != warn.Tick || area.Kind != EventKind.Fx) return;
            area.Seconds = warn.V;
            _waiting[_waiting.Count - 1] = area;
        }

        bool IsImmediate(in Pending p)
        {
            if (p.Kind == EventKind.Fx) return p.A == _match.You && (p.From - OwnPosition()).sqrMagnitude < OwnRange * OwnRange;
            return p.A == _match.You || p.B == _match.You;
        }

        Vector3 OwnPosition()
        {
            var you = _match.Entities.Find(_match.You);
            return you != null ? you.Position : Vector3.zero;
        }

        public void Tick(float screenTick, float dt)
        {
            Calm += dt;
            int kept = 0;
            for (int i = 0; i < _waiting.Count; i++)
            {
                if (_waiting[i].Tick <= screenTick) Play(_waiting[i]);
                else _waiting[kept++] = _waiting[i];
            }
            _waiting.RemoveRange(kept, _waiting.Count - kept);
        }

        public void Clear() => _waiting.Clear();

        void Play(in Pending p)
        {
            var bridge = _match.Services.Bridge;
            var audio = _match.Audio;
            bool mine = p.A == _match.You;
            switch (p.Kind)
            {
                case EventKind.Hit: Hit(p); break;
                case EventKind.Heal:
                    if (p.B == _match.You && p.V >= 1f) _signals.Number?.Invoke(p.From, Mathf.RoundToInt(p.V), NumberKind.Heal);
                    break;
                case EventKind.Fx: Effect(p, bridge.Text(p.Text)); break;
                case EventKind.Need: _signals.NeedGold?.Invoke(Mathf.CeilToInt(p.V)); break;
                case EventKind.Chest: OpenChest(p); break;
                case EventKind.Gold:
                    if (!mine) break;
                    audio.Play(Sfx.Gold, 0.5f);
                    _signals.Number?.Invoke(p.From + Vector3.up * 2f, Mathf.RoundToInt(p.V), NumberKind.Gold);
                    break;
                case EventKind.Level:
                    _match.Fx.Play("levelup", Follow(p.A, p.From), Follow(p.A, p.From), 2f);
                    if (mine) _signals.LevelUp?.Invoke(p.B);
                    break;
                case EventKind.Item:
                    if (!mine) break;
                    audio.Play(Sfx.Item);
                    _signals.ItemGained?.Invoke(_match.Catalog.Item(bridge.Text(p.Text)), p.B);
                    break;
                case EventKind.Down:
                    _match.Fx.HitSpark(p.From + Vector3.up, Palette.Blood, true);
                    if (mine && p.B != _match.You) audio.Play(Sfx.Kill);
                    break;
                case EventKind.Kill:
                    _match.Eliminated(p.A, p.B);
                    if (!mine || p.B == _match.You) break;
                    audio.Play(Sfx.Kill);
                    _signals.Eliminated?.Invoke(_match.NameOf(p.B));
                    break;
                case EventKind.Revive: _match.Fx.Play("revive", p.From, p.From, 2f); break;
                case EventKind.Feed:
                    var line = bridge.Text(p.Text);
                    if (line.Length > 0) _signals.Feed?.Invoke(line, mine || p.B == _match.You);
                    break;
                case EventKind.Announce: _signals.Announce?.Invoke(bridge.Text(p.Text)); break;
            }
        }

        void Effect(in Pending p, string id)
        {
            _match.Fx.Play(id, p.From, p.To, p.V, p.Seconds > 0f ? p.Seconds : 0.8f, id == "swing" ? (_match.Entities.Find(p.A)?.View as ActorView)?.Blade : null);
            if (id == "shuffle") (_match.Entities.Find(p.A)?.View as ActorView)?.Reload(p.V);
            if (id == "interrupt" && p.A == _match.You) _signals.Interrupted?.Invoke(p.V);
        }

        Vector3 Follow(int id, Vector3 fallback)
        {
            var e = _match.Entities.Find(id);
            return e != null ? e.Position : fallback;
        }

        void Hit(in Pending p)
        {
            var target = _match.Entities.Find(p.B);
            string how = _match.Services.Bridge.Text(p.Text);
            bool crit = how == "crit", dot = how == "dot";
            bool mine = p.A == _match.You, hurtsYou = p.B == _match.You;
            if (target?.View != null && !dot) target.View.Hit(crit);
            var at = target?.View != null ? target.View.Centre + Vector3.up * (target.View.Height * 0.35f) : p.From;
            if (mine && !hurtsYou)
            {
                Calm = 0f;
                _signals.Number?.Invoke(at, Mathf.RoundToInt(p.V), crit ? NumberKind.Crit : dot ? NumberKind.Dot : NumberKind.Dealt);
                if (dot) return;
                _match.Fx.HitSpark(p.From, crit ? Palette.Gold : Palette.Bone, crit);
                _match.Audio.Play(crit ? Sfx.CritMark : Sfx.HitMark, 0.6f, Random.Range(0.95f, 1.05f));
                _signals.HitMarker?.Invoke(crit);
            }
            else if (hurtsYou)
            {
                Calm = 0f;
                _signals.Number?.Invoke(at, Mathf.RoundToInt(p.V), NumberKind.Taken);
                if (dot) return;
                var you = _match.Services.Bridge.Me;
                _match.Shake.Add(Mathf.Clamp(p.V / Mathf.Max(1f, you[MeField.MaxHp]) * 2.2f, 0.08f, 0.5f));
                _match.Audio.Play(Sfx.Hurt, 0.7f);
                var source = _match.Entities.Find(p.A);
                if (source != null) _signals.HurtFrom?.Invoke(source.Position);
            }
            else if (!dot) _match.Fx.HitSpark(p.From, Palette.Bone, crit);
        }

        void OpenChest(in Pending p)
        {
            _chests.Open(p.B, false);
            _match.Audio.Play(Sfx.ChestOpen, p.From);
            var item = _match.Catalog.Item(_match.Services.Bridge.Text(p.Text));
            var color = item != null ? _match.Catalog.RarityColor(item.rarity) : Palette.Gold;
            _match.Fx.Fountain(p.From + Vector3.up * 0.6f, color, 16);
            _match.Fx.Ring(p.From + Vector3.up * 0.1f, 0.4f, 2f, color, 0.5f);
        }
    }
}
