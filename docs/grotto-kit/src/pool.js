import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
// One reflected camera pass. The bed and physical coins are visible through the surface.
export function mirrorPool({
  radius = 3,
  depthScale = 0.7,
  resolution = 512,
  ripples = 0.002,
  opacity = 0.76,
} = {}) {
  const mesh = new Reflector(new T.CircleGeometry(radius, 96), {
    textureWidth: resolution,
    textureHeight: resolution,
    multisample: 0,
    clipBias: 0.002,
  })
  mesh.rotation.x = -Math.PI / 2
  mesh.scale.y = depthScale
  const m = mesh.material
  m.transparent = true
  m.depthWrite = false
  Object.assign(m.uniforms, { seconds: { value: 0 }, wave: { value: ripples }, amount: { value: opacity } })
  m.vertexShader =
    'varying vec3 waterP;\n' +
    m.vertexShader.replace(
      '#include <logdepthbuf_vertex>',
      `
  waterP=(modelMatrix*vec4(position,1.)).xyz;
  #include <logdepthbuf_vertex>`,
    )
  m.fragmentShader =
    'varying vec3 waterP; uniform float seconds,wave,amount;\n' +
    m.fragmentShader
      .replace(
        'vec4 base = texture2DProj( tDiffuse, vUv );',
        `
  vec2 p=waterP.xz;
  vec2 offset=vec2(sin(p.y*18.+seconds)+sin(dot(p,vec2(9.,12.))-seconds),cos(p.x*21.+seconds*.8));
  vec4 base=texture2D(tDiffuse,vUv.xy/vUv.w+wave*offset);
  float fresnel=pow(1.-abs(normalize(cameraPosition-waterP).y),4.);
 `,
      )
      .replace(
        'vec4( blendOverlay( base.rgb, color ), 1.0 )',
        'vec4(base.rgb*vec3(.78,.91,.97)+vec3(.002,.014,.017),mix(amount,1.,fresnel))',
      )
  mesh.tick = (t) => {
    m.uniforms.seconds.value = t
  }
  return mesh
}
