// What the HUD shows on an item: how long it still recharges, or how far it has counted (every sixth hit, 30 m walked, blows until the egg hatches).
import { ITEMS } from '../../shared/data/index.js';

// What each item counts to, so that its bar is there before the first hit (test/sim-items.test.mjs keeps this in step with itemsMore.js).
export const GOALS = {
  bent_nail: 8, toy_drum: 10, tuning_fork: 6, horseshoe_nail: 6, wind_chime: 30, splinter_quiver: 5, comet_chain: 12,
  stained_glass: 7, bottled_echo: 3, travelling_cloak: 60, thunder_drum: 7, winter_crown: 5, volcanic_glass: 3,
  gut_string_bow: 8, titans_knuckle: 6, pocket_volcano: 14, worldserpent_coil: 5, singularity_stone: 10,
  mountain_king: 4, grand_orchestra: 20,
};
const SHORT = 3; // s; shorter pauses are not worth a bar

// Called four times a second; sends only when a pause starts or ends or a count moves on.
export function sendCharge(m, p) {
  const msg = { t: 'charge', ids: [], left: [], full: [], n: [], of: [] };
  let key = '';
  for (const id of p.items.keys()) {
    const has = p.itemCd[id];
    const cd = p.itemPause[id];
    const beast = ITEMS[id].beast;
    const of = beast && beast.hits ? beast.hits : p.itemGoal[id] || GOALS[id] || 0;
    if (of) {
      const n = Math.floor(has || 0);
      if (n >= of) continue;
      add(msg, id, 0, 0, n, of);
      key += `${id}${n};`;
    } else if (cd >= SHORT && has > m.time) {
      add(msg, id, Math.round((has - m.time) * 10) / 10, cd, 0, 0);
      key += `${id}@${has};`;
    }
  }
  if (key === p.chargeSent) return;
  p.chargeSent = key;
  m.sendTo(p, msg);
}

function add(msg, id, left, full, n, of) {
  msg.ids.push(id);
  msg.left.push(left);
  msg.full.push(Math.round(full * 10) / 10);
  msg.n.push(n);
  msg.of.push(of);
}
