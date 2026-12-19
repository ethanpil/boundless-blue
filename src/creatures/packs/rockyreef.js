// Southern Reef cast (zones/rockyreef.js): the temperate rocky reefs of southern Australia.
// Plans 'seadragon' and 'giantcuttle' are in plans/rockyreef.js. Facts: parked (pendingFacts), no source recorded yet.
export default function pack(kit) {
  const { merge, fish, C, ST, SHARK, SHOAL, SCHOOL, SOLO, HOVER, S } = kit;
  const species = {
    // ---- giant Australian cuttlefish (Sepia apama): the cryptic animals (females, small males) and the displaying males
    giantCuttle: fish({
      plan: 'giantcuttle', det: 1,
      // (head 0-0.24, a slight neck, then the broad oval mantle: twice as wide as it is deep, blunt behind)
      body: ST([0, 0.03, 0.08, 0.14, 0.2, 0.26, 0.36, 0.5, 0.66, 0.8, 0.9, 0.96, 1.0],
        [0, 0.04, 0.062, 0.078, 0.074, 0.096, 0.122, 0.134, 0.127, 0.105, 0.074, 0.045, 0],
        [0, 0.032, 0.05, 0.06, 0.056, 0.066, 0.076, 0.08, 0.076, 0.062, 0.045, 0.028, 0],
        [0, 0.052, 0.084, 0.108, 0.098, 0.132, 0.176, 0.2, 0.194, 0.164, 0.12, 0.076, 0]),
      squid: { eyeT: 0.13, eyeR: 0.034, armLen: 0.25, armR: 0.03, skirt: { t0: 0.27, t1: 0.995, h: 0.062 } },
      // cryptic: mottled rust and ochre with pale blotches, the mottle drifting slowly (30), a pale fin edge
      col: C(0xd09464, 0xf0e0c2, 0x8a4c2c, 0xd8aa7a, 0xf4ead2, 0xf0e6d4), pat: [30, 4, 0.6], pat2: [3, 7, 0.24], cs: [-0.3, 0.2], iris: 0.9, finEdge: 0.6,
      mot: { mode: 5, amp: 0.5, beat: 0.6, idle: 0.6 }, sheen: 0.2,
      beh: { kind: 'hover', n: [1, 3], speed: [0.05, 0.25], zone: 'floor', alt: [0.3, 1.2], spread: 3 }, size: [0.5, 0.75], interest: 0.75,
    }),
    // ---- reef fishes
    // old wife (Enoplosus armatus): deep silver body, bold black bars, two tall dorsal fins
    oldWife: fish({
      body: { depth: 0.62, width: 0.2, tm: 0.36, nose: 0.75, ped: 0.11, snout: 0.12 },
      fins: { dorsal: [{ t0: 0.24, t1: 0.42, h: 0.3, shape: 'falcate', sweep: 0.5 }, { t0: 0.46, t1: 0.72, h: 0.26, shape: 'falcate', sweep: 0.9 }],
        anal: [{ t0: 0.48, t1: 0.72, h: 0.2, shape: 'falcate', sweep: 0.9 }], pelv: { t: 0.3, h: 0.16 }, caudal: { shape: 'emarginate', size: 0.18 } },
      col: C(0xd8d4c4, 0xf2f0e8, 0x17130f, 0x4c443a, 0x17130f, 0x202020), pat: [1, 3.6, 0.3], sheen: 0.45,
      beh: { ...SCHOOL, n: [8, 26], speed: [0.2, 0.45], zone: 'mid', routes: { hold: 2, along: 1 } }, size: [0.16, 0.24],
    }),
    // magpie perch (Cheilodactylus nigripes): pale with two broad black bands
    magpiePerch: fish({
      body: { depth: 0.38, width: 0.36, tm: 0.3, nose: 0.6, tail: 1.5, ped: 0.1, snout: 0.1 },
      fins: { dorsal: [{ t0: 0.24, t1: 0.5, h: 0.09, shape: 'spiny', spikes: 9 }, { t0: 0.5, t1: 0.76, h: 0.07, shape: 'long' }], anal: [{ t0: 0.58, t1: 0.72, h: 0.07 }],
        caudal: { shape: 'forked', size: 0.22 }, pect: { h: 0.14 } },
      col: C(0xd8d6ce, 0xf2f0ea, 0x161616, 0x8a8478, 0, 0x101010), pat: [1, 1.7, 0.32], sheen: 0.3,
      beh: { ...SOLO, n: [1, 3], speed: [0.2, 0.45], alt: [0.4, 1.6] }, size: [0.25, 0.38],
    }),
    // harlequin fish (Othos dentex): orange-pink with blue spots and yellow-green blotches, resting on ledges
    harlequinFish: fish({
      body: { depth: 0.3, width: 0.5, tm: 0.33, nose: 0.6, tail: 1.3, ped: 0.15, snout: 0.15 },
      fins: { dorsal: [{ t0: 0.28, t1: 0.74, h: 0.08, shape: 'spiny', spikes: 9 }], caudal: { shape: 'truncate', size: 0.17 }, pect: { h: 0.13 } },
      col: C(0xd2624a, 0xeaa474, 0x3a7ce0, 0xc85a40, 0xe2d250, 0x202020), pat: [3, 12, 0.2], pat2: [6, 4, 0.62], sheen: 0.15,
      beh: { kind: 'rest', n: [1, 1], spread: 3, lift: [3, 5], speed: [0.3, 0.6], alt: [0.3, 1] }, size: [0.4, 0.65], interest: 0.6,
    }),
    // southern blue devil (Paraplesiops meleagris): deep blue with electric-blue speckles and big rounded fins
    blueDevil: fish({
      body: { depth: 0.3, width: 0.45, tm: 0.33, nose: 0.5, tail: 1.2, ped: 0.16 },
      fins: { dorsal: [{ t0: 0.26, t1: 0.8, h: 0.13, shape: 'long', sweep: 0.5 }], anal: [{ t0: 0.5, t1: 0.8, h: 0.12, shape: 'long', sweep: 0.5 }],
        pelv: { t: 0.3, h: 0.16 }, pect: { h: 0.14 }, caudal: { shape: 'rounded', size: 0.24 } },
      col: C(0x17297a, 0x1f3c96, 0x48a8ff, 0x1c44b8, 0, 0x66c4ff), pat: [25, 40, 0.3], finEdge: 0.9, sheen: 0.3,
      beh: { ...HOVER, n: [1, 2], alt: [0.2, 0.8], spread: 2 }, size: [0.2, 0.33], interest: 0.6,
    }),
    // zebra fish (Girella zebra): silver-grey with dark bars and yellow fins, in loose groups
    zebraFish: fish({
      body: { depth: 0.36, width: 0.4, tm: 0.35, nose: 0.6, ped: 0.12 },
      fins: { dorsal: [{ t0: 0.28, t1: 0.74, h: 0.07, shape: 'long' }], anal: [{ t0: 0.55, t1: 0.74, h: 0.06 }], caudal: { shape: 'emarginate', size: 0.2 } },
      col: C(0x9ca6aa, 0xdadedc, 0x2a2e30, 0xd8b830, 0, 0x202020), pat: [1, 9, 0.3], sheen: 0.4,
      beh: { ...SHOAL, n: [5, 14], alt: [0.6, 2.5], spread: 5 }, size: [0.28, 0.42],
    }),
    // sea sweep (Scorpis aequipinnis): blue-grey schools over the reef
    seaSweep: fish({
      body: { depth: 0.42, width: 0.3, tm: 0.36, nose: 0.6, ped: 0.1 },
      fins: { dorsal: [{ t0: 0.3, t1: 0.74, h: 0.08, shape: 'falcate', sweep: 0.8 }], anal: [{ t0: 0.5, t1: 0.74, h: 0.07, shape: 'falcate', sweep: 0.8 }], caudal: { shape: 'forked', size: 0.22 } },
      col: C(0x66788a, 0xbac6ce, 0x3a4854, 0x56687a), pat: [21, 3, 0.55], sheen: 0.6,
      beh: { ...SCHOOL, n: [25, 70], speed: [0.4, 0.8], routes: { hold: 2, cross: 1, along: 1 } }, size: [0.24, 0.36],
    }),
    // long-snouted boarfish (Pentaceropsis recurvirostris): a tall sail of a dorsal fin, a long snout, slanting dark bands
    boarfish: fish({
      body: { depth: 0.56, width: 0.2, tm: 0.42, nose: 1.2, ped: 0.1, snout: 0.2 },
      extra: { bill: { len: 0.09, r: 0.02, y: 0.0, part: 0, blunt: 1 } },
      fins: { dorsal: [{ t0: 0.3, t1: 0.7, h: 0.34, shape: 'sail', sweep: 0.3 }], anal: [{ t0: 0.5, t1: 0.7, h: 0.14, shape: 'tri', sweep: 0.6 }], pelv: { t: 0.34, h: 0.14 },
        caudal: { shape: 'emarginate', size: 0.17 } },
      col: C(0xdad4c2, 0xeeeade, 0x2a2824, 0x5c564a, 0, 0x202020), pat: [7, 2.2, 0.8], sheen: 0.3,
      beh: { ...SOLO, n: [1, 2], speed: [0.2, 0.4], alt: [0.5, 2] }, size: [0.35, 0.5],
    }),
    // senator wrasse (Pictilabrus laticlavius): green with purple-red stripes, darting among the weed
    senatorWrasse: fish({
      body: { depth: 0.26, width: 0.5, tm: 0.33, nose: 0.75, tail: 1.3, ped: 0.16, snout: 0.1 },
      fins: { dorsal: [{ t0: 0.24, t1: 0.78, h: 0.05, shape: 'long' }], anal: [{ t0: 0.5, t1: 0.78, h: 0.045, shape: 'long' }], caudal: { shape: 'rounded', size: 0.17 } },
      col: C(0x4c9c4a, 0x9cca72, 0x8c2c52, 0x5caa5a, 0x8c2c52, 0xf08040), pat: [12, 0.3, 0.1], pat2: [12, -0.25, 0.08], sheen: 0.2,
      beh: { ...SHOAL, n: [1, 4], alt: [0.2, 1.2], spread: 3, speed: [0.3, 0.6] }, size: [0.15, 0.24],
    }),
    // western blue groper (Achoerodus gouldii): a very large wrasse; big males are blue
    blueGroper: fish({
      det: 2,
      body: { depth: 0.36, width: 0.55, tm: 0.33, nose: 0.5, tail: 1.3, ped: 0.17, bumps: [['t', 0.1, 0.06, 0.15]] },
      fins: { dorsal: [{ t0: 0.27, t1: 0.76, h: 0.07, shape: 'long' }], anal: [{ t0: 0.52, t1: 0.76, h: 0.06, shape: 'long' }], caudal: { shape: 'truncate', size: 0.17 }, pect: { h: 0.15 } },
      col: C(0x2a58b4, 0x4c7cca, 0x1c3c84, 0x2852aa, 0, 0xf0d040), pat: [6, 5, 0.62], sheen: 0.15, eye: { r: 0.022 },
      mot: { amp: 0.045, beat: 0.8 }, beh: { ...SOLO, speed: [0.3, 0.6], alt: [0.8, 2.6], dist: [2.5, 6], routes: { hold: 1, oncoming: 3, along: 2 } }, size: [0.9, 1.4], interest: 0.85,
    }),
    // rough bullseye (Pempheris klunzingeri): coppery, big-eyed, packed under ledges by day
    bullseye: fish({
      det: 0,
      body: { depth: 0.42, width: 0.3, tm: 0.3, nose: 0.55, tail: 1.6, ped: 0.08 },
      fins: { dorsal: [{ t0: 0.3, t1: 0.42, h: 0.1, shape: 'tri' }], anal: [{ t0: 0.42, t1: 0.75, h: 0.06, shape: 'long' }], caudal: { shape: 'emarginate', size: 0.18 } },
      col: C(0xb47e4e, 0xe2c4a4, 0x3a2a1c, 0xc49464), pat: [23, 0.86, 0], sheen: 0.55, eye: { r: 0.06 },
      beh: { ...SCHOOL, n: [40, 110], speed: [0.2, 0.4], zone: 'floor', alt: [0.5, 1.6], routes: { hold: 1 } }, size: [0.1, 0.15],
    }),
    // ---- Port Jackson shark (Heterodontus portusjacksoni): blunt head with brow ridges, two tall dorsal fins, dark
    // harness-like bands; rests on the sand in groups
    portJackson: merge(SHARK, {
      body: { depth: 0.2, width: 1.0, nose: 0.42, tm: 0.25, ped: 0.2, bumps: [['t', 0.085, 0.03, 0.3], ['w', 0.1, 0.06, 0.15]] },
      fins: { dorsal: [{ t0: 0.26, t1: 0.38, h: 0.14, shape: 'shark', sweep: 0.5, thick: 0.07 }, { t0: 0.56, t1: 0.66, h: 0.11, shape: 'shark', sweep: 0.5 }],
        anal: [{ t0: 0.7, t1: 0.75, h: 0.045, shape: 'shark', sweep: 0.8 }], pect: { h: 0.2, shape: 'paddle', dip: 0.6 }, caudal: { shape: 'hetero', size: 0.24, tilt: 0 } },
      eye: { t: 0.09, v: 0.5, r: 0.011 },
      col: { d: 0xa89c88, b: 0xdcd4c4, p: 0x2c2620, p2: 0x3c342a, a: 0x504638 }, pat: [21, 5, 0.5], pat2: [15, 2.6, 0.3], cs: [-0.3, 0.25], sheen: 0.1, rough: 0.5,
      mot: { amp: 0.08, waves: 0.9, c0: 0.15, beat: 0.7 },
      beh: { kind: 'rest', n: [2, 5], spread: 4, lift: [4, 6], speed: [0.3, 0.6] }, size: [0.9, 1.35], interest: 0.75,
    }),
  };
  // the displaying male: larger and flatter, arms flared, dark zebra bands passing along a pale body (pattern 14)
  species.giantCuttleMale = merge(species.giantCuttle, {
    body: ST([0, 0.03, 0.08, 0.14, 0.2, 0.26, 0.36, 0.5, 0.66, 0.8, 0.9, 0.96, 1.0],
      [0, 0.038, 0.058, 0.072, 0.068, 0.086, 0.106, 0.116, 0.11, 0.092, 0.066, 0.04, 0],
      [0, 0.03, 0.046, 0.055, 0.051, 0.058, 0.066, 0.069, 0.065, 0.054, 0.04, 0.025, 0],
      [0, 0.056, 0.09, 0.116, 0.104, 0.146, 0.196, 0.222, 0.215, 0.182, 0.134, 0.084, 0]),
    squid: { display: true, armLen: 0.34, armR: 0.034, skirt: { h: 0.08 } },
    col: C(0xdcd4f2, 0xf2eefa, 0x35204a, 0xe2dcf6, 0x8a68b0, 0xf4f0ff), pat: [14, 9, 0.55], pat2: [3, 14, 0.12], finEdge: 0.9,
    beh: { n: [2, 3], spread: 1.2, alt: [0.3, 0.7] }, size: [0.8, 1.0], interest: 0.95,
  });
  // ---- sea dragons (plan 'seadragon'; stiff body, swaying leaves: motion mode 7)
  const DRAGON = { plan: 'seadragon', det: 1, finEdge: 0.4, finRays: 0.7, iris: 0.6, glowMode: 0, glow: 0, sheen: 0.12, rough: 0.5,
    mot: { mode: 7, amp: 0.07, waves: 0, c0: 0, beat: 0.4, idle: 1 } };
  species.leafyDragon = { ...DRAGON, dragon: { leafy: true },
    col: C(0xb89c3c, 0xdcc478, 0xf2ead0, 0x8c8a34, 0x6a5626, 0x302010), pat: [1, 8, 0.2], pat2: [6, 7, 0.62], cs: [-0.4, 0.3],
    beh: { kind: 'hover', n: [1, 2], speed: [0.02, 0.07], zone: 'floor', alt: [0.5, 1.5], spread: 2 }, size: [0.26, 0.35], interest: 0.85 };
  species.weedyDragon = { ...DRAGON, dragon: { leafy: false },
    col: C(0xa8422e, 0xe6c040, 0x5c4cd2, 0x6c2c52, 0xf2da4a, 0x202020), pat: [1, 7, 0.2], pat2: [3, 16, 0.2], cs: [-0.45, 0.3],
    beh: { kind: 'hover', n: [1, 2], speed: [0.03, 0.1], zone: 'floor', alt: [0.5, 1.8], spread: 2.5 }, size: [0.3, 0.45], interest: 0.8 };
  // ---- relatives of animals in the catalogue, in their southern colours
  // horseshoe leatherjacket (Meuschenia hippocrepis)
  species.leatherjacket = merge(S.filefish, {
    col: C(0x6c8c4c, 0xdaca4c, 0x2c54a4, 0x4c7cc2, 0x1a2a50, 0xf0d040), pat: [7, 9, 0.5], pat2: [5, 1, 0.085],
    beh: { ...SOLO, n: [1, 3], speed: [0.2, 0.45], alt: [0.5, 2] }, size: [0.3, 0.45],
  });
  // southern rock lobster (Jasus edwardsii)
  species.rockLobster = merge(S.spinyLobster, { col: C(0xa83c26, 0xe8a262, 0xf0c890, 0x8c2c3c, 0xf8d8b0, 0x3a1a0c), size: [0.35, 0.55] });
  // Australian sea lion (Neophoca cinerea): silver-grey above, cream below
  species.ausSeaLion = merge(S.seaLion, { col: C(0x8c867a, 0xe2d6ba, 0, 0x5c564a), cs: [-0.2, 0.35], size: [1.5, 2.1], interest: 0.8 });
  // smooth stingray (Bathytoshia brevicaudata): a very large, dark ray
  species.smoothRay = merge(S.southernRay, { col: C(0x4a4640, 0xf0eadc, 0xb0a890, 0x403c36, 0x5c564c), pat: [27, 9, 0.12], pat2: [0, 1, 0],
    beh: { speed: [0.5, 0.9] }, size: [1.7, 2.3], interest: 0.75 });
  // southern calamari (Sepioteuthis australis), Maori octopus (Macroctopus maorum), Australian sardine (Sardinops sagax)
  species.calamari = merge(S.reefSquid, {});
  species.maoriOcto = merge(S.octopus, { col: C(0xa84e30, 0xd89a70, 0xf0e0c8, 0xb85a38, 0xf4ead8, 0x40c060), size: [0.7, 1.0] });
  species.pilchard = merge(S.sardine, {});
  return {
    species,
    names: {
      giantCuttle: 'Giant Australian cuttlefish', giantCuttleMale: 'Giant Australian cuttlefish (displaying male)', leafyDragon: 'Leafy seadragon',
      weedyDragon: 'Weedy seadragon', portJackson: 'Port Jackson shark', blueGroper: 'Western blue groper', oldWife: 'Old wife', magpiePerch: 'Magpie perch',
      harlequinFish: 'Harlequin fish', blueDevil: 'Southern blue devil', zebraFish: 'Zebra fish', seaSweep: 'Sea sweep', boarfish: 'Long-snouted boarfish',
      leatherjacket: 'Horseshoe leatherjacket', senatorWrasse: 'Senator wrasse', bullseye: 'Rough bullseye', rockLobster: 'Southern rock lobster',
      ausSeaLion: 'Australian sea lion', smoothRay: 'Smooth stingray', calamari: 'Southern calamari', maoriOcto: 'Maori octopus', pilchard: 'Australian sardine',
    },
    // NOT on screen yet: these facts wait for a source check. No source page for them has been opened and read (the
    // build environment could not reach any), and none is recorded yet. The species hook ignores `pendingFacts`.
    pendingFacts: {
      giantCuttle: 'Each winter, giant Australian cuttlefish gather in their tens of thousands to breed on reefs near Point Lowly, South Australia.',
      giantCuttleMale: 'Small male giant cuttlefish can pass as females to slip past a big male guarding his mate.',
      leafyDragon: 'The leafy seadragon lives only in southern Australian waters, and is South Australia\'s marine emblem.',
      weedyDragon: 'Seadragons have no pouch: the male carries the eggs fixed to the underside of his tail.',
      portJackson: 'A female Port Jackson shark wedges her spiral egg case into a rock crevice with her mouth.',
      blueGroper: 'All western blue groper begin life as females; some later become males, turning from green to blue.',
      oldWife: 'The old wife is the only species in its family.',
      smoothRay: 'The smooth stingray is the largest of the Australian stingrays, growing to about 2 m across.',
      ausSeaLion: 'The Australian sea lion is the only seal or sea lion found nowhere but Australia.',
    },
    diel: { oldWife: 'day', magpiePerch: 'day', zebraFish: 'day', seaSweep: 'day', boarfish: 'day', leatherjacket: 'day', senatorWrasse: 'day', blueGroper: 'day', harlequinFish: 'day' },
    // (species made by merge() from another need their own turning line: same as their kind)
    turn: [['ausSeaLion', [2.4, 2.2, 1.8, 0.8]], ['smoothRay', [1.2, 0.3, 0.1, 0.75]], ['portJackson', [1.6, 2.0, 0.3, 0.3]]],
    noGill: ['ausSeaLion', 'giantCuttle', 'giantCuttleMale'],
  };
}
