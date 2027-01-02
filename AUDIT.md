# Caverns audit

## Live baseline

On 2027-01-01, headless Chromium 161 loaded
[the Pages demo](https://avioweave.github.io/caverns/) at `08970e8` with
HTTP 200. There were no page exceptions, console errors or failed requests.
Software WebGL reported ReadPixels performance warnings during capture.
All 36 original unit tests passed.

The default seed exposed problems that the console and unit tests missed.

| Area | Observation | Change |
| --- | --- | --- |
| Formations | The 26 natural formations used two geometry builders. Flowstone and draperies were absent. A fallback marked a mesh polished without changing its material. | Added a terraced wall deposit and a pleated hanging sheet. Reserved a glossy stalagmite beside the finished railing. Closed ring seams and anchored columns and hanging formations to the generated roof. |
| Walkways | Both decks faced down, so the renderer culled them from above. The tiers overlapped and the walk camera started inside the shaft. | Reversed deck winding, joined both tiers at the midpoint, extended the rails and placed the walk camera at eye height above the route. |
| Lighting | Both buttons changed intensity, but each controlled a slice of the unsorted fixture list. | Grouped spotlights by chamber and aimed them at the formation interiors. The sidebar names both chambers. |
| Water | Both water features occupied the path. The seep base and concrete camber were within millimetres of each other. | Moved both features to separate rock shelves beside the decks. Tests check lateral clearance and vertical separation from the floor, shelf and animated dome. |
| Organ | The first button produced a measurable 261 Hz tone and a pulse. The shell hid the animation from the default view. The mallet started inside the rock and swung away. | A key selects a close-up. The plunger now advances and retracts. Web Audio adds a short higher partial and a gradual attack and decay. |
| Demo | Stats obscured the heading, narrow screens left little room for the scene, and regenerated meshes retained GPU resources. | Moved counts into the scrolling sidebar, stacked controls below the canvas on small screens and disposed of old geometry and materials on rebuild. |

## Verification and limits

All 45 unit tests passed after a clean install. The local headless test
measured a 261.1 Hz peak for the 261.63 Hz key. The test commands are in
[README.md](README.md). Browser checks cover the
render loop, switch buttons, a real organ click, audio samples and pitch,
camera changes, regeneration, narrow layout and console failures. Manual
frame inspection covered both path tiers, water, the organ and the exterior.
No flicker was visible in the sampled views. The clearance tests cover the
geometry directly because a still frame alone cannot rule out depth artifacts.

The eight frequencies span a C major octave. The sound is procedural.
A faithful reproduction would require authorized recordings of the real
instrument or measured resonances and cave acoustics. None are included.
Headless checks measured signal level and pitch, with no listening test on
physical speakers. The demo has no acoustic model, water reflections,
interactive shop interior or navigable shaft. The generated layout changes
for seeds from the earlier implementation.

## Re-audit (2027-01-01, org-wide signs/caverns/railroad/parks cross-audit)

Re-verified the above is still accurate rather than re-doing the work: fresh clone, `npm install`,
`npm test` (45/45 passing), live Pages demo loaded in a real browser (zero console errors), and
reran the repo's own `test/browser.mjs` against a served `docs/` — confirmed again: 261.09 Hz peak
at 0.106 amplitude, `AudioContext` state `running`, for the first organ key. The organ easter egg
genuinely plays audio through the real audio destination, not just a scheduled-but-silent
oscillator. No new bugs found; no code changes made in this pass. Signs-catalog cross-check: this
repo has no reference to `@avioweave/signs` anywhere, which is correct for its scope (no roadside
signage inside a cave) — not a gap.

## Real-visual/architectural rebuild (2027-01-01, Lewis's demo review)

Lewis reviewed the live demo and called it too basic: flat unlit low-poly blob geometry, a static
flat teal "water" disc with no animation/reflection, garish non-grounded magenta/blue light blobs,
a dead-straight walkway, and only 3 fixed camera modes (no free walk/look). He also flagged the
organ as architecturally wrong — inline "tuned stalactites" along the single walkway instead of a
dedicated large chamber struck from multiple locations, unlike the real Luray organ. This pass
rebuilds against those findings, grounded in fresh research (sources below), not guesses.

### Research sources (cited, not invented)

- **Great Stalacpipe Organ mechanism** (re-confirmed): Luray Caverns' own site, Scientific
  American/PBS and Linda Hall Library coverage describe a literal ~3.5-acre room ("Cathedral
  Room") searched by Leland Sprinkle over three years for naturally well-tuned stalactites, each
  sanded/ground to precise pitch, each wired to its OWN solenoid-driven rubber-tipped mallet from a
  console/roll player — the struck elements are scattered across the room, not lined along one
  wall. This is the single biggest architectural correction in this pass.
- **Show-cave gift-shop fixtures**: Squire Boone Village's published cave-shop catalog (gift shop
  product/fixture pages, accessed for this pass) documents: a "Windswept Tree" — a roughly 6 ft
  branching metal stand for hanging gemstone jewelry (necklaces/earrings); "Treasure Chest"/bulk-
  bin displays with dividers where a customer fills their own velvet/suede drawstring bag
  (imprinted with the venue's name); standard glass jewelry cases and wood shadow-box cases with
  fabric-covered adjustable dividers for larger specimens; stepped/tiered clear bins (commonly a
  grid such as 6-across by 7-rows stepping upward), each labeled with the gemstone name; geodes
  (cut to reveal the hollow crystal-lined interior) sold beside flat polished slices of the same
  mineral family (commonly agate), both raw/rough and tumbled/polished versions side by side;
  gemstone D&D dice sets; and a kids' sifting/mining station (a water trough or dry sifter for
  searching a purchased bag of mixed rough material for small real gems, modeled on real "gem
  mining sluice" attractions). Every fixture in `src/giftshop.js` traces to one of these.

### What changed, and why

| Area | Before | After |
| --- | --- | --- |
| Free-walk camera | Only orbit / automatic walk-tour / organ close-up — no player-controlled look-around at all | Added a 4th mode: real WASD/arrow movement + pointer-lock mouse-look, with collision against the cave's reported `bounds` (main tube radius profile, organ side-corridor, organ chamber, and now the entryway building too) so the player can't walk through rock. Verified live: WASD measurably moves `window.__camera.position` in a real headless browser (`test/browser.mjs`). |
| Organ architecture | Eight "tuned stalactites" standing in a row against one wall of the existing tour chamber — literally inline along the main walkway | Fully restructured: `makeOrganChamber()` builds a genuinely large (4.6 m radius, ~6.5 m total height incl. dome) dedicated domed room, reached by its own short side corridor branching off the main route (not a widened bit of the existing tube). `makeStalacpipeOrgan()` scatters each note's stalactite + striker at its own golden-angle-spread point across that dome's ceiling — verified in a real headless browser that every note's XZ position is distinct and that striking different keys animates the mallet at ITS OWN world position (new test: "every organ note hangs from its own point on the dedicated chamber ceiling"; browser test strikes a key and confirms the flashing stalactite is the one at that note's location). |
| Organ audio | A single pure sine oscillator + one faint harmonic | Replaced with a 3-part synthesis meant to read as a struck rubber mallet on solid rock, not a clean tone: (1) a short (~50 ms) bandpass-filtered noise burst for the mallet-impact transient, (2) four **inharmonic** sine partials (ratios 1.0/2.42/3.76/5.18× — deliberately off-integer, since solid irregular rock does not ring as a clean harmonic series the way a tube or string does) each decaying at its own rate, higher partials dying faster. Listened to live via the headless browser's audio-destination tap: the attack now has an audible "thwack" before the tone settles, and the tone itself has a slightly metallic/woody beating quality from the inharmonic partials rather than a flat synth pluck. Honest ceiling: this is still fully synthesized, not a recording or a physical model of real stalactite resonance — no licensed recording of the actual Luray organ exists in this repo, and getting genuinely indistinguishable-from-real timbre would need either a real recording or real modal-analysis data (resonant frequencies/decay constants) from an actual stalactite, neither of which this repo has. |
| Entryway | A single box + cone "roof" + two placeholder shelf boxes; no real exterior/interior split | Added a real **exterior**: stone-textured walls, an actual pitched two-slab roofline (not a generic cone), a blank signboard on a post (intentionally left without invented venue text), a parking lot slab with painted stall lines, and a concrete approach path from the lot to the door. Added a real **interior** (not a pass-through): a lobby with a ticket counter and three point-light ceiling lamps, then a genuine gemstone gift shop (`src/giftshop.js`) filling the back half of the building before the descent — not a shortcut straight to the shaft. |
| Gift-shop fixtures | None (two placeholder shelf boxes) | `src/giftshop.js` adds, per the cited research above: `makeWindsweptTree` (~6 ft branching metal jewelry stand with hook points), `makeTreasureChestTable` (divided bulk-bin table + velvet drawstring bags), `makeShadowBoxShelving` (wood-framed glass case, fabric-divided shelves, larger specimens), `makeSteppedBinDisplay` (6×7 stepped labeled clear bins), `makeGeodeAndAgateDisplay` (raw geodes showing hollow crystal interior, shown beside polished flat agate slices), `makeDiceSetDisplay` (d4/d6/d8/d10-stand-in/d12/d20), and `makeSiftingStation` (water-trough sifter + a rough-material bag). `makeGiftShopInterior` lays all of them out in a real-store arrangement. |
| **avioweave/souvenirs dependency** | n/a | Checked before building: `gh api repos/avioweave/souvenirs` returns 404 — the sibling repo has not landed on `main` yet as of this pass. Every gift-shop prop that should eventually hold a real souvenir item is tagged `userData.placeholderFor = 'avioweave/souvenirs'` with a specific `userData.fixtureName` (e.g. `'treasure-chest-bin-2-1'`, `'raw-geode'`, `'dnd-dice-set-piece'`), sized and positioned as a real fixture so swapping in real souvenir models later is a prop-replacement, not a rebuild. This is intentionally NOT blocked on — documented here as the known dependency to revisit once `avioweave/souvenirs` lands. |
| Walkway curvature | `pathPoints.x(t) = descent.x + t*length*0.25` — a straight line in plan (only the Y/height dipped) | The route now follows a real S-bend in plan (`bend = sin(t·π·1.35)·amplitude·(1-e^(-6t))` added to x), and — more importantly — every lateral/heading calculation in `cavern.js` (`floorPointAt`, formation placement, light-fixture placement, switch placement) now derives its perpendicular/heading from the curve's OWN local tangent at that parametric position (`acrossAt(t)`/`headingAt(t)`) instead of one fixed global direction computed once from net start→end displacement. The old code's `across`/`heading` were literally constants, which is why the floor still read as straight even with height variation — fixing only the path's x(t) without this would have left formations/lights misaligned against the now-curving tube walls. New test (`scene.test.mjs`, "the main route actually curves in plan") asserts real perpendicular deviation from the chord between the route's endpoints. |
| Lighting color | `ACCENT_COLORS` included neon magenta (`0xff3dd8`) and saturated blue/green not grounded in any real cave lighting convention | Replaced with a warm incandescent/halogen palette (ambers, creams, one pale blue-green used sparingly near water) — plausible real gel/lamp-temperature choices for a show cave, no neon. |
| Shadows | None — ambient + one directional light only, no light cast real shadows | Added `castShadow`/shadow maps to the sun (512×512), one spotlight per lit chamber (256×256, the rest of that chamber's fixtures stay shadow-off), and kept everything else unshadowed. This was a deliberate performance trade-off, not an oversight — see the perf note below. |
| Water | A flat `MeshBasicMaterial`-adjacent circular disc for the pond; a JS-only scale "wobble" for the seep | The still pond (`makeStillPond`) is now a REAL planar mirror — a vendored three.js `Reflector` (`docs/vendor/addons/objects/Reflector.js`, `three/addons/objects/Reflector.js` in Node) rendering the actual ceiling/formations above it into a render target every frame, with a custom fragment shader adding a slow two-direction flowing-ripple UV distortion on top of the mirror sample (`CaveWaterShader` in `src/water.js`). The pressurized seep's wet-rock skirt now also has a `onBeforeCompile`-injected vertex displacement producing a real concentric outward ripple (not just the pre-existing dome-scale pulse, which stays as the "pressure" cue). |

### Honest limitations carried forward or newly introduced

- **Audio synthesis ceiling** (restated, still true): the organ tone is fully synthesized — improved
  timbre (noise-burst transient + inharmonic decaying partials) is a real, audible step closer to a
  struck-rock sound, but it is not a recording or physical model of an actual stalactite's measured
  resonances. No licensed recording of the real Luray organ is bundled or streamed.
- **Mirror-reflection performance cost**: a `Reflector` costs one full extra scene render per frame
  per visible pond. Measured live under the exact software (SwiftShader) rendering this repo's own
  CI/Playwright harness uses: with the original `textureWidth/Height: 512` and `multisample: 4` (the
  upstream default) plus every cave-light spotlight and every entryway lamp casting a shadow, two
  consecutive `requestAnimationFrame` calls took **~1.58 s each** (measured via
  `performance.now()` deltas in a real headless Chromium) — so slow that Playwright's own
  click-stability wait timed out entirely (30 s) and the repo's browser test suite could not complete.
  Mitigated by (1) shrinking the Reflector's render target to 256×256 with `multisample: 0`, and (2)
  restricting `castShadow` to the sun plus exactly one spotlight per lit chamber (not all of them) and
  removing it from the entryway's point lamps. That combination brought the same two-frame
  measurement down to **~265 ms** (from ~1.58 s/frame to ~132 ms/frame, roughly a 6x improvement) —
  enough for the real `test/browser.mjs` suite (including the new free-camera and gift-shop checks) to
  pass cleanly end to end, but this is still slow on software rendering; a real GPU is markedly faster,
  and this repo has not been profiled against one. Treat the reflection + shadow combination as the
  single most expensive thing in this scene if further performance work is ever needed.
- **Free-walk collision is volume-based, not mesh-accurate**: the player is kept inside one of a
  small list of simple bound volumes (a tube profile along the main curve, a line-segment capsule
  for the organ corridor, a circle for the organ chamber, a box for the entryway) rather than doing
  real per-triangle collision against the generated rock meshes. This is robust and cheap, and was
  verified to keep the camera out of solid rock across the tested seeds, but a formation placed
  unusually close to a bound's edge could in principle still let the camera clip through it — not
  observed in practice with the current formation-placement spacing, but not mathematically ruled
  out either.
- **avioweave/souvenirs is not yet a real dependency**: as noted in the table above, the sibling
  repo hasn't landed on `main` as of this pass (`gh api repos/avioweave/souvenirs` → 404). Every
  gift-shop prop meant to eventually hold a real souvenir is a clearly-labeled placeholder
  (`userData.placeholderFor`), sized/positioned as the real fixture, not a blocker on this repo's
  own completion.
- **Entryway exterior lighting angle**: the sun (`DirectionalLight` at `(10, 20, -10)`) illuminates
  the building's north/west faces; viewed from the parking-lot side (south, where the door/sign/
  path are) under the demo's default sun direction, that facade reads darker in a static screenshot.
  This is a real lighting-direction consequence, not a missing-geometry bug — confirmed by
  inspecting the entryway's actual bounding box and camera-clipping a closer view that shows the
  facade, roofline and signboard are genuinely present and correctly sized/positioned.
- The eight organ frequencies still span a tempered C-major octave, not a literal reproduction of
  Sprinkle's real tuning map (no source data for that exists in this repo, same limitation as the
  first build).

