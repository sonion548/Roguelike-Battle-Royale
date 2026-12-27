// The Beastcaller's eight abilities: do they do what their texts say, for him, for a teammate, and when beasts have fallen?
import assert from 'node:assert/strict';
import { BEASTS, CHARACTERS, CHAR_IDS, COMING_IDS, defaultLoadout, sanitizeLoadout } from '../shared/data/index.js';
import { validateCharacter } from '../server/game/abilities.js';
import { ATTACK, CARRY, GUARD, HEEL, RUN, recruit } from '../server/game/beasts.js';
import { applyStatus, hurt } from '../server/game/combat.js';
import { Match } from '../server/game/match.js';
import { makeCatalog } from '../server/catalog.js';
import * as data from '../shared/data/index.js';
import { BTN, DT, LIFE, MODES, aim, arena, direct, near, put, run } from './arena.mjs';

const ME = 'beastcaller';
const KIT = CHARACTERS[ME].abilities;
const ALT = KIT.map((l) => l[1].id);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const unit = (p, role) => p.pack.members.map((q) => q.unit).find((b) => b && BEASTS[b.member.id].role === role);
const press = (m, p, btn, secs = DT, each) => {
  p.input.btn = btn;
  run(m, DT);
  p.input.btn = 0;
  run(m, secs, each);
};
// He at (0, 0), a mate at (0, 8), an enemy at (x, 0). alt: slots that use the alternate.
function scene(alt = [], x = 12, o = {}) {
  const loadout = KIT.map((l, s) => l[alt.includes(s) ? 1 : 0].id);
  const m = arena([ME, 'warden', 'maren'], { teams: [0, 0, 1], loadouts: [loadout], ...o });
  const [p, mate, foe] = m.players;
  put(m, p, 0, 0);
  put(m, mate, 0, 8);
  put(m, foe, x, 0);
  for (const u of [p, mate, foe]) u.stats.regen = u.stats.crit = 0;
  foe.maxHp = foe.hp = 1e5;
  run(m, 0.2);
  aim(p, foe);
  return { m, p, mate, foe };
}

{ // well formed, and everybody can pick him
  assert.deepEqual(validateCharacter(CHARACTERS[ME]), []);
  assert.ok(CHAR_IDS.includes(ME) && !COMING_IDS.includes(ME));
  assert.equal(makeCatalog(data).charIds.includes(ME), true);
  assert.deepEqual(sanitizeLoadout(ME, ALT, []), defaultLoadout(ME), 'alternates are locked');
}

{ // Point: a click sends one and throws a bone; most of the damage is the hound's. Holding sends all.
  const { m, p, foe } = scene();
  recruit(p, 'scrub_hound', 0);
  run(m, 0.1);
  press(m, p, BTN.PRIMARY, 0.1);
  const pack = p.pack.members.map((q) => q.unit).filter((b) => b.def.role === 'attack');
  assert.deepEqual(pack.map((b) => b.order), [ATTACK, HEEL]);
  p.input.btn = BTN.PRIMARY;
  run(m, 0.6);
  assert.deepEqual(pack.map((b) => b.order), [ATTACK, ATTACK]);
  run(m, 2);
  let bones = 0;
  let all = 0;
  const ev = m.hitEvent.bind(m);
  m.hitEvent = (src, u, v, ...r) => (u === foe && ((all += v), near(v, 0.25 * p.dmg, 0.02) && (bones += v)), ev(src, u, v, ...r));
  run(m, 6);
  assert.ok(bones > 0 && bones / all < 0.25, `${((bones / all) * 100).toFixed(0)}% are his own`);
}

{ // Hawk Whistle: no hound, one press = 80% out and 40% back, and nothing that can be killed
  const { m, p, foe } = scene([0]);
  assert.equal(unit(p, 'attack'), undefined);
  press(m, p, BTN.PRIMARY, 2);
  assert.ok(near(1e5 - foe.hp, (0.8 + 0.4) * p.dmg, 0.03), `${((1e5 - foe.hp) / p.dmg).toFixed(2)}`);
}

{ // Shelter: himself without a target under the crosshair, the teammate with one; half goes to the Mossback, 16% is healed
  for (const forMate of [false, true]) {
    const { m, p, mate, foe } = scene();
    const u = forMate ? mate : p;
    u.hp = u.maxHp * 0.5;
    const healed = p.rec.healing;
    if (forMate) aim(p, mate);
    press(m, p, BTN.SECONDARY, 0.7);
    const b = unit(p, 'guard');
    assert.equal(b.order, GUARD);
    assert.ok(dist(b, u) < 2.5 && u.shelter, `${dist(b, u)}`);
    const [h0, b0] = [u.hp, b.hp];
    const arm = 1 - Math.min(0.7, u.armor);
    hurt(m, foe, u, 20, direct());
    assert.ok(near(h0 - u.hp, 10 * arm, 0.02) && near(b0 - b.hp, 10 * arm, 0.02), `${h0 - u.hp} ${b0 - b.hp}`);
    run(m, 0.5);
    assert.ok(b.x > u.x + 0.5, 'it stands on the side the blow came from');
    run(m, 5);
    assert.ok(near(p.rec.healing - healed, u.maxHp * 0.16, 0.02), `healed ${p.rec.healing - healed}`);
    assert.equal(b.order, HEEL);
    const h1 = u.hp;
    hurt(m, foe, u, 10, direct());
    assert.ok(near(h1 - u.hp, 10 * arm, 0.02), 'over');
  }
}

