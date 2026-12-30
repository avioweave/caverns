import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mulberry32 } from '../src/rng.js';
import {
  buildSpikeGeometry,
  buildColumnGeometry,
  makeStalactite,
  makeStalagmite,
  makeColumn,
  naturalFormationMaterial,
  touchPolishedMaterial,
} from '../src/formations.js';

test('buildSpikeGeometry produces a non-degenerate, bounded mesh', () => {
  const geom = buildSpikeGeometry(mulberry32(1), { height: 1.4, baseRadius: 0.2, tipRadius: 0.02 });
  const pos = geom.getAttribute('position');
  assert.ok(pos.count > 50, 'expected a reasonable vertex count');
  geom.computeBoundingBox();
  const size = new THREE.Vector3();
  geom.boundingBox.getSize(size);
  assert.ok(size.y > 1.0 && size.y < 2.0, `unexpected height extent: ${size.y}`);
  assert.ok(size.x > 0 && size.z > 0, 'expected non-zero cross-section extent');
});

test('spike tapers: base ring radius > tip ring radius', () => {
  const geom = buildSpikeGeometry(mulberry32(2), { height: 1, baseRadius: 0.3, tipRadius: 0.02, rings: 10 });
  const pos = geom.getAttribute('position');
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    minY = Math.min(minY, pos.getY(i));
    maxY = Math.max(maxY, pos.getY(i));
  }
  const radiusAtY = (targetY) => {
    let bestDist = Infinity, r = 0;
    for (let i = 0; i < pos.count; i++) {
      const dist = Math.abs(pos.getY(i) - targetY);
      if (dist < bestDist) {
        bestDist = dist;
        r = Math.hypot(pos.getX(i), pos.getZ(i));
      }
    }
    return r;
  };
  const baseR = radiusAtY(minY);
  const tipR = radiusAtY(maxY);
  assert.ok(baseR > tipR, `expected base radius (${baseR}) > tip radius (${tipR})`);
});

test('same seed produces identical geometry (determinism)', () => {
  const g1 = buildSpikeGeometry(mulberry32(99), { height: 1.2 });
  const g2 = buildSpikeGeometry(mulberry32(99), { height: 1.2 });
  assert.deepEqual(Array.from(g1.getAttribute('position').array), Array.from(g2.getAttribute('position').array));
});

test('different seeds produce different geometry', () => {
  const g1 = buildSpikeGeometry(mulberry32(1), { height: 1.2 });
  const g2 = buildSpikeGeometry(mulberry32(2), { height: 1.2 });
  assert.notDeepEqual(Array.from(g1.getAttribute('position').array), Array.from(g2.getAttribute('position').array));
});

test('column geometry has a waist narrower than both ends', () => {
  const geom = buildColumnGeometry(mulberry32(5), {
    height: 2, topRadius: 0.2, waistRadius: 0.08, bottomRadius: 0.25, waistAt: 0.5, rings: 10,
  });
  const pos = geom.getAttribute('position');
  const ringCountVerts = 13; // radialSegments(12)+1
  const radiusAtRing = (ring) => {
    let sum = 0, n = 0;
    for (let s = 0; s <= 12; s++) {
      const idx = ring * ringCountVerts + s;
      sum += Math.hypot(pos.getX(idx), pos.getZ(idx));
      n++;
    }
    return sum / n;
  };
  const rings = 10;
  const bottom = radiusAtRing(0);
  const waist = radiusAtRing(Math.round(rings * 0.5));
  const top = radiusAtRing(rings);
  assert.ok(waist < bottom && waist < top, `expected waist (${waist}) narrower than bottom (${bottom}) and top (${top})`);
});

test('makeStalactite flips to hang apex-down from its attachment point', () => {
  const mesh = makeStalactite(mulberry32(3), { height: 1 });
  assert.equal(mesh.rotation.x, Math.PI);
  assert.equal(mesh.userData.formationType, 'stalactite');
});

test('makeStalagmite stands apex-up (no flip)', () => {
  const mesh = makeStalagmite(mulberry32(3), { height: 1 });
  assert.equal(mesh.rotation.x, 0);
  assert.equal(mesh.userData.formationType, 'stalagmite');
});

test('touch-polished flag swaps material and is distinguishable from natural', () => {
  const natural = makeStalagmite(mulberry32(4), { height: 1, touchPolished: false });
  const polished = makeStalagmite(mulberry32(4), { height: 1, touchPolished: true });
  assert.equal(natural.userData.touchPolished, false);
  assert.equal(polished.userData.touchPolished, true);
  assert.notEqual(natural.material.color.getHex(), polished.material.color.getHex());
  assert.ok(polished.material.roughness < natural.material.roughness, 'touch-polished should be shinier (lower roughness)');
});

test('naturalFormationMaterial and touchPolishedMaterial differ', () => {
  const a = naturalFormationMaterial();
  const b = touchPolishedMaterial();
  assert.notEqual(a.color.getHex(), b.color.getHex());
});

test('makeColumn spans floor-to-ceiling height passed in', () => {
  const mesh = makeColumn(mulberry32(6), { height: 2.4 });
  mesh.geometry.computeBoundingBox();
  const size = new THREE.Vector3();
  mesh.geometry.boundingBox.getSize(size);
  assert.ok(Math.abs(size.y - 2.4) < 0.01);
});
