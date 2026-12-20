// Species pack: bluechase (see the hook at the end of species.js for the kit and what a pack returns).
// The hunters and prey of Blue Chase (zones/bluechase.js): sailfish that fold their sail to cruise and raise it to
// hunt, a blue marlin, dorado (mahi-mahi) that flash while they chase, flying fish and skipjack. Sardines, yellowfin
// tuna, rainbow runners and the sharks are the catalogue's own.
// `sail` (Encounter.SAIL): the animal's excitement, 0..1, eased by the encounter toward a target the scene sets (and
// raised while the group has an event such as a strike); written into the high bits of aAnim.y. The shader lights
// the markings up with it (the bars of a hunting sailfish, the flashing of a dorado) and, for a dorsal fin marked
// `fold`, raises the fin from folded along the back (0) to fully up (1). `cruise` is the resting value.
export default function pack(kit) {
  const { merge, C, SCHOOL, POD, S } = kit;
  const species = {
    // Indo-Pacific sailfish: a cobalt back, silver flanks with rows of pale blue bars, the sail a deep blue with dark
    // spots; at rest the sail lies folded in a groove along the back
    bcSailfish: merge(S.sailfish, {
      fins: { dorsal: [{ t0: 0.13, t1: 0.62, h: 0.27, shape: 'sail', sweep: 0.25, fold: true }] },
      col: C(0x14285a, 0xeef1f4, 0x7ad4ff, 0x1c3c8c, 0x0a1430, 0x3a70e0), pat: [1, 13, 0.2], pat2: [3, 26, 0.16], cs: [0.12, 0.3],
      sail: { cruise: 0.18 }, interest: 1.0,
      beh: { ...POD, n: [2, 5], speed: [1.4, 2.6], dist: [8, 30], routes: { cross: 2, oncoming: 1, overtake: 1, along: 1 } },
    }),
    // blue marlin: heavier than a sailfish, a short high-fronted dorsal fin that also folds down, long pectorals, a
    // stout spear; dark cobalt above, silvery white below, about fifteen pale blue bars that light up when it hunts
    bcMarlin: merge(S.sailfish, {
      body: { depth: 0.17, width: 0.78, tm: 0.33, nose: 0.9, tail: 1.3, ped: 0.06, pedW: 0.1, tEnd: 0.82 },
      fins: { dorsal: [{ t0: 0.14, t1: 0.6, h: 0.17, shape: [1, 0.8, 0.42, 0.24, 0.2, 0.18, 0.14], sweep: 0.25, fold: true }, { t0: 0.7, t1: 0.73, h: 0.04, shape: 'falcate' }],
        anal: [{ t0: 0.58, t1: 0.66, h: 0.09, shape: 'falcate', sweep: 0.8 }], pect: { h: 0.2, shape: 'falcate', dip: 0.2, sweep: 1.8 },
        pelv: { h: 0.08, dip: 1.4 }, caudal: { shape: 'lunate', size: 0.3 } },
      extra: { bill: { len: 0.2, r: 0.011, y: 0.004 } },
      col: C(0x0c2458, 0xe9edf1, 0x86d8ff, 0x16306e, 0, 0x3a68d8), pat: [1, 15, 0.16], pat2: [0, 1, 0], sheen: 0.85, cs: [0.15, 0.28], eye: { r: 0.011 },
      sail: { cruise: 0.1 }, interest: 1.2,
      mot: { amp: 0.04, waves: 0.65, c0: 0.04, beat: 0.9 },
      beh: { kind: 'solo', n: [1, 1], speed: [1.3, 2.2], zone: 'mid', dist: [12, 40], routes: { cross: 2, oncoming: 2, along: 1, overtake: 0.6 } }, size: [2.8, 3.8], hl: true,
    }),
    // dorado / mahi-mahi: brilliant green-gold with blue flecks; it flashes and its markings darken in a chase
    bcMahi: merge(S.mahi, {
      col: C(0x14a060, 0xf6d82a, 0x2a8cff, 0x1f9ab8, 0, 0x2ab0e0), pat: [3, 32, 0.2], sheen: 0.8, sail: { cruise: 0.05 },
      beh: { ...SCHOOL, n: [3, 8], speed: [1.6, 2.6], dist: [6, 26], routes: { cross: 2, oncoming: 1, along: 1, overtake: 1 } },
    }),
    // flying fish in loose schools just under the surface
    bcFlying: merge(S.flyingFish, {
      beh: { ...SCHOOL, n: [10, 26], speed: [1.3, 2.3], zone: 'surface', dist: [5, 24], routes: { cross: 2, along: 1, overtake: 1 } }, size: [0.3, 0.42],
    }),
    // skipjack tuna: small, dark violet-blue above, silver below with dark stripes along the lower flank
    bcSkipjack: merge(S.yellowfin, {
      body: { depth: 0.27, width: 0.8 },
      fins: { dorsal: [{ t0: 0.27, t1: 0.38, h: 0.08, shape: 'tri', sweep: 0.6 }, { t0: 0.5, t1: 0.55, h: 0.06, shape: 'falcate', sweep: 0.9 }],
        anal: [{ t0: 0.56, t1: 0.61, h: 0.05, shape: 'falcate', sweep: 0.9 }], pect: { h: 0.11 } },
      col: C(0x1c1e4e, 0xe6eaee, 0x303a58, 0x2a3050, 0x8a9ab0), pat: [2, 7, 0.22], pat2: [0, 1, 0], sheen: 0.9, cs: [0.2, 0.4],
      beh: { ...SCHOOL, n: [20, 50], speed: [1.6, 2.6], routes: { cross: 2, oncoming: 1, overtake: 1 } }, size: [0.5, 0.8],
    }),
  };
  const names = {
    bcSailfish: 'Indo-Pacific sailfish', bcMarlin: 'Blue marlin', bcMahi: 'Mahi-mahi (dorado)', bcFlying: 'Flying fish', bcSkipjack: 'Skipjack tuna',
  };
  // NOT on screen yet (docs/FACTS_PENDING.md): the source pages could not be opened from the build environment.
  const pendingFacts = {
    bcSailfish: 'Sailfish hunt in groups, raising their sails to herd sardines into tight balls and taking turns to slash at them with their bills.',
    bcMarlin: 'Blue marlin can light up the bars on their flanks when excited, and are among the fastest fish in the sea.',
    bcMahi: 'Mahi-mahi change colour rapidly while hunting, flashing through blue, green and gold.',
    bcFlying: 'Flying fish escape predators by leaping from the water and gliding on their enlarged pectoral fins.',
    bcSkipjack: 'Skipjack tuna are among the most abundant tunas, schooling in large numbers in warm ocean waters.',
  };
  const diel = { bcSailfish: 'day', bcMarlin: 'day', bcMahi: 'day', bcSkipjack: 'day' };
  return {
    species, names, pendingFacts, diel,
    turn: [['bcMarlin', [1.2, 0.6, 0.15, 0.5]], ['bcSkipjack', [1.4, 0.6, 0.15, 0.5]]],
  };
}
