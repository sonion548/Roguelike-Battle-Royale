using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // Menus with a controller: a golden frame shows what is chosen, the stick or the cross moves it to the next thing in that
    // direction, A presses it. UI Toolkit has its own navigation, but that one also listens during a match, where A means jump.
    public sealed class PadNav
    {
        readonly VisualElement _root, _frame;
        readonly List<VisualElement> _found = new List<VisualElement>();
        VisualElement _layer, _at;
        Rect _last;

        public PadNav(VisualElement root)
        {
            _root = root;
            _frame = Ui.Box(root, "pad-frame");
            _frame.Show(false);
            root.RegisterCallback<NavigationMoveEvent>(Swallow, TrickleDown.TrickleDown);
            root.RegisterCallback<NavigationSubmitEvent>(Swallow, TrickleDown.TrickleDown);
            root.RegisterCallback<NavigationCancelEvent>(Swallow, TrickleDown.TrickleDown);
        }

        // A new page: start at its main button again.
        public void Reset() => _layer = null;

        void Swallow(EventBase e)
        {
            if (!Controls.Pad) return;
            e.StopImmediatePropagation();
            _root.focusController?.IgnoreEvent(e);
        }

        // `layer`: what is on top now, or null while the match has the controller.
        public void Tick(Controls controls, VisualElement layer)
        {
            if (!Controls.Pad || layer == null)
            {
                _frame.Show(false);
                _layer = null;
                return;
            }
            Find(layer);
            if (_layer != layer)
            {
                _layer = layer;
                _at = null;
                _last = Rect.zero;
            }
            if (_at == null || !_found.Contains(_at)) _at = _last.width > 0f ? Nearest(_last.center) : First();
            var go = controls.NavMove;
            if (_at != null && go != Vector2Int.zero && !Slide(go)) Step(go);
            _frame.Show(_at != null);
            if (_at == null) return;
            if (controls.NavPress) Press();
            var r = _at.worldBound;
            if (float.IsNaN(r.width)) return;
            _last = r;
            r = _root.WorldToLocal(r);
            _frame.style.left = r.x - 7f;
            _frame.style.top = r.y - 7f;
            _frame.style.width = r.width + 14f;
            _frame.style.height = r.height + 14f;
        }

        void Find(VisualElement layer)
        {
            _found.Clear();
            Collect(layer);
        }

        void Collect(VisualElement e)
        {
            if (e.resolvedStyle.display == DisplayStyle.None || !e.enabledInHierarchy) return;
            if (e is CutButton || e is Slider || e is TextField)
            {
                if (e.worldBound.width > 1f) _found.Add(e);
                return;
            }
            if (e is Scroller) return;
            for (int i = 0; i < e.childCount; i++) Collect(e[i]);
            if (e is ScrollView s) Collect(s.contentContainer);
        }

        // The orange button is what most people want.
        VisualElement First()
        {
            foreach (var e in _found) if (e.ClassListContains("play-button") || e.ClassListContains("primary")) return e;
            return _found.Count > 0 ? _found[0] : null;
        }

        VisualElement Nearest(Vector2 p)
        {
            VisualElement best = null;
            float least = float.MaxValue;
            foreach (var e in _found)
            {
                float d = (e.worldBound.center - p).sqrMagnitude;
                if (d >= least) continue;
                least = d;
                best = e;
            }
            return best;
        }

        void Step(Vector2Int go)
        {
            var from = _at.worldBound;
            VisualElement best = null;
            float least = float.MaxValue;
            foreach (var e in _found)
            {
                if (e == _at) continue;
                var r = e.worldBound;
                // how far it is ahead, and how far aside; things that overlap in the other direction are not aside at all
                float ahead = go.x > 0 ? r.xMin - from.xMax : go.x < 0 ? from.xMin - r.xMax : go.y > 0 ? from.yMin - r.yMax : r.yMin - from.yMax;
                float centre = go.x != 0 ? (r.center.x - from.center.x) * go.x : (from.center.y - r.center.y) * go.y;
                if (ahead < -12f || centre <= 1f) continue;
                float aside = go.x != 0 ? Mathf.Max(0f, Mathf.Max(r.yMin - from.yMax, from.yMin - r.yMax)) : Mathf.Max(0f, Mathf.Max(r.xMin - from.xMax, from.xMin - r.xMax));
                float off = go.x != 0 ? Mathf.Abs(r.center.y - from.center.y) : Mathf.Abs(r.center.x - from.center.x);
                float cost = Mathf.Max(0f, ahead) + aside * 3f + off * 0.25f;
                if (cost >= least) continue;
                least = cost;
                best = e;
            }
            if (best == null) return;
            _at = best;
            for (var p = best.parent; p != null; p = p.parent)
                if (p is ScrollView s) s.ScrollTo(best);
            Ui.Audio?.Play(Sfx.UiMove, 0.35f);
        }

        bool Slide(Vector2Int go)
        {
            if (!(_at is Slider s) || go.x == 0) return false;
            s.value += go.x * (s.highValue - s.lowValue) * 0.05f;
            return true;
        }

        void Press()
        {
            if (_at is CutButton b) b.Press();
            else if (_at is TextField t) t.Focus();
        }
    }
}
