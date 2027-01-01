import * as THREE from 'three';
import { mulberry32, hashSeed, mixSeed, randRange, randPick } from './rng.js';
import { makePassage, defaultPassageRadiusFn } from './passage.js';
import { makeStalactite, makeStalagmite, makeColumn, makeFlowstone, makeDrapery } from './formations.js';
import { makeConcreteWalkway, makeRoughWalkway, buildWalkwayRibbon, buildRailing } from './walkway.js';
import { makeCaveLight, wireSwitchToFixtures } from './lighting.js';
import { makeStillPond, makePressurizedSeep } from './water.js';
import { makeEntryway } from './entryway.js';
import { makeOrganChamber, makeStalacpipeOrgan } from './organ.js';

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
// marked touch-polished (the tour-guide-callout formation).
//
// Re-audit change (this pass): the main route now genuinely curves in plan (an S-bend,
// not one straight diagonal), and every lateral/heading calculation below uses the
// curve's OWN local tangent at each point (acrossAt/headingAt) instead of one fixed
// global direction — the old code computed a single `across` vector from the path's net
// direction and reused it everywhere, which is why the route still read as straight
// even though the floor height dipped. The organ is also fully restructured: it used to
// be eight "tuned stalactites" standing in a row against one wall of the tour chamber,
// architecturally wrong against the real Great Stalacpipe Organ (Luray), whose ~37
// struck stalactites are scattered across an entire dedicated 3.5-acre room. It now
// lives in its own large domed chamber (makeOrganChamber), reached by a short side
// corridor off the main route, with every note hanging from its own distinct point
// across that chamber's ceiling.

