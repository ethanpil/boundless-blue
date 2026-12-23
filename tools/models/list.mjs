// The models the site uses: name -> how convert.mjs makes it. src: the file (its page is in docs/SOURCES.md).
//   type: 'fish' | 'whale' | 'turtle' | 'ray' | 'static'      box: z of the tail tip and the nose (unit body length)
//   straight / straightY: take the bend out of the spine (degree of the curve fitted)      span: fit the width instead
//   flip: [{ x, z: [from, to] }] the paired fins that beat about a hinge at |x|      thin: fins are thinner than this
export const LIST = {
  greatwhite: { src: 'great-white-shark', type: 'fish' },
  greenturtle: { src: 'green-sea-turtle', type: 'turtle', flip: [{ x: 0.25, z: [-0.1, 0.6] }] },
  manta: { src: 'giant-manta-ray', type: 'ray', span: 2.2, box: [-0.44, 0.56] },
  humpback: { src: 'humpback-whale', type: 'whale', box: [-0.476, 0.5], straightY: 3, flip: [{ x: 0.1, z: [-0.16, 0.35] }] },
};
