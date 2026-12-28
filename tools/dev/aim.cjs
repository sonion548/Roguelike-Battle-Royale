// Measures the aim assist: the same stick movements with and without it.  PORT=3200 node tools/dev/aim.cjs   (server running)
// Prints how far the crosshair is from the enemy, in degrees to the side.
const { chromium } = require('playwright');
const deg = 180 / Math.PI;
const wrap = (a) => ((a + 540) % 360) - 180;
// the camera is 1.02 m to the right of the player and 4.6 m behind (CameraRig.cs)
function off([, x, , z, yaw], foe) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  return wrap(Math.atan2(foe.x - (x + c * 1.02 - s * 4.6), foe.z - (z - s * 1.02 - c * 4.6)) * deg - yaw * deg);
}
async function run(browser, id) {
  const p = await browser.newPage({ viewport: { width: 480, height: 270 } });
  await p.addInitScript(() => {
    const pad = { id: 'Test pad (STANDARD GAMEPAD Vendor: 045e Product: 02ea)', index: 0, connected: true, mapping: 'standard', timestamp: 1, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), vibrationActuator: null };
    window.testPad = pad;
    navigator.getGamepads = () => { pad.timestamp = performance.now(); return [pad, null, null, null]; };
  });
  await p.goto(`http://127.0.0.1:${process.env.PORT || 3200}/?debug=aim:${id}`);
  await p.waitForFunction(() => window.aimTest && window.aimTest.log.length > 5, null, { timeout: 60000 });
  await p.evaluate(() => { const e = new Event('gamepadconnected'); e.gamepad = window.testPad; window.dispatchEvent(e); });
  // [name, [lx, ly, rx, ry], ms]
  const moves = [['wake up', [0, -1, 0, 0], 300], ['rest', [0, 0, 0, 0], 1000]];
  const state = async () => { const [l, foe] = await p.evaluate(() => [window.aimTest.log.at(-1), { x: window.aimTest.foe.x, z: window.aimTest.foe.z }]); return off(l, foe); };
  const go = async (axes, ms) => { await p.evaluate((a) => { window.testPad.axes = a; }, axes); await p.waitForTimeout(ms); await p.evaluate(() => { window.testPad.axes = [0, 0, 0, 0]; }); await p.waitForTimeout(250); };
  for (const [, a, ms] of moves) await go(a, ms);
  const steer = async (goal) => { for (let i = 0; i < 60; i++) { const e = (await state()) - goal; if (Math.abs(e) < 0.4) break; await go([0, 0, Math.sign(e) * (Math.abs(e) > 6 ? 0.5 : 0.25), 0], Math.abs(e) > 6 ? 120 : 60); } return state(); };
  const out = {};
  out.start = await steer(0);
  await p.waitForTimeout(1500);
  out['after 1.5 s without touching anything'] = await state();
  await go([-1, 0, 0, 0], 700);
  out['after walking sideways for 0.7 s'] = await state();
  await steer(8);
  // from 8 degrees beside the enemy over it to the other side
  const seen = await p.evaluate(() => window.aimTest.log.length);
  await go([0, 0, 0.45, 0], 1200);
  const [log, foe] = await p.evaluate((n) => [window.aimTest.log.slice(n), { x: window.aimTest.foe.x, z: window.aimTest.foe.z }], seen);
  const near = log.filter((l) => Math.abs(off(l, foe)) < 3);
  out['ms within 3 degrees while sweeping over the enemy'] = near.length ? near.at(-1)[0] - near[0][0] : 0;
  out['where the sweep ended'] = await state();
  await p.close();
  return out;
}
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const [on, without] = [await run(b, 'on'), await run(b, 'off')];
  for (const k of Object.keys(on)) console.log(k.padEnd(52), 'with', on[k].toFixed(1).padStart(7), '  without', without[k].toFixed(1).padStart(7));
  await b.close();
})();