{ // it does not leave him for a recall; when it falls the protection ends and the button waits until it is back
  const { m, p, foe } = scene();
  press(m, p, BTN.SECONDARY, 0.3);
  press(m, p, BTN.RELOAD, 0.1);
  const b = unit(p, 'guard');
  assert.equal(b.order, GUARD);
  hurt(m, foe, b, 1e5, direct());
  assert.ok(b.dead);
  const h = p.hp;
  hurt(m, foe, p, 10, direct());
  assert.ok(near(h - p.hp, 10, 0.01));
  p.cds[1] = 0;
  run(m, 0.2);
  assert.ok(p.charges[1] === 0 && p.cds[1] > 11, 'the cooldown shows when it returns');
  run(m, 12.2);
  assert.ok(unit(p, 'guard') && p.charges[1] === 1);
}

{ // Lick Wounds: 42% in peace; a blow ends it, a burn does not
  for (const what of ['peace', 'burn', 'blow']) {
    const { m, p, foe } = scene([1], 40);
    p.hp = p.maxHp * 0.4;
  
    if (what === 'burn') applyStatus(m, p, 'burn', 5, 0.01, foe, 0);
    press(m, p, BTN.SECONDARY, 2);
    const b = unit(p, 'guard');
    if (what === 'blow') hurt(m, foe, p, 1, direct());
    run(m, 0.2);
    assert.equal(b.order, what === 'blow' ? HEEL : GUARD, what);
    run(m, 4);
    const got = p.rec.healing / p.maxHp;
    assert.ok(what === 'peace' ? near(got, 0.42, 0.03) : what === 'burn' ? got > 0.36 : got < 0.2, `${what} ${got}`);
  }
}

{ // Run With Me: about 12 m the way he runs, the elk under him; roots hold him, not a teammate
  const { m, p, mate } = scene([], 60);
  p.input.mx = -1;
  aim(p, { x: 20, y: 0, z: 0 }); // looks the other way
  let top = 0;
  const x0 = p.x;
  press(m, p, BTN.UTILITY, 0.85, () => (top = Math.max(top, p.y)));
  assert.equal(unit(p, 'mount').order, CARRY);
  assert.ok(dist(unit(p, 'mount'), p) < 1.5);
  p.input.mx = 0;
  run(m, 0.5);
  assert.ok(x0 - p.x > 11 && x0 - p.x < 14.5, `${(x0 - p.x).toFixed(1)} m`);
  assert.ok(top > 2.2, `${top.toFixed(1)} m high`);
  assert.equal(unit(p, 'mount').order, HEEL);

  put(m, p, 0, 0);
  put(m, mate, 0, 20);
  run(m, 8);
  applyStatus(m, mate, 'root', 2, 0, m.players[2], 0);
  aim(p, mate);
  press(m, p, BTN.UTILITY, 2.2);
  assert.ok(dist(mate, p) < 9.5 && dist(mate, p) > 6, `brought to ${dist(mate, p).toFixed(1)} m`);
  assert.ok(dist(p, { x: 0, z: 0 }) < 0.5, 'he stays where he is');
}

{ // Burrow: untouchable and unseen for a second, then up at the aim point; a teammate comes up beside him
  const { m, p, mate, foe } = scene([2], 10);
  aim(p, { x: 30, y: 0, z: 0 });
  press(m, p, BTN.UTILITY, 0.4);
  const h = p.hp;
  hurt(m, foe, p, 50, direct());
  assert.equal(p.hp, h);
  assert.ok(m.hiddenFrom(p, foe) && dist(p, { x: 0, z: 0 }) < 0.3);
  p.input.btn = BTN.PRIMARY | BTN.SECONDARY;
  const casts = p.rec.casts;
  run(m, 0.3);
  assert.equal(p.rec.casts, casts, 'he can do nothing down there');
  p.input.btn = 0;
  run(m, 0.4);
  assert.ok(Math.abs(p.x - 14) < 0.6 && !m.hiddenFrom(p, foe), `${p.x}`);
  hurt(m, foe, p, 5, direct());
  assert.ok(p.hp < h);
  put(m, p, 0, -8);
  run(m, 11);
  aim(p, mate);
  press(m, p, BTN.UTILITY, 1.2);
  assert.ok(dist(mate, p) < 2.5, `${dist(mate, p)}`);
}

