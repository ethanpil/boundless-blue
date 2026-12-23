// The cast of Parrotfish Parade (zones/parrotreef.js): bumphead parrotfish the size of a small child, surgeonfish in
// swarms, and parrotfish in every colour. The rest is the catalogue's own.
export default function pack(kit) {
  const { merge, fish, C, S, SHOAL, SCHOOL } = kit;
  // a deep, heavy body, a blunt upright forehead with a great bump, a wide tail; slate-green with a rosy face
  const bumphead = fish({
    face: { mouth: [0.004, 0.035, -0.62, -0.66, 0.02], beak: { t: 0.012, v: -0.62, w: 0.032, h: 0.03, d: 0.016 }, w: 0.0014 },
    det: 2,
    body: { depth: 0.4, width: 0.5, tm: 0.34, nose: 0.34, tail: 1.25, ped: 0.15, tEnd: 0.84, bumps: [['t', 0.045, 0.05, 0.62], ['t', 0.1, 0.05, 0.3]] },
    fins: { dorsal: [{ t0: 0.28, t1: 0.78, h: 0.055, shape: 'long' }], anal: [{ t0: 0.56, t1: 0.78, h: 0.055, shape: 'long' }], caudal: { shape: 'rounded', size: 0.2 }, pect: { h: 0.15 } },
    col: C(0x5fae98, 0xa4d8bc, 0x3f887c, 0x56a4a4, 0xf4b09c, 0x4a9498), pat: [4, 30, 0.12], pat2: [22, 0.1, 0.55], cs: [-0.3, 0.2], sheen: 0.16, rough: 0.66, scars: 0.35,
    eye: { r: 0.011 },
    beh: { kind: 'solo', n: [1, 1], speed: [0.9, 1.5], zone: 'mid', dist: [4, 14] }, size: [1.0, 1.25], hl: true, interest: 1.1,
  });
  const species = {
    bumphead,
    bumpheadHerd: merge(bumphead, { det: 1, interest: 0.95, beh: { ...SCHOOL, n: [9, 20], speed: [0.9, 1.3], zone: 'mid', eye: [-1.5, -0.8], dist: [5, 15], routes: { along: 2, oncoming: 2, cross: 2 } }, size: [0.85, 1.2] }),
    // powder blue tangs and convict tangs in grazing swarms
    ppPowder: merge(S.powderTang, { det: 0, interest: 0.8, beh: { ...SCHOOL, n: [40, 90], speed: [0.8, 1.3], zone: 'mid', eye: [-1.4, 0.2], dist: [4, 16], routes: { cross: 3, oncoming: 1, along: 1 } }, size: [0.17, 0.23] }),
    ppConvict: merge(S.bluetang, { det: 0, interest: 0.8, col: C(0xe8e070, 0xf6f4e4, 0x1a1a1c, 0xe6e09a), pat: [1, 5.4, 0.13], pat2: [0, 1, 0], finEdge: 0.2,
      beh: { ...SCHOOL, n: [40, 90], speed: [0.8, 1.3], zone: 'mid', eye: [-1.4, 0.2], dist: [4, 16], routes: { cross: 3, oncoming: 1, along: 1 } }, size: [0.15, 0.2] }),
    // terminal-phase parrotfish: turquoise with rose scale edges; the morphs below are violet, coral pink and gold-green
    ppParrot: merge(S.parrotfish, { interest: 0.75, col: C(0x12c4b4, 0x6ae6cc, 0xff86b8, 0x2aa4e8, 0xffb04a, 0xff6ab8), pat: [4, 26, 0.26], pat2: [22, 0.12, 0.6],
      beh: { ...SHOAL, n: [4, 9], alt: [0.4, 1.8], dist: [3, 14] }, size: [0.36, 0.58] }),
  };
  return {
    species,
    names: { bumphead: 'Bumphead parrotfish', bumpheadHerd: 'Bumphead parrotfish', ppPowder: 'Powder blue tang', ppConvict: 'Convict tang', ppParrot: 'Parrotfish' },
    facts: {
      bumphead: 'Male bumphead parrotfish ram each other head to head. No other parrotfish grows larger.',
      bumpheadHerd: 'Male bumphead parrotfish ram each other head to head. No other parrotfish grows larger.',
      ppConvict: 'Convict tangs feed in large schools that overwhelm the damselfish guarding their patches of algae.',
    },
    diel: { bumphead: 'day', bumpheadHerd: 'day', ppPowder: 'day', ppConvict: 'day', ppParrot: 'day' },
    turn: [['bumphead bumpheadHerd', [1.8, 0.7, 0.4, 0.4]]],
    morphs: { ppParrot: [{ p: 0.28, col: { d: 0x7a4ae0, b: 0xc89af6, p: 0x3ad8d0, f: 0x5a3ad0, p2: 0xffc04a } }, { p: 0.24, col: { d: 0xf0708a, b: 0xffb6a0, p: 0xb83a60, f: 0xf09a50, p2: 0xffe08a } }, { p: 0.2, col: { d: 0x8ad03a, b: 0xe6f08a, p: 0x2a9ad0, f: 0x3ab0c0, p2: 0xff8ac8 } }] },
  };
}
