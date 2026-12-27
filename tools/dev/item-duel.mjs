// How strong is an item? Bots of the same character duel, only one of them has it. 50% = it does nothing.
//   node tools/dev/item-duel.mjs <item id> [matches per character = 30]
// All items: node -e "import('./shared/data/items.js').then((m) => console.log(m.ITEM_IDS.join('\n')))" | xargs -P 3 -I{} node tools/dev/item-duel.mjs {}
import { CHAR_IDS, ITEMS, defaultLoadout } from '../../shared/data/index.js';
import { Match } from '../../server/game/match.js';

const [, , item, count = '30'] = process.argv;
if (!ITEMS[item]) throw new Error(`no such item: ${item}`);
let won = 0;
let played = 0;
const by = [];
for (const charId of CHAR_IDS) {
  let w = 0;
  for (let k = 0; k < +count; k++) {
    const players = [1, 2].map((id) => ({ id, name: charId + id, human: false, charId, loadout: defaultLoadout(charId) }));
    const m = new Match({ id: `i${k}`, mode: 'duel', seed: 500 + k, players });
    m.start();
    for (const p of m.players) p.mastery = true;
    const [me, foe] = k % 2 ? [m.players[1], m.players[0]] : m.players;
    me.items.set(item, 1);
    for (let i = 0; i < 20 * 900 && !m.over; i++) m.tick();
    if ((m.score[me.team] ?? 0) > (m.score[foe.team] ?? 0)) w++;
    played++;
  }
  won += w;
  by.push(`${charId.slice(0, 4)}${w}`);
}
console.log(item, `${((100 * won) / played).toFixed(0)}%`, by.join(' '));
