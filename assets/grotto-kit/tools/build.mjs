import fs from 'node:fs'
import { execFileSync as run } from 'node:child_process'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const N = 1024,
  L = N * N,
  tau = 2 * Math.PI,
  { sin, cos, abs, pow, min, max, sqrt, floor, exp } = Math
const clamp = (x) => min(1, max(0, x)),
  rgb = (s) => s.match(/../g).map((x) => parseInt(x, 16)),
  at = (x, y) => (x & 1023) + ((y & 1023) << 10)
const catalog = fs
  .readFileSync('tools/recipes.txt', 'utf8')
  .trim()
  .split('\n')
  .map((line) => {
    const [id, category, size, mm, r, a, b, use] = line.split('|')
    return { id, category, tileMeters: +size, reliefMM: +mm, roughnessHint: +r, use, a, b }
  })
fs.writeFileSync(
  'catalog.json',
  JSON.stringify(
    catalog.map(({ a, b, ...o }) => o),
    null,
    2,
  ),
)
const atlas = run('convert', ['tools/stone.png', '-resize', '1254x1254!', '-depth', '8', 'rgb:-'], {
  maxBuffer: 8e6,
})
function smooth(x) {
  return x * x * (3 - 2 * x)
}
function source(tile, x, y) {
  let X = (x + 0.5) * 0.5,
    Y = (y + 0.5) * 0.5,
    c = [0, 0, 0]
  for (let i = 0; i < 4; i++) {
    let u = X + (i & 1 ? 512 : 0),
      v = Y + (i & 2 ? 512 : 0)
    if (u >= 600 || v >= 600) continue
    let w = smooth(min(1, (i & 1 ? 600 - u : u) / 88)) * smooth(min(1, (i & 2 ? 600 - v : v) / 88))
    let p = 3 * (floor(u) + 12 + (tile % 2) * 627 + 1254 * (floor(v) + 12 + floor(tile / 2) * 627))
    for (let k = 0; k < 3; k++) {
      let a = p + k,
        b = a + 3762
      c[k] +=
        w *
        ((atlas[a] * (1 - (u % 1)) + atlas[a + 3] * (u % 1)) * (1 - (v % 1)) +
          (atlas[b] * (1 - (u % 1)) + atlas[b + 3] * (u % 1)) * (v % 1))
    }
  }
  return c
}
for (let [idx, { id, tileMeters, reliefMM, roughnessHint: r, a, b }] of catalog.entries()) {
  if (process.env.ONLY && id !== process.env.ONLY) continue
  if (process.argv[2] && idx % 4 != +process.argv[2]) continue
  let seed = 4567389 + idx,
    A = rgb(a),
    B = rgb(b)
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
  const table = Float32Array.from({ length: L }, rand)
  function noise(x, y, n, m = n) {
    let u = ((x * n) / L) * N + 20 * n,
      v = (y * m) / N + 20 * m,
      i = floor(u),
      j = floor(v),
      s = smooth(u - i),
      t = smooth(v - j)
    let p = i % n,
      q = (i + 1) % n,
      h = (j % m) * 1024,
      k = ((j + 1) % m) * 1024
    return (
      (table[p + h] * (1 - s) + table[q + h] * s) * (1 - t) +
      (table[p + k] * (1 - s) + table[q + k] * s) * t
    )
  }
  function cell(x, y, n) {
    let u = (x * n) / N + n * 5,
      v = (y * n) / N + n * 5,
      d = 9,
      f = 9,
      c = 0
    for (let j = floor(v) - 1; j <= floor(v) + 1; j++)
      for (let i = floor(u) - 1; i <= floor(u) + 1; i++) {
        let p = (i % n) + (j % n) * 1024,
          dx = i + 0.09 + 0.82 * table[p] - u,
          dy = j + 0.09 + 0.82 * table[p + 111] - v,
          g = dx * dx + dy * dy
        if (g < d) {
          f = d
          d = g
          c = table[p + 222]
        } else if (g < f) f = g
      }
    return [sqrt(d), sqrt(f) - sqrt(d), c]
  }
  const H = new Float32Array(L),
    orm = Buffer.alloc(3 * L),
    color = Buffer.alloc(3 * L),
    normal = Buffer.alloc(3 * L),
    height = Buffer.alloc(2 * L)
  let cuts = new Float32Array(L)
  if (idx === 8)
    for (let i = 0; i < 115; i++) {
      let x = rand() * N,
        y = rand() * N,
        angle = -1 + rand() * 0.65,
        len = 10 + rand() * 41
      for (let s = -60; s <= 60; s++)
        for (let t = -60; t <= 60; t++) {
          let p = at(floor(x + s), floor(y + t)),
            l = (s * cos(angle) + t * sin(angle)) / len,
            w = (s * sin(angle) - t * cos(angle)) / 6
          cuts[p] = max(cuts[p], clamp(1 - l * l - abs(w)))
        }
    }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let i = at(x, y),
        p = 3 * i,
        u = (tau * x) / N,
        v = (tau * y) / N,
        lo = noise(x, y, 5),
        mid = noise(x, y, 17),
        fine = noise(x, y, 79),
        grain = table[i] - 0.5,
        fb =
          (lo - 0.5) * 0.44 +
          (mid - 0.5) * 0.25 +
          (fine - 0.5) * 0.15 +
          (noise(x, y, 220) - 0.5) * 0.1 +
          grain * 0.06,
        X = x + lo * 49 + mid * 7 + fine * 2,
        Y = y + noise(x, y, 6) * 62 + noise(x, y, 23) * 6 + fine * 2,
        h = 0.5 + fb,
        t = h,
        m = 0,
        rough = r,
        custom
      if (idx < 4 || [6, 7, 8, 9, 20, 22].includes(idx)) {
        let z = source(idx < 4 ? idx : idx === 20 ? 3 : 0, x, y),
          g = (z[0] + z[1] + z[2]) / 765
        h = 0.08 + 0.82 * g + fb * 0.23 + grain * 0.025
        t = g
        if (idx < 4) custom = z.map((k) => 25 + 0.83 * k + fb * 23)
        if (idx === 6) t = clamp(0.23 + noise(X, y, 97, 4) * 0.46 + fb + g * 0.2)
        if (idx === 7) {
          t = g * 0.72 + fb
          rough += 0.2 * fb
        }
        if (idx === 8) {
          h = 0.34 + g * 0.36 + fb * 0.37 - cuts[i] * 0.4
          t = g * 0.75 + cuts[i] * 0.38
        }
        if (idx === 20) {
          let e = 0.18 + 0.8 * pow(abs(cos(u / 2)), 4)
          h = 0.48 + fb + (g - 0.5) * e
          t = h
        }
        if (idx === 22) {
          let a = clamp(fb * 6 + 0.55)
          custom = A.map(
            (k, j) => z[j] * 0.58 * (1 - a) + (k + (B[j] - k) * (0.45 + fb + grain * 0.26)) * a,
          )
          h = 0.5 + (g - 0.5) * 0.42 + fb * 0.65
        }
      } else if ([4, 5, 12, 17, 18, 28].includes(idx)) {
        let [d, e, c] = cell(X, Y, { 4: 7, 5: 6, 12: 37, 17: 11, 18: 16, 28: 68 }[idx])
        if (idx === 4) h = 0.25 + 0.55 * exp(-4 * e) + fb * 0.4
        if (idx === 5) h = 0.15 + 0.35 * c + 0.35 * clamp(e * 10) + fb * 0.62
        if (idx === 12) h = 0.2 + 0.66 * sqrt(clamp(1 - d * d * 2.1)) * clamp(e * 8) + fb * 0.45
        if (idx === 17) h = 0.58 - 0.44 * exp(-42 * e) + fb * 0.55
        if (idx === 18) h = 0.1 + 0.79 * sqrt(clamp(1 - d * d * 1.94)) * sqrt(clamp(e * 5)) + fb * 0.18
        if (idx === 28) {
          h = 0.48 + 0.12 * c + fb * 0.26
          m = 1
        }
        t = idx === 18 ? 0.15 + 0.54 * c + 0.32 * h : idx === 28 ? c * 0.6 + 0.2 + fb : h + fb * 0.45
      } else {
        switch (idx) {
          case 10: {
            let a = ((Y * tau) / N) * 9 + lo * 2
            h = 0.5 + 0.14 * sin(a) + fb * 0.42
            t = 0.52 + 0.23 * sin(a) + 0.13 * sin(a * 4) + 0.09 * sin(a * 11) + fb
            break
          }
          case 11:
            h = 0.17 + 0.64 * pow(0.5 + 0.5 * cos(((Y * tau) / N) * 8), 5) + fb * 0.44
            t = 0.26 + h * 0.81
            break
          case 13:
            h = 0.5 + fb + grain * 0.09
            t = h
            break
          case 14:
            h = 0.15 + noise(X + y, Y, 180, 8) * 0.4 + noise(X, Y, 140, 8) * 0.25 + fb
            t = h
            break
          case 15:
            h = 0.5 + fb * 0.23
            t = 0.44 + fb + 0.3 * pow(1 - abs(mid - 0.5) * 2, 9)
            break
          case 16:
            h = 0.46 + fb * 0.84 + 0.1 * sin(6 * v + lo * 4)
            t = h
            break
          case 19:
            h = 0.46 + 0.16 * sin(17 * v + lo * 3) + fb * 0.45 + grain * 0.2
            t = 0.3 + 0.4 * h + grain * 0.27
            break
          case 21:
            h = 0.46 + 0.12 * sin(11 * v + mid) + fb * 0.7
            t = h
            break
          case 23:
            h = 0.46 + fb * 1.32 + 0.12 * noise(x, y, 320)
            t = h + grain * 0.16
            break
          case 24:
            h = 0.5 + fb * 0.55 + 0.22 * grain - 0.31 * clamp((noise(x, y, 202) - 0.84) * 9)
            t = h
            break
          case 25:
            h = 0.5 + fb * 0.45 + grain * 0.16 + 0.23 * noise(x, y + mid * 2, 6, 380) - 0.12
            t = h
            break
          case 26: {
            let seam = exp(-abs(sin(4 * u + 1.57)) * 21)
            h = 0.43 + 0.24 * noise(x + lo * 11, y, 273, 5) - 0.38 * seam + fb * 0.24
            t = h + fb + 0.11 * sin(75 * u + lo * 9)
            break
          }
          case 27:
            h = 0.5 + grain * 0.16 + fb * 0.35
            t = clamp(90 * sin(4 * u + 4 * v) + 1) * clamp(0.98 + fb * 0.25 - 0.56 * (grain > 0.46))
            break
          case 29:
            m = clamp((fb - 0.19) * 26)
            h = 0.58 + grain * 0.08 - m * 0.32
            t = 0.45 + fb + m
            break
          case 30:
            m = clamp((fb - 0.09) * 6)
            h = 0.45 + fb + grain * 0.19
            t = 0.5 + fb * 1.65 + grain * 0.17
            break
          case 31:
          case 32:
            m = 1
            h = 0.5 + fb * 0.26 + grain * 0.08 + 0.12 * noise(x, y, 7, 486)
            t = 0.5 + fb + 0.09 * grain
            if (idx === 32) {
              let pat = clamp((fb - 0.055) * 10)
              m = 1 - pat
              custom = A.map((k, j) => (k + (B[j] - k) * t) * (1 - pat) + [48, 125, 107][j] * pat)
              rough += pat * 0.37
            }
            break
          case 33:
            h = 0.46 + 0.22 * cos(38 * u) + grain * 0.075
            t = 0.3 + h * 0.35 + fb
            break
        }
      }
      H[i] = clamp(h)
      for (let j = 0; j < 3; j++)
        color[p + j] = Math.round(clamp((custom ? custom[j] : A[j] + (B[j] - A[j]) * clamp(t)) / 255) * 255)
      orm[p + 1] = 255 * clamp(rough + fb * 0.29 + (0.5 - h) * 0.14)
      orm[p + 2] = 255 * m
    }
  let scale = (reliefMM * 0.001 * N) / tileMeters
  function avg(x, y, d) {
    return 0.25 * (H[at(x + d, y)] + H[at(x - d, y)] + H[at(x, y + d)] + H[at(x, y - d)])
  }
  const F = Float32Array.from(
    H,
    (h, i) => h * 0.36 + 0.42 * avg(i % N, i >> 10, 1) + 0.22 * avg(i % N, i >> 10, 2),
  )
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let i = at(x, y),
        p = i * 3,
        h = H[i],
        dx = (F[at(x - 1, y)] - F[at(x + 1, y)]) * scale * 0.5,
        dy = (F[at(x, y + 1)] - F[at(x, y - 1)]) * scale * 0.5,
        z = 1 / sqrt(1 + dx * dx + dy * dy)
      normal[p] = Math.round(127.5 * (1 + dx * z))
      normal[p + 1] = Math.round(127.5 * (1 + dy * z))
      normal[p + 2] = Math.round(127.5 * (1 + z))
      orm[p] = 255 * clamp(1 - max(0, (avg(x, y, 5) + avg(x, y, 20)) * 0.5 - h) * 1.25)
      height.writeUInt16BE(Math.round(65535 * h), i * 2)
    }
  for (let size of [1024, 256]) {
    let dir = 'maps/' + size + '/' + id + '/'
    fs.mkdirSync(dir, { recursive: true })
    for (let [name, input] of Object.entries({ base: color, normal, orm, height })) {
      let ht = name === 'height'
      if (ht && size === 256) continue
      run(
        'convert',
        [
          '-size',
          '1024x1024',
          '-endian',
          'MSB',
          '-depth',
          ht ? '16' : '8',
          ht ? 'gray:-' : 'rgb:-',
          '-resize',
          size + 'x' + size,
          '-strip',
          '-sampling-factor',
          '4:4:4',
          '-quality',
          '94',
          dir + name + (ht ? '.png' : '.jpg'),
        ],
        { input },
      )
    }
  }
  console.log(id)
}
