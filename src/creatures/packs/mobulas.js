// The cast of Mobula Party (zones/mobulas.js): pygmy devil rays, a little over a metre across, in the builds the
// scene needs. The rest of the zone is the catalogue's own.
export default function pack(kit) {
  const { merge, C, S } = kit;
  // slate back with a blue cast, a clean white belly, a pale edge along the wing
  const col = C(0x36465e, 0xf6f6f2, 0x2a384e, 0x36465e, 0xf0f0ec);
  const species = {
    // schools of a dozen to a few dozen that lead the craft or stream past it
    mobulaRun: merge(S.devilRay, { col, interest: 0.95,
      beh: { kind: 'school', n: [34, 80], speed: [1.0, 1.4], zone: 'mid', dist: [6, 22], spacing: 1.0, routes: { oncoming: 2, along: 2, cross: 1.5, overtake: 1 } } }),
    // the slow tornado (scenes/mobulas.js)
    mobulaMill: merge(S.devilRay, { col, interest: 1.0, beh: { kind: 'mill', n: [40, 90], speed: [1.0, 1.25], zone: 'mid', dist: [6, 22] } }),
    // twos to fives close by, a finer build
    mobulaPair: merge(S.devilRay, { det: 1, col, interest: 0.95, hl: true, size: [0.48, 0.54],
      beh: { kind: 'pod', n: [2, 5], speed: [0.9, 1.3], zone: 'mid', dist: [4, 13], routes: { cross: 2, oncoming: 2, along: 1 } } }),
    // the leapers and the somersaulting ones
    mobulaLeap: merge(S.devilRay, { det: 1, col, interest: 1.1, size: [0.5, 0.56], beh: { kind: 'solo', n: [1, 1], speed: [1.0, 1.5], zone: 'mid', dist: [4, 14] } }),
  };
  const n = 'Pygmy devil ray', names = {}, pendingFacts = {};
  for (const k in species) names[k] = n;
  pendingFacts.mobulaRun = 'Pygmy devil rays gather in schools that can number in the thousands.';
  pendingFacts.mobulaLeap = 'Devil rays leap from the water and land flat with a loud slap; nobody knows for certain why.';
  return { species, names, pendingFacts, turn: [['mobulaRun mobulaMill mobulaPair mobulaLeap', [1.5, 0.3, 0.1, 0.85]]], noGill: Object.keys(species) };
}
