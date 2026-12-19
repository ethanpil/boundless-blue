// Species pack: animal groups the catalogue lacked, added to existing zones (see the hook at the end of species.js
// for the kit and what a pack returns): sea stars, feather stars, sea snakes, frogfish, nautilus, bigfin squid,
// yeti crabs and the basking shark. Body plans are in creatures/plans/groups.js.
// Each animal uses a behaviour kind that already exists:
//   sea stars, yeti crabs: 'walk' (on the floor, turned to its slope). Stars creep at millimetres a second.
//   feather stars: 'bed' with beh.upright (static, standing on the floor) in the jelly motion mode: the arms sway.
//   frogfish: 'rest' with lift [0, 0]: it sits on the bottom and never startles (it relies on camouflage).
//   sea snakes: 'solo' near the floor; beh.air (seconds) sends them up to breathe (Encounter._zoneYV).
//   nautilus, bigfin squid: 'drift' (slow pulsed thrust along a wandering heading); the bigfin is beh.upright.
//   basking shark: a slow 'solo' giant near the surface, by day.
export default function pack(kit) {
  const { merge, C, ST, SHARK, EEL, WALKER, SOLO, GIANT, S } = kit;

  // ---- sea stars ----
  const STAR = {
    plan: 'seastar', det: 0, ...WALKER, iris: 0, sheen: 0.1, rough: 0.65, pat: [0, 1, 0], cs: [-2, 0],
    mot: { mode: 10, amp: 0, waves: 0, c0: 0, beat: 2, idle: 0.3 },
    beh: { kind: 'walk', n: [2, 5], spread: 2.2, speed: [0.002, 0.005], walk: 'wander' }, interest: 0.3,
  };
  const ochre = { ...STAR, star: { arms: 5, disc: 0.17, h: 0.1, w0: 0.11, w1: 0.05, ha: 0.085, rim: 0.12, blunt: 0.55 },
    col: C(0x7a4296, 0x7a4296, 0xeadfd2, 0x7a4296), pat: [4, 15, 0.45], size: [0.15, 0.28] };

  // ---- feather stars ----
  const CRINOID = {
    plan: 'crinoid', det: 1, finEdge: 0, finRays: 0, iris: 0, glowMode: 0, glow: 0, sheen: 0.1, rough: 0.6,
    pat: [0, 1, 0], pat2: [0, 1, 0], cs: [-2, 0], mot: { mode: 4, amp: 0.1, waves: 0, c0: 0, beat: 0, idle: 0.2 },
    // high: each takes the highest of a few spots, on top of a rock or coral head if one stands there (Encounter._bedY)
    beh: { kind: 'bed', n: [1, 3], spread: 2.5, upright: true, zone: 'floor', high: true }, size: [0.26, 0.42], interest: 0.4,
  };

  // ---- sea snakes ----
  // The body is a slender tube; the tail is the body itself, flattened into an upright paddle (no fins at all).
  const snake = (k) => ({ ...ST([0, 0.012, 0.03, 0.06, 0.12, 0.3, 0.6, 0.8, 0.88, 0.93, 0.97, 1.0],
    [0.004, 0.011, 0.014, 0.0145, 0.016, 0.018, 0.018, 0.016, 0.017, 0.022, 0.02, 0].map((v) => v * k),
    [0.004, 0.011, 0.014, 0.0145, 0.016, 0.018, 0.018, 0.016, 0.017, 0.022, 0.02, 0].map((v) => v * k),
    [0.005, 0.012, 0.0145, 0.014, 0.016, 0.018, 0.018, 0.014, 0.009, 0.005, 0.003, 0].map((v) => v * k)), n: 2, segL: 1.8 });
  const SNAKE = merge(EEL, {
    fins: { dorsal: null, anal: null, pect: null, pelv: null, caudal: null },
    eye: { t: 0.02, v: 0.4, r: 0.0034 }, gill: false, sheen: 0.35, rough: 0.3,
    mot: { amp: 0.075, waves: 1.6, c0: 0.3, beat: 1.2, idle: 0.4 },
    // air: once every 200 s the snake swims up for a breath (Encounter._zoneYV); skim lets it reach the surface itself.
    // (Real dives last far longer; the short cycle is so that a passing viewer has a fair chance of seeing one.)
    beh: { ...SOLO, speed: [0.3, 0.6], alt: [0.25, 1.0], dist: [4, 14], air: 200, skim: true }, interest: 0.65,
  });

  // ---- frogfish ----
  const FROG = merge(S.sargassumfish, {
    plan: 'frogfish', det: 2,
    body: { depth: 0.62, width: 0.82, tm: 0.36, nose: 0.3, tail: 0.9, ped: 0.24, n: 2.0, snout: 0.28, bumps: [['a', 0.25, 0.09, 0.14], ['t', 0.52, 0.07, 0.16], ['b', 0.4, 0.12, 0.12]] },
    fins: { dorsal: [{ t0: 0.16, t1: 0.26, h: 0.1, shape: 'spiny', spikes: 2, sweep: 0.3 }, { t0: 0.42, t1: 0.76, h: 0.12, shape: 'round', sweep: 0.3 }],
      pect: { t: 0.44, span: 0.05, a: -0.75, h: 0.17, dip: 1.0, sweep: 0.25, shape: 'paddle', thick: 0.09 },
      pelv: { t: 0.27, h: 0.1, dip: 1.3, sweep: 0.2, shape: 'paddle', thick: 0.08 } },
    rod: { t: 0.075, h: 0.17, fwd: 0.16, r: 0.006, esca: 0.02 }, extra: { tassels: { n: 12, len: 0.04 } },
    eye: { r: 0.018, v: 0.5, t: 0.13 }, finEdge: 0.85, gill: false, sheen: 0.05, rough: 0.75,
    mot: { amp: 0.02, beat: 0.6, idle: 0.35 },
    beh: { kind: 'rest', n: [1, 1], spread: 2, lift: [0, 0], speed: [0.1, 0.2], alt: [0.2, 0.5] }, interest: 0.7,
  });

  const species = {
    // Linckia laevigata: long cylindrical arms, small disc
    blueStar: { ...STAR, star: { arms: 5, disc: 0.1, h: 0.062, w0: 0.062, w1: 0.046, ha: 0.058, rim: 0.2, blunt: 0.8, vary: 0.1 },
      col: C(0x2456d6, 0x2456d6, 0x6a9af4, 0x2456d6), size: [0.18, 0.3] },
    // Protoreaster nodosus: a thick tan star with rows of dark horns
    chipStar: { ...STAR, star: { arms: 5, disc: 0.2, h: 0.12, w0: 0.12, w1: 0.05, ha: 0.095, rim: 0, tip: 0.7, knobs: 4, knobR: 0.026, knobH: 0.05, blunt: 0.5 },
      col: C(0xd9bd94, 0xd9bd94, 0x2e1c12, 0xd9bd94), size: [0.18, 0.28] },
    // Pisaster ochraceus: purple and orange animals side by side, a net of white spines
    ochreStar: ochre,
    ochreStarOrange: { ...ochre, col: C(0xd9772e, 0xd9772e, 0xf2e6d4, 0xd9772e) },
    // Pycnopodia helianthoides: many soft arms, large, and quick for a star
    sunflowerStar: { ...STAR, star: { arms: 19, disc: 0.2, h: 0.085, w0: 0.045, w1: 0.02, ha: 0.05, rim: 0.15, vary: 0.25 },
      col: C(0xc9632c, 0xc9632c, 0x8a4aa0, 0xc9632c), pat: [6, 7, 0.5],
      beh: { kind: 'walk', n: [1, 2], spread: 3, speed: [0.008, 0.016], walk: 'wander' }, size: [0.45, 0.8], interest: 0.5 },

    featherStar: { ...CRINOID, crinoid: { arms: 14 }, col: C(0x9a7a18, 0x9a7a18, 0xf2c81e, 0xf2c81e) },
    featherStarRed: { ...CRINOID, crinoid: { arms: 12, e1: 1.6, seed: 31 }, col: C(0x7a1a14, 0x7a1a14, 0xc92a1e, 0xc92a1e) },
    featherStarBlack: { ...CRINOID, crinoid: { arms: 18, len: 0.68, seed: 47 }, col: C(0x16161a, 0x16161a, 0x34343c, 0x1a1a20), sheen: 0.3 },
    featherStarBanded: { ...CRINOID, crinoid: { arms: 12, bands: 7, seed: 59 }, col: C(0x8a6a50, 0x8a6a50, 0x7a1626, 0xf2ead8) },

    // Laticauda colubrina: black bands on blue-grey, a yellow snout
    bandedKrait: merge(SNAKE, { body: snake(1),
      col: C(0x8ea4bc, 0xe8e4c8, 0x14161a, 0x8ea4bc, 0xe8c83a), pat: [1, 26, 0.42], pat2: [22, 0.03, 0], cs: [-0.5, 0.3], size: [0.8, 1.4] }),
    // Aipysurus laevis: stout, olive-brown above, pale below
    oliveSeaSnake: merge(SNAKE, { body: snake(1.5),
      col: C(0x6c6a3c, 0xcfc79c, 0x3c3a22, 0x6c6a3c), pat: [25, 60, 0.55], cs: [-0.1, 0.25], size: [1.0, 1.7],
      beh: { speed: [0.25, 0.5], air: 95 } }),

    // Antennarius commerson
    giantFrogfish: merge(FROG, { col: C(0xe8b820, 0xf4d860, 0xb8741a, 0xe0a820, 0xf8f0d8, 0xfaf4ea), pat: [3, 7, 0.22], pat2: [25, 30, 0.6], size: [0.2, 0.33] }),
    // Antennarius pictus
    paintedFrogfish: merge(FROG, { col: C(0xc8281e, 0xe04a34, 0x5a0e0a, 0xc02a20, 0xf0d8c8, 0xf8ece0), pat: [26, 6, 0.3], pat2: [0, 1, 0], size: [0.1, 0.17],
      rod: { h: 0.2, fwd: 0.18 } }),
    // Antennarius maculatus: pale, with orange-red saddles and warts
    wartyFrogfish: merge(FROG, {
      body: { bumps: [['a', 0.25, 0.09, 0.14], ['t', 0.52, 0.07, 0.2], ['t', 0.34, 0.035, 0.16], ['w', 0.42, 0.05, 0.14], ['b', 0.4, 0.12, 0.12]] },
      col: C(0xf2ead0, 0xf8f2e0, 0xd8562a, 0xf0e2c0, 0xe8a030, 0xfdf8f0), pat: [21, 3.5, 0.5], pat2: [3, 9, 0.2], size: [0.07, 0.12],
      extra: { tassels: { n: 20, len: 0.035 } } }),

    // Nautilus pompilius
    nautilus: {
      plan: 'nautilus', det: 1,
      col: C(0xf2ece0, 0xf2ece0, 0x9a4a22, 0xe8dcd0, 0xf6f2ea, 0x7a3a20), pat: [2, 44, 0.5], pat2: [12, 1.0, 0.17], cs: [-2, 0],
      finEdge: 0, finRays: 0, iris: 0.9, glowMode: 0, glow: 0, sheen: 0.45, rough: 0.3, scars: 0,
      mot: { mode: 5, amp: 0.4, waves: 0, c0: 0, beat: 0, idle: 0.45 },
      beh: { kind: 'drift', n: [2, 5], speed: [0.05, 0.1], zone: 'mid', spread: 7, tilt: 0.35 }, size: [0.16, 0.22], interest: 0.75,
    },

    // Magnapinna
    bigfinSquid: {
      plan: 'bigfin', det: 1,
      col: C(0xb8806a, 0xd8a890, 0xf0e4dc, 0xe8d8d0, 0, 0x202028), pat: [0, 1, 0], pat2: [0, 1, 0], cs: [-0.4, 0.2],
      finEdge: 0, finRays: 0, iris: 0.3, glowMode: 0, glow: 0, sheen: 0.3, rough: 0.4,
      mot: { mode: 4, amp: 0.05, waves: 0, c0: 0, beat: 0, idle: 0.25 },
      beh: { kind: 'drift', n: [1, 1], speed: [0.015, 0.035], zone: 'mid', spread: 3, upright: true, tilt: 0.15 }, size: [2.5, 4.5], hl: true, interest: 0.95,
    },

    // Kiwa
    yetiCrab: {
      plan: 'yeticrab', det: 1, ...WALKER,
      col: C(0xece4d2, 0xf6f0e2, 0xd9bc6a, 0xeee6d6, 0, 0xd8c8a8), pat: [0, 1, 0], cs: [-0.4, 0.3], iris: 0, sheen: 0.25, rough: 0.45,
      mot: { mode: 10, amp: 0.7, waves: 0, c0: 0, beat: 7, idle: 0.8 },
      beh: { kind: 'walk', n: [8, 20], spread: 2.4, speed: [0.01, 0.03], walk: 'wander' }, size: [0.13, 0.2], interest: 0.55,
    },

    // Cetorhinus maximus, feeding: the mouth wide open, the gill region flared
    baskingShark: merge(SHARK, {
      body: { depth: 0.19, width: 0.92, tm: 0.3, tmb: 0.28, nose: 0.42, noseB: 0.5, tail: 1.2, ped: 0.17, pedW: 0.2, tEnd: 0.73, n: 2.0, nb: 2.4, snout: 0.3, hump: 0.04,
        bumps: [['a', 0.2, 0.035, 0.1], ['w', 0.1, 0.06, 0.06]] },
      fins: { dorsal: [{ t0: 0.36, t1: 0.48, h: 0.115, shape: 'shark', sweep: 0.6, thick: 0.07 }, { t0: 0.67, t1: 0.7, h: 0.03, shape: 'shark', sweep: 0.8 }],
        pect: { t: 0.25, span: 0.08, a: -0.6, aSpan: 0, h: 0.16, dip: 0.4, sweep: 0.7, shape: 'falcate', thick: 0.07 },
        caudal: { shape: 'lunate', size: 0.24, tilt: 0.1 } },
      eye: { t: 0.06, v: 0.2, r: 0.005 },
      extra: { gape: { t: 0.05, w: 0.88, h: 0.9, d: 0.012 } }, // the mouth lining is pale (accent), rimmed by the dark head
      col: C(0x5a5248, 0xc8c2b8, 0x3a342c, 0x4e463e, 0, 0xd0c0b8), pat: [6, 3, 0.55], pat2: [24, 0.165, 0], cs: [-0.2, 0.35], sheen: 0.1, iris: 0.1,
      mot: { amp: 0.06, beat: 0.6, idle: 0.2 },
      beh: { ...GIANT, speed: [0.6, 1.0], zone: 'surface', dist: [12, 40] }, size: [6, 8], hl: true,
    }),
  };

  const feather = ['featherStar', 'featherStarRed', 'featherStarBlack', 'featherStarBanded'];
  const fs = (w, cd) => feather.map((k, i) => [k, w * [1, 0.7, 0.6, 0.6][i], cd]);
  const frogs = (w, cd) => [['giantFrogfish', w, cd], ['paintedFrogfish', w * 0.8, cd], ['wartyFrogfish', w * 0.6, cd]];
  const naut = { list: [['nautilus', 0.4, 240]], night: [['nautilus', 3, 60]], dusk: [['nautilus', 2.5, 60]] };
  return {
    species,
    names: {
      blueStar: 'Blue sea star', chipStar: 'Chocolate chip sea star', ochreStar: 'Ochre sea star', ochreStarOrange: 'Ochre sea star',
      sunflowerStar: 'Sunflower sea star', featherStar: 'Feather star', featherStarRed: 'Feather star', featherStarBlack: 'Feather star',
      featherStarBanded: 'Feather star', bandedKrait: 'Banded sea krait', oliveSeaSnake: 'Olive sea snake', giantFrogfish: 'Giant frogfish',
      paintedFrogfish: 'Painted frogfish', wartyFrogfish: 'Warty frogfish', nautilus: 'Chambered nautilus', bigfinSquid: 'Bigfin squid',
      yetiCrab: 'Yeti crab', baskingShark: 'Basking shark',
    },
    // Wordings follow the pages listed for this pack (to be entered in docs/SOURCES.md); blueStar and chipStar have
    // no fact because no source was read for them.
    // NOT on screen yet: these facts were written from search results, and their source pages could not be opened
    // from the build environment (docs/FACTS_PENDING.md lists the claimed sources). Once a page has been opened and
    // read, move the entry to `facts` and list it in docs/SOURCES.md. The species hook ignores `pendingFacts`.
    pendingFacts: {
      ochreStar: 'In a 1966 experiment, removing ochre sea stars from a rocky shore let mussels crowd out other species. The term "keystone species" came from that work.',
      ochreStarOrange: 'In a 1966 experiment, removing ochre sea stars from a rocky shore let mussels crowd out other species. The term "keystone species" came from that work.',
      sunflowerStar: 'Sunflower sea stars grow to about a metre across. A wasting disease that began in 2013 killed about nine in ten of them.',
      featherStar: 'Feather stars are relatives of sea stars. They catch drifting food with their feathery arms and cling on with small hooked legs called cirri.',
      featherStarRed: 'Feather stars can crawl, and many can swim with their arms, but most stay put.',
      featherStarBlack: 'Feather stars are relatives of sea stars. They catch drifting food with their feathery arms and cling on with small hooked legs called cirri.',
      featherStarBanded: 'Feather stars can crawl, and many can swim with their arms, but most stay put.',
      bandedKrait: 'Banded sea kraits hunt in the sea but return to land to rest, digest their food and lay their eggs.',
      oliveSeaSnake: 'Olive sea snakes give birth to live young at sea, and must come up to the surface to breathe.',
      giantFrogfish: 'A frogfish sits still and twitches a lure on a rod-like spine. Its strike can take as little as 6 thousandths of a second.',
      paintedFrogfish: 'When a frogfish strikes, its mouth opens to as much as 12 times its volume and sucks the prey in with the water.',
      wartyFrogfish: 'A frogfish sits still and twitches a lure on a rod-like spine. Its strike can take as little as 6 thousandths of a second.',
      nautilus: 'A nautilus has about 90 tentacles with no suckers. Its shell is divided into chambers, which it uses to adjust its buoyancy.',
      bigfinSquid: 'The bigfin squid has eight arms and two tentacles that bend like elbows. It has been seen alive only a couple of dozen times.',
      yetiCrab: 'The yeti crab was discovered in 2005 at hydrothermal vents south of Easter Island. The hairs on its arms are covered with bacteria.',
      baskingShark: 'The basking shark is the second-largest fish, after the whale shark. It filters plankton from the water it swims through.',
    },
    diel: { baskingShark: 'day' },
    turn: [['baskingShark', [0.7, 0.5, 0.15, 0.25]], ['bandedKrait oliveSeaSnake', [3.0, 3.0, 0.5, 0.2]]],
    tables: {
      reef: { list: [['blueStar', 2.5, 60], ...fs(1.8, 70), ['bandedKrait', 1.2, 120], ['oliveSeaSnake', 0.8, 150], ...frogs(1, 120)], night: fs(2, 60) },
      softcoral: { list: [['blueStar', 2, 70], ...fs(2.2, 60), ['bandedKrait', 1.2, 120], ['oliveSeaSnake', 0.8, 150], ...frogs(1, 120)], night: fs(2, 60) },
      anemone: { list: [['blueStar', 2, 70], ...fs(1.5, 80), ['bandedKrait', 0.8, 150]] },
      seagrass: { list: [['chipStar', 2.5, 60], ['bandedKrait', 0.8, 150], ['oliveSeaSnake', 0.6, 180]] },
      sandflat: { list: [['chipStar', 2, 70]] },
      kelp: { list: [['ochreStar', 2.5, 60], ['ochreStarOrange', 1.5, 80], ['sunflowerStar', 0.8, 160], ['baskingShark', 0.4, 600]] },
      otterkelp: { list: [['ochreStar', 2.5, 60], ['ochreStarOrange', 1.5, 80], ['sunflowerStar', 0.8, 160], ['baskingShark', 0.35, 600]] },
      tidepool: { list: [['ochreStar', 3, 50], ['ochreStarOrange', 2, 60]] },
      pelagic: { list: [['baskingShark', 0.5, 500]] },
      wreck: { list: [...frogs(1, 120), ['featherStar', 1, 100], ['featherStarBlack', 0.8, 100]] },
      wall: { list: [['blueStar', 1.2, 90], ...fs(2, 60), ...naut.list], night: naut.night, dusk: naut.dusk },
      seamount: { list: [...fs(1.5, 70), ...naut.list], night: naut.night, dusk: naut.dusk },
      bluehole: { list: [['blueStar', 1.5, 80], ...fs(1.2, 80), ...naut.list], night: naut.night, dusk: naut.dusk },
      vents: { list: [['yetiCrab', 3, 45]] },
      abyss: { list: [['bigfinSquid', 0.3, 600]] },
      deepplain: { list: [['bigfinSquid', 0.3, 600]] },
      hadal: { list: [['bigfinSquid', 0.2, 700]] },
    },
  };
}
