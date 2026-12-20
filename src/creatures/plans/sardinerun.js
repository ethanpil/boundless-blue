// Body plans for the sardinerun pack (creatures/packs/sardinerun.js).
// Cape gannet ('gannet'): a plunge-diving seabird under water. A cigar body with a slim neck and a dagger bill (pale),
// long narrow wings set high on the flanks, a wedge tail lying flat, dark webbed feet trailing under it.
// The wings are FLIPPER parts built spread; the creature shader's bird branch (motion mode 3 with mot.c0 = 1 + the z of the wing root front,
// 1.2 for the wing at t = 0.3) folds them back along the flanks when the stroke amplitude falls toward 0 (the plunge, with the wings
// swept back) and beats them above ~0.4 (swimming back up). The scene drives that amplitude through Encounter.HOLD.
// Built by the fish loft (buildFish) from sp.gannet = { span: wing length per side, chord, bill } so individuals
// and hero variants keep working; registered as its own plan, without the coarse LOD -2 / speck levels (it is only
// ever seen close: a handful of birds in the bait-ball scene).
import { buildFish, PART, registerPlan } from '../build.js';

const ST = (t, top, bot, wid, yc) => ({ st: { t, top, bot, wid, yc } });

function gannet(sp, lod) {
  const G = sp.gannet || {}, span = G.span ?? 0.95, chord = G.chord ?? 0.115, bill = G.bill ?? 0.165;
  const d = {
    ...sp,
    // (a long slim neck between the head and the shoulders: from below, the head, neck and bill well out in front of the
    // wings are what read as a bird rather than a ray)
    body: { ...ST([0, 0.03, 0.08, 0.14, 0.21, 0.29, 0.38, 0.49, 0.61, 0.71, 0.79, 0.87, 0.93],
      [0.012, 0.03, 0.042, 0.032, 0.036, 0.062, 0.08, 0.082, 0.068, 0.05, 0.034, 0.02, 0],
      [0.012, 0.026, 0.038, 0.034, 0.042, 0.072, 0.086, 0.084, 0.064, 0.04, 0.026, 0.016, 0],
      [0.012, 0.03, 0.04, 0.028, 0.032, 0.064, 0.086, 0.084, 0.064, 0.042, 0.03, 0.02, 0],
      [0.004, 0.004, 0.006, 0.008, 0.006, 0.002, 0, 0, 0, 0, 0.002, 0.004, 0.004]), n: 2.1 },
    fins: {
      dorsal: null, anal: null, pect: null,
      // the wings: a long tapering plate out from a root along the upper flank (leading rays longest: a pointed tip)
      flip: { t: 0.3, span: chord, a: 0.45, h: span, dip: -0.08, sweep: 0.2, shape: [0.8, 1, 0.9, 0.72, 0.5, 0.32, 0.18], thick: 0.05, part: PART.FLIPPER, inset: 0.85 },
      // feet: dark webbed paddles trailing back under the tail (BEAK parts take the accent colour)
      pelv: { t: 0.74, span: 0.025, a: -1.25, h: 0.085, dip: 1.0, sweep: 2.6, shape: 'paddle', thick: 0.04, part: PART.BEAK },
      caudal: { shape: 'pointed', horiz: true, size: 0.17, thick: 0.035 },
    },
    eye: { t: 0.055, v: 0.32, r: 0.0095, axis: [1, 0.25, 0.35] },
    extra: { bill: { len: bill, r: 0.017, y: -0.001, part: PART.TOOTH } },
  };
  return buildFish(d, Math.max(lod, -1));
}
registerPlan('gannet', gannet);
