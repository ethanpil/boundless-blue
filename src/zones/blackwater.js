// Blackwater Drift: open ocean with no floor in sight, a quarter of a kilometre down in the twilight layer where the
// nightly vertical migration gathers. Black water, the craft's lamps, and a slow parade of small glassy drifters
// passing close to the lens: larval fish, salps, pelagic snails, comb jellies; now and then a pyrosome, a paper
// nautilus or a blanket octopus. Dark by depth, so it looks the same at any hour.
// Worker-safe (no 'three'). Props: props/z_blackwater.js. Cast: creatures/packs/blackwater.js.
import { fbm2 } from '../noise.js';
import { C } from '../zonekit.js';

export const zone = {
  key: 'blackwater',
  biome: {
    label: 'Blackwater Drift', camY: -40, clearance: 260, len: [320, 480], weight: 0.8,
    // The lamps reach about 12 m, and the animals' own light carries to 30-40 m. Not as clear as the open ocean is:
    // the creature director sets new groups down at the fog distance (3 / the smallest sigma, at least 70 m), and
    // at this zone's slow drift anything set down further off than that takes minutes to arrive.
    sigma: [0.085, 0.05, 0.045], lightSigma: [0.05, 0.02, 0.015],
    deep: C(0x000408), up: C(0x04182e), sun: 0.06, caustic: 0, shafts: 0, ambient: 0.3, glow: 0.9, snow: 1.6,
    sand: [0.3, 0.3, 0.32], rock: [0.2, 0.2, 0.22],
    floor(x, s) { return fbm2(x / 60, s / 60, 3, 811) * 20; },
    zoom: 1.6,    // a longer lens: the drifters are a few centimetres long, and blackwater footage is shot close
    cruise: 0.45, // a slow drift (about 1 m/s; the zone is short to match): the parade is small and close, and lingers in the beams
    lenAhead: 360, // picked from the deck or started in, the zone lasts about five minutes
    subtitle: 'the drifting night life of the open sea, in the lamps', tempC: 12, ripple: 0.15,
  },
  grade: [1.1, 1.2, 0, 0.25, 0, 0.001, 0.003, 1.0, 1.0, 1.0],
  life: [0, 0],
  hud: 'open',
  depthOffset: 210,
  deep: true,
  // The first rows are swarms that stay around the camera for the whole zone (beh.recycle: one group each, set down
  // again ahead as they fall behind), so there are always several small things in the beams; then drifters met along
  // the way; then the few big ones (the blanket octopus is highlight-class, the pyrosome by its size).
  table: { cover: 3.5, target: 20, lat: 20, list: [
    ['bwComb', 4, 25], ['seaButterfly', 4, 25], ['bwAngel', 3, 30], ['salp', 4, 25], ['tomopteris', 3.5, 30], ['larvalFlounder', 4, 25],
    ['leptocephalus', 3.5, 30], ['phronima', 3, 30], ['sinker', 2.5, 30],
    ['lanternfish', 3, 50], ['hatchetfish', 2.5, 60], ['glowSquid', 2, 70], ['glassSquid', 1.5, 90], ['salpChain', 2.5, 60], ['venusGirdle', 2.2, 70],
    ['larvacean', 1.8, 90], ['ribbonfish', 1.8, 80], ['paperNautilus', 2, 80], ['pelagia', 1.5, 90], ['atolla', 1, 120], ['siphonophore', 1, 150],
    ['pyrosome', 1.8, 140], ['blanketOctopus', 1.4, 200], ['oceanicSquid', 1, 150],
  ],
  // the migrators come up in numbers after dark
  night: [['lanternfish', 3, 40], ['hatchetfish', 2, 50], ['glowSquid', 1.5, 60]] },
  bg: [8, 8, 36, 'deep'],
  audio: { fam: 'deep', profile: { hum: 0.4, song: 0.4 } },
};
