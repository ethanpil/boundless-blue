// Blackwater Drift: the open ocean's twilight layer, where the nightly vertical migration gathers. Drifting animals
// (larval fish, salp chains, pyrosomes, paper nautilus, comb jellies) pass through the lamps against black water.
// Worker-safe (no 'three'). Props: props/z_blackwater.js. Cast: creatures/packs/blackwater.js.
import { fbm2 } from '../noise.js';
import { C } from '../zonekit.js';

export const zone = {
  key: 'blackwater',
  biome: {
    label: 'Blackwater Drift', camY: -40, clearance: 260, len: [600, 900], weight: 0.8,
    sigma: [0.07, 0.03, 0.022], lightSigma: [0.05, 0.02, 0.015],
    deep: C(0x000408), up: C(0x04182e), sun: 0.06, caustic: 0, shafts: 0, ambient: 0.3, glow: 0.9, snow: 1.6,
    sand: [0.3, 0.3, 0.32], rock: [0.2, 0.2, 0.22],
    floor(x, s) { return fbm2(x / 60, s / 60, 3, 811) * 20; },
    subtitle: 'the drifting night life of the open sea, in the lamps', tempC: 12, ripple: 0.15,
  },
  grade: [1.1, 1.2, 0, 0.25, 0, 0.001, 0.003, 1.0, 1.0, 1.0],
  life: [0, 0],
  hud: 'open',
  depthOffset: 210,
  deep: true,
  table: { cover: 3.5, target: 11, lat: 26, list: [
    ['lanternfish', 4, 40], ['hatchetfish', 3, 50], ['combJelly', 4, 35], ['pelagia', 2, 70], ['siphonophore', 1.2, 150], ['glowSquid', 2.5, 60],
    ['oceanicSquid', 1.5, 100], ['helmetJelly', 1.5, 90], ['atolla', 1.5, 90], ['seaAngel', 2, 60], ['glassSquid', 1.5, 90],
  ] },
  bg: [6, 8, 40, 'deep'],
  audio: { fam: 'deep', profile: { hum: 0.4, song: 0.4 } },
};
