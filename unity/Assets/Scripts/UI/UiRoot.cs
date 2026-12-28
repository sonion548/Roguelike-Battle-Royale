using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace Game
{
    // What screens may ask the game to do.
    public sealed class UiActions
    {
        public Action Play, CancelQueue, LeaveMatch, Reconnect, SignOut, Resume;
        public Action<string> PartyCreateOrLeave; // "create" or "leave"
        public Action<string> PartyJoin;
        public Action<int> PartyKick; // member id
    }

    // Everything a screen needs. Handed to each screen instead of globals.
    public sealed class UiContext
    {
        public Services Services;
        public Session Session;
        public Api Api;
        public Controls Controls;
        public MenuStage Stage;
        public UiActions Actions = new UiActions();
        public UiRoot Root;
        public Catalog Catalog => Services.Catalog;
    }

    // One full-screen view. Built once, shown many times.
    public abstract class Screen
    {
        protected readonly UiContext Context;
        public readonly VisualElement Root;

        protected Screen(UiContext context, string classes)
        {
            Context = context;
            Root = new VisualElement { pickingMode = PickingMode.Ignore };
            Root.AddToClassList("screen");
            foreach (var c in classes.Split(' ')) if (c.Length > 0) Root.AddToClassList(c);
        }

        protected Catalog Catalog => Context.Catalog;
        protected Session Session => Context.Session;
        protected UiActions Actions => Context.Actions;

        public virtual void OnShow() { }
        public virtual void OnHide() { }
        public virtual void Tick(float dt) { }
    }

    // Holds the layers: page (menus), HUD, dialogs, toasts.
    public sealed class UiRoot
    {
        readonly VisualElement _pages, _hud, _dialogs, _toasts;
        readonly Dictionary<string, Screen> _screens = new Dictionary<string, Screen>();
        readonly VisualElement _root;
        readonly PanelSettings _panel;
        readonly PadNav _nav;
        readonly Label _speed;
        float _shownFps = -1f;
        Screen _page, _dialog;

        public string Page { get; private set; } = "";
        public string Dialog { get; private set; } = "";
        public bool HasDialog => _dialog != null;
        public VisualElement HudLayer => _hud;
        public IPanel Panel => _root.panel;

        public UiRoot(UIDocument document, GameAssets assets, AudioDirector audio)
        {
            Ui.Audio = audio;
            _panel = document.panelSettings;
            _root = document.rootVisualElement;
            foreach (var sheet in assets.styles) _root.styleSheets.Add(sheet);
            _root.AddToClassList("root");
            _root.pickingMode = PickingMode.Ignore;
            _pages = Ui.Box(_root, "layer");
            _hud = Ui.Box(_root, "layer");
            _dialogs = Ui.Box(_root, "layer");
            _toasts = Ui.Box(_root, "layer toasts");
            _nav = new PadNav(_root);
            _speed = Ui.Text(_root, "", "speed");
            _speed.pickingMode = PickingMode.Ignore;
            _speed.Show(false);
        }

        public void Register(string name, Screen screen) => _screens[name] = screen;
        public T Get<T>(string name) where T : Screen => (T)_screens[name];

        public void ShowPage(string name)
        {
            if (Page == name) return;
            Swap(ref _page, _pages, name);
            Page = name;
        }

        public void ShowDialog(string name)
        {
            if (Dialog == name) return;
            Swap(ref _dialog, _dialogs, name);
            Dialog = name;
        }

        void Swap(ref Screen current, VisualElement layer, string name)
        {
            if (current != null)
            {
                current.OnHide();
                current.Root.RemoveFromHierarchy();
            }
            current = name.Length > 0 ? _screens[name] : null;
            if (current == null) return;
            layer.Add(current.Root);
            current.Root.RemoveFromClassList("shown");
            var shown = current;
            // One frame later, so the transition has a start value.
            shown.Root.schedule.Execute(() => shown.Root.AddToClassList("shown")).StartingIn(16);
            shown.OnShow();
        }

        public void Toast(string text, Color accent)
        {
            var t = Ui.Panel(_toasts, "toast");
            t.Accent = accent;
            Ui.Text(t, text, "toast-text");
            t.schedule.Execute(() => t.AddToClassList("shown")).StartingIn(16);
            t.schedule.Execute(() => t.RemoveFromClassList("shown")).StartingIn(5200);
            t.schedule.Execute(t.RemoveFromHierarchy).StartingIn(5600);
            while (_toasts.childCount > 3) _toasts.RemoveAt(0);
        }

        // A phone gets its own sizes: everything larger, and in a match larger still. Desktop keeps what SceneFactory set.
        public void Fit(bool match)
        {
            _root.Toggle("touch", Controls.Touch);
            _root.Toggle("pad", Controls.Pad);
            _panel.scaleMode = Controls.Touch ? PanelScaleMode.ConstantPixelSize : PanelScaleMode.ScaleWithScreenSize;
            float want = !Controls.Touch ? 1f : Mathf.Min(UnityEngine.Screen.height / (match ? 680f : 760f), UnityEngine.Screen.width / (match ? 1240f : 1330f));
            if (Mathf.Abs(_panel.scale - want) > 0.001f) _panel.scale = want;
        }

        public void ShowSpeed(bool on, FrameKeeper k)
        {
            _speed.Show(on);
            if (!on || _shownFps == k.Fps) return;
            _shownFps = k.Fps;
            _speed.text = $"{k.Fps:0} fps, picture {k.Scale * 100f:0}%";
        }

        // Before Tick. `draft`: cards that wait for a choice while no window is open.
        public void Navigate(Controls controls, bool draft)
        {
            if (Dialog == "" && Page == "menu" && controls.NavTab != 0)
            {
                Get<MenuScreen>("menu").Turn(controls.NavTab);
                _nav.Reset();
            }
            _nav.Tick(controls, _dialog?.Root ?? _page?.Root ?? (draft ? _hud : null));
        }

        bool _typing;

        public void Tick(float dt)
        {
            bool typing = Controls.Touch && _root.focusController?.focusedElement is TextField;
            if (_typing && !typing) Native.GB_EndTyping();
            _typing = typing;
            _page?.Tick(dt);
            _dialog?.Tick(dt);
        }

        // True while a text field has the keyboard, so letters do not trigger shortcuts.
        public bool IsTyping => _root.focusController?.focusedElement is TextElement || _root.focusController?.focusedElement is TextField;
    }
}
