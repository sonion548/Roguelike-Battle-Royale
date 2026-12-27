using System;

namespace Game
{
    // JsonUtility mirrors of the messages in shared/protocol.js. Field names must match the wire format.
    // Snapshots are not here: they arrive as flat arrays (Layouts.cs).

    [Serializable] public class Envelope { public string t; }

    // ---- server -> client
    [Serializable] public class WelcomeMsg { public int v; public string userId; public string name; }
    [Serializable] public class ErrorMsg { public string code; public string msg; }
    [Serializable] public class QueuedMsg { public string mode; public int humans; public int need; public float eta; public string reason = ""; public int ahead; }
    [Serializable] public class PartyMember { public int id; public string name; public string charId; public bool leader; public bool online = true; }
    [Serializable] public class PartyMsg { public string code; public string mode = ""; public int you; public PartyMember[] members; }

    [Serializable]
    public class RosterEntry
    {
        public int id;
        public string name;
        public string charId;
        public int team;
        public bool human;
    }

    [Serializable]
    public class MatchMsg
    {
        public string matchId;
        public string mode;
        public string map;
        public double seed;
        public int you;
        public int team;
        public int tick;
        public RosterEntry[] roster;
        public bool fresh; // set by the bridge: forget every entity
    }

    [Serializable] public class RosterMsg { public RosterEntry[] roster; }

    [Serializable]
    public class StormMsg
    {
        public float x, z, r, nx, nz, nr;
        public int phase;
        public string state;
        public float left;
    }

    [Serializable] public class ChestsMsg { public int[] open; }

    [Serializable]
    public class MoveMsg
    {
        public int id;
        public string kind;
        public float x, y, z, dur;
        public bool fly, turn;
        public float yaw; // only with turn, radians
    }

    [Serializable]
    public class CardData
    {
        public string id;
        public string name;
        public string desc;
        public int tier;
        public string rarity;
        public int slot = -1;
        public string icon;
        public string[] add = Array.Empty<string>(); // playing cards that go into Blackjack's deck
        public int[] addN = Array.Empty<int>();
        public string[] over = Array.Empty<string>(); // 'ability:tier:option': one of these has to go for it, [] = there is room
    }

    [Serializable]
    public class OfferMsg
    {
        public int offerId;
        public string kind;
        public CardData[] cards;
        public float left;
    }

    [Serializable]
    public class RoundMsg
    {
        public int n;
        public int scoreYou;
        public int scoreFoe;
        public string phase;
        public float left;
        public string last = "";       // how the round before this one went: '' | won | lost | draw
        public string[] foeItems = Array.Empty<string>();
        public int[] foeItemCount = Array.Empty<int>();
        public string[] foeUpgrades = Array.Empty<string>();
        public string[] foeBoosts = Array.Empty<string>();
        // Tournaments only.
        public string stage = "";
        public int toWin;
        public int foeTeam = -1;       // -1: you are out
        public int fights;             // still going on in this stage
        public int[] bracket = Array.Empty<int>();
        public int[] finalWins = Array.Empty<int>(); // the final only: rounds won by its two teams, in the order of `bracket`
    }

    // A player put you out.
    [Serializable]
    public class FallenMsg
    {
        public string by = "";
        public string charId = "";
        public int hp;                 // what they had left
        public int maxHp;
        public string[] what = Array.Empty<string>(); // what hurt you most, and how much
        public int[] dmg = Array.Empty<int>();
    }

    // The player you watch while you are dead.
    [Serializable]
    public class TargetMsg
    {
        public int id;
        public string name;
        public string charId;
        public string scope;           // team | all
        public int count, index;
        public float hp, maxHp, barrier;
        public int level, gold, kills;
        public float[] cd, cdMax, charges;
        public string[] items;
        public int[] itemCount;
        public string[] upgrades;
        public int cards, deckSize;    // a Blackjack's deck, 0 for everybody else
        public bool shuffling;
        public string nextCard = "";
    }

    // Every card a Blackjack owns.
    [Serializable] public class DeckMsg { public string[] ids; public int[] copies; public string added = ""; }

    // What the player's own items wait for; see shared/protocol.js.
    [Serializable]
    public class ChargeMsg
    {
        public string[] ids = Array.Empty<string>();
        public float[] left = Array.Empty<float>(), full = Array.Empty<float>();
        public int[] n = Array.Empty<int>(), of = Array.Empty<int>();
    }

    // Every beast a Beastcaller owns, in the order of the row; see shared/protocol.js.
    [Serializable]
    public class PackMsg
    {
        public string[] beasts = Array.Empty<string>();
        public int[] units = Array.Empty<int>(), hp = Array.Empty<int>(), maxHp = Array.Empty<int>(), orders = Array.Empty<int>(), back = Array.Empty<int>(), rage = Array.Empty<int>();
        public int light = -1;
        public bool stay;
    }

    // His magazine and his luck; see shared/protocol.js.
    [Serializable]
    public class HandMsg
    {
        public string next = "";
        public bool gold;
        public int left, size;
        public float reload, reloadMax;
        public int[] remain = Array.Empty<int>();
        public int hand;
        public string rank = "";
        public int run;
        public float bonus;
        public int count, crowns;
        public float hot;
        public int[] dice = Array.Empty<int>(), coin = Array.Empty<int>(), reels = Array.Empty<int>();
        public float pot, rolling;
        public string trick = "";
        public int stand, standCards, limit;
    }

    [Serializable]
    public class ResultMsg
    {
        public string matchId = "";
        public int place;
        public int total;
        public bool won;
        public int kills;
        public float damage;
        public int level;
        public float seconds;
        public int xp;
        public string[] unlocked;
        public int masteryWins;
        public string note = ""; // why something did not count, in words for the player
        public bool pending;     // not saved yet: the same match comes again with experience and unlocks
    }

    // ---- made by public/shell, never by the server
    [Serializable] public class NetMsg { public string state; public string reason = ""; public int attempt; public float delay; public float ping; }
    [Serializable] public class HttpMsg { public int id; public int status; public string body; }
    [Serializable] public class BuildMsg { public string[] items; public int[] itemCount; public string[] upgrades; }

    // ---- client -> server
    [Serializable] public class QueueOut { public string t = "queue"; public string mode; public string charId; public string[] loadout; public string party = ""; }
    [Serializable] public class SimpleOut { public string t; }
    [Serializable] public class PartyOut { public string t = "party"; public string op; public string code = ""; public int member; }
    [Serializable] public class PickOut { public string t = "pick"; public int offerId; public int index; public int over; }
    [Serializable] public class LightOut { public string t = "light"; public int i; public bool stay; }
    [Serializable] public class SpectateOut { public string t = "spectate"; public int dir; }
}
