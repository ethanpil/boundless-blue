// Body plans of the Blackwater Drift cast (zones/blackwater.js, packs/blackwater.js): the small, glassy drifters of
// the open sea at night. Unit body length along local z with the nose at +0.5, as every swimmer; parts and aG as in
// build.js. Most of these are drawn with the translucent (jelly) material, where a part decides how solid it looks:
//   BODY  glassy, clearest face-on, a brighter rim            ARM   near-solid tissue, colour mix(fin, pattern, aG.y)
//   GLOW  a light organ (the accent colour, emissive)         (so guts, eyes and filaments are "arms" here)
// A registered plan is an elongated swimmer to the encounter code (heading along z); build(sp, lod) gets lod >= -1.
import { GB, PART, tube, sphere, buildFish, bodyProfile, levelOf, registerPlan } from '../build.js';

const PI = Math.PI, TAU = PI * 2;

// Ellipsoid (poles along z). g: [part, v, z, w] for every vertex, or g(u, ph) per vertex; wob: lumpiness.
function blob(gb, cx, cy, cz, rx, ry, rz, nLat, nLon, g, wob = 0, seed = 0) {
  const rings = [], gf = typeof g === 'function' ? g : () => g;
  for (let i = 0; i <= nLat; i++) {
    const th = (i / nLat) * PI, ct = Math.cos(th), st = Math.sin(th);
    if (i === 0 || i === nLat) {
      const a = gf(i / nLat, 0), id = gb.v(cx, cy, cz + ct * rz, a[0], a[1], a[2], a[3]);
      rings.push(new Array(nLon).fill(id)); continue;
    }
    const ring = [];
    for (let j = 0; j < nLon; j++) {
      const ph = (j / nLon) * TAU, k = 1 + wob * Math.sin(ph * 3 + th * 2.3 + seed) + wob * 0.6 * Math.sin(ph * 5 - th * 4.1 + seed * 1.7), a = gf(i / nLat, ph);
      ring.push(gb.v(cx + Math.cos(ph) * st * rx * k, cy + Math.sin(ph) * st * ry * k, cz + ct * rz * (1 + wob * 0.5 * Math.sin(ph * 2 + seed)), a[0], a[1], a[2], a[3]));
    }
    rings.push(ring);
  }
  const P = gb.P;
  for (let i = 0; i < nLat; i++) for (let j = 0; j < nLon; j++) {
    const j1 = (j + 1) % nLon, A = rings[i], B = rings[i + 1], o = (i === 0 ? B[j] : A[j]) * 3;
    const ox = P[o] - cx, oy = P[o + 1] - cy, oz = P[o + 2] - cz;
    gb.tri(A[j], B[j], A[j1], ox, oy, oz); gb.tri(A[j1], B[j], B[j1], ox, oy, oz);
  }
}

// Grid surface: fn(u, v) -> [x, y, z, part, a, b, c]. two: a second copy facing the other way (the opaque material
// draws front faces only; the translucent one is double-sided and needs none).
function sheet(gb, nU, nV, fn, two = false) {
  for (let pass = 0; pass < (two ? 2 : 1); pass++) {
    const base = gb.count;
    for (let i = 0; i <= nU; i++) for (let k = 0; k <= nV; k++) { const p = fn(i / nU, k / nV); gb.v(p[0], p[1], p[2], p[3], p[4], p[5], p[6]); }
    for (let i = 0; i < nU; i++) for (let k = 0; k < nV; k++) {
      const a = base + i * (nV + 1) + k, b = a + nV + 1;
      if (pass === 0) { gb.tri(a, b, a + 1); gb.tri(a + 1, b, b + 1); } else { gb.tri(a, a + 1, b); gb.tri(a + 1, b + 1, b); }
    }
  }
}

function join(a, b) {
  const na = a.pos.length / 3, n = na + b.pos.length / 3, ni = a.idx.length + b.idx.length;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), g = new Float32Array(n * 4);
  pos.set(a.pos); pos.set(b.pos, na * 3); nor.set(a.nor); nor.set(b.nor, na * 3); g.set(a.g); g.set(b.g, na * 4);
  const idx = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  idx.set(a.idx); for (let i = 0; i < b.idx.length; i++) idx[a.idx.length + i] = b.idx[i] + na;
  return { pos, nor, g, idx, tris: ni / 3 };
}

