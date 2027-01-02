// Diagnostic: step through the 'walk' camera mode over a full wrap cycle and record
// camera position + average canvas brightness (via 2D drawImage sampling, since the
// renderer uses preserveDrawingBuffer:true) to find exactly when/why it goes black.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:8137/';
const outDir = process.argv[3] ?? '/tmp/caverns-diag';
fs.mkdirSync(outDir, { recursive: true });
const count = Number(process.argv[4] ?? 52);
const waitMs = Number(process.argv[5] ?? 1000);

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
  page.on('pageerror', e => console.log('PAGEERROR', e.message));
  page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ERROR', m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => !!window.__scene);

  const results = [];
  const start = Date.now();
  for (let i = 0; i < count; i++) {
    await page.waitForTimeout(waitMs);
    const info = await page.evaluate(() => {
      const c = window.__camera;
      const canvas = document.querySelector('canvas');
      const off = document.createElement('canvas');
      off.width = canvas.width; off.height = canvas.height;
      const ctx = off.getContext('2d');
      ctx.drawImage(canvas, 0, 0);
      const data = ctx.getImageData(0, 0, off.width, off.height).data;
      let sum = 0;
      for (let k = 0; k < data.length; k += 4 * 37) { sum += data[k] + data[k+1] + data[k+2]; }
      const samples = Math.ceil(data.length / (4 * 37));
      const walk = window.__walkDebug ? window.__walkDebug() : null;
      return { pos: c.position.toArray(), avgBrightness: sum / samples / 3, walk };
    });
    results.push({ t: (Date.now() - start) / 1000, ...info });
    console.log(i, JSON.stringify(info));
  }
  const darkest = results.reduce((a, b) => (a.avgBrightness < b.avgBrightness ? a : b));
  console.log('DARKEST', JSON.stringify(darkest));
  const ys = results.map(r => r.pos[1]);
  console.log('Y range', Math.min(...ys), 'to', Math.max(...ys), 'first', ys[0], 'last', ys[ys.length - 1]);
  fs.writeFileSync(`${outDir}/results.json`, JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
