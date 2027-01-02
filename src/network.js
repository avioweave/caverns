import * as THREE from 'three';
import { makePassage, defaultPassageRadiusFn } from './passage.js';
import { randRange, randPick } from './rng.js';
import { makeStalactite, makeStalagmite, makeColumn, makeCoralloid, makeSodaStraw } from './formations.js';
import { makeCaveLight } from './lighting.js';
import { makeBarrierGate } from './barrier.js';
import { makeRoughWalkway } from './walkway.js';

// Real branching cave network: the seed drives genuine STRUCTURE (branch count,
// junction points, dead-end vs. chamber vs. loop-back topology, room shape), not just
// where formations sit on one fixed skeleton. Grounded in how real show/wild caves like
// Mammoth Cave and Luray are actually laid out: a main through-route with side galleries
// that sometimes dead-end, sometimes open into a second room, and sometimes loop back
// into the main passage further along — plus an upper-level passage that is visible
// (and, off-tour, walkable) above parts of the main route.

/**
 * Decide the network's topology for this seed: how many branches, where they leave the
 * main route, what kind each one is, and where the upper tunnel/oculus sits. Pure
 * planning (no THREE objects) so it's easy to unit-test that different seeds produce
 * different plans.
 *
 * @param {() => number} rand
 * @param {object} [opts]
 * @param {number[]} [opts.reservedT] t-positions already spoken for (e.g. the organ branch)
 */
export function planNetwork(rand, opts = {}) {
  const reserved = [...(opts.reservedT ?? [])];

  const branchCount = 1 + Math.floor(rand() * 3); // 1, 2 or 3 — varies by seed
  const kinds = ['deadend', 'chamber', 'loop'];
  const branches = [];
  for (let i = 0; i < branchCount; i++) {
    let t, tries = 0;
    do { t = randRange(rand, 0.16, 0.88); tries++; } while (reserved.some((u) => Math.abs(u - t) < 0.1) && tries < 25);
    reserved.push(t);
    const side = rand() < 0.5 ? -1 : 1;
    const kind = randPick(rand, kinds);
    const corridorLen = randRange(rand, 3.2, kind === 'loop' ? 9.5 : 6.5);
    const roomRadius = kind === 'deadend' ? randRange(rand, 1.1, 1.9) : randRange(rand, 2.3, 3.6);
    const roomShape = randPick(rand, ['round', 'dome', 'elongated']);
    let loopBackT = null;
    if (kind === 'loop') {
      loopBackT = THREE.MathUtils.clamp(t + randRange(rand, 0.12, 0.24), 0.05, 0.95);
      reserved.push(loopBackT);
    }
    const wiggle = randRange(rand, -1, 1);
    branches.push({ index: i, t, side, kind, corridorLen, roomRadius, roomShape, loopBackT, wiggle, seed: Math.floor(rand() * 1e9) });
  }
  let upperT;
  let tries = 0;
  do { upperT = randRange(rand, 0.28, 0.62); tries++; } while (reserved.some((u) => Math.abs(u - upperT) < 0.07) && tries < 25);
  const upperTunnel = {
    t: upperT,
    shaftHeight: randRange(rand, 3.2, 4.8),
    halfLength: randRange(rand, 5, 8.5),
    curveAmp: randRange(rand, 1.2, 3.2),
    curveFreq: randRange(rand, 0.8, 2.0),
  };
  reserved.push(upperT);

  // Overlook: "you can look over a rail and see another path further down below" —
  // a window punched in the main tube's own FLOOR (beyond the walkway's own footprint,
  // where the floor is flattened rock, not the walkway deck itself — see buildOverlook's
  // doc comment) revealing a genuinely separate, lower gallery visible through it.
  // Placed in the SECOND HALF of the route on purpose: that's where the finished
  // walkway tier (with its own railing on both sides, see cavern.js's finishedPts
  // range) runs, so "look over a rail" is literally true without building a bespoke
  // railing just for this one feature.
  let overlookT;
  tries = 0;
  do { overlookT = randRange(rand, 0.52, 0.88); tries++; } while (reserved.some((u) => Math.abs(u - overlookT) < 0.08) && tries < 25);
  const overlook = {
    t: overlookT,
    side: rand() < 0.5 ? -1 : 1,
    lateralFrac: randRange(rand, 0.62, 0.82), // fraction of local radius, beyond the 1.8m-wide deck's own half-width
    drop: randRange(rand, 4.5, 6.5), // metres the lower gallery sits below the main floor
    outFrac: randRange(rand, 1.3, 1.9), // how far beyond the opening the lower gallery sits, x local radius
    wander: randRange(rand, -2, 2),
  };
  return { branches, upperTunnel, overlook };
}

