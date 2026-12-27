# Beastcaller (character 8): design, not built yet

The owner's idea, 27 December. **Bold** = the owner's own words or wish; the rest is a proposal.

- **Starts with one decent pet and recruits more through upgrades, mythical beasts as Epic and Legendary.** **Primal look.** **Squishy.**
- He hardly fights himself. His strength is where his beasts stand, so an enemy has two answers: kill the beasts, or get past them to him.
- Everything original: no beast, name or ability from another game.

## Look

Lean, barefoot, 1.8 m. A carved wooden mask with antlers, ochre and bone paint, a mantle of mixed furs and feathers, bone charms on cords, a
crooked staff with a hanging horn. Colours nobody else has: moss green, ochre, bone. In the distance the antlers identify him.

## Numbers to start from

Health 135 (Blackjack 140, Cinder 150), speed 7.2. His own hit is weak; about 80% of his damage comes from beasts.

## Controls

| Key | What |
|---|---|
| Left mouse | **Point: a beast goes there, or attacks the enemy pointed at** |
| Right mouse | **Guard beast to himself or a teammate** |
| Shift | **Movement beast, for himself or a teammate** |
| F | Fourth ability |
| R | **Calls all beasts back to him** (as Blackjack: R is the reload key, the special moves to F) |

**Choosing a beast, in a set order:** each click commands the next beast in the row; its picture is lit in the HUD. Holding the button sends all of them. **Choosing by
hand:** the mouse wheel moves the light, and a setting stops it from moving on by itself.

## Abilities (standard / alternate)

1. **Point** (primary). First beast: Scrub Hound, bites for about 60% twice a second, 45% of his health.
   Alternate, *Hawk Whistle*: birds that dive at what he points at and return. Safer, less damage.
2. **Shelter** (secondary). A Mossback stands in front of the target: takes 40% of its damage for 5 s and heals. Teammate under the crosshair, otherwise himself.
   Alternate, *Lick Wounds*: no protection, but a strong heal over time that ends when the target is hit.
3. **Run With Me** (utility). A Long-Legged Elk carries him 12 m over everything; on a teammate it runs to them and carries them.
   Alternate, *Burrow*: a Digger pulls him underground for 1 s and brings him up where he aimed.
4. **Stampede** (special, the proposal for the open fourth slot). Horn call: all beasts run through a 7 m wide lane, 26 m long, and trample what is in it. Each kind
   adds its own: attackers damage, guards push aside, runners slow. The more he has recruited, the bigger it gets, and afterwards all stand at the far end: strong, but he is alone.
   Alternate, *The Den*: a den for 12 s in which fallen beasts return at once and wounded ones heal.

Mastery, **True Form**: **attack beasts gain rage by dealing and taking damage. At full rage they change into their true form for 8 s: another model, more health and damage, a
better attack.** One at a time, so that it stays readable; the rage of the others waits.

## Upgrades: 12 per ability, 96 in all

**Where beasts come from (owner's decision, 27 December): attack beasts are upgrades of the left mouse button, support beasts of the right mouse button,
movement beasts of the third ability.** The fourth ability recruits nobody; its upgrades change what the whole pack does.

For the first three abilities every tier has one new beast, one lesson (how they behave) and one bond (what he and they do for each other).

| Tier | Attack beast (left mouse) | Support beast (right mouse) | Movement beast (Shift) |
|---|---|---|---|
| Common | Bristle Boar: short charge, knocks back | Moss Toad: heals a little in a small circle | Dust Hare: a second, shorter dash |
| Rare | Twin Adders: small, poison | Quill Badger: hurts whoever hits the target | Cliff Goat: leaps high, up onto roofs |
| Epic (mythical) | Emberhorn: burning trail | Dawn Stag: strong heal, removes slows and burns | Mist Heron: glides, unseen while in the air |
| Legendary (mythical) | Stormmane: leaps, lightning at the landing | Old Mountain: a stone giant, a wall that shots do not pass | Sky Serpent: carries him and teammates beside him far |

Examples of lessons and bonds for the left mouse button:

| Tier | Lesson | Bond |
|---|---|---|
| Common | bites slow | he heals a little from bites |
| Rare | beasts surround the target instead of queueing | a fallen beast makes the others faster |
| Epic | all attack the pointed enemy together | damage he takes gives rage |
| Legendary | every click commands two | two true forms at once |

With four upgrades per ability and one Legendary he owns at most the first beast plus four per ability.

## Rules that keep it fair and fast

- At most 6 beasts on the field, 4 of them attackers. Whoever recruits more rotates; a fallen beast returns after 12 s.
- Beasts take damage and can be killed, do not go further than 35 m from him, and their kills are his.
- Beasts lose stealthed enemies like monsters do. Area damage hits each beast fully: that is their weakness.
- 5 players of 50 with 6 beasts each are 30 more bodies: fewer than the camp monsters, but measure the server tick and the snapshot size first.

## What has to be built, in this order

1. Server: a companion that moves like a monster and belongs to a player (`deploys` stand still, drones only hover). Commands, row, recall, return.
2. The 8 abilities, bots that can use them, balance against the other seven.
3. 96 upgrades, tests (`checkCombos` including pairs of one tier), achievements.
4. Models: him, about 12 beasts, 4 to 6 true forms; clips; icons for 96 upgrades and 8 abilities; portrait; sounds.
5. HUD: row of beasts with health and rage. Critic for every item.
