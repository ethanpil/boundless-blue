// Brine Pool: a cold seep on the continental slope. A lake of dense brine lies on the seabed with a shore of
// mussels; tubeworm bushes, carbonate rock and bacterial mats stand around it. Lamp-lit.
// Worker-safe (no 'three'). Props: props/z_brinepool.js. Cast: creatures/packs/brinepool.js.
import { fbm2, smoothstep } from '../noise.js';
import { C } from '../zonekit.js';

export const zone = {
  key: 'brinepool',
  biome: {
    label: 'Brine Pool', camY: -60, clearance: 5, len: [550, 850], weight: 0.7,
    sigma: [0.07, 0.036, 0.03], lightSigma: [0.05, 0.02, 0.015],
    deep: C(0x01060c), up: C(0x06141e), sun: 0.03, caustic: 0, shafts: 0, ambient: 0.36, glow: 0.4, snow: 1.6,
    sand: [0.36, 0.35, 0.33], rock: [0.3, 0.29, 0.27],
    floor(x, s, ad) { return fbm2(x / 22, s / 22, 3, 821) * 1.4 + smoothstep(14, 60, ad) * 5 * (0.5 + 0.5 * fbm2(x / 40, s / 40, 2, 822)); },
    subtitle: 'a lake on the seabed, with a shore of mussels', tempC: 6, ripple: 0.15,
  },
  grade: [1.1, 1.18, 0.05, 0.28, 0, 0.001, 0.004, 1.02, 1.0, 0.98],
  life: [0.3, 0.95],
  hud: 'deep',
  depthOffset: 590,
  deep: true,
  table: { cover: 2.4, target: 7, lat: 22, list: [
    ['hagfish', 3, 50], ['eelpout', 3, 50], ['rattail', 2.5, 60], ['deepCrab', 3, 45], ['giantIsopod', 1.5, 90], ['chimaera', 1.2, 120], ['cuskEel', 2, 70],
  ] },
  bg: [0, 0, 0, 'deep'],
  audio: { fam: 'seep', profile: { hum: 0.7, bubbles: 0.3 } },
};
