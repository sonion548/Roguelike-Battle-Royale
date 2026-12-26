using System;
using System.Collections.Generic;
using UnityEngine;

namespace Game
{
    // Typed front of the browser bridge. Owns the arrays the page writes into; they live as long as the
    // game, so reading a snapshot or stepping the player never allocates.
    public sealed class GameBridge
    {
        const int MaxEntities = 700;
        const int MaxEvents = 400;

        public readonly int[] Header = new int[SnapHeader.Size];
        public readonly float[] Entities = new float[MaxEntities * SnapField.Stride];
        public readonly int[] Gone = new int[1024];
        public readonly float[] Events = new float[MaxEvents * EventField.Stride];
        public readonly float[] Me = new float[MeField.Size];
        public readonly float[] Control = new float[ControlField.Size];
        public readonly float[] Motor = new float[MotorField.Size];

        readonly Dictionary<int, string> _strings = new Dictionary<int, string> { { 0, "" } };
        readonly Dictionary<int, Action<HttpMsg>> _requests = new Dictionary<int, Action<HttpMsg>>();
        int _nextRequest = 1;

        public Catalog LoadCatalog() => Catalog.Parse(Native.GB_Catalog());

        public void PageReady() => Native.GB_PageReady();
        public void PageStatus(string text) => Native.GB_PageStatus(text);

        public void Copy(string text) => Native.GB_Copy(text); // to the clipboard, from a click
        public void Reload() => Native.GB_Reload();

        // ---- messages
        public bool TryNextMessage(out string json)
        {
            json = Native.GB_HasMessage() > 0 ? Native.GB_NextMessage() : null;
            return !string.IsNullOrEmpty(json);
        }

        public void Send(object message) => Native.GB_Send(JsonUtility.ToJson(message));

        // Interned event string: crosses the bridge once per distinct value.
        public string Text(int id)
        {
            if (_strings.TryGetValue(id, out var s)) return s;
            s = Native.GB_String(id);
            _strings[id] = s;
            return s;
        }

        // ---- account requests
        public void Request(string method, string path, object body, Action<HttpMsg> done)
        {
            int id = _nextRequest++;
            _requests[id] = done;
            Native.GB_Request(id, method, path, body == null ? "" : JsonUtility.ToJson(body));
        }

        public void CompleteRequest(HttpMsg response)
        {
            if (!_requests.TryGetValue(response.id, out var done)) return;
            _requests.Remove(response.id);
            done(response);
        }

        public bool HasToken => Native.GB_HasToken() != 0;
        public void SetToken(string token) => Native.GB_SetToken(token ?? "");
        public void Connect() => Native.GB_Connect();
        public void Disconnect() => Native.GB_Disconnect();

        // ---- per frame
        public bool NextSnapshot()
        {
            return Native.GB_NextSnapshot(Header, Header.Length, Entities, Entities.Length, Gone, Gone.Length,
                Events, Events.Length, Me, Me.Length) != 0;
        }

        public void StepMotor(float dt) => Native.GB_MotorStep(dt, Control, Control.Length, Motor, Motor.Length);

        // ---- world
        public void LoadWorld(string map, double seed) => Native.GB_LoadWorld(map, seed);
        public float HeightAt(float x, float z) => Native.GB_HeightAt(x, z);
        public float GroundAt(float x, float z, float y) => Native.GB_GroundAt(x, z, y);

        // Distance to the first solid thing, or -1. `dir` must be normalised.
        public float Raycast(Vector3 from, Vector3 dir, float max, bool ignoreThin)
        {
            return Native.GB_Raycast(from.x, from.y, from.z, dir.x, dir.y, dir.z, max, ignoreThin ? 1 : 0);
        }
    }
}
