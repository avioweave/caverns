# Choosing and placing cave assets

Read catalog.json first. rooms.json provides nine starting palettes with feature names and lighting suggestions. Each id is an exact material key. Use tileMeters as the physical repeat length and reliefMM as a displacement hint. Keep a room seed and derive stable per-feature seeds. Change density, length and orientation within a cluster. Leave some areas empty.

## Build the space in layers

1. Start with the generator's large passage shapes, joint planes, roof and floor. Pick a dominant host rock. Use limestone for solution passages, bedding for exposed sedimentary layers, basalt for a separate volcanic setting. Shape the roof before dressing it. Avoid a ring of cones around a perfectly circular tube.
2. Follow an implied water route. Use scallops on formerly flooded rock, iron-seep under fissures and wet-ceiling near drips. Cluster fluted-calcite along vertical flow paths. Let broad smooth areas sit between clusters.
3. Find support with clearance(shell, insidePoint). Use unadorned inward-facing meshes, world coordinates and an origin already inside the void. A missing hit returns null. dripPair returns an object in world coordinates. Add it to an identity parent. Reject near-path placements and check the footprint against neighboring ray hits on steep slopes. Use join only when a column should span the gap.
4. Model large relief with real geometry. Use normal detail for grain, pores and hairline seams. Avoid multiplying a field of identical spikes. Give a chamber one readable focal feature.
5. Add signs of human use only along the developed route. Ground fixtures, follow wall bends with conduit, give doors a support and leave tread clearance. For a wild route omit electric fittings and use a headlamp. Never use per-frame randomness for placement.

## Selection recipes

| Area | Materials | Treatment |
| --- | --- | --- |
| Pipe chamber | fluted-calcite, onyx, limestone | organ groups ribbed vertical forms. Embed their bottoms. Hang a DoubleSide drapery from a sloping ceiling. Rake warm light up from one side and keep fill dim. |
| Drip alcove | wet-ceiling, chalk, fluted-calcite | Narrow stalactites above thicker rounded stalagmites. Use a straw with radius 0.004 and height 0.12 for near details. A joined pair becomes a column. |
| Mineral shelf | rimstone, popcorn, gypsum, moonmilk | Stack shallow irregular lips along contours. Keep popcorn limited to patches. Use fine crusts at close range. |
| Crystal pocket | quartz, gypsum | crystals makes flat-faced hexagonal prisms. Bury the bases. Use a side light and darker background. The default quartz is opaque and milky. |
| Reflecting pool | black-silt, rimstone, river-pebbles, brass, copper | Recess the bed below the water. Scatter coins on a flat bed before adding the mirror. Reduce opacity to reveal them. Keep a dark ceiling with one reflected detail. |
| Breakdown | scree, trail, clay, cracked-silt, sand | Combine a few large irregular rocks with instanced gravel near walls. Use trail along traffic paths and finer sediment at lower elevations. |
| Improved passage | pick-scars, concrete, broom-finish, hazard-stripe | Keep tool marks near excavations. Put grooves across the walking direction. Use narrow strips of warning paint on selected nosings. |
| Utility alcove | timber, rust, rail-paint, galvanized, rubber | serviceDoor includes a switch and conduit. Add a return fence where visitors could reach around the panel. Use an environment reflection so bare metal stays legible. |
| Lamp and entrance | lampenflora, moss, iron-seep | Place growth patches around long-lit damp surfaces. Reserve thick moss for daylight. Keep green off every other rock. |

## Mesh and lighting calls

All functions are named exports from src/index.js. See demo/view.js for working assemblies.

- formation(mat, {kind, height, radius, seed, lod}) accepts stalagmite, stalactite, column, pipe, boss and straw. Anchor the local origin at the supporting face. Stalactites and straws extend down. Most others extend up. Straws are thin solid proxies.
- organ(mat, {count, width, height, seed, lod}), drapery(mat, {width, height, folds, seed, lod}), crystals(mat, {count, scale, seed}). The organ and drapery run along X. Give drapery a dedicated material with side = THREE.DoubleSide.
- passage(mat, {width, height, length, offset, seed, lod}) extends along -Z. For adjoining chunks use the same parameters and LOD, advance offset by length and place the next object at z = -offset. Weld normals across boundaries in the host mesh for smooth light. wall(mat, {width, height, seed, lod}) faces +Z. LOD 0 is high, 1 medium, 2 distant. Switch at a distance with hysteresis.
- scatter(mat, {kind:'coin', count, radius, scale, seed}) uses meters and a flat horizontal disk. Omit kind for gravel. Use separate calls for different metals. For uneven ground project instances onto the floor, then update instanceMatrix.needsUpdate. Scatter permits overlap.
- stairs(tread, rail, {steps, rise, run, width}) begins at the first tread's top front edge and descends along -Z. Set rise to zero for a level span. fence(metal, {width, height, spacing}) lies across X. serviceDoor(wood, steel, paint) faces +Z. conduit(metal, [[x,y,z],...], radius) connects local points.
- flood(housing, {position, target, color, candela, angle, shadows}) includes its target, lens and spotlight. Both vectors are arrays in the same parent space. Use lamp.switchOn(false) for an unlit fixture. Add separate mounts. Start with one shadow-casting key and broad low fill. Adjust exposure before raising all light intensities.
- mirrorPool({radius, depthScale, resolution, ripples, opacity}) makes a horizontal ellipse. depthScale controls the Z radius relative to X. For distant pools use a dark, low-roughness standard material instead.
- caveEnvironment() returns an equirectangular DataTexture for scene.environment. Keep the project's existing environment if available. Use the same world scale for all chambers.

## Review a generated room

Test it once with a white headlamp and once with the presentation lights. Look for floating tips, buried lamps, repeated streaks, unlit metal, disconnected handrails, visible tunnel ends and cut-throughs. Check the player's collision envelope separately. Test draw calls, texture memory and reflection cost on the actual target device.
