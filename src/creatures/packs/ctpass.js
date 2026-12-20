// Species pack: ctpass (see the hook at the end of species.js for the kit and what a pack returns).
// The cast of Coral Triangle Pass (zones/ctpass.js): mostly the catalogue's own reef animals (anthias, fusiliers,
// sweetlips, trevally, turtles, mantas, cleaner wrasse), plus the forms this current-swept channel needs: big
// streams of sea goldies and fusiliers, the chevron barracuda that mill in a tornado, giant trevally that strike the
// bait, grey reef sharks hanging in the current and the silverside bait balls they hunt.
export default function pack(kit) {
  const { merge, C, SHARK, SHOAL, SCHOOL, POD, S } = kit;
  const species = {
    // sea goldie (lyretail anthias): orange females in clouds over the wall, a few magenta males among them
    ctpAnthias: merge(S.anthias, {
      col: C(0xff7a2a, 0xffb070, 0xffe08a, 0xff6a24, 0, 0xc23cff), pat: [12, 0.1, 0.06], finEdge: 0.7,
      beh: { ...SHOAL, n: [35, 80], alt: [0.5, 4.5], spread: 9, speed: [0.3, 0.8] }, size: [0.08, 0.13],
    }),
    // yellowback fusilier: blue below a yellow back and tail, streaming along the walls in the current
    ctpFusilier: merge(S.fusilier, {
      col: C(0x2f74e0, 0xdce8f8, 0xf6cf20, 0xf6cf20, 0xf6cf20, 0x101010), pat: [23, 0.55, 1], pat2: [12, 0.74, 0.12],
      beh: { ...SCHOOL, n: [40, 90], speed: [0.7, 1.2], zone: 'mid', dist: [3, 12], routes: { pace: 2, swirl: 2, along: 1, cross: 1, hold: 1 } }, size: [0.2, 0.32],
    }),
    // chevron barracuda: silver with dark chevron bars, in a tight milling column (the tornado) or a slow school
    ctpBarracuda: merge(S.barracuda, {
      col: C(0x5c6c76, 0xeef2f4, 0x1e2a34, 0x5a6870), pat: [1, 16, 0.2], sheen: 0.95,
      beh: { kind: 'mill', n: [60, 130], speed: [0.5, 0.8], zone: 'mid', spread: 1, dist: [5, 14] }, size: [0.75, 1.1], interest: 1.0,
    }),
    // giant trevally: big, deep-bodied, dark silver-grey with a steep head; hunts in small groups
    giantTrevally: merge(S.jack, {
      body: { depth: 0.36, nose: 0.5, snout: 0.05 },
      col: C(0x4a5056, 0xd8dcdc, 0x1a1c1e, 0x3a3e42, 0, 0x101010), pat: [3, 40, 0.1], cs: [-0.15, 0.35], sheen: 0.7, finEdge: 0.2,
      beh: { kind: 'school', n: [2, 6], speed: [0.9, 1.6], zone: 'mid', dist: [3, 14], routes: { cross: 2, along: 1, oncoming: 1 } }, size: [0.9, 1.5], interest: 0.85,
    }),
    // grey reef shark: grey above, white below, a broad black trailing edge on the tail; holds in the current off walls
    ctpGreyReef: merge(SHARK, {
      col: { d: 0x6c7378, b: 0xeef0f0, f: 0x6c7378, a: 0x16181a }, finEdge: 0.55, cs: [-0.05, 0.35],
      beh: { ...POD, n: [2, 6], speed: [0.6, 1.1], dist: [5, 22], routes: { along: 2, oncoming: 2, cross: 1 } }, size: [1.4, 1.9], interest: 0.9,
    }),
    // silversides balled up in mid water: the bait the trevally and sharks strike
    ctpSilverside: merge(S.silverside, { beh: { kind: 'bait', n: [240, 400], speed: [0.6, 1.1], zone: 'mid', spread: 1, dist: [4, 12] } }),
  };
  // the fusiliers as a long travelling stream (the main form mills and holds along the walls too)
  species.ctpFusilierRun = merge(species.ctpFusilier, { beh: { n: [70, 140], speed: [0.9, 1.4], routes: { pace: 3, along: 1, oncoming: 1 } } });
  const names = {
    ctpAnthias: 'Sea goldie', ctpFusilier: 'Yellowback fusilier', ctpFusilierRun: 'Yellowback fusilier', ctpBarracuda: 'Chevron barracuda',
    giantTrevally: 'Giant trevally', ctpGreyReef: 'Grey reef shark', ctpSilverside: 'Silverside',
  };
  // NOT on screen yet: written from memory, their source pages could not be opened from the build environment
  // (docs/FACTS_PENDING.md). Move one to `facts` only after reading its page, and list it in docs/SOURCES.md.
  const pendingFacts = {
    ctpAnthias: 'Sea goldies live in harems: when the male dies, the largest female changes sex and takes his place.',
    ctpFusilier: 'Fusiliers feed on plankton in mid water by day and shelter in the reef at night.',
    ctpBarracuda: 'Chevron barracuda gather by day in large, slowly circling schools.',
    giantTrevally: 'Giant trevally are the largest of the trevallies and hunt fish around reefs and channels, often in small groups.',
    ctpGreyReef: 'Grey reef sharks often gather on the current-swept outer edges of reefs and channels.',
  };
  const diel = { ctpAnthias: 'day', ctpFusilier: 'day', ctpFusilierRun: 'day', ctpBarracuda: 'day' };
  return {
    species, names, pendingFacts, diel,
    turn: [['ctpGreyReef', [1.5, 2.0, 0.3, 0.4]], ['giantTrevally', [1.6, 1.2, 0.2, 0.5]]],
    noGill: ['ctpGreyReef'],
  };
}
