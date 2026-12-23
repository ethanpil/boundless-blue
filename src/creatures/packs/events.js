// The cast of the animal events (creatures/scenes/animals.js): the pelagic thresher, the daytime wall of grey reef
// sharks, the herring the humpbacks net, and the mantas that feed in the lamps at night.
export default function pack(kit) {
  const { merge, SHARK, S } = kit;
  return {
    species: {
      // Pelagic thresher: the body takes only the front half of the length; the upper tail lobe is as long as the body
      // (CAUDAL.thresher in build.js). It stays a 'fish' plan, so it turns and bends like the other sharks; the whip
      // itself is posed by the scene (pitch down + the spine's arch channel).
      thresher: merge(SHARK, {
        det: 2,
        body: { depth: 0.118, width: 0.92, tm: 0.235, tmb: 0.215, nose: 0.9, noseB: 0.8, tail: 1.2, ped: 0.2, pedW: 0.16, tEnd: 0.52, n: 2.1, nb: 2.6, snout: 0.2, hump: 0.04 },
        fins: {
          dorsal: [{ t0: 0.255, t1: 0.33, h: 0.07, shape: 'shark', sweep: 0.7, thick: 0.06 }, { t0: 0.465, t1: 0.485, h: 0.012, shape: 'shark', sweep: 0.8 }],
          anal: [{ t0: 0.47, t1: 0.49, h: 0.011, shape: 'shark', sweep: 0.9 }],
          pect: { t: 0.165, span: 0.06, a: -0.5, aSpan: 0, h: 0.165, dip: 0.3, sweep: 0.5, shape: 'falcate', thick: 0.07 },
          pelv: { t: 0.385, span: 0.04, a: -1.2, h: 0.045, dip: 0.8, sweep: 1.1, shape: 'tri' },
          caudal: { shape: 'thresher', size: 0.5, tilt: 0 },
        },
        eye: { t: 0.05, v: 0.18, r: 0.0125 },
        col: { d: 0x3c4a6c, b: 0xf2f2ee, p: 0x1a2030, f: 0x384664, a: 0x10141c },
        sheen: 0.3,
        mot: { mode: 0, amp: 0.05, waves: 0.9, c0: 0.08, beat: 0.8, idle: 0.35 },
        beh: { kind: 'solo', n: [1, 1], speed: [0.9, 1.4], zone: 'mid', dist: [10, 40], routes: { cross: 2, oncoming: 1, along: 1 } },
        size: [2.7, 3.2], hl: false, interest: 1.2,
      }),
      // The wall: grey reef sharks at the coarsest detail level (a crowd of 40-160), holding station as a school.
      reefSharkWall: merge(S.reefShark, {
        det: 0,
        beh: { kind: 'school', n: [30, 60], speed: [0.8, 1.0], zone: 'mid', dist: [8, 30], routes: { hold: 1 }, open: true },
        size: [1.5, 2.1], hl: false, interest: 1.1,
      }),
      // Herring for the bubble net: a tight ball near the surface, dark backs and silver flanks from below.
      herring: merge(S.sardine, {
        det: -1, // (the coarsest level: a ball seen from 15-50 m, and twice the fish for the same triangles)
        col: { d: 0x1c2c38, b: 0x93a2ae }, sheen: 0.55, // (seen from below against the light: darker than a sardine in the hand)
        beh: { kind: 'bait', n: [180, 320], speed: [0.9, 1.4], zone: 'mid', spread: 1 }, size: [0.3, 0.38], hl: false,
      }),
      // Reef mantas feeding in the lamps: smaller than the cruising ocean mantas, so three can loop in front of the lens.
      mantaLamp: merge(S.manta, { beh: { n: [1, 1], speed: [0.9, 1.3] }, size: [1.45, 1.8], hl: false, interest: 1.2 }),
    },
    names: { thresher: 'Pelagic thresher shark', reefSharkWall: 'Grey reef shark', herring: 'Pacific herring', mantaLamp: 'Reef manta ray' },
    facts: {}, // (none yet: an on-screen fact needs a source page that was opened and read)
    facts: {
      thresher: 'Pelagic threshers stun small fish with whip-like strikes of the tail, and can catch more than one at a time.',
      reefSharkWall: 'The south pass of Fakarava atoll is home to a single school of about 700 grey reef sharks.',
      mantaLamp: 'At night, lights draw in plankton, and manta rays come to feed on it.',
    },
    diel: { reefSharkWall: 'day' },
    turn: [
      ['thresher', [1.6, 2.0, 1.2, 0.4]],
      ['reefSharkWall', [1.5, 2.0, 0.3, 0.4]],
      ['mantaLamp', [1.2, 0.3, 0.1, 0.75]],
    ],
  };
}
