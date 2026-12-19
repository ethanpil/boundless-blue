// Species pack: brinepool (see the hook at the end of species.js for the kit and what a pack returns).
// The animals of the seep and the brine lake's shore: red crabs, squat lobsters and a long-legged spider crab among
// the mussels and on the carbonate, small pale shrimp, and seep versions of the slope's eel and eelpout (their own
// names: the catalogue's carry facts about other places). The walkers are drawn a little larger than life, so they
// read under the lamps from the route. No facts: none was read for these animals.
export default function pack(kit) {
  const { merge, C, WALKER, S } = kit;
  const walker = (o) => ({ det: 1, ...WALKER, mot: { mode: 10, amp: 0.8, waves: 0, c0: 0, beat: 8, idle: 0.12 }, ...o });
  return {
    species: {
      squatLobster: walker({ plan: 'squat',
        col: C(0xe6d6c6, 0xf4ece2, 0xd0906c, 0xe0cfbf, 0, 0xc0603c), pat: [25, 30, 0.35], cs: [-0.3, 0.3], iris: 0.2, sheen: 0.4,
        beh: { kind: 'walk', n: [5, 11], spread: 2.6, speed: [0.02, 0.06], walk: 'wander' }, size: [0.24, 0.34], interest: 0.6 }),
      seepSpiderCrab: walker({ plan: 'spider',
        col: C(0xc49a7c, 0xe8d4c0, 0x8e5e44, 0xb48a70, 0, 0x402418), pat: [25, 30, 0.5], cs: [-0.3, 0.3], iris: 0.2,
        beh: { kind: 'walk', n: [1, 3], spread: 4, speed: [0.03, 0.08], walk: 'wander' }, size: [0.7, 1.0], interest: 0.7 }),
      seepShrimp: walker({ plan: 'lobster', lobster: { ant: 0.9 },
        col: C(0xf0d6c8, 0xf8ece4, 0xe89478, 0xf0cfc0, 0xffffff, 0x301810), pat: [12, 0.9, 0.08], cs: [0.2, 0.6], sheen: 0.5, rough: 0.3,
        mot: { mode: 10, amp: 0.7, waves: 0, c0: 0, beat: 8, idle: 0.3 },
        beh: { kind: 'walk', n: [6, 14], spread: 1.6, speed: [0.01, 0.04], walk: 'wander' }, size: [0.09, 0.13], interest: 0.45 }),
      seepCrab: merge(S.deepCrab, { beh: { n: [3, 7], spread: 3 }, size: [0.36, 0.52], interest: 0.6 }),
      // (rattails here hang higher over the bottom and are a little larger: at the lamps' height beside the route)
      seepRattail: merge(S.rattail, { beh: { n: [2, 4], alt: [0.8, 2.4], spread: 5 }, size: [0.6, 0.9], interest: 0.65 }),
      seepEel: merge(S.cutthroatEel, { interest: 0.6 }),
      seepEelpout: merge(S.eelpout, { col: C(0xd8c4bc, 0xeaded6, 0xb09088, 0xd8c4bc) }),
    },
    names: { seepCrab: 'Deep-sea red crab', seepRattail: 'Rattail', squatLobster: 'Squat lobster', seepSpiderCrab: 'Deep-sea spider crab', seepShrimp: 'Seep shrimp', seepEel: 'Cut-throat eel', seepEelpout: 'Eelpout' },
    facts: {},
    noGill: ['seepEel'],
  };
}