// ---------- larval and juvenile fish: the fish plan, plus trailing fin rays and (glassy ones) solid eyes ----------
// sp.larva.rays: [{ t, v (+1 dorsal, -1 ventral), len, w, n, back, rise, fan, col }] filaments rooted on the profile.
registerPlan('bwLarva', (sp, lod) => {
  const geo = buildFish(sp, lod), L = sp.larva || {};
  if (sp.translucent) { // a larva is glass but for its eyes: silver ring, dark pupil
    const g = geo.g;
    for (let v = 0; v < g.length; v += 4) if (g[v] === PART.EYE) { g[v] = PART.ARM; g[v + 1] = g[v + 1] > 0.45 ? 1 : 0.1; g[v + 2] = 0; g[v + 3] = 0; }
  }
  if (!L.rays || lod <= -2) return geo;
  const gb = new GB(), prof = bodyProfile(sp.body), o = {}, seg = levelOf(sp, lod) >= 2 ? 9 : 5;
  let idx = 0;
  for (const R of L.rays) {
    prof(R.t, o);
    const n = R.n ?? 1, y0 = o.yc + (R.v > 0 ? o.top : -o.bot) * 0.88, z0 = 0.5 - R.t;
    for (let k = 0; k < n; k++, idx++) {
      const fk = n > 1 ? k / (n - 1) : 0.5, len = R.len * (1 - 0.35 * fk * (R.taper ?? 1)), pts = [], rad = [];
      const fan = (R.fan ?? 0.25) * (fk - 0.5), zk = z0 - (R.span ?? 0.04) * fk;
      for (let i = 0; i <= seg; i++) {
        const f = i / seg, up = Math.sin(Math.min(1, f * 1.6) * PI * 0.5);
        pts.push([fan * len * f * 0.5 + (R.x ?? 0) * f, y0 + R.v * (R.rise ?? 0.3) * len * up * (1 - 0.35 * f) - (R.sag ?? 0) * len * f * f, zk - (R.back ?? 0.9) * len * f + 0.04 * len * Math.sin(f * 7 + idx)]);
        rad.push(i === seg ? 0 : (R.w ?? 0.006) * (1 - 0.6 * f));
      }
      tube(gb, pts, rad, 3, (i) => [PART.ARM, R.col ?? 0.2 + 0.6 * (i / seg), idx, 0]);
    }
  }
  return join(geo, gb.finish());
});

// ---------- salps: a solitary barrel, or an aggregate chain of zooids in two rows ----------
registerPlan('bwSalp', (sp, lod) => {
  const gb = new GB(), S = sp.salp || {}, hi = levelOf(sp, lod) >= 2;
  if (S.solo) {
    // glassy tunic (muscle bands are the pattern), the gut nucleus at the rear, the gill bar slanting through it
    blob(gb, 0, 0, 0, 0.21, 0.21, 0.5, hi ? 9 : 6, hi ? 12 : 8, [PART.BODY, 0.5, 0, 0]);
    blob(gb, 0, -0.07, -0.3, 0.065, 0.065, 0.075, 4, 6, [PART.ARM, 1, 0, 0]);
    tube(gb, [[0, 0.11, 0.33], [0, 0.01, 0.02], [0, -0.05, -0.25]], [0.009, 0.013, 0.009], 3, () => [PART.ARM, 0.15, 1, 0]);
    return gb.finish();
  }
  const N = hi ? S.n ?? 22 : Math.ceil((S.n ?? 22) * 0.6);
  for (let i = 0; i < N; i++) {
    const z = 0.5 - (i + 0.5) / N, s = i % 2 ? 1 : -1, hz = (0.5 / N) * 1.08;
    blob(gb, s * 0.034, s * 0.01, z, 0.052, 0.03, hz, hi ? 5 : 4, 6, [PART.BODY, 0.5, 0, 0]);
    blob(gb, s * 0.068, s * 0.004, z - hz * 0.2, 0.011, 0.011, 0.011, 3, 5, [PART.ARM, 1, i, 0]); // each zooid's nucleus
  }
  return gb.finish();
});

