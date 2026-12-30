import * as THREE from 'three';
import { mulberry32, randRange } from './rng.js';

// Stalactite / stalagmite / column geometry builders.
//
// All three formation types share one core shape: a tapered, slightly lumpy, slightly
// leaning "spike" built ring-by-ring along local +Y, from a wide attachment end to a
// narrow tip (or, for columns, narrow at a waist and wide at both ends where it fuses
// into ceiling and floor). This mirrors the ring-stack approach avioweave/boulders and
// avioweave/trees use for trunk/rock geometry: a BufferGeometry assembled from stacked
// radial rings with per-vertex noise, then smoothed normals.
//
// Real-world grounding: Skyline Caverns and Luray Caverns both show the ordinary mineral
// process (calcite deposited by dripping/flowing groundwater) that makes stalactites
// (ceiling-down, often narrower, sometimes hollow "soda straws" — not modeled here,
// scope is solid spike only) and stalagmites (floor-up, usually squatter/thicker from
// splash deposition) and, where the two meet over centuries, a column.

/**
 * Smoothstep helper for profile blending.
 */
function smooth(t) {
  return t * t * (3 - 2 * t);
}

/**
 * Build a tapered, ring-stacked spike BufferGeometry along local +Y, apex at the
 * narrow end. Used directly for stalagmites (base on floor, apex up) and rotated
 * 180° about X for stalactites (base on ceiling, apex down).
 *
 * @param {() => number} rand seeded PRNG
 * @param {object} [opts]
 * @param {number} [opts.height=1.4]
 * @param {number} [opts.baseRadius=0.22] radius at the wide (attached) end
 * @param {number} [opts.tipRadius=0.015] radius at the narrow (apex) end
 * @param {number} [opts.radialSegments=10]
 * @param {number} [opts.rings=14] number of height subdivisions
 * @param {number} [opts.bumpiness=0.22] fraction of local radius perturbed by noise
 * @param {number} [opts.lean=0.08] max horizontal drift of the apex from the base, metres
 * @returns {THREE.BufferGeometry}
 */
