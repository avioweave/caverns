import * as THREE from 'three';
import { patchMaterial, HASH_GLSL, NOISE_GLSL, glsl } from '@avioweave/materials/core';
import { randRange } from './rng.js';

// Cave passage / chamber shell: a tunnel mesh built by ring-stacking cross-sections
// along a centerline curve, same technique as formations.js but following a 3D path
// instead of a straight local +Y axis. Chambers are just wider points along the same
// radius profile — "rooms at junctions" per the README's scope note, not a separate
// geometry type.
//
// Faces point inward (the camera walks inside the tube) via reversed winding order,
// which is the opposite convention from formations/walkway meshes that are viewed
// from outside.

/**
 * Build a tunnel/chamber shell along a given centerline.
 *
 * @param {() => number} rand seeded PRNG
 * @param {THREE.Vector3[]} pathPoints centerline waypoints, at least 2
 * @param {object} [opts]
 * @param {(t:number)=>number} [opts.radiusFn] radius at parametric position t in [0,1];
 *   default is a passage that widens into two chambers.
 * @param {number} [opts.tubularSegments=120]
 * @param {number} [opts.radialSegments=16]
 * @param {number} [opts.floorDepth] flatten the floor this far below a horizontal route
 * @param {number} [opts.bumpiness=0.28] fraction of local radius perturbed by rock noise
 * @returns {{geometry: THREE.BufferGeometry, curve: THREE.CatmullRomCurve3}}
 */
