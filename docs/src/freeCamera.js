// Free-walk camera math: movement direction, mouse-look deltas, and pointer-lock
// request/release guards. Kept dependency-free (plain {x,z}/{yaw,pitch} objects, no
// THREE import) so the core logic is unit-testable without a browser/WebGL context —
// docs/index.html wires these into the real THREE.Vector3 / Pointer Lock API calls.
//
// Bug history (see test/freeCamera.test.mjs for the regression tests):
//   #1 inverted movement: the old inline code in docs/index.html computed
//      forward = (sin(yaw), 0, cos(yaw)), which is the NEGATION of three.js's real
//      camera-forward direction for rotation.set(pitch, yaw, 0) with order 'YXZ'
//      (see referenceForward below). That made W/S move backward relative to where the
//      camera was actually looking (A/D happened to still strafe correctly, since the
//      bug canceled itself out in the right-vector derivation — which is exactly what
//      made it feel "weird" rather than simply reversed).
//   #2 pointer lock "stuck": the canvas click handler called
//      canvas.requestPointerLock() unconditionally whenever mode==='free', including
//      while ALREADY locked, and switching the camera mode away from 'free' never
//      released a held lock — so the OS-level mouse capture could outlive the free-walk
//      camera itself, reading as "stuck" until repeated Escape presses cleared it.
//   #3 "weird" mouse-look: largely a consequence of #1 (forward/back inverted while
//      strafe wasn't, which is maximally disorienting); yaw/pitch sign itself was
//      already natural — kept that feel, added explicit invert options for #4.
//   #4 axis-flip setting: applyLookDelta() takes invertX/invertY so the UI can expose a
//      real per-axis toggle instead of only one hardcoded feel.

/**
 * Forward/right basis vectors for a first-person camera at the given yaw, using the
 * same convention as THREE's camera.rotation.set(pitch, yaw, 0) with rotation order
 * 'YXZ': at yaw=0 the camera looks down -Z (three.js's default forward), and "right" is
 * the camera's own right-hand side (+X at yaw=0).
 */
export function yawBasis(yaw) {
  const forward = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
  const right = { x: -forward.z, z: forward.x }; // cross(forward, worldUp=+Y)
  return { forward, right };
}

/**
 * Sum of the active movement keys' directions (unnormalized — caller normalizes and
 * scales by speed*dt). `keys` is anything with a `.has(code)` method (a Set works).
 */
export function computeFreeMove(yaw, keys) {
  const { forward, right } = yawBasis(yaw);
  const has = (code) => keys.has(code);
  let x = 0, z = 0;
  if (has('KeyW') || has('ArrowUp')) { x += forward.x; z += forward.z; }
  if (has('KeyS') || has('ArrowDown')) { x -= forward.x; z -= forward.z; }
  if (has('KeyD') || has('ArrowRight')) { x += right.x; z += right.z; }
  if (has('KeyA') || has('ArrowLeft')) { x -= right.x; z -= right.z; }
  return { x, z };
}

const DEFAULT_SENSITIVITY = 0.0022;
const PITCH_LIMIT = Math.PI / 2 - 0.05;

/**
 * Apply one mousemove delta to the current {yaw, pitch}. Natural (non-inverted) feel by
 * default: moving the mouse right turns the view right, moving it up looks up.
 * opts.invertX/opts.invertY flip the respective axis's response (bug #4's setting).
 */
export function applyLookDelta(state, movementX, movementY, opts = {}) {
  const sensitivity = opts.sensitivity ?? DEFAULT_SENSITIVITY;
  const signX = opts.invertX ? 1 : -1;
  const signY = opts.invertY ? 1 : -1;
  const yaw = state.yaw + signX * movementX * sensitivity;
  let pitch = state.pitch + signY * movementY * sensitivity;
  pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch));
  return { yaw, pitch };
}

/**
 * Bug #2 guard: only request the lock when not already locked to this exact canvas.
 * Re-requesting on an already-locked element is the "click re-triggering lock" pattern
 * that left the demo feeling stuck.
 */
export function shouldRequestPointerLock(mode, pointerLockElement, canvasEl) {
  return mode === 'free' && pointerLockElement !== canvasEl;
}

/**
 * Bug #2 guard: release the lock whenever the camera mode leaves 'free' while the lock
 * is still held on this canvas — previously nothing did this, so the OS-level mouse
 * capture could silently outlive the free-walk camera.
 */
export function shouldExitPointerLock(nextMode, pointerLockElement, canvasEl) {
  return nextMode !== 'free' && pointerLockElement === canvasEl;
}
