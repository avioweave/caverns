import * as THREE from 'three';
import { mulberry32 } from './rng.js';

// Procedural, canvas-based rock diffuse + normal textures, generated entirely in JS
// (no external image files, no CDN downloads) per the org's public-data-only/self-
// contained ethos. Fixes the "no difference in textures... one color models" complaint:
// flat MeshStandardMaterial colors on the organ corridor and the stalactite/stalagmite/
// column/flowstone/drapery/soda-straw formations had no diffuse variegation and no bump
// detail, so the existing (already decent) low-poly geometry read as bare facets.
//
// Geometry note: the cave tube (passage.js) and every formation in this file already
// call computeVertexNormals() and are ring-stacked with real per-vertex noise (not
// flatShading), so smooth shading is already in effect everywhere — the visible
// faceting Lewis saw was the FLAT, untextured material reading every triangle as one
// dead-flat color under lighting, not a shading-mode bug. Real show-cave rock (Luray/
// Skyline Caverns photography) is itself often angular/jagged at this story's scale —
// the fix here is believable per-pixel color/bump variegation on top of the existing
// geometry, not smoothing the rock into curves it shouldn't have.
//
// Runs in both the browser (real CanvasTexture) and Node (test suite has no DOM): when
// `document` is unavailable, getRockTextureSet() returns { map: null, normalMap: null }
// and callers skip assigning them, leaving the original flat-color material behavior
// (and all existing color/roughness-based tests) untouched.

const TEX_SIZE = 256;

/** Deterministic tileable value-noise grid: wraps at its own edges so sampling never seams. */
function buildNoiseGrid(cells, seed) {
  const rand = mulberry32(seed);
  const grid = new Float32Array(cells * cells);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();
  return { grid, cells };
}

function sampleWrap(noise, u, v) {
  const { grid, cells } = noise;
  const x = ((u * cells) % cells + cells) % cells;
  const y = ((v * cells) % cells + cells) % cells;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
  const fx = x - x0, fy = y - y0;
  const s = fx * fx * (3 - 2 * fx);
  const t = fy * fy * (3 - 2 * fy);
  const g = (gx, gy) => grid[gy * cells + gx];
  const a = g(x0, y0) + (g(x1, y0) - g(x0, y0)) * s;
  const b = g(x0, y1) + (g(x1, y1) - g(x0, y1)) * s;
  return a + (b - a) * t;
}

/** Layered (fBm-style) tileable noise: each octave is its own wrapped grid at a finer cell count. */
function makeFbm(seed, octaves = 5) {
  const layers = [];
  for (let o = 0; o < octaves; o++) {
    const cells = Math.max(2, Math.round(3 * Math.pow(2.1, o)));
    layers.push({ noise: buildNoiseGrid(cells, seed + o * 7919), amp: Math.pow(0.55, o) });
  }
  const total = layers.reduce((s, l) => s + l.amp, 0);
  return (u, v) => layers.reduce((s, l) => s + sampleWrap(l.noise, u, v) * l.amp, 0) / total;
}

// Mineral-staining rock palette: grays/browns/ochres, not one flat hue (NPS cave-geology
// guides describe exactly this kind of iron-oxide/clay staining on limestone walls).
const PALETTE = [
  { stop: 0.00, color: [58, 52, 46] },   // deep shadowed crevice, near-black brown
  { stop: 0.28, color: [107, 96, 82] },  // mid gray-brown base rock
  { stop: 0.5, color: [138, 122, 96] }, // lighter dry limestone
  { stop: 0.68, color: [112, 84, 52] },  // ochre/tan mineral stain
  { stop: 0.85, color: [90, 58, 38] },   // rust/iron-oxide streak
  { stop: 1.00, color: [163, 150, 128] },// pale chalky highlight
];

function paletteColor(t) {
  t = Math.min(1, Math.max(0, t));
  for (let i = 0; i < PALETTE.length - 1; i++) {
    const a = PALETTE[i], b = PALETTE[i + 1];
    if (t >= a.stop && t <= b.stop) {
      const f = (t - a.stop) / (b.stop - a.stop || 1);
      return [0, 1, 2].map(k => a.color[k] + (b.color[k] - a.color[k]) * f);
    }
  }
  return PALETTE[PALETTE.length - 1].color;
}

/**
 * Build a tileable rock diffuse canvas + a matching fake-normal-map canvas from one
 * shared height/noise field (so bump detail and color variegation line up visually).
 * @param {number} seed
 * @returns {{ diffuseCanvas: HTMLCanvasElement, normalCanvas: HTMLCanvasElement }}
 */