function branchRadiusFn(kind, roomShape, roomRadius) {
  const corridorR = 1.25;
  return (t) => {
    if (kind === 'deadend') {
      const bulge = Math.max(0, (t - 0.5) / 0.5);
      return corridorR + bulge * bulge * (roomRadius - corridorR);
    }
    if (kind === 'loop') {
      const mid = Math.sin(t * Math.PI);
      return corridorR + mid * 0.35;
    }
    if (roomShape === 'elongated') {
      const bulge = THREE.MathUtils.smoothstep(t, 0.4, 0.65) * (1 - THREE.MathUtils.smoothstep(t, 0.92, 1));
      return corridorR + bulge * (roomRadius - corridorR);
    }
    // 'round' and 'dome' both peak near the end; 'dome' gets extra height via opts.heightScale
    const center = 0.8;
    const g = Math.exp(-(((t - center) / 0.13) ** 2));
    return corridorR + g * (roomRadius - corridorR);
  };
}

/**
 * Build one branch's full geometry + contents off the main route.
 *
 * @param {() => number} rand seeded for this specific branch
 * @param {object} plan one entry from planNetwork().branches
 * @param {object} main { floorPointAt, acrossAt, headingAt, curve, floorDepth }
 * @returns {{group: THREE.Group, bound: object, gate: object, gateGroup: THREE.Object3D,
 *   formations: THREE.Object3D[], mouthPos: THREE.Vector3}}
 */
