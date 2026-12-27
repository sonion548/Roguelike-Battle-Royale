// Checks the browser half of the Unity client without Unity:  node unity/checks/bridge-check.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { generateWorld, BIOME } from '../../shared/worldgen.js';
import { makeMoveState, stepMove, startDash } from '../../shared/movement.js';
import * as K from '../../shared/constants.js';
import * as P from '../../shared/protocol.js';
import * as L from '../../public/shell/layouts.js';
import * as D from '../../shared/data/index.js';
import { SOUNDS } from '../../public/shell/sandbox.js';
import { Bridge } from '../../public/shell/bridge.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
let passed = 0;
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (err) {
    failed++;
    console.log(`FAIL ${name}: ${err.message}`);
  }
}

// ---- a stand-in for the browser and the server ----
class FakeSocket {
  static last = null;
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.sent = [];
    FakeSocket.last = this;
  }
  open() {
    this.readyState = 1;
    this.onopen();
  }
  send(text) {
    this.sent.push(JSON.parse(text));
  }
  server(msg) {
    this.onmessage({ data: JSON.stringify(msg) });
  }
  close() {
    this.readyState = 3;
  }
  drop() {
    this.readyState = 3;
    this.onclose({ code: 1006 });
  }
  of(t) {
    return this.sent.filter((m) => m.t === t);
  }
}

const store = new Map();
const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
const fetchImpl = async (path, o) => ({ status: 200, text: async () => JSON.stringify({ path, auth: o.headers.Authorization || '' }) });
const makeBridge = () => new Bridge({ wsUrl: 'ws://test/ws', storage, fetchImpl, WebSocketImpl: FakeSocket });

const me = (over = {}) => ({
  hp: 100, maxHp: 120, barrier: 5, gold: 30, level: 2, xp: 10, xpNext: 66, alive: true, kills: 1,
  cd: [0, 1.5, 0, 9], cdMax: [0.5, 5, 6, 12], charges: [1, 0, 2, 1], speed: 7, jumpMul: 1, extraJumps: 1,
  canMove: true, items: ['ember_vial'], itemCount: [2], upgrades: ['a:1:0'], ...over,
});
const row = (id, x, y, z) => [id, 0, 0, x, y, z, 0.5, 0, 100, 120, 0, 1, 0, 0, 0, 1];
const snap = (tick, over = {}) => ({ t: 'snap', tick, ack: 0, ents: row(7, 0, 0, 0), gone: [], me: me(), ev: [], ...over });
const buffers = () => ({
  header: new Int32Array(L.HEADER.SIZE), ents: new Float32Array(400 * P.SNAP_STRIDE), gone: new Int32Array(256),
  events: new Float32Array(256 * L.EVENT.STRIDE), me: new Float32Array(L.ME.SIZE),
});
const take = (b, o) => b.snaps.next(o.header, o.ents, o.gone, o.events, o.me);
const drain = (b) => {
  const out = [];
  while (b.messages.length) out.push(JSON.parse(b.nextMessage()));
  return out;
};

const seed = 424242;
for (const map of ['island', 'arena']) {
  await check(`${map}: world through the bridge equals the server's`, () => {
    const direct = generateWorld(map, seed);
    const b = makeBridge();
    b.loadWorld(map, seed);
    const meta = JSON.parse(b.view.metaJson());
    assert.equal(meta.checksum, direct.checksum());
    assert.equal(meta.pois.length, direct.pois.length);

    const info = new Float32Array(L.WORLD_INFO.SIZE);
    b.view.info(info);
    assert.equal(info[L.WORLD_INFO.N], direct.n);
    const heights = new Float32Array(direct.n ** 2);
    b.view.copyHeights(heights);
    assert.deepEqual(heights, direct.heights);
    const biomes = new Uint8Array(direct.n ** 2);
    b.view.copyBiomes(biomes);
    assert.equal(biomes[1000], direct.biomeAt(-direct.half + (1000 % direct.n) * direct.cell, -direct.half + Math.floor(1000 / direct.n) * direct.cell));

    const props = new Float32Array(info[L.WORLD_INFO.PROPS] * L.PROP.STRIDE);
    b.view.copyProps(props);
    const last = direct.props.length - 1;
    const o = last * L.PROP.STRIDE;
    assert.equal(meta.props[props[o + L.PROP.TYPE]].type, direct.props[last].type);
    assert.ok(Math.abs(props[o + L.PROP.X] - direct.props[last].x) < 1e-3);
    const chests = new Float32Array(info[L.WORLD_INFO.CHESTS] * L.CHEST.STRIDE);
    b.view.copyChests(chests);
    if (direct.chests.length) assert.equal(chests[L.CHEST.STRIDE], direct.chests[1].id);
    const camps = new Float32Array(info[L.WORLD_INFO.CAMPS] * L.CAMP.STRIDE);
    b.view.copyCamps(camps);
    assert.equal(b.raycast(0, 200, 0, 0, -1, 0, 400, false), direct.raycast(0, 200, 0, 0, -1, 0, 400, false));
  });
}