// ---------- pyrosome: a colony shaped as a hollow tube, closed at the leading end ----------
registerPlan('bwPyro', (sp, lod) => {
  const gb = new GB(), lv = levelOf(sp, lod), nL = lv >= 3 ? 30 : lv >= 2 ? 22 : 13, nA = lv >= 3 ? 16 : lv >= 2 ? 12 : 8, R = (sp.pyro && sp.pyro.r) || 0.062;
  const rings = [];
  for (let i = 0; i <= nL; i++) {
    const t = i / nL, z = 0.5 - t;
    const r = R * Math.pow(Math.min(1, t / 0.08), 0.5) * (1 + 0.1 * Math.sin(t * 5.2 + 0.4)) * (t > 0.94 ? 1 - (t - 0.94) * 2.2 : 1);
    if (i === 0) { const id = gb.v(0, 0, z, PART.BODY, 0.5, 0, 0); rings.push(new Array(nA).fill(id)); continue; }
    const ring = [];
    for (let j = 0; j < nA; j++) { // lumpy with zooids
      const ph = (j / nA) * TAU, k = 1 + 0.05 * Math.sin(ph * 5 + t * 31) * Math.sin(t * 47 + ph * 2);
      ring.push(gb.v(Math.cos(ph) * r * k, Math.sin(ph) * r * k, z, PART.BODY, Math.sin(ph), 0, 0));
    }
    rings.push(ring);
  }
  const P = gb.P;
  for (let i = 0; i < nL; i++) for (let j = 0; j < nA; j++) {
    const j1 = (j + 1) % nA, A = rings[i], B = rings[i + 1], o = B[j] * 3;
    gb.tri(A[j], B[j], A[j1], P[o], P[o + 1], 0); gb.tri(A[j1], B[j], B[j1], P[o], P[o + 1], 0);
  }
  return gb.finish();
});

// ---------- Venus girdle: a comb jelly drawn out into a flat, clear ribbon (aG.y = 0 mid-band, 1 at both edges) ----------
registerPlan('bwGirdle', (sp, lod) => {
  const gb = new GB(), hi = levelOf(sp, lod) >= 2, nL = hi ? 40 : 22, nH = hi ? 4 : 2;
  sheet(gb, nL, nH, (u, v) => {
    const h = 0.05 * Math.pow(Math.sin(PI * (0.02 + 0.96 * u)), 0.4);
    return [0.014 * Math.sin(u * 23) * (v - 0.5), (v * 2 - 1) * h, 0.5 - u, PART.BODY, Math.abs(v * 2 - 1), 0, 0];
  });
  blob(gb, 0, 0, 0, 0.009, 0.036, 0.02, 4, 6, [PART.ARM, 1, 0, 0]); // stomach and mouth, at mid-length
  return gb.finish();
});

// ---------- paper nautilus (argonaut): a ribbed, paper-thin spiral case with the octopus at its mouth ----------
registerPlan('bwArgo', (sp, lod) => {
  const gb = new GB(), hi = levelOf(sp, lod) >= 2, n = hi ? 30 : 18, th1 = 1.45 * PI, cy = 0.06, cz = -0.04;
  const pts = [], rad = [];
  for (let i = 0; i <= n; i++) { // centre line: a logarithmic spiral in the y-z plane ending forward and down
    const th = (i / n) * th1, rho = 0.046 * Math.exp(0.36 * th), ph = -0.6 - (th1 - th);
    pts.push([0, cy + rho * Math.sin(ph), cz + rho * Math.cos(ph)]);
    rad.push(i === 0 ? 0 : rho * 0.8 * (i % 2 ? 1.07 : 0.93)); // every other ring stands proud: the ribs
  }
  tube(gb, pts, rad, hi ? 10 : 7, () => [PART.SHELL, 0.6, 0, 0], 0.5);
  const E = pts[n], D = pts[n - 1];
  let ty = E[1] - D[1], tz = E[2] - D[2]; const tl = Math.hypot(ty, tz) || 1; ty /= tl; tz /= tl;
  // the animal: head and eyes at the aperture, arms trailing back under the keel
  blob(gb, 0, E[1] + ty * 0.03, E[2] + tz * 0.03, 0.075, 0.1, 0.1, hi ? 6 : 4, hi ? 8 : 6, [PART.ARM, 0.3, 0, 0]);
  for (const s of [1, -1]) sphere(gb, s * 0.07, E[1] + ty * 0.08 + 0.03, E[2] + tz * 0.08, 0.036, hi ? 5 : 3, hi ? 8 : 5, PART.EYE, [s, 0.1, 0.2]);
  const sy = E[1] + ty * 0.11, sz = E[2] + tz * 0.11, na = hi ? 8 : 5;
  for (let k = 0; k < 6; k++) {
    const x = (k - 2.5) * 0.022, ex = (k - 2.5) * 0.05, ey = cy - 0.3 - 0.03 * (k % 2), ez = -0.5 + 0.035 * ((k * 3) % 5), pp = [], rr = [], L = 0.6;
    for (let i = 0; i <= na; i++) { // quadratic Bezier: out of the aperture, then back
      const f = i / na, a = (1 - f) * (1 - f), b = 2 * f * (1 - f), c = f * f;
      pp.push([a * x + b * x * 1.6 + c * ex, a * sy + b * (sy + ty * 0.16 - 0.05) + c * ey, a * sz + b * (sz + tz * 0.16) + c * ez]);
      rr.push(i === na ? 0 : 0.017 * (1 - 0.85 * f));
    }
    tube(gb, pp, rr, 4, (i) => [PART.ARM, 0.15 + 0.5 * (i / na), k, (i / na) * L]);
  }
  return gb.finish();
});

