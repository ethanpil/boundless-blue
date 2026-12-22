// Species pack: galapagos (see the hook at the end of species.js for the kit and what a pack returns).
// The cast of the Galápagos lava shore (zones/galapagos.js): marine iguanas grazing and swimming, Galápagos penguins
// and sea lions, black-striped salema in dense schools, the commoner shore fishes, Galapagos sharks, golden cownose
// rays in formation and Sally Lightfoot crabs. Animals the zone shares with other zones (green turtles, scalloped
// hammerheads, Moorish idols, bigeye trevally, whale shark, ocean sunfish) are the catalogue's own.
// The 'iguana' body plan is in creatures/plans/galapagos.js.
export default function pack(kit) {
  const { merge, C, WALKER, SHARK, SHOAL, SCHOOL, SOLO, POD, S } = kit;
  // dark grey-black skin with paler mottling; the dull red blotches hint at the animals of the southern islands
  // (pattern colour: the pale grey of dried salt, which the plan puts on the head top and the crest; sizes are a
  // little over life size, up to 1.5 m against about 1.3 m, so they read from the route)
  const IGUANA = { plan: 'iguana', det: 1, ...WALKER, col: C(0x1e1f1e, 0x3c3c37, 0xbdbcab, 0x1e1f1e, 0x4a3a34, 0x1e1f1e),
    pat: [6, 9, 0.4], pat2: [6, 4.5, 0.33], cs: [-0.2, 0.2], sheen: 0.1, rough: 0.6, gill: false, interest: 0.95 };
  const species = {
    // grazing on a rock: clinging with all four feet, the head working at the algae, the tail swinging in the surge
    marineIguana: { ...IGUANA, iguana: { crest: 1.3, limb: 1.35, pale: 1 },
      mot: { mode: 10, amp: 0.8, waves: 0, c0: 0, beat: 3, idle: 1.5 },
      beh: { kind: 'walk', n: [5, 9], spread: 2.6, speed: [0.03, 0.07], walk: 'wander' }, size: [1.05, 1.5] },
    // swimming: legs trailing along the flanks, driven by the flattened tail, between the surface and the rocks
    iguanaSwim: { ...IGUANA, iguana: { swim: true, crest: 1.3, limb: 1.35 },
      mot: { mode: 0, amp: 0.1, waves: 1.15, c0: 0.04, beat: 1.25, idle: 0.5 },
      beh: { ...POD, n: [1, 3], speed: [0.35, 0.6], zone: 'surface', alt: [1, 3], dist: [3, 10], routes: { cross: 2, oncoming: 1, along: 1 } }, size: [0.95, 1.4] },
    // Galápagos penguin: about half a metre, black above and white below, a thin white line round the side of the head
    // and a dark band along the flank; flies through the water in small fast groups
    galPenguin: merge(S.emperorPenguin, {
      col: C(0x15181c, 0xf2f2ee, 0xf2f2ee, 0x15181c, 0x15181c, 0x3a3230), pat: [8, 0.135, 0.012], pat2: [12, -0.42, 0.07], cs: [0.0, 0.9],
      mot: { beat: 1.9 }, hemi: null, size: [0.46, 0.53], swarm: 2,
      beh: { kind: 'pod', n: [4, 9], speed: [2.2, 3.6], zone: 'surface', alt: [1, 4], dist: [3, 12], dart: 1, routes: { cross: 2, oncoming: 1, escort: 1 } },
    }),
    // Galápagos sea lion: built like the California sea lion, a little smaller
    // (in twos to fours, passing close: across the bow, head-on, and coming up alongside from behind)
    galSeaLion: merge(S.seaLion, { col: C(0x564638, 0x7c6850, 0, 0x33281e), size: [1.4, 2.0], hemi: null, interest: 0.9, swarm: 2, // (two pods at once)
      beh: { n: [2, 4], speed: [1.3, 2.4], dist: [3, 12], routes: { cross: 3, oncoming: 3, escort: 1, overtake: 2 } } }),
    // black-striped salema: a slender silvery grunt with dark stripes along the back and flanks, in dense schools
    galSalema: merge(S.sardine, {
      body: { depth: 0.23, width: 0.5, tm: 0.36, nose: 0.85 },
      fins: { dorsal: [{ t0: 0.3, t1: 0.42, h: 0.07, shape: 'tri' }, { t0: 0.46, t1: 0.68, h: 0.045, shape: 'long' }], caudal: { shape: 'forked', size: 0.21 } },
      col: C(0x6f8a94, 0xf0f3f2, 0x14181c, 0x9aa6a4), pat: [2, 9, 0.36], cs: [0.3, 0.5], sheen: 0.85,
      beh: { kind: 'bait', n: [320, 480], speed: [0.8, 1.3], zone: 'mid', spread: 1, dist: [4, 12] }, size: [0.17, 0.27],
    }),
    // razor surgeonfish: grey, a dark bar through the eye, a bright yellow tail; grazes the rocks in large schools
    galSurgeon: merge(S.bluetang, {
      body: { depth: 0.5, nose: 0.75 },
      col: C(0x7d888e, 0xaab2b4, 0x17191d, 0x6c767c, 0xf2d21c, 0x17191d), pat: [8, 0.1, 0.028], pat2: [23, 0.8, 0], finEdge: 0.2, sheen: 0.3,
      beh: { ...SHOAL, n: [22, 52], alt: [0.3, 1.8], spread: 6, speed: [0.25, 0.5] }, size: [0.24, 0.36],
    }),
    // king angelfish: dark blue, a white bar down the flank behind the head, yellow-orange tail, blue fin margins
    galKingAngel: merge(S.emperorAngel, {
      col: C(0x1b2850, 0x232f58, 0xf4f4f0, 0x1b2850, 0xf2a41c, 0x3f84ff), pat: [8, 0.31, 0.017], pat2: [23, 0.79, 0], finEdge: 0.6,
      beh: { ...SOLO, n: [1, 3], speed: [0.25, 0.5], dist: [3, 12] }, size: [0.24, 0.36],
    }),
    // Mexican hogfish (initial phase): reddish, yellow toward the tail, a dark stripe along the upper flank
    galHogfish: merge(S.sheephead, {
      body: { bumps: [['t', 0.1, 0.05, 0.05]] },
      col: C(0xc4523a, 0xe8a374, 0x2a1c1c, 0xd9a232, 0xf0c232, 0x2a1c1c), pat: [12, 0.38, 0.07], pat2: [23, 0.6, 0.6],
      beh: { ...SOLO, n: [1, 3], speed: [0.3, 0.6] }, size: [0.3, 0.5],
    }),
    // bluechin parrotfish (terminal male): turquoise with salmon scale edges and a blue chin
    galParrot: merge(S.parrotfish, {
      body: { bumps: [['t', 0.06, 0.05, 0.02]] },
      col: C(0x1f9aa2, 0x5ccabb, 0xe39a6c, 0x2a8ccf, 0x2c66d6, 0xff9a70), pat: [4, 30, 0.2], pat2: [22, 0.055, 0.5], finEdge: 0.7,
      beh: { ...SHOAL, n: [2, 6], alt: [0.3, 1.5] }, size: [0.4, 0.7],
    }),
    // giant damselfish: a big dark damsel with pale blue fin margins, holding a patch of rock
    galDamsel: merge(S.garibaldi, {
      col: C(0x1d2942, 0x2b3a58, 0x121a2c, 0x19233c, 0, 0x74b6ff), cs: [-0.3, 0.1], finEdge: 0.75, sheen: 0.2,
      beh: { ...SHOAL, n: [1, 4], spread: 3, speed: [0.2, 0.45], alt: [0.3, 1.2] }, size: [0.2, 0.3],
    }),
    // Galapagos shark: a big brownish-grey requiem shark with a tall first dorsal fin and dusky fin tips
    galShark: merge(SHARK, {
      body: { depth: 0.175 },
      fins: { dorsal: [{ t0: 0.31, t1: 0.45, h: 0.15, shape: 'shark', sweep: 0.7, thick: 0.06 }, { t0: 0.64, t1: 0.68, h: 0.035, shape: 'shark', sweep: 0.8 }], pect: { h: 0.2 } },
      col: { d: 0x6c675e, b: 0xeceae4, f: 0x6c675e, a: 0x34322f }, finEdge: 0.45, cs: [-0.05, 0.3],
      beh: { ...POD, n: [1, 4], speed: [0.8, 1.3], dist: [8, 30], routes: { cross: 2, oncoming: 1, along: 1 } }, size: [2.2, 3.0], interest: 0.85,
    }),
    // golden cownose ray: golden brown above and white below, travelling in schools
    galCowray: merge(S.eagleRay, {
      col: C(0x9c7a3c, 0xf2f0e8, 0x9c7a3c, 0x9c7a3c), pat: [0, 1, 0], pat2: [0, 1, 0], cs: [0.0, 1.0],
      beh: { kind: 'school', n: [9, 24], speed: [0.8, 1.2], zone: 'mid', dist: [8, 30], routes: { cross: 2, oncoming: 1, along: 1 } }, size: [1.4, 1.9], hl: false, interest: 0.9,
    }),
    // Sally Lightfoot crab: red-orange above, pale blue below, on wet lava at the surge line
    galCrab: { plan: 'crab', det: 1, ...WALKER, crab: { w: 0.3, l: 0.26, span: 0.62 },
      col: C(0xd8431c, 0x9cc2e2, 0xf2c244, 0xd9521c, 0, 0x8c1c10), pat: [25, 30, 0.5], cs: [-0.3, 0.3], iris: 0.2,
      mot: { mode: 10, amp: 0.8, waves: 0, c0: 0, beat: 8, idle: 0.1 },
      beh: { kind: 'walk', n: [6, 12], spread: 3, speed: [0.08, 0.2], walk: 'wander' }, size: [0.18, 0.26] },
  };
  // the same fish as a long travelling school (the bait-ball form mills in place and is the one hunters strike)
  species.galSalemaRun = merge(species.galSalema, { beh: { ...SCHOOL, n: [140, 280], speed: [0.6, 1.0], zone: 'mid', dist: [3, 12], routes: { along: 2, cross: 2, hold: 1, swirl: 1 } } });
  const names = {
    marineIguana: 'Marine iguana', iguanaSwim: 'Marine iguana', galPenguin: 'Galápagos penguin', galSeaLion: 'Galápagos sea lion',
    galSalema: 'Black-striped salema', galSalemaRun: 'Black-striped salema', galSurgeon: 'Razor surgeonfish', galKingAngel: 'King angelfish',
    galHogfish: 'Mexican hogfish', galParrot: 'Bluechin parrotfish', galDamsel: 'Giant damselfish', galShark: 'Galapagos shark',
    galCowray: 'Golden cownose ray', galCrab: 'Sally Lightfoot crab',
  };
  // NOT on screen yet: these facts were written from search results, and their source pages could not be opened
  // from the build environment (docs/FACTS_PENDING.md lists the claimed sources). Once a page has been opened and
  // read, move the entry to a `facts` object returned below and list it in docs/SOURCES.md. The species hook
  // ignores `pendingFacts`.
  const SALEMA = 'Black-striped salema live only around the Galápagos, where they gather in large schools by day.';
  const pendingFacts = {
    marineIguana: 'Marine iguanas are the only lizards known to forage in the sea; they live off the algae that grow there.',
    iguanaSwim: 'A marine iguana\'s feeding dive usually lasts 5 to 10 minutes; afterwards it warms up again in the sun on the rocks.',
    galPenguin: 'The Galápagos penguin is the most northerly penguin: its range lies on the equator.',
    galSeaLion: 'Galápagos sea lions feed mostly on sardines, and sometimes travel 10 to 15 km from the coast to hunt.',
    galSalema: SALEMA, galSalemaRun: SALEMA,
    galSurgeon: 'The razor surgeonfish was first described from the Galápagos, in 1846; it forms large schools on shallow reefs.',
    galKingAngel: 'Adult king angelfish have been seen cleaning parasites off sharks.',
    galHogfish: 'A Mexican hogfish starts life as a female and later becomes a male; large males grow a hump between the eyes.',
    galShark: 'Galapagos sharks keep mostly to oceanic islands, where they are often the most abundant shark in shallow water.',
    galCowray: 'Golden cownose rays are often found in schools.',
    galCrab: 'Sally Lightfoot crabs have been seen picking ticks off marine iguanas.',
  };
  // ('sun': not at all after dark; iguanas spend the night ashore and penguins hunt by sight)
  const diel = { marineIguana: 'sun', iguanaSwim: 'sun', galPenguin: 'sun', galSeaLion: 'sun', galSalema: 'day', galSalemaRun: 'day', galSurgeon: 'day',
    galKingAngel: 'day', galHogfish: 'day', galParrot: 'day', galDamsel: 'day' };
  return {
    species, names, pendingFacts, diel,
    families: { galapagos: ['Wrasse', 'Damselfish', 'Grunt', 'Hawkfish', 'Blenny', 'Snapper', 'Chub', 'Goby'] },
    turn: [['galSeaLion', [2.4, 2.2, 1.8, 0.8]], ['galPenguin', [2.2, 0.6, 0.5, 0.7]], ['galShark', [1.5, 2.0, 0.3, 0.4]],
      ['galCowray', [1.2, 0.3, 0.1, 0.75]], ['iguanaSwim', [2.0, 2.2, 0.3, 0.2]]],
    noGill: ['marineIguana', 'iguanaSwim', 'galSeaLion', 'galPenguin'],
  };
}
