import * as THREE from 'three';
import { randRange } from './rng.js';

// Walkway finish tiers — two distinct geometry/material pairs per the README's explicit
// requirement ("some have concrete walkways with railing, while others are more crude
// and have pickaxe marks"), not a texture swap on one mesh.
//
// Realism pass (Lewis's "still does not feel realistic" follow-up): the deck itself read
// as a flat uniform-grey ribbon with no wear/dirt, and it floated over the cave floor with
// a visible gap at each edge. Two fixes below, both procedural/self-contained (pure math,
// no DOM/canvas dependency so they work identically in the Node test suite):
//   1. applyWearVertexColors() darkens the deck along a noise field biased toward the
//      edges (real tourist paths get dirtiest at the rock/concrete seam, cleanest down
//      the center where feet actually walk) — per-vertex colors multiply the base material
//      color, so the two tiers stay numerically distinguishable (existing color test).
//   2. buildWalkwayEdgeSkirt()/makeWalkwayEdgeSkirt() add a sloped rubble/dirt strip on
//      each side of the ribbon that drops from deck height down toward real floor height,
//      closing the "floating ribbon" gap instead of the deck's edge just hanging in air.

/** Deterministic 2D value-noise hash — no document/canvas needed, safe in Node tests. */
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Smooth (bilinearly interpolated) tileless value noise, used for dirt/wear patches. */
function valueNoise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
  const lerp = (a, b, t) => a + (b - a) * t;
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return lerp(lerp(a, b, sx), lerp(c, d, sx), sy);
}

/**
 * Darken a walkway deck's vertex colors along a dirt/wear field: heaviest near the two
 * edges (where rock dust and drip mud actually collect against a real tourist path) plus
 * scattered patina patches down the center, so the ribbon reads as a built, lived-on
 * surface rather than a flat CG plane. Vertex colors MULTIPLY the base material color —
 * callers must set `material.vertexColors = true` themselves.
 * @param {THREE.BufferGeometry} geometry must have a 'uv' attribute (u = across, v = along)
 * @param {object} [opts]
 * @param {number} [opts.edgeBias=0.55] how much darker the edges get vs. the center
 * @param {number} [opts.patchScale=3.2] noise frequency for the scattered patina patches
 * @param {number} [opts.patchStrength=0.3] how strong the patina darkening is
 * @param {number} [opts.seedOffset=0] shifts the noise field so tiers/segments don't repeat identically
 */
export function applyWearVertexColors(geometry, opts = {}) {
  const { edgeBias = 0.55, patchScale = 3.2, patchStrength = 0.3, seedOffset = 0 } = opts;
  const { position, uv } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    const edgeDist = Math.abs(u - 0.5) * 2; // 0 at center .. 1 at the deck edge
    const patch = valueNoise2(u * patchScale + seedOffset, v * patchScale * 3 + seedOffset);
    let shade = 1 - edgeBias * (edgeDist ** 2) * 0.55 - patch * patchStrength;
    shade = Math.min(1.05, Math.max(0.55, shade));
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = shade;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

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
  applyWearVertexColors(geom, { edgeBias: 0.5, patchScale: 2.6, patchStrength: 0.22, seedOffset: randRange(rand, 0, 50) });
  const mat = new THREE.MeshStandardMaterial({ color: 0x8c8c8c, roughness: 0.75, metalness: 0.02, vertexColors: true });
  const deck = new THREE.Mesh(geom, mat);
  deck.receiveShadow = true;
  deck.userData.walkwayTier = 'finished';

  const group = new THREE.Group();
  group.add(deck);
  group.add(buildRailing(pathPoints, -1, { width }));
  group.add(buildRailing(pathPoints, 1, { width }));
  group.add(makeWalkwayEdgeSkirt(pathPoints, { width, outset: 0.4, drop: 0.2, rand }));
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
  applyWearVertexColors(geom, { edgeBias: 0.35, patchScale: 3.6, patchStrength: 0.28, seedOffset: randRange(rand, 0, 50) });
  const mat = new THREE.MeshStandardMaterial({ color: 0x4d463d, roughness: 1.0, metalness: 0.0, flatShading: true, vertexColors: true });
  const deck = new THREE.Mesh(geom, mat);
  deck.receiveShadow = true;
  deck.userData.walkwayTier = 'crude';

  const group = new THREE.Group();
  group.add(deck);
  group.add(makeWalkwayEdgeSkirt(pathPoints, { width, outset: 0.45, drop: 0.16, rand }));
  group.userData.walkwayTier = 'crude';
  return group;
}

