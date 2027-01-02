# Grotto • Three.js cave kit 0.1

A local material browser, 34 PBR sets, procedural meshes, visitor props and GLSL effects for a cave generator. Units are meters, Y points up. See [AGENT-GUIDE.md](AGENT-GUIDE.md) for placement recipes and [catalog.json](catalog.json) for machine-readable choices.

## Try the three scenes

From this directory run `python3 -m http.server 8080` and open [the gallery](http://localhost:8080/). No install or CDN needed. A web server is needed for module imports and fetch. Use a current WebGL2 browser. On slow GPUs open [still mode](http://localhost:8080/?still) to refresh only on interaction. Orbit the scene, switch lights, change wetness, toggle ripples, then select any swatch. The sample display remaps each tile to 2.3 m to compare detail, while the scenes use catalog scale. The presentation scenes are cutaways designed for their starting views. Reset after orbiting outside.

## Add it to a generator

Use Three.js 0.180.x with WebGLRenderer. The included demo uses r180 and the matching Reflector and OrbitControls. For a bundled app, install three@0.180.0, copy src into your module tree and serve maps plus catalog.json from the same public directory. Pass a URL with a trailing slash. The default resolves relative to src/materials.js in an unbundled layout.

~~~js
import * as THREE from 'three'
import { openLibrary, passage, clearance, dripPair, caveEnvironment } from './grotto/src/index.js'

const kit = await openLibrary({ root: '/grotto/', size: 256 })
const [bedrock, calcite] = await Promise.all([
  kit.material('limestone', { tier: 1024, wet: 0.23 }),
  kit.material('fluted-calcite', { wet: 0.41 })
])
const shell = passage(bedrock, { width: 7, height: 5, length: 18, seed: 42 })
scene.add(shell)
const gap = clearance(shell, new THREE.Vector3(1.65, 1.5, -4))
if (gap) scene.add(dripPair(calcite, gap, { seed: 22 }))
scene.environment = caveEnvironment()
scene.environmentIntensity = 0.3
// Place your camera inside, looking along -Z. Add the project's lights.
~~~

For an existing cave shell, assign bedrock directly to its material. Normals should face into the void. The shader uses world positions, so UVs are optional on static geometry. To keep texture attached to a moving prop with authored UVs use `kit.material('brass', {projection:'uv',repeat:[1,1]})`. For a uniform wetness change on world projection use `bedrock.userData.cave.wetness.value = 0.6`. Use values between 0 and 1. A localized green growth patch is set with `lightPatch:[worldX,worldY,worldZ,radius]` in the material options. Its position is independent of the light switch.

## Texture contract

| Path within maps/{tier}/{id}/ | Interpretation |
| --- | --- |
| base.jpg | RGB sRGB albedo approximation |
| normal.jpg | Linear tangent normal, OpenGL +Y. Invert green for DirectX consumers. |
| orm.jpg | Linear red occlusion, green roughness, blue metalness. Assign the same texture to all three slots. Set metalness and roughness multipliers to 1. |
| height.png | 1024 tier only. Linear 16-bit grayscale. White rises. Optional offline displacement or tessellated UV mesh. |

Each set has 1024 and 256 tiers. The default loader downloads only three JPEGs per selected material. Height is for separate processing. Browser image decoding can reduce it to 8 bits. For 16-bit displacement use a precision-preserving decoder. Start with displacementScale = reliefMM / 1000 and bias at minus half that value. Check thin walls and reduce normal strength if height is also applied. Projection shaders do not displace geometry.

The maps are synthetic. A generated four-panel stone reference in tools/stone.png supplies color and detail to several sets. Periodic procedural fields, masks and derived height provide the other channels. Some lighting remains in reference-based colors. Values are art-directed estimates, not measured scans. The JPEGs trade minor normal and mask compression error for smaller transfers. The 256 tier downsamples the full maps. For precision work adapt tools/build.mjs to write lossless PNG and change the loader paths. A tile is periodic, though distinctive large motifs can repeat.

## Runtime notes

- World projection adds three lookups per map, blends slopes across axes and uses Three's standard direct and indirect lighting. It targets smooth vertex normals. Use separate materials for UVs and world mapping. Do not clone a patched material with Material.clone, which omits onBeforeCompile. Call kit.material again to reuse textures.
- The WebGL shader integrations patch r180 chunks. Check their replacement strings on upgrade. They are not WebGPU node materials. Use projection 'uv' to bypass the triplanar patch.
- The reflective surface renders the scene from a second camera. Budget one visible reflector per room. Move it down into a recessed pool bed. For a still pool set ripples to 0. Call pool.tick(elapsedSeconds) for motion. It approximates reflection and transparent tint without physical refraction or caustics.
- A 1024 RGB trio can occupy about 16 MiB as RGBA8 with mipmaps. A 256 trio costs about 1 MiB. Load by room. The gallery caches visited materials until refresh. Dispose unloaded zone libraries after loading completes via kit.dispose(). Dispose generated geometries, instanced meshes, auxiliary lens materials, lights and environment maps separately. Call pool.dispose() and pool.geometry.dispose().
- Geometry is procedural concept art. Some pieces deliberately have open bases so they can penetrate the parent rock. Mesh collisions, route navigation, electrical simulation and real-world construction design are outside this kit.

## Rebuild and test

Use Node 20+ and ImageMagick with convert and identify. Run `node tools/build.mjs`, or `ONLY=timber node tools/build.mjs` for one set. Keep the order of tools/recipes.txt since the generator uses stable row indices. Run `node tools/check.mjs` for sizes, channel depths and statistical JPEG seam checks. After installing the matching three package, `node tools/test.mjs` checks generated geometry, deterministic output and ray hits. The demo vendor directory includes the Three.js MIT license.
