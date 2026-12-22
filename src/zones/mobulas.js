// Mobula Party: a sunlit gulf over a pale sand shelf, where small devil rays gather by the hundred. They stream past
// in layers, wheel round the craft in a slow tornado, somersault, and leap out through the surface to land flat on
// their bellies with a slap. The acts are creatures/scenes/mobulas.js.
// Worker-safe (no 'three'). No hero props (the sand lies well below the camera); the far field strews it with rock.
// Cast: creatures/packs/mobulas.js.
import { fbm2, noise2 } from '../noise.js';
import { C } from '../zonekit.js';

export const zone = {
  key: 'mobulas',
  biome: {
    label: 'Mobula Party', camY: -7.2, clearance: 11.5, len: [700, 1000], weight: 0.9,
    sigma: [0.088, 0.022, 0.016], lightSigma: [0.036, 0.011, 0.0085],
    deep: C(0x0560a6), up: C(0x44bdf4), sun: 1.28, caustic: 1.05, shafts: 1.5, ambient: 1.1, glow: 0, snow: 0.35,
    sand: [0.9, 0.86, 0.76], rock: [0.5, 0.45, 0.4], mirror: [0.2, 0.75, 1.15],
    floor(x, s) { return fbm2(x / 70, s / 70, 3, 971) * 4 + Math.sin(s * 0.13 + noise2(x / 40, s / 40, 972) * 4) * 0.4; },
    cruise: 0.9,
    subtitle: 'devil rays leaping and wheeling in the sun', tempC: 24, ripple: 1.3,
  },
  grade: [1.18, 1.16, 0.16, 0.18, 0, 0.002, 0.01, 1.03, 1.0, 1.0],
  life: [0.12, 0.2],
  hud: 'open',
  // (a school of rays always runs ahead of the craft: ensure + ensureLead)
  table: { cover: 3, target: 11, lat: 40, ensure: { N: ['mobulaRun'], S: ['mobulaRun'] }, ensureLead: [11, 18], list: [
    ['mobulaRun', 6, 25], ['mobulaPair', 4, 30], ['jack', 1.2, 120], ['yellowfin', 0.5, 200], ['sardine', 1.2, 90], ['bcMahi', 0.6, 150], ['bcFlying', 1.5, 60],
    ['seaLion', 0.7, 160], ['greenTurtle', 2, 90], ['commonDolphin', 0.7, 200], ['rainbowRunner', 1.5, 90], ['barracuda', 0.8, 140],
    ['southernRay', 0.8, 110], ['moonJelly', 0.8, 120],
  ],
  night: [['mobulaRun', 4, 40], ['mobulaPair', 3, 40], ['oceanicSquid', 1.5, 80], ['pelagia', 1.5, 90], ['lanternfish', 1, 100]] },
  hunters: ['bcMahi', 'yellowfin'],
  bg: [10, 11, 80, 'open'],
  audio: { fam: 'bluechase', profile: { wash: 1.1, song: 0.2 }, plunge: ['mobulaLeap'] },
  far(kit) {
    const { K, rock: r } = kit;
    return { capK: 0.35, in: [0, 6], cell: 9, dens: 0.7, floor: 0.15, far: [K(2, r.pile, [1.0, 2.0], { big: 2 })],
      kinds: [K(2, r.pile, [0.7, 1.4]), K(3, r.shells, [1.0, 1.8], { n: [1, 3] }), K(1.5, r.rock, [0.6, 1.3])] };
  },
};
