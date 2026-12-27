// Ability engine: characters are pure data, this file gives the data its meaning.
//
// ============================================================================================
// HOW TO AUTHOR A CHARACTER  (shared/data/characters/<id>.js)
// ============================================================================================
// export default {
//   id, name, title, desc, hp, speed, damage,        base stats at level 1 (hp 140-215, speed 6.8-7.7, damage 11-14)
//   abilities: [[default, alternate...], x4],        slot 0 primary, 1 secondary, 2 utility, 3 special
//   mastery: { id, name, desc, stats:{}, on:{} },    passive earned with 10 battle royale wins, see MASTERY below
//   todo: [...]                                      optional marker: parts not authored yet
// }
// Ability: { id, name, desc, slot, cd (s), charges, kind, params:{}, upgrades:{1:[3],2:[3],3:[3],4:[3]}, unlock? }
//   unlock: achievement id (`<char>_ach<slot>` in achievements.js) for alternates; leave out on defaults.
// Upgrade: { id ('a','b','c' or a word, unique inside the tier), name, desc, mods:{} }
// Damage numbers are coefficients: 1.0 = 100% of the attacker's base damage. Distances are metres, times seconds,
// angles degrees. Rough budget: a primary does 1.6-2.2 damage per second, secondary 1.5-3, special 3-6.
// Run `node test/sim-data.test.mjs` after editing: it validates every key below and fires every upgrade.
//
// ---- MODS ----------------------------------------------------------------------------------
// mods: {
//   set: { path: value },   applied first
//   add: { path: number },  then all adds (a missing path counts as 0)
//   mul: { path: number },  then all muls
//   push: { path: [EFFECT...] },                              append to any effect list, e.g. 'attack.onHit'
//   onCast|onHit|onCrit|onKill|onEnd|onTick|onAlly|onCatch: [EFFECT...]     shorthand for push
//   other: { slot, cdMul?, dmgMul?, onHit?: [EFFECT...] }     also change another slot; takes any effect list (or a list of these)
//   beast: '<beast id>'                                       Beastcaller: the animal this upgrade recruits (its slot decides what for)
//   cards: { cardId: copies }                                 Blackjack: playing cards this upgrade adds to his deck
//   with: { otherUpgradeId: { set, add, mul, onHit... } }     extra changes when that upgrade of this ability is owned too
// }
// Use `with` wherever two upgrades would fight over one parameter, or one of them changes `kind`; an empty object
// says "looked at, the higher tier wins". test/sim-kits-combos.mjs checks all pairs and all 81 full sets for that.
// Paths: 'cd', 'charges' and 'kind' are the ability's own fields, everything else lives in params; dots go
// deeper ('attack.dmg', 'aura.r', 'bonus.burn'). Changing 'kind' is allowed: shared parameters stay, those the new
// kind does not know are dropped, and its defaults fill in the rest.
//
// ---- COMMON PARAMS (every kind) --------------------------------------------------------------
// dmg 0            damage coefficient of each hit
// anim             'Attack1' | 'Attack2' | 'Cast' | 'Dash' (a good default exists per kind)
// fx               FX_IDS id played on cast (default per kind; 'none' = nothing)
// lock 0.25        seconds before another ability can be used (utilities ignore other abilities' locks)
// windup 0         delay between pressing and the effect
// moveMul 1        movement multiplier during lock + windup (beams: while channelling)
// knock 0          push enemies hit away at this speed (m/s, 6 light, 14 heavy); negative = pull them in
// knockUp 0        upward speed added to the push. One press pushes an enemy once and pulls it once: `knock` and `pull`, of
//                  the ability or of its effects, do not add up; only a stronger one still counts for the rest
// critAdd 0        extra crit chance;  critMul 0  extra crit damage (crits do 2.0x)
// lifesteal 0      fraction of damage dealt returned as health
// execute 0        +fraction damage to targets below 35% health
// bonusFull 0      +fraction to targets above 90% health
// bonusSelfLow 0   +fraction scaled by YOUR missing health (full value at 0 hp)
// bonusFar 0       +fraction reached at 40 m;  bonusClose 0  +fraction within closeR 5 m;  tip 0  in the last third of the range
// bonusLow 0       +fraction scaled by the TARGET's missing health;  bonusFresh 0  target not hurt by anyone for 3 s
// bonusAir 0       +fraction against a target in the air;  bonusCore 0  within 2.5 m of where the hit comes from (the middle of a blast)
// bonusBack 0      +fraction if it is struck from behind (the rear third of the circle; `flip` true = always, see echoWith)
// bonusLone 0      +fraction if no other enemy is within 9 m of it;  bonusCross 0  if another ability of yours lit it
// bonus {}         +fraction per status on the target: { burn: 0.3, chill: 0.2 }
// ramp 0           +fraction for each earlier hit on the same target (max rampMax 5, lost after rampDur 3 s without a hit)
// refund 0         chance that a cast does not use a charge
// invuln 0         seconds of invulnerability from the cast
// overheal 0       lifesteal at full health becomes barrier, up to this share of maximum health
// echo 0           cast again automatically this many times (echoDelay 0.25, echoMul 0.6 damage; echoWith {...} changes it;
//                  echoCounts false: true = `every` and `perCast` treat each repeat as a press of its own)
// finisher null    { every 3, ... }: every nth cast is different (forgotten after 3 s of rest); a glint announces it
// patient null     { after 1, ... }: a cast after this many seconds without one is different; `late` { after 3, ... } inside it is
//                  one more stage. A glint shows that it is ready, and the list onReady runs then
// follow null      { window 2, air false, times 1, ... }: a free second use within `window` s; needs a new press, shown as a charge
//                  (a press that comes while the first one still locks you is kept for half a second). times: this often.
//                  It may be of another kind (set.kind) and may have a follow of its own (set.follow)
//                  echoWith, finisher, patient and follow hold { set, add, mul, min } of parameters and extra effect lists. Counters
//                  (`every`) are shared with the normal cast. min = lower the parameter to this if it is higher.
// proc 1           multiplier for item on-hit chances (use < 1 on rapid hits)
// EFFECT lists     onCast (at the caster), onHit (each enemy damaged), onCrit, onKill (kills or downs, also by
//                  this ability's burns, zones and deployables), onEnd (projectile stops, dash or leap ends, blink arrives,
//                  zone / buff / deployable expires, beam ends), onArrive (somebody dragged or carried has arrived),
//                  onMiss (a pull caught nobody), onCross (crossing projectiles meet), onPulse (buff: twice a second, on you),
//                  onHurt (buff: an enemy hit you; it is the target), onReady (see patient), onSwap (you and your shadow
//                  changed places). A shot that passes through enemies does its splash,
//                  split and onEnd once, at the first enemy struck.
//
// ---- KINDS -----------------------------------------------------------------------------------
// projectile  projectile (PROJECTILE_IDS), speed 45, range 60, r 0.3 (hit radius), count 1, spread 8 (fan, total
//             degrees), scatter 0 (random degrees), burst 1, burstGap 0.08, gravity 0 (28 = normal arc), pierce 0,
//             ricochet 0 (jumps to other enemies; ricochetR 12), bounce 0 (bounces off ground and walls),
//             fuse 0 (goes off so many s after the first bounce, which leaves it grip 1 of its forward speed), implode 0 (drags everyone
//             within `splash` to its middle, goes off so many s later),
//             homing 0 (turn rate rad/s, 2 soft, 8 hard), splash 0 (explosion radius at impact, splashDmg = coefficient,
//             0 = same as dmg), split 0 (shards released at impact, splitDmg 0.35), returns false (flies back and hits
//             again at returnMul 1 of the damage; onEnd runs where it turns, onCatch when it reaches you), trail null (ZONE object left every 3 m)
//             endAim false (true: ends or turns at the aim point; a number: that many metres past it; 'pass': does its onEnd
//             there and flies on), recall false (returns: on its way back it goes after everybody it struck on the way out),
//             pierceRamp 0 (+damage per enemy passed), widen 0 (+fraction of r by the end), hug false (runs along the ground),
//             seek 'aim' (homing: turns hard to the enemy nearest to your line of aim) or
//             seek '<status>' (homing: takes the enemy nearest to your line of aim, turns hard if it has the status, gently if
//             not, and flies straight on if it is going to hit anyway), rehit 0 (homing: turns round this often to strike the same enemy
//             again, x rehitMul), rally 0 (returns: when caught, flies straight out again at your aim, this many times,
//             x rallyMul 0.5; each flight is a press of its own, onCatch comes after the last), orbit 0 (s it circles you after the catch, orbitDmg 0.6 every 0.6 s),
//             fuel 0 (+m of splash per burning enemy in it, up to 3), cross 0 (count 2+: paths meet at this distance, -1 = aim
//             point), wings 0 (extra shots per side that close in on the aim point: wingSpread 70, wingMul 0.3)
// hitscan     range 60, count 1, spread 8 (fan), scatter 0, pierce 0, r 0.25, burst 1, burstGap 0.08, pierceRamp 0,
//             focus 0 (rays start this many metres apart and meet at the aim point)
// melee       range 3.2, arc 120, hits 1, hitGap 0.14, lunge 0 (forward impulse m/s), pounce 0 (leaps at an enemy this far beyond
//             reach first, once every 3 s), flurry 0 (up to this many more hits, one more with every cast that strikes home,
//             lost after 2 s without a hit)
// cone        range 9, arc 45, hits 1, hitGap 0.12  (like melee but aimed in 3D: breath, spray, shotgun)
// pull        range 14, arc 30, stop 2: drags everyone in the cone until they stand `stop` metres from you, whatever they were
//             doing; gather 0 (> 0: all to one spot this far ahead); dmg on the way, then onArrive
// zone        zone (ZONE_IDS), range 30 (0 = own feet), r 4, delay 0.5 (telegraph), dmg (hit when it lands), dur 0,
//             tick 0.5, dps 0 (coefficient per second), heal 0 (coefficient per second to allies), pull 0 (m/s to centre),
//             withYou false (moves with you), strikes 1, strikeGap 0.25, scatter 0 (random offset in metres),
//             onTick (each enemy each tick), onAlly (each ally each tick). onHit runs on the landing hit.
//             ring 0 (strikes stand on a circle), stack 1 (how many overlapping patches of one cast hurt an enemy per tick),
//             core 0 (+fraction of dps in the inner 40% of the radius), drift 0 (m/s towards your aim), grow 0 (metres over its life), blocks false (stops enemy projectiles from
//             outside), rimDmg 0, rim 0 (whoever steps on the outer third slides back to the middle and takes rimDmg, once in this many
//             seconds; dashes and leaps get out), endOnLand false (onEnd runs when it lands, not when it is over: for a
//             projectile whose explosion became a zone)
// beam        hold to channel: dur 2, tick 0.15, range 22, r 0.4, dmg per tick, pierce 9, rampUp 0 (extra fraction
//             reached at the end), moveMul 0.6, count, focus, pierceRamp as above. Letting go early refunds 80% of the unused
//             cooldown (not for a `follow` use). For `perCast` each second of holding counts as a cast of its own. In slot 0
//             attack speed makes it tick faster, and onCast runs on every tick
// chain       range 26, jumps 3, jumpR 9, falloff 0.85, jumpBurn 1 (x jumpR to burning enemies): instant arc to the enemy nearest your aim, then on
// nova        r 6, delay 0, pulses 1, pulseGap 0.5: burst around you
// dash        dist 8, dur 0.2, dir 'move' | 'aim', up 0, hitR 1.3 (contact radius for dmg), stopOnHit false,
//             r 0 + landDmg 0 (burst where it ends), trail null (ZONE object left every 2.5 m), carry 0 (takes this many
//             enemies along, then onArrive), steer 0 (rad/s towards the aim), rehit 0 (s until it can hit the same enemy again)
//             onAlly: each ally passed within 3 m
// leap        dist 13, dur 0.65, toAim true (land on the aim point if closer), r 4, landDmg 1 (burst on landing), hitR 0
//             grab 0 (carries the nearest enemy within this many metres along)
// blink       range 9, toAim false, r 0 + dmg (burst on arrival). onCast happens at the old place, onEnd at the new one
//             dir 'aim' | 'move', unroot false (can start while rooted), phase false (through walls), back false (for `follow`: to where the first step began),
//             behind 0 (an enemy within this of the aim point: you arrive right behind it), to '<mark>' (behind the enemy with
//             your mark, else where this ability last landed), cut 0 (coefficient for everybody between here and there),
//             take 0 (an enemy within this many metres comes along instead: condition `carried`). onArrive runs on the enemy
//             you end behind or bring
// buff        dur 5, pulse 0.5, r 0. Put the buffs in onCast. While active, each pulse gives enemies within r `dps` and
//             onTick, allies within r `heal` and onAlly. onEnd when it ends. grow 0 (metres of r over its life),
//             press false (pressing again ends it), saves false (a killing blow ends it instead of you),
//             endDmg 0 in endR 5 when it ends (endKnock, endFx), up to x endTop by endBy 'held' (time) | 'soak' (damage taken),
//             endStep 0 (before that you rush up to this many metres towards your aim)
// stealth     like buff plus: invisible for dur, haste 0.25, ambush 0.5 (next damaging ability +50% on the first enemy it hits);
//             attacking reveals. ripen 0 (+ambush per second hidden), quiet 0 (this many attacks do not reveal you, and each
//             of them is an ambush)
// heal        heal 0 (coefficient), healPct 0 (of target max health), range 0, r 0, dur 0 (spread over time)
//             range 0 = yourself and allies within r; range > 0 = ally nearest your aim, else yourself
// deploy      deploy (DEPLOY_IDS), range 5, hp 5 (coefficient of base damage x10), dur 20, max 1, count 1, radius 0.6,
//             height 1.2, speed 0 (> 0: follows you and chases), taunt false (monsters prefer it),
//             attack null | { dmg, every 0.6, range 22, projectile 'nail', speed 45, splash 0, count 1, spread 8, pierce 0,
//             homing 0, ricochet 0, onHit [] }, aura null | { r 6, every 0.5, dps 0, heal 0, pull 0, onTick [], onAlly [] }
//             calls 0 (pressing again calls it to you, this often; onEnd runs where it stood), break false (pressing again ends it at once), link 0 (coefficient per second
//             on the line between two of them), mirror 0 (repeats each of your primary attacks from where it stands, at this
//             share; mirrorAll: the secondary too), swaps 0 (pressing again trades places with it, this often, swapDmg 0 within
//             3.5 m of both places, then onSwap), hunts false (with speed: walks up to the enemy nearest to it; walks: on the ground, and waits where it is if nobody is there),
//             cover 0 (takes every enemy projectile within so many m)
// summon      deploy with speed 8 and an attack
// trap        deploy, range 8, arm 0.7, triggerR 2.4, r 4, dmg, max 3, dur 45: hidden from enemies beyond 9 m,
//             bursts when an enemy steps close (onHit for each)
//
// ---- BEASTCALLER ------------------------------------------------------------------------------
// The animals: shared/data/beasts.js. An ability with `pack: '<beast id>'` brings that one along. Kinds with `needs` work only
// while a beast of that role is out; when the last one falls, the button waits until one is back (beasts.js, waitFor).
// (projectile) dives false: flies over everybody else to the enemy aimed at; on its way back it strikes all
// point       everything of `projectile`; besides, each click sends the next attacker where he points and holding sends all. clicks 1 (beasts per
//             click), alpha 0 (> 0: the Scrub Hound leads: x1.6 health, x1.5 damage, all within 10 m of it bite that much faster), swarm 0 (they surround
//             their prey, + bite speed for each other beast on it), scent 0 (+damage to enemies below half health, and 20% faster towards them)
// shelter     range 24, dur 5: a guard goes to the teammate aimed at, else to him: share 0 (of their damage it takes itself),
//             heal, healPct over dur, breaks false (a direct hit on them ends it; nerve 0 = so many blows it stands),
//             herd 0 (+share while a second Mossback stands with him), watch 0 (comes by itself below that share of health, every 20 s), blood 0 (this part of
//             the healing goes to him and his beasts too), litter 0 (... to everybody and every beast within 8 m), rise 0 (+damage and speed for 5 s afterwards)
// ride        everything of `dash` (dist 12, dur 0.9, dir), range 24 (teammates), call 34 (m/s on its way to the rider), up 0 = as high as a leap; caravan 0 (teammates within
//             so many m come along), fresh 0 (calling the pack back takes that many s off its cooldown, every 6 s), slip 0 (beasts run and bite faster for 4 s),
//             bare true: the hop on the Dust Hare, no guests
// burrow      dist 14, under 1 (s below ground: untouchable, unseen, helpless), range 24; onEnd where they come up;
//             caravan as above, dig 0 (the attackers come up with him and each strikes everyone within 3 m)
// stampede    wide 7, len 26, gather 0.45 (s before they start), run 24 (m/s); dmg per attacker, x more 0.6 for each further one; guardDmg,
//             aside 0 (push out of the lane); mountDmg, slow 0, slowDur 2; birds 0 (a hawk of its own for a caller with Hawk Whistle and no attacker)
//             thunder 0 (+damage per beast in it, and 5 x that in metres of width), turn 0 (it comes back through the lane at this share), rally false (the fallen run too)
// den         everything of `deploy`; fallen beasts are back at once, those that fall while it stands after revive 4 s, with half 0.4 (of their health), but only as long as the den stands, within denR 12: mend 0
//             (health per second), wild 0 (+damage of bites), howl 0 (+speed of bites), milk 0 (share of their damage that heals him), pace 0 (m/s: it follows him)
//
// ---- BLACKJACK --------------------------------------------------------------------------------
// His kinds roll dice, flip coins and deal cards; the code is in deck.js and luck.js. All of them know the parameters of
// `projectile` too (dice, coin, deal, reels), of `blink` (sleight) or of `dash` (slide).
// deal        hand 1 (cards per throw; 2+ = poker hands), reload 1.4 (s), finale 0 (Crowns), blackjack 0 (Twenty-One),
//             poker: gap 0, colours false, deuces false (looser rules), pay 1 (x bonus of a hand), floor 0 (least bonus),
//             pocket 0 (barrier from a pair up), kicker 0, bluff 0, raise 0, sweep 0 (heal), showdown 0 (blast);
//             grow 0 (+damage of every card per card owned beyond the starting deck), growHand 0 (the same for hands)
// dice        dice 2, dmg + pip 0.2 x total, splash + pipR 0.2 x total, again 0.6 (doubles), shaved, parity, ride, rides,
//             hot 0 (s of cooldown per pip above six), pips 0 (s a mark of the total lasts), insure 0 (total rolled again),
//             giant 0 (x damage, falls from the sky), rain 0, natural (7 and 11 win as well)
// coin        heads {} / tails {} (changes to the shot, like `finisher`; upgrades reach them with 'heads.onHit'), edge 0
//             (chance), coins 1, toss 1 (in a row), streak 0, stakes 0, pot 0
// sleight     tricks 1, strong 1 (x what a trick gives), more false (doves, mirror), all false, swap 0 (m, trades places), swapDmg 2
// slide       hotGold 0, hotHand 0, stakes 0, glitter 0: rules for the cards of the new magazine
// reels       reels 3, pay 1 (x damage), held, star 0 (chance), chip 0, near 0, paint, drinks 0 (heal), rolling 0, loaded, bandit 0, twice 0
// stand       r 6, limit 21, rimDmg 0, cushion 0 (barrier per point), loud 0 (m), soft, down 0, shower 0, charlie 0, sore 0, natural, open 0 (m)
// Effect: luck { what: 'reload'|'gild'|'top'|'copies'|'toss'|'twohands'|'dice'|'doubled'|'rain', n, v, r, dmg }
//         on a card: 'bolts'|'pin'|'prank'|'goldnext'|'crown'|'mend'|'cheat', see cardEffect in deck.js
//
// ZONE object (trail and effect 'zone'): { zone, r 3, delay 0, dur 3, tick 0.5, dps 0, dmg 0, heal 0, pull 0, onTick, onAlly,
//   withYou, grow, blocks, rim, knock, knockUp }. Patches of one upgrade burn an enemy once per tick, however many overlap.
//   both (in onEnd of a dash: the same zone goes up where the dash starts), like (in trail: it works like the zone in onEnd, only r
//   and dur are its own). Whatever changes the zone in onEnd then changes these too, and overlapping ones count once.
//
// ---- EFFECTS (objects in the effect lists) -----------------------------------------------------
// A name in this list means the same everywhere: an effect or kind must not use it for something of its own (checked).
// Fields on all: do; chance 1; icd 0 (min seconds between triggers; all: true lets every target of the same moment
//   through); every 0 (only each Nth trigger, counted over all targets, or for each one with per: 'target'; one press counts
//   once per enemy, however many bolts, waves or repeats it consists of); perCast 0 (at most this often for one press, or
//   for each enemy with per: 'target'); foes 0 (once each for at most this many different enemies per press); tcd 0 (min seconds between triggers on one enemy); card false (once per card and enemy); atOnce 0 (triggers at the same
//   moment); one false (tick lists: only one enemy in the area, the one you hit last, else the nearest to the middle);
//   use '<mark>' (needs and spends one mark of that name)
//   scale: 'soak' | 'held' | 'barrier' (40% of max health = full) | 'missing' (your health) | 'far' (40 m) | 'hits' (3 enemies
//   struck by this cast) | 'burning' (1 to 4 enemies) with top: the multiplier reached at full.
//   Auras, zones and buffs tick every 0.5 s: an icd there must be a multiple of that (checked).
//   if: '<status>' (target has it) | 'low' (target < 35%) | 'full' (> 90%) | 'selfLow' (you < 40%) | 'barrier' (you have
//       barrier) | 'player' | 'monster' | 'crit' | 'air' (you are airborne) | 'downed' | 'half' (just fell below half health)
//       | 'back' (projectile on its way back) | 'finisher' | 'last' (the last echo) | 'close' (5 m) | 'far' (25 m) | 'still'
//       (you stand still) | 'direct'
//       (not a burn, bleed or storm) | 'spot' (landed within 4 m of your previous one, 3 s ago at most) | 'lone' (nobody else of theirs within 8 m of the enemy) | 'solo' | 'company'
//       (no ally / an ally near) | 'wall' | 'open' (a carried enemy hit a wall / did not) | 'carried' | 'loose' (grabbed by
//       this leap / not) | 'behind' | 'front' (struck from behind / not) | 'patient' | 'ambush' (this attack came out of
//       hiding) | 'fresh' (nobody hurt it for 3 s) | 'hurt' (you were hurt in the last 0.6 s) | 'alone' (no enemy within 6 m of
//       you, but for one you brought along) | 'laced' (five doses of poison) | 'calm' (you have not attacked for 1 s) | 'miss' (this projectile hit nobody) | 'flown' (it ended in nobody, but has hit somebody on the way) | 'missAll' (nor did anything else this press threw) | 'unspent' (you have not come out of hiding
//       to attack since this began) | 'mark:<name>' (target has your mark) | 'self:<status>' (you have it)
//   and: a second condition that must hold as well
//   at: 'self' to place area effects on the caster instead of the point where it happened
// Targeting the enemy that was hit:
//   status {id, dur 3, power}   see STATUS below        dmg {dmg}              extra damage
//          leech 0: that share of its damage over time heals you; toll 0: each ability it uses costs it that much damage
//          orDmg 0: damage instead, if the target was stunned or rooted so recently that it would last under 0.2 s
//   knock {v 8, up 3, wallDmg 0}  push away: 8 = 1.3 m, 12 = 2.5 m, 16 with up 5 = 4.5 m (pushLength); wallDmg if a wall is
//                               within 3 m behind it    pull {v 10, stop 0}    a tug towards you, not if it is nearer than `stop`
//   drag {stop 2.5, onArrive}   really brings it to you   halt {}              stops its dash or leap
//   hush {dur 1.5}              no secondary and no special (monsters: stunned a third as long)
//   flank {gap 1.2, through, open 0}  puts YOU right behind it (through: on the other side of it from where you stand; open: for so many
//                               seconds all your hits on it count as from behind, even if it turns round)
//   ground {dur 2}              no dash, leap or blink    strip {frac 0.5, keep 0}  tears off barrier, keep = share for you
//   mark {id, n 1, max 5, dur 6, full []}   your counter on this enemy; at max it is spent and `full` runs
//   later {after 1, then []}    runs `then` on it (or at the place) after a while
//   attach {dur 4, tick 0.5, len 0, dps 0, flee 0, onTick []}  a chain between you: len > 0 = leash in metres, flee = extra
//                               dps while it moves away; stake: to the spot where it stands, not to you; free: no chain at all,
//                               only onTick for as long as it lasts
//   thorns {share}              in onHurt: that share of the damage goes back
//   cull {below 0.12}           finish targets under that fraction of health (not bosses)
//   spread {id, r 6, lone 0, loneMax 0.9}  copy a status of the target to enemies nearby; lone: with nobody near it grows
//   detonate {id, dmg 0.3, r 0, cap 0, orDmg 0} consume a damage status: dmg x (seconds left x stacks), in radius r if > 0;
//                               orDmg: that much damage instead if there is nothing to consume
// At the point:
//   explode {r 3, dmg, knock 0, knockUp 0, cap 0, fx, onHit []}   cap: hits per enemy per second
//   zone {ZONE object fields}
//   shards {projectile, count 3, dmg, speed 28, range 16, r 0.3, homing 0, splash 0, pierce 0, aim 'around'|'forward'|'nearest', onHit []}
//          cap 2 (hits per enemy, 0 = any), arm 0 (s before it can hit), up 0.04, seek '' (with homing, as above), ricochet, hug, returns, returnMul, trail,
//          onEnd, onCatch. Straight shards spare the enemy they came from, homing ones may turn round to it
//   chain {dmg, jumps 3, r 9, self false, onHit []}  goes to somebody else if anyone is in reach (self: starts at the target)
//                   deploy {deploy params, plus kind 'deploy'|'trap'|'summon'}
//   tear {id, dmg 0.4, pull 0, r 40}  rips your marks of that name out of every enemy near: dmg for each, and a tug
// On yourself:
//   buff {id, dur 3, power, r 0}      friendly status, r > 0 also for allies nearby
//   (dur 0 = until what the ability puts down is over; ambush on stealth: next attack +fraction, quiet: as in the kind `stealth`)
//   heal {heal 0, pct 0, r 0}         barrier {pct 0, amount 0 (coefficient), r 0}      cleanse {r 0, pct 0 healed per effect}
//   cd {slot, sec 1 | frac}           slot 0-3 | 'self' | 'others' | 'all': shorten the running cooldown
//   charge {slot 'self', n 1}         give charges back (up to the maximum)
//   empower {slot 0-3 | 'self' | 'any', mul 1.5, n 1, dur 6, pile 1, pierce 0}   next n casts deal mul x damage; pile = how
//                                     often the bonus adds up; flat 0 = extra damage for the first enemy it hits, once per cast
//   imbue {slot, dur, onHit []}       hits of that slot also do this for a while
//   double {slot, dur, mul 0.6}       that slot casts twice for a while
//   extend {id, sec, max}             lengthens a friendly status you have     prolong {sec, max, slot -1}  the running buff itself (slot: the one of that slot, from another ability's hit)
//   ward {dur, r 2, n 0, reflect 0}   stops n enemy projectiles (0 = all) near you; reflect: thrown back at that multiple
//   oath {dur, r 14, share}           you take that share of your allies' damage
//   stride {dur, metres 4, onStep []}  runs onStep each time you have moved that far
//   ready {slot 0}                    its next cast counts as `patient`
//   step {dist 5, dur, dir 'move'}    a short dash (dir 'move' | 'aim' | 'back' = away from your aim)            launch {r, v, up}  throws YOU away from the point
//   lift {r 4, frac 0.5}              downed allies nearby (round the deployable, if it puts one down) are that far revived; 1 = on their feet
//   recast {mul 0.5, delay 0.2, slot 'self'}            fire the ability again for free
//   gold {n}                          hop {v 9} small jump              feed {pct 0.02}  heals you and all your beasts by that share
//
// ---- STATUS (power meaning, default) -----------------------------------------------------------
//   burn (damage coefficient per s, 0.4; refreshes, strongest wins)   poison (coefficient per s, 0.25; stacks to 5,
//   halves healing)   bleed (coefficient per s, 0.25; stacks to 8)   chill (slow fraction, 0.3)   stun   root
//   vuln (+damage taken, 0.2)   weak (-damage dealt, 0.25)
// friendly: haste (+speed, 0.3)  power (+damage, 0.25)  swift (+primary attack speed, 0.3)  armor (-damage taken, 0.25)
//   regen (coefficient healed per s, 0.5)  stealth  invuln
//
// ---- MASTERY -----------------------------------------------------------------------------------
// mastery: { id, name, desc, stats: {keys from stats.js}, on: { cast, hit, crit, kill, hurt, heal, second: [EFFECT...] } }
//   `cast` effects may use slot: 0-3 to react to one slot only (field `ofSlot`). `hurt` = you took damage, target is the
//   attacker. `second` runs once per second. Same EFFECT language as above.
// ============================================================================================
import { ANIM } from '../../shared/protocol.js';
import { MUZZLE_HEIGHT, EYE_HEIGHT, BTN, DT, LIFE, clamp } from '../../shared/constants.js';
import { PROJECTILE_IDS, ZONE_IDS, DEPLOY_IDS, FX_IDS } from '../../shared/data/ids.js';
import { BEASTS } from '../../shared/data/beasts.js';
import { STATUS_IDS, applyStatus, countMulti, force, hit, payToll, healUnit, addBarrier, knock, pullTo, cullUnit, isHostile, hadStatus, keepInPit, hasStatus, stacksLeft, clearStatus, cleanse, statusPower, M_STUN, M_ROOT, M_STEALTH } from './combat.js';
import { pointedAt, pointing, recall, syncPack } from './beasts.js';
import { castBurrow, castRide, castShelter, castStampede } from './beastKit.js';
import { expireDeploy, spawnProjectile, spawnZone, spawnDeploy } from './entities.js';
import { addMarks, auraTick, behindSpot, burningNear, dragTo, endAura, flatHit, isBehind, marksOn, mayTick, pushLength, shove, stripBarrier, takeMarks, updateAttached, wallNear } from './mechanics.js';
import { revive } from './interact.js';
import { runHooks } from './items.js';
import { canDeal, castDeal, startReload } from './deck.js';
import { castCoin, castDice, castReels, castSleight, castStand, hitMe, luckEffect } from './luck.js';

