# Handoff: everything the next chat needs

Written 27 December 2026. Branch: `claude/tender-franklin-w9vh5r`, which continues `claude/dazzling-wright-jiytpa` (no pull request; the owner hasn't asked for one). A new chat may start on an older branch: if a section named here is missing, merge the newest `claude/` branch first.
Read `CLAUDE.md` too: it holds the rules that keep usage low. Start at **8. What is left** (the Beastcaller is playable; what is open about him stands there).

## 0. The 253 items (26 December)

The owner wanted far more than 100 items: there are 253 (70 common, 76 rare, 63 epic, 44 legendary).
Three of them (27 December) give **any** character a beast that follows them: Stray's Collar (rare, a Scrub Hound), Warm Egg (epic, hatches into a Glass Raptor after 25 hits)
and Drake's Oath (legendary, an Ember Drake). They hunt whatever their owner hits; `gifts()` in `server/game/beasts.js`, the strength is `k` in `shared/data/items.js`.
In mirror duels the owner of one wins about 61%, 55% and 75% (Glass Cannon 66, Seeker Hive 68, Letter Opener 51). Tested by `test/sim-items.test.mjs`; nobody has played with them yet.

- Texts and flat stats `shared/data/items.js`; behaviour of the 213 new ones `server/game/itemsMore.js` (short forms explained at its top), shared helpers `itemTools.js`; tests `test/sim-items.test.mjs`.
- **One picture per item** in `tools/icons/items.txt` gives the icon (`tools/icons/build.py`) and, for items without a hand-made model in `props/items.py`,
  the 3D model (`tools/blender/props/drawn.py`, at most 900 triangles). A new item = a row in `items.js`, a hook, a picture, then `build.py`, `build_props.py <id>` and a Unity build.
- Balance: measured in the lab, damage gained rises with the rarity. Characters: 200 bot duels per pair, every character wins 48 to 52% of its matches; single pairings still lean
  (Kestrel beats Warden 76%, Nyx beats Maren 75%, Warden beats Nyx 69%).
- **R reloads for Blackjack, his special is on F** (owner's wish; `Controls.Magazine`); everybody else keeps R for the special.
- The five modes were played in the browser build on 26 December without an error.
- **Critic for icons and models:** 1,135 pictures graded, 282 were under 8.5, redrawn in five rounds. The last 14 (7.6 to 8.3, wishes in
  `docs/quality/scores/2026-12-26-items-icons-5.md`) were redone again after that: seven icons, and seven models now built by hand in `props/items.py`
  instead of pressed from the icon. They are in the build of 26 December, 22:29 UTC. **Not graded again yet.**
  These lists are plain text, so `gate.mjs` does not count them.

## 1. What the owner asked for

**The game**
- A roguelike battle royale in the browser, "almost a cross between Fortnite and Risk of Rain 2", finished and deployable.
- About 50 players on a big map with chests and camps. Mostly bots, but other queuing players must land in the same match.
- Solo, duo, trio and squad. The match ends when only the winner (or winning team) is left.
- Camp monsters attack but don't do too much damage. They drop gold and XP. Gold opens chests, which give items of different
  rarities with unique, powerful effects.
- Each level-up offers 3 powerups that upgrade abilities. Many upgrades per ability in tiers, higher = stronger. **An ability holds four
  upgrades of any tier, but only one Legendary (owner's decision of 26 December; before, one of each tier).** A full ability swaps: the card's
  `over` lists what can go (`replaces()` in `offers.js`). Several different upgrades per tier. Ability upgrades and items are separate things.
- Characters are picked before loading in, each with a unique kit: a shoot ability, a secondary and two others.
- Alternate abilities are unlocked by achievements. A mastery is unlocked by winning 10 games with that character:
  **battle royale wins only, 1v1 never counts.**
- Tournament: a knock-out bracket, 16 players or 8 teams, final in the coliseum.
- 1v1: a much smaller map, no camps or chests, several rounds. Each round both players pick one powerup of three **and** one item of three.
- **Blackjack**, a character purely about luck. He throws cards from a deck he builds during the match: 8 basic cards at the start,
  upgrades add stronger, unique cards for good. A card he owns once comes once per magazine. Reloading shuffles. Every card has its own
  effect. The rest of the kit is chance-based too. Full design: `docs/design/blackjack.md`.
- Melee main attacks: the owner left it to us. Decided: Warden and Nyx keep melee, each with a ranged alternate.
- 26 December: "give nyx a remodel, her model looks terrible, make sure you use the 3d modelling skills", and when the jobs in section 8 are done, find
  more work to do.
- 26 December: when the jobs in section 8 are finished, find more work, and send playtesters who play the game and give feedback on the experience.
- 26 December: "I like the character models but the faces look really weird." The faces were rebuilt the same day (section 6).

**Everything around it**
- Accounts, so that nobody loses progress, in a hosted database, with instructions for the hosting and the database.
- Hosting: **Northflank**, Sydney (low ping for the owner and friends in Australia), Oracle Cloud as backup. Render has to keep working as a
  second option, Neon as another database.
- Unity 6 with Unity Personal. Blender for models of everything. Use relevant skills, plugins and repositories.
- A critic grades each finished item **individually** from 1 to 10 against popular games, with feedback. Below 8.5 = redo that item.
- Usage has to go down: the limit has run out several times.

**How the owner likes to be answered**
- Plain words, no jargon. Thorough, but no padding.
- Text documents that aren't about code: a Word document, unless it fits in the reply.
- Honest about what is not done or not checked. Say so when an item fails three critic rounds.

## 2. State in one table

| Part | State | What is missing |
|---|---|---|
| Match rules, map, storm, chests, loot, camps, levelling, duel | works in full matches | second critic round for 38 redone items; a few system faults |
| Warden, Cinder | 8 abilities and 96 upgrades each | graded; the last three redone after round 4, one more look by a critic |
| Blackjack | complete on the server and in the client | two redone items to grade |
| Nyx | complete, new model (26 December) | critic for kit and model |
| Kestrel, Rivet, Maren | complete: 8 abilities, 96 upgrades, mastery, tests, bots | critic |
| Bots | play every mode, use all abilities | smarter items and aim |
| Accounts, database, matchmaking | works with Postgres | fixes from the critic (section 8) |
| Character, monster and card models | made, faces rebuilt | 48 redos, most of them animations, half done |
| Props, chests, deployables | made | 14 models to redo |
| Unity client | all eight characters playable in the browser | polish |
| Icons and models | all 253 items, all 672 upgrades (own full-colour icon each), all 45 cards | a critic for the last 14 redrawn pictures (section 0) and the 45 cards |
| Sounds | first set in `unity/Assets/Audio`, Blackjack's too | a listening check |
| Deployment | container tested with 0.2 core and 512 MB | the owner's first real deploy |

Estimate given to the owner: about 85% of the way to playable, 60% to finished.

## 3. Setting up a new chat

1. Open this repository on branch `claude/dazzling-wright-jiytpa`.
2. `tools/dev/setup.sh` for server work. Add `blender`, `audio`, `unity` or `postgres` **only** for a job that needs it.
   The script collects commands that worked one by one in the first chat; it hasn't been run as a whole on a new machine.
3. Unity needs the owner: `unity auth login` prints a link they open and sign in with, then
   `unity license activate --personal --accept-eula`. The Unity addresses are allowed in both of the owner's cloud environments called Default. The sign-in link expires after some minutes.
   Without Unity, everything except the client can be worked on.
4. A cloud machine is thrown away when idle. **Only what is pushed survives.**

Blocked websites for fetching: render.com, neon.com, northflank.com, docs.oracle.com. Web search works. GitHub: only `gh api` (REST).

### Installed in the repository
- `.claude/skills` (106): gamedev-skills/awesome-gamedev-agent-skills (all 83), EL4CTEO and arjun988 Blender skills, find-skills,
  earshot, and new for faces **blender-character-workflow** (icesixgod/awesome-astra-blender-characters, MIT, in Chinese).
  52 skills for other engines and genres are hidden from the model in `.claude/settings.json` to save usage. They are still installed.
- `.claude/agents` (15) from VoltAgent and wshobson, plus our own `game-critic`. `.claude/settings.json` also enables 10 wshobson plugins.
- Licences: `.claude/licenses`.
- Unity packages in `unity/Packages`: UniTask, LitMotion, NovaShader. Effekseer in `unity/Assets/Effekseer`, its web library is built by
  `tools/effekseer/build_web.sh`.
- npm: express, ws, pg, recast-navigation (bot routes), yuka (remove it if nothing uses it), Rapier (tests only).
- Terrain3D is for Godot and doesn't work with Unity. The owner was told.

### Skills worth loading, by job
| Job | Skills |
|---|---|
| Unity client | `unity:using-unity` (index), `unity-animation`, `game-ui-ux`, `unity-build-size` |
| Models, faces | `blender-character-workflow`, `character-artist`, `blender-animation`, `lowpoly-style` |
| Kits, items | `roguelike`, `card-game` |
| Sounds | `earshot` |
| Playtest | `web-game-playtest` |
| Database | `neon:neon-postgres`, `render:render-postgres` |

## 4. How it is built

- **Server** (`server/`): Node 20+, ES modules, express, ws, pg. It decides everything, 20 steps a second. The player's own movement runs in
  the browser with the same code (`shared/movement.js`) and is checked by the server.
- `server/game/`: `match.js` (loop), `abilities.js` (the engine; its header documents every field an ability can have), `combat.js`,
  `mechanics.js`, `entities.js`, `items.js`, `offers.js` (level-up choices), `deck.js` and `luck.js` (Blackjack), `bots.js`, `botKit.js`, `botNav.js`,
  `duel.js`, `storm.js`, `beasts.js` (the Beastcaller's animals), `beastKit.js` (his abilities), `lab.js` (test scenes).
- `server/`: `matchmaking.js`, `matches.js`, `net.js` (websocket), `http.js`, `auth.js`, `credentials.js`, `hasher.js` and `slowscrypt.js` (password hashing in small
  slices, so that a login never freezes a match), `progress.js`, `leaderboard.js`, `clientip.js`, `prepare.js` (maps made while people queue), `db/`.
- **Data** (`shared/data/`): `characters/<id>.js`, `items.js`, `monsters.js`, `achievements.js`, `ids.js` (append only: positions are sent over the network).
- `shared/protocol.js`: the only definition of messages. `shared/worldgen.js`: the map from a seed, same on server and in the browser.
- **Client**: Unity 6000.3.31f1, WebGL. C# in `unity/Assets/Scripts`, web side in `public/shell` (`bridge.js` connects both, `sandbox.js` shows effects without a server).
  The finished build is `public/unity`, listed in `build.json`.
- **Models**: Python scripts in `tools/blender` write GLB to `public/assets/models` and FBX to `unity/Assets/Models`. One shared palette texture;
  only append colours. Characters have about 10,000 triangles (limit 10,500), 28 bones (Kestrel 29, Blackjack 35) and a far model `<id>_lod1`.
- **Database**: `DATABASE_URL`. Without it the server refuses to start in production; locally it uses a file in `data/`.
- Numbers: ability slots 0 primary (left mouse), 1 secondary (right mouse), 2 utility (Shift), 3 special (R); `BTN.RELOAD` = 32 needs its own key for
  Blackjack, because R is taken. Damage is a share of the attacker's base damage. Metres, seconds, Y up.
- Budget: a 50-player match has to run on **0.2 of a CPU core and 512 MB**. Check with `tools/bench/small-host.sh 4401 now 0.2 40`.

## 5. Tests and tools

- `npm test`, or one file with `node --test test/<file>`. On a busy machine timing tests can fail (match tick, Cinder's time limit): run them again alone.
- Server tests with a real database: `tools/dev/setup.sh postgres`, then set the `TEST_DATABASE_URL` it prints.
- `node unity/checks/bridge-check.mjs`: do client and server know the same abilities, effects and models?
- `tools/dev/unity.sh Fast` to try, `Run` to ship. `PORT=3200 node tools/dev/play.cjs out/x 120 0 30`: plays the real browser build and takes pictures.
- Film a clip: `PORT=3300 SPOT=3 HEALTH=3 LEVEL=9 node tools/dev/record-server.mjs &`, then `PORT=3300 K=18 node tools/dev/record.cjs warden out.mp4 20` (six minutes for 20 s; start the server anew for each clip). The bot starts beside camp number SPOT with powerups, items and extra health; no sound.
- `tools/blender/characters/contact_sheet.py <model> Run Death` renders exported clips, `verify.py` checks exports, `tools/dev/faces.sh <dir>` shows the faces,
  `tools/blender/portrait.py <name>` makes one menu portrait.
- `node tools/quality/gate.mjs [batch]` lists every item under 8.5; `docs/quality/scores/*.json` hold score, reason and suggested fix per item.
- The test for "a card comes once per magazine": 29,656 magazines with random builds, no repeat, none lost. Repeat it if `deck.js` changes.

Both tests that used to fail are fixed (26 December): bots rated every cone attack as "not a number" and never used one (`botKit.js`); Nailed Shadow
always worked, but no test scene let the enemy run far enough to show it (new scene `flee` in `lab.js`).

## 6. The faces (26 December)

What was wrong: eyes like flat stickers with an even black ring, white all round a small iris (staring), no eyelids, a tiny mouth, a flat side view.
All in shared code: `add_face()` and `skull()` in `tools/blender/characters/humanoid.py`. Now: curved eyeballs under eyelids with thickness, large irises
that reach under the lids, a lash line only above, modelled lips, nose bridge, brow ridge, cheeks and chin. Settings per character are in the
`add_face(...)` call of each character file (`size`, `lid`, `lash`, `pop`, `brow_*`, `mouth`, `smile`). Keep `pop` small: at 1 the eyes bulge.
**Nyx has a finer head** since 26 December: `sculpted_head()` (nose, lips and chin are one surface; `SOFT_HEAD` is its outline), used with `add_face(nose=None, seg=, lid_color={...})`.
Kestrel, Maren and Rivet got the same head the same day (`soft_rows()` gives each its own outline). Warden wears a closed great helm since 27 December (owner's wish): no face, two lights behind the visor. **Blackjack holds a deck since 26 December** (owner's wish; five packets, `packet()`), two fingers of his right hand flick the top card straight off it, the hand never holds the card (`throw_hook()`, `Attack1`); new, not graded by the critic. **Blackjack is a robot since 26 December** (owner's wish): `face()` in `blackjack.py` builds his glass face. A character may have 10,500 triangles (Nyx: 10,418).
**No critic has graded the new faces yet.** The models and portraits of all seven changed, so they need new grades.
Not possible yet: blinking and expressions (no face bones).

### The look of the world (26 December, asked by the owner)

The owner sent a list of effects to judge. Already there: procedural noise and sky, soft shadows, instanced grass, bloom, ACES. Added: ambient occlusion on the
ground (`World/GroundShade.cs`), mist over low ground, sun shafts in sky and haze only, light through leaves (all in `Shaders/GameCommon.hlsl`), plants grown by
rule (`World/Foliage.cs`: ferns, mushrooms, broad leaves, reeds, succulents, shrubs, heather), ridged fractal mountains on every island (`ridged()` in
`shared/noise.js`, used in `genIsland`), rock layers on steep ground (`Terrain.shader`). Refused, with reasons given: normal mapping, PBR materials (they clash with the flat painted style).
Unity's `MixFog` does nothing in this project (its keywords are never declared), so `GameFog` works out the haze itself.

## 7. Subagents of the first chat

They can't be continued from another chat, and shouldn't be: each had a history of up to several hundred thousand tokens. Everything they
knew that matters is in this file, the code and the score files. For a new job, brief a fresh one:

| Role | Agent type | Files it owns |
|---|---|---|
| Kits and engine | game-developer | `server/game`, `shared/data`, `test/sim-*` |
| Accounts and network | node-specialist | `server/*.js`, `server/db`, `test/server*` |
| Unity client | unity-developer | `unity/`, `public/shell`, `public/unity` |
| Models | general-purpose | `tools/blender`, models, portraits |
| Critic | game-critic | only `docs/quality/scores/<batch>-r<n>.json` |

A brief for the critic: the batch name, the item ids, the round, "score from your own evidence before reading earlier rounds", and
`docs/quality/RUBRIC.md`. Reasonable sizes: 30 to 50 items at once. Two agents must never edit the same files or run two Unity Editors.

### The critic process, step by step (owner's rule, applies to everything that gets finished)

1. Finish a batch, run its tests, commit it.
2. Start one **fresh** `game-critic`. Never let the builder grade its own work. The critic changes nothing except its score file.
3. It grades **every item separately** from 1 to 10 against popular games of the genre, with evidence (measured, played or rendered), a reason and
   the one change that would improve the item most. Never one grade for a group: a good item must not be redone, a bad one must not slip through.
4. It writes `docs/quality/scores/<batch>-r<round>.json`. Copy the shape of an earlier file. Item ids stay the same in every round.
5. `node tools/quality/gate.mjs <batch>` lists what is under 8.5. Check one or two surprising claims yourself before acting on them.
6. Redo **only** those items. If a fix changes a passed item, that item is graded again too.
7. A fresh critic grades the redone items in the next round. Repeat until the gate is clean.
8. An item that fails three rounds gets a new idea instead of another patch, and the owner is told.
9. Commit the scores and tell the owner in plain words: how many passed, what is being redone and why.

## 8. What is left, in order

Each line is about one chat. The order gets the owner a game to play with friends first, then completes it.

**A. A game friends can play**
1. **Deploy guide: done 26 December.** `docs/Hosting guide.docx` (Northflank, Oracle Cloud, Render + Neon), `README.md`, and `deploy/oracle` (compose file and
   `setup.sh`: install, update, backup), tested in containers with HTTPS, a solo match, a backup and a restore; not on an ARM machine.
   `render.yaml` now uses Singapore and one battle royale at a time. **Answered by the owner on 28 December: the free plan offers only the UK and the US, so Sydney means Oracle Cloud.** Earlier question: whether Northflank's free plan offers Sydney (the owner sees it when creating
   the project; a card is required). The guide names the branch to deploy: if work moves to another branch, tell the owner to change it on the host.
2. **Client, solid six-character build: done 26 December.** Built and looked at in the browser: run speeds in `Gait.cs` (measure with `node tools/dev/gait.mjs`), Nyx's
   shadow (was a white box, now her own model in dark violet), the 1v1 draft panel (ran off the screen), camera outside tent and hut, effects, faces. A 1v1 played to its
   end. `bridge-check.mjs` now also fails on a missing model. Pictures of effects (`?debug=fx:<id>:@0.1`) need about 11 s on a machine without a graphics card.
3. **Blackjack in the client: done 26 December** (deck panel, hand, cards, coin, dice, bandit, icons). `CHAR=blackjack node tools/dev/play.cjs` plays him.

**B. Finish the kits** (`docs/design/kits-next.md` is the brief)
4. **Blackjack: done.** Round 3 (`blackjack-r3.json`): 9 of 11 passed; Loud Table and Craps Table redone since, not graded again.
5. **Warden and Cinder: done.** Round 4 (`kits-warden-cinder-r4.json`): 11 of 14 passed; Flamestep 2:2 (now Hot Pursuit), Concussive Blast and Implosion redone since, not graded again.
6. **Nyx's kit**: done, 103 of 105 passed (`kits-nyx-r1`, `kits-redo-r6`); Nest of Vipers and Round the Back passed in `kits-redo-r7`. 7. **Kestrel**: all 105 passed (`kits-kestrel-r2`). 8. **Rivet**: all 105 passed (`kits-rivet-r3`). **Maren's kit**: 103 of 105 passed (`kits-maren-r2`); Last Gush and Nobody Drowns redone since, not graded again. `seek: 'aim'` makes a homing shot respect the aim. 9. **Maren**: done (`sim-<name>`, `sim-kits-<name>`), critic left. One critic at a time.
   Matches won by bots (`node tools/bench/duels.mjs <name> 24 <rival>`): Kestrel 63% Warden, 43% Cinder, 40% Nyx, 28% Blackjack; Rivet 88% Maren, 63% Blackjack, 42% Kestrel, 38% Cinder,
   38% Nyx, 21% Warden; Maren 63% Kestrel, 46% Warden, 46% Cinder, 38% Blackjack, 33% Rivet, 21% Nyx. Maren with alternates only is weaker, Rivet with alternates only stronger.
   The lab has two more scenes: `skirmish` (archery) and `siege` (turrets are shot at, she is slowed and under fire).
   **Nyx's model** is new: `tools/blender/characters/nyx.py` (`tools/dev/setup.sh blender` makes the tools). In the game dark colours come out much darker than in the preview.
10. **Bots**: done, they use all 56 abilities about as often as the cooldowns allow. A different seed per team, better aim, item choice by the new numbers, second press for Bastion, Burnout and the banner, all alternates.
11. Duel resets: done, with a check in `sim-rules`.

**New character: Beastcaller** (owner's idea, 27 December), design in `docs/design/beastcaller.md`. **He is finished as far as a player can see and can be picked (`CHAR_IDS`, eight characters now): 8 abilities, 96 upgrades with icons, 42 beasts, True Form (mastery), row of beasts in the HUD, sounds, bots.** What is still open stands under "Beastcaller: open" below.
Owner's wishes, 27 December: normal animals in the low tiers, dragons, dinosaurs and mythical creatures in the high ones; the first models were rejected twice. The Ember Drake (`tools/blender/beasts/hero.py`) is the look
the owner likes; marked by a very strict critic five times (6.6, 7.2, 7.9, 8.16, 8.20: `beast-models-r1` to `r5`; pass is 8.5). **Then the owner gave their own list (27 December): improve, do not rebuild; a loyal, spirited, slightly fierce pet, not a boss.**
Done: shoulders, thighs, waist, bigger paws and head, open eyes, shorter fangs, thick wing roots, plates that lie on the body, one row of spikes, dark back and light belly, orange glow ONLY on chest, spine and tail tip, no strap. Size unchanged (1.89 high, 2.93 long, 2.82 wide).
Then a second list from the owner, a polish pass (also done): paws under shoulders and hips, snout 15% shorter, mouth shut (open mouth = the jaw bone), two separate wing-arm muscles, scales on the flank,
one even row of spikes, thin orange wing trim, wing skin as one welded sheet, left = right exactly. Third list, a last cleanup (done): flat flank scales, even shoulder border, no stray spike, clean mouth line. **The owner: "This version is great"; do not change its shape, size, stance, colours, wings or horns.** 7,894 triangles.
Backups: `tools/blender/beasts/backup/ember_drake_before`, `_before_polish`, `_before_cleanup`. Tools: `views.py` (five views), `check.py` (left = right, floating, holes), `context.py` (beside the knight; `_game.png` = the real game camera).
**Skeletons and clips:** `bones.py` (solver, the drake, export) and `pets.py` (hound, Domehead, Glass Raptor; layouts `hound` and `runner` can be used again for other four-legged animals and two-legged runners). Drake 34 bones, the others 21.
Clips of each: Idle, Run (the drake flies low), Attack1, Hit, Death, Jump, Fall, Walk, Sit. The game does not use Walk and Sit yet. Look: `bones.py <dir> <beast> shots=Run:3:side,...`; export: `export=1`, then once more `export=far`.
**Look at them in the real game:** `?debug=coming:beastcaller` (him with his four animals) or `?debug=beast:scrub_hound`. **In Unity:** group `beasts` (`Kind.Beast`) is shown by `ActorView`.
**The Beastcaller's own model:** `tools/blender/characters/beastcaller.py`, 28 bones, 12 clips (`clips.beastcaller`), 10,450 of 10,500 triangles, far model, portrait. Left arm points (Attack1), staff planted (Attack2), call with the staff to the sky (Cast).
Every other hero and monster has a skeleton too; things that do not bend (weapons, cards, props, chests) need none.
**Owner, 27 December: when the Beastcaller and his beasts are finished, keep finding work yourself (play tests, better attack effects, more items, anything useful); no need to stop after each job.**
**All 42 beasts have a model, a skeleton and 9 movements and are in the browser build (27 December).** All of them were seen standing in the real game with `?debug=herd:0` to `herd:4` (nine per page, server `tools/dev/coming.mjs`).
Each was graded for model and movement separately by a fresh, very strict critic (`docs/quality/scores/beast-models-r*.json`, `node tools/quality/gate.mjs beast-models`; pass 8.5). Every item passed or was redone; see the newest file for the last grades.
Where they are (`tools/blender/beasts/`): `zoo.py` lists every beast and its file; all movements in `pets.py`. Clips run at 30 frames a second.
**Death:** everyone sinks or falls and really lies on the ground. `LYING` at the end of `pets.py` says for each beast how far legs fold in, the body comes down and the tail drops. Horns and manes still reach a little into the ground (aurochs about 30 cm of a horn).
**Not checked:** beasts in a real match (sliding feet, change from one movement to the next, frame rate with many of them); only pictures were graded. Small animals slide a little at full speed because the game speeds a run up at most 2.4 times.
**Sculta (formerly Forma) was looked at, 27 December: not worth it.** By its own page it has no skeletons or animation and needs Blender for FBX.
**Play him by itself:** `PORT=3200 node tools/dev/coming.mjs`, then `PORT=3200 CHAR=beastcaller node tools/dev/play.cjs <prefix> 60 0 6`. **See his things at once:** `?debug=hunt:0` to `hunt:2` (plain beasts beside true forms, his shots, the den, the row of beasts).
**Beastcaller: how it works.** Row of beasts: `UI/BeastRow.cs`, message `pack`. The mouse wheel picks the next beast, F is his special. Shots and den: `tools/blender/characters/hunt.py`. Upgrade icons are traced from the beast models by `tools/blender/beasts/icons.py`.
True Form: `BEAST_RULES.truth` in `shared/data/beasts.js`, `enrage` in `server/game/beasts.js`, look in `ActorView.cs`. Echo Bell makes the Stampede turn and run once more, and plants a second, weaker den.
Duels against bots of equal skill (60 matches each, health 156): wins 85% against Kestrel, 78% Maren, 67% Blackjack, 52% Rivet, 42% Cinder, 38% Nyx, 23% Warden; 55% on average.
Round robin of all eight against each other (60 matches a pair, average wins): Warden 60%, Nyx 54, Rivet 52, Beastcaller 50, Kestrel 47, Blackjack 46, Cinder 46, Maren 46.
Therefore the Warden now has 210 health instead of 220 (about 48% afterwards). Worst pairs since: Warden against Kestrel 20%, against Cinder 25%, against Beastcaller 76%.
**Critic rounds 22 to 37** (`beastcaller-r22` to `r26`, `kits-beastcaller-r3`): **all 42 beasts pass, model and movement** (`beast-models`: 86 of 86), **all his upgrades pass**. Pictures, effects and the beast row were
redone until they passed; the last ones are in `beastcaller-r37` (`node tools/quality/gate.mjs beastcaller` lists what is left).
**Effects since 27 December:** swing with a blade shape, gust as three walls of wind, finishing blow as crossed cuts, slam with cracks and rocks, shock bolts, poison as lumpy puffs, fire, explosion and splash with pointed tongues (`Crown()` in `FxPlayer.cs`),
pulls as a tether with arrowheads (`Haul()`; an imploding shot draws them from all sides). Healing, shields and boosts show plus signs, shields and arrowheads (`Aura()`). Flames and poison clouds are one plate each, drawn by `Fx.shader` shapes 8 and 9.
**Item bars (27 December):** an item in the row at the bottom right shows a pale bar while it recharges (3 s or more, dimmed) or a gold one while it counts (every sixth hit, 30 m walked, the egg's 25 blows), and jumps up when it is ready: message `charge`, `server/game/itemCharge.js`, `ItemStrip.Tick()`. The eight ability pictures of the Beastcaller come from `tools/icons/abilities.py`. The "you were eliminated" banner no longer shows behind the result card.
**Item balance, 27 December:** bots play mirror duels with one item on one side only (`node tools/dev/item-duel.mjs <item>`; 50% = does nothing). All 253 items were measured; averages: common 54%, rare 58%, epic 61%, legendary 70%.
Made weaker (now): Colossus Heart (was 92%, now 82), Angel's Debt (78), Hydra Tooth (72), Queen's Gambit (72), Titan Engine (79), Mountain King (80), Absolute Zero (74), Moonlit Blade (75), Oathbreaker Seal (81), King's Ransom (was 81, now 76), and the epics and rares Heavy Crown, Crown of Thorns, Tide Table, Gambler's Knot.
Made stronger: Second Shadow Ring (69), Matched Pistols (65, new rule: primary hits can ready the secondary), Leaky Battery (58), Bottled Echo (55). Economy items show 50%, because duels have no gold. Only bots in duels were measured, not battle royale and not people.
**Characters in battle royale, 28 December:** measured for the first time (`node tools/dev/royale.mjs`, whole matches of 50 bots). Before: Nyx won 16 of 24 matches, because she killed monsters far faster than others (more levels and items) and then picked off busy players from behind.
Now each character file has `hunt` (damage to monsters only, 1 = normal) and, for Nyx only, `royale: 0.84` (base damage in battle royale). Duels are untouched. The per-character results are in the commit message. Bots only: people may find Nyx weaker or stronger than that.
**Three things did NOT pass the critic (bar 8.5), after many redos:** fire breath 8.22, the pull effect 8.28, the mole picture 8.42 (round 37). They work and are in the build; what is missing is written in `docs/quality/scores/beastcaller-r37.json`. Set aside on 27 December in favour of play testing, not signed off.
**Beastcaller: open.** **True forms, 28 December:** each of the 10 attack beasts has its own model now (`tools/blender/beasts/truth.py`, exported as `<beast>_true` with `bones.py <dir> <beast>_true export=1` and `export=far`), on the skeleton and clips of its pet; `ActorView.Wear` swaps them. Not yet graded by the critic, movements only checked by numbers. Nobody has listened to his sounds. The mouse wheel and True Form were not tried in a real match by a person. He is too strong against Kestrel and Maren and too weak against Warden.
The gate now rounds an average to six decimals, because 8.5 was calculated as 8.499999999999998 and failed; no grade was changed.
Step 3 graded (`kits-beastcaller-r2`, `tournament-r4`): 98 of 109 passed, coliseum 8.80. **Redone and passed in `kits-beastcaller-r3`:** Wild Aurochs, Caravan, Sun Manticore (den), Herd, Walking Den, Dust Hare (ride and burrow), Digging Together, Striped Skunk (lick),
Storm Eagle. `icon/nyx_smoke:2:2` has a new picture (a figure tripping out of the smoke). To watch: Sun Manticore is strong on a den without other guests, Caravan is the weakest of its tier one against one. **Known, not fixed:** Moonlit Den and No One Stays Behind do little for a caller with only the hawk.
**Tournament** (owner's decision, 27 December: a mode of its own, 8 or more, also for teams): `cup` = 16 players, `cup2`/`cup3`/`cup4` = 8 teams of 2, 3, 4.
Rules in `server/game/tournament.js`, map `coliseum` in `worldgen.js` (eight pits around the coliseum, all fights of a stage at once), tests in `test/sim-tournament.test.mjs`.
Per stage two powerups and one item; one fight decides, the final takes two wins; whoever is out may watch. Own XP, record and leaderboard (`cup`), no mastery.
Client: `BracketPanel.cs`, one card with four sizes in the menu. Sandbox: `?debug=hud:cup`, `hud:cup-draft`, `hud:cup-team`. Built and played in the browser (solo and duos, whole tournaments, no errors).
**In this order:** (1) Unity build: done, version 202612270149, holds both `Hud.cs` fixes.
(2a) **Critic of the Beastcaller's abilities (`kits-beastcaller-r1`) and of the four redone Tournament items (`tournament-r3`, stored as round 11), 27 December:** passed: Point 8.58, Stampede 8.58,
Lick Wounds 8.54, Shelter 8.50, `system/movement-validation` 8.93, `system/tournament` 8.80. **Redone since, need a grade by a fresh critic** (take them along with step 3): `ability/beastcaller_den` (was 7.76: too tough to tear down,
beasts came back whole when it was gone), `_ride` (8.18: carried a close teammate past him, took a teammate although an enemy was aimed at), `_hawk` (8.24: stopped by whoever stood in between, missing in a Stampede without beasts),
`_burrow` (8.28: left the pits), `map/coliseum` (8.32: through-wall abilities left the pits; now `keepInPit()` in `combat.js`), `icon/nyx_smoke:2:2` (8.38: new idea, a boot caught in the smoke, `smoketrip`). The fixes also touched
three that had passed, so grade them again too: `ability/beastcaller_shelter`, `_lick` (a stunned Mossback protects nobody; aiming at a teammate) and `_stampede` (waits while no beast is out). Wishes not done: cover in the middle of the coliseum, one rock less in pit 3.
(2b) Before that: second grade of the seven redone items on 27 December (`tournament-r2`, stored as round 10 so that it counts as the latest). Passed: `ui/tournament-bracket` 8.62, `clip/warden_Slam` 8.70,
`cardart/spades_J` 8.70. Four were under 8.5 and redone (graded in 2a):
`system/tournament` (was 7.00: a waiting winner could walk over and hit players of another fight; now `apart()` in `combat.js` stops all damage between fights; the final has more health),
`system/movement-validation` (was 7.30: a correction above a tent locked the player inside; now `pushOut()` in `players.js`; whoever half resists a push is only moved the second time within 4 pushes),
`map/coliseum` (was 8.30: the banks of the eight outer pits could be climbed; now an invisible ring like in the coliseum), `icon/nyx_smoke:2:2` (was 8.40: new falling figure `fallman`).
Known: about 1.3% of hard pushes on a good connection still end in a correction, mostly under a metre. Wishes of the critic not done: an opaque bracket panel (`Hud.uss:113`), spectators in the empty stands.
**The new icon and `Kind.Beast` are in the source but not in `public/unity`**: they need the next Unity build. The server and map changes work at once.
(3) Playtesters of 27 December (one for battle royale, one for 1v1 and Tournament). Fixed: the cream flash (a 5x bright ball in `FxPlayer.Burst`; now a small spark, gone up close and with "Reduce flashes"),
Blackjack's cards and keys that stayed for the next character, message `fallen` (who beat you, with what, health left), order of messages at the end of a tournament, seconds and keys in the draft,
storm clock hidden while drafting, way out of the storm in words, list of controls in the settings, 25 gold at the start (was 10), red bar while downed.
**Not done yet, from their reports, worst first:** three one-time hints in the first match (camp, chest, circle); camps that are still alive marked on the minimap; trees, bushes and teammates that block the
camera; key labels under the abilities too small, announcements unreadable against clouds; Blackjack's level-up cards too long; result card covers the fight of whoever does not click "Keep watching"; both
characters and health bars on top while watching a final; an easier first tournament for newcomers; "Really leave?" when already out; red warning areas that climb over bushes; item texts readable later.
Seen in the finished build: coliseum, knock-out message and result card with the reason, no Blackjack cards after changing character, way out of the storm, list of controls, an explosion some metres away.
Not looked at yet: a big explosion right next to the camera, the red bar while downed.
**Phones and tablets, 28 December:** fingers work everywhere (`Player/TouchPads.cs`, `UI/TouchHud.cs`, `UI/Touch.uss`, switched on by `Controls.Touch`): stick left, drag to look right, the ability tiles are the buttons, tap signs, beasts and cards. `tools/dev/phone.cjs` plays on an emulated Android phone. **Owner's report of 28 December (crash, no camps, dying too fast, lag):** (1) Crash: `Sfx.Count` was not the last entry, so every start wrote outside the sound arrays and damaged memory; fixed, and script errors are now caught instead of stopping the game (`FullWithoutStacktrace`). The exact click on a locked ability was never reproduced. (2) Camps: three quarters were gone after 30 s because the bots clear them; they now return 25 s after being cleared (was 100). (3) Full battle royales: players deal 58% to each other (`shared/data/royale.js`), first hit to death went from 5.5 to 8 s in the middle. Blackjack and Beastcaller shots are faster and wider, pointing beasts at somebody is more forgiving. Measure with `tools/dev/fights.mjs` (bots only, solo only). (4) Lag: built for speed instead of size, `Core/FrameKeeper.cs` lowers the resolution by itself, frame rate display in the settings. Not measured on a real phone. `RuntimeSpeedLTO` takes more than 20 minutes to link, so it is `RuntimeSpeed`.
**Balance of all characters, 28 December:** `tools/dev/characters.mjs` plays whole 50-bot battle royales with random abilities, a third of the bots aiming badly. `shared/data/royale.js` holds a damage factor per character and per ability, used only in full battle royales. 340 matches before and 340 (other) matches after: wins went from 0.2-4.8% to 1.7-3.2% (equal would be 2.0%), eliminations per match from 0.33-1.61 to 0.91-1.41. Still uneven: Maren, Beastcaller and Kestrel live longer (average place about 22), Cinder, Nyx and Rivet shorter (27-28); among bots that aim badly Blackjack, Kestrel and Nyx win least (0.4%). Blackjack's cards now bend slightly towards enemies. Bots only: no people, no teams, no duels in these numbers.
**Controllers, 28 December:** Xbox layout, all in `Player/Controls.cs` (`Controls.Pad`), reload on Y as the owner asked; `UI/PadNav.cs` moves a golden frame through the menus. `tools/dev/pad.cjs` plays with a pretended controller; the owner's real one was unknown to the browser (LT chose in the menus, nothing worked in a match), so `public/shell/gamepad.js` now asks for every button once and remembers it (also under Settings, Controller, Set up); after the setup it still did nothing: Unity drops input whose clock is wrong, so `gamepad.js` now sets the time itself (`tools/dev/pads.cjs` tries the kinds of controllers). The owner has not confirmed yet that this was it. `ODD=1` in `pad.cjs` pretends to be such a controller. **Aim assist** for touch and controllers only (`Player/AimAssist.cs`, numbers at the top, a switch in the settings). **The owner hosts on Oracle Sydney** (galebreak.duckdns.org) on a trial machine that Oracle deletes about 27 January 2027: before that, back up and move to a free A1 machine. **Never tried on a real phone**: speed, memory on iPhones and the feel of the thumbs are unknown. In the source but **not in the build**: Blackjack's special says F instead of R on the
upgrade cards (`CardRow.cs`); the next build takes it along. `play.cjs` with CHAR shows wrong ability names on the cards, because it swaps the character behind the menu's back: not a bug of the game.
(4) After that the Beastcaller, in a chat of his own. Small leftovers: Cinder's skin at the shoulder blades, spitter's hind feet, a ready sign for Stone Heart, squads end with much gold,
in solo tournaments of bots Maren and Rivet win most (about 60%), Blackjack and Kestrel least (about 40%).

**C. Looks and sound**
12. Round 7 (`characters-r7`): 34 of 38 passed. Redone since, not graded again: Warlord's Run, Warden's overhead blow (new clip `Slam`, the last entry of
    `ANIM`, only in his model), the resting pose of Cinder's and Blackjack's Death. Known: capes dip into the ground for 0.3 s while somebody falls. Older notes:
12. **Animations and models, 48 items** (`characters-r1.json`). All seven characters have new clips, Nyx a new model, Gloop, golem, spitter and warlord new colours or
    strides. No clip but Death goes more than 12 cm below the ground (Gloop's attack, Cinder's cape). Rivet's red pouch and portrait are fixed too.
    Left: a critic for all of them.
    Nyx has been graded (`characters-nyx-r3`): only her model failed (8.42, `characters-nyx-r4`: shoulder, blade tips, feathers), repaired since. The owner then found her face ugly and, after the
    redo, her eyes too big: she has a new head, which passed with 8.66 (`characters-nyx-r5`). New faces: Kestrel 8.72 and Rivet 8.66 passed (`characters-faces-r2`); Maren 8.64 and robot Blackjack 8.88 too (`characters-r6`). **Item models**: all 37 passed (`models-items-r3`). See section 6.
13. **Props, 14 models: done**, all rebuilt after `models-props-r1.json`. Round 2 (`models-props-r2.json`): 8 of 14 passed; the other six passed in round 3.
14. Icons for all items and upgrades are there, and a model for each of the 37 items on the ground (`tools/blender/props/items.py`, group `items`; critic left).
    **An icon for each of the 672 upgrades: done 26 December** (owner's wish). `tools/icons/upgrades.txt` says which pictures an upgrade uses, `motifs.txt` draws them,
    `tools/blender/.venv/bin/python tools/icons/build.py [preview.png warden]` writes `UpgradeGlyphs.cs` (needs `shapely`, `pillow`). A new or moved upgrade needs a line there: `test/icons.test.mjs`.
    **45 card models with pictures and new names: done 26 December** (owner's wish, table in `docs/design/blackjack.md`); the top card lies on his deck (`DeckCard.cs`) and is the one that flies.
    **Blackjack's effects and sounds: done** (seven own sounds in `tools/audio/render.sh`, cards that fly up at a shuffle, effect id `deal` for a thrown card). Nobody has listened to them yet.

**D. Accounts and server** (`server-accounts-r1.json`, `server-matchmaking-r1.json`)
15. The server side of every point in those files is written (recovery code, sessions, delete, merging a guest, boards by mode and period, late joining, load limits).
    The client now shows it: `AuthScreen.cs` (recovery code once after signing up, "Forgot your password?", adding a guest's progress), `SettingsTab.cs` (devices, new code,
    delete, a warning before a guest signs out), `RecordTabs.cs` (board filters). Critic round 2: 12 of 13 passed. The connection layer failed (6.50): the server refused Blackjack's reload key and disconnected him; fixed, one more grade needed.
16. Mastery count and Northflank texts: done.

**E. Before it is finished**
17. **Critic round of 27 December** (70 items, 60 passed: `characters-r8`, `items-icons-r6`, `kits-maren-r3`, `loot-monsters-systems-r6`, `server-matchmaking-r3`). Redone since, not graded
    again: `warden_Slam`, movement check (new idea: a push gives room only in its own direction, `allowShove`; a stop fades as the client brakes), icons `cinder_phoenix:1:1` and
    `nyx_smoke:2:2`, `river_stone`, cards spades 3, 10, J, clubs 8, 10, Q (all Queen frames). Older rounds:
    **Loot, monsters, systems:** round 2 (`loot-monsters-systems-r2.json`): 30 of 38 passed. The other 8 were redone the same day (tests in `test/sim-redo.test.mjs`): duel (two items
    answered each other without end and could take the server down), movement check (a cheater could fly all match), loot drops, Stone Heart, Warlord, chests, levelling, spectating.
    Round 3: 6 of the 8 passed. Movement check (holding the jump key pulled honest players back to the ground) and Warlord (did not heal after killing its challengers) were redone again;
    round 4 (also the 16 achievements of Nyx, Kestrel, Rivet and Maren): 16 of 18 passed. Movement check and Nyx's Knife Edge redone once more, graded with the server batch in round 5: Knife Edge passed, movement 8.25 (head-on pushes), fixed again: this item has failed five rounds, one more grade needed.
18. **Security review: done 26 December**, nothing to fix. Read: accounts, sessions, limits, connections, message checks, SQL, file serving. Tried against a running server: paths out of
    `public`, odd JSON, `__proto__` and unknown names in every message, oversized and binary messages, floods, another site's address: all refused, the server kept running. `npm audit` is clean.
    Not covered: a real attack with many addresses at once, and the settings of the host itself.
    Left: frame rate on a weak laptop (needs a real one), download size (17 MB with 253 items), counters between single characters.

## 9. Things that went wrong before

- A crash in the browser build shows no names. `tools/dev/unity.sh Fast` now makes a test build that prints the C# function; never commit that build (bigger files).
- `Ui.Button(x, "")` had no label, so setting its text later stopped the whole game. `CutButton.Caption` now makes the label itself.
- Changing a prop in `tools/blender/props` does nothing until `build_props.py <name>` has exported it.

- Four subagents at once emptied the 5-hour limit twice, and work then stood still for hours.
- Interrupted Unity builds leave `public/unity` half replaced. Check that every file in `build.json` exists before committing.
- Only one Unity Editor per project. Blocked addresses such as cdp.cloud.unity3d.com are Unity's statistics and don't matter.
- Balance changed whenever an engine field changed its meaning: read the header of `abilities.js` first.
- `sim-bots`: "everyone levels up" counts only living players, on purpose.
- The owner was asked whether the Ace of Spades may come before the Eight (now it never does). No answer yet; leave it.

## 10. Every item under 8.5, by latest score

From `node tools/quality/gate.mjs`. r = critic round. "Redone" work without a new grade is still listed with its old score.

```
6.50  r2  upgrade/maren_spring:3:2
6.50  r2  system/websocket-layer
7.00  r1  clip/golem_Run
7.28  r1  clip/rivet_Attack2
7.30  r1  clip/cinder_Run
7.42  r1  clip/kestrel_Run
7.43  r1  clip/blackjack_Downed
7.50  r1  clip/warden_Run
7.50  r1  clip/kestrel_Attack2
7.50  r1  clip/rivet_Run
7.50  r1  clip/blackjack_Attack2
7.67  r1  clip/maren_Run
7.70  r1  clip/kestrel_Death
7.70  r1  clip/rivet_Downed
7.90  r1  clip/blackjack_Run
7.90  r1  portrait/rivet
7.95  r1  clip/cinder_Attack2
7.97  r1  clip/kestrel_Downed
8.00  r1  clip/warden_Attack2
8.02  r1  clip/spitter_Run
8.03  r1  clip/maren_Downed
8.05  r1  clip/rivet_Attack1
8.07  r1  clip/cinder_Death
8.10  r1  clip/maren_Attack2
8.13  r1  clip/cinder_Downed
8.15  r1  clip/warden_Downed
8.17  r1  clip/rivet_Fall
8.18  r1  clip/maren_Death
8.20  r1  clip/kestrel_Attack1
8.22  r1  clip/rivet_Cast
8.24  r2  upgrade/maren_spring:4:2
8.25  r5  system/movement-validation
8.35  r1  clip/rivet_Dash
8.36  r1  model/cinder
8.36  r1  model/card_diamond
8.38  r1  clip/blackjack_Death
8.40  r1  clip/kestrel_Fall
8.45  r1  clip/warden_Attack1
8.45  r1  clip/warlord_Run
8.45  r1  clip/kestrel_Jump
8.46  r1  model/gloop
8.47  r1  clip/cinder_Jump
```
