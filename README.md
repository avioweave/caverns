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

## Vision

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
where the two meet. One formation needs its own variant:

- **Touch-polished formation**: "you'll see a stalagmight that the tour
  guides let everyone touch, but it becomes very shiny and discolored." This
  is a distinct material/mesh variant (polished, darker, oil-sheen) applied
  to exactly one tour-guide-called-out formation per cave, not a generic
  "worn" texture scattered around.

### Lighting system (not generic ambient light)
Lewis is explicit that caves have "special lighting, sometimes colored,"
"spotlights, and different lighting effects," plus "the lights and light
switches" as a visible, placed object — i.e. a lighting *system* with
fixtures and switches a player can see and (eventually) interact with, not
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

## Status

Built, tested, demo live: [avioweave.github.io/caverns](https://avioweave.github.io/caverns/).

- `src/` — a real `@avioweave/caverns` three.js library: `rng.js` (seeded PRNG,
  `seedFromLocation`), `formations.js` (stalactite/stalagmite/column ring-stack
  geometry + natural vs. touch-polished materials), `passage.js` (tunnel/chamber
  shell following a centerline curve), `walkway.js` (crude pickaxe-marked tier vs.
  finished concrete+railing tier), `lighting.js` (colored spot fixtures + wired
  switch props), `water.js` (still pond + pressurized under-floor seep, no
  eruption cycle), `entryway.js` (gift-shop building with a descent shaft),
  `organ.js` (Luray-style tuned-stalactite easter egg), and `cavern.js`
  (`generateCavern(seed, opts)` assembling all of the above into one scene).
- `test/` — 36 passing `node --test` unit tests (determinism, geometry shape
  assertions, material/behavior differences between tiers and formation
  variants, switch/fixture wiring, bounded water-seep animation, organ strike
  lifecycle).
- `docs/` — a live three.js demo (seed input, orbit/walk camera, switch
  buttons, clickable organ keys with an oscillator tone) mirroring `src/` per
  the AvioWeave docs/ Pages pattern.

### Judgment calls made while building
- **Sinkholes are intentionally absent from the demo/library.** The README's
  own "Sinkholes: placement decision" section above already scoped them out
  to `avioweave/terrain`; this build respects that and does not add sinkhole
  geometry here.
- **Layout decision** (not specified verbatim by Lewis): the entryway's
  descent shaft drops into a rough, crude-walkway chamber first (original-
  exploration feel), which then opens into a larger finished chamber with the
  concrete/railing walkway, the touch-polished formation, and the organ —
  mirroring how Skyline/Luray each open a rough original find into a
  developed tourist route.
- **Stalacpipe organ scope cut, as flagged as acceptable in the task brief**:
  it's a visual pulse (mallet swing + stalactite emissive flash) plus a short
  Web Audio oscillator tone per key, not real mallet/rock audio synthesis and
  not a playable console UI — exactly the "nice-to-have, proportionate" scope
  requested.
- One stalagmite is guaranteed touch-polished (darker, glossier material) near
  the finished walkway, matching "a stalagmight that the tour guides let
  everyone touch."

## License

MIT — see [LICENSE](LICENSE).