const LISTS = ['onCast', 'onHit', 'onCrit', 'onKill', 'onEnd', 'onTick', 'onAlly', 'onCatch', 'onArrive', 'onMiss', 'onCross', 'onPulse', 'onHurt', 'onReady', 'onSwap'];
const NESTED = [...LISTS, 'full', 'then', 'onStep']; // lists that effects may carry
const DEG = Math.PI / 180;

export const COMMON = {
  dmg: 0, anim: '', fx: '', lock: 0.25, windup: 0, moveMul: 1, knock: 0, knockUp: 0, critAdd: 0, critMul: 0, lifesteal: 0,
  execute: 0, bonusFull: 0, bonusSelfLow: 0, bonusFar: 0, bonusClose: 0, bonus: {}, ramp: 0, rampMax: 5, rampDur: 3, refund: 0,
  invuln: 0, echo: 0, echoDelay: 0.25, echoMul: 0.6, echoWith: null, echoCounts: false, proc: 1,
  closeR: 5, tip: 0, bonusLow: 0, bonusFresh: 0, bonusLone: 0, bonusAir: 0, bonusCore: 0, bonusCross: 0, overheal: 0, finisher: null, follow: null,
  onCast: [], onHit: [], onCrit: [], onKill: [], onEnd: [], onTick: [], onAlly: [], onCatch: [], onArrive: [], onMiss: [], onCross: [], onPulse: [], onHurt: [], onReady: [], onSwap: [],
  bonusBack: 0, flip: false, patient: null,
};

export const ZONE_DEF = { zone: 'fire', r: 3, delay: 0, dur: 3, tick: 0.5, dps: 0, dmg: 0, heal: 0, pull: 0, withYou: false, grow: 0, blocks: false, rim: 0, rimDmg: 0, knock: 0, knockUp: 0, both: false, like: false, onTick: [], onAlly: [], onHit: [], onEnd: [] };
export const ATTACK_DEF = { dmg: 0.5, every: 0.6, range: 22, projectile: 'nail', speed: 45, splash: 0, count: 1, spread: 8, pierce: 0, homing: 0, ricochet: 0, onHit: [] };
export const AURA_DEF = { r: 6, every: 0.5, dps: 0, heal: 0, pull: 0, onTick: [], onAlly: [] };

const DEPLOY = {
  deploy: 'turret', range: 5, hp: 5, dur: 20, max: 1, count: 1, radius: 0.6, height: 1.2, speed: 0, taunt: false,
  attack: null, aura: null, arm: 0, triggerR: 0, r: 0, trap: false, calls: 0, break: false, link: 0, mirror: 0, mirrorAll: false, swaps: 0, swapDmg: 0, hunts: false, walks: false, cover: 0,
};

const BUFF = { dur: 5, pulse: 0.5, r: 0, grow: 0, dps: 0, heal: 0, press: false, saves: false, endR: 5, endDmg: 0, endTop: 1, endBy: 'held', endKnock: 0, endFx: 'slam', endStep: 0 };

const SHOT = { projectile: 'firebolt', dives: false, speed: 45, range: 60, r: 0.3, count: 1, spread: 8, scatter: 0, burst: 1, burstGap: 0.08, gravity: 0, pierce: 0, ricochet: 0, ricochetR: 12, bounce: 0, grip: 1, fuse: 0, implode: 0, homing: 0, splash: 0, splashDmg: 0, split: 0, splitDmg: 0.35, rally: 0, rallyMul: 0.5, returns: false, returnMul: 1, trail: null, endAim: false, recall: false, pierceRamp: 0, widen: 0, hug: false, seek: '', rehit: 0, rehitMul: 1, orbit: 0, orbitDmg: 0.6, fuel: 0, cross: 0, wings: 0, wingSpread: 70, wingMul: 0.3 };
const STEP = { unroot: false, dist: 8, dur: 0.2, dir: 'move', up: 0, hitR: 1.3, stopOnHit: false, carry: 0, steer: 0, rehit: 0, r: 0, landDmg: 0, trail: null };
const BLINK = { range: 9, toAim: false, dir: 'aim', phase: false, back: false, behind: 0, to: '', cut: 0, take: 0, r: 0 };

export const KINDS = {
  projectile: {
    anim: 'Attack1', fx: 'shoot', cast: castProjectile,
    def: { ...SHOT },
  },
  hitscan: { anim: 'Attack1', fx: 'shoot', cast: castHitscan, def: { range: 60, count: 1, spread: 8, scatter: 0, pierce: 0, pierceRamp: 0, focus: 0, r: 0.25, burst: 1, burstGap: 0.08 } },
  melee: { anim: 'Attack1', fx: 'swing', cast: castMelee, def: { range: 3.2, arc: 120, hits: 1, hitGap: 0.14, lunge: 0, pounce: 0, flurry: 0 } },
  cone: { anim: 'Cast', fx: 'cone', cast: castMelee, def: { range: 9, arc: 45, hits: 1, hitGap: 0.12, lunge: 0 } },
  pull: { anim: 'Cast', fx: 'pull', cast: castPull, def: { range: 14, arc: 30, stop: 2, gather: 0 } },
  zone: { anim: 'Cast', fx: 'none', cast: castZone, def: { zone: 'fire', range: 30, r: 4, delay: 0.5, dur: 0, tick: 0.5, dps: 0, heal: 0, pull: 0, withYou: false, strikes: 1, strikeGap: 0.25, scatter: 0, ring: 0, stack: 1, core: 0, drift: 0, grow: 0, blocks: false, rim: 0, rimDmg: 0, endOnLand: false } },
  beam: { anim: 'Cast', fx: 'beam', cast: castBeam, def: { dur: 2, tick: 0.15, range: 22, r: 0.4, count: 1, spread: 8, focus: 0, pierce: 9, pierceRamp: 0, rampUp: 0 } },
  chain: { anim: 'Cast', fx: 'none', cast: castChain, def: { range: 26, jumps: 3, jumpR: 9, jumpBurn: 1, falloff: 0.85 } },
  nova: { anim: 'Attack2', fx: 'none', cast: castNova, def: { r: 6, delay: 0, pulses: 1, pulseGap: 0.5 } },
  dash: { anim: 'Dash', fx: 'dash', cast: castDash, def: { ...STEP } },
  leap: { anim: 'Dash', fx: 'leap', cast: castLeap, def: { dist: 13, dur: 0.65, toAim: true, r: 4, landDmg: 1, hitR: 0, grab: 0, trail: null, stopOnHit: false } },
  blink: { anim: 'Dash', fx: 'blink', cast: castBlink, def: { ...BLINK } },
  buff: { anim: 'Cast', fx: 'buff', cast: castBuff, def: { ...BUFF } },
  stealth: { anim: 'Cast', fx: 'stealth', cast: castStealth, def: { ...BUFF, dur: 4, haste: 0.25, ambush: 0.5, ripen: 0, quiet: 0 } },
  heal: { anim: 'Cast', fx: 'heal', cast: castHeal, def: { heal: 0, healPct: 0, range: 0, r: 0, dur: 0 } },
  deploy: { anim: 'Cast', fx: 'deploy', cast: castDeploy, def: DEPLOY },
  summon: { anim: 'Cast', fx: 'deploy', cast: castDeploy, def: { ...DEPLOY, speed: 8, deploy: 'drone', attack: {} } },
  // Beastcaller: see beasts.js (what a click commands) and beastKit.js
  point: { anim: 'Attack1', fx: 'shoot', cast: castProjectile, def: { ...SHOT, clicks: 1, alpha: 0, swarm: 0, scent: 0 } },
  shelter: { anim: 'Cast', fx: 'none', cast: castShelter, needs: 'guard', def: { range: 24, dur: 5, share: 0, heal: 0, healPct: 0, breaks: false, herd: 0, watch: 0, blood: 0, nerve: 0, rise: 0, litter: 0 } },
  ride: { anim: 'Dash', fx: 'none', cast: castRide, needs: 'mount', def: { ...STEP, dist: 12, dur: 0.9, hitR: 0, range: 24, call: 34, bare: false, caravan: 0, fresh: 0, slip: 0 } },
  burrow: { anim: 'Dash', fx: 'none', cast: castBurrow, needs: 'mount', def: { dist: 14, under: 1, range: 24, bare: false, caravan: 0, dig: 0 } },
  stampede: { anim: 'Attack2', fx: 'none', cast: castStampede, needs: 'any', def: { more: 0.6, guardDmg: 0, mountDmg: 0, birds: 0, aside: 0, slow: 0, slowDur: 2, wide: 7, len: 26, gather: 0.45, run: 24, thunder: 0, turn: 0, rally: false } },
  den: { anim: 'Cast', fx: 'deploy', cast: castDeploy, def: { ...DEPLOY, revive: 4, half: 0.4, mend: 0, wild: 0, denR: 12, howl: 0, milk: 0, pace: 0 } },
  // Blackjack: see deck.js and luck.js
  deal: { anim: 'Attack1', fx: 'deal', cast: castDeal, def: { ...SHOT, projectile: 'card_spade', hand: 1, reload: 1.4, finale: 0, blackjack: 0, gap: 0, colours: false, pocket: 0, kicker: 0, bluff: 0, deuces: false, raise: 0, sweep: 0, showdown: 0, pay: 1, floor: 0, grow: 0, growHand: 0 } },
  dice: { anim: 'Attack2', fx: 'none', cast: castDice, def: { ...SHOT, projectile: 'dice', dice: 2, pip: 0.2, pipR: 0.2, again: 0.6, shaved: false, parity: false, ride: false, rides: false, hot: 0, pips: 0, insure: 0, giant: 0, rain: 0, natural: false } },
  coin: { anim: 'Attack2', fx: 'none', cast: castCoin, def: { ...SHOT, projectile: 'coin', focus: 0, heads: {}, tails: {}, edge: 0, coins: 1, toss: 1, streak: 0, stakes: 0, pot: 0 } },
  sleight: { anim: 'Dash', fx: 'none', cast: castSleight, def: { ...BLINK, tricks: 1, strong: 1, more: false, all: false, swap: 0, swapDmg: 2 } },
  slide: { anim: 'Dash', fx: 'dash', cast: castDash, def: { ...STEP, hotGold: 0, hotHand: 0, stakes: 0, glitter: 0 } },
  reels: { anim: 'Cast', fx: 'none', cast: castReels, def: { ...SHOT, range: 40, reels: 3, pay: 1, held: false, star: 0, chip: 0, near: 0, paint: false, drinks: 0, rolling: 0, loaded: false, bandit: 0, twice: 0 } },
  stand: { anim: 'Cast', fx: 'none', cast: castStand, def: { r: 6, range: 6, rimDmg: 0, limit: 21, cushion: 0, loud: 0, soft: false, down: 0, shower: 0, charlie: 0, sore: 0, natural: false, open: 0 } },
  trap: { anim: 'Cast', fx: 'trap', cast: castDeploy, def: { ...DEPLOY, trap: true, deploy: 'mine', range: 8, arm: 0.7, triggerR: 2.4, r: 4, max: 3, dur: 45 } },
};

