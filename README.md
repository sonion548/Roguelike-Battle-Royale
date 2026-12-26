# Galebreak

A roguelike battle royale that runs in the browser. About 50 players, most of them bots, land on an island with monster camps and
chests, pick powerups as they level up, and fight until one team is left. Solo, duo, trio, squad and a round-based 1v1.

**State:** in development. Six characters are playable in the browser; Blackjack, the seventh, works on the server only.
`HANDOFF.md` lists what is done and what is left.

## Play on your own computer

Needs [Node.js](https://nodejs.org) 20 or newer.

```
npm ci
npm start
```

Open http://localhost:3000. Accounts are kept in `data/db.json` until `DATABASE_URL` points to a Postgres database.

| Key | Does |
|---|---|
| W A S D, mouse, Space | move, look, jump |
| Left and right mouse button | main attack, secondary |
| Left Shift, R | utility, special |
| F | reload (characters with a magazine) |
| E | open chests, revive, interact |
| 1 2 3 | pick a powerup |
| Tab, Esc | players in the match, menu |

## Put it online

Step by step, without prior knowledge: [`docs/Hosting guide.docx`](docs/Hosting%20guide.docx).

| Host | Uses | Database |
|---|---|---|
| Northflank (first choice) | `Dockerfile` | its own PostgreSQL addon |
| Oracle Cloud (backup) | `deploy/oracle/setup.sh` | included in the setup |
| Render (second option) | `render.yaml` | Neon |

The server needs `DATABASE_URL` in production and listens on `PORT` (3000 in the container). `/healthz` answers 200 when it is ready.
All settings are in `.env.example`. One battle royale of 50 takes about 0.2 of a CPU core and 512 MB.

## For developers

- `server/` decides everything, 20 steps a second. `shared/` is used by the server and the browser. `unity/` is the client
  (Unity 6, WebGL); its finished build is committed in `public/unity`, because hosts cannot build Unity.
- `npm test` runs the tests, `node --test test/<file>` one file.
- Architecture, tools and rules: `HANDOFF.md` and `CLAUDE.md`. Licences of bundled tools: `.claude/licenses`.
