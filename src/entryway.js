import * as THREE from 'three';
import { makeGiftShopInterior } from './giftshop.js';
import { randRange } from './rng.js';

// Entryway: a real exterior (building facade, roofline, signboard, parking/approach)
// AND a real interior (not a pass-through lobby) with a gemstone gift-shop area
// modeled on real show-cave gift-shop fixtures — see giftshop.js and AUDIT.md for the
// cited sources. README: "a built structure at the surface before the descent
// begins — ticket counter, gift shop, the stair/elevator down."

function stoneMat() {
  return new THREE.MeshStandardMaterial({ color: 0xcdb88f, roughness: 0.85, metalness: 0.0 });
}
function roofMat() {
  return new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.7, metalness: 0.0 });
}
function asphaltMat() {
  return new THREE.MeshStandardMaterial({ color: 0x2b2b2e, roughness: 0.95, metalness: 0.0 });
}
function concreteMat() {
  return new THREE.MeshStandardMaterial({ color: 0xb7a98a, roughness: 0.9, metalness: 0.0 });
}

/**
 * Build the entryway: an exterior building group + a real interior (lobby + gift
 * shop) + the descent shaft that hands off into the cave generator below.
 *
 * @param {() => number} rand
 * @param {object} [opts]
 * @param {number} [opts.width=9]
 * @param {number} [opts.depth=7]
 * @param {number} [opts.height=3.4]
 * @param {number} [opts.shaftDepth=4] how far the descent shaft drops below the building floor
 * @returns {THREE.Group} group with userData.descentPoint — the local-space handoff
 *   point a cave passage's first path point should be built from (building floor level,
 *   bottom of the shaft)
 */
