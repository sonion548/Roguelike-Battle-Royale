// Wire protocol between the browser client and the server (WebSocket, JSON text frames).
//
// The client is a Unity WebGL build, and Unity's JsonUtility can only read objects with fixed, typed
// fields. So every server message is an object with a string `t`, and contains only numbers, strings,
// booleans, nested objects with fixed fields, or arrays holding ONE type. No mixed-type arrays, no
// dictionaries with dynamic keys, no null (use -1, '' or []).

export const PROTOCOL_VERSION = 1;

// ---- client -> server ----
// {t:'hello', v, token}                               first message on a socket
// {t:'queue', mode, charId, loadout:[4 ability ids], party:''|code}
// {t:'unqueue'}
// {t:'party', op:'create'|'join'|'leave', code}
// {t:'input', seq, x,y,z, vx,vy,vz, yaw,pitch, btn, ax,ay,az}   20/s; btn = BTN bitmask, a* = aim point
// {t:'moveAck', id}                                   client applied forced move `id` (see 'move')
// {t:'pick', offerId, index}                          choose a card from an offer
// {t:'ping', c}
// {t:'spectate', dir}                                 -1 | 1, once dead
// {t:'leave'}

// ---- server -> client ----
// {t:'welcome', v, userId, name}
// {t:'error', code, msg}
// {t:'queued', mode, humans, need, eta}
// {t:'party', code, members:[{name, charId}]}
// {t:'match', matchId, mode, map, seed, you, team, tick, roster:[{id,name,charId,team,human}]}
// {t:'snap', tick, ack, ents:[flat numbers, SNAP_STRIDE per entity], gone:[ids], me:{...ME fields}, ev:[EVENT]}
// {t:'storm', x,z,r, nx,nz,nr, phase, state:'wait'|'shrink', left}
// {t:'chests', open:[chest ids already opened]}
// {t:'move', id, kind:'dash'|'impulse'|'teleport'|'root', x,y,z, dur, fly}
// {t:'offer', offerId, kind:'upgrade'|'powerup'|'item', cards:[CARD x3], left}
// {t:'round', n, scoreYou, scoreFoe, phase:'pick'|'countdown'|'fight'|'end', left}
// {t:'result', place, total, won, kills, damage, level, seconds, xp, unlocked:[names], masteryWins}
// {t:'pong', c, s}

// One entity in snap.ents. `def` indexes CHAR_IDS / MONSTER_IDS / PROJECTILE_IDS / ZONE_IDS / DEPLOY_IDS
// (exported by shared/data/index.js) depending on `kind` (KIND in constants.js).
export const SNAP = {
  ID: 0, KIND: 1, DEF: 2, X: 3, Y: 4, Z: 5, YAW: 6, PITCH: 7, HP: 8, MAXHP: 9, BARRIER: 10,
  TEAM: 11, FLAGS: 12, ANIM: 13, ANIMSEQ: 14, SIZE: 15,
};
export const SNAP_STRIDE = 16;

// Status flags (SNAP.FLAGS).
export const FLAG = {
  BURN: 1, CHILL: 2, STUN: 4, ROOT: 8, POISON: 16, BLEED: 32, STEALTH: 64, INVULN: 128,
  VULN: 256, WEAK: 512, HASTE: 1024, POWER: 2048, DOWNED: 4096, AIR: 8192, SWIM: 16384, DROPPING: 32768,
};

// Animation ids (SNAP.ANIM). ANIMSEQ increases every time the animation should restart.
// The names are also the clip names inside the character / monster models.
export const ANIM = ['Idle', 'Run', 'Jump', 'Fall', 'Attack1', 'Attack2', 'Cast', 'Dash', 'Hit', 'Downed', 'Death', 'Victory'];

// `me` in a snapshot: private state of the local player.
// {hp,maxHp,barrier,gold,level,xp,xpNext,alive,kills,
//  cd:[4 seconds left], cdMax:[4], charges:[4], speed,jumpMul,extraJumps,canMove(bool),
//  items:[item ids], itemCount:[n per item], upgrades:['abilityId:tier:option', ...]}

// Events are uniform so the client can read them with one struct:
// {k, a, b, x,y,z, x2,y2,z2, v, s}
// k: 'hit' (a hits b for v, s='crit'|'dot'|''), 'kill', 'down', 'revive', 'heal', 'fx' (s = effect id,
//    line/area from x,y,z to x2,y2,z2, v = radius), 'chest' (a opened chest b, s = item id),
//    'gold', 'xp', 'level', 'item', 'feed' (kill feed text in s), 'announce'
export function makeEvent(k, a = 0, b = 0, x = 0, y = 0, z = 0, x2 = 0, y2 = 0, z2 = 0, v = 0, s = '') {
  return { k, a, b, x, y, z, x2, y2, z2, v, s };
}

// CARD in an offer: {id, name, desc, tier (1-4), rarity ('' or item rarity), slot (-1 if none), icon}
