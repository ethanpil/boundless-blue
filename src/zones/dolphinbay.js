// Dolphin Playground: a bright bay of white sand ten metres deep, scattered with small coral heads, where a big school
// of spinner dolphins spends the day: pods race ahead of the camera, pairs spiral round each other, and one after the
// other they charge at the surface, spinning, leap clear and come back in a cloud of bubbles.
// Worker-safe (no 'three'). Props: props/z_brightreefs.js. Cast: creatures/packs/dolphinbay.js. Acts: scenes/dolphinbay.js.
import { fbm2, noise2, smoothstep } from '../noise.js';
import { C, sv } from '../zonekit.js';

const KEY = 'dolphinbay';

// 0..1: patch reef at (x, s): coral heads stand in islands 8-20 m across with clean sand between them. The seabed, its
// tint and the props (z_brightreefs.js cover) all read it.
export const bayPatch = (x, s) => smoothstep(0.2, 0.4, noise2(x / 27, s / 27, 961) * 0.75 + noise2(x / 9, s / 9, 962) * 0.32);

function floor(x, s, ad, g, dx) {
  // long low sand waves with a gentle lean, broken by hollows; the patch reefs stand on slight rises
  const k = 0.16 + 0.07 * sv(g, 1), dir = (sv(g, 2) - 0.5) * 0.22;
  const wave = Math.sin(s * k + x * dir + noise2(x / 28, s / 28, 963) * 3.2) * (0.22 + 0.3 * sv(g, 3));
  return fbm2(x / 44, s / 44, 3, 964) * 1.5 + wave + 0.55 * bayPatch(x, s) + smoothstep(50, 120, ad) * 3;
}
function floorTint(x, s, nn, T) {
  const p = bayPatch(x, s);
  T[6] = 1.7 - 1.4 * p; T[7] += 0.35 * p;
  // white coral sand, creamier in the hollows; rubble and turf where the coral stands
  const c = smoothstep(0.1, 0.6, fbm2(x / 13, s / 13, 2, 965)) * 0.07;
  T[0] -= c * 0.6 + 0.2 * p; T[1] -= c * 0.8 + 0.2 * p; T[2] -= c * 1.4 + 0.27 * p;
}

export const zone = {
  key: KEY,
  biome: {
    label: 'Dolphin Playground', camY: -6.2, clearance: 3.7, len: [600, 900], weight: 1.0,
    sigma: [0.088, 0.024, 0.021], lightSigma: [0.042, 0.013, 0.012],
    deep: C(0x0a80b4), up: C(0x46d8f0), sun: 1.22, caustic: 1.25, shafts: 1.15, ambient: 1.06, glow: 0, snow: 0.4,
    sand: [0.95, 0.915, 0.83], rock: [0.62, 0.57, 0.5], floor, floorTint,
    mirror: [0.42, 0.95, 1.15],
    subtitle: 'spinner dolphins over white sand', tempC: 26, ripple: 1.5,
  },
  grade: [1.16, 1.1, 0.22, 0.22, 0, 0.004, 0.007, 1.04, 1.01, 0.98],
  life: [0.25, 0.0],
  hud: 'shallows',
  // (a pod always runs ahead of the craft: ensure + ensureLead)
  table: { cover: 3, target: 13, lat: 34, spawnD: [0.35, 0.6], ensure: { N: ['spinnerPod'], S: ['spinnerPod'] }, ensureLead: [9, 15], list: [
    ['spinnerPod', 6, 22], ['spinner', 3, 40], ['bottlenose', 0.8, 160],
    ['southernRay', 2.5, 60], ['eagleRay', 2.5, 80], ['greenTurtle', 2.5, 80], ['blacktip', 1.5, 110], ['gardenEel', 2.5, 60], ['goatfish', 3, 40],
    ['jack', 1.4, 110], ['bluefinTrevally', 1.6, 90], ['silverside', 2.5, 55], ['butterfly', 2.5, 50], ['chromis', 3, 35], ['bluetang', 2, 60], ['moorish', 1.5, 70],
    ['sergeant', 3, 40], ['parrotfish', 1.5, 80], ['flounder', 1.5, 80], ['bluespotRay', 1.5, 80], ['barracuda', 0.8, 150], ['proc:sandflat', 2, 30],
  ], night: [['southernRay', 3, 50], ['reefSquid', 2.5, 60], ['octopus', 2, 70], ['spinner', 2, 60], ['whitetipNight', 2, 70], ['soldierfish', 1.5, 60], ['goatfish', 2.5, 50]],
  dusk: [['jack', 2, 80], ['bluefinTrevally', 2, 80]] },
  bg: [11, 9, 55, 'reef'],
  audio: { fam: 'shallow', profile: { shrimp: 0.5, wash: 1.3, chorus: 0.3 }, calls: { spinner: 'dolphin', spinnerPod: 'dolphin' }, plunge: ['spinner', 'spinnerPod'] },
  far(kit) {
    const { K, coral: c, rock: r } = kit;
    return { capK: 0.7, in: [9, 20], cell: 7, dens: 1.3, loD: 12, floor: 0.12, hk: 1.4, far: [K(2, c.mound, [0.8, 1.3], { ys: [0.7, 1.1] }), K(2, c.head, [1.0, 1.8])], kinds: [
      K(3, c.head, [0.7, 1.5], { n: [2, 5], cr: 4 }), K(1.5, c.bush, [0.7, 1.4], { n: [2, 4] }), K(1, c.bommie, [0.6, 1.0], { n: [1, 2] }), K(1.2, c.mound, [0.6, 1.1], { ys: [0.6, 1.0] }),
      K(0.8, c.fan, [0.8, 1.3], { sway: true, lowSkip: true }), K(1.5, r.shells, [0.8, 1.4], { n: [1, 3] }),
    ] };
  },
};
