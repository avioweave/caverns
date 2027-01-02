// Sample pixel colors at/near the reported black-void spot to check the fix's effect.
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://127.0.0.1:8137/';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  page.on('pageerror', e => console.log('PAGEERROR', e.message));
  page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ERROR', m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => !!window.__scene && !!window.THREE);

  const info = await page.evaluate((t) => {
    const cavern = window.__cavern;
    const camera = window.__camera;
    const p = cavern.deckPointAt(t);
    const look = cavern.deckPointAt(t + 0.08);
    camera.position.copy(p);
    camera.lookAt(look.x, look.y, look.z);
    camera.updateMatrixWorld(true);
    return { ok: true };
  }, 0.08);
  console.log(info);
  await page.waitForTimeout(500);
  const pixels = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const off = document.createElement('canvas');
    off.width = canvas.width; off.height = canvas.height;
    const ctx = off.getContext('2d');
    ctx.drawImage(canvas, 0, 0);
    // sample a grid around where the pond ellipse appeared in the screenshot (~860,345
    // in the 1000x600 CSS viewport; canvas pixel buffer may be scaled by DPR)
    const sx = off.width / 1000, sy = off.height / 600;
    const pts = [[860,345],[855,340],[870,350],[840,335],[880,355]];
    return pts.map(([x,y]) => {
      const d = ctx.getImageData(Math.round(x*sx), Math.round(y*sy), 1, 1).data;
      return [x,y,Array.from(d)];
    });
  });
  console.log(JSON.stringify(pixels, null, 2));
  await page.screenshot({ path: '/tmp/caverns-diag/pixelcheck.png' });
} finally {
  await browser.close();
}
