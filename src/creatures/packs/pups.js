// The cast of the Sea Lion Nursery (zones/pups.js): pups and their mothers, the yellow reef fish of the Gulf of
// California, and the sea star the pups play with (scenes/pups.js). Several table rows are the Galapagos pack's.
export default function pack(kit) {
  const { merge, C, S, SCHOOL, SHOAL } = kit;
  const LION = { hemi: null, swarm: 2, rough: 0.5 };
  const species = {
    // weaned pups: about a metre long, big-headed and plump, chocolate brown
    puPup: merge(S.seaLion, { ...LION, interest: 1.0, body: { bumps: [['a', 0.08, 0.05, 0.26], ['a', 0.45, 0.2, -0.1]] }, eye: { t: 0.06, v: 0.3, r: 0.019 },
      fins: { flip: { t: 0.24, span: 0.075, a: -0.5, h: 0.27, dip: 0.55, sweep: 0.9, shape: 'flipper', thick: 0.1, part: 7 }, caudal: { shape: 'seal', size: 0.15 } },
      col: C(0x483829, 0x6e5844, 0, 0x2a2018), size: [0.9, 1.2],
      beh: { n: [3, 6], speed: [1.0, 2.0], dist: [3, 10], routes: { cross: 3, oncoming: 3, escort: 2, along: 1 } } }),
    // mothers: slender, tan when dry, golden brown in the water
    puMother: merge(S.seaLion, { ...LION, interest: 0.95, body: { bumps: [['a', 0.14, 0.05, -0.08], ['a', 0.45, 0.2, -0.12]] }, fins: { flip: { t: 0.24, span: 0.065, a: -0.5, h: 0.23, dip: 0.55, sweep: 0.9, shape: 'flipper', thick: 0.1, part: 7 } }, col: C(0x7a6550, 0xa08c70, 0, 0x4a3a2a), size: [1.6, 1.9],
      beh: { n: [1, 3], speed: [1.0, 2.0], dist: [3, 12], routes: { cross: 2, oncoming: 2, escort: 1, along: 1 } } }),
    // yellow grunts with fine lines, in packed schools that hang by the rocks
    puGrunt: merge(S.grunt, { col: C(0xf0c22c, 0xfaf0c0, 0x7a90b0, 0xf4ca2a), pat: [2, 8, 0.22], interest: 0.7,
      beh: { ...SCHOOL, n: [40, 110], speed: [0.25, 0.5], zone: 'mid', eye: [-1.6, 0.2], dist: [4, 13], routes: { hold: 3, along: 1 } }, size: [0.17, 0.26] }),
    // sergeant majors of the eastern Pacific: blue-grey bars on yellow and silver
    puSergeant: merge(S.sergeant, { col: C(0xf0dc3c, 0xe8f0ea, 0x1c2c48, 0xd8d070), pat: [1, 5.4, 0.22], beh: { ...SHOAL, n: [16, 44], alt: [0.6, 2.6], spread: 5 }, size: [0.13, 0.2] }),
    // barberfish: lemon yellow with a black line along the back and a black mask
    puBarber: merge(S.butterfly, { det: 0, interest: 0.75, col: C(0xf6d428, 0xfae88a, 0x14120e, 0xf6d02a, 0x1a1712, 0xf6d428), pat: [12, 0.5, 0.1], pat2: [8, 0.1, 0.03],
      beh: { ...SCHOOL, n: [14, 40], speed: [0.25, 0.5], zone: 'mid', eye: [-1.8, 0], dist: [4, 12], routes: { hold: 3, along: 1 } }, size: [0.13, 0.19] }),
    // the plaything: a red sea star as wide as a hand (posed by the scene only)
    puStar: { plan: 'seastar', det: 0, iris: 0, finEdge: 0, finRays: 0, glow: 0, glowMode: 0, sheen: 0.1, rough: 0.7, pat: [4, 15, 0.4], cs: [-2, 0],
      star: { arms: 5, disc: 0.17, h: 0.1, w0: 0.12, w1: 0.05, ha: 0.085, rim: 0.12, blunt: 0.55 }, col: C(0xf0502a, 0xf0502a, 0xffb070, 0xf0502a),
      mot: { mode: 10, amp: 0, waves: 0, c0: 0, beat: 2, idle: 0.3 }, beh: { kind: 'solo', n: [1, 1], spread: 1, speed: [0.3, 0.3], alt: [1, 2], dist: [3, 8], routes: { hold: 1 } }, size: [0.2, 0.2], interest: 0.2 },
  };
  return {
    species,
    names: { puPup: 'California sea lion pup', puMother: 'California sea lion', puGrunt: 'Yellow grunt', puSergeant: 'Panamic sergeant major', puBarber: 'Barberfish', puStar: 'Sea star' },
    pendingFacts: {
      puPup: 'Sea lion pups gather in groups to play, and carry sea stars, shells and seaweed about as toys.',
      puMother: 'A mother sea lion finds her own pup in the crowd by its call and its smell.',
      puBarber: 'Barberfish clean parasites off other fish, and off turtles and sharks.',
    },
    // ('sun': not at all after dark; mothers and pups spend the night ashore)
    diel: { puPup: 'sun', puMother: 'sun', puSergeant: 'day', puBarber: 'day', puStar: 'day' },
    families: { pups: ['Wrasse', 'Damselfish', 'Grunt', 'Hawkfish', 'Blenny', 'Goby', 'Angelfish'] },
    turn: [['puPup', [3.0, 2.8, 2.2, 0.8]], ['puMother', [2.4, 2.2, 1.8, 0.8]]],
    noGill: ['puPup', 'puMother', 'puStar'],
  };
}
