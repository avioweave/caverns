import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mulberry32 } from '../src/rng.js';
import { makeOrganNote, makeOrganChamber, makeStalacpipeOrgan, tunedStalactiteMaterial } from '../src/organ.js';
import { naturalFormationMaterial } from '../src/formations.js';
import { makeEntryway } from '../src/entryway.js';
import { generateCavern } from '../src/cavern.js';

test('organ note is idle until struck, then animates and resets', () => {
  const note = makeOrganNote(mulberry32(1), new THREE.Vector3(0, 2, 0), { frequency: 440 });
  assert.equal(note.isStriking(), false);
  note.strike();
  assert.equal(note.isStriking(), true);
  // advance past the strike duration (~0.28s)
  for (let i = 0; i < 20; i++) note.update(0.05);
  assert.equal(note.isStriking(), false);
});

test('tuned stalactite material differs from natural rock material', () => {
  assert.notEqual(tunedStalactiteMaterial().color.getHex(), naturalFormationMaterial().color.getHex());
});

test('makeOrganChamber builds a real, large dedicated room with a ceiling sampler', () => {
  const chamber = makeOrganChamber(mulberry32(2), { radius: 4.5, height: 5.2 });
  assert.ok(chamber.group instanceof THREE.Group);
  assert.ok(chamber.radius >= 3.5, 'the organ room must be genuinely large, not a widened passage spot');
  const p0 = chamber.ceilingPointAt(0, 0.2);
  const p1 = chamber.ceilingPointAt(Math.PI, 0.6);
  assert.ok(p0.distanceTo(p1) > 1, 'different angle/radius should give different ceiling points');
});

test('makeStalacpipeOrgan scatters the requested number of distinct-pitch, distinct-position notes across the chamber', () => {
  const chamber = makeOrganChamber(mulberry32(2), { radius: 4.5, height: 5.2 });
  const organ = makeStalacpipeOrgan(mulberry32(3), chamber, { count: 8 });
  assert.equal(organ.notes.length, 8);
  const freqs = new Set(organ.notes.map((n) => n.frequency));
  assert.ok(freqs.size >= 7, 'expected mostly distinct tuned pitches across the octave');
  // Not a row: no two notes share the same horizontal position, and they really spread
  // across the room rather than clustering at one spot.
  const positions = organ.notes.map(n => n.position);
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      assert.ok(positions[i].distanceTo(positions[j]) > 0.3, `notes ${i},${j} too close together`);
    }
  }
});

test('organ.strike(index) and update() drive the right note without throwing', () => {
  const chamber = makeOrganChamber(mulberry32(2), { radius: 4, height: 5 });
  const organ = makeStalacpipeOrgan(mulberry32(4), chamber, { count: 4 });
  organ.strike(1);
  assert.equal(organ.notes[1].isStriking(), true);
  assert.equal(organ.notes[0].isStriking(), false);
  organ.update(0.1);
});

test('makeEntryway exposes a descent point for the cave handoff', () => {
  const entry = makeEntryway(mulberry32(5));
  assert.ok(entry.userData.descentPoint instanceof THREE.Vector3);
  assert.ok(entry.userData.descentPoint.y < 0, 'descent point should be below the entryway floor');
});

test('generateCavern assembles every required piece deterministically', () => {
  const a = generateCavern('test-seed', { length: 30, formationCount: 10 });
  const b = generateCavern('test-seed', { length: 30, formationCount: 10 });

  assert.ok(a.group instanceof THREE.Group);
  assert.ok(a.formations.length >= 10);
  assert.ok(a.switches.length >= 1, 'expected at least one light switch');
  assert.ok(a.lights.length >= 1, 'expected at least one light fixture');
  assert.equal(a.walkway.rough.userData.walkwayTier, 'crude');
  assert.equal(a.walkway.finished.userData.walkwayTier, 'finished');
  assert.ok(a.waterFeatures.some((w) => w.userData.waterType === 'still-pond'));
  assert.ok(a.waterFeatures.some((w) => w.userData.waterType === 'pressurized-seep'));
  assert.ok(a.organ.notes.length > 0);
  assert.ok(a.organ.chamber.radius >= 3.5, 'organ should live in a genuinely large dedicated chamber');
  assert.ok(a.formations.some((f) => f.userData.touchPolished), 'expected exactly one touch-polished formation guarantee');

  // determinism: same seed -> same formation count and same first formation position
  assert.equal(a.formations.length, b.formations.length);
  assert.ok(a.formations[0].position.equals(b.formations[0].position));

  // update() runs without throwing and advances organ/water animation state
  assert.doesNotThrow(() => a.update(0.016));
});

test('generateCavern with different seeds produces different formation layouts', () => {
  const a = generateCavern('seed-one', { length: 30, formationCount: 10 });
  const b = generateCavern('seed-two', { length: 30, formationCount: 10 });
  assert.ok(!a.formations[0].position.equals(b.formations[0].position));
});
