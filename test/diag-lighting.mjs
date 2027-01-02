// Screenshot the upper-tunnel light shaft and the cool-mood pond chamber.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const url = process.argv[2] ?? 'http://127.0.0.1:8137/';
const outDir = process.argv[3] ?? '/tmp/caverns-diag';
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  page.on('pageerror', e => console.log('PAGEERROR', e.message));
  await page.goto(url);
  await page.waitForFunction(() => !!window.__scene);
  const t = await page.evaluate(() => window.__cavern.networkPlan.upperTunnel.t);
  console.log('upper tunnel t', t);
  await page.evaluate(() => { document.querySelector('input[name=cam][value=free]').click(); });

  async function lookAtT(t, lookAhead, yOffset, lookUp = 0) {
    await page.evaluate(({ t, lookAhead, yOffset, lookUp }) => {
      const THREE = window.THREE;
      const cavern = window.__cavern;
      const p = cavern.deckPointAt(Math.max(0, t - 0.03));
      const look = cavern.deckPointAt(Math.min(0.99, t + lookAhead));
      p.y += yOffset;
      look.y += lookUp;
      window.__free.pos.copy(p);
      const dir = look.clone().sub(p).normalize();
      const yaw = Math.atan2(dir.x, dir.z);
      const pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
      window.__free.setYawPitch(yaw, pitch);
    }, { t, lookAhead, yOffset, lookUp });
  }

  await lookAtT(t, 0.0, 1.6, 5.0);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${outDir}/lightshaft.png` });

  await lookAtT(0.18, 0.12, 0.3);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${outDir}/pond-mood.png` });
} finally {
  await browser.close();
}
