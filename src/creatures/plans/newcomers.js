// Body plans for the newcomers pack (creatures/packs/newcomers.js): the basket star and the Portuguese man o' war.
// Both are upright (+y, beh.upright) in the jelly mode (4), where ARM parts sway with their distance aG.w: no shader change.
import { GB, PART, sphere, tube, levelOf, registerPlan } from '../build.js';
import { mulberry32 } from '../../noise.js';

const TAU = Math.PI * 2, pick = (arr, lv) => arr[Math.min(arr.length - 1, lv)];

// ---------- basket star (Gorgonocephalus) ----------
// Five arms that fork again and again into a bowl of fine curled branches, held up into the current. Each branch is one tube
// of a few rings; the fork depth is what the levels change (5 / 10 / 20 / 40 / 80 branch ends).
registerPlan('basketstar', (sp, lod = 0) => {
  const gb = new GB(), lv = levelOf(sp, lod), D = pick([1, 2, 3, 4, 4], lv), nS = pick([2, 2, 3, 4, 5], lv), sides = lv >= 4 ? 4 : 3;
  sphere(gb, 0, 0.05, 0, 0.075, pick([2, 3, 3, 4, 5], lv), pick([5, 6, 8, 10, 12], lv), PART.BODY, [0, 1, 0], [1, 0.45, 1]);
  // p: where the branch starts, th: its bearing, el: its rise, d: distance from the disc along the arm (sway)
  const branch = (p, th, el, r, len, k, id, d, seed) => {
    const rng = mulberry32(seed), // (its own stream: a coarse level is the fine one with the ends cut off)
      pts = [p], rad = [r], side = rng() < 0.5 ? 1 : -1, last = k === D; let q = p, a = th, e = el;
    for (let i = 1; i <= nS; i++) {
      const f = i / nS; e += (last ? 3.4 : 0.26) / nS; a += side * (last ? 1.4 : 0.2) / nS; // (the ends curl in, the rest arch upward)
      q = [q[0] + Math.cos(a) * Math.cos(e) * len / nS, q[1] + Math.sin(e) * len / nS, q[2] + Math.sin(a) * Math.cos(e) * len / nS];
      pts.push(q); rad.push(last && i === nS ? 0 : r * (1 - 0.35 * f));
    }
    tube(gb, pts, rad, sides, (i) => [PART.ARM, Math.min(1, k / 4 + 0.15 * i / nS), id, d + len * (i / nS)]);
    if (last) return;
    for (const s of [1, -1]) branch(q, a + s * (0.62 - 0.06 * k) * (0.75 + 0.5 * rng()), e + (rng() - 0.4) * 0.5, r * 0.68, len * (0.8 + 0.16 * rng()), k + 1, id, d + len, seed * 2 + (s > 0 ? 1 : 0));
  };
  const L0 = 0.55 / [1, 1.7, 2.4, 3.1, 3.7][D]; // (the same reach at every depth)
  for (let k = 0; k < 5; k++) { const th = (k / 5) * TAU + 0.2; branch([Math.cos(th) * 0.055, 0.055, Math.sin(th) * 0.055], th, 0.12, 0.026, L0, 0, k, 0, 19 + k); }
  return gb.finish();
});

// ---------- Portuguese man o' war (Physalia) ----------
// The gas float lies on the surface with its pleated crest along the top; below it a dense tuft of short feeding polyps and
// a curtain of long fishing tentacles, thin as string and beaded. y = 0 is the waterline.
registerPlan('manowar', (sp, lod = 0) => {
  const gb = new GB(), lv = levelOf(sp, lod), W = sp.war || {}, L = W.len ?? 0.9;
  const nR = pick([4, 6, 8, 12, 16], lv), pts = [], rad = [];
  for (let i = 0; i <= nR; i++) { const f = i / nR; pts.push([0.006 * Math.sin(f * 4), 0.012 + 0.03 * f * f, 0.13 - 0.27 * f]); rad.push(i === 0 || i === nR ? 0 : 0.047 * Math.pow(Math.sin(Math.PI * Math.pow(f, 0.8)), 0.7)); }
  tube(gb, pts, rad, pick([5, 6, 8, 10, 12], lv), (i) => [PART.BODY, 1 - i / nR, 0, 0]);
  const nC = pick([3, 5, 8, 14, 18], lv); // the crest
  for (let i = 0; i < nC; i++) {
    const f = 0.12 + 0.74 * i / nC, g = 0.12 + 0.74 * (i + 1) / nC, z0 = 0.13 - 0.27 * f, z1 = 0.13 - 0.27 * g, h = (t) => 0.05 + 0.055 * Math.sin(Math.PI * t), w = 0.005 * (i & 1 ? 1 : -1);
    const a = gb.v(w, 0.04, z0, PART.ARM, 0.4, 0, 0), b = gb.v(-w, 0.04, z1, PART.ARM, 0.4, 0, 0), c = gb.v(-w, h(f), z0, PART.ARM, 1, 0, 0), d = gb.v(w, h(g), z1, PART.ARM, 1, 0, 0);
    for (const s of [1, -1]) { gb.tri(a, b, c, s, 0, 0); gb.tri(c, b, d, s, 0, 0); }
  }
  const nP = pick([6, 10, 18, 30, 40], lv);
  for (let i = 0; i < nP; i++) { // feeding polyps (each has its own random stream: the levels differ in number only)
    const rng = mulberry32(300 + i);
    const x = (rng() - 0.5) * 0.05, z = 0.1 - 0.2 * rng(), l = 0.05 + 0.08 * rng(), a = rng() * TAU;
    tube(gb, [[x, -0.015, z], [x + Math.cos(a) * 0.015, -0.015 - l * 0.6, z + Math.sin(a) * 0.015], [x + Math.cos(a) * 0.03, -0.015 - l, z + Math.sin(a) * 0.03]], [0.009, 0.011, 0], 3, (k) => [PART.ARM, 0.25 + 0.5 * (i & 1), i, l * k * 0.5]);
  }
  const nT = pick([4, 6, 10, 15, 20], lv), n = pick([3, 5, 8, 12, 18], lv);
  for (let i = 0; i < nT; i++) { // fishing tentacles
    const rng = mulberry32(37 + i);
    const x = (rng() - 0.5) * 0.045, z = 0.09 - 0.18 * rng(), l = L * (0.35 + 0.65 * rng()), a = rng() * TAU, dr = 0.05 + 0.09 * rng(), q = [], r = [];
    for (let k = 0; k <= n; k++) { const f = k / n; q.push([x + Math.cos(a) * dr * f + 0.012 * Math.sin(f * 9 + i), -0.02 - l * f, z + Math.sin(a) * dr * f + 0.012 * Math.cos(f * 8 + i * 2)]); r.push(k === n ? 0 : 0.0042 * (k & 1 ? 1.35 : 0.8)); }
    tube(gb, q, r, 3, (k) => [PART.ARM, 0.7 * (1 - k / n), i, l * k / n]);
  }
  return gb.finish();
});
