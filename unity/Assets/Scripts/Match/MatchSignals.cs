using System;
using UnityEngine;

namespace Game
{
    public enum NumberKind { Dealt, Crit, Dot, Taken, Heal, Gold }

    // Things the match wants the HUD to show. The match does not know the HUD.
    public sealed class MatchSignals
    {
        public Action<Vector3, int, NumberKind> Number;   // floating number in the world
        public Action<bool> HitMarker;                    // crit?
        public Action<Vector3> HurtFrom;                  // where the damage came from
        public Action<string, bool> Feed;                 // line, concerns you
        public Action<string> Announce;
        public Action<string> Eliminated;                 // you took this player out
        public Action<int> LevelUp;
        public Action<ItemInfo, int> ItemGained;          // item, how many you have now
        public Action<OfferMsg> Offer;
        public Action<RoundMsg> Round;
        public Action<ResultMsg> Result;
        public Action<string> Decided;                    // you were out already, and now this player or team has won
        public Action<string> Fallen;                     // who put you out, and with what
        public Action<BuildMsg> Build;                    // of the player on screen: you, or the one you watch
        public Action<int> NeedGold;                      // you are this much short for a chest
        public Action<float> Interrupted;                 // your revive or chest stands still for this long
    }
}
