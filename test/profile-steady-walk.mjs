// Real perf measurement for the "choppy/chugging" walk-mode complaint — same method
// (playwright-core + SwiftShader headless Chromium, served docs/) used for the earlier
// segment-build stall fix in baa4119 (see test/measure-ensureSegment.mjs), but measuring
// STEADY-STATE animate() frame time during an ordinary walk, not segment-build time.
//
// Usage: node test/profile-steady-walk.mjs [url]   (serve docs/ first)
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
  // Let the initial segment settle and walk into steady state (past any startup cost).
  await page.waitForTimeout(4000);

  const data = await page.evaluate(async () => {
    const scene = window.__scene;
    const renderer = window.__camera && window.THREE ? null : null; // renderer not exposed directly
    // Count lights / shadow casters actually in the scene graph right now.
    let lightCount = 0, shadowCasters = 0;
    scene.traverse((o) => {
      if (o.isLight) {
        lightCount++;
        if (o.castShadow) shadowCasters++;
      }
    });
    // Sample steady-state rAF frame deltas.
    const frames = await new Promise((resolve) => {
      const out = [];
      let last = performance.now();
      let count = 0;
      const total = 30;
      function tick() {
        const now = performance.now();
        out.push(+(now - last).toFixed(2));
        last = now;
        count++;
        if (count < total) requestAnimationFrame(tick);
        else resolve(out);
      }
      requestAnimationFrame(() => { last = performance.now(); requestAnimationFrame(tick); });
    });
    return { lightCount, shadowCasters, frames };
  });

  const { frames, lightCount, shadowCasters } = data;
  const sorted = [...frames].sort((a, b) => a - b);
  const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
  const p95 = sorted[Math.floor(0.95 * sorted.length) - 1];
  const max = Math.max(...frames);
  console.log(`frames sampled: ${frames.length}`);
  console.log(`scene light count: ${lightCount}  shadow-casting lights: ${shadowCasters}`);
  console.log(`avg frame time: ${avg.toFixed(2)}ms  (${(1000 / avg).toFixed(1)} fps)`);
  console.log(`p95 frame time: ${p95.toFixed(2)}ms`);
  console.log(`max frame time: ${max.toFixed(2)}ms`);
  console.log(`60fps budget (16.6ms): ${avg <= 16.6 ? 'MEETS' : 'MISSES'} on average, p95 ${p95 <= 16.6 ? 'MEETS' : 'MISSES'}`);
  console.log(`30fps budget (33ms):   ${avg <= 33 ? 'MEETS' : 'MISSES'} on average, p95 ${p95 <= 33 ? 'MEETS' : 'MISSES'}`);
} finally {
  await browser.close();
}