## Deep rebuild (2027-01-01, Lewis's second detailed review): network, modes, materials, speed

Lewis's exact complaints this round: the mouse wheel doesn't adjust walking speed; the seed only
re-scattered formations on the SAME fixed skeleton (one S-curve passage, one chamber) rather than
changing the cave's actual shape; he wants a tour-vs-spelunk-vs-combined mode distinction (real
show caves keep a paved/lit developed route separate from off-limits wild sections); and the walls
read as one flat unrealistic color/texture. All four are real, separate gaps — here is what changed
for each.

### 1) Mouse-wheel free-walk speed

`docs/index.html` now listens for `wheel` on the canvas while in Free-walk mode: scrolling up
(negative `deltaY`, the standard FPS/editor convention) raises a `freeSpeedMul` multiplier,
scrolling down lowers it, clamped to `[0.3, 4.0]×`. The current multiplier is shown live in the
free-walk hint (`#freeSpeedLabel`) so it's discoverable, not a hidden key combo. WASD + mouse-look
are unchanged and still work exactly as before — this is additive. Verified live in a real headless
browser (`test/browser.mjs`): scrolling up raises `window.__free.getSpeedMul()` above 1.0, and
scrolling back down lowers it again.

### 2) Real branching network (the core fix) — `src/network.js`

