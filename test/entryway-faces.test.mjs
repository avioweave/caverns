import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeEntryway, mulberry32 } from '../src/index.js';

// Regression test for the "missing entryway faces" bug: the entryway building's
// exterior shell is a SINGLE box mesh that also serves as the interior's own wall
// surface (there is no separate inner-wall mesh) — the free-walk camera's default
// start point, the ticket counter, and the whole gift shop all sit INSIDE this box.
// THREE.MeshStandardMaterial defaults to THREE.FrontSide, so a box's inner faces
// (normals point outward) are invisible from inside: a camera standing in the lobby
// looking toward the back wall saw pure render background straight through, in the
// gap between the two shadow-box shelving units (giftshop.js) — a real open/missing
// face from the inside viewer's perspective, not a shadow or lighting issue.
//
// Unlike verify-closed-faces.mjs's edge-manifold check (which proves a mesh has no
// actual holes in its triangle topology), this bug is a MATERIAL-SIDEDNESS issue on
// a topologically-closed box — checkManifold would report it as a perfectly closed
// solid and never catch it. The real reproduction is a raycast from inside the
// building, since THREE.Raycaster respects material.side exactly the same way the
// renderer's backface culling does: a FrontSide box raycast from inside misses
// entirely (no intersection, matching the black-void screenshot); a DoubleSide box
// hits the inner face, matching the fixed render.

test('entryway building shell is double-sided (visible/raycastable from inside, not just outside)', () => {
  const entryway = makeEntryway(mulberry32(7));
  entryway.updateMatrixWorld(true);

  const exterior = entryway.children.find(c => c.userData.part === 'exterior');
  assert.ok(exterior, 'expected an exterior group');
  const walls = exterior.children.find(c => c.geometry?.type === 'BoxGeometry' && c.material);
  assert.ok(walls, 'expected to find the building shell box mesh');
  assert.equal(walls.material.side, THREE.DoubleSide,
    'building shell must be DoubleSide or its inner surface is invisible from inside (the reported black-gap bug)');

  // Real raycast proof, not just a material-flag check: from a point inside the
  // lobby (matching docs/index.html's free-walk camera default start, freePos
  // (0,1.6,0)), looking toward the back wall (the same -Z direction yaw=0 maps to),
  // confirm the ray actually hits the building shell instead of passing through to
  // infinity the way it did before the DoubleSide fix.
  const origin = new THREE.Vector3(0, 1.6, 0);
  const dir = new THREE.Vector3(0, 0, -1);
  const ray = new THREE.Raycaster(origin, dir);
  const hits = ray.intersectObject(exterior, true);
  assert.ok(hits.length > 0, 'ray from inside the lobby toward the back wall must hit the building shell (DoubleSide), not pass straight through to the void');
  // Sanity: the hit should land on the real back wall, well within the building's
  // own footprint (depth defaults to 7, so the back wall is ~3.5m away), not some
  // far-away unrelated prop.
  assert.ok(hits[0].distance < 4, `expected the back wall within ~3.5m, got a hit at distance ${hits[0].distance}`);
});
