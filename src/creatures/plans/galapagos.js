// Body plans for the galapagos pack (creatures/packs/galapagos.js).
// Marine iguana ('iguana'): blunt head, a crest of separate spines from the nape to the tail, a stout trunk, four
// sprawled legs with long clawed toes, and a tail flattened from side to side that is more than half the animal.
// Unit length along local z, snout at +0.5.
//   sp.iguana.swim falsy: the grazing pose for the walker shader (motion mode 10): feet at y = 0, belly close to the
//     rock, head lowered. Head, tail, legs and everything riding on them are ARM vertices, because only ARM vertices
//     move in that shader: legs step by leg index (aG.z = +-1 front, +-6 hind, so diagonal pairs move together),
//     head (11) and tail (10) sway with aG.w squared, 0 at the trunk.
//   sp.iguana.swim true: the swimming pose for the fish shader (mode 0): axis at y = 0, head held level, legs
//     trailing along the flanks, everything BODY so the tail wave carries the whole animal.
import { GB, PART, sphere, tube, levelOf, registerPlan } from '../build.js';

const TAU = Math.PI * 2;
// per level: ring sides, leg sides, crest spines, toes per foot, eye lat / lon, head knobs
const DET = [
  { nA: 5, leg: 3, spines: 0, toes: 0, eLat: 2, eLon: 4, knobs: 0 },
  { nA: 6, leg: 4, spines: 9, toes: 0, eLat: 2, eLon: 5, knobs: 0 },
  { nA: 8, leg: 5, spines: 16, toes: 3, eLat: 3, eLon: 6, knobs: 0 },
  { nA: 10, leg: 6, spines: 24, toes: 4, eLat: 3, eLon: 7, knobs: 4 },
  { nA: 12, leg: 6, spines: 32, toes: 5, eLat: 4, eLon: 8, knobs: 6 },
];
// stations along the axis, snout to tail tip: [z, centre height, half width, height above the centre, below it]
const HEAD = [
  [0.5, 0.05, 0, 0, 0], [0.494, 0.05, 0.017, 0.012, 0.012], [0.48, 0.054, 0.027, 0.02, 0.018], [0.455, 0.06, 0.034, 0.028, 0.022],
  [0.43, 0.066, 0.037, 0.03, 0.025], [0.405, 0.072, 0.032, 0.028, 0.026], [0.38, 0.074, 0.036, 0.032, 0.03], [0.355, 0.072, 0.046, 0.038, 0.036],
];
const TRUNK = [
  [0.355, 0.072, 0.046, 0.038, 0.036], [0.31, 0.068, 0.06, 0.046, 0.044], [0.25, 0.064, 0.07, 0.05, 0.05], [0.19, 0.062, 0.07, 0.048, 0.05],
  [0.13, 0.06, 0.06, 0.044, 0.044], [0.08, 0.056, 0.048, 0.04, 0.038],
];
const TAIL = [
  [0.08, 0.056, 0.048, 0.04, 0.038], [0.02, 0.05, 0.034, 0.038, 0.032], [-0.06, 0.042, 0.024, 0.036, 0.028], [-0.16, 0.034, 0.017, 0.032, 0.024],
  [-0.27, 0.028, 0.012, 0.026, 0.02], [-0.38, 0.022, 0.008, 0.019, 0.015], [-0.46, 0.016, 0.005, 0.011, 0.009], [-0.5, 0.012, 0, 0, 0],
];
const Z_NECK = 0.355, Z_HIP = 0.08;
const headD = (z) => Math.max(0, (z - Z_NECK) / (0.5 - Z_NECK));
const tailD = (z) => Math.max(0, (Z_HIP - z) / (Z_HIP + 0.5));
// swimming: the axis straightened onto y = 0, the head carried a little high
const swimY = (z) => (z > Z_NECK ? 0.004 + 0.012 * Math.sin(Math.min(1, (z - Z_NECK) / 0.1) * Math.PI * 0.5) : z > 0.25 ? 0.004 * (z - 0.25) / (Z_NECK - 0.25) : 0);

