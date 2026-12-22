// Parrotfish Parade: a very shallow, very colourful reef top. A herd of bumphead parrotfish trundles along ahead of the
// craft, stops to crunch the coral in puffs of dust, and rams heads; surgeonfish pour over the coral by the
// hundred, and every anemone has its clownfish.
// Worker-safe (no 'three'). Props: props/z_brightreefs.js. Cast: creatures/packs/parrotreef.js. Acts: scenes/parrotreef.js.
import { fbm2, noise2, smoothstep } from '../noise.js';
import { C, sv } from '../zonekit.js';

const KEY = 'parrotreef';

function floor(x, s, ad, g) {
  // low spurs of old coral rock with pockets of white rubble sand, rising to a reef crest far off to the sides
  const m = fbm2(x / 15, s / 15, 4, 981) * 1.35 * (0.6 + 0.8 * sv(g, 3));
  const b = Math.max(0, noise2(x / 8, s / 8, 982)) ** 2 * 3.6 * (0.6 + 0.8 * sv(g, 4)) * smoothstep(5, 11, ad);
  return m + b + smoothstep(26 + 14 * sv(g, 2), 90, ad) * 3.5;
}

export const zone = {
  key: KEY,
  biome: {
    label: 'Parrotfish Parade', camY: -6.6, clearance: 3.35, len: [600, 900], weight: 1.0,
    sigma: [0.092, 0.029, 0.026], lightSigma: [0.038, 0.013, 0.012],
    deep: C(0x0878aa), up: C(0x58d4ee), sun: 1.24, caustic: 1.15, shafts: 1.1, ambient: 1.08, glow: 0, snow: 0.45,
    sand: [0.93, 0.87, 0.75], rock: [0.62, 0.5, 0.46], floor, mirror: [0.55, 0.9, 1.05],
    cruise: 0.9, subtitle: 'bumpheads crunching across a rainbow reef', tempC: 28, ripple: 0.9,
  },
  grade: [1.18, 1.12, 0.26, 0.28, 0, 0.004, 0.006, 1.05, 1.01, 0.97],
  life: [0.75, 0.0],
  hud: 'reefs',
  table: { cover: 3.4, target: 17, lat: 32, spawnD: [0.3, 0.6], ensure: { N: ['bumpheadHerd'], S: ['bumpheadHerd'] }, ensureLead: [8, 13], list: [
    ['ppPowder', 4, 35], ['ppConvict', 4, 35], ['ppParrot', 5, 25], ['bumpheadHerd', 3, 40], ['bluetang', 3, 45], ['yellowtang', 3, 45], ['anthias', 5, 25], ['chromis', 3, 35],
    ['clownfish', 3, 40], ['butterfly', 2.5, 50], ['moorish', 2, 60], ['emperorAngel', 2, 70], ['picasso', 2, 60], ['sergeant', 2.5, 45], ['snapper', 2, 70],
    ['sweetlips', 1.5, 80], ['boxfish', 1.2, 100], ['napoleon', 1.4, 110], ['greenTurtle', 1.5, 110], ['blacktip', 1.2, 120], ['bluespotRay', 1.2, 100], ['proc:reef', 5, 12],
  ], night: [['soldierfish', 3, 50], ['whitetipNight', 2, 70], ['octopus', 2, 70], ['reefSquid', 2, 70], ['lionfish', 2, 70], ['cardinalfish', 3, 40], ['clownfish', 2, 50]],
  dusk: [['jack', 2, 80], ['bluefinTrevally', 2, 80]] },
  bg: [13, 8, 50, 'reef'],
  audio: { fam: 'reef', profile: { shrimp: 1, chorus: 1 }, calls: { bumphead: 'crunch', bumpheadHerd: 'crunch', ppParrot: 'crunch' } },
  far(kit) {
    const { K, coral: c, reefKinds } = kit;
    return { capK: 1.15, in: [12, 28], cell: 6, dens: 2.8, floor: 0.4, loD: 12, kinds: reefKinds, far: [K(3, c.bommie, [0.9, 1.5], { big: 2.5 }), K(2, c.mound, [1.0, 1.6], { ys: [0.8, 1.2] }), K(2, c.table, [1.2, 2.0])] };
  },
};
