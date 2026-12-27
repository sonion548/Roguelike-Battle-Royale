// Humans in a match, through the same prediction code the browser runs (public/shell/motor.js): honest play is
// never corrected, cheating is, junk is ignored, and every message has a shape Unity's JsonUtility can read.
import assert from 'node:assert/strict';
import { BTN, CHEST_TYPES, DT, KIND, LIFE, xpForLevel } from '../shared/constants.js';
import { SNAP, SNAP_STRIDE } from '../shared/protocol.js';
import { generateWorld } from '../shared/worldgen.js';
import { CONTROL, MOTOR } from '../public/shell/layouts.js';
import { Motor } from '../public/shell/motor.js';
import { ABILITIES, CHARACTERS, CHAR_IDS, COMING_IDS, MATCH_STATS, completedAchievements, mergeLifetime, newLifetime } from '../shared/data/index.js';
import { rebuildSpecs } from '../server/game/abilities.js';
import { Match } from '../server/game/match.js';
import { takeUpgrade } from '../server/game/offers.js';

const verbose = process.argv.includes('-v');

// ---- message shape ---------------------------------------------------------------------------
const shapes = new Map();
function checkValue(v, path) {
  assert.ok(v !== null && v !== undefined, `${path} is ${v}`);
  if (typeof v === 'number') assert.ok(Number.isFinite(v), `${path} is ${v}`);
  else if (Array.isArray(v)) {
    const types = new Set(v.map((e) => (Array.isArray(e) ? 'array' : typeof e)));
    assert.ok(types.size <= 1, `${path} mixes ${[...types]}`);
    assert.ok(!types.has('array'), `${path} is a nested array`);
    v.forEach((e, i) => checkValue(e, `${path}[${i}]`));
  } else if (typeof v === 'object') {
    const keys = Object.keys(v).sort().join();
    const at = path.replace(/\[\d+\]/g, '[]');
    if (!shapes.has(at)) shapes.set(at, keys);
    assert.equal(keys, shapes.get(at), `${at} always has the same fields`);
    for (const k in v) checkValue(v[k], `${path}.${k}`);
  }
}

class Client {
  constructor(id) {
    this.id = id;
    this.ents = new Map();
    this.moves = [];
    this.msgs = {};
    this.done = [];
    this.out = new Float64Array(MOTOR.SIZE);
    this.c = new Float64Array(CONTROL.SIZE);
    this.c[CONTROL.ACTIVE] = 1;
    this.c[CONTROL.AZ] = 10;
    this.queue = [];
    this.motor = new Motor((m) => this.queue.push(m));
    this.events = [];
    this.lag = 0;
    this.inbox = [];
  }
  recv(raw) {
    const msg = JSON.parse(JSON.stringify(raw));
    assert.equal(typeof msg.t, 'string');
    checkValue(raw, raw.t);
    this.inbox.push([this.now + this.lag, msg]);
  }
  process() {
    while (this.inbox.length && this.inbox[0][0] <= this.now) {
      const msg = this.inbox.shift()[1];
      this.msgs[msg.t] = msg;
      if (msg.t === 'match') this.motor.begin(generateWorld(msg.map, msg.seed), msg.you);
      else if (msg.t === 'move') {
        this.moves.push(msg);
        this.motor.onMove(msg);
      } else if (msg.t === 'snap') {
        assert.equal(msg.ents.length % SNAP_STRIDE, 0);
        for (let i = 0; i < msg.ents.length; i += SNAP_STRIDE) this.ents.set(msg.ents[i], msg.ents.slice(i, i + SNAP_STRIDE));
        for (const id of msg.gone) this.ents.delete(id);
        this.events.push(...msg.ev);
        this.motor.onSnapshot(msg);
      }
    }
  }
}