// Skin of superelliptic rings along z; g(z, sy, i) -> [part, v, idx, w] per vertex (sy: -1 belly .. 1 back).
function hull(gb, st, sides, g, yOf) {
  const rings = [], e = 2 / 2.4;
  for (let i = 0; i < st.length; i++) {
    const [z, y0, w, up, dn] = st[i], yc = yOf ? yOf(z) : y0;
    if (w < 1e-5) { const G = g(z, 0, i); rings.push(new Array(sides).fill(gb.v(0, yc, z, G[0], G[1], G[2], G[3]))); continue; }
    const ring = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * TAU, c = Math.cos(a), s = Math.sin(a);
      const cx = Math.sign(c) * Math.pow(Math.abs(c), e), sy = Math.sign(s) * Math.pow(Math.abs(s), e), G = g(z, sy, i);
      ring.push(gb.v(w * cx, yc + (sy >= 0 ? up : dn) * sy, z, G[0], G[1], G[2], G[3]));
    }
    rings.push(ring);
  }
  for (let i = 0; i < st.length - 1; i++) {
    const A = rings[i], B = rings[i + 1];
    for (let j = 0; j < sides; j++) { const j1 = (j + 1) % sides; gb.tri(A[j], B[j], A[j1]); gb.tri(A[j1], B[j], B[j1]); }
  }
}
// height of the back (and its station values) at z, interpolated along a station list
function topAt(st, z, yOf) {
  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i], b = st[i + 1];
    if (z <= a[0] && z >= b[0]) { const f = (a[0] - z) / (a[0] - b[0] || 1); return (yOf ? yOf(z) : a[1] + (b[1] - a[1]) * f) + a[3] + (b[3] - a[3]) * f; }
  }
  const l = st[st.length - 1]; return (yOf ? yOf(z) : l[1]) + l[3];
}
// small ball with one G for all its vertices (an eye that has to ride on the swaying head cannot be an EYE part)
function ball(gb, cx, cy, cz, r, nLat, nLon, G, sx = 1, sy = 1, sz = 1) {
  const rings = [];
  for (let i = 0; i <= nLat; i++) {
    const th = (i / nLat) * Math.PI, y = Math.cos(th), q = Math.sin(th);
    if (i === 0 || i === nLat) { rings.push(new Array(nLon).fill(gb.v(cx, cy + y * r * sy, cz, G[0], G[1], G[2], G[3]))); continue; }
    const ring = [];
    for (let j = 0; j < nLon; j++) { const a = (j / nLon) * TAU; ring.push(gb.v(cx + Math.cos(a) * q * r * sx, cy + y * r * sy, cz + Math.sin(a) * q * r * sz, G[0], G[1], G[2], G[3])); }
    rings.push(ring);
  }
  const P = gb.P;
  for (let i = 0; i < nLat; i++) for (let j = 0; j < nLon; j++) {
    const j1 = (j + 1) % nLon, A = rings[i], B = rings[i + 1], o = (i === 0 ? B[j] : A[j]) * 3;
    const ox = P[o] - cx, oy = P[o + 1] - cy, oz = P[o + 2] - cz;
    gb.tri(A[j], B[j], A[j1], ox, oy, oz); gb.tri(A[j1], B[j], B[j1], ox, oy, oz);
  }
}