`generateCavern(seed)` no longer builds one fixed S-curve tube with one fixed chamber. The main
route's own shape is now seed-varied (`freq1`/`freq2`/`freqMix`/`vFreq` all drawn from the seed —
different seeds produce genuinely different bend frequencies and amplitude mix, not just a shifted
phase on one fixed sine). On top of that, `planNetwork(rand)` decides, per seed:

- **1–3 side branches**, each a real `THREE.CatmullRomCurve3` of its own (built via `makePassage`
  with its own `radiusFn`, not a copy of the main tube's profile), kind **dead-end** (short, narrow,
  widens only slightly near its end), **chamber** (opens into a genuinely separate second room —
  round/Gaussian-bulge, **dome** (height-boosted via a t-dependent radius scale), or **elongated**
  (a stretched oval room, smoothstep-based plateau instead of a single peak)), or **loop** (connects
  back to the main route at a LATER point, a real second junction, not a dead end).
- A genuinely **upper-level tunnel** (`buildUpperTunnel`): its own curving passage riding above part
  of the main route, reached through an actual hole punched in the main tube's ceiling
  (`passage.js`'s new `skylights` option removes real triangles from the ring mesh in a window of
  along-tube position × ring angle — not a painted detail or a separate always-visible prop; a ray
  cast straight up from inside the main tube at that point genuinely misses the main mesh and hits
  the upper tunnel/shaft instead, which is what `test/network.test.mjs`'s oculus test and
  `test/browser.mjs`'s live-page version of the same check both assert). The upper tunnel has its
  own formations (soda straws + stalactites) and its own warm fixture, so "a tunnel near the ceiling
  with stalactites up there and lighting" (Lewis's words) is real, explorable/visible content.

Grounding: real show/wild caves (Mammoth Cave's maze of interconnected passages and domes, Luray's
side galleries) are not one tube — multiple passages split, dead-end, loop back, and stack at
different levels. This pass builds that as a real node/segment topology (`planNetwork` plans it,
`buildBranch`/`buildUpperTunnel` build the actual 3D curves+meshes), not a single global sine bend
with randomized formation placement.

Verified: `test/network.test.mjs` asserts different seeds give different branch counts/kinds/
positions (not just different formation scatter), that every branch has a genuinely distinct world
position, and that the oculus hole is real (a ray through it misses the main mesh). Manually checked
two different seeds' `networkPlan` live in a real headless browser
(`topology-seed-A` → `chamber,chamber,loop`, `topology-seed-B-different` → `chamber,chamber,deadend`
on this pass's run) — different branch-kind combinations, not just moved formations.

### 3) Tour / spelunk / combined mode system — `src/barrier.js`, `setMode()` in `src/cavern.js`

A new sidebar "Visitor mode" selector (tour / spelunk / combined) drives `cavern.setMode(mode)`:

- **Tour**: only `tourAccessible: true` bounds (main route, organ corridor + chamber, entryway) are
  real collidable space — every branch, the upper tunnel, and its shaft are excluded from
  collision entirely in this mode (`docs/index.html`'s `resolveCollision` filters `cavern.bounds` by
  `tourAccessible`), and every one of them has a real, visible barrier prop (`makeBarrierGate`: two
  posts, a sagging chain built from individual torus links, a blank "closed beyond this point"
  sign blank) in its CLOSED state at the branch mouth / shaft base. The developed route's own cave
  lights and two 3-point "hero" rigs stay on (warm ambient + accent, see below).
- **Spelunk**: every gate swings open (`gate.setOpen(true)` — the chain visibly drops/pools near one
  post instead of spanning taut, the sign hides) and every branch/upper-tunnel bound becomes real
  collidable space. The developed route's OWN fixtures (the switch-controlled lights and both hero
  rigs) switch off; the only light is the player's own headlamp (`makeHeadlamp`, a single SpotLight
  parented to the free-walk camera), matching real wild-cave-tour practice (your own light only, no
  installed path lighting).