/**
 * @param {number|string} seed
 * @param {object} [opts]
 * @param {number} [opts.length=46] total passage length, metres
 * @param {number} [opts.formationCount=22] number of natural formations
 * @returns {{deckPointAt: (t:number)=>THREE.Vector3, group: THREE.Group, switches: object[], lights: object[], organ: object,
 *   formations: THREE.Mesh[], walkway: {rough: THREE.Group, finished: THREE.Group},
 *   waterFeatures: THREE.Object3D[], entryway: THREE.Group, bounds: object[], update: (dt:number)=>void}}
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

  // --- passage centerline: a real S-curve in plan, not a straight diagonal -------
  const pathPoints = [];
  const waypointCount = 11;
  const bendAmplitude = Math.min(5.5, length * 0.14);
  for (let i = 0; i < waypointCount; i++) {
    const t = i / (waypointCount - 1);
    const bend = Math.sin(t * Math.PI * 1.35) * bendAmplitude * (1 - Math.exp(-t * 6));
    const x = descent.x + t * length * 0.12 + bend;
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

  // Local frame at parametric position t, derived from the curve's OWN tangent there
  // (replaces the old single global `across`/`heading` computed once from net
  // direction) — this is what actually makes lateral offsets track a curving route.
  const UP = new THREE.Vector3(0, 1, 0);
  function tangentXZAt(t) {
    const tan = curve.getTangentAt(t);
    const v = new THREE.Vector3(tan.x, 0, tan.z);
    return v.lengthSq() > 1e-8 ? v.normalize() : new THREE.Vector3(0, 0, 1);
  }
  function acrossAt(t) {
    const f = tangentXZAt(t);
    return new THREE.Vector3(f.z, 0, -f.x);
  }
  function headingAt(t) {
    const f = tangentXZAt(t);
    return Math.atan2(f.x, f.z);
  }

  const ray = new THREE.Raycaster();
  function ceilingAt(base) {
    ray.set(base.clone().addScaledVector(UP, 1), UP);
    return ray.intersectObject(passage, false)[0].point;
  }

  const walkwayRand = mulberry32(mixSeed(baseSeed, 'walkway'));
  function floorPointAt(t, lateral = 0) {
    const point = curve.getPointAt(t).addScaledVector(acrossAt(t), lateral);
    point.y -= floorDepth;
    return point;
  }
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
    const heading = headingAt(t);
    const forward = tangentXZAt(t);
    const across = acrossAt(t);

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
  pond.userData.t = 0.28;
  seep.userData.t = 0.74;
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
    const fixtures = highlights.map((formation, hi) => {
      const target = new THREE.Box3().setFromObject(formation).getCenter(new THREE.Vector3());
      const t = formation.userData.t;
      const side = Math.sign(target.clone().sub(deckPointAt(t)).dot(acrossAt(t)));
      const offset = Math.sign(center - t) * 0.65 / curve.getLength();
      const fixtureT = THREE.MathUtils.clamp(t + offset, 0, 1);
      const fixturePos = floorPointAt(fixtureT, side * 1.04);
      fixturePos.y += 0.05;
      // Only the first fixture per chamber casts a real shadow — every accent light
      // casting shadows at once is prohibitively expensive on software rendering.
      const fixture = makeCaveLight(lightRand, fixturePos, target, { intensity: 24, castShadow: hi === 0 });
      fixture.group.userData.t = formation.userData.t;
      group.add(fixture.group);
      return fixture;
    });
    lights.push(...fixtures);
    const switchPos = deckPointAt(center);
    switchPos.addScaledVector(acrossAt(center), 1.03);
    switchPos.y += 1.1;
    const sw = wireSwitchToFixtures(switchPos, fixtures);
    sw.group.rotation.y = headingAt(center) - Math.PI / 2;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.2, 0.045), passage.material);
    post.position.set(0, -0.6, -0.035);
    sw.group.add(post);
    group.add(sw.group);
    switches.push(sw);
  }

  // --- organ chamber: a dedicated large room off a short side corridor, not a row of
  // stalactites along the main route (see module-top comment for why). ---------------
  const organRand = mulberry32(mixSeed(baseSeed, 'organ'));
  const branchT = 0.74;
  const branchSide = -1; // opposite the pressurized seep, which sits on +1 at this t
  const mainRadiusAtBranch = defaultPassageRadiusFn(branchT);
  const branchMouth = floorPointAt(branchT, branchSide * (mainRadiusAtBranch * 0.85));
  const branchAcross = acrossAt(branchT);
  const corridorLen = 4.2;
  const chamberRadius = 4.6;
  const chamberOffset = mainRadiusAtBranch * 0.85 + corridorLen + chamberRadius;
  const chamberFloorCenter = floorPointAt(branchT, branchSide * chamberOffset);
  const chamberHeight = 5.4;

  const chamber = makeOrganChamber(organRand, { radius: chamberRadius, height: chamberHeight });
  chamber.group.position.copy(chamberFloorCenter);
  chamber.group.position.y -= 0.05;
  group.add(chamber.group);

  // Simple rectangular connecting corridor (box tunnel, viewed from inside).
  const corridorMat = new THREE.MeshStandardMaterial({ color: 0x554d46, roughness: 0.97, side: THREE.BackSide });
  const corridor = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.5, corridorLen + chamberRadius * 0.3), corridorMat);
  const corridorMid = branchMouth.clone().addScaledVector(branchAcross, branchSide * (corridorLen / 2 + chamberRadius * 0.15));
  corridor.position.copy(corridorMid);
  corridor.position.y += 1.1;
  corridor.rotation.y = headingAt(branchT) + Math.PI / 2;
  corridor.receiveShadow = true;
  group.add(corridor);

  // A short concrete spur walkway into the chamber, so the tour route (and the free
  // walk camera) can actually reach the organ room on foot.
  const spurPts = [0, 0.5, 1].map(u => {
    const p = branchMouth.clone().addScaledVector(branchAcross, branchSide * u * (corridorLen + chamberRadius * 0.4));
    p.y = branchMouth.y + 0.02;
    return p;
  });
  const spur = makeConcreteWalkway(organRand, spurPts, { width: 1.6 });
  group.add(spur);

  const organ = makeStalacpipeOrgan(organRand, chamber, { count: 8 });
  organ.group.position.copy(chamber.group.position);
  group.add(organ.group);
  organ.listenPoint = chamber.group.position.clone().add(chamber.group.userData.listenPoint);

  group.userData.descentPoint = descent;
  group.userData.curve = curve;
  group.userData.acrossAt = acrossAt;
  group.userData.headingAt = headingAt;

  // Collision/bounds list for the free-walk camera (and anything else that needs to
  // know "am I inside navigable space"): the main tube (curve + radius profile,
  // sampled), the side corridor (a line segment with a fixed half-width), and the
  // organ chamber (a circle). Kept simple and serializable on purpose.
  const bounds = [
    { type: 'tube', curve, radiusFn: defaultPassageRadiusFn, floorDepth },
    {
      type: 'segment',
      a: branchMouth.clone(),
      b: branchMouth.clone().addScaledVector(branchAcross, branchSide * (corridorLen + chamberRadius * 0.4)),
      radius: 1.4,
    },
    { type: 'circle', center: chamber.group.position.clone(), radius: chamberRadius - 0.3 },
    // The entryway building (exterior approach + interior + gift shop) is also real
    // navigable space for the free-walk camera, not just the underground route.
    {
      type: 'box',
      min: new THREE.Vector3(-entryway.userData.footprint.width / 2 + 0.3, 0, -entryway.userData.footprint.depth / 2 + 0.3),
      max: new THREE.Vector3(entryway.userData.footprint.width / 2 - 0.3, entryway.userData.footprint.height, entryway.userData.footprint.depth * 2.4),
      floorY: 0,
    },
  ];

  let elapsed = 0;
  return {
    group,
    deckPointAt,
    acrossAt,
    headingAt,
    switches,
    lights,
    organ,
    formations,
    walkway: { rough: roughWalkway, finished: finishedWalkway },
    waterFeatures,
    entryway,
    bounds,
    update(dt) {
      elapsed += dt;
      organ.update(dt);
      for (const w of waterFeatures) {
        if (w.userData.update) w.userData.update(elapsed);
      }
    },
  };
}