// Fields of every effect, with defaults. Also used to validate data.
const EFFECT_COMMON = { do: '', chance: 1, icd: 0, all: false, every: 0, per: '', tcd: 0, atOnce: 0, perCast: 0, foes: 0, card: false, one: false, use: '', if: '', and: '', at: '', ofSlot: -1, scale: '', top: 1 };
export const EFFECTS = {
  status: { id: 'burn', dur: 3, power: -1, orDmg: 0, leech: 0, toll: 0 },
  hush: { dur: 1.5 },
  flank: { gap: 1.2, through: false, open: 0 },
  tear: { id: '', dmg: 0.4, pull: 0, r: 40 },
  ready: { slot: 0 },
  dmg: { dmg: 0.3 },
  knock: { v: 8, up: 3, wallDmg: 0 },
  pull: { v: 10, stop: 0 },
  drag: { stop: 2.5, onArrive: [] },
  halt: {},
  ground: { dur: 2 },
  strip: { frac: 0.5, keep: 0 },
  mark: { id: '', n: 1, max: 5, dur: 6, full: [] },
  later: { after: 1, then: [] },
  attach: { dur: 4, tick: 0.5, len: 0, dps: 0, flee: 0, stake: false, free: false, onTick: [] },
  thorns: { share: 0.4 },
  cull: { below: 0.12 },
  spread: { id: 'burn', r: 6, lone: 0, loneMax: 0.9 },
  detonate: { id: 'burn', dmg: 0.3, r: 0, cap: 0, orDmg: 0 },
  explode: { r: 3, dmg: 0.5, knock: 0, knockUp: 0, cap: 0, fx: 'explode', onHit: [] },
  zone: { ...ZONE_DEF },
  shards: { projectile: 'spark', count: 3, dmg: 0.3, speed: 28, range: 16, r: 0.3, homing: 0, seek: '', splash: 0, pierce: 0, ricochet: 0, aim: 'around', fan: 0.5, up: 0.04, arm: 0, cap: 2, hug: false, returns: false, returnMul: 1, trail: null, onHit: [], onEnd: [], onCatch: [] },
  chain: { dmg: 0.4, jumps: 3, r: 9, self: false, onHit: [] },
  deploy: { kind: 'deploy', dmg: 0, onHit: [], onEnd: [], onKill: [], ...DEPLOY, trap: false },
  buff: { id: 'haste', dur: 3, power: -1, r: 0, ambush: 0, quiet: 0 },
  heal: { heal: 0, pct: 0, r: 0 },
  barrier: { pct: 0, amount: 0, r: 0 },
  cleanse: { r: 0, pct: 0 },
  cd: { slot: 'self', sec: 1, frac: 0 },
  charge: { slot: 'self', n: 1 },
  empower: { slot: 0, mul: 1.5, n: 1, dur: 6, pile: 1, pierce: 0, flat: 0 },
  imbue: { slot: 0, dur: 3, onHit: [] },
  double: { slot: 0, dur: 5, mul: 0.6 },
  extend: { id: 'power', sec: 0.5, max: 8 },
  prolong: { sec: 0.2, max: 4, slot: -1 },
  ward: { dur: 2, r: 2, n: 0, reflect: 0 },
  oath: { dur: 4, r: 14, share: 0.35 },
  stride: { dur: 5, metres: 4, onStep: [] },
  step: { dist: 5, dur: 0.15, dir: 'move' },
  launch: { r: 4, v: 11, up: 10 },
  lift: { r: 4, frac: 0.5 },
  recast: { mul: 0.5, delay: 0.2, slot: 'self' },
  gold: { n: 5 },
  feed: { pct: 0.02 },
  hop: { v: 9 },
  luck: { what: '', n: 0, v: 0, r: 0, dmg: 0 },
};
let condSet = null; // built on first use: combat.js and this file import each other
const conds = () => (condSet ??= new Set(['', 'lone', 'low', 'half', 'full', 'selfLow', 'barrier', 'player', 'monster', 'crit', 'air', 'downed', 'back', 'finisher', 'last', 'close', 'far', 'still', 'direct', 'solo', 'company', 'spot', 'wall', 'open', 'carried', 'loose', 'behind', 'front', 'patient', 'ambush', 'fresh', 'hurt', 'alone', 'calm', 'miss', 'flown', 'missAll', 'unspent', 'laced', ...STATUS_IDS]));
const SCALES = ['', 'soak', 'held', 'barrier', 'missing', 'far', 'hits', 'burning'];

// ---- building a spec from an ability and its upgrades ----------------------------------------

function clone(v) {
  if (Array.isArray(v)) return v.map(clone);
  if (v && typeof v === 'object') {
    const o = {};
    for (const k in v) o[k] = clone(v[k]);
    return o;
  }
  return v;
}

function getPath(root, path) {
  let o = root;
  for (const k of path.split('.')) {
    if (o === null || o === undefined) return undefined;
    o = o[k];
  }
  return o;
}
function setPath(root, path, v) {
  const ks = path.split('.');
  let o = root;
  for (let i = 0; i < ks.length - 1; i++) {
    if (!o[ks[i]] || typeof o[ks[i]] !== 'object') o[ks[i]] = {};
    o = o[ks[i]];
  }
  o[ks[ks.length - 1]] = v;
}

// Turns raw effects into ready-to-run ones: defaults, own counters, and a parameter block for the damage they deal.
export function compileEffects(list) {
  return list.map((e) => {
    const c = { ...EFFECT_COMMON, ...clone(EFFECTS[e.do]), ...clone(e), last: -1e9, seen: 0 };
    for (const k of NESTED) if (Array.isArray(c[k])) c[k] = compileEffects(c[k]);
    if (e.do === 'shards' && c.trail) c.trail = compileZone(c.trail);
    if (c.attack) c.attack = compileAttack(c.attack);
    if (c.aura) c.aura = compileAura(c.aura);
    if (e.do === 'deploy') Object.assign(c, { trap: c.kind === 'trap', ...(c.kind === 'trap' ? { arm: e.arm ?? 0.7, triggerR: e.triggerR ?? 2.4, r: e.r ?? 4 } : {}), ...(c.kind === 'summon' && !e.speed ? { speed: 8 } : {}) });
    c.P = subParams(c);
    return c;
  });
}
export function subParams(o) {
  const P = { ...COMMON, proc: 0, lock: 0 };
  P.onHit = o.onHit || [];
  P.onKill = o.onKill || [];
  if (o.knock) P.knock = o.knock;
  if (o.knockUp) P.knockUp = o.knockUp;
  return P;
}
function compileAttack(a) {
  const o = { ...ATTACK_DEF, ...a };
  o.onHit = compileEffects(o.onHit);
  o.P = subParams(o);
  o.P.proc = 0.5;
  return o;
}
function compileAura(a) {
  const o = { ...AURA_DEF, ...a };
  o.onTick = compileEffects(o.onTick);
  o.onAlly = compileEffects(o.onAlly);
  o.P = subParams({});
  return o;
}
export function compileZone(z) {
  const o = { ...ZONE_DEF, ...clone(z) };
  for (const k of ['onTick', 'onAlly', 'onHit', 'onEnd']) o[k] = compileEffects(o[k]);
  o.P = subParams(o);
  return o;
}

// A second version of a finished spec with a few parameters changed: every third swing, a follow-up, an echo.
// Effect lists are shared with the original, so "every 4th" counts both.
export function variant(spec, mods) {
  const P = { ...spec.P };
  let { kind, K } = spec;
  if (mods.set && mods.set.kind) {
    kind = mods.set.kind;
    K = KINDS[kind];
    for (const k in K.def) if (!(k in P)) P[k] = clone(K.def[k]);
  }
  for (const k in mods.set) if (k !== 'kind') P[k] = k === 'trail' && mods.set[k] ? compileZone(mods.set[k]) : LISTS.includes(k) ? compileEffects(mods.set[k]) : clone(mods.set[k]);
  for (const k in mods.add) P[k] = (P[k] || 0) + mods.add[k];
  for (const k in mods.mul) P[k] = (P[k] || 0) * mods.mul[k];
  for (const k in mods.min) P[k] = Math.min(P[k], mods.min[k]);
  for (const k of LISTS) if (mods[k]) P[k] = P[k].concat(compileEffects(mods[k]));
  return { ...spec, kind, K, P, fin: null, next: null, ech: null, pat: null };
}
function dress(spec) {
  const { finisher, follow, echoWith, patient } = spec.P;
  spec.fin = finisher ? variant(spec, finisher) : null;
  spec.next = follow ? variant(spec, follow) : null;
  if (follow && follow.set && follow.set.follow) spec.next.next = variant(spec.next, follow.set.follow);
  spec.pat = patient ? variant(spec, patient) : null;
  if (patient && patient.late) spec.pat.pat = variant(spec.pat, patient.late);
  spec.ech = echoWith ? variant(spec, echoWith) : null;
  return spec;
}

const SHORT = new Set(LISTS);

// upgrades: array of upgrade objects already chosen for this ability (at most one per tier).
export function buildSpec(ability, upgrades = []) {
  let kind = ability.kind;
  // `with`: extra changes for owning two particular upgrades of this ability together
  const own2 = [];
  for (const u of upgrades) for (const id in u.mods.with || {}) if (upgrades.some((o) => o.id === id)) own2.push({ id: '', mods: u.mods.with[id] });
  if (own2.length) upgrades = upgrades.concat(own2);
  for (const u of upgrades) if (u.mods.set && u.mods.set.kind) kind = u.mods.set.kind;
  const K = KINDS[kind];
  const own = clone(ability.params);
  // An upgrade that turns the ability into another kind keeps only the parameters that kind understands.
  if (kind !== ability.kind) for (const k in own) if (!(k in COMMON) && !(k in K.def)) delete own[k];
  const root = { cd: ability.cd, charges: ability.charges || 1, params: { ...clone(COMMON), ...clone(K.def), ...own } };
  const where = (path) => (path === 'cd' || path === 'charges' ? root : root.params);
  // `with` may change an effect that the other upgrade is only about to add ('onHit.2.after'): that waits.
  const late = [];
  for (const u of upgrades) {
    for (const p in u.mods.set || {}) {
      const [list, i, field] = p.split('.');
      if (field && Array.isArray(root.params[list]) && !root.params[list][i]) late.push([p, u.mods.set[p]]);
      else if (p !== 'kind') setPath(where(p), p, clone(u.mods.set[p]));
    }
  }
  for (const u of upgrades) for (const p in u.mods.add || {}) setPath(where(p), p, (getPath(where(p), p) || 0) + u.mods.add[p]);
  for (const u of upgrades) for (const p in u.mods.mul || {}) setPath(where(p), p, (getPath(where(p), p) || 0) * u.mods.mul[p]);
  for (const u of upgrades) {
    for (const k in u.mods) if (SHORT.has(k)) root.params[k].push(...clone(u.mods[k]));
    for (const p in u.mods.push || {}) setPath(root.params, p, (getPath(root.params, p) || []).concat(clone(u.mods.push[p])));
  }
  for (const [p, v] of late) setPath(root.params, p, clone(v));
  const P = root.params;
  for (const k of LISTS) P[k] = compileEffects(P[k]);
  if (P.attack) P.attack = compileAttack(P.attack);
  if (P.aura) P.aura = compileAura(P.aura);
  if (P.trail) {
    P.trail = compileZone(P.trail);
    const z = P.trail.like && P.onEnd.find((e) => e.do === 'zone');
    if (z) P.trail = { ...z, r: P.trail.r, dur: P.trail.dur, key: z };
  }
  if (P.count !== undefined) P.count = Math.max(1, Math.round(P.count));
  return dress({ id: ability.id, slot: ability.slot, kind, cd: Math.max(0.1, root.cd), charges: Math.max(1, Math.round(root.charges)), P, K });
}

export function upgradeById(ability, tier, option) {
  const list = ability.upgrades && ability.upgrades[tier];
  return list && list[option];
}

// p.upgrades[slot]: up to UPGRADE_SLOTS of {t, o} (tier, option), always in the order of the tiers, because the numbers
// of an ability must not depend on the order in which its upgrades were picked.
export const upgradesOf = (p, s) => p.upgrades[s].map((u) => upgradeById(p.abilities[s], u.t, u.o));
export const upgradeCode = (p, s, u) => `${p.abilities[s].id}:${u.t}:${u.o}`;
export const upgradeCodes = (p) => p.upgrades.flatMap((list, s) => list.map((u) => upgradeCode(p, s, u)));

// Rebuilds the four specs of a player after a loadout or upgrade change.
export function rebuildSpecs(p) {
  const chosen = p.abilities.map((ab, s) => upgradesOf(p, s));
  p.specs = p.abilities.map((ab, s) => buildSpec(ab, chosen[s]));
  for (const list of chosen) {
    for (const u of list) {
      for (const o of u.mods.other ? [u.mods.other].flat() : []) {
        const spec = p.specs[o.slot];
        if (o.cdMul) spec.cd *= o.cdMul;
        if (o.dmgMul) {
          for (const k of ['dmg', 'dps', 'landDmg', 'splashDmg']) if (spec.P[k]) spec.P[k] *= o.dmgMul;
          if (spec.P.attack) spec.P.attack.dmg *= o.dmgMul;
        }
        for (const k of LISTS) if (o[k]) spec.P[k] = spec.P[k].concat(compileEffects(o[k]));
        dress(spec);
      }
    }
  }
  syncPack(p);
}

// ---- casting ---------------------------------------------------------------------------------

export function effectiveCd(p, slot) {
  const spec = p.specs[slot];
  if (slot === 0) return spec.cd / (p.stats.haste * (1 + statusPower(p, 'swift')));
  return spec.cd * (1 - p.stats.cdr);
}
export function maxCharges(p, slot) {
  return p.specs[slot].charges + p.stats.charge[slot];
}

export function tickCooldowns(p, dt) {
  for (let s = 0; s < 4; s++) {
    const max = maxCharges(p, s);
    p.over[s] = 0;
    if (p.charges[s] >= max) {
      p.charges[s] = max;
      p.cds[s] = 0;
      continue;
    }
    p.cds[s] -= dt;
    if (p.cds[s] <= 0) {
      p.charges[s]++;
      p.over[s] = Math.max(-dt, p.cds[s]); // time wasted by the tick grid: taken off the next cooldown if cast now
      p.cds[s] = p.charges[s] < max ? Math.max(0, p.cds[s] + effectiveCd(p, s)) : 0;
    }
  }
}

const ORDER = [2, 3, 1, 0];
const BTNS = [BTN.PRIMARY, BTN.SECONDARY, BTN.UTILITY, BTN.SPECIAL];

export function handleCasting(m, p, btn) {
  const fresh = btn & ~(p.btnWas || 0); // pressed this tick, not merely held
  p.btnWas = btn;
  const calm = p.specs[0].P.patient;
  if (calm && !p.ready0 && m.time - p.castAt[0] >= calm.after) {
    p.ready0 = true;
    m.fx('clank', p.id, p.x, p.y + 1, p.z, p.x, p.y + 1, p.z, 1);
    if (p.specs[0].P.onReady.length && p.castAt[0] > 0 && p.life === LIFE.ALIVE) runEffects(m, p.specs[0].P.onReady, makeCtx(m, p, p.specs[0], 1, 0), null, p.x, p.y, p.z, null);
  }
  if (p.channel && !(btn & BTNS[p.channel.c.slot])) p.channel.left = 0;
  if (fresh & BTN.RELOAD && p.deck && p.life === LIFE.ALIVE && !p.dropping && !(p.sm & M_STUN)) startReload(m, p);
  if (fresh & BTN.RELOAD && p.pack && p.life === LIFE.ALIVE && !p.dropping && !(p.sm & M_STUN)) recall(m, p);
  if (p.pack && !(btn & BTN.PRIMARY)) p.pack.held = 0;
  if (p.life !== LIFE.ALIVE || p.dropping || p.sm & M_STUN) return;
  if (p.specs[0].kind === 'point' && p.pack && !(p.buriedT > m.time)) pointing(m, p, btn, fresh, DT);
  // A quick second tap for a follow-up, made while the first use still locked the player: comes as soon as it can.
  const early = p.early && p.early.until >= m.time ? p.early.slot : -1;
  if (early < 0) p.early = null;
  if (!(btn & 15) && early < 0) return;
  for (let k = 0; k < 4; k++) {
    const s = ORDER[k];
    if (!(btn & BTNS[s]) && s !== early) continue;
    const now = s === early || !!(fresh & BTNS[s]);
    const f = now && followUp(p, s, m.time);
    if (f && (s === 2 ? p.dash && !f.spec.P.follow?.air : p.lock > 0 || p.channel)) {
      if (s !== early) p.early = { slot: s, until: m.time + 0.5 + (s === 2 ? 0.5 : p.lock) };
      continue;
    }
    if (s === early) p.early = null;
    tryCast(m, p, s, now);
  }
}

// The free second use of an ability with `follow`, while its window is open.
export function followUp(p, slot, time) {
  const f = p.follows && p.follows[slot];
  return f && time <= f.until ? f : null;
}

