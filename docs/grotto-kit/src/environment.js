import * as T from 'three'
// Approximate broad cave bounce plus amber and cool luminaires for conductive surfaces.
export function caveEnvironment() {
  const w = 128,
    h = 64,
    data = new Float32Array(w * h * 4)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = i / w,
        v = j / h,
        p = (j * w + i) * 4
      const lobe = (a, b, k) => Math.exp(-k * ((u - a) ** 2 * 4 + (v - b) ** 2))
      const a = 4 * lobe(0.24, 0.54, 260) + 2 * lobe(0.71, 0.68, 95)
      const b = 3 * lobe(0.42, 0.66, 100) + 5 * lobe(0.86, 0.46, 420)
      data.set([0.12 + a + b * 0.34, 0.12 + 0.63 * a + b * 0.72, 0.13 + 0.32 * a + b, 1], p)
    }
  const tex = new T.DataTexture(data, w, h, T.RGBAFormat, T.FloatType)
  tex.mapping = T.EquirectangularReflectionMapping
  tex.needsUpdate = true
  return tex
}
