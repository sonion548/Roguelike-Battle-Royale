# Blackjack - "The Long Odds"

A gambler who fights with a deck of cards he builds during the match. Seventh playable character, id `blackjack`,
he/him. He is a casino automaton (the owner's wish, 26 December 2026): enamel shell, dark glass face with glowing eyes,
slot machine reels in his chest and its lever on his head. Everything about him is a roll, a draw or a spin, but the player can always see the odds and react to them.

## Rules set by the owner (do not change)

1. His primary throws cards from a deck of the cards he has collected so far. Every card has its own effect.
2. He starts with 8 cards with basic effects.
3. Upgrades give him stronger and more unusual cards. A card he gains stays in his deck for the rest of the match.
4. The deck is his magazine. A card he owns once comes up once per magazine, never twice.
5. Reloading shuffles the whole deck into a new random order.
6. The rest of the kit is mostly based on chance, and unique.
7. The game's own rules still apply: three cards to choose from per level, one upgrade of each tier per ability, higher
   tiers are stronger, alternates come from achievements, mastery from 10 battle royale wins.

## Principles

- **Good or great, never useless.** A bad roll is still worth the cooldown. Luck decides what happens, not whether.
- **Visible luck.** The next card, the cards left, the dice total and the reels are shown, so that a good player can
  save the right card for the right moment. The order beyond the next card stays hidden, also in the network messages.
- **The server rolls.** All chance comes from the match's own random generator, never from the client.
- **Fair on average.** Average damage matches the other characters; only the spread is wider.

## Slot 0, primary: Deal

Throws the top card of the deck: a fast, straight projectile, about 0.4 s per card, range 45 m. When the deck is empty he
reloads by himself (about 1.8 s, attack speed shortens it); a reload key does it early. Moving, jumping, the other
abilities and being hit do not cancel a reload. He starts a match and every 1v1 round with a fresh shuffled deck.
A card gained in the middle of a magazine is slipped into a random place among the cards that are left.
Effects of items that repeat or refund an attack repeat the same card; they never deal a card twice from the deck.

Suits have one meaning everywhere: **Spades** hurt, **Hearts** heal, **Clubs** control, **Diamonds** are luck (crits).

| Starting card | Copies | Effect |
|---|---|---|
| Seven of Spades | 2 | plain damage |
| Nine of Spades | 1 | more damage |
| Four of Hearts | 2 | less damage, heals him a little |
| Five of Clubs | 2 | less damage, short slow |
| Six of Diamonds | 1 | less damage, high chance to crit |

| Tier | Option | Cards added |
|---|---|---|
| I | Pair of Jacks | 2 Jack of Spades: hits hard and passes through enemies |
| I | Bleeding Hearts | 2 Eight of Hearts: heals more, the excess becomes barrier |
| I | Heavy Clubs | 2 Ten of Clubs: small burst that shoves |
| II | Queen of Hearts | the enemy hit is smitten for 5 s: everything he does to it heals him |
| II | King of Clubs | shockwave that throws enemies up |
| II | Ace of Diamonds | jumps between enemies; with one enemy it turns round and strikes again |
| III | Wild Card | becomes the previous card and the next one at once |
| III | Dead Man's Hand | Eight of Spades marks, Ace of Spades detonates the mark. Ace first: it goes back among the cards left, once |
| III | Marked Cards | 2 cards that each take the next two cards along with them |
| IV | The Joker | one of six wild outcomes, all strong and all different |
| IV | Royal Flush | Ten to Ace in one royal suit; land three or more of the five in one magazine for a finale |
| IV | Twenty-One | cards that hit add up their value; exactly 21 pays out in a large blast, going over starts again at zero |

**Every upgrade of his other three abilities also adds one card** that fits its theme, so that every level-up grows the
deck. The offer has to say which card it adds and what that card does.

## Slot 1, secondary

- **Loaded Dice** (default): lobs two dice that burst together. The total of 2 to 12 sets damage and radius, doubles burst
  twice, a double six is a jackpot. The total is shown at the impact.
- **Heads or Tails** (alternate): flips a coin that he then shoots. Heads: a piercing beam. Tails: the coin ricochets back,
  heals him and returns part of the cooldown.

## Slot 2, utility

- **Sleight of Hand** (default): a reliable blink where the player aims it; the luck is what falls out of the sleeve: smoke that hides
  him, a barrier, a burst of speed, or his dice back. Never the same trick twice in a row.
- **Quick Shuffle** (alternate): a slide that reloads the deck at once and gives two random cards a golden edge: they count
  double in this magazine.

## Slot 3, special

- **Jackpot** (default): three reels spin for under a second and stop one after another. Four symbols, each with its own
  attack: Bomb, Heart, Bolt, Crown. Two of a kind is stronger, three of a kind is the jackpot (1 in 16) and is seen and heard
  far away.
- **Hit or Stand** (alternate): each press draws a number card and adds to a total that
  floats over his head; wait, and he stands. The closer to 21, the bigger the blast around him; exactly 21 is devastating. Over
  21 he is bust: a small blast and a barrier as a consolation. Enemies can see the total and run, or gamble that he busts.

## Mastery: The House Always Wins

Dice, coins, reels and sleeve are rolled twice and the better result counts. The first card after every reload is dealt twice.

## Look and sound

Lean, elegant, always moving: a coin over the knuckles while idle, the whole deck in the left palm. Two fingers of the right hand flick the top card straight off it; the hand never holds the card. 
Black tailcoat with a deep red lining, ivory shirt, gold trim, dealer's visor or low top hat with a card in the band.
An original person: no likeness to card-throwing characters from other games, comics or series.
Cards read by suit at a distance through colour AND shape: Spades violet, Hearts red, Clubs green, Diamonds blue; upgraded cards
glow in their tier colour. Sounds: card snap, riffle shuffle as the reload, dice clatter, coin ring, reel ticks.

## Interface

A hand of cards next to the crosshair: the next card large with its name, how many are left, the reload as a riffle.
A deck view (in the build screen) lists every card owned, with copies and effects. Colour is never the only sign.

## Names, pictures and models of the 45 cards (26 December, asked by the owner)

Each card has a name of its own, many after tarot cards; the playing card it is (`face`) still counts for poker hands and Twenty-One. Each has a carved picture as a
model (`tools/blender/characters/cardart.py`, `build_characters.py cards`): frame colour = suit, outline = rank. The **top card floats on his deck** where everybody can
see it, enemies too, and the card that flies is that card. The order below the top card stays hidden.

| Tier | Card | Name | Picture (function in `cardart.py`) |
|---|---|---|---|
| start | Seven of Spades | Cutthroat | dagger |
| start | Nine of Spades | First Blood | target |
| start | Four of Hearts | Temperance | potion |
| start | Five of Clubs | The Hermit | snail |
| start | Six of Diamonds | Lucky Break | clover |
| I | Jack of Spades | The Impaler | spear |
| I | Eight of Hearts | Blood Moon | bat |
| I | Ten of Clubs | Strength | fist |
| I | Two of Diamonds | Stolen Hour | hourglass |
| I | Two of Clubs | Dead Weight | anchor |
| I | Six of Hearts | Fleetheart | wingheart |
| I | Three of Spades | Triple Cross | splinters |
| I | Eight of Diamonds | The Star | comet |
| I | Nine of Clubs | Hook and Sinker | hook |
| II | Queen of Hearts | The Lovers | cupid |
| II | King of Clubs | Hellmouth | volcano |
| II | Ace of Diamonds | Shatterstar | gem |
| II | Queen of Spades | Bloodrose | rose |
| II | Jack of Hearts | Heartguard | shield |
| II | Jack of Clubs | The Tower | bolt |
| II | Jack of Diamonds | The Torchbearer | torch |
| II | Queen of Clubs | Shattered Steel | brokensword |
| II | Queen of Diamonds | Golden Vow | ring |
| III |  | The Magician | pinwheel |
| III | Eight of Spades | The Condemned | skull |
| III | Ace of Spades | Death | scythe |
| III | Three of Spades | Third Eye | eye |
| III | King of Spades | The Executioner | axe |
| III | King of Hearts | The Phoenix | phoenix |
| III | Seven of Clubs | Event Horizon | vortex |
| III | King of Diamonds | House Money | chips |
| III | Ten of Diamonds | The Comeback | boomerang |
| III | Five of Spades | Short Fuse | bomb |
| IV |  | The Fool | jester |
| IV | Ten of Crowns | Wheel of Fortune | die |
| IV | Jack of Crowns | The Trickster | jackbox |
| IV | Queen of Crowns | Midas Touch | chalice |
| IV | King of Crowns | The Emperor | crown |
| IV | Ace of Crowns | The Sun | sunface |
| IV | Ace of Clubs | Justice | scales |
| IV | Ace of Hearts | Life Eternal | ankh |
| IV | Ten of Spades | Dragonslayer | greatsword |
| IV | Eight of Clubs | The World Tree | roots |
| IV | Seven of Diamonds | Lucky Seven | horseshoe |
| IV | Four of Clubs | Stormcaller | stormcloud |
