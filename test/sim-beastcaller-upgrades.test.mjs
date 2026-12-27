// The Beastcaller's 96 upgrades: does every animal come, do what its text says, and go when the upgrade goes?
import assert from 'node:assert/strict';
import { ABILITIES, ACHIEVEMENTS, BEASTS, BEAST_IDS, CHARACTERS, MATCH_STATS, completedAchievements } from '../shared/data/index.js';
import { rebuildSpecs } from '../server/game/abilities.js';
import { hasStatus, hurt } from '../server/game/combat.js';
import { BTN, DT, LIFE, aim, arena, direct, near, put, run } from './arena.mjs';

const ME = 'beastcaller';
const KIT = CHARACTERS[ME].abilities;
const KEY = [BTN.PRIMARY, BTN.SECONDARY, BTN.UTILITY, BTN.SPECIAL];
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const find = (id) => {
  for (const l of KIT) for (const [alt, a] of l.entries()) for (const t in a.upgrades) for (const [o, u] of a.upgrades[t].entries()) if (`${a.id}:${u.id.split(':').pop()}` === `${ME}_${id}` || (`${a.id}:${u.name}` === `${ME}_${id}`)) return { a, alt, t: +t, o, u };
  throw new Error(`no upgrade ${id}`);
};
const member = (p, id) => p.pack.members.filter((q) => q.id === id && q.key.includes(':'));
const beast = (p, id) => member(p, id).map((q) => q.unit).find((b) => b && !b.dead);

// ups: 'ability:Name' of the upgrades he holds; their abilities are the ones he has. He at (0, 0), a mate at (0, 8), an enemy at (x, 0).
function scene(ups, x = 12, o = {}) {
  const got = ups.map(find);
  const loadout = KIT.map((l, s) => (got.find((g) => g.a.slot === s) || { a: l[0] }).a.id);
  const m = arena([ME, 'warden', 'maren'], { teams: [0, 0, 1], loadouts: [loadout], ...o });
  const [p, mate, foe] = m.players;
  put(m, p, 0, 0);
  put(m, mate, 0, 8);
  put(m, foe, x, 0);
  for (const u of [p, mate, foe]) u.stats.regen = u.stats.crit = 0;
  foe.maxHp = foe.hp = 1e5;
  for (const g of got) p.upgrades[g.a.slot].push({ t: g.t, o: g.o });
  rebuildSpecs(p);
  for (const u of [p, mate, foe]) u.stats.regen = u.stats.crit = 0;
  run(m, 0.3);
  aim(p, foe);
  // every blow the enemy takes: [who, share of his base damage]
  const blows = [];
  const ev = m.hitEvent.bind(m);
  m.hitEvent = (src, u, v, ...r) => (u === foe && blows.push([src, v / p.dmg, m.time]), ev(src, u, v, ...r));
  return { m, p, mate, foe, blows };
}
const press = (s, slot, secs = 1, each) => {
  s.p.input.btn = KEY[slot];
  run(s.m, DT);
  s.p.input.btn = 0;
  run(s.m, secs, each);
};
const has = (blows, share, tol = 0.03) => blows.some((b) => near(b[1], share, tol));
const seen = new Set();
const wrong = []; // (all of them are looked at before it stops)
function check(id, fn, x, o) {
  for (const i of [].concat(id)) {
    const f = find(i);
    seen.add(f.u);
    try {
      fn(scene([i], x, o), f);
    } catch (e) {
      wrong.push(`${i}: ${e.message.split('\n')[0]}`);
    }
  }
}

