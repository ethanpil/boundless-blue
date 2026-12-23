// Species pack: squidrun (see the hook at the end of species.js for the kit and what a pack returns).
// The cast of the Squid Run (zones/squidrun.js): spawning market squid in every form the zone needs (swarms that keep
// the camera company in the lamps, balls the hunters strike, schools streaming past, pairs low over the egg beds),
// California sea lions and blue sharks hunting them, and the egg eaters of the beds: bat rays, Pacific angel sharks
// and horn sharks. The squid's skin pulses red-brown and white (pattern 29 in shader.js, each animal on its own beat);
// they jet away from predators and from the lens in bursts (scenes/squidrun.js sets the burst, Encounter._drift runs
// it). No body plan of its own: the catalogue's 'squid' plan, a slimmer mantle.
export default function pack(kit) {
  const { merge, fish, C, ST, SHARK, SHOAL, SCHOOL, CRUISE, POD, S } = kit;
  // Market squid: a slender mantle (the fins a short rhomb at its tip), big eyes, eight arms and two tentacles. A little
  // over life size (28-36 cm against 20-30), so they read from the lamps' reach. Pale and milky when blanched; the
  // pattern colour is the red-brown of the expanded chromatophores, the second pattern the dark pigment points.
  const SQ = fish({
    plan: 'squid', det: 0, // (det 0 and squid.lite: 530 triangles at level 0, 230 below, against 1,694 / 760 for the catalogue squid)
    body: ST([0, 0.04, 0.12, 0.25, 0.4, 0.5, 0.54, 0.58, 0.62, 0.65],
      [0, 0.022, 0.042, 0.054, 0.056, 0.052, 0.042, 0.049, 0.044, 0],
      [0, 0.022, 0.042, 0.054, 0.056, 0.052, 0.042, 0.049, 0.044, 0],
      [0, 0.022, 0.043, 0.056, 0.058, 0.054, 0.045, 0.054, 0.049, 0]),
    squid: { fin: { t0: 0.0, t1: 0.2, h: 0.085, shape: 'rhomb', sweep: 0.3 }, eyeT: 0.585, eyeR: 0.026, armLen: 0.26, armR: 0.009, tentacles: true, tentLen: 0.36, spread: 0.3, lite: true },
    col: C(0xe8d6cc, 0xf4ece6, 0x9a2c1a, 0xe2cabe, 0x4a140c, 0x8ad8ee), pat: [29, 9, 5.0], pat2: [25, 34, 0.5], cs: [-0.2, 0.2], iris: 0.9, sheen: 0.22, rough: 0.45,
    mot: { mode: 5, amp: 0.6, beat: 0.55, idle: 0.85 },
    beh: { kind: 'school', n: [20, 40], speed: [0.4, 0.9], zone: 'mid', routes: { lead: 2, cross: 2, swirl: 1 } }, size: [0.3, 0.4], interest: 0.6,
  });
  // the swarms round the camera (Encounter._recycle: members that fall behind are set down again ahead, within `band` m of
  // the camera's depth and `lat` m of its line, and may pass `near` m from the lens; rise: set down heading level); burst:
  // the jet's extra speed (m/s)
  const swarm = (o) => merge(SQ, { beh: { kind: 'drift', zone: 'mid', alt: null, speed: [0.3, 0.6], spread: 6, tilt: 0.12, recycle: 'squidrun', rise: 0.1, band: 2.2, lat: 4, near: 0.9, burst: 2.6, n: [34, 46], ...o.beh }, ...o.top });
  const species = {
    srSwarmA: swarm({ beh: {}, top: { pat: [29, 9, 5.2] } }),
    srSwarmB: swarm({ beh: { lat: 3, band: 1.6 }, top: { pat: [29, 8, 4.1] } }),
    srSwarmC: swarm({ beh: { lat: 6, speed: [0.35, 0.7] }, top: { pat: [29, 10, 6.3], col: C(0xecd8cc, 0xf6eee8, 0xa8301e, 0xe6ccc0, 0x4a140c, 0x8ad8ee) } }),
    srSwarmD: swarm({ beh: { lat: 4, band: 2.6, n: [22, 30] }, top: { pat: [29, 9, 3.5], col: C(0xd8b8a8, 0xeee0d6, 0x84261a, 0xd4b0a0, 0x401008, 0x8ad8ee) } }),
    // a ball of squid milling in the open: the hunters strike these (zone hunters)
    srSquidBall: merge(SQ, { beh: { kind: 'bait', n: [70, 130], speed: [0.5, 0.9], zone: 'mid', spread: 1, dist: [4, 12] }, interest: 0.8 }),
    // a school streaming past
    srSquidRun: merge(SQ, { beh: { ...SCHOOL, n: [36, 70], speed: [0.7, 1.2], zone: 'mid', dist: [3, 12], routes: { along: 2, cross: 2, oncoming: 1, swirl: 1 } } }),
    // spawning pairs and females low over the capsules: deeper red, a quicker pulse (the males' flush)
    srSquidSpawn: merge(SQ, { col: C(0xdcb4a4, 0xf0e2da, 0xb02818, 0xd8aa98, 0x4a0e08, 0x8ad8ee), pat: [29, 8, 7.0],
      beh: { ...SHOAL, n: [6, 14], alt: [0.15, 0.7], speed: [0.1, 0.3], spread: 3 }, interest: 0.75 }),

    // California sea lions charging through the swarms (in ones to threes, across the bow, head-on, overtaking)
    srSeaLion: merge(S.seaLion, { col: C(0x4a3424, 0x6a4e36, 0, 0x34241a), size: [1.6, 2.2], hemi: null, interest: 0.95, swarm: 2,
      beh: { n: [1, 3], speed: [1.6, 2.8], dist: [3, 12], routes: { cross: 3, oncoming: 2, overtake: 2, escort: 1 } } }),
    // blue sharks: long and slender, deep blue above, a pass through the lamps
    srBlueShark: merge(S.blueShark, { size: [1.8, 2.6], interest: 0.9,
      beh: { ...POD, n: [1, 2], speed: [0.9, 1.6], dist: [5, 16], routes: { cross: 2, oncoming: 1, along: 1 } } }),
    // bat rays cruising low over the beds
    srBatRay: merge(S.batRay, { size: [0.9, 1.4], interest: 0.85, beh: { ...CRUISE, zone: 'floor', alt: [0.4, 1.2], n: [1, 3], speed: [0.5, 0.9] } }),
    // Pacific angel shark: flat as a ray, broad pectoral and pelvic fins, two small dorsals far back; sandy grey with
    // dark freckles, lying on the sand at the edge of a bed
    srAngelShark: merge(S.guitarfish, {
      body: { ...ST([0, 0.03, 0.08, 0.16, 0.24, 0.32, 0.4, 0.46, 0.52, 0.6, 0.7, 0.8, 0.86],
        [0.008, 0.016, 0.024, 0.03, 0.034, 0.034, 0.032, 0.03, 0.027, 0.022, 0.017, 0.012, 0],
        [0.005, 0.009, 0.013, 0.016, 0.018, 0.019, 0.019, 0.018, 0.016, 0.013, 0.01, 0.008, 0],
        [0.06, 0.08, 0.1, 0.19, 0.24, 0.2, 0.12, 0.13, 0.08, 0.04, 0.025, 0.02, 0]), n: 2.0, nb: 3, thinW: 0.05, thinB: 0.25 },
      fins: { dorsal: [{ t0: 0.6, t1: 0.65, h: 0.045, shape: 'round', sweep: 0.5 }, { t0: 0.7, t1: 0.75, h: 0.04, shape: 'round', sweep: 0.5 }], caudal: { shape: 'hetero', size: 0.13, tilt: -0.1 } },
      col: C(0x8a7e6e, 0xeee6d8, 0x3a3228, 0x7e7262), pat: [25, 30, 0.45], pat2: [3, 9, 0.3], cs: [0, 1], sheen: 0.08, rough: 0.6,
      beh: { kind: 'rest', n: [1, 1], spread: 3, lift: [3, 5], speed: [0.5, 0.9] }, size: [1.0, 1.4], interest: 0.85,
    }),
    // horn shark: a small blunt-headed bullhead shark, ridges over the eyes, tan with dark spots, crawling and
    // nosing about the beds
    srHornShark: merge(S.nurseShark, {
      body: { depth: 0.17, width: 1.05, nose: 0.3, tm: 0.28, nb: 3.4, bumps: [['t', 0.06, 0.04, 0.25]] },
      fins: { dorsal: [{ t0: 0.3, t1: 0.38, h: 0.1, shape: 'shark', sweep: 0.4, thick: 0.08 }, { t0: 0.6, t1: 0.67, h: 0.08, shape: 'shark', sweep: 0.4 }],
        pect: { h: 0.14, shape: 'paddle', dip: 0.6 }, caudal: { shape: 'hetero', size: 0.22, tilt: -0.2 } },
      extra: null,
      col: { d: 0x8a6c4c, b: 0xd8c4a4, a: 0x5a442e, p: 0x2a2018 }, pat: [3, 16, 0.3], pat2: [24, 0.17, 0], sheen: 0.1, rough: 0.55,
      beh: { ...SHOAL, n: [1, 2], alt: [0.1, 0.4], speed: [0.2, 0.4], spread: 3 }, size: [0.7, 1.0], interest: 0.8,
    }),
  };
  const SQN = 'Market squid';
  const names = {
    srSwarmA: SQN, srSwarmB: SQN, srSwarmC: SQN, srSwarmD: SQN, srSquidBall: SQN, srSquidRun: SQN, srSquidSpawn: SQN,
    srSeaLion: 'California sea lion', srBlueShark: 'Blue shark', srBatRay: 'Bat ray', srAngelShark: 'Pacific angel shark', srHornShark: 'Horn shark',
  };
  // (each read on its source page: docs/SOURCES.md)
  const facts = {
    srSwarmA: 'Market squid lay their eggs on sandy bottoms, usually 10 to 50 m down, in masses that can grow into wide beds.',
    srSwarmB: 'Market squid lay their eggs on sandy bottoms, usually 10 to 50 m down, in masses that can grow into wide beds.',
    srSwarmC: 'Market squid lay their eggs on sandy bottoms, usually 10 to 50 m down, in masses that can grow into wide beds.',
    srSwarmD: 'Market squid lay their eggs on sandy bottoms, usually 10 to 50 m down, in masses that can grow into wide beds.',
    srSquidBall: 'Market squid lay their eggs on sandy bottoms, usually 10 to 50 m down, in masses that can grow into wide beds.',
    srSquidRun: 'Market squid lay their eggs on sandy bottoms, usually 10 to 50 m down, in masses that can grow into wide beds.',
    srSquidSpawn: 'A female market squid packs hundreds of eggs into a sheath and anchors it in the sand.',
    srAngelShark: 'Pacific angel sharks lie buried in sand and ambush passing fish and squid.',
    srHornShark: 'Horn sharks rest by day and hunt at night. Each dorsal fin has a stout spine in front.',
    srBatRay: 'Bat rays dig in the sand for clams and other animals. Small fish often follow to pick up what they uncover.',
  };
  return {
    species, names, facts,
    turn: [['srSeaLion', [2.4, 2.2, 1.8, 0.8]], ['srBlueShark srHornShark', [1.5, 2.0, 0.3, 0.4]], ['srBatRay', [1.2, 0.3, 0.1, 0.75]], ['srAngelShark', [1.2, 0.6, 0.1, 0.3]]],
    noGill: ['srSeaLion', 'srBlueShark', 'srAngelShark', 'srHornShark', 'srBatRay'],
  };
}
