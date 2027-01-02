// Multi-angle visual verification for the face-closing fix: looking up at a formation
// from underneath, looking back along the walkway, and a low grazing angle near the
// walkway edge/rubble skirt — the exact vantage points where an open-faced mesh would
// show a visible hole straight through to the background.
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://127.0.0.1:8137/';
const outDir = process.argv[3] ?? '/tmp/caverns-faces';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  page.on('pageerror', e => console.log('PAGEERROR', e.message));
  await page.goto(url);
  await page.waitForFunction(() => !!window.__scene);
  await page.click('input[value="free"]');
  await page.waitForTimeout(300);

  const shots = [
    { name: 'underneath-formation', pos: [1.0, 0.25, 6], look: [1.0, 2.5, 6] }, // low, looking up at ceiling/stalactite
    { name: 'underneath-walkway', pos: [0.2, 0.15, 3], look: [0.2, 1.0, 5] }, // very low, looking up+forward under the deck
    { name: 'looking-back', pos: [0.5, 1.6, 8], look: [0.5, 1.6, 2] }, // reverse of normal walk direction
    { name: 'sideways-at-formation', pos: [2.5, 1.2, 6], look: [0, 1.0, 6] }, // side-on, grazing angle
    { name: 'low-edge-skirt', pos: [1.3, 0.3, 4], look: [1.3, 0.1, 4.5] }, // down at the walkway edge/rubble skirt
  ];

  for (const shot of shots) {
    await page.evaluate(([pos, look]) => {
      const cam = window.__camera;
      cam.position.set(...pos);
      cam.up.set(0, 1, 0);
      cam.lookAt(...look);
      window.__controls.enabled = false;
    }, [shot.pos, shot.look]);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${outDir}/${shot.name}.png` });
    console.log('captured', shot.name);
  }
} finally {
  await browser.close();
}