export function tryCast(m, p, slot, fresh = true) {
  // A hand of Hit or Stand in progress: the button draws another card.
  if (slot === 3 && p.luck && p.luck.stand) return fresh && hitMe(m, p);
  if ((slot === 1 || slot === 3) && p.hushT >= m.time) return false;
  // Holding the button must not waste the follow-up; computer players only press when they mean it.
  let next = followUp(p, slot, m.time);
  if (next && !fresh && (p.human || m.time < next.from)) next = null;
  if (!next && p.charges[slot] < 1) return fresh && pressAgain(m, p, slot);
  if (slot === 0 && p.deck && !(p.lock > 0 || p.channel) && !canDeal(m, p)) return false;
  const MOVES = next ? next.spec.kind : p.specs[slot].kind;
  if (slot === 2) {
    if ((p.sm & M_ROOT && !(next ? next.spec : p.specs[slot]).P.unroot) || (p.dash && !(next && next.spec.P.follow.air))) return false;
    if (p.heavyT >= m.time && (MOVES === 'dash' || MOVES === 'leap' || MOVES === 'blink' || MOVES === 'sleight' || MOVES === 'slide' || MOVES === 'ride' || MOVES === 'burrow')) return false;
    if (p.channel) p.channel.left = 0;
  } else if (p.lock > 0 || p.channel) return false;
  let spec = next ? next.spec : p.specs[slot];
  const P = spec.P;
  if (next) {
    const f = next.spec.next;
    p.follows[slot] = next.left > 0 ? { ...next, left: next.left - 1, from: m.time + 0.3 } : f ? { spec: f, from: m.time + 0.3, until: m.time + next.spec.P.follow.window, left: 0 } : null;
  }
  else if (!(P.refund > 0 && m.rng.chance(P.refund))) {
    if (p.charges[slot] >= maxCharges(p, slot)) p.cds[slot] = effectiveCd(p, slot) + p.over[slot];
    p.charges[slot]--;
  }
  // Fast primaries must not be throttled by their own animation lock.
  p.lock = (slot === 0 ? Math.min(P.lock, effectiveCd(p, slot)) : P.lock) + P.windup;
  p.lockMul = P.moveMul;
  p.lockMulT = P.lock + P.windup;
  if (slot !== 2) p.lastAttack = m.time;
  // every nth cast is the big one
  let big = false;
  if (spec.fin) {
    const b = p.beats || (p.beats = [0, 0, 0, 0].map(() => ({ n: 0, t: 0 })));
    if (m.time - b[slot].t > 3) b[slot].n = 0;
    b[slot].t = m.time;
    big = ++b[slot].n % P.finisher.every === 0;
    if (big) spec = spec.fin;
    else if ((b[slot].n + 1) % P.finisher.every === 0) m.fx('clank', p.id, p.x, p.y + 1, p.z, p.x, p.y + 1, p.z, 1); // the next one is
  }
  // held back long enough
  const wait = m.time - p.castAt[slot];
  let patient = false;
  if (spec.pat && !next && wait >= P.patient.after) {
    patient = true;
    spec = spec.pat;
    if (spec.pat && wait >= P.patient.late.after) spec = spec.pat;
  }
  if (slot === 0) p.ready0 = false;
  if (spec.next && !next) (p.follows || (p.follows = [null, null, null, null]))[slot] = { spec: spec.next, from: m.time + 0.3, until: m.time + P.follow.window + (spec.kind === 'ride' ? P.dur : P.under || 0), left: (P.follow.times || 1) - 1 }; // (from where a beast sets him down)
  let mul = 1;
  let through = 0;
  const cast = patient ? { patient } : {}; // what `every` and `perCast` remember of this press
  for (let i = p.empower.length - 1; i >= 0; i--) {
    const e = p.empower[i];
    if (e.until < m.time) p.empower.splice(i, 1);
    else if ((e.slot === slot || (e.slot === 'any' && slot !== 2)) && P.dmg + P.dps + (P.landDmg || 0) !== 0) {
      mul *= e.mul;
      through += e.pierce || 0;
      if (e.flat) cast.flat = (cast.flat || 0) + e.flat;
      if (--e.n <= 0) p.empower.splice(i, 1);
    }
  }
  if (through && 'pierce' in P) spec = variant(spec, { add: { pierce: through } });
  if (P.invuln) applyStatus(m, p, 'invuln', P.invuln, 0, p, slot);
  m.playAnim(p, P.anim || spec.K.anim, Math.max(0.25, P.lock + P.windup));
  m.stats(p, 'casts', 1);
  (p.press || (p.press = []))[slot] = cast;
  if (P.windup > 0) {
    m.after(P.windup, () => {
      if (p.life === LIFE.ALIVE && !(p.sm & M_STUN)) execCast(m, p, spec, mul, 0, big, null, cast, !!next);
    });
  } else execCast(m, p, spec, mul, 0, big, null, cast, !!next);
  for (let i = 1; i <= P.echo; i++) repeatCast(m, p, slot, mul * P.echoMul, P.windup + P.echoDelay * i, true, i === P.echo);
  if (p.twice && p.twice.slot === slot && p.twice.until >= m.time) repeatCast(m, p, slot, mul * p.twice.mul, P.windup + 0.12, true);
  runHooks(m, p, 'cast', { slot, spec });
  if (slot > 0 && p.sm) payToll(m, p);
  return true;
}

// Free copy of an ability (echo, items). Movement abilities are not repeated: that would drag the player around.
// own: the ability repeats itself, so its `echoWith` changes apply.
export function repeatCast(m, p, slot, mul, delay, own = false, last = false) {
  const again = slot === 0 && p.deck ? p.deck.thrown : null; // the very cards of this attack, not the next ones
  const cast = own && p.specs[slot].P.echoCounts ? {} : (p.press && p.press[slot]) || {};
  m.after(delay, () => {
    if (p.life !== LIFE.ALIVE || p.sm & M_STUN) return;
    const spec = (own && p.specs[slot].ech) || p.specs[slot];
    if (spec.kind === 'beam' && p.channel) return;
    execCast(m, p, spec, mul, 1, false, again, cast, false, last);
  });
}

// Pressing a spent ability again: ends a buff that waits for it (`press`), or calls the banner over (`calls`).
function pressAgain(m, p, slot) {
  const spec = p.specs[slot];
  if (spec.P.press) {
    const a = p.auras.find((q) => !q.e && q.c.slot === slot && q.t > 0.4);
    if (a) a.left = 0;
    return !!a;
  }
  if (spec.P.swaps > 0) return tradePlaces(m, p, slot);
  let d = null;
  for (const q of m.deploys) if (spec.P.calls > 0 && !q.dead && q.owner === p && q.c.slot === slot && q.P === spec.P && q.age > 0.4 && (q.called || 0) < spec.P.calls) d = q;
  if (!d) {
    // nothing left to call: `break` ends the oldest one now
    if (spec.P.break) d = m.deploys.find((q) => !q.dead && q.owner === p && q.c.slot === slot && q.P === spec.P && q.age > 0.4);
    if (d) expireDeploy(m, d);
    return !!d;
  }
  d.called = (d.called || 0) + 1;
  if (d.P.onEnd.length) runEffects(m, d.P.onEnd, { ...d.c, held: Math.min(1, d.age / d.P.dur) }, null, d.x, d.y, d.z, null);
  m.fx('pull', p.id, d.x, d.y + 1, d.z, p.x, p.y + 1, p.z, 1);
  d.x = p.x + Math.sin(p.yaw) * 1.5;
  d.z = p.z + Math.cos(p.yaw) * 1.5;
  d.y = m.world.groundAt(d.x, d.z, p.y + 1);
  d.age = 0;
  m.fx('deploy', p.id, d.x, d.y, d.z, d.x, d.y, d.z, 2);
  return true;
}

// You and your shadow change places.
function tradePlaces(m, p, slot) {
  if (p.dash || p.sm & M_ROOT) return false;
  const d = m.deploys.findLast((q) => !q.dead && q.owner === p && q.c.slot === slot && q.P.swaps > (q.swapped || 0) && q.age > 0.4 && m.time - (q.swapT || -9) > 0.4);
  if (!d) return false;
  d.swapped = (d.swapped || 0) + 1;
  d.swapT = m.time;
  const { x, y, z } = p;
  m.teleport(p, d.x, d.y + 0.05, d.z, d.yaw);
  Object.assign(d, { x, y: m.world.groundAt(x, z, y + 1), z });
  m.fx('blink', p.id, x, y, z, p.x, p.y, p.z, 1);
  const c = { ...makeCtx(m, p, d.c.spec, d.c.mul, 0), from: null };
  if (d.P.swapDmg) for (const q of [p, d]) {
    m.fx('shadow_burst', p.id, q.x, q.y, q.z, q.x, q.y, q.z, 3.5);
    burst(m, subCtx({ ...c, cast: {} }, subParams({})), q.x, q.y, q.z, 3.5, d.P.swapDmg);
  }
  if (d.P.onSwap.length) runEffects(m, d.P.onSwap, c, null, p.x, p.y, p.z, null);
  return true;
}
// A shadow repeats an attack of its owner from where it stands, at the same aim point. Blades cut all around it.
function mirrored(m, c) {
  const { p } = c;
  for (const d of m.deploys) {
    if (d.dead || d.owner !== p || !d.P.mirror || (c.slot === 1 && !d.P.mirrorAll)) continue;
    const c2 = { ...c, from: d, mul: c.mul * d.P.mirror * d.c.mul, depth: 1, cast: {}, ox: d.x, oy: d.y + MUZZLE_HEIGHT, oz: d.z };
    let ex = c.ax - c2.ox;
    let ey = c.ay - c2.oy;
    let ez = c.az - c2.oz;
    const l = Math.hypot(ex, ey, ez);
    if (l > 0.5) [c2.dx, c2.dy, c2.dz] = [ex / l, ey / l, ez / l];
    d.yaw = Math.atan2(c2.dx, c2.dz);
    d.animSeq++;
    if (c.spec.kind === 'projectile') for (let b = 0; b < c.P.burst; b++) volley(m, c2);
    else if (c.spec.kind === 'melee') {
      m.fx('swing', p.id, d.x, d.y + 1, d.z, d.x + c2.dx * 2, d.y + 1, d.z + c2.dz * 2, 3);
      burst(m, c2, d.x, d.y, d.z, 3, c.P.dmg * c.P.hits);
    }
  }
}

// cast: shared by everything that belongs to one press; free: a second use that cost nothing; last: the last echo.
function execCast(m, p, spec, mul, depth, big = false, again = null, cast = {}, free = false, last = false) {
  const c = makeCtx(m, p, spec, mul, depth, cast);
  c.free = free;
  c.last = last;
  c.again = again;
  c.big = big;
  c.echo = depth > 0;
  if (depth === 0) cast.born = m.time;
  if (spec.kind !== 'stealth' && p.sm & M_STEALTH && spec.slot !== 2) reveal(m, p);
  const fx = c.P.fx || spec.K.fx;
  if (fx !== 'none') m.fx(fx, p.id, c.ox, c.oy, c.oz, c.ox + c.dx * 3, c.oy + c.dy * 3, c.oz + c.dz * 3, c.P.r || c.P.range || 1);
  if (c.P.onCast.length) runEffects(m, c.P.onCast, c, null, p.x, p.y, p.z, null);
  spec.K.cast(m, c);
  if (depth === 0 && c.slot < 2 && c.slot >= 0) mirrored(m, c);
}
// An attack out of hiding.
function reveal(m, p) {
  const h = p.hide; // what the hiding ability said about it
  if (h && h.ripen) {
    p.ambush = h.ambush += h.ripen * Math.min(h.dur, m.time - h.t);
    h.ripen = 0;
  }
  p.revealT = m.time;
  if (h && h.quiet > 0) {
    // not seen this time
    h.quiet--;
    p.ambushUntil = m.time + 1;
    m.after(0.35, () => p.sm & M_STEALTH && p.hide === h && (p.ambush = Math.max(p.ambush, h.ambush)));
    return;
  }
  p.hide = null;
  m.breakStealth(p);
}

export function makeCtx(m, p, spec, mul, depth, cast = {}) {
  const inp = p.input;
  const ox = p.x;
  const oy = p.y + MUZZLE_HEIGHT;
  const oz = p.z;
  let dx = inp.ax - ox;
  let dy = inp.ay - oy;
  let dz = inp.az - oz;
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d > 0.05) {
    dx /= d;
    dy /= d;
    dz /= d;
  } else {
    dx = Math.sin(p.yaw);
    dy = 0;
    dz = Math.cos(p.yaw);
  }
  const c = { p, spec, P: spec.P, slot: spec.slot, mul, depth, ox, oy, oz, dx, dy, dz, ax: inp.ax, ay: inp.ay, az: inp.az, deploy: false, cast };
  return c;
}

// Context for secondary damage: same owner and slot, other parameters.
export function subCtx(c, P, x = c.ox, y = c.oy, z = c.oz) {
  return { p: c.p, spec: c.spec, P, slot: c.slot, mul: c.mul, depth: c.depth + 1, ox: x, oy: y, oz: z, dx: c.dx, dy: c.dy, dz: c.dz, ax: c.ax, ay: c.ay, az: c.az, deploy: c.deploy, held: c.held, soak: c.soak, use: c.use, cast: c.cast, from: c.from };
}

// Point on the ground the caster is aiming at, limited by range and by walls in between.
const gt = { x: 0, y: 0, z: 0 };
export function groundTarget(m, c, range, full = false, dir = null, phase = false) {
  const p = c.p;
  let vx = c.ax - p.x;
  let vz = c.az - p.z;
  let d = Math.sqrt(vx * vx + vz * vz);
  if (d < 0.05) {
    vx = Math.sin(p.yaw);
    vz = Math.cos(p.yaw);
    d = 1;
    if (!full) range = 0;
  } else {
    vx /= d;
    vz /= d;
  }
  if (dir) {
    vx = dir.x;
    vz = dir.z;
  }
  let dist = full ? range : Math.min(d, range);
  const lim = m.world.half - 3;
  const ey = p.y + EYE_HEIGHT;
  for (let k = 0; k < 2; k++) {
    gt.x = clamp(p.x + vx * dist, -lim, lim);
    gt.z = clamp(p.z + vz * dist, -lim, lim);
    gt.y = m.world.groundAt(gt.x, gt.z, Math.max(p.y, c.ay) + 1);
    if (phase && keepInPit(p, gt)) gt.y = m.world.groundAt(gt.x, gt.z, 1e3);
    if (k === 1 || dist < 0.5 || phase) break;
    const rx = gt.x - p.x;
    const ry = gt.y + 1.2 - ey;
    const rz = gt.z - p.z;
    const rl = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
    const h = m.world.raycast(p.x, ey, p.z, rx / rl, ry / rl, rz / rl, rl, true);
    if (h < 0) break;
    dist = Math.max(0, (h / rl) * dist - 0.7);
  }
  return gt;
}

// ---- kinds -----------------------------------------------------------------------------------

export function castProjectile(m, c) {
  const P = c.P;
  for (let b = 0; b < P.burst; b++) {
    if (b === 0) volley(m, c);
    else {
      m.after(b * P.burstGap, () => {
        if (c.p.life !== LIFE.ALIVE) return;
        volley(m, { ...makeCtx(m, c.p, c.spec, c.mul, c.depth, c.cast), last: c.last });
      });
    }
  }
}
function volley(m, c) {
  const P = c.P;
  const n = P.count;
  const far = Math.sqrt((c.ax - c.ox) ** 2 + (c.ay - c.oy) ** 2 + (c.az - c.oz) ** 2);
  const send = (x, z, dx, dy, dz, dmg) => {
    const pr = spawnProjectile(m, c, P, x, c.oy, z, dx, dy, dz, dmg);
    if (P.dives) (pr.only = pointedAt(m, c.p, c)), m.fx('hawk_cry', c.p.id, pr.x, pr.y, pr.z, pr.x, pr.y, pr.z, 1);
    if (P.endAim === 'pass') pr.at = clamp(far, 3, P.range);
    else if (P.endAim) pr.left = clamp(far + 0.3 + (P.endAim === true ? 0 : P.endAim), 3, P.range);
    return pr;
  };
  if (P.cross && n > 1) {
    // side by side, meeting at a point ahead
    const D = clamp(P.cross > 0 ? P.cross : far, 4, P.range);
    const tx = c.ox + c.dx * D;
    const ty = c.oy + c.dy * D;
    const tz = c.oz + c.dz * D;
    const l = Math.hypot(c.dx, c.dz) || 1;
    for (let i = 0; i < n; i++) {
      const o = (i / (n - 1) - 0.5) * 2 * Math.min(1.5, D * 0.2);
      const x = c.ox + (c.dz / l) * o;
      const z = c.oz - (c.dx / l) * o;
      send(x, z, tx - x, ty - c.oy, tz - z, P.dmg);
    }
    if (P.onCross.length && m.world.los(c.ox, c.oy, c.oz, tx, ty, tz)) m.after(D / P.speed, () => runEffects(m, P.onCross, c, null, tx, ty - 1, tz, null));
  }
  if (P.wings) {
    // outer shots swing out and close in on the aim point from both sides
    const D = clamp(far, 5, P.range);
    for (let i = 1; i <= P.wings; i++) {
      for (const side of [-1, 1]) {
        const a = (side * i * P.wingSpread * DEG) / (2 * P.wings);
        const pr = send(c.ox, c.oz, c.dx * Math.cos(a) - c.dz * Math.sin(a), c.dy, c.dx * Math.sin(a) + c.dz * Math.cos(a), P.dmg * P.wingMul);
        pr.turn = (2 * P.speed * Math.sin(a)) / D;
        pr.turnT = (D * a) / (Math.sin(a) * P.speed);
      }
    }
  }
  if (P.cross && n > 1) return;
  for (let i = 0; i < n; i++) {
    let a = n > 1 ? (i / (n - 1) - 0.5) * P.spread * DEG : 0;
    let up = 0;
    if (P.scatter) {
      a += (m.rng.next() - 0.5) * P.scatter * DEG;
      up = (m.rng.next() - 0.5) * P.scatter * DEG * 0.6;
    }
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Gravity shots are lofted so that they come down at the aim point: the lower of the two angles that reach it.
    let loft = up;
    if (P.gravity) {
      const d = Math.min(P.range, Math.hypot(c.ax - c.ox, c.az - c.oz));
      const flat = Math.hypot(c.dx, c.dz) || 1e-6;
      // One with a fuse is meant for the ground below the aim point, even if the aim rests on a body or in the air.
      const h = P.fuse && d < P.range ? m.world.groundAt(c.ax, c.az, c.ay) + 0.2 - c.oy : (c.dy / flat) * d;
      const v2 = P.speed * P.speed;
      const root = v2 * v2 - P.gravity * (P.gravity * d * d + 2 * h * v2);
      if (d > 0.5) loft += Math.min(1, root > 0 ? (v2 - Math.sqrt(root)) / (P.gravity * d) : 1) * flat - c.dy;
    }
    send(c.ox, c.oz, c.dx * ca - c.dz * sa, c.dy + loft, c.dx * sa + c.dz * ca, P.dmg);
  }
}

