# Handoff notes (read this first)

Running log for whoever picks this repo up next. Updated with every commit.
The repo was **empty** when this work started (the earlier session never pushed anything), so
everything here was built from scratch on branch `claude/kind-albattani-gqqiuk`.

## Status

| # | Piece | State |
|---|-------|-------|
| 1 | Blender installed in repo (`tools/blender/.venv`, bpy 5.3) + install script | done |
| 2 | Shared core: rng, noise, world generation, movement controller (`shared/`) | done, `node test/world.test.mjs -v` |
| 3 | Game data: characters, abilities, upgrade tiers, items, monsters, achievements | not started |
| 4 | Server simulation (match loop, combat, ability engine, items, monsters, storm) | not started |
| 5 | Bot AI | not started |
| 6 | Matchmaking, parties, solo/duo/trio/squad, 1v1 duel | not started |
| 7 | Accounts + Postgres persistence + achievements/mastery | not started |
| 8 | Blender models (characters, monsters, props) exported to `public/assets/models` | not started |
| 9 | 3D client (Unity WebGL) | not started |
| 10 | Client UI (menus, loadouts, HUD, drafts, results) | not started |
| 11 | End-to-end tests (headless sim soak, Postgres, Playwright) | not started |
| 12 | `render.yaml` + README deploy guide (Render + Neon) | not started |

## What the user asked for (requirements checklist)

- Roguelike battle royale, "Fortnite x Risk of Rain 2". ~50 players per match on a big map.
- Blender installed in the repo and used to make the models.
- Characters picked before loading in; each has a unique kit.
- Camps of monsters (they attack but hit softly) that drop gold + XP; chests cost gold and give
  items of different rarities with strong, unique effects.
- XP -> level up -> choose 1 of 3 upgrades for abilities in your kit. Upgrades have **tiers**
  (rarities); an ability holds at most **one upgrade per tier**; several different upgrades per tier.
- Alternate abilities per character, unlocked through **achievements**.
- A **mastery passive** per character, unlocked by **winning 10 battle royale games** (solo, duo, trio or squad) with that character. 1v1 wins do not count (decided by the user).
- Every character has a main attack ("shoot"), a secondary and two more abilities. Warden and Nyx keep **melee** main attacks
  (the user left the choice to us, for balance): Warden already leads the bot matches in kills. Both must have a
  ranged main attack as their alternate: Warden has Quakefist, Nyx still needs hers (thrown daggers, weaker per hit
  than Twin Fang up close). Their default secondaries stay ranged.
- **Blackjack**, a character built on luck and a growing deck of cards: `docs/design/blackjack.md`.
- Match ends when one player/team is left. Mostly bots, but queued humans must land in the same match.
- Solo, duo, trio, squad. Plus **1v1**: much smaller map, no camps/chests, multiple rounds, and each
  round both players pick 1 of 3 powerups **and** 1 of 3 items.
- Accounts so progress persists, stored in Render Postgres (or Neon). Explain the Render + DB setup.

## Architecture (decided)

