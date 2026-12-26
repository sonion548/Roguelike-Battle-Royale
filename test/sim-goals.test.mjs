// Achievements (each new goal is reached in the simulation, and not by accident), mastery, level-ups and the map.
import assert from 'node:assert/strict';
import { ACHIEVEMENTS, CHARACTERS, MATCH_STATS, completedAchievements, mergeLifetime, newLifetime } from '../shared/data/index.js';
import { achievementProgress, countsForMastery, hasMastery, masteryWins } from '../shared/data/achievements.js';
import { TIER_UNLOCK_LEVEL } from '../shared/constants.js';
import { generateWorld } from '../shared/worldgen.js';
import { applyStatus, hit, hurt } from '../server/game/combat.js';
import { spawnMonster } from '../server/game/monsters.js';
import { pick, queueOffer, takeUpgrade } from '../server/game/offers.js';
import { BTN, CHEST_TYPES, MASTERY_WINS, MODES, aim, arena, attack, direct, put, run } from './arena.mjs';

const stats = (o = {}) => ({ ...Object.fromEntries(MATCH_STATS.map((k) => [k, 0])), ...o });
const result = (charId, st = {}, o = {}) => ({ place: 5, total: 50, won: false, kills: 0, damage: 0, level: 5, seconds: 300, charId, mode: 'solo', stats: stats(st), ...o });
const earns = (id, r, matches = 1) => {
  let life = newLifetime();
  for (let i = 0; i < matches; i++) life = mergeLifetime(life, r);
  return completedAchievements(r, life).includes(id);
};

// ---- every goal: reached at its threshold, not one step below, and only as its own character ------------------------
for (const a of ACHIEVEMENTS) {
  assert.match(a.id, /^[a-z]+_ach[0-3]$/);
  const t = a.test;
  const top = ['kills', 'damage', 'level'].includes(t.stat);
  const also = Object.fromEntries((t.also || []).map((q) => [q.stat, q.min]));
  const make = (v, char = a.char) => result(char, top ? also : { ...also, [t.stat]: v }, top ? { [t.stat]: v } : {});
  assert.ok(earns(a.id, make(t.min)), `${a.id} at ${t.min}`);
  assert.ok(!earns(a.id, make(t.min - 1)), `${a.id} not at ${t.min - 1}`);
  assert.ok(!earns(a.id, make(t.min, a.char === 'nyx' ? 'maren' : 'nyx')), `${a.id} only as ${a.char}`);
  for (const q of t.also || []) {
    const r = make(t.min);
    r.stats[q.stat] = q.min - 1;
    assert.ok(!earns(a.id, r), `${a.id} also needs ${q.stat}`);
  }
  assert.ok(a.desc.startsWith(`As ${CHARACTERS[a.char].name}, `));
}
{
  const r = (o, kills = 3) => earns('nyx_ach2', result('nyx', {}, { kills, ...o }));
  assert.ok(r({ place: 12 }) && !r({ place: 13 }), 'top 25% of 50');
  assert.ok(r({ place: 3, total: 12, mode: 'squad' }) && !r({ place: 4, total: 12, mode: 'squad' }), 'top 25% of 12 squads');
  assert.ok(!r({ place: 1 }, 2), 'hiding is not enough');
  assert.ok(!r({ place: 1, total: 2, mode: 'duel', won: true }), 'not in a 1v1');
  assert.ok(!earns('nyx_ach3', result('nyx', {}, { kills: 5, mode: 'duel' })));
}

// ---- mastery: ten battle royale wins, whatever the team size; a 1v1 never counts ---------------------------------------
{
  const account = { chars: { warden: { wins: 0, masteryWins: 0 } } };
  const play = (mode, won) => {
    const r = result('warden', {}, { mode, won, place: won ? 1 : 2 });
    account.chars.warden.wins += won ? 1 : 0; // a plain win counter next to it must not matter
    if (countsForMastery(r)) account.chars.warden.masteryWins++;
  };
  for (let i = 0; i < 25; i++) play('duel', true);
  assert.equal(masteryWins(account, 'warden'), 0, '25 won duels are worth nothing');
  assert.ok(!hasMastery(account, 'warden'));
  const modes = ['solo', 'duo', 'trio', 'squad'];
  for (let i = 0; i < MASTERY_WINS - 1; i++) {
    play(modes[i % 4], true);
    play('solo', false);
  }
  assert.ok(!hasMastery(account, 'warden'), 'nine are not enough');
  play('squad', true);
  assert.equal(masteryWins(account, 'warden'), 10);
  assert.ok(hasMastery(account, 'warden'));
  assert.equal(masteryWins(account, 'nyx'), 0);
  assert.equal(masteryWins(null, 'nyx'), 0);
  for (const m of Object.values(MODES)) assert.equal(countsForMastery(result('warden', {}, { mode: m.id, won: true })), !!m.br, m.id);
}

