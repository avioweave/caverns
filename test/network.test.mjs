import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { generateCavern, planNetwork, mulberry32 } from '../src/index.js';

test('planNetwork gives 1-3 branches and avoids reserved t-positions', () => {
  for (const seed of [1, 2, 3, 4, 5, 99]) {
    const plan = planNetwork(mulberry32(seed), { reservedT: [0.74] });
    assert.ok(plan.branches.length >= 1 && plan.branches.length <= 3);
    for (const b of plan.branches) {
      assert.ok(Math.abs(b.t - 0.74) > 0.09, `branch t=${b.t} too close to reserved organ branch`);
      assert.ok(['deadend', 'chamber', 'loop'].includes(b.kind));
    }
    assert.ok(plan.upperTunnel.t > 0.2 && plan.upperTunnel.t < 0.7);
  }
});

test('different seeds produce genuinely different network TOPOLOGY, not just formation scatter', () => {
  const plans = ['skyline-1', 'alpha', 'beta', 'seed-42', 'luray-demo'].map(
    (s) => generateCavern(s, { length: 46, formationCount: 10 }).networkPlan
  );
  const signatures = plans.map((p) => JSON.stringify({
    n: p.branches.length,
    kinds: p.branches.map((b) => b.kind).sort(),
    ts: p.branches.map((b) => Math.round(b.t * 100)).sort((a, b) => a - b),
    upperT: Math.round(p.upperTunnel.t * 100),
  }));
  assert.ok(new Set(signatures).size >= 3, `expected real topology variety across seeds, got ${signatures.join(' | ')}`);
});

test('every branch gets a real distinct curve, not the same shape reused', () => {
  const cave = generateCavern('topology-check', { length: 46, formationCount: 10 });
  assert.ok(cave.branches.length >= 1);
  const midpoints = cave.branches.map((b) => b.bound.curve.getPointAt(0.5));
  const keys = midpoints.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`);
  assert.equal(new Set(keys).size, keys.length, 'expected every branch midpoint at a distinct world position');
});

test('the upper tunnel is a real separate passage reached through a genuine hole in the main ceiling', () => {
  const cave = generateCavern('oculus-check', { length: 46, formationCount: 10 });
  const mainPassage = cave.group.children.find((c) => c.userData.curve);
  assert.ok(mainPassage, 'expected to find the main passage mesh');
  const sk = cave.upperTunnel.skylight;
  const mainCurve = cave.group.userData.curve;
  const p = mainCurve.getPointAt(sk.t0 <= 0 ? 0.001 : (sk.t0 + sk.t1) / 2);
  // A ray straight up from the passage centerline at the skylight's t must NOT hit the
  // main passage mesh (the hole is real geometry absence), but must hit something from
  // the upper tunnel group above it.
  const ray = new THREE.Raycaster(p.clone().setY(p.y + 0.05), new THREE.Vector3(0, 1, 0));
  const mainHits = ray.intersectObject(mainPassage, false);
  assert.equal(mainHits.length, 0, 'expected no hit on the main tube through its own skylight hole');
  const upperHits = ray.intersectObject(cave.upperTunnel.group, true);
  assert.ok(upperHits.length > 0, 'expected the upper tunnel/shaft geometry to be hit looking straight up through the hole');
  // Real content up there, not an empty tube: formations + a fixture.
  assert.ok(cave.upperTunnel.formations.length >= 5);
});

test('setMode gates branches/upper-tunnel behind closed barriers in tour mode, opens them otherwise', () => {
  const cave = generateCavern('mode-check', { length: 46, formationCount: 10 });
  assert.equal(cave.getMode(), 'tour');
  for (const gate of cave.gates) assert.equal(gate.open, false);
  cave.setMode('spelunk');
  for (const gate of cave.gates) assert.equal(gate.open, true);
  // Spelunk mode drops the developed route's own fixtures (headlamp-only convention).
  assert.ok(cave.lights.every((f) => f.isOn === false));
  assert.ok(cave.heroRigs.every((r) => r.isOn === false));
  cave.setMode('combined');
  for (const gate of cave.gates) assert.equal(gate.open, true);
  assert.ok(cave.lights.every((f) => f.isOn === true));
  cave.setMode('tour');
  for (const gate of cave.gates) assert.equal(gate.open, false);
  assert.ok(cave.lights.every((f) => f.isOn === true));
});

test('non-main bounds are flagged not tour-accessible; main/organ/entryway are', () => {
  const cave = generateCavern('bounds-check', { length: 46, formationCount: 10 });
  const main = cave.bounds.find((b) => b.label === 'main');
  const organCorridor = cave.bounds.find((b) => b.label === 'organ-corridor');
  const organChamber = cave.bounds.find((b) => b.label === 'organ-chamber');
  const entryway = cave.bounds.find((b) => b.label === 'entryway');
  assert.ok(main.tourAccessible && organCorridor.tourAccessible && organChamber.tourAccessible && entryway.tourAccessible);
  const gated = cave.bounds.filter((b) => b.tourAccessible === false);
  assert.ok(gated.length >= cave.branches.length + 2, 'expected every branch + upper tunnel + shaft to be gated');
});

test('barrier gate is a real, visible 3D prop (posts + chain + sign), not an invisible wall', () => {
  const cave = generateCavern('barrier-check', { length: 46, formationCount: 10 });
  const gateGroup = cave.branches[0].gateGroup;
  assert.ok(gateGroup.children.length >= 4, 'expected posts + chain links + sign as real child meshes');
  const hasChain = gateGroup.children.some((c) => c.geometry?.type === 'TorusGeometry');
  assert.ok(hasChain, 'expected chain-link geometry in the barrier prop');
});