// ---- left mouse: attackers join for good ----------------------------------------------------------------
{
  // name: the bite, what it leaves behind, a charge or leap
  const ATTACKERS = {
    'Bristle Boar': [0.5, null, 1.1], 'Marsh Lynx': [0.25, 'bleed'], 'Yapping Jackal': [0.15, 'vuln'], 'Twin Adders': [0.25, 'poison'], 'Domehead': [0.55, 'stun', 1.4],
    'Ember Drake': [0.6, 'burn?'], 'Glass Raptor': [0.55, null, 2.2], 'Storm Griffin': [0.8, null, 2.25], 'Three-Headed Hydra': [1.1, null],
  };
  for (const [n, [bite, status, rush]] of Object.entries(ATTACKERS)) check([`point:${n}`, `hawk:${n}`], ({ m, p, foe, blows }, f) => {
    const b = beast(p, f.u.mods.beast);
    assert.ok(b && !member(p, b.def.id)[0].guest, 'with him from the start');
    p.input.btn = BTN.PRIMARY; // hold: all of them go
    let ill = false;
    run(m, 9, () => status && !status.endsWith('?') && (ill ||= hasStatus(foe, status)));
    const own = blows.filter((q) => q[0] === b || q[0]?.id === b.id || q[0] === p);
    const mul = status === 'vuln' ? 1.12 : 1;
    assert.ok(has(own, bite) || has(own, bite * mul), `bites for ${bite}: ${[...new Set(own.map((q) => q[1].toFixed(2)))].slice(0, 12)}`);
    if (rush) assert.ok(has(own, rush), `strikes for ${rush}: ${[...new Set(own.map((q) => q[1].toFixed(2)))]}`);
    if (status && !status.endsWith('?')) assert.ok(ill, status);
    p.input.btn = 0;
    // swapped away: it is gone the same moment
    p.upgrades[0] = [];
    rebuildSpecs(p);
    assert.equal(member(p, b.def.id).length, 0);
    assert.ok(b.dead);
  });
  assert.equal(beast(scene(['point:Three-Headed Hydra']).p, 'hydra').def.hp, 2, 'twice his health');

  // a panther is unseen until it is close
  const g = scene(['point:Glass Raptor'], 25);
  run(g.m, 4.5);
  const cat = beast(g.p, 'glass_raptor');
  assert.ok(hasStatus(cat, 'stealth') && g.m.hiddenFrom(cat, g.foe));

  // all four at once stay with him, and a fifth ability slot of the row is still free for the hound
  const all = scene(['point:Bristle Boar', 'point:Domehead', 'point:Glass Raptor', 'point:Storm Griffin']);
  assert.equal(all.p.pack.members.filter((q) => q.unit && BEASTS[q.id].role === 'attack').length, 5);
}
const bitesIn = (id, secs, half = false, extra = []) => {
  const s = scene([id, ...extra].filter(Boolean), 6);
  if (half) s.foe.hp = s.foe.maxHp * 0.45;
  s.p.input.btn = BTN.PRIMARY;
  run(s.m, secs);
  return s.blows.filter((q) => q[1] > 0.55);
};
check('point:Closing In', () => {
  const plain = bitesIn('', 8).length;
  assert.ok(bitesIn('point:Closing In', 8).length >= plain + 1, 'alone 10%');
});
check('point:Blood Scent', () => {
  assert.ok(has(bitesIn('point:Blood Scent', 5, true), 0.84), '40% harder below half');
  assert.ok(!has(bitesIn('point:Blood Scent', 5), 0.84));
});
check('point:Alpha', (s) => {
  const hound = s.p.pack.members[0].unit;
  assert.ok(near(hound.maxHp, s.p.maxHp * 0.9 * 1.6, 0.03));
  s.p.input.btn = BTN.PRIMARY;
  run(s.m, 4);
  assert.ok(has(s.blows, 0.9), '50% more damage');
});
check('hawk:Its Sister', (s) => {
  press(s, 0, 2);
  assert.ok(has(s.blows, 0.8) && has(s.blows, 0.36), s.blows.map((q) => q[1].toFixed(2)).join());
});
check('hawk:Shared Prey', (s) => {
  s.p.hp = s.p.maxHp * 0.5;
  press(s, 0, 2);
  assert.ok(near(s.p.hp / s.p.maxHp, 0.52, 0.01), `${s.p.hp / s.p.maxHp}`);
});
check('hawk:Storm Eagle', (s) => {
  for (let i = 0; i < 5; i++) press(s, 0, 1.6);
  assert.ok(has(s.blows, 3.2), s.blows.map((q) => q[1].toFixed(2)).join());
});