export function castHitscan(m, c) {
  const P = c.P;
  for (let b = 0; b < P.burst; b++) {
    if (b === 0) shots(m, c);
    else m.after(b * P.burstGap, () => c.p.life === LIFE.ALIVE && shots(m, makeCtx(m, c.p, c.spec, c.mul, c.depth, c.cast)));
  }
}
// Rays of one shot or beam tick: a fan, or with `focus` several that start apart and meet at the aim point.
function rays(m, c, P) {
  const out = [];
  const far = clamp(Math.sqrt((c.ax - c.ox) ** 2 + (c.ay - c.oy) ** 2 + (c.az - c.oz) ** 2), 4, P.range);
  const l = Math.hypot(c.dx, c.dz) || 1;
  for (let i = 0; i < P.count; i++) {
    let { dx, dy, dz } = c;
    let x = c.ox;
    let z = c.oz;
    const k = P.count > 1 ? i / (P.count - 1) - 0.5 : 0;
    if (P.focus && k) {
      x += (c.dz / l) * k * 2 * P.focus;
      z -= (c.dx / l) * k * 2 * P.focus;
      dx = c.ox + c.dx * far - x;
      dy = c.dy * far;
      dz = c.oz + c.dz * far - z;
    } else if (P.scatter || k) {
      const a = k * P.spread * DEG + (m.rng.next() - 0.5) * (P.scatter || 0) * DEG;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const nx = dx * ca - dz * sa;
      dz = dx * sa + dz * ca;
      dx = nx;
      if (P.scatter) dy += (m.rng.next() - 0.5) * P.scatter * DEG * 0.6;
    }
    const n = Math.sqrt(dx * dx + dy * dy + dz * dz);
    out.push({ x, z, dx: dx / n, dy: dy / n, dz: dz / n });
  }
  return out;
}
function shots(m, c) {
  const P = c.P;
  for (const q of rays(m, c, P)) {
    const end = lineHit(m, c, q.x, c.oy, q.z, q.dx, q.dy, q.dz, P.range, P.r, P.pierce, P.dmg, 1);
    m.fx('tracer', c.p.id, q.x, c.oy, q.z, q.x + q.dx * end, c.oy + q.dy * end, q.z + q.dz * end, P.r);
    // on the first enemy struck, else where the ray stops
    const t = struck ? struck.t : end;
    const x = q.x + q.dx * t;
    const y = c.oy + q.dy * t;
    const z = q.z + q.dz * t;
    markSpot(m, c, x, z); // even if nothing happens there: a second use may ask for it
    if (P.onEnd.length) runEffects(m, P.onEnd, c, null, x, y, z, null);
  }
}
// Remembers where an ability last landed; c.spot = the previous one was there too, moments ago.
export function markSpot(m, c, x, z) {
  if (c.slot < 0 || c.depth > 0) return;
  const s = c.p.spots || (c.p.spots = []);
  const was = s[c.slot];
  // several rays or fireballs of one press are compared with the press before, not with each other
  const q = was && was.cast === c.cast ? was.prev : was;
  c.spot = !!q && m.time - q.t < 3 && Math.hypot(q.x - x, q.z - z) < 4;
  if (q !== was) return;
  if (was) was.prev = null;
  s[c.slot] = { x, z, t: m.time, cast: c.cast, prev: was };
}

// Damages enemies along a ray, nearest first. Returns how far it went; `struck` = the first enemy it hit.
let struck = null;
export function lineHit(m, c, ox, oy, oz, dx, dy, dz, range, r, pierce, dmg, proc) {
  const w = m.world.raycast(ox, oy, oz, dx, dy, dz, range);
  let len = w >= 0 ? w : range;
  if (c.p.human) r += 0.2; // humans aim at positions that are a little old
  const buf = m.grab();
  m.query(ox + dx * len * 0.5, oz + dz * len * 0.5, len * 0.5 + 2.5, buf);
  const found = [];
  for (let i = 0; i < buf.length; i++) {
    const u = buf[i];
    if (!isHostile(m, c.p, u)) continue;
    const t = raySphereCapsule(u, ox, oy, oz, dx, dy, dz, len, r);
    if (t >= 0) found.push({ u, t });
  }
  m.free(buf);
  found.sort((a, b) => a.t - b.t);
  const first = found[0] || null;
  for (let i = 0; i < found.length && i <= pierce; i++) {
    const { u, t } = found[i];
    hit(m, c, u, dmg * (1 + (c.P.pierceRamp || 0) * i), ox + dx * t, oy + dy * t, oz + dz * t, proc);
    if (i === pierce) len = t;
  }
  struck = first;
  return len;
}

// Distance along the ray at which it comes within r of the unit's upright capsule, or -1.
export function raySphereCapsule(u, ox, oy, oz, dx, dy, dz, len, r) {
  const R = u.radius + r;
  const hx = dx * dx + dz * dz;
  let t = 0;
  if (hx > 1e-6) t = ((u.x - ox) * dx + (u.z - oz) * dz) / hx;
  t = clamp(t, 0, len);
  const ex = ox + dx * t - u.x;
  const ez = oz + dz * t - u.z;
  const d2 = ex * ex + ez * ez;
  if (d2 > R * R) return -1;
  const y = oy + dy * t;
  if (y < u.y - r || y > u.y + u.height + r) {
    if (hx > 1e-3) return -1;
    // near-vertical ray
    if (oy < u.y || oy + dy * len > u.y + u.height) return -1;
  }
  return Math.max(0, t - Math.sqrt(Math.max(0, R * R - d2)) * 0.6);
}

function castMelee(m, c) {
  const P = c.P;
  if (P.lunge) m.impulse(c.p, c.dx * P.lunge, 0, c.dz * P.lunge);
  const { p } = c;
  let hits = P.hits;
  if (P.flurry && c.depth === 0) {
    const f = p.flurry && m.time - p.flurry.t < 2 ? p.flurry : (p.flurry = { n: 0, t: -9 });
    hits += f.n;
  }
  const wait = P.pounce && c.depth === 0 && pounce(m, c) ? 0.15 : 0;
  for (let h = 0; h < hits; h++) {
    if (h + wait === 0) strike(m, c, 0);
    else m.after(wait + h * P.hitGap, () => c.p.life === LIFE.ALIVE && strike(m, makeCtx(m, c.p, c.spec, c.mul, c.depth, c.cast), h));
  }
}
// Leaps at the enemy in front that is just out of reach.
function pounce(m, c) {
  const { p, P } = c;
  if (m.time < (p.pounceT || 0) || p.dash || p.sm & M_ROOT) return false;
  const l = Math.hypot(c.dx, c.dz) || 1;
  const buf = m.grab();
  m.query(p.x, p.z, P.range + P.pounce + 1, buf);
  let best = 1e9;
  let to = null;
  for (const u of buf) {
    if (!isHostile(m, p, u) || u.isDeploy || m.hiddenFrom(u, p)) continue;
    const ex = u.x - p.x;
    const ez = u.z - p.z;
    const d = Math.hypot(ex, ez);
    if (d - u.radius <= P.range) {
      to = null; // somebody is in reach already
      break;
    }
    if (d - u.radius > P.range + P.pounce || d >= best || (ex * c.dx + ez * c.dz) / (d * l) < 0.9 || !m.world.los(p.x, p.y + EYE_HEIGHT, p.z, u.x, u.y + 1, u.z)) continue;
    best = d;
    to = u;
  }
  m.free(buf);
  if (!to) return false;
  p.pounceT = m.time + 3;
  const go = (best - 1.6) / (best * 0.15);
  m.forceDash(p, (to.x - p.x) * go, 0, (to.z - p.z) * go, 0.15, false);
  m.fx('dash', p.id, p.x, p.y, p.z, to.x, to.y, to.z, 1);
  return true;
}
function strike(m, c, index) {
  const P = c.P;
  const p = c.p;
  const cone = c.spec.kind === 'cone';
  const buf = m.grab();
  m.query(p.x, p.z, P.range + 2, buf);
  const cos = Math.cos(Math.min(180, P.arc / 2) * DEG);
  const hl = Math.sqrt(c.dx * c.dx + c.dz * c.dz) || 1;
  const fx = c.dx / hl;
  const fz = c.dz / hl;
  let n = 0;
  for (let i = 0; i < buf.length; i++) {
    const u = buf[i];
    if (!isHostile(m, p, u)) continue;
    const ex = u.x - p.x;
    const ez = u.z - p.z;
    const ey = u.y + u.height * 0.5 - (p.y + 1);
    const d = Math.sqrt(ex * ex + ez * ez);
    if (d - u.radius > P.range) continue;
    if (d > u.radius + 0.7) {
      let dot;
      if (cone) {
        const l = Math.sqrt(d * d + ey * ey);
        dot = (ex * c.dx + ey * c.dy + ez * c.dz) / l;
      } else dot = (ex * fx + ez * fz) / d;
      // widen by the angle the body covers
      if (dot < cos - (u.radius / d) * 0.8) continue;
    }
    if (Math.abs(ey) > (cone ? P.range : 2.6 + u.height * 0.5)) continue;
    if (!m.world.los(p.x, p.y + EYE_HEIGHT, p.z, u.x, u.y + u.height * 0.6, u.z)) continue;
    hit(m, c, u, P.dmg, u.x, u.y + u.height * 0.5, u.z, 1);
    n++;
  }
  m.free(buf);
  if (P.flurry && n && index === 0 && c.depth === 0 && p.flurry) {
    p.flurry.n = Math.min(P.flurry, p.flurry.n + 1);
    p.flurry.t = m.time;
  }
  countMulti(m, c, n);
  if (P.onEnd.length) runEffects(m, P.onEnd, c, null, p.x + fx * P.range * 0.7, p.y, p.z + fz * P.range * 0.7, null);
}

function castPull(m, c) {
  const P = c.P;
  const buf = m.grab();
  m.query(c.p.x, c.p.z, P.range + 2, buf);
  const cos = Math.cos((P.arc / 2) * DEG);
  const l = Math.hypot(c.dx, c.dz) || 1;
  let n = 0;
  for (let i = 0; i < buf.length; i++) {
    const u = buf[i];
    if (!isHostile(m, c.p, u)) continue;
    const ex = u.x - c.ox;
    const ey = u.y + u.height * 0.5 - c.oy;
    const ez = u.z - c.oz;
    const d = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
    if (d - u.radius > P.range || (ex * c.dx + ey * c.dy + ez * c.dz) / d < cos - (u.radius / d) * 0.8) continue;
    if (!m.world.los(c.ox, c.oy, c.oz, u.x, u.y + u.height * 0.6, u.z)) continue;
    n++;
    m.fx('pull', c.p.id, u.x, u.y + 1, u.z, c.ox, c.oy, c.oz, 0.3); // (from where to where it goes)
    hit(m, c, u, P.dmg, u.x, u.y + 1, u.z, 1);
    const come = (v) => P.onArrive.length && runEffects(m, P.onArrive, c, v, v.x, v.y, v.z, null);
    if (P.gather > 0) dragTo(m, u, c.p.x + (c.dx / l) * P.gather, c.p.z + (c.dz / l) * P.gather, 0.4, come);
    else dragTo(m, u, c.p.x, c.p.z, P.stop, come);
  }
  m.free(buf);
  if (!n && P.onMiss.length) runEffects(m, P.onMiss, c, null, c.p.x, c.p.y, c.p.z, null);
  if (P.onEnd.length) runEffects(m, P.onEnd, c, null, c.p.x, c.p.y, c.p.z, null);
}

function castZone(m, c) {
  const P = c.P;
  const g = P.range > 0 ? groundTarget(m, c, P.range) : { x: c.p.x, y: c.p.y, z: c.p.z };
  const { x, z } = g;
  // Each cast burns on its own, but the free second use of one joins the fire of the first where they overlap.
  const keys = c.p.zoneKeys || (c.p.zoneKeys = []);
  const key = c.free && keys[c.slot] ? keys[c.slot] : c;
  keys[c.slot] = key;
  for (let i = 0; i < P.strikes; i++) {
    const put = () => {
      let px = x;
      let pz = z;
      if (P.withYou) {
        px = c.p.x;
        pz = c.p.z;
      }
      if (P.ring) {
        // evenly around the spot, the first one nearest to the caster
        const a = Math.atan2(c.p.x - x, c.p.z - z) + (i / P.strikes) * 6.283;
        px += Math.sin(a) * P.ring;
        pz += Math.cos(a) * P.ring;
      } else if (P.scatter && i > 0) {
        const a = m.rng.next() * 6.283;
        const r = Math.sqrt(m.rng.next()) * P.scatter;
        px += Math.cos(a) * r;
        pz += Math.sin(a) * r;
      }
      const q = spawnZone(m, c, P, px, m.world.heightAt(px, pz), pz);
      q.key = key;
      q.main = true;
      q.gx = px - x;
      q.gz = pz - z;
    };
    if (i === 0) put();
    else m.after(i * P.strikeGap, put);
  }
}

function castBeam(m, c) {
  c.p.channel = { c, left: c.P.dur, tick: 0, n: 0, used: 0, castT: m.time };
}
export function updateChannel(m, p, dt) {
  const ch = p.channel;
  const P = ch.c.P;
  ch.left -= dt;
  ch.tick -= dt;
  p.lastAttack = m.time;
  if (ch.tick <= 0 && ch.left > -dt) {
    // a primary beam cuts faster with attack speed, like any other primary
    ch.tick += ch.c.slot === 0 ? P.tick / (p.stats.haste * (1 + statusPower(p, 'swift'))) : P.tick;
    ch.used += P.tick;
    // a primary attacks anew with every tick, any other beam once a second
    if (ch.n && (ch.c.slot === 0 || m.time - ch.castT > 0.99)) ch.c.cast = {}, ch.castT = m.time;
    const c = makeCtx(m, p, ch.c.spec, ch.c.mul, ch.c.depth, ch.c.cast);
    // held as a primary, it counts as attacking again and again
    if (ch.c.slot === 0 && ch.n && P.onCast.length) runEffects(m, P.onCast, c, null, p.x, p.y, p.z, null);
    const k = 1 + P.rampUp * Math.min(1, (ch.n * P.tick) / P.dur);
    for (const q of rays(m, c, P)) {
      const end = lineHit(m, c, q.x, c.oy, q.z, q.dx, q.dy, q.dz, P.range, P.r, P.pierce, P.dmg * k, 1);
      const t = struck ? struck.t : end;
      ch.ex = q.x + q.dx * t;
      ch.ey = c.oy + q.dy * t;
      ch.ez = q.z + q.dz * t;
      m.fx(P.fx || 'beam', p.id, q.x, c.oy, q.z, q.x + q.dx * end, c.oy + q.dy * end, q.z + q.dz * end, P.r);
    }
    ch.n++;
    m.playAnim(p, P.anim || 'Cast', 0.3, true);
  }
  if (ch.left <= 0 || p.life !== LIFE.ALIVE || p.sm & M_STUN) {
    p.channel = null;
    // Letting go early gives back most of the cooldown that was not used. A free second use has none to give back.
    const rest = 1 - Math.min(1, ch.used / P.dur);
    const s = ch.c.slot;
    if (s > 0 && rest > 0.1 && ch.c.depth === 0 && !ch.c.free && p.cds[s] > 0) p.cds[s] = Math.max(0.01, p.cds[s] - effectiveCd(p, s) * rest * 0.8);
    if (ch.ex !== undefined) markSpot(m, ch.c, ch.ex, ch.ez);
    if (P.onEnd.length && ch.ex !== undefined) runEffects(m, P.onEnd, ch.c, null, ch.ex, ch.ey, ch.ez, null);
  }
}

function castChain(m, c) {
  const P = c.P;
  const buf = m.grab();
  m.query(c.p.x, c.p.z, P.range + 2, buf);
  let best = null;
  let bs = 0.8; // cosine: roughly 37 degrees around the crosshair
  for (let i = 0; i < buf.length; i++) {
    const u = buf[i];
    if (!isHostile(m, c.p, u) || m.hiddenFrom(u, c.p)) continue;
    const ex = u.x - c.ox;
    const ey = u.y + u.height * 0.5 - c.oy;
    const ez = u.z - c.oz;
    const d = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
    if (d > P.range) continue;
    const dot = (ex * c.dx + ey * c.dy + ez * c.dz) / d;
    if (dot > bs && m.world.los(c.ox, c.oy, c.oz, u.x, u.y + u.height * 0.6, u.z)) {
      bs = dot;
      best = u;
    }
  }
  m.free(buf);
  if (!best) {
    m.fx('chain', c.p.id, c.ox, c.oy, c.oz, c.ox + c.dx * P.range * 0.5, c.oy + c.dy * P.range * 0.5, c.oz + c.dz * P.range * 0.5, 0.2);
    return;
  }
  const end = chainFrom(m, c, best, c.ox, c.oy, c.oz, P.dmg, P.jumps, P.jumpR, P.falloff);
  if (P.onEnd.length) runEffects(m, P.onEnd, c, null, end.x, end.y, end.z, null);
}

// Lightning: hits `first`, then jumps to up to `jumps` further enemies. Returns the last enemy hit.
export function chainFrom(m, c, first, x, y, z, dmg, jumps, r, falloff, skip = null) {
  const seen = skip ? [skip, first] : [first];
  let cur = first;
  let n = 0;
  while (cur) {
    m.fx('chain', c.p.id, x, y, z, cur.x, cur.y + cur.height * 0.6, cur.z, 0.2);
    x = cur.x;
    y = cur.y + cur.height * 0.6;
    z = cur.z;
    hit(m, c, cur, dmg, x, y, z, 1);
    dmg *= falloff;
    if (n++ >= jumps) break;
    const nx = m.nearestHostile(c.p, x, y, z, r, seen) || (c.P.jumpBurn > 1 ? nearestBurning(m, c.p, x, y, z, r * c.P.jumpBurn, seen) : null);
    if (!nx) break;
    seen.push(nx);
    cur = nx;
  }
  return cur;
}

function nearestBurning(m, p, x, y, z, r, skip) {
  const buf = m.grab();
  m.query(x, z, r, buf);
  let best = null;
  let bd = r;
  for (const u of buf) {
    const d = Math.hypot(u.x - x, u.z - z);
    if (d < bd && !skip.includes(u) && isHostile(m, p, u) && hasStatus(u, 'burn') && u.life !== LIFE.DOWNED && !m.hiddenFrom(u, p) && m.world.los(x, y, z, u.x, u.y + u.height * 0.7, u.z)) [best, bd] = [u, d];
  }
  m.free(buf);
  return best;
}

function castNova(m, c) {
  const P = c.P;
  const p = c.p;
  const go = () => {
    if (p.life !== LIFE.ALIVE) return;
    m.fx(P.fx && P.fx !== 'none' ? P.fx : 'slam', p.id, p.x, p.y, p.z, p.x, p.y, p.z, P.r);
    burst(m, c, p.x, p.y, p.z, P.r, P.dmg);
    if (P.onEnd.length) runEffects(m, P.onEnd, c, null, p.x, p.y, p.z, null);
  };
  for (let i = 0; i < P.pulses; i++) {
    const t = P.delay + i * P.pulseGap;
    if (t <= 0) go();
    else m.after(t, go);
  }
}

// Damage everything hostile in a sphere that is not behind a wall. Returns the number of targets.
// skipIds: enemies the same projectile already struck. may: optional check per enemy (hit limits).
export function burst(m, c, x, y, z, r, dmg, skip = null, skipIds = null, may = null) {
  const buf = m.grab();
  m.query(x, z, r + 1.5, buf);
  let n = 0;
  for (let i = 0; i < buf.length; i++) {
    const u = buf[i];
    if (u === skip || !isHostile(m, c.p, u)) continue;
    const ex = u.x - x;
    const ez = u.z - z;
    const ey = Math.max(u.y - y, 0, y - (u.y + u.height));
    const rr = r + u.radius;
    if (ex * ex + ez * ez + ey * ey > rr * rr) continue;
    if (skipIds && skipIds.includes(u.id)) continue;
    if (!m.world.los(x, y + 0.9, z, u.x, u.y + u.height * 0.6, u.z)) continue;
    if (may && !may(u)) continue;
    hit(m, c, u, dmg, u.x, u.y + u.height * 0.5, u.z, 1, x, z);
    n++;
  }
  m.free(buf);
  countMulti(m, c, n);
  return n;
}