export function buildPassageGeometry(rand, pathPoints, opts = {}) {
  const {
    radiusFn = defaultPassageRadiusFn,
    tubularSegments = 120,
    radialSegments = 16,
    floorDepth,
    bumpiness = 0.28,
    skylights = [],
    // Real bug (spot-checked independently of the pond/reflector fix): this tube's two
    // ring-stack ends were never capped, so ANY view direction that grazes close enough
    // to the t=0/t=1 rim to miss the curving side wall sails straight through the open
    // mouth into the renderer's empty scene background — reading as a flat, textureless
    // BLACK SILHOUETTE (confirmed live: a vertical/backward Raycaster from inside the
    // tube near t~0.1 returns ZERO hits out to far=200, i.e. genuinely no geometry in
    // that direction, not just unlit geometry). The one end that's EVER actually exposed
    // during normal play is t=0 on the main (segmentIndex 0) tube — nothing is ever built
    // "before" it, unlike t=1 which always has a next chained segment spliced on before
    // the camera can reach it (see cavern.js's own comment on ensureSegment). Default
    // both to false so every existing caller/test is untouched; cavern.js opts in for
    // the main segment's start only.
    capStart = false,
    capEnd = false,
  } = opts;

  if (!pathPoints || pathPoints.length < 2) {
    throw new Error('buildPassageGeometry requires at least 2 path points');
  }

  const curve = new THREE.CatmullRomCurve3(pathPoints, false, 'catmullrom', 0.5);
  const frames = floorDepth == null && curve.computeFrenetFrames(tubularSegments, false);

  const positions = [];
  const uvs = [];
  const indices = [];

  // coherent per-angle noise phase (shared across rings) so the wall noise reads as
  // rock texture rather than static
  const anglePhase = [];
  for (let a = 0; a < radialSegments; a++) anglePhase.push(rand() * Math.PI * 2);
  const alongPhase = rand() * 1000;

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    // The show cave has level cross-sections, even on a descent. Keep the
    // general Frenet-frame tube for callers with arbitrary 3D paths.
    const normal = frames ? frames.normals[i] : new THREE.Vector3()
      .crossVectors(new THREE.Vector3(0, 1, 0), curve.getTangentAt(t)).normalize();
    const binormal = frames ? frames.binormals[i] : new THREE.Vector3(0, 1, 0);
    const baseR = radiusFn(t);

    for (let seg = 0; seg <= radialSegments; seg++) {
      const theta = ((seg % radialSegments) / radialSegments) * Math.PI * 2;
      const bump =
        1 +
        bumpiness *
          0.5 *
          (Math.sin(theta * 5 + anglePhase[seg % radialSegments] + alongPhase) * 0.6 +
            Math.sin(theta * 2 - t * 20 + alongPhase) * 0.4);
      // Ease into the smooth lower wall near the spring line.
      const noise = frames ? 1 : THREE.MathUtils.smoothstep(Math.sin(theta), 0, 0.45);
      const r = Math.max(0.3, baseR * (1 + noise * (bump - 1)));
      const lower = !frames && Math.sin(theta) < 0;
      const cx = Math.cos(theta) * (lower ? baseR : r);
      const cy = lower ? Math.max(-floorDepth, Math.sin(theta) * baseR) : Math.sin(theta) * r;
      const point = new THREE.Vector3()
        .copy(center)
        .addScaledVector(normal, cx)
        .addScaledVector(binormal, cy);
      positions.push(point.x, point.y, point.z);
      uvs.push(seg / radialSegments, t * 8);
    }
  }

  const ringVerts = radialSegments + 1;
  // Real "oculus" openings in the ceiling: an upper passage's own lighting/formations
  // become genuinely visible looking up through one of these, not painted on. A quad
  // inside a skylight window (both its along-tube position and its ring angle near the
  // window's center) is simply never triangulated — an actual hole in the mesh, which
  // is what lets the shaft/upper-tunnel geometry behind it show through.
  function inSkylight(tQuad, thetaQuad) {
    for (const sk of skylights) {
      if (tQuad < sk.t0 || tQuad > sk.t1) continue;
      const center = sk.angleCenter ?? Math.PI / 2;
      let d = Math.abs(thetaQuad - center);
      d = Math.min(d, Math.PI * 2 - d);
      if (d <= (sk.angleHalfWidth ?? 0.5)) return true;
    }
    return false;
  }
  for (let i = 0; i < tubularSegments; i++) {
    const tQuad = (i + 0.5) / tubularSegments;
    for (let seg = 0; seg < radialSegments; seg++) {
      const thetaQuad = ((seg + 0.5) / radialSegments) * Math.PI * 2;
      if (inSkylight(tQuad, thetaQuad)) continue;
      const a = i * ringVerts + seg;
      const b = a + 1;
      const c = a + ringVerts;
      const d = c + 1;
      // Along the route crossed with the ring tangent points into the tube.
      indices.push(a, c, b, b, c, d);
    }
  }

  const ringGridVertexCount = positions.length / 3;
  if (capStart || capEnd) {
    const t0 = curve.getTangentAt(0.0001);
    const t1 = curve.getTangentAt(0.9999);
    if (capStart) addRingCap(positions, uvs, indices, 0, ringVerts, radialSegments, t0);
    if (capEnd) addRingCap(positions, uvs, indices, tubularSegments * ringVerts, ringVerts, radialSegments, t1.clone().negate());
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  geom.userData.ringGridVertexCount = ringGridVertexCount;
  return { geometry: geom, curve };
}

/**
 * Fan-triangulate a flat cap across one ring of already-pushed vertices (adds one new
 * centroid vertex, auto-winds each fan triangle so its normal points toward `outward`).
 * Same pattern as formations.js's addRingCap, kept local here per that file's own
 * precedent of not sharing this one helper across modules.
 */
function addRingCap(positions, uvs, indices, ringStart, ringVerts, radialSegments, outward) {
  let cx = 0, cy = 0, cz = 0;
  for (let seg = 0; seg < radialSegments; seg++) {
    const i = (ringStart + seg) * 3;
    cx += positions[i]; cy += positions[i + 1]; cz += positions[i + 2];
  }
  cx /= radialSegments; cy /= radialSegments; cz /= radialSegments;
  const centerIdx = positions.length / 3;
  positions.push(cx, cy, cz);
  uvs.push(0.5, 0.5);
  for (let seg = 0; seg < radialSegments; seg++) {
    const a = ringStart + seg;
    const b = ringStart + seg + 1;
    pushAutoTriCap(positions, indices, centerIdx, a, b, outward);
  }
}

