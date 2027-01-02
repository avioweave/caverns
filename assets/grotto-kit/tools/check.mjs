import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
let count = 0,
  worst = []
for (const { id } of JSON.parse(fs.readFileSync('catalog.json')))
  for (const n of [256, 1024]) {
    for (const k of ['base.jpg', 'normal.jpg', 'orm.jpg', ...(n === 1024 ? ['height.png'] : [])]) {
      const f = 'maps/' + n + '/' + id + '/' + k
      let meta = execFileSync('identify', ['-format', '%wx%h %z', f]).toString()
      if (meta !== n + 'x' + n + ' ' + (k === 'height.png' ? 16 : 8)) throw Error(f + ' ' + meta)
      count++
      if (!k.includes('jpg')) continue
      const bytes = execFileSync('convert', [f, '-depth', '8', 'rgb:-'], { maxBuffer: 5e6 })
      function diff(a, b) {
        let d = 0
        for (let j = 0; j < 3; j++) d += Math.abs(bytes[3 * a + j] - bytes[3 * b + j])
        return d
      }
      for (const step of [1, n]) {
        let wrap = 0,
          inside = 0
        for (let i = 0; i < n; i++) {
          const p = i * (step === 1 ? n : 1)
          wrap += diff(p, p + (n - 1) * step)
          for (let j = 0; j < n - 1; j += 7) inside += diff(p + j * step, p + (j + 1) * step)
        }
        const ratio = wrap / (n * 3) / (1 + inside / (n * 3 * Math.ceil((n - 1) / 7)))
        worst.push({ f, step, ratio })
      }
    }
  }
console.log(
  count + ' maps verified. Largest wrap to interior difference ratios (1 code value noise floor):',
  worst.sort((a, b) => b.ratio - a.ratio).slice(0, 6),
)
