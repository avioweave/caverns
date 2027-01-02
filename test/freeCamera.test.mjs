import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  yawBasis, computeFreeMove, applyLookDelta, shouldRequestPointerLock, shouldExitPointerLock,
} from '../src/index.js';

// Independent reference: three.js's camera.rotation.set(pitch, yaw, 0) with rotation
// order 'YXZ' rotates the default forward (0,0,-1) by `yaw` about +Y using the standard
// right-handed rotation matrix. Computed by hand here (NOT by importing the app's own
// forward-vector code) so a reintroduced sign-flip bug can't cancel itself out against
// this check the way it could against a copy-pasted formula.
function referenceForward(yaw) {
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}

test('bug #1 regression: WASD moves in the direction the camera actually looks, not the opposite', () => {
  for (const yaw of [0, 0.4, -1.1, Math.PI / 2, Math.PI]) {
    const { forward } = yawBasis(yaw);
    const ref = referenceForward(yaw);
    assert.ok(Math.abs(forward.x - ref.x) < 1e-9, `forward.x mismatch at yaw=${yaw}`);
    assert.ok(Math.abs(forward.z - ref.z) < 1e-9, `forward.z mismatch at yaw=${yaw}`);
  }
  // At yaw=0 the camera looks down -Z (three.js default). Pressing forward (W/ArrowUp)
  // must move toward -Z, never +Z (the exact inversion Lewis reported).
  const keysW = new Set(['KeyW']);
  const moveW = computeFreeMove(0, keysW);
  assert.ok(moveW.z < 0, `expected forward key to move toward -Z, got z=${moveW.z}`);
  const keysS = new Set(['KeyS']);
  const moveS = computeFreeMove(0, keysS);
  assert.ok(moveS.z > 0, `expected back key to move toward +Z, got z=${moveS.z}`);
  const keysD = new Set(['KeyD']);
  const moveD = computeFreeMove(0, keysD);
  assert.ok(moveD.x > 0, `expected right strafe toward +X at yaw=0, got x=${moveD.x}`);
  const keysA = new Set(['KeyA']);
  const moveA = computeFreeMove(0, keysA);
  assert.ok(moveA.x < 0, `expected left strafe toward -X at yaw=0, got x=${moveA.x}`);
  // Arrow keys must behave identically to WASD.
  assert.deepEqual(computeFreeMove(0.7, new Set(['ArrowUp'])), computeFreeMove(0.7, new Set(['KeyW'])));
});

test('bug #1 regression: movement direction stays consistent with look direction after turning', () => {
  // Turn 180 degrees: forward should now point the opposite way, and pressing W should
  // move the opposite direction in world space from facing yaw=0.
  const atZero = computeFreeMove(0, new Set(['KeyW']));
  const atPi = computeFreeMove(Math.PI, new Set(['KeyW']));
  assert.ok(Math.abs(atZero.z + atPi.z) < 1e-9, 'expected opposite z movement after a 180° turn');
});

test('bug #2 regression: pointer lock is not re-requested while already locked', () => {
  const canvas = { id: 'the-canvas' };
  assert.equal(shouldRequestPointerLock('free', null, canvas), true, 'should lock when free and unlocked');
  assert.equal(shouldRequestPointerLock('free', canvas, canvas), false, 'must NOT re-request while already locked');
  assert.equal(shouldRequestPointerLock('walk', null, canvas), false, 'must not lock outside free mode');
});

test('bug #2 regression: switching away from free mode releases a held pointer lock', () => {
  const canvas = { id: 'the-canvas' };
  assert.equal(shouldExitPointerLock('walk', canvas, canvas), true, 'leaving free mode while locked must release it');
  assert.equal(shouldExitPointerLock('free', canvas, canvas), false, 'staying in free mode must not release it');
  assert.equal(shouldExitPointerLock('walk', null, canvas), false, 'nothing to release when not locked');
});

test('bug #3/#4: look deltas use a natural (non-inverted) sign by default, and invert options flip exactly one axis', () => {
  const start = { yaw: 0, pitch: 0 };
  const moveRight = applyLookDelta(start, 100, 0, {});
  const moveUp = applyLookDelta(start, 0, -100, {});
  // Moving the mouse right should turn the view right (yaw decreases per the project's
  // own established convention — see docs/index.html); moving the mouse up should look
  // up (pitch increases).
  assert.ok(moveRight.yaw < start.yaw, 'expected rightward mouse movement to turn the view right');
  assert.ok(moveUp.pitch > start.pitch, 'expected upward mouse movement to look up');
  // invertY flips ONLY the pitch response, not yaw.
  const invertedY = applyLookDelta(start, 0, -100, { invertY: true });
  assert.ok(invertedY.pitch < start.pitch, 'expected invertY to flip the pitch response');
  const invertedX = applyLookDelta(start, 100, 0, { invertX: true });
  assert.ok(invertedX.yaw > start.yaw, 'expected invertX to flip the yaw response');
  // Pitch stays clamped away from the poles regardless of invert settings.
  const extreme = applyLookDelta({ yaw: 0, pitch: 0 }, 0, -1e7, { invertY: false });
  assert.ok(extreme.pitch < Math.PI / 2 && extreme.pitch > -Math.PI / 2);
});