/** Same auto-winding trick as formations.js/walkway.js's local helpers. */
function pushAutoTriCap(positions, indices, a, b, c, outward) {
  const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
  const bx = positions[b * 3], by = positions[b * 3 + 1], bz = positions[b * 3 + 2];
  const cx = positions[c * 3], cy = positions[c * 3 + 1], cz = positions[c * 3 + 2];
  const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
  const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
  const nx = e1y * e2z - e1z * e2y;
  const ny = e1z * e2x - e1x * e2z;
  const nz = e1x * e2y - e1y * e2x;
  const dot = nx * outward.x + ny * outward.y + nz * outward.z;
  if (dot < 0) indices.push(a, c, b);
  else indices.push(a, b, c);
}

/** Default radius profile: narrower passage widening into two chamber bulges. */
export function defaultPassageRadiusFn(t) {
  const base = 2.6;
  const chamberA = Math.exp(-Math.pow((t - 0.28) / 0.1, 2)) * 2.4;
  const chamberB = Math.exp(-Math.pow((t - 0.72) / 0.12, 2)) * 3.0;
  const narrow = Math.sin(t * Math.PI) * 0.4; // slightly pinched at both ends
  return base + chamberA + chamberB + narrow;
}

/**
 * Real caverns are NOT a gently-varying tube of roughly one width (Lewis's own
 * complaint: "caverns are at odd shapes, sometimes very cramped, other times...")
 * — build a per-seed profile layered on top of defaultPassageRadiusFn's two named
 * chamber bulges that adds genuinely dramatic width/height swings: a few tight
 * crawl-space SQUEEZES (low ceiling, narrow enough the walkway rail nearly brushes
 * both walls) and at least one GRAND bulge well beyond either named chamber, all
 * placed deterministically from the given seed so every generateCavern(seed) call
 * reproduces the exact same shape.
 *
 * Clamped to a floor well above the fixed walkway width (finished tier is 1.8m
 * wide) so a squeeze is dramatic but never lets the tube wall clip through the
 * walkway/railing geometry.
 *
 * @param {() => number} rand seeded PRNG (same convention as the rest of this repo)
 * @param {object} [opts]
 * @param {number[]} [opts.avoidT] t-positions (e.g. named chamber centers, branch
 *   mouths) to keep clear of — squeezes/bulges are placed away from these by at
 *   least 0.08 in t so they don't collide with other seeded layout decisions.
 */
export function makeVariedPassageRadiusFn(rand, opts = {}) {
  const avoidT = opts.avoidT ?? [0.28, 0.72];
  const minRadius = 1.35; // floor: keeps the 1.8m-wide finished walkway clear of the wall

  function pickT() {
    for (let tries = 0; tries < 30; tries++) {
      const t = randRange(rand, 0.1, 0.92);
      if (avoidT.every((a) => Math.abs(t - a) > 0.09)) return t;
    }
    return randRange(rand, 0.1, 0.92);
  }

  const squeezeCount = 2 + Math.floor(rand() * 2); // 2-3 real cramped stretches
  const squeezes = Array.from({ length: squeezeCount }, () => ({
    t: pickT(),
    depth: randRange(rand, 0.55, 0.72), // fraction of radius pinched away at the center
    sigma: randRange(rand, 0.02, 0.035), // narrow window -> reads as a real squeeze, not a slow taper
  }));

  const grandT = pickT();
  const grandWidth = randRange(rand, 1.8, 2.8); // extra radius at the grand bulge's peak
  const grandSigma = randRange(rand, 0.05, 0.08);

  return function variedRadiusFn(t) {
    let r = defaultPassageRadiusFn(t);
    for (const sq of squeezes) {
      const falloff = Math.exp(-Math.pow((t - sq.t) / sq.sigma, 2));
      r *= 1 - sq.depth * falloff;
    }
    r += grandWidth * Math.exp(-Math.pow((t - grandT) / grandSigma, 2));
    return Math.max(minRadius, r);
  };
}