await check('prediction equals the server controller step for step', () => {
  const b = makeBridge();
  b.receive({ t: 'match', you: 7 });
  b.loadWorld('island', seed);
  const w = generateWorld('island', seed);
  const sp = w.spawns[0];
  const y = w.heightAt(sp.x, sp.z) + 2;
  b.receive(snap(1, { ents: row(7, sp.x, y, sp.z) }));
  const ref = makeMoveState(sp.x, y, sp.z);
  const inp = { mx: 0.6, mz: 0.8, speed: 7, canMove: true, jump: false, jumpEdge: false, extraJumps: 1, jumpMul: 1 };
  const c = new Float32Array(L.CONTROL.SIZE);
  const out = new Float32Array(L.MOTOR.SIZE);
  c[L.CONTROL.ACTIVE] = 1;
  // Float32 inputs, as they arrive from C#
  c[L.CONTROL.MX] = 0.6;
  c[L.CONTROL.MZ] = 0.8;
  inp.mx = c[L.CONTROL.MX];
  inp.mz = c[L.CONTROL.MZ];
  for (let i = 0; i < 600; i++) {
    const jump = i % 90 === 0;
    c[L.CONTROL.JUMP] = c[L.CONTROL.JUMP_EDGE] = jump ? 1 : 0;
    inp.jump = inp.jumpEdge = jump;
    b.motor.step(1 / 60, c, out);
    stepMove(ref, inp, 1 / 60, w);
  }
  assert.equal(b.motor.state.x, ref.x);
  assert.equal(b.motor.state.y, ref.y);
  assert.equal(b.motor.state.z, ref.z);
  assert.ok(Math.hypot(ref.x - sp.x, ref.z - sp.z) > 5, 'the player actually moved');
});

await check('input goes out at 20 Hz and keeps short taps', () => {
  const b = makeBridge();
  b.connect();
  FakeSocket.last.open();
  b.receive({ t: 'match', you: 7 });
  b.loadWorld('arena', 5);
  b.receive(snap(1, { ents: row(7, -40, 5, 0) }));
  const c = new Float32Array(L.CONTROL.SIZE);
  const out = new Float32Array(L.MOTOR.SIZE);
  c[L.CONTROL.ACTIVE] = 1;
  for (let i = 0; i < 144; i++) {
    c[L.CONTROL.BTN] = i === 10 ? K.BTN.UTILITY : 0;
    b.motor.step(1 / 144, c, out);
  }
  const inputs = FakeSocket.last.of('input');
  assert.ok(inputs.length >= 19 && inputs.length <= 21, `sent ${inputs.length} in one second`);
  assert.equal(inputs.filter((m) => m.btn & K.BTN.UTILITY).length, 1);
  assert.deepEqual(inputs.map((m) => m.seq), inputs.map((_, i) => i + 1));
  b.disconnect();
});