function setup(mode, humans, opts = {}) {
  const teamSize = opts.teamSize || 1;
  const n = opts.players || 50;
  const clients = new Map();
  const players = Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `P${i + 1}`, human: i < humans, charId: opts.chars ? opts.chars[i % opts.chars.length] : 'kestrel', loadout: [], mastery: false, team: Math.floor(i / teamSize) }));
  for (let i = 1; i <= humans; i++) clients.set(i, new Client(i));
  const results = [];
  const m = new Match({
    id: 't', mode, seed: opts.seed || 77, players,
    send: (pid, msg) => clients.get(pid).recv(msg),
    onPlayerDone: (pid, r) => results.push([pid, JSON.parse(JSON.stringify(r))]),
    onEnd: () => {},
  });
  for (const c of clients.values()) c.now = 0;
  m.start();
  const step = (drive) => {
    for (const c of clients.values()) {
      c.now = m.time;
      c.process();
      if (drive) drive(c, m);
      // the browser renders at 60 fps, the server ticks at 20
      for (let k = 0; k < 3; k++) {
        c.motor.step(DT / 3, c.c, c.out);
        c.c[CONTROL.JUMP_EDGE] = 0;
      }
      if (c.offline) c.queue.length = 0;
      for (const q of c.queue.splice(0)) m.handle(c.id, JSON.parse(JSON.stringify(q)));
    }
    m.tick();
  };
  return { m, clients, results, step, run: (secs, drive) => { for (let i = 0; i < secs / DT && !m.over; i++) step(drive); } };
}
const quiet = (m) => { // empties the arena of dangers so that one thing can be tested at a time
  m.monsters.length = 0;
  m.camps.length = 0;
  m.storm.r = 5000;
  m.storm.t = 1e9;
};
const stop = (m) => { for (const p of m.players) if (!p.human) p.brain = { think() { p.input.mx = p.input.mz = p.input.btn = 0; } }; };

// ---- honest movement is accepted, with 0 and 100 ms of delay --------------------------------
for (const lag of [0, 0.1]) {
  const { m, clients, run } = setup('solo', 1, { seed: 31 });
  stop(m);
  const c = clients.get(1);
  const p = m.byPid.get(1);
  c.lag = lag;
  run(9, (k) => { k.c[CONTROL.MX] = 0.4; }); // drop in, steering
  assert.ok(!p.dropping && p.life === LIFE.ALIVE, 'landed');
  quiet(m);
  const before = p.rejects;
  const x0 = p.x;
  const z0 = p.z;
  let far = 0;
  run(40, (k) => {
    const a = m.time * 0.35;
    k.c[CONTROL.MX] = Math.sin(a);
    k.c[CONTROL.MZ] = Math.cos(a);
    k.c[CONTROL.YAW] = a;
    k.c[CONTROL.AX] = p.x + Math.sin(a) * 20;
    k.c[CONTROL.AY] = p.y + 1;
    k.c[CONTROL.AZ] = p.z + Math.cos(a) * 20;
    const t = m.tickNo % 50;
    k.c[CONTROL.JUMP] = t < 8 ? 1 : 0;
    if (t === 0) k.c[CONTROL.JUMP_EDGE] = 1;
    k.c[CONTROL.BTN] = t === 25 ? BTN.UTILITY : t === 40 ? BTN.PRIMARY : 0; // dashes too
    far = Math.max(far, Math.hypot(p.x - x0, p.z - z0));
  });
  if (verbose) console.log(`honest run, lag ${lag}: ${p.travelled.toFixed(0)}m, corrections ${p.rejects - before}, moves ${c.moves.length}`);
  assert.ok(p.travelled > 180 && far > 15, 'really moved');
  assert.ok(p.rejects - before <= 1, `honest play is not corrected (${p.rejects - before} times, lag ${lag})`);
  assert.ok(c.moves.some((k) => k.kind === 'dash'), 'dashes are sent as moves');
  assert.ok(Math.hypot(p.x - c.out[MOTOR.X], p.z - c.out[MOTOR.Z]) < 3 + 14 * lag, 'client and server agree');
}

