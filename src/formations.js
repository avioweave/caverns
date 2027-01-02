import * as THREE from 'three';
import { randRange } from './rng.js';
import { applyRockTexture } from './rockTexture.js';

// Stalactite / stalagmite / column geometry builders.
//
// The three radial formation types share one core shape: a tapered, slightly lumpy, slightly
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
  const uvs = [];
  const indices = [];

  // Per-angle fine noise phase so the bumpy surface is coherent ring-to-ring
  // instead of pure per-vertex static (reads as rock texture, not confetti).
  const anglePhase = [];
  for (let a = 0; a < radialSegments; a++) anglePhase.push(rand() * Math.PI * 2);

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
      const theta = ((seg % radialSegments) / radialSegments) * Math.PI * 2;
      const bump = 1 + bumpiness * 0.5 * Math.sin(theta * 3 + anglePhase[seg % radialSegments] + t * 7);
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
  for (let a = 0; a < radialSegments; a++) anglePhase.push(rand() * Math.PI * 2);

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
      const theta = ((seg % radialSegments) / radialSegments) * Math.PI * 2;
      const bump = 1 + bumpiness * 0.5 * Math.sin(theta * 4 + anglePhase[seg % radialSegments] + t * 9);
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
  const mat = new THREE.MeshStandardMaterial({
    color: ROCK_COLOR,
    roughness: 0.92,
    metalness: 0.02,
  });
  // Procedural diffuse + normal variegation (browns/grays/ochres + bump detail) so a
  // formation's geometry reads as rock, not a flat single-color low-poly facet set.
  // Repeat tuned for these formations' real scale (roughly 0.2-0.5m across): a couple
  // of tiles per meter keeps grain visible without looking like a stretched single tile.
  applyRockTexture(mat, { key: 'natural', seed: 11, repeatU: 3, repeatV: 4, normalScale: 0.8 });
  return mat;
}

/**
 * Touch-polished formation material — "you'll see a stalagmight that the tour guides
 * let everyone touch, but it becomes very shiny and discolored": darker (decades of
 * skin oil), glossy, with a slight warm/brown shift versus the dry natural rock.
 */
export function touchPolishedMaterial() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x6b5748,
    roughness: 0.22,
    metalness: 0.08,
    envMapIntensity: 1.1,
  });
  // Same rock texture, darkened tint (decades of skin oil) and a gentler normal map —
  // the polish smooths over surface grain somewhat but shouldn't erase it entirely.
  applyRockTexture(mat, { key: 'natural', seed: 11, repeatU: 3, repeatV: 4, normalScale: 0.4, colorTint: 0x6b5748 });
  return mat;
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

