// Butterflyfish Lagoon: a calm turquoise lagoon. Gardens of table corals and staghorn thickets stand between lanes of
// white sand, clouds of yellow and white butterflyfish hang over them, blacktip reef sharks cruise the lanes and
// turtles come up for a breath.
// Worker-safe (no 'three'). Props: props/z_brightreefs.js. Cast: creatures/packs/butterflylagoon.js. Acts: scenes/butterflylagoon.js.
import { fbm2, noise2, smoothstep } from '../noise.js';
import { C, sv } from '../zonekit.js';

const KEY = 'butterflylagoon';

// 0 on the open sand .. 1 inside a garden (world space: the floor, the coral cover and its sand share it)
export function lagoonGarden(x, s) {
  const n = noise2(x / 23, s / 19, 1021) + 0.45 * noise2(x / 9, s / 9, 1022);
  return smoothstep(-0.16, 0.06, n);
}

function floor(x, s, ad, g) {
  const k = lagoonGarden(x, s);
  return fbm2(x / 32, s / 32, 2, 1023) * 0.5 + k * (0.45 + 0.7 * Math.max(0, noise2(x / 6, s / 6, 1024))) + smoothstep(34 + 14 * sv(g, 2), 95, ad) * 3;
}

export const zone = {
  key: KEY,
  biome: {
    label: 'Butterflyfish Lagoon', camY: -5.9, clearance: 3.3, len: [600, 900], weight: 1.0,
    sigma: [0.1, 0.026, 0.03], lightSigma: [0.036, 0.011, 0.012],
    deep: C(0x12a3b8), up: C(0x7ce6e8), sun: 1.26, caustic: 1.2, shafts: 1.0, ambient: 1.12, glow: 0, snow: 0.35,
    sand: [0.98, 0.94, 0.86], rock: [0.66, 0.58, 0.5], floor, mirror: [0.6, 1.0, 1.0],
    cruise: 0.9, subtitle: 'golden clouds over gardens of coral', tempC: 28, ripple: 1.1,
  },
  grade: [1.16, 1.1, 0.24, 0.26, 0, 0.005, 0.006, 1.05, 1.02, 0.97],
  life: [0.35, 0.0],
  hud: 'reefs',
  table: { cover: 3.2, target: 17, lat: 32, spawnD: [0.3, 0.6], ensure: { N: ['blGolden', 'blPyramid'], S: ['blGolden', 'blPyramid'] }, ensureLead: [7, 12], list: [
    ['blGolden', 5, 25], ['blPyramid', 5, 25], ['bannerfish', 3, 45], ['blRaccoon', 4, 30], ['butterfly', 3, 35], ['copperband', 2, 60], ['moorish', 2, 60], ['yellowtang', 3, 45],
    ['chromis', 4, 30], ['anthias', 2, 50], ['blBlacktip', 3, 45], ['greenTurtle', 3, 60], ['hawksbill', 1.5, 110], ['eagleRay', 1.4, 110], ['bluespotRay', 1.5, 80], ['emperorAngel', 1.5, 80],
    ['picasso', 1.5, 70], ['clownfish', 2, 60], ['goatfish', 1.5, 70], ['boxfish', 1, 110], ['gardenEel', 1.5, 90], ['proc:reef', 4, 15],
  ], night: [['soldierfish', 3, 50], ['whitetipNight', 2, 70], ['octopus', 2, 70], ['reefSquid', 3, 60], ['cardinalfish', 3, 40], ['lionfish', 1.5, 90]],
  dusk: [['jack', 2, 80], ['bluefinTrevally', 2, 80]] },
  bg: [13, 8, 50, 'reef'],
  audio: { fam: 'reef', profile: { shrimp: 0.8, chorus: 0.8 } },
  far(kit) {
    const { K, coral: c } = kit;
    return { capK: 1.1, in: [12, 28], cell: 6, dens: 2.4, floor: 0.3, loD: 12, kinds: [K(4, c.table, [1.1, 2.0]), K(4, c.branch, [1.0, 1.8]), K(2, c.head, [0.9, 1.6]), K(2, c.bush, [0.9, 1.6]), K(1, c.fan, [0.9, 1.5])],
      far: [K(3, c.table, [1.4, 2.2]), K(3, c.bommie, [0.8, 1.4], { big: 2.5 }), K(2, c.mound, [1.0, 1.5], { ys: [0.8, 1.2] })] };
  },
};