export function makeEntryway(rand, opts = {}) {
  const { width = 9, depth = 7, height = 3.4, shaftDepth = 4 } = opts;
  const group = new THREE.Group();

  // ---------------------------------------------------------------- EXTERIOR ------
  const exterior = new THREE.Group();
  exterior.userData.part = 'exterior';

  // The building shell is ONE box doubling as both the exterior facade AND the
  // interior wall surface (there's no separate inner-wall mesh) — the free-walk
  // camera's start point (and the whole interior lobby/gift-shop) sits INSIDE this
  // box. THREE.MeshStandardMaterial defaults to THREE.FrontSide, so the box's inner
  // faces (normals point outward) are invisible from inside: looking toward the back
  // wall between the two shadow-box shelving units (giftshop.js) showed pure render
  // background straight through — a real open/missing-face bug, not a shadow. Fix:
  // DoubleSide so the same geometry shades correctly whichever side the camera is on.
  const wallsMat = stoneMat();
  wallsMat.side = THREE.DoubleSide;
  const walls = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallsMat);
  walls.position.y = height / 2;
  walls.castShadow = walls.receiveShadow = true;
  exterior.add(walls);

  // A real pitched roofline: two sloped slabs meeting at a ridge, not a generic cone.
  const roofRise = height * 0.45;
  const roofOverhang = 0.6;
  const roofGroup = new THREE.Group();
  const slabLen = Math.hypot(depth / 2 + roofOverhang, roofRise) + 0.1;
  const slabAngle = Math.atan2(roofRise, depth / 2 + roofOverhang);
  for (const side of [-1, 1]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(width + roofOverhang * 2, 0.08, slabLen), roofMat());
    slab.rotation.x = side * (Math.PI / 2 - slabAngle);
    slab.position.set(0, height + roofRise / 2, side * (depth / 4));
    slab.castShadow = true;
    roofGroup.add(slab);
  }
  exterior.add(roofGroup);

  // Blank signboard on a post near the approach path — "signage-shaped", intentionally
  // left blank/generic (no fictional venue name invented).
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 8), stoneMat());
  signPost.position.set(0, 1.05, depth / 2 + 4.2);
  exterior.add(signPost);
  const signboard = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.0, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x2c2c2c, roughness: 0.6 })
  );
  signboard.position.set(0, 2.0, depth / 2 + 4.2);
  exterior.add(signboard);
  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 0.75),
    new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: 0.5 })
  );
  signFace.position.set(0, 2.0, depth / 2 + 4.2 + 0.045);
  exterior.add(signFace);

  // Parking slab + approach path from the lot to the front entrance.
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(10, 8), asphaltMat());
  lot.rotation.x = -Math.PI / 2;
  lot.position.set(0, 0.002, depth / 2 + 9.5);
  lot.receiveShadow = true;
  exterior.add(lot);
  // A few painted parking-stall lines, real small detail.
  for (let i = -2; i <= 2; i++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 3.6), new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.6 }));
    line.rotation.x = -Math.PI / 2;
    line.position.set(i * 1.5, 0.003, depth / 2 + 11);
    exterior.add(line);
  }
  const approachPath = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 6), concreteMat());
  approachPath.rotation.x = -Math.PI / 2;
  approachPath.position.set(0, 0.004, depth / 2 + 5.8);
  approachPath.receiveShadow = true;
  exterior.add(approachPath);

  const doorway = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 2.2, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x20201c, roughness: 0.5 })
  );
  doorway.position.set(0, 1.1, depth / 2 + 0.02);
  exterior.add(doorway);

  group.add(exterior);

  // ---------------------------------------------------------------- INTERIOR ------
  const interior = new THREE.Group();
  interior.userData.part = 'interior';
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xb7a98a, roughness: 0.9, metalness: 0.0 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  interior.add(floor);

  // A real ticket counter near the entrance — the lobby you actually stand in before
  // the gift shop, not an immediate pass-through to the shaft.
  const counterMat = new THREE.MeshStandardMaterial({ color: 0x6b4a36, roughness: 0.6 });
  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.95, 0.6), counterMat);
  counter.position.set(0, 0.475, depth / 2 - 1.1);
  interior.add(counter);

  // Interior ceiling lamps (point lights with real falloff, replacing flat ambient).
  // Shadows stay off for these small fill lamps — the sun + one organ/cave spotlight
  // already carry the real-shadow requirement; stacking more shadow maps on every
  // lamp is prohibitively slow on software rendering (see AUDIT.md).
  for (const [lx, lz] of [[-width / 3, -depth / 4], [width / 3, -depth / 4], [0, depth / 3]]) {
    const lamp = new THREE.PointLight(0xfff0d8, 9, 9, 2);
    lamp.position.set(lx, height - 0.3, lz);
    interior.add(lamp);
    const fixture = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0x554422, roughness: 0.3 }));
    fixture.position.copy(lamp.position);
    interior.add(fixture);
  }

  // Gift-shop area fills the back half of the interior (away from the counter, toward
  // the descent), matching real show-cave layouts (browse the shop, then go down).
  const shop = makeGiftShopInterior(rand, { width: width * 0.92, depth: depth * 0.55 });
  shop.position.set(0, 0, -depth * 0.1);
  interior.add(shop);
  group.userData.giftShop = shop;

  group.add(interior);

  // descent shaft: a rectangular stairwell cut into the floor, railed, dropping to the
  // cave passage's attachment point
  const shaftWidth = Math.min(2.2, width * 0.3);
  const shaftDepthDim = Math.min(2.2, depth * 0.3);
  const shaftWallMat = new THREE.MeshStandardMaterial({ color: 0x4a443c, roughness: 0.95, side: THREE.DoubleSide });
  const shaftGeom = new THREE.BoxGeometry(shaftWidth, shaftDepth, shaftDepthDim, 1, 1, 1);
  const shaft = new THREE.Mesh(shaftGeom, shaftWallMat);
  shaft.position.set(0, -shaftDepth / 2, depth * 0.38);
  interior.add(shaft);

  const railMat = new THREE.MeshStandardMaterial({ color: 0xb9bdc2, roughness: 0.4, metalness: 0.6 });
  for (const sx of [-shaftWidth / 2, shaftWidth / 2]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.9, 0.04), railMat);
    rail.position.set(sx, 0.45, depth * 0.38 - shaftDepthDim / 2);
    interior.add(rail);
  }

  group.userData.descentPoint = new THREE.Vector3(0, -shaftDepth, depth * 0.38);
  group.userData.footprint = { width, depth, height };
  return group;
}
