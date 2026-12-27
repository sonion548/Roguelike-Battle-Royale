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
// {t:'input', seq, x,y,z, vx,vy,vz, yaw,pitch, btn, ax,ay,az}   20/s; btn = BTN bitmask, a* = aim point. BTN.RELOAD
//                                                     (32) shuffles Blackjack's deck early and calls a Beastcaller's beasts back; it counts when pressed
// {t:'moveAck', id}                                   client applied forced move `id` (see 'move')
// {t:'pick', offerId, index, over}                    choose a card from an offer; over = index into its `over`, 0 if empty
// {t:'ping', c}
// {t:'light', i, stay}                                Beastcaller: beast i of `pack` is the next one a click commands; stay = the
//                                                     light does not move on by itself after a click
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
// {t:'chests', open:[chest ids already opened]}   an id that is gone from the list has been filled again
// {t:'move', id, kind:'dash'|'impulse'|'teleport'|'root', x,y,z, dur, fly, turn, yaw}
//    dash: x,y,z = velocity held for dur (fly: no gravity). impulse: x,y,z = velocity added once.
//    teleport: x,y,z = position; turn: look along yaw from now on (Nyx arrives behind somebody). root: no movement for dur.
// {t:'offer', offerId, kind:'upgrade'|'powerup'|'item', cards:[CARD x3], left}
//    left = seconds until the server picks for you, -1 = no limit
// {t:'round', n, scoreYou, scoreFoe, phase:'pick'|'countdown'|'fight'|'end', left, last, foeItems:[item ids],
//    foeItemCount:[n per item], foeUpgrades:['abilityId:tier:option'], foeBoosts:[boost ids, repeated]}
//    last = how the previous round went for you: '' | 'won' | 'lost' | 'draw' (a draw is replayed at once, with the
//    same n). foe* = the opponent's cards as of the last time both had picked, so you can draft against them.
//    Tournaments (MODES[..].cup) add {stage:'Semi-final', toWin, foeTeam, fights, bracket:[team ids]}: foeTeam -1 = you are out;
//    fights = still going on in this stage; bracket = the teams of the first stage in order, then those of the second and so
//    on up to the winner, -1 = not known yet. phase 'wait' = your fight is over, others still fight (you may get offers).
//    finalWins = rounds won by the two teams of the final, in bracket order; [] before it. `last` can be 'draw' there too.
//    Also sent whenever a fight ends elsewhere.
// {t:'target', id, name, charId, scope:'team'|'all', count, index, hp, maxHp, barrier, level, gold, kills, and the
//    kit fields of ME: cd, cdMax, charges, items, itemCount, upgrades}
//    5/s while you are dead and watch someone else. scope 'team': you can only switch between your `count` living
//    team mates, so with count 1 the switch key does nothing; say so. index = place in that list, from 0.
//    Also {cards, deckSize, shuffling (bool), nextCard}: the deck of a Blackjack, 0, false and '' for everybody else. nextCard is
//    the card that everybody can see on top of it, '' while he shuffles.
// {t:'deck', ids:[card ids], copies:[n per id], added}
//    only to a Blackjack: every card he owns, for the deck view. Sent at the start, after each upgrade and after a
//    reconnect. added = the card he got last ('' = none). Names, suits and texts: CHARACTERS.blackjack.cards.
// {t:'hand', next, gold, left, size, reload, reloadMax, remain:[n], hand, rank, run, bonus, count, crowns, hot, dice:[n],
//    coin:[n], pot, trick, reels:[n], rolling, stand, standCards, limit}
//    only to a Blackjack, whenever something in it changes and after a reconnect; `reload` alone is not sent again
//    while it runs, so count it down.
//    next     id of the next card, '' while shuffling. What comes after it is never sent, and cannot be worked out.
//    gold     the next card is golden (thrown twice)
//    left, size   cards left in this magazine, cards in the deck
//    reload, reloadMax   seconds of shuffling left (0 = none), and the whole time
//    remain   copies left per card, in the order of deck.ids: the odds for the cards to come
//    hand     cards per attack: 1, or more with Three-Card Draw
//    rank     the poker hand dealt last: '' | 'pair' | 'flush' | 'straight' | 'three' | 'straightflush'
//    run      Raise: steps in a row, 0-3        count   Twenty-One: the count, 0-20
//    bonus    what the size of his deck adds to every card: 0.03 = 3%
//    crowns   Royal Flush: Crowns that hit in this magazine; the finale comes with the 3rd, from 20 cards on with the 2nd
//                   hot   Hot Hand: bonus, 0.1 = 10%
//    dice     faces of the last throw (one number each)
//    coin     the coins in his hand, each 1 heads, 2 tails, 3 on its edge; shown before he shoots
//    pot      Double Up: heads in the pot, 0-3        trick   last trick: smoke barrier speed ready doves mirror
//    reels    0 bomb, 1 heart, 2 bolt, 3 crown, 4 star, -1 still spinning; [] before the first spin
//    rolling  Rolling Jackpot: bonus of the next spin
//    stand, standCards, limit   Hit or Stand: total and cards of the running hand (0 = none), and 21 (High Roller: more)
// {t:'charge', ids:[item ids], left:[s], full:[s], n:[n], of:[n]}
//    what the player's own items are waiting for, whenever a pause starts or ends or a count moves on, and after a reconnect.
//    of 0 = it recharges: ready in left of full seconds (count down yourself). of > 0 = it counts: n of `of` hits, metres or uses.
//    An item that is not in the list has nothing to show. Pauses under 3 s are left out.
// {t:'pack', beasts:[beast ids], units:[entity ids], hp:[n], maxHp:[n], orders:[n], back:[n], rage:[n], light, stay (bool)}
//    only to a Beastcaller, whenever something in it changes and after a reconnect: every beast he owns, in the order of the row.
//    units    0 = not on the field: fallen (back = seconds until it returns) or waiting (back 0): guards and mounts from upgrades and all wild
//             beasts only come when their ability is used
//    orders   0 = at his heel, 1 = sent to a place, 2 = sent at an enemy, 3 = shelters or heals somebody, 4 = runs in
//             the stampede, 5 = carries somebody or digs
//    rage     only with the mastery, otherwise []: 0 to 20 (= full, waits until no other beast has its true form), 21 and more = in its true form, 20 + the seconds left
//             (then SNAP.SIZE of the beast is above 1: it is drawn that much larger)
//    light    place in the row of the beast the next click commands, -1 = none can be sent
// {t:'fallen', by, charId, hp, maxHp, what:[names], dmg:[numbers]}: a player put you out; what = what hurt you most in this
//    fight, up to 3 of that player's abilities ('items and devices' for the rest); hp = what they had left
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
// Playing cards (projectiles card_*): BARRIER = tier of the card, 0-4, 5 = golden. ANIM = which card: its position in CARD_IDS + 1,
//    0 = a plain card of that suit.
// Beasts (KIND.BEAST): DEF indexes BEAST_IDS, TEAM = their caller's team, SIZE = scale. ANIM and FLAGS as for monsters.
// Players: SIZE = the card that lies face up on Blackjack's deck, position in CARD_IDS + 1, + GOLD_CARD if it is golden; 0 = none
//    (empty, shuffling, down) and for everybody else. Everyone who sees him sees it; what comes after it is never sent.
export const SNAP = {
  ID: 0, KIND: 1, DEF: 2, X: 3, Y: 4, Z: 5, YAW: 6, PITCH: 7, HP: 8, MAXHP: 9, BARRIER: 10,
  TEAM: 11, FLAGS: 12, ANIM: 13, ANIMSEQ: 14, SIZE: 15,
};
export const SNAP_STRIDE = 16;
export const GOLD_CARD = 100;

