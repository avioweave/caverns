import * as THREE from 'three';
import { mulberry32, hashSeed, mixSeed, randRange, randPick } from './rng.js';
import { makePassage, defaultPassageRadiusFn } from './passage.js';
import { makeStalactite, makeStalagmite, makeColumn, makeFlowstone, makeDrapery } from './formations.js';
import { makeConcreteWalkway, makeRoughWalkway } from './walkway.js';
import { makeCaveLight, wireSwitchToFixtures } from './lighting.js';
import { makeStillPond, makePressurizedSeep } from './water.js';
import { makeEntryway } from './entryway.js';
import { makeStalacpipeOrgan } from './organ.js';

// Top-level assembler: generateCavern(seed, opts) wires every piece above into one
// THREE.Group plus a metadata object the demo (or any host) can use to drive the UI
// (switch list, light list, organ notes) without reaching into scene internals.
//
// Layout judgment call (not specified verbatim by the README, decided here): the
// entryway's descent shaft drops into the FIRST chamber, which is the original rough-
// exploration section (crude walkway, pickaxe marks, no railing) — the show-cave tour
// then continues into the SECOND, larger chamber on the finished concrete-and-railing
// path, matching how real show caves like Skyline/Luray open a rough original find into
// a developed tourist route. One stalagmite near the walkway in the finished chamber is
// marked touch-polished (the tour-guide-callout formation); the organ sits on the wall
// of the finished chamber, mirroring Luray's layout where the Stalacpipe Organ is deep
// in the developed part of the cave, not the rough entrance.

/**
 * @param {number|string} seed
 * @param {object} [opts]
 * @param {number} [opts.length=46] total passage length, metres
 * @param {number} [opts.formationCount=22] number of natural formations
 * @returns {{deckPointAt: (t:number)=>THREE.Vector3, group: THREE.Group, switches: object[], lights: object[], organ: object,
 *   formations: THREE.Mesh[], walkway: {rough: THREE.Group, finished: THREE.Group},
 *   waterFeatures: THREE.Object3D[], entryway: THREE.Group, update: (dt:number)=>void}}
 */