// ---- the numbers behind the goals, produced by playing ---------------------------------------------------------------------
{ // one Titanfall on four enemies; blasts of items do not count
  const m = arena(['warden', 'maren', 'maren', 'maren', 'maren'], { items: [{ titan_engine: 1 }] });
  const [me, ...foes] = m.players;
  put(m, me, -10, 0);
  foes.forEach((f, i) => put(m, f, i * 0.8, i % 2));
  hurt(m, foes[0], me, 1, direct());
  run(m, 0.1);
  assert.equal(me.rec.multiSpecial || 0, 0);
  put(m, me, 0, 0.5);
  me.itemCd.titan = 0;
  hurt(m, foes[0], me, 1, direct());
  run(m, 0.1);
  assert.equal(me.rec.multiHit || 0, 0, 'the shockwave of Titan Engine hit four, no button was pressed');
  put(m, me, -10, 0);
  aim(me, foes[1], BTN.SPECIAL);
  run(m, 1.5, (i) => i && (me.input.btn = 0));
  assert.equal(me.rec.multiSpecial, 4);
}
{ // enemies who hit from close up, not from afar and not by burning
  const m = arena(['warden', 'maren']);
  const [me, foe] = m.players;
  put(m, foe, 5, 0);
  hurt(m, foe, me, 10, direct());
  hurt(m, foe, me, 10, direct({ dot: true }));
  put(m, foe, 20, 0);
  hurt(m, foe, me, 10, direct());
  assert.equal(Math.round(me.rec.closeTaken), 10);
}
{ // five on fire at once
  const m = arena(['cinder', 'maren', 'maren', 'maren', 'maren', 'maren']);
  const [me, ...foes] = m.players;
  for (const f of foes) applyStatus(m, f, 'burn', 3, 0.1, me);
  assert.equal(me.rec.burning, 5);
}
{ // hit and run: once per dash
  const m = arena(['kestrel', 'maren']);
  const [me, foe] = m.players;
  hit(m, attack(me), foe, 0.1, foe.x, 1, foe.z);
  assert.equal(me.rec.dashHits || 0, 0);
  me.castAt[2] = m.time;
  hit(m, attack(me), foe, 0.1, foe.x, 1, foe.z);
  hit(m, attack(me), foe, 0.1, foe.x, 1, foe.z);
  assert.equal(me.rec.dashHits, 1);
}
{ // from behind
  const m = arena(['nyx', 'maren']);
  const [me, foe] = m.players;
  foe.yaw = -Math.PI / 2; // looks at me
  hit(m, attack(me), foe, 0.1, foe.x, 1, foe.z);
  assert.equal(me.rec.backHits || 0, 0);
  foe.yaw = Math.PI / 2;
  hit(m, attack(me), foe, 0.1, foe.x, 1, foe.z);
  assert.equal(me.rec.backHits, 1);
}
{ // one turret, three victims; two turrets do not add up
  const m = arena(['rivet', 'maren']);
  const [me, foe] = m.players;
  put(m, foe, 60, 60);
  put(m, me, 0, 0);
  aim(me, { x: 3, y: me.y, z: 0 }, BTN.SPECIAL);
  run(m, 14, (i) => {
    if (i) me.input.btn = 0;
    if (i % 60 === 40 && i < 200) spawnMonster(m, 'gloop', 7, 2, null).hp = 6;
  });
  assert.ok(me.rec.killsDeploy >= 3 && me.rec.bestDeploy === me.rec.killsDeploy, `${me.rec.bestDeploy} of ${me.rec.killsDeploy}`);
}
{ // big monsters: 15% of the damage is enough, and a Golem blasted by secondary and utility
  const m = arena(['rivet', 'maren', 'nyx']);
  const [me, mate, late] = m.players;
  const golem = spawnMonster(m, 'golem', 4, 4, null);
  const deal = (p, k, slot) => hurt(m, p, golem, golem.maxHp * k, direct({ slot, raw: true }));
  deal(me, 0.2, 1);
  deal(late, 0.05, 0);
  deal(mate, 0.9, 0);
  assert.ok(golem.dead);
  assert.deepEqual([me.rec.golemBlasts, me.rec.golemKills, mate.rec.golemKills, late.rec.golemKills || 0, mate.rec.golemBlasts || 0], [1, 1, 1, 0, 0]);
  const boss = spawnMonster(m, 'warlord', 4, 4, null);
  for (const [p, k] of [[me, 0.2], [mate, 0.9]]) hurt(m, p, boss, boss.maxHp * k, direct({ raw: true }));
  assert.deepEqual([me.rec.bossKills, mate.rec.bossKills], [1, 1], 'not only the last hit');
}
{ // far kills and burnt camps
  const m = arena(['cinder', 'maren']);
  const [me] = m.players;
  for (const [x, fire] of [[10, false], [30, true]]) {
    const camp = { id: m.camps.length, x, z: 0, r: 14, tier: 1, alive: 0, members: [], respawnAt: 0, off: false, monsters: [], angryT: 0, lungeAt: -9 };
    m.camps.push(camp);
    const u = spawnMonster(m, 'gloop', x, 0, camp);
    if (fire) applyStatus(m, u, 'burn', 3, 0.1, me);
    hurt(m, me, u, 1e4, direct({ raw: true }));
  }
  assert.deepEqual([me.rec.farMonsterKills, me.rec.campsCleared, me.rec.campsBurned], [1, 2, 1]);
}
{ // Maren: slowed by one Riptide, health from the spring, and winning beside it
  const m = arena(['maren', 'warden', 'warden', 'warden', 'warden']);
  const [me, ...foes] = m.players;
  me.castAt[2] = m.time;
  for (const f of foes) applyStatus(m, f, 'chill', 1, 0.3, me, 2);
  assert.equal(me.rec.utilitySlows, 4);
  me.castAt[2] = m.time + 5;
  applyStatus(m, foes[0], 'chill', 1, 0.3, me, 2);
  assert.equal(me.rec.utilitySlows, 4, 'the next one starts from zero');
  foes.forEach((f) => put(m, f, 60, 60));
  me.hp = me.maxHp * 0.3;
  aim(me, { x: 2, y: me.y, z: 0 }, BTN.SPECIAL);
  run(m, 3, (i) => i && (me.input.btn = 0));
  assert.ok(me.rec.springHealing > 20, `${me.rec.springHealing}`);
  for (const f of foes) m.die(f, me);
  assert.equal(me.rec.springWins, 1);
}
{ // which chests were opened, and rarities held at the end
  const results = [];
  const m = arena(['rivet', 'maren'], { human: [true, false], mode: { ...MODES.solo, players: 2 }, onPlayerDone: (id, r) => results.push([id, r]) });
  const [me, other] = m.players;
  m.monsters.length = m.camps.length = 0;
  for (const p of m.players) p.dropping = false;
  for (const type of [1, 2]) {
    const chest = m.world.chests.find((c) => c.type === type);
    me.gold = CHEST_TYPES[type].cost;
    put(m, other, chest.x + 50, chest.z);
    run(m, CHEST_TYPES[type].open + 0.3, () => {
      put(m, me, chest.x + 1.2, chest.z, chest.y);
      me.input.btn = BTN.INTERACT;
    });
    me.input.btn = 0;
    m.tick();
  }
  assert.deepEqual([me.rec.bigChests, me.rec.legendChests], [2, 1]);
  me.items.clear();
  for (const id of ['trail_boots', 'coil_spring', 'void_crown']) me.items.set(id, 1);
  m.die(me, other);
  run(m, 4);
  assert.equal(results.find((r) => r[0] === 1)[1].stats.rarities, 3);
}

