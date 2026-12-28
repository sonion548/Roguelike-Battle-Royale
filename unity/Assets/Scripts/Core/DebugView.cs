using System;
using UnityEngine;

namespace Game
{
    // Opens one screen, camera angle or sound directly. Only public/shell/sandbox.js sends this, and the
    // page loads that file on localhost alone.
    [Serializable]
    public class ViewMsg
    {
        public string page = "", dialog = "", sound = "", held = "";
        public int tab = -1;
        public float yaw = 999f, pitch, distance; // yaw 999 = leave the camera alone
        public float speed = 1f; // slow motion for effects
        public float hold;       // stop effects once the next one is this many seconds old
        public bool hud = true, assist = true;
    }

    public sealed class DebugView
    {
        readonly UiContext _context;
        readonly AudioDirector _audio;

        public bool Active { get; private set; }
        public bool Scores { get; private set; }
        public float Distance { get; private set; }

        public DebugView(UiContext context)
        {
            _context = context;
            _audio = context.Services.Audio;
        }

        public void Apply(ViewMsg m, MatchRunner run)
        {
            Active = true;
            var ui = _context.Root;
            if (m.page.Length > 0) ui.ShowPage(m.page);
            if (m.tab >= 0) ui.Get<MenuScreen>("menu").Open(m.tab);
            if (m.dialog.Length > 0) ui.ShowDialog(m.dialog);
            if (Enum.TryParse(m.sound, out Sfx sound)) _audio.Play(sound);
            Scores = m.held == "scores";
            if (run == null || !run.Loaded) return;
            ui.HudLayer.visible = m.hud;
            Distance = m.distance;
            AimAssist.Off = !m.assist;
            run.Context.Fx.Speed = m.speed;
            run.Context.Fx.HoldAt(m.hold);
            if (m.yaw > 900f) return;
            run.Camera.Yaw = m.yaw;
            run.Camera.Pitch = m.pitch;
        }
    }
}
