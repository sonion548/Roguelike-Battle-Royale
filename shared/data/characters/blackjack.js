// Blackjack: the gambler. Fights with a deck of cards that grows with every upgrade; everything else he does is a roll, a
// flip, a spin or a draw. Design: docs/design/blackjack.md. Rules of the deck: server/game/deck.js, the rest: luck.js.
// Vocabulary: see the comment at the top of server/game/abilities.js, and "BLACKJACK" there for his own kinds.
//
// CARD: { name, suit, rank, value, tier, desc, mods, act? }
//   suit   'spades' (hurt) | 'hearts' (heal) | 'clubs' (control) | 'diamonds' (luck) | 'crowns' | 'joker'
//   value  1 to 11, what it counts for in Twenty-One and in poker hands        tier  0 = starting card, else I to IV
//   mods   change the thrown card: { set, add, mul, min } of the parameters of Deal, plus effect lists (see `finisher`)
//   act    'wild' | 'joker' | 'marked' | 'seven': cards with a rule of their own in deck.js
// Deal and Three-Card Draw both have dmg 1, so `mul: { dmg: 1.5 }` is 150% damage.

// Some names come from the tarot. `face` is what the card is worth at the table: "King of Clubs", '' for the two that are nothing in particular.
const RANKS = { 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten', J: 'Jack', Q: 'Queen', K: 'King', A: 'Ace' };
const card = (name, suit, rank, value, tier, desc, mods, act = '') => ({ name, suit, rank, value, tier, desc, mods, act, face: RANKS[rank] ? `${RANKS[rank]} of ${suit[0].toUpperCase()}${suit.slice(1)}` : '' });
const x = (dmg, more = {}) => ({ mul: { dmg }, ...more });

export const CARDS = {
  // ---- the eight he starts with
  spades_7: card('Cutthroat', 'spades', '7', 7, 0, '100% damage.', {}),
  spades_9: card('First Blood', 'spades', '9', 9, 0, '120% damage, and 40% more against an enemy above 90% health.', x(1.2, { set: { bonusFull: 0.4 } })),
  hearts_4: card('Temperance', 'hearts', '4', 4, 0, '80% damage, heals you for 2.5% of your maximum health.', x(0.8, { onHit: [{ do: 'heal', pct: 0.025 }] })),
  clubs_5: card('The Hermit', 'clubs', '5', 5, 0, '85% damage, slows by 25% for 1.2s.', x(0.85, { onHit: [{ do: 'status', id: 'chill', dur: 1.2, power: 0.25 }] })),
  diamonds_6: card('Lucky Break', 'diamonds', '6', 6, 0, '70% damage with 55% more critical chance.', x(0.7, { add: { critAdd: 0.55 } })),

  // ---- Deal
  spades_J: card('The Impaler', 'spades', 'J', 10, 1, '160% damage, passes through 2 enemies.', x(1.6, { set: { pierce: 2 } })),
  hearts_8: card('Blood Moon', 'hearts', '8', 8, 1, '115% damage and heals you for 60% of it. At full health that becomes barrier, up to 12% of your maximum health.', x(1.15, { add: { lifesteal: 0.6 }, set: { overheal: 0.12 } })),
  clubs_10: card('Strength', 'clubs', '10', 10, 1, '125% damage in 2.2m, shoves enemies back.', x(1.25, { set: { splash: 2.2, knock: 8 } })),
  hearts_Q: card('The Lovers', 'hearts', 'Q', 10, 2, '190% damage. The enemy is smitten for 5s: every hit of yours on it heals you for 20% of the damage.', x(1.9, { onHit: [{ do: 'mark', id: 'smitten', max: 1, dur: 5 }] })),
  clubs_K: card('Hellmouth', 'clubs', 'K', 10, 2, '200% damage in 3m, throws enemies into the air.', x(2, { set: { splash: 3, knockUp: 10 } })),
  diamonds_A: card('Shatterstar', 'diamonds', 'A', 11, 2, '125% damage, jumps on to 3 more enemies. With nobody to jump to it turns round and strikes the same enemy again.', x(1.25, { set: { ricochet: 3, pierce: 1, homing: 6, rehit: 1 } })),
  wild: card('The Magician', 'joker', '*', 8, 3, 'becomes the card you threw last and your next one at once, 70% stronger.', {}, 'wild'),
  spades_8: card('The Condemned', 'spades', '8', 8, 3, '170% damage, puts the dead man\'s mark on an enemy for 12s.', x(1.7, { onHit: [{ do: 'mark', id: 'dead', max: 1, dur: 12 }] })),
  spades_A: card('Death', 'spades', 'A', 11, 3, '170% damage. On a marked enemy the mark goes off: 220% more in 4m. It never comes up before The Condemned.', x(1.7, { onHit: [{ do: 'explode', r: 4, dmg: 2.2, use: 'dead', fx: 'shadow_burst' }] })),
  marked: card('Third Eye', 'spades', '3', 3, 3, '140% damage and takes the next card along with it.', x(1.4), 'marked'),
  joker: card('The Fool', 'joker', 'JK', 10, 4, 'one of six surprises: a giant card, a swarm, a lightning bolt, a feast, a cage of ice, or gold for your next cards.', x(5), 'joker'),
  crowns_10: card('Wheel of Fortune', 'crowns', '10', 10, 4, 'rolls a die as it flies: 110% damage and 20% more per pip.', x(1.1), 'die'),
  crowns_J: card('The Trickster', 'crowns', 'J', 10, 4, '160% damage and one of three pranks: 35% burning per second for 3s, a stun of 0.6s, or a throw into the air.', x(1.6, { onHit: [{ do: 'luck', what: 'prank' }] })),
  crowns_Q: card('Midas Touch', 'crowns', 'Q', 10, 4, '140% damage and turns your next card to gold: it is thrown twice.', x(1.4, { onHit: [{ do: 'luck', what: 'goldnext' }] })),
  crowns_K: card('The Emperor', 'crowns', 'K', 10, 4, '160% damage, and 40% more for every Crown that has hit before it in this magazine.', x(1.6), 'king'),
  crowns_A: card('The Sun', 'crowns', 'A', 11, 4, '160% damage and brings the next Crown to the top of your deck. If none is left, it deals 260% instead.', x(1.6, { onHit: [{ do: 'luck', what: 'crown', dmg: 1 }] })),
  clubs_A: card('Justice', 'clubs', 'A', 11, 4, '220% damage, counts 1 or 11, whichever brings you closer to 21.', x(2.2), 'ace'),

  // ---- cards that come with the upgrades of everything else
  diamonds_2: card('Stolen Hour', 'diamonds', '2', 2, 1, '120% damage, takes 0.8s off the cooldown of your secondary.', x(1.2, { onHit: [{ do: 'cd', slot: 1, sec: 0.8, icd: 0.05 }] })),
  clubs_2: card('Dead Weight', 'clubs', '2', 2, 1, '145% damage and pins the enemy to the spot for 0.4s, or 185% damage if it was stunned or pinned within the last 5s.', x(1.45, { onHit: [{ do: 'luck', what: 'pin', n: 0.4, dmg: 0.4 }] })),
  hearts_6: card('Fleetheart', 'hearts', '6', 6, 1, '110% damage, heals you for 2.5% of your maximum health and gives 25% speed for 2s.', x(1.1, { onHit: [{ do: 'heal', pct: 0.025 }, { do: 'buff', id: 'haste', dur: 2, power: 0.25 }] })),
  spades_3: card('Triple Cross', 'spades', '3', 3, 1, 'splits into three slivers of 55% damage each.', x(0.55, { set: { count: 3, spread: 7 } })),
  diamonds_8: card('The Star', 'diamonds', '8', 8, 1, '125% damage with 30% more critical chance, and it swerves after enemies.', x(1.25, { set: { homing: 5 }, add: { critAdd: 0.3 } })),
  clubs_9: card('Hook and Sinker', 'clubs', '9', 9, 1, '140% damage, tugs the enemy towards you.', x(1.4, { onHit: [{ do: 'pull', v: 10 }] })),

  spades_Q: card('Bloodrose', 'spades', 'Q', 10, 2, '130% damage and a wound that bleeds for 40% per second over 3s.', x(1.3, { onHit: [{ do: 'status', id: 'bleed', dur: 3, power: 0.4 }] })),
  hearts_J: card('Heartguard', 'hearts', 'J', 10, 2, '170% damage and a barrier of 6% of your maximum health.', x(1.7, { onHit: [{ do: 'barrier', pct: 0.06 }] })),
  clubs_J: card('The Tower', 'clubs', 'J', 10, 2, '130% damage, then lightning for 80% that jumps to 2 other enemies, or back into this one.', x(1.3, { onHit: [{ do: 'chain', dmg: 0.8, jumps: 2 }] })),
  diamonds_J: card('The Torchbearer', 'diamonds', 'J', 10, 2, '165% damage, your next card deals 50% more.', x(1.65, { onHit: [{ do: 'empower', slot: 0, mul: 1.5, n: 1, dur: 5 }] })),
  clubs_Q: card('Shattered Steel', 'clubs', 'Q', 10, 2, '170% damage, the enemy deals 25% less damage for 3s.', x(1.7, { onHit: [{ do: 'status', id: 'weak', dur: 3, power: 0.25 }] })),
  diamonds_Q: card('Golden Vow', 'diamonds', 'Q', 10, 2, '105% damage and always a critical hit. One time in three it turns a card left in your deck to gold: it is thrown twice.', x(1.05, { add: { critAdd: 1 }, onHit: [{ do: 'luck', what: 'gild', n: 1, chance: 1 / 3 }] })),

  spades_K: card('The Executioner', 'spades', 'K', 10, 3, '230% damage, twice that below 35% health.', x(2.3, { set: { execute: 1 } })),
  hearts_K: card('The Phoenix', 'hearts', 'K', 10, 3, '220% damage and gives back half of the health you lost in the last 3s: at least 4%, at most 15% of your maximum health.', x(2.2, { onHit: [{ do: 'luck', what: 'mend', v: 0.5 }] })),
  clubs_7: card('Event Horizon', 'clubs', '7', 7, 3, '200% damage and opens a pit that drags enemies within 4.5m together for 1.5s and deals 60% per second.', x(2, { onEnd: [{ do: 'zone', zone: 'gravity', r: 4.5, dur: 1.5, dps: 0.6, pull: 8 }] })),
  diamonds_K: card('House Money', 'diamonds', 'K', 10, 3, '130% damage and bursts into 4 chips that seek enemies for 50% each.', x(1.3, { onEnd: [{ do: 'shards', projectile: 'chip', count: 4, dmg: 0.5, speed: 24, range: 16, homing: 9, arm: 0.12, cap: 3 }] })),
  diamonds_10: card('The Comeback', 'diamonds', '10', 10, 3, 'flies back to you and hits twice, for 140% damage each time.', x(1.4, { set: { returns: true } })),
  spades_5: card('Short Fuse', 'spades', '5', 5, 3, '130% damage, sticks and goes off after 0.8s for another 170% in 3m.', x(1.3, { onHit: [{ do: 'later', after: 0.8, then: [{ do: 'explode', r: 3, dmg: 1.7, cap: 2 }] }] })),

  hearts_A: card('Life Eternal', 'hearts', 'A', 11, 4, '330% damage and heals you for half of it. If a blow would finish you within 3s of the hit, you stay at 1 health and cannot be hurt for 0.5s.', x(3.3, { add: { lifesteal: 0.5 }, onHit: [{ do: 'luck', what: 'cheat', n: 3 }] })),
  spades_10: card('Dragonslayer', 'spades', '10', 10, 4, '360% damage, passes through everything, and deals more the further it flies: up to 60% at 40m.', x(3.6, { set: { pierce: 20, r: 0.6, bonusFar: 0.6 } })),
  clubs_8: card('The World Tree', 'clubs', '8', 8, 4, '330% damage in 4m, and roots everyone hit for 0.8s.', x(3.3, { set: { splash: 4 }, onHit: [{ do: 'status', id: 'root', dur: 0.8 }] })),
  diamonds_7: card('Lucky Seven', 'diamonds', '7', 7, 4, '300% damage, and one time in three it is the lucky seven: 500%.', x(3), 'seven'),
  clubs_4: card('Stormcaller', 'clubs', '4', 4, 4, '220% damage, then lightning strikes the enemy for 75%, and again each time with a chance of 2 in 3, up to 6 times.', x(2.2, { onHit: [{ do: 'luck', what: 'bolts', n: 6, v: 2 / 3, dmg: 0.75 }] })),
};
for (const id in CARDS) CARDS[id].id = id;

// One upgrade. The cards it adds and what they do are written into its text here, so that the text cannot be wrong.
function up(id, name, desc, cards, mods = {}, say = '') {
  const added = Object.entries(cards).map(([c, n]) => `${n > 1 ? `${n}x ` : ''}${CARDS[c].name}${CARDS[c].face ? ` (${CARDS[c].face})` : ''}, ${CARDS[c].desc}`);
  return { id, name, desc: `${desc}${desc ? ' ' : ''}${say || `New in your deck: ${added.join(' ')}`}`, mods: { ...mods, cards } };
}

const DEAL = { projectile: 'card_spade', dmg: 1, speed: 78, range: 45, r: 0.5, lock: 0.12, reload: 1.8, grow: 0.05 };

export default {
  id: 'blackjack', name: 'Blackjack', title: 'The Long Odds', desc: 'A casino machine that walked off the floor. He never promised a fair game, only an interesting one.',
  hp: 140, speed: 7.2, damage: 9.6, hunt: 1.5, royale: 1.06,
  cards: CARDS,
  deck: { spades_7: 2, spades_9: 1, hearts_4: 2, clubs_5: 2, diamonds_6: 1 },
  abilities: [
    [
      {
        id: 'blackjack_deal', name: 'Deal', slot: 0, cd: 0.4, charges: 1, kind: 'deal',
        desc: 'Throw the top card of your deck, one every 0.4s. Every card has its own effect, and each one you own comes up once. Then the deck is shuffled anew, which takes 1.8s. You can reload early. For every card you own above eight, all your cards deal 5% more damage. No single card takes more than 75% of a player\'s maximum health.',
        params: { ...DEAL },
        upgrades: {
          1: [
            up('jacks', 'Pair of Jacks', '', { spades_J: 2 }),
            up('bleeding', 'Bleeding Hearts', '', { hearts_8: 2 }),
            up('heavy', 'Heavy Clubs', '', { clubs_10: 2 }),
          ],
          2: [
            up('queen', 'Heartbreaker', '', { hearts_Q: 1 }),
            up('king', 'King of the Hill', '', { clubs_K: 1 }),
            up('ace', 'Ace in the Hole', '', { diamonds_A: 1 }),
          ],
          3: [
            up('wild', 'Anything Goes', '', { wild: 1 }),
            up('dead', "Dead Man's Hand", '', { spades_8: 1, spades_A: 1 }),
            up('marked', 'Marked Cards', '', { marked: 2 }),
          ],
          4: [
            up('joker', 'The Joker', '', { joker: 1 }),
            up('royal', 'Royal Flush', 'The third Crown that hits within one magazine sets off a finale for 160% damage in 5m, and so does every one after it. With 20 cards or more the second one does it.', { crowns_10: 1, crowns_J: 1, crowns_Q: 1, crowns_K: 1, crowns_A: 1 }, { set: { finale: 1.6 } }, 'New in your deck, the five Crowns: Wheel of Fortune (Ten) rolls a die for its damage, The Trickster (Jack) plays a prank, Midas Touch (Queen) turns the next card to gold, The Emperor (King) grows with every Crown before him, The Sun (Ace) fetches the next one.'),
            up('twentyone', 'Twenty-One', 'Cards that hit add up their value. Exactly 21 pays out: 500% damage in 6m around the target. Go over, and the count starts again with the card that broke it.', { clubs_A: 1 }, { set: { blackjack: 5 } }),
          ],
        },
      },
      {
        id: 'blackjack_draw', name: 'Three-Card Draw', slot: 0, cd: 1.65, charges: 1, kind: 'deal', unlock: 'blackjack_ach0',
        desc: 'Throw three cards of your deck at once in a narrow fan, as a poker hand. Pair +20% damage, flush 35%, straight 45%, three of a kind 70%, straight flush 100%. Every card you own above eight adds 2% to all your cards and 1% to every hand. Below three cards the rest follow sooner; an empty deck takes 1.8s to shuffle. A card takes 75% of a life at most.',
        params: { ...DEAL, grow: 0.02, hand: 3, spread: 4, range: 34, growHand: 0.01 },
        upgrades: {
          1: [
            up('gutshot', 'Gutshot', 'A straight may have one gap in it, such as 5-6-8.', { diamonds_8: 1 }, { set: { gap: 1 } }),
            up('colours', 'Same Colour', 'A flush only needs three cards of the same colour: hearts and diamonds, or spades and clubs.', { clubs_2: 1 }, { set: { colours: true } }),
            up('pocket', 'Pocket Pair', 'Every hand worth something, from a pair up, gives you a barrier of 3% of your maximum health.', { spades_3: 2 }, { set: { pocket: 0.03 } }),
          ],
          2: [
            up('street', 'Fourth Street', 'Throw four cards at once. The best three make the hand.', { diamonds_J: 1 }, { set: { hand: 4, spread: 9 }, mul: { cd: 1.15 } }),
            up('kicker', 'Kicker', 'The highest card of every hand deals 60% more damage.', { spades_Q: 1 }, { set: { kicker: 0.6 } }),
            up('bluff', 'Bluff', 'A hand worth nothing is a bluff: the next one follows 30% sooner, and enemies it hits are slowed by 35% for 1.5s.', { clubs_Q: 1 }, { set: { bluff: 0.35 } }),
          ],
          3: [
            up('deuces', 'Deuces Wild', 'Your twos count as any card you need, so they always make a pair at least.', { clubs_2: 1, diamonds_2: 1 }, { set: { deuces: true } }),
            up('raise', 'Raise', 'Each hand that is worth at least as much as the one before deals 10% more damage, up to 30%. A worse hand ends the run.', { spades_K: 1 }, { set: { raise: 0.1 } }),
            up('pot', 'Sweep the Pot', 'A flush or better heals you for 6% of your maximum health and takes 1s off your other cooldowns, a pair gives half of both.', { hearts_K: 1 }, { set: { sweep: 0.06 } }),
          ],
          4: [
            up('showdown', 'Showdown', 'Every hand worth something ends in a blast in 5m where you aim, up to 34m away: 260% damage for a flush or better, 130% for a pair.', { hearts_A: 1 }, { set: { showdown: 2.6 } }),
            up('fast', 'Fast Table', 'You deal 20% faster and shuffle in 1s instead of 1.8s.', { spades_10: 1 }, { mul: { cd: 0.833 }, set: { reload: 1 } }),
            up('limit', 'No Limit', 'The bonus of every hand is 70% bigger, and even a worthless one deals 10% more.', { diamonds_7: 1 }, { set: { pay: 1.7, floor: 0.1 } }),
          ],
        },
      },
    ],
    [
      {
        id: 'blackjack_dice', name: 'Loaded Dice', slot: 1, cd: 6.5, charges: 1, kind: 'dice',
        desc: 'Lob two dice that burst together. Their total sets the damage, from 150% for a 2 to 400% for a 12, and the radius, from 3 to 5m. Doubles burst again for 45%. A double six is the jackpot: a third burst, and a stun of 0.7s. No throw takes more than 75% of a player\'s maximum health.',
        params: { dmg: 1, pip: 0.25, again: 0.45, splash: 2.6, pipR: 0.2, speed: 32, range: 44, r: 0.45, gravity: 14, lock: 0.25, anim: 'Attack2' },
        upgrades: {
          1: [
            up('shaved', 'Shaved Edges', 'Ones are shaved off your dice: they count as sixes.', { diamonds_2: 1 }, { set: { shaved: true } }),
            up('loose', 'Loose Bones', 'After the burst both dice hop on after the nearest enemies for 45% damage each.', { spades_3: 1 }, { onEnd: [{ do: 'shards', projectile: 'dice', count: 2, dmg: 0.45, speed: 20, range: 16, homing: 9, arm: 0.2, up: 0.8, cap: 2 }] }),
            up('odds', 'Odds and Evens', 'An even total drags everyone it hits to the middle. An odd one throws them back and slows them by 40% for 2s.', { clubs_9: 1 }, { set: { parity: true } }),
          ],
          2: [
            up('third', 'Third Die', 'Throw three dice. Any two alike count as doubles, three alike are a jackpot as well.', { diamonds_J: 1 }, { set: { dice: 3 }, mul: { pip: 0.85 } }),
            up('ride', 'Let It Ride', 'Press again within 3s to roll once more for free, at half the damage. If that roll is at least as high as the first, the first total is added to it.', { clubs_J: 1 }, { set: { ride: true, follow: { window: 3, mul: { dmg: 0.5, pip: 0.5 }, set: { rides: true } } } }),
            up('hot', 'Hot Dice', 'Every pip above six takes 0.6s off the cooldown, and doubles ready the dice again at once.', { diamonds_Q: 1 }, { set: { hot: 0.6 } }),
          ],
          3: [
            up('felt', 'Craps Table', 'The burst rolls out a table for 5s, 9m wide. Enemies on it take 45% damage per second, and every card of yours deals 40% extra damage to them.', { clubs_7: 1 }, { onEnd: [{ do: 'zone', zone: 'felt', r: 4.5, dur: 5, dps: 0.45, onTick: [{ do: 'mark', id: 'felt', max: 1, dur: 0.7 }] }], other: { slot: 0, onHit: [{ do: 'dmg', dmg: 0.4, if: 'mark:felt', card: true }] } }),
            up('pips', 'Running Count', 'Enemies hit carry as many pips as you rolled, for 8s. Each card that hits takes one off for 25% extra damage.', { spades_5: 1 }, { set: { pips: 8 }, other: { slot: 0, onHit: [{ do: 'dmg', dmg: 0.25, use: 'pips', card: true }] } }),
            up('insure', 'Insurance', 'A total of 6 or less is insured: you get a barrier of 10% of your maximum health, and the dice are thrown again for free.', { hearts_K: 1 }, { set: { insure: 6 } }),
          ],
          4: [
            up('house', 'House Dice', 'Two dice the size of a hut drop from the sky where you aim: 50% more damage, 2.5m wider, and everyone hit is thrown into the air.', { spades_10: 1 }, { set: { giant: 1.5, knockUp: 11 }, add: { splash: 2.5 } }),
            up('rain', 'Rain of Bones', 'As many small dice as you rolled rain down around the burst for 45% damage each. Half of them fall on enemies.', { clubs_4: 1 }, { set: { rain: 0.45 } }),
            up('natural', 'Natural', 'A total of 7 or 11 is a jackpot too, and every jackpot takes 4s off the cooldown and turns three of your next cards to gold: they are thrown twice.', { diamonds_7: 1 }, { set: { natural: true } }),
          ],
        },
      },
      {
        id: 'blackjack_coin', name: 'Heads or Tails', slot: 1, cd: 6, charges: 1, kind: 'coin', unlock: 'blackjack_ach1',
        desc: 'Shoot the coin you have just flipped; you see how it lies before you shoot. Heads: a beam through everything within 45m for 250% damage. Tails: the coin strikes for 90%, comes back striking again, heals you for 9% of your maximum health and gives back 45% of the cooldown.',
        params: {
          dmg: 1, range: 45, lock: 0.25, anim: 'Attack2',
          heads: { mul: { dmg: 2.5 }, set: { pierce: 20, r: 0.45 } },
          tails: { mul: { dmg: 0.9 }, set: { r: 0.45, speed: 50, returns: true }, onCatch: [{ do: 'heal', pct: 0.09 }, { do: 'cd', slot: 'self', frac: 0.45 }] },
        },
        upgrades: {
          1: [
            up('edge', 'On Its Edge', 'One flip in four lands on its edge: heads and tails at once.', { diamonds_8: 1 }, { set: { edge: 0.25 } }),
            up('change', 'Spare Change', 'Every coin also throws 3 pennies that seek enemies for 25% damage each.', { diamonds_2: 1 }, { onCast: [{ do: 'shards', projectile: 'coin', count: 3, dmg: 0.25, speed: 26, range: 26, homing: 8, arm: 0.1, up: 0.5, cap: 3 }] }),
            up('streak', 'Call It', 'The same side again is 30% stronger, a third time in a row 60%.', { spades_3: 1 }, { set: { streak: 0.3 } }),
          ],
          2: [
            up('heavy', 'Heavy Coin', 'Heads nails enemies to the spot for 0.7s. Tails drags the enemy along on its way back.', { clubs_J: 1 }, { push: { 'heads.onHit': [{ do: 'status', id: 'root', dur: 0.7, orDmg: 0.5 }], 'tails.onHit': [{ do: 'drag', stop: 3, icd: 0.5 }] } }),
            up('stakes', 'High Stakes', 'Heads deals up to 60% more the healthier you are. Tails heals up to twice as much the more health you are missing.', { hearts_J: 1 }, { set: { stakes: 0.6 } }),
            up('bounce', 'Off the Rail', 'Where heads strikes first, a spark jumps to 3 more enemies for 80% damage, or back into the only one. Tails strikes one more enemy before it comes back, or deals 40% more to a lone one.', { diamonds_Q: 1 }, { push: { 'heads.onHit': [{ do: 'chain', dmg: 0.8, jumps: 3, atOnce: 1 }] }, set: { 'tails.set.ricochet': 1, 'tails.set.bonusLone': 0.4 } }),
          ],
          3: [
            up('two', 'Two for the Road', 'Flip two coins and shoot both, at 65% strength each.', { diamonds_10: 1 }, { set: { coins: 2 } }),
            up('melt', 'Molten Gold', 'Where the coin or beam strikes first it leaves a pool of gold for 4s: 50% damage per second in 3m, and 30% slower feet.', { clubs_7: 1 }, { onEnd: [{ do: 'zone', zone: 'gold', r: 3, dur: 4, dps: 0.5, onTick: [{ do: 'status', id: 'chill', dur: 0.8, power: 0.3 }] }] }),
            up('debt', 'Collect the Debt', 'Enemies struck owe you. After 2s the debt is collected: 120% damage in 3m, half of it as healing for you.', { spades_K: 1 }, { onHit: [{ do: 'later', after: 2, tcd: 1, then: [{ do: 'explode', r: 3, dmg: 1.2, cap: 1 }, { do: 'heal', heal: 0.6 }] }] }),
          ],
          4: [
            up('ferryman', "Ferryman's Fare", 'Heads finishes off anyone it leaves below 15% health. Tails makes you untouchable for 0.4s.', { hearts_A: 1 }, { push: { 'heads.onHit': [{ do: 'cull', below: 0.15 }], 'tails.onCatch': [{ do: 'buff', id: 'invuln', dur: 0.4 }] } }),
            up('cascade', 'Coin Cascade', 'Shoot five coins in half a second, each with its own side, at 32% strength.', { spades_10: 1 }, { set: { toss: 5 } }),
            up('pot', 'Double Up', 'Every heads puts 170% damage into the pot, up to 510%. Tails pays it out: a blast in 5m where the coin strikes.', { clubs_8: 1 }, { set: { pot: 1.7 } }),
          ],
        },
      },
    ],
    [
      {
        id: 'blackjack_sleight', name: 'Sleight of Hand', slot: 2, cd: 8.5, charges: 1, kind: 'sleight',
        desc: 'Step through the air to where you aim, up to 10m, and a trick falls out of your sleeve: smoke that hides you for 1.8s, a barrier of 16% of your maximum health, 40% speed for 3.5s, or your secondary ready again. Never the same twice in a row.',
        params: { range: 10, toAim: true },
        upgrades: {
          1: [
            up('long', 'Long Sleeves', 'Step up to 15m, straight through walls and rocks.', { diamonds_2: 1 }, { set: { range: 15, phase: true } }),
            up('palm', 'Palmed Cards', 'Your next 3 cards after the step deal 40% more damage.', { clubs_9: 1 }, { onEnd: [{ do: 'empower', slot: 0, mul: 1.4, n: 3, dur: 5 }] }),
            up('sand', 'Pocket Sand', 'Leave a handful of sand behind: 70% damage in 5m, and those hit deal 25% less damage for 3s.', { hearts_6: 1 }, { onCast: [{ do: 'explode', r: 5, dmg: 0.7, onHit: [{ do: 'status', id: 'weak', dur: 3, power: 0.25 }] }] }),
          ],
          2: [
            up('double', 'Double Act', 'Two different tricks fall out instead of one, and smoke, barrier, speed, doves and mirror are 25% stronger. With The Whole Sleeve, which drops them all, the cooldown is 15% shorter instead of the second trick.', { diamonds_J: 1 }, { set: { tricks: 2, strong: 1.25 } }),
            up('sleeves', 'Up Both Sleeves', 'Holds two charges.', { hearts_J: 1 }, { add: { charges: 1 } }),
            up('cooler', 'Top of the Deck', 'The strongest card left in your deck becomes your next one, and turns to gold: it is thrown twice. With an empty deck this waits for the shuffle.', { diamonds_Q: 1 }, { onEnd: [{ do: 'luck', what: 'top' }] }),
          ],
          3: [
            up('tricks', 'New Tricks', 'Two more tricks up your sleeve: a flock of 5 doves that hunt enemies for 45% damage each, and a mirror that throws projectiles back for 2.5s.', { diamonds_K: 1 }, { set: { more: true } }),
            up('pocket', 'Pickpocket', 'Everyone within 4m of where you arrive takes 140% damage and loses their barrier, half of it to you.', { diamonds_10: 1 }, { onEnd: [{ do: 'explode', r: 4, dmg: 1.4, onHit: [{ do: 'strip', frac: 1, keep: 0.5 }] }] }),
            up('escape', 'Escape Artist', 'Shake off everything harmful and heal 6% of your maximum health, plus 5% for each effect shaken off. Nothing can touch you for 0.6s.', { hearts_K: 1 }, { set: { invuln: 0.6 }, onEnd: [{ do: 'heal', pct: 0.06 }, { do: 'cleanse', pct: 0.05 }] }),
          ],
          4: [
            up('whole', 'The Whole Sleeve', 'All of your tricks fall out at once, every time.', { hearts_A: 1 }, { set: { all: true }, with: { double: { mul: { cd: 0.85 } } } }),
            up('swap', 'Switcheroo', 'Aim at an enemy within 24m and you trade places with it: 200% damage, and it stands there stunned for 0.8s.', { clubs_8: 1 }, { set: { swap: 24, swapDmg: 2 } }),
            up('house', 'House of Cards', 'When you arrive, copies of three random cards of your deck fly at the nearest enemies.', { clubs_4: 1 }, { onEnd: [{ do: 'luck', what: 'copies', n: 3 }] }),
          ],
        },
      },
      {
        id: 'blackjack_shuffle', name: 'Quick Shuffle', slot: 2, cd: 7.5, charges: 1, kind: 'slide', unlock: 'blackjack_ach2',
        desc: 'Slide 8m the way you are moving. Your deck is shuffled anew at once, and 30% of its cards turn to gold: they are thrown twice in this magazine.',
        params: { dist: 8, dur: 0.22, dir: 'move', hitR: 1.3, onCast: [{ do: 'luck', what: 'reload', v: 0.3 }] },
        upgrades: {
          1: [
            up('slick', 'Slick Shoes', 'Slide 3m further, and deal cards 30% faster for 3s.', { hearts_6: 1 }, { add: { dist: 3 }, onEnd: [{ do: 'buff', id: 'swift', dur: 3, power: 0.3 }] }),
            up('cuts', 'Paper Cuts', 'Enemies you slide past take 90% damage and bleed for 30% per second over 3s.', { spades_3: 1 }, { add: { dmg: 0.9 }, onHit: [{ do: 'status', id: 'bleed', dur: 3, power: 0.3 }] }),
            up('dust', 'Chalk Dust', 'Leave a cloud where you started for 3s: enemies in it are slowed by 50% and cannot dash, leap or blink.', { clubs_2: 1 }, { onCast: [{ do: 'zone', zone: 'smoke', r: 4, dur: 3, onTick: [{ do: 'status', id: 'chill', dur: 0.8, power: 0.5 }, { do: 'ground', dur: 0.7 }] }] }),
          ],
          2: [
            up('gilt', 'Gilt Edges', 'Two more cards turn to gold.', { clubs_J: 1 }, { onCast: [{ do: 'luck', what: 'gild', n: 2 }] }),
            up('again', 'Both Hands', 'Holds two charges.', { diamonds_J: 1 }, { add: { charges: 1 } }),
            up('discard', 'Discard Pile', 'The cards that were left fly at the nearest enemies as you reload: up to 6 of them, for 35% damage each. An empty deck still throws 3.', { spades_Q: 1 }, { onCast: [{ do: 'luck', what: 'toss', n: 6, dmg: 0.35 }] }),
          ],
          3: [
            up('hotgold', 'Hot Gold', 'Golden cards explode where they strike: 60% damage in 3m, each time.', { spades_5: 1 }, { set: { hotGold: 0.6 } }),
            up('hand', 'Hot Hand', 'Until the next shuffle, every card that hits makes your cards 4% stronger, up to 40%.', { spades_K: 1 }, { set: { hotHand: 0.04 } }),
            up('stakes', 'Rolling Stakes', 'Every golden card that hits takes 1.5s off all your cooldowns.', { diamonds_K: 1 }, { set: { stakes: 1.5 } }),
          ],
          4: [
            up('glitter', 'All That Glitters', 'Gold rubs off: every golden card that hits turns another one left in your deck to gold.', { diamonds_7: 1 }, { set: { glitter: 1 } }),
            up('pickup', 'Fifty-Two Pickup', 'The deck flies apart around you as you go: 16 cards for 40% damage each, up to 5 per enemy, that throw enemies back.', { spades_10: 1 }, { onCast: [{ do: 'shards', projectile: 'card_spade', count: 16, dmg: 0.4, speed: 34, range: 11, r: 0.7, homing: 7, arm: 0.05, cap: 5, onHit: [{ do: 'knock', v: 5, up: 2 }] }] }),
            up('twohands', 'Two-Handed Deal', 'For 3s after the slide you throw one card more at a time, with the other hand: that one deals 50% damage.', { hearts_A: 1 }, { onEnd: [{ do: 'luck', what: 'twohands', n: 3 }] }),
          ],
        },
      },
    ],
    [
      {
        id: 'blackjack_jackpot', name: 'Jackpot', slot: 3, cd: 22, charges: 1, kind: 'reels',
        desc: 'Three reels spin for 0.9s, then every symbol strikes where you aim. One of a kind 150% damage, a pair 360%, three the jackpot: 750%.\nBomb: an explosion in 4m.\nBolt: lightning that jumps on.\nCrown: seeking crowns, and 10% more damage for 4s (24%, 50%).\nHeart: half damage in 8m, heals 5% of your maximum health (12%, 25%); the excess becomes barrier.\nNever crits; takes 75% of a life at most.',
        params: { range: 40, lock: 0.2, critAdd: -9, pay: 1.5 },
        upgrades: {
          1: [
            up('held', 'Held Reel', 'With a pair, the odd reel spins again, up to twice, until it joins. With three different symbols the last reel spins once more.', { diamonds_8: 1 }, { set: { held: true } }),
            up('chips', 'Loose Chips', 'Each reel that stops throws a chip at the nearest enemy within 26m for 45% damage.', { spades_3: 1 }, { set: { chip: 0.45 } }),
            up('drinks', 'Free Drinks', 'The last reel pours you a drink for 4s. Bomb: 30% less damage taken. Heart: heals 10% of your maximum health. Bolt: 30% speed. Crown: you deal cards 20% faster.', { hearts_6: 1 }, { set: { drinks: 0.1 } }),
          ],
          2: [
            up('star', 'Shooting Stars', 'One stop in five shows a Star, which counts as whatever helps most.', { diamonds_Q: 1 }, { set: { star: 0.2 } }),
            up('near', 'Near Miss', 'Three different symbols give back 45% of the cooldown.', { clubs_Q: 1 }, { set: { near: 0.45 } }),
            up('paint', 'Fresh Paint', 'Every symbol does more: Bombs set enemies on fire, Bolts stun for 0.5s, Crowns turn two of your next cards to gold, Hearts shake off everything harmful.', { hearts_J: 1 }, { set: { paint: true } }),
          ],
          3: [
            up('fourth', 'Fourth Reel', 'The machine has four reels. Four of a kind counts 7 times.', { diamonds_K: 1 }, { set: { reels: 4 } }),
            up('side', 'Side Bet', 'Every card that hits takes 0.5s off the cooldown.', { diamonds_10: 1 }, { other: { slot: 0, onHit: [{ do: 'cd', slot: 3, sec: 0.5, icd: 0.05 }] } }),
            up('build', 'Rolling Jackpot', 'Every spin without a jackpot makes the next one 25% stronger, up to 50%. A jackpot empties the pot.', { spades_K: 1 }, { set: { rolling: 0.25 } }),
          ],
          4: [
            up('loaded', 'Loaded Reels', 'The first two reels always show the same symbol, and two times in three the third one joins them. When it does not, that counts as three different symbols, and a jackpot only empties half of a rolling pot.', { hearts_A: 1 }, { set: { loaded: true } }),
            up('bandit', 'One-Armed Bandit', 'Leaves the machine standing where you spun it. It spins three more times by itself, every 2.5s, at 35% strength, aiming at the enemy nearest to it. It can be destroyed.', { clubs_8: 1 }, { set: { bandit: 0.35 } }),
            up('double', 'Double Pay', 'Whatever comes up is paid out a second time after 0.7s, at 60% strength.', { diamonds_7: 1 }, { set: { twice: 0.6 } }),
          ],
        },
      },
      {
        id: 'blackjack_stand', name: 'Hit or Stand', slot: 3, cd: 18, charges: 1, kind: 'stand', unlock: 'blackjack_ach3',
        desc: 'Draw two number cards; press again for another. After 1.3s you stand: a blast that grows with your total, from 180% in 7m to 500% in 9m at 20. Exactly 21: 650% and a stun of 0.8s. Over 21 you are bust: 180% and a barrier of 14% of your maximum health. A target out of the blast gets your cards thrown at it for half. While you play you take 30% less damage. Never crits; takes 75% of a life at most.',
        params: { dmg: 1.8, r: 7, lock: 0.15, critAdd: -9, knock: 5 },
        upgrades: {
          1: [
            up('cushion', 'Soft Seat', 'Every card you draw gives a barrier of 0.3% of your maximum health for each of its points: 3% for a ten.', { hearts_6: 1 }, { set: { cushion: 0.003 } }),
            up('table', 'Loud Table', 'The press drags every enemy within 11m right in front of you, and each further draw tugs at them. Every card deals 35% damage and slows by 40% for 1.5s, or by 70% after a ten or an ace.', { clubs_9: 1 }, { set: { loud: 11 } }),
            up('reach', 'Long Arms', 'The blast reaches 2m further, and enemies in its outer third are hit 25% harder.', { clubs_2: 1 }, { add: { r: 2, rimDmg: 0.25 } }),
          ],
          2: [
            up('soft', 'Soft Ace', 'The first time a card would make you bust, it counts as 1 instead.', { clubs_Q: 1 }, { set: { soft: true } }),
            up('down', 'Double Down', 'Standing on 17 or more makes your next 4 cards 40% stronger.', { diamonds_J: 1 }, { set: { down: 0.4 } }),
            up('shower', 'Open Hand', 'Every number card you draw also flies at the nearest enemy within 26m, for 9% damage per point.', { spades_Q: 1 }, { set: { shower: 0.09 } }),
          ],
          3: [
            up('charlie', 'Five-Card Charlie', 'Every card after the second makes the blast 25% stronger, and five cards without going bust are as good as 21.', { spades_5: 1 }, { set: { charlie: 0.25 } }),
            up('bust', 'Sore Loser', 'Going bust deals 330% damage, throws enemies 6m back and doubles the barrier.', { clubs_7: 1 }, { set: { sore: 3.3 } }),
            up('pay', 'Everybody Pays', 'Every enemy the blast hits heals you for 5% of your maximum health and takes 2s off your other cooldowns.', { hearts_K: 1 }, { onHit: [{ do: 'heal', pct: 0.05 }, { do: 'cd', slot: 'others', sec: 2 }] }),
          ],
          4: [
            up('natural', 'Winner Takes All', 'Exactly 21 readies this again at once and makes you untouchable for 1.5s. From 18 up you get 30% of the cooldown back.', { hearts_A: 1 }, { set: { natural: true } }),
            up('open', 'Open Table', 'A second blast of the same strength goes off where you aim, up to 26m away. Nobody is hit by both.', { spades_10: 1 }, { set: { open: 26 } }),
            up('roller', 'High Roller', 'The limit is 31 instead of 21, and exactly 31 deals 800% and stuns. Every point above 20 adds another 5% to the blast.', { diamonds_7: 1 }, { set: { limit: 31 } }),
          ],
        },
      },
    ],
  ],
  mastery: {
    id: 'blackjack_mastery', name: 'The House Always Wins', desc: 'Dice, coins, reels, sleeve and number cards are drawn twice and the better one counts. The first card after every shuffle is thrown twice.',
    stats: {}, on: {},
  },
};
