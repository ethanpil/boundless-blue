// Southern Reef body plans (zones/rockyreef.js): sea dragons and the giant cuttlefish.
// Unit body length along local z (nose at +0.5), y up. aG = (part, v, u, w) as in build.js.
import { GB, PART, loft, fin, sphere, tube, bodyProfile, levelOf, registerPlan } from '../build.js';

const PI = Math.PI;
// rings along the body, sides per ring, eye lat / lon, leaf segments, blades per branch (by detail level 0..4)
const DET = [[9, 5, 3, 5, 1, 1], [13, 6, 3, 6, 2, 1], [20, 8, 4, 7, 3, 2], [30, 12, 6, 10, 4, 3], [40, 16, 8, 14, 5, 3]];
const cr = (a, b, c, d, f) => 0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f * f * f);

// ---------- sea dragons ----------
// The body is an elliptical tube along a spine in the y-z plane (a long tubular snout, a deep trunk, a thin tail);
// the leafy appendages are flat blades on stalks (PART.MEDIAN with w = the fraction from the body to the blade tip:
// motion mode 7 sways them from the root, the upper ones against the lower). sp.dragon = { leafy, arch, deep }.
// stations: [z, y, half height, half width]
const SPINE_WEEDY = [[0.5, 0.034, 0, 0], [0.494, 0.034, 0.0085, 0.0065], [0.385, 0.036, 0.0085, 0.0065], [0.35, 0.04, 0.019, 0.012], [0.315, 0.043, 0.026, 0.016],
  [0.275, 0.032, 0.021, 0.014], [0.225, 0.01, 0.019, 0.013], [0.15, -0.004, 0.034, 0.018], [0.05, -0.008, 0.047, 0.021], [-0.05, -0.004, 0.037, 0.018],
  [-0.15, -0.002, 0.02, 0.012], [-0.3, -0.012, 0.011, 0.008], [-0.42, -0.034, 0.006, 0.005], [-0.5, -0.06, 0, 0]];
const SPINE_LEAFY = [[0.5, 0.05, 0, 0], [0.494, 0.05, 0.009, 0.007], [0.4, 0.054, 0.009, 0.007], [0.365, 0.06, 0.021, 0.013], [0.33, 0.066, 0.029, 0.017],
  [0.29, 0.056, 0.022, 0.014], [0.245, 0.022, 0.02, 0.013], [0.18, -0.006, 0.036, 0.019], [0.08, -0.022, 0.052, 0.023], [-0.02, -0.012, 0.04, 0.019],
  [-0.12, 0.004, 0.022, 0.013], [-0.25, -0.004, 0.013, 0.009], [-0.38, -0.04, 0.008, 0.006], [-0.47, -0.09, 0.005, 0.004], [-0.5, -0.125, 0, 0]];
// branches: [station along the spine 0..1, up (1) / down (-1), lean back (rad), sideways splay, stalk, blade length, blade width]
const LEAVES_WEEDY = [[0.26, 1, 0.5, 0, 0.022, 0.034, 0.011], [0.36, 1, 0.6, 0, 0.03, 0.045, 0.013], [0.5, 1, 0.5, 0, 0.034, 0.05, 0.014], [0.52, -1, 0.5, 0, 0.03, 0.045, 0.013],
  [0.66, 1, 0.7, 0, 0.03, 0.045, 0.012], [0.7, -1, 0.7, 0, 0.026, 0.04, 0.012], [0.82, 1, 0.8, 0, 0.022, 0.036, 0.01], [0.92, -1, 0.9, 0, 0.016, 0.03, 0.009]];
const LEAVES_LEAFY = [[0.2, 1, -0.35, 0, 0.018, 0.06, 0.024], [0.27, 1, 0.3, 0, 0.02, 0.085, 0.032], [0.27, -1, 0.2, 0, 0.012, 0.05, 0.022], [0.35, 1, 0.45, 0.35, 0.03, 0.1, 0.036],
  [0.37, -1, 0.3, 0.3, 0.022, 0.085, 0.032], [0.46, 1, 0.3, 0.4, 0.034, 0.12, 0.04], [0.5, -1, 0.35, 0.4, 0.03, 0.11, 0.04], [0.57, 1, 0.55, 0.3, 0.03, 0.11, 0.038],
  [0.62, -1, 0.6, 0.3, 0.026, 0.1, 0.036], [0.7, 1, 0.75, 0, 0.026, 0.1, 0.034], [0.75, -1, 0.8, 0, 0.022, 0.09, 0.03], [0.82, 1, 0.9, 0, 0.02, 0.085, 0.028],
  [0.88, -1, 1.0, 0, 0.016, 0.07, 0.026], [0.95, 1, 1.1, 0, 0.012, 0.06, 0.022], [0.985, -1, 1.5, 0, 0.008, 0.06, 0.022]];

