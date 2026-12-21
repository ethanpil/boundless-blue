// Species pack: sardinerun (see the hook at the end of species.js for the kit and what a pack returns).
// The cast of the Sardine Run (zones/sardinerun.js): southern African sardines (pilchards) in streaming shoals and in
// bait balls, the common dolphins that herd them, copper sharks (bronze whalers) and dusky sharks, Cape fur seals,
// shad, Bryde's whales and the Cape gannets that plunge in from the air. The 'gannet' body plan is in
// creatures/plans/sardinerun.js; the bait-ball action in creatures/scenes/sardinerun.js. Humpbacks passing on their
// winter migration are the catalogue's own.
export default function pack(kit) {
  const { merge, C, SHARK, SCHOOL, POD, GIANT, S } = kit;
  const species = {
    // sardine: blue-green back, bright silver flanks, a row of dark spots along the upper flank
    srSardine: merge(S.sardine, {
      col: C(0x1d5a6c, 0xf0f4f4, 0x10181e, 0x7f97a2), pat: [3, 26, 0.16], pat2: [12, 0.42, 0.035], cs: [0.42, 0.5], sheen: 1.0,
      beh: { kind: 'bait', n: [260, 420], speed: [1.0, 1.6], zone: 'mid', spread: 1, dist: [5, 14] }, size: [0.16, 0.23],
    }),
    // common dolphin: the dark cape, the tan-yellow hourglass forward, grey behind; in big fast pods
    srDolphin: merge(S.commonDolphin, {
      col: C(0x1c2129, 0xf4f4f2, 0xd9b870, 0x1c2129, 0x8c949e), pat: [12, -0.05, 0.25], pat2: [23, 0.55, 1.5], size: [1.9, 2.5],
      beh: { kind: 'pod', n: [8, 20], speed: [2.2, 3.6], zone: 'mid', dist: [5, 22], routes: { cross: 2, oncoming: 2, escort: 1, overtake: 1 } }, swarm: 2, interest: 0.95,
    }),
    // copper shark (bronze whaler): olive-bronze above, white below, dusky fin tips, a smooth snout
    srCopper: merge(SHARK, {
      body: { depth: 0.165, nose: 1.0 },
      fins: { dorsal: [{ t0: 0.33, t1: 0.45, h: 0.12, shape: 'shark', sweep: 0.8, thick: 0.06 }, { t0: 0.64, t1: 0.68, h: 0.03, shape: 'shark', sweep: 0.8 }], pect: { h: 0.19 } },
      col: { d: 0x7b6a48, b: 0xf1efe7, p: 0x222222, f: 0x75664a, a: 0x2b2a26 }, finEdge: 0.5, cs: [-0.08, 0.35], sheen: 0.22, rough: 0.48,
      beh: { ...POD, n: [1, 4], speed: [0.9, 1.5], dist: [6, 24], routes: { cross: 2, oncoming: 1, along: 1 } }, size: [2.0, 2.9], interest: 0.85,
    }),
    // dusky shark: a big grey-bronze requiem shark, low ridge between the dorsal fins
    srDusky: merge(SHARK, {
      body: { depth: 0.16 },
      col: { d: 0x6b6d6a, b: 0xedede8, p: 0x222222, f: 0x666864, a: 0x3a3a38 }, finEdge: 0.4, cs: [-0.05, 0.3], sheen: 0.18, rough: 0.48,
      beh: { kind: 'solo', n: [1, 2], speed: [0.8, 1.3], zone: 'mid', dist: [14, 34], routes: { cross: 2, oncoming: 1, along: 1 } }, size: [2.4, 3.2], interest: 0.8,
    }),
    // Cape fur seal: a dark brown otariid, paler on the chest, swimming on its long fore flippers
    srFurSeal: merge(S.seaLion, {
      col: C(0x46372b, 0x6d5b4a, 0, 0x34281f), size: [1.4, 1.95], hemi: null, interest: 0.9, swarm: 2,
      beh: { n: [2, 5], speed: [1.5, 2.8], dist: [4, 16], routes: { cross: 3, oncoming: 3, escort: 1, overtake: 2 } },
    }),
    // shad (elf): a slim silvery-green predator that follows the sardines in schools
    srShad: merge(S.jack, {
      body: { depth: 0.24, width: 0.5, nose: 0.75 },
      col: C(0x3c6b6a, 0xe7eee9, 0, 0x587a72), cs: [0.25, 0.4], sheen: 0.9,
      beh: { ...SCHOOL, n: [18, 36], speed: [1.2, 2.0], zone: 'mid', dist: [12, 28], routes: { cross: 1, oncoming: 2, along: 1 } }, size: [0.45, 0.7],
    }),
    // Bryde's whale: a slim rorqual, smoky grey above and pale below, a tall hooked dorsal fin, small flippers
    srBrydes: merge(S.blueWhale, {
      fins: { dorsal: [{ t0: 0.66, t1: 0.71, h: 0.038, shape: 'falcate', sweep: 1.0, thick: 0.1 }], flip: { h: 0.1 } },
      // (accent: the dark baleen of the palate, seen when the mouth opens; gape: the head is built split along the mouth
      // line, so the lunge can drop the jaw and fill the throat pouch: build.js loftGape, Encounter.GAPE)
      col: C(0x3a4147, 0x8a9197, 0xd2d5d6, 0x3a4147, 0, 0x26282a), pat: [6, 8, 0.6], pat2: [16, 34, 0], cs: [-0.45, 0.14], sheen: 0.2, rough: 0.36,
      beh: { ...GIANT, speed: [1.4, 2.2], dist: [25, 60] }, size: [11, 13.5], hl: true, scars: 0.6, barnacles: 0, gape: true,
    }),
    // Cape gannet: white, the head and nape washed buff-yellow, black flight feathers and tail, pale bill, dark feet.
    // Scene-only (never a table row): posed through Encounter.HOLD by scenes/sardinerun.js.
    srGannet: {
      plan: 'gannet', det: 1, gannet: { span: 0.98, chord: 0.115, bill: 0.165 },
      col: C(0xffffff, 0xffffff, 0xf0c860, 0xfcfcfa, 0x17181b, 0x121316), pat: [22, 0.15, 0.6], pat2: [0, 1, 0], cs: [0.0, 0.3],
      finEdge: 1, finRays: 0, iris: 0.35, glowMode: 0, glow: 0, sheen: 0.12, rough: 0.62,
      mot: { mode: 3, amp: 0.95, waves: 0, c0: 1.2, beat: 1.2, idle: 0.6 }, // (c0: the bird-wing flag, 1 + z of the wing's front root at t = 0.3)
      beh: { kind: 'solo', n: [1, 1], speed: [1, 3], zone: 'surface', dist: [4, 12] }, size: [0.84, 0.94], interest: 1.0, gill: false,
    },
  };
  // the long travelling shoal (the bait-ball form above mills in place and is the one hunters strike)
  // (det -1: the coarsest body, so the run can stream past all the time without taking the budget the bait-ball scene needs)
  species.srSardineRun = merge(species.srSardine, { det: -1, interest: 0.95, beh: { ...SCHOOL, n: [240, 380], speed: [0.9, 1.4], zone: 'mid', dist: [5, 14], routes: { along: 1, oncoming: 3, cross: 2 } } });
  const names = {
    srSardine: 'Southern African sardine', srSardineRun: 'Southern African sardine', srDolphin: 'Common dolphin', srCopper: 'Copper shark',
    srDusky: 'Dusky shark', srFurSeal: 'Cape fur seal', srShad: 'Shad (elf)', srBrydes: "Bryde's whale", srGannet: 'Cape gannet',
  };
  // NOT on screen yet: drafted from memory, their source pages could not be opened from the build environment
  // (docs/FACTS_PENDING.md). Once a page has been opened and read, move the entry to a `facts` object returned below
  // and list it in docs/SOURCES.md. The species hook ignores `pendingFacts`.
  const SARD = 'Each winter, sardines move north along the coast of South Africa in shoals that can be kilometres long.';
  const pendingFacts = {
    srSardine: SARD, srSardineRun: SARD,
    srDolphin: 'Common dolphins herd sardines into tight bait balls near the surface, where other predators join in.',
    srCopper: 'Copper sharks, also called bronze whalers, follow the sardine run in large numbers.',
    srDusky: 'Dusky sharks are among the large sharks that gather on the sardine shoals.',
    srFurSeal: 'Cape fur seals feed on the sardine shoals close to the coast.',
    srShad: 'Shad, known in South Africa as elf, chase the sardines along the coast.',
    srBrydes: "Bryde's whales lunge through bait balls with their mouths wide open.",
    srGannet: 'Cape gannets dive into the sea from the air and chase fish a few metres under the surface.',
  };
  const diel = { srGannet: 'sun', srDolphin: 'day', srFurSeal: 'day', srShad: 'day' };
  return {
    species, names, pendingFacts, diel,
    turn: [['srDolphin', [1.8, 1.3, 1.1, 0.6]], ['srFurSeal', [2.4, 2.2, 1.8, 0.8]], ['srCopper srDusky', [1.5, 2.0, 0.3, 0.4]],
      ['srBrydes', [0.6, 0.35, 0.35, 0.45]], ['srGannet', [2.2, 0.5, 0.4, 0.7]]],
    noGill: ['srDolphin', 'srFurSeal', 'srBrydes', 'srGannet'],
  };
}