export function moveDir(c, dir) {
  const p = c.p;
  const inp = p.input;
  let x = c.dx;
  let z = c.dz;
  if (dir === 'back') {
    x = -x;
    z = -z;
  } else if (dir === 'move') {
    const mx = p.human ? inp.vx : inp.mx;
    const mz = p.human ? inp.vz : inp.mz;
    if (mx * mx + mz * mz > 0.2) {
      x = mx;
      z = mz;
    }
  }
  const l = Math.sqrt(x * x + z * z);
  if (l < 1e-4) return { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
  return { x: x / l, z: z / l };
}

// p: whoever is moved, usually the caster.
export function startMove(m, c, vx, vy, vz, dur, fly, leap, p = c.p) {
  const mid = m.forceDash(p, vx, vy, vz, dur, fly);
  p.dash = { c, t: 0, dur, vx, vz, allies: [], load: [], hitT: 0, turnT: 0, mid, ackT: p.human ? -1 : 0, leap, hits: [], lx: p.x, ly: p.y, lz: p.z, trail: 0, air: 0 };
}
// The echo of a movement ability does not move anyone again: it repeats the landing where its owner comes down.
function echoLanding(m, c) {
  const p = c.p;
  if (p.life !== LIFE.ALIVE) return;
  if (p.dash) return m.after(0.15, () => echoLanding(m, c));
  const P = c.P;
  if (P.r > 0) {
    m.fx('land', p.id, p.x, p.y, p.z, p.x, p.y, p.z, P.r);
    burst(m, c, p.x, p.y, p.z, P.r, P.landDmg);
  }
  if (P.onEnd.length) runEffects(m, P.onEnd, c, null, p.x, p.y, p.z, null);
}
function castDash(m, c) {
  const P = c.P;
  if (c.echo && c.p.dash) return echoLanding(m, c);
  const d = moveDir(c, P.dir);
  const v = P.dist / P.dur;
  for (const e of P.onEnd) if (e.both) runEffects(m, [{ ...e, withYou: false, key: e }], c, null, c.p.x, c.p.y, c.p.z, null);
  startMove(m, c, d.x * v, P.up, d.z * v, P.dur, P.up > 0 ? true : false, false);
}
function castLeap(m, c) {
  const P = c.P;
  const p = c.p;
  if (c.echo) return echoLanding(m, c);
  const ax = c.ax - p.x;
  const az = c.az - p.z;
  const d = moveDir(c, 'aim');
  let dist = P.dist;
  if (P.toAim) dist = clamp(Math.sqrt(ax * ax + az * az), 2, P.dist);
  const v = dist / P.dur;
  startMove(m, c, d.x * v, 14 * P.dur, d.z * v, P.dur, false, true);
  if (P.grab > 0) {
    const u = m.nearestHostile(p, p.x, p.y + 1, p.z, P.grab, [], false, true);
    if (u) {
      m.fx('pull', p.id, u.x, u.y + 1, u.z, p.x, p.y + 1, p.z, 0.3);
      dragTo(m, u, p.x + d.x * dist, p.z + d.z * dist, 1.2);
      c.carried = u.id;
    }
  }
}

// Runs after movement each tick: contact hits, trails, landing.
export function updateDash(m, p, dt) {
  const D = p.dash;
  const c = D.c;
  const P = c.P;
  D.t += dt;
  if (p.life !== LIFE.ALIVE) {
    p.dash = null;
    return;
  }
  const mx = p.x - D.lx;
  const mz = p.z - D.lz;
  const len = Math.sqrt(mx * mx + mz * mz);
  let stop = false;
  if (P.hitR > 0 && (P.dmg > 0 || P.onHit.length) && len > 0.01) {
    const buf = m.grab();
    m.query((p.x + D.lx) / 2, (p.z + D.lz) / 2, len / 2 + P.hitR + 1.5, buf);
    for (let i = 0; i < buf.length; i++) {
      const u = buf[i];
      if (!isHostile(m, p, u) || D.hits.includes(u.id)) continue;
      if (raySphereCapsule(u, D.lx, D.ly + 0.9, D.lz, mx / len, 0, mz / len, len, P.hitR) < 0) continue;
      D.hits.push(u.id);
      hit(m, c, u, P.dmg, u.x, u.y + 1, u.z, 1);
      if (P.carry > 0 && !u.isDeploy && !u.boss && D.hits.length <= P.carry) carry(m, c, u, D);
      countMulti(m, c, D.hits.length);
      if (P.stopOnHit && !P.carry) stop = true;
    }
    m.free(buf);
  }
  if (P.rehit > 0 && (D.hitT += dt) >= P.rehit) {
    D.hitT = 0;
    if (c.cast.moved) c.cast.moved.clear(); // may be shoved again as well
    D.hits = D.load.map((u) => u.id);
    // those carried along are battered in the same rhythm
    for (const u of D.load) if (!u.dead && (!u.isPlayer || u.life === LIFE.ALIVE)) hit(m, c, u, P.dmg, u.x, u.y + 1, u.z, 1);
  }
  if (P.onAlly.length) {
    for (const u of m.teams[p.team].members) {
      if (u === p || u.life !== LIFE.ALIVE || D.allies.includes(u.id) || Math.hypot(u.x - p.x, u.z - p.z) > 3) continue;
      D.allies.push(u.id);
      runEffects(m, P.onAlly, { ...c, p: u, owner: p }, null, u.x, u.y, u.z, null);
    }
  }
  if (P.trail) {
    D.trail -= len;
    if (D.trail <= 0) {
      D.trail = 2.5;
      spawnZone(m, subCtx(c, P.trail.P, p.x, p.y, p.z), P.trail, p.x, m.world.groundAt(p.x, p.z, p.y), p.z);
    }
  }
  D.lx = p.x;
  D.ly = p.y;
  D.lz = p.z;
  // Humans move themselves: wait for their acknowledgement (or give up after half a second).
  if (D.ackT < 0) {
    if (p.ackedMove >= D.mid || D.t > 0.5) D.ackT = D.t;
    else return;
  }
  const el = D.t - D.ackT;
  if (P.steer > 0 && (D.turnT += dt) >= 0.15 && D.dur - el > 0.1) {
    D.turnT = 0;
    steer(m, p, D, P, el);
  }
  const landed = D.leap ? el > D.dur * 0.5 && (p.grounded || el > D.dur + 1.2) : el >= D.dur;
  if (!landed && !stop) return;
  p.dash = null;
  markSpot(m, c, p.x, p.z);
  if (stop) m.forceDash(p, 0, 0, 0, 0.05, false);
  if (P.r > 0) {
    m.fx('land', p.id, p.x, p.y, p.z, p.x, p.y, p.z, P.r);
    burst(m, c, p.x, p.y, p.z, P.r, P.landDmg);
  }
  if (P.onEnd.length) runEffects(m, P.onEnd, c, null, p.x, p.y, p.z, null);
}

// Takes an enemy along to the end of the dash. onArrive runs there; c.wall says whether they were rammed into something.
function carry(m, c, u, D) {
  const el = D.ackT < 0 ? 0 : D.t - D.ackT;
  const left = Math.max(0.05, D.dur - el);
  const vx = D.vx;
  const vz = D.vz;
  shove(m, u, vx, vz, left);
  D.load.push(u);
  m.after(left, () => {
    if (u.dead || (u.isPlayer && u.life !== LIFE.ALIVE)) return;
    c.wall = wallNear(m, u, vx, vz, 1.2);
    if (c.P.onArrive.length) runEffects(m, c.P.onArrive, c, u, u.x, u.y, u.z, null);
  });
}
// Bends a running dash towards where its owner is aiming.
function steer(m, p, D, P, el) {
  const v = Math.hypot(D.vx, D.vz);
  const want = Math.atan2(p.input.ax - p.x, p.input.az - p.z);
  const now = Math.atan2(D.vx, D.vz);
  let da = want - now;
  da = Math.atan2(Math.sin(da), Math.cos(da));
  const a = now + clamp(da, -P.steer * 0.15, P.steer * 0.15);
  D.vx = Math.sin(a) * v;
  D.vz = Math.cos(a) * v;
  m.forceDash(p, D.vx, 0, D.vz, D.dur - el, false);
  for (const u of D.load) if (!u.dead && (!u.isPlayer || u.life === LIFE.ALIVE)) shove(m, u, D.vx, D.vz, D.dur - el);
}

// Where a blink with `to` or `behind` goes: { x, y, z, u: the enemy it ends behind }, or null for the aim point.
function stepTarget(m, c) {
  const { p, P } = c;
  const behind = (u) => {
    const q = behindSpot(m, u, 0.9);
    return q && { ...q, u };
  };
  if (P.to) {
    let best = null;
    for (const list of [m.players, m.monsters]) for (const u of list) if (isHostile(m, p, u) && !u.dead && u.life !== LIFE.DOWNED && marksOn(m, p, u, P.to) > 0) best = u;
    if (best) return behind(best) || { x: best.x, y: best.y, z: best.z, u: best };
    const s = p.spots && p.spots[c.slot];
    return s && m.time - s.t < 6 ? { x: s.x, z: s.z, y: m.world.groundAt(s.x, s.z, p.y + 6), u: null } : null;
  }
  if (!P.behind) return null;
  const buf = m.grab();
  m.query(p.x, p.z, P.range + 3, buf);
  let best = null;
  let bs = P.behind;
  const l = Math.sqrt(c.dx * c.dx + c.dz * c.dz) || 1;
  for (const u of buf) {
    if (!isHostile(m, p, u) || u.isDeploy || u.life === LIFE.DOWNED || m.hiddenFrom(u, p)) continue;
    const ex = u.x - p.x;
    const ez = u.z - p.z;
    const d = Math.hypot(ex, ez);
    if (d > P.range + 1) continue;
    // beside the line of aim, or beside the aim point if that is nearer
    const t = (ex * c.dx + ez * c.dz) / l;
    const far = Math.hypot(c.ax - p.x, c.az - p.z);
    const s = Math.min(t > 0 && t < far + 2 ? Math.abs(ex * c.dz - ez * c.dx) / l : 99, Math.hypot(u.x - c.ax, u.z - c.az)) - u.radius + Math.hypot(u.x - c.ax, u.z - c.az) * 0.05;
    if (s >= bs || !m.world.los(p.x, p.y + EYE_HEIGHT, p.z, u.x, u.y + u.height * 0.7, u.z)) continue;
    bs = s;
    best = u;
  }
  m.free(buf);
  return best && behind(best);
}

export function castBlink(m, c) {
  const P = c.P;
  const p = c.p;
  // `back`: return to where the first step of a pair began
  const home = P.back && p.stepFrom && m.time - p.stepFrom.t < 6 ? p.stepFrom : null;
  p.stepFrom = { x: p.x, y: p.y, z: p.z, t: m.time };
  const load = P.take > 0 && !home ? m.nearestHostile(p, p.x, p.y + 1, p.z, P.take, [], false, true) : null;
  const prey = home || load ? null : stepTarget(m, c);
  const g = home || prey || groundTarget(m, c, P.range, !P.toAim, P.dir === 'move' ? moveDir(c, 'move') : null, P.phase);
  const pos = { x: g.x, z: g.z };
  m.world.collideCircle(pos, 0.55, g.y + 0.1, 1.8);
  const fx = p.x;
  const fy = p.y;
  const fz = p.z;
  const y = m.world.groundAt(pos.x, pos.z, g.y + 1) + 0.05;
  // behind somebody: you look at them, not away from them
  m.teleport(p, pos.x, y, pos.z, prey && prey.u ? Math.atan2(prey.u.x - pos.x, prey.u.z - pos.z) : undefined);
  m.fx('blink', p.id, fx, fy, fz, p.x, p.y, p.z, 1);
  if (P.cut > 0) {
    const vx = p.x - fx;
    const vz = p.z - fz;
    const l = Math.hypot(vx, vz);
    if (l > 0.5) {
      const c2 = subCtx(c, P);
      c2.depth = c.depth;
      m.fx('chain', p.id, fx, fy + 1, fz, p.x, p.y + 1, p.z, 0.3);
      lineHit(m, c2, fx, fy + 1, fz, vx / l, (p.y - fy) / l, vz / l, l, 0.9, 50, P.cut, 1);
    }
  }
  if (load && !load.boss) {
    // brought along, in front of you
    const q = { x: p.x + c.dx * 1.6, z: p.z + c.dz * 1.6 };
    m.world.collideCircle(q, load.radius, p.y + 0.1, load.height);
    const at = m.world.groundAt(q.x, q.z, p.y + 1) + 0.05;
    const away = Math.atan2(q.x - p.x, q.z - p.z); // it ends up with its back to you
    if (load.isPlayer) {
      load.dash = null;
      m.teleport(load, q.x, at, q.z, away);
    } else Object.assign(load, { x: q.x, y: at, z: q.z, yaw: away });
    m.fx('blink', p.id, fx, fy, fz, q.x, at, q.z, 1);
    c.carried = load.id;
    if (P.onArrive.length) runEffects(m, P.onArrive, c, load, load.x, load.y + 1, load.z, null);
  } else if (prey && prey.u && P.onArrive.length) runEffects(m, P.onArrive, c, prey.u, prey.u.x, prey.u.y + 1, prey.u.z, null);
  if (P.r > 0) burst(m, c, p.x, p.y, p.z, P.r, P.dmg);
  if (P.onEnd.length) runEffects(m, P.onEnd, c, null, p.x, p.y, p.z, null);
}

function castBuff(m, c) {
  const p = c.p;
  // Casting it again replaces the running one; an echo (Echo Bell) burns next to it.
  if (c.echo && !c.P.dps && !c.P.endDmg && c.P.r === 0) {
    // nothing that could burn twice: the echo makes the running one last longer
    const a = p.auras.find((q) => !q.e && q.c.spec.id === c.spec.id);
    if (a) {
      const more = c.P.dur * c.mul;
      a.left += more;
      for (const id of ['swift', 'haste']) if (hasStatus(p, id) && p.st[STATUS_IDS.indexOf(id)].slot === c.slot) p.st[STATUS_IDS.indexOf(id)].t = Math.max(p.st[STATUS_IDS.indexOf(id)].t, a.left);
      return;
    }
  }
  if (!c.echo) for (let i = 0; i < p.auras.length; i++) if (!p.auras[i].e && !p.auras[i].c.echo && p.auras[i].c.spec.id === c.spec.id) p.auras.splice(i--, 1);
  p.auras.push({ c, left: c.P.dur, tick: 0, t: 0, soak: 0, e: null });
}
export function updateAuras(m, p, dt) {
  for (let i = 0; i < p.auras.length; i++) {
    const a = p.auras[i];
    if (a.e) {
      if (updateAttached(m, p, a, dt)) p.auras.splice(p.auras.indexOf(a), 1), i--;
      continue;
    }
    a.left -= dt;
    a.tick -= dt;
    a.t += dt;
    if (a.tick <= 1e-6 && a.left > -dt) {
      a.tick += a.c.P.pulse;
      auraTick(m, p, a);
    }
    if (a.left <= 1e-6) {
      const at = p.auras.indexOf(a);
      if (at >= 0) p.auras.splice(at, 1), i = at - 1;
      endAura(m, p, a);
    }
  }
}

// One pulse of a zone / aura: damage and effects for enemies, healing and effects for allies.
// key + stack: overlapping areas with the same key affect one unit at most `stack` times per tick.
export function areaTick(m, c, x, y, z, r, tick, dps, heal, pull, onTick, onAlly, key = null, stack = 1, aura = null, core = 0) {
  const buf = m.grab();
  m.query(x, z, r + 1.5, buf);
  const ct = onTick.length ? { ...c, aura, cast: {} } : c; // for `every` each tick counts
  if (onTick.some((e) => e.one)) pickOne(m, c, onTick, buf, x, z, r);
  for (let i = 0; i < buf.length; i++) {
    const u = buf[i];
    const ex = u.x - x;
    const ez = u.z - z;
    const rr = r + u.radius * 0.6;
    if (ex * ex + ez * ez > rr * rr || u.y > y + 5 || u.y + u.height < y - 4) continue;
    if (key && !mayTick(m, key, stack, c.p, u, tick)) continue;
    if (isHostile(m, c.p, u)) {
      if (dps > 0) {
        const hot = core && ex * ex + ez * ez < r * r * (core >= 1 ? 0.36 : 0.16) ? 1 + core : 1;
        hit(m, c, u, dps * tick * hot, u.x, u.y + 1, u.z, 0.25, x, z, true);
        if (c.cast && c.cast.flat) flatHit(m, c, u);
      }
      if (pull) pullTo(m, u, x, z, pull);
      if (onTick.length) runEffects(m, onTick, ct, u, u.x, u.y, u.z, null);
    } else if (u.team === c.p.team && u.isPlayer && u.life === LIFE.ALIVE) {
      if (heal > 0) healUnit(m, u, heal * tick * c.p.dmg * c.mul, c.p, c.slot);
      if (onAlly.length) runEffects(m, onAlly, { ...c, p: u, owner: c.p }, null, u.x, u.y, u.z, null);
    }
  }
  m.free(buf);
}

function castStealth(m, c) {
  const p = c.p;
  if (c.echo) {
    // A copy waits until the first Vanish is over (and its ambush spent), then hides its owner again for a shorter time.
    if (p.life !== LIFE.ALIVE) return;
    if (p.sm & M_STEALTH || m.time - p.stealthEnd < 0.6) return m.after(0.1, () => castStealth(m, c));
  }
  const dur = c.P.dur * (c.echo ? Math.min(1, c.mul) : 1);
  applyStatus(m, p, 'stealth', dur, 0, p, c.slot);
  if (c.P.haste) applyStatus(m, p, 'haste', dur, c.P.haste, p, c.slot);
  p.ambush = c.P.ambush * (c.echo ? Math.min(1, c.mul) : 1);
  p.hideT = m.time;
  p.hide = { t: m.time, dur, ripen: c.P.ripen, quiet: c.P.quiet, ambush: p.ambush };
  castBuff(m, c);
}

function castHeal(m, c) {
  const P = c.P;
  const p = c.p;
  const give = (u) => {
    if (P.heal || P.healPct) {
      const amount = P.heal * p.dmg * c.mul + P.healPct * u.maxHp;
      if (P.dur > 0) applyStatus(m, u, 'regen', P.dur, amount / P.dur / p.dmg, p, c.slot);
      else healUnit(m, u, amount, p, c.slot);
    }
    if (P.onAlly.length) runEffects(m, P.onAlly, { ...c, p: u, owner: p }, null, u.x, u.y, u.z, null);
    m.fx('heal', p.id, p.x, p.y + 1, p.z, u.x, u.y + 1, u.z, 1);
  };
  if (P.range > 0) {
    let best = p;
    let bs = 0.85;
    for (const u of m.teams[p.team].members) {
      if (u === p || u.life !== LIFE.ALIVE) continue;
      const ex = u.x - c.ox;
      const ey = u.y + 1 - c.oy;
      const ez = u.z - c.oz;
      const d = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
      const dot = (ex * c.dx + ey * c.dy + ez * c.dz) / d;
      if (d <= P.range && dot > bs) {
        bs = dot;
        best = u;
      }
    }
    give(best);
  } else {
    for (const u of m.teams[p.team].members) {
      if (u.life !== LIFE.ALIVE) continue;
      if (u === p || Math.hypot(u.x - p.x, u.z - p.z) <= P.r) give(u);
    }
  }
}

function castDeploy(m, c) {
  const P = c.P;
  const g = groundTarget(m, c, P.range);
  const { x, z } = g;
  for (let i = 0; i < P.count; i++) {
    const a = (i / P.count) * 6.283;
    const off = i === 0 && !c.echo ? 0 : 1.8;
    const px = x + Math.cos(a) * off;
    const pz = z + Math.sin(a) * off;
    spawnDeploy(m, c, P, px, m.world.groundAt(px, pz, c.p.y + 1), pz);
  }
}

// ---- effects ---------------------------------------------------------------------------------

function condOk(m, e, c, tgt, info, cond = e.if) {
  const p = c.p;
  if (e.and && cond !== e.and && !condOk(m, e, c, tgt, info, e.and)) return false;
  switch (cond) {
    case '': return true;
    case 'back': return !!c.back;
    case 'finisher': return !!c.big;
    case 'last': return !!c.last;
    case 'close': return !!tgt && Math.hypot(tgt.x - p.x, tgt.z - p.z) <= 5 + tgt.radius;
    case 'behind': return !!tgt && isBehind(m, c, tgt);
    case 'front': return !!tgt && !isBehind(m, c, tgt);
    case 'patient': return !!(c.cast && c.cast.patient);
    case 'ambush': return !!(c.cast && c.cast.amb) && (!tgt || c.cast.amb.id === tgt.id);
    case 'fresh': return !!info && !!info.fresh;
    case 'hurt': return m.time - p.lastHurt < 0.6;
    case 'alone': return !m.nearestHostile(p, p.x, p.y + 1, p.z, 6, m.players.concat(m.monsters).filter((u) => u.id === c.carried));
    case 'calm': return m.time - p.lastAttack >= 1;
    case 'laced': return !!tgt && hasStatus(tgt, 'poison') && tgt.st[STATUS_IDS.indexOf('poison')].n >= 5;
    case 'miss': return !tgt && !c.met;
    case 'flown': return !tgt && !!c.met;
    case 'missAll': return !tgt && !(c.cast && c.cast.struck);
    case 'unspent': return (p.revealT ?? -99) < ((c.cast && c.cast.born) || 0);
    case 'far': return !!tgt && Math.hypot(tgt.x - p.x, tgt.z - p.z) >= 25;
    case 'still': return p.vx * p.vx + p.vz * p.vz < 1;
    case 'direct': return !!info && !info.dot;
    case 'spot': return !!c.spot;
    case 'wall': return !!c.wall;
    case 'open': return !c.wall;
    case 'carried': return !!tgt && c.carried === tgt.id;
    case 'loose': return !tgt || c.carried !== tgt.id;
    case 'solo': return !friendNear(m, p, 14);
    case 'company': return friendNear(m, p, 9);
    case 'low': return !!tgt && tgt.hp < tgt.maxHp * 0.35;
    case 'full': return !!tgt && tgt.hp > tgt.maxHp * 0.9;
    case 'selfLow': return p.hp < p.maxHp * 0.4;
    case 'barrier': return p.barrier > 0;
    case 'lone': return !!tgt && !m.nearestHostile(p, tgt.x, tgt.y + 1, tgt.z, 8, [tgt], false, true);
    case 'player': return !!tgt && !!tgt.isPlayer;
    case 'monster': return !!tgt && !!tgt.isMonster;
    case 'downed': return !!tgt && !!tgt.isPlayer && tgt.life !== LIFE.ALIVE;
    case 'crit': return !!info && !!info.crit;
    case 'air': return !p.grounded;
    case 'half': {
      // the first time an enemy is met below half health; forgotten once it recovers
      if (!tgt) return false;
      const done = e.done || (e.done = new Set());
      if (tgt.hp > tgt.maxHp * 0.5) return void done.delete(tgt.id);
      return tgt.hp > 0 && !done.has(tgt.id) && !!done.add(tgt.id);
    }
    default:
      if (cond.startsWith('self:')) return hasStatus(p, cond.slice(5));
      if (cond.startsWith('mark:')) return !!tgt && marksOn(m, c.owner || p, tgt, cond.slice(5)) > 0;
      return !!tgt && hadStatus(tgt, cond);
  }
}
function friendNear(m, p, r) {
  return p.isPlayer && m.teams[p.team].members.some((u) => u !== p && u.life === LIFE.ALIVE && Math.hypot(u.x - p.x, u.z - p.z) <= r);
}
// Bookkeeping of `per`, `tcd` and `cap` for one target: { n: triggers, t: last trigger, k: hits, kt: since }.
function entry(m, e, id) {
  const by = e.by || (e.by = new Map());
  let q = by.get(id);
  if (!q) {
    if (by.size > 80) by.clear();
    by.set(id, (q = { n: 0, t: -1e9, k: 0, kt: -1e9 }));
  }
  return q;
}
// At most `cap` hits of this effect on one enemy within a second.
function capped(m, e) {
  if (!e.cap) return null;
  return (u) => {
    const q = entry(m, e, u.id);
    if (m.time - q.kt >= 1) {
      q.kt = m.time;
      q.k = 0;
    }
    return ++q.k <= e.cap;
  };
}
// How far a scaled effect has grown, 0 to 1.
function grown(m, e, c, tgt) {
  const p = c.p;
  switch (e.scale) {
    case 'soak': return c.soak || 0;
    case 'held': return c.held === undefined ? 1 : c.held;
    case 'barrier': return Math.min(1, p.barrier / (p.maxHp * 0.4));
    case 'missing': return 1 - p.hp / p.maxHp;
    case 'far': return tgt ? Math.min(1, Math.hypot(tgt.x - p.x, tgt.z - p.z) / 40) : 0;
    case 'hits': return Math.min(1, (c.nHit || 0) / 3);
    case 'burning': return clamp((burningNear(m, p, 40) - 1) / 3, 0, 1);
    default: return 0;
  }
}

// How often this effect has come up for one press of the button (and one enemy), this time included.
function tally(c, e, what, tgt) {
  if (!c.cast) return 1;
  const all = c.cast[what] || (c.cast[what] = new Map());
  let by = all.get(e);
  if (!by) all.set(e, (by = new Map()));
  const id = tgt ? tgt.id : 0;
  const n = (by.get(id) || 0) + 1;
  by.set(id, n);
  return n;
}
// `one`: the enemy of an area that such effects are for. Whoever its owner hit last; else it stays with the one it has;
// else the one nearest to the middle.
function pickOne(m, c, list, buf, x, z, r) {
  const p = c.owner || c.p;
  let best = null;
  let bs = 1e9;
  const now = list.find((e) => e.one).who;
  for (const u of buf) {
    if (!isHostile(m, p, u) || u.isDeploy || (u.isPlayer && u.life !== LIFE.ALIVE)) continue;
    const d = Math.hypot(u.x - x, u.z - z);
    if (d > r + u.radius * 0.6) continue;
    const s = u === p.lastFoe && m.time - p.lastFoeT < 4 ? -2 : u.id === now ? -1 : d;
    if (s < bs) bs = s, best = u;
  }
  for (const e of list) if (e.one) e.who = best ? best.id : -1;
}

const MAX_DEPTH = 3;

// Runs a compiled effect list. tgt = enemy involved (or null), (x, y, z) = where it happened.
export function runEffects(m, list, c, tgt, x, y, z, info) {
  if (c.depth > MAX_DEPTH) return;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!condOk(m, e, c, tgt, info)) continue;
    if (e.use && !(tgt && marksOn(m, c.owner || c.p, tgt, e.use) > 0)) continue;
    const q = tgt && (e.per || e.tcd) ? entry(m, e, tgt.id) : null;
    if (q && e.tcd && m.time - q.t < e.tcd - 1e-3) continue;
    if (e.one && tgt && e.who !== tgt.id) continue; // chosen by pickOne
    if (e.card && tgt && c.card) { // Blackjack: each card counts once per enemy, however many pieces of it hit
      const by = entry(m, e, tgt.id);
      if (by.card === c.card.uid && m.time - by.cardT < 1) continue;
      by.card = c.card.uid;
      by.cardT = m.time;
    }
    if (e.every && tally(c, e, 'every', tgt) > 1) continue; // one press counts once per enemy
    if (e.every && (q && e.per ? ++q.n : ++e.seen) % e.every !== 0) continue;
    if (e.icd && m.time - e.last < e.icd - 1e-3 && !(e.all && m.time === e.last)) continue;
    if (e.atOnce && (e.maxT === m.time ? ++e.maxN : ((e.maxT = m.time), (e.maxN = 1))) > e.atOnce) continue;
    if (e.perCast && tally(c, e, 'perCast', e.per ? tgt : null) > e.perCast) continue;
    if (e.foes && tgt && c.cast && (tally(c, e, 'foe', tgt) > 1 || c.cast.foe.get(e).size > e.foes)) continue;
    if (e.chance < 1 && !m.rng.chance(e.chance)) continue;
    e.last = m.time;
    if (q) q.t = m.time;
    if (e.use) takeMarks(m, c.owner || c.p, tgt, e.use, 1);
    const k = e.scale ? 1 + (e.top - 1) * grown(m, e, c, tgt) : 1;
    const c2 = k === 1 ? c : { ...c, mul: c.mul * k };
    if (e.at === 'self') runEffect(m, e, c2, tgt, c.p.x, c.p.y, c.p.z, k, info);
    else runEffect(m, e, c2, tgt, x, y, z, k, info);
  }
}

