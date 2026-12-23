// Which species is drawn with which model (models.js; the models themselves: tools/models/list.mjs).
//   'name' or { m: name,
//     own: true      the species' own colours and markings (species.js) on the model's shape and relief: for relatives
//                    that share a body. Without it the model's painted skin is used
//     tint: 0xd0d0d0 a colour multiplied into the painted skin (0xd0d0d0: as painted)
//     sheen, rough   instead of the species' values }
export const USE = {
  greatWhite: 'greatwhite',
  greenTurtle: 'greenturtle',
  manta: 'manta',
  humpback: 'humpback',
};