// ---- every movement ability of every character, used honestly at 100 ms delay -----------------
{
  const jobs = [];
  for (const id of [...CHAR_IDS, ...COMING_IDS]) for (const a of CHARACTERS[id].abilities[2]) jobs.push([id, a, '']);
  jobs.push(['warden', ABILITIES.warden_charge, '4:1'], ['warden', ABILITIES.warden_charge, '2:2'], ['cinder', ABILITIES.cinder_flamestep, '4:1'], ['cinder', ABILITIES.cinder_flamestep, '3:2'], ['cinder', ABILITIES.cinder_phoenix, '2:2']);
  for (const [char, ability, up] of jobs) {
    const { m, clients, run } = setup('solo', 1, { seed: 38, chars: [char] });
    stop(m);
    const c = clients.get(1);
    const p = m.byPid.get(1);
    c.lag = 0.1;
    run(9);
    quiet(m);
    p.loadout[2] = ability.id;
    p.abilities[2] = ability;
    rebuildSpecs(p);
    p.level = 12;
    if (up) assert.ok(takeUpgrade(m, p, 2, +up[0], +up[2]));
    const before = p.rejects;
    const casts = p.rec.casts || 0;
    run(25, (k) => {
      const a = m.time * 0.3;
      k.c[CONTROL.MX] = Math.sin(a);
      k.c[CONTROL.MZ] = Math.cos(a);
      k.c[CONTROL.AX] = p.x + Math.sin(a) * 20;
      k.c[CONTROL.AY] = p.y + 1;
      k.c[CONTROL.AZ] = p.z + Math.cos(a) * 20;
      k.c[CONTROL.BTN] = m.tickNo % 30 < 2 ? BTN.UTILITY | BTN.SPECIAL : 0;
    });
    if (verbose) console.log(`  ${ability.id} ${up}: ${(p.rec.casts || 0) - casts} casts, ${p.travelled.toFixed(0)}m, corrections ${p.rejects - before}`);
    assert.ok(p.rejects - before <= 1, `${ability.id} ${up} is corrected ${p.rejects - before} times`);
  }
}

// ---- hostile clients -------------------------------------------------------------------------
{
  const { m, clients, run, results } = setup('solo', 2, { seed: 32 });
  stop(m);
  run(9);
  quiet(m);
  const p = m.byPid.get(1);
  const base = () => ({ t: 'input', seq: p.ack + 1, x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, btn: 0, ax: p.x, ay: p.y, az: p.z + 5 });
  const c = clients.get(1);
  c.offline = true;
  run(0.5);
  const ack = () => c.moves.length && m.handle(1, { t: 'moveAck', id: p.moveSeq });

  // teleport: refused and put back
  const x = p.x;
  let rej = p.rejects;
  m.handle(1, { ...base(), x: p.x + 40 });
  m.tick();
  assert.equal(p.x, x);
  assert.equal(p.rejects, rej + 1);
  ack();
  // speed hack at three times the speed: covers no more than a legal runner would
  const z = p.z;
  const allowed = 7.5 * 1.6 * 1.12 * 5 + 8;
  for (let i = 0; i < 100; i++) {
    m.handle(1, { ...base(), z: p.z + 7.5 * 1.35 * 3 * DT });
    m.tick();
    ack();
  }
  assert.ok(Math.abs(p.z - z) < allowed, `speed hack moved ${Math.abs(p.z - z).toFixed(1)}m in 5s`);
  // flying
  const y0 = p.y;
  for (let i = 0; i < 100; i++) {
    m.handle(1, { ...base(), y: p.y + 0.4 });
    m.tick();
    ack();
  }
  assert.ok(p.y - y0 < 6, `fly hack reached ${(p.y - y0).toFixed(1)}m`);
  // junk of every kind changes nothing and throws nothing
  const at = [p.x, p.z, p.gold, p.level, p.items.size];
  const junk = [
    null, undefined, 5, 'x', [], {}, { t: 'input' }, { ...base(), x: NaN }, { ...base(), z: Infinity }, { ...base(), y: '1' }, { ...base(), ax: null }, { ...base(), btn: {} }, { ...base(), seq: -5 },
    { ...base(), yaw: 1e308, pitch: -1e308 }, { t: 'pick' }, { t: 'pick', offerId: 1, index: 0 }, { t: 'pick', offerId: {}, index: '0' }, { t: 'moveAck' }, { t: 'moveAck', id: 1e9 }, { t: 'moveAck', id: -1 },
    { t: 'spectate', dir: 9 }, { t: '__proto__' }, { t: 'constructor' }, { t: 'giveItem', id: 'void_crown' }, { t: 'match' },
  ];
  for (const j of junk) {
    m.handle(1, j);
    m.handle(99, j);
  }
  m.tick();
  assert.deepEqual([p.x, p.z, p.gold, p.level, p.items.size], at);
  for (const k of ['x', 'y', 'z', 'yaw', 'pitch']) assert.ok(Number.isFinite(p[k]), k);
  // aim at the end of the universe: still a finite direction
  m.handle(1, { ...base(), ax: 1e300, ay: 1e300, az: -1e300, btn: 15 });
  m.tick();
  m.tick();
  for (const q of m.projectiles) assert.ok(Number.isFinite(q.vx + q.vy + q.vz));

  // offers belong to one player, can be taken once, and only by a real index
  const b = m.byPid.get(2);
  m.giveXp(b, xpForLevel(1) + xpForLevel(2) + 1);
  assert.equal(b.level, 3);
  const first = b.offer;
  assert.ok(first && first.cards.length === 3 && b.offerQueue.length === 1, 'second offer is queued');
  for (const bad of [-1, 3, 0.5, '0', NaN]) m.handle(2, { t: 'pick', offerId: first.id, index: bad });
  m.handle(1, { t: 'pick', offerId: first.id, index: 0 });
  assert.equal(b.offer, first, 'nobody else can take it');
  m.handle(2, { t: 'pick', offerId: first.id, index: 0 });
  assert.ok(b.offer && b.offer !== first, 'next offer follows');
  const second = b.offer;
  m.handle(2, { t: 'pick', offerId: first.id, index: 1 });
  assert.equal(b.offer, second, 'an old offer is dead');

  // cooldowns: holding every button cannot fire faster than allowed
  const c2 = clients.get(2);
  const casts = b.rec.casts || 0;
  run(10, (k) => { if (k === c2) k.c[CONTROL.BTN] = BTN.PRIMARY; });
  const prim = b.rec.casts - casts;
  assert.ok(prim >= 14 && prim <= 18, `10 s of a 0.6 s primary: ${prim} casts`);

  // leaving eliminates, reports once, and stops the messages
  m.handle(2, { t: 'leave' });
  m.leave(2);
  assert.equal(results.filter((r) => r[0] === 2).length, 1);
  assert.equal(b.life, LIFE.DEAD);
}