{ // Stampede: everybody in the lane is struck by each beast, nobody beside it; afterwards the pack is far away
  const { m, p, foe } = scene([], 15);
  const run1 = (n) => {
    const s = scene([], 15);
    for (let i = 1; i < n; i++) recruit(s.p, 'scrub_hound', 0);
    run(s.m, 0.2);
    put(s.m, s.mate, 15, 1);
    aim(s.p, s.foe);
    const mh = s.mate.hp;
    press(s.m, s.p, BTN.SPECIAL, 0.9);
    const order = s.p.pack.members.map((q) => q.unit.order);
    run(s.m, 1.1);
    assert.equal(s.mate.hp, mh, 'no friend is trampled');
    return { ...s, order, dealt: (1e5 - s.foe.hp) / s.p.dmg };
  };
  const one = run1(1);
  assert.ok(one.order.every((o) => o === RUN));
  assert.ok(one.dealt >= 4.35, `${one.dealt}`);
  assert.ok(Math.abs(one.foe.z) > 1.5, `pushed aside ${one.foe.z}`);
  const gone = one.p.pack.members.map((q) => dist(q.unit, one.p));
  assert.ok(gone.every((d) => d > 12), `beasts ${gone.map((d) => d.toFixed(0))} m away`);
  const four = run1(4);
  assert.ok(four.dealt > one.dealt + 1.5, `${four.dealt} with four hounds, ${one.dealt} with one`);
  run(one.m, 9);
  assert.ok(one.p.pack.members.every((q) => q.unit.order === HEEL || q.unit.order === ATTACK));

  put(m, foe, 12, 6);
  aim(p, { x: 20, y: 0, z: 0 });
  const h = foe.hp;
  let near6 = 0;
  press(m, p, BTN.SPECIAL, 1.4, () => (near6 = Math.max(near6, h - foe.hp)));
  assert.equal(near6, 0, 'beside the lane');
}

{ // The Den: a fallen beast is back at once with 40% of its health, one that falls now after 4 s; the den heals, and can be torn down
  const { m, p, foe } = scene([3], 40);
  const kill = () => hurt(m, foe, unit(p, 'attack'), 1e5, direct());
  kill();
  run(m, 3);
  assert.equal(unit(p, 'attack'), undefined);
  press(m, p, BTN.SPECIAL, 0.2);
  const b = unit(p, 'attack');
  assert.ok(b && near(b.hp, b.maxHp * 0.4, 0.1), 'back at once');
  run(m, 3);
  assert.ok(b.hp > b.maxHp * 0.6);
  kill();
  run(m, 3.8);
  assert.equal(unit(p, 'attack'), undefined);
  run(m, 0.4);
  assert.ok(unit(p, 'attack'));
  const den = m.deploys.find((d) => d.owner === p);
  hurt(m, foe, den, 1e5, direct());
  kill();
  run(m, 2);
  assert.equal(unit(p, 'attack'), undefined, 'no den, no quick return');
}

{ // torn down before a beast is back: it takes its usual time and comes back whole, never better than out of the den
  const { m, p, foe } = scene([3], 40);
  press(m, p, BTN.SPECIAL, 1);
  hurt(m, foe, unit(p, 'attack'), 1e5, direct());
  run(m, 1);
  hurt(m, foe, m.deploys.find((d) => d.owner === p), 220 / 0.9, direct());
  run(m, 9);
  assert.equal(unit(p, 'attack'), undefined);
  run(m, 2.5);
  assert.equal(unit(p, 'attack').hp, unit(p, 'attack').maxHp);
}

{ // the hawk flies over whoever is in between, and flies in a Stampede even if every beast has fallen
  const { m, p, mate, foe } = scene([0], 16);
  mate.team = 1; // a second enemy, a little beside the line
  m.teams[0].members.splice(1, 1);
  put(m, mate, 8, 0.7);
  mate.maxHp = mate.hp = 1e5;
  aim(p, foe);
  p.input.btn = BTN.PRIMARY;
  let first = null;
  const ev = m.hitEvent.bind(m);
  m.hitEvent = (src, u, ...a) => ((first ||= u), ev(src, u, ...a));
  press(m, p, BTN.PRIMARY, 2.5);
  assert.equal(first, foe, 'the one he points at is struck first');
  for (const q of p.pack.members) hurt(m, foe, q.unit, 1e5, direct());
  put(m, mate, 0, 40);
  const h = foe.hp;
  press(m, p, BTN.SPECIAL, 2);
  assert.ok(near(h - foe.hp, 1.2 * p.dmg, 0.05), `${(h - foe.hp) / p.dmg}`);
}

