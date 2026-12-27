namespace Game
{
    // Positions inside the flat arrays filled by public/shell (layouts.js) and shared/protocol.js.
    // node unity/checks/bridge-check.mjs fails when this file and the JavaScript side disagree.

    public static class SnapHeader
    {
        public const int Tick = 0, Ack = 1, Ents = 2, Gone = 3, Events = 4, HasMe = 5, Skipped = 6, Size = 8;
    }

    public static class SnapField
    {
        public const int Id = 0, Kind = 1, Def = 2, X = 3, Y = 4, Z = 5, Yaw = 6, Pitch = 7, Hp = 8, MaxHp = 9,
            Barrier = 10, Team = 11, Flags = 12, Anim = 13, AnimSeq = 14, Size = 15, Stride = 16;
    }

    public static class MeField
    {
        public const int Hp = 0, MaxHp = 1, Barrier = 2, Gold = 3, Level = 4, Xp = 5, XpNext = 6, Alive = 7,
            Kills = 8, Cd = 9, CdMax = 13, Charges = 17, Speed = 21, JumpMul = 22, ExtraJumps = 23, CanMove = 24,
            View = 25, Revive = 26, Left = 27, Teams = 28, Open = 29, Size = 32;
    }

    public static class EventField
    {
        public const int Kind = 0, A = 1, B = 2, X = 3, Y = 4, Z = 5, X2 = 6, Y2 = 7, Z2 = 8, V = 9, S = 10, Stride = 12;
    }

    public enum EventKind
    {
        Unknown, Hit, Kill, Down, Revive, Heal, Fx, Chest, Gold, Xp, Level, Item, Feed, Announce, Need
    }

    public static class WorldInfo
    {
        public const int N = 0, SizeM = 1, Cell = 2, Half = 3, StormR = 4, Props = 5, Chests = 6, Camps = 7, Water = 8, Size = 12;
    }

    public static class PropRow
    {
        public const int Type = 0, X = 1, Y = 2, Z = 3, Rot = 4, Scale = 5, Stride = 6;
    }

    public static class ChestRow
    {
        public const int Id = 0, X = 1, Y = 2, Z = 3, Rot = 4, Type = 5, Stride = 6;
    }

    public static class CampRow
    {
        public const int Id = 0, X = 1, Z = 2, R = 3, Tier = 4, Stride = 5;
    }

    public static class ControlField
    {
        public const int Mx = 0, Mz = 1, Jump = 2, JumpEdge = 3, Yaw = 4, Pitch = 5, Btn = 6, Ax = 7, Ay = 8, Az = 9,
            Active = 10, Size = 12;
    }

    public static class MotorField
    {
        public const int X = 0, Y = 1, Z = 2, Vx = 3, Vy = 4, Vz = 5, Grounded = 6, Swim = 7, Dash = 8, Ready = 9,
            Rooted = 10, Warp = 11, Size = 12;
    }

    public static class Btn
    {
        public const int Primary = 1, Secondary = 2, Utility = 4, Special = 8, Interact = 16, Reload = 32;
    }

    // Same as BIOME in shared/worldgen.js.
    public static class Biome
    {
        public const int Beach = 0, Plains = 1, Forest = 2, Desert = 3, Highland = 4, Snow = 5;
    }

    public static class Kind
    {
        public const int Player = 0, Monster = 1, Projectile = 2, Zone = 3, Deploy = 4, Pickup = 5, Beast = 6;
    }

    public static class Flag
    {
        public const int Burn = 1, Chill = 2, Stun = 4, Root = 8, Poison = 16, Bleed = 32, Stealth = 64, Invuln = 128,
            Vuln = 256, Weak = 512, Haste = 1024, Power = 2048, Downed = 4096, Air = 8192, Swim = 16384, Dropping = 32768,
            Swift = 65536, Guard = 131072;
    }

    public static class Anim
    {
        public const int Idle = 0, Run = 1, Jump = 2, Fall = 3, Attack1 = 4, Attack2 = 5, Cast = 6, Dash = 7, Hit = 8,
            Downed = 9, Death = 10, Victory = 11, Slam = 12;

        // Whole-body states that neither walk nor attack.
        public static bool Still(int id) => id >= Downed && id <= Victory;

        // Also the clip names inside every character and monster model.
        public static readonly string[] AnimNames =
        {
            "Idle", "Run", "Jump", "Fall", "Attack1", "Attack2", "Cast", "Dash", "Hit", "Downed", "Death", "Victory", "Slam",
        };
    }
}