- **Node 20+, ES modules everywhere on the server.** `express` (static + REST auth), `ws`, `pg`.
- **Client: Unity 6 exported to WebGL** (user's choice; Unreal has no official browser export). The
  build is served by the Node server. Needs the Unity hosts allowed and the user's Unity sign-in.
- `shared/` is imported by the server and also runs in the browser next to Unity (a `.jslib` bridge
  hands terrain, props and movement results to C#), so world generation exists only once.
- **World generation is deterministic from a seed.** The server sends just the seed.
- **Server authoritative** except the local player's own kinematic movement: the client moves itself
  with `shared/movement.js` and reports position; the server sanity-checks speed and drives dashes and
  knockback with `move` messages. Bots and monsters use the same controller on the server.
- Wire format: `shared/protocol.js` (single source of truth; must stay JsonUtility-friendly).
- Controls: WASD, mouse aim, LMB primary, RMB secondary, Shift utility, R special, Space jump,
  E interact, 1/2/3 pick card, Tab scoreboard.
- Persistence: `DATABASE_URL` -> Postgres. Without it, a JSON file in `data/` for local dev.

## Interfaces between the pieces

Characters: `warden` (hammer tank), `kestrel` (bow, mobility), `cinder` (fire mage), `rivet`
(turrets/gadgets), `nyx` (stealth daggers), `maren` (water, healing/control).
Monsters: `gloop`, `stalker`, `spitter`, `wisp`, `golem`, `warlord` (boss).

Data (`shared/data/`, re-exported by `index.js`):
- `characters/<id>.js` exports `{id, name, title, desc, hp, speed, damage, abilities: [[slot0 abilities], ...4], mastery}`.
  Each slot has a default ability plus at least one alternate with `unlock: achievementId`.
- An ability is `{id, name, desc, slot, cd, charges, kind, params, upgrades: {1:[3],2:[3],3:[3],4:[3]}}`.
  An upgrade is `{id, name, desc, mods}`; the ability engine interprets `kind`, `params` and `mods`.
- `items.js`, `monsters.js`, `achievements.js`, and id lists `CHAR_IDS`, `MONSTER_IDS`,
  `PROJECTILE_IDS`, `ZONE_IDS`, `DEPLOY_IDS`.

Match (`server/game/match.js`), transport-agnostic, never touches sockets or the database:
```
new Match({ id, mode, seed, players, send, onPlayerDone, onEnd })
  players: [{ id, name, human, charId, loadout:[4 ids], mastery:bool, team }]
  send(playerId, msg)            called for humans only
  onPlayerDone(playerId, result) once per human: {place,total,won,kills,damage,level,seconds,charId,mode,stats:{}}
  onEnd(match)
match.start() / tick() (one 50 ms step) / handle(playerId, msg) / leave(playerId) / over
```
Bots live in `server/game/bots.js`: `new BotBrain(match, player).think(dt)` fills `player.input`, the
same structure human `input` messages fill.

Models: Blender scripts write `public/assets/models/<group>/<name>.glb` and
`unity/Assets/Models/<group>/<name>.fbx`; groups `characters`, `monsters`, `props`, `chests`, `deploy`,
`items`. Metres, feet at origin, facing glTF +Z, shared palette texture so everything can batch.

## Conventions

- Tick rate 20 Hz. Units are metres/seconds. Y is up. Map is centred on the origin.
- Damage numbers are **coefficients of the attacker's base damage** (1.0 = 100%).
- Ability slots: 0 primary, 1 secondary, 2 utility, 3 special.
- Upgrade tiers 1-4 (I Common, II Rare, III Epic, IV Legendary), 3 options per tier per ability.
- Item rarities: common, rare, epic, legendary.
- Do **not** commit `tools/blender/.venv` (886 MB) or `node_modules`; the exported `.glb` files in
  `public/assets/models` **are** committed so deploys never need Blender.

## Blender

- `bash tools/blender/install.sh` creates `tools/blender/.venv` (Python 3.13) and pip-installs the
  official `bpy==5.3.0` wheel (Blender as a Python module).
- Models are generated by Python scripts (`tools/blender/*.py`) and exported as GLB. Rebuild with
  `npm run models`.

## Next steps

See the status table: work top to bottom.

## Agents and skills

`.claude/agents` and `.claude/skills` hold a vetted subset of these MIT / Apache-2.0 repositories
(licences in `.claude/licenses`): VoltAgent/awesome-claude-code-subagents, wshobson/agents,
vercel-labs/skills (find-skills), gamedev-skills/awesome-gamedev-agent-skills, EL4CTEO/blender-skills,
arjun988/blender-skills, Leonxlnx/earshot. All 83 gamedev-skills skills are installed at the user's request; the
ones for other engines (Godot, Unreal, Roblox...) don't apply here. `.claude/settings.json` also registers the full wshobson/agents marketplace
(93 plugins) and enables the 10 relevant ones. The agents' `model:` line was changed to `inherit`.

## Quality gate (user requirement)

Every finished item is graded separately by an independent critic (`.claude/agents/game-critic.md`,
`docs/quality/RUBRIC.md`). Under 8.5 means that item is redone. `node tools/quality/gate.mjs` shows the state.

## Third-party game libraries

Measured on the 1024 m island with `node tools/bench/libs.mjs`:
- `recast-navigation` (MIT): navmesh in about 0.9 s, camp-to-camp path about 0.15 ms. Use for bot and monster routes.
- `yuka` (MIT): steering and separation, 120 agents about 1 ms per tick. Optional for bots; remove if unused.
- `@dimforge/rapier3d-compat` (Apache-2.0, dev only): reference to check our collision against. Our own raycast is
  faster and agrees on all but about 0.1% of shots. 200 dynamic crates cost 13 ms of a 50 ms tick, so no server rigid bodies.
- Unity, embedded in `unity/Packages` (all MIT): UniTask (async without garbage), LitMotion (tweens; needs
  com.unity.burst, collections, mathematics), NovaShader (URP particle shaders). Client physics is Unity's built-in PhysX.

## Sound

`bash tools/audio/install.sh` installs earshot (MIT, pinned) into `tools/audio/.venv` (418 MB, not committed).
Render sounds with `tools/audio/.venv/bin/earshot make "<words>" -o x.ogg --seed 1`; read `.claude/skills/earshot`.
Rendered files belong in `unity/Assets/Audio`, with the exact commands kept in a script so any sound can be redone.
