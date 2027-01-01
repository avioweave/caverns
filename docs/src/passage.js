import * as THREE from 'three';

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
  for (let i = 0; i < tubularSegments; i++) {
    for (let seg = 0; seg < radialSegments; seg++) {
      const a = i * ringVerts + seg;
      const b = a + 1;
      const c = a + ringVerts;
      const d = c + 1;
      // Along the route crossed with the ring tangent points into the tube.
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
  return { geometry: geom, curve };
}

/** Default radius profile: narrower passage widening into two chamber bulges. */
export function defaultPassageRadiusFn(t) {
  const base = 2.6;
  const chamberA = Math.exp(-Math.pow((t - 0.28) / 0.1, 2)) * 2.4;
  const chamberB = Math.exp(-Math.pow((t - 0.72) / 0.12, 2)) * 3.0;
  const narrow = Math.sin(t * Math.PI) * 0.4; // slightly pinched at both ends
  return base + chamberA + chamberB + narrow;
}

export function passageWallMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0x5f564c,
    roughness: 0.98,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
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