export function buildBranch(rand, plan, main) {
  const group = new THREE.Group();
  const mainRadiusFn = main.radiusFn ?? defaultPassageRadiusFn;
  const mainRadiusAtT = mainRadiusFn(plan.t);
  const mouth = main.floorPointAt(plan.t, plan.side * (mainRadiusAtT * 0.82));
  const across = main.acrossAt(plan.t);
  const heading = main.headingAt(plan.t);

  let endPoint;
  if (plan.kind === 'loop') {
    const mainRadiusAtLoop = mainRadiusFn(plan.loopBackT);
    endPoint = main.floorPointAt(plan.loopBackT, plan.side * (mainRadiusAtLoop * 0.82));
  } else {
    endPoint = mouth.clone().addScaledVector(across, plan.side * plan.corridorLen);
    endPoint.y += plan.kind === 'chamber' ? 0.1 : -0.05;
  }

  // Real 3D wander, not a straight segment: a couple of intermediate waypoints offset
  // by the branch's own seed so two branches of the same kind still look distinct.
  const mid1 = mouth.clone().lerp(endPoint, 0.35);
  mid1.addScaledVector(main.tangentXZAt(plan.t), plan.wiggle * 0.9);
  const mid2 = mouth.clone().lerp(endPoint, 0.7);
  mid2.addScaledVector(main.tangentXZAt(plan.t), -plan.wiggle * 0.6);
  mid2.y += plan.kind === 'chamber' ? 0.15 : 0;
  const waypoints = [mouth, mid1, mid2, endPoint];

  const radiusFn = branchRadiusFn(plan.kind, plan.roomShape, plan.roomRadius);
  const heightBoost = plan.roomShape === 'dome' ? 1.4 : 1.0;
  const passage = makePassage(rand, waypoints, {
    radiusFn: (t) => radiusFn(t) * (plan.roomShape === 'dome' ? THREE.MathUtils.lerp(1, heightBoost, t) : 1),
    floorDepth: main.floorDepth * 0.8,
    radialSegments: 20,
    tubularSegments: 48,
  });
  group.add(passage);
  const curve = passage.userData.curve;

  // A handful of formations scattered through the branch — sparser than the tour
  // chambers (this is deliberately the "undeveloped" look), with the wetter/rougher
  // species more common here: soda straws and coralloid popcorn, per real wild-cave
  // galleries away from the maintained tour route.
  const formations = [];
  const formationCount = plan.kind === 'deadend' ? 3 : plan.kind === 'loop' ? 2 : 5;
  for (let i = 0; i < formationCount; i++) {
    const t = randRange(rand, 0.3, 0.92);
    const r = radiusFn(t);
    const center = curve.getPointAt(t);
    const kindRoll = rand();
    let mesh;
    if (kindRoll < 0.4) {
      mesh = makeSodaStraw(rand, {});
      mesh.position.copy(center).setY(center.y + r * 0.85);
    } else if (kindRoll < 0.7) {
      mesh = makeCoralloid(rand, { normal: new THREE.Vector3(Math.cos(t * 7), 0.3, Math.sin(t * 5)) });
      mesh.position.copy(center).addScaledVector(new THREE.Vector3(1, 0, 0), r * 0.6);
      mesh.position.y -= main.floorDepth * 0.5;
    } else if (kindRoll < 0.85) {
      mesh = makeStalagmite(rand, { height: randRange(rand, 0.4, 1.1) });
      mesh.position.copy(center);
      mesh.position.y -= main.floorDepth * 0.75;
    } else {
      mesh = makeStalactite(rand, { height: randRange(rand, 0.5, 1.2) });
      mesh.position.copy(center).setY(center.y + r * 0.9);
    }
    mesh.userData.t = t;
    group.add(mesh);
    formations.push(mesh);
  }

  // One dim accent light so the branch isn't pitch black even before any mode logic
  // runs — spelunk mode replaces ambient cave lighting with the player's own headlamp,
  // but the prop itself stays present for tour-mode "you can see light in there" framing.
  const lightTarget = curve.getPointAt(Math.min(0.9, plan.kind === 'loop' ? 0.5 : 0.8));
  const fixture = makeCaveLight(rand, mouth.clone().addScaledVector(across, plan.side * 0.6).setY(mouth.y + 1.2), lightTarget, {
    intensity: 10, color: 0x8fa6a0,
  });
  group.add(fixture.group);

  // Real, visible barrier prop at the mouth — see barrier.js. Off by default (closed)
  // until cavern.js's setMode() says otherwise.
  const gateGroup = makeBarrierGate({ width: Math.min(2.2, mainRadiusAtT * 1.4) });
  gateGroup.position.copy(mouth);
  gateGroup.position.y += 0.02;
  gateGroup.rotation.y = heading + (plan.side > 0 ? Math.PI / 2 : -Math.PI / 2);
  gateGroup.userData.barrier.setOpen(false);
  group.add(gateGroup);

  const bound = {
    type: 'tube',
    curve,
    radiusFn,
    floorDepth: main.floorDepth * 0.8,
    tourAccessible: false,
    label: `branch-${plan.index}-${plan.kind}`,
  };

  return { group, bound, gate: gateGroup.userData.barrier, gateGroup, formations, mouthPos: mouth };
}

/**
 * Build the upper-level tunnel: a second passage riding above part of the main route,
 * connected by a vertical "oculus" shaft through a genuine hole in the main tube's
 * ceiling (see passage.js `skylights`) so it is visible looking up from below even
 * before anyone climbs it. In SPELUNK/COMBINED mode the shaft + upper tunnel are real
 * walkable bounds; in TOUR mode they're visible-only (gated, same as a branch).
 *
 * @param {() => number} rand
 * @param {object} plan upperTunnel entry from planNetwork()
 * @param {object} main { curve, floorDepth }
 */
