// The cast of the Grouper Gathering (zones/grouperpass.js): the marbled groupers that gather in the pass, and two
// schooling reef fish. Sharks, fusiliers and barracuda are the Coral Triangle Pass pack's.
export default function pack(kit) {
  const { merge, C, S, SCHOOL, SHOAL } = kit;
  return {
    species: {
      // half a metre long, pale brown with dark marbled blotches and fine dots, a dark saddle on the tail stock
      gpGrouper: merge(S.coralGrouper, { det: 0, interest: 0.9, rough: 0.62, sheen: 0.1, finEdge: 0.25, body: { depth: 0.32, width: 0.56 },
        col: C(0xb89c78, 0xe4d8c0, 0x4c3a2c, 0x9c8262, 0, 0x5a4838), pat: [35, 15, 0.46], pat2: [25, 60, 0.5], cs: [-0.2, 0.4], mot: { amp: 0.05, beat: 1.1 },
        beh: { ...SCHOOL, n: [26, 64], speed: [0.2, 0.5], zone: 'mid', eye: [-2.6, -1.5], dist: [2, 11], routes: { hold: 4, along: 1 } }, size: [0.42, 0.66] }),
      // red snapper-like fish in a dense slow wall
      gpSnapper: merge(S.snapper, { interest: 0.8, col: C(0xd8604c, 0xf4d8cc, 0x9c3428, 0xc84a38, 0, 0x7a2820), pat: [2, 9, 0.1], sheen: 0.35,
        beh: { ...SCHOOL, n: [50, 130], speed: [0.25, 0.55], zone: 'mid', eye: [-1.4, 0.8], dist: [4, 13], routes: { hold: 3, along: 1 } }, size: [0.3, 0.45] }),
      // convict tang: silver-green with five thin black bars, grazing in crowds
      gpConvict: merge(S.bluetang, { det: 0, interest: 0.7, body: { depth: 0.5, nose: 0.75 }, col: C(0xd4dca8, 0xf6f6ea, 0x1a1a18, 0xc8d090, 0, 0x1a1a18), pat: [1, 4.6, 0.11], pat2: [0, 1, 0], finEdge: 0.1, sheen: 0.3,
        beh: { ...SHOAL, n: [24, 70], alt: [0.3, 1.6], spread: 5, speed: [0.25, 0.5] }, size: [0.14, 0.2] }),
    },
    names: { gpGrouper: 'Camouflage grouper', gpSnapper: 'Twinspot snapper', gpConvict: 'Convict tang' },
    pendingFacts: {
      gpGrouper: 'Camouflage groupers gather by the thousand in a few reef passes each year and spawn around the full moon.',
      gpConvict: 'Convict tangs graze in crowds, which lets them swamp the fish that guard patches of algae.',
    },
    diel: { gpSnapper: 'day', gpConvict: 'day' },
  };
}
