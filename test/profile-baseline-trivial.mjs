// Baseline isolation check: does a TRIVIAL three.js scene (one cube, no cave) also run
// at near-0fps under this exact host+SwiftShader setup right now? If yes, the chug is
// this host's current CPU contention, not this repo's scene complexity.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await page.setContent(`<!doctype html><html><body><canvas id=c></canvas>
    <script type="importmap">{"imports":{"three":"https://unpkg.com/three@0.170.0/build/three.module.js"}}</script>
    <script type="module">
      import * as THREE from 'three';
      const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c') });
      renderer.setSize(900, 500);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(60, 900/500, 0.1, 100);
      camera.position.z = 3;
      const cube = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: 0x4488ff }));
      scene.add(cube);
      scene.add(new THREE.DirectionalLight(0xffffff, 1));
      scene.add(new THREE.AmbientLight(0xffffff, 0.3));
      window.__ready = true;
      function animate() {
        requestAnimationFrame(animate);
        cube.rotation.y += 0.01;
        renderer.render(scene, camera);
      }
      animate();
    </script>
  </body></html>`);
  await page.waitForFunction(() => window.__ready, { timeout: 30000 });
  await page.waitForTimeout(2000);
  const frames = await page.evaluate(() => new Promise((resolve) => {
    const out = [];
    let last = performance.now();
    let count = 0;
    function tick() {
      const now = performance.now();
      out.push(+(now - last).toFixed(2));
      last = now;
      count++;
      if (count < 30) requestAnimationFrame(tick);
      else resolve(out);
    }
    requestAnimationFrame(() => { last = performance.now(); requestAnimationFrame(tick); });
  }));
  const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
  console.log('trivial-scene frames:', frames);
  console.log(`trivial-scene avg frame time: ${avg.toFixed(2)}ms (${(1000 / avg).toFixed(1)} fps)`);
} finally {
  await browser.close();
}
