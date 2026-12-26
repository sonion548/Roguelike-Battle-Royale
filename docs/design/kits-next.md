# The four unfinished kits: Nyx, Kestrel, Rivet, Maren

Each has four default abilities and a passive with plain stats. Each needs: 12 upgrades per default ability (3 options in each
of 4 tiers), one alternate ability per slot with 12 upgrades of its own (unlocked by the existing achievements
`<char>_ach0` to `<char>_ach3`), and a mastery that does something. 8 abilities, 96 upgrades and a mastery per character, like
Warden, Cinder and Blackjack.

## Rules from the owner

- Every character has a primary "shoot", a secondary and two more abilities.
- Three upgrades are offered per level-up. An ability holds one upgrade of each tier. Higher tiers are clearly stronger.
- Alternates come from achievements, the mastery from 10 battle royale wins.
- Nyx keeps melee daggers as her default. Her alternate primary is thrown daggers, weaker per hit than Twin Fang up close.
- Everything original: no ability, name or character taken from another game.

## Identity: what each kit must feel like

| Character | Feels like | Each branch should ask |
|---|---|---|
| Nyx, assassin | choosing the moment: in, kill, gone | Do I strike now or wait? From where? How do I get out? |
| Kestrel, archer | distance and rhythm, never standing still | How far away am I, and am I moving? |
| Rivet, tinkerer | preparing ground and machines | Where do I build, and how do I lure them there? |
| Maren, tide | control and healing, alone and in a team | Whom do I hold, and whom do I keep alive? |

Maren has to work in solo and 1v1, where nobody else needs healing. Nyx has the least health and lost 90% of level 1
duels against Blackjack: she needs a way in that costs skill, not more health. Rivet, Kestrel and Maren average under 0.4 kills
in solo matches with bots, Warden 2.9 and Cinder 1.2: bring all four up to Cinder's level, also at level 1.

## What three critic rounds taught us

Do:
- Upgrades that change how or where you play, not only a number. A choice between three different plans per tier.
- A clause for a lone enemy on every upgrade that lives from crowds. A miss that still does something.
- Texts with exact numbers, measured on a victim, written from the measurement.
- Cap everything that can hit twice: per enemy and per press (`perCast`, `per: 'target'`), above all pulls, pushes and explosions.
- Test every tier IV with every lower upgrade. Later upgrades must not lose what earlier ones gave.
- Place effects where the player expects them, also when aiming down, moving, or facing away.

Avoid:
- "+1 charge", "takes more damage", plain slows, immunity, executes and "ends in a blast" as the whole idea.
- The same idea in two tiers or two characters. No upgrade that is a bigger copy of its neighbour.
- Stuns on top of the ability's own stun; pulls too weak to hold a runner.
- Loops: refunds from follow-ups, triggers that trigger themselves.
- Trusting unit tests alone: play each upgrade in a scene and look at what happens.

## Technical limits

- Prefer the existing looks in `shared/data/ids.js`. Each new projectile, zone, deployable or effect id needs a model or an effect
  made for it: append only, few, and list them in the report.
- Bots must be able to use every alternate ability.
- A 50-player match has to fit 0.2 of a CPU core.
- `node test/sim-data.test.mjs`, a `test/sim-kits-<char>.test.mjs` (all pairs and full sets) and behaviour tests per character.