// A sheet of calcite has open edges and two visible faces. Sample the surface
// across its width so folds and scallops remain continuous down the deposit.
function mineralSheet(type, pointAt) {
  const geometry = new THREE.PlaneGeometry(1, 1, 48, 24);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const { x, y, z } = pointAt(uv.getX(i), uv.getY(i));
    position.setXYZ(i, x, y, z);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const material = naturalFormationMaterial();
  material.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.formationType = type;
  mesh.userData.touchPolished = false;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/**
 * A low, flattened rock mound that merges a stalagmite/column's perfectly radial base
 * ring into the surrounding cave floor, so there's no visible gap/seam where the
 * formation "floats" on top of a separate flat floor mesh — real drip formations build
 * up a wider skirt of deposited calcite/debris right at their own base.
 * @param {() => number} rand
 * @param {object} [opts]
 * @param {number} [opts.radius=0.4] mound footprint radius, should exceed the formation's own base radius
 * @param {number} [opts.height=0.12] mound height above the floor
 */
export function makeFloorApron(rand, opts = {}) {
  const { radius = 0.4, height = 0.12 } = opts;
  const geom = new THREE.IcosahedronGeometry(radius, 2);
  const { position } = geom.attributes;
  for (let i = 0; i < position.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(position, i);
    const bump = 1 + 0.18 * (rand() - 0.5);
    p.x *= bump;
    p.z *= bump;
    p.y *= (height / radius) * (0.85 + 0.3 * (rand() - 0.5));
    if (p.y < 0) p.y *= 0.35; // keep most of the mound proud of the floor; a slight skirt dips below
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geom.computeVertexNormals();
  const mat = naturalFormationMaterial();
  const mesh = new THREE.Mesh(geom, mat);
  mesh.userData.formationType = 'floor-apron';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/**
 * A small cluster of loose, irregular rock/rubble lumps on the cave floor — incidental
 * small-scale detail meant to fill the gaps BETWEEN the big named formations (stalagmite/
 * stalactite/column/flowstone/drapery) so the passage reads as a real weathered floor
 * rather than isolated props floating in open space between them.
 * @param {() => number} rand
 * @param {object} [opts]
 * @param {number} [opts.count] number of individual rocks in the cluster (3-7 default)
 * @param {number} [opts.spread=0.5] cluster footprint radius, metres
 */
export function makeRubble(rand, opts = {}) {
  const { count = Math.round(randRange(rand, 2, 5)), spread = 0.5 } = opts;
  const group = new THREE.Group();
  const mat = naturalFormationMaterial();
  for (let i = 0; i < count; i++) {
    const r = randRange(rand, 0.04, 0.14);
    const geom = new THREE.IcosahedronGeometry(r, 0);
    const { position } = geom.attributes;
    for (let v = 0; v < position.count; v++) {
      const p = new THREE.Vector3().fromBufferAttribute(position, v);
      p.multiplyScalar(1 + 0.3 * (rand() - 0.5));
      p.y *= 0.6; // a loose rock sits flatter/wider than a clean sphere
      position.setXYZ(v, p.x, p.y, p.z);
    }
    geom.computeVertexNormals();
    const rock = new THREE.Mesh(geom, mat);
    const ang = rand() * Math.PI * 2;
    const dist = randRange(rand, 0, spread);
    rock.position.set(Math.cos(ang) * dist, r * 0.45, Math.sin(ang) * dist);
    rock.rotation.y = rand() * Math.PI * 2;
    rock.castShadow = rock.receiveShadow = true;
    group.add(rock);
  }
  group.userData.formationType = 'rubble';
  return group;
}

/** A broad wall deposit with ribbed cascades and a terraced apron toward +Z. */
export function makeFlowstone(rand, opts = {}) {
  const { width = 2.8, height = 2, depth = 0.8, wallZ = () => 0 } = opts;
  const phase = rand() * Math.PI * 2;
  return mineralSheet('flowstone', (u, v) => {
    const x = (u - 0.5) * width;
    const ridge = Math.sin(12 * Math.PI * u + phase + v);
    const y = height * v * (0.94 + 0.06 * ridge);
    const terrace = v - Math.sin(v * 10 * Math.PI) / (10 * Math.PI);
    const apron = 0.22 + 0.78 * (1 - terrace) ** 2;
    const z = wallZ(x, y) + depth * apron * (0.9 + 0.1 * ridge) * Math.sin(Math.PI * u) - 0.03;
    return { x, y, z };
  });
}

/** A thin hanging curtain, folded across its width with an uneven lower edge.
 * Real "cave bacon" drapery is often banded with iron-oxide (rust) color stripes
 * running along the direction of flow (NPS speleothem guides) — opts.banded turns
 * this on and colors the mesh with vertex colors instead of the flat rock tint. */
export function makeDrapery(rand, opts = {}) {
  const { width = 2.2, height = 1.8, depth = 0.16, ceilingY = () => 0, banded = false } = opts;
  const phase = rand() * Math.PI * 2;
  const folds = Math.floor(randRange(rand, 4, 7));
  // Only the top row touches the roof. Trace each fold's anchor once.
  const anchors = new Map();
  const mesh = mineralSheet('drapery', (u, v) => {
    const x = (u - 0.5) * width;
    const wave = 2 * Math.PI * folds * u + phase;
    const z = depth * Math.sin(wave + v * 0.45) * (1.25 - 0.5 * v);
    const drop = height * (0.65 + 0.27 * Math.sin(u * Math.PI) + 0.08 * Math.cos(wave));
    if (!anchors.has(u)) anchors.set(u, ceilingY(x, z));
    const y = anchors.get(u) + 0.04 - drop * (1 - v);
    return { x, y, z };
  });
  if (banded) {
    // Iron-oxide (rust/amber) bands running along the hang direction (v), real
    // mineral-staining per NPS cave speleothem descriptions — not a random tint.
    const { position } = mesh.geometry.attributes;
    const colors = new Float32Array(position.count * 3);
    const base = new THREE.Color(0xc9bfa8);
    const rust = new THREE.Color(0xa85a2e);
    const bandFreq = randRange(rand, 5, 9);
    const bandPhase = rand() * Math.PI * 2;
    for (let i = 0; i < position.count; i++) {
      const v = (i % 25) / 24; // matches PlaneGeometry(1,1,48,24) row-major-ish sampling closely enough for a visual band
      const band = 0.5 + 0.5 * Math.sin(v * bandFreq * Math.PI + bandPhase);
      const c = base.clone().lerp(rust, Math.pow(band, 3));
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    mesh.material.vertexColors = true;
    mesh.material.needsUpdate = true;
  }
  mesh.userData.banded = banded;
  return mesh;
}

/**
 * Soda straw: a thin, nearly-uniform-radius HOLLOW ceiling tube (the precursor
 * stalactite shape — calcite deposits ring-by-ring around a falling drop before the
 * tube ever thickens into a solid cone). Modeled as an open cylinder (no caps) so the
 * dark interior bore is genuinely visible looking up into it, per NPS speleothem
 * descriptions of soda straws as hollow tubes typically a few mm thick.
 *
 * @param {() => number} rand
 * @param {object} [opts]
 * @param {number} [opts.length=0.9]
 * @param {number} [opts.radius=0.028]
 */
export function makeSodaStraw(rand, opts = {}) {
  const { length = randRange(rand, 0.5, 1.4), radius = randRange(rand, 0.018, 0.035) } = opts;
  const geom = new THREE.CylinderGeometry(radius, radius * 1.02, length, 10, 4, true);
  geom.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xcfcab8, roughness: 0.4, metalness: 0.02, side: THREE.DoubleSide,
  });
  applyRockTexture(mat, { key: 'natural', seed: 11, repeatU: 1, repeatV: 2, normalScale: 0.5, colorTint: 0xcfcab8 });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.userData.formationType = 'soda-straw';
  mesh.userData.touchPolished = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // Mesh pivot at the attachment (top) end, hangs down by `length`.
  mesh.geometry.translate(0, -length / 2, 0);
  return mesh;
}

/**
 * Coralloid / "cave popcorn": small bumpy knobby clusters on a wall or floor, formed
 * by slow seepage/evaporation rather than dripping (NPS speleothem guide). Modeled as
 * a cluster of small noisy lumps (icosahedron-based, irregular radii) packed around a
 * wall-normal direction, merged into one mesh via a Group of a handful of lumps
 * (cheap: typical clusters here are 6-14 knobs).
 *
 * @param {() => number} rand
 * @param {object} [opts]
 * @param {THREE.Vector3} [opts.normal] outward wall normal the cluster grows from
 * @param {number} [opts.spread=0.22] cluster footprint radius
 * @param {number} [opts.count=10] number of knobs
 */
export function makeCoralloid(rand, opts = {}) {
  const { normal = new THREE.Vector3(0, 1, 0), spread = 0.22, count = Math.round(randRange(rand, 6, 14)) } = opts;
  const group = new THREE.Group();
  const mat = naturalFormationMaterial();
  mat.roughness = 0.99;
  const n = normal.clone().normalize();
  const tangent = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(n).normalize() : new THREE.Vector3(1, 0, 0).cross(n).normalize();
  const bitangent = n.clone().cross(tangent);
  for (let i = 0; i < count; i++) {
    const r = randRange(rand, 0.02, 0.055);
    const geom = new THREE.IcosahedronGeometry(r, 1);
    const { position } = geom.attributes;
    for (let v = 0; v < position.count; v++) {
      const p = new THREE.Vector3().fromBufferAttribute(position, v);
      const bump = 1 + 0.28 * (rand() - 0.5);
      p.multiplyScalar(bump);
      position.setXYZ(v, p.x, p.y, p.z);
    }
    geom.computeVertexNormals();
    const knob = new THREE.Mesh(geom, mat);
    const off = randRange(rand, 0, spread);
    const ang = rand() * Math.PI * 2;
    knob.position.copy(tangent.clone().multiplyScalar(Math.cos(ang) * off))
      .addScaledVector(bitangent, Math.sin(ang) * off)
      .addScaledVector(n, r * 0.55);
    knob.castShadow = true;
    knob.receiveShadow = true;
    group.add(knob);
  }
  group.userData.formationType = 'coralloid';
  group.userData.touchPolished = false;
  return group;
}
