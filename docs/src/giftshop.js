import * as THREE from 'three';
import { randRange, randPick } from './rng.js';

// Gemstone gift-shop fixtures, grounded in real show-cave gift-shop catalogs — see
// AUDIT.md for the cited sources (Squire Boone Village's published cave-shop catalog
// documents every fixture modeled here). Each builder returns a THREE.Group; props
// meant to later hold real @avioweave/souvenirs items are tagged
// userData.placeholderFor = 'avioweave/souvenirs' and sized/positioned as real
// fixtures so swapping in real items later is a drop-in, not a rebuild.

function woodMat(color = 0x7a5a3a) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.02 });
}
function metalMat(color = 0x8a8f94) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.75 });
}
function fabricMat(color = 0x4a3350) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0.0 });
}
function glassMat() {
  return new THREE.MeshStandardMaterial({ color: 0xcfe9ea, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.25 });
}
const GEM_COLORS = [0x7fb7e0, 0x9d6fd6, 0xe0746a, 0x6fd6a0, 0xe0c36a, 0xd67fb0, 0x8f95a6];

function placeholderLabel(group, name) {
  group.userData.placeholderFor = 'avioweave/souvenirs';
  group.userData.fixtureName = name;
}

/**
 * The "Windswept Tree" jewelry display: a ~6ft branching metal stand used across real
 * show-cave shops to hang gemstone necklaces/earrings, styled after a wind-bent tree.
 */
export function makeWindsweptTree(rand, opts = {}) {
  const group = new THREE.Group();
  const height = opts.height ?? 1.85; // ~6ft
  const baseMat = metalMat(0x3c3c3c);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.04, 16), baseMat);
  base.position.y = 0.02;
  group.add(base);

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(randRange(rand, -0.08, 0.08), height * 0.45, randRange(rand, -0.08, 0.08)),
    new THREE.Vector3(randRange(rand, -0.15, 0.15), height * 0.85, randRange(rand, -0.15, 0.15)),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 16, 0.025, 8, false), baseMat);
  group.add(trunk);

  // Windswept branches, each ending in a small hook for a hanging necklace/earring card.
  const branchCount = 7;
  const hooks = [];
  for (let i = 0; i < branchCount; i++) {
    const along = 0.45 + 0.5 * (i / branchCount);
    const start = trunkCurve.getPointAt(Math.min(1, along));
    const angle = (i / branchCount) * Math.PI * 2 + rand() * 0.6;
    const lean = 0.55; // bent-by-wind look: branches sweep mostly one direction
    const end = start.clone().add(new THREE.Vector3(
      Math.cos(angle) * 0.4 * lean + 0.12,
      0.08 + rand() * 0.1,
      Math.sin(angle) * 0.4 * lean
    ));
    const branchCurve = new THREE.CatmullRomCurve3([start, start.clone().lerp(end, 0.5).setY(start.y + 0.05), end]);
    const branch = new THREE.Mesh(new THREE.TubeGeometry(branchCurve, 8, 0.012, 6, false), baseMat);
    group.add(branch);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.005, 6, 10), baseMat);
    hook.position.copy(end);
    group.add(hook);
    hooks.push(end.clone());
  }

  placeholderLabel(group, 'windswept-tree-jewelry-stand');
  group.userData.hookPoints = hooks; // world-relative hang points for future necklace/earring items
  return group;
}

/**
 * "Treasure chest" bulk-bin table: a divided wooden bin table where customers fill
 * their own velvet/suede drawstring bag (real fixture: bulk tumbled-stone bins with
 * dividers, bag imprinted with the venue's name).
 */
