// The game on an emulated phone (landscape, fingers only). node tools/dev/phone.cjs <url path> <out prefix> [steps] : steps are separated by ";"
//   wait:3 | shot:name | tap:x,y | drag:x1,y1,x2,y2,seconds | both:x1,y1,x2,y2/x1,y1,x2,y2,seconds (two fingers at once); positions in CSS pixels of 844 x 390
const { chromium } = require('playwright');
const [, , path, out, steps = 'wait:4;shot:a', w = '844', h = '390', scale = '2'] = process.argv;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const c = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +scale, hasTouch: true, isMobile: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36' });
  const p = await c.newPage(), log = [];
  p.on('pageerror', (e) => log.push('PAGEERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' || /exception/i.test(m.text())) log.push(m.text().slice(0, 400)); });
  await p.goto(`http://127.0.0.1:${process.env.PORT || 3100}${path}`);
  await p.waitForFunction(() => /done|failed/.test(document.querySelector('#cover').className), null, { timeout: 180000 });
  const cdp = await c.newCDPSession(p);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const move = async (lines, seconds) => {
    const at = (t) => lines.map(([a, b2, c2, d]) => [a + (c2 - a) * t, b2 + (d - b2) * t]);
    await send('touchStart', at(0));
    const n = 12;
    for (let i = 1; i <= n; i++) { await send('touchMove', at(Math.min(1, i / 4))); await p.waitForTimeout((seconds * 1000) / n); }
    if (move.shot) await p.screenshot({ path: `${out}_${move.shot}.png` });
    move.shot = null;
    await send('touchEnd', []);
  };
  for (const step of steps.split(';')) {
    const [what, arg = ''] = step.split(':');
    if (what === 'wait') await p.waitForTimeout(+arg * 1000);
    else if (what === 'shot') await p.screenshot({ path: `${out}_${arg}.png` });
    else if (what === 'during') move.shot = arg; // a picture at the end of the next drag, with the fingers still down
    else if (what === 'type') await p.keyboard.type(arg);
    else if (what === 'tap') { await send('touchStart', [arg.split(',').map(Number)]); await p.waitForTimeout(90); await send('touchEnd', []); }
    else if (what === 'drag' || what === 'both') {
      const lines = arg.split('/').map((l) => l.split(',').map(Number));
      await move(lines.map((l) => l.slice(0, 4)), lines.at(-1)[4] || 1);
    }
  }
  console.log([...new Set(log)].slice(0, 20).join('\n') || 'no errors');
  await b.close();
})();