function allies(m, p, r, fn) {
  if (!(r > 0) || !p.isPlayer) return fn(p);
  for (const u of m.teams[p.team].members) {
    if (u.life === LIFE.ALIVE && (u === p || Math.hypot(u.x - p.x, u.z - p.z) <= r)) fn(u);
  }
}

// How long an effect lasts: its own `dur`, or as long as the ability itself (dur 0).
const lasting = (e, c) => e.dur || c.spec?.P.dur || c.P.dur || 1;

// A repeat (Echo Bell and the like) heals and protects as much weaker as it strikes.
const faint = (c) => (c.echo ? Math.min(1, c.mul) : 1);

// k = what `scale` made of it: more damage, healing or barrier; a stronger status, or a longer one if no power is given.
function runEffect(m, e, c, tgt, x, y, z, k = 1, info = null) {
  const p = c.p;
  const src = c.owner || p; // aura effects run "as" the ally but are credited to the owner
  switch (e.do) {
    case 'status':
      if (!tgt) break;
      if (e.orDmg && tgt.isPlayer && m.time - tgt.ccTime <= 5 && e.dur * Math.pow(0.5, tgt.ccCount) < 0.2) {
        hit(m, subCtx(c, e.P, x, y, z), tgt, e.orDmg, x, y, z, 0);
        break;
      }
      applyStatus(m, tgt, e.id, e.power < 0 ? lasting(e, c) * k : lasting(e, c), e.power, src, c.slot, c.mul);
      if ((e.leech || e.toll) && tgt.st) { // turrets and shadows carry no statuses
        const s = tgt.st[STATUS_IDS.indexOf(e.id)];
        s.leech = Math.max(s.leech || 0, e.leech);
        s.toll = Math.max(s.toll || 0, e.toll);
      }
      if (e.id === 'burn' && p.isPlayer && c.slot >= 0) addMarks(m, p, tgt, `lit${c.slot}`, 1, 1, lasting(e, c)); // which abilities lit it: see bonusCross
      break;
    case 'dmg':
      if (tgt) hit(m, subCtx(c, e.P, x, y, z), tgt, e.dmg, x, y, z, 0);
      break;
    case 'knock':
      if (!tgt) break;
      if (e.wallDmg && wallNear(m, tgt, tgt.x - p.x, tgt.z - p.z, Math.max(3, pushLength(e.v, e.up)))) hit(m, subCtx(c, e.P, x, y, z), tgt, e.wallDmg, x, y, z, 0);
      {
        const f = force(m, c, tgt, false, e.v, e.up);
        if (f) knock(m, tgt, p.x, p.z, f.v, f.up);
      }
      break;
    case 'drag':
      if (tgt) dragTo(m, tgt, p.x, p.z, e.stop, (u) => e.onArrive.length && runEffects(m, e.onArrive, c, u, u.x, u.y, u.z, null));
      break;
    case 'halt':
      if (tgt && !tgt.isDeploy && (tgt.dash || tgt.dashT > 0)) shove(m, tgt, 0, 0, 0.05);
      break;
    case 'hush':
      if (!tgt || tgt.isDeploy) break;
      if (tgt.isMonster) applyStatus(m, tgt, 'stun', e.dur / 3, 0, src, c.slot);
      tgt.hushT = Math.max(tgt.hushT || 0, m.time + e.dur);
      m.fx('interrupt', tgt.id, tgt.x, tgt.y + 2, tgt.z, tgt.x, tgt.y + 2, tgt.z, 1);
      break;
    case 'flank': {
      const q = tgt && !(p.sm & M_ROOT) && !p.dash && Math.hypot(tgt.x - p.x, tgt.z - p.z) < 9 ? behindSpot(m, e.through ? { x: tgt.x, y: tgt.y, z: tgt.z, radius: tgt.radius, yaw: Math.atan2(p.x - tgt.x, p.z - tgt.z) } : tgt, e.gap) : null;
      if (!q) break;
      const from = { x: p.x, y: p.y, z: p.z };
      m.teleport(p, q.x, q.y + 0.05, q.z, Math.atan2(tgt.x - q.x, tgt.z - q.z));
      m.fx('blink', p.id, from.x, from.y, from.z, p.x, p.y, p.z, 1);
      if (e.open && !marksOn(m, p, tgt, 'openback')) addMarks(m, p, tgt, 'openback', 1, 1, e.open);
      break;
    }
    case 'tear': {
      const buf = m.grab();
      m.query(p.x, p.z, e.r, buf);
      for (const u of buf) {
        const n = isHostile(m, p, u) ? marksOn(m, src, u, e.id) : 0;
        if (!n) continue;
        takeMarks(m, src, u, e.id);
        m.fx('pull', p.id, u.x, u.y + 1, u.z, p.x, p.y + 1, p.z, 0.4);
        hit(m, subCtx(c, e.P, p.x, p.y + 1, p.z), u, e.dmg * n, u.x, u.y + 1, u.z, 0);
        const f = e.pull ? force(m, c, u, true, e.pull, 0) : null;
        if (f) pullTo(m, u, p.x, p.z, f.v);
      }
      m.free(buf);
      break;
    }
    case 'ready':
      if (p.castAt) p.castAt[e.slot] = Math.min(p.castAt[e.slot], m.time - (p.specs[e.slot]?.P.patient?.after ?? 0)); // no more than that: `late` has to be waited for
      break;
    case 'ground':
      if (tgt) tgt.heavyT = Math.max(tgt.heavyT || 0, m.time + e.dur);
      break;
    case 'strip':
      if (tgt) stripBarrier(m, p, tgt, e.frac, e.keep);
      break;
    case 'mark':
      if (tgt && addMarks(m, src, tgt, e.id, e.n, e.max, e.dur) >= e.max && e.full.length) {
        takeMarks(m, src, tgt, e.id);
        runEffects(m, e.full, c, tgt, tgt.x, tgt.y + 1, tgt.z, info);
      }
      break;
    case 'later':
      m.after(e.after, () => {
        const gone = tgt && (tgt.dead || (tgt.isPlayer && tgt.life !== LIFE.ALIVE));
        if (tgt) runEffects(m, e.then, c, gone ? null : tgt, tgt.x, tgt.y + 0.5, tgt.z, null);
        else runEffects(m, e.then, c, null, x, y, z, null);
      });
      break;
    case 'attach':
      if (!tgt || tgt.isDeploy || !p.isPlayer) break;
      for (let i = p.auras.length - 1; i >= 0; i--) if (p.auras[i].e === e && p.auras[i].on === tgt) p.auras.splice(i, 1);
      p.auras.push({ c: subCtx(c, e.P, x, y, z), left: e.dur, tick: e.tick, e, on: tgt, d: Math.hypot(tgt.x - p.x, tgt.z - p.z), away: false, tugT: 0, at: e.stake ? { x: tgt.x, y: tgt.y, z: tgt.z } : null });
      break;
    case 'thorns':
      if (tgt && info && info.dealt > 1 && !tgt.isDeploy) hit(m, subCtx(c, e.P, x, y, z), tgt, (info.dealt * e.share) / p.dmg, tgt.x, tgt.y + 1, tgt.z, 0);
      break;
    case 'pull':
      if (tgt && !(e.stop && Math.hypot(tgt.x - p.x, tgt.z - p.z) < e.stop)) {
        const f = force(m, c, tgt, true, e.v, 0);
        if (f) pullTo(m, tgt, p.x, p.z, f.v);
      }
      break;
    case 'cull':
      if (tgt) cullUnit(m, src, tgt, e.below, c.slot, c.depth);
      break;
    case 'spread':
      if (tgt && hadStatus(tgt, e.id)) {
        const s = tgt.st[STATUS_IDS.indexOf(e.id)];
        const alive = s.n > 0; // a dead player's statuses are already cleared: fall back to the defaults
        let others = false;
        const buf = m.grab();
        m.query(x, z, e.r, buf);
        for (let i = 0; i < buf.length; i++) {
          const u = buf[i];
          if (u !== tgt && isHostile(m, p, u) && Math.hypot(u.x - x, u.z - z) <= e.r) others = true, applyStatus(m, u, e.id, alive ? Math.max(1.5, s.t) : 3, alive ? s.raw : -1, src, c.slot, 1);
        }
        m.free(buf);
        // nobody to jump to: the fire builds up on the one enemy there is
        if (!others && e.lone && alive) applyStatus(m, tgt, e.id, 2, Math.min(e.loneMax, s.raw + e.lone), src, c.slot, 1);
      }
      break;
    case 'detonate': {
      if (!tgt) break;
      const left = stacksLeft(tgt, e.id);
      if (left <= 0) {
        if (e.orDmg) hit(m, subCtx(c, e.P, x, y, z), tgt, e.orDmg, x, y, z, 0);
        break;
      }
      clearStatus(tgt, e.id);
      const sc = subCtx(c, e.P, x, y, z);
      if (e.r > 0) {
        m.fx('fire_burst', p.id, x, y, z, x, y, z, e.r);
        burst(m, sc, x, y, z, e.r, e.dmg * left, null, null, capped(m, e));
      } else hit(m, sc, tgt, e.dmg * left, x, y, z, 0);
      break;
    }
    case 'explode':
      if (e.fx !== 'none') m.fx(e.fx, p.id, x, y, z, x, y, z, e.r);
      burst(m, subCtx(c, e.P, x, y, z), x, y, z, e.r, e.dmg, null, null, capped(m, e));
      break;
    case 'zone':
      spawnZone(m, subCtx(c, e.P, x, y, z), e, x, Math.min(y, m.world.groundAt(x, z, y + 0.5)), z);
      break;
    case 'shards': {
      const sc = subCtx(c, e.P, x, y, z);
      const near = e.aim === 'nearest' ? m.nearestHostile(p, x, y + 1, z, e.range, []) : null;
      const base = e.aim === 'forward' ? Math.atan2(c.dx, c.dz) : near ? Math.atan2(near.x - x, near.z - z) : m.rng.next() * 6.283;
      const fan = e.aim === 'around' ? 6.283 : e.fan;
      const volley = { cap: e.cap, by: new Map() };
      for (let i = 0; i < e.count; i++) {
        const a = base + (e.count > 1 ? (i / (e.aim === 'around' ? e.count : e.count - 1) - (e.aim === 'around' ? 0 : 0.5)) * fan : 0);
        // forward shots follow the aim up and down as well
        const up = e.aim === 'forward' && !e.hug ? c.dy / Math.max(0.2, Math.hypot(c.dx, c.dz)) : e.up;
        const pr = spawnProjectile(m, sc, e, x, y + 1, z, Math.sin(a), up, Math.cos(a), e.dmg);
        pr.volley = volley;
        pr.arm = e.arm;
        // Straight shards leave the enemy they came from alone; seeking ones may turn round to it.
        if (tgt && !e.homing && e.at !== 'self') pr.hits.push(tgt.id);
      }
      break;
    }
    case 'chain': {
      // to someone else if anybody is in reach, otherwise into the enemy itself
      const next = e.self ? tgt : m.nearestHostile(p, x, y + 1, z, e.r, tgt ? [tgt] : []);
      const first = next || tgt;
      if (first) chainFrom(m, subCtx(c, e.P, x, y, z), first, x, y + 1, z, e.dmg, next ? e.jumps - 1 : 0, e.r, 0.9, e.self ? null : tgt);
      break;
    }
    case 'deploy':
      for (let i = 0; i < e.count; i++) {
        // one object goes in front of the caster, a trap right here, several spread around the point
        const a = e.count === 1 ? Math.atan2(c.dx, c.dz) : (i / e.count) * 6.283;
        const o = e.count === 1 && (e.trap || Math.hypot(x - p.x, z - p.z) > 1) ? 0 : e.count > 1 ? 1.5 : 2.5;
        spawnDeploy(m, subCtx(c, e.P, x, y, z), e, x + Math.sin(a) * o, m.world.groundAt(x + Math.sin(a) * o, z + Math.cos(a) * o, y + 1), z + Math.cos(a) * o);
      }
      break;
    case 'buff':
      if (e.ambush && p.isPlayer && p.sm & M_STEALTH && p.ambush > e.ambush) {
        // already hidden by something better: this only adds time
        applyStatus(m, p, 'stealth', lasting(e, c), 0, src, c.slot);
        p.ambushUntil = Math.max(p.ambushUntil, m.time + lasting(e, c) + 1);
        break;
      }
      if (e.ambush && p.isPlayer && !(p.sm & M_STEALTH && p.hide)) p.hideT = m.time;
      allies(m, p, e.r, (u) => applyStatus(m, u, e.id, lasting(e, c) + (e.dur ? 0 : c.spec?.P.delay || 0), e.power < 0 ? e.power : e.power * k, src, c.slot));
      if (e.ambush && p.isPlayer) {
        p.ambush = e.ambush;
        p.hide = { t: m.time, dur: lasting(e, c), ripen: 0, quiet: e.quiet, ambush: e.ambush };
        p.ambushUntil = m.time + lasting(e, c) + 1;
      }
      break;
    case 'heal':
      allies(m, p, e.r, (u) => healUnit(m, u, (e.heal * src.dmg + e.pct * u.maxHp) * k * faint(c), src));
      break;
    case 'barrier':
      allies(m, p, e.r, (u) => addBarrier(m, u, (e.pct * u.maxHp + e.amount * src.dmg) * k * faint(c), src));
      break;
    case 'cleanse':
      allies(m, p, e.r, (u) => {
        let n = 0;
        if (e.pct) for (let i = 0; i < 8; i++) if (u.sm & (1 << i)) n++;
        cleanse(u);
        if (n) healUnit(m, u, e.pct * n * u.maxHp, src);
      });
      break;
    case 'cd':
      if (!p.isPlayer) break;
      for (let s = 0; s < 4; s++) {
        if (e.slot === 'all' || e.slot === s || (e.slot === 'self' && s === c.slot) || (e.slot === 'others' && s !== c.slot)) {
          if (p.cds[s] > 0) p.cds[s] = Math.max(0.01, p.cds[s] - (e.frac ? p.cds[s] * e.frac : e.sec));
        }
      }
      break;
    case 'charge': {
      const s = e.slot === 'self' ? c.slot : e.slot;
      if (p.isPlayer && s >= 0) p.charges[s] = Math.min(maxCharges(p, s), p.charges[s] + e.n);
      break;
    }
    case 'empower': {
      if (!p.isPlayer) break;
      const slot = e.slot === 'self' ? c.slot : e.slot;
      const old = p.empower.find((q) => q.e === e);
      if (old) {
        if (old.until < m.time) old.mul = 1;
        old.n = e.n;
        old.mul = Math.min(1 + (e.mul - 1) * e.pile, e.pile > 1 ? old.mul + e.mul - 1 : e.mul);
        old.until = m.time + e.dur;
      } else p.empower.push({ e, slot, mul: e.mul, n: e.n, until: m.time + e.dur, pierce: e.pierce, flat: e.flat });
      break;
    }
    case 'recast': {
      const s = e.slot === 'self' ? c.slot : e.slot;
      if (p.isPlayer && c.depth === 0 && s >= 0) repeatCast(m, p, s, c.mul * e.mul, e.delay);
      break;
    }
    case 'feed':
      healUnit(m, p, p.maxHp * e.pct * k, src);
      for (const b of m.beasts) if (b.owner === p && !b.dead) healUnit(m, b, b.maxHp * e.pct * k, null);
      break;
    case 'gold':
      if (p.isPlayer) m.giveGold(p, e.n);
      break;
    case 'hop':
      m.impulse(p, 0, e.v, 0);
      break;
    case 'imbue': {
      if (!p.isPlayer) break;
      const list = p.imbues || (p.imbues = []);
      const old = list.find((q) => q.e === e);
      if (old) old.until = m.time + lasting(e, c);
      else list.push({ e, until: m.time + lasting(e, c) });
      break;
    }
    case 'double':
      if (p.isPlayer) p.twice = { slot: e.slot, until: m.time + lasting(e, c), mul: e.mul };
      break;
    case 'extend': {
      const s = p.st[STATUS_IDS.indexOf(e.id)];
      if (hasStatus(p, e.id) && s.n && s.t < e.max) s.t = Math.min(e.max, s.t + e.sec);
      break;
    }
    case 'prolong': {
      const a = c.aura || (p.isPlayer && e.slot >= 0 && p.auras.find((q) => !q.e && q.c.slot === e.slot));
      if (!a || !a.c || (a.more || 0) >= e.max) break;
      a.more = (a.more || 0) + e.sec;
      a.left += e.sec;
      for (const id of ['swift', 'haste', 'power', 'regen']) if (hasStatus(p, id) && p.st[STATUS_IDS.indexOf(id)].slot === a.c.slot) p.st[STATUS_IDS.indexOf(id)].t += e.sec;
      if (p.twice && p.twice.until > m.time) p.twice.until += e.sec;
      if (e.slot >= 0) for (const q of p.imbues || []) if (q.until > m.time) q.until += e.sec;
      if (e.slot >= 0 && p.ward && p.ward.until > m.time) p.ward.until += e.sec;
      break;
    }
    case 'ward':
      if (p.isPlayer) p.ward = { until: m.time + lasting(e, c), r: e.r, n: e.n, reflect: e.reflect };
      break;
    case 'oath':
      if (p.isPlayer) for (const u of m.teams[p.team].members) if (u !== p) u.oath = { by: p, until: m.time + lasting(e, c), r: e.r, share: e.share, slot: c.slot };
      break;
    case 'stride':
      if (p.isPlayer) {
        const old = p.auras.find((q) => q.e === e && !q.on); // a second one only lasts longer, it does not count twice
        if (old) old.left = Math.max(old.left, lasting(e, c));
        else p.auras.push({ c: subCtx(c, e.P, x, y, z), left: lasting(e, c), tick: 0, e, on: null, from: p.travelled });
      }
      break;
    case 'step': {
      if (p.dash || p.sm & M_ROOT) break;
      const d = moveDir(c, e.dir);
      m.forceDash(p, (d.x * e.dist) / e.dur, 0, (d.z * e.dist) / e.dur, e.dur, false);
      break;
    }
    case 'launch': {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d <= e.r && Math.abs(p.y - y) < e.r) m.impulse(p, ((p.x - x) / Math.max(0.5, d)) * e.v, e.up, ((p.z - z) / Math.max(0.5, d)) * e.v);
      break;
    }
    case 'lift': {
      if (!p.isPlayer) break;
      const at = c.spec && c.spec.kind === 'deploy' ? groundTarget(m, c, c.P.range) : p; // it runs just before the thing is put down
      for (const u of m.teams[p.team].members) {
        if (u.life !== LIFE.DOWNED || Math.hypot(u.x - at.x, u.z - at.z) > e.r) continue;
        if (e.frac >= 1) revive(m, u, p);
        else u.reviveP = Math.max(u.reviveP, e.frac);
      }
      break;
    }
    case 'luck':
      if (p.isPlayer) luckEffect(m, e, c, x, y, z, tgt);
      break;
    default:
      throw new Error(`unknown effect ${e.do}`);
  }
}