// Real limestone show-cave walls are NOT one flat color (NPS cave-geology guides):
// wet/actively-seeping zones read darker grey and glossy/damp; dry weathered zones
// read white-to-beige and porous/"spongy". Build that as a genuine noise-driven blend
// using @avioweave/materials' own shared GLSL chunks (HASH_GLSL/NOISE_GLSL) patched
// onto a real MeshStandardMaterial via patchMaterial — not a hand-rolled onBeforeCompile
// and not a flat MeshBasicMaterial/MeshLambertMaterial.
const DRY_ROCK = [0xcabfa0, 0.88, 0.04]; // color, roughness, metalness: porous, chalky, matte
const WET_ROCK = [0x4d5456, 0.18, 0.05]; // color, roughness, metalness: darker grey-green, glossy/damp

export function passageWallMaterial(opts = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color: DRY_ROCK[0],
    roughness: DRY_ROCK[1],
    metalness: DRY_ROCK[2],
    side: THREE.DoubleSide,
  });
  const dampBias = opts.dampBias ?? 0.0; // floor-proximity gets more wet weight; see cavern.js
  patchMaterial(mat, {
    key: 'cavewall-wet-dry',
    uniforms: {
      awDryColor: { value: new THREE.Color(DRY_ROCK[0]) },
      awWetColor: { value: new THREE.Color(WET_ROCK[0]) },
      awDampBias: { value: dampBias },
    },
    vertexPars: /* glsl */ `varying vec3 awWorldPos;`,
    vertex: {
      '#include <begin_vertex>': `awWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;`,
    },
    fragmentPars: glsl(NOISE_GLSL) + /* glsl */ `
      uniform vec3 awDryColor;
      uniform vec3 awWetColor;
      uniform float awDampBias;
      varying vec3 awWorldPos;
    `,
    fragment: {
      // Patch diffuseColor (before lighting) so roughness below can read the same
      // wetness factor consistently.
      map_fragment: {
        after: /* glsl */ `
          float awPatchFreq = awFbm2(awWorldPos.xz * 0.35 + awWorldPos.y * 0.12, 4);
          float awDripPool = smoothstep(0.55, 1.0, awFbm2(awWorldPos.xy * 0.9 - awWorldPos.z * 0.4, 3));
          float awWetness = clamp(awPatchFreq * 0.65 + awDripPool * 0.55 + awDampBias, 0.0, 1.0);
          diffuseColor.rgb = mix(awDryColor, awWetColor, awWetness);
        `,
      },
      roughnessmap_fragment: {
        after: /* glsl */ `
          float awWetR = clamp(awFbm2(awWorldPos.xz * 0.35 + awWorldPos.y * 0.12, 4) * 0.65
            + smoothstep(0.55, 1.0, awFbm2(awWorldPos.xy * 0.9 - awWorldPos.z * 0.4, 3)) * 0.55 + awDampBias, 0.0, 1.0);
          roughnessFactor = mix(${DRY_ROCK[1].toFixed(3)}, ${WET_ROCK[1].toFixed(3)}, awWetR);
        `,
      },
    },
  });
  mat.userData.dampBias = dampBias;
  return mat;
}

/**
 * Convenience: build a positioned, textured passage mesh ready to add to a scene.
 * @param {() => number} rand
 * @param {THREE.Vector3[]} pathPoints
 * @param {object} [opts]
 */
export function makePassage(rand, pathPoints, opts = {}) {
  const { geometry, curve } = buildPassageGeometry(rand, pathPoints, opts);
  const mesh = new THREE.Mesh(geometry, passageWallMaterial());
  mesh.receiveShadow = true;
  mesh.userData.curve = curve;
  return mesh;
}
