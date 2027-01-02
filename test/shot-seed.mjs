// Screenshot a given seed in 'walk' tour mode, after a short settle, for before/after
// visual comparison.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const url = process.argv[2];
const seed = process.argv[3] ?? 'skyline-1';
const out = process.argv[4] ?? '/tmp/caverns-shot.png';
const waitMs = Number(process.argv[5] ?? 3500);

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 620 } });
  await page.goto(url);
  await page.waitForFunction(() => !!window.__scene);
  await page.locator('#seedInput').fill(seed);
  await page.locator('#regen').click();
  await page.waitForTimeout(waitMs);
  fs.writeFileSync(out, await page.screenshot());
  console.log('SAVED', out, 'seed', seed);
} finally {
  await browser.close();
}
