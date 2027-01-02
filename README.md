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

### Luray-style Stalacpipe Organ chamber
Restructured (2027-01-01 re-audit) from a row of eight "tuned stalactites"
along the tour wall into a genuinely large **dedicated domed chamber**
(`makeOrganChamber`, ~4.6 m radius), reached by its own short side corridor
off the main route — matching how the real Great Stalacpipe Organ's ~37
struck stalactites are scattered across an entire 3.5-acre room (the
"Cathedral Room"), not lined up in a row. Each note (`makeStalacpipeOrgan`)
hangs from its own distinct ceiling point (golden-angle spread across angle
and radius), each wired to its own solenoid/rubber-mallet striker, each
independently triggerable. A key press visibly strikes ONLY its own
stalactite at its own position in the room.

### Gemstone gift shop
The entryway now has both a real exterior (stone facade, pitched roofline,
a blank signboard, a parking lot with painted stalls and an approach path)
and a real interior — a lobby with a ticket counter, and a gift-shop area
modeled on real show-cave gift-shop fixtures, documented in
[AUDIT.md](AUDIT.md) with sources: a "Windswept Tree" jewelry stand, a
divided bulk-bin "treasure chest" table with velvet drawstring bags, wood
shadow-box shelving for larger specimens, a stepped 6-across-by-7-row
labeled clear-bin display, geodes shown beside polished agate slices (raw
and tumbled together), a D&D polyhedral dice set display, and a kids'
gem-mining sifting station. Every fixture is tagged
`userData.placeholderFor = 'avioweave/souvenirs'` — see AUDIT.md for why.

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

- **Walk the tour route** starts just beyond the shaft. The route genuinely
  curves (an S-bend in plan, not a straight diagonal). The rough rock path
  has chisel marks. The second half has a concrete deck and two railings.
  The pond (now a real animated mirror reflecting the ceiling above it) and
  the gently pulsing, rippling seep sit beside the path. Rather than looping
  back to the entrance, the demo generates and splices in fresh adjoining
  cave segments — rigidly attached at the exact point/heading the previous
  one ends, continuing the same curve with no kink or gap — just ahead of
  the camera as the tour nears the end of what's built, so the walkthrough
  continues through new chambers indefinitely instead of reaching the open
  end of a finite tube.
- **Orbit** resets to an exterior view. Drag to rotate and scroll to zoom.
  The entryway now has a real exterior (facade, roofline, signboard,
  parking/approach path) visible from outside.
- **Rough** and **Finished** toggle the warm, grounded-color spotlights (no
  garish neon) in their respective chambers, now with real shadow casting on
  one fixture per chamber. The base lighting stays on. The switch props move
  in response to the sidebar buttons.
- **Organ chamber close-up** frames the dedicated Stalacpipe Organ room.
  Clicking any frequency button selects this view, strikes ONLY that note's
  own stalactite at its own position in the room, and plays a synthesized
  rubber-mallet-on-stone tone (impact noise-burst + inharmonic decaying
  partials, closer to a struck mineral formation than a single pure tone —
  see AUDIT.md for the honest synthesis-realism ceiling).
- **Free walk** is a real first-person camera: click the canvas to lock the
  mouse, WASD/arrows to move, mouse to look around, mouse wheel to speed up/
  slow down (shown live as a ×multiplier), Esc to release. Collision against
  the cave's reported bounds keeps you out of solid rock; in **Tour** mode
  only the developed route (main tube, organ corridor/chamber, entryway) is
  walkable, while **Spelunk**/**Combined** open every side branch and the
  upper tunnel too.
- **Visitor mode** (Tour / Spelunk / Combined): Tour keeps every side branch
  and the upper tunnel's shaft behind a real, visible barrier prop (two
  posts, a sagging chain, a blank closure sign) and keeps the developed
  route's own lights on. Spelunk opens every barrier, hands you a headlamp
  (your own light only, installed lighting off), and lets you reach the
  off-limits galleries and the upper tunnel. Combined opens everything while
  keeping the tour lighting on too — see AUDIT.md's "Deep rebuild" section
  for the full real-show-cave grounding.

The entryway now has a real interior, including the gemstone gift shop —
it's no longer just a pass-through lobby.

## Real branching cave network

`generateCavern(seed)` builds a genuine branching passage network, not one
fixed tube: the main route's own bend shape is seed-varied, and
`planNetwork()` (see `src/network.js`) decides 1-3 side branches per seed
(dead-end / second-chamber / loop-back-to-main, with round/dome/elongated
room shapes) plus an upper-level tunnel reached through a real hole in the
main tube's ceiling. Different seeds produce visibly different topology —
branch count, kinds, and junction points — not just different formation
placement on the same skeleton. See AUDIT.md for the Mammoth Cave/Luray
grounding and the full verification record.


## Library and tests

`generateCavern(seed, options)` returns a Three.js group, the individual
features, an `acrossAt(t)`/`headingAt(t)` local-frame pair (the curve's own
tangent at each point — what makes lateral offsets track the curving route),
a `bounds` array for collision, and an `update(deltaSeconds)` function for
the seep, pond ripple and organ. `deckPointAt(t)` gives the path centerline
for a camera, with `t` from 0 to 1.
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
