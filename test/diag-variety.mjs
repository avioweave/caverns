// Screenshot the default seed's actual min-radius (cramped) and max-radius (grand)
// spots to visually confirm the width/height variety reads as intended.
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
  await page.goto(url);
  await page.waitForFunction(() => !!window.__scene && !!window.THREE);
  // Switch to the free-walk camera mode first: 'walk' mode's animate() loop resets
  // camera.position from its own internal walkT every single frame, which would
  // silently undo any position we set here unless we stop it from running.
  await page.evaluate(() => {
    document.getElementById('seedInput').value = 'default';
    document.getElementById('regen').click();
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    document.querySelector('input[name=cam][value=free]').click();
  });

  for (const [label, t] of [['cramped', 0.84], ['grand', 0.718], ['grand-approach', 0.68]]) {
    await page.evaluate((t) => {
      const THREE = window.THREE;
      const cavern = window.__cavern;
      const camera = window.__camera;
      const p = cavern.deckPointAt(Math.max(0, t - 0.05));
      const look = cavern.deckPointAt(t);
      p.y += 0.4;
      window.__free.pos.copy(p);
      // 'free' mode's own animate() sets camera rotation from freeYaw/freePitch every
      // frame (not lookAt) — so compute yaw/pitch toward `look` and feed those in,
      // rather than calling camera.lookAt() directly (which would be overwritten next
      // frame, same trap as camera.position in 'walk' mode above).
      const dir = look.clone().sub(p).normalize();
      const yaw = Math.atan2(dir.x, dir.z);
      const pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
      window.__free.setYawPitch(yaw, pitch);
    }, t);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${outDir}/variety-${label}.png` });
    console.log('shot', label, t);
  }
} finally {
  await browser.close();
}
