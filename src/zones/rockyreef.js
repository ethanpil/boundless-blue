// Southern Reef: a cool-water rocky reef. Walls carpeted with jewel anemones and sponges, low kelp on the tops, and
// in winter the giant cuttlefish gather to display.
// Worker-safe (no 'three'). Props: props/z_rockyreef.js. Cast: creatures/packs/rockyreef.js.
import { fbm2, noise2, ridge2, smoothstep } from '../noise.js';
import { C, sv } from '../zonekit.js';

export const zone = {
  key: 'rockyreef',
  biome: {
    label: 'Southern Reef', camY: -12, clearance: 5, len: [650, 1000], weight: 1.0,
    sigma: [0.14, 0.046, 0.055], lightSigma: [0.058, 0.021, 0.027],
    deep: C(0x1c5f5c), up: C(0x86c8b4), sun: 1.25, caustic: 0.9, shafts: 1.3, ambient: 1.1, glow: 0, snow: 1.0,
    sand: [0.62, 0.58, 0.48], rock: [0.36, 0.33, 0.3],
    floor(x, s, ad, g) {
      const m = fbm2(x / 14, s / 14, 4, 841) * 2.0 * (0.6 + 0.8 * sv(g, 3));
      const r = ridge2(x / 20, s / 20, 3, 842) * 3.5 * smoothstep(4, 12, ad);
      const b = Math.max(0, noise2(x / 9, s / 9, 843)) ** 2 * 4 * smoothstep(5, 12, ad);
      return m + r + b + smoothstep(22, 70, ad) * 7 * (0.5 + sv(g, 1));
    },
    subtitle: 'cool-water walls of jewel anemones and sponges', tempC: 16, ripple: 0.7,
  },
  grade: [1.1, 1.12, 0.26, 0.2, 0, 0.006, 0.004, 1.05, 1.02, 0.94],
  life: [0.95, 0.4],
  hud: 'reefs',
  table: { cover: 3, target: 12, lat: 40, list: [
    ['cuttlefish', 3, 60], ['octopus', 2, 80], ['seahorse', 1.5, 90], ['sardine', 2, 80], ['harbourSeal', 1.2, 150], ['leopardShark', 1, 150],
    ['batRay', 1.2, 120], ['moonJelly', 1.5, 100], ['reefSquid', 1.5, 90], ['proc:kelp', 6, 12],
  ] },
  bg: [10, 9, 50, 'reef'],
  audio: { fam: 'forest', profile: { kelp: 0.5, shrimp: 0.5, wash: 1.1 } },
};