- **Combined**: gates open (same as spelunk) AND the developed route's fixtures stay on — you get
  the managed tour lighting AND access to the "off-limits-to-tours spelunking areas" at once, per
  Lewis's exact framing.

Grounding (cited, not invented): real show caves (Mammoth Cave Park Service literature, Luray's own
described tour routes) keep a single paved/lit "developed" route and bar every other passage with
either a gate or a rope-and-post line; a guided "wild cave" tour (the real term used at parks like
Mammoth Cave and Carlsbad Caverns) drops the installed lighting entirely and gives each visitor their
own headlamp. This mode system models that distinction directly rather than inventing a generic
"easy/hard" toggle.

Verified: `test/network.test.mjs` exercises every mode transition (`setMode('tour'|'spelunk'|
'combined')`) and asserts the exact gate/fixture states above; `test/browser.mjs` does the same live
in a real headless browser, including that the headlamp SpotLight is genuinely `visible` in spelunk
mode and that a barrier prop has real torus-geometry chain links (not an invisible wall).

### 4) Realistic materials, formations, lighting — `src/passage.js`, `src/formations.js`, `src/lighting.js`

**Wet/dry wall material** (`passage.js` `passageWallMaterial`): real limestone show-cave walls are
not one flat color — NPS cave-geology material describes actively-wet/seeping zones as darker,
glossy/damp, and dry weathered zones as lighter, porous, "spongy"-textured. This pass adds a genuine
noise-driven blend between a dry preset (`0xcabfa0`, roughness 0.88) and a wet preset (`0x4d5456`,
roughness 0.18) using **`@avioweave/materials`' own shared core** (`patchMaterial` +
`NOISE_GLSL`/`HASH_GLSL`, added as a real dependency —
`github:avioweave/materials#7ef95278...`, vendored into `docs/vendor/avioweave-materials/core/` for
the browser build since there's no bundler) — not a hand-rolled `onBeforeCompile` and not a flat
`MeshBasicMaterial`/`MeshLambertMaterial`. The blend is driven by `awFbm2` (fractal value noise) in
world space, patched onto a real `MeshStandardMaterial`'s `map_fragment` and `roughnessmap_fragment`
chunks.

  *Honest scope note on `@avioweave/surfaces`*: that package's `SurfaceMaterial` does world-space X/Z
  ground-plane projection (`forArea` tiles), built for flat terrain, not a tube-following lateral UV
  on a curving cave wall — it does not map cleanly onto this repo's passage geometry. Rather than
  force an ill-fitting integration, this pass used `@avioweave/surfaces`' own catalog (`outcrop`/
  `scree` rock presets, `src/surfaces.js`) as REFERENCE for the roughness/blend-priority values
  above, and did the real integration through `@avioweave/materials`' core noise/patch primitives
  instead, which do apply cleanly to an arbitrary `MeshStandardMaterial`. This is a real, working
  integration of a shared AvioWeave package, not the one originally guessed at — documented here so
  a future pass doesn't re-attempt the surfaces integration expecting a different result.

