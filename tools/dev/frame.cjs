// What does a frame cost? Real match with bots: draw calls, triangles and script time per frame.
//   PORT=3200 node tools/dev/frame.cjs [phone] [?debug page]     The picture is tiny, so that the time is the processor's and not the graphics card's.
const { chromium } = require('playwright');
const phone = process.argv[2] === 'phone', path = process.argv[3] || '/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const p = await b.newPage(phone ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('console', (m) => { if (/Exception|abort/.test(m.text())) errs.push(m.text().replace(/\n\s*at wasm[^\n]*/g, '').slice(0, 700)); });
  await p.addInitScript(() => {
    const s = window.stat = { calls: 0, tris: 0, frames: 0, js: 0, targets: 0, up: 0, passes: {} };
    const P = WebGL2RenderingContext.prototype;
    let target = 'screen';
    const names = new Map();
    const wrap = (n, f) => { const o = P[n]; P[n] = function (...a) { f(a); return o.apply(this, a); }; };
    const add = (n, k = 1) => { s.calls++; s.tris += (n / 3) * k; const q = (s.passes[target] ||= [0, 0]); q[0]++; q[1] += (n / 3) * k; };
    wrap('drawElements', (a) => add(a[1])); wrap('drawArrays', (a) => add(a[2]));
    wrap('drawElementsInstanced', (a) => add(a[1], a[4])); wrap('drawArraysInstanced', (a) => add(a[2], a[3]));
    wrap('bindFramebuffer', (a) => { s.targets++; if (a[1] && !names.has(a[1])) names.set(a[1], 'fb' + names.size); target = a[1] ? names.get(a[1]) : 'screen'; });
    wrap('viewport', (a) => { target = target.split(' ')[0] + ' ' + a[2] + 'x' + a[3]; });
    wrap('bufferSubData', (a) => { s.up += a[2]?.byteLength || 0; });
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = (f) => raf((t) => { const t0 = performance.now(); f(t); s.js += performance.now() - t0; s.frames++; });
  });
  await p.goto(`http://127.0.0.1:${process.env.PORT || 3200}${path}`);
  await p.waitForFunction(() => /done|failed/.test(document.querySelector('#cover').className), null, { timeout: 120000 });
  await p.waitForTimeout(2500);
  if (path === '/') {
    await (phone ? p.touchscreen.tap(164, 304) : p.mouse.click(260, 525)); await p.waitForTimeout(4000);
    await (phone ? p.touchscreen.tap(725, 340) : p.mouse.click(1120, 628)); await p.waitForTimeout(+(process.env.WAIT || 45) * 1000);
  } else await p.waitForTimeout(6000);
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  await p.evaluate(() => { Object.assign(window.stat, { calls: 0, tris: 0, frames: 0, js: 0, targets: 0, up: 0, passes: {} }); });
  await p.waitForTimeout(6000);
  const s = await p.evaluate(() => ({ ...window.stat, canvas: [document.querySelector('#game').width, document.querySelector('#game').height] }));
  const f = (v) => Math.round(v / s.frames);
  console.log(`${phone ? 'phone' : 'desktop'}: canvas ${s.canvas.join('x')}, ${s.frames} frames; per frame: ${f(s.calls)} draw calls, ${f(s.tris / 1000)}k triangles, ${(s.js / s.frames).toFixed(1)} ms in the game (here), ${f(s.up / 1024)} KB uploaded`);
  for (const [k, v] of Object.entries(s.passes).sort((a, b) => b[1][0] - a[1][0]).slice(0, 9)) console.log('  ', k.padEnd(18), String(f(v[0])).padStart(5), 'calls', String(f(v[1] / 1000)).padStart(5) + 'k triangles');
  console.log([...new Set(errs)].slice(0, 6).join('\n') || 'no script errors');
  await b.close();
})();