await check('forced moves are applied and acknowledged once', () => {
  const b = makeBridge();
  b.connect();
  FakeSocket.last.open();
  b.receive({ t: 'match', you: 7 });
  b.loadWorld('arena', 5);
  b.receive({ t: 'move', id: 1, kind: 'dash', x: 20, y: 0, z: 0, dur: 0.2, fly: false }); // before placement
  assert.equal(FakeSocket.last.of('moveAck').length, 0);
  b.receive(snap(1, { ents: row(7, -10, 3, 0) }));
  assert.deepEqual(FakeSocket.last.of('moveAck'), [{ t: 'moveAck', id: 1 }]);
  const c = new Float32Array(L.CONTROL.SIZE);
  const out = new Float32Array(L.MOTOR.SIZE);
  b.motor.step(0.1, c, out);
  assert.ok(out[L.MOTOR.X] > -9 && out[L.MOTOR.DASH] > 0);
  b.receive({ t: 'move', id: 2, kind: 'teleport', x: 5, y: 9, z: 6, dur: 0, fly: false });
  b.motor.step(0.0001, c, out);
  assert.ok(Math.abs(out[L.MOTOR.X] - 5) < 0.01 && out[L.MOTOR.WARP] === 1);
  b.receive({ t: 'move', id: 3, kind: 'root', x: 0, y: 0, z: 0, dur: 0.5, fly: false });
  c[L.CONTROL.ACTIVE] = 1;
  c[L.CONTROL.MX] = 1;
  for (let i = 0; i < 20; i++) b.motor.step(0.02, c, out);
  assert.ok(Math.abs(out[L.MOTOR.X] - 5) < 0.2, 'rooted');
  for (let i = 0; i < 40; i++) b.motor.step(0.02, c, out);
  assert.ok(out[L.MOTOR.X] > 6, 'free again');
  assert.deepEqual(FakeSocket.last.of('moveAck').map((m) => m.id), [1, 2, 3]);
  b.disconnect();
});

await check('snapshots flatten, strings are interned, builds are sent on change only', () => {
  const b = makeBridge();
  b.receive({ t: 'match', you: 7 });
  const ev = [P.makeEvent('fx', 7, 0, 1, 2, 3, 4, 5, 6, 2.5, 'explode'), P.makeEvent('hit', 7, 8, 1, 1, 1, 0, 0, 0, 33, 'crit')];
  b.receive(snap(1, { ents: [...row(7, 1, 2, 3), ...row(9, 4, 5, 6)], gone: [3, 4], ev }));
  b.receive(snap(2, { ev: [P.makeEvent('fx', 7, 0, 0, 0, 0, 0, 0, 0, 1, 'explode')] }));
  b.receive(snap(3, { me: me({ items: ['ember_vial', 'iron_scale'], itemCount: [2, 1] }) }));
  assert.equal(drain(b).filter((m) => m.t === '_build').length, 2);
  const o = buffers();
  assert.ok(take(b, o));
  assert.deepEqual([...o.header.slice(0, 6)], [1, 0, 2, 2, 2, 1]);
  assert.equal(o.ents[P.SNAP_STRIDE + P.SNAP.X], 4);
  assert.deepEqual([...o.gone.slice(0, 2)], [3, 4]);
  assert.equal(L.EVENT_KINDS[o.events[L.EVENT.KIND]], 'fx');
  assert.equal(o.events[L.EVENT.V], 2.5);
  const id = o.events[L.EVENT.S];
  assert.equal(b.strings.get(id), 'explode');
  assert.equal(o.me[L.ME.CD + 1], 1.5);
  assert.equal(o.me[L.ME.CHARGES + 2], 2);
  assert.ok(take(b, o));
  assert.equal(o.events[L.EVENT.S], id);
  assert.ok(take(b, o));
  assert.ok(!take(b, o));
});

await check('a hidden tab keeps the newest snapshots and never loses a removal', () => {
  const b = makeBridge();
  for (let t = 1; t <= 200; t++) {
    const ents = t === 3 ? [...row(7, 0, 0, 0), ...row(66, 1, 1, 1)] : row(7, 0, 0, 0);
    b.receive(snap(t, { ents, gone: t === 5 ? [55] : [] }));
  }
  const o = buffers();
  const gone = new Set();
  const seen = new Set();
  let n = 0;
  let last = 0;
  while (take(b, o)) {
    n++;
    for (let i = 0; i < o.header[L.HEADER.ENTS]; i++) seen.add(o.ents[i * P.SNAP_STRIDE]);
    last = o.header[L.HEADER.TICK];
    for (let i = 0; i < o.header[L.HEADER.GONE]; i++) gone.add(o.gone[i]);
  }
  assert.ok(n <= 30 && last === 200 && gone.has(55) && seen.has(66));
});

