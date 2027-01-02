import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import * as G from '../src/index.js'
const $ = (id) => document.getElementById(id),
  canvas = document.querySelector('canvas')
const renderer = new T.WebGLRenderer({ canvas, antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
const camera = new T.PerspectiveCamera(49, 2, 0.045, 100),
  controls = new OrbitControls(camera, canvas)
function resize() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
}
window.onresize = resize
resize()
const lib = await G.openLibrary({ root: new URL('../', import.meta.url), size: 256 })
let scene,
  pool,
  lamps,
  head,
  fill,
  materials,
  view,
  active,
  version = 0
const rooms = {
  'Organ room': [
    'The pipe gallery',
    'Fluted calcite, suspended drapery and a still pool with a reflected ceiling.',
  ],
  'Wild passage': [
    'Beyond the walkway',
    'Scalloped walls, ceiling drips, a crystal pocket and loose scree.',
  ],
  'Visitor route': [
    'The keeper’s gate',
    'A descending stair, protective mesh, service door and lampenflora.',
  ],
}
for (const id in rooms) {
  let b = document.createElement('button')
  b.textContent = id
  b.onclick = () => show(id)
  $('rooms').append(b)
}
function place(obj, x = 0, y = 0, z = 0) {
  scene.add(obj)
  obj.position.set(x, y, z)
  return obj
}
const draw = (geo, m, ...pos) => place(new T.Mesh(geo, m), ...pos)
function lamp(position, target, color, candela, angle = 0.68) {
  const l = G.flood(materials.galvanized, {
    position,
    target,
    color,
    candela,
    angle,
    shadows: !lamps.length,
  })
  if (pool && position[1] < 0.5)
    place(
      G.formation(materials.rimstone, { kind: 'boss', radius: 0.49, height: 0.24, seed: lamps.length }),
      position[0],
      -0.19,
      position[2],
    )
  if (position[1] < 0.5)
    place(G.conduit(materials.galvanized, [position, [position[0], -0.1, position[2]]], 0.037))
  scene.add(l)
  lamps.push(l)
}
function lighting() {
  const mode = $('light').selectedIndex
  for (const l of lamps) l.switchOn(mode === 0)
  scene.environmentIntensity = [0.31, 0.037, 0.9][mode]
  fill.intensity = [0.46, 0.055, 1.55][mode]
  head.intensity = [0, 60, 80][mode]
  head.color.set(mode === 1 ? 0xe0eeff : 0xfff8ee)
  head.angle = mode === 1 ? 0.42 : 1.16
  for (const m of Object.values(materials)) {
    if (m.userData.cave) m.userData.cave.wetness.value = +$('wet').value
  }
  if (pool) pool.material.uniforms.wave.value = $('ripples').checked ? 0.0015 : 0
}
function reset() {
  const [p, t] = view
  camera.position.set(...p)
  controls.target.set(...t)
  controls.update()
}
function dispose() {
  if (!scene) return
  pool?.dispose()
  scene.traverse((o) => {
    o.geometry?.dispose()
    if (o.isLight || o.isInstancedMesh) o.dispose?.()
    if (o.material && !Object.values(materials).includes(o.material)) o.material.dispose()
  })
}
const env = G.caveEnvironment()
const shared = new Map()
async function show(id) {
  const ticket = ++version
  document.body.dataset.ready = 'loading'
  const sample = lib.catalog.find((c) => c.id === id)
  const keys = sample
    ? [id]
    : [
        'galvanized',
        ...{
          'Organ room': [
            'limestone',
            'fluted-calcite',
            'wet-ceiling',
            'black-silt',
            'brass',
            'rimstone',
            'onyx',
          ],
          'Wild passage': ['scallops', 'limestone', 'scree', 'quartz', 'wet-ceiling', 'clay', 'chalk'],
          'Visitor route': [
            'limestone',
            'pick-scars',
            'broom-finish',
            'rail-paint',
            'rust',
            'timber',
            'concrete',
            'fluted-calcite',
          ],
        }[id],
      ]
  const entries = await Promise.all(
    keys.map(async (k) => {
      const tier =
        sample || ['limestone', 'fluted-calcite', 'scallops', 'pick-scars'].includes(k) ? 1024 : 256
      const tag = k + tier + (sample ? 'sample' : 'scene')
      if (!shared.has(tag))
        shared.set(
          tag,
          lib.material(k, {
            tier,
            strength: 0.78,
            lightPatch: !sample && k === 'pick-scars' ? [1.24, 1.1, -3.35, 2.1] : null,
          }),
        )
      return [k, await shared.get(tag)]
    }),
  )
  if (ticket !== version) return
  dispose()
  active = id
  pool = null
  lamps = []
  materials = Object.fromEntries(entries)
  const m = materials
  scene = new T.Scene()
  scene.environment = env
  scene.background = new T.Color(0x080d10)
  scene.fog = new T.FogExp2(0x0d1216, 0.034)
  fill = new T.HemisphereLight(0xe6efff, 0xa49a86, 0.5)
  scene.add(fill)
  head = new T.SpotLight(0xffffff, 0, 35, 0.45, 0.65, 2)
  head.position.set(0.12, 0.15, 0)
  head.target.position.z = -4
  camera.clear()
  camera.add(head, head.target)
  scene.add(camera)
  const floor = (m, y) => {
    const o = draw(new T.PlaneGeometry(30, 42), m, 0, y, -3)
    o.rotation.x = -Math.PI / 2
    o.receiveShadow = true
  }
  const organ = m['fluted-calcite']
  if (id === 'Organ room') {
    view = [
      [4.3, 2.35, 8.1],
      [0, 2, -1.5],
    ]
    floor(m['black-silt'], -0.09)
    place(G.wall(m.limestone, { width: 24, height: 11 }), 0, -1, -5)
    for (const s of [-1, 1])
      place(G.wall(m.limestone, { width: 20, height: 10, seed: 4 + s }), s * 7, -1, 0).rotation.y =
        (-s * Math.PI) / 2
    place(G.organ(organ, { width: 8, height: 5.8, count: 27, seed: 82 }), -0.65, -0.17, -3.5)
    m.onyx.side = T.DoubleSide
    place(G.drapery(m.onyx, { height: 3, width: 4 }), 4.2, 6, -2.6)
    const rng = G.random(32)
    for (let i = 0; i < 88; i++) {
      let x = rng() * 15 - 7.5,
        z = rng() * 6 - 4.8
      place(
        G.formation(m['wet-ceiling'], {
          kind: 'stalactite',
          height: 0.5 + rng() ** 2 * 2.5,
          radius: 0.17 + rng() * 0.58,
          seed: i,
        }),
        x,
        6.6,
        z,
      )
    }
    place(G.wall(m['wet-ceiling'], { width: 19, height: 18 }), 0, 6.9, 8).rotation.x = Math.PI / 2
    for (let i = 0; i < 54; i++) {
      const a = i * 2.4,
        x = 5 * Math.cos(a),
        z = 3.3 * Math.sin(a)
      place(
        G.formation(m.rimstone, {
          kind: 'boss',
          radius: 0.45 + rng() * 0.7,
          height: 0.16 + rng() * 0.46,
          seed: i,
        }),
        x,
        -0.2,
        z,
      )
    }
    for (let i = 0; i < 20; i++) {
      place(
        G.formation(organ, { height: 0.45 + rng() * 2.6, radius: 0.16 + rng() * 0.36, seed: i }),
        (i % 2 ? 1 : -1) * (3.8 + rng() * 1.6),
        -0.17,
        rng() * 2.8 - 2,
      )
    }
    pool = place(G.mirrorPool({ radius: 5, depthScale: 0.68, resolution: 512, opacity: 0.79 }), 0, 0.015, 0)
    place(G.scatter(m.brass, { kind: 'coin', count: 66, radius: 0.88 }), 1, -0.088, 1.8)
    lamp([-2.7, 0.18, -1.85], [-2.1, 2.2, -3.3], 0xffaa57, 54, 0.83)
    lamp([1.36, 0.14, -1.88], [0.3, 2.8, -3.45], 0xffd596, 85, 0.74)
    lamp([3, 0.25, -0.48], [4.55, 2, -2.5], 0x65bcff, 95, 0.95)
    lamp([-3.1, 0.26, 1.1], [-4.5, 1.4, -1], 0x76c9ff, 50, 1.1)
    place(
      G.conduit(
        m.galvanized,
        [
          [-0.5, 5.5, 1.5],
          [-0.5, 8, 1.5],
        ],
        0.024,
      ),
    )
    lamp([-0.5, 5.5, 1.5], [0.4, 0, 1.8], 0x90e2ff, 54, 0.89)
  } else if (id === 'Wild passage') {
    view = [
      [0.35, 1.45, 3.6],
      [0, 1.3, -3],
    ]
    place(G.wall(m.scallops, { width: 13, height: 9 }), 0, -2, -18)
    const tunnel = place(G.passage(m.limestone, { width: 7, height: 4.9, length: 26 }), 0, 0, 6)
    floor(m.clay, 0)
    const rng = G.random(15)
    for (let i = 0; i < 60; i++) {
      const x = rng() * 4 - 2,
        z = rng() * 13 - 10
      const gap = G.clearance(tunnel, new T.Vector3(x, 1.5, z))
      if (!gap) continue
      if (Math.abs(x) > 1.2) scene.add(G.dripPair(m.chalk, gap, { seed: i, join: i % 9 === 0 }))
      else
        place(
          G.formation(m['wet-ceiling'], {
            kind: 'stalactite',
            height: 0.52 + rng() * 0.95,
            radius: 0.08 + rng() * 0.25,
            seed: i,
          }),
          x,
          gap.ceiling.y + 0.22,
          z,
        )
    }
    place(G.scatter(m.scree, { count: 1800, radius: 5 }), 0, 0, -2)
    place(G.crystals(m.quartz, { scale: 1.1 }), 1.35, 0.02, -0.5)
    lamp([0.74, 0.24, 0.63], [1.4, 0.5, -0.5], 0x74dfff, 8, 1.04)
    lamp([-1.2, 0.12, -1.6], [-1.6, 2, -2.5], 0xffb663, 51, 0.85)
    lamp([0.7, 0.18, -6.7], [1.2, 2, -8], 0x77caff, 64, 0.86)
  } else if (id === 'Visitor route') {
    view = [
      [4.2, 2.65, 6],
      [0, 1, -0.55],
    ]
    floor(m.concrete, 0)
    place(G.wall(m.limestone, { width: 16, height: 8 }), -4.3, -1, -1).rotation.y = Math.PI / 2
    place(G.wall(m['pick-scars'], { width: 21, height: 9, seed: 4 }), 0, -1, -3.7)
    draw(new T.BoxGeometry(2.8, 3.5, 1.25), m.concrete, -1.5, 1.55, -2.88)
    place(G.serviceDoor(m.timber, m.rust, m['rail-paint']), -1.5, 0, -2.18)
    place(G.stairs(m['broom-finish'], m['rail-paint'], { steps: 9 }), -1.5, 1.44, 2.3)
    draw(new T.BoxGeometry(1.45, 1.44, 3), m.concrete, -1.5, 0.72, 3.8)
    place(G.organ(organ, { width: 4, height: 3.65, count: 13 }), 2.8, -0.15, -1.3)
    place(G.fence(m.galvanized, { width: 4.5 }), 2.55, 0, 0.2)
    lamp([0.25, 0.25, -0.4], [2.8, 1.4, -2.4], 0xffb563, 72, 1.1)
    place(
      G.conduit(
        m.galvanized,
        [
          [-0.34, 2.95, -2.28],
          [-0.34, 2.95, -1.3],
        ],
        0.038,
      ),
    )
    lamp([-0.34, 2.95, -1.3], [-1.5, 1, -2.16], 0xffd392, 28, 0.79)
    place(
      G.conduit(
        m.galvanized,
        [
          [2, 4, 3],
          [2, 7, 3],
        ],
        0.028,
      ),
    )
    lamp([2, 4, 3], [-1, 1, 1], 0x8bbfff, 150, 0.95)
  } else {
    view = [
      [0, 0.1, 4.6],
      [0, 0, 0],
    ]
    const s = m[id]
    s.userData.cave.tileM.value = 2.3
    draw(new T.SphereGeometry(1.44, 100, 80), s, -1.66, 0, 0)
    draw(new T.BoxGeometry(2.9, 2.9, 0.14), s, 1.66, 0, 0)
    const light = new T.DirectionalLight(0xffedd8, 2.7)
    light.position.set(-3, 4, 2)
    scene.add(light)
    const rim = new T.DirectionalLight(0xa2dbff, 2.2)
    rim.position.set(3, 1, -2)
    scene.add(rim)
  }
  $('name').textContent = sample ? id.replaceAll('-', ' ') : rooms[id][0]
  $('desc').textContent = sample
    ? sample.use + ' · ' + sample.tileMeters + ' m per tile · ' + sample.reliefMM + ' mm relief hint'
    : rooms[id][1]
  $('kicker').textContent = sample ? 'Material study / ' + sample.category : 'Grotto   /   ' + id
  for (const b of $('rooms').children) b.classList.toggle('on', b.textContent === id)
  lighting()
  reset()
  renderer.render(scene, camera)
  document.body.dataset.ready = id
}
for (const key of ['light', 'wet', 'ripples']) $(key).oninput = lighting
$('reset').onclick = reset
for (const k of new Set(lib.catalog.map((c) => c.category))) $('group').add(new Option(k, k))
function grid() {
  $('grid').replaceChildren()
  for (const c of lib.catalog) {
    if ($('group').value && $('group').value !== c.category) continue
    const b = document.createElement('button'),
      file = $('channel').value
    b.className = 'tile'
    b.innerHTML =
      '<img loading="lazy" alt="' +
      c.id +
      '" src="./maps/' +
      (file === 'height.png' ? 1024 : 256) +
      '/' +
      c.id +
      '/' +
      file +
      '"><div>' +
      c.id +
      '<br><small>' +
      c.category +
      ' / ' +
      c.tileMeters +
      ' m</small></div>'
    b.onclick = () => {
      window.scrollTo(0, 0)
      show(c.id)
    }
    $('grid').append(b)
  }
}
$('channel').onchange = $('group').onchange = grid
grid()
await show('Organ room')
let dirty = false,
  last = 0
controls.addEventListener('change', () => {
  dirty = true
})
window.addEventListener('resize', () => {
  dirty = true
})
document.addEventListener('input', () => {
  dirty = true
})
renderer.setAnimationLoop((t) => {
  if (
    !dirty &&
    (location.search.includes('still') ||
      !pool ||
      !$('ripples').checked ||
      t - last < 40 ||
      canvas.getBoundingClientRect().bottom < 0)
  )
    return
  dirty = false
  last = t
  pool?.tick(t * 0.001)
  renderer.render(scene, camera)
})
