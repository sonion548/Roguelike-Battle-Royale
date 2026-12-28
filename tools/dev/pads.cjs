// Kinds of controllers that real browsers deliver. For each: does the player walk, does the view turn, does the menu open?
//   PORT=3200 node tools/dev/pads.cjs [name ...]   (server running)
const { chromium } = require('playwright');
const KINDS = {
  plain: {}, 'clock stands at 0': { ts: 'zero' }, 'clock moves on change only': { ts: 'change' }, 'clock is far behind': { ts: 'behind' }, 'clock is far ahead': { ts: 'ahead' },
  'second slot': { index: 1 }, 'silent twin before it': { twin: 0, index: 1 }, 'silent twin after it': { twin: 1 },
  'known to the browser': { mapping: 'standard' }, 'tapped a button in the setup': { ask: true }, 'phone': { phone: true }, 'phone, tapped': { phone: true, ask: true },
};
const MAP = { buttons: Object.fromEntries(Array.from({ length: 16 }, (_, i) => [i, { b: i }])), axes: { 0: { x: 0, s: 1, r: 0 }, 1: { x: 1, s: 1, r: 0 }, 2: { x: 2, s: 1, r: 0 }, 3: { x: 3, s: 1, r: 0 } } };
async function run(b, name, k) {
  const c = await b.newContext(k.phone ? { viewport: { width: 640, height: 300 }, hasTouch: true, isMobile: true } : { viewport: { width: 480, height: 270 } });
  const p = await c.newPage();
  await p.addInitScript(([k, MAP]) => {
    if (!k.ask) localStorage.setItem('controllers', JSON.stringify({ Pad: MAP }));
    const state = window.pad = { axes: [0, 0, 0, 0], down: {}, changed: 1 };
    const make = (index, silent) => ({ id: 'Pad', index, connected: true, mapping: k.mapping || '', vibrationActuator: null,
      timestamp: k.ts === 'zero' ? 0 : k.ts === 'change' ? state.changed : performance.now() + (k.ts === 'behind' ? -1e6 : k.ts === 'ahead' ? 1e9 : 0),
      axes: silent ? [0, 0, 0, 0] : [...state.axes], buttons: Array.from({ length: 17 }, (_, i) => { const v = !silent && state.down[i] ? 1 : 0; return { value: v, pressed: !!v, touched: !!v }; }) });
    const all = () => { const l = [null, null, null, null]; l[k.index || 0] = make(k.index || 0); if (k.twin !== undefined) l[k.twin] = make(k.twin, true); return l; };
    navigator.getGamepads = all;
    window.plug = () => { for (const g of all()) if (g) { const e = new Event('gamepadconnected'); e.gamepad = g; window.dispatchEvent(e); } };
  }, [k, MAP]);
  await p.goto(`http://127.0.0.1:${process.env.PORT || 3200}/?debug=aim:off`);
  await p.waitForFunction(() => window.aimTest && window.aimTest.log.length > 3, null, { timeout: 60000 });
  await p.evaluate(() => window.plug());
  const set = (f, a) => p.evaluate(f, a);
  const state = () => set(() => window.aimTest.log.at(-1));
  if (k.ask) { // every question is answered with a tap on "no such button", but the last four and the first with the controller
    for (let i = 0; i < 60 && await p.$('#pad'); i++) {
      const at = parseInt(await set(() => document.querySelector('#pad-count')?.textContent || '0'), 10);
      if (at === 1 || at === 10 || at > 14) {
        await p.waitForTimeout(300);
        await set((at) => { if (at === 1) window.pad.down[0] = 1; else if (at === 10) window.pad.down[9] = 1; else window.pad.axes[at - 15] = 1; window.pad.changed = performance.now(); }, at);
        await p.waitForTimeout(250);
        await set(() => { window.pad.down = {}; window.pad.axes = [0, 0, 0, 0]; window.pad.changed = performance.now(); });
        await p.waitForTimeout(150);
      } else await (k.phone ? p.tap('#pad-skip') : p.click('#pad-skip')).catch(() => {});
    }
  }
  await p.waitForTimeout(600);
  const was = await state();
  await set(() => { window.pad.axes = [0, -1, 0.6, 0]; window.pad.changed = performance.now(); });
  await p.waitForTimeout(1500);
  await set(() => { window.pad.axes = [0, 0, 0, 0]; window.pad.changed = performance.now(); });
  const is = await state();
  console.log(name.padEnd(32), 'walked', Math.hypot(is[1] - was[1], is[3] - was[3]).toFixed(1).padStart(5), 'm   turned', Math.abs((is[4] - was[4]) * 57.3).toFixed(0).padStart(4), 'degrees');
  await c.close();
}
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(KINDS);
  for (const n of names) await run(b, n, KINDS[n]).catch((e) => console.log(n.padEnd(32), 'FAILED', e.message.split('\n')[0]));
  await b.close();
})();