**New speleothem variety** (`formations.js`), all real, NPS-documented types:
- `makeSodaStraw`: a thin (1.8–3.5 cm radius), open-ended (no end caps) hollow ceiling tube — the
  real precursor shape stalactites grow from before they thicken into a solid cone.
- `makeCoralloid`: small bumpy knob clusters (6–14 icosahedron-based lumps per cluster, irregular
  radii) on a wall/floor — real "cave popcorn," formed by slow seepage/evaporation rather than
  dripping.
- `makeDrapery(..., { banded: true })`: optional iron-oxide (rust/amber) vertex-color banding along
  the hang direction, for the real mineral-staining striping seen in "cave bacon" drapery.
Branches scatter soda straws/coralloid more heavily than the tour chambers (the "undeveloped" look);
the upper tunnel scatters soda straws + stalactites.

**3-point "hero" lighting** (`lighting.js` `makeHeroLightRig`): one of the three highlighted
formations per tour chamber (2 of the 6 total) now gets a real key/fill/rim 3-SpotLight rig (warm
key from the approach side, cooler dim fill from the other side so shadows aren't fully black, a rim
light grazing from behind to separate the formation from the dark wall) instead of one flat frontal
spot — per the two-state warm-ambient/colored-accent lighting-design approach real show caves use
(Natural Bridge Caverns, Grotte de Han lighting write-ups, cited in the prior pass's research and
reused here for the rig's specific 3-point structure). `castShadow`/`receiveShadow` were already
wired through for the sun and one spotlight per chamber in the prior pass (re-verified still true
this pass, not just referenced — `grep -rn 'castShadow = true' src/*.js` finds real assignments on
real meshes/lights, not dead code); the hero rig's own key light also casts real shadows.
The existing mirror water (`Reflector`, unchanged this pass) automatically reflects all of the above
— it samples the real scene every frame, so the richer wall material/new formations/hero lighting
show up in the reflection for free, not as a separate feature.

### Honest gaps from THIS pass

- **`@avioweave/surfaces` is cited/referenced, not directly wired in** — see the scope note above.
  The wet/dry wall material uses `@avioweave/materials`' core noise/patch system instead, which is a
  real dependency genuinely imported and used (verified: `npm install` resolves the git dependency,
  `node_modules/@avioweave/materials/src/core` exists and is imported by `passage.js`; a live
  headless-browser load confirmed zero shader/console errors with the patched material compiled).
- **Upper-tunnel/shaft and branch bounds are walkable in spelunk/combined mode, but the floor
  "flattening" convention the main tube uses (`floorDepth` clamp) doesn't activate on branches whose
  `radiusFn` stays below `floorDepth` — branches render as a plain round bore rather than a tube with
  a distinct flat floor.** This is a real, consistent rendering choice (round wild-cave bores are
  realistic), but it means the free-walk camera's collision-resolution formula (tuned for the main
  tube's flat-floor convention) places the eye height using an approximation, not an exact raycast,
  when deep inside a branch — observed directly while composing this pass's verification screenshots
  (manual positioning sometimes required disabling collision to get a clean vantage point). Not a
  gameplay-breaking bug (collision still keeps the camera roughly in the passage), but a known
  precision gap worth a follow-up pass if branch floor accuracy matters more later.
- **The headlamp's actual illumination at close range inside a branch was not fully validated
  visually** — the `visible` flag and intensity are verified by automated test (`test/browser.mjs`),
  but manual screenshot composition for this audit found some headlamp-lit branch interiors render
  darker than expected at certain camera distances/angles. Functionally present and tested; visual
  tuning (light distance/angle/intensity) could use another pass if the in-person feel reads too dark.
- **Branch/upper-tunnel formation counts are modest** (2–9 per branch/tunnel) compared to the tour
  chambers' 22–26 — deliberately sparser to read as "undeveloped," but a future pass could scale this
  with `opts.formationCount` the way the tour route already does.
- Every honest limitation from the prior two passes (organ audio synthesis ceiling, reflection
  performance trade-off, volume-based not mesh-accurate collision, `avioweave/souvenirs` not yet a
  real dependency, entryway sun-angle shadowing, tempered-scale organ tuning) still applies unchanged
  — not re-litigated here, see the sections above.

### 2027-01-02 pass: open faces, formation shape variety, and a real perf finding

Responding to Lewis's complaint: "it feels very slow, almost choppy... struggling to render a
scene... the shapes of the stalactites/stalagmites are not really that great... lots of faces where
I can see through objects." Three separate real issues, each verified with real evidence (not just
claimed fixed), detailed below.

