// Screenshot a spread of t-values to visually verify cramped vs grand passage
// width/height variety (priority 2 of the realism pass).
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:8137/';
const outDir = process.argv[3] ?? '/tmp/caverns-diag';
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  page.on('pageerror', e => console.log('PAGEERROR', e.message));
  await page.goto(url);
  await page.waitForFunction(() => !!window.__scene && !!window.THREE);

  const ts = [0.05, 0.12, 0.2, 0.33, 0.45, 0.6, 0.85, 0.95];
  for (const t of ts) {
    const radii = await page.evaluate((t) => {
      const cavern = window.__cavern;
      const camera = window.__camera;
      const p = cavern.deckPointAt(t);
      const look = cavern.deckPointAt(Math.min(0.99, t + 0.06));
      camera.position.copy(p);
      camera.position.y += 0.5;
      camera.lookAt(look.x, look.y + 0.3, look.z);
      camera.updateMatrixWorld(true);
      let passage = null;
      window.__scene.traverse(o => { if (!passage && o.userData && o.userData.radiusFn) passage = o; });
      return passage?.userData?.radiusFn ? passage.userData.radiusFn(t) : null;
    }, t);
    console.log(`t=${t} radius=${radii}`);
    await page.waitForTimeout(120);
    await page.screenshot({ path: `${outDir}/radius-t${t}.png` });
  }
} finally {
  await browser.close();
}
