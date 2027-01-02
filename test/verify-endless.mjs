// Verification screenshot: load fresh, wait until camera passes the z range that
// used to go black (old segment-0 tube's open far end), then screenshot + report
// canvas brightness there.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:8137/';
const out = process.argv[3] ?? '/tmp/caverns-verify.png';
const zThreshold = Number(process.argv[4] ?? 41);

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 560 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => !!window.__scene);
  await page.waitForFunction((z) => window.__camera.position.z > z, zThreshold, { timeout: 560000, polling: 2000 });
  const info = await page.evaluate(() => {
    const c = window.__camera;
    const canvas = document.querySelector('canvas');
    const off = document.createElement('canvas');
    off.width = canvas.width; off.height = canvas.height;
    const ctx = off.getContext('2d');
    ctx.drawImage(canvas, 0, 0);
    const data = ctx.getImageData(0, 0, off.width, off.height).data;
    let sum = 0, samples = 0;
    for (let k = 0; k < data.length; k += 4 * 37) { sum += data[k] + data[k+1] + data[k+2]; samples++; }
    return { pos: c.position.toArray(), avgBrightness: sum / samples / 3 };
  });
  fs.writeFileSync(out, await page.screenshot());
  console.log('SAVED', out, JSON.stringify(info), 'errors:', JSON.stringify(errors));
} finally {
  await browser.close();
}