// ---- right mouse: guests, one call each ------------------------------------------------------------------
const GUARDS = {
  'Moss Toad': (s, alt) => {
    run(s.m, 4);
    const got = s.p.hp / s.p.maxHp - 0.3;
    assert.ok(Math.abs(got - (alt ? 0.42 : 0.16) - 0.09) < 0.03, `${got}`);
  },
  'Shell Crab': (s) => assert.ok(s.p.barrier > s.p.maxHp * 0.11 && s.p.barrier <= s.p.maxHp * 0.1401, `${s.p.barrier / s.p.maxHp}`), // (it melts slowly)
  'Striped Skunk': (s) => assert.ok(hasStatus(s.foe, 'weak')),
  'Plateback': (s) => {
    hurt(s.m, s.foe, s.p, 5, direct());
    run(s.m, 0.3);
    assert.ok(has(s.blows, 0.5), 'a quill for 50%');
  },
  'Lantern Moth': (s) => assert.ok(hasStatus(s.foe, 'vuln')),
  'Dawn Phoenix': (s) => assert.ok(s.p.hp > s.p.maxHp * 0.44),
  'Frost Wyvern': (s) => {
    assert.ok(hasStatus(s.foe, 'chill'));
    assert.ok(has(s.blows, 0.6), 'a paw for 60%');
  },
  'Old Mountain': (s) => {
    assert.ok(has(s.blows, 1.6), 'arrives with 160%');
    assert.equal(s.p.ward?.by, beast(s.p, 'old_mountain'), 'and stops shots');
  },
  'White Unicorn': (s) => {
    hurt(s.m, s.foe, s.p, 1e5, direct({ raw: true }));
    assert.equal(s.p.life, LIFE.ALIVE);
    assert.ok(near(s.p.hp / s.p.maxHp, 0.35, 0.02));
    run(s.m, 0.1);
    assert.equal(beast(s.p, 'white_unicorn'), undefined, 'she went instead');
    run(s.m, 0.8);
    hurt(s.m, s.foe, s.p, 1e5, direct({ raw: true }));
    assert.notEqual(s.p.life, LIFE.ALIVE, 'once');
  },
};
for (const [n, fn] of Object.entries(GUARDS)) check([`shelter:${n}`, `lick:${n}`], (s, f) => {
  const id = f.u.mods.beast;
  assert.equal(beast(s.p, id), undefined, 'not there before the call');
  s.p.hp = s.p.maxHp * 0.3;
  s.p.lastHurt = 1e9; // (no rest of his own)
  press(s, 1, 1.4);
  assert.ok(beast(s.p, id), 'comes with the call');
  fn(s, f.alt);
  if (n === 'White Unicorn') return;
  run(s.m, 8);
  assert.equal(beast(s.p, id), undefined, 'leaves after it');
  assert.ok(!s.p.ward, 'the shield of stone leaves too');
}, 3.5);
{ // a guest can be killed, and then it rests
  const s = scene(['shelter:Moss Toad'], 9);
  press(s, 1, 0.4);
  hurt(s.m, s.foe, beast(s.p, 'moss_toad'), 1e5, direct());
  run(s.m, 0.2);
  assert.equal(beast(s.p, 'moss_toad'), undefined);
  assert.ok(near(member(s.p, 'moss_toad')[0].back - s.m.time, 12, 0.05));
}
check('shelter:Watchful', (s) => {
  s.p.hp = s.p.maxHp * 0.3;
  hurt(s.m, s.foe, s.p, 1, direct());
  const hp = s.p.hp;
  run(s.m, 3);
  assert.ok(s.p.hp > hp, 'they came by themselves');
  assert.equal(s.p.charges[1], 1, 'and the ability is still there');
});
check('shelter:Shared Blood', () => {
  const heal = (ups) => {
    const s = scene(ups, 20);
    s.p.hp = s.p.maxHp * 0.3;
    s.p.lastHurt = 1e9;
    press(s, 1, 6);
    return s.p.hp / s.p.maxHp - 0.3;
  };
  assert.ok(near(heal(['shelter:Shared Blood']), 0.24, 0.02), `${heal(['shelter:Shared Blood'])}`);
  assert.ok(near(heal([]), 0.16, 0.02));
});
check('shelter:Herd', (s) => {
  press(s, 1, 1);
  assert.ok(beast(s.p, 'mossback'), 'a second one');
  const hp = s.p.hp;
  hurt(s.m, s.foe, s.p, 50, direct());
  assert.ok(Math.abs(hp - s.p.hp - 10) < 1.5, `${hp - s.p.hp} of 50`);
}, 20);
const lick = (ups, blows, secs = 6) => {
  const s = scene(ups, 20);
  s.p.hp = s.p.maxHp * 0.3;
  press(s, 1, 1);
  for (let i = 0; i < blows; i++) hurt(s.m, s.foe, s.p, 0.5, direct()), run(s.m, 0.35); // (one volley is one blow)
  run(s.m, secs);
  return [s.p.hp / s.p.maxHp - 0.3, s];
};
check('lick:Stubborn Tongue', () => {
  assert.ok(lick(['lick:Stubborn Tongue'], 2)[0] > 0.38, 'two blows do not end it');
  assert.ok(lick(['lick:Stubborn Tongue'], 3)[0] < 0.25, 'the third does');
});
check('lick:Back on Your Feet', () => {
  const [, s] = lick(['lick:Back on Your Feet'], 1, 0.5);
  assert.ok(hasStatus(s.p, 'power') && hasStatus(s.p, 'haste'));
});
check('lick:Whole Litter', (s) => {
  s.p.hp = s.p.maxHp * 0.2;
  s.p.lastHurt = s.mate.lastHurt = 1e9;
  s.mate.hp = s.mate.maxHp * 0.2;
  put(s.m, s.mate, 0, 5);
  aim(s.p, { x: 20, y: 0, z: 0 });
  press(s, 1, 6);
  assert.ok(near(s.p.hp / s.p.maxHp, 0.83, 0.06), `${s.p.hp / s.p.maxHp}`);
  assert.ok(s.mate.hp > s.mate.maxHp * 0.3, 'the mate too');
}, 30);