export function makeTreasureChestTable(rand, opts = {}) {
  const group = new THREE.Group();
  const width = opts.width ?? 1.6;
  const depth = opts.depth ?? 0.7;
  const height = 0.78;
  const legMat = woodMat(0x5b3f28);
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(width, 0.05, depth), woodMat(0x8a6a46));
  tableTop.position.y = height;
  group.add(tableTop);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, height, 0.05), legMat);
    leg.position.set(sx * (width / 2 - 0.06), height / 2, sz * (depth / 2 - 0.06));
    group.add(leg);
  }
  // Divided bin grid (the "treasure chest" trays) with a different gem color per cell.
  const cols = 4, rows = 2;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const cellW = width / cols, cellD = depth / rows;
      const cx = -width / 2 + cellW * (c + 0.5);
      const cz = -depth / 2 + cellD * (r + 0.5);
      const bin = new THREE.Mesh(new THREE.BoxGeometry(cellW * 0.9, 0.08, cellD * 0.9), woodMat(0x9a7850));
      bin.position.set(cx, height + 0.06, cz);
      group.add(bin);
      const gemMat = new THREE.MeshStandardMaterial({ color: randPick(rand, GEM_COLORS), roughness: 0.25, metalness: 0.05 });
      const gemPile = new THREE.Mesh(new THREE.SphereGeometry(cellW * 0.3, 8, 6), gemMat);
      gemPile.scale.y = 0.4;
      gemPile.position.set(cx, height + 0.11, cz);
      placeholderLabel(gemPile, `treasure-chest-bin-${c}-${r}`);
      group.add(gemPile);
    }
  }
  // A few drawstring velvet bags at the table's end, imprinted-name stand-in as a plain
  // darker patch (no text rendering in this repo's scope — flagged for real art later).
  for (let i = 0; i < 3; i++) {
    const bag = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.11, 8), fabricMat(randPick(rand, [0x4a3350, 0x2e2a3a, 0x3a2a24])));
    bag.rotation.x = Math.PI;
    bag.position.set(width / 2 - 0.12 - i * 0.14, height + 0.08, depth / 2 - 0.08);
    placeholderLabel(bag, 'treasure-chest-velvet-bag');
    group.add(bag);
  }
  placeholderLabel(group, 'treasure-chest-bulk-bin-table');
  return group;
}

/**
 * Standing wood shadow-box shelving with fabric-covered adjustable dividers, for
 * larger specimens (the standard glass/wood jewelry-case convention real shops use).
 */
export function makeShadowBoxShelving(rand, opts = {}) {
  const group = new THREE.Group();
  const width = opts.width ?? 1.8;
  const height = opts.height ?? 1.9;
  const depth = 0.4;
  const frame = woodMat(0x5b3f28);
  const shell = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), frame);
  shell.position.y = height / 2;
  group.add(shell);
  const glassPanel = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.94, height * 0.94), glassMat());
  glassPanel.position.set(0, height / 2, depth / 2 + 0.005);
  group.add(glassPanel);

  const shelfCount = 4;
  for (let s = 1; s <= shelfCount; s++) {
    const y = (height / (shelfCount + 1)) * s;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.02, depth * 0.85), fabricMat(0x3a2a44));
    shelf.position.set(0, y, 0);
    group.add(shelf);
    // a couple of larger specimen placeholders per shelf
    for (let i = 0; i < 2; i++) {
      const specMat = new THREE.MeshStandardMaterial({ color: randPick(rand, GEM_COLORS), roughness: 0.3, metalness: 0.05 });
      const spec = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08 + rand() * 0.05, 0), specMat);
      spec.position.set((i - 0.5) * width * 0.4, y + 0.08, 0);
      placeholderLabel(spec, `shadow-box-specimen-${s}-${i}`);
      group.add(spec);
    }
  }
  placeholderLabel(group, 'wood-shadow-box-shelving');
  return group;
}

/**
 * Stepped, tiered clear-bin display (the real convention: typically a 6-across by
 * 7-rows-going-up "staircase" of labeled clear bins, one gemstone per bin).
 */
