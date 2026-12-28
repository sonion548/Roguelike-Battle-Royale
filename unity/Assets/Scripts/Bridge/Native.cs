using System.Runtime.InteropServices;

namespace Game
{
    // Imports from Plugins/WebGL/bridge.jslib. Arrays of int, float and byte are blittable, so IL2CPP
    // passes the address of the managed array itself: no copies and no garbage.
    // Outside a browser build there is no page to talk to, so the Editor gets inert stand-ins that let
    // the menus open.
    internal static class Native
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        const string Lib = "__Internal";
        [DllImport(Lib)] internal static extern void GB_PageReady();
        [DllImport(Lib)] internal static extern void GB_PageStatus(string text);
        [DllImport(Lib)] internal static extern int GB_Touch();
        [DllImport(Lib)] internal static extern void GB_EndTyping();
        [DllImport(Lib)] internal static extern void GB_SetUpPad();
        [DllImport(Lib)] internal static extern void GB_Copy(string text);
        [DllImport(Lib)] internal static extern void GB_Reload();
        [DllImport(Lib)] internal static extern string GB_Catalog();
        [DllImport(Lib)] internal static extern int GB_HasMessage();
        [DllImport(Lib)] internal static extern string GB_NextMessage();
        [DllImport(Lib)] internal static extern int GB_Send(string json);
        [DllImport(Lib)] internal static extern string GB_String(int id);
        [DllImport(Lib)] internal static extern void GB_Request(int id, string method, string path, string body);
        [DllImport(Lib)] internal static extern int GB_HasToken();
        [DllImport(Lib)] internal static extern void GB_SetToken(string token);
        [DllImport(Lib)] internal static extern void GB_Connect();
        [DllImport(Lib)] internal static extern void GB_Disconnect();
        [DllImport(Lib)] internal static extern void GB_LoadWorld(string map, double seed);
        [DllImport(Lib)] internal static extern void GB_WorldInfo(float[] info, int count);
        [DllImport(Lib)] internal static extern string GB_WorldMeta();
        [DllImport(Lib)] internal static extern void GB_CopyHeights(float[] heights, int count);
        [DllImport(Lib)] internal static extern void GB_CopyBiomes(byte[] biomes, int count);
        [DllImport(Lib)] internal static extern void GB_CopyProps(float[] props, int count);
        [DllImport(Lib)] internal static extern void GB_CopyChests(float[] chests, int count);
        [DllImport(Lib)] internal static extern void GB_CopyCamps(float[] camps, int count);
        [DllImport(Lib)] internal static extern float GB_HeightAt(float x, float z);
        [DllImport(Lib)] internal static extern float GB_GroundAt(float x, float z, float y);
        [DllImport(Lib)] internal static extern float GB_Raycast(float ox, float oy, float oz, float dx, float dy, float dz, float max, int ignoreThin);
        [DllImport(Lib)] internal static extern int GB_NextSnapshot(int[] header, int headerLen, float[] ents, int entsLen, int[] gone, int goneLen, float[] events, int eventsLen, float[] me, int meLen);
        [DllImport(Lib)] internal static extern void GB_MotorStep(float dt, float[] control, int controlLen, float[] motor, int motorLen);
#else
        internal static void GB_PageReady() { }
        internal static void GB_PageStatus(string text) { }
        internal static int GB_Touch() => 0;
        internal static void GB_EndTyping() { }
        internal static void GB_SetUpPad() { }
        internal static void GB_Copy(string text) { }
        internal static void GB_Reload() { }
        internal static string GB_Catalog() => "{}";
        internal static int GB_HasMessage() => 0;
        internal static string GB_NextMessage() => "";
        internal static int GB_Send(string json) => 0;
        internal static string GB_String(int id) => "";
        internal static void GB_Request(int id, string method, string path, string body) { }
        internal static int GB_HasToken() => 0;
        internal static void GB_SetToken(string token) { }
        internal static void GB_Connect() { }
        internal static void GB_Disconnect() { }
        internal static void GB_LoadWorld(string map, double seed) { }
        internal static void GB_WorldInfo(float[] info, int count) { }
        internal static string GB_WorldMeta() => "{}";
        internal static void GB_CopyHeights(float[] heights, int count) { }
        internal static void GB_CopyBiomes(byte[] biomes, int count) { }
        internal static void GB_CopyProps(float[] props, int count) { }
        internal static void GB_CopyChests(float[] chests, int count) { }
        internal static void GB_CopyCamps(float[] camps, int count) { }
        internal static float GB_HeightAt(float x, float z) => 0f;
        internal static float GB_GroundAt(float x, float z, float y) => 0f;
        internal static float GB_Raycast(float ox, float oy, float oz, float dx, float dy, float dz, float max, int ignoreThin) => -1f;
        internal static int GB_NextSnapshot(int[] header, int headerLen, float[] ents, int entsLen, int[] gone, int goneLen, float[] events, int eventsLen, float[] me, int meLen) => 0;
        internal static void GB_MotorStep(float dt, float[] control, int controlLen, float[] motor, int motorLen) { }
#endif
    }
}
