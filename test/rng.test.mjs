import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mulberry32, hashSeed, mixSeed, seedFromLocation } from '../src/rng.js';

test('mulberry32 is deterministic for a given seed', () => {
  const a = mulberry32(1234);
  const b = mulberry32(1234);
  const seqA = Array.from({ length: 20 }, () => a());
  const seqB = Array.from({ length: 20 }, () => b());
  assert.deepEqual(seqA, seqB);
});

test('mulberry32 produces values in [0,1)', () => {
  const r = mulberry32(42);
  for (let i = 0; i < 1000; i++) {
    const v = r();
    assert.ok(v >= 0 && v < 1, `value out of range: ${v}`);
  }
});

test('hashSeed is stable across calls and differs for different inputs', () => {
  assert.equal(hashSeed('caverns'), hashSeed('caverns'));
  assert.notEqual(hashSeed('caverns'), hashSeed('terrain'));
});

test('mixSeed differs by salt', () => {
  const base = 777;
  assert.notEqual(mixSeed(base, 'a'), mixSeed(base, 'b'));
});

test('seedFromLocation is deterministic and quantizes coordinates', () => {
  const s1 = seedFromLocation({ x: 10.001, y: 0, z: 5 }, 'f');
  const s2 = seedFromLocation({ x: 10.004, y: 0, z: 5 }, 'f'); // same after rounding to 0.01
  assert.equal(s1, s2);
  const s3 = seedFromLocation({ x: 10.1, y: 0, z: 5 }, 'f');
  assert.notEqual(s1, s3);
});
