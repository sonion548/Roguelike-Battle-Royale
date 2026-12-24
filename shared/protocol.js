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
// {t:'party', op:'create'|'join'|'leave'|'kick', code, member}   member = id from the party message, for kick
//                                                     (leader only). Two in a party may queue for 'duel': they fight
//                                                     each other.
// {t:'input', seq, x,y,z, vx,vy,vz, yaw,pitch, btn, ax,ay,az}   20/s; btn = BTN bitmask, a* = aim point
// {t:'moveAck', id}                                   client applied forced move `id` (see 'move')
// {t:'pick', offerId, index}                          choose a card from an offer
// {t:'ping', c}
// {t:'spectate', dir}                                 -1 | 1, once dead
// {t:'leave'}

// ---- server -> client ----
// {t:'welcome', v, userId, name}
// {t:'error', code, msg}                              codes: see ERRORS below
// {t:'queued', mode, humans, need, eta, reason, ahead}
//    mode '' = not in the queue (any more). Sent once after every `welcome` that does not continue a match, so
//    a client that reconnects knows where it stands; a place survives about 8 s without a connection.
//    reason '' = counting down; 'party' = waiting for party members (humans of need are ready), eta -1;
//    'full' = every match place is taken, `ahead` groups are before you, eta -1 once the countdown is over.
// {t:'party', code, mode, you, members:[{id, name, charId, leader, online}]}
//    code '' = no party; mode = what the ready members queue for, '' = nobody is ready; you = your member id;
//    charId '' = not ready yet. The code changes after a kick.
// {t:'match', matchId, mode, map, seed, you, team, tick, roster:[{id,name,charId,team,human}]}
// {t:'roster', roster:[same rows as in match]}        late humans took over bots
// {t:'snap', tick, ack, ents:[flat numbers, SNAP_STRIDE per entity], gone:[ids], me:{...ME fields}, ev:[EVENT]}
// {t:'storm', x,z,r, nx,nz,nr, phase, state:'wait'|'shrink', left}
// 'snap' is a delta: an entity that is missing has not changed; it is removed only when its id appears in `gone`.
// {t:'chests', open:[chest ids already opened]}
// {t:'move', id, kind:'dash'|'impulse'|'teleport'|'root', x,y,z, dur, fly}
//    dash: x,y,z = velocity held for dur (fly: no gravity). impulse: x,y,z = velocity added once.
//    teleport: x,y,z = position. root: no movement for dur.
// {t:'offer', offerId, kind:'upgrade'|'powerup'|'item', cards:[CARD x3], left}
//    left = seconds until the server picks for you, -1 = no limit
// {t:'round', n, scoreYou, scoreFoe, phase:'pick'|'countdown'|'fight'|'end', left, last, foeItems:[item ids],
//    foeItemCount:[n per item], foeUpgrades:['abilityId:tier:option'], foeBoosts:[boost ids, repeated]}
//    last = how the previous round went for you: '' | 'won' | 'lost' | 'draw' (a draw is replayed at once, with the
//    same n). foe* = the opponent's cards as of the last time both had picked, so you can draft against them.
// {t:'target', id, name, charId, scope:'team'|'all', count, index, hp, maxHp, barrier, level, gold, kills, and the
//    kit fields of ME: cd, cdMax, charges, items, itemCount, upgrades}
//    5/s while you are dead and watch someone else. scope 'team': you can only switch between your `count` living
//    team mates, so with count 1 the switch key does nothing; say so. index = place in that list, from 0.
// {t:'result', matchId, place, total, won, kills, damage, level, seconds, xp, unlocked:[names], masteryWins}
//    Sent again after a reconnect if it may have been lost, also when the match is over: ignore a matchId
//    that was already shown.
// {t:'pong', c, s}

export const ERRORS = [
  'version', 'auth', 'replaced', 'rate_limited', 'bad_message', 'server_error', 'in_match', 'bad_loadout',
  'party_not_found', 'party_full', 'party_too_big', 'party_mode', 'party_kicked', 'not_leader',
  'match_aborted', 'match_closed', 'not_saved', 'restarting',
];

// match_closed: only spectators were left and other players needed the place; go back to the menu.

// WebSocket close codes. TRY_LATER = signing in failed on our side or was tried too often: retry with a delay. A client must NOT reconnect by itself after the ones in CLOSE_FINAL.
export const CLOSE = { REPLACED: 4001, AUTH: 4002, VERSION: 4003, TOO_SLOW: 4004, RESTARTING: 1001, ABUSE: 1008, TOO_LARGE: 1009, TRY_LATER: 1013 };
export const CLOSE_FINAL = [CLOSE.REPLACED, CLOSE.AUTH, CLOSE.VERSION];

