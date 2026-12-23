// The models the site uses: name -> how convert.mjs makes it. src: the file (its page is in docs/SOURCES.md).
//   type: 'fish' | 'whale' | 'turtle' | 'ray' | 'static'      box: z of the tail tip and the nose (unit body length)
//   straight / straightY: take the bend out of the spine (degree of the curve fitted)      span: fit the width instead
//   flip: [{ x, z: [from, to] }] the paired fins that beat about a hinge at |x|      thin: fins are thinner than this
//   flip: 'auto' finds them     spine: [[z, y], ..] an animal that sits up is laid straight along these points
//   pose: limbs turned into a swimming pose     girth: thinner (or a function of z)
export const LIST = {
  greatwhite: { src: 'great-white-shark', girth: 0.95, type: 'fish', head: 0.3 },
  greenturtle: { src: 'green-sea-turtle', type: 'turtle', flip: 'auto', head: 0.42, shell: true },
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
  hawksbill: { src: 'hawksbill-sea-turtle', type: 'turtle', flip: 'auto', head: 0.42, shell: true },
  loggerhead: { src: 'loggerhead-sea-turtle', type: 'turtle', flip: 'auto', head: 0.42, shell: true },
  leatherback: { src: 'leatherback-sea-turtle', type: 'turtle', flip: 'auto', head: 0.42, shell: true },
  manatee: { src: 'manatee', girth: 0.8, type: 'whale', straightY: 3, flip: 'auto' },
  dugong: { src: 'dugong', girth: 0.82, type: 'whale', straightY: 3, flip: 'auto' },
  // rays
  stingray: { src: 'southern-stingray', type: 'ray', box: [-0.44, 0.5], warp: (m) => { for (let v = 1; v < m.pos.length; v += 3) if (m.pos[v] < 0) m.pos[v] *= 0.35; } },
  eagleray: { src: 'spotted-eagle-ray', type: 'ray', box: [-0.44, 0.5] },
  // seals
  sealion: { src: 'sea-lion', type: 'turtle', spine: [[0.02, 0.1], [0.15, 0.18], [0.35, 0.22], [0.55, 0.3], [0.69, 0.46], [0.75, 0.62], [0.84, 0.78], [1, 0.8]], flip: 'auto', girth: 0.86,
    pose: [{ x: 0.12, z: [-0.45, -0.22], at: [0.12, -0.05, -0.38], yaw: 72, soft: 0.06 }, { x: 0.13, z: [-0.14, 0.06], y: [-0.4, -0.1], at: [0.12, -0.13, -0.02], roll: 25, yaw: 25, soft: 0.05 }] },
  furseal: { src: 'northern-fur-seal', type: 'turtle', spine: [[0.02, 0.12], [0.2, 0.2], [0.42, 0.23], [0.62, 0.3], [0.74, 0.44], [0.82, 0.58], [1, 0.6]], flip: 'auto', girth: 0.84,
    pose: [{ x: 0.1, z: [-0.46, -0.22], at: [0.1, -0.05, -0.38], yaw: 72, soft: 0.06 }, { x: 0.13, z: [-0.05, 0.2], y: [-0.4, -0.1], at: [0.12, -0.13, 0.06], roll: 25, yaw: 25, soft: 0.05 }] },
  harbourseal: { src: 'harbor-seal', type: 'fish', spine: [[0.02, 0.06], [0.15, 0.14], [0.4, 0.22], [0.62, 0.26], [0.78, 0.36], [0.98, 0.36]],
    spineX: [[0.07, 0.78], [0.02, 0.62], [0.07, 0.48], [0.2, 0.41], [0.6, 0.41], [1, 0.41]], girth: 0.86 },
};
