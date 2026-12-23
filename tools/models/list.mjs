// The models the site uses: name -> how convert.mjs makes it. src: the file (its page is in docs/SOURCES.md).
//   type: 'fish' | 'whale' | 'turtle' | 'ray' | 'static'      box: z of the tail tip and the nose (unit body length)
//   straight / straightY: take the bend out of the spine (degree of the curve fitted)      span: fit the width instead
//   flip: [{ x, z: [from, to] }] the paired fins that beat about a hinge at |x|      thin: fins are thinner than this
//   flip: 'auto' finds them     spine: [[z, y], ..] an animal that sits up is laid straight along these points
//   eye: relatives in their own colours get eyes of glass: true finds the painted ones, or [z, y, radius]
//   sail: [z0, z1, y0, y1] a dorsal fin that folds down about the line between these points      glow: [z, y, r] a light organ
//   hind: { x, y?, z: [tip, root] } the hind flippers of eared seals and turtles, beyond |x| = x (and under y)      dorsal: see seahorse
//   limbs: arms and legs outside an ellipse about the body (convert.mjs limbs())
//   pose: limbs turned into a swimming pose     girth: thinner (a number, [x, y] or a function of z)
// hind flippers held out like legs, drawn together behind the body as in swimming (by: share of the width, back: longer)
function trail(m, by, back) {
  for (let v = 0; v < m.pos.length; v += 3) { const t = Math.min(1, Math.max(0, (-0.25 - m.pos[v + 2]) / 0.17)), k = t * t * (3 - 2 * t); m.pos[v] *= 1 - by * k; m.pos[v + 2] -= back * k; }
}
export const LIST = {
  greatwhite: { src: 'great-white-shark', girth: 0.95, type: 'fish', head: 0.3 },
  greenturtle: { src: 'green-sea-turtle', type: 'turtle', hind: { x: 0.08, y: -0.05, z: [-0.44, -0.27] }, flip: 'auto', head: 0.42, shell: true },
  manta: { src: 'giant-manta-ray', type: 'ray', span: 2.2, box: [-0.44, 0.56] },
  humpback: { src: 'humpback-whale', type: 'whale', box: [-0.476, 0.5], straightY: 3, flip: [{ x: 0.1, z: [-0.16, 0.35] }] },
  // sharks
  blacktip: { src: 'blacktip-reef-shark', girth: 0.92, type: 'fish' },
  hammerhead: { src: 'hammerhead-shark', girth: 0.9, type: 'fish', head: 0.3 },
  bull: { src: 'bull-shark', girth: 0.9, type: 'fish' },
  blueshark: { src: 'blue-shark', girth: 0.8, type: 'fish' },
  mako: { src: 'shortfin-mako-shark', girth: 0.92, type: 'fish' },
  goblin: { src: 'goblin-shark', type: 'fish', head: 0.28 },
  lemonshark: { src: 'lemon-shark', girth: 0.84, type: 'fish' },
  tiger: { src: 'tiger-shark', type: 'fish', straight: 3 },
  whaleshark: { src: 'whale-shark', girth: 0.92, type: 'fish' },
  // whales and dolphins
  finwhale: { src: 'fin-whale', type: 'whale', flip: 'auto' },
  minke: { src: 'minke-whale', type: 'whale', flip: 'auto' },
  graywhale: { src: 'gray-whale', type: 'whale', flip: 'auto' },
  rightwhale: { src: 'north-atlantic-right-whale', type: 'whale', flip: 'auto' },
  bowhead: { src: 'bowhead-whale', type: 'whale', head: 0.25, straight: 3, straightY: 3, flip: 'auto' },
  spermwhale: { src: 'sperm-whale', type: 'whale', head: 0.2, straight: 3, straightY: 3, flip: 'auto' },
  orca: { src: 'orca', girth: 0.92, type: 'whale', flip: 'auto' },
  pilotwhale: { src: 'pilot-whale', girth: 0.86, type: 'whale', flip: 'auto' },
  narwhal: { src: 'narwhal', type: 'whale', flip: 'auto', box: [-0.44, 0.94] },
  beluga: { src: 'beluga-whale', girth: 0.9, type: 'whale', spine: [[0.02, 0.02], [0.12, 0.14], [0.3, 0.38], [0.5, 0.55], [0.7, 0.7], [0.85, 0.78], [1, 0.8]], flip: 'auto' },
  spinner: { src: 'spinner-dolphin', type: 'whale', flip: 'auto', head: 0.3 },
  bottlenose: { src: 'bottlenose-dolphin', girth: 0.92, type: 'whale', straight: 3, straightY: 4, flip: 'auto' },
  commondolphin: { src: 'common-dolphin', girth: 0.78, type: 'whale', straight: 3, straightY: 4, flip: 'auto' },
  // turtles, sea cows
  hawksbill: { src: 'hawksbill-sea-turtle', type: 'turtle', hind: { x: 0.08, y: -0.05, z: [-0.44, -0.27] }, flip: 'auto', head: 0.42, shell: true },
  loggerhead: { src: 'loggerhead-sea-turtle', type: 'turtle', hind: { x: 0.08, y: -0.05, z: [-0.44, -0.27] }, flip: 'auto', head: 0.42, shell: true },
  leatherback: { src: 'leatherback-sea-turtle', type: 'turtle', hind: { x: 0.08, y: -0.05, z: [-0.44, -0.27] }, flip: 'auto', head: 0.42, shell: true },
  manatee: { src: 'manatee', girth: 0.8, type: 'whale', straightY: 3, flip: 'auto' },
  dugong: { src: 'dugong', girth: 0.82, type: 'whale', straightY: 3, flip: 'auto' },
  // rays
  stingray: { src: 'southern-stingray', type: 'ray', box: [-0.44, 0.5], warp: (m) => { for (let v = 1; v < m.pos.length; v += 3) if (m.pos[v] < 0) m.pos[v] *= 0.35; } },
  eagleray: { src: 'spotted-eagle-ray', type: 'ray', box: [-0.44, 0.5] },
  // seals
  sealion: { src: 'sea-lion', type: 'turtle', hind: { x: 0.06, z: [-0.44, -0.24] }, warp: (m) => trail(m, 0.42, 0.06), spine: [[0.02, 0.1], [0.15, 0.18], [0.35, 0.22], [0.55, 0.3], [0.69, 0.46], [0.75, 0.62], [0.84, 0.78], [1, 0.8]], flip: 'auto', girth: 0.86,
    pose: [{ x: 0.12, z: [-0.45, -0.22], at: [0.12, -0.05, -0.38], yaw: 72, soft: 0.06 }, { x: 0.13, z: [-0.14, 0.06], y: [-0.4, -0.1], at: [0.12, -0.13, -0.02], roll: 25, yaw: 25, grow: 1.45, soft: 0.05 }] },
  furseal: { src: 'northern-fur-seal', type: 'turtle', hind: { x: 0.035, z: [-0.44, -0.24] }, warp: (m) => trail(m, 0.3, 0), spine: [[0.02, 0.12], [0.2, 0.2], [0.42, 0.23], [0.62, 0.3], [0.74, 0.44], [0.82, 0.58], [1, 0.6]], flip: 'auto', girth: 0.84,
    pose: [{ x: 0.1, z: [-0.46, -0.22], at: [0.1, -0.05, -0.38], yaw: 72, soft: 0.06 }, { x: 0.13, z: [-0.05, 0.2], y: [-0.4, -0.1], at: [0.12, -0.13, 0.06], roll: 25, yaw: 25, grow: 1.25, soft: 0.05 }] },
  harbourseal: { src: 'harbor-seal', type: 'fish', spine: [[0.02, 0.06], [0.15, 0.14], [0.4, 0.22], [0.62, 0.26], [0.78, 0.36], [0.98, 0.36]],
    spineX: [[0.07, 0.78], [0.02, 0.62], [0.07, 0.48], [0.2, 0.41], [0.6, 0.41], [1, 0.41]], girth: 0.86 },
  walrus: { src: 'walrus', type: 'fish', rigid: (z, y) => z > 0.895 && y < 0.6, head: 0.2, spine: [[0.0, 0.1], [0.12, 0.17], [0.3, 0.26], [0.48, 0.37], [0.64, 0.5], [0.76, 0.62], [0.88, 0.67], [1, 0.67]] },
  // reef fish
  bluetang: { src: 'blue-tang-fish', type: 'fish', eye: [0.343, 0.086, 0.026], head: 0.3 },
  moorish: { src: 'moorish-idol', type: 'fish', eye: [0.34, 0.02, 0.02], head: 0.3 },
  butterfly: { src: 'longnose-butterflyfish', type: 'fish', eye: [0.247, 0.014, 0.027], head: 0.12 },
  parrotfish: { src: 'parrotfish', type: 'fish', eye: [0.357, 0.044, 0.02], head: 0.3, girth: [0.9, 0.85] },
  snapper: { src: 'red-snapper', type: 'fish', eye: [0.358, 0.039, 0.02], head: 0.3, girth: [0.85, 0.86] },
  grouper: { src: 'giant-grouper', type: 'fish', eye: [0.358, 0.039, 0.019], head: 0.3, girth: [1.1, 0.95] },
  triggerfish: { src: 'titan-triggerfish', type: 'fish', eye: [0.317, 0.105, 0.02], head: 0.3 },
  boxfish: { src: 'yellow-boxfish', type: 'fish', eye: [0.35, 0.093, 0.036], head: 0.3, girth: [0.72, 0.9] },
  lionfish: { src: 'lionfish', type: 'fish', eye: [0.389, -0.06, 0.018], head: 0.3 },
  // open water
  barracuda: { src: 'great-barracuda', type: 'fish', eye: [0.343, 0.035, 0.015], head: 0.3 },
  sardine: { src: 'sardine-fish', type: 'fish', eye: [0.4125, 0.025, 0.026], head: 0.3 },
  herring: { src: 'atlantic-herring', type: 'fish', eye: [0.41, 0.033, 0.022], head: 0.3 },
  mackerel: { src: 'atlantic-mackerel', type: 'fish', eye: [0.394, 0.01, 0.022], head: 0.3 },
  cod: { src: 'atlantic-cod', type: 'fish', eye: [0.41, 0.015, 0.018], head: 0.3 },
  yellowfin: { src: 'yellowfin-tuna', type: 'fish', eye: [0.383, 0.017, 0.018], head: 0.3 },
  bluefin: { src: 'bluefin-tuna', type: 'fish', eye: [0.407, 0.025, 0.018], head: 0.3 },
  mahi: { src: 'mahi-mahi-fish', type: 'fish', eye: [0.389, -0.07, 0.015], head: 0.4, girth: [0.62, 0.58] },
  sailfish: { src: 'sailfish', type: 'fish', eye: [0.354, 0.014, 0.014], sail: [-0.3, 0.29, 0.075, 0.105], box: [-0.45, 0.7], head: 0.2 },
  swordfish: { src: 'swordfish', type: 'fish', eye: [0.29, 0.032, 0.015], box: [-0.45, 0.75], head: 0.15 },
  flyingfish: { src: 'flying-fish', type: 'fish', eye: [0.417, 0.017, 0.022], head: 0.3 },
  // deep and odd
  anglerfish: { src: 'anglerfish', type: 'fish', eye: [0.169, 0.13, 0.018], glow: [0.46, 0.4, 0.08], head: 0.12 },
  coelacanth: { src: 'coelacanth', type: 'fish', head: 0.3 },
  oarfish: { src: 'oarfish', type: 'fish', head: 0.3 },
  // octopus and squid, crabs, others
  octopus: { src: 'blue-ringed-octopus', type: 'static', eye: [0.055, 0.35, 0.02, 0.05], box: [-0.55, 0.5], floor: true, limbs: { r: [0.15, 0.15], len: 0.55, split: 2.2, c: 0.03, body: (x, y, z) => z < 0.05 && Math.abs(x) < 0.2 && y > 0.2 } },
  vampiresquid: { src: 'vampire-squid', type: 'static', rot: [0, 180, 0], limbs: { r: [0.001, 0.001], c: 0, body: (x, y, z) => y > -0.12 } },
  nautilus: { src: 'chambered-nautilus', type: 'static', rot: [0, 180, 0], limbs: { r: [0.001, 0.001], rest: 10, body: (x, y, z) => !(z < -0.19 && y < -0.01 && y > -0.36) } },
  lobster: { src: 'spiny-lobster', type: 'static', floor: true, rot: [0, 180, 0], box: [-0.5, 0.9], limbs: { r: [0.15, 2], c: 0, body: (x, y, z) => z < -0.2, pairs: true, feelers: (x, z, len) => len > 0.6, min: 0.002 } },
  spidercrab: { src: 'japanese-spider-crab', type: 'static', floor: true, limbs: { r: [0.2, 0.2], c: 0, pairs: true } },
  horseshoe: { src: 'horseshoe-crab', type: 'static', floor: true, rot: [0, 180, 0], limbs: { r: [0.05, 0.05], c: 0.15, pairs: true, body: (x, y, z) => y > 0.1 || z < -0.03, min: 0.002 } },
  seahorse: { src: 'yellow-seahorse', type: 'static', eye: [0.076, 0.208, 0.012], box: [-0.15, 0.2], dorsal: { y: [-0.05, -0.18], z: [-0.1, -0.08], h: 0.075 } },
};
