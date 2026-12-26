# Roguelike battle royale (Node server + Unity 6 WebGL client)

Read `HANDOFF.md` once at the start: what the owner wants, what is done, what is left. Update it whenever something in it changes.

## Keep usage low (the owner's limit runs out quickly)

Measured on the first long chat: about 90% of the usage came from subagents, and 63% of all text read was command output.
Every turn reads the whole conversation again, so a long conversation makes each step dearer.

- One job per chat. When a job from `HANDOFF.md` is done: update the file, commit, push, and tell the owner to start a new chat.
- Do the work yourself. Use a subagent only when the owner asks, or for the critic; one at a time, always a **fresh** one with
  a short brief. Never resume an old one that has a long history.
- One critic per finished batch, not per item: it still grades **every item separately**.
- Print little: at most about 60 lines per command. Send long output to a file and `grep` it. Read parts of files, not whole ones.
- Look at one combined picture instead of many. Render small.
- Don't load a skill unless the job needs it. Skills for other engines are hidden in `.claude/settings.json`; `/name` still works.

## Rules

- Under 8.5 of 10 from the critic means that item is redone, and only that item (`docs/quality/RUBRIC.md`, `node tools/quality/gate.mjs`).
- Everything original: no names, characters or abilities from other games.
- `public/unity` always holds one complete build, because hosts cannot build Unity.
- Don't break JsonUtility: `shared/protocol.js` is the only definition of the messages.
- Never put passwords or database addresses in the repository or the chat.

## Commands

- `npm start` (port 3000), `npm test`, one file: `node --test test/<file>`
- `tools/dev/setup.sh [blender] [unity] [audio] [postgres]`, `tools/dev/unity.sh Fast|Run`, `tools/dev/faces.sh <dir>`
- `tools/blender/.venv/bin/python tools/blender/build_characters.py <name>`
- `PORT=3200 node tools/dev/play.cjs <prefix> 120 0 30` plays the browser build by itself