await check('the connection says hello, retries and stops when told to', async () => {
  const b = makeBridge();
  b.setToken('secret');
  b.connect();
  const first = FakeSocket.last;
  first.open();
  assert.deepEqual(first.sent[0], { t: 'hello', v: P.PROTOCOL_VERSION, token: 'secret' });
  first.server({ t: 'welcome', v: 1, userId: 'u', name: 'n' });
  first.drop();
  assert.equal(drain(b).filter((m) => m.t === '_net').at(-1).state, 'lost');
  await new Promise((r) => setTimeout(r, 650));
  const second = FakeSocket.last;
  assert.notEqual(second, first, 'dialled again');
  second.open();
  second.readyState = 3;
  second.onclose({ code: 4001 });
  assert.equal(drain(b).filter((m) => m.t === '_net').at(-1).state, 'replaced');
  await new Promise((r) => setTimeout(r, 650));
  assert.equal(FakeSocket.last, second, 'no fight between two tabs');
  for (const code of P.CLOSE_FINAL) {
    b.connect(); // what the "Play here" button does
    const s = FakeSocket.last;
    s.open();
    s.readyState = 3;
    s.onclose({ code });
    await new Promise((r) => setTimeout(r, 600));
    assert.equal(FakeSocket.last, s, `no redial after ${code}`);
  }
  b.disconnect();
  await b.request(4, 'GET', '/x', '');
  const http = drain(b).find((m) => m.t === '_http');
  assert.equal(http.id, 4);
  assert.equal(JSON.parse(http.body).auth, 'Bearer secret');
  b.setToken('');
  assert.equal(b.token(), '');
});

await check('a reconnect into the same match keeps the world and the input numbering', () => {
  const b = makeBridge();
  b.connect();
  FakeSocket.last.open();
  const match = { t: 'match', matchId: 'm1', you: 7 };
  b.receive(match);
  b.loadWorld('arena', 5);
  const c = new Float32Array(L.CONTROL.SIZE);
  const out = new Float32Array(L.MOTOR.SIZE);
  b.receive(snap(1, { ents: row(7, -40, 5, 0) }));
  for (let i = 0; i < 10; i++) b.motor.step(0.05, c, out);
  const before = FakeSocket.last.of('input').length;
  b.receive({ ...match }); // a late player joined: nothing about the world changes
  assert.equal(drain(b).at(-1).fresh, false);
  b.motor.step(0.05, c, out);
  assert.ok(out[L.MOTOR.READY] === 1 && Math.abs(out[L.MOTOR.X] + 40) < 0.5, 'the player stays where they are');
  b.receive({ t: 'welcome' });
  b.receive({ ...match });
  assert.equal(drain(b).at(-1).fresh, true);
  b.receive(snap(2, { ents: row(7, 30, 5, 0) }));
  for (let i = 0; i < 3; i++) b.motor.step(0.05, c, out);
  assert.ok(Math.abs(out[L.MOTOR.X] - 30) < 0.5);
  assert.ok(FakeSocket.last.of('input').at(-1).seq > before);
  b.disconnect();
});

await check('protocol.js event kinds are all in layouts.js', () => {
  const src = readFileSync(join(root, 'shared/protocol.js'), 'utf8');
  const doc = src.slice(src.indexOf('// k:'), src.indexOf('export function makeEvent'));
  for (const [, k] of doc.matchAll(/(?:^\/\/ {3}|k: |, |,\n\/\/ +)'(\w+)'/gm)) {
    if (['crit', 'dot'].includes(k)) continue;
    assert.ok(L.EVENT_KINDS.includes(k), `event kind '${k}' is missing`);
  }
});

const dataIndex = join(root, 'shared/data/index.js');
const dataReady = existsSync(dataIndex) && ['warden', 'kestrel', 'cinder', 'rivet', 'nyx', 'maren']
  .every((c) => existsSync(join(root, `shared/data/characters/${c}.js`)));
