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
 * A low-intensity, omnidirectional "wall wash" fill fixture: real show-cave tunnels keep
 * walls lit CONTINUOUSLY between the big hero/formation fixtures (a tourist cave is never
 * actually pitch-black between highlights) via small low-wattage utility lamps along the
 * route. This is exactly that: cheap to place densely (no target/aim needed, no shadow
 * map), explicitly meant to prevent the walls between formation-anchored fixtures — and
 * the dark seam right at a chained segment's own t=0 connection point — from reading as
 * void. See cavern.js's wash-light placement loop for how density/spacing is chosen.
 * @param {() => number} rand
 * @param {THREE.Vector3} position
 * @param {object} [opts]
 * @param {number} [opts.intensity=5]
 * @param {number} [opts.distance=6.5]
 * @param {number} [opts.decay=1.7]
 */
export function makeWallWash(rand, position, opts = {}) {
  const color = opts.color ?? randPick(rand, ACCENT_COLORS);
  const intensity = opts.intensity ?? 5;
  const distance = opts.distance ?? 6.5;
  const decay = opts.decay ?? 1.7;

  const light = new THREE.PointLight(color, intensity, distance, decay);
  light.position.copy(position);
  light.castShadow = false;

  const fixture = {
    group: light,
    light,
    color,
    isOn: true,
    setOn(value) {
      fixture.isOn = value;
      light.intensity = value ? intensity : 0;
    },
  };
  light.userData.fixture = fixture;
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

/**
 * Real show-cave "hero formation" lighting (per Natural Bridge Caverns / Grotte de Han
 * lighting-design write-ups): a single formation picked out with a warm KEY spot from
 * one side, a dimmer cool-tinted FILL from the other side so shadows don't go fully
 * black, and a RIM/back light grazing from behind to separate the formation from the
 * dark wall behind it — not one flat frontal spot. Returns the three SpotLights plus a
 * setOn() toggle so the tour-mode lighting system can control them as a unit.
 *
 * @param {THREE.Vector3} target the formation's approximate center
 * @param {THREE.Vector3} approachDir unit vector from the walkway toward the formation
 *   (used to place key/fill/rim around it)
 * @param {object} [opts]
 * @param {number} [opts.keyColor=0xffb877]
 * @param {number} [opts.fillColor=0xbcd6d2]
 * @param {number} [opts.rimColor=0xffe9c4]
 */
export function makeHeroLightRig(target, approachDir, opts = {}) {
  const {
    keyColor = 0xffb877, fillColor = 0xbcd6d2, rimColor = 0xffe9c4,
    keyIntensity = 30, fillIntensity = 9, rimIntensity = 14,
    // Real measured perf data (test/profile-steady-walk.mjs, see AUDIT.md "Performance
    // finding" section) found the key light's castShadow=true here was a genuine,
    // measurable cost: every live hero rig (2 per chamber, up to ~4 simultaneously
    // live across chained segments) plus the entryway sun added up to 5 simultaneous
    // shadow-casting lights, each needing its own full shadow-map render pass every
    // frame — on this project's SwiftShader/software-rendering baseline that is the
    // single biggest per-frame cost in the scene, dwarfing the wash/accent lights
    // (which were already shadowless by design). Defaulting this OFF is the real fix;
    // it stays an opt-in parameter for anyone who wants the shadow back on faster
    // (real GPU) hardware.
    keyCastShadow = false,
  } = opts;
  const dir = approachDir.clone().setY(0).normalize();
  const across = new THREE.Vector3(dir.z, 0, -dir.x);
  const group = new THREE.Group();

  function spot(color, intensity, offset, castShadow) {
    const pos = target.clone().add(offset);
    const light = new THREE.SpotLight(color, intensity, 9, Math.PI / 5, 0.55, 1.3);
    light.position.copy(pos);
    light.castShadow = castShadow;
    light.shadow.mapSize.set(256, 256);
    light.shadow.bias = -0.002;
    const targetObj = new THREE.Object3D();
    targetObj.position.copy(target);
    group.add(targetObj);
    light.target = targetObj;
    group.add(light);
    return light;
  }

  const key = spot(keyColor, keyIntensity, dir.clone().multiplyScalar(-1.6).add(across.clone().multiplyScalar(0.6)).setY(1.2), keyCastShadow);
  const fill = spot(fillColor, fillIntensity, dir.clone().multiplyScalar(-1.2).add(across.clone().multiplyScalar(-1.3)).setY(0.6), false);
  const rim = spot(rimColor, rimIntensity, dir.clone().multiplyScalar(1.4).setY(2.0), false);

  const rig = {
    group,
    key, fill, rim,
    isOn: true,
    setOn(value) {
      rig.isOn = value;
      key.intensity = value ? keyIntensity : 0;
      fill.intensity = value ? fillIntensity : 0;
      rim.intensity = value ? rimIntensity : 0;
    },
  };
  group.userData.heroRig = rig;
  return rig;
}

/**
 * A single-point "headlamp" light meant to be parented to (or position-synced with)
 * the free-walk camera in SPELUNK mode: your own light only, no installed path
 * lighting, matching real wild-cave-tour practice. Tight-ish cone, no shadow map (the
 * point moves every frame; a shadow-casting light that moves every frame is extremely
 * expensive to keep recompiling — deliberately left shadowless, same cost trade-off
 * documented for every other moving light in this repo).
 *
 * @param {object} [opts]
 * @param {number} [opts.color=0xdfe9ff]
 * @param {number} [opts.intensity=11]
 */
export function makeHeadlamp(opts = {}) {
  const { color = 0xdfe9ff, intensity = 11, distance = 14, angle = Math.PI / 6 } = opts;
  const light = new THREE.SpotLight(color, intensity, distance, angle, 0.6, 1.2);
  light.castShadow = false;
  const target = new THREE.Object3D();
  light.target = target;
  light.add(target);
  target.position.set(0, 0, -1);
  return light;
}
