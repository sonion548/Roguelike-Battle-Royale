// Checks the installed physics / pathfinding / AI libraries against our own world code on a real map.
import RAPIER from '@dimforge/rapier3d-compat';
import { init, NavMeshQuery } from 'recast-navigation';
import { generateSoloNavMesh, generateTiledNavMesh } from 'recast-navigation/generators';
import * as YUKA from 'yuka';
import { generateWorld } from '../../shared/worldgen.js';
import { MAPS } from '../../shared/constants.js';
import { RNG } from '../../shared/rng.js';
const ms = (t) => +(performance.now() - t).toFixed(1);
const mapId = Object.keys(MAPS)[0];
let t = performance.now();
const w = generateWorld(mapId, 1234);
console.log('map', mapId, w.size, 'm, grid', w.n, 'props', w.props.length, 'colliders', w.colliders.length, 'gen ms', ms(t));
console.log('collider sample', JSON.stringify(w.colliders[0]));
await RAPIER.init();
t = performance.now();
const pw = new RAPIER.World({ x: 0, y: -24, z: 0 });
const n = w.n, h = new Float32Array(n * n);
for (let ix = 0; ix < n; ix++) for (let iz = 0; iz < n; iz++) h[ix * n + iz] = w.heightAt(-w.half + ix * w.cell, -w.half + iz * w.cell);
pw.createCollider(RAPIER.ColliderDesc.heightfield(n - 1, n - 1, h, { x: w.size, y: 1, z: w.size }));
console.log('rapier heightfield ms', ms(t));
const r = new RNG(7), rnd = () => (r.next ? r.next() : r.float());
const rays = [];
for (let i = 0; i < 20000; i++) { const x = (rnd() - .5) * w.size * .9, z = (rnd() - .5) * w.size * .9, a = rnd() * 6.283; const dy = -0.05 - rnd() * .3, c = Math.sqrt(1 - dy * dy); rays.push([x, w.heightAt(x, z) + 6, z, Math.cos(a) * c, dy, Math.sin(a) * c]); }
pw.step();
t = performance.now(); let own = rays.map((q) => w.raycast(...q, 60)); const tOwn = ms(t);
t = performance.now(); let rap = rays.map((q) => { const hit = pw.castRay(new RAPIER.Ray({ x: q[0], y: q[1], z: q[2] }, { x: q[3], y: q[4], z: q[5] }), 60, true); return hit ? hit.timeOfImpact ?? hit.toi : -1; }); const tRap = ms(t);
let later = 0, both = 0, diff = 0; own.forEach((d, i) => { if (d < 0 && rap[i] >= 0) later++; if (d >= 0 && rap[i] >= 0) { both++; if (d - rap[i] > 0.5) diff++; } });
console.log('20k raycasts ms: ours', tOwn, 'rapier (terrain only)', tRap, '| ours missed terrain', later, '| ours >0.5 m late', diff, 'of', both);
for (let i = 0; i < 200; i++) { const x = (i % 20 - 10) * 3, z = (i / 20 | 0) * 3; const b = pw.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, w.heightAt(x, z) + 4, z)); pw.createCollider(RAPIER.ColliderDesc.cuboid(.65, .65, .65), b); }
pw.timestep = 0.05; t = performance.now(); for (let i = 0; i < 100; i++) pw.step(); console.log('200 dynamic crates: ms per 50 ms tick', (ms(t) / 100).toFixed(2));
await init();
const pos = [], idx = [], step = 2, m = Math.floor((n - 1) / step) + 1;
for (let ix = 0; ix < m; ix++) for (let iz = 0; iz < m; iz++) { const x = -w.half + ix * step * w.cell, z = -w.half + iz * step * w.cell; pos.push(x, w.heightAt(x, z), z); }
for (let ix = 0; ix < m - 1; ix++) for (let iz = 0; iz < m - 1; iz++) { const a = ix * m + iz; idx.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); }
t = performance.now(); const mem0 = process.memoryUsage().rss;
const res = generateTiledNavMesh(new Float32Array(pos), new Uint32Array(idx), { cs: 1, ch: .4, tileSize: 64, walkableSlopeAngle: 50, walkableHeight: 5, walkableClimb: 2, walkableRadius: 1 });
console.log('navmesh ok', res.success, res.error || '', 'ms', ms(t), 'MB', ((process.memoryUsage().rss - mem0) / 1e6).toFixed(0));
if (res.success) { const q = new NavMeshQuery(res.navMesh); let ok = 0; t = performance.now(); for (let i = 0; i < 200; i++) { const A = w.camps[i % w.camps.length], B = w.camps[(i * 7 + 3) % w.camps.length]; const p = q.computePath({ x: A.x, y: w.heightAt(A.x, A.z), z: A.z }, { x: B.x, y: w.heightAt(B.x, B.z), z: B.z }); if (p.success && p.path.length) ok++; } console.log('200 camp-to-camp paths: found', ok, 'avg ms', (ms(t) / 200).toFixed(2)); }
const em = new YUKA.EntityManager(); for (let i = 0; i < 120; i++) { const v = new YUKA.Vehicle(); v.maxSpeed = 6; v.steering.add(new YUKA.WanderBehavior()); v.steering.add(new YUKA.SeparationBehavior()); v.updateNeighborhood = true; em.add(v); }
t = performance.now(); for (let i = 0; i < 100; i++) em.update(.05); console.log('yuka 120 steering agents: ms per tick', (ms(t) / 100).toFixed(2));
process.exit(0);
