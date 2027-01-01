import * as THREE from 'three';
import { makeStalactite } from './formations.js';
import { randRange } from './rng.js';

// Great Stalacpipe Organ — real mechanism (Leland Sprinkle, Luray Caverns, 1954-56,
// still the world's largest musical instrument by the Guinness listing Lewis cited):
// Sprinkle searched a literal 3.5-acre chamber ("Cathedral Room") for naturally-tuned
// stalactites, sanded ~37 of them to precise pitch, and wired EACH ONE to its own
// solenoid-driven rubber-tipped mallet, struck from a console/roll player. The notes
// are NOT a row along a single wall — they are scattered across the room's ceiling,
// at real distances from each other and from the console, which is exactly what makes
// it "the world's largest musical instrument" (the instrument's sounding body IS the
// room). This module now models that: makeOrganChamber() builds a genuinely large
// dedicated domed room (not a wide spot in the main passage), and
// makeStalacpipeOrgan() scatters each note's stalactite + striker at its own point
// across that dome, at distinct angle/radius so no two notes share a position.
//
// Scope note (kept from the prior pass): this is still a visual pulse + synthesized
// tone, not real mallet-on-rock audio or a playable console UI.

const TUNED_ROCK_COLOR = 0xcac2b2; // sanded/ground stalactite: paler than natural rock

export function tunedStalactiteMaterial() {
  return new THREE.MeshStandardMaterial({
    color: TUNED_ROCK_COLOR,
    roughness: 0.55,
    metalness: 0.03,
  });
}

/**
 * Build a large domed chamber shell (floor + cylindrical wall + shallow dome ceiling),
 * local-space, floor at y=0, centered on the vertical axis through (0, *, 0). This is
 * the Cathedral-Room stand-in: one dedicated room, not a widened bit of the main tube.
 *
 * @param {() => number} rand
 * @param {object} [opts]
 * @param {number} [opts.radius=4.5] room radius, metres
 * @param {number} [opts.height=5.2] wall height from floor to the springline
 * @returns {{group: THREE.Group, radius: number, height: number, domeMesh: THREE.Mesh,
 *   ceilingPointAt: (angle:number, radialFrac:number) => THREE.Vector3}}
 */
export function makeOrganChamber(rand, opts = {}) {
  const { radius = 4.5, height = 5.2, radialSegments = 32 } = opts;
  const group = new THREE.Group();
  // DoubleSide (not BackSide): the room is viewed from inside by the walk/organ camera,
  // but ceiling-clearance checks (tests, and any future tooling) also need to raycast
  // the dome from OUTSIDE/above, same convention as the main passage mesh.
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x59504a, roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide });

  const floor = new THREE.Mesh(new THREE.CircleGeometry(radius, radialSegments), rockMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.05, radius, height, radialSegments, 1, true),
    rockMat
  );
  wall.position.y = height / 2;
  wall.receiveShadow = true;
  group.add(wall);

  // Shallow dome cap (a wide, low sphere cap) — keeps the room tall enough to walk and
  // look up into, without the ceiling reading as a featureless disc.
  const domeSphereRadius = radius * 1.8;
  const thetaMax = Math.asin(Math.min(0.98, (radius * 1.05) / domeSphereRadius));
  // Place the dome sphere's center so the cap's rim (theta = thetaMax) sits at y = height:
  // centerY + domeSphereRadius*cos(thetaMax) == height
  const centerY = height - domeSphereRadius * Math.cos(thetaMax);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(domeSphereRadius, radialSegments, 16, 0, Math.PI * 2, 0, thetaMax * 0.985),
    rockMat
  );
  dome.position.y = centerY;
  dome.receiveShadow = true;
  dome.castShadow = false;
  group.add(dome);

  function ceilingPointAt(angle, radialFrac) {
    const theta = THREE.MathUtils.clamp(radialFrac, 0, 1) * thetaMax * 0.9;
    const horiz = domeSphereRadius * Math.sin(theta);
    const y = centerY + domeSphereRadius * Math.cos(theta);
    return new THREE.Vector3(horiz * Math.cos(angle), y, horiz * Math.sin(angle));
  }

  // A small circular foyer deck at the chamber's mouth — the "stand and listen" spot,
  // and where the organ camera mode frames the room from.
  group.userData.listenPoint = new THREE.Vector3(0, 1.6, radius * 0.55);
  group.userData.radius = radius;
  group.userData.height = height;
  return { group, radius, height, domeMesh: dome, ceilingPointAt };
}