export function buildUpperTunnel(rand, plan, main) {
  const group = new THREE.Group();
  const mainCurve = main.curve;
  const p0 = mainCurve.getPointAt(plan.t);
  const mainRadiusFn = main.radiusFn ?? defaultPassageRadiusFn;
  const mainRadius = mainRadiusFn(plan.t);
  const mainCeilingY = p0.y + mainRadius * 0.92;
  const shaftRadius = Math.max(0.55, mainRadius * 0.38);
  const upperFloorY = mainCeilingY + plan.shaftHeight;

  // Skylight hole punched into the MAIN tube at this t (applied by cavern.js when it
  // rebuilds the main passage with this plan's window — see cavern.js comment).
  const mainLen = mainCurve.getLength();
  const dt = Math.min(0.03, 1.1 / mainLen);
  const angleHalfWidth = Math.min(0.9, Math.asin(Math.min(0.95, shaftRadius / mainRadius)) + 0.15);
  const skylight = { t0: plan.t - dt, t1: plan.t + dt, angleCenter: Math.PI / 2, angleHalfWidth };

  // Vertical shaft: a short straight tube from the main ceiling up to the upper floor.
  const shaftBottom = new THREE.Vector3(p0.x, mainCeilingY - 0.2, p0.z);
  const shaftTop = new THREE.Vector3(p0.x, upperFloorY + 0.2, p0.z);
  const shaftMid = shaftBottom.clone().lerp(shaftTop, 0.5);
  const shaft = makePassage(rand, [shaftBottom, shaftMid, shaftTop], {
    radiusFn: () => shaftRadius,
    floorDepth: 0.1,
    radialSegments: 14,
    tubularSegments: 10,
  });
  group.add(shaft);

  // Visible light shaft: a soft, additive-blended cone of "light" falling from the
  // oculus down onto the main tube's floor below — Lewis's own words, "there are
  // feelings of how the light affects the cavern": the real hole in the ceiling
  // (passage.js skylights) is genuinely explorable geometry, but without a visible
  // beam it reads as just a dark gap rather than daylight/lamp-light spilling down.
  // Purely decorative (no collision, no shadow casting — cheap on this project's
  // SwiftShader/software-rendering baseline per AUDIT.md's lighting cost notes).
  const beamHeight = mainCeilingY - (p0.y - main.floorDepth * 0.2);
  const beamTopRadius = shaftRadius * 0.85;
  const beamBottomRadius = shaftRadius * 2.1;
  const beamGeom = new THREE.CylinderGeometry(beamTopRadius, beamBottomRadius, beamHeight, 16, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff3d6,
    transparent: true,
    opacity: 0.1,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
  });
  const beam = new THREE.Mesh(beamGeom, beamMat);
  beam.position.set(p0.x, mainCeilingY - beamHeight / 2, p0.z);
  beam.userData.lightShaft = true;
  group.add(beam);

  // A real warm point light riding partway down the shaft, so the beam's visual cone
  // is backed by actual illumination spilling onto the main tube's floor/walls below —
  // always on (daylight/lamp-light through the oculus, not a tour-mode fixture).
  const shaftLight = new THREE.PointLight(0xfff3d6, 12, 9, 1.8);
  shaftLight.position.set(p0.x, mainCeilingY - beamHeight * 0.3, p0.z);
  shaftLight.castShadow = false;
  group.add(shaftLight);

  // Upper tunnel: its own curving passage, parallel-ish above the main route, with its
  // own independent wiggle (curveAmp/curveFreq from the plan) so it reads as a genuinely
  // different passage, not a copy-pasted main tube lifted in Y.
  const upperPts = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1); // 0..1 across the upper tunnel's own length
    const z = p0.z + (u - 0.5) * plan.halfLength * 2;
    const wander = Math.sin(u * Math.PI * plan.curveFreq) * plan.curveAmp;
    upperPts.push(new THREE.Vector3(p0.x + wander, upperFloorY, z));
  }
  const upperRadiusFn = (t) => 1.6 + Math.sin(t * Math.PI) * 0.9;
  const upper = makePassage(rand, upperPts, {
    radiusFn: upperRadiusFn,
    floorDepth: 1.1,
    radialSegments: 20,
    tubularSegments: 40,
  });
  group.add(upper);
  const upperCurve = upper.userData.curve;

  // Formations + lighting so "stalactites up there and lighting" is real content, not
  // an empty tube: a denser stalactite/soda-straw ceiling cluster plus one warm fixture
  // aimed back down through the oculus, so the glow is visible from the main route below.
  const formations = [];
  for (let i = 0; i < 9; i++) {
    const t = randRange(rand, 0.1, 0.9);
    const r = upperRadiusFn(t);
    const center = upperCurve.getPointAt(t);
    const mesh = rand() < 0.5
      ? makeSodaStraw(rand, {})
      : makeStalactite(rand, { height: randRange(rand, 0.6, 1.6) });
    mesh.position.copy(center).setY(center.y + r * 0.88);
    mesh.userData.t = t;
    group.add(mesh);
    formations.push(mesh);
  }
  const midPoint = upperCurve.getPointAt(0.5);
  const fixture = makeCaveLight(rand, midPoint.clone().setY(midPoint.y - upperRadiusFn(0.5) * 0.4), midPoint.clone().setY(midPoint.y + upperRadiusFn(0.5) * 0.7), {
    intensity: 16, color: 0xffd9a0,
  });
  group.add(fixture.group);

  const bound = {
    type: 'tube',
    curve: upperCurve,
    radiusFn: upperRadiusFn,
    floorDepth: 1.1,
    tourAccessible: false,
    label: 'upper-tunnel',
  };
  const shaftBound = {
    type: 'tube',
    curve: shaft.userData.curve,
    radiusFn: () => shaftRadius,
    floorDepth: 0.1,
    tourAccessible: false,
    label: 'oculus-shaft',
  };

  return { group, bound, shaftBound, skylight, formations, fixture, shaftBottom, shaftTop };
}

