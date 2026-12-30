import * as THREE from 'three';
import { makeStalactite, naturalFormationMaterial } from './formations.js';
import { randRange } from './rng.js';

// Luray-style tuned-stalactite organ — the real mechanism behind Lewis's "cave organ"
// line (Great Stalacpipe Organ, Luray Caverns): Leland Sprinkle sanded/ground a set of
// stalactites to precise pitch and wired each to its own solenoid-driven rubber mallet.
// This is NOT a pipe organ and NOT ambient music — it's a small set of tagged "tuned"
// stalactites (visually distinguishable: sanded, paler/smoother than natural rock) each
// with its own striker object, individually triggerable for a console/sequencer.
//
// Scope note: a visual pulse (+ optional oscillator tone) on strike is enough; this repo
// does not attempt real mallet-on-rock audio synthesis or a playable console UI — that
// is explicitly a nice-to-have easter egg, not the deliverable.

const TUNED_ROCK_COLOR = 0xcac2b2; // sanded/ground stalactite: paler than natural rock

export function tunedStalactiteMaterial() {
  return new THREE.MeshStandardMaterial({
    color: TUNED_ROCK_COLOR,
    roughness: 0.55,
    metalness: 0.03,
  });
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
  const stalactite = makeStalactite(rand, { height, baseRadius: 0.1, tipRadius: 0.01, bumpiness: 0.1 });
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
  solenoid.position.set(0.12, -height * 0.4, 0);
  group.add(solenoid);

  const malletPivot = new THREE.Group();
  malletPivot.position.copy(solenoid.position);
  const mallet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.02, 0.09, 8),
    new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.8 })
  );
  mallet.rotation.z = Math.PI / 2;
  mallet.position.x = -0.05;
  malletPivot.add(mallet);
  group.add(malletPivot);

  let strikeAnimT = -1; // -1 = idle
  const note = {
    stalactite,
    strikerGroup: group,
    frequency,
    isStriking() {
      return strikeAnimT >= 0;
    },
    /** Trigger a strike: the mallet swings in, the stalactite pulses, then resets. */
    strike() {
      strikeAnimT = 0;
    },
    /** Advance the strike animation; call every frame with delta seconds. */
    update(dt) {
      if (strikeAnimT < 0) return;
      strikeAnimT += dt;
      const dur = 0.28;
      const p = Math.min(1, strikeAnimT / dur);
      // mallet swings out and back (sine), stalactite pulses brighter at impact (p~0.25)
      malletPivot.rotation.z = Math.sin(p * Math.PI) * 0.6;
      const pulse = Math.max(0, 1 - Math.abs(p - 0.2) * 6);
      stalactite.material.emissive = stalactite.material.emissive || new THREE.Color(0);
      stalactite.material.emissive.setRGB(pulse * 0.6, pulse * 0.55, pulse * 0.4);
      if (p >= 1) {
        strikeAnimT = -1;
        malletPivot.rotation.z = 0;
        stalactite.material.emissive.setRGB(0, 0, 0);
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
 * Build a small tuned-stalactite organ: `count` notes spread along a wall, each a
 * makeOrganNote(). Returns { notes, group, strike(index) }.
 *
 * @param {() => number} rand
 * @param {THREE.Vector3} origin left-most note position
 * @param {object} [opts]
 * @param {number} [opts.count=8]
 * @param {number} [opts.spacing=0.35]
 */
export function makeStalacpipeOrgan(rand, origin, opts = {}) {
  const count = opts.count ?? DEFAULT_SCALE_HZ.length;
  const spacing = opts.spacing ?? 0.35;
  const group = new THREE.Group();
  const notes = [];

  for (let i = 0; i < count; i++) {
    const freq = DEFAULT_SCALE_HZ[i % DEFAULT_SCALE_HZ.length];
    const pos = origin.clone().add(new THREE.Vector3(i * spacing, 0, 0));
    const height = randRange(rand, 0.7, 1.1);
    const note = makeOrganNote(rand, pos, { frequency: freq, height });
    group.add(note.stalactite);
    group.add(note.strikerGroup);
    notes.push(note);
  }

  return {
    group,
    notes,
    strike(index) {
      if (notes[index]) notes[index].strike();
    },
    update(dt) {
      for (const n of notes) n.update(dt);
    },
  };
}
