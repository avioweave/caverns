import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  generateCavern, makeFlowstone, makeDrapery, mulberry32, touchPolishedMaterial,
  buildSpikeGeometry, buildColumnGeometry, buildPassageGeometry,
} from '../src/index.js';

const cave = generateCavern('skyline-1', { formationCount: 26 });
cave.group.updateMatrixWorld(true);
const curve = cave.group.userData.curve;
// Lateral offset relative to the curve's OWN local tangent at parameter t — mirrors the
// production acrossAt(t) exactly, which is required now that the route actually bends
// in plan instead of following one fixed global direction.
const lateralAt = (caveObj) => (p, t) => p.clone().sub(caveObj.group.userData.curve.getPointAt(t)).dot(caveObj.acrossAt(t));
const lateral = lateralAt(cave);

test('Pages uses the same source as the library', () => {
  for (const file of readdirSync(new URL('../src/', import.meta.url))) {
    const read = dir => readFileSync(new URL(`../${dir}/${file}`, import.meta.url), 'utf8');
    assert.equal(read('docs/src'), read('src'), file);
  }
});

test('flowstone flares at the foot and drapery has folds and a scalloped hem', () => {
  const flow = makeFlowstone(mulberry32(1));
  const curtain = makeDrapery(mulberry32(1));
  const row = (mesh, v) => {
    const { position, uv } = mesh.geometry.attributes;
    return Array.from({ length: position.count }, (_, i) => i)
      .filter(i => uv.getY(i) === v).map(i => new THREE.Vector3().fromBufferAttribute(position, i));
  };
  const depth = points => Math.max(...points.map(p => p.z));
  assert.ok(depth(row(flow, 0)) > depth(row(flow, 1)) * 3);
  const hem = row(curtain, 0);
  assert.ok(hem.filter((p, i) => p.z * hem[i - 1]?.z < 0).length >= 8);
  const heights = hem.map(p => p.y);
  assert.ok(Math.max(...heights) - Math.min(...heights) > 0.4);
  for (const mesh of [flow, curtain]) {
    assert.equal(mesh.material.side, THREE.DoubleSide);
    assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite));
  }
});

test('ring seams close and passage faces point inward', () => {
  const rand = mulberry32(4);
  const path = [new THREE.Vector3(), new THREE.Vector3(0, 0, 10)];
  const tube = buildPassageGeometry(rand, path).geometry;
  for (const [geometry, segments] of [[tube, 16], [buildSpikeGeometry(rand), 10], [buildColumnGeometry(rand), 12]]) {
    const { position, normal } = geometry.attributes;
    // buildSpikeGeometry/buildColumnGeometry now close their ends with a fan cap (the
    // open-face fix), which appends two extra centroid vertices after the ring-stack —
    // scope this seam check to the original ring grid (ringGridVertexCount), not the
    // post-cap position.count, so it keeps checking exactly what it always checked.
    const gridCount = geometry.userData.ringGridVertexCount ?? position.count;
    for (let i = 0; i + segments < gridCount; i += segments + 1) {
      const p = new THREE.Vector3().fromBufferAttribute(position, i);
      assert.deepEqual(p, new THREE.Vector3().fromBufferAttribute(position, i + segments));
      if (geometry === tube) {
        p.z = 0;
        assert.ok(p.dot(new THREE.Vector3().fromBufferAttribute(normal, i)) < 0);
      }
    }
  }
});

test('the main route actually curves in plan (not one straight line)', () => {
  // A straight path has zero perpendicular deviation from the chord between its ends.
  // The new S-bend route must deviate meaningfully partway through.
  const start = curve.getPointAt(0);
  const end = curve.getPointAt(1);
  const chord = end.clone().sub(start);
  chord.y = 0;
  const chordLen = chord.length();
  chord.normalize();
  const mid = curve.getPointAt(0.5).clone().sub(start);
  mid.y = 0;
  const along = mid.dot(chord);
  const perp = Math.sqrt(Math.max(0, mid.lengthSq() - along * along));
  assert.ok(perp > 1.0, `expected a real lateral bend, got perp=${perp} over chord=${chordLen}`);
});

test('seeded layouts honor the count and give one actual polished stalagmite within reach', () => {
  for (const n of [0, 1, 5, 22, 26]) {
    const c = generateCavern(n, { length: 30, formationCount: n });
    const { formations } = c;
    assert.equal(formations.length, n);
    if (n >= 5) assert.deepEqual(new Set(formations.map(m => m.userData.formationType)),
      new Set(['stalagmite', 'stalactite', 'column', 'flowstone', 'drapery']));
    const polished = formations.filter(m => m.userData.touchPolished);
    assert.equal(polished.length, n ? 1 : 0);
    if (!n) continue;
    const [m] = polished;
    assert.equal(m.userData.formationType, 'stalagmite');
    assert.equal(m.material.roughness, touchPolishedMaterial().roughness);
    assert.ok(m.userData.t > 0.5 && m.userData.t < 0.85);
    const lat = lateralAt(c)(m.position, m.userData.t);
    assert.ok(Math.abs(lat) > 1 && Math.abs(lat) < 1.5, `lateral=${lat}`);
  }
});

test('ceilings meet the tops of columns and stalactites along the main route', () => {
  const passage = cave.group.children.find(c => c.userData.curve);
  const hanging = cave.formations.filter(f => ['column', 'stalactite'].includes(f.userData.formationType));
  for (const m of hanging) {
    const { x, z } = m.position;
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 10, z), new THREE.Vector3(0, -1, 0));
    const top = ray.intersectObject(passage)[0].point;
    const bounds = new THREE.Box3().setFromObject(m);
    assert.ok(bounds.max.y >= top.y && bounds.min.y < top.y);
  }
});

