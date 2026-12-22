// Grouper Gathering: a pass through a barrier reef at spawning time. The channel lies in clear blue water between two
// slopes carpeted with coral; marbled groupers crowd its floor by the hundred, burst upward to spawn, and grey reef
// sharks that patrol the pass sweep in on them.
// Worker-safe (no 'three'). Props: props/z_brightreefs.js. Cast: creatures/packs/grouperpass.js. Acts: scenes/grouperpass.js.
import { fbm2, noise2, smoothstep } from '../noise.js';
import { C, sv, pathXAt } from '../zonekit.js';

const KEY = 'grouperpass';

// half the width of the channel floor on one side at s (world space: the floor, the cover and the cast share it)
export function passHalf(s, side) { return 7.4 + 2.0 * noise2(s / 46, side * 3.1, 1061) + 1.1 * noise2(s / 15, side * 4.7, 1062); }
// living cover 0..1: scattered heads in the channel, dense on the slopes and the terraces
export function passCover(x, s) {
  const dx = x - pathXAt(s), t = Math.abs(dx) - passHalf(s, dx < 0 ? -1 : 1);
  const n = noise2(x / 13, s / 13, 1063) + 0.45 * noise2(x / 5.5, s / 5.5, 1064);
  return Math.max(0.85 * smoothstep(0.12, 0.42, n), smoothstep(-2.2, 0.8, t) * (0.62 + 0.38 * smoothstep(-0.35, 0.1, n)));
}

function floor(x, s, ad, g, dx) {
  const side = dx < 0 ? -1 : 1, t = ad - passHalf(s, side), H = 6.2 + 1.8 * sv(g, side > 0 ? 3 : 4) + 1.2 * noise2(s / 52, side * 2.3, 1065);
  let h = fbm2(x / 17, s / 26, 3, 1066) * 0.8 + 0.4 * smoothstep(0.12, 0.42, noise2(x / 13, s / 13, 1063));
  if (t > -2.5) { // a slope of about 40 degrees with a narrow shelf half-way, then the reef terrace, falling off again far out
    const up = 0.52 * smoothstep(-1.5, 5, t) + 0.48 * smoothstep(6.2, 12, t), r = smoothstep(-1.5, 2.5, t);
    h += H * up - 3 * smoothstep(34, 80, t) + r * (0.75 * fbm2(x / 5, s / 5, 2, 1067) + 0.8 * fbm2(x / 12, s / 12, 2, 1068));
  }
  return h;
}
// linear colours: pale rubble and coralline pink between the corals of the slopes, sand and rubble streaks in the channel
function floorTint(x, s, nn, T) {
  const dx = x - pathXAt(s), t = Math.abs(dx) - passHalf(s, dx < 0 ? -1 : 1), k = smoothstep(-2, 1.5, t);
  const st = smoothstep(0.05, 0.4, fbm2(x / 3.4, s / 11, 2, 1069)) * (1 - k); // rubble swept into streaks along the current
  T[0] *= 1 - 0.3 * st; T[1] *= 1 - 0.32 * st; T[2] *= 1 - 0.28 * st; T[6] = 1.2 * (1 - k) + 0.1; T[7] += k * 0.8 + st * 0.35;
  const a = smoothstep(0, 0.4, noise2(x / 5.1, s / 5.1, 1070)), b = smoothstep(0.05, 0.4, noise2(x / 6.3 + 4.5, s / 6.3, 1071)), d = smoothstep(0.1, 0.45, noise2(x / 4.3, s / 4.3 + 6.5, 1072));
  const w = 1 - 0.75 * Math.max(a, b, d); // (living crusts: rose, blue-violet, ochre over pale rock)
  T[3] += k * (0.7 * a + 0.2 * b + 0.75 * d - T[3] * (1 - w)); T[4] += k * (0.2 * a + 0.26 * b + 0.42 * d - T[4] * (1 - w)); T[5] += k * (0.44 * a + 0.6 * b + 0.1 * d - T[5] * (1 - w));
}

export const zone = {
  key: KEY,
  biome: {
    label: 'Grouper Gathering', camY: -9.6, clearance: 3.3, len: [600, 900], weight: 1.0,
    sigma: [0.1, 0.028, 0.021], lightSigma: [0.04, 0.013, 0.011],
    deep: C(0x0b78b8), up: C(0x6cdcf6), sun: 1.27, caustic: 1.1, shafts: 1.15, ambient: 1.1, glow: 0, snow: 0.7,
    sand: [0.94, 0.9, 0.8], rock: [0.8, 0.66, 0.62], floor, floorTint, mirror: [0.5, 0.85, 1.05],
    cruise: 0.95, subtitle: 'a reef pass at spawning time', tempC: 27, ripple: 1.1,
  },
  grade: [1.18, 1.1, 0.24, 0.28, 0, 0.004, 0.008, 1.05, 1.01, 0.97],
  life: [0.4, 0.0],
  hud: 'reefs',
  table: { cover: 3.4, target: 17, lat: 20, spawnD: [0.3, 0.6], ensure: { N: ['gpGrouper'], S: ['gpGrouper'] }, ensureLead: [8, 14], list: [
    ['gpGrouper', 9, 9], ['ctpGreyReef', 4.5, 30], ['gpSnapper', 5, 25], ['ctpFusilierRun', 4, 30], ['ctpFusilier', 3, 35], ['gpConvict', 4, 35], ['napoleon', 2, 80], ['bluefinTrevally', 2, 60],
    ['butterfly', 2.5, 45], ['moorish', 2, 60], ['bannerfish', 2, 60], ['anthias', 3, 40], ['chromis', 3, 35], ['parrotfish', 2.5, 50], ['emperorAngel', 1.5, 80], ['picasso', 1.5, 70],
    ['whitetip', 1.8, 80], ['ctpBarracuda', 1.2, 120], ['eagleRay', 1.2, 130], ['greenTurtle', 1.8, 90], ['hawksbill', 1, 140], ['manta', 0.5, 300], ['proc:reef', 4, 15],
  ], night: [['whitetipNight', 4, 40], ['ctpGreyReef', 2, 50], ['soldierfish', 3, 45], ['octopus', 2, 70], ['cardinalfish', 3, 40], ['lionfish', 1.5, 90]],
  dusk: [['bluefinTrevally', 3, 50], ['ctpGreyReef', 2, 40]] },
  hunters: ['bluefinTrevally'],
  bg: [13, 9, 55, 'reef'],
  audio: { fam: 'reef', profile: { shrimp: 0.6, chorus: 0.8, song: 0.2 } },
  far(kit) {
    const { K, coral: c } = kit;
    return { capK: 0.8, in: [14, 30], cell: 6, dens: 2.4, floor: 0.3, loD: 12, maxSlope: 0.9, kinds: [K(3, c.table, [1.0, 1.8]), K(4, c.branch, [1.0, 1.7]), K(3, c.head, [0.9, 1.6]), K(3, c.bush, [0.9, 1.6]), K(1.5, c.fan, [0.9, 1.5])],
      far: [K(3, c.table, [1.4, 2.2]), K(3, c.bommie, [0.8, 1.4], { big: 2.5 }), K(2, c.mound, [1.0, 1.5], { ys: [0.8, 1.2] })] };
  },
};
