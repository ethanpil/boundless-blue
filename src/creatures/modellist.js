// Which species is drawn with which model (models.js; the models themselves: tools/models/list.mjs).
//   'name' or { m: name,
//     own: true      the species' own colours and markings (species.js) on the model's shape and relief: for relatives
//                    that share a body. Without it the model's painted skin is used
//     tint: 0xd0d0d0 a colour multiplied into the painted skin (0xd0d0d0: as painted)
//     step: 1        so many detail levels coarser (default: from the species' `det`)
//     pat, pat2, col with own: markings and colours that differ from the drawn body's
//     sheen, rough   instead of the species' values }
const own = (m, o) => ({ m, own: true, ...o });
export const USE = {
  // sharks
  greatWhite: 'greatwhite', wfWhite: 'greatwhite',
  blacktip: 'blacktip', blBlacktip: 'blacktip',
  reefShark: own('blacktip'), ctpGreyReef: own('blacktip'), reefSharkWall: own('blacktip'), whitetip: own('lemonshark'), whitetipNight: own('lemonshark'), silkyShark: own('blacktip'),
  hammerhead: 'hammerhead', hammerheadSchool: 'hammerhead', hammerheadPinnacle: 'hammerhead',
  galShark: own('bull'), srDusky: own('bull'), srCopper: own('bull'), oceanicWhitetip: own('bull'), wfWhitetip: own('bull'),
  blueShark: 'blueshark', srBlueShark: 'blueshark',
  lemonShark: 'lemonshark', sandTiger: own('lemonshark'), leopardShark: own('blacktip', { pat2: [3, 15, 0.4] }),
  wfTiger: own('tiger', { pat: [1, 17, 0.24], pat2: [6, 9, 0.62], col: { p: 0x5e5746 } }),
  whaleShark: own('whaleshark'), whaleSharkFeed: own('whaleshark'),
  // whales and dolphins
  humpback: 'humpback', blueWhale: own('finwhale'), spermWhale: 'spermwhale', spermWhaleRest: 'spermwhale',
  orca: 'orca', pilotWhale: 'pilotwhale', beluga: 'beluga', narwhal: 'narwhal', narwhalF: own('beluga'), bowhead: 'bowhead',
  bottlenose: 'bottlenose', commonDolphin: 'commondolphin', srDolphin: 'commondolphin', spinner: 'spinner', spinnerPod: 'spinner',
  // turtles, sea cows, seals
  greenTurtle: 'greenturtle', turtleRest: 'greenturtle', hawksbill: 'hawksbill', loggerhead: 'loggerhead', loggerheadJuv: 'loggerhead',
  manatee: 'manatee', dugong: 'dugong',
  ...Object.fromEntries(['seaLion', 'galSeaLion', 'rigSeaLion', 'srSeaLion', 'ausSeaLion', 'puPup', 'puMother'].map((k) => [k, { m: 'sealion', tint: 0xa49078 }])), srFurSeal: 'furseal',
  harbourSeal: own('harbourseal'), weddellSeal: own('harbourseal'), ringedSeal: own('harbourseal'), harpSeal: own('harbourseal'),
  // rays
  manta: 'manta', mantaFeed: 'manta', mantaLamp: 'manta',
  southernRay: 'stingray', smoothRay: own('stingray'), bluespotRay: own('stingray'),
  eagleRay: own('eagleray'), galCowray: own('eagleray'), batRay: own('eagleray'), srBatRay: own('eagleray'),
  devilRay: own('manta', { step: 1 }), mobulaRun: own('manta', { step: 1 }), mobulaMill: own('manta', { step: 1 }), mobulaPair: own('manta'), mobulaLeap: own('manta'),
};