export function makeSteppedBinDisplay(rand, opts = {}) {
  const group = new THREE.Group();
  const cols = opts.cols ?? 6;
  const rows = opts.rows ?? 7;
  const binW = 0.22, binH = 0.12, binD = 0.16;
  const frameMat = woodMat(0x6b4a30);
  const names = ['Amethyst', 'Citrine', 'Rose Quartz', 'Tiger Eye', 'Aventurine', 'Fluorite', 'Jasper'];
  for (let r = 0; r < rows; r++) {
    // each higher row steps back and up, like real stair-stepped bin racks
    const shelfMat = woodMat(0x7a5a3a);
    const shelfWidth = cols * binW * 1.05;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(shelfWidth, 0.02, binD * 1.1), shelfMat);
    shelf.position.set(0, r * (binH + 0.02), -r * binD * 0.9);
    group.add(shelf);
    for (let c = 0; c < cols; c++) {
      const binGeom = new THREE.BoxGeometry(binW * 0.9, binH, binD * 0.9);
      const bin = new THREE.Mesh(binGeom, glassMat());
      bin.position.set((c - (cols - 1) / 2) * binW, r * (binH + 0.02) + binH / 2 + 0.01, -r * binD * 0.9);
      group.add(bin);
      const gemMat = new THREE.MeshStandardMaterial({ color: randPick(rand, GEM_COLORS), roughness: 0.25, metalness: 0.05 });
      const fill = new THREE.Mesh(new THREE.IcosahedronGeometry(binW * 0.22, 0), gemMat);
      fill.position.copy(bin.position);
      fill.position.y -= binH * 0.15;
      placeholderLabel(fill, `stepped-bin-${names[r % names.length]}`);
      group.add(fill);
      // a small label plate at the bin's front face (the real name-per-bin convention)
      const label = new THREE.Mesh(new THREE.PlaneGeometry(binW * 0.8, 0.03), frameMat);
      label.position.set(bin.position.x, bin.position.y - binH / 2 - 0.02, bin.position.z + binD * 0.45);
      group.add(label);
    }
  }
  placeholderLabel(group, 'stepped-6x7-labeled-bin-display');
  group.userData.rows = rows;
  group.userData.cols = cols;
  return group;
}

/**
 * Geodes (cut open, hollow crystal-lined interior) displayed alongside polished flat
 * agate slices — raw/rough AND tumbled/polished versions side by side, per the real
 * catalog convention.
 */
export function makeGeodeAndAgateDisplay(rand, opts = {}) {
  const group = new THREE.Group();
  const standMat = woodMat(0x7a5a3a);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 0.5), standMat);
  stand.position.y = 0.375;
  group.add(stand);

  // Raw geodes (rough exterior, jagged hollow interior showing crystal lining).
  for (let i = 0; i < 3; i++) {
    const outerMat = new THREE.MeshStandardMaterial({ color: 0x8a7c68, roughness: 0.95, flatShading: true });
    const outer = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08 + rand() * 0.03, 0), outerMat);
    outer.position.set(-0.35 + i * 0.18, 0.78 + 0.04, -0.08);
    outer.rotation.set(rand(), rand(), rand());
    const innerMat = new THREE.MeshStandardMaterial({ color: randPick(rand, GEM_COLORS), roughness: 0.15, metalness: 0.1 });
    const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 1), innerMat);
    inner.position.copy(outer.position);
    placeholderLabel(outer, 'raw-geode');
    group.add(outer, inner);
  }
  // Polished flat agate slices — same mineral family, cut thin and tumbled glossy.
  for (let i = 0; i < 4; i++) {
    const sliceMat = new THREE.MeshStandardMaterial({ color: randPick(rand, GEM_COLORS), roughness: 0.08, metalness: 0.15 });
    const slice = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.012, 16), sliceMat);
    slice.position.set(0.05 + i * 0.12, 0.78 + 0.006, 0.12);
    placeholderLabel(slice, 'polished-agate-slice');
    group.add(slice);
  }
  placeholderLabel(group, 'geode-and-polished-agate-display');
  return group;
}

/** D&D-style polyhedral dice set display (a real modern show-cave-shop item). */
export function makeDiceSetDisplay(rand, opts = {}) {
  const group = new THREE.Group();
  const standMat = woodMat(0x6b4a30);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.3), standMat);
  stand.position.y = 0.25;
  group.add(stand);
  const diceGeoms = [
    new THREE.TetrahedronGeometry(0.025), // d4
    new THREE.BoxGeometry(0.035, 0.035, 0.035), // d6
    new THREE.OctahedronGeometry(0.03), // d8
    new THREE.IcosahedronGeometry(0.03), // d10-stand-in
    new THREE.DodecahedronGeometry(0.03), // d12
    new THREE.IcosahedronGeometry(0.035), // d20
  ];
  diceGeoms.forEach((geom, i) => {
    const mat = new THREE.MeshStandardMaterial({ color: randPick(rand, GEM_COLORS), roughness: 0.2, metalness: 0.1 });
    const die = new THREE.Mesh(geom, mat);
    die.position.set((i - 2.5) * 0.07, 0.52, 0);
    placeholderLabel(die, 'dnd-dice-set-piece');
    group.add(die);
  });
  placeholderLabel(group, 'dnd-dice-set-display');
  return group;
}