/**
 * Build the overlook: "you can look over a rail and see another path further down
 * below" (Lewis's own words). A window punched into the main tube's own FLOOR —
 * specifically into the flattened "lower" ring band (see passage.js's ring-building
 * loop: any ring angle with sin(theta) < 0 is the flat floor/lower-wall region, not the
 * bumpy upper wall), positioned laterally BEYOND the 1.8m-wide walkway deck's own
 * footprint so the deck itself is never touched — the gap opens in the bare floor
 * rock just past where the existing finished-tier railing (see cavern.js's
 * finishedPts/makeConcreteWalkway — the overlook's own t is deliberately chosen inside
 * that tier's range) already stands between the visitor and the drop. Below and
 * further out past the opening sits a genuinely separate, independently lit lower
 * gallery passage, so looking down through the window reveals real geometry, never an
 * unlit/black gap — same principle as buildUpperTunnel's oculus, mirrored downward.
 *
 * Ring-angle convention (shared with passage.js): theta=0 is +acrossAt(t) (one lateral
 * side), theta=π is the other lateral side, and sin(theta) < 0 is the floor band.
 * `thetaCenter` below is solved so its lateral component (cos) matches the requested
 * offset while its sin stays negative (floor, not wall/ceiling).
 *
 * @param {() => number} rand
 * @param {object} plan the `overlook` entry from planNetwork()
 * @param {object} main { curve, acrossAt, tangentXZAt, floorDepth, radiusFn }
 */
