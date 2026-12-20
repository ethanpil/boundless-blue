// Blue Chase: offshore blue water a few metres under a sunlit surface, no sea floor in sight. A high-speed hunt goes
// on all round the craft: sailfish raise their sails, light up and slash through a sardine ball; dorado chase flying
// fish, which burst out through the surface and glide; a blue marlin passes or strikes; yellowfin tuna boil through
// the bait at the surface. The choreography is creatures/scenes/bluechase.js (something every 30-60 s by day); the
// table below keeps the blue busy between the set pieces.
// Worker-safe (no 'three'). No props (nothing to seat them on). Cast: creatures/packs/bluechase.js.
import { fbm2 } from '../noise.js';
import { C } from '../zonekit.js';

export const zone = {
  key: 'bluechase',
  biome: {
    label: 'Blue Chase', camY: -6.5, clearance: 260, len: [700, 1000], weight: 0.9,
    // very clear, rich blue oceanic water; strong shafts and caustics on the animals, little snow
    sigma: [0.088, 0.021, 0.013], lightSigma: [0.04, 0.012, 0.008],
    deep: C(0x033a86), up: C(0x2f9cf0), sun: 1.2, caustic: 0.95, shafts: 1.45, ambient: 1.05, glow: 0, snow: 0.35,
    sand: [0.3, 0.3, 0.32], rock: [0.2, 0.2, 0.22],
    floor(x, s) { return fbm2(x / 60, s / 60, 3, 911) * 20; },
    cruise: 0.85, // (the set pieces slow the craft further while they run)
    subtitle: 'sailfish, marlin and dorado hunting in the blue', tempC: 27, ripple: 0.2,
  },
  grade: [1.16, 1.16, 0.12, 0.16, 0, 0.002, 0.012, 1.0, 1.0, 1.02],
  life: [0, 0],
  hud: 'open',
  // hunters and their prey everywhere: bait balls (struck by the hunters below), dorado, tuna, sailfish, flying fish
  // at the surface, rainbow runners; sharks and the marlin now and then
  table: { cover: 4, target: 16, lat: 40, list: [
    ['sardine', 4, 45], ['bcFlying', 4, 35], ['bcMahi', 4, 40], ['yellowfin', 3.5, 50], ['bcSkipjack', 3, 50], ['bcSailfish', 3, 60],
    ['rainbowRunner', 2, 70], ['bcMarlin', 0.8, 180], ['silkyShark', 1.2, 140], ['oceanicWhitetip', 0.6, 220], ['commonDolphin', 0.8, 200],
    ['pelagia', 0.8, 140], ['proc:pelagic', 1, 60],
  ],
  night: [['oceanicSquid', 3, 60], ['bcFlying', 2, 60], ['silkyShark', 1.5, 120], ['pelagia', 2, 90], ['lanternfish', 1.5, 90], ['glowSquid', 1.5, 90]] },
  hunters: ['bcSailfish', 'yellowfin', 'bcMahi'], // strike the bait balls
  bg: [11, 10, 80, 'open'],
  // open-ocean swell with the surface close overhead: lapping and the splashes of the hunt (flying fish, boils)
  audio: { fam: 'bluechase', family: { sl: 0.95, slLo: 90, slHi: 300, up: 1.6, gap: 1.5, width: 1, far: 0.7, lap: 0.5, bubD: 1.1, bubF: 1.0, curtain: 0.5, belch: 0.3 },
    profile: { song: 0.4, wash: 1.2 } },
};