if (dataReady) {
  const unfinished = new Set();
  await check('the catalogue made from shared/data is complete and JsonUtility-friendly', async () => {
    const data = await import(pathToFileURL(dataIndex));
    const b = makeBridge();
    b.setData(data);
    const cat = JSON.parse(b.catalog);
    assert.deepEqual(cat.charIds, [...data.CHAR_IDS, ...data.COMING_IDS]);
    assert.equal(cat.characters.length, data.CHAR_IDS.length);
    assert.equal(cat.achievements.length, data.ACHIEVEMENTS.filter((a) => !data.COMING_IDS.includes(a.char)).length); // a character that is not out yet keeps its own hidden
    assert.equal(cat.beasts.length, cat.beastIds.length);
    const ach = new Set(cat.achievements.map((a) => a.id));
    for (const c of cat.characters) {
      for (let s = 0; s < 4; s++) {
        const slot = c.abilities.filter((a) => a.slot === s);
        assert.ok(slot.length >= 1 && slot[0].isDefault, `${c.id} slot ${s}`);
        // Kits that shared/data has only begun are playable, so they are named here instead of failing the bridge.
        if (slot.length < 2) unfinished.add(`${c.id} (one ability per slot)`);
        for (const a of slot) {
          assert.ok(a.name && a.desc && Array.isArray(a.upgrades), `${a.id} has names and an upgrade list`);
          if (a.upgrades.length < 12) unfinished.add(`${c.id} (${a.upgrades.length} upgrades)`);
          if (a.unlock) assert.ok(ach.has(a.unlock), `${a.id} -> ${a.unlock}`);
        }
      }
    }
    const walk = (v, path) => {
      assert.ok(v !== null && v !== undefined, `null at ${path}`);
      if (Array.isArray(v)) {
        const kinds = new Set(v.map((x) => typeof x));
        assert.ok(kinds.size <= 1, `mixed array at ${path}`);
        v.forEach((x, i) => walk(x, `${path}[${i}]`));
      } else if (typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], `${path}.${k}`);
    };
    walk(cat, 'catalog');
  });
  if (unfinished.size) console.log(`note  content still missing in shared/data: ${[...unfinished].join(', ')}`);
} else console.log('skip catalogue: shared/data is not finished yet');