/**
 * Kids' gem-mining sifting station: a water-trough/dry-sifter prop modeled on real
 * "gem mining sluice" attractions, where a purchased bag of mixed material is searched
 * for real small gems.
 */
export function makeSiftingStation(rand, opts = {}) {
  const group = new THREE.Group();
  const troughMat = new THREE.MeshStandardMaterial({ color: 0x5a5f63, roughness: 0.6, metalness: 0.3 });
  const trough = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.28, 0.55), troughMat);
  trough.position.y = 0.7;
  group.add(trough);
  const legMat = metalMat(0x444444);
  for (const sx of [-0.6, 0.6]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 8), legMat);
    leg.position.set(sx, 0.35, 0);
    group.add(leg);
  }
  // Water fill inside the trough (still, shallow — sifting water, not a feature pond).
  const water = new THREE.Mesh(
    new THREE.BoxGeometry(1.32, 0.02, 0.47),
    new THREE.MeshStandardMaterial({ color: 0x2c4c55, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.75 })
  );
  water.position.set(0, 0.82, 0);
  group.add(water);
  // A mesh sifter screen resting in the water, and a bag of "rough" mixed material.
  const sifter = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x777777, metalness: 0.6, roughness: 0.4, wireframe: true }));
  sifter.position.set(0.2, 0.86, 0);
  group.add(sifter);
  const bag = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc9b38c, roughness: 0.9 }));
  bag.scale.y = 0.75;
  bag.position.set(-0.45, 0.88, 0);
  placeholderLabel(bag, 'gem-mining-rough-bag');
  group.add(bag);
  placeholderLabel(group, 'kids-gem-sifting-station');
  return group;
}

/**
 * Assemble the full gift-shop interior layout inside a room of the given footprint.
 * Positions every fixture in a real-store arrangement: wall shelving along the back,
 * the treasure-chest table and stepped bins in the center aisle, the jewelry tree and
 * dice case near the counter, the kids' sifting station off to one side near the door.
 *
 * @param {() => number} rand
 * @param {object} [opts]
 * @param {number} [opts.width=7] interior usable width
 * @param {number} [opts.depth=5] interior usable depth
 */
export function makeGiftShopInterior(rand, opts = {}) {
  const { width = 7, depth = 5 } = opts;
  const group = new THREE.Group();

  const shelving = makeShadowBoxShelving(rand, { width: width * 0.4, height: 1.9 });
  shelving.position.set(-width * 0.22, 0, -depth / 2 + 0.25);
  group.add(shelving);

  const shelving2 = makeShadowBoxShelving(rand, { width: width * 0.4, height: 1.9 });
  shelving2.position.set(width * 0.22, 0, -depth / 2 + 0.25);
  group.add(shelving2);

  const chest = makeTreasureChestTable(rand, { width: 1.6, depth: 0.7 });
  chest.position.set(-width * 0.12, 0, 0);
  group.add(chest);

  const steppedBins = makeSteppedBinDisplay(rand, { cols: 6, rows: 7 });
  steppedBins.position.set(width * 0.22, 0, depth * 0.05);
  steppedBins.scale.setScalar(0.85);
  group.add(steppedBins);

  const tree = makeWindsweptTree(rand);
  tree.position.set(-width * 0.34, 0, depth * 0.22);
  group.add(tree);

  const geodeDisplay = makeGeodeAndAgateDisplay(rand);
  geodeDisplay.position.set(width * 0.02, 0, depth * 0.3);
  group.add(geodeDisplay);

  const dice = makeDiceSetDisplay(rand);
  dice.position.set(width * 0.34, 0, depth * 0.3);
  group.add(dice);

  const sifting = makeSiftingStation(rand);
  sifting.position.set(-width * 0.38, 0, depth * 0.42);
  group.add(sifting);

  group.userData.fixtures = {
    shelving, shelving2, chest, steppedBins, tree, geodeDisplay, dice, sifting,
  };
  return group;
}
