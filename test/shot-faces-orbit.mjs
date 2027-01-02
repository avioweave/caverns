// Visual verification (orbit mode = no collision) of the face-closing fix from multiple
// grazing angles: a close look-through attempt at a formation's base, and a look up at
// the walkway from just below deck level near the rubble skirt.
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://127.0.0.1:8137/';
const outDir = process.argv[3] ?? '/tmp/caverns-faces';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  await page.goto(url);
  await page.waitForFunction(() => !!window.__scene);
  await page.click('input[value="orbit"]');
  await page.waitForTimeout(300);

  const shots = [
    { name: 'orbit-formation-closeup', pos: [1.2, 1.0, 6.2], look: [1.0, 1.4, 6] },
    { name: 'orbit-walkway-underside', pos: [0.6, 0.05, 3.5], look: [0.6, 1.5, 5] },
    { name: 'orbit-walkway-edge-low', pos: [1.6, -0.1, 4], look: [1.0, 0.2, 4] },
  ];
  for (const shot of shots) {
    await page.evaluate(([pos, look]) => {
      window.__controls.enabled = false;
      const cam = window.__camera;
      cam.position.set(...pos);
      cam.up.set(0, 1, 0);
      cam.lookAt(...look);
    }, [shot.pos, shot.look]);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${outDir}/${shot.name}.png` });
    console.log('captured', shot.name);
  }
} finally {
  await browser.close();
}
