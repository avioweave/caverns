// Rigorous closure proof for the open-face fix: a genuinely CLOSED (watertight/manifold)
// solid has every edge shared by exactly two triangles (one on each side). An OPEN mesh
// (the original bug — open tube ends, open walkway underside) has boundary edges shared
// by only ONE triangle. This is a stronger, deterministic proof than eyeballing a
// screenshot from one camera angle: it checks the geometry itself, not a single view.
import * as THREE from 'three';
import { mulberry32 } from '../src/rng.js';
import { buildSpikeGeometry, buildColumnGeometry } from '../src/formations.js';
import { buildWalkwayRibbon } from '../src/walkway.js';

function checkManifold(name, geom) {
  const index = geom.getIndex();
  const position = geom.getAttribute('position');
  // Dedupe vertices by POSITION (rounded), not raw index: ring-stacked geometries here
  // deliberately duplicate a vertex at the UV seam (same 3D position, different index,
  // so u can wrap 0..1 cleanly) — checking by raw index would misreport that seam as a
  // false "hole". A real open face shows up as a position-deduped edge used only once.
  const posKey = (i) => `${position.getX(i).toFixed(5)},${position.getY(i).toFixed(5)},${position.getZ(i).toFixed(5)}`;
  const dedupeMap = new Map(); // posKey -> canonical vertex id
  const canonical = new Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const k = posKey(i);
    if (!dedupeMap.has(k)) dedupeMap.set(k, dedupeMap.size);
    canonical[i] = dedupeMap.get(k);
  }
  const edgeCount = new Map();
  const key = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  for (let i = 0; i < index.count; i += 3) {
    const a = canonical[index.getX(i)], b = canonical[index.getX(i + 1)], c = canonical[index.getX(i + 2)];
    for (const [x, y] of [[a, b], [b, c], [c, a]]) {
      const k = key(x, y);
      edgeCount.set(k, (edgeCount.get(k) || 0) + 1);
    }
  }
  let boundaryEdges = 0;
  for (const count of edgeCount.values()) if (count !== 2) boundaryEdges++;
  const closed = boundaryEdges === 0;
  console.log(`${name}: ${index.count / 3} triangles, ${edgeCount.size} edges, ${boundaryEdges} boundary (non-manifold) edges -> ${closed ? 'CLOSED SOLID' : 'OPEN (has holes)'}`);
  return { name, boundaryEdges, closed };
}

const rand = mulberry32(42);
const results = [];
results.push(checkManifold('buildSpikeGeometry (stalactite/stalagmite)', buildSpikeGeometry(mulberry32(1), { height: 1.4, baseRadius: 0.25, tipRadius: 0.03 })));
results.push(checkManifold('buildColumnGeometry', buildColumnGeometry(mulberry32(2), { height: 2.2 })));
const straightPts = Array.from({ length: 10 }, (_, i) => ({ x: 0, y: 0, z: i }));
results.push(checkManifold('buildWalkwayRibbon (thickness=0.1, the fix)', buildWalkwayRibbon(straightPts, { thickness: 0.1 })));
results.push(checkManifold('buildWalkwayRibbon (thickness=0, old open sheet, for contrast)', buildWalkwayRibbon(straightPts, { thickness: 0 })));

const allClosedExceptOldSheet = results[0].closed && results[1].closed && results[2].closed && !results[3].closed;
console.log(allClosedExceptOldSheet
  ? '\nPASS: formations + closed-walkway are watertight solids; only the deliberately-open old-style sheet (thickness=0) has boundary edges, confirming the fix is real.'
  : '\nFAIL: unexpected manifold result.');