// ---- validation (used by tests, and by anyone authoring data) -----------------------------------

const LOOSE = ['slot', 'endAim']; // fields that take a name or a number
function checkKeys(errs, where, obj, allowed) {
  for (const k in obj) {
    if (!(k in allowed)) errs.push(`${where}: unknown key '${k}'`);
    else checkType(errs, `${where}.${k}`, k, obj[k], allowed[k]);
  }
}
// A value must be of the same type as its default, so that a name meant for something else is noticed.
function checkType(errs, where, k, v, def) {
  if (LOOSE.includes(k) || v === null || v === undefined || def === undefined) return;
  const want = def === null ? 'object' : typeof def;
  if (typeof v !== want || (def !== null && Array.isArray(def) !== Array.isArray(v))) errs.push(`${where}: should be of type ${Array.isArray(def) ? 'list' : want}, is ${JSON.stringify(v)}`);
}
// Names an effect or a kind uses for something of its own although they already mean something in the common list.
export function vocabularyClashes(effects = EFFECTS, kinds = KINDS) {
  const out = [];
  for (const id in effects) for (const k in effects[id]) if (k in EFFECT_COMMON) out.push(`effect '${id}': '${k}' already is a field of every effect`);
  for (const id in kinds) for (const k in kinds[id].def) if (k in COMMON) out.push(`kind '${id}': '${k}' already is a parameter of every kind`);
  return out;
}
function checkIds(errs, where, o) {
  if (o.projectile !== undefined && !PROJECTILE_IDS.includes(o.projectile)) errs.push(`${where}: unknown projectile '${o.projectile}'`);
  if (o.zone !== undefined && !ZONE_IDS.includes(o.zone)) errs.push(`${where}: unknown zone '${o.zone}'`);
  if (o.deploy !== undefined && !DEPLOY_IDS.includes(o.deploy)) errs.push(`${where}: unknown deploy '${o.deploy}'`);
  if (o.fx && o.fx !== 'none' && !FX_IDS.includes(o.fx)) errs.push(`${where}: unknown fx '${o.fx}'`);
  if (o.anim && !ANIM.includes(o.anim)) errs.push(`${where}: unknown anim '${o.anim}'`);
}
export function validateEffects(errs, where, list) {
  if (!Array.isArray(list)) return void errs.push(`${where}: must be a list of effects`);
  list.forEach((e, i) => {
    const w = `${where}[${i}]`;
    const def = EFFECTS[e.do];
    if (!def) return void errs.push(`${w}: unknown effect '${e.do}'`);
    checkKeys(errs, `${w} ${e.do}`, e, { ...EFFECT_COMMON, ...def });
    checkIds(errs, w, e);
    for (const q of [e.if, e.and]) if (q && !conds().has(q) && !/^mark:./.test(q) && !(q.startsWith('self:') && STATUS_IDS.includes(q.slice(5)))) errs.push(`${w}: unknown condition '${q}'`);
    if (['status', 'buff', 'spread', 'detonate'].includes(e.do) && e.id && !STATUS_IDS.includes(e.id)) errs.push(`${w}: unknown status '${e.id}'`);
    if (!SCALES.includes(e.scale || '')) errs.push(`${w}: unknown scale '${e.scale}'`);
    if (/onTick|onAlly|onPulse/.test(where) && e.icd && Math.abs(e.icd * 2 - Math.round(e.icd * 2)) > 0.01) errs.push(`${w}: icd ${e.icd} does not fit the 0.5 s tick, it would really be ${Math.ceil(e.icd * 2) / 2}`);
    if (e.do === 'extend' && !STATUS_IDS.includes(e.id)) errs.push(`${w}: unknown status '${e.id}'`);
    if (e.one && !/onTick$/.test(where)) errs.push(`${w}: 'one' picks an enemy of an area, it only works in onTick`);
    for (const k of NESTED) if (e[k]) validateEffects(errs, `${w}.${k}`, e[k]);
  });
}
function validateParams(errs, w, kind, P) {
  checkKeys(errs, w, P, { ...COMMON, ...KINDS[kind].def });
  checkIds(errs, w, P);
  for (const k of LISTS) if (P[k]) validateEffects(errs, `${w}.${k}`, P[k]);
  for (const k in P.bonus || {}) if (!STATUS_IDS.includes(k)) errs.push(`${w}: bonus for unknown status '${k}'`);
  const V = { ...COMMON, ...KINDS[kind].def, ...(P.follow && P.follow.set && P.follow.set.kind ? KINDS[P.follow.set.kind].def : null), kind: '', set: 0, add: 0, mul: 0, min: 0 };
  for (const [key, extra] of [['finisher', { every: 3 }], ['patient', { after: 1, late: null }], ['follow', { window: 2, air: false, times: 1 }], ['echoWith', {}], ['heads', {}], ['tails', {}]]) {
    const o = P[key];
    if (!o) continue;
    for (const k in o) {
      if (k in extra) continue;
      if (LISTS.includes(k)) validateEffects(errs, `${w}.${key}.${k}`, o[k]);
      else if (['set', 'add', 'mul', 'min'].includes(k)) for (const q in o[k]) {
        if (!(q in V)) errs.push(`${w}.${key}: unknown parameter '${q}'`);
        else checkType(errs, `${w}.${key}.${k}.${q}`, q, o[k][q], V[q]);
      }
      else errs.push(`${w}.${key}: unknown key '${k}'`);
    }
  }
  if (P.trail) {
    checkKeys(errs, `${w}.trail`, P.trail, ZONE_DEF);
    checkIds(errs, `${w}.trail`, P.trail);
  }
  if (P.attack) {
    checkKeys(errs, `${w}.attack`, P.attack, ATTACK_DEF);
    checkIds(errs, `${w}.attack`, P.attack);
    if (P.attack.onHit) validateEffects(errs, `${w}.attack.onHit`, P.attack.onHit);
  }
  if (P.aura) {
    checkKeys(errs, `${w}.aura`, P.aura, AURA_DEF);
    if (P.aura.onTick) validateEffects(errs, `${w}.aura.onTick`, P.aura.onTick);
    if (P.aura.onAlly) validateEffects(errs, `${w}.aura.onAlly`, P.aura.onAlly);
  }
}

// Returns a list of problems; empty means the character is well formed.
export function validateCharacter(ch) {
  const errs = vocabularyClashes();
  for (const k of ['hp', 'speed', 'damage']) if (!(ch[k] > 0)) errs.push(`${ch.id}: ${k} missing`);
  if (!Array.isArray(ch.abilities) || ch.abilities.length !== 4) return [...errs, `${ch.id}: needs 4 ability slots`];
  ch.abilities.forEach((list, slot) => {
    if (list[0].unlock) errs.push(`${list[0].id}: the default ability must not be locked`);
    list.forEach((a, i) => {
      const w = a.id;
      if (a.slot !== slot) errs.push(`${w}: slot should be ${slot}`);
      if (i > 0 && !a.unlock) errs.push(`${w}: alternates need 'unlock'`);
      if (!KINDS[a.kind]) return void errs.push(`${w}: unknown kind '${a.kind}'`);
      if (!a.name || !a.desc || !(a.cd > 0)) errs.push(`${w}: name, desc and cd are required`);
      validateParams(errs, w, a.kind, a.params || {});
      for (const t in a.upgrades || {}) {
        const seen = new Set();
        a.upgrades[t].forEach((u, k) => {
          const uw = `${w} T${t}[${k}] ${u.name}`;
          if (!u.id || !u.name || !u.desc || !u.mods) return void errs.push(`${uw}: id, name, desc and mods are required`);
          if (seen.has(u.id)) errs.push(`${uw}: duplicate id`);
          seen.add(u.id);
          const kind = (u.mods.set && u.mods.set.kind) || a.kind;
          if (!KINDS[kind]) return void errs.push(`${uw}: unknown kind '${kind}'`);
          const base = { cd: a.cd, charges: 1, kind, ...COMMON, ...KINDS[kind].def, ...a.params };
          for (const k2 in u.mods) {
            if (SHORT.has(k2)) validateEffects(errs, `${uw}.${k2}`, u.mods[k2]);
            else if (k2 === 'with') {
              const ids = Object.values(a.upgrades).flat().map((q) => q.id);
              for (const id in u.mods.with) if (ids.filter((q) => q === id).length !== 1) errs.push(`${uw}: with '${id}' must name exactly one upgrade of this ability`);
            } else if (k2 === 'beast') {
              if (!BEASTS[u.mods.beast]) errs.push(`${uw}: unknown beast '${u.mods.beast}'`);
              else if (BEASTS[u.mods.beast].role !== ['attack', 'guard', 'mount', 'wild'][slot]) errs.push(`${uw}: ${u.mods.beast} belongs to another ability`);
            } else if (k2 === 'cards') {
              for (const id in u.mods.cards) if (!(ch.cards && ch.cards[id]) || !(u.mods.cards[id] > 0)) errs.push(`${uw}: unknown card '${id}'`);
            } else if (!['set', 'add', 'mul', 'push', 'other'].includes(k2)) errs.push(`${uw}: unknown mod '${k2}'`);
          }
          for (const op of ['set', 'add', 'mul', 'push']) {
            for (const path in u.mods[op] || {}) {
              const head = path.split('.')[0];
              if (!(head in base)) errs.push(`${uw}: ${op} '${path}' does not exist for kind '${kind}'`);
              else if (op === 'mul' && !getPath({ ...base, attack: base.attack && { ...ATTACK_DEF, ...base.attack }, aura: base.aura && { ...AURA_DEF, ...base.aura } }, path)) errs.push(`${uw}: mul '${path}' has no base value (multiplying 0)`);
              if (op === 'push') validateEffects(errs, `${uw}.push.${path}`, u.mods.push[path]);
            }
          }
          try {
            const spec = buildSpec(a, [u]);
            const raw = {};
            for (const k2 in spec.P) if (!LISTS.includes(k2) && !['attack', 'aura', 'trail'].includes(k2)) raw[k2] = spec.P[k2];
            validateParams(errs, uw, kind, raw);
          } catch (e) {
            errs.push(`${uw}: ${e.message}`);
          }
        });
      }
    });
  });
  for (const id in ch.cards || {}) {
    const q = ch.cards[id];
    if (!q.name || !q.desc || !(q.value > 0)) errs.push(`${ch.id} card ${id}: name, desc and value are required`);
    validateParams(errs, `${ch.id} card ${id}`, 'deal', { finisher: q.mods });
  }
  for (const id in ch.deck || {}) if (!ch.cards[id]) errs.push(`${ch.id}: unknown starting card '${id}'`);
  if (ch.mastery) for (const k in ch.mastery.on || {}) validateEffects(errs, `${ch.id} mastery.${k}`, ch.mastery.on[k]);
  return errs;
}