test('every organ note hangs from its own point on the dedicated chamber ceiling', () => {
  const domeMesh = cave.organ.chamber.domeMesh;
  const notes = cave.organ.notes;
  // Distinct positions: no two notes share the same (x,z) — "scattered", not a row.
  const xz = notes.map(n => `${n.position.x.toFixed(2)},${n.position.z.toFixed(2)}`);
  assert.equal(new Set(xz).size, notes.length, 'expected every note at a distinct position');
  for (const n of notes) {
    const world = n.stalactite.getWorldPosition(new THREE.Vector3());
    const ray = new THREE.Raycaster(new THREE.Vector3(world.x, world.y + 10, world.z), new THREE.Vector3(0, -1, 0));
    const hits = ray.intersectObject(domeMesh);
    assert.ok(hits.length > 0, 'expected the chamber dome directly above each note');
    const top = hits[0].point;
    const bounds = new THREE.Box3().setFromObject(n.stalactite);
    assert.ok(bounds.max.y >= top.y - 0.05, `stalactite top ${bounds.max.y} should reach near ceiling ${top.y}`);
  }
  // Genuinely large room, not a widened bit of the main tube.
  assert.ok(cave.organ.chamber.radius >= 3.5);
});

test('both decks face up and meet once, each following its own local cross-section', () => {
  const decks = Object.values(cave.walkway).map(group => group.children[0]);
  const mid = cave.deckPointAt(0.5);
  const along = cave.group.userData.acrossAt(0.5).clone();
  along.set(-along.z, 0, along.x); // rotate 90°: local forward direction at t=0.5
  for (const [i, deck] of decks.entries()) {
    const { normal, position } = deck.geometry.attributes;
    const distances = [];
    // The deck geometry now also includes a closed underside + side walls (the
    // open-face fix) whose normals legitimately point down/sideways — scope this
    // "faces up" check to the original top-surface vertices only.
    const topCount = deck.geometry.userData.topVertexCount ?? position.count;
    for (let j = 0; j < topCount; j++) {
      assert.ok(normal.getY(j) > 0);
      const p = new THREE.Vector3().fromBufferAttribute(position, j);
      distances.push(p.clone().sub(mid).dot(along));
    }
    assert.ok(Math.abs(i ? Math.min(...distances) : Math.max(...distances)) < 0.25);
  }
});

test('water clears both decks and the rock beneath it throughout the ripple', () => {
  const [pond, seep] = cave.waterFeatures;
  const rock = cave.group.children.filter(c => c.geometry?.type === 'LatheGeometry');
  assert.equal(rock.length, 2);
  for (const [i, surface] of [pond, seep.children[0]].entries()) {
    const feature = cave.waterFeatures[i];
    const radius = surface.geometry.parameters.radius;
    const lat = lateral(feature.position, feature.userData.t);
    assert.ok(Math.abs(lat) - radius > 0.5, `lateral=${lat} radius=${radius}`);
    rock[i].updateMatrixWorld();
    const center = feature.position.clone();
    center.y += 1;
    const down = new THREE.Raycaster(center, new THREE.Vector3(0, -1, 0));
    assert.ok(down.intersectObject(rock[i])[0].distance > 1.02);
    const floor = cave.group.children.find(c => c.userData.curve);
    for (let a = 0; a < 2 * Math.PI; a += Math.PI / 8) {
      const origin = feature.position.clone().add(new THREE.Vector3(radius * Math.cos(a), 1, radius * Math.sin(a)));
      const ray = new THREE.Raycaster(origin, new THREE.Vector3(0, -1, 0));
      assert.ok(ray.intersectObject(floor)[0].distance > 1.02);
    }
  }
  for (let i = 0; i < 40; i++) {
    cave.update(0.1);
    const dome = new THREE.Box3().setFromObject(seep.userData.domeMesh);
    assert.ok(dome.min.y > seep.position.y + 0.005);
  }
});

test('each switch controls only targets in its own chamber', () => {
  assert.equal(cave.switches.length, 2);
  for (const [i, sw] of cave.switches.entries()) {
    sw.toggle();
    const changed = cave.lights.filter(f => !f.light.intensity);
    assert.equal(changed.length, 3);
    for (const f of changed) {
      const target = f.light.target.getWorldPosition(new THREE.Vector3());
      assert.equal(target.z < curve.getPointAt(0.5).z, i === 0);
    }
    sw.toggle();
    assert.ok(cave.lights.every(f => f.light.intensity > 0));
  }
});

test('a mallet advances toward its own note at peak brightness then retracts', () => {
  const note = cave.organ.notes[3];
  const plunger = note.strikerGroup.children[1];
  const rest = plunger.position.x;
  cave.organ.strike(3);
  cave.update(0.056);
  assert.ok(plunger.position.x < rest);
  assert.ok(note.stalactite.material.emissive.r > 0.5);
  assert.equal(cave.organ.notes[2].stalactite.material.emissive.r, 0);
  cave.update(0.3);
  assert.equal(plunger.position.x, rest);
  assert.equal(note.stalactite.material.emissive.r, 0);
});

test('the free-walk camera has real bounds data to collide against', () => {
  assert.ok(Array.isArray(cave.bounds) && cave.bounds.length >= 3);
  assert.ok(cave.bounds.some(b => b.type === 'tube'));
  assert.ok(cave.bounds.some(b => b.type === 'circle' && b.radius >= 3.5));
});