// One entity in snap.ents. `def` indexes CHAR_IDS / MONSTER_IDS / PROJECTILE_IDS / ZONE_IDS / DEPLOY_IDS
// (exported by shared/data/index.js) depending on `kind` (KIND in constants.js);
// for KIND.PICKUP it indexes ITEM_IDS. Monsters have team -1 and SIZE = scale (0.6: the halves of a split Gloop).
// Zones: SIZE = radius, ANIM 0 = warning, 1 = active, HP / MAXHP = seconds left / total.
// Pickups: HP / MAXHP = seconds left / total, ANIM 1 = dropped less than 5 s ago (show a beam), TEAM = the only team
// that may take it for now (-1 = anyone), ANIMSEQ 0 = picked up by walking over it, 1 = needs E, 2 = needs E and is
// one of a choice: taking it removes the other.
export const SNAP = {
  ID: 0, KIND: 1, DEF: 2, X: 3, Y: 4, Z: 5, YAW: 6, PITCH: 7, HP: 8, MAXHP: 9, BARRIER: 10,
  TEAM: 11, FLAGS: 12, ANIM: 13, ANIMSEQ: 14, SIZE: 15,
};
export const SNAP_STRIDE = 16;

// Status flags (SNAP.FLAGS).
export const FLAG = {
  BURN: 1, CHILL: 2, STUN: 4, ROOT: 8, POISON: 16, BLEED: 32, STEALTH: 64, INVULN: 128,
  VULN: 256, WEAK: 512, HASTE: 1024, POWER: 2048, DOWNED: 4096, AIR: 8192, SWIM: 16384, DROPPING: 32768,
  SWIFT: 65536, // primary attacks are faster: tint their trail
  GUARD: 131072, // a monster that takes much less damage right now (walking home, or shot from too far away)
};

// Animation ids (SNAP.ANIM). ANIMSEQ increases every time the animation should restart.
// The names are also the clip names inside the character / monster models.
export const ANIM = ['Idle', 'Run', 'Jump', 'Fall', 'Attack1', 'Attack2', 'Cast', 'Dash', 'Hit', 'Downed', 'Death', 'Victory'];

// `me` in a snapshot: private state of the local player.
// {hp,maxHp,barrier,gold,level,xp,xpNext,alive,kills,
//  cd:[4 seconds left], cdMax:[4], charges:[4], speed,jumpMul,extraJumps,canMove(bool),
//  items:[item ids], itemCount:[n per item], upgrades:['abilityId:tier:option', ...],
//  view (id of the entity the camera follows: you, or whoever you spectate), revive (0-1 progress),
//  open (0-1 progress of the chest being opened),
//  left (players alive), teams (teams left)}
// `speed` is final: sprint, slows and buffs are already in it.

// Events are uniform so the client can read them with one struct:
// {k, a, b, x,y,z, x2,y2,z2, v, s}
// k: 'hit' (a hits b for v, s='crit'|'dot'|''), 'kill', 'down', 'revive', 'heal', 'fx' (s = effect id,
//    line/area from x,y,z to x2,y2,z2, v = radius), 'chest' (a opened chest b, v = chest type, s = item id),
//    'gold', 'xp', 'level', 'item', 'feed' (kill feed text in s), 'announce',
//    'need' (only to you: chest b costs v more gold than you have, s = 'gold')
// fx with a meaning of their own (a = who):
//    telegraph        a circle of radius v at x2,y2,z2 is about to be hit      telegraph_line   a lunge from x,y,z to
//    x2,y2,z2, half width v      telegraph_cone   from x,y,z towards x2,y2,z2, v = full angle in degrees
//    warn             a monster starts an attack that lands in v seconds: eye flash or growl at x,y,z
//    interrupt        a hit set back a revive or a chest, which stands still for v seconds
//    chest_open       somebody starts opening a chest, v = seconds it takes
//    frost_ring       reach of a Frost Lantern (v), once a second      freeze_shots   enemy shots within v stop for 1 s
//    blood            a trail from x,y,z to x2,y2,z2, to be shown for v seconds, also for hidden enemies
//    flare            Ember Vial on a burning target      clank   Iron Scale halved a hit
export function makeEvent(k, a = 0, b = 0, x = 0, y = 0, z = 0, x2 = 0, y2 = 0, z2 = 0, v = 0, s = '') {
  return { k, a, b, x, y, z, x2, y2, z2, v, s };
}

// CARD in an offer: {id, name, desc, tier (1-4), rarity ('' or item rarity), slot (-1 if none), icon}
