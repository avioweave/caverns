import * as THREE from 'three';

// Water features — two distinct behaviors per the README, not variations of one mesh:
//  - still pond: a flat, non-flowing surface
//  - pressurized under-floor seepage: steady upward flow/pressure, no eruption cycle
//    ("not a geyser, but it has pressure" — closer to an artesian seep than Old Faithful)

/**
 * A flat still-pond water surface.
 * @param {number} radius
 * @param {object} [opts]
 */
export function makeStillPond(radius = 1.6, opts = {}) {
  const geom = new THREE.CircleGeometry(radius, 32);
  geom.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color ?? 0x1c3b45,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.88,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.userData.waterType = 'still-pond';
  return mesh;
}

/**
 * Pressurized under-floor water seepage: a small raised mound of wet rock around a
 * point where water steadily wells up under pressure (no burst/eruption cycle — the
 * animation is a continuous slow upward surface ripple + a tiny persistent dome,
 * not a timed geyser plume).
 *
 * @param {object} [opts]
 * @param {number} [opts.radius=0.45]
 */
export function makePressurizedSeep(opts = {}) {
  const radius = opts.radius ?? 0.45;
  const group = new THREE.Group();

  const wetRock = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 1.6, 24),
    new THREE.MeshStandardMaterial({ color: 0x3a362e, roughness: 0.25, metalness: 0.05 })
  );
  wetRock.rotation.x = -Math.PI / 2;
  group.add(wetRock);

  const domeGeom = new THREE.SphereGeometry(radius, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const domeMat = new THREE.MeshStandardMaterial({
    color: 0x2c4c55,
    roughness: 0.05,
    metalness: 0.2,
    transparent: true,
    opacity: 0.8,
  });
  const dome = new THREE.Mesh(domeGeom, domeMat);
  dome.position.y = 0.01;
  group.add(dome);

  group.userData.waterType = 'pressurized-seep';
  group.userData.domeMesh = dome;
  // Continuous gentle upward pressure, never a burst: a small, bounded sine wobble on
  // the dome's height/scale. No amplitude growth, no cycle reset — steady-state only.
  group.userData.update = (t) => {
    const wobble = 1 + Math.sin(t * 1.6) * 0.04;
    dome.scale.set(wobble, 1 + Math.sin(t * 1.6) * 0.03, wobble);
  };
  return group;
}
