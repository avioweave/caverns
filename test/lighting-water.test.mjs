import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mulberry32 } from '../src/rng.js';
import { makeCaveLight, makeLightSwitch, wireSwitchToFixtures } from '../src/lighting.js';
import { makeStillPond, makePressurizedSeep } from '../src/water.js';

test('cave light fixture toggles intensity via setOn', () => {
  const fixture = makeCaveLight(mulberry32(1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 0), { intensity: 9 });
  assert.equal(fixture.light.intensity, 9);
  fixture.setOn(false);
  assert.equal(fixture.light.intensity, 0);
  fixture.setOn(true);
  assert.equal(fixture.light.intensity, 9);
});

test('light switch toggle moves the lever and flips isOn', () => {
  let calls = [];
  const sw = makeLightSwitch(new THREE.Vector3(), { onToggle: (on) => calls.push(on) });
  assert.equal(sw.isOn, true);
  sw.toggle();
  assert.equal(sw.isOn, false);
  assert.deepEqual(calls, [false]);
  sw.toggle();
  assert.deepEqual(calls, [false, true]);
});

test('wireSwitchToFixtures drives every fixture in lockstep', () => {
  const rand = mulberry32(2);
  const f1 = makeCaveLight(rand, new THREE.Vector3(0, 1, 0), new THREE.Vector3());
  const f2 = makeCaveLight(rand, new THREE.Vector3(1, 1, 0), new THREE.Vector3());
  const sw = wireSwitchToFixtures(new THREE.Vector3(), [f1, f2]);
  sw.toggle();
  assert.equal(f1.isOn, false);
  assert.equal(f2.isOn, false);
  assert.equal(f1.light.intensity, 0);
  assert.equal(f2.light.intensity, 0);
});

test('still pond is a real reflective surface with a flowing ripple animation', () => {
  const pond = makeStillPond(2);
  assert.equal(pond.userData.waterType, 'still-pond');
  assert.equal(typeof pond.userData.update, 'function');
  assert.ok(pond.isReflector, 'the still pond should be a real mirror, not a flat colored disc');
  pond.userData.update(1.5);
  assert.equal(pond.material.uniforms.time.value, 1.5);
});

test('pressurized seep has a continuous bounded update, never growing unbounded (no eruption cycle)', () => {
  const seep = makePressurizedSeep({ radius: 0.4 });
  assert.equal(seep.userData.waterType, 'pressurized-seep');
  assert.equal(typeof seep.userData.update, 'function');
  const scales = [];
  for (let t = 0; t < 20; t += 0.5) {
    seep.userData.update(t);
    scales.push(seep.userData.domeMesh.scale.y);
  }
  const max = Math.max(...scales);
  const min = Math.min(...scales);
  assert.ok(max - min < 0.2, `expected bounded wobble, got range ${max - min}`);
  assert.ok(scales.every((s) => s > 0.5 && s < 1.5), 'scale should stay near 1, no runaway growth');
});