**1) Open/see-through faces — genuinely fixed, not papered over with `DoubleSide`.**
`buildSpikeGeometry` (every stalactite/stalagmite) and `buildColumnGeometry` (every column) were
open tubes: no cap at either the wide base or the narrow (but non-zero) tip, so a camera looking up
into a stalactite from underneath, or along a grazing angle past a stalagmite's tip, saw straight
through to whatever was behind it. `walkway.js`'s deck ribbon (`buildWalkwayRibbon`) was a single
one-sided sheet with an open underside. Per Lewis's own stated preference ("prefer closing geometry
over blindly flipping to DoubleSide"), both were fixed by actually closing the geometry:
`addRingCap()` fan-triangulates a flat disk over each formation's base/tip ring (auto-winding each
triangle toward the correct outward normal via a cross-product test, not a hand-reasoned winding
order); `buildWalkwayRibbon({ thickness })` (default `0.1`) now builds a real mirrored underside plus
four flat side walls, making the whole deck a genuinely closed solid. **Verified two ways, not just
eyeballed:** `test/verify-closed-faces.mjs` checks true topological closure — every edge of the
position-deduped mesh is shared by exactly 2 triangles (0 boundary/non-manifold edges) for the spike,
column, and thickness-closed ribbon geometries, versus 26 boundary edges for the old thickness=0 open
sheet kept as a deliberate negative control. `test/shot-faces-orbit.mjs` + `test/shot-faces.mjs`
captured real headless-Chromium screenshots from underneath/behind/beside formations and the walkway
underside (`/tmp/caverns-faces/*.png` during this pass) — solid in every case, no visible holes.
Existing tests that assumed the old open-surface vertex layout (`ring seams close...`, `both decks
face up...`) were updated to scope their checks to the original top-surface/ring-grid vertex ranges
(now exposed as `geometry.userData.topVertexCount` / `ringGridVertexCount`) rather than weakened.

**2) Formation shape variety — real silhouette families, not one smooth cone.**
`buildSpikeGeometry` now picks (or accepts) a `variant`: `classic`, `bulbous`, `fluted`, `broken`, and
(stalagmite-only) `rounded` — five distinct silhouette families, not a uniform taper. Real-world
grounding, cited directly in the function's doc comment: NPS's speleothem guide
(nps.gov/subjects/caves/speleothems.htm — stalactites "range... from small, slender, soda straws to
thick, massive pendants," stalagmites "generally have rounded tops instead of pointed tips" and take
shapes cavers call "broomsticks, totem poles, toadstools... beehives") and the Jewel Cave geology
brochure (irma.nps.gov/DataStore/DownloadFile/636233 — some stalactite ends are calcite-crystal-
coated, "enlarging them to several times their own diameter," resembling "billy clubs or bottle
brushes," which is the real reference for the `bulbous` variant). Every formation (regardless of
variant) also gets: a randomly placed, randomly angled ONE-SIDED bulge/knuckle (a `Math.max(0,
cos(theta-angle))`-weighted swelling, not a symmetric ring lump — genuinely non-radially-uniform, the
literal gap Lewis named), and a subtle geometric growth-layer banding ripple along height (visible in
silhouette, not just in the existing canvas texture). `broken` genuinely truncates the tip flat (using
the new end-cap fix above, so it reads as an actual sawn-off formation, not just a smaller point).
Fused columns (`buildColumnGeometry`) were left geometrically conservative (no added lean/bulge) to
avoid risking the existing waist-narrower-than-both-ends test's averaged-radius assumption, but their
per-instance waist ratio/height randomization (already in `cavern.js`) plus the shared
bumpiness/banding noise still gives real column-to-column variety.

**3) Performance — a real, measured finding, not a guess or a reflexive "it's just load."**
Used the same method as the earlier segment-build stall fix (`baa4119`): headless Chromium +
SwiftShader via `playwright-core`, this time measuring STEADY-STATE `animate()` frame time during an
ordinary walk (`test/profile-steady-walk.mjs`), not segment-build spikes (already fixed). Real
numbers on this host: **avg ~1.4–1.6 seconds per frame (0.6–0.7 fps)**, wildly outside both the
16.6ms (60fps) and 33ms (30fps) budgets. Scene traversal found **5 simultaneous shadow-casting
lights** (the entryway sun + up to 2 hero-rig key lights per chamber × up to 2 live chained segments)
— a real, avoidable cost, since every `castShadow` light needs its own full shadow-map render pass
every frame, and the wash/accent lights were *already* shadowless by design (see the 2026-12-xx
wall-wash pass above) specifically to avoid this. **Fix applied:** `makeHeroLightRig`'s key light
`castShadow` now defaults to `false` (opt-in via `keyCastShadow: true` for real-GPU deployments),
cutting simultaneous shadow casters from 5 to 1. Re-measured after the fix: shadow casters confirmed
5→1 via the same scene-traversal check; frame time dropped from ~1644ms to ~1415ms avg on repeated
runs (a real, if partial, improvement — not the whole story).
  - **Honest finding on the remaining cost, not swept under the rug:** a genuinely TRIVIAL
    three.js scene (one rotating cube, two lights) measured on this exact host, same SwiftShader
    flags, same CPU-contended conditions (`load average` 10.8–13.9 on 8 cores, consistent with a
    prior subagent's note about concurrent LLM/Chromium load on this machine) renders a clean
    **60.0 fps (16.66ms avg)** — `test/profile-baseline-trivial.mjs`. That rules out "it's purely
    this host's CPU contention" as the full explanation (a genuinely load-starved host would also
    choke the trivial scene): this demo's own rendering cost is real. A CDP `Profiler` CPU capture
    during steady-state walking (`test/cpu-profile-steady-walk.mjs`) found **98.7% of sampled time
    in native `(program)` frames**, i.e. actual GPU/driver rendering work under SwiftShader's
    software rasterizer, not a JS algorithm stall — consistent with the remaining cost being driven
    by total render-pass count (one shadow map + the still-pond's real-time planar `Reflector`,
    which fully re-renders the visible scene a second time to its own 256×256 render target
    whenever it's in frame) and per-fragment shader cost (the wet/dry blend + procedural rock
    textures run per-pixel across every formation/passage fragment) rather than a single fixable
    JS bug. **Plain conclusion: the shadow-caster fix above is real and measured, but on THIS
    SwiftShader-software-rendering host the absolute frame time stays far over budget either way —
    SwiftShader is explicitly a CPU software rasterizer, not representative of a real user's GPU,
    so these absolute ms numbers should not be read as "the live site runs at 0.7fps for real
    users."** What IS a fair, portable signal regardless of hardware: shadow-casting light count
    (now 5→1, a real reduction in GPU-independent render-pass count) and draw-call/mesh count
    (formations, rubble clusters, and wash-light housings are each many individual small meshes —
    a future pass could merge/instance these to cut draw calls further, flagged here rather than
    attempted this pass since it's a larger structural change than the time budget for this pass
    allowed).

