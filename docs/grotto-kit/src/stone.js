import * as T from 'three'
const { sin, cos, PI, pow } = Math
export function random(seed = 1) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
}

// A welded wrap keeps normals continuous. Use world projection for the wrap seam.
function grid(nx, ny, point, wrap = false, reverse = false) {
  const p = [],
    uv = [],
    ix = [],
    stride = wrap ? nx : nx + 1
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i < stride; i++) {
      p.push(...point(i / nx, j / ny))
      uv.push(i / nx, j / ny)
      if (j < ny && i < nx) {
        const a = j * stride + i,
          b = j * stride + ((i + 1) % stride),
          c = a + stride,
          d = b + stride
        ix.push(...(reverse ? [a, c, b, b, c, d] : [a, b, c, b, d, c]))
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(ix)
  g.computeVertexNormals()
  return g
}
function mesh(g, m) {
  const o = new T.Mesh(g, m)
  o.castShadow = o.receiveShadow = true
  return o
}
export function formation(
  material,
  { kind = 'stalagmite', height = 2, radius = 0.38, seed = 1, lod = 1 } = {},
) {
  const down = ['stalactite', 'straw'].includes(kind)
  const flutes = 5 + (seed % 7),
    phase = seed * 1.493
  const g = grid(
    [48, 28, 12][lod],
    [64, 30, 10][lod],
    (u, t) => {
      let a = 2 * PI * u
      const rib =
        0.16 * cos(flutes * a + 0.8 * sin(4 * t + phase)) +
        0.085 * cos(3 * a + phase) +
        0.056 * sin(19 * a + 5 * t)
      const band = 0.04 * sin(33 * t + phase + sin(3 * a)) + 0.025 * sin(87 * t + 2 * a)
      let shape
      switch (kind) {
        case 'column':
          shape = 0.51 + 0.6 * pow(2 * t - 1, 4)
          break
        case 'straw':
          shape = 1
          break
        case 'stalactite':
          shape = pow(1 - t, 1.43) * 0.84 + 0.15 * (1 - t) + 0.007
          break
        case 'pipe':
          shape = (0.6 + 0.4 * pow(1 - t, 6)) * Math.sqrt(1 - t ** 12)
          break
        case 'boss':
          shape = pow(1 - t * t, 0.6)
          break
        case 'stalagmite':
          shape = (0.58 + 0.42 * pow(1 - t, 5)) * Math.sqrt(1 - t * t)
          break
        default:
          throw Error('Unknown formation ' + kind)
      }
      const r = radius * Math.max(0.002, shape) * (kind === 'straw' ? 1 : 1 + rib + band)
      const lean = kind === 'straw' ? 0 : radius * 0.16 * t
      return [r * cos(a) + lean * sin(phase + t * 3), height * t, r * sin(a) + lean * cos(phase + 2 * t)]
    },
    true,
    true,
  )
  if (down) g.rotateX(PI)
  return mesh(g, material)
}
export function organ(material, { count = 21, width = 6, height = 5, seed = 5, lod = 1 } = {}) {
  const group = new T.Group(),
    rng = random(seed)
  for (let i = 0; i < count; i++) {
    const u = i / Math.max(1, count - 1)
    const h = height * (0.4 + 0.42 * sin(u * PI) ** 2 + 0.12 * cos(4 * PI * u) + rng() * 0.12)
    let o = formation(material, {
      kind: 'pipe',
      radius: (width / count) * (0.8 + rng() * 0.52),
      height: h,
      seed: seed + i,
      lod,
    })
    o.position.set((u - 0.5) * width, 0, 0.44 * cos(u * 6) + rng() * 0.24)
    group.add(o)
  }
  return group
}
// Mount the top edge in the ceiling and use a DoubleSide material.
export function drapery(material, { width = 3, height = 2.6, folds = 9, seed = 1, lod = 1 } = {}) {
  return mesh(
    grid([200, 110, 42][lod], 24, (u, t) => {
      const a = u * folds * 2 * PI + sin(u * 18 + seed) + 0.44 * sin(5 * t + u * 7)
      return [
        width * (u - 0.5) + 0.1 * t * sin(a),
        -height * t * (0.82 + 0.12 * sin(5 * u + seed) + 0.05 * cos(a)),
        (width / folds) * (0.7 * sin(a) + 0.26 * sin(a * 2)) + 0.18 * sin(7 * u),
      ]
    }),
    material,
  )
}
export function crystals(material, { count = 23, scale = 1, seed = 2 } = {}) {
  const rng = random(seed),
    group = new T.Group()
  for (let i = 0; i < count; i++) {
    const a = i * 2.4,
      d = Math.sqrt(i / count),
      h = scale * (1.5 - d) * (0.6 + rng() * 0.55),
      r = scale * (0.06 + rng() * 0.1)
    const g = grid(
      6,
      2,
      (u, t) => [
        cos(u * PI * 2) * r * (t === 1 ? 0.001 : 1),
        t === 0 ? -0.18 * h : t === 1 ? h : h - r * 1.6,
        sin(u * PI * 2) * r * (t === 1 ? 0.001 : 1),
      ],
      true,
      true,
    ).toNonIndexed()
    g.computeVertexNormals()
    let o = mesh(g, material)
    o.position.set(cos(a) * d * scale * 0.42, 0, sin(a) * d * scale * 0.42)
    o.rotation.set(d * sin(a), a, -d * cos(a), 'YXZ')
    o.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      new T.Vector3(d * cos(a), 1, d * sin(a)).normalize(),
    )
    group.add(o)
  }
  return group
}
// Irregular inward-facing tube. Chunk offsets are measured along -Z from a shared origin.
export function passage(
  material,
  { width = 6, height = 4, length = 10, offset = 0, seed = 1, lod = 1 } = {},
) {
  const g = grid(
    [96, 56, 24][lod],
    Math.ceil(length * [9, 5, 2][lod]),
    (u, t) => {
      const a = u * 2 * PI,
        z = offset + t * length,
        f = seed * 0.976
      const warp =
        1 +
        0.095 * sin(z * 1.4 + f + sin(3 * a)) +
        0.068 * sin(a * 7 + z * 0.8) +
        0.046 * sin(13 * a - 2 * z + f) +
        0.023 * cos(a * 23 + 5 * z)
      const x = width * (0.5 * cos(a) * warp + 0.14 * sin(0.5 * z + f))
      const y = height * (0.45 + 0.54 * sin(a) * warp)
      return [x, y < 0.22 ? 0.04 * (y - 0.22) + 0.025 * sin(x * 5 + z * 3) : y, -z]
    },
    true,
  )
  return mesh(g, material)
}
// A relief wall facing +Z. Use a separate mesh for the low frequency silhouette.
export function wall(material, { width = 14, height = 7, seed = 7, lod = 1 } = {}) {
  return mesh(
    grid([190, 112, 48][lod], [100, 64, 24][lod], (u, v) => {
      const x = (u - 0.5) * width,
        y = v * height,
        s = seed * 3.41
      let z = 0
      for (let i = 0; i < 5; i++) {
        const k = 2 ** i
        z +=
          (0.52 * cos(k * x + s + sin(k * y * 0.7)) +
            0.29 * sin(k * y * 2.8 + sin(x * k * 0.8 + s)) +
            0.25 * cos(k * (x + y) * 1.8)) /
          k
      }
      return [x, y, z]
    }),
    material,
  )
}

