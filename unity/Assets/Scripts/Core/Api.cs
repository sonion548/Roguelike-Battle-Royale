using System;
using UnityEngine;

namespace Game
{
    // `wins` counts every mode, `masteryWins` battle royale only: that is what mastery needs.
    [Serializable] public class CharacterRecord { public string charId; public int wins, masteryWins, matches, kills, bestPlace, xp; public bool mastery; }
    [Serializable] public class AchievementRecord { public string id; public bool done; public float value, min; }
    [Serializable] public class StatRecord { public string key; public double value; }

    [Serializable]
    public class Profile
    {
        public string id = "", name = "";
        public bool guest;
        public int wins, matches, kills, bestPlace, bestKills, bestLevel, masteryNeeded = 10;
        public double xp, damage, seconds;
        public CharacterRecord[] chars = Array.Empty<CharacterRecord>();
        public string[] unlocked = Array.Empty<string>();
        public AchievementRecord[] achievements = Array.Empty<AchievementRecord>();
        public StatRecord[] stats = Array.Empty<StatRecord>();
    }

    [Serializable] public class GuestFound { public bool found; public string name = ""; public int wins, matches, kills; public double xp; }
    // `recoveryCode` is only sent when a new one was made; it is the one way back in without the password.
    [Serializable] public class AuthReply { public string token; public string recoveryCode = ""; public GuestFound guest = new GuestFound(); public Profile user; }
    [Serializable] public class DeviceRecord { public string id, device, createdAt, lastUsedAt; public bool current; }
    [Serializable] public class DevicesReply { public DeviceRecord[] sessions = Array.Empty<DeviceRecord>(); }
    [Serializable] public class MeReply { public Profile user; public bool inMatch; }
    [Serializable] public class ErrorReply { public string error; public string msg; }
    [Serializable] public class LeaderRow { public int rank; public string name; public int wins, matches, kills, bestPlace; public double xp; }
    [Serializable] public class LeaderReply { public string by; public int you = -1; public LeaderRow youRow = new LeaderRow(); public LeaderRow[] rows = Array.Empty<LeaderRow>(); }
    [Serializable] public class StatusReply { public int online, queuing, matches; }
    [Serializable] class Credentials { public string username; public string password; }
    [Serializable] class PasswordChange { public string password; public string newPassword; }
    [Serializable] class Recovery { public string username; public string code; public string newPassword; }
    [Serializable] class Confirmation { public string password = ""; public bool confirm = true; }
    [Serializable] class DeviceId { public string id; }

    // Every REST path the client uses is in this file.
    public sealed class Api
    {
        readonly GameBridge _bridge;
        public Api(GameBridge bridge) { _bridge = bridge; }

        public void Login(string name, string password, Action<AuthReply, string> done) => Sign("login", name, password, done);
        public void Register(string name, string password, Action<AuthReply, string> done) => Sign("register", name, password, done);
        public void Upgrade(string name, string password, Action<AuthReply, string> done) => Sign("upgrade", name, password, done);
        public void Guest(Action<AuthReply, string> done) => Call("POST", "/api/auth/guest", null, done);
        public void Logout() => Call<ErrorReply>("POST", "/api/auth/logout", null, (_, __) => { });
        public void Me(Action<MeReply, string> done) => Call("GET", "/api/me", null, done);
        public void Leaderboard(string by, string mode, string period, Action<LeaderReply, string> done) =>
            Call("GET", $"/api/leaderboard?by={by}&mode={mode}&period={period}&limit=50", null, done);
        public void Status(Action<StatusReply, string> done) => Call("GET", "/api/status", null, done);

        public void Recover(string name, string code, string fresh, Action<AuthReply, string> done) =>
            Call("POST", "/api/auth/recover", new Recovery { username = name, code = code, newPassword = fresh }, done);
        public void NewRecoveryCode(string password, Action<AuthReply, string> done) =>
            Call("POST", "/api/auth/recovery-code", new Confirmation { password = password }, done);
        public void Merge(Action<MeReply, string> done) => Call("POST", "/api/auth/merge", null, done); // the page adds the guest's token
        public void Devices(Action<DevicesReply, string> done) => Call("GET", "/api/auth/sessions", null, done);
        public void EndDevice(string id, Action<ErrorReply, string> done) => Call("POST", "/api/auth/sessions/end", new DeviceId { id = id }, done);
        public void EndOtherDevices(Action<ErrorReply, string> done) => Call("POST", "/api/auth/logout-all", null, done);
        public void DeleteAccount(string password, Action<ErrorReply, string> done) =>
            Call("POST", "/api/auth/delete", new Confirmation { password = password }, done);

        public void ChangePassword(string old, string fresh, Action<AuthReply, string> done)
        {
            Call("POST", "/api/auth/password", new PasswordChange { password = old, newPassword = fresh }, done);
        }

        void Sign(string how, string name, string password, Action<AuthReply, string> done)
        {
            Call("POST", "/api/auth/" + how, new Credentials { username = name, password = password }, done);
        }

        // `done` gets the reply and "", or null and a sentence for the player.
        void Call<T>(string method, string path, object body, Action<T, string> done) where T : class
        {
            _bridge.Request(method, path, body, http =>
            {
                if (http.status >= 200 && http.status < 300)
                {
                    done(string.IsNullOrEmpty(http.body) ? null : JsonUtility.FromJson<T>(http.body), "");
                    return;
                }
                done(null, Explain(http));
            });
        }

        static string Explain(HttpMsg http)
        {
            if (http.status == 0) return "The server cannot be reached. Check your connection and try again.";
            if (http.body.StartsWith("{"))
            {
                var error = JsonUtility.FromJson<ErrorReply>(http.body);
                if (!string.IsNullOrEmpty(error.msg)) return error.msg;
            }
            return $"The server had a problem ({http.status}). Try again in a moment.";
        }
    }
}
