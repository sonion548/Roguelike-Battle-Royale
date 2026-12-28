// Does the build start? Prints what the page says every few seconds.  PORT=3200 node tools/dev/starts.cjs
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  const seen = new Set();
  const say = (t) => { t = t.slice(0, 2500); if (!/memorysetup|UnityMemory/.test(t) && !seen.has(t) && seen.size < 90) { seen.add(t); console.log(t); } };
  p.on('pageerror', (e) => say('PAGEERR ' + (e.stack || e.message)));
  p.on('console', (m) => say(m.type() + ': ' + m.text()));
  p.on('requestfailed', (r) => say('FAILED ' + r.url()));
  await p.goto(`http://127.0.0.1:${process.env.PORT || 3200}/`);
  for (let i = 0; i < 3; i++) {
    await p.waitForTimeout(5000);
    const s = await Promise.race([p.evaluate(() => [document.querySelector('#cover').className, document.querySelector('#status').textContent].join(' | ')), new Promise((r) => setTimeout(() => r('page hangs'), 3000))]);
    console.log(`${(i + 1) * 5} s`, s);
    if (/done|failed/.test(s)) break;
  }
  await b.close();
})();
