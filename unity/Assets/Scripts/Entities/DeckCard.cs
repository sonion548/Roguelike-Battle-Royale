using UnityEngine;

namespace Game
{
    // The top card of Blackjack's deck: it stands leaning on the deck in his left hand, both faces alike, so that he and
    // everybody else can read it. When he attacks it shoots off the deck, and the next card takes its place.
    public sealed class DeckCard
    {
        const float Scale = 0.95f, Lean = 58f; // degrees from lying flat
        const float Rise = 0.12f, FlyTime = 0.13f, FlySpeed = 13f;

        readonly MatchContext _match;
        readonly Transform _root, _deck;
        Rig _top, _thrown;
        int _shown;
        float _age, _fly;
        Vector3 _from, _heading;

        // `rig` must have a deck: the bone of its topmost packet.
        public static DeckCard For(MatchContext match, Rig rig, Transform root)
        {
            var bone = Rig.FindDeep(rig.Transform, "Card5");
            return bone ? new DeckCard(match, bone, root) : null;
        }

        DeckCard(MatchContext match, Transform deck, Transform root)
        {
            _match = match;
            _deck = deck;
            _root = root;
        }

        // `code` comes with every snapshot: position in the list of cards + 1, + 100 if it is golden, 0 = none.
        public void Show(int code, bool attacked)
        {
            if (attacked && _top != null && _thrown == null)
            {
                _thrown = _top;
                _top = null;
                _fly = 0f;
                _from = _thrown.Transform.position;
                _shown = 0;
            }
            if (code == _shown) return;
            Drop(ref _top);
            _shown = code;
            _age = 0f;
            if (code <= 0) return;
            string id = _match.Catalog.CardId(code % GoldCard);
            if (id.Length == 0) return;
            _top = _match.Services.Models.Rent(ProjectileView.CardGroup, id, _root);
            _top.Transform.localScale = Vector3.zero;
            bool golden = code >= GoldCard;
            _top.SetEdge(Palette.Alpha(golden ? Palette.Gold : _match.Catalog.TierColor(Mathf.Max(1, _match.Catalog.Card(id).tier)), 1f));
        }
        const int GoldCard = 100;

        // After the animation of this frame. `yaw` in degrees is where he aims.
        public void Tick(float yaw, float opacity, bool visible, float dt)
        {
            var aim = Quaternion.Euler(0f, yaw, 0f);
            Vector3 ahead = aim * Vector3.forward;
            if (_thrown != null)
            {
                _fly += dt;
                if (_fly > FlyTime || !visible) Drop(ref _thrown);
                else
                {
                    float d = _fly * FlySpeed;
                    _thrown.Transform.SetPositionAndRotation(_from + ahead * d, aim * Quaternion.Euler(-24f, 0f, 0f) * Quaternion.Euler(0f, _fly * 1100f, 0f));
                    _thrown.SetOpacity(opacity);
                }
            }
            if (_top == null) return;
            _top.SetVisible(visible);
            if (!visible) return;
            _age += dt;
            // It pops up from the deck.
            float grown = Ease.OutBack(Mathf.Clamp01(_age / 0.14f));
            float up = Mathf.Sin(Lean * Mathf.Deg2Rad), along = Mathf.Cos(Lean * Mathf.Deg2Rad);
            var top = Vector3.up * up + ahead * along;      // from its lower to its upper edge
            var face = Vector3.up * along - ahead * up;     // towards the camera behind him
            float hover = Mathf.Sin(Time.time * 2.2f) * 0.006f;
            _top.Transform.SetPositionAndRotation(_deck.position + top * (0.175f * Scale * grown) + Vector3.up * (Rise * 0.4f + hover), Quaternion.LookRotation(top, face));
            _top.Transform.localScale = Vector3.one * (Scale * Mathf.Max(0.01f, grown));
            _top.SetOpacity(opacity);
        }

        public void Clear()
        {
            Drop(ref _top);
            Drop(ref _thrown);
            _shown = 0;
        }

        void Drop(ref Rig rig)
        {
            if (rig == null) return;
            rig.SetOpacity(1f);
            rig.SetVisible(true);
            _match.Services.Models.Return(rig);
            rig = null;
        }
    }
}
