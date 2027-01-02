import assert from 'node:assert/strict'
import * as G from '../src/index.js'
import * as T from 'three'
const m = new T.MeshStandardMaterial()
let total = 0
function validate(obj) {
  obj.traverse((o) => {
    if (!o.geometry) return
    total++
    for (const key of ['normal', 'position', 'uv'])
      assert(o.geometry.attributes[key].array.every(Number.isFinite), key)
    if (o.geometry.index)
      assert(o.geometry.index.array.every((v) => v < o.geometry.attributes.position.count))
  })
}
for (let lod = 0; lod < 3; lod++) {
  for (const kind of ['straw', 'stalactite', 'stalagmite', 'pipe', 'column', 'boss'])
    validate(G.formation(m, { kind, lod }))
  const tube = G.passage(m, { lod })
  validate(tube)
  const gap = G.clearance(tube, new T.Vector3(0, 1, -2))
  assert(gap && gap.height > 2)
  validate(G.dripPair(m, gap, { lod }))
  validate(G.dripPair(m, gap, { lod, join: true }))
  validate(G.organ(m, { lod }))
  validate(G.drapery(m, { lod }))
  validate(G.wall(m, { lod }))
}
for (const o of [
  G.crystals(m),
  G.flood(m),
  G.stairs(m, m),
  G.serviceDoor(m, m, m),
  G.fence(m),
  G.scatter(m),
  G.scatter(m, { kind: 'coin' }),
  G.mirrorPool(),
])
  validate(o)
assert.deepEqual(
  G.formation(m, { seed: 8 }).geometry.attributes.position.array,
  G.formation(m, { seed: 8 }).geometry.attributes.position.array,
)
console.log(total, 'geometries checked, raycast and seed tests passed')
