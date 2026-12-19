// Body plans for the Brine Pool cast.
// 'spider': a deep-sea spider crab (walker, +z = direction of travel): a small pear-shaped body held high on four
// pairs of very long thin legs that radiate from it, two slender claws reaching forward.
// 'squat': a squat lobster (walker: +y up, feet on y = 0, +z = direction of travel). A flat shield of a carapace
// with the abdomen folded under it, a rostrum spike, three pairs of splayed walking legs, and the long pincer arms
// held out in front, longer than the body, that make the animal recognisable from a few metres.
import { GB, PART, sphere, tube, levelOf, registerPlan } from '../build.js';

// a tapering jointed limb; aG = (ARM, band, index, fraction): |index| 1..9 step as legs, >= 10 sway as antennae
function limb(gb, pts, r0, r1, sides, idx, band = true) {
  const n = pts.length, rad = [], cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const Lt = cum[n - 1] || 1;
  for (let i = 0; i < n; i++) rad.push(i === n - 1 ? 0 : r0 + (r1 - r0) * (cum[i] / Lt));
  tube(gb, pts, rad, sides, (i) => [PART.ARM, band ? Math.floor((cum[i] / Lt) * 3.999) & 1 : 0, idx, cum[i] / Lt]);
}

registerPlan('squat', (sp, lod) => {
  const gb = new GB(), lv = levelOf(sp, lod), sides = lv >= 2 ? 6 : 4, eLat = lv >= 3 ? 7 : lv >= 2 ? 5 : 3, eLon = lv >= 3 ? 12 : lv >= 2 ? 8 : 5, y0 = 0.075;
  sphere(gb, 0, y0, -0.13, 1, eLat + 2, eLon + 4, PART.BODY, [0, 1, 0], [0.1, 0.048, 0.16]);       // carapace
  sphere(gb, 0, y0 - 0.02, -0.27, 1, eLat + 1, eLon + 2, PART.BODY, [0, 1, 0], [0.092, 0.03, 0.07]);    // the abdomen, folded under
  tube(gb, [[0, y0 + 0.012, 0.0], [0, y0 + 0.022, 0.085]], [0.013, 0], 4, () => [PART.BODY, 0.6, 0, 0]); // rostrum
  for (const s of [1, -1]) {
    sphere(gb, s * 0.036, y0 + 0.024, 0.012, 0.017, eLat, eLon, PART.EYE, [s * 0.5, 0.4, 1]);
    // pincer arms: bowed outward, slim pincers at the end
    const a0 = [s * 0.065, y0, -0.03], a1 = [s * 0.15, y0 + 0.03, 0.13], a2 = [s * 0.135, y0 + 0.016, 0.31], a3 = [s * 0.105, y0 + 0.006, 0.41];
    tube(gb, [a0, a1, a2, a3], [0.021, 0.019, 0.017, 0.021], sides, () => [PART.BODY, 0.3, 0, 0]);
    for (const f of [1, -1]) {
      tube(gb, [a3, [a3[0] + f * 0.013 - s * 0.008, a3[1], a3[2] + 0.05], [a3[0] - s * 0.016, a3[1], a3[2] + 0.1]], [0.012, 0.009, 0], 4, () => [PART.BEAK, 0, 0, 0]);
    }
    for (let k = 0; k < 3; k++) { // walking legs
      const z0 = -0.07 - k * 0.07, dz = (1 - k) * 0.07;
      limb(gb, [[s * 0.075, y0 - 0.012, z0], [s * 0.17, y0 + 0.05, z0 + dz * 0.5], [s * 0.245, y0 + 0.02, z0 + dz * 0.8], [s * 0.3, 0, z0 + dz]], 0.013, 0.005, sides, s * (k + 1));
    }
    limb(gb, [[s * 0.03, y0 + 0.02, 0.01], [s * 0.1, y0 + 0.07, 0.17], [s * 0.2, y0 + 0.06, 0.36]], 0.005, 0.002, 4, s * 10, false); // antenna
  }
  return gb.finish();
});

registerPlan('spider', (sp, lod) => {
  const gb = new GB(), lv = levelOf(sp, lod), sides = lv >= 2 ? 6 : 4, eLat = lv >= 3 ? 7 : lv >= 2 ? 5 : 3, eLon = lv >= 3 ? 12 : lv >= 2 ? 8 : 5, y0 = 0.2;
  sphere(gb, 0, y0, -0.03, 1, eLat + 3, eLon + 4, PART.BODY, [0, 1, 0], [0.085, 0.06, 0.1]);        // carapace: pear-shaped,
  sphere(gb, 0, y0 - 0.004, 0.065, 1, eLat + 1, eLon + 2, PART.BODY, [0, 1, 0], [0.05, 0.042, 0.06]); // narrowing to the front
  for (const s of [1, -1]) {
    tube(gb, [[s * 0.015, y0 + 0.01, 0.11], [s * 0.028, y0 + 0.018, 0.165]], [0.01, 0], 4, () => [PART.BODY, 0.6, 0, 0]); // rostrum spines
    tube(gb, [[s * 0.03, y0 + 0.012, 0.09], [s * 0.047, y0 + 0.03, 0.105]], [0.008, 0.007], 4, () => [PART.BODY, 0.6, 0, 0]);
    sphere(gb, s * 0.049, y0 + 0.034, 0.107, 0.013, eLat, eLon, PART.EYE, [s * 0.6, 0.5, 0.7]);
    for (let k = 0; k < 4; k++) { // walking legs: knee above the back, tips on the floor far out
      const a = (48 + k * 30) * Math.PI / 180, dx = Math.sin(a), dz = Math.cos(a), reach = [0.46, 0.5, 0.48, 0.43][k], zr = 0.045 - k * 0.04;
      const P = (f, y) => [s * (0.07 + dx * reach * f), y, zr + dz * reach * f];
      limb(gb, [P(0, y0 - 0.01), P(0.24, y0 + 0.1), P(0.46, y0 + 0.14), P(0.74, y0 * 0.55), P(1, 0)], 0.016, 0.006, sides, s * (k + 1));
    }
    // claws: slender, bent at the elbow, carried low in front
    const c0 = [s * 0.05, y0 - 0.025, 0.07], c1 = [s * 0.15, y0 + 0.01, 0.2], c2 = [s * 0.1, y0 - 0.09, 0.33];
    tube(gb, [c0, c1, c2], [0.016, 0.015, 0.017], sides, () => [PART.BODY, 0.3, 0, 0]);
    for (const f of [1, -1]) tube(gb, [c2, [c2[0] + f * 0.012 - s * 0.006, c2[1] - 0.012, c2[2] + 0.04], [c2[0] - s * 0.012, c2[1] - 0.03, c2[2] + 0.085]], [0.011, 0.008, 0], 4, () => [PART.BEAK, 0, 0, 0]);
  }
  return gb.finish();
});