/**
 * Build one tuned organ "note": a sanded stalactite + its solenoid/mallet striker,
 * with a strike(onDone) animation driver the demo can call on key-press.
 *
 * @param {() => number} rand
 * @param {THREE.Vector3} ceilingPos where the stalactite hangs from
 * @param {object} [opts]
 * @param {number} [opts.frequency=440] tone frequency in Hz, for an optional oscillator
 * @param {number} [opts.height=0.9]
 */
export function makeOrganNote(rand, ceilingPos, opts = {}) {
  const { frequency = 440, height = 0.9 } = opts;
  const stalactite = makeStalactite(rand, { height, baseRadius: 0.1, tipRadius: 0.01, bumpiness: 0.1, lean: 0.01 });
  stalactite.material = tunedStalactiteMaterial();
  stalactite.userData.tuned = true;
  stalactite.userData.frequency = frequency;
  stalactite.position.copy(ceilingPos);

  // solenoid housing + rubber-tipped mallet, resting just off the stalactite's side
  const group = new THREE.Group();
  group.position.copy(ceilingPos);

  const solenoid = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.06, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5, metalness: 0.6 })
  );
  solenoid.position.set(0.2, -height * 0.4, 0);
  group.add(solenoid);

  const plunger = new THREE.Group();
  plunger.position.copy(solenoid.position);
  const mallet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.02, 0.09, 8),
    new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.8 })
  );
  mallet.rotation.z = Math.PI / 2;
  mallet.position.x = -0.05;
  plunger.add(mallet);
  group.add(plunger);

  let strikeAnimT = -1; // -1 = idle
  const note = {
    stalactite,
    strikerGroup: group,
    frequency,
    isStriking() {
      return strikeAnimT >= 0;
    },
    /** Trigger a strike: the mallet moves in, the stalactite pulses, then resets. */
    strike() {
      strikeAnimT = 0;
    },
    /** Advance the strike animation; call every frame with delta seconds. */
    update(dt) {
      if (strikeAnimT < 0) return;
      strikeAnimT += dt;
      const dur = 0.28;
      const p = Math.min(1, strikeAnimT / dur);
      // The solenoid drives the tip toward the rock, then springs back.
      const pulse = Math.max(0, 1 - Math.abs(p - 0.2) / 0.2);
      plunger.position.x = solenoid.position.x - 0.04 * pulse;
      stalactite.material.emissive.setRGB(pulse * 0.6, pulse * 0.55, pulse * 0.4);
      if (p >= 1) {
        strikeAnimT = -1;
      }
    },
  };
  return note;
}

// A reasonable tempered-scale spread so adjacent notes are audibly/visually distinct —
// not meant to literally replicate Sprinkle's real tuning map, which this repo does not
// have source data for.
const DEFAULT_SCALE_HZ = [261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25]; // C major octave

/**
 * Build the Stalacpipe-style organ: `count` notes SCATTERED across a dedicated
 * makeOrganChamber() dome, each at its own angle + radial distance, each with its own
 * makeOrganNote(). This replaces the old single-wall/inline-along-the-walkway layout —
 * real organ architecture is a big room with notes spread through it, not a row.
 *
 * @param {() => number} rand
 * @param {{radius:number, height:number, ceilingPointAt:Function}} chamber from makeOrganChamber()
 * @param {object} [opts]
 * @param {number} [opts.count=8]
 */
export function makeStalacpipeOrgan(rand, chamber, opts = {}) {
  const count = opts.count ?? DEFAULT_SCALE_HZ.length;
  const group = new THREE.Group();
  const notes = [];

  // Spread notes evenly in angle (golden-angle style so they don't line up radially
  // either) across a range of radial distances, so every note hangs from a genuinely
  // different point in the room rather than one spot or one straight line.
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const freq = DEFAULT_SCALE_HZ[i % DEFAULT_SCALE_HZ.length];
    const angle = i * golden + rand() * 0.3;
    const radialFrac = 0.18 + 0.72 * ((i + 0.5) / count);
    const pos = chamber.ceilingPointAt(angle, radialFrac);
    pos.y += 0.05;
    const height = randRange(rand, 0.7, 1.15);
    const note = makeOrganNote(rand, pos, { frequency: freq, height });
    note.strikerGroup.rotation.y = angle + Math.PI; // mallet swings inward, toward the room center
    group.add(note.stalactite);
    group.add(note.strikerGroup);
    note.position = pos; // convenience handle for placement/raycast checks
    notes.push(note);
  }

  return {
    group,
    chamber,
    notes,
    strike(index) {
      if (notes[index]) notes[index].strike();
    },
    update(dt) {
      for (const n of notes) n.update(dt);
    },
  };
}
