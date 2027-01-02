import * as T from 'three'
import { random } from './stone.js'
const V = T.Vector3
function put(group, geometry, m, x, y, z) {
  const o = new T.Mesh(geometry, m)
  o.position.set(x, y, z)
  o.castShadow = o.receiveShadow = true
  group.add(o)
  return o
}
function box(g, m, w, h, d, x, y, z) {
  return put(g, new T.BoxGeometry(w, h, d), m, x, y, z)
}
function rod(g, m, a, b, r) {
  const start = new V(...a),
    end = new V(...b),
    dir = end.clone().sub(start)
  const o = put(g, new T.CylinderGeometry(r, r, dir.length(), 10), m, ...start.lerp(end, 0.5).toArray())
  o.quaternion.setFromUnitVectors(new V(0, 1, 0), dir.normalize())
  return o
}
export function stairs(tread, rail, { steps = 8, rise = 0.16, run = 0.31, width = 1.45 } = {}) {
  const g = new T.Group()
  for (let i = 0; i < steps; i++) {
    box(g, tread, width, 0.22, run, 0, -i * rise - 0.11, -(i + 0.5) * run)
  }
  for (const s of [-1, 1]) {
    const x = s * (width / 2 - 0.06)
    for (let i = 0; i < steps; i++)
      if (i % 3 === 0 || i === steps - 1)
        rod(g, rail, [x, -i * rise - 0.04, -(i + 0.5) * run], [x, 1 - i * rise, -(i + 0.5) * run], 0.027)
    for (let h of [1, 0.53])
      rod(g, rail, [x, h, -0.5 * run], [x, h - (steps - 1) * rise, -(steps - 0.5) * run], 0.034)
  }
  return g
}
export function fence(m, { width = 3, height = 1.18, spacing = 0.085 } = {}) {
  const g = new T.Group()
  for (let x of [-width / 2, 0, width / 2]) rod(g, m, [x, 0, 0], [x, height, 0], 0.032)
  for (let y of [0.1, height]) rod(g, m, [-width / 2, y, 0], [width / 2, y, 0], 0.027)
  // Instanced welded wire infill
  const lines = []
  for (let x = -width / 2; x < width / 2; x += spacing)
    lines.push([x, (height + 0.1) / 2, 0.004, 0.007, height - 0.1])
  for (let y = 0.1; y < height; y += spacing) lines.push([0, y, 0, width, 0.007])
  const wire = new T.InstancedMesh(new T.BoxGeometry(), m, lines.length)
  lines.forEach(([x, y, z, w, h], i) =>
    wire.setMatrixAt(i, new T.Matrix4().makeScale(w, h, 0.007).setPosition(x, y, z)),
  )
  g.add(wire)
  return g
}
export function serviceDoor(wood, steel, paint) {
  const g = new T.Group()
  box(g, wood, 1.04, 2, 0.085, 0, 1, 0)
  for (let s of [-1, 1]) box(g, steel, 0.088, 2.12, 0.14, s * 0.56, 1.06, 0)
  box(g, steel, 1.2, 0.09, 0.14, 0, 2.07, 0)
  for (let y of [0.26, 1.74]) {
    box(g, steel, 0.47, 0.078, 0.035, -0.32, y, 0.058)
    for (let x of [-0.48, -0.32, -0.15]) put(g, new T.SphereGeometry(0.017, 8, 6), steel, x, y, 0.078)
  }
  box(g, steel, 0.1, 0.24, 0.04, 0.39, 1, 0.061)
  rod(g, steel, [0.39, 1, 0.075], [0.39, 1, 0.16], 0.025)
  rod(g, steel, [0.39, 1, 0.16], [0.26, 1, 0.16], 0.023)
  box(g, paint, 0.18, 0.26, 0.12, 0.84, 1.29, 0)
  box(g, steel, 0.065, 0.108, 0.04, 0.84, 1.3, 0.07).rotation.x = 0.28
  g.add(
    conduit(steel, [
      [0.84, 1.4, 0],
      [0.84, 2.22, 0],
      [0.72, 2.34, 0],
      [-1.6, 2.34, 0],
    ]),
  )
  return g
}
export function conduit(m, points, r = 0.018) {
  const g = new T.Group()
  points.forEach((p, i) => {
    if (i) rod(g, m, points[i - 1], p, r)
    put(g, new T.SphereGeometry(r * 1.19, 10, 8), m, ...p)
  })
  return g
}
export function scatter(m, { kind = 'gravel', count = 450, radius = 2, seed = 9, scale = 1 } = {}) {
  const rng = random(seed),
    coin = kind === 'coin'
  const mesh = new T.InstancedMesh(
    coin ? new T.CylinderGeometry(1, 1, 0.14, 24) : new T.DodecahedronGeometry(1),
    m,
    count,
  )
  const o = new T.Object3D()
  for (let i = 0; i < count; i++) {
    const a = rng() * 6.283,
      d = radius * Math.sqrt(rng()),
      s = scale * (coin ? 0.009 + rng() * 0.005 : 0.013 + rng() ** 3 * 0.11)
    o.position.set(d * Math.cos(a), s * (coin ? 0.07 : 0.17), d * Math.sin(a))
    o.rotation.set(coin ? 0 : rng() * 0.5, rng() * 6, coin ? 0 : rng() * 0.4)
    o.scale.set(s, coin ? s : s * (0.28 + rng() * 0.45), coin ? s : s * (0.42 + rng() * 0.61))
    o.updateMatrix()
    mesh.setMatrixAt(i, o.matrix)
  }
  mesh.receiveShadow = true
  return mesh
}
// The fixture's local +Z axis points toward target. Position and target are parent-local.
export function flood(
  housing,
  {
    position = [0, 0, 0],
    target = [0, 1, -3],
    color = 0xffc381,
    candela = 85,
    angle = 0.62,
    shadows = false,
  } = {},
) {
  const g = new T.Group()
  g.position.set(...position)
  g.quaternion.setFromUnitVectors(new V(0, 0, 1), new V(...target).sub(g.position).normalize())
  box(g, housing, 0.42, 0.27, 0.17, 0, 0, 0)
  const lens = new T.MeshBasicMaterial({ color, toneMapped: false })
  box(g, lens, 0.37, 0.22, 0.012, 0, 0, 0.091).castShadow = false
  const light = new T.SpotLight(color, candela, 18, angle, 0.48, 2)
  light.position.z = 0.12
  light.target.position.z = 1
  light.castShadow = shadows
  light.shadow.mapSize.set(1024, 1024)
  light.shadow.normalBias = 0.018
  g.add(light, light.target)
  g.light = light
  g.switchOn = (on) => {
    light.visible = on
    lens.color.set(on ? color : 0x313536)
  }
  return g
}
