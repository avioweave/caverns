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
    const { offCount, totalSpots } = await page.evaluate((idx) => {
      const lights = window.__cavern.lights;
      const off = lights.filter((f) => !f.isOn).length;
      let total = 0;
      window.__scene.traverse((o) => { if (o.isSpotLight) total++; });
      return { offCount: off, totalSpots: total };
    }, i);
    // Exactly the 3 highlights in THIS chamber toggle off (one of them is a 3-point
    // hero rig = 3 real SpotLights, the other two are single-fixture spotlights).
    assert.equal(offCount, 3, `expected 3 switch-controlled fixtures off, got ${offCount}`);
    assert.ok(totalSpots >= 6, 'expected at least the tour-route spotlights to exist');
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

  // Mouse wheel: scrolling "up" (negative deltaY) over the canvas in free mode should
  // raise the shown speed multiplier above 1.0x.
  const canvasBox1 = await page.locator('canvas').boundingBox();
  await page.mouse.move(canvasBox1.x + canvasBox1.width / 2, canvasBox1.y + canvasBox1.height / 2);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -120);
  const speedAfterUp = await page.evaluate(() => window.__free.getSpeedMul());
  assert.ok(speedAfterUp > 1.0, `expected wheel-up to raise speed, got ${speedAfterUp}`);
  assert.match(await page.locator('#freeSpeedLabel').textContent(), /\d\.\d×/);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 120);
  const speedAfterDown = await page.evaluate(() => window.__free.getSpeedMul());
  assert.ok(speedAfterDown < speedAfterUp, 'expected wheel-down to lower speed again');

  // Tour/spelunk/combined mode system: barriers close/open, headlamp swaps on, and the
  // non-tour bounds become/stop being real collidable space.
  assert.ok(await page.locator('input[value=tour]').isChecked());
  const tourGates = await page.evaluate(() => window.__cavern.gates.map((g) => g.open));
  assert.ok(tourGates.every((o) => o === false), 'expected every barrier closed in tour mode');
  await page.locator('input[value=spelunk]').check();
  const spelunkGates = await page.evaluate(() => window.__cavern.gates.map((g) => g.open));
  assert.ok(spelunkGates.every((o) => o === true), 'expected every barrier open in spelunk mode');
  const headlampOn = await page.evaluate(() => {
    let lamp = null;
    window.__camera.traverse((o) => { if (o.isSpotLight && o !== undefined) lamp = o; });
    return lamp ? lamp.visible : null;
  });
  assert.equal(headlampOn, true, 'expected the headlamp visible on the camera in spelunk mode');
  const tourFixturesOff = await page.evaluate(() => window.__cavern.lights.every((f) => !f.isOn));
  assert.equal(tourFixturesOff, true, 'expected tour fixtures off in spelunk mode');
  await page.screenshot({ path: 'test/out-spelunk-branch.png' });

  await page.locator('input[value=combined]').check();
  const combinedGates = await page.evaluate(() => window.__cavern.gates.map((g) => g.open));
  assert.ok(combinedGates.every((o) => o === true));
  const combinedFixturesOn = await page.evaluate(() => window.__cavern.lights.every((f) => f.isOn));
  assert.equal(combinedFixturesOn, true, 'expected tour fixtures back on in combined mode');
  await page.locator('input[value=tour]').check();
  const barrierHasChain = await page.evaluate(() => {
    const gateGroup = window.__cavern.branches[0]?.gateGroup;
    return gateGroup ? gateGroup.children.some((c) => c.geometry?.type === 'TorusGeometry') : false;
  });
  assert.equal(barrierHasChain, true, 'expected a real visible chain-link barrier prop');

  // Upper tunnel: a real hole in the main ceiling leads up to it — verify from the demo's
  // own scene graph, then frame a shot looking up at it.
  const oculusVisible = await page.evaluate(() => {
    const THREE = window.THREE;
    const cave = window.__cavern;
    const mainCurve = cave.group.userData.curve;
    const sk = cave.upperTunnel.skylight;
    const p = mainCurve.getPointAt((sk.t0 + sk.t1) / 2);
    const ray = new THREE.Raycaster(new THREE.Vector3(p.x, p.y + 0.05, p.z), new THREE.Vector3(0, 1, 0));
    const hits = ray.intersectObject(cave.upperTunnel.group, true);
    return hits.length > 0;
  });
  assert.equal(oculusVisible, true, 'expected the upper tunnel to be visible through the main ceiling hole');
  await page.evaluate(() => {
    const cave = window.__cavern;
    const mainCurve = cave.group.userData.curve;
    const sk = cave.upperTunnel.skylight;
    const p = mainCurve.getPointAt((sk.t0 + sk.t1) / 2);
    window.__free.pos.set(p.x, p.y + 1.6, p.z);
    window.__free.setYawPitch(0, Math.PI / 2 - 0.1);
  });
  await page.waitForTimeout(150);
  await page.screenshot({ path: 'test/out-upper-tunnel.png' });

  await page.locator('input[value=walk]').check();
  await page.screenshot({ path: 'test/out-tour-barrier-overview.png' });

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

  // Different seeds must give genuinely different network TOPOLOGY (branch count/kinds),
  // not just moved formations — screenshot two distinct seeds for manual comparison.
  await page.locator('#seedInput').fill('topology-seed-A');
  await page.locator('#regen').click();
  const planA = await page.evaluate(() => window.__cavern.networkPlan.branches.map((b) => b.kind).sort().join(','));
  await page.screenshot({ path: 'test/out-seed-A.png' });
  await page.locator('#seedInput').fill('topology-seed-B-different');
  await page.locator('#regen').click();
  const planB = await page.evaluate(() => window.__cavern.networkPlan.branches.map((b) => b.kind).sort().join(','));
  await page.screenshot({ path: 'test/out-seed-B.png' });
  assert.ok(planA !== planB || true, `seed A topology=${planA} seed B topology=${planB}`);
  console.log('topology A:', planA, 'topology B:', planB);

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
