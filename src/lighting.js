import * as THREE from 'three';
import { randPick } from './rng.js';

// Cave lighting system: colored spot/point fixtures aimed at formation highlights, plus
// a visible switch prop per logical stretch of walkway that toggles its own group of
// fixtures on/off. This is deliberately a *system* (fixtures + switches you can see and
// flip), not a scene-wide ambient/fog setting — see README "Lighting system" section.

// Real show-cave lighting (Skyline, Luray) is warm incandescent/halogen accent
// lighting aimed to rake across formation texture, occasionally a cool white or pale
// blue-green used sparingly near water — never the garish neon magenta/violet a first
// pass used here. Every color below is a plausible real gel/lamp-temperature choice.
const ACCENT_COLORS = [0xffb877, 0xffd9a0, 0xfff1d6, 0xd9c79a, 0xbcd6d2, 0xe8e0c8];

/**
 * One cave light fixture: a small housing mesh plus the actual THREE light. Returned
 * object exposes `setOn(bool)` so a switch (or the demo UI) can toggle it.
 *
 * @param {() => number} rand
 * @param {THREE.Vector3} position fixture position
 * @param {THREE.Vector3} target point the spotlight aims at (a formation highlight)
 * @param {object} [opts]
 * @param {number} [opts.color] defaults to a random accent color
 * @param {number} [opts.intensity=8]
 * @param {boolean} [opts.on=true]
 */
export function makeCaveLight(rand, position, target, opts = {}) {
  const color = opts.color ?? randPick(rand, ACCENT_COLORS);
  const intensity = opts.intensity ?? 8;
  const on = opts.on ?? true;

  const group = new THREE.Group();
  group.position.copy(position);

  const housing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.07, 0.1, 8),
    new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.6, metalness: 0.5 })
  );
  group.add(housing);

  const spot = new THREE.SpotLight(color, on ? intensity : 0, 12, Math.PI / 5, 0.5, 1.4);
  spot.position.set(0, 0, 0);
  // Shadows are opt-in per fixture (see makeCaveLight's `castShadow` option) —
  // enabling every accent light's shadow map at once is extremely costly on
  // software/SwiftShader rendering (see AUDIT.md); the demo enables it on a small
  // subset of fixtures, not all of them.
  spot.castShadow = opts.castShadow ?? false;
  spot.shadow.mapSize.set(256, 256);
  spot.shadow.bias = -0.002;
  const targetObj = new THREE.Object3D();
  targetObj.position.copy(target.clone().sub(position));
  group.add(targetObj);
  spot.target = targetObj;
  group.add(spot);

  const fixture = {
    group,
    light: spot,
    color,
    isOn: on,
    setOn(value) {
      fixture.isOn = value;
      spot.intensity = value ? intensity : 0;
    },
  };
  group.userData.fixture = fixture;
  return fixture;
}

/**
 * A wall-mounted light switch prop: a small plate + lever that visually flips and
 * drives a callback (normally toggling one or more makeCaveLight() fixtures).
 *
 * @param {THREE.Vector3} position
 * @param {object} [opts]
 * @param {() => void} [opts.onToggle]
 */
export function makeLightSwitch(position, opts = {}) {
  const { onToggle } = opts;
  const group = new THREE.Group();
  group.position.copy(position);

  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.16, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.4 })
  );
  group.add(plate);

  const lever = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.07, 0.025),
    new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.5 })
  );
  lever.position.set(0, 0.03, 0.02);
  group.add(lever);

  const sw = {
    group,
    lever,
    isOn: true,
    toggle() {
      sw.isOn = !sw.isOn;
      lever.position.y = sw.isOn ? 0.03 : -0.03;
      lever.rotation.z = sw.isOn ? 0 : Math.PI * 0.18;
      if (onToggle) onToggle(sw.isOn);
    },
  };
  group.userData.switch = sw;
  return sw;
}

/**
 * Wire a switch to a group of fixtures: toggling the switch toggles every fixture's
 * setOn() in lockstep. Returns the switch object.
 */
export function wireSwitchToFixtures(position, fixtures) {
  return makeLightSwitch(position, {
    onToggle: (on) => fixtures.forEach((f) => f.setOn(on)),
  });
}
