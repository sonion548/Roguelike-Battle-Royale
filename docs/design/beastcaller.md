# Beastcaller (character 8): design; steps 1 and 2 of 5 are built

The owner's idea, 27 December. **Bold** = the owner's own words or wish; the rest is a proposal.

- **Starts with one decent pet and recruits more through upgrades, mythical beasts as Epic and Legendary.** **Primal look.** **Squishy.**
- He hardly fights himself. His strength is where his beasts stand, so an enemy has two answers: kill the beasts, or get past them to him.
- Everything original: no beast, name or ability from another game.

## Look

Lean, barefoot, 1.8 m. A carved wooden mask with antlers, ochre and bone paint, a mantle of mixed furs and feathers, bone charms on cords, a
crooked staff with a hanging horn. Colours nobody else has: moss green, ochre, bone. In the distance the antlers identify him.

## Numbers to start from

Health 135 (Blackjack 140, Cinder 150), speed 7.2. His own hit is weak; about 80% of his damage comes from beasts.
**Built numbers (step 2) are in `shared/data/characters/beastcaller.js` and `shared/data/beasts.js`; where they differ from this file, they were changed by measuring.**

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
4. **Stampede** (special, agreed by the owner on 27 December). Horn call: all beasts run through a 7 m wide lane, 26 m long, and trample what is in it. Each kind
   adds its own: attackers damage, guards push aside, runners slow. The more he has recruited, the bigger it gets, and afterwards all stand at the far end: strong, but he is alone.
   Alternate, *The Den*: a den for 12 s in which fallen beasts return at once and wounded ones heal.

Mastery, **True Form**: **attack beasts gain rage by dealing and taking damage. At full rage they change into their true form for 8 s: another model, more health and damage, a
better attack.** One at a time, so that it stays readable; the rage of the others waits.

## Upgrades: 12 per ability

