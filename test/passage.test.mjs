import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mulberry32 } from '../src/rng.js';
import { buildPassageGeometry, defaultPassageRadiusFn, makePassage } from '../src/passage.js';

function straightPath(n = 6, len = 20) {
  const pts = [];
  for (let i = 0; i < n; i++) pts.push(new THREE.Vector3(0, 0, (i / (n - 1)) * len));
  return pts;
}

test('buildPassageGeometry requires at least 2 points', () => {
  assert.throws(() => buildPassageGeometry(mulberry32(1), [new THREE.Vector3()]));
});

test('passage geometry has expected ring topology (verts, indices)', () => {
  const { geometry } = buildPassageGeometry(mulberry32(1), straightPath(), {
    tubularSegments: 20,
    radialSegments: 8,
  });
  const pos = geometry.getAttribute('position');
  assert.equal(pos.count, 21 * 9); // (tubularSegments+1) * (radialSegments+1)
  assert.equal(geometry.index.count, 20 * 8 * 6);
});

test('defaultPassageRadiusFn widens at the two chamber centers vs. the ends', () => {
  const rStart = defaultPassageRadiusFn(0.02);
  const rChamberA = defaultPassageRadiusFn(0.28);
  const rChamberB = defaultPassageRadiusFn(0.72);
  assert.ok(rChamberA > rStart, 'chamber A should be wider than the passage start');
  assert.ok(rChamberB > rStart, 'chamber B should be wider than the passage start');
});

test('makePassage returns a mesh with a reusable curve for formation placement', () => {
  const mesh = makePassage(mulberry32(2), straightPath());
  assert.ok(mesh.userData.curve instanceof THREE.CatmullRomCurve3);
  const p = mesh.userData.curve.getPointAt(0.5);
  assert.ok(p instanceof THREE.Vector3);
});

test('passage geometry is deterministic for a given seed', () => {
  const g1 = buildPassageGeometry(mulberry32(10), straightPath()).geometry;
  const g2 = buildPassageGeometry(mulberry32(10), straightPath()).geometry;
  assert.deepEqual(Array.from(g1.getAttribute('position').array), Array.from(g2.getAttribute('position').array));
});