// ---- Shift ------------------------------------------------------------------------------------------------------
const RIDES = {
  'River Otter': (s) => assert.ok(hasStatus(s.p, 'haste') && hasStatus(s.p, 'armor')),
  'Thistle Hedgehog': (s) => assert.ok(s.blows.length >= 2 && hasStatus(s.foe, 'chill'), 'quills'),
  'Three-Horn Calf': (s) => assert.ok(has(s.blows, 0.9), 'rammed'),
  'Mist Kelpie': (s) => assert.ok(hasStatus(s.p, 'stealth') && s.m.hiddenFrom(s.p, s.foe)),
  'Nine-Tailed Fox': (s) => assert.ok(s.m.deploys.some((d) => d.owner === s.p && d.kind === 'decoy') || s.m.deploys.some((d) => d.owner === s.p), 'a double'),
  'Comet Pegasus': (s) => assert.ok(hasStatus(s.p, 'haste') && beast(s.p, 'comet_pegasus')),
};
for (const [n, fn] of Object.entries(RIDES)) check([`ride:${n}`, `burrow:${n}`], (s, f) => {
  const id = f.u.mods.beast;
  assert.equal(beast(s.p, id), undefined);
  aim(s.p, { x: 30, y: 0, z: 0 });
  s.p.input.mx = 1;
  s.p.input.mz = 0;
  let there = false;
  press(s, 2, 1.35, () => (there ||= !!beast(s.p, id)));
  assert.ok(there, 'comes along');
  fn(s);
  s.p.input.mx = 0;
  run(s.m, 6);
  assert.equal(beast(s.p, id), undefined, 'and leaves');
}, 2.2);
check(['ride:Dust Hare', 'burrow:Dust Hare'], (s) => {
  s.p.input.mx = 1;
  aim(s.p, { x: 30, y: 0, z: 0 });
  press(s, 2, 1.5);
  s.p.input.mx = 0;
  const x = s.p.x;
  s.p.input.mx = 1;
  s.p.input.btn = BTN.UTILITY;
  run(s.m, DT);
  Object.assign(s.p.input, { btn: 0, mx: 0 });
  run(s.m, 1);
  assert.ok(near(s.p.x - x, 7, 0.2), `${s.p.x - x} m further`);
}, 40);
check('ride:Crag Wing', (s) => {
  aim(s.p, { x: 30, y: 0, z: 0 });
  s.p.input.mx = 1;
  let top = 0;
  put(s.m, s.foe, 12, 0);
  press(s, 2, 2.5, () => (top = Math.max(top, s.p.y)));
  assert.ok(top > 4.4, `${top} m high`);
  assert.ok(has(s.blows, 1.1), 'lands with a kick');
}, 12);
check('burrow:Crag Wing', (s) => {
  press(s, 2, 1.4);
  assert.ok(has(s.blows, 1.1));
}, 12);
check('burrow:Stone Worm', (s) => {
  let up = 0;
  press(s, 2, 2, () => (up = Math.max(up, s.foe.y)));
  assert.ok(has(s.blows, 2.6), s.blows.map((q) => q[1].toFixed(2)).join());
  assert.ok(up > 1, 'thrown high');
}, 12);
check('burrow:Mole Town', (s) => {
  press(s, 2, 2.5);
  assert.ok(s.blows.length >= 2 && hasStatus(s.foe, 'chill'));
}, 12);
check('burrow:Digging Together', (s) => {
  s.p.hp = s.p.maxHp * 0.5;
  press(s, 2, 1.3);
  assert.equal(s.blows.filter((q) => Math.abs(q[1] - 0.8) < 0.01).length, 2, `the hound and the digger: ${s.blows.map((q) => q[1].toFixed(2))}`);
  assert.ok(near(s.p.hp / s.p.maxHp, 0.56, 0.02));
  assert.ok(dist(s.p.pack.members[0].unit, s.p) < 5, 'they came along');
}, 12);
const far1 = (id) => {
  const s = scene([id].filter(Boolean), 45);
  put(s.m, s.mate, 0, 4);
  aim(s.p, { x: 40, y: 0, z: 0 });
  s.p.input.mx = 1;
  press(s, 2, 2.2);
  return s;
};
check(['ride:Sky Dragon', 'burrow:Sky Dragon'], (_, f) => {
  const s = far1(`${f.a.id.slice(ME.length + 1)}:Sky Dragon`);
  assert.ok(s.p.x > 24, `${s.p.x} m`);
  assert.ok(s.mate.x > 20, `the mate ${s.mate.x} m`);
});
check('ride:Caravan', (s) => {
  assert.equal(s.p.charges[2], 2, 'twice in a row');
  assert.ok(far1('ride:Caravan').mate.x > 8, 'the mate comes too');
  aim(s.p, { x: 30, y: 0, z: 0 });
  press(s, 2, 0.4);
  assert.ok(s.p.pack.members.some((q) => q.guest && q.id === 'long_elk' && q.unit), 'the second elk is there');
  const t = scene(['ride:Caravan'], 40);
  hurt(t.m, t.foe, t.p.pack.members.find((q) => q.id === 'long_elk' && !q.guest).unit, 9999, direct());
  aim(t.p, { x: 30, y: 0, z: 0 });
  t.p.input.mx = 1;
  press(t, 2, 1.5);
  assert.ok(t.p.x > 8, `the second one carries him: ${t.p.x}`);
});
check('ride:Fresh Legs', (s) => {
  aim(s.p, { x: 30, y: 0, z: 0 });
  press(s, 2, 1.5);
  const cd = s.p.cds[2];
  s.p.input.btn = BTN.RELOAD;
  run(s.m, DT);
  s.p.input.btn = 0;
  run(s.m, 0.1);
  assert.ok(cd - s.p.cds[2] > 2.9, `${cd} to ${s.p.cds[2]}`);
}, 40);
check('ride:Slipstream', (s) => {
  press(s, 2, 1.2);
  assert.ok(near(s.p.pack.frenzy, 0.35) && s.p.pack.frenzyT > s.m.time + 2.5);
}, 40);