export function buildOverlook(rand, plan, main) {
  const group = new THREE.Group();
  const mainCurve = main.curve;
  const p0 = mainCurve.getPointAt(plan.t);
  const mainRadiusFn = main.radiusFn ?? defaultPassageRadiusFn;
  const mainRadius = mainRadiusFn(plan.t);
  const across = main.acrossAt(plan.t);
  const tangent = main.tangentXZAt(plan.t);
  const floorY = p0.y - main.floorDepth;

  const lateralOffset = plan.side * plan.lateralFrac * mainRadius;
  const cosC = THREE.MathUtils.clamp(lateralOffset / mainRadius, -0.92, 0.92);
  const thetaCenter = 2 * Math.PI - Math.acos(cosC); // floor band (sin < 0), matching lateral cos

  const mainLen = mainCurve.getLength();
  const windowLenM = 2.4; // along-tube window length, metres
  const dt = Math.min(0.045, (windowLenM / 2) / mainLen);
  const skylight = { t0: plan.t - dt, t1: plan.t + dt, angleCenter: thetaCenter, angleHalfWidth: 0.42 };

  // Lower gallery: a short, independently-curving passage well below and further
  // laterally out than the window itself.
  const windowFloorPoint = p0.clone().addScaledVector(across, lateralOffset);
  windowFloorPoint.y = floorY;
  const galleryCenter = windowFloorPoint.clone()
    .addScaledVector(across, plan.side * mainRadius * plan.outFrac)
    .addScaledVector(new THREE.Vector3(0, -1, 0), plan.drop);
  const galleryPts = [
    galleryCenter.clone().addScaledVector(tangent, -4),
    galleryCenter.clone(),
    galleryCenter.clone().addScaledVector(tangent, 4).addScaledVector(across, plan.side * plan.wander),
  ];
  const galleryRadiusFn = (t) => 1.5 + Math.sin(t * Math.PI) * 0.6;
  const gallery = makePassage(rand, galleryPts, {
    radiusFn: galleryRadiusFn,
    floorDepth: 1.2,
    radialSegments: 18,
    tubularSegments: 30,
  });
  group.add(gallery);
  const galleryCurve = gallery.userData.curve;

  // A handful of formations plus a real concrete-and-rail walkway below, so it reads
  // as "another DEVELOPED path" (per Lewis's own wording), not just an empty pit.
  const galleryWalkPts = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    const p = galleryCurve.getPointAt(t).clone();
    p.y -= 1.2 - 0.1;
    return p;
  });
  const galleryWalkway = makeRoughWalkway(rand, galleryWalkPts, { width: 1.3 });
  group.add(galleryWalkway);

  const formations = [];
  for (let i = 0; i < 5; i++) {
    const t = randRange(rand, 0.15, 0.85);
    const center = galleryCurve.getPointAt(t);
    const r = galleryRadiusFn(t);
    let mesh;
    if (i % 2 === 0) {
      mesh = makeStalagmite(rand, { height: randRange(rand, 0.5, 1.3) });
      mesh.position.copy(center);
      mesh.position.y -= 1.2 * 0.85;
    } else {
      mesh = makeStalactite(rand, { height: randRange(rand, 0.5, 1.2) });
      mesh.position.copy(center);
      mesh.position.y += r * 0.88;
    }
    mesh.userData.t = t;
    group.add(mesh);
    formations.push(mesh);
  }

  // Warm accent light down in the gallery so its glow (and the formations it lights)
  // is genuinely visible looking down through the window from the main route above —
  // the actual "feelings of how the light affects the cavern" payoff for this feature.
  const midPoint = galleryCurve.getPointAt(0.5);
  const fixture = makeCaveLight(rand, midPoint.clone().setY(midPoint.y - galleryRadiusFn(0.5) * 0.3), midPoint.clone().setY(midPoint.y + galleryRadiusFn(0.5) * 0.6), {
    intensity: 14, color: 0xffcf8f,
  });
  group.add(fixture.group);

  return { group, skylight, formations, fixture, galleryCurve };
}