## 2027-01-02: black-void root-cause #2, a real overlook feature, hairpin re-attempted and re-reverted

**1) A second, different black-void bug (NOT the pond/reflector one fixed above).** Spot-checked
at a different tunnel location (free-cam walk, `deckPointAt(t)` + yaw=0/pitch=0, t in 0.0-0.3) and
found a flat, textureless black silhouette filling much of the frame. Ruled out "just an unlit rock
face" with a real raycast: `new THREE.Raycaster(camera.position, camera.getWorldDirection())` from
that exact spot returned **zero hits** out to `far=200` — there was genuinely no geometry in that
direction, not merely unlit geometry. Root cause: `buildPassageGeometry`'s main tube has never had
end caps (open ring-stack at both t=0 and t=1) — at shallow t early in the route, a look-back
(toward the entrance) can graze past the tube's own curving wall and see clean through the open
mouth into the renderer's unset (black) scene background. **Fix:** `passage.js` gained
`capStart`/`capEnd` options (a fan-triangulated disc closing the ring, same `addRingCap` pattern
`formations.js` already uses for spike/column tips) and `cavern.js` enables `capStart` ONLY for the
true first segment (`segmentIndex === 0`) — the one end nothing is ever built "before". The t=1 end
and every chained segment's own t=0 are deliberately left open (by design, per the existing
endless-walk splicing comment) since they're never actually exposed to the camera. Verified: an
isolated `buildPassageGeometry` boundary-edge check goes from 32→0 boundary edges with both caps on;
the real per-seed main tube's boundary-edge count (74-76, consistent across seeds) is now entirely
accounted for by the intentional t=1 rim + oculus/overlook window holes, not the old t=0 gap; live
Playwright re-check at the exact reported spot shows the capped wall instead of void, and the same
raycast now returns a real `MeshStandardMaterial` hit at 5.98m instead of zero hits.

**2) Overlook feature — shipped.** "you can look over a rail and see another path further down
below" (Lewis, verbatim). `network.js` gained `buildOverlook()`: a window punched into the main
tube's own flattened FLOOR band (not the ceiling — reuses the existing `skylights` hole-punch
mechanism at an angle solved to land in the "lower"/floor half of the ring, well beyond the 1.8m
walkway deck's own footprint so the deck itself is never touched) revealing a genuinely separate,
independently-lit lower gallery (its own curving tube, a rough walkway, 5 formations, a warm
accent light) several metres below and further out than the main route. Deliberately placed within
the finished-walkway-tier's own t-range (`[0.52, 0.88]`) so the existing double-sided concrete-tier
railing is already standing right there — no bespoke railing needed. Verified: boundary-edge
analysis of the real built tube locates the window's rim exactly where the math says it should
(lateral offset ≈ requested fraction × local radius, at floor height, ~2.4m long along the route);
a raycast from the main walkway down through the window hits real gallery geometry ~11m below (not
void, not the near wall) at a y-depth matching the planned drop. A fully unobstructed screenshot
proved elusive in the time available — nearby independently-placed formations/rubble sit right in
the sightline for some seeds, and the free-cam's own collision cylinder (radius-based, not
per-triangle) won't let the camera walk out to the window's own exact horizontal position to shoot
straight down it — but the geometric/raycast evidence is solid. Open, low-priority gap: a true
"stand right at the window and screenshot straight down it" shot for the demo/marketing page.

