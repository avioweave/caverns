import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateCavern } from '../src/cavern.js';

// Regression test for "walk-mode camera sinks through the floor": docs/index.html's
// endless-tour walk mode chains cavern segments indefinitely (ensureSegment()), each
// new segment's origin/heading taken from the PREVIOUS segment's real t=1 endpoint
// (see cavern.js's own `origin`/`heading` return fields). The root bug was that every
// segment's centerline formula applied a flat per-segment vertical drop (`-t * 3.2`,
// meant only as the real ENTRYWAY's one-time plunge from the surface into the cave),
// so each chained continuation segment silently carried that same drop forward too —
// compounding into an unbounded downward drift over a long tour, exactly matching the
// reported "camera Y falls steadily ... never recovers" bug.
//
// A live-browser diag-walk.mjs run proves the real end-to-end behavior, but this
// repo's headless/software-rendered test environment can render well under 1 frame
// per second for this scene (measured ~0.6 fps), so clock-driven real-time walk
// simulation needs tens of minutes of wall-clock time to traverse even one full
// chained segment (walkT advances by elapsed-seconds * 0.02, gated by each frame's
// clamped delta-time) — impractical for an automated/CI-run test. This test instead
// exercises the exact same chaining contract generateCavern()/docs/index.html's
// ensureSegment() use, directly and deterministically, across many segments at once
// (equivalent to several full endless-tour loop cycles), with no rendering involved.
test('chained walk-mode segments keep a stable floor height — no compounding vertical drift', () => {
  const chainLength = 20; // several "loop cycles" worth of chained continuation segments
  const opts = { length: 46, formationCount: 3, tubularSegments: 16, radialSegments: 8 };

  let seg = generateCavern('walk-height-stability', { ...opts, segmentIndex: 0 });
  const mainStartY = seg.deckPointAt(0).y;
  const mainEndY = seg.deckPointAt(1).y;
  // The real entryway segment (segmentIndex 0) SHOULD genuinely plunge once, descending
  // from the surface entrance into the cave — that one-time drop is intentional, not
  // the bug. Sanity-check it's actually there (otherwise this test would trivially pass
  // by accident if someone zeroed out the entryway descent too).
  assert.ok(mainStartY - mainEndY > 2, 'the real entryway segment should still descend a few metres into the cave');

  let origin = seg.origin;
  let heading = seg.heading;
  const endpointYs = [mainEndY];
  for (let i = 1; i <= chainLength; i++) {
    seg = generateCavern(`walk-height-stability-seg${i}`, { ...opts, segmentIndex: i, origin, startHeading: heading });
    const startY = seg.deckPointAt(0).y;
    const endY = seg.deckPointAt(1).y;
    // Each continuation segment's own t=0 must land exactly on the previous segment's
    // t=1 (the chaining contract docs/index.html relies on for a seamless splice).
    assert.ok(Math.abs(startY - endpointYs[endpointYs.length - 1]) < 1e-6,
      `segment ${i} t=0 height (${startY}) should exactly match the previous segment's t=1 height (${endpointYs[endpointYs.length - 1]})`);
    endpointYs.push(endY);
    origin = seg.origin;
    heading = seg.heading;
  }

  // The actual regression check: across 20 chained continuation segments, the floor
  // height at every splice point must stay bounded (small per-segment wobble only),
  // never drifting net up or down. Before the fix, each segment carried the entryway's
  // -3.2m drop forward too, so 20 segments would have sunk roughly 64m — this asserts
  // a generous bound well below even a handful of segments' worth of that old bug.
  const minY = Math.min(...endpointYs);
  const maxY = Math.max(...endpointYs);
  assert.ok(maxY - minY < 1.5,
    `chained segment endpoint heights drifted by ${maxY - minY}m over ${chainLength} segments (camera-sinks-through-floor regression) — first ${endpointYs[0]}, last ${endpointYs[endpointYs.length - 1]}`);

  // No monotonic trend either direction: the running cumulative drop/rise from the
  // start of the chain to the end must be small, not just individually bounded.
  assert.ok(Math.abs(endpointYs[endpointYs.length - 1] - endpointYs[0]) < 1.5,
    `net drift across the whole chain was ${endpointYs[endpointYs.length - 1] - endpointYs[0]}m, expected it to stay near 0`);
});
