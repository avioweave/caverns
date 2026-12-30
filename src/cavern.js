import * as THREE from 'three';
import { mulberry32, hashSeed, mixSeed, randRange, randPick } from './rng.js';
import { makePassage, defaultPassageRadiusFn } from './passage.js';
import { makeStalactite, makeStalagmite, makeColumn } from './formations.js';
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
 * @returns {{group: THREE.Group, switches: object[], lights: object[], organ: object,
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
  const passage = makePassage(passageRand, pathPoints, { radiusFn: defaultPassageRadiusFn });
  passage.userData.radiusFn = defaultPassageRadiusFn;
  group.add(passage);
  const curve = passage.userData.curve;

  const floorPointAt = (t, lateral = 0) => {
    const center = curve.getPointAt(Math.min(1, Math.max(0, t)));
    const r = defaultPassageRadiusFn(t);
    return new THREE.Vector3(center.x + lateral, center.y - r * 0.62, center.z);
  };
  const ceilingPointAt = (t, lateral = 0) => {
    const center = curve.getPointAt(Math.min(1, Math.max(0, t)));
    const r = defaultPassageRadiusFn(t);
    return new THREE.Vector3(center.x + lateral, center.y + r * 0.72, center.z);
  };

  // --- walkway: rough tier through the first half, finished tier through the second ---
  const walkwayRand = mulberry32(mixSeed(baseSeed, 'walkway'));
  const roughPts = [];
  const finishedPts = [];
  const walkwaySamples = 24;
  for (let i = 0; i <= walkwaySamples; i++) {
    const t = (i / walkwaySamples) * 0.52;
    roughPts.push(floorPointAt(t));
  }
  for (let i = 0; i <= walkwaySamples; i++) {
    const t = 0.5 + (i / walkwaySamples) * 0.5;
    finishedPts.push(floorPointAt(t));
  }
  const roughWalkway = makeRoughWalkway(walkwayRand, roughPts, { width: 1.5 });
  const finishedWalkway = makeConcreteWalkway(walkwayRand, finishedPts, { width: 1.8 });
  group.add(roughWalkway);
  group.add(finishedWalkway);

  // --- formations: stalactites, stalagmites, columns scattered along the passage ---
  const formationRand = mulberry32(mixSeed(baseSeed, 'formations'));
  const formations = [];
  const formationCount = opts.formationCount ?? 22;
  let touchPolishedAssigned = false;
  for (let i = 0; i < formationCount; i++) {
    const t = randRange(formationRand, 0.06, 0.96);
    const lateral = randRange(formationRand, -defaultPassageRadiusFn(t) * 0.55, defaultPassageRadiusFn(t) * 0.55);
    const kind = randPick(formationRand, ['stalactite', 'stalactite', 'stalagmite', 'stalagmite', 'column']);

    // the one touch-polished formation: a stalagmite right beside the finished walkway,
    // where tour guides would realistically let visitors reach it
    const isTouchCandidate = !touchPolishedAssigned && kind === 'stalagmite' && t > 0.6 && t < 0.85;
    const touchPolished = isTouchCandidate && formationRand() < 0.6;
    if (touchPolished) touchPolishedAssigned = true;

    let mesh;
    if (kind === 'stalactite') {
      const top = ceilingPointAt(t, lateral);
      mesh = makeStalactite(formationRand, { height: randRange(formationRand, 0.5, 1.6), touchPolished });
      mesh.position.copy(top);
    } else if (kind === 'stalagmite') {
      const base = floorPointAt(t, lateral);
      mesh = makeStalagmite(formationRand, { height: randRange(formationRand, 0.4, 1.3), touchPolished });
      mesh.position.copy(base);
    } else {
      const base = floorPointAt(t, lateral);
      const top = ceilingPointAt(t, lateral);
      mesh = makeColumn(formationRand, { height: top.y - base.y, touchPolished });
      mesh.position.copy(base);
    }
    mesh.userData.t = t;
    group.add(mesh);
    formations.push(mesh);
  }
  if (!touchPolishedAssigned && formations.length) {
    // guarantee at least one touch-polished formation exists even if the random pass
    // above never produced a qualifying stalagmite
    const stalagmites = formations.filter((m) => m.userData.formationType === 'stalagmite');
    const pick = stalagmites[0] ?? formations[0];
    pick.userData.touchPolished = true;
  }

  // --- water features ---------------------------------------------------------------
  const waterRand = mulberry32(mixSeed(baseSeed, 'water'));
  const waterFeatures = [];
  const pond = makeStillPond(randRange(waterRand, 1.0, 1.8));
  pond.position.copy(floorPointAt(0.4, randRange(waterRand, -0.6, 0.6)));
  pond.position.y += 0.01;
  group.add(pond);
  waterFeatures.push(pond);

  const seep = makePressurizedSeep();
  seep.position.copy(floorPointAt(0.82, randRange(waterRand, -0.4, 0.4)));
  seep.position.y += 0.01;
  group.add(seep);
  waterFeatures.push(seep);

  // --- lighting: colored spots aimed at formation highlights, plus wall switches ---
  const lightRand = mulberry32(mixSeed(baseSeed, 'lighting'));
  const lights = [];
  const switches = [];
  const highlightFormations = formations.filter((_, i) => i % 4 === 0).slice(0, 6);
  for (const formation of highlightFormations) {
    const fixturePos = formation.position.clone().add(new THREE.Vector3(randRange(lightRand, -0.8, 0.8), 0.3, randRange(lightRand, -0.8, 0.8)));
    const fixture = makeCaveLight(lightRand, fixturePos, formation.position);
    group.add(fixture.group);
    lights.push(fixture);
  }
  // one switch per chamber, each controlling the lights nearest it
  const chamberBounds = [
    { tCenter: 0.28, fixtures: lights.slice(0, Math.ceil(lights.length / 2)) },
    { tCenter: 0.72, fixtures: lights.slice(Math.ceil(lights.length / 2)) },
  ];
  for (const chamber of chamberBounds) {
    if (!chamber.fixtures.length) continue;
    const switchPos = floorPointAt(chamber.tCenter, defaultPassageRadiusFn(chamber.tCenter) * 0.9);
    switchPos.y += 1.1;
    const sw = wireSwitchToFixtures(switchPos, chamber.fixtures);
    group.add(sw.group);
    switches.push(sw);
  }

  // --- Luray-style tuned-stalactite organ (nice-to-have easter egg) -----------------
  const organRand = mulberry32(mixSeed(baseSeed, 'organ'));
  const organOrigin = ceilingPointAt(0.78, -defaultPassageRadiusFn(0.78) * 0.3);
  const organ = makeStalacpipeOrgan(organRand, organOrigin, { count: 8 });
  group.add(organ.group);

  group.userData.descentPoint = descent;
  group.userData.curve = curve;

  let elapsed = 0;
  return {
    group,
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
