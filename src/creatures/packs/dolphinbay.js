// The Dolphin Playground's cast (zones/dolphinbay.js): spinner dolphins, slender, with a long thin beak, a tall upright
// fin and three tones of grey laid along the body. Everything else there is the catalogue's own.
export default function pack(kit) {
  const { merge, C, ST, POD, S } = kit;
  const spinner = merge(S.bottlenose, {
    // (beak 0-0.085, a low melon, the deepest point well forward, a long slim tail stock)
    body: ST([0, 0.02, 0.05, 0.085, 0.112, 0.145, 0.2, 0.3, 0.42, 0.55, 0.68, 0.78, 0.86, 0.9],
      [0, 0.008, 0.011, 0.016, 0.04, 0.058, 0.074, 0.086, 0.084, 0.069, 0.045, 0.027, 0.017, 0],
      [0, 0.008, 0.012, 0.018, 0.028, 0.041, 0.058, 0.073, 0.072, 0.056, 0.033, 0.018, 0.012, 0],
      [0, 0.0095, 0.0135, 0.019, 0.034, 0.047, 0.062, 0.072, 0.069, 0.053, 0.031, 0.015, 0.008, 0],
      [-0.014, -0.013, -0.012, -0.009, -0.002, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    fins: { dorsal: [{ t0: 0.42, t1: 0.545, h: 0.105, shape: 'shark', sweep: 0.72, thick: 0.07 }], flip: { t: 0.215, h: 0.125 }, caudal: { size: 0.12 } },
    eye: { t: 0.128, r: 0.0062 },
    face: { mouth: [0.002, 0.108, 0.05, -0.3, 0.2] },
    // dark cape, pearl-grey flank stripe, white belly
    col: C(0x39424d, 0xf4f5f3, 0x98a5b1, 0x323a44, 0x39424d), pat: [12, -0.1, 0.24], pat2: [0, 1, 0], cs: [-0.36, 0.12], scars: 0.2, rough: 0.46, sheen: 0.26,
    beh: { ...POD, n: [4, 7], speed: [2.2, 3.4], zone: 'mid', dist: [5, 16], routes: { cross: 2, oncoming: 2, escort: 2, overtake: 2 } },
    size: [1.7, 2.1], hl: true, interest: 1.0, swarm: 2,
  });
  return {
    species: {
      spinner,
      // the big pods: the same animal, a lighter build (a dozen or two at once)
      spinnerPod: merge(spinner, { det: 1, beh: { n: [10, 20], dist: [6, 20], routes: { along: 2, oncoming: 2, overtake: 2, cross: 1 } }, interest: 0.95 }),
    },
    names: { spinner: 'Spinner dolphin', spinnerPod: 'Spinner dolphins' },
    pendingFacts: {
      spinner: 'Spinner dolphins leap from the water and turn several times along their length before they fall back.',
      spinnerPod: 'Spinner dolphins rest in shallow sandy bays by day and hunt offshore at night.',
    },
    turn: [['spinner spinnerPod', [2.0, 1.4, 1.2, 0.7]]],
    noGill: ['spinner', 'spinnerPod'],
  };
}
