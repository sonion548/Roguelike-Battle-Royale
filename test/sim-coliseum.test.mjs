// The map of the tournament: the coliseum in the middle, eight pits in three dressings, and the 1v1 arena left as it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateWorld, BIOME } from '../shared/worldgen.js';
import { makeMoveState, stepMove } from '../shared/movement.js';

const SEEDS = Array.from({ length: 12 }, (_, i) => 37 * (i + 1));
const WORLDS = SEEDS.map((s) => generateWorld('coliseum', s));
const EYE = 1.2;

function blocked(w, x0, z0, x1, z1) {
  const y0 = w.groundAt(x0, z0, 50) + EYE;
  const y1 = w.groundAt(x1, z1, 50) + EYE;
  const l = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
  return w.raycast(x0, y0, z0, (x1 - x0) / l, (y1 - y0) / l, (z1 - z0) / l, l, true) >= 0;
}

// Share of all 20 m lines in a pit that something stands in, on a fixed net of lines.
function cover(w, c) {
  let hit = 0;
  let n = 0;
  for (let x = -40; x <= 40; x += 5) {
    for (let z = -40; z <= 40; z += 5) {
      for (let k = 0; k < 6; k++) {
        const X = x + Math.cos((k * Math.PI) / 6 + 0.1) * 20;
        const Z = z + Math.sin((k * Math.PI) / 6 + 0.1) * 20;
        if (Math.hypot(x, z) > 42 || Math.hypot(X, Z) > 45) continue;
        n++;
        if (blocked(w, c.x + x, c.z + z, c.x + X, c.z + Z)) hit++;
      }
    }
  }
  return hit / n;
}
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

test('the 1v1 arena is exactly what it was', () => {
  const want = { 1: [2592951579, '5f06159d9142f6f0'], 7: [1110882384, '29565963d4fcc037'], 42: [118491456, '28d70f81bd2136a1'], 1234: [1007443684, '956505212bd2f1cf'], 99991: [2552617254, '54894106b9fd48e1'] };
  for (const [seed, [sum, hash]] of Object.entries(want)) {
    const w = generateWorld('arena', +seed);
    assert.equal(w.checksum(), sum);
    assert.equal(createHash('sha1').update(JSON.stringify([w.props, w.colliders, w.spawns]) + [...w.heights]).digest('hex').slice(0, 16), hash);
  }
});

test('the three dressings give the same amount of cover, the coliseum more than it had', () => {
  const by = [[], [], []];
  const middle = [];
  for (const w of WORLDS) w.pits.forEach((p, k) => (k ? by[k % 3] : middle).push(cover(w, p)));
  const m = by.map(mean);
  assert.ok(Math.max(...m) - Math.min(...m) < 0.03, `dressings: ${m.map((v) => v.toFixed(3))}`);
  for (const v of by.flat()) assert.ok(v > 0.13 && v < 0.36, `one pit: ${v.toFixed(3)}`);
  assert.ok(mean(middle) > 0.18, `coliseum: ${mean(middle).toFixed(3)}`); // 0.15 without the walls at 18 m
});

test('both sides of the coliseum and of the new dressings are the same', () => {
  const w = WORLDS[0];
  w.pits.forEach((c, k) => {
    if (k % 3 === 0 && k) return; // dressPit has its own loose rocks on both sides
    const near = w.colliders.filter((q) => Math.hypot(q.x - c.x, q.z - c.z) < 50);
    for (const q of near) {
      const twin = near.some((o) => Math.abs(o.x + q.x - 2 * c.x) < 1e-6 && Math.abs(o.z + q.z - 2 * c.z) < 1e-6 && o.r === q.r && o.hx === q.hx && o.hz === q.hz);
      assert.ok(twin, `pit ${k}: ${JSON.stringify(q)}`);
    }
  });
});

test('nothing stands in a start place, and the two do not see each other in the coliseum', () => {
  for (const w of WORLDS) {
    for (const s of w.spawns) {
      for (const o of [0, -2, 2, -4, 4, -6, 6]) {
        const at = { x: s.x, z: s.z + o };
        assert.equal(w.collideCircle(at, 0.45, w.heightAt(at.x, at.z) + 0.05, 1.8), false, `${s.x},${s.z + o}`);
      }
    }
    assert.ok(blocked(w, -40, 0, 40, 0));
  }
});

test('nobody climbs, leaps or shoots into the seats', () => {
  const w = WORLDS[0];
  for (let k = 0; k < 72; k++) {
    const a = (k / 72) * Math.PI * 2 + 0.013;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const p = makeMoveState(c * 47, w.heightAt(c * 47, s * 47), s * 47);
    for (let i = 0; i < 240; i++) stepMove(p, { mx: c, mz: s, speed: 12, canMove: true, jump: true, jumpEdge: i % 12 === 0, extraJumps: 9, jumpMul: 1.6 }, 1 / 30, w);
    assert.ok(Math.hypot(p.x, p.z) < 54.3, `out at ${Math.hypot(p.x, p.z).toFixed(1)}`);
    // a shot stops at the face of the wall, low and high
    for (const up of [0, 0.15, 0.25]) {
      const l = Math.hypot(1, up);
      const hit = w.raycast(c * 30, 4.2, s * 30, c / l, up / l, s / l, 60);
      if (hit > 0 && 30 + hit / l > 46) assert.ok(Math.abs(30 + hit / l - 54.2) < 0.6, `shot stops at ${(30 + hit / l).toFixed(1)}`);
      else assert.ok(hit > 0, 'shot leaves the coliseum');
    }
  }
});

test('ground: sand in the middle and level along the wall, three kinds of pit', () => {
  for (const w of WORLDS) {
    for (let a = 0; a < 6.28; a += 0.1) {
      assert.equal(w.biomeAt(Math.cos(a) * 50, Math.sin(a) * 50), BIOME.BEACH);
      assert.ok(Math.abs(w.heightAt(Math.cos(a) * 53, Math.sin(a) * 53) - 3) < 0.01);
    }
    assert.deepEqual(w.pits.slice(1, 4).map((p) => w.biomeAt(p.x, p.z)), [BIOME.DESERT, BIOME.SNOW, BIOME.PLAINS]);
  }
});

test('nobody climbs out of the pits around it either', () => {
  const w = WORLDS[0];
  for (const pit of w.pits.slice(1)) for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 + 0.07;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const x = pit.x + c * 50;
    const z = pit.z + s * 50;
    const p = makeMoveState(x, w.heightAt(x, z), z);
    for (let i = 0; i < 240; i++) stepMove(p, { mx: c, mz: s, speed: 12, canMove: true, jump: true, jumpEdge: i % 12 === 0, extraJumps: 9, jumpMul: 1.6 }, 1 / 30, w);
    assert.ok(Math.hypot(p.x - pit.x, p.z - pit.z) < 57, `out at ${Math.hypot(p.x - pit.x, p.z - pit.z).toFixed(1)}`);
  }
});