// ---- F: the wild ones ------------------------------------------------------------------------------------------------
const HERD = {
  'Wild Aurochs': [1.1], 'Mud Hog': [0.5, 'chill'], 'Starling Cloud': [0.4, 'weak'], 'Nettle Bees': [0.4, 'poison'], 'Club-Tail': [0.8],
  'Bone Dragon': [1.7], 'Harpies': [0.5], 'Tyrant King': [2.6, 'stun'], 'Sun Manticore': [1.3],
};
for (const [n, [dmg, status]] of Object.entries(HERD)) check(`stampede:${n}`, (s, f) => {
  let there = false;
  let ill = false;
  press(s, 3, 3.6, () => ((there ||= !!beast(s.p, f.u.mods.beast)), status && (ill ||= hasStatus(s.foe, status))));
  assert.ok(there, 'runs along');
  assert.ok(has(s.blows, dmg) || has(s.blows, dmg * 1.3), `for ${dmg}: ${s.blows.map((q) => q[1].toFixed(2))}`);
  if (status) assert.ok(ill, status);
  if (n === 'Club-Tail') assert.ok(s.p.barrier > s.p.maxHp * 0.08);
  if (n === 'Sun Manticore') assert.ok(hasStatus(s.p, 'power'));
  run(s.m, 5);
  assert.equal(beast(s.p, f.u.mods.beast), undefined, 'and is gone');
});
{
  // the push of the aurochs is not eaten by the Mossback's
  const s = scene(['stampede:Wild Aurochs'], 10);
  const x = s.foe.x;
  press(s, 3, 3);
  assert.ok(s.foe.x - x > 2, `down the lane with the Mossback running along: ${(s.foe.x - x).toFixed(1)}m`);
}
const total = (ups, secs = 2.5) => {
  const s = scene(ups, 12);
  press(s, 3, secs);
  return [s.blows.reduce((a, q) => a + q[1], 0), s];
};
check('stampede:Thunder of Hooves', () => assert.ok(total(['stampede:Thunder of Hooves'], 1.6)[0] > total([], 1.6)[0] * 1.1));
check('stampede:And Back Again', () => {
  const [d, s] = total(['stampede:And Back Again'], 5);
  assert.ok(d > total([], 5)[0] * 1.15, `${d}`);
  assert.ok(dist(s.p.pack.members[0].unit, s.p) < 16, 'the herd is back');
});
check('stampede:No One Stays Behind', (s) => {
  hurt(s.m, s.foe, s.p.pack.members[0].unit, 1e5, direct());
  run(s.m, 0.3);
  assert.ok(!s.p.pack.members[0].unit);
  press(s, 3, 0.6);
  assert.ok(s.p.pack.members[0].unit && !s.p.pack.members[0].unit.dead, 'it got up again');
});
const DEN = {
  'Wild Aurochs': [0.7], 'Mud Hog': [0.55, 'chill'], 'Starling Cloud': [0.3, 'weak'], 'Nettle Bees': [0.25, 'poison'], 'Club-Tail': [0.9],
  'Bone Dragon': [0.75], 'Harpies': [0.55], 'Tyrant King': [2.5], 'Sun Manticore': [0.8 * 1.2],
};
for (const [n, [dmg, status]] of Object.entries(DEN)) check(`den:${n}`, (s, f) => {
  put(s.m, s.foe, 8, 3);
  aim(s.p, { x: 5, y: 0, z: 0 });
  let ill = false;
  press(s, 3, 6, () => status && (ill ||= hasStatus(s.foe, status)));
  const b = beast(s.p, f.u.mods.beast);
  assert.ok(b && b.home, 'lives there');
  assert.ok([1, 1.1, 1.3, 1.4, 1.43].some((k) => has(s.blows, dmg * k)), `for ${dmg}: ${[...new Set(s.blows.map((q) => q[1].toFixed(2)))]}`);
  if (status) assert.ok(ill, status);
  const den = s.m.deploys.find((d) => d.owner === s.p);
  if (n === 'Club-Tail') assert.equal(den.armor, 0.4);
  hurt(s.m, s.foe, den, 1e6, direct());
  run(s.m, 0.3);
  assert.equal(beast(s.p, f.u.mods.beast), undefined, 'and goes with it');
}, 9);
check('den:Warm Straw', (s) => {
  hurt(s.m, s.foe, s.p.pack.members[0].unit, 1e5, direct());
  run(s.m, 0.3);
  press(s, 3, 0.1);
  const b = s.p.pack.members[0].unit;
  assert.ok(near(b.hp / b.maxHp, 0.8, 0.1));
}, 40);
check('den:Moonlit Den', (s) => {
  aim(s.p, { x: 4, y: 0, z: 0 });
  press(s, 3, 0.5);
  s.p.hp = s.p.maxHp * 0.3;
  aim(s.p, s.foe);
  s.p.input.btn = BTN.PRIMARY;
  run(s.m, 4);
  assert.ok(s.p.hp > s.p.maxHp * 0.3 + s.p.dmg * 0.5, 'its bites heal him');
}, 7);
check('den:Walking Den', (s) => {
  press(s, 3, 0.5);
  const den = s.m.deploys.find((d) => d.owner === s.p);
  put(s.m, s.p, -14, 0);
  run(s.m, 3);
  assert.ok(dist(den, s.p) < 5, 'it follows');
  run(s.m, 8);
  assert.ok(!den.dead, '13 s in place of 9');
  assert.equal(den.P.wild, 0.25);
}, 40);