function spineAt(S, u, out) {
  const x = Math.min(Math.max(u, 0), 1) * (S.length - 1), k = Math.min(Math.floor(x), S.length - 2), f = x - k;
  const a = S[Math.max(k - 1, 0)], b = S[k], c = S[k + 1], d = S[Math.min(k + 2, S.length - 1)];
  out[0] = cr(a[0], b[0], c[0], d[0], f); out[1] = cr(a[1], b[1], c[1], d[1], f);
  out[2] = Math.max(0, b[2] + (c[2] - b[2]) * f); out[3] = Math.max(0, b[3] + (c[3] - b[3]) * f);
  return out;
}
// a flat blade from p along e (length l), widest at 45% (half width hw) in the direction f; both faces, w = w0..1
function blade(gb, p, e, f, l, hw, n, w0, lobes, ph) {
  const nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2], nz = e[0] * f[1] - e[1] * f[0];
  for (const side of [1, -1]) {
    const base = gb.count;
    for (let i = 0; i <= n; i++) {
      const u = i / n, w = (i === 0 ? 0.12 : i === n ? 0 : Math.pow(Math.sin(PI * Math.pow(u, 0.75)), 0.8) * (1 + lobes * Math.sin(u * 9 + ph))) * hw;
      const cx = p[0] + e[0] * l * u, cy = p[1] + e[1] * l * u, cz = p[2] + e[2] * l * u, o = side * 0.0012, g = w0 + (1 - w0) * u;
      gb.v(cx + f[0] * w + nx * o, cy + f[1] * w + ny * o, cz + f[2] * w + nz * o, PART.MEDIAN, 0, u, g);
      gb.v(cx - f[0] * w + nx * o, cy - f[1] * w + ny * o, cz - f[2] * w + nz * o, PART.MEDIAN, 0, u, g);
    }
    for (let i = 0; i < n; i++) {
      const a = base + i * 2;
      gb.tri(a, a + 2, a + 1, nx * side, ny * side, nz * side); gb.tri(a + 1, a + 2, a + 3, nx * side, ny * side, nz * side);
    }
  }
}
function buildDragon(sp, lod = 0) {
  const gb = new GB(), D = sp.dragon || {}, leafy = !!D.leafy, S = leafy ? SPINE_LEAFY : SPINE_WEEDY;
  const [nL, nA, eLat, eLon, nSeg, nBl] = DET[levelOf(sp, lod)];
  const q = [0, 0, 0, 0], q2 = [0, 0, 0, 0];
  // body: rings set square to the spine (v = sin of the ring angle, 1 on the back; u = cos)
  const rings = [];
  for (let i = 0; i <= nL; i++) {
    const u = i / nL; // (uniform over the stations, which crowd where the shape changes fast: head and neck)
    spineAt(S, u, q); spineAt(S, Math.min(1, u + 0.01), q2);
    if (u > 0.985) spineAt(S, u - 0.01, q2), q2[0] = 2 * q[0] - q2[0], q2[1] = 2 * q[1] - q2[1];
    let ty = q2[1] - q[1], tz = q2[0] - q[0]; const tl = Math.hypot(ty, tz) || 1; ty /= tl; tz /= tl; // tangent (head to tail: -z)
    const by = -tz, bz = ty; // the ring's "up"
    if (q[2] < 1e-5) { const id = gb.v(0, q[1], q[0], PART.BODY, 0, 0, 0); rings.push(new Array(nA).fill(id)); continue; }
    const ring = [];
    for (let j = 0; j < nA; j++) {
      const a = (j / nA) * PI * 2, c = Math.cos(a), s = Math.sin(a);
      ring.push(gb.v(c * q[3], q[1] + by * s * q[2], q[0] + bz * s * q[2], PART.BODY, s, c, 0));
    }
    rings.push(ring);
  }
  for (let i = 0; i < nL; i++) {
    const A = rings[i], B = rings[i + 1];
    for (let j = 0; j < nA; j++) { const j1 = (j + 1) % nA; gb.tri(A[j], B[j], A[j1]); gb.tri(A[j1], B[j], B[j1]); }
  }
  // eyes
  const he = S[4];
  for (const s of [1, -1]) sphere(gb, s * he[3] * 0.88, he[1] + he[2] * 0.25, he[0] + 0.004, 0.0105, eLat, eLon, PART.EYE, [s, 0.2, 0.25]);
  // the fins that drive it: a low dorsal fin on the tail base and a small pectoral fin either side of the neck
  spineAt(S, leafy ? 0.72 : 0.7, q); spineAt(S, leafy ? 0.82 : 0.8, q2);
  const d0 = [0, q[1] + q[2], q[0]], d1 = [0, q2[1] + q2[2], q2[0]];
  fin(gb, { nU: Math.max(2, nSeg), nW: 1, pn: [1, 0, 0], part: PART.PAIRED, vN: 0.5, thick: 0.02,
    root: (u) => [0, d0[1] + (d1[1] - d0[1]) * u, d0[2] + (d1[2] - d0[2]) * u], dir: () => [0, 1, -0.25], H: (u) => 0.03 * Math.sin(PI * Math.min(1, 0.15 + u * 0.8)) });
  spineAt(S, 0.44, q);
  for (const s of [1, -1]) fin(gb, { nU: 2, nW: 1, pn: [0, 0, 1], part: PART.PAIRED, vN: 0, thick: 0.02,
    root: (u) => [s * q[3] * 0.9, q[1] + 0.006 - u * 0.014, q[0]], dir: () => [s * 0.85, 0.1, -0.5], H: () => 0.024 });
  // appendages
  const L = leafy ? LEAVES_LEAFY : LEAVES_WEEDY, e = [0, 0, 0], f = [0, 0, 0], p = [0, 0, 0], e2 = [0, 0, 0];
  const frame = (ex, ey, ez) => { // e = the blade's axis; f = its width, in the plane the body is seen in from the side
    const l = Math.hypot(ex, ey, ez); e[0] = ex / l; e[1] = ey / l; e[2] = ez / l;
    let fx = 0, fy = -e[2], fz = e[1]; const d = fx * e[0] + fy * e[1] + fz * e[2]; fx -= d * e[0]; fy -= d * e[1]; fz -= d * e[2];
    const fl = Math.hypot(fx, fy, fz) || 1; f[0] = fx / fl; f[1] = fy / fl; f[2] = fz / fl;
  };
  for (let k = 0; k < L.length; k++) {
    const [u, up, lean, splay, st, bl, bw] = L[k];
    spineAt(S, u, q);
    for (const side of splay > 0 ? [1, -1] : [0]) {
      if (side === -1 && nBl < 2) continue; // one of each pair at range
      frame(side * splay, up * Math.cos(lean), -Math.sin(lean));
      const b0 = [side * q[3] * 0.5, q[1] + up * q[2] * 0.85, q[0]];
      const tot = st + bl, w0 = st / tot;
      // stalk: a thin prism
      p[0] = b0[0] + e[0] * st; p[1] = b0[1] + e[1] * st; p[2] = b0[2] + e[2] * st;
      if (nSeg > 1) tube(gb, [b0, [p[0], p[1], p[2]]], [0.0032, 0.0022], 3, (i) => [PART.MEDIAN, 0, 0, i * w0]);
      blade(gb, nSeg > 1 ? p : b0, e, f, nSeg > 1 ? bl : tot, bw, Math.max(2, nSeg), nSeg > 1 ? w0 : 0, leafy ? 0.22 : 0, k * 1.7);
      if (leafy && nBl > 1) { // side blades: the frond forks
        for (let b = 1; b < nBl; b++) {
          const sg = b === 1 ? 1 : -1, an = 0.75 * sg;
          e2[0] = e[0]; e2[1] = e[1] * Math.cos(an) - e[2] * Math.sin(an); e2[2] = e[1] * Math.sin(an) + e[2] * Math.cos(an);
          const pb = [p[0] + e[0] * bl * 0.12, p[1] + e[1] * bl * 0.12, p[2] + e[2] * bl * 0.12];
          const ex = e[0], ey = e[1], ez = e[2];
          frame(e2[0], e2[1], e2[2]);
          blade(gb, pb, e, f, bl * 0.62, bw * 0.75, Math.max(2, nSeg - 1), w0 + 0.1, 0.22, k * 2.3 + b);
          frame(ex, ey, ez);
        }
      }
    }
  }
  return gb.finish();
}
registerPlan('seadragon', buildDragon);

