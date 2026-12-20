// Sardine Run: the South African winter sardine run. Open green-blue coastal water a few metres under the surface,
// with the seabed out of sight or barely seen 20-30 m below (low rocky ridges and sand). Huge shoals of sardines
// stream past; common dolphins herd part of a shoal up into a tight ball near the surface, and then everything
// arrives at once: copper sharks slashing up from below, Cape gannets plunging in from the air in white trails of
// bubbles, Cape fur seals darting through, now and then a Bryde's whale lunging up through what is left. The ball is
// eaten down and breaks up, and a new one is driven up a little further on.
// Worker-safe (no 'three'). No hero props (open water); a sparse far field of reef rock on the seabed below.
// Cast: creatures/packs/sardinerun.js; the bait-ball action: creatures/scenes/sardinerun.js.
import { fbm2, ridge2, smoothstep } from '../noise.js';
import { C, sv } from '../zonekit.js';

const KEY = 'sardinerun';

// The seabed, as a floor() value over pathY - clearance: sand swells and low reef ridges, more of them to one side,
// nothing reaching within ~14 m of the route's height
function floor(x, s, ad, g, dx) {
  const side = sv(g, 1) < 0.5 ? -1 : 1, u = (dx || 0) * side;
  let h = fbm2(x / 40, s / 40, 3, 931) * 2.2;
  const rk = smoothstep(0.05, 0.45, fbm2(x / 34, s / 34, 2, 932) + 0.25 * smoothstep(0, 40, u) - 0.15);
  if (rk > 0) h += rk * (1.6 + 2.2 * ridge2(x / 9, s / 9, 3, 933) + 1.4 * fbm2(x / 5, s / 5, 2, 934));
  h += 3.5 * smoothstep(20, 90, u) * (0.6 + 0.4 * sv(g, 2)); // the shore side climbs a little
  return Math.min(h, 7);
}
// linear colours: dark encrusted reef rock with red and pink patches on the ridges
function floorTint(x, s, nn, T, g) {
  const rk = smoothstep(0.05, 0.45, fbm2(x / 34, s / 34, 2, 932) - 0.15);
  if (rk <= 0) return;
  const p = fbm2(x / 4.5, s / 4.5, 2, 935);
  let r = 0.06, gg = 0.055, b = 0.05;
  const red = smoothstep(0.05, 0.4, p) * 0.7, pk = smoothstep(0.2, 0.55, -p) * 0.5;
  r += (0.3 - r) * red; gg += (0.06 - gg) * red; b += (0.05 - b) * red;
  r += (0.34 - r) * pk; gg += (0.16 - gg) * pk; b += (0.2 - b) * pk;
  T[3] = r; T[4] = gg; T[5] = b; T[7] = 0.85 * rk; T[6] = 1 - rk;
}

export const zone = {
  key: KEY,
  biome: {
    label: 'Sardine Run', camY: -7, clearance: 22, len: [700, 1000], weight: 0.9,
    // plankton-rich green-blue water: about 25-35 m of visibility, the sun bright through the top metres
    sigma: [0.13, 0.05, 0.058], lightSigma: [0.052, 0.02, 0.026],
    deep: C(0x1b6470), up: C(0x8fd6cc), sun: 1.25, caustic: 0.9, shafts: 1.3, ambient: 1.1, glow: 0, snow: 1.1,
    sand: [0.62, 0.58, 0.48], rock: [0.3, 0.27, 0.25], floor, floorTint,
    subtitle: 'dolphins, sharks and gannets on the bait balls', tempC: 19, ripple: 0.35,
  },
  grade: [1.16, 1.14, 0.16, 0.22, 0, 0.003, 0.01, 1.04, 1.01, 0.97],
  life: [0.15, 0.5],
  hud: 'open',
  // the streaming shoals and the passers-by; the bait-ball action itself is the scene (creatures/scenes/sardinerun.js),
  // which brings its own dolphins, sharks, gannets, seals and whales. Gannets are never table rows.
  // (no table bait balls: the scene makes them, and two of the table's took a third of the medium budget)
  // `ensure` keeps a streaming shoal of the run ahead at all times; shad and dusky sharks are rare passers-by (as
  // common rows their schools crowded the lens between episodes)
  table: { cover: 6, target: 22, lat: 34, ensure: { N: ['srSardineRun'], S: ['srSardineRun'] }, list: [
    ['srSardineRun', 10, 6], ['srDolphin', 7, 16], ['srCopper', 4.5, 24], ['srFurSeal', 3.5, 35],
    ['srShad', 0.8, 120], ['srBrydes', 0.8, 220], ['humpback', 0.5, 300], ['srDusky', 0.5, 160],
  ], night: [
    ['srSardineRun', 5, 20], ['srCopper', 3, 40], ['srDusky', 1.5, 70], ['combJelly', 1.2, 90],
  ], dusk: [['srDolphin', 3, 40], ['srCopper', 2, 60]] },
  hunters: ['srDolphin', 'srCopper', 'srFurSeal'], // strike the table's own bait balls too
  playful: ['srDolphin', 'srFurSeal'],
  bg: [12, 10, 60, 'open'],
  // open coastal water: a wide rumble with a little lapping overhead, plenty of bubbles; dolphins whistle (the
  // short-beaked common dolphin's voice: the same species), the birds' plunges splash from above
  audio: { fam: 'sardinerun', family: { sl: 0.95, slLo: 90, slHi: 280, up: 1.7, gap: 1.6, width: 0.95, far: 0.6, lap: 0.35, swell: 0.3, bubD: 1.15, bubF: 1.0, curtain: 0.45, belch: 0.3 },
    profile: { song: 0.5, wash: 1.15 }, calls: { srDolphin: 'dolphin' }, plunge: ['srDolphin', 'srFurSeal', 'srGannet'] },
  // far field: low reef rock on the seabed far below (it reads only as dark patches through the green)
  far: (k) => {
    const rt = k.tinted([[0.3, 0.26, 0.24], [0.26, 0.22, 0.22], [0.36, 0.24, 0.22]], 0.1), r = k.rock, K = k.K;
    return { capK: 0.45, in: [10, 24], cell: 10, dens: 0.7, floor: 0.2, maxSlope: 0.5,
      kinds: [K(3, r.outcrop, [1.0, 2.0], { tint: rt }), K(2, r.pile, [1.0, 2.0], { tint: rt }), K(1.5, r.algae, [0.8, 1.4], { n: [2, 4] })] };
  },
};