// ---------- blanket octopus (female): mantle leading, the long dorsal arms carrying a wide trailing web ----------
registerPlan('bwBlanket', (sp, lod) => {
  const gb = new GB(), hi = levelOf(sp, lod) >= 2, la = hi ? 7 : 5, lo = hi ? 10 : 7;
  blob(gb, 0, 0.012, 0.365, 0.062, 0.068, 0.135, la, lo, (u) => [PART.BODY, 0.6 - u, 0, 0]);
  blob(gb, 0, 0.0, 0.215, 0.05, 0.047, 0.065, la - 1, lo, [PART.BODY, 0.2, 0, 0]);
  for (const s of [1, -1]) sphere(gb, s * 0.043, 0.014, 0.21, 0.018, hi ? 5 : 3, hi ? 8 : 5, PART.EYE, [s, 0.15, 0]);
  const z0 = 0.165, W = 0.66; // web: from the arm crown back to the trailing hem
  const hem = (u) => W * (1 - 0.1 * (0.5 + 0.5 * Math.cos(u * PI * 5)));
  const web = (u, v) => { // u -1..1 across, v 0..1 along
    const w = 0.035 + 0.27 * Math.pow(v, 0.8), d = v * hem(u);
    return [u * w, 0.03 + 0.035 * (1 - u * u) * (1 - 0.6 * v) - 0.035 * v + 0.012 * Math.sin(u * 9 + v * 14) * v, z0 - d, d];
  };
  const nU = hi ? 12 : 8, nV = hi ? 14 : 8;
  sheet(gb, nU, nV, (a, b) => {
    const u = a * 2 - 1, p = web(u, b);
    // crimson at the crown paling to a golden hem, with a row of eye spots near it
    let c = 0.06 + 0.3 * b * b + (b > 0.93 ? 0.5 : 0);
    for (const us of [-0.68, -0.25, 0.25, 0.68]) { const du = u - us, dv = (b - 0.8) * 1.4; c += 0.95 * Math.exp(-(du * du + dv * dv) / 0.011); }
    return [p[0], p[1], p[2], PART.ARM, Math.min(1, c), 3 + u * 1.2, p[3]];
  }, true);
  const na = hi ? 10 : 6;
  const arm = (k, fn, r0, L, col) => {
    const pp = [], rr = [];
    for (let i = 0; i <= na; i++) { const f = i / na, p = fn(f); pp.push(p); rr.push(i === na ? 0 : r0 * (1 - 0.86 * f)); }
    tube(gb, pp, rr, hi ? 5 : 4, (i) => [PART.ARM, col, k, (i / na) * L]);
  };
  // dorsal pairs run along the web (first pair inside it, second along its edges), just under the sheet
  for (const s of [1, -1]) {
    arm(s > 0 ? 0 : 1, (f) => { const p = web(s * 0.34, f * 0.97); return [p[0], p[1] - 0.008, p[2]]; }, 0.016, W, 0.02);
    arm(s > 0 ? 2 : 3, (f) => { const p = web(s * 0.97, f * 0.9); return [p[0], p[1] - 0.006, p[2]]; }, 0.017, W, 0.02);
    // the two lower pairs are short and bare
    arm(s > 0 ? 4 : 5, (f) => [s * (0.03 + 0.05 * f), -0.012 - 0.05 * f * f, z0 - 0.27 * f], 0.014, 0.27, 0.12);
    arm(s > 0 ? 6 : 7, (f) => [s * (0.014 + 0.02 * f), -0.03 - 0.07 * f * f, z0 - 0.23 * f], 0.013, 0.23, 0.12);
  }
  return gb.finish();
});

