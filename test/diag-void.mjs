// Diagnostic: screenshot + proper raycast at the reported black-void camera spots
// (walk-mode t=0.08, t=0.15) using the PAGE's own THREE instance (window.THREE) and
// making sure camera.updateMatrixWorld() has actually run before raycasting.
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
  page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ERROR', m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => !!window.__scene && !!window.THREE);

  for (const t of [0.08, 0.15]) {
    const info = await page.evaluate((t) => {
      const THREE = window.THREE;
      const cavern = window.__cavern;
      const camera = window.__camera;
      const scene = window.__scene;
      const p = cavern.deckPointAt(t);
      const look = cavern.deckPointAt(t + 0.08);
      camera.position.copy(p);
      camera.lookAt(look.x, look.y, look.z);
      camera.updateMatrixWorld(true);
      // Proper raycast: use the SAME THREE module instance as the page (window.THREE),
      // through the camera's own projection (screen center), not a hand-built ray.
      const ray = new THREE.Raycaster();
      ray.setFromCamera({ x: 0, y: 0 }, camera);
      const hits = ray.intersectObjects(scene.children, true);
      const firstHits = hits.slice(0, 5).map(h => ({
        dist: h.distance,
        name: h.object.name || h.object.type,
        mat: h.object.material ? (Array.isArray(h.object.material) ? h.object.material.map(m=>m.type) : h.object.material.type) : null,
        visible: h.object.visible,
        point: h.point.toArray(),
      }));
      // Also traverse the whole scene for anything within 8m of the camera that's
      // NOT hit by the raycast (e.g. backface-only, or missing material).
      const nearby = [];
      scene.traverse(obj => {
        if (!obj.isMesh) return;
        if (!obj.geometry?.boundingSphere) obj.geometry?.computeBoundingSphere?.();
        const wp = new THREE.Vector3();
        obj.getWorldPosition(wp);
        const d = wp.distanceTo(camera.position);
        if (d < 8) nearby.push({ name: obj.name || obj.type, dist: d, visible: obj.visible, matSide: obj.material?.side });
      });
      return {
        camPos: camera.position.toArray(),
        camLook: look.toArray(),
        hits: firstHits,
        hitCount: hits.length,
        nearbyCount: nearby.length,
        nearbySample: nearby.slice(0, 10),
      };
    }, t);
    console.log(`--- t=${t} ---`);
    console.log(JSON.stringify(info, null, 2));
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${outDir}/void-t${t}.png` });
  }
} finally {
  await browser.close();
}
