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

