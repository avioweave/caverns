// Run against a served docs/ directory, or pass a deployed demo URL.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://127.0.0.1:8137/';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('requestfailed', request => errors.push(request.url()));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.url());
  });

  // Tap the real destination signal. A scheduled oscillator alone does not
  // prove audio reached the output or that the context was running.
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (destination, ...args) {
      if (destination instanceof AudioDestinationNode) {
        if (!window.analyser) {
          window.analyser = this.context.createAnalyser();
          window.analyser.fftSize = 32768;
        }
        connect.call(this, window.analyser);
      }
      return connect.call(this, destination, ...args);
    };
  });
  const response = await page.goto(url);
  assert.equal(response.status(), 200);
  await page.waitForFunction(() => !!window.__scene);
  assert.match(await page.locator('#stats').textContent(), /flowstone: 1/);
  assert.equal(await page.locator('input[value=walk]').isChecked(), true);
  const start = await page.evaluate(() => window.__camera.position.toArray());
  await page.waitForFunction(z => window.__camera.position.z > z, start[2]);

  for (const [i, button] of (await page.locator('#switches button').all()).entries()) {
    await button.click();
    const active = await page.evaluate(() => {
      const lights = [];
      window.__scene.traverse(o => { if (o.isSpotLight) lights.push(o.intensity > 0); });
      return lights;
    });
    assert.equal(active.length, 6);
    assert.deepEqual(active, active.map((_, j) => Math.floor(j / 3) !== i));
    await button.click();
  }

  const keys = page.locator('#organKeys button');
  assert.equal(await keys.count(), 8);
  await page.evaluate(() => {
    document.querySelector('#organKeys').addEventListener('click', () => {
      window.flash = 0;
      function observe() {
        window.__scene.traverse(o => {
          if (o.userData.tuned) window.flash = Math.max(window.flash, o.material.emissive.r);
        });
        if (!window.flash) requestAnimationFrame(observe);
      }
      requestAnimationFrame(observe);
      window.audio = new Promise(resolve => setTimeout(() => {
        const analyser = window.analyser;
        if (!analyser) return resolve(null);
        const samples = new Float32Array(analyser.fftSize);
        const spectrum = new Float32Array(analyser.frequencyBinCount);
        analyser.getFloatTimeDomainData(samples);
        analyser.getFloatFrequencyData(spectrum);
        const bin = spectrum.indexOf(Math.max(...spectrum));
        resolve({
          peak: Math.max(...samples.map(Math.abs)),
          hz: bin * analyser.context.sampleRate / analyser.fftSize,
          state: analyser.context.state,
        });
      }, 350));
    }, { once: true });
  });
  await keys.first().click();
  const audio = await page.evaluate(() => window.audio);
  assert.equal(audio?.state, 'running');
  assert.ok(audio.peak > 0.01 && audio.peak < 1);
  assert.ok(Math.abs(audio.hz - 261.63) < 2);
  await page.waitForFunction(() => window.flash > 0);
  assert.ok(await page.locator('input[value=organ]').isChecked());
  await page.locator('input[value=orbit]').check();
  assert.ok(await page.evaluate(() => window.__controls.enabled));

  // Free walk/look camera: WASD should move the camera even without pointer lock
  // (mouse-look needs the lock; movement itself doesn't, and this test runs headless
  // without granting pointer lock permission).
  await page.locator('input[value=free]').check();
  assert.ok(await page.locator('input[value=free]').isChecked());
  const beforeFree = await page.evaluate(() => window.__camera.position.toArray());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyW');
  const afterFree = await page.evaluate(() => window.__camera.position.toArray());
  assert.ok(
    Math.hypot(afterFree[0] - beforeFree[0], afterFree[2] - beforeFree[2]) > 0.05,
    'expected WASD to move the free camera'
  );

  // Gift shop: the entryway interior should expose the real fixture set.
  const fixtureCount = await page.evaluate(() => {
    let shop = null;
    window.__scene.traverse(o => { if (o.userData?.giftShop) shop = o.userData.giftShop; });
    return shop ? Object.keys(shop.userData.fixtures).length : 0;
  });
  assert.ok(fixtureCount >= 6, `expected the gift shop fixture set, got ${fixtureCount}`);

  await page.locator('#newSeed').click();
  assert.match(await page.locator('#seedInput').inputValue(), /^seed-/);
  await page.locator('#regen').click();
  assert.equal(await keys.count(), 8);
  await page.setViewportSize({ width: 390, height: 844 });
  const canvas = await page.locator('canvas').boundingBox();
  const stats = await page.locator('#stats').boundingBox();
  const heading = await page.locator('h1').boundingBox();
  assert.ok(canvas.width >= 380 && canvas.height > 300);
  assert.ok(stats.y > heading.y + heading.height);
  assert.deepEqual(errors, []);
  console.log(url, browser.version(), audio, 'passed');
} finally {
  await browser.close();
}