function buildIguana(sp, lod = 0) {
  const gb = new GB(), L = DET[levelOf(sp, lod)], X = sp.iguana || {}, swim = !!X.swim;
  const yOf = swim ? swimY : null, crest = X.crest ?? 1, B = PART.BODY, A = PART.ARM;
  const limb = X.limb ?? 1, pale = X.pale ? 0.75 : 0.3; // thicker legs; how far the head top and crest go to the pale pattern colour
  // (ARM colour is mix(fin colour, pattern colour, v): v < 0 is darker than the skin, for eyes and claws)
  const DARK = -0.12;
  if (swim) {
    hull(gb, HEAD.concat(TRUNK.slice(1), TAIL.slice(1)), L.nA, (z, sy) => [B, sy, 0, 0], yOf);
  } else {
    // the top of the head is paler: marine iguanas sneeze out salt, which dries as a crust there
    hull(gb, HEAD, L.nA, (z, sy) => [A, pale * Math.max(0, sy), 11, headD(z)]);
    hull(gb, TRUNK, L.nA, (z, sy) => [B, sy, 0, 0]);
    hull(gb, TAIL, L.nA, (z) => [A, 0, 10, tailD(z)]);
  }
  // eyes, high on the sides of the head
  for (const s of [1, -1]) {
    const z = 0.452, y = (yOf ? yOf(z) : 0.06) + 0.013, x = s * 0.0295;
    if (swim) sphere(gb, x, y, z, 0.0085, L.eLat, L.eLon, PART.EYE, [s, 0.25, 0.25]);
    else ball(gb, x, y, z, 0.0085, Math.max(2, L.eLat), L.eLon, [A, DARK, 11, headD(z)]);
  }
  // blunt knobs on top of the head
  for (let k = 0; k < L.knobs; k++) {
    const z = 0.472 - 0.012 * Math.floor(k / 2), x = (k % 2 ? 1 : -1) * (0.008 + 0.004 * Math.floor(k / 2)), y = topAt(HEAD, z, yOf) - 0.004;
    tube(gb, [[x, y, z], [x, y + 0.009, z - 0.002]], [0.0055, 0], 4, () => (swim ? [B, 1, 0, 0] : [A, 0.35, 11, headD(z)]));
  }
  // crest: separate spines, tallest on the nape and shoulders, shrinking down the tail
  const n = L.spines;
  for (let k = 0; k < n; k++) {
    const f = (k + 0.5) / n, z = 0.43 - f * 0.86; // nape to near the tail tip
    const st = z > Z_NECK ? HEAD : z > Z_HIP ? TRUNK : TAIL;
    const h = crest * (z > 0.3 ? 0.036 : z > Z_HIP ? 0.03 - 0.012 * (0.3 - z) / (0.3 - Z_HIP) : 0.02 * (1 - 0.75 * tailD(z))) * (0.85 + 0.3 * ((k * 7) % 5) / 4);
    const y = topAt(st, z, yOf) - 0.005, r = Math.min(0.5 * 0.86 / n, 0.011) * (z > Z_HIP ? 1 : 0.8);
    const G = swim ? [B, 1, 0, 0] : z > Z_NECK ? [A, pale + 0.1, 11, headD(z)] : z > Z_HIP ? [B, 1, 0, 0] : [A, pale * 0.6 + 0.07, 10, tailD(z)];
    tube(gb, [[0, y, z], [0, y + h, z - h * 0.3]], [r, 0], L.leg >= 5 ? 4 : 3, () => G, 0.45);
  }
  // legs: sprawled and gripping (walk), or trailing along the flanks (swim)
  const LEGS = swim ? [
    { idx: 1, r: [0.016, 0.013, 0.01], p: [[0.05, -0.012, 0.325], [0.073, -0.024, 0.265], [0.078, -0.03, 0.205]], toe: [0.25, -0.12, -1], len: 0.04 },
    { idx: 6, r: [0.019, 0.015, 0.011], p: [[0.044, -0.01, 0.1], [0.06, -0.02, 0.04], [0.05, -0.024, -0.025]], toe: [0.2, -0.1, -1], len: 0.05 },
  ] : [
    { idx: 1, r: [0.017, 0.014, 0.0105], p: [[0.048, 0.06, 0.325], [0.105, 0.075, 0.315], [0.126, 0.013, 0.345]], toe: [0.45, 0, 1], len: 0.042 },
    { idx: 6, r: [0.02, 0.016, 0.0115], p: [[0.044, 0.056, 0.1], [0.103, 0.072, 0.128], [0.128, 0.013, 0.09]], toe: [0.75, 0, 0.65], len: 0.052 },
  ];
  for (const lg of LEGS) for (const s of [1, -1]) {
    const pts = lg.p.map((p) => [p[0] * s, p[1] + (swim ? swimY(p[2]) : 0), p[2]]);
    const mid = (a, b, lift) => [(a[0] + b[0]) / 2 + s * lift * 0.6, (a[1] + b[1]) / 2 + (swim ? 0 : lift), (a[2] + b[2]) / 2];
    const path = L.leg >= 5 ? [pts[0], mid(pts[0], pts[1], 0.006), pts[1], mid(pts[1], pts[2], 0.004), pts[2]] : pts;
    const rad = (L.leg >= 5 ? [lg.r[0], (lg.r[0] + lg.r[1]) / 2, lg.r[1] * 1.08, (lg.r[1] + lg.r[2]) / 2, lg.r[2]] : lg.r).map((v) => v * limb);
    const m = path.length - 1;
    tube(gb, path, rad, L.leg, (i) => (swim ? [B, 0.6, 0, 0] : [A, 0, lg.idx * s, i / m]));
    const w = pts[2], Gf = swim ? [B, 0.6, 0, 0] : [A, 0, lg.idx * s, 1];
    const tl = Math.hypot(lg.toe[0], lg.toe[1], lg.toe[2]), tx = lg.toe[0] / tl * s, ty = lg.toe[1] / tl, tz = lg.toe[2] / tl;
    // the foot: a flat pad, then long toes that end in claws
    ball(gb, w[0] + tx * 0.01, w[1] - (swim ? 0 : 0.005), w[2] + tz * 0.01, 0.0135, 2, Math.max(4, L.leg), Gf, 1, 0.55, 1.15);
    for (let k = 0; k < L.toes; k++) {
      const a = (L.toes > 1 ? k / (L.toes - 1) - 0.5 : 0) * (swim ? 0.5 : 1.5), ca = Math.cos(a), sa = Math.sin(a);
      const dx = tx * ca + tz * sa * s, dz = tz * ca - tx * sa * s, len = lg.len * (1 - 0.35 * Math.abs(k / Math.max(1, L.toes - 1) - 0.55));
      const b0 = [w[0] + dx * 0.008, w[1] - (swim ? 0 : 0.004), w[2] + dz * 0.008];
      const b1 = [b0[0] + dx * len * 0.62, swim ? b0[1] + ty * len * 0.62 : 0.0065, b0[2] + dz * len * 0.62];
      const b2 = [b0[0] + dx * len, swim ? b0[1] + ty * len : 0.001, b0[2] + dz * len];
      tube(gb, [b0, b1, b2], [0.0058, 0.0044, 0], 3, (i) => (swim ? [B, i === 2 ? -0.6 : 0.6, 0, 0] : [A, i === 2 ? DARK : 0, lg.idx * s, 1]));
    }
  }
  return gb.finish();
}
registerPlan('iguana', buildIguana);
