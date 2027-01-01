import * as THREE from 'three';
import { randRange } from './rng.js';

// Walkway finish tiers — two distinct geometry/material pairs per the README's explicit
// requirement ("some have concrete walkways with railing, while others are more crude
// and have pickaxe marks"), not a texture swap on one mesh.

/**
 * Build a flat ribbon of quads following a 2D path (x,z) at a given width, with a
 * per-vertex displaceFn(u, v) => yOffset/xzJitter hook so callers can add surface
 * detail (pickaxe facets, smooth concrete camber) without duplicating the topology.
 *
 * @param {Array<{x:number,y:number,z:number}>} pathPoints centerline points, y = floor height there
 * @param {object} [opts]
 * @param {number} [opts.width=1.8]
 * @param {number} [opts.widthSegments=4]
 * @param {(u:number, v:number, side:number) => number} [opts.displaceY] extra y per vertex
 * @returns {THREE.BufferGeometry}
 */
export function buildWalkwayRibbon(pathPoints, opts = {}) {
  const { width = 1.8, widthSegments = 4, displaceY = () => 0 } = opts;
  if (pathPoints.length < 2) throw new Error('buildWalkwayRibbon needs >= 2 points');

  const positions = [];
  const uvs = [];
  const indices = [];
  const lengthSegments = pathPoints.length - 1;

  for (let i = 0; i < pathPoints.length; i++) {
    const p = pathPoints[i];
    const prev = pathPoints[Math.max(0, i - 1)];
    const next = pathPoints[Math.min(pathPoints.length - 1, i + 1)];
    // tangent/perpendicular in the XZ plane for a consistent walkway cross-section
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tlen = Math.hypot(tx, tz) || 1;
    const perpX = -tz / tlen;
    const perpZ = tx / tlen;
    const v = i / lengthSegments;

    for (let s = 0; s <= widthSegments; s++) {
      const side = s / widthSegments - 0.5; // -0.5 .. 0.5 across the walkway
      const x = p.x + perpX * side * width;
      const z = p.z + perpZ * side * width;
      const y = p.y + displaceY(v, side + 0.5, side);
      positions.push(x, y, z);
      uvs.push(side + 0.5, v);
    }
  }

  const rowVerts = widthSegments + 1;
  for (let i = 0; i < lengthSegments; i++) {
    for (let s = 0; s < widthSegments; s++) {
      const a = i * rowVerts + s;
      const b = a + 1;
      const c = a + rowVerts;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  return geom;
}

/** Simple square-post + two-rail railing running along one side of a path. */
export function buildRailing(pathPoints, side, opts = {}) {
  const { width = 1.8, postSpacing = 1.4, postHeight = 0.9, postSize = 0.05 } = opts;
  const group = new THREE.Group();
  const railMat = new THREE.MeshStandardMaterial({ color: 0xb9bdc2, roughness: 0.45, metalness: 0.6 });
  const postGeom = new THREE.BoxGeometry(postSize, postHeight, postSize);

  // accumulate arclength to place evenly spaced posts
  let acc = 0;
  const postPositions = [pathPoints[0]];
  for (let i = 1; i < pathPoints.length; i++) {
    const a = pathPoints[i - 1];
    const b = pathPoints[i];
    acc += Math.hypot(b.x - a.x, b.z - a.z);
    if (acc >= postSpacing || i === pathPoints.length - 1) {
      postPositions.push(b);
      acc = 0;
    }
  }

  const railCurvePts = [];
  for (const p of postPositions) {
    const idx = pathPoints.indexOf(p);
    const prev = pathPoints[Math.max(0, idx - 1)];
    const next = pathPoints[Math.min(pathPoints.length - 1, idx + 1)];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tlen = Math.hypot(tx, tz) || 1;
    const perpX = (-tz / tlen) * side * (width / 2);
    const perpZ = (tx / tlen) * side * (width / 2);
    const postPos = new THREE.Vector3(p.x + perpX, p.y + postHeight / 2, p.z + perpZ);
    const post = new THREE.Mesh(postGeom, railMat);
    post.position.copy(postPos);
    group.add(post);
    railCurvePts.push(new THREE.Vector3(p.x + perpX, p.y + postHeight, p.z + perpZ));
  }

  if (railCurvePts.length >= 2) {
    const curve = new THREE.CatmullRomCurve3(railCurvePts);
    const railGeom = new THREE.TubeGeometry(curve, Math.max(8, railCurvePts.length * 4), 0.025, 6, false);
    group.add(new THREE.Mesh(railGeom, railMat));
  }
  return group;
}

function concreteCamber(side, width) {
  return 0.015 * (1 - 2 * Math.abs(side) / width);
}

/**
 * Finished tier: poured-concrete ribbon (smooth, slight camber) plus railings on both
 * sides. "some have concrete walkways with railing."
 */
export function makeConcreteWalkway(rand, pathPoints, opts = {}) {
  const width = opts.width ?? 1.8;
  const geom = buildWalkwayRibbon(pathPoints, {
    width,
    widthSegments: 4,
    displaceY: (u, crossPos, side) => concreteCamber(side * width, width),
  });
  const mat = new THREE.MeshStandardMaterial({ color: 0x8c8c8c, roughness: 0.75, metalness: 0.02 });
  const deck = new THREE.Mesh(geom, mat);
  deck.receiveShadow = true;
  deck.userData.walkwayTier = 'finished';

  const group = new THREE.Group();
  group.add(deck);
  group.add(buildRailing(pathPoints, -1, { width }));
  group.add(buildRailing(pathPoints, 1, { width }));
  group.userData.walkwayTier = 'finished';
  return group;
}

/**
 * Crude tier: rough natural-rock floor path carved with visible pickaxe tool marks,
 * no railing. "others are more crude and have pickaxe marks."
 */
export function makeRoughWalkway(rand, pathPoints, opts = {}) {
  const width = opts.width ?? 1.6;
  // deterministic per-segment pickaxe-stroke angle/depth, coherent chisel facets
  const strokeSeed = [];
  for (let i = 0; i < pathPoints.length + 1; i++) {
    strokeSeed.push({ angle: randRange(rand, 0, Math.PI), depth: randRange(rand, 0.015, 0.05) });
  }
  const displaceY = (u, crossPos) => {
    if (u === 1 && opts.joinConcreteWidth) {
      return concreteCamber((crossPos - 0.5) * width, opts.joinConcreteWidth);
    }
    const idx = Math.min(strokeSeed.length - 1, Math.floor(u * (strokeSeed.length - 1)));
    const s = strokeSeed[idx];
    // chisel-facet pattern: straight-line grooves at a fixed stroke angle, faceted (not smooth)
    const facet = Math.sign(Math.sin((crossPos * 9 + u * 40) * Math.PI + s.angle * 6));
    return facet * s.depth + randRange(rand, -0.01, 0.01);
  };
  const geom = buildWalkwayRibbon(pathPoints, { width, widthSegments: 6, displaceY });
  const mat = new THREE.MeshStandardMaterial({ color: 0x4d463d, roughness: 1.0, metalness: 0.0, flatShading: true });
  const deck = new THREE.Mesh(geom, mat);
  deck.receiveShadow = true;
  deck.userData.walkwayTier = 'crude';

  const group = new THREE.Group();
  group.add(deck);
  group.userData.walkwayTier = 'crude';
  return group;
}
