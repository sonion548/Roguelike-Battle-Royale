// Flat number layouts used to hand data to C# through the wasm heap.
// The C# side mirrors these in unity/Assets/Scripts/Bridge/Layouts.cs; unity/checks/bridge-check.mjs
// fails when the two files disagree.

// Snapshot header (Int32).
export const HEADER = { TICK: 0, ACK: 1, ENTS: 2, GONE: 3, EVENTS: 4, HAS_ME: 5, SKIPPED: 6, SIZE: 8 };

// Private player state (Float32), flattened from `snap.me`.
export const ME = {
  HP: 0, MAX_HP: 1, BARRIER: 2, GOLD: 3, LEVEL: 4, XP: 5, XP_NEXT: 6, ALIVE: 7, KILLS: 8,
  CD: 9, CD_MAX: 13, CHARGES: 17, SPEED: 21, JUMP_MUL: 22, EXTRA_JUMPS: 23, CAN_MOVE: 24,
  VIEW: 25, REVIVE: 26, LEFT: 27, TEAMS: 28, OPEN: 29, SIZE: 32,
};

// Events (Float32), EVENT_STRIDE numbers each. KIND indexes EVENT_KINDS, S is an interned string id.
export const EVENT = { KIND: 0, A: 1, B: 2, X: 3, Y: 4, Z: 5, X2: 6, Y2: 7, Z2: 8, V: 9, S: 10, STRIDE: 12 };
export const EVENT_KINDS = [
  'unknown', 'hit', 'kill', 'down', 'revive', 'heal', 'fx', 'chest', 'gold', 'xp', 'level', 'item', 'feed', 'announce', 'need',
];

// World data (Float32).
export const WORLD_INFO = { N: 0, SIZE_M: 1, CELL: 2, HALF: 3, STORM_R: 4, PROPS: 5, CHESTS: 6, CAMPS: 7, WATER: 8, SIZE: 12 };
export const PROP = { TYPE: 0, X: 1, Y: 2, Z: 3, ROT: 4, SCALE: 5, STRIDE: 6 };
export const CHEST = { ID: 0, X: 1, Y: 2, Z: 3, ROT: 4, TYPE: 5, STRIDE: 6 };
export const CAMP = { ID: 0, X: 1, Z: 2, R: 3, TIER: 4, STRIDE: 5 };

// Local player controls written by C# every frame (Float32) and the motor state it reads back.
export const CONTROL = {
  MX: 0, MZ: 1, JUMP: 2, JUMP_EDGE: 3, YAW: 4, PITCH: 5, BTN: 6, AX: 7, AY: 8, AZ: 9, ACTIVE: 10, SIZE: 12,
};
export const MOTOR = {
  X: 0, Y: 1, Z: 2, VX: 3, VY: 4, VZ: 5, GROUNDED: 6, SWIM: 7, DASH: 8, READY: 9, ROOTED: 10, WARP: 11, SIZE: 12,
};
