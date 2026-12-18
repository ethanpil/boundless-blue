// Galapagos: a lava shore in cool, rich water. Marine iguanas graze the algae on the boulders, sea lions and
// penguins hunt through the baitfish, hammerheads school in the blue beyond the drop.
// Worker-safe (no 'three'). Props: props/z_galapagos.js. Cast: creatures/packs/galapagos.js.
import { fbm2, noise2, smoothstep } from '../noise.js';
import { C, sv } from '../zonekit.js';

export const zone = {
  key: 'galapagos',
  biome: {
    label: 'Galápagos', camY: -8, clearance: 4.5, len: [650, 1000], weight: 1.0,
    sigma: [0.13, 0.042, 0.04], lightSigma: [0.05, 0.018, 0.017],
    deep: C(0x0c5270), up: C(0x56bdd0), sun: 1.1, caustic: 0.95, shafts: 1.0, ambient: 1.0, glow: 0, snow: 0.9,
    sand: [0.6, 0.55, 0.46], rock: [0.2, 0.19, 0.18],
    floor(x, s, ad, g) {
      const m = fbm2(x / 16, s / 16, 4, 831) * 1.8 * (0.6 + 0.8 * sv(g, 3));
      const b = Math.max(0, noise2(x / 8, s / 8, 832)) ** 2 * 4 * smoothstep(5, 12, ad);
      return m + b + smoothstep(20, 70, ad) * 8 * (0.5 + sv(g, 1));
    },
    subtitle: 'lava shores where iguanas graze under water', tempC: 21, ripple: 0.8,
  },
  grade: [1.14, 1.1, 0.22, 0.24, 0, 0.004, 0.008, 1.03, 1.01, 0.97],
  life: [0.8, 0.3],
  hud: 'reefs',
  table: { cover: 3, target: 13, lat: 45, list: [
    ['seaLion', 3, 60], ['greenTurtle', 3, 70], ['hammerhead', 1.5, 150], ['eagleRay', 2, 90], ['manta', 0.8, 300], ['jack', 2, 80],
    ['barracuda', 1.5, 110], ['yellowfin', 1, 160], ['sardine', 2.5, 70], ['whaleShark', 0.4, 600], ['mola', 0.6, 300], ['proc:reef', 6, 12],
  ] },
  bg: [11, 10, 60, 'reef'],
  audio: { fam: 'reef', profile: { shrimp: 0.5, seal: 0.6, wash: 1.2 } },
};