// ---------- giant larvacean in its mucus house; house.empty: a discarded house sinking (local +z leads, so down) ----------
registerPlan('bwHouse', (sp, lod) => {
  const gb = new GB(), H = sp.house || {}, hi = levelOf(sp, lod) >= 2;
  if (H.empty) {
    blob(gb, 0, 0, 0.1, 0.42, 0.36, 0.26, hi ? 10 : 6, hi ? 18 : 9, [PART.BODY, 0.5, 0, 0], 0.12, 2.1); // (passes a metre from the lens)
    blob(gb, 0.04, -0.03, 0.12, 0.2, 0.16, 0.12, hi ? 6 : 4, hi ? 11 : 7, [PART.ARM, 0.1, 0, 0], 0.15, 0.7); // the collapsed filter inside
    for (let k = 0; k < 3; k++) { // shreds streaming up behind it
      const a = k * 2.3 + 0.4, L = 0.22 + 0.1 * k, pp = [], rr = [], ns = 5;
      for (let i = 0; i <= ns; i++) { const f = i / ns; pp.push([Math.cos(a + f * 1.5) * 0.2 * (1 - 0.4 * f), Math.sin(a + f * 1.5) * 0.17 * (1 - 0.4 * f), -0.08 - f * L]); rr.push(i === ns ? 0 : 0.02 * (1 - 0.6 * f)); }
      tube(gb, pp, rr, 3, (i) => [PART.ARM, 0.1, k, (i / ns) * 0.08]);
    }
    return gb.finish();
  }
  // outer house: a gauzy balloon (aG.y = -1 keeps the filter's rib pattern off it)
  blob(gb, 0, 0, 0, 0.46, 0.4, 0.5, hi ? 12 : 7, hi ? 20 : 11, [PART.BODY, -1, 0, 0], 0.07, 1.3); // (seen a metre across: a coarse outline shows)
  for (const s of [1, -1]) blob(gb, s * 0.13, 0.02, -0.03, 0.1, 0.17, 0.24, hi ? 8 : 5, hi ? 12 : 7, [PART.ARM, 0.12, 0, 0], 0.05, s); // inner filter: two ribbed lobes
  blob(gb, 0, 0.0, 0.08, 0.022, 0.027, 0.04, 4, 6, [PART.GLOW, 0, 0, 0]); // the animal's trunk
  const ns = hi ? 8 : 5; // and its beating tail
  sheet(gb, ns, 1, (u, v) => [0, (v - 0.5) * 0.045 * (1 - 0.6 * u), 0.05 - u * 0.2, PART.ARM, 0.85, 7, u * 0.09]);
  return gb.finish();
});

// ---------- Phronima: an amphipod riding inside the hollowed-out barrel of a salp ----------
registerPlan('bwPhron', (sp, lod) => {
  const gb = new GB(), hi = levelOf(sp, lod) >= 2, nL = hi ? 9 : 6, nA = hi ? 12 : 8, rings = [];
  for (let i = 0; i <= nL; i++) { // the barrel: open at both ends
    const t = i / nL, r = 0.2 + 0.07 * Math.sin(t * PI), ring = [];
    for (let j = 0; j < nA; j++) { const ph = (j / nA) * TAU, k = 1 + 0.04 * Math.sin(ph * 3 + t * 9); ring.push(gb.v(Math.cos(ph) * r * k, Math.sin(ph) * r * k, 0.5 - t, PART.BODY, 0.5, 0, 0)); }
    rings.push(ring);
  }
  const P = gb.P;
  for (let i = 0; i < nL; i++) for (let j = 0; j < nA; j++) {
    const j1 = (j + 1) % nA, A = rings[i], B = rings[i + 1], o = B[j] * 3;
    gb.tri(A[j], B[j], A[j1], P[o], P[o + 1], 0); gb.tri(A[j1], B[j], B[j1], P[o], P[o + 1], 0);
  }
  // the animal: big head with dark eyes, arched body, legs braced against the wall
  blob(gb, 0, 0.0, 0.2, 0.07, 0.095, 0.085, 5, 7, [PART.ARM, 0.25, 0, 0]);
  for (const s of [1, -1]) blob(gb, s * 0.045, 0.045, 0.24, 0.03, 0.04, 0.035, 3, 5, [PART.ARM, 1, 0, 0]);
  tube(gb, [[0, -0.02, 0.15], [0, -0.035, 0.02], [0, -0.01, -0.12], [0, 0.05, -0.22], [0, 0.1, -0.26]], [0.05, 0.06, 0.05, 0.03, 0], hi ? 6 : 4, (i) => [PART.ARM, 0.3 + 0.1 * i, 1, 0]);
  for (let k = 0; k < 4; k++) for (const s of [1, -1]) {
    const z = 0.12 - k * 0.08;
    tube(gb, [[s * 0.04, -0.05, z], [s * 0.13, -0.13, z + 0.02], [s * 0.2, -0.1, z - 0.03 + 0.02 * k]], [0.011, 0.009, 0], 3, (i) => [PART.ARM, 0.2, 2 + k, i * 0.05]);
  }
  return gb.finish();
});