// ---------- giant cuttlefish ----------
// A broad, flattened oval mantle with a skirt fin all round it (the two halves meet behind), a wide head with big
// bulging eyes and eight thick arms. At rest the arms are held together in a drooping cone; sp.squid.display (the big
// males) flares them: the upper pairs lift and part, the side pair below them are broad flat blades held out wide.
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function buildCuttle(sp, lod = 0) {
  const gb = new GB(), S = sp.squid, lv = levelOf(sp, lod), [, , eLat, eLon] = DET[lv];
  const nL = [10, 14, 20, 28, 38][lv], nA = [6, 8, 12, 16, 20][lv], fu = [3, 4, 6, 9, 12][lv];
  const prof = bodyProfile(sp.body), o = {};
  loft(gb, prof, nL, nA);
  prof(S.eyeT, o);
  for (const side of [1, -1]) sphere(gb, side * o.wid * 0.87, o.yc + o.top * 0.3, 0.5 - S.eyeT, S.eyeR, eLat, eLon, PART.EYE, [side, 0.3, 0.06]);
  // skirt fin (w = 0 at the root: the cephalopod motion mode sends a ripple along it)
  const f = S.skirt;
  for (const side of [1, -1]) fin(gb, {
    nU: fu * 3, nW: lv > 1 ? 2 : 1, pn: [0, 1, 0], part: PART.MEDIAN, vN: 0, thick: 0.02,
    root: (u) => { const t = f.t0 + (f.t1 - f.t0) * u; prof(t, o); return [side * o.wid * 0.95, o.yc - o.bot * 0.08, 0.5 - t]; },
    dir: (u) => { const a = sm(0.7, 1, u) * 1.3; return [side * Math.cos(a), -0.05, -Math.sin(a)]; },
    H: (u) => f.h * (0.5 + 0.5 * sm(0, 0.14, u)),
  });
  // arms
  prof(0.035, o);
  const r0 = Math.max(o.wid, o.top) * 0.6, disp = S.display ? 1 : 0, n = lv > 1 ? 7 : lv > 0 ? 5 : 4, sides = lv > 1 ? 6 : 4;
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    // pairs: top (sa 0.92), upper side (0.38), lower side (-0.38: the blades in display), bottom (-0.92)
    const blade = disp && sa < 0 && sa > -0.6, top = sa > 0.6, bottom = sa < -0.6;
    const L = S.armLen * (blade ? 1.3 : top ? 0.85 : 1), th = disp ? (blade ? 1.0 : top ? 0.5 : bottom ? 0.3 : 0.75) : 0;
    const pts = [], rad = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, out = disp ? r0 + L * Math.sin(th) * u * (0.55 + 0.45 * u) : r0 * (1 - 0.86 * u);
      const lift = disp ? (top ? 0.3 : bottom ? -0.28 : blade ? -0.1 : 0.12) * u * u * L : -0.2 * u * u * L;
      pts.push([ca * out, o.yc + sa * out * (disp ? 0.55 : 0.8) + lift, 0.5 + L * u * (disp ? Math.cos(th * 0.8) : 1)]);
      rad.push(i === n ? 0 : S.armR * (blade ? 0.55 + 0.75 * Math.sin(Math.min(1, u * 1.15) * PI * 0.8) : 1 - 0.82 * u));
    }
    tube(gb, pts, rad, sides, (i) => [PART.ARM, 0, k, (i / n) * L], blade ? 3.2 : 1);
  }
  return gb.finish();
}
registerPlan('giantcuttle', buildCuttle);