// ---- walls stop shots, allies are safe -------------------------------------------------------
{
  const { m, run } = setup('squad', 0, { seed: 33, teamSize: 4, players: 8, chars: ['warden'] });
  stop(m);
  run(9);
  quiet(m);
  const [a, mate] = m.players;
  const foe = m.players[4];
  const spot = m.world.spawns[0];
  const put = (p, x, z) => { p.x = x; p.z = z; p.y = m.world.groundAt(x, z, 1e3); p.dropping = false; };
  put(a, spot.x, spot.z);
  put(mate, spot.x + 1.5, spot.z);
  put(foe, spot.x + 2, spot.z + 0.8);
  a.brain = { think() { Object.assign(a.input, { btn: BTN.PRIMARY, ax: foe.x, ay: foe.y + 1, az: foe.z, mx: 0, mz: 0 }); } };
  const hp = mate.hp;
  run(2);
  assert.ok(foe.hp < foe.maxHp, 'enemies are hurt');
  assert.equal(mate.hp, hp, 'allies are not');
  // a wall between two fighters: the hammer does not reach through it
  const side = (q, k) => ({ x: q.x + k * (q.r + 0.65), z: q.z });
  const h = (q, k) => m.world.heightAt(side(q, k).x, q.z);
  const free = (q, k) => !m.world.collideCircle(side(q, k), 0.5, h(q, k), 1.8);
  const wall = m.world.colliders.find((q) => q.circle && !q.thin && q.r > 0.6 && q.r < 1.1 && q.top - h(q, 1) > 3 && h(q, 1) > 2 && Math.abs(h(q, 1) - h(q, -1)) < 0.8 && free(q, 1) && free(q, -1));
  assert.ok(wall, 'the map has a solid obstacle with room on both sides');
  put(foe, wall.x + wall.r + 0.65, wall.z);
  put(a, wall.x - wall.r - 0.65, wall.z);
  assert.ok(foe.x - a.x < 3.6, 'within hammer range');
  assert.ok(!m.world.los(a.x, a.y + 1.3, a.z, foe.x, foe.y + 1.3, foe.z), 'the obstacle blocks sight');
  foe.hp = foe.maxHp;
  const full = foe.hp;
  run(2);
  assert.equal(foe.hp, full, 'no damage through walls');
  put(foe, spot.x + 2, spot.z + 0.8);
  // downed, then revived by the team mate
  m.fatal(mate, foe, 0, 0, false);
  assert.equal(mate.life, LIFE.DOWNED);
  a.brain = { think() { Object.assign(a.input, { btn: BTN.INTERACT, mx: 0, mz: 0 }); } };
  put(foe, spot.x + 60, spot.z);
  put(a, mate.x + 1, mate.z);
  run(6);
  assert.equal(mate.life, LIFE.ALIVE, 'revived');
  // bleeding out without help
  m.fatal(mate, foe, 0, 0, false);
  a.brain = { think() { a.input.btn = 0; } };
  run(40);
  assert.equal(mate.life, LIFE.DEAD, 'bled out');
}