// Status flags (SNAP.FLAGS).
export const FLAG = {
  BURN: 1, CHILL: 2, STUN: 4, ROOT: 8, POISON: 16, BLEED: 32, STEALTH: 64, INVULN: 128,
  VULN: 256, WEAK: 512, HASTE: 1024, POWER: 2048, DOWNED: 4096, AIR: 8192, SWIM: 16384, DROPPING: 32768,
  SWIFT: 65536, // primary attacks are faster: tint their trail
  GUARD: 131072, // a monster that takes much less damage right now (walking home, or shot from too far away)
};

// Animation ids (SNAP.ANIM). ANIMSEQ increases every time the animation should restart.
// The names are also the clip names inside the character / monster models.
export const ANIM = ['Idle', 'Run', 'Jump', 'Fall', 'Attack1', 'Attack2', 'Cast', 'Dash', 'Hit', 'Downed', 'Death', 'Victory',
  'Slam']; // Slam: only Warden's model has it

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
// fx of Blackjack (a = him):
//    shuffle          v = seconds until the new magazine          hand   v = 1 pair, 2 flush, 3 straight, 4 three, 5 both
//    joker            v = 1-6: giant card, swarm, lightning, feast, ice, gold          finale, twentyone   a blast of radius v
//    dice             the dice burst at x,y,z: v = total, x2,y2,z2 = the faces (0 = no third die)          dice_small   rain
//    coin             v = 1 heads, 2 tails, 3 edge          trick   v = 1-6, in the order of hand.trick
//    reel             a reel stops: x2 = which, from 0, y2 = how many, z2 = id of the machine left behind or 0, v = symbol
//    jackpot          a big win, with radius v: reels, dice, coin pot, or an exact 21          count   he draws a number card: x2 = its value, y2 = cards, z2 = limit,
//                     v = total (enemies see it too)          stand, bust   the blast that ends the hand, at x,y,z:
//                     x2 = total, y2 = cards, z2 = limit, v = radius
export function makeEvent(k, a = 0, b = 0, x = 0, y = 0, z = 0, x2 = 0, y2 = 0, z2 = 0, v = 0, s = '') {
  return { k, a, b, x, y, z, x2, y2, z2, v, s };
}

// CARD in an offer: {id, name, desc, tier (1-4), rarity ('' or item rarity), slot (-1 if none), icon,
//    add:[playing card ids], addN:[copies of each],   add = what the upgrade puts into Blackjack's deck, [] for the rest
//    over:['abilityId:tier:option', ...]}  the upgrades of which one has to go for it, at most 3, lowest tier
//    first; [] = there is room
