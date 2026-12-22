// The cast of Butterflyfish Lagoon (zones/butterflylagoon.js): butterflyfish in clouds. The rest is the catalogue's own.
export default function pack(kit) {
  const { merge, C, S, SCHOOL, SHOAL, POD } = kit;
  const CLOUD = { ...SCHOOL, speed: [0.35, 0.7], zone: 'mid', eye: [-1.5, 0.3], dist: [4, 13], routes: { hold: 3, along: 2, cross: 1 } };
  const species = {
    // butter-yellow with fine orange bars and a slate patch behind the eye
    blGolden: merge(S.butterfly, { det: 0, interest: 0.95, col: C(0xffc21a, 0xffd84a, 0xf09010, 0xffc010, 0x5a6a8a, 0xffd23a), pat: [1, 9.5, 0.07], pat2: [8, 0.17, 0.035], finEdge: 0.1,
      extra: { bill: { len: 0.03, r: 0.026, y: 0.02, part: 0, blunt: 1 } }, beh: { ...CLOUD, n: [30, 80] }, size: [0.17, 0.23] }),
    // white, a golden saddle over the back and a brown face
    blPyramid: merge(S.butterfly, { det: 0, interest: 0.9, col: C(0xffc81e, 0xf6f6f0, 0xffffff, 0xffc81e, 0x8a5a2a, 0xffffff), pat: [12, -0.1, 0.42], pat2: [22, 0.17, 0.9], finEdge: 0.1, cs: [-0.15, 0.12],
      extra: { bill: { len: 0.02, r: 0.026, y: 0.02, part: 0, blunt: 1 } }, beh: { ...CLOUD, n: [50, 130] }, size: [0.12, 0.17] }),
    // orange-gold with a black mask and dark shoulder streaks
    blRaccoon: merge(S.butterfly, { interest: 0.7, col: C(0xf0a020, 0xffd060, 0x3a2408, 0xf0b030, 0x141414, 0x3a2408), pat: [2, 6, 0.16], pat2: [8, 0.12, 0.045],
      extra: { bill: { len: 0.035, r: 0.024, y: 0.02, part: 0, blunt: 1 } }, beh: { ...SHOAL, n: [6, 18], alt: [0.4, 1.8], dist: [3, 12] }, size: [0.14, 0.2] }),
    blBlacktip: merge(S.blacktip, { interest: 1.0, beh: { ...POD, n: [1, 4], speed: [0.8, 1.3], dist: [5, 18], routes: { along: 2, oncoming: 2, cross: 2 } }, size: [1.25, 1.7] }),
  };
  return {
    species,
    names: { blGolden: 'Golden butterflyfish', blPyramid: 'Pyramid butterflyfish', blRaccoon: 'Raccoon butterflyfish', blBlacktip: 'Blacktip reef shark' },
    pendingFacts: {
      blGolden: 'Golden butterflyfish live only in the Red Sea and the Gulf of Aden, often resting under table corals by day.',
      blPyramid: 'Pyramid butterflyfish feed on plankton in open water above the reef, in schools of hundreds.',
      blBlacktip: 'Blacktip reef sharks live in water so shallow that their dorsal fins break the surface.',
    },
    diel: { blGolden: 'day', blPyramid: 'day', blRaccoon: 'day' },
    noGill: ['blBlacktip'],
  };
}