function buildRockCanvases(seed) {
  const colorNoise = makeFbm(seed, 5);
  const fineNoise = makeFbm(seed + 101, 3); // higher-frequency grain for bump + speckle
  const size = TEX_SIZE;
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const h = colorNoise(u, v) * 0.7 + fineNoise(u * 2.3, v * 2.3) * 0.3;
      height[y * size + x] = h;
    }
  }

  const diffuseCanvas = document.createElement('canvas');
  diffuseCanvas.width = diffuseCanvas.height = size;
  const dctx = diffuseCanvas.getContext('2d');
  const dimg = dctx.createImageData(size, size);
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = normalCanvas.height = size;
  const nctx = normalCanvas.getContext('2d');
  const nimg = nctx.createImageData(size, size);

  const strength = 2.2; // normal-map bump intensity
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const h = height[i];
      const [r, g, b] = paletteColor(h);
      // Fine per-pixel speckle so it doesn't read as smooth painted gradients.
      const speckle = (fineNoise((x + 0.5) / size * 4, (y + 0.5) / size * 4) - 0.5) * 18;
      const o = i * 4;
      dimg.data[o] = Math.min(255, Math.max(0, r + speckle));
      dimg.data[o + 1] = Math.min(255, Math.max(0, g + speckle));
      dimg.data[o + 2] = Math.min(255, Math.max(0, b + speckle));
      dimg.data[o + 3] = 255;

      // Sobel-style gradient from the wrapped height field -> tangent-space normal.
      const xp = (x + 1) % size, xm = (x - 1 + size) % size;
      const yp = (y + 1) % size, ym = (y - 1 + size) % size;
      const hL = height[y * size + xm], hR = height[y * size + xp];
      const hD = height[ym * size + x], hU = height[yp * size + x];
      const dx = (hR - hL) * strength;
      const dy = (hU - hD) * strength;
      const nx = -dx, ny = -dy, nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      nimg.data[o] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      nimg.data[o + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      nimg.data[o + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      nimg.data[o + 3] = 255;
    }
  }
  dctx.putImageData(dimg, 0, 0);
  nctx.putImageData(nimg, 0, 0);
  return { diffuseCanvas, normalCanvas };
}

const cache = new Map();

/**
 * Get (and cache) a named, seeded rock texture pair as THREE.CanvasTexture instances.
 * Returns { map: null, normalMap: null } outside a browser (no `document`), so Node
 * tests keep exercising the original flat-color material path unchanged.
 * @param {string} key cache key, e.g. 'natural' | 'touchPolished' | 'corridor'
 * @param {number} [seed]
 */
export function getRockTextureSet(key, seed = 1) {
  if (typeof document === 'undefined') return { map: null, normalMap: null };
  if (cache.has(key)) return cache.get(key);
  const { diffuseCanvas, normalCanvas } = buildRockCanvases(seed);
  const map = new THREE.CanvasTexture(diffuseCanvas);
  const normalMap = new THREE.CanvasTexture(normalCanvas);
  for (const tex of [map, normalMap]) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = tex === map ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
  }
  const result = { map, normalMap };
  cache.set(key, result);
  return result;
}

/**
 * Apply a named procedural rock texture set to a MeshStandardMaterial in place, tuned
 * by repeat counts for the mesh's real-world scale. No-op (leaves the flat color) when
 * textures aren't available (Node/no-DOM environment).
 * @param {THREE.MeshStandardMaterial} material
 * @param {object} [opts]
 * @param {string} [opts.key='natural']
 * @param {number} [opts.seed=1]
 * @param {number} [opts.repeatU=2]
 * @param {number} [opts.repeatV=2]
 * @param {number} [opts.normalScale=0.9]
 * @param {number} [opts.colorTint=0xffffff] multiplies the texture (e.g. to darken touch-polished)
 */
export function applyRockTexture(material, opts = {}) {
  const { key = 'natural', seed = 1, repeatU = 2, repeatV = 2, normalScale = 0.9, colorTint } = opts;
  const { map, normalMap } = getRockTextureSet(key, seed);
  if (!map || !normalMap) return material; // Node/no-DOM: keep flat color as-is

  const tiledMap = map.clone();
  const tiledNormal = normalMap.clone();
  tiledMap.needsUpdate = tiledNormal.needsUpdate = true;
  tiledMap.repeat.set(repeatU, repeatV);
  tiledNormal.repeat.set(repeatU, repeatV);

  material.map = tiledMap;
  material.normalMap = tiledNormal;
  material.normalScale = new THREE.Vector2(normalScale, normalScale);
  if (colorTint !== undefined) material.color = new THREE.Color(colorTint);
  else material.color = new THREE.Color(0xffffff); // let the texture carry the color variegation
  material.needsUpdate = true;
  return material;
}