{ // Stampede waits while no beast is out: it is never wasted
  const { m, p, foe } = scene([], 15);
  for (const q of p.pack.members) hurt(m, foe, q.unit, 1e5, direct());
  run(m, 0.1);
  assert.ok(p.charges[3] === 0 && p.cds[3] > 11 && p.cds[3] < 12.1);
}

{ // the elk brings a mate who stands close to him, not past him; with an enemy under the crosshair he rides himself
  const { m, p, mate } = scene([], 60);
  put(m, mate, 0, 5);
  aim(p, mate);
  press(m, p, BTN.UTILITY, 2);
  assert.ok(mate.z > 0.5 && dist(mate, p) < 3, `${mate.z}`);
  const s2 = scene([], 14);
  put(s2.m, s2.mate, 18, 0.8);
  aim(s2.p, s2.foe);
  press(s2.m, s2.p, BTN.UTILITY, 0.4);
  assert.ok(s2.p.dash && !s2.mate.dash);
}

{ // a stunned Mossback protects nobody
  const { m, p, foe } = scene();
  press(m, p, BTN.SECONDARY, 0.5);
  applyStatus(m, unit(p, 'guard'), 'stun', 2, 0, foe);
  run(m, 0.4);
  const h = p.hp;
  hurt(m, foe, p, 10, direct());
  assert.ok(near(h - p.hp, 10, 0.02));
}

{ // whole bot matches with him in them: beasts stay sound and never outlive him, and he uses all eight abilities
  const used = new Set();
  for (const mode of ['duo', 'duel']) for (const loadout of [defaultLoadout(ME), ALT]) {
    const M = MODES[mode];
    const m = new Match({ id: 'b', mode: M, seed: 11, send: () => {}, players: Array.from({ length: Math.min(M.players, 12) }, (_, i) => ({ id: i + 1, name: `P${i}`, human: false, charId: i % 2 ? 'nyx' : ME, loadout: i % 2 ? defaultLoadout('nyx') : loadout, mastery: false, team: Math.floor(i / M.teamSize) })) });
    m.start();
    for (let i = 0; i < 20 * 240 && !m.over; i++) {
      m.tick();
      for (const p of m.players) if (p.charId === ME) p.castAt.forEach((t, k) => t > 0 && used.add(p.loadout[k]));
      for (const b of m.beasts) assert.ok(Number.isFinite(b.x + b.y + b.z + b.hp) && (b.dead || b.owner.life !== LIFE.DEAD || b.owner.deadT < 0.15));
    }
  }
  assert.equal(used.size, 8, `only ${[...used]}`);
}
console.log('sim-beastcaller: ok');

{ // Mastery, True Form: rage from biting, one beast at a time, 8 s, larger and stronger, then itself again. Without the mastery nothing of it.
  const { BEAST_RULES } = data;
  const T = BEAST_RULES.truth;
  const start = (mastery) => {
    const s = scene([], 6);
    s.p.mastery = mastery;
    recruit(s.p, 'marsh_lynx', 0);
    run(s.m, 0.2);
    press(s.m, s.p, 0, 0.1);
    return s;
  };
  const go = (s, secs, each) => run(s.m, secs, () => { for (const q of s.p.pack.members) if (q.unit) q.unit.prey ??= s.foe; each && each(); });
  const plain = start(false);
  let grown = false;
  go(plain, 40, () => { grown ||= plain.p.pack.members.some((q) => q.unit && q.unit.trueT > 0); });
  assert.equal(grown, false, 'only with the mastery');

  const s = start(true);
  const { m, p } = s;
  const hound = unit(p, 'attack');
  hound.member.rage = 1;
  const other = p.pack.members.find((q) => q.id === 'marsh_lynx');
  other.rage = 1;
  const max = hound.maxHp;
  hound.prey = s.foe;
  other.unit.prey = s.foe;
  run(m, 0.1);
  const on = p.pack.members.filter((q) => q.unit && q.unit.trueT > 0);
  assert.equal(on.length, 1, 'one at a time');
  const b = on[0].unit;
  assert.ok(b.trueT > 7.7 && b.trueT <= T.dur);
  assert.ok(b.radius > b.def.radius && b.maxHp > b.owner.maxHp * b.share * 1.45);
  assert.equal(on[0].rage, 0, 'the rage is used up');
  b.trueT = 0.05;
  for (const q of p.pack.members) q.rage = 0;
  run(m, 0.2);
  assert.equal(b.radius, b.def.radius);
  if (b === hound) assert.equal(b.maxHp, max);

  // left alone it gets there by biting
  let at = 0;
  let t = 0;
  go(s, 40, () => { t += DT; if (!at && p.pack.members.some((q) => q.unit && q.unit.trueT > 0)) at = t; });
  assert.ok(at > 6 && at < 35, `first true form after ${at.toFixed(1)}s of biting`);
}
