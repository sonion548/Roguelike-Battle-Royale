// The game with a pretended controller. node tools/dev/pad.cjs <url path> <out prefix> <steps> [phone] : steps are separated by ";"
//   ODD=1: a controller that the browser does not know, with an order of its own; `setup` answers the game's questions about it
//   click | key:a,1 | wait:3 | shot:name | press:A,0.1 (or RT, LB, UP …; held for so many seconds) | sticks:lx,ly,rx,ry,seconds (y down is positive, as in browsers)
const { chromium } = require('playwright');
const [, , path, out, steps, phone] = process.argv;
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, SELECT: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage(phone ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
  const log = [];
  p.on('pageerror', (e) => log.push('PAGEERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' || /exception/i.test(m.text())) log.push(m.text().slice(0, 400)); });
  await p.addInitScript((odd) => {
    const pad = { id: 'Test pad (STANDARD GAMEPAD Vendor: 045e Product: 02ea)', index: 0, connected: true, mapping: 'standard', timestamp: 1, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), vibrationActuator: null };
    window.testPad = pad;
    // LT is the first button, the cross is one axis, the right stick is the wrong way round
    const ORDER = [6, 7, 2, 0, 3, 1, 9, 8, 5, 4];
    const strange = () => {
      const down = (i) => pad.buttons[i].pressed;
      const hat = down(12) ? -1 : down(15) ? -3 / 7 : down(13) ? 1 / 7 : down(14) ? 5 / 7 : 23 / 7;
      return { id: 'Strange pad', index: 0, connected: true, mapping: '', timestamp: performance.now(), buttons: ORDER.map((i) => pad.buttons[i]), axes: [pad.axes[0], pad.axes[1], pad.axes[3], pad.axes[2], hat] };
    };
    window.seenPad = () => (odd ? strange() : pad);
    navigator.getGamepads = () => { pad.timestamp = performance.now(); return [window.seenPad(), null, null, null]; };
  }, !!process.env.ODD);
  await p.goto(`http://127.0.0.1:${process.env.PORT || 3100}${path}`);
  await p.waitForFunction(() => /done|failed/.test(document.querySelector('#cover').className), null, { timeout: 180000 });
  await p.evaluate(() => { const e = new Event('gamepadconnected'); e.gamepad = window.seenPad(); window.dispatchEvent(e); });
  const set = (i, v) => p.evaluate(([i, v]) => { window.testPad.buttons[i] = { pressed: v > 0.5, touched: v > 0, value: v }; }, [i, v]);
  const axes = (a) => p.evaluate((a) => { window.testPad.axes = a; }, a);
  for (const step of steps.split(';')) {
    const [what, arg = ''] = step.split(':'), n = arg.split(',');
    if (what === 'wait') await p.waitForTimeout(+arg * 1000);
    else if (what === 'shot') await p.screenshot({ path: `${out}_${arg}.png` });
    else if (what === 'press') { await set(B[n[0]], 1); await p.waitForTimeout((+n[1] || 0.25) * 1000); await set(B[n[0]], 0); await p.waitForTimeout(250); }
    else if (what === 'setup') {
      // like a person: let go, press until the question changes
      const at = () => p.evaluate(() => document.querySelector('#pad-count')?.textContent || 'done');
      const answer = async (on, off) => {
        const was = await at();
        for (let i = 0; i < 20 && (await at()) === was; i++) { await p.waitForTimeout(500); await on(); await p.waitForTimeout(300); await off(); await p.waitForTimeout(200); }
        if ((await at()) === was) log.push('STUCK at ' + was);
      };
      for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15]) await answer(() => set(i, 1), () => set(i, 0));
      for (let i = 0; i < 4; i++) await answer(() => axes([0, 1, 2, 3].map((k) => +(k === i))), () => axes([0, 0, 0, 0]));
      await p.waitForTimeout(500);
    }
    else if (what === 'hold') await set(B[n[0]], +n[1]);
    else if (what === 'click') await p.mouse.click(640, 300);
    else if (what === 'key') { await p.keyboard.down(n[0]); await p.waitForTimeout(+n[1] * 1000); await p.keyboard.up(n[0]); }
    else if (what === 'sticks') { await axes(n.slice(0, 4).map(Number)); await p.waitForTimeout((+n[4] || 1) * 1000); if (!n[5]) await axes([0, 0, 0, 0]); }
  }
  console.log([...new Set(log)].slice(0, 20).join('\n') || 'no errors');
  await b.close();
})();
