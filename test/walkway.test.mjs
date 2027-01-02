import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mulberry32 } from '../src/rng.js';
import { makeConcreteWalkway, makeRoughWalkway, buildWalkwayRibbon, buildWalkwayEdgeSkirt, makeWalkwayEdgeSkirt } from '../src/walkway.js';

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
  // finished tier: deck + two railing groups + an edge skirt = 4 children; crude tier:
  // deck + an edge skirt (no railing) = 2 children. Neither tier's deck mesh itself
  // (children[0]) counts as a railing — assert that directly rather than just a total.
  assert.ok(concrete.children.length >= 3, `expected railings in finished tier, got ${concrete.children.length} children`);
  const roughHasRailing = rough.children.some((c) => c.geometry?.type === 'BoxGeometry');
  assert.equal(roughHasRailing, false, 'expected no railing post geometry in crude tier');
  assert.equal(rough.children[0].userData.walkwayTier, 'crude', 'expected the deck mesh first');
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

test('buildWalkwayEdgeSkirt drops from deck height toward floor height, both sides', () => {
  const pts = straightPts(10, 10);
  const leftGeom = buildWalkwayEdgeSkirt(pts, -1, { width: 1.8, outset: 0.4, drop: 0.22, rand: mulberry32(7) });
  const rightGeom = buildWalkwayEdgeSkirt(pts, 1, { width: 1.8, outset: 0.4, drop: 0.22, rand: mulberry32(7) });
  for (const geom of [leftGeom, rightGeom]) {
    const pos = geom.getAttribute('position');
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) { minY = Math.min(minY, pos.getY(i)); maxY = Math.max(maxY, pos.getY(i)); }
    assert.ok(maxY - minY > 0.1, `expected a real drop across the skirt, got range ${maxY - minY}`);
    assert.ok(minY < 0, 'expected the outer edge to drop below the path (y=0)');
  }
  // side=-1 and side=1 must land on opposite sides of the straight path (along +z)
  const leftX = leftGeom.getAttribute('position').getX(leftGeom.getAttribute('position').count - 1);
  const rightX = rightGeom.getAttribute('position').getX(rightGeom.getAttribute('position').count - 1);
  assert.ok(Math.sign(leftX) !== Math.sign(rightX), `expected opposite-side offsets, got left=${leftX} right=${rightX}`);
});

test('makeWalkwayEdgeSkirt builds both sides as a real mesh group', () => {
  const pts = straightPts();
  const skirt = makeWalkwayEdgeSkirt(pts, { rand: mulberry32(8) });
  assert.equal(skirt.userData.walkwayEdgeSkirt, true);
  assert.equal(skirt.children.length, 2);
});

test('applyWearVertexColors darkens deck edges vs. center', () => {
  const pts = straightPts(12, 12);
  const concrete = makeConcreteWalkway(mulberry32(9), pts).children[0];
  const colors = concrete.geometry.getAttribute('color');
  const uv = concrete.geometry.getAttribute('uv');
  assert.ok(colors, 'expected vertex colors on the deck');
  let centerSum = 0, centerN = 0, edgeSum = 0, edgeN = 0;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    if (Math.abs(u - 0.5) < 0.05) { centerSum += colors.getX(i); centerN++; }
    if (Math.abs(u - 0.5) > 0.45) { edgeSum += colors.getX(i); edgeN++; }
  }
  assert.ok(centerN > 0 && edgeN > 0, 'expected both center and edge samples');
  assert.ok(edgeSum / edgeN < centerSum / centerN, 'expected edges darker (dirtier) than the walked center');
});
