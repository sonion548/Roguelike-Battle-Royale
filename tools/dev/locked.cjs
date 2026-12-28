// Opens every ability of every character in the menu and reports a crash.  PORT=3200 node tools/dev/locked.cjs mouse|pad|phone|account
const { chromium } = require('playwright');
const how = process.argv[2], phone = how === 'phone';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(phone ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
  const log = [];
  p.on('crash', () => log.push('TAB CRASHED'));
  p.on('pageerror', (e) => log.push('PAGEERR ' + (e.stack || e.message).slice(0, 1200)));
  p.on('console', (m) => { if (/exception|IndexOut|abort|out of bounds|unreachable|overflow|NullRef/i.test(m.text())) log.push(m.text().slice(0, 1200)); });
  await p.addInitScript(() => {
    const down = window.down = {};
    window.make = () => ({ id: 'Pad', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ value: down[i] ? 1 : 0, pressed: !!down[i], touched: !!down[i] })) });
    navigator.getGamepads = () => [window.make(), null, null, null];
  });
  await p.goto(`http://127.0.0.1:${process.env.PORT || 3200}/`);
  await p.waitForFunction(() => /done|failed/.test(document.querySelector('#cover').className), null, { timeout: 120000 });
  await p.waitForTimeout(2500);
  const press = async (i) => { await p.evaluate((i) => { window.down[i] = 1; }, i); await p.waitForTimeout(170); await p.evaluate(() => { for (const k in window.down) delete window.down[k]; }); await p.waitForTimeout(170); };
  const hit = async (x, y) => { await (phone ? p.touchscreen.tap(x, y) : p.mouse.click(x, y)); await p.waitForTimeout(350); };
  const bad = () => p.evaluate(() => document.querySelector('#cover').className.includes('failed'));
  if (how === 'pad') {
    await p.evaluate(() => { const e = new Event('gamepadconnected'); e.gamepad = window.make(); window.dispatchEvent(e); });
    await press(13); await press(0); await p.waitForTimeout(4000); await press(5); await p.waitForTimeout(800);
    // Characters: right to the abilities, down to the locked row, A on each of the four
    for (let c = 0; c < 3 && !log.length; c++) {
      await press(15); await press(13);
      for (let i = 0; i < 4; i++) { await press(0); await press(0); if (i === 1) await p.screenshot({ path: `${process.argv[3]}.${c}.png` }); await press(15); }
      for (let i = 0; i < 5; i++) await press(14);
      await press(13); await press(0);
    }
  } else {
    if (how === 'account') {
      const name = 'Test' + String(Date.now()).slice(-7);
      await hit(236, 258); await hit(260, 335); await p.keyboard.type(name, { delay: 40 }); await hit(260, 400); await p.keyboard.type('quiet Orchard 71 lantern', { delay: 40 });
      await p.screenshot({ path: process.argv[3] + '.form.png' });
      await hit(260, 505); await p.waitForTimeout(4000);
      await p.screenshot({ path: process.argv[3] + '.after.png' });
      await hit(+process.env.OX || 260, +process.env.OY || 525);
    } else await (phone ? hit(164, 304) : hit(260, 525));
    await p.waitForTimeout(5000);
    await (phone ? hit(206, 18) : hit(300, 30)); await p.waitForTimeout(1500);
    for (let c = 0; c < 8 && !log.length && !(await bad()); c++) {
      await (phone ? hit(80, 60 + c * 42) : hit(155, 107 + c * 64));
      for (let k = 0; k < 8 && !log.length; k++) await (phone ? hit(549 + (k % 4) * 61, k < 4 ? 250 : 296) : hit(880 + (k % 4) * 94, k < 4 ? 328 : 395));
      if (log.length) log.push(`character ${c}`);
    }
  }
  await p.screenshot({ path: process.argv[3] });
  console.log(how, (await bad()) ? 'STOPPED' : 'still running', '\n' + log.slice(0, 3).join('\n'));
  await b.close();
})();
