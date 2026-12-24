# Quality gate

Every item in the game is graded on its own by an independent critic. **Below 8.5 is redone.** A good
item is never redone because its neighbour is weak, and a weak item never passes on a group average.

## What counts as one item

- Art: each character, monster, prop, chest, deployable, projectile and item model; each animation clip.
- Kits: each ability, each upgrade, each alternate ability, each mastery passive.
- Loot: each item. Enemies: each monster's behaviour. Achievements: each achievement.
- Systems: each on its own (storm, camps, chests, levelling, matchmaking, duel rounds, accounts, bots...).
- Client: each screen, each HUD element, each effect, each sound, camera, movement feel, each biome.

## Scale

| Score | Meaning |
|---|---|
| 10 | Best in class: would be singled out for praise next to the leading games of the genre |
| 8.5 | Would ship in a well-reviewed commercial game of this style; a reviewer would find no real fault |
| 7 | Works, but a player would notice a specific weakness |
| 5 | Placeholder quality |
| 3 | Broken, unreadable or misleading |

Compare with popular games for the *level of quality*, in the same style (stylised, real-time, browser
budget). Name the benchmark and the concrete difference. Never ask for another game's design, character,
name or art to be copied: this game must stay original.

## Criteria (each scored 0-10)

- **model**: silhouette, form, color, detail, technical (budget, normals, UVs, scale, origin, export)
- **animation**: weight, readability, timing, polish
- **ability / upgrade / item / mastery**: fun, distinct, clarity, balance, works (proved by running it)
- **enemy**: threat (attacks, but not too much damage), readability, variety, works
- **system**: works, robust, pacing, fairness
- **ui**: clarity, hierarchy, style, states, accessibility
- **effect / sound / feel**: impact, readability, style, performance
- **code** (server modules): correct, robust, security, performance, maintainable

Overall = average of the criteria, but never more than 1.5 above the weakest one, so a single serious
flaw cannot be averaged away. `tools/quality/gate.mjs` calculates it; critics give criteria, not totals.

## Rules for the critic

1. Look at evidence: render models from several angles and look at the pictures, run abilities in the
   simulation, open screens. No evidence means `"score": "ungraded"`, never a guess.
2. Grade what is there, not the effort, the plan or the builder's description of it.
3. Every criterion under 9 needs a specific, buildable improvement ("widen the shoulders about 20% and
   darken the boots", not "make it more interesting").
4. Do not inflate a score to finish sooner, or lower one to look strict. Uniform scores across a batch are a warning sign.
5. The critic never edits the work. The builder never grades it. A redo is graded by a fresh critic, who
   sees the earlier feedback only after scoring.

## Record

One JSON file per batch, `docs/quality/scores/<batch>-r<round>.json`:

    {"batch": "characters", "round": 1, "items": [{"id": "model/warden", "type": "model",
      "criteria": {"silhouette": 8, "form": 7.5}, "benchmark": "...", "evidence": ["path or command"],
      "good": "...", "improve": ["..."]}]}

`node tools/quality/gate.mjs` prints what passed, what must be redone and why, and exits 1 until all pass.
