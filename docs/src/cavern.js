import * as THREE from 'three';
import { mulberry32, hashSeed, mixSeed, randRange, randPick } from './rng.js';
import { makePassage, makeVariedPassageRadiusFn } from './passage.js';
import { makeStalactite, makeStalagmite, makeColumn, makeFlowstone, makeDrapery, makeFloorApron, makeRubble } from './formations.js';
import { makeConcreteWalkway, makeRoughWalkway, buildWalkwayRibbon, buildRailing } from './walkway.js';
import { makeCaveLight, wireSwitchToFixtures, makeHeroLightRig, makeWallWash } from './lighting.js';
import { makeStillPond, makePressurizedSeep } from './water.js';
import { makeEntryway } from './entryway.js';
import { makeOrganChamber, makeStalacpipeOrgan } from './organ.js';
import { planNetwork, buildBranch, buildUpperTunnel, buildOverlook } from './network.js';
import { makeBarrierGate } from './barrier.js';
import { applyRockTexture } from './rockTexture.js';

// Top-level assembler: generateCavern(seed, opts) wires every piece above into one
// THREE.Group plus a metadata object the demo (or any host) can use to drive the UI
// (switch list, light list, organ notes, mode system) without reaching into scene
// internals.
//
// Third-pass rebuild (this pass, Lewis's second detailed review): the earlier S-curve
// skeleton only randomized WHERE formations sat on one fixed tube+one fixed chamber.
// This pass adds a REAL branching network (see network.js): `planNetwork(rand, ...)`
// decides, per seed, how many side passages branch off the main route (1-3), whether
// each one dead-ends, opens into its own second chamber (round/dome/elongated), or
// loops back into the main route further along, plus where a genuinely separate
// upper-level tunnel sits, reached through a real hole punched in the main tube's
// ceiling (passage.js `skylights`) so "a tunnel near the ceiling with stalactites up
// there and lighting" is real explorable/visible geometry, not a painted detail. A
// tour/spelunk/combined mode system (setMode()) gates every non-main passage behind a
// real visible barrier prop (barrier.js) and swaps which bounds are walkable.
//
// Layout judgment call (kept from the prior pass): the entryway's descent shaft drops
// into the FIRST chamber (rough exploration, no railing); the show-cave tour continues
// into the SECOND, larger finished chamber. The organ is reached by its own developed
// side corridor and stays TOUR-accessible (it's a marquee feature, not an off-limits
// gallery) — the NEW branches/upper tunnel from this pass are the off-limits
// "spelunking areas" Lewis asked for.

/**
 * @param {number|string} seed
 * @param {object} [opts]
 * @param {number} [opts.length=46] total passage length, metres
 * @param {number} [opts.formationCount=22] number of natural formations
 * @param {number} [opts.segmentIndex=0] chain position for endless tours (see
 *   docs/index.html): 0 builds the entryway, organ chamber, and branch/upper-
 *   tunnel network; >0 builds only a fresh, seed-varied main-tube continuation
 *   (formations, lighting, water, walkway), rigidly attached so its own t=0
 *   point and heading exactly match the previous segment's t=1 endpoint/exit
 *   heading, requiring opts.origin and opts.startHeading.
 * @param {THREE.Vector3} [opts.origin] connection point, required when segmentIndex > 0
 * @param {number} [opts.startHeading=0] connection heading (radians), used when segmentIndex > 0
 * @returns {object} see README for the full returned shape
 */