const layoutsCs = join(here, '../Assets/Scripts/Bridge/Layouts.cs');
if (existsSync(layoutsCs)) {
  await check('C# layouts match the JavaScript ones', () => {
    const cs = readFileSync(layoutsCs, 'utf8');
    const block = (name) => {
      const at = cs.indexOf(`static class ${name}`);
      assert.ok(at >= 0, `Layouts.cs has no class ${name}`);
      const body = cs.slice(at, cs.indexOf('}', at));
      return Object.fromEntries([...body.matchAll(/(\w+) = (\d+)/g)].map((m) => [m[1].toLowerCase(), Number(m[2])]));
    };
    const same = (name, js) => {
      const c = block(name);
      for (const [k, v] of Object.entries(js)) {
        const key = k.replace(/_/g, '').toLowerCase();
        assert.equal(c[key], v, `${name}.${k}`);
      }
    };
    same('SnapHeader', L.HEADER);
    same('MeField', L.ME);
    same('EventField', L.EVENT);
    same('WorldInfo', L.WORLD_INFO);
    same('PropRow', L.PROP);
    same('ChestRow', L.CHEST);
    same('CampRow', L.CAMP);
    same('ControlField', L.CONTROL);
    same('MotorField', L.MOTOR);
    same('SnapField', { ...P.SNAP, STRIDE: P.SNAP_STRIDE });
    same('Flag', P.FLAG);
    same('Btn', K.BTN);
    same('Kind', K.KIND);
    same('Biome', BIOME);
    const list = (name) => {
      const at = cs.indexOf(`${name} =`);
      return [...cs.slice(at, cs.indexOf('};', at)).matchAll(/"(\w+)"/g)].map((m) => m[1]);
    };
    assert.deepEqual(list('AnimNames'), P.ANIM);
    const kinds = cs.slice(cs.indexOf('enum EventKind'));
    assert.deepEqual([...kinds.slice(kinds.indexOf('{'), kinds.indexOf('}')).matchAll(/(\w+)/g)].map((m) => m[1].toLowerCase()), L.EVENT_KINDS);
  });

  await check('the jslib defines every function Native.cs imports, and forwards correctly', () => {
    const native = readFileSync(join(here, '../Assets/Scripts/Bridge/Native.cs'), 'utf8');
    const wanted = [...native.matchAll(/extern \w+ (GB_\w+)\(([^)]*)\)/g)];
    assert.ok(wanted.length > 20);
    // Load the jslib the way emscripten would, with a small fake heap.
    const heap = new ArrayBuffer(1 << 20);
    const u8 = new Uint8Array(heap);
    let top = 1024;
    const lib = {};
    const ctx = {
      console, HEAPF32: new Float32Array(heap), HEAP32: new Int32Array(heap), HEAPU8: u8,
      window: {}, autoAddDeps() {}, LibraryManager: { library: lib }, mergeInto: Object.assign,
      _malloc: (n) => (top += (n + 7) & ~7) - ((n + 7) & ~7),
      lengthBytesUTF8: (s) => Buffer.byteLength(s),
      stringToUTF8: (s, p) => { u8.set(Buffer.from(s), p); u8[p + Buffer.byteLength(s)] = 0; },
      UTF8ToString: (p) => Buffer.from(u8.slice(p, u8.indexOf(0, p))).toString(),
    };
    vm.createContext(ctx);
    vm.runInContext(readFileSync(join(here, '../Assets/Plugins/WebGL/bridge.jslib'), 'utf8'), ctx);
    ctx.BridgeUtil = lib.$BridgeUtil;
    for (const [, name, args] of wanted) {
      assert.equal(typeof lib[name], 'function', `${name} is missing in bridge.jslib`);
      assert.equal(lib[name].length, args.trim() ? args.split(',').length : 0, `${name} argument count`);
    }
    const b = makeBridge();
    ctx.window.GameBridge = b;
    b.receive({ t: 'match', you: 7 });
    ctx.stringToUTF8('arena', 64);
    lib.GB_LoadWorld(64, 5);
    b.receive(snap(9, { ents: row(7, -40, 5, 0) }));
    assert.equal(ctx.UTF8ToString(lib.GB_NextMessage()).slice(0, 12), '{"t":"match"');
    const at = 200000;
    assert.equal(lib.GB_NextSnapshot(at, L.HEADER.SIZE, at + 64, 1600, at + 8000, 16, at + 9000, 120, at + 10000, L.ME.SIZE), 1);
    assert.equal(ctx.HEAP32[at >> 2], 9);
    assert.equal(ctx.HEAPF32[(at + 64 >> 2) + P.SNAP.X], -40);
    lib.GB_MotorStep(0.016, at + 11000, L.CONTROL.SIZE, at + 12000, L.MOTOR.SIZE);
    assert.ok(Math.abs(ctx.HEAPF32[(at + 12000 >> 2) + L.MOTOR.X] + 40) < 0.01);
  });

  await check('the sandbox knows every sound and effect id', () => {
    const ids = (file, pattern) => [...readFileSync(join(here, '../Assets/Scripts', file), 'utf8').matchAll(pattern)].map((m) => m[1]);
    const sfx = readFileSync(join(here, '../Assets/Scripts/Audio/SoundBank.cs'), 'utf8').match(/enum Sfx\s*{([^}]*)}/)[1];
    const names = sfx.split(',').map((s) => s.trim()).filter((s) => s && s !== 'None' && s !== 'Count' && !s.endsWith('Loop'));
    assert.deepEqual(SOUNDS, names);
    const table = new Set(ids('Fx/FxTable.cs', /^\s*{ "(\w+)", new FxDef/gm));
    for (const id of D.FX_IDS) assert.ok(table.has(id), `FxTable.cs has no effect "${id}"`);
  });
  // Every id the server can send must lead to a model file, otherwise players see a white box.
  await check('every deployable, projectile, character and monster has a model', () => {
    const renamed = new Map([...readFileSync(join(here, '../Assets/Scripts/Models/ModelNames.cs'), 'utf8').matchAll(/{ "([\w/]+)", "([\w/]+)" }/g)].map((m) => [m[1], m[2]]));
    const views = readFileSync(join(here, '../Assets/Scripts/Entities/ProjectileView.cs'), 'utf8') + readFileSync(join(here, '../Assets/Scripts/Entities/DeployView.cs'), 'utf8');
    const missing = [];
    for (const [group, list] of [['deploy', D.DEPLOY_IDS], ['projectiles', D.PROJECTILE_IDS], ['cards', D.CARD_IDS], ['items', D.ITEM_IDS], ['characters', D.CHAR_IDS], ['monsters', D.MONSTER_IDS]]) {
      assert.ok(list?.length, `no ids for ${group}`);
      for (const id of list) {
        const key = renamed.get(`${group}/${id}`) || `${group}/${id}`;
        if (!existsSync(join(root, 'public/assets/models', `${key}.glb`)) && !views.includes(`"${id}"`)) missing.push(key);
      }
    }
    assert.deepEqual(missing, []);
  });
} else console.log('skip C# parity: Layouts.cs does not exist yet');

console.log(`${passed} checks passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