// ---- chests: cost, loot, one use -------------------------------------------------------------
{
  const { m, run, clients } = setup('solo', 1, { seed: 35 });
  stop(m);
  run(9);
  quiet(m);
  const p = m.byPid.get(1);
  const c = clients.get(1);
  const hold = (k) => { k.c[CONTROL.BTN] = BTN.INTERACT; };
  const tap = (k) => { k.c[CONTROL.BTN] = m.tickNo % 10 < 3 ? BTN.INTERACT : 0; };
  let tried = 0;
  for (const type of [0, 1, 2].filter((t) => m.world.chests.some((q) => q.type === t))) {
    const chest = m.world.chests.find((q) => q.type === type && !m.opened[q.id]);
    const cost = CHEST_TYPES[type].cost;
    m.teleport(p, chest.x + 1.2, chest.y, chest.z);
    p.gold = cost - 1;
    const items = () => [...p.items.values()].reduce((x, y) => x + y, 0);
    const n = items();
    if (cost > 0) {
      run(1, hold);
      assert.equal(items(), n, 'too poor');
      assert.equal(m.opened[chest.id], 0);
    }
    p.gold = cost + 3;
    p.stats.gold = 1;
    run(CHEST_TYPES[type].open + 0.5, hold);
    if (items() === n) run(1, tap); // better loot lies on the ground and wants a press of its own
    assert.equal(items(), n + 1, `chest type ${type} gives an item`);
    assert.ok(p.gold >= 3 && p.gold < 3 + Math.max(1, cost), `pays ${cost}, left with ${p.gold}`);
    assert.equal(m.opened[chest.id], 1);
    p.gold = 999;
    run(2.5, hold);
    run(1, tap);
    assert.equal(items(), n + 1, 'opens only once');
    tried++;
  }
  assert.ok(tried >= 2, `${tried} chest types tested`);
  run(1.2);
  assert.ok(c.msgs.chests.open.length >= 1, 'clients learn which chests are open');
  assert.ok(c.events.some((e) => e.k === 'chest'));
}

// ---- resync, late joiners, spectating --------------------------------------------------------
{
  const { m, run, clients, results } = setup('solo', 2, { seed: 35 });
  run(20, (k) => { k.c[CONTROL.MX] = 0.5; });
  const c = clients.get(1);
  const known = c.ents.size;
  c.ents.clear();
  assert.equal(m.resync(1), true);
  run(0.3);
  assert.ok(c.ents.size > known * 0.6, 'resync sends everything again');
  assert.equal(m.resync(12345), false);
  const bot = m.players.filter((p) => !p.human && p.life === LIFE.ALIVE).length;
  const late = new Client(0);
  late.now = m.time;
  clients.set('late', late); // placeholder until the id is known
  let pid = -1;
  // the server must be able to route messages before it knows the id, so it looks the client up lazily
  const send = m.sendFn;
  m.sendFn = (id, msg) => (clients.has(id) ? send(id, msg) : late.recv(msg));
  pid = m.replaceBot({ name: 'Late', human: true, charId: 'cinder', loadout: [], mastery: false });
  if (bot) {
    assert.ok(pid > 0);
    late.id = pid;
    clients.delete('late');
    clients.set(pid, late);
    m.resync(pid);
    late.motor.begin(generateWorld('island', m.seed), pid);
    run(3);
    const q = m.byPid.get(pid);
    assert.ok(q.human && q.charId === 'cinder');
    assert.ok(late.ents.has(pid), 'the newcomer sees themselves');
  }
  const p = m.byPid.get(1);
  if (p.life !== LIFE.DEAD) m.die(p, null);
  run(4);
  assert.equal(results.filter((r) => r[0] === 1).length, 1);
  const result = results.find((r) => r[0] === 1)[1];
  for (const k of MATCH_STATS) assert.ok(Number.isFinite(result.stats[k]), `result has ${k}`);
  assert.ok(result.stats.distance > 0 && result.place > 1 && !result.won && result.total === 50);
  const life = mergeLifetime(newLifetime(), { ...result, stats: { ...result.stats, dashHits: 40 } });
  assert.ok(completedAchievements({ ...result, stats: { ...result.stats, dashHits: 40 } }, life).includes('kestrel_ach3'));
  const v = c.msgs.snap.me.view;
  if (!m.over) {
    assert.notEqual(v, 1, 'the dead watch someone else');
    m.handle(1, { t: 'spectate', dir: 1 });
    run(0.2);
    if (m.aliveCount > 1) assert.notEqual(c.msgs.snap.me.view, v);
  }
}

