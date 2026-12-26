using System;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // Short helpers for building UI Toolkit trees in code. Looks live in Assets/UI/*.uss.
    public static class Ui
    {
        public static AudioDirector Audio; // set once by UiRoot, so every button clicks

        public static VisualElement Box(VisualElement parent, string classes = "")
        {
            return Add(parent, new VisualElement { pickingMode = PickingMode.Ignore }, classes);
        }

        public static T Add<T>(VisualElement parent, T child, string classes = "") where T : VisualElement
        {
            foreach (var c in classes.Split(' ')) if (c.Length > 0) child.AddToClassList(c);
            parent?.Add(child);
            return child;
        }

        public static CutPanel Panel(VisualElement parent, string classes = "") => Add(parent, new CutPanel(), "panel " + classes);

        public static Label Text(VisualElement parent, string text, string classes = "text")
        {
            return Add(parent, new Label(text) { pickingMode = PickingMode.Ignore }, classes);
        }

        public static NumberLabel Number(VisualElement parent, string classes) => Add(parent, new NumberLabel(), classes);

        public static CutButton Button(VisualElement parent, string text, Action onClick, string classes = "")
        {
            return Add(parent, new CutButton(text, onClick), classes);
        }

        public static Glyph Icon(VisualElement parent, string id, string classes) => Add(parent, new Glyph(id), classes);
        public static Bar Bar(VisualElement parent, string classes) => Add(parent, new Bar(), classes);

        public static ScrollView Scroll(VisualElement parent, string classes = "")
        {
            var s = Add(parent, new ScrollView(ScrollViewMode.Vertical), classes);
            s.horizontalScrollerVisibility = ScrollerVisibility.Hidden;
            s.mouseWheelScrollSize = 60f;
            return s;
        }

        public static TextField Field(VisualElement parent, string label, int maxLength, bool password = false)
        {
            Text(parent, label, "field-label");
            return Add(parent, new TextField { maxLength = maxLength, isPasswordField = password }, "field");
        }

        public static void Show(this VisualElement e, bool visible)
        {
            var want = visible ? DisplayStyle.Flex : DisplayStyle.None;
            if (e.style.display != want) e.style.display = want;
        }

        public static void Toggle(this VisualElement e, string cls, bool on) => e.EnableInClassList(cls, on);
        public static void MoveTo(this VisualElement e, Vector2 p) => e.style.translate = new Translate(p.x, p.y);
        public static string Percent(float v) => Mathf.RoundToInt(v * 100f) + "%";
    }

    // A label that only touches the text engine when its number changes.
    public sealed class NumberLabel : Label
    {
        int _value = int.MinValue;

        public NumberLabel() { pickingMode = PickingMode.Ignore; }

        public bool Set(int v)
        {
            if (v == _value) return false;
            _value = v;
            text = IntText.Get(v);
            return true;
        }
    }

    // Horizontal fill bar, moved by scale so it never triggers a layout pass.
    public sealed class Bar : VisualElement
    {
        readonly VisualElement _fill;
        float _value = -1f;

        public Bar()
        {
            pickingMode = PickingMode.Ignore;
            AddToClassList("bar");
            _fill = Ui.Box(this, "bar-fill");
            _fill.usageHints = UsageHints.DynamicTransform;
        }

        public void Set(float v)
        {
            v = Mathf.Clamp01(v);
            if (Mathf.Abs(v - _value) < 0.002f) return;
            _value = v;
            _fill.style.scale = new Scale(new Vector3(v, 1f, 1f));
        }

        public Color Color { set => _fill.style.backgroundColor = value; }
    }
}
