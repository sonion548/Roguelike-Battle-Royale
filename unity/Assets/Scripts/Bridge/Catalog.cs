using System;
using System.Collections.Generic;
using UnityEngine;

namespace Game
{
    // Static game data. Comes from shared/data through public/shell/catalog.js; C# holds no copy of it.

    [Serializable] public class UpgradeInfo { public string id; public string name; public string desc; public int tier; public int option; }

    [Serializable]
    public class AbilityInfo
    {
        public string id;
        public string name;
        public string desc;
        public int slot;
        public float cd;
        public string kind;
        public int charges;
        public string unlock;
        public bool isDefault;
        public UpgradeInfo[] upgrades;
    }

    // A playing card of Blackjack.
    [Serializable] public class PlayingCard { public string id; public string name; public string suit; public string rank; public int tier; public string desc; }

    [Serializable]
    public class CharacterInfo
    {
        public string id;
        public string name;
        public string title;
        public string desc;
        public float hp;
        public float speed;
        public float damage;
        public AbilityInfo[] abilities;
        public PlayingCard[] cards = Array.Empty<PlayingCard>();
        public string masteryName;
        public string masteryDesc;
    }

    [Serializable] public class ItemInfo { public string id; public string name; public string desc; public string rarity; public string icon; }
    [Serializable] public class BoostInfo { public string id; public string name; }
    [Serializable] public class MonsterInfo { public string id; public string name; public bool boss; public float height; public string role = ""; }
    [Serializable] public class AchievementInfo { public string id; public string name; public string desc; public string charId; public string unlocks; public float goal; public bool lifetime; }
    [Serializable] public class RarityInfo { public string id; public string name; public string color; }
    [Serializable] public class ChestInfo { public int id; public string name; public int cost; public float open; }

    [Serializable]
    public class ModeInfo
    {
        public string id;
        public string name;
        public string blurb;
        public int teamSize;
        public int players;
        public string map;
        public bool br;
        public bool duel;
        public bool cup;   // tournament
        public int roundsToWin;

        // Whoever is out may watch the others.
        public bool Watchable => br || cup;
    }

    [Serializable]
    public class Catalog
    {
        public float tickRate = 20f;
        public int masteryWins = 10;
        public int maxLevel = 20;
        public float waterLevel;
        public float eyeHeight = 1.55f;
        public float muzzleHeight = 1.3f;
        public string[] slotNames = Array.Empty<string>();
        public string[] slotKeys = Array.Empty<string>();
        public bool Attacks(string beast)
        {
            foreach (var b in beasts) if (b.id == beast) return b.role == "attack";
            return false;
        }

        // Blackjack reloads with R, the Beastcaller calls his beasts back: their special is on F.
        public static bool UsesR(CharacterInfo c) => c != null && (c.cards.Length > 0 || c.id == "beastcaller");

        static readonly string[] TouchSlots = { "Attack", "Second", "Move", "Special" }; // a phone has no keys

        // With a magazine R reloads and the special moves to F (Controls.Magazine).
        public string SlotKey(int slot, bool magazine) => Controls.Pad && slot < Controls.PadSlots.Length ? Controls.PadSlots[slot] : Controls.Touch && slot < TouchSlots.Length ? TouchSlots[slot] : magazine && slot == 3 ? "F" : slot < slotKeys.Length ? slotKeys[slot] : "";
        public string[] tierNumerals = Array.Empty<string>();
        public string[] tierLabels = Array.Empty<string>();
        public string[] tierColors = Array.Empty<string>();
        public RarityInfo[] rarities = Array.Empty<RarityInfo>();
        public ModeInfo[] modes = Array.Empty<ModeInfo>();
        public ChestInfo[] chests = Array.Empty<ChestInfo>();
        public BoostInfo[] boosts = Array.Empty<BoostInfo>();
        public string[] charIds = Array.Empty<string>();
        public string[] monsterIds = Array.Empty<string>();
        public string[] beastIds = Array.Empty<string>();
        public string[] projectileIds = Array.Empty<string>();
        public string[] cardIds = Array.Empty<string>();
        public string[] zoneIds = Array.Empty<string>();
        public string[] deployIds = Array.Empty<string>();
        public CharacterInfo[] characters = Array.Empty<CharacterInfo>();
        public ItemInfo[] items = Array.Empty<ItemInfo>();
        public MonsterInfo[] monsters = Array.Empty<MonsterInfo>();
        public MonsterInfo[] beasts = Array.Empty<MonsterInfo>(); // the Beastcaller's animals
        public AchievementInfo[] achievements = Array.Empty<AchievementInfo>();