// World-space vertical clearance for meshes with inward-facing surfaces.
// Use this before adding dressing to a chamber. Exclude props from the targets.
export function clearance(targets, inside) {
  const objects = Array.isArray(targets) ? targets : [targets]
  for (const o of objects) o.updateWorldMatrix(true, true)
  const ray = new T.Raycaster()
  const cast = (sign) => {
    ray.set(inside, new T.Vector3(0, sign, 0))
    return ray.intersectObjects(objects, true)[0]?.point
  }
  const floor = cast(-1),
    ceiling = cast(1)
  if (!floor || !ceiling) return null
  return { floor, ceiling, height: ceiling.y - floor.y }
}
export function dripPair(material, gap, { seed = 1, join = false, lod = 1, embed = 0.09 } = {}) {
  if (!gap || gap.height <= 0) return null
  const g = new T.Group(),
    rng = random(seed)
  const h = gap.height,
    r = Math.min(0.44, h * 0.09) * (0.45 + rng() * 0.6)
  g.position.copy(gap.floor)
  g.position.y -= embed
  if (join) {
    g.add(formation(material, { kind: 'column', radius: r, height: h + 2 * embed, seed, lod }))
  } else {
    const top = h * (0.15 + rng() * 0.41),
      bottom = h * (0.06 + rng() * 0.28)
    g.add(formation(material, { kind: 'stalagmite', radius: r, height: bottom + embed, seed, lod }))
    const tip = formation(material, {
      kind: 'stalactite',
      radius: r * 1.18,
      height: top + embed,
      seed: seed + 1,
      lod,
    })
    tip.position.y = h + 2 * embed
    g.add(tip)
  }
  return g
}
