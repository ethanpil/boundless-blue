// Species pack: rigreef (zones/rigreef.js). The cast of the oil-platform legs off southern California: the kelp-coast
// fishes of the catalogue (blacksmith, señoritas, garibaldi, sheephead, kelp bass, opaleye, giant sea bass, bat ray)
// with the rig's own crowd: a big silvery school of jack mackerel milling between the legs, rockfish under the braces
// (vermilion, copper, bocaccio), halfmoon, red rock crabs on the shell mounds, California sea lions that play round the
// jacket, and cormorants that dive from the surface down along the legs, driven by both feet.
// No new body plan file: the cormorant is a fish-plan body (a slim neck, a long slim bill, a stiff flat tail) with
// its webbed feet as flippers at the hips (motion mode 3: both feet kick together, as cormorants swim).
export default function pack(kit) {
  const { merge, fish, C, ST, SHOAL, SCHOOL, SOLO, HOVER, S, FACTS } = kit;
  const species = {
    // California sea lion at the rig: the catalogue's animal in playful groups of two to five
    rigSeaLion: merge(S.seaLion, { interest: 1.0, swarm: 2,
      beh: { n: [2, 5], speed: [1.4, 2.6], dist: [3, 12], routes: { cross: 3, oncoming: 2, escort: 1, overtake: 2 } } }),
    // cormorant (Brandt's / pelagic): glossy black-brown, a pale buff throat, a slim hooked bill; dives from the
    // surface, wings folded, kicking with both webbed feet
    cormorant: fish({
      det: 1,
      // (bill 0-0.08, head to 0.13, a long thin neck to 0.27, the body widest at 0.48, the rump to 0.82)
      body: { ...ST([0, 0.02, 0.05, 0.08, 0.1, 0.13, 0.17, 0.22, 0.28, 0.36, 0.46, 0.58, 0.7, 0.78, 0.84],
        [0, 0.004, 0.006, 0.009, 0.02, 0.024, 0.016, 0.017, 0.026, 0.045, 0.058, 0.056, 0.042, 0.026, 0],
        [0, 0.003, 0.005, 0.007, 0.015, 0.018, 0.015, 0.016, 0.026, 0.045, 0.058, 0.054, 0.036, 0.018, 0],
        [0, 0.003, 0.005, 0.007, 0.018, 0.022, 0.015, 0.016, 0.028, 0.05, 0.064, 0.06, 0.044, 0.028, 0]), parts: [[0, 0.085, 9]], n: 2.0 },
      fins: { dorsal: null, anal: null, pelv: null, pect: null, // (the wings are folded flat into the body)
        // the webbed feet at the hips: both kick together (FLIPPER parts stroke in mode 3)
        flip: { t: 0.75, span: 0.05, a: -0.9, h: 0.14, dip: 0.6, sweep: 2.2, shape: 'paddle', thick: 0.05, part: 7 },
        // a stiff tail fanned flat
        caudal: { shape: 'pointed', size: 0.13, horiz: true, thick: 0.03 } },
      eye: { t: 0.105, v: 0.35, r: 0.007 },
      col: C(0x16171a, 0x2a2622, 0xb89a70, 0x121316, 0, 0x3a3836), pat: [8, 0.1, 0.03], cs: [0.25, 0.9], sheen: 0.12, rough: 0.8, iris: 0.8, finEdge: 0,
      mot: { mode: 3, amp: 0.8, beat: 1.6, idle: 0.6 },
      beh: { kind: 'pod', n: [1, 3], speed: [1.3, 2.2], zone: 'mid', alt: [1, 6], dist: [4, 14], routes: { cross: 2, oncoming: 1, overtake: 1 } }, size: [0.7, 0.85], interest: 1.0,
    }),
    // jack mackerel: a slim silvery jack with a green back and a scute row along the flank, in huge milling schools
    jackMackerel: merge(S.sardine, {
      body: { depth: 0.2, width: 0.5, tm: 0.36, nose: 0.8, ped: 0.07 },
      fins: { dorsal: [{ t0: 0.3, t1: 0.42, h: 0.07, shape: 'tri' }, { t0: 0.45, t1: 0.74, h: 0.035, shape: 'long' }], anal: [{ t0: 0.55, t1: 0.74, h: 0.03, shape: 'long' }], caudal: { shape: 'forked', size: 0.22 } },
      col: C(0x3c6a6a, 0xeef2f2, 0x2a3c40, 0x8aa0a4), pat: [2, 9, 0.12], cs: [0.4, 0.45], sheen: 0.95,
      beh: { kind: 'bait', n: [240, 380], speed: [0.9, 1.4], zone: 'mid', spread: 1, dist: [4, 12] }, size: [0.28, 0.42],
    }),
    // red rock crab: brick red shell with black-tipped claws, on the shell mounds
    rockCrab: merge(S.deepCrab, { crab: { w: 0.3, l: 0.23, span: 0.6 }, col: C(0x9a2a1c, 0xe0b090, 0x1a1210, 0xa83822, 0, 0x2a0c08), size: [0.13, 0.19],
      beh: { kind: 'walk', n: [2, 6], spread: 2.5, speed: [0.04, 0.12], walk: 'wander' } }),
  };
  const rock = (o) => merge(S.kelpRockfish, o);
  // vermilion rockfish: red to orange-red, mottled grey on the back, black-edged fins; hangs under the braces
  species.vermilionRockfish = rock({ col: C(0xc8341e, 0xec8a62, 0x6a1a12, 0xd8402a, 0xb04030, 0x3a1010), pat: [6, 7, 0.4], cs: [-0.3, 0.2], finEdge: 0.5,
    beh: { ...HOVER, n: [3, 9], zone: 'mid', alt: [1, 4], speed: [0.04, 0.18], spread: 4 }, size: [0.35, 0.6] });
  // copper rockfish: brown-copper with orange and a pale band along the rear half of the lateral line
  species.copperRockfish = rock({ col: C(0x7a4e30, 0xe4c4a0, 0x4a2c1a, 0x9a6038, 0xf0d2a8, 0x3a2414), pat: [6, 6, 0.45], pat2: [12, 0.22, 0.05], cs: [-0.2, 0.25],
    beh: { ...HOVER, n: [1, 3], zone: 'floor', alt: [0.4, 2], speed: [0.03, 0.12], spread: 4 }, size: [0.3, 0.5] });
  // bocaccio: olive-brown to reddish, a big jaw; young ones gather in schools round the legs
  species.bocaccio = rock({ body: { depth: 0.26, snout: 0.2, nose: 0.8 }, col: C(0x8a5a40, 0xdcae8a, 0x4a3020, 0x9a6448, 0, 0x2a1a10), pat: [3, 12, 0.2], cs: [-0.1, 0.3],
    beh: { ...SCHOOL, n: [14, 40], speed: [0.2, 0.45], zone: 'mid', routes: { hold: 3, along: 1 } }, size: [0.3, 0.55] });
  // halfmoon: a blue-grey chub with a dark upper flank and a crescent tail, in loose groups in the midwater
  species.halfmoon = merge(S.opaleye, { body: { depth: 0.42, nose: 0.5 }, fins: { caudal: { shape: 'emarginate', size: 0.21 } },
    col: C(0x34506c, 0x9cb0c0, 0x1c2a3a, 0x3c5470, 0, 0x101820), pat: [3, 3, 0.12], iris: 0.2, beh: { ...SHOAL, n: [6, 18], zone: 'mid', alt: [1, 6] }, size: [0.25, 0.38] });
  // blacksmith in the big clouds that hang in the water between platform legs (the catalogue's animal, more of them);
  // with the travelling jack mackerel the zone's `ensure` pair (zones/rigreef.js): one of the two always leads the craft
  species.blacksmithCloud = merge(S.blacksmith, { beh: { ...SCHOOL, n: [110, 220], speed: [0.3, 0.6], zone: 'mid', routes: { hold: 2, swirl: 1 } } });
  // the same jack mackerel as a long travelling school (the bait-ball form above mills in place)
  species.jackRun = merge(species.jackMackerel, { beh: { ...SCHOOL, n: [120, 240], speed: [0.7, 1.1], zone: 'mid', dist: [3, 12], routes: { along: 2, cross: 2, hold: 1, swirl: 1 } } });
  const names = {
    rigSeaLion: 'California sea lion', cormorant: 'Cormorant', jackMackerel: 'Jack mackerel', jackRun: 'Jack mackerel', rockCrab: 'Red rock crab',
    vermilionRockfish: 'Vermilion rockfish', copperRockfish: 'Copper rockfish', bocaccio: 'Bocaccio', halfmoon: 'Halfmoon', blacksmithCloud: 'Blacksmith',
  };
  const facts = FACTS && FACTS.blacksmith ? { blacksmithCloud: FACTS.blacksmith } : {}; // (the catalogue animal's own sourced fact)
  // NOT on screen yet: drafted from memory and search results whose pages could not be opened from the build
  // environment (docs/FACTS_PENDING.md). The species hook ignores `pendingFacts`.
  const JACK = 'Jack mackerel school round platforms and reefs off California and can live for more than 30 years.';
  const pendingFacts = {
    cormorant: 'Cormorants chase fish underwater by kicking with both webbed feet together, their wings held against the body.',
    jackMackerel: JACK, jackRun: JACK,
    vermilionRockfish: 'Vermilion rockfish live among rocks and platform legs from about 50 to 150 m, the young ones shallower.',
    copperRockfish: 'Copper rockfish hold close to rocks and seldom move far from home.',
    bocaccio: 'Young bocaccio settle in large numbers on the legs of oil platforms off southern California.',
    halfmoon: 'Halfmoons are chubs that eat both seaweed and small animals.',
    rockCrab: 'Red rock crabs crack open snails and barnacles with their black-tipped claws.',
  };
  const diel = { cormorant: 'sun', rigSeaLion: 'day', jackMackerel: 'day', jackRun: 'day', halfmoon: 'day', blacksmithCloud: 'day' };
  return {
    species, names, facts, pendingFacts, diel,
    families: { rigreef: ['Rockfish', 'Surfperch', 'Wrasse', 'Damselfish', 'Sculpin', 'Goby', 'Blenny'] },
    turn: [['rigSeaLion', [2.4, 2.2, 1.8, 0.8]], ['cormorant', [2.4, 1.2, 0.6, 0.6]]],
    noGill: ['rigSeaLion', 'cormorant'],
  };
}