// ---- duel with two humans: both pick every round ----------------------------------------------
{
  const { m, clients, run, results } = setup('duel', 2, { players: 2, chars: ['warden', 'cinder'], seed: 36 });
  const a = m.byPid.get(1);
  const b = m.byPid.get(2);
  let guard = 0;
  while (!m.over && guard++ < 12) {
    const round = m.round;
    assert.equal(m.phase, 'pick');
    run(0.2);
    for (const id of [1, 2]) {
      const o = clients.get(id).msgs.offer;
      assert.equal(o.kind, 'powerup');
      m.handle(id, { t: 'pick', offerId: o.offerId, index: 1 });
    }
    run(0.2);
    // player 1 chooses an item, player 2 sleeps: the timer decides for them
    const o = clients.get(1).msgs.offer;
    assert.equal(o.kind, 'item');
    m.handle(1, { t: 'pick', offerId: o.offerId, index: 2 });
    assert.ok(a.items.has(o.cards[2].id));
    const x = a.x;
    run(5, (k) => { k.c[CONTROL.MX] = 1; });
    assert.ok(m.phase === 'pick' && Math.abs(a.x - x) < 0.5, 'held in place while picking');
    run(21, (k) => { k.c[CONTROL.MX] = 1; });
    assert.equal([...b.items.values()].reduce((p, q) => p + q, 0), round, 'auto-pick for the sleeper');
    run(4);
    assert.equal(m.phase, 'fight');
    b.items.delete('undying_ember');
    m.fatal(b, a, 0, 0, false);
    if (b.life !== LIFE.DEAD) m.die(b, a);
    assert.equal(m.score[0], round);
    run(4);
    if (m.round === round) run(8);
  }
  assert.ok(m.over);
  assert.deepEqual(results.map((r) => [r[0], r[1].won, r[1].place]).sort(), [[1, true, 1], [2, false, 2]]);
}

// ---- 50 humans at once: cost of a tick including every snapshot --------------------------------
{
  const chars = ['warden', 'cinder', 'kestrel', 'rivet', 'nyx', 'maren'];
  const { m, clients, step } = setup('solo', 50, { seed: 37, chars });
  let sum = 0;
  let bytes = 0;
  const N = 800;
  const drive = (c) => {
    const p = m.byPid.get(c.id);
    // run towards the middle and fight whatever is near, so the map gets crowded
    const foe = m.tickNo % 10 === c.id % 10 ? m.nearestHostile(p, p.x, p.y + 1.5, p.z, 30, [], true) : p.foe;
    p.foe = foe;
    const tx = foe ? foe.x : 0;
    const tz = foe ? foe.z : 0;
    const l = Math.hypot(tx - p.x, tz - p.z) || 1;
    c.c[CONTROL.MX] = l > 6 ? (tx - p.x) / l : 0;
    c.c[CONTROL.MZ] = l > 6 ? (tz - p.z) / l : 0;
    c.c[CONTROL.AX] = tx;
    c.c[CONTROL.AY] = foe ? foe.y + 1 : p.y + 1;
    c.c[CONTROL.AZ] = tz;
    c.c[CONTROL.BTN] = foe ? 15 : 0;
  };
  for (let i = 0; i < N; i++) {
    step(drive);
    // the shape checks run inside send(), so they are included here: the real cost is lower
    sum += m.tickMs;
    if (i % 20 === 0) for (const c of clients.values()) bytes += JSON.stringify(c.msgs.snap || {}).length;
  }
  if (verbose) console.log(`50 humans: tick ${(sum / N).toFixed(2)}ms including message checks, snapshot ${(bytes / (N / 20) / 50 / 1024).toFixed(2)} KB, alive ${m.aliveCount}, corrections ${m.players.reduce((a, p) => a + p.rejects, 0)}`);
  assert.ok(m.players.some((p) => [...clients.get(p.id).ents.values()].some((e) => e[SNAP.KIND] === KIND.MONSTER)));
  for (const c of clients.values()) for (const e of c.ents.values()) assert.ok(e.every(Number.isFinite));
}
console.log('sim-human: movement checks, hostile input, chests, offers, revive, resync, spectating and duel picks ok');
