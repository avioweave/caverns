// Verification: teleport the free-walk camera to the EXACT splice point between
// segment 0 and the next chained segment (cavern.origin/heading, i.e. segment 0's own
// t=1 endpoint == the next segment's own t=0 connection point) and sample canvas
// brightness there, per the out-of-band request to prove no black dip at a segment seam.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:8137/';
const out = process.argv[3] ?? '/tmp/caverns-seam.png';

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

  await page.locator('input[value=free]').check();
  await page.evaluate(() => {
    const cave = window.__cavern;
    // The splice point: segment 0's own reported t=1 endpoint/heading is EXACTLY
    // where the next chained segment's own t=0 lands (cavern.js's chaining contract).
    const seam = cave.origin;
    window.__free.pos.set(seam.x, seam.y + 1.6, seam.z);
    window.__free.setYawPitch(cave.heading, 0);
  });
  await page.waitForTimeout(400);

  const info = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const off = document.createElement('canvas');
    off.width = canvas.width; off.height = canvas.height;
    const ctx = off.getContext('2d');
    ctx.drawImage(canvas, 0, 0);
    const data = ctx.getImageData(0, 0, off.width, off.height).data;
    let sum = 0, samples = 0;
    for (let k = 0; k < data.length; k += 4 * 37) { sum += data[k] + data[k + 1] + data[k + 2]; samples++; }
    return { pos: window.__camera.position.toArray(), avgBrightness: sum / samples / 3 };
  });
  fs.writeFileSync(out, await page.screenshot());

  // Also sample a few metres BEFORE and AFTER the seam along the same heading, to
  // confirm brightness doesn't dip specifically AT the seam vs. its neighbors.
  const neighborSamples = [];
  for (const dz of [-3, -1.5, 0, 1.5, 3]) {
    const sample = await page.evaluate((dz) => {
      const cave = window.__cavern;
      const seam = cave.origin;
      const fwd = { x: Math.sin(cave.heading), z: Math.cos(cave.heading) };
      window.__free.pos.set(seam.x + fwd.x * dz, seam.y + 1.6, seam.z + fwd.z * dz);
      window.__free.setYawPitch(cave.heading, 0);
      return null;
    }, dz);
    await page.waitForTimeout(150);
    const b = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      const off = document.createElement('canvas');
      off.width = canvas.width; off.height = canvas.height;
      const ctx = off.getContext('2d');
      ctx.drawImage(canvas, 0, 0);
      const data = ctx.getImageData(0, 0, off.width, off.height).data;
      let sum = 0, samples = 0;
      for (let k = 0; k < data.length; k += 4 * 37) { sum += data[k] + data[k + 1] + data[k + 2]; samples++; }
      return sum / samples / 3;
    });
    neighborSamples.push({ dz, avgBrightness: b });
  }

  console.log('SEAM_POINT', JSON.stringify(info));
  console.log('NEIGHBOR_SAMPLES', JSON.stringify(neighborSamples));
  console.log('ERRORS', JSON.stringify(errors));
} finally {
  await browser.close();
}