        [NonSerialized] Dictionary<string, CharacterInfo> _characters;
        [NonSerialized] Dictionary<string, AbilityInfo> _abilities;
        [NonSerialized] Dictionary<string, ItemInfo> _items;
        [NonSerialized] Dictionary<string, PlayingCard> _cards;
        [NonSerialized] Dictionary<string, AchievementInfo> _achievements;

        public static Catalog Parse(string json)
        {
            var catalog = JsonUtility.FromJson<Catalog>(string.IsNullOrEmpty(json) ? "{}" : json);
            catalog.Index();
            return catalog;
        }

        void Index()
        {
            _characters = new Dictionary<string, CharacterInfo>();
            _abilities = new Dictionary<string, AbilityInfo>();
            _items = new Dictionary<string, ItemInfo>();
            _cards = new Dictionary<string, PlayingCard>();
            _achievements = new Dictionary<string, AchievementInfo>();
            foreach (var c in characters)
            {
                _characters[c.id] = c;
                foreach (var q in c.cards) _cards[q.id] = q;
                foreach (var a in c.abilities) _abilities[a.id] = a;
            }
            foreach (var i in items) _items[i.id] = i;
            foreach (var a in achievements) _achievements[a.id] = a;
        }

        public CharacterInfo Character(string id) => Get(_characters, id);
        public AbilityInfo Ability(string id) => Get(_abilities, id);
        // 'ability:tier:option', as the server names an upgrade.
        public UpgradeInfo Upgrade(string code)
        {
            var parts = code.Split(':');
            var ability = Ability(parts[0]);
            if (ability == null || parts.Length < 3 || !int.TryParse(parts[1], out int tier) || !int.TryParse(parts[2], out int option)) return null;
            return Array.Find(ability.upgrades, u => u.tier == tier && u.option == option);
        }
        // Snapshots count cards from 1; 0 = none.
        public string CardId(int number) => number > 0 && number <= cardIds.Length ? cardIds[number - 1] : "";
        public PlayingCard Card(string id) => Get(_cards, id);
        public ItemInfo Item(string id) => Get(_items, id);
        public AchievementInfo Achievement(string id) => Get(_achievements, id);

        static T Get<T>(Dictionary<string, T> map, string id) where T : class
        {
            return id != null && map.TryGetValue(id, out var v) ? v : null;
        }

        public ModeInfo Mode(string id)
        {
            foreach (var m in modes) if (m.id == id) return m;
            return null;
        }

        // Id behind an entity's `def` number.
        public string DefId(int kind, int def)
        {
            var list = kind switch
            {
                Kind.Player => charIds,
                Kind.Monster => monsterIds,
                Kind.Beast => beastIds,
                Kind.Projectile => projectileIds,
                Kind.Zone => zoneIds,
                Kind.Deploy => deployIds,
                _ => null,
            };
            return list != null && def >= 0 && def < list.Length ? list[def] : "";
        }

        public Color TierColor(int tier) => tier > 0 && tier < tierColors.Length ? Palette.Hex(tierColors[tier]) : Palette.Bone;

        public Color RarityColor(string id)
        {
            foreach (var r in rarities) if (r.id == id) return Palette.Hex(r.color);
            return Palette.Bone;
        }

        public string RarityName(string id)
        {
            foreach (var r in rarities) if (r.id == id) return r.name;
            return "";
        }

        public string TierName(int tier)
        {
            return tier > 0 && tier < tierLabels.Length ? $"TIER {tierNumerals[tier]}  {tierLabels[tier].ToUpperInvariant()}" : "";
        }
    }
}
