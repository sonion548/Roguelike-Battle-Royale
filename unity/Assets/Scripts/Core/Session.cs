using System;
using UnityEngine;

namespace Game
{
    // Who is playing and what they picked. The server decides what is unlocked; choices are kept per browser.
    public sealed class Session
    {
        readonly Services _s;
        readonly Api _api;

        public Profile Profile { get; private set; } = new Profile();
        public bool SignedIn { get; private set; }
        public string CharId { get; private set; }
        public string ModeId { get; private set; }
        public PartyMsg Party { get; private set; } = new PartyMsg { code = "", members = Array.Empty<PartyMember>() };
        public bool InParty => !string.IsNullOrEmpty(Party.code);

        public event Action Changed;

        public Session(Services services, Api api)
        {
            _s = services;
            _api = api;
            var first = services.Catalog.characters.Length > 0 ? services.Catalog.characters[0].id : "";
            CharId = PlayerPrefs.GetString("char", first);
            if (services.Catalog.Character(CharId) == null) CharId = first;
            ModeId = PlayerPrefs.GetString("mode", "solo");
            if (services.Catalog.Mode(ModeId) == null) ModeId = "solo";
        }

        public CharacterInfo Character => _s.Catalog.Character(CharId);
        public ModeInfo Mode => _s.Catalog.Mode(ModeId);

        // ---- account

        public void Accept(AuthReply reply)
        {
            _s.Bridge.SetToken(reply.token);
            Profile = reply.user ?? new Profile();
            SignedIn = true;
            _s.Bridge.Connect();
            Changed?.Invoke();
        }

        public void Update(Profile profile)
        {
            Profile = profile;
            Changed?.Invoke();
        }

        // Tries the token from the last visit.
        public void Resume(Action<bool, string> done)
        {
            _api.Me((reply, error) =>
            {
                if (reply == null)
                {
                    done(false, error);
                    return;
                }
                Profile = reply.user;
                SignedIn = true;
                _s.Bridge.Connect();
                Changed?.Invoke();
                done(true, "");
            });
        }

        public void Refresh()
        {
            if (!SignedIn) return;
            _api.Me((reply, _) =>
            {
                if (reply == null) return;
                Profile = reply.user;
                Changed?.Invoke();
            });
        }

        public void SignOut(bool tellServer)
        {
            if (tellServer) _api.Logout();
            _s.Bridge.Disconnect();
            _s.Bridge.SetToken("");
            SignedIn = false;
            Profile = new Profile();
            SetParty(null);
        }

        public void SetParty(PartyMsg party)
        {
            Party = party ?? new PartyMsg { code = "", members = Array.Empty<PartyMember>() };
            if (_s.Catalog.Mode(Party.mode) != null) ModeId = Party.mode; // someone in the party is ready for this mode
            Changed?.Invoke();
        }

        // ---- choices

        public void ChooseCharacter(string id)
        {
            CharId = id;
            PlayerPrefs.SetString("char", id);
            Changed?.Invoke();
        }

        public void ChooseMode(string id)
        {
            ModeId = id;
            PlayerPrefs.SetString("mode", id);
            Changed?.Invoke();
        }

        public bool IsUnlocked(AbilityInfo a)
        {
            return a.isDefault || Array.IndexOf(Profile.unlocked, a.unlock) >= 0;
        }

        public AbilityInfo Equipped(CharacterInfo c, int slot)
        {
            AbilityInfo first = null;
            string wanted = PlayerPrefs.GetString($"kit.{c.id}.{slot}", "");
            foreach (var a in c.abilities)
            {
                if (a.slot != slot) continue;
                first ??= a;
                if (a.id == wanted && IsUnlocked(a)) return a;
            }
            return first;
        }

        public void Equip(CharacterInfo c, AbilityInfo a)
        {
            if (!IsUnlocked(a)) return;
            PlayerPrefs.SetString($"kit.{c.id}.{a.slot}", a.id);
            Changed?.Invoke();
        }

        public string[] Loadout(CharacterInfo c)
        {
            var ids = new string[4];
            for (int i = 0; i < 4; i++) ids[i] = Equipped(c, i)?.id ?? "";
            return ids;
        }

        public CharacterRecord Record(string charId)
        {
            foreach (var r in Profile.chars) if (r.charId == charId) return r;
            return new CharacterRecord { charId = charId, bestPlace = -1 };
        }

        public AchievementRecord Progress(string achievementId)
        {
            foreach (var a in Profile.achievements) if (a.id == achievementId) return a;
            return null;
        }
    }
}
