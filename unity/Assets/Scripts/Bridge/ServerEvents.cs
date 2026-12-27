using System;
using UnityEngine;

namespace Game
{
    // Turns bridge messages into typed C# events.
    public sealed class ServerEvents
    {
        public event Action<WelcomeMsg> Welcome;
        public event Action<ErrorMsg> Error;
        public event Action<QueuedMsg> Queued;
        public event Action<PartyMsg> Party;
        public event Action<MatchMsg> Match;
        public event Action<RosterMsg> Roster;
        public event Action<StormMsg> Storm;
        public event Action<ChestsMsg> Chests;
        public event Action<MoveMsg> Move;
        public event Action<OfferMsg> Offer;
        public event Action<RoundMsg> Round;
        public event Action<TargetMsg> Target;
        public event Action<FallenMsg> Fallen;
        public event Action<DeckMsg> Deck;
        public event Action<PackMsg> Pack;
        public event Action<ChargeMsg> Charge;
        public event Action<HandMsg> Hand;
        public event Action<ResultMsg> Result;
        public event Action<NetMsg> Net;
        public event Action<BuildMsg> Build;
        public event Action<ViewMsg> View; // development only

        readonly GameBridge _bridge;

        public ServerEvents(GameBridge bridge) { _bridge = bridge; }

        public void Pump()
        {
            while (_bridge.TryNextMessage(out var json)) Dispatch(json);
        }

        void Dispatch(string json)
        {
            switch (JsonUtility.FromJson<Envelope>(json).t)
            {
                case "welcome": Raise(Welcome, json); break;
                case "error": Raise(Error, json); break;
                case "queued": Raise(Queued, json); break;
                case "party": Raise(Party, json); break;
                case "match": Raise(Match, json); break;
                case "roster": Raise(Roster, json); break;
                case "storm": Raise(Storm, json); break;
                case "chests": Raise(Chests, json); break;
                case "move": Raise(Move, json); break;
                case "offer": Raise(Offer, json); break;
                case "round": Raise(Round, json); break;
                case "target": Raise(Target, json); break;
                case "fallen": Raise(Fallen, json); break;
                case "deck": Raise(Deck, json); break;
                case "pack": Raise(Pack, json); break;
                case "charge": Raise(Charge, json); break;
                case "hand": Raise(Hand, json); break;
                case "result": Raise(Result, json); break;
                case "_net": Raise(Net, json); break;
                case "_view": Raise(View, json); break;
                case "_build": Raise(Build, json); break;
                case "_http": _bridge.CompleteRequest(JsonUtility.FromJson<HttpMsg>(json)); break;
            }
        }

        static void Raise<T>(Action<T> handler, string json)
        {
            if (handler != null) handler(JsonUtility.FromJson<T>(json));
        }
    }
}