**Where beasts come from (owner's decision, 27 December): attack beasts are upgrades of the left mouse button, support beasts of the right mouse button,
movement beasts of the third ability.** The fourth ability recruits nobody; its upgrades change what the whole pack does.

**Most upgrades are beasts, some buff all beasts of that type (owner's decision, 27 December).** For the first three abilities every tier has two beasts and
one pack upgrade: 8 beasts and 4 pack upgrades per ability. Epic and Legendary beasts are mythical.

| Tier | Attack beasts (left mouse) | Buffs all attack beasts |
|---|---|---|
| Common | Bristle Boar: short charge, knocks back. Marsh Lynx: quick, bleeding claws | Sharp Teeth: 15% more damage |
| Rare | Twin Adders: small, poison. Tusk Ram: stuns whoever it runs into | Closing In: they surround the target, and each one biting it makes the others faster |
| Epic | Emberhorn: leaves a burning trail. Glass Panther: unseen until it strikes | Blood Scent: more damage to wounded enemies, and rage fills faster |
| Legendary | Stormmane: leaps, lightning at the landing. Three-Jawed Wyrm: bites three enemies at once | Alpha: each click commands two, and two can be in true form at once |

| Tier | Support beasts (right mouse) | Buffs all support beasts |
|---|---|---|
| Common | Moss Toad: small healing circle. Shell Crab: a short barrier | Thick Hide: 25% more health |
| Rare | Quill Badger: hurts whoever hits the target. Lantern Moth: shows hidden enemies nearby | Watchful: they come by themselves when the target drops below 35% health |
| Epic | Dawn Stag: strong heal, removes slows and burns. Frost Bear: slows everyone near the target | Shared Blood: what heals the target heals him by half |
| Legendary | Old Mountain: a stone giant, a wall that shots do not pass. White Hind: saves the target from one deadly hit | Herd: two guard at once |

| Tier | Movement beasts (Shift) | Buffs all movement beasts |
|---|---|---|
| Common | Dust Hare: a second, shorter dash. River Otter: fast through water, slides on land | Light Load: 15% further |
| Rare | Cliff Goat: leaps high, up onto roofs. Rhino Calf: pushes enemies aside on the way | Fresh Legs: shorter cooldown after a recall |
| Epic | Mist Heron: glides, unseen while in the air. Shadow Fox: leaves a copy that runs on | Slipstream: rider and beasts are faster for 3 s |
| Legendary | Sky Serpent: carries him and teammates beside him far. Comet Horse: one long ride, he can command while riding | Caravan: teammates nearby are carried along |

**Alternates share the 8 beasts of their slot** and have 4 pack upgrades of their own: an alternate is another way to command the same animals. Otherwise he would need
48 beasts. The fourth ability has 12 upgrades for the whole pack in both versions.

With four upgrades per ability and one Legendary he owns at most the first beast plus four more per type.

## Rules that keep it fair and fast

- At most 6 beasts on the field, 4 of them attackers. Whoever recruits more rotates; a fallen beast returns after 12 s.
- Beasts take damage and can be killed, do not go further than 35 m from him, and their kills are his.
- Beasts lose stealthed enemies like monsters do. Area damage hits each beast fully: that is their weakness.
- 5 players of 50 with 6 beasts each are 30 more bodies: fewer than the camp monsters, but measure the server tick and the snapshot size first.

## What has to be built, in this order

1. **Done 27 December.** Server: a companion that moves like a monster and belongs to a player. Commands, row, recall, return.
   `server/game/beasts.js` (its header explains orders and row), animals in `shared/data/beasts.js`, tests `test/sim-beasts.test.mjs`. For step 2:
   - A character gets animals through `pack: [{ id, slot }]` in his data file; upgrades call `recruit(p, id, slot)`. Nobody has a `pack` yet, so nothing in the game has changed.
   - `pointing()` (click = one, holding 0.35 s = all) is tested but not connected to the left mouse button: that is the primary ability of step 2. R already calls them back.
   - Limits per type at once: 4 attackers, 1 guard, 1 mount (`BEAST_RULES.most`); Herd raises the guards to 2. Guards and mounts only follow so far; their jobs are step 2.
   - Decided on the way: at his heel an attacker goes for whoever hurts him or comes within 7 m, but does not wake a sleeping camp; a monster fights the beast that bit it, not him;
     a beast that cannot reach him is brought to his side after 2.5 s, never while under orders; unhurt for 6 s it heals 4% a second; no gold or kill for killing one.
   - Measured, 50 players, 5 callers with 4 hounds: server tick +3%, his own snapshot 1.0 to 1.4 KB.
   - Rage (True Form) is not in the messages yet: add it to `pack` together with the mastery.
2. **Done 27 December.** The 8 abilities (`server/game/beastKit.js`), bots that use all of them, balance against the other seven. Tests `test/sim-beastcaller.test.mjs`.
   - He is in `COMING_IDS` (`ids.js`), not in `CHAR_IDS`: the simulation, the lab and the tests know him, but menus, accounts, bots of real matches and the browser do not. After step 5 the name moves over.
   - Decided on the way: a click also throws a bone (25%), so the button always does something. An ability brings its first animal along (`pack` in the data): Hawk Whistle has no hound, Burrow has a
     Loam Digger instead of the elk. That makes **28** animals for step 4 (8 per type, hound, Mossback, elk, digger) and a hawk that is only a flying shot.
   - When the last guard or mount has fallen, its button waits until one is back; the ordinary cooldown shows the seconds. Nobody can recall a guard at work or a mount with a rider.
   - An elk sent to a teammate carries them the way they are running, or to him if they stand, and frees them from roots. A teammate taken by Burrow comes up beside him.
   - Changed by measuring: hound 70% of his health and 14 m/s (was 45%, 10.6: it was in reach of its prey only 11 to 27% of the time), his base damage 16, Shelter takes 50% (was 40%), and in the Den
     beasts that fall while it stands return after 4 s (at once was worth 30 points of rounds won).
   - Rounds won by bots when nobody has upgrades: 47% with the standard kit, 44% with all alternates, 57% with only the hawk, 53% with only the den (other characters 28 to 60%). Without items too
     he wins 66 to 79% (critic): items help his beasts less than they help others. Weak against Warden and Nyx (about 20%), strong against Kestrel (about 70%).
     He has no upgrades yet and the others do, so real duels say nothing until step 3; measure again then.
   - Stand-ins until step 4: the bone looks like `rock`, the hawk like `dove`, the den like `repair_beacon`.
3. 96 upgrades, tests (`checkCombos` including pairs of one tier), achievements.
4. Models: him, 28 beasts (8 per type and the 4 he starts with), a hawk and a bone as shots, the den, true forms for the 9 attack beasts; clips; icons for 96 upgrades and 8 abilities; portrait; sounds.
5. HUD: row of beasts with health and rage. Critic for every item.
