# AvioWeave Caverns

<img src="icon.svg" width="72" height="72" alt="icon" align="right">


A procedural cave/cavern generation library for three.js — show-cave passages
and chambers, formation types, cave lighting with visible switches, two
walkway finish tiers, and a gift-shop/entryway structure that precedes the
descent, the way real show caves are laid out. Part of the
[AvioWeave](https://github.com/avioweave) family.

This repo exists because Lewis knows two real show caves firsthand — Skyline
Caverns in his home town of Front Royal, VA, and Luray Caverns about 25 miles
south — and described, in his own words, what a believable cave needs that a
generic "rock tunnel" generator would miss. His observations below are kept
as named, cited features, not folded anonymously into a features list.

## Lewis's own description (verbatim, the seed for this repo)

> "we have Skyline Caverns in town. It seems like we may need some kind of
> cave generation library, as well as a gift shop/entryway that most caves
> have before you descend. Luray has the cave organ. caves have special
> lighting, sometimes colored - still ponds, stalagtights, stalagmights,
> columns, some have concrete walkways with railing, while others are more
> crude and have pickaxe marks. then there are the lights and light
> switches. some have water comming up from underneath - not a geyser, but
> it has pressure. sometimes you'll see a stalagmight that the tour guides
> let everyone touch, but it becomes very shiny and discolored. you have
> spotlights, and different lighting effects. in addition to caverns, we
> also have sinkholes - which may be something of interest to represent
> occasionally - small and large."

Every feature section below traces back to a specific sentence in that quote.

## Grounding research (brief, so the generator matches real caves, not guesses)

**Skyline Caverns** (Front Royal, VA, Warren County — discovered 1937, open
since 1939): a ~1,687 m show cave reaching about 260 ft (79 m) down, known
for rare **anthodite** ("spider"/orchid) crystal formations — a mineral so
unusual the cave is one of few sites on Earth with them, and Virginia law
protects them behind gated viewing areas. The cave has **five underground
streams** (three visible on tour) including an 11 m **Rainbow Falls**, plus
the usual stalactites, stalagmites, columns and flowstone. Tours are
guide-led and cover about 20% of the mapped cave. Source: Skyline Caverns'
own site and Wikipedia.

**Luray Caverns' Great Stalacpipe Organ**: this is the real mechanism behind
Lewis's "cave organ" line, and it is specific, not generic. In the late
1950s Leland Sprinkle spent three years combing roughly 3.5 acres of the
cave with tuning forks for stalactites with good tone, then **sanded/ground
most of them to precise pitch** (a handful were already in tune). Each
tuned stalactite got its own **solenoid-driven, rubber-tipped mallet/plunger**
wired back to a four-manual organ console; pressing a key fires the solenoid
for that note, striking the stalactite like a tuning fork. It is still
played both by an automated system and manually, and remains the world's
largest musical instrument by the area it's spread across. Source: Luray
Caverns' own site, SonicScoop, Linda Hall Library, Scientific American/PBS.

These two names are the real-world reference points, not features this repo
claims to recreate exactly — the generator builds *believable, cave-generic*
versions of them, grounded in how they actually work.

## Design background

### Gift shop / entryway
Every show cave Lewis has visited has a built structure at the surface
before the descent begins — ticket counter, gift shop, the stair/elevator
down. This repo should generate that entry structure as a first-class
piece, not an afterthought bolted onto the cave mesh: a small building
footprint, a descent point (stairs or shaft) that hands off into the cave
generator below.

### Cave generation
Passages and chambers — the underground network itself. Early scope:
parameterized passage width/height, chamber "rooms" at junctions, and a
depth/length budget loosely informed by Skyline's ~1,687 m / 260 ft figures
as a sanity check for scale, not a literal recreation.

### Formation types
Stalactites, stalagmites (Lewis's "stalagtights"/"stalagmights" kept as the
affectionate spelling in commit history, not the API name), and columns
where the two meet. Broad, ridged flowstone spreads down a wall and folded
draperies hang from the ceiling. The tour also includes a material variant.

- **Touch-polished formation**: "you'll see a stalagmight that the tour
  guides let everyone touch, but it becomes very shiny and discolored." This
  is a distinct material/mesh variant (polished, darker, oil-sheen) applied
  to exactly one tour-guide-called-out formation per cave, not a generic
  "worn" texture scattered around.

### Lighting system (not generic ambient light)
Lewis is explicit that caves have "special lighting, sometimes colored,"
"spotlights, and different lighting effects," plus "the lights and light
switches" as a visible, placed object — i.e. a lighting *system* with
fixtures and switches a player can see and operate through the sidebar, not
a scene-wide ambient/fog setting. Scope: colored point/spot lights at
formation highlights, switch props at logical points along the walkway.

### Walkway finish tiers
Two distinct materials/geometry variants, not a texture swap on the same
mesh: "some have concrete walkways with railing, while others are more
crude and have pickaxe marks." The crude tier should carve/texture the
natural rock floor with visible pickaxe tool marks; the finished tier is a
poured-concrete path with a railing mesh.

### Still ponds
Flat, non-flowing water surfaces — distinct from the pressurized water
below and from any flowing stream.

### Pressurized under-floor water (not a geyser)
"some have water comming up from underneath - not a geyser, but it has
pressure." This needs its own behavior: steady upward pressure/flow at a
point in the floor, no eruption cycle, no timed burst — closer to an
artesian seep than Old Faithful.

### Luray-style tuned-stalactite organ
Its own feature, modeled on the real mechanism above: a set of stalactites
tagged as "tuned" (visually distinguishable — sanded/ground, not natural),
each wired to a solenoid + rubber-mallet striker object, triggerable
individually (for a console/sequencer to play). Not a pipe organ, not a
generic "musical cave" ambient track.

## Sinkholes: placement decision

Lewis asked that sinkholes (small and large) be "something of interest to
represent occasionally." Decision: **sinkholes belong in
[avioweave/terrain](https://github.com/avioweave/terrain), not here.**

Reasoning:
- Sinkholes are a *surface* karst landform — a collapse feature in the
  county terrain itself, generated as part of the ground/material tiling
  `avioweave/terrain` already does for any US county (including Warren
  County, VA, where real sinkholes exist alongside Skyline Caverns).
  They belong wherever surface terrain is generated, the same way a
  pond or a quarry would.
- They are *karst-geology siblings* of caves, not caves themselves — a
  sinkhole may or may not expose or connect to a cave passage below it.
  When a sinkhole generated by `avioweave/terrain` does connect downward,
  that's the natural handoff point into this repo's cave generator (the
  same handoff pattern as the gift-shop entryway, just an unplanned/rough
  one instead of a built structure).
- Keeping this repo scoped to built show-cave structure (entry building,
  passages, formations, lighting, walkways) avoids scope creep into
  general terrain/landform generation, which `avioweave/terrain` already
  owns.

Tracking: filed as an issue in `avioweave/terrain`
(small + large sinkholes, optional connection down into `avioweave/caverns`),
cross-linked from an issue here describing the connection-point contract
both repos need to agree on.

## Using the demo

[Open the live demo](https://avioweave.github.io/caverns/). The default seed
is `skyline-1`. Enter a seed and choose **Generate** to reproduce a layout,
or choose **Random seed**. The demo requests 26 natural formations along a
46 m route. The sidebar lists counts by type, excluding the eight organ notes.

- **Walk the tour route** starts just beyond the shaft and loops automatically.
  The rough rock path has chisel marks. The second half has a concrete deck
  and two railings. The pond and the gently pulsing seep sit beside
  the path.
- **Orbit** resets to an exterior view. Drag to rotate and scroll to zoom.
  The shell hides the interior from outside.
- **Rough** and **Finished** toggle the colored spotlights in their respective
  chambers. The base lighting stays on. The switch props move in response
  to the sidebar buttons.
- **Organ close-up** frames the tuned stalactites. Clicking any frequency
  button also selects this view, moves one mallet and flashes its note.
  Web Audio plays a short synthesized tone with a fading overtone. Choose
  **Walk** to resume the tour.

The building and shaft mark the entrance. The demo has no playable descent,
store interior tour, or free-walking controls.

## Library and tests

`generateCavern(seed, options)` returns a Three.js group, the individual
features and an `update(deltaSeconds)` function for the seep and organ.
`deckPointAt(t)` gives the path centerline for a camera, with `t` from 0 to 1.
The library defaults to 22 formations. A positive count reserves one
touch-polished stalagmite by the finished railing. Counts of five or more
include all five natural formation types. See [src/index.js](src/index.js)
for the individual builders.

Use Node.js 20 or newer. Run `npm ci` and `npm test`. For browser checks,
serve the demo in one terminal with
`python3 -m http.server 8137 --bind 127.0.0.1 --directory docs`.
In another terminal, run `npx playwright-core install chromium` and
`npm run test:browser`. Set `CHROMIUM_PATH` to reuse an installed Chromium
executable. To test Pages, run
`npm run test:browser -- https://avioweave.github.io/caverns/`.

The demo imports its own copy of the library from `docs/src/`. After making
library changes, run `cp src/*.js docs/src/` before testing. The unit suite
checks the copies for drift. See [AUDIT.md](AUDIT.md) for findings and
limits of the simulation.

## License

MIT — see [LICENSE](LICENSE).