// ---- levelling -------------------------------------------------------------------------------------------------------------------
{
  assert.equal(TIER_UNLOCK_LEVEL[4], 9, 'winners finish at level 9 to 13');
  const m = arena(['warden', 'maren'], { level: 19 });
  const [p] = m.players;
  for (let s = 0; s < 4; s++) for (let t = 1; t <= 4; t++) assert.ok(takeUpgrade(m, p, s, t, 0));
  queueOffer(m, p, 'upgrade');
  const at = p.offer.cards.findIndex((c) => c.boost);
  assert.ok(at >= 0 && p.offer.cards.every((c) => (c.boost ? c.desc.endsWith('Counts twice.') : c.over.length)), 'all abilities full: swaps, and boosts that count double');
  const id = p.offer.cards[at].boost;
  pick(m, p, p.offer.id, at);
  assert.equal(p.boosts.get(id), 2);
}

// ---- the island: enough camps on every seed, and every landing spot near one -------------------------------------------------------
for (const seed of [3, 5, 12, 18, 19, 31, 77]) {
  const w = generateWorld('island', seed);
  assert.ok(w.camps.length >= 54, `seed ${seed}: ${w.camps.length} camps`);
  for (const s of w.spawns) assert.ok(w.camps.some((c) => Math.hypot(c.x - s.x, c.z - s.z) < 90), `seed ${seed}: a spawn far from everything`);
  for (const a of w.camps) for (const b of w.camps) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 40, `seed ${seed}: camps on top of each other`);
}
{
  const teams = 50;
  const m = arena(Array(teams).fill('maren'), { mode: MODES.solo });
  let least = 1e9;
  for (const a of m.players) {
    for (const b of m.players) if (a !== b) least = Math.min(least, Math.hypot(a.x - b.x, a.z - b.z));
    assert.ok(m.world.camps.some((c) => Math.hypot(c.x - a.x, c.z - a.z) < 91));
  }
  assert.ok(least > 60, `closest landing ${least.toFixed(0)} m apart`);
}
console.log('sim-goals: 24 achievements, mastery, levelling and landing spots ok');
{
  const show = (id, r) => achievementProgress(ACHIEVEMENTS.find((a) => a.id === id), r, null).value;
  assert.equal(show('nyx_ach2', result('nyx', {}, { place: 30, kills: 5 })), 0, 'a poor place is no progress');
  assert.equal(show('nyx_ach2', result('nyx', {}, { place: 3, kills: 2 })), 2);
  assert.equal(show('rivet_ach1', result('rivet', { chests: 8 })), 5, 'eight small chests are not all of it');
}
