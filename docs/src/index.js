export const VERSION = '0.1.0';

export { hashSeed, mixSeed, mulberry32, seedFromLocation, randRange, randPick } from './rng.js';

export {
  buildSpikeGeometry,
  buildColumnGeometry,
  naturalFormationMaterial,
  touchPolishedMaterial,
  makeStalactite,
  makeStalagmite,
  makeColumn,
  makeFlowstone,
  makeDrapery,
  makeSodaStraw,
  makeCoralloid,
} from './formations.js';

export { buildPassageGeometry, defaultPassageRadiusFn, passageWallMaterial, makePassage } from './passage.js';

export { buildWalkwayRibbon, buildRailing, makeConcreteWalkway, makeRoughWalkway } from './walkway.js';

export { makeCaveLight, makeLightSwitch, wireSwitchToFixtures, makeHeroLightRig, makeHeadlamp } from './lighting.js';

export { makeStillPond, makePressurizedSeep } from './water.js';

export { makeEntryway } from './entryway.js';

export { makeBarrierGate } from './barrier.js';

export { planNetwork, buildBranch, buildUpperTunnel } from './network.js';

export {
  makeWindsweptTree,
  makeTreasureChestTable,
  makeShadowBoxShelving,
  makeSteppedBinDisplay,
  makeGeodeAndAgateDisplay,
  makeDiceSetDisplay,
  makeSiftingStation,
  makeGiftShopInterior,
} from './giftshop.js';

export { tunedStalactiteMaterial, makeOrganNote, makeOrganChamber, makeStalacpipeOrgan } from './organ.js';

export { generateCavern } from './cavern.js';

export {
  yawBasis, computeFreeMove, applyLookDelta, shouldRequestPointerLock, shouldExitPointerLock,
} from './freeCamera.js';