export function generateCavern(seed, opts = {}) {
  const baseSeed = hashSeed(seed);
  const length = opts.length ?? 46;
  const group = new THREE.Group();

  // --- entryway -----------------------------------------------------------------
  const entryRand = mulberry32(mixSeed(baseSeed, 'entryway'));
  const entryway = makeEntryway(entryRand);
  group.add(entryway);
  const descent = entryway.userData.descentPoint.clone();

  // --- passage centerline ---------------------------------------------------------
  const pathPoints = [];
  const waypointCount = 9;
  for (let i = 0; i < waypointCount; i++) {
    const t = i / (waypointCount - 1);
    const x = descent.x + t * length * 0.25;
    const z = descent.z + t * length;
    const y = descent.y - t * 3.2 - Math.sin(t * Math.PI) * 1.1; // gentle descent, slight dip mid-cave
    pathPoints.push(new THREE.Vector3(x, y, z));
  }

  const passageRand = mulberry32(mixSeed(baseSeed, 'passage'));
  const floorDepth = 1.85;
  const passage = makePassage(passageRand, pathPoints, { floorDepth, radialSegments: 32 });
  passage.userData.radiusFn = defaultPassageRadiusFn;
  group.add(passage);
  const curve = passage.userData.curve;
  const forward = new THREE.Vector3(0.25, 0, 1).normalize();
  const across = new THREE.Vector3(forward.z, 0, -forward.x);
  const heading = Math.atan2(forward.x, forward.z);
  const floorPointAt = (t, lateral = 0) => {
    const point = curve.getPointAt(t).addScaledVector(across, lateral);
    point.y -= floorDepth;
    return point;
  };
  // Sample the actual noisy roof, including the slopes into each chamber.
  const ray = new THREE.Raycaster();
  const up = new THREE.Vector3(0, 1, 0);
  function ceilingAt(base) {
    ray.set(base.clone().addScaledVector(up, 1), up);
    return ray.intersectObject(passage, false)[0].point;
  }

  const walkwayRand = mulberry32(mixSeed(baseSeed, 'walkway'));
  function deckPointAt(t) {
    const p = floorPointAt(t);
    p.y += 0.11;
    return p;
  }
  const roughPts = Array.from({ length: 49 }, (_, i) => deckPointAt(i / 96));
  const finishedPts = Array.from({ length: 25 }, (_, i) => deckPointAt(0.5 + i / 48));
  const finishedWidth = 1.8;
  const roughWalkway = makeRoughWalkway(walkwayRand, roughPts, { width: 1.5, joinConcreteWidth: finishedWidth });
  const finishedWalkway = makeConcreteWalkway(walkwayRand, finishedPts, { width: finishedWidth });
  group.add(roughWalkway, finishedWalkway);

  // Reserve the first five slots so even small layouts have a real polished
  // stalagmite and a representative mix. Keep the path and water clear.
  const rand = mulberry32(mixSeed(baseSeed, 'formations'));
  const formations = [];
  const formationCount = opts.formationCount ?? 22;
  const kinds = ['stalagmite', 'flowstone', 'column', 'drapery', 'stalactite'];
  for (let i = 0; i < formationCount; i++) {
    const kind = kinds[i] ?? randPick(rand, ['stalactite', 'stalagmite', 'column', 'stalactite', 'stalagmite']);
    const touchPolished = i === 0;
    let t = randRange(rand, 0.06, 0.95);
    let side = rand() < 0.5 ? -1 : 1;
    if (touchPolished) t = randRange(rand, 0.61, 0.66);
    if (kind === 'flowstone') t = randRange(rand, 0.26, 0.30);
    if (kind === 'drapery') t = randRange(rand, 0.55, 0.59);
    if (kind === 'column' && i === 2) t = randRange(rand, 0.35, 0.39);
    if (Math.abs(t - 0.28) < 0.08) side = 1;
    if (Math.abs(t - 0.74) < 0.07) side = -1;
    const radius = defaultPassageRadiusFn(t);
    const lateral = touchPolished ? 1.32 : side * randRange(rand, 1.4, Math.max(1.45, radius * 0.64));
    const base = floorPointAt(t, lateral);
    base.y -= 0.06;

    let mesh;
    if (kind === 'flowstone') {
      // Local +X runs down the passage, +Z faces inward from the right wall.
      const origin = floorPointAt(t, radius);
      origin.y -= 0.24;
      mesh = makeFlowstone(rand, {
        width: Math.min(3.6, length * 0.1), height: 2.5, depth: 1.35,
        wallZ: (x, y) => {
          const r = defaultPassageRadiusFn(t + x / curve.getLength());
          return radius - Math.sqrt(Math.max(0, r * r - (y - floorDepth - 0.24) ** 2));
        },
      });
      mesh.rotation.y = heading - Math.PI / 2;
      mesh.position.copy(origin);
    } else if (kind === 'drapery') {
      const origin = floorPointAt(t, side * 1.4);
      mesh = makeDrapery(rand, {
        width: 2.2, height: randRange(rand, 1.8, 2.5),
        ceilingY: (x, z) => ceilingAt(origin.clone().addScaledVector(across, x).addScaledVector(forward, z)).y - origin.y,
      });
      mesh.rotation.y = heading;
      mesh.position.copy(origin);
    } else if (kind === 'stalactite') {
      const top = ceilingAt(base);
      mesh = makeStalactite(rand, {
        height: randRange(rand, 0.8, 2.3), baseRadius: randRange(rand, 0.13, 0.32),
      });
      mesh.position.copy(top);
      mesh.position.y += 0.12;
    } else if (kind === 'stalagmite') {
      mesh = makeStalagmite(rand, {
        height: touchPolished ? 1.42 : randRange(rand, 0.6, 1.8),
        baseRadius: randRange(rand, 0.22, 0.34), tipRadius: randRange(rand, 0.04, 0.09), touchPolished,
      });
      mesh.position.copy(base);
    } else {
      mesh = makeColumn(rand, {
        height: ceilingAt(base).y - base.y + 0.18, waistRadius: randRange(rand, 0.1, 0.2),
        waistAt: randRange(rand, 0.35, 0.65), bottomRadius: 0.38, topRadius: 0.34,
      });
      mesh.position.copy(base);
    }
    mesh.userData.t = t;
    group.add(mesh);
    formations.push(mesh);
  }

  const waterRand = mulberry32(mixSeed(baseSeed, 'water'));
  const pond = makeStillPond(randRange(waterRand, 1.05, 1.3));
  const seep = makePressurizedSeep();
  const waterFeatures = [pond, seep];
  // Level water on low rock shelves. The bases extend into the sloping floor.
  for (const [feature, t, lateral, radius] of [
    [pond, 0.28, -2.5, pond.geometry.parameters.radius],
    [seep, 0.74, 2, 0.72],
  ]) {
    const pos = floorPointAt(t, lateral);
    pos.y += 0.06 + 8 * radius / length;
    // The rim intersects the edge of the disk at an angle, hiding its
    // underside without putting another flat face at the water level.
    const profile = [
      new THREE.Vector2(0, -0.05),
      new THREE.Vector2(radius - 0.08, -0.05),
      new THREE.Vector2(radius, 0.035),
      new THREE.Vector2(radius + 0.09, 0.02),
      new THREE.Vector2(radius + 0.25, -1),
    ];
    const shelf = new THREE.Mesh(new THREE.LatheGeometry(profile, 32), passage.material);
    shelf.position.copy(pos);
    feature.position.copy(pos);
    group.add(shelf, feature);
  }

  // Select and wire highlights within each chamber, independently of creation order.
  const lightRand = mulberry32(mixSeed(baseSeed, 'lighting'));
  const lights = [];
  const switches = [];
  for (const [index, center] of [0.28, 0.72].entries()) {
    const highlights = formations.filter(f => Math.floor(f.userData.t * 2) === index).slice(0, 3);
    if (!highlights.length) continue;
    const fixtures = highlights.map(formation => {
      const target = new THREE.Box3().setFromObject(formation).getCenter(new THREE.Vector3());
      const t = formation.userData.t;
      const side = Math.sign(target.clone().sub(deckPointAt(t)).dot(across));
      const offset = Math.sign(center - t) * 0.65 / curve.getLength();
      const fixturePos = floorPointAt(THREE.MathUtils.clamp(t + offset, 0, 1), side * 1.04);
      fixturePos.y += 0.05;
      const fixture = makeCaveLight(lightRand, fixturePos, target, { intensity: 24 });
      fixture.group.userData.t = formation.userData.t;
      group.add(fixture.group);
      return fixture;
    });
    lights.push(...fixtures);
    const switchPos = deckPointAt(center);
    switchPos.addScaledVector(across, 1.03);
    switchPos.y += 1.1;
    const sw = wireSwitchToFixtures(switchPos, fixtures);
    sw.group.rotation.y = heading - Math.PI / 2;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.2, 0.045), passage.material);
    post.position.set(0, -0.6, -0.035);
    sw.group.add(post);
    group.add(sw.group);
    switches.push(sw);
  }

  const organRand = mulberry32(mixSeed(baseSeed, 'organ'));
  const organOrigin = floorPointAt(0.76, -1.225);
  const organ = makeStalacpipeOrgan(organRand, organOrigin, { count: 8 });
  for (const [i, note] of organ.notes.entries()) {
    const top = ceilingAt(organOrigin.clone().addScaledVector(across, i * 0.35));
    top.y += 0.05;
    note.stalactite.position.copy(top);
    note.strikerGroup.position.copy(top);
    note.strikerGroup.rotation.y = heading;
  }
  group.add(organ.group);

  group.userData.descentPoint = descent;
  group.userData.curve = curve;

  let elapsed = 0;
  return {
    group,
    deckPointAt,
    switches,
    lights,
    organ,
    formations,
    walkway: { rough: roughWalkway, finished: finishedWalkway },
    waterFeatures,
    entryway,
    update(dt) {
      elapsed += dt;
      organ.update(dt);
      for (const w of waterFeatures) {
        if (w.userData.update) w.userData.update(elapsed);
      }
    },
  };
}
