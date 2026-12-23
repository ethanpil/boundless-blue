// Which species is drawn with which model (models.js; the models themselves: tools/models/list.mjs).
//   'name' or { m: name,
//     own: true      the species' own colours and markings (species.js) on the model's shape and relief: for relatives
//                    that share a body. Without it the model's painted skin is used
//     tint: 0xd0d0d0 a colour multiplied into the painted skin (0xd0d0d0: as painted)
//     step: 1        so many detail levels coarser (default: from the species' `det`)
//     pat, pat2, col with own: markings and colours that differ from the drawn body's
//     scale: [x, y, z]  other proportions     morphs: tints of single animals [{ p: share, col: { d } }] of a painted skin
//     sail: a lower folding dorsal fin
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
  ...Object.fromEntries(['seaLion', 'galSeaLion', 'rigSeaLion', 'srSeaLion'].map((k) => [k, { m: 'sealion', tint: 0xa49078, morphs: [{ p: 0.4, col: { d: 0xc4ab8c } }, { p: 0.25, col: { d: 0x6e5c4a } }] }])),
  ausSeaLion: { m: 'sealion', tint: 0xd8c4a0 }, puPup: { m: 'sealion', tint: 0x74604c }, puMother: { m: 'sealion', tint: 0xb89e80 }, srFurSeal: 'furseal',
  harbourSeal: own('harbourseal'), weddellSeal: own('harbourseal'), ringedSeal: own('harbourseal'), harpSeal: own('harbourseal'),
  // rays
  manta: 'manta', mantaFeed: 'manta', mantaLamp: 'manta',
  southernRay: 'stingray', smoothRay: own('stingray'), bluespotRay: own('stingray'),
  eagleRay: own('eagleray'), galCowray: own('eagleray'), batRay: own('eagleray', { scale: [1.55, 1.1, 0.95] }), srBatRay: own('eagleray', { scale: [1.55, 1.1, 0.95] }),
  devilRay: own('manta'), mobulaRun: own('manta'), mobulaMill: own('manta'), mobulaPair: own('manta'), mobulaLeap: own('manta'),
  // newcomers (packs/newcomers.js)
  walrus: { m: 'walrus', step: 0, tint: 0xffdcc0 }, leatherback: 'leatherback', minke: 'minke', grayWhale: { m: 'graywhale', tint: 0xffffff }, rightWhale: 'rightwhale', mako: 'mako', goblinShark: { m: 'goblin', tint: 0xffd0c4 }, swordfish: 'swordfish',
  blueRinged: { m: 'octopus', step: 0 }, giantPacificOcto: own('octopus', { step: 0 }), mimicOctopus: own('octopus', { step: 0 }), horseshoeCrab: { m: 'horseshoe', step: 0 }, japaneseSpiderCrab: { m: 'spidercrab', step: 0 },
  // reef fish
  bluetang: 'bluetang', powderTang: own('bluetang'), ppPowder: own('bluetang'), ppConvict: own('bluetang'), gpConvict: own('bluetang'), yellowtang: own('bluetang'), galSurgeon: own('bluetang'),
  moorish: 'moorish', bannerfish: own('moorish'),
  butterfly: own('butterfly'), copperband: own('butterfly'), blGolden: own('butterfly'), blPyramid: own('butterfly'), blRaccoon: own('butterfly'),
  parrotfish: own('parrotfish'), galParrot: own('parrotfish'), ppParrot: own('parrotfish'),
  snapper: own('snapper'), gpSnapper: own('snapper'), juvSnapper: own('snapper'), redfish: own('snapper'), grunt: own('snapper'), puGrunt: own('snapper'), vermilionRockfish: own('snapper'), sweetlips: own('snapper'),
  goliath: own('grouper'), potatoGrouper: own('grouper'), gpGrouper: own('grouper'), coralGrouper: own('grouper'), giantSeaBass: own('grouper'), wreckfish: own('grouper'),
  picasso: own('triggerfish'), clownTrigger: own('triggerfish'), boxfish: own('boxfish'), lionfish: own('lionfish'),
  // open water
  barracuda: own('barracuda'), ctpBarracuda: own('barracuda'), juvBarracuda: own('barracuda'),
  sardine: own('sardine'), pilchard: own('sardine'), srSardine: own('sardine'), srSardineRun: own('sardine'), herring: own('herring'), srShad: own('herring'), tarpon: own('herring'), jackMackerel: own('mackerel'),
  arcticCod: own('cod'), arcticCodIce: own('cod'), toothfish: own('cod'),
  yellowfin: own('yellowfin'), bluefin: own('bluefin'), bcSkipjack: own('bluefin'), mahi: own('mahi'), bcMahi: own('mahi'),
  flyingFish: own('flyingfish'), bcFlying: own('flyingfish'), anglerfish: own('anglerfish'),
  sailfish: own('sailfish'), bcSailfish: own('sailfish'), bcMarlin: own('sailfish', { scale: [1.5, 1.3, 1], sail: 0.62 }),
  // octopus and squid, crabs, others
  octopus: own('octopus', { step: 0 }), broodOctopus: own('octopus'), maoriOcto: own('octopus', { step: 0 }), vampireSquid: { m: 'vampiresquid', step: 0 }, nautilus: { m: 'nautilus', step: 0 },
  spinyLobster: { m: 'lobster', step: 0 }, rockLobster: { m: 'lobster', step: 0 }, seepSpiderCrab: own('spidercrab'), seahorse: own('seahorse'),
};