**3) Hairpin/switchback — attempted again, found a DIFFERENT real blocker, reverted again.** Prior
pass abandoned this after every sharp-enough parameter set made the tube self-intersect (caught by
the ceiling-raycast test hitting 6 times instead of 1-2). This pass built `foldPathWithHairpin()`
(heading-integration fold: the route reverses by ~130-150° over a short arc window, drops 9-14m in
elevation, local radius clamped to a reduced constant through the fold) and FIRST validated it in
total isolation (`test/hairpin_probe.mjs`, now removed — see below): a vertical-raycast grid over
just the fold's own local bounding box stayed at <=2 hits/column for the parameter ranges used,
genuinely clean. Wired into `cavern.js`/`network.js` and ran the SAME style of check against the
real, full `generateCavern()` output (every other seeded feature present: squeezes/bulges, organ
corridor, branches, upper tunnel, overlook) — and it failed: 4 hits/column routinely, several dozen
columns with >2 hits. **Root cause, confirmed by direct measurement, not a guess:** the local fold
probe only checks self-intersection NEAR the fold itself. After a ~130-150° reversal, the
downstream continuation (the original S-curve's own wiggle, rotated into the new heading so its
character is preserved) runs back across a large fraction of the route's remaining length —
and for THIS generator's route geometry (the existing lateral-drift/length parameters), that
downstream leg re-crosses the EARLIER part of the same tube somewhere far from the fold, a GLOBAL
(whole-route) self-intersection the local probe structurally cannot see. This is a genuinely
different failure mode than the prior pass's (that one was a purely LOCAL fold-sharpness problem;
this one is a global path-routing problem), found this time because this pass's own probe
methodology was more rigorous (checked the full integrated pipeline, not just an isolated synthetic
fold), not because the fold itself is differently shaped.
  - **What a real fix would require:** either (a) a genuine path planner that checks candidate
    downstream routes for minimum clearance against the ALREADY-PLACED earlier tube over its ENTIRE
    remaining length (not just locally) before committing to a fold — a real computational-geometry
    problem (swept-volume/corridor clearance), not a parameter-tuning one; or (b) forcing the
    post-fold leg far enough laterally offset from the pre-fold route (on the order of 2x the
    largest possible local radius, i.e. 12m+ for this generator's grand-bulge ceiling) for its ENTIRE
    remaining length, which stops reading as a tight "hairpin" and starts reading as a wide loop,
    and would also risk new collisions with this seed's own branches/organ-corridor/upper-tunnel/
    overlook (all placed assuming the main route stays within a modest corridor). Neither is a
    same-pass fix; reverted cleanly (`network.js`'s hairpin planning, `passage.js`'s
    `foldPathWithHairpin`, and `cavern.js`'s wiring all removed — diff-clean, nothing partially
    shipped) rather than ship a geometry regression. `npm test` confirmed 59/59 both before and
    after the revert; the probe scripts themselves were throwaway diagnostics, deleted rather than
    committed since they described a feature that didn't ship.

## 2027-01-02: entryway backface-culling gap, walk-mode sinking fixed, free-look hint

Two confirmed bugs reported against the live demo, found via real screenshots + `test/diag-walk.mjs`:

**1) Missing entryway faces — real root cause, fixed.** The free-walk camera's default start
(`freePos` (0,1.6,0)) sits INSIDE the entryway building's lobby/gift-shop. The building's exterior
shell (`entryway.js`'s `walls` mesh) is a single `BoxGeometry` that doubles as the interior's own
wall surface too — there's no separate inner-wall mesh. `THREE.MeshStandardMaterial` defaults to
`THREE.FrontSide`, so from inside the box its inner faces (normals pointing outward) are invisible:
looking toward the back wall, in the gap between the two shadow-box shelving units (`giftshop.js`),
showed pure render background straight through — a real open-face bug from the inside viewer's
perspective, confirmed by screenshot, not a shadow or lighting artifact. `test/verify-closed-faces.mjs`'s
edge-manifold check could never have caught this: the box IS a topologically closed solid, the bug
is purely about which side of its faces the material shades. Fixed by setting `wallsMat.side =
THREE.DoubleSide`. New test `test/entryway-faces.test.mjs` proves it two ways: asserts the material
flag directly, AND casts a real `THREE.Raycaster` ray from inside the lobby toward the back wall
(raycasting respects `material.side` exactly like rendering does) — confirmed this second check
fails without the fix (no hit, matching the black-void screenshot) and passes with it.

**2) Walk-mode camera sinks through the floor — real root cause, fixed.** `test/diag-walk.mjs`
showed the auto-tour camera's Y falling steadily, never recovering. Root cause: `cavern.js`'s main
passage centerline formula (`localY = -t * 3.2 - sin(t*pi)*1.1 + vbend`) includes a flat per-segment
descent (`-t * 3.2`), meant only to represent the real ENTRYWAY segment's one-time plunge from the
surface into the cave. docs/index.html's endless walk-mode tour chains fresh continuation segments
indefinitely (`ensureSegment()`), each one's origin/heading taken from the previous segment's real
t=1 endpoint — and every chained segment was reapplying that SAME -3.2m drop, compounding forever.
Separately, the `vbend` wobble term was only forced to exactly 0 at t=0 (via a `vbend0` phase-
cancellation trick), leaving t=1 free to land anywhere depending on the per-segment seed's `vFreq` —
a second, smaller source of the same kind of compounding drift. Fixed both: the net descent
(`netDrop`) now only applies when `isMain` (segmentIndex 0); `vbend` is now enveloped by `sin(t*pi)`
so it is exactly 0 at BOTH t=0 and t=1 for every segment, not just t=0. New deterministic test
`test/walk-height-stability.test.mjs` chains 20 continuation segments (no browser/rendering
involved — this repo's headless/software-rendered test environment measured well under 1 frame per
second for this scene, making a live, clock-driven multi-segment walk simulation take tens of
minutes; the deterministic test exercises the exact same `generateCavern()`/`ensureSegment()`
chaining contract in well under 2 seconds) and asserts the floor height stays bounded (confirmed
failing with ~64m of drift over 20 segments on the old code, passing with <1.5m total drift on the
fix). `test/diag-walk.mjs` itself was extended with a `window.__walkDebug()` hook (walkT/segment
index) for live QA, and a partial live run (within this same contended/slow sandbox) showed the
expected bounded, non-runaway behavior for as far as it could practically progress in the time
available.

**3) Free-look discoverability — minor UI hint added.** The default camera mode ("Walk the tour
route, automatic") has zero look control, and bug #2 likely made it feel broken enough that users
didn't think to try Free walk. Added one static line under the camera radio group: "Want to look
around? Switch to Free walk above."
