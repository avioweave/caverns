// Perf verification for the walk-mode "pause ... waiting for the next section to load"
// fix: measures real wall-clock time of generateCavern() calls shaped exactly like
// docs/index.html's ensureSegment() (same tubularSegments/radialSegments/formationCount
// for a chained segment), against a served docs/ directory.
//
// Usage: node test/measure-ensureSegment.mjs [url]  (serve docs/ first, e.g. `npx http-server docs -p 8137`)
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://127.0.0.1:8137/';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
  page.on('pageerror', e => console.log('PAGEERROR', e.message));
  await page.goto(url);
  await page.waitForFunction(() => !!window.__scene);

  const samples = await page.evaluate(async () => {
    const { generateCavern } = await import('./src/index.js');
    const cavern = window.__cavern;
    const times = [];
    for (let i = 1; i <= 10; i++) {
      const t0 = performance.now();
      generateCavern(`measure-seg${i}`, {
        length: 46, formationCount: 12, segmentIndex: i,
        origin: cavern.origin, startHeading: cavern.heading,
        tubularSegments: 48, radialSegments: 14,
      });
      times.push(+(performance.now() - t0).toFixed(1));
    }
    return times;
  });
  const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
  console.log('ensureSegment-equivalent timings (ms):', JSON.stringify(samples));
  console.log(`avg=${avg.toFixed(1)}ms max=${Math.max(...samples)}ms`);
} finally {
  await browser.close();
}