export function buildSpikeGeometry(rand, opts = {}) {
  const {
    height = 1.4,
    baseRadius = 0.22,
    tipRadius = 0.015,
    radialSegments = 10,
    rings = 14,
    bumpiness = 0.22,
    lean = 0.08,
  } = opts;

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  // Per-angle fine noise phase so the bumpy surface is coherent ring-to-ring
  // instead of pure per-vertex static (reads as rock texture, not confetti).
  const anglePhase = [];
  for (let a = 0; a <= radialSegments; a++) anglePhase.push(rand() * Math.PI * 2);

  const leanDirX = randRange(rand, -1, 1);
  const leanDirZ = randRange(rand, -1, 1);
  const leanLen = Math.hypot(leanDirX, leanDirZ) || 1;

  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings;
    const y = t * height;
    // taper: eased toward the tip so most of the mass sits near the base, like a real
    // drip-formation that thickens with every additional layer of deposited calcite.
    const taperT = Math.pow(t, 1.5);
    let r = baseRadius + (tipRadius - baseRadius) * taperT;
    // slow longitudinal lump (a knuckle partway up), one per formation
    r *= 1 + 0.15 * Math.sin(t * Math.PI * (1.5 + rand() * 0.001)) * (1 - t);
    const offX = (leanDirX / leanLen) * lean * smooth(t);
    const offZ = (leanDirZ / leanLen) * lean * smooth(t);

    for (let seg = 0; seg <= radialSegments; seg++) {
      const theta = (seg / radialSegments) * Math.PI * 2;
      const bump = 1 + bumpiness * 0.5 * Math.sin(theta * 3 + anglePhase[seg] + t * 7);
      const rr = Math.max(0.002, r * bump);
      const x = Math.cos(theta) * rr + offX;
      const z = Math.sin(theta) * rr + offZ;
      positions.push(x, y, z);
      uvs.push(seg / radialSegments, t);
    }
  }

  const ringVerts = radialSegments + 1;
  for (let ring = 0; ring < rings; ring++) {
    for (let seg = 0; seg < radialSegments; seg++) {
      const a = ring * ringVerts + seg;
      const b = a + 1;
      const c = a + ringVerts;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Column geometry: a spike fused at both ends (ceiling + floor) with a narrower waist,
 * representing a stalactite/stalagmite pair that has grown together over time.
 *
 * @param {() => number} rand
 * @param {object} [opts]
 * @param {number} [opts.height=2.6]
 * @param {number} [opts.topRadius=0.2]
 * @param {number} [opts.waistRadius=0.09]
 * @param {number} [opts.bottomRadius=0.26]
 * @param {number} [opts.waistAt=0.52] fraction of height where the waist sits
 * @param {number} [opts.radialSegments=12]
 * @param {number} [opts.rings=20]
 * @param {number} [opts.bumpiness=0.18]
 * @returns {THREE.BufferGeometry}
 */
export function buildColumnGeometry(rand, opts = {}) {
  const {
    height = 2.6,
    topRadius = 0.2,
    waistRadius = 0.09,
    bottomRadius = 0.26,
    waistAt = 0.52,
    radialSegments = 12,
    rings = 20,
    bumpiness = 0.18,
  } = opts;

  const positions = [];
  const uvs = [];
  const indices = [];
  const anglePhase = [];
  for (let a = 0; a <= radialSegments; a++) anglePhase.push(rand() * Math.PI * 2);

  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings;
    const y = t * height;
    let r;
    if (t < waistAt) {
      r = THREE.MathUtils.lerp(bottomRadius, waistRadius, smooth(t / waistAt));
    } else {
      r = THREE.MathUtils.lerp(waistRadius, topRadius, smooth((t - waistAt) / (1 - waistAt)));
    }
    for (let seg = 0; seg <= radialSegments; seg++) {
      const theta = (seg / radialSegments) * Math.PI * 2;
      const bump = 1 + bumpiness * 0.5 * Math.sin(theta * 4 + anglePhase[seg] + t * 9);
      const rr = Math.max(0.01, r * bump);
      const x = Math.cos(theta) * rr;
      const z = Math.sin(theta) * rr;
      positions.push(x, y, z);
      uvs.push(seg / radialSegments, t);
    }
  }

  const ringVerts = radialSegments + 1;
  for (let ring = 0; ring < rings; ring++) {
    for (let seg = 0; seg < radialSegments; seg++) {
      const a = ring * ringVerts + seg;
      const b = a + 1;
      const c = a + ringVerts;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

const ROCK_COLOR = 0x9a8f80;

/** Base (unweathered, natural) formation material — dry mineral rock, matte. */
export function naturalFormationMaterial() {
  return new THREE.MeshStandardMaterial({
    color: ROCK_COLOR,
    roughness: 0.92,
    metalness: 0.02,
  });
}

/**
 * Touch-polished formation material — "you'll see a stalagmight that the tour guides
 * let everyone touch, but it becomes very shiny and discolored": darker (decades of
 * skin oil), glossy, with a slight warm/brown shift versus the dry natural rock.
 */
export function touchPolishedMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0x6b5748,
    roughness: 0.22,
    metalness: 0.08,
    envMapIntensity: 1.1,
  });
}

/**
 * A stalactite mesh (hangs from the ceiling, apex points down), positioned so its
 * wide base sits at `ceilingY` and it hangs down by its own height.
 * @param {() => number} rand
 * @param {object} [opts] forwarded to buildSpikeGeometry, plus { touchPolished }
 */
export function makeStalactite(rand, opts = {}) {
  const { touchPolished = false, ...spikeOpts } = opts;
  const geom = buildSpikeGeometry(rand, spikeOpts);
  const mat = touchPolished ? touchPolishedMaterial() : naturalFormationMaterial();
  const mesh = new THREE.Mesh(geom, mat);
  mesh.rotation.x = Math.PI; // flip so apex points down from the attachment point
  mesh.userData.formationType = 'stalactite';
  mesh.userData.touchPolished = touchPolished;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A stalagmite mesh (rises from the floor, apex points up). */
export function makeStalagmite(rand, opts = {}) {
  const { touchPolished = false, ...spikeOpts } = opts;
  const geom = buildSpikeGeometry(rand, spikeOpts);
  const mat = touchPolished ? touchPolishedMaterial() : naturalFormationMaterial();
  const mesh = new THREE.Mesh(geom, mat);
  mesh.userData.formationType = 'stalagmite';
  mesh.userData.touchPolished = touchPolished;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A column mesh (fused stalactite + stalagmite, floor to ceiling). */
export function makeColumn(rand, opts = {}) {
  const { touchPolished = false, ...columnOpts } = opts;
  const geom = buildColumnGeometry(rand, columnOpts);
  const mat = touchPolished ? touchPolishedMaterial() : naturalFormationMaterial();
  const mesh = new THREE.Mesh(geom, mat);
  mesh.userData.formationType = 'column';
  mesh.userData.touchPolished = touchPolished;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
