import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

// Water features — two distinct behaviors per the README, not variations of one mesh:
//  - still pond: now a REAL planar mirror (vendored three.js Reflector — the still
//    surface literally renders the room above it into a render target each frame)
//    with a flowing ripple distortion on top, not a flat disc.
//  - pressurized under-floor seepage: steady upward flow/pressure, no eruption cycle,
//    now with a concentric ripple displacement shader reading as actual outward flow
//    instead of only a uniform pulse.

const CaveWaterShader = {
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    time: { value: 0 },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec2 vLocal;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vLocal = position.xy;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float time;
    varying vec4 vUv;
    varying vec2 vLocal;

    float blendOverlay(float base, float blend) {
      return base < 0.5 ? (2.0 * base * blend) : (1.0 - 2.0 * (1.0 - base) * (1.0 - blend));
    }
    vec3 blendOverlay(vec3 base, vec3 blend) {
      return vec3(blendOverlay(base.r, blend.r), blendOverlay(base.g, blend.g), blendOverlay(base.b, blend.b));
    }

    void main() {
      // Gentle flowing ripple: distorts the reflected sample by a slow, coherent
      // sine field (two crossed directions so it doesn't read as one straight swell).
      float r1 = sin(vLocal.x * 2.2 + time * 0.9) * 0.010;
      float r2 = cos(vLocal.y * 1.7 - time * 0.6) * 0.010;
      vec4 uv = vUv + vec4(r1, r2, 0.0, 0.0);
      vec4 base = texture2DProj(tDiffuse, uv);
      // Real bug fix: blendOverlay(base, color) collapses to pure BLACK whenever the
      // reflected scene above the pond is dark (which it very often is mid-tunnel,
      // away from any formation-anchored hero light) because overlay's dark branch is
      // 2*base*blend — zero base multiplies straight through to zero regardless of the
      // pond's own tint. On screen this reads exactly like a solid black hole punched
      // in the floor, not like still water, which is the reported "black void" bug.
      // Real water is never literally black even unlit (it has its own body color) —
      // floor the result at a dim fraction of the pond's own tint so it always reads
      // as dark water, never as an empty hole.
      vec3 overlaid = blendOverlay(base.rgb, color);
      vec3 floorColor = clamp(color * 3.0, 0.0, 1.0);
      gl_FragColor = vec4(max(overlaid, floorColor), 0.92);
    }`,
};

/**
 * A flat still-pond water surface — a real planar mirror of whatever hangs above it
 * (ceiling, formations), with a slow flowing-ripple distortion. Call the returned
 * mesh's userData.update(t) every frame before rendering to animate the ripple; the
 * mirror image itself updates automatically via Reflector's onBeforeRender hook.
 *
 * @param {number} radius
 * @param {object} [opts]
 */
export function makeStillPond(radius = 1.6, opts = {}) {
  const geom = new THREE.CircleGeometry(radius, 48);
  const mesh = new Reflector(geom, {
    textureWidth: opts.textureWidth ?? 256,
    textureHeight: opts.textureHeight ?? 256,
    color: opts.color ?? 0x335863,
    shader: CaveWaterShader,
    multisample: 0,
  });
  mesh.rotateX(-Math.PI / 2);
  mesh.userData.waterType = 'still-pond';
  mesh.userData.update = (t) => {
    mesh.material.uniforms.time.value = t;
  };
  // Keep geometry.parameters.radius available (existing code/tests read it).
  mesh.geometry.parameters = { radius };
  return mesh;
}

/**
 * Pressurized under-floor water seepage: a small raised mound of wet rock around a
 * point where water steadily wells up under pressure (no burst/eruption cycle — the
 * animation is a continuous slow upward surface ripple + a tiny persistent dome,
 * not a timed geyser plume), now with a concentric outward ripple-flow displacement
 * on the wet rock itself so it reads as flowing water, not just a pulsing bump.
 *
 * @param {object} [opts]
 * @param {number} [opts.radius=0.45]
 */
export function makePressurizedSeep(opts = {}) {
  const radius = opts.radius ?? 0.45;
  const group = new THREE.Group();

  const wetRockGeom = new THREE.CircleGeometry(radius * 1.6, 40, 0, Math.PI * 2);
  const wetRockMat = new THREE.MeshStandardMaterial({ color: 0x3a362e, roughness: 0.25, metalness: 0.05 });
  wetRockMat.userData.rippleTime = { value: 0 };
  wetRockMat.onBeforeCompile = (shader) => {
    shader.uniforms.rippleTime = wetRockMat.userData.rippleTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float rippleTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float dist = length(position.xy);
        transformed.z += sin(dist * 9.0 - rippleTime * 2.4) * 0.006 * smoothstep(0.0, 0.3, dist);`
      );
  };
  const wetRock = new THREE.Mesh(wetRockGeom, wetRockMat);
  wetRock.rotation.x = -Math.PI / 2;
  group.add(wetRock);

  const domeGeom = new THREE.SphereGeometry(radius, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const domeMat = new THREE.MeshStandardMaterial({
    color: 0x2c4c55,
    roughness: 0.05,
    metalness: 0.2,
    transparent: true,
    opacity: 0.8,
  });
  const dome = new THREE.Mesh(domeGeom, domeMat);
  dome.position.y = 0.01;
  group.add(dome);

  group.userData.waterType = 'pressurized-seep';
  group.userData.domeMesh = dome;
  // Continuous gentle upward pressure, never a burst: a small, bounded sine wobble on
  // the dome's height/scale, plus the flowing ripple on the wet rock skirt above.
  group.userData.update = (t) => {
    const wobble = 1 + Math.sin(t * 1.6) * 0.04;
    dome.scale.set(wobble, 1 + Math.sin(t * 1.6) * 0.03, wobble);
    wetRockMat.userData.rippleTime.value = t;
  };
  return group;
}