export function generateCavern(seed, opts = {}) {
  const baseSeed = hashSeed(seed);
  const length = opts.length ?? 46;
  const group = new THREE.Group();
  const segmentIndex = opts.segmentIndex ?? 0;
  const isMain = segmentIndex === 0;

  // --- entryway (segment 0 only) / chain attachment (segmentIndex > 0) ----------
  // A later chained segment skips the entryway/organ/branch network entirely and is
  // just a fresh, seed-varied continuation of the main tube — rigidly translated
  // and yaw-rotated (never reshaped) so it starts exactly at the previous segment's
  // t=1 endpoint, facing its exit heading. This is what replaced the old walkT>0.98
  // -> 0.08 teleport: the camera used to near the finite tube's unbuilt, uncapped
  // far end and look straight through it at the dark scene background — now a new
  // segment is always spliced in before the camera gets there.
  let entryway = null;
  let descent;
  let startHeading = 0;
  if (isMain) {
    const entryRand = mulberry32(mixSeed(baseSeed, 'entryway'));
    entryway = makeEntryway(entryRand);
    group.add(entryway);
    descent = entryway.userData.descentPoint.clone();
  } else {
    if (!opts.origin) throw new Error('generateCavern: segmentIndex > 0 requires opts.origin');
    descent = opts.origin.clone();
    startHeading = opts.startHeading ?? 0;
  }
  const forward0 = new THREE.Vector3(Math.sin(startHeading), 0, Math.cos(startHeading));
  const across0 = new THREE.Vector3(Math.cos(startHeading), 0, -Math.sin(startHeading));

  // --- network plan: branches + upper tunnel + overlook (segment 0 only) --
  const networkRand = mulberry32(mixSeed(baseSeed, 'network'));
  const organBranchT = 0.74; // reserved: the organ's own side corridor (see below)
  const netPlan = isMain ? planNetwork(networkRand, { reservedT: [organBranchT] }) : { branches: [], upperTunnel: null, overlook: null };

  // --- passage centerline: a real, per-seed-varied S-curve in plan -------------
  // (freq1/freq2/ampJitter/vBendFreq all draw from the seed, so different seeds
  // genuinely change the MAIN route's own shape, not just where branches hang off it)
  const bendRand = mulberry32(mixSeed(baseSeed, 'mainbend'));
  const freq1 = randRange(bendRand, 1.0, 1.35);
  const freq2 = randRange(bendRand, 1.75, 2.15);
  const freqMix = randRange(bendRand, 0.68, 0.85);
  const vFreq = randRange(bendRand, 1.0, 1.3);
  const pathPoints = [];
  const waypointCount = 13;
  const bendAmplitude = Math.min(5.5, length * 0.13);
  // vbend is enveloped by sin(t*pi) so it is EXACTLY 0 at both t=0 and t=1 for every
  // segment, not just t=0 — a chained continuation segment's t=0 must land exactly on
  // `descent`/`origin` (the previous segment's real t=1 point), AND its own t=1 must
  // carry zero leftover wobble forward, or the next splice inherits a small vertical
  // offset. Across many chained segments (the endless walk-mode tour) that per-segment
  // leftover compounded into a steady downward drift — the camera sinking through the
  // floor bug — even after removing the deliberate main-segment descent below. The old
  // approach (subtracting a phase-constant vbend0) only zeroed t=0, leaving t=1 free to
  // land anywhere depending on vFreq.
  for (let i = 0; i < waypointCount; i++) {
    const t = i / (waypointCount - 1);
    const ease = 1 - Math.exp(-t * 6);
    const bend = (Math.sin(t * Math.PI * freq1) * freqMix + Math.sin(t * Math.PI * freq2 + 1.2) * (1 - freqMix)) * bendAmplitude * ease;
    const vbend = Math.sin(t * Math.PI) * Math.sin(t * Math.PI * vFreq + 2.1) * (length * 0.018);
    // localX is the lateral wiggle (across0), localZ is the primary direction of
    // travel (forward0); both are 0 at t=0, so this segment's start always lands
    // exactly on `descent`, facing `startHeading` — see the comment above.
    const localX = t * length * 0.12 + bend;
    const localZ = t * length;
    // Net vertical descent only applies to the real entryway segment (segmentIndex 0),
    // which genuinely plunges from the surface entrance down into the cave system once.
    // A chained continuation segment (docs/index.html's endless walk-mode tour) reuses
    // this SAME formula every time a new segment splices on — carrying a flat per-segment
    // drop forward indefinitely compounds into the camera sinking through the floor over
    // a long walk (the "walk-mode camera sinks" bug). Continuation segments keep only the
    // bounded mid-segment sag/wobble (both 0 at t=0 and t=1), so chained t=1 lands at the
    // same height as t=0 and the tour never drifts net up or down.
    const netDrop = isMain ? -3.2 : 0;
    const localY = t * netDrop - Math.sin(t * Math.PI) * 1.1 + vbend;
    const point = descent.clone().addScaledVector(across0, localX).addScaledVector(forward0, localZ);
    point.y += localY;
    pathPoints.push(point);
  }

  // Build the centerline curve once (cheaply, same construction buildPassageGeometry
  // uses) so branch/upper-tunnel planning can query it BEFORE the final main passage
  // mesh is built — the final mesh needs to know the upper tunnel's oculus position so
  // it can punch a real hole there.
  const curve = new THREE.CatmullRomCurve3(pathPoints, false, 'catmullrom', 0.5);
  const floorDepth = 1.85;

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

  // --- passage radius profile: genuinely dramatic per-seed width/height variety ---
  // Lewis's own words: "caverns are at odd shapes. sometimes very cramped, other
  // times they wind back ... there are feelings of how the light affects the
  // cavern." defaultPassageRadiusFn alone only ever produces the same two named
  // chamber bulges — makeVariedPassageRadiusFn layers real cramped squeezes (low
  // ceiling, narrow enough the walkway rail nearly brushes both walls) and at least
  // one grand bulge on top, kept clear of every other seeded layout decision
  // (the two named chambers, the organ branch mouth, every side-branch mouth, the
  // upper-tunnel oculus) so a squeeze/bulge never collides with those features.
  // Computed BEFORE mainHelpers/buildUpperTunnel/buildBranch below — they all need
  // the REAL radius at a given t to place a branch mouth/oculus flush against the
  // actual built wall, not the old flat defaultPassageRadiusFn's now-wrong guess.
  const radiusProfileRand = mulberry32(mixSeed(baseSeed, 'radiusProfile'));
  const radiusAvoidT = [0.28, 0.72, organBranchT, ...netPlan.branches.map((b) => b.t)];
  if (netPlan.upperTunnel) radiusAvoidT.push(netPlan.upperTunnel.t);
  if (netPlan.overlook) radiusAvoidT.push(netPlan.overlook.t);
  const radiusFn = makeVariedPassageRadiusFn(radiusProfileRand, { avoidT: radiusAvoidT });

  const mainHelpers = { floorPointAt, acrossAt, headingAt, tangentXZAt, curve, floorDepth, radiusFn };
  const upperTunnelRand = mulberry32(mixSeed(baseSeed, 'upperTunnel'));
  const upperTunnel = isMain ? buildUpperTunnel(upperTunnelRand, netPlan.upperTunnel, mainHelpers) : null;
  const overlookRand = mulberry32(mixSeed(baseSeed, 'overlook'));
  const overlook = isMain ? buildOverlook(overlookRand, netPlan.overlook, mainHelpers) : null;

  // --- main passage mesh, NOW built with the upper tunnel's real ceiling hole --
  const passageRand = mulberry32(mixSeed(baseSeed, 'passage'));
  // tubularSegments/radialSegments are caller-overridable (default 120/32, identical to
  // the original hardcoded values, so every existing call site/test is unaffected) so a
  // chained walk segment (docs/index.html's ensureSegment) can ask for a coarser passage
  // mesh: profiling generateCavern's ~50-75ms synchronous cost (the walk-mode stall
  // reported as "a pause ... waiting for the next section to load") showed the dominant
  // cost isn't this mesh build itself but ceilingAt()'s per-formation/per-vertex
  // THREE.Raycaster hits against it below — and raycast cost scales with triangle count
  // (tubularSegments * radialSegments), so a coarser chained-segment mesh cuts both costs
  // together without touching the raycasting logic itself (kept exact/untouched — see
  // test/scene.test.mjs's "ceilings meet the tops of columns and stalactites" test, which
  // requires the real per-vertex bumpy surface, not an analytic approximation).
  const passage = makePassage(passageRand, pathPoints, {
    floorDepth,
    radiusFn,
    tubularSegments: opts.tubularSegments ?? 120,
    radialSegments: opts.radialSegments ?? 32,
    skylights: isMain ? [upperTunnel.skylight, ...(overlook ? [overlook.skylight] : [])] : [],
    // Cap the t=0 end ONLY for the true first segment: nothing is ever built "before"
    // it, so it's the one end a free-walking/look-back camera can genuinely see clean
    // through into the render void (see passage.js's capStart doc comment for the full
    // black-silhouette root cause this closes). A chained segment's own t=0 always
    // coincides with the PRIOR segment's t=1 (no gap to begin with), and t=1 always has
    // its next segment spliced on before the camera arrives, so neither needs a cap.
    capStart: isMain,
  });
  passage.userData.radiusFn = radiusFn;
  group.add(passage);

  function ceilingAt(base) {
    const ray = new THREE.Raycaster();
    ray.set(base.clone().addScaledVector(UP, 1), UP);
    const hits = ray.intersectObject(passage, false);
    return hits[0] ? hits[0].point : base.clone().setY(base.y + 2.2);
  }

  const walkwayRand = mulberry32(mixSeed(baseSeed, 'walkway'));
  const roughPts = Array.from({ length: 49 }, (_, i) => deckPointAt(i / 96));
  const finishedPts = Array.from({ length: 25 }, (_, i) => deckPointAt(0.5 + i / 48));
  const finishedWidth = 1.8;
  const roughWalkway = makeRoughWalkway(walkwayRand, roughPts, { width: 1.5, joinConcreteWidth: finishedWidth });
  const finishedWalkway = makeConcreteWalkway(walkwayRand, finishedPts, { width: finishedWidth });
  group.add(roughWalkway, finishedWalkway);

  // --- wall-wash fill lights: keep the tunnel walls continuously lit --------------
  // Real complaint this fixes: the passage shell is real geometry, but between the
  // formation-anchored fixtures it went dark enough to read as a black void instead of
  // continuous enclosed rock — and at a chained-segment splice (walkT crossing t=1 into
  // a fresh segment's own t=0), there was no fixture at all until the first formation,
  // leaving a visible dark dip right at the seam. Low-wattage omnidirectional fill
  // fixtures placed evenly down BOTH walls (including one pinned very close to t=0, the
  // exact connection point) close both gaps without touching the hero/formation rig
  // system above. Intensity/distance are tuned low so they read as ambient fill, not as
  // new hero highlights.
  const washRand = mulberry32(mixSeed(baseSeed, 'wallwash'));
  const washLights = [];
  // Real PERFORMANCE constraint (see AUDIT.md): every extra THREE light is a real
  // per-fragment cost under this project's SwiftShader/software-rendering baseline, and
  // every extra mesh is a draw call — tuned low-count/low-poly on purpose so this reads
  // as "never fully black" coverage without tanking frame time on the default demo.
  const washSpacing = 8; // metres between wash fixtures along one wall
  const washSteps = Math.max(6, Math.round(length / washSpacing));
  for (let i = 0; i <= washSteps; i++) {
    // First fixture sits right at the segment's own t=0 (the splice seam) rather than
    // some margin in, so a freshly-spliced segment is never dark at its own connection
    // point; remaining fixtures are evenly spaced out to just short of t=1 (the NEXT
    // segment supplies its own seam fixture there).
    const t = THREE.MathUtils.clamp(i === 0 ? 0.012 : i / (washSteps + 0.5), 0.012, 0.97);
    const side = i % 2 === 0 ? -1 : 1;
    const radius = radiusFn(t);
    const pos = floorPointAt(t, side * radius * 0.82);
    pos.y += 1.5;
    const wash = makeWallWash(washRand, pos, { intensity: 5.5, distance: 6.5, decay: 1.7 });
    wash.group.userData.t = t;
    wash.group.userData.wallWash = true;
    group.add(wash.group);
    washLights.push(wash);
  }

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
    const radius = radiusFn(t);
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
          const r = radiusFn(t + x / curve.getLength());
          return radius - Math.sqrt(Math.max(0, r * r - (y - floorDepth - 0.24) ** 2));
        },
      });
      mesh.rotation.y = heading - Math.PI / 2;
      mesh.position.copy(origin);
    } else if (kind === 'drapery') {
      const origin = floorPointAt(t, side * 1.4);
      mesh = makeDrapery(rand, {
        width: 2.2, height: randRange(rand, 1.8, 2.5), banded: i % 2 === 0,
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
      const baseRadius = randRange(rand, 0.22, 0.34);
      mesh = makeStalagmite(rand, {
        height: touchPolished ? 1.42 : randRange(rand, 0.6, 1.8),
        baseRadius, tipRadius: randRange(rand, 0.04, 0.09), touchPolished,
      });
      mesh.position.copy(base);
      // Floor-merge apron: closes the visible gap where the formation's perfectly
      // radial base ring used to sit on top of a separate flat floor mesh.
      const apron = makeFloorApron(rand, { radius: baseRadius * 1.9, height: baseRadius * 0.55 });
      apron.position.copy(base);
      apron.position.y += 0.01;
      group.add(apron);
    } else {
      const bottomRadius = 0.38;
      mesh = makeColumn(rand, {
        height: ceilingAt(base).y - base.y + 0.18, waistRadius: randRange(rand, 0.1, 0.2),
        waistAt: randRange(rand, 0.35, 0.65), bottomRadius, topRadius: 0.34,
      });
      mesh.position.copy(base);
      const apron = makeFloorApron(rand, { radius: bottomRadius * 1.7, height: bottomRadius * 0.45 });
      apron.position.copy(base);
      apron.position.y += 0.01;
      group.add(apron);
    }
    mesh.userData.t = t;
    group.add(mesh);
    formations.push(mesh);
  }

  // --- incidental small-scale rock/rubble detail between the big named formations ---
  // The big stalactite/stalagmite/column/flowstone/drapery props read as isolated
  // "planted" objects floating in open floor space between them — scatter small loose
  // rock clusters across that gap so the floor itself reads as real weathered cave
  // floor, not empty ground around a handful of props.
  const rubbleRand = mulberry32(mixSeed(baseSeed, 'rubble'));
  const rubbleCount = Math.max(6, Math.round(formationCount * 0.8));
  for (let i = 0; i < rubbleCount; i++) {
    const t = randRange(rubbleRand, 0.03, 0.97);
    const side = rubbleRand() < 0.5 ? -1 : 1;
    const radius = radiusFn(t);
    const lateral = side * randRange(rubbleRand, 1.5, Math.max(1.6, radius * 0.88));
    const pos = floorPointAt(t, lateral);
    pos.y -= 0.03;
    const cluster = makeRubble(rubbleRand, { spread: randRange(rubbleRand, 0.3, 0.6) });
    cluster.position.copy(pos);
    cluster.userData.t = t;
    group.add(cluster);
  }

  const waterRand = mulberry32(mixSeed(baseSeed, 'water'));
  const pond = makeStillPond(randRange(waterRand, 1.05, 1.3));
  const seep = makePressurizedSeep();
  const waterFeatures = [pond, seep];
  pond.userData.t = 0.28;
  seep.userData.t = 0.74;
  for (const [feature, t, lateral, radius] of [
    [pond, 0.28, -2.5, pond.geometry.parameters.radius],
    [seep, 0.74, 2, 0.72],
  ]) {
    const pos = floorPointAt(t, lateral);
    pos.y += 0.06 + 8 * radius / length;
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
    // A dedicated low fixture directly over each water feature: the still pond's
    // Reflector literally mirrors whatever is overhead, so with no fixture specifically
    // aimed at it the reflection samples dark empty ceiling and reads as a black hole in
    // the floor (see water.js fix comment for the full root-cause). A real show-cave
    // pond is always its own lit highlight, not an unlit gap between formation fixtures.
    const waterLight = makeWallWash(waterRand, pos.clone().setY(pos.y + 2.0), {
      intensity: 7, distance: 7, decay: 1.6, color: feature.userData.waterType === 'still-pond' ? 0xbcd6d2 : 0xe8e0c8,
    });
    waterLight.group.userData.t = t;
    waterLight.group.userData.wallWash = true;
    group.add(waterLight.group);
    washLights.push(waterLight);
  }

  // Select and wire highlights within each chamber, independently of creation order.
  // Two of the six now get a full 3-point "hero" rig (key/fill/rim) instead of a flat
  // single spot, per real show-cave lighting-design practice (see AUDIT.md).
  const lightRand = mulberry32(mixSeed(baseSeed, 'lighting'));
  const lights = [...washLights];
  const heroRigs = [];
  const switches = [];
  // Real show-cave lighting varies by AREA, not just by fixture (Lewis: "there are
  // feelings of how the light affects the cavern") — give the two named chambers a
  // genuinely distinct mood instead of every hero rig using the same warm amber
  // key/fill/rim: the first chamber (near the still pond) reads cool blue-green, like
  // light filtered through damp rock near water; the second (near the pressurized
  // seep) keeps the warm torch-pool amber the rig already defaulted to.
  const CHAMBER_MOODS = [
    { keyColor: 0x8fd6e0, fillColor: 0x3a5b66, rimColor: 0xbfe6ea, accentColor: 0x9fd9e0 },
    { keyColor: 0xffb877, fillColor: 0xbcd6d2, rimColor: 0xffe9c4, accentColor: 0xffb877 },
  ];
  for (const [index, center] of [0.28, 0.72].entries()) {
    const mood = CHAMBER_MOODS[index];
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
      if (hi === 0) {
        // Hero formation: real 3-point rig, aimed from the walkway toward the formation.
        const approach = target.clone().sub(deckPointAt(t));
        const rig = makeHeroLightRig(target, approach, {
          keyColor: mood.keyColor, fillColor: mood.fillColor, rimColor: mood.rimColor,
        });
        group.add(rig.group);
        heroRigs.push(rig);
        rig.group.userData.t = t;
        return {
          group: rig.group,
          light: rig.key,
          color: mood.accentColor,
          get isOn() { return rig.isOn; },
          setOn: rig.setOn,
        };
      }
      const fixture = makeCaveLight(lightRand, fixturePos, target, { intensity: 24, castShadow: false, color: mood.accentColor });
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

  // --- organ chamber, branches, upper tunnel, bounds, mode system (segment 0 only) --
  // Chained segments (segmentIndex > 0) are a lean continuation: just the tube,
  // formations, lighting, water and walkway built above — no dedicated organ room,
  // no side branches/upper tunnel, no collision bounds/gates/visitor-mode system.
  // docs/index.html's endless-walk chain only ever calls .group/.deckPointAt/.update
  // on these, and keeps using the ORIGINAL segment-0 object for the sidebar UI
  // (switches, organ keys, visitor-mode radios), so none of that is missed.
  let organ = null, branches = [], upperTunnelOut = upperTunnel, bounds = [], gates = [];
  let getMode = () => 'tour', setMode = () => {};
  if (isMain) {
    const organRand = mulberry32(mixSeed(baseSeed, 'organ'));
    const branchT = organBranchT;
    const branchSide = -1;
    const mainRadiusAtBranch = radiusFn(branchT);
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

    const corridorMat = new THREE.MeshStandardMaterial({ color: 0x554d46, roughness: 0.97, side: THREE.BackSide });
    // Procedural rock diffuse+normal texture instead of the flat single color (no map
    // in a Node/no-DOM test run: applyRockTexture no-ops and the flat color stays,
    // which keeps every existing test untouched). Repeat tuned to the corridor's real
    // box dimensions (2.1m x 2.5m x ~5.6m) so tiles read at a believable rock-texel scale.
    applyRockTexture(corridorMat, { key: 'corridor', seed: 23, repeatU: 2, repeatV: 2, normalScale: 1.0, colorTint: 0x554d46 });
    const corridor = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.5, corridorLen + chamberRadius * 0.3), corridorMat);
    const corridorMid = branchMouth.clone().addScaledVector(branchAcross, branchSide * (corridorLen / 2 + chamberRadius * 0.15));
    corridor.position.copy(corridorMid);
    corridor.position.y += 1.1;
    corridor.rotation.y = headingAt(branchT) + Math.PI / 2;
    corridor.receiveShadow = true;
    group.add(corridor);

    const spurPts = [0, 0.5, 1].map(u => {
      const p = branchMouth.clone().addScaledVector(branchAcross, branchSide * u * (corridorLen + chamberRadius * 0.4));
      p.y = branchMouth.y + 0.02;
      return p;
    });
    const spur = makeConcreteWalkway(organRand, spurPts, { width: 1.6 });
    group.add(spur);

    organ = makeStalacpipeOrgan(organRand, chamber, { count: 8 });
    organ.group.position.copy(chamber.group.position);
    group.add(organ.group);
    organ.listenPoint = chamber.group.position.clone().add(chamber.group.userData.listenPoint);

    // --- branches: real topology variety per seed ---------------------------------
    branches = netPlan.branches.map((plan, i) => {
      const branchRand = mulberry32(plan.seed >>> 0 || mixSeed(baseSeed, `branch${i}`));
      const built = buildBranch(branchRand, plan, mainHelpers);
      group.add(built.group);
      return built;
    });

    // --- upper tunnel: add its built group now that the main passage has the hole ---
    group.add(upperTunnel.group);
    // Overlook: a window already punched into the main passage's floor above; its own
    // lower-gallery group just needs adding now.
    group.add(overlook.group);
    // A small horizontal grate/gate at the shaft's base — same visible-barrier prop as a
    // branch mouth, laid flat to read as "a grate over the climb", gating tour access.
    const shaftGate = makeBarrierGate({ width: 1.3, height: 0.7 });
    shaftGate.position.copy(upperTunnel.shaftBottom);
    shaftGate.position.y -= 0.05;
    shaftGate.rotation.x = -Math.PI / 2;
    shaftGate.userData.barrier.setOpen(false);
    group.add(shaftGate);

    // Collision/bounds list for the free-walk camera: main tube, organ corridor/chamber
    // (both TOUR-accessible), entryway building (TOUR-accessible), every branch tube and
    // the upper tunnel + its shaft (all `tourAccessible: false` — gated by a barrier).
    bounds = [
      { type: 'tube', curve, radiusFn, floorDepth, tourAccessible: true, label: 'main' },
      {
        type: 'segment',
        a: branchMouth.clone(),
        b: branchMouth.clone().addScaledVector(branchAcross, branchSide * (corridorLen + chamberRadius * 0.4)),
        radius: 1.4,
        tourAccessible: true,
        label: 'organ-corridor',
      },
      { type: 'circle', center: chamber.group.position.clone(), radius: chamberRadius - 0.3, tourAccessible: true, label: 'organ-chamber' },
      {
        type: 'box',
        min: new THREE.Vector3(-entryway.userData.footprint.width / 2 + 0.3, 0, -entryway.userData.footprint.depth / 2 + 0.3),
        max: new THREE.Vector3(entryway.userData.footprint.width / 2 - 0.3, entryway.userData.footprint.height, entryway.userData.footprint.depth * 2.4),
        floorY: 0,
        tourAccessible: true,
        label: 'entryway',
      },
      ...branches.map(b => b.bound),
      upperTunnel.bound,
      upperTunnel.shaftBound,
    ];

    gates = [...branches.map(b => b.gate), shaftGate.userData.barrier];

    // --- mode system: tour / spelunk / combined ------------------------------------
    // TOUR: only tourAccessible bounds are walkable; gates closed; cave-light fixtures
    //   on (warm "natural" ambient state per README/AUDIT); hero rigs on.
    // SPELUNK: every bound is walkable; gates open; the DEVELOPED route's own fixtures
    //   and hero rigs switch OFF (the headlamp — added by the host demo, parented to the
    //   camera — becomes the only light, matching real wild-cave-tour practice).
    // COMBINED: every bound is walkable; gates open; fixtures stay ON (you get both the
    //   managed tour lighting AND access to the off-limits galleries at once).
    let mode = 'tour';
    setMode = (next) => {
      mode = next;
      const open = next !== 'tour';
      for (const gate of gates) gate.setOpen(open);
      const fixturesOn = next !== 'spelunk';
      for (const f of lights) f.setOn(fixturesOn);
      for (const rig of heroRigs) rig.setOn(fixturesOn);
    };
    getMode = () => mode;
    setMode('tour');
  }

  group.userData.descentPoint = descent;
  group.userData.curve = curve;
  group.userData.acrossAt = acrossAt;
  group.userData.headingAt = headingAt;
  // origin/heading at this segment's OWN t=1 endpoint: pass straight back into
  // generateCavern(nextSeed, { segmentIndex: segmentIndex + 1, origin, startHeading,
  // length }) to splice on the next chained segment (see the comment above).
  const endOrigin = curve.getPointAt(1);
  const endHeading = headingAt(1);
  group.userData.origin = endOrigin;
  group.userData.heading = endHeading;
  group.userData.segmentIndex = segmentIndex;

  let elapsed = 0;
  return {
    group,
    passage,
    deckPointAt,
    acrossAt,
    headingAt,
    switches,
    lights,
    heroRigs,
    organ,
    formations,
    walkway: { rough: roughWalkway, finished: finishedWalkway },
    waterFeatures,
    entryway,
    bounds,
    branches,
    upperTunnel: upperTunnelOut,
    overlook,
    gates,
    networkPlan: netPlan,
    getMode,
    setMode,
    segmentIndex,
    origin: endOrigin,
    heading: endHeading,
    update(dt) {
      elapsed += dt;
      if (organ) organ.update(dt);
      for (const w of waterFeatures) {
        if (w.userData.update) w.userData.update(elapsed);
      }
    },
  };
}
