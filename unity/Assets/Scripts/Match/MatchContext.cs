using System.Collections.Generic;
using UnityEngine;

namespace Game
{
    // Long-lived services shared by the menus and the match.
    public sealed class Services
    {
        public GameAssets Assets;
        public GameBridge Bridge;
        public ServerEvents Events;
        public Catalog Catalog;
        public GameSettings Settings;
        public ModelLibrary Models;
        public AudioDirector Audio;
        public Camera Camera;
        public Light Sun;
    }

    // What everything inside one match needs to know.
    public sealed class MatchContext
    {
        public readonly Services Services;
        public readonly MatchMsg Info;
        public readonly ModeInfo Mode;
        public readonly Transform Root, EntityRoot;
        public WorldData World;
        public FxPlayer Fx;
        public CameraShake Shake;
        public EntityStore Entities;

        readonly Dictionary<int, RosterEntry> _roster = new Dictionary<int, RosterEntry>();

        public Catalog Catalog => Services.Catalog;
        public AudioDirector Audio => Services.Audio;
        public int You => Info.you;
        public int Team => Info.team;

        // Whom the camera follows: yourself, or somebody else once you are dead.
        public int ViewId;
        public Vector3 Eye;           // where the camera was in the last frame
        public float OwnOpacity = 1f; // below 1 while the camera is pressed against the player

        public MatchContext(Services services, MatchMsg info)
        {
            Services = services;
            Info = info;
            Mode = services.Catalog.Mode(info.mode) ?? new ModeInfo { id = info.mode, name = info.mode, br = true, teamSize = 1 };
            ViewId = info.you;
            Root = new GameObject("Match").transform;
            EntityRoot = new GameObject("Entities").transform;
            EntityRoot.SetParent(Root, false);
            SetRoster(info.roster);
        }

        // ---- eliminations, counted from the `kill` events
        readonly HashSet<int> _out = new HashSet<int>();
        readonly Dictionary<int, int> _kills = new Dictionary<int, int>();
        public bool IsOut(int id) => _out.Contains(id);
        public int KillsOf(int id) => _kills.TryGetValue(id, out var n) ? n : 0;

        public void Eliminated(int killer, int victim)
        {
            if (Mode.br) _out.Add(victim);
            if (killer != victim && Player(killer) != null) _kills[killer] = KillsOf(killer) + 1;
        }

        // Tournament: whoever lost a fight that has a winner is out for good.
        public void ReadBracket(int[] bracket)
        {
            int teams = Mode.players / Mode.teamSize;
            for (int at = 0, n = teams; n > 1; at += n, n /= 2)
                for (int i = 0; i < n && at + n + i / 2 < bracket.Length; i++)
                {
                    int next = bracket[at + n + i / 2];
                    if (next < 0 || next == bracket[at + i]) continue;
                    foreach (var r in Roster) if (r.team == bracket[at + i]) _out.Add(r.id);
                }
        }

        public int RosterVersion { get; private set; }

        public void SetRoster(RosterEntry[] roster)
        {
            RosterVersion++;
            _roster.Clear();
            if (roster == null) return;
            foreach (var r in roster) _roster[r.id] = r;
        }

        public IEnumerable<RosterEntry> Roster => _roster.Values;
        public RosterEntry Player(int id) => _roster.TryGetValue(id, out var r) ? r : null;

        public string NameOf(int id)
        {
            var r = Player(id);
            if (r != null) return r.name;
            var e = Entities.Find(id);
            if (e != null && e.Kind == Kind.Beast)
                foreach (var b in Catalog.beasts) if (b.id == Catalog.DefId(Kind.Beast, e.Def)) return b.name;
            if (e == null || e.Kind != Kind.Monster) return "";
            foreach (var m in Catalog.monsters) if (m.id == Catalog.DefId(Kind.Monster, e.Def)) return m.name;
            return "";
        }

        public bool IsFriend(Entity e) => e.Team == Team && e.Kind != Kind.Monster;
        public bool IsEnemy(Entity e) => e.IsActor && !e.Dead && (e.Kind == Kind.Monster || e.Team != Team);
    }
}
