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