assert.deepEqual(wrong, []);

// ---- everything was looked at, and what an achievement counts can be counted ---------------------------------------------------
{
  const all = KIT.flat().flatMap((a) => Object.values(a.upgrades).flat());
  assert.equal(all.length, 96);
  assert.deepEqual(all.filter((u) => !seen.has(u)).map((u) => u.name), []);
  const used = new Set(all.map((u) => u.mods.beast).filter(Boolean));
  for (const a of KIT.flat()) if (a.pack) used.add(a.pack);
  assert.deepEqual(BEAST_IDS.filter((id) => !used.has(id)), [], 'no animal without an upgrade');

  const mine = ACHIEVEMENTS.filter((a) => a.char === ME);
  assert.equal(mine.length, 4);
  for (const a of mine) assert.ok(MATCH_STATS.includes(a.test.stat) && ABILITIES[a.unlocks], a.id);
  // a ride and a stampede fill their counters, a guard too
  const s = scene(['stampede:Tyrant King'], 40);
  press(s, 2, 2);
  press(s, 1, 1);
  hurt(s.m, s.foe, s.p, 40, direct());
  press(s, 3, 3);
  const st = s.p.rec;
  assert.ok(st.ridden > 5 && st.sheltered >= 19 && st.herd >= 3, JSON.stringify([st.ridden, st.sheltered, st.herd]));
}
console.log('sim-beastcaller-upgrades: ok');