/**
 * A sloped rubble/dirt strip on ONE side of a walkway path, dropping from deck height
 * down toward real cave-floor height — closes the visible gap between a flat deck edge
 * and the rock beneath it instead of the ribbon floating in air. Geometry-only helper;
 * see makeWalkwayEdgeSkirt() for the positioned, materialed convenience wrapper.
 * @param {Array<{x:number,y:number,z:number}>} pathPoints
 * @param {-1|1} side which side of the path to build on
 * @param {object} [opts]
 * @param {number} [opts.width=1.8] walkway width the skirt starts from the edge of
 * @param {number} [opts.outset=0.4] how far outward the skirt extends, metres
 * @param {number} [opts.drop=0.2] how far down the skirt drops, metres
 * @param {number} [opts.crossSteps=4] radial subdivisions across the skirt
 * @param {() => number} [opts.rand] seeded PRNG for rubble jitter (defaults to Math.random)
 * @param {number} [opts.jaggedness=0.06] max random vertical jitter at the outer edge
 * @returns {THREE.BufferGeometry}
 */
export function buildWalkwayEdgeSkirt(pathPoints, side, opts = {}) {
  const { width = 1.8, outset = 0.4, drop = 0.2, crossSteps = 4, rand = Math.random, jaggedness = 0.06 } = opts;
  if (pathPoints.length < 2) throw new Error('buildWalkwayEdgeSkirt needs >= 2 points');

  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i < pathPoints.length; i++) {
    const p = pathPoints[i];
    const prev = pathPoints[Math.max(0, i - 1)];
    const next = pathPoints[Math.min(pathPoints.length - 1, i + 1)];
    const tx = next.x - prev.x, tz = next.z - prev.z;
    const tlen = Math.hypot(tx, tz) || 1;
    const perpX = -tz / tlen, perpZ = tx / tlen;
    const v = i / (pathPoints.length - 1);
    for (let s = 0; s <= crossSteps; s++) {
      const f = s / crossSteps; // 0 at the deck edge, 1 at the outer rubble edge
      const lateral = side * (width / 2 + f * outset);
      const x = p.x + perpX * lateral;
      const z = p.z + perpZ * lateral;
      const jitter = (rand() - 0.5) * jaggedness * f;
      const y = p.y - drop * Math.pow(f, 0.7) + jitter;
      positions.push(x, y, z);
      uvs.push(f, v);
    }
  }
  const rowVerts = crossSteps + 1;
  for (let i = 0; i < pathPoints.length - 1; i++) {
    for (let s = 0; s < crossSteps; s++) {
      const a = i * rowVerts + s, b = a + 1, c = a + rowVerts, d = c + 1;
      // Winding flips with side so both skirts face upward/outward correctly.
      if (side > 0) indices.push(a, b, c, b, d, c);
      else indices.push(a, c, b, b, c, d);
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

/**
 * Positioned, materialed edge skirt covering BOTH sides of a walkway path — the rubble/
 * dirt transition that merges a walkway ribbon's edge into the real cave floor instead of
 * leaving it floating. "some have concrete walkways ... crude and have pickaxe marks" —
 * this skirt is deliberately dirt/rubble-toned regardless of tier, since real show-cave
 * paths accumulate drip mud and rock dust at the rock seam either way.
 */
export function makeWalkwayEdgeSkirt(pathPoints, opts = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x5a5247, roughness: 1.0, metalness: 0.0, flatShading: true, side: THREE.DoubleSide,
  });
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const geom = buildWalkwayEdgeSkirt(pathPoints, side, opts);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.userData.walkwayEdgeSkirt = true;
  return group;
}
