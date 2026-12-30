import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mulberry32 } from '../src/rng.js';
import { makeConcreteWalkway, makeRoughWalkway, buildWalkwayRibbon } from '../src/walkway.js';

function straightPts(n = 10, len = 10) {
  const pts = [];
  for (let i = 0; i < n; i++) pts.push({ x: 0, y: 0, z: (i / (n - 1)) * len });
  return pts;
}

test('concrete walkway tier includes railing geometry, crude tier does not', () => {
  const pts = straightPts();
  const concrete = makeConcreteWalkway(mulberry32(1), pts);
  const rough = makeRoughWalkway(mulberry32(1), pts);
  assert.equal(concrete.userData.walkwayTier, 'finished');
  assert.equal(rough.userData.walkwayTier, 'crude');
  // finished tier: deck + two railing groups = 3 children; crude tier: deck only = 1
  assert.ok(concrete.children.length >= 3, `expected railings in finished tier, got ${concrete.children.length} children`);
  assert.equal(rough.children.length, 1, `expected no railing in crude tier, got ${rough.children.length} children`);
});

test('concrete deck surface is smoother (lower height variance) than crude deck', () => {
  const pts = straightPts(12, 12);
  const concrete = makeConcreteWalkway(mulberry32(2), pts).children[0];
  const rough = makeRoughWalkway(mulberry32(2), pts).children[0];
  const variance = (mesh) => {
    const pos = mesh.geometry.getAttribute('position');
    let ys = [];
    for (let i = 0; i < pos.count; i++) ys.push(pos.getY(i));
    const mean = ys.reduce((a, b) => a + b, 0) / ys.length;
    return ys.reduce((a, y) => a + (y - mean) ** 2, 0) / ys.length;
  };
  const vC = variance(concrete);
  const vR = variance(rough);
  assert.ok(vR > vC, `expected rough-tier height variance (${vR}) > concrete tier (${vC})`);
});

test('different materials distinguish the two tiers', () => {
  const pts = straightPts();
  const concrete = makeConcreteWalkway(mulberry32(3), pts).children[0];
  const rough = makeRoughWalkway(mulberry32(3), pts).children[0];
  assert.notEqual(concrete.material.color.getHex(), rough.material.color.getHex());
});

test('buildWalkwayRibbon rejects too-short paths', () => {
  assert.throws(() => buildWalkwayRibbon([{ x: 0, y: 0, z: 0 }]));
});
