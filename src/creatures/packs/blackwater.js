// Species pack: blackwater (see the hook at the end of species.js for the kit and what a pack returns).
// The cast of the Blackwater Drift: larvae, pelagic snails, salps and other glassy drifters of the open sea, as the
// lamps find them. Body plans: plans/blackwater.js. Zone and table: zones/blackwater.js.
//
// Translucent species use the jelly material, where `sheen` is the opacity of the glass (0.2 a ghost, 0.5 milky).
// No facts here: a fact needs a source page that was opened and read (docs/SOURCES.md), and none was for these. The
// two below repeat, word for word, the facts of the catalogue species these swarms are variants of.
export default function pack(kit) {
  const { merge, fish, C, EEL, S } = kit;
  // Small drifters that keep the camera company through the zone (Encounter._recycle): members that fall behind are
  // set down again ahead, within `band` m of the camera's depth and `lat` m of its line (crowded toward it), and may
  // pass `near` m from the lens. The view is wide (62 degrees), so a 10 cm animal only reads within about 3 m: the
  // swarms have to be dense in a narrow tube around the route, not spread through the water.
  const near = (o) => ({ kind: 'drift', zone: 'mid', alt: null, speed: [0.04, 0.1], spread: 8, recycle: 'blackwater', band: 2, lat: 6, near: 0.6, ...o });
  // one-off drifters met along the route (tilt: the long axis lies nearly level). alt: null in both: fish() merges the
  // shoal preset's floor altitude into beh, and a drifter with one is placed on, and steers for, the sea floor
  // (300 m down here)
  const pass = (o) => ({ kind: 'drift', zone: 'mid', alt: null, speed: [0.04, 0.1], spread: 6, tilt: 0.12, ...o });
  const GLASS = { translucent: true, cs: [-2, 0], finEdge: 0, iris: 0, rough: 0.25, glowMode: 0, glow: 0, gill: false };
  const NOFIN = { dorsal: null, anal: null, pelv: null, pect: null, caudal: null };

  const species = {
    // ---- larval and juvenile fish ----
    // glass body with black pigment specks and a few orange ones; the first dorsal rays drawn out into a crest
    larvalFlounder: fish({
      plan: 'bwLarva', det: 0, ...GLASS, gill: undefined,
      body: { depth: 0.52, width: 0.14, tm: 0.42, nose: 0.75, tail: 1.3, ped: 0.1, tEnd: 0.86, n: 2.0 },
      fins: { dorsal: [{ t0: 0.16, t1: 0.84, h: 0.075, shape: 'long', sweep: 0.3 }], anal: [{ t0: 0.34, t1: 0.84, h: 0.07, shape: 'long', sweep: 0.3 }],
        pect: { t: 0.24, span: 0.02, a: 0, h: 0.06, dip: 0.2, sweep: 1 }, pelv: null, caudal: { shape: 'rounded', size: 0.16 } },
      eye: { t: 0.1, v: 0.25, r: 0.038 },
      larva: { rays: [{ t: 0.14, v: 1, n: 4, len: 0.75, w: 0.007, back: 0.85, rise: 0.45, fan: 0.3, span: 0.05 }] },
      col: C(0xdfeaf2, 0xe6f0f6, 0x1a1e24, 0xe4eef6, 0xffb040, 0x0c0e12), pat: [25, 16, 0.4], pat2: [3, 9, 0.3], sheen: 0.85,
      mot: { amp: 0.08, waves: 1.1, c0: 0.25, beat: 1.6, idle: 0.9 },
      beh: near({ n: [14, 22], tilt: 0.14 }), size: [0.07, 0.13], interest: 0.5,
    }),
    // a willow leaf of clear muscle with a pinhead: only the eye and the fine muscle bands show
    leptocephalus: merge(EEL, {
      plan: 'bwLarva', det: 0, ...GLASS,
      body: { depth: 0.17, width: 0.12, tm: 0.5, nose: 1.3, tail: 0.9, ped: 0.12, tEnd: 0.97, n: 2.0, segL: 1.8 },
      fins: { dorsal: [{ t0: 0.3, t1: 0.99, h: 0.012, shape: 'long', sweep: 0.2 }], anal: [{ t0: 0.5, t1: 0.99, h: 0.01, shape: 'long', sweep: 0.2 }],
        pect: null, pelv: null, caudal: { shape: 'pointed', size: 0.03 } },
      eye: { t: 0.025, v: 0.2, r: 0.012 },
      col: C(0xe6f0f8, 0xe6f0f8, 0x14181e, 0xe6f0f8, 0xf4f8ff, 0x101216), pat: [0, 1, 0], pat2: [1, 34, 0.3], sheen: 0.6,
      mot: { mode: 0, amp: 0.1, waves: 1.6, c0: 0.3, beat: 1.2, idle: 0.8 },
      beh: near({ n: [8, 14], tilt: 0.14, speed: [0.06, 0.14] }), size: [0.18, 0.38], interest: 0.55,
    }),
    // silver ribbon with a crimson crest and pelvic streamers longer than the fish
    ribbonfish: fish({
      plan: 'bwLarva', det: 1,
      body: { depth: 0.2, width: 0.2, tm: 0.16, nose: 0.6, tail: 0.75, ped: 0.06, tEnd: 0.95, n: 2.0, segL: 1.5 },
      fins: { dorsal: [{ t0: 0.1, t1: 0.94, h: 0.07, shape: 'long', sweep: 0.3 }], anal: null,
        pect: { t: 0.2, span: 0.015, a: -0.2, h: 0.05, dip: 0.3, sweep: 1.2 }, pelv: null, caudal: { shape: 'pointed', size: 0.07 } },
      eye: { t: 0.07, v: 0.25, r: 0.038 },
      larva: { rays: [{ t: 0.09, v: 1, n: 5, len: 0.8, w: 0.008, back: 0.9, rise: 0.5, fan: 0.25, span: 0.05, col: 0 },
        { t: 0.2, v: -1, n: 2, len: 0.9, w: 0.008, back: 0.95, rise: 0.25, fan: 0.5, col: 0 }] },
      // (sheen 0.45, not a mirror: a mirror has only black water to reflect here, and the fish went dark)
      col: C(0xd4dee8, 0xf4f8fc, 0x39404a, 0xe83048, 0x39404a, 0xd8c070), pat: [3, 5, 0.2], sheen: 0.45, cs: [0.3, 0.3], finRays: 0.8,
      mot: { amp: 0.09, waves: 1.3, c0: 0.3, beat: 1.4, idle: 0.8 },
      beh: pass({ n: [1, 3], speed: [0.08, 0.2] }), size: [0.12, 0.25], interest: 0.7,
    }),

    // ---- salps and their kin ----
    // a clear barrel pumping itself along: white muscle hoops, the orange gut at the rear
    salp: fish({
      plan: 'bwSalp', det: 1, ...GLASS, salp: { solo: true }, eye: null, fins: NOFIN,
      col: C(0xdcecff, 0xdcecff, 0xff7a30, 0xcfe4ff, 0xf2f8ff, 0x80d8ff), pat: [0, 1, 0], pat2: [1, 9, 0.2], sheen: 0.45, glowMode: 2, glow: 0.2,
      mot: { mode: 5, amp: 1.4, waves: 0, c0: 0, beat: 0.5, idle: 0.6 },
      beh: near({ n: [14, 22], tilt: 0.5 }), size: [0.12, 0.24], interest: 0.4,
    }),
    // the aggregate generation: two rows of zooids, each with its own bead of a gut, snaking along as one
    salpChain: fish({
      plan: 'bwSalp', det: 1, ...GLASS, salp: { n: 24 }, eye: null, fins: NOFIN,
      col: C(0xdcecff, 0xdcecff, 0xff6a28, 0xcfe4ff, 0, 0x7ad0ff), pat: [0, 1, 0], pat2: [0, 1, 0], sheen: 0.5, glowMode: 2, glow: 0.3,
      mot: { mode: 11, amp: 0.07, waves: 0.9, c0: 0, beat: 0, idle: 0.12 },
      beh: pass({ n: [1, 2], spread: 7, speed: [0.03, 0.07] }), size: [0.7, 1.8], interest: 0.75,
    }),
    // a colony of thousands in one hollow tube; its light comes in specks and in slow waves along it
    pyrosome: fish({
      plan: 'bwPyro', det: 2, ...GLASS, eye: null, fins: NOFIN,
      col: C(0xf0b8c0, 0xf0c0c8, 0x9ff0e0, 0xf0b8c0, 0x60e8ff, 0x48e0ff), pat: [25, 26, 0.35], pat2: [14, 1.6, 0.18], sheen: 0.42, glowMode: 3, glow: 0.4,
      mot: { mode: 11, amp: 0.03, waves: 0.5, c0: 0, beat: 0, idle: 0.08 },
      beh: pass({ n: [1, 1], tilt: 0.1, speed: [0.02, 0.05], spread: 4 }), size: [1.0, 2.6], interest: 0.95,
    }),
    // the house: an outer balloon of mucus (specks of light in it), the ribbed filter inside, the tadpole beating its tail
    larvacean: fish({
      plan: 'bwHouse', det: 1, ...GLASS, eye: null, fins: NOFIN,
      col: C(0xd8e6f8, 0xd8e6f8, 0xf2f6ff, 0xe4eefa, 0x9ad8ff, 0x58c8ff), pat: [1, 13, 0.3], pat2: [25, 22, 0.6], sheen: 0.32, glowMode: 3, glow: 0.3,
      mot: { mode: 11, amp: 0.006, waves: 0.4, c0: 0, beat: 0, idle: 0.9 },
      beh: pass({ n: [1, 2], tilt: 0.1, speed: [0.01, 0.03], spread: 6 }), size: [0.5, 1.0], interest: 0.8,
    }),
    // a house thrown away: it collapses and sinks, shreds streaming behind (tilt -1: the drift heads down)
    sinker: fish({
      plan: 'bwHouse', det: 1, ...GLASS, house: { empty: true }, eye: null, fins: NOFIN,
      col: C(0xd0dcec, 0xd0dcec, 0xe8f0fa, 0xdfe8f4, 0, 0x60c0ff), pat: [0, 1, 0], pat2: [0, 1, 0], sheen: 0.4,
      mot: { mode: 11, amp: 0.02, waves: 0.5, c0: 0, beat: 0, idle: 0.1 },
      beh: near({ n: [9, 14], tilt: -1, speed: [0.03, 0.06], near: 1.2 }), size: [0.18, 0.4], interest: 0.15,
    }),
    // the amphipod that hollows out a salp and rides in the barrel
    phronima: fish({
      plan: 'bwPhron', det: 1, ...GLASS, eye: null, fins: NOFIN,
      col: C(0xdcecff, 0xdcecff, 0x7a2a22, 0xf0d0c8, 0, 0x101010), pat: [0, 1, 0], pat2: [0, 1, 0], sheen: 0.5,
      mot: { mode: 5, amp: 0.8, waves: 0, c0: 0, beat: 0.6, idle: 0.7 },
      beh: near({ n: [10, 16], tilt: 0.3, speed: [0.05, 0.1] }), size: [0.07, 0.13], interest: 0.5,
    }),

    // ---- comb jellies ----
    // a clear ribbon: light runs along it in slow bands, and both edges shine
    venusGirdle: fish({
      plan: 'bwGirdle', det: 1, ...GLASS, eye: null, fins: NOFIN,
      col: C(0xe0ecff, 0xe0ecff, 0xa8fff0, 0xe0ecff, 0xd0a8ff, 0x70ffe0), pat: [14, 2.2, 0.25], pat2: [12, 0.92, 0.09], sheen: 0.36, glowMode: 3, glow: 0.3,
      mot: { mode: 11, amp: 0.085, waves: 1.3, c0: 0, beat: 0, idle: 0.16 },
      beh: pass({ n: [1, 2], speed: [0.03, 0.08], spread: 7 }), size: [0.5, 1.2], interest: 0.75,
    }),
    // (glow 0.6: the catalogue's 1.5 is for comb jellies seen at a distance; a hand's width from the lamps it burned white)
    bwComb: merge(S.combJelly, { glow: 0.6, beh: near({ n: [16, 26], speed: [0.03, 0.08] }), size: [0.1, 0.2], interest: 0.4 }),

    // ---- swimming snails and worms ----
    // a glassy coiled shell rowing with two wings
    seaButterfly: merge(S.seaAngel, {
      body: { depth: 0.7, width: 0.9, tm: 0.5, nose: 0.8, tail: 0.8, ped: 0.3, tEnd: 0.92, n: 2.0 },
      fins: { flip: { t: 0.14, span: 0.1, a: 0.3, h: 0.62, dip: -0.15, sweep: 0.1, shape: 'paddle', thick: 0.03, part: 7 } },
      col: C(0xe8e2d8, 0xf0ebe2, 0x70405e, 0xdfe8f4, 0, 0x70405e), pat: [5, 1, 0.16], sheen: 0.5,
      beh: near({ n: [18, 28], tilt: 0.7, speed: [0.03, 0.08] }), size: [0.045, 0.08], interest: 0.4,
    }),
    bwAngel: merge(S.seaAngel, { beh: near({ n: [16, 24], tilt: 0.6, speed: [0.03, 0.08] }), size: [0.045, 0.08] }),
    // a clear worm rowing with a paddle on every segment, two long cirri trailing; it glows yellow
    tomopteris: fish({
      plan: 'bwLarva', det: 0, ...GLASS, eye: null,
      body: { depth: 0.075, width: 1.0, tm: 0.3, nose: 0.6, tail: 0.8, ped: 0.2, tEnd: 0.97, n: 2.0, segL: 1.4 },
      fins: { ...NOFIN, pect: { t: 0.08, span: 0.82, a: 0, aSpan: 0, h: 0.13, dip: 0.05, sweep: 0.3, spikes: 13, shape: [0.7, 1, 1, 0.9, 0.75, 0.55, 0.3], thick: 0.05 } },
      larva: { rays: [{ t: 0.05, v: 1, n: 2, len: 0.85, w: 0.006, back: 0.95, rise: 0.04, fan: 0.9, taper: 0, col: 0.3 }] },
      col: C(0xe4eef8, 0xe4eef8, 0xffd050, 0xdceaf6, 0, 0xffe060), pat: [12, 0.0, 0.25], sheen: 0.6, glowMode: 3, glow: 0.4,
      mot: { amp: 0.1, waves: 1.5, c0: 0.4, beat: 2.2, idle: 1.2 },
      beh: near({ n: [12, 18], tilt: 0.2, speed: [0.08, 0.16] }), size: [0.1, 0.2], interest: 0.45,
    }),

    // ---- octopuses of the open sea ----
    // the female in the thin ribbed case she makes; silver and rust, big gold eyes
    paperNautilus: fish({
      plan: 'bwArgo', det: 1, eye: null, fins: NOFIN, gill: false,
      col: C(0xf2eee4, 0xfffaf0, 0x9a4a38, 0xe0c4c8, 0x6a4a3a, 0xd8a848), pat: [0, 1, 0], pat2: [0, 1, 0], cs: [-0.2, 0.1], iris: 0.8, sheen: 0.35, rough: 0.35,
      mot: { mode: 5, amp: 0.5, waves: 0, c0: 0, beat: 0.5, idle: 0.5 },
      beh: pass({ n: [1, 3], tilt: 0.2, speed: [0.05, 0.12], spread: 5 }), size: [0.1, 0.2], interest: 0.8,
    }),
    // the female, her long dorsal arms spreading a crimson web with a golden hem behind her
    blanketOctopus: fish({
      plan: 'bwBlanket', det: 1, eye: null, fins: NOFIN, gill: false,
      col: C(0x4a3c96, 0xd8c8d8, 0xffc24a, 0xb01848, 0x241848, 0xe8c060), pat: [0, 1, 0], pat2: [30, 8, 1], cs: [0.0, 0.3], iris: 0.7, sheen: 0.55, rough: 0.3,
      mot: { mode: 5, amp: 0.7, waves: 0, c0: 0, beat: 0.45, idle: 0.4 },
      // (close and slow: she does not glow, and the lamps reach about 12 m)
      beh: { kind: 'solo', n: [1, 1], speed: [0.25, 0.45], zone: 'mid', alt: null, dist: [2, 5], routes: { cross: 1, oncoming: 1, along: 3 } },
      size: [1.2, 2.0], hl: true, interest: 1,
    }),
  };

  return {
    species,
    names: {
      larvalFlounder: 'Larval flounder', leptocephalus: 'Eel larva (leptocephalus)', ribbonfish: 'Juvenile ribbonfish',
      salp: 'Salp', salpChain: 'Salp chain', pyrosome: 'Pyrosome', larvacean: 'Giant larvacean', sinker: 'Sinking larvacean house',
      phronima: 'Barrel amphipod (Phronima)', venusGirdle: 'Venus girdle', bwComb: 'Comb jelly', seaButterfly: 'Sea butterfly',
      bwAngel: 'Sea angel', tomopteris: 'Gossamer worm (Tomopteris)', paperNautilus: 'Paper nautilus', blanketOctopus: 'Blanket octopus',
    },
    facts: {
      bwComb: 'Comb jellies swim with rows of beating cilia that scatter light into rainbows.',
      bwAngel: 'Sea angels are swimming snails that flap two wing-like lobes; they eat sea butterflies.',
    },
    // the case and the web keep their shape in a turn
    turn: [['paperNautilus', [3, 0, 0, 0.15]], ['blanketOctopus', [1.4, 0.3, 0.1, 0.15]]],
  };
}
