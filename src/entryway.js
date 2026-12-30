import * as THREE from 'three';

// Gift shop / entryway: a small surface building with a descent point that hands off
// into the cave generator below. README: "a built structure at the surface before the
// descent begins — ticket counter, gift shop, the stair/elevator down," generated as a
// first-class piece, not an afterthought.

/**
 * Build a simple gift-shop/entryway structure with a descent shaft.
 *
 * @param {() => number} rand
 * @param {object} [opts]
 * @param {number} [opts.width=8]
 * @param {number} [opts.depth=6]
 * @param {number} [opts.height=3.2]
 * @param {number} [opts.shaftDepth=4] how far the descent shaft drops below the building floor
 * @returns {THREE.Group} group with userData.descentPoint — the local-space handoff
 *   point a cave passage's first path point should be built from (building floor level,
 *   bottom of the shaft)
 */
export function makeEntryway(rand, opts = {}) {
  const { width = 8, depth = 6, height = 3.2, shaftDepth = 4 } = opts;
  const group = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xcdb88f, roughness: 0.8 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x6b4a36, roughness: 0.7 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xb7a98a, roughness: 0.9 });

  const walls = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
  walls.position.y = height / 2;
  group.add(walls);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(width, depth) * 0.42, height * 0.4, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = height + (height * 0.4) / 2;
  group.add(roof);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // sign + a couple of simple display-shelf boxes read as "gift shop" without a full
  // interior buildout, which is out of this repo's scope (see avioweave/interiors)
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.5, 0.6, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x2c2c2c })
  );
  sign.position.set(0, height * 0.85, depth / 2 + 0.05);
  group.add(sign);

  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x8a6a46, roughness: 0.6 });
  for (const sx of [-width / 3, width / 3]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 0.5), shelfMat);
    shelf.position.set(sx, 0.45, -depth / 3);
    group.add(shelf);
  }

  // descent shaft: a rectangular stairwell cut into the floor, railed, dropping to the
  // cave passage's attachment point
  const shaftWidth = Math.min(2.2, width * 0.3);
  const shaftDepthDim = Math.min(2.2, depth * 0.3);
  const shaftWallMat = new THREE.MeshStandardMaterial({ color: 0x4a443c, roughness: 0.95, side: THREE.DoubleSide });
  const shaftGeom = new THREE.BoxGeometry(shaftWidth, shaftDepth, shaftDepthDim, 1, 1, 1);
  const shaft = new THREE.Mesh(shaftGeom, shaftWallMat);
  shaft.material.side = THREE.BackSide; // viewed from inside, looking down the shaft
  shaft.position.set(0, -shaftDepth / 2, depth * 0.1);
  group.add(shaft);

  const railMat = new THREE.MeshStandardMaterial({ color: 0xb9bdc2, roughness: 0.4, metalness: 0.6 });
  for (const sx of [-shaftWidth / 2, shaftWidth / 2]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.9, 0.04), railMat);
    rail.position.set(sx, 0.45, depth * 0.1 - shaftDepthDim / 2);
    group.add(rail);
  }

  group.userData.descentPoint = new THREE.Vector3(0, -shaftDepth, depth * 0.1);
  group.userData.footprint = { width, depth, height };
  return group;
}
