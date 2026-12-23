// Species pack: 25 animals the catalogue lacked, added to the zones they fit. About half are drawn with real models
// (modellist.js; the body plans here are what shows until a model has loaded, or with ?models=0), the rest are body plans.
export default function pack(kit) {
  const { merge, fish, C, ST, SHARK, EEL, CETACEAN, WALKER, SOLO, CRUISE, POD, GIANT, HOVER, S } = kit;
  const flat = { n: 2.0, nb: 3, thinW: 0.05, thinB: 0.25 }; // a ray-like underside

  const species = {
    // ---- mammals and turtles ----
    walrus: merge(S.harbourSeal, {
      body: ST([0, 0.02, 0.05, 0.09, 0.14, 0.2, 0.3, 0.42, 0.56, 0.7, 0.8, 0.86, 0.88],
        [0, 0.05, 0.068, 0.075, 0.08, 0.1, 0.145, 0.165, 0.15, 0.1, 0.05, 0.025, 0],
        [0, 0.045, 0.055, 0.06, 0.075, 0.1, 0.145, 0.165, 0.145, 0.09, 0.045, 0.025, 0],
        [0, 0.055, 0.07, 0.072, 0.082, 0.11, 0.155, 0.175, 0.155, 0.1, 0.05, 0.03, 0]),
      extra: { tusks: { t: 0.035, len: 0.2, r: 0.011 } }, face: { whisk: { n: 9, t: 0.02, v: -0.1, len: 0.05 } },
      col: C(0x8a6248, 0xa87c60, 0x5c3c2c, 0x7a5642, 0, 0xf2ead8), pat: [6, 6, 0.6], pat2: [0, 1, 0], sheen: 0.1, rough: 0.7,
      mot: { amp: 0.085, beat: 0.7 }, beh: { ...POD, n: [2, 4], speed: [0.9, 1.6], zone: 'mid', dist: [8, 22] }, size: [2.8, 3.5], hl: true, interest: 0.95, hemi: 'N',
    }),
    leatherback: merge(S.greenTurtle, {
      col: C(0x20262c, 0x8c8e90, 0xd8dcdc, 0x23292f, 0, 0x2a3036), pat: [3, 30, 0.22], pat2: [0, 1, 0], sheen: 0.12, rough: 0.6,
      beh: { ...GIANT, speed: [0.7, 1.2], dist: [8, 26] }, size: [1.7, 2.1], hl: true, interest: 0.95,
    }),
    minke: merge(S.humpback, {
      fins: { dorsal: [{ t0: 0.6, t1: 0.67, h: 0.05, shape: 'falcate', sweep: 0.8 }], flip: { h: 0.13, shape: 'wing' } },
      col: C(0x2e343a, 0xdfe3e4, 0xe8ecec, 0x30363c), pat: [16, 28, 0], pat2: [0, 1, 0], beh: { ...GIANT, speed: [1.4, 2.4], dist: [14, 40] }, size: [7, 8.5], hl: true,
    }),
    grayWhale: merge(S.humpback, {
      fins: { dorsal: [{ t0: 0.64, t1: 0.7, h: 0.018, shape: 'hump', sweep: 0.5 }], flip: { h: 0.15, shape: 'paddle' } },
      col: C(0x6a7074, 0x7e8488, 0xd4d6d0, 0x62686c), pat: [6, 9, 0.6], pat2: [3, 16, 0.24], sheen: 0.1, beh: { ...GIANT, speed: [1.0, 1.7], dist: [16, 40] }, size: [11, 13], hl: true,
    }),
    rightWhale: merge(S.bowhead, { col: C(0x24262a, 0x2c2e32, 0xd8d2c0, 0x202226), hemi: undefined, beh: { ...GIANT, speed: [0.9, 1.5], dist: [18, 44] }, size: [13, 15], hl: true }),
    // ---- sharks and their relatives ----
    mako: merge(SHARK, {
      body: { depth: 0.18, width: 0.9, nose: 1.2, ped: 0.13, pedW: 0.3 }, fins: { caudal: { shape: 'lunate', size: 0.25, tilt: 0.08 } }, eye: { r: 0.012 },
      col: C(0x24456e, 0xf0f2f2, 0x2c5078, 0x274a72), pat: [0, 1, 0], pat2: [24, 0.2, 0], cs: [-0.05, 0.12], sheen: 0.4,
      mot: { amp: 0.045, waves: 0.75, beat: 1.4 }, beh: { ...CRUISE, speed: [1.6, 2.8], dist: [7, 26] }, size: [2.4, 3.2], hl: true, interest: 0.95,
    }),
    goblinShark: merge(SHARK, {
      body: { depth: 0.15, nose: 1.4, ped: 0.22 }, extra: { bill: { len: 0.1, r: 0.03, y: 0.02, part: 0, blunt: true } },
      fins: { dorsal: [{ t0: 0.38, t1: 0.46, h: 0.05, shape: 'round', sweep: 0.5 }, { t0: 0.58, t1: 0.65, h: 0.05, shape: 'round', sweep: 0.5 }], caudal: { shape: 'hetero', size: 0.28, tilt: -0.1 } },
      col: C(0xc89a98, 0xe0c0ba, 0xa07078, 0x9a6a72), pat: [6, 5, 0.6], pat2: [24, 0.2, 0], cs: [-0.4, 0.3], sheen: 0.12, eye: { r: 0.006 },
      mot: { amp: 0.06, beat: 0.6 }, beh: { ...GIANT, speed: [0.4, 0.7], zone: 'floor', alt: [2, 6], dist: [6, 16] }, size: [2.6, 3.4], hl: true, interest: 0.95,
    }),
    sixgill: merge(SHARK, {
      body: { depth: 0.18, width: 1.0, nose: 0.6, tm: 0.3, ped: 0.2 },
      fins: { dorsal: [{ t0: 0.6, t1: 0.67, h: 0.055, shape: 'round', sweep: 0.6 }], caudal: { shape: 'hetero', size: 0.25, tilt: -0.32 }, pect: { h: 0.15 } },
      eye: { t: 0.055, v: 0.25, r: 0.012 }, iris: 1,
      col: C(0x5c5850, 0x8c887c, 0xa8a698, 0x524e46, 0x7cf0b8, 0xb8d8c8), pat: [6, 9, 0.68], pat2: [24, 0.17, 0], cs: [-0.5, 0.3], sheen: 0.1, rough: 0.8,
      mot: { amp: 0.06, beat: 0.55 }, beh: { ...GIANT, speed: [0.45, 0.8], zone: 'floor', alt: [1.5, 5], dist: [6, 16] }, size: [3.2, 4.4], hl: true, interest: 0.95,
    }),
    wobbegong: merge(S.nurseShark, {
      body: { ...ST([0, 0.015, 0.05, 0.1, 0.16, 0.22, 0.3, 0.4, 0.52, 0.64, 0.74, 0.82, 0.88],
        [0.012, 0.024, 0.036, 0.046, 0.054, 0.058, 0.056, 0.05, 0.042, 0.032, 0.024, 0.016, 0],
        [0.008, 0.012, 0.014, 0.016, 0.018, 0.02, 0.02, 0.02, 0.018, 0.015, 0.012, 0.009, 0],
        [0.07, 0.105, 0.135, 0.15, 0.145, 0.13, 0.105, 0.085, 0.066, 0.046, 0.032, 0.02, 0]), ...flat },
      fins: { dorsal: [{ t0: 0.52, t1: 0.6, h: 0.055, shape: 'round', sweep: 0.5 }, { t0: 0.64, t1: 0.71, h: 0.05, shape: 'round', sweep: 0.5 }], anal: null,
        pect: { t: 0.24, span: 0.09, a: -0.9, aSpan: 0, h: 0.13, dip: 0.12, sweep: 0.5, shape: 'paddle', thick: 0.05 }, pelv: { t: 0.44, span: 0.07, a: -0.9, h: 0.08, dip: 0.12, sweep: 0.5, shape: 'paddle' },
        caudal: { shape: 'hetero', size: 0.18, tilt: -0.3 } },
      extra: { barbels: null, fringe: { n: 34, t0: 0.012, t1: 0.17, len: 0.045 } }, eye: { t: 0.085, v: 0.75, r: 0.006, axis: [0.6, 1, 0.2] },
      col: C(0xb49a6c, 0xe4d8b8, 0x4c3a24, 0xa88c5e, 0xf0e4c4), pat: [31, 20, 0.5], pat2: [6, 7, 0.62], cs: [-1.2, 0.3], sheen: 0.05, rough: 0.8,
      beh: { kind: 'rest', n: [1, 1], spread: 3, lift: [2.6, 3.4], speed: [0.3, 0.6] }, size: [1.1, 1.5], interest: 0.9,
    }),
    sawfish: merge(S.guitarfish, {
      body: { ...ST([0, 0.02, 0.05, 0.1, 0.16, 0.22, 0.3, 0.4, 0.52, 0.64, 0.76, 0.84, 0.88],
        [0.01, 0.018, 0.026, 0.034, 0.042, 0.048, 0.052, 0.052, 0.046, 0.036, 0.026, 0.018, 0],
        [0.006, 0.01, 0.014, 0.018, 0.022, 0.026, 0.028, 0.028, 0.026, 0.022, 0.017, 0.012, 0],
        [0.03, 0.05, 0.07, 0.085, 0.095, 0.1, 0.095, 0.08, 0.062, 0.045, 0.03, 0.02, 0]), ...flat },
      fins: { dorsal: [{ t0: 0.42, t1: 0.51, h: 0.085, shape: 'shark', sweep: 0.6 }, { t0: 0.68, t1: 0.76, h: 0.08, shape: 'shark', sweep: 0.6 }],
        pect: { t: 0.16, span: 0.2, a: -0.5, aSpan: 0, h: 0.12, dip: 0.06, sweep: 0.75, shape: 'tri', thick: 0.05 }, pelv: { t: 0.48, span: 0.09, a: -0.6, h: 0.07, dip: 0.06, sweep: 0.8, shape: 'tri' }, caudal: { shape: 'hetero', size: 0.18, tilt: 0.1 } },
      extra: { saw: { len: 0.3, w: 0.026, n: 19, tooth: 0.026 } }, eye: { t: 0.085, v: 0.8, r: 0.007, axis: [0.6, 1, 0.2] },
      col: C(0x8a7a5a, 0xefe8d6, 0x6a5c40, 0x7e6e4e), pat: [25, 40, 0.75], pat2: [0, 1, 0], cs: [0, 0.8], sheen: 0.1, rough: 0.7,
      beh: { ...SOLO, speed: [0.35, 0.7], alt: [0.35, 1.0], dist: [3.5, 12] }, size: [2.6, 3.8], hl: true, interest: 0.95,
    }),
    // ---- fish ----
    swordfish: merge(S.sailfish, {
      fins: { dorsal: [{ t0: 0.17, t1: 0.27, h: 0.17, shape: 'falcate', sweep: 0.5 }], pelv: null }, extra: { bill: { len: 0.4, r: 0.011 } }, eye: { r: 0.02 },
      body: { depth: 0.15 }, col: C(0x4a4650, 0xc8c4c4, 0x5a5660, 0x3e3a44), pat: [0, 1, 0], sheen: 0.5, beh: { ...CRUISE, n: [1, 2], speed: [1.4, 2.4], dist: [7, 24] }, size: [2.4, 3.2], hl: true,
    }),
    mandarinfish: fish({
      det: 2, // (small, and only ever seen close)
      body: { depth: 0.26, width: 0.75, tm: 0.24, nose: 0.5, tail: 1.2, ped: 0.12, nb: 2.6 },
      fins: { dorsal: [{ t0: 0.2, t1: 0.3, h: 0.17, shape: 'sail', sweep: 0.3 }, { t0: 0.38, t1: 0.7, h: 0.14, shape: 'round', sweep: 0.4 }], anal: [{ t0: 0.46, t1: 0.7, h: 0.09, shape: 'round' }],
        pect: { t: 0.26, h: 0.13, shape: 'round', dip: 0.2, sweep: 0.9 }, pelv: { t: 0.2, span: 0.05, a: -1.0, h: 0.2, dip: 0.6, sweep: 0.9, shape: 'paddle' }, caudal: { shape: 'rounded', size: 0.22 } },
      col: C(0x1a5ae0, 0x28b0a8, 0xff6a14, 0xf07a18, 0x1450d8, 0xff3a10), pat: [31, 13, 0.52], pat2: [28, -0.55, 0], cs: [-0.7, 0.2], eye: { t: 0.12, v: 0.75, r: 0.034 }, iris: 1, finEdge: 0.9, sheen: 0.12, rough: 0.5,
      mot: { amp: 0.02, beat: 1.2, idle: 0.6 }, beh: { ...HOVER, n: [2, 4], alt: [0.04, 0.2], low: 0.06, spread: 1.6, speed: [0.04, 0.12] }, size: [0.07, 0.1], interest: 0.8,
    }),
    ribbonEel: merge(EEL, {
      body: { depth: 0.024, width: 0.5, tm: 0.1, nose: 0.6, ped: 0.4, segL: 2 },
      fins: { dorsal: [{ t0: 0.04, t1: 0.99, h: 0.022, shape: 'long', sweep: 0.1 }], anal: [{ t0: 0.3, t1: 0.99, h: 0.007, shape: 'long' }], pect: null },
      col: C(0x1448e0, 0x1a58f0, 0xffd21a, 0xffd820), pat: [22, 0.018, 0], pat2: [28, -0.86, 0], cs: [-2, 0], eye: { t: 0.022, r: 0.0042 }, gill: false, sheen: 0.2, rough: 0.4, finEdge: 0.6,
      mot: { mode: 8, amp: 0.05, waves: 1.1 }, beh: { kind: 'peek', n: [1, 2] }, size: [0.8, 1.2], interest: 0.85,
    }),
    wolfEel: merge(EEL, {
      body: { depth: 0.08, width: 0.72, tm: 0.08, nose: 0.35, tail: 0.75, bumps: [['a', 0.07, 0.03, 0.3], ['w', 0.075, 0.03, 0.25]] }, fins: { pect: { t: 0.13, h: 0.06, shape: 'round', dip: 0.5, sweep: 0.7 }, dorsal: [{ t0: 0.12, t1: 0.99, h: 0.03, shape: 'long' }] },
      col: C(0x8a8e94, 0xb0b2b4, 0x2a2c30, 0x7a7e84), pat: [26, 34, 0.4], pat2: [6, 9, 0.62], cs: [-0.6, 0.2], eye: { t: 0.03, r: 0.0065, v: 0.6 }, sheen: 0.12, rough: 0.55,
      mot: { mode: 8, amp: 0.03, waves: 0.6 }, beh: { kind: 'peek', n: [1, 2] }, size: [1.5, 2.1], interest: 0.8,
    }),
    stonefish: merge(S.giantFrogfish, {
      rod: null, mouth: 0.02,
      body: { depth: 0.4, width: 1.05, tm: 0.3, nose: 0.35, tail: 1.1, ped: 0.13, n: 2, nb: 3.2, snout: 0.35, bumps: [['a', 0.16, 0.06, 0.2], ['t', 0.3, 0.05, 0.22], ['t', 0.13, 0.03, 0.2], ['w', 0.24, 0.08, 0.2], ['t', 0.5, 0.05, 0.12]] },
      fins: { dorsal: [{ t0: 0.24, t1: 0.74, h: 0.08, shape: 'spiny', spikes: 12, sweep: 0.3 }], pect: { t: 0.24, span: 0.14, a: -0.95, h: 0.2, dip: 0.35, sweep: 0.35, shape: 'paddle', thick: 0.08 }, pelv: null },
      extra: { tassels: { n: 16, len: 0.03 } }, eye: { t: 0.12, v: 0.85, r: 0.012 },
      col: C(0x6a5a48, 0x685a48, 0x54382e, 0x5e4e3e, 0x8a7a60, 0x2a2018), pat: [6, 6, 0.52], pat2: [6, 15, 0.62], cs: [-2, 0], sheen: 0.02, rough: 0.9, size: [0.26, 0.36], interest: 0.75,
    }),
    coelacanth: fish({
      det: 2,
      body: { depth: 0.26, width: 0.55, tm: 0.36, nose: 0.75, tail: 1.1, ped: 0.32, tEnd: 0.84, snout: 0.1 },
      fins: { dorsal: [{ t0: 0.34, t1: 0.44, h: 0.13, shape: 'spiny', spikes: 7, sweep: 0.4 }, { t0: 0.6, t1: 0.66, h: 0.12, shape: 'paddle', sweep: 0.9 }], anal: [{ t0: 0.62, t1: 0.68, h: 0.12, shape: 'paddle', sweep: 0.9 }],
        pect: { t: 0.27, span: 0.04, a: -0.5, h: 0.17, dip: 0.6, sweep: 1.0, shape: 'paddle', thick: 0.1 }, pelv: { t: 0.5, span: 0.04, a: -1.1, h: 0.13, dip: 0.9, sweep: 0.9, shape: 'paddle', thick: 0.1 }, caudal: { shape: 'rounded', size: 0.2 } },
      col: C(0x2c4668, 0x3c5674, 0xd0d8dc, 0x263e5c, 0xa8f0d0), pat: [35, 30, 0.22], pat2: [3, 26, 0.16], cs: [-0.7, 0.2], eye: { t: 0.1, v: 0.35, r: 0.02 }, iris: 1, sheen: 0.12, rough: 0.7,
      mot: { amp: 0.018, beat: 0.6, idle: 0.7 }, beh: { ...HOVER, n: [1, 2], zone: 'floor', alt: [0.8, 3], spread: 3, speed: [0.1, 0.25] }, size: [1.3, 1.7], hl: true, interest: 1,
    }),
    gulperEel: merge(EEL, {
      det: 1,
      body: ST([0, 0.02, 0.05, 0.09, 0.14, 0.19, 0.23, 0.27, 0.35, 0.5, 0.7, 0.88, 1.0],
        [0.01, 0.018, 0.024, 0.026, 0.026, 0.024, 0.02, 0.017, 0.014, 0.01, 0.006, 0.003, 0],
        [0.012, 0.03, 0.06, 0.085, 0.085, 0.06, 0.03, 0.018, 0.013, 0.009, 0.005, 0.003, 0],
        [0.03, 0.05, 0.062, 0.062, 0.052, 0.036, 0.022, 0.015, 0.011, 0.008, 0.005, 0.003, 0]),
      fins: { dorsal: [{ t0: 0.28, t1: 0.97, h: 0.012, shape: 'long' }], anal: [{ t0: 0.34, t1: 0.97, h: 0.01, shape: 'long' }], pect: { t: 0.25, h: 0.015 }, caudal: null },
      extra: { gape: { t: 0.03, w: 0.94, h: 0.95, d: 0.012 }, tailLight: { r: 0.006 } }, eye: { t: 0.018, v: 0.75, r: 0.0045 },
      col: C(0x14120f, 0x1a1713, 0x2a241e, 0x15130f, 0, 0x4a2e2a), pat: [0, 1, 0], cs: [-2, 0], glow: 0.9, sheen: 0.15, rough: 0.5, gill: false,
      mot: { amp: 0.07, waves: 1.4, c0: 0.15, beat: 0.8, idle: 0.8 }, beh: { ...HOVER, n: [1, 1], zone: 'mid', speed: [0.12, 0.3] }, size: [0.7, 1.0], interest: 0.9,
    }),
    // ---- octopuses and a cuttlefish ----
    blueRinged: merge(S.octopus, { col: C(0xc8a048, 0xe8cc88, 0x2090ff, 0xd8b058, 0x60c0ff), pat: [26, 12, 0.4], pat2: [0, 1, 0], size: [0.16, 0.22], interest: 0.9, beh: { n: [1, 1], spread: 2 } }),
    giantPacificOcto: merge(S.octopus, { col: C(0x9a3020, 0xc86a50, 0x5a1810, 0xb04a34), size: [2.2, 3.2], hl: true, interest: 1, beh: { n: [1, 1], lift: [1.8, 2.8] } }),
    mimicOctopus: merge(S.octopus, { col: C(0x5a3420, 0x8a5c40, 0xf4ecdc, 0x4c2a1a), pat: [1, 9, 0.52], pat2: [0, 1, 0], size: [0.5, 0.7], interest: 0.95, beh: { n: [1, 1], spread: 4 } }),
    flamboyantCuttle: merge(S.giantCuttle, {
      col: C(0x5a1e3c, 0xf2e8e0, 0xffd21e, 0x7a2850, 0xf8f0e0, 0xe0307a), pat: [14, 5, 0.45], pat2: [35, 9, 0.35], cs: [-0.3, 0.2], finEdge: 0.9,
      squid: { armLen: 0.2, armR: 0.034 }, beh: { kind: 'hover', n: [1, 2], speed: [0.02, 0.06], zone: 'floor', alt: [0.03, 0.09], low: 0.04, spread: 2 }, size: [0.08, 0.13], interest: 0.9,
    }),
    // ---- crabs and others ----
    horseshoeCrab: {
      plan: 'crab', det: 1, ...WALKER, crab: { w: 0.24, l: 0.24, span: 0.3 },
      col: C(0x6a5a40, 0x8a785a, 0x4a3e2c, 0x5e5038, 0, 0x2a2218), pat: [6, 6, 0.55], cs: [-0.4, 0.3], iris: 0.2, sheen: 0.2, rough: 0.5,
      mot: { mode: 10, amp: 0.4, waves: 0, c0: 0, beat: 5, idle: 0.1 }, beh: { kind: 'walk', n: [2, 5], spread: 4, speed: [0.03, 0.08], walk: 'wander' }, size: [0.4, 0.55], interest: 0.6,
    },
    japaneseSpiderCrab: merge(S.seepSpiderCrab, {
      col: C(0xc85a2c, 0xe8a878, 0xf0dcc0, 0xd0683a), size: [1.6, 2.4], hl: true, interest: 0.95, beh: { kind: 'walk', n: [1, 2], spread: 6, speed: [0.05, 0.12], walk: 'wander' },
    }),
    basketStar: {
      plan: 'basketstar', det: 2, finEdge: 0, finRays: 0, iris: 0, glowMode: 0, glow: 0, sheen: 0.08, rough: 0.7,
      col: C(0xd89a70, 0xd89a70, 0xf4e0cc, 0xd08a5c), pat: [0, 1, 0], pat2: [0, 1, 0], cs: [-2, 0], mot: { mode: 4, amp: 0.05, waves: 0, c0: 0, beat: 0, idle: 0.2 },
      beh: { kind: 'bed', n: [1, 3], spread: 4, upright: true, zone: 'floor', high: true }, size: [0.5, 0.9], interest: 0.7,
    },
    manOWar: {
      plan: 'manowar', det: 2, finEdge: 0, finRays: 0, iris: 0, glowMode: 0, glow: 0, sheen: 0.5, rough: 0.25, translucent: true,
      col: C(0x7a90e8, 0xb8a8f0, 0xe070c8, 0x2c4ae0), pat: [18, 0.5, 0], pat2: [0, 1, 0], cs: [-2, 0], mot: { mode: 4, amp: 0.03, waves: 0, c0: 0, beat: 0, idle: 0.3 },
      beh: { kind: 'drift', n: [3, 8], speed: [0.03, 0.08], zone: 'surface', skim: true, spread: 14, upright: true, tilt: 0.05 }, size: [1.6, 2.8], interest: 0.75,
    },
  };

  return {
    species,
    names: {
      walrus: 'Walrus', leatherback: 'Leatherback turtle', minke: 'Minke whale', grayWhale: 'Gray whale', rightWhale: 'North Atlantic right whale',
      mako: 'Shortfin mako shark', goblinShark: 'Goblin shark', sixgill: 'Bluntnose sixgill shark', wobbegong: 'Tasselled wobbegong', sawfish: 'Largetooth sawfish',
      swordfish: 'Swordfish', mandarinfish: 'Mandarinfish', ribbonEel: 'Ribbon eel', wolfEel: 'Wolf eel', stonefish: 'Reef stonefish', coelacanth: 'Coelacanth', gulperEel: 'Gulper eel',
      blueRinged: 'Blue-ringed octopus', giantPacificOcto: 'Giant Pacific octopus', mimicOctopus: 'Mimic octopus', flamboyantCuttle: 'Flamboyant cuttlefish',
      horseshoeCrab: 'Atlantic horseshoe crab', japaneseSpiderCrab: 'Japanese spider crab', basketStar: 'Basket star', manOWar: "Portuguese man o' war",
    },
    // (each read on its source page: docs/SOURCES.md; the wobbegong, mandarinfish and basket star have none, as none was read)
    facts: {
      walrus: "A walrus's tusks are overgrown canine teeth. They can grow to 90 cm and break through 20 cm of ice.",
      leatherback: 'The leatherback is the largest living turtle. It lives mainly on jellyfish and salps.',
      minke: 'Minkes are among the smallest of the rorqual whales, growing to about 10 m.',
      grayWhale: 'Gray whales travel between feeding and breeding grounds every year, cruising at only 5 to 8 km/h.',
      rightWhale: 'Right whales swim slowly near the surface. Whaling drove them close to extinction early in the 20th century.',
      mako: 'The shortfin mako is probably the fastest of all sharks.',
      goblinShark: 'A goblin shark can shoot its jaws forward from its head to snap up small animals.',
      sixgill: 'Sixgill sharks stay deep by day and rise toward the surface at night to feed.',
      sawfish: 'Largetooth sawfish enter estuaries and rivers. In the Amazon they have been found 750 km upstream.',
      swordfish: 'A swordfish kills its prey with its long, flat bill. It has no pelvic fins.',
      ribbonEel: 'Ribbon eels start out black. Males turn blue with a yellow fin, and later change sex into yellow females.',
      wolfEel: 'A male and a female wolf eel may stay together for life.',
      stonefish: 'A stonefish carries 12 to 14 stout spines on its back, each with a large venom sac at its base.',
      coelacanth: 'Coelacanths rest in caves by day, up to 14 together, and drift out at night to look for food.',
      gulperEel: 'A gulper eel has a huge, stretchy mouth and a glowing organ at the tip of its tail.',
      blueRinged: 'The blue rings are thought to be a warning: the saliva of this small octopus carries a deadly poison.',
      giantPacificOcto: 'Most giant Pacific octopuses reach about 60 kg, and they live only 4 to 5 years.',
      mimicOctopus: 'The mimic octopus can pose as other animals: a lionfish, a sea snake or a flatfish.',
      flamboyantCuttle: 'The flamboyant cuttlefish cannot swim for long. It mostly walks along the bottom.',
      horseshoeCrab: 'The horseshoe crab is a living relic: most of its relatives died out millions of years ago.',
      japaneseSpiderCrab: 'The largest living arthropod: its outstretched claws can span nearly 4 m.',
      manOWar: "A man o' war is a colony living as one animal. Its tentacles can hang 30 m below the surface.",
    },
    diel: { stonefish: 'day' },
    turn: [['walrus', [2.2, 1.8, 1.2, 0.5]], ['leatherback', [0.9, 0, 0.1, 0.5]], ['minke', [0.7, 0.5, 0.4, 0.35]], ['grayWhale rightWhale', [0.6, 0.5, 0.4, 0.3]], ['mako swordfish', [0.9, 0.6, 0.2, 0.7]],
      ['goblinShark sixgill', [1.4, 1.8, 0.3, 0.25]], ['wobbegong sawfish', [1.3, 1.4, 0.15, 0.2]], ['coelacanth', [1.4, 0.4, 0.2, 0.2]], ['gulperEel', [2.4, 2.6, 0.6, 0.1]]],
    noGill: ['walrus', 'leatherback', 'minke', 'grayWhale', 'rightWhale', 'mako', 'goblinShark', 'sixgill', 'wobbegong', 'sawfish'],
    tables: {
      polar: { list: [['walrus', 1.6, 160], ['minke', 0.5, 420]] },
      iceedge: { list: [['walrus', 1.8, 150], ['minke', 0.5, 420]] },
      pelagic: { list: [['leatherback', 1, 220], ['mako', 1.2, 200], ['swordfish', 1, 220], ['minke', 0.5, 420], ['rightWhale', 0.3, 600], ['manOWar', 1.6, 130]] },
      sargassum: { list: [['manOWar', 2, 100], ['leatherback', 1, 200]] },
      bluechase: { list: [['mako', 1, 200], ['swordfish', 0.8, 240], ['manOWar', 1, 160]] },
      kelp: { list: [['giantPacificOcto', 1.4, 160], ['wolfEel', 2, 80], ['grayWhale', 0.4, 480], ['sixgill', 0.2, 500]], night: [['sixgill', 1, 220], ['giantPacificOcto', 2, 120]] },
      otterkelp: { list: [['giantPacificOcto', 1.4, 160], ['wolfEel', 2, 80], ['grayWhale', 0.4, 480], ['basketStar', 1, 120]], night: [['giantPacificOcto', 2, 120]] },
      reef: { list: [['wobbegong', 1.2, 150], ['stonefish', 1.2, 120], ['ribbonEel', 1.2, 110], ['mandarinfish', 1.2, 110], ['blueRinged', 0.8, 160]], dusk: [['mandarinfish', 3, 70]], night: [['wobbegong', 1.5, 120]] },
      softcoral: { list: [['wobbegong', 1.2, 150], ['ribbonEel', 1.6, 90], ['mandarinfish', 1.6, 90], ['flamboyantCuttle', 1.4, 110], ['stonefish', 1, 130]], dusk: [['mandarinfish', 3, 70]] },
      anemone: { list: [['ribbonEel', 1.2, 110], ['mandarinfish', 1.2, 100], ['blueRinged', 0.8, 160]] },
      ctpass: { list: [['ribbonEel', 1, 130], ['mandarinfish', 1, 120], ['wobbegong', 1, 160]] },
      champagne: { list: [['mimicOctopus', 1.4, 130], ['flamboyantCuttle', 1.6, 90], ['blueRinged', 1, 130], ['stonefish', 1, 130]] },
      sandflat: { list: [['mimicOctopus', 1.8, 110], ['horseshoeCrab', 2.4, 70], ['flamboyantCuttle', 1.4, 100], ['sawfish', 0.7, 260]] },
      seagrass: { list: [['horseshoeCrab', 2, 80], ['sawfish', 0.6, 260], ['blueRinged', 0.6, 180]] },
      mangrove: { list: [['sawfish', 1.6, 160], ['horseshoeCrab', 2, 80]] },
      tidepool: { list: [['blueRinged', 1.2, 110], ['stonefish', 0.8, 150]] },
      wall: { list: [['coelacanth', 0.15, 600]], night: [['coelacanth', 1.2, 220], ['sixgill', 0.8, 260]] },
      abyss: { list: [['gulperEel', 1.6, 120], ['goblinShark', 0.6, 300], ['sixgill', 0.4, 400]] },
      deepplain: { list: [['gulperEel', 1, 160], ['sixgill', 0.7, 280], ['goblinShark', 0.5, 320], ['japaneseSpiderCrab', 1, 200], ['basketStar', 1, 110]] },
      coldcoral: { list: [['basketStar', 2.4, 60], ['sixgill', 0.8, 260]] },
    },
  };
}
