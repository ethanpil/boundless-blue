// Body plans for the groups pack (creatures/packs/groups.js): sea stars, feather stars, frogfish, nautilus, bigfin
// squid and yeti crabs. Conventions as in build.js: unit length, aG = (part, v, u | index, w | distance).
// None of these touches the shaders: each plan is laid out so that an existing motion mode animates it.
//   seastar, yeticrab: walkers (mode 10, +y up, feet on y = 0). ARM parts with |index| >= 10 sway slowly, which
//     curls a star's arm tips and waves a yeti crab's claws; |index| < 10 are stepping legs.
//   crinoid, bigfin: upright (beh.upright) in the jelly mode (4), where ARM parts sway with their distance aG.w and
//     are scaled in y about y = 0 per individual, so arms must start near y = 0.
//   nautilus: cephalopod mode (5): the shell is PART.SHELL (rigid), the tentacles are ARM.
//   frogfish: buildFish plus a fishing rod as PART.MEDIAN with a large aG.w, which the fin ripple makes twitch.
import { GB, PART, sphere, tube, fin, ctrl, FIN_SHAPES, bodyProfile, levelOf, buildFish, registerPlan } from '../build.js';
import { mulberry32 } from '../../noise.js';

const PI = Math.PI, TAU = PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const pick = (arr, lv) => arr[Math.min(arr.length - 1, lv)];
// Overwrite v / index / distance of the vertices added since `from` (sphere() and fin() write their own meaning).
function tag(gb, from, v, idx, d) {
  for (let i = from; i < gb.count; i++) { const o = i * 4; if (v !== null) gb.G[o + 1] = v; if (idx !== null) gb.G[o + 2] = idx; if (d !== null) gb.G[o + 3] = d; }
}
// Low dome on y = cy (apex up, no underside). gfn(f) -> [part, v, u, w], f = 0 at the apex and 1 at the rim.
function dome(gb, cx, cy, cz, rx, h, rz, nR, nS, gfn) {
  const g0 = gfn(0), top = gb.v(cx, cy + h, cz, g0[0], g0[1], g0[2], g0[3]);
  let prev = null;
  for (let i = 1; i <= nR; i++) {
    const a = (i / nR) * PI / 2, sr = Math.sin(a), cr = Math.cos(a), ring = [], g = gfn(i / nR);
    for (let j = 0; j < nS; j++) { const th = (j / nS) * TAU; ring.push(gb.v(cx + Math.cos(th) * rx * sr, cy + h * cr, cz + Math.sin(th) * rz * sr, g[0], g[1], g[2], g[3])); }
    for (let j = 0; j < nS; j++) {
      const j1 = (j + 1) % nS, th = ((j + 0.5) / nS) * TAU, ox = Math.cos(th) * sr, oz = Math.sin(th) * sr, oy = cr + 0.3;
      if (!prev) gb.tri(top, ring[j], ring[j1], ox, oy, oz);
      else { gb.tri(prev[j], ring[j], prev[j1], ox, oy, oz); gb.tri(prev[j1], ring[j], ring[j1], ox, oy, oz); }
    }
    prev = ring;
  }
}
// Small upright cone (no base).
function cone(gb, x, y, z, r, h, ns, g) {
  const top = gb.v(x, y + h, z, g[0], g[1], g[2], g[3]), ring = [];
  for (let j = 0; j < ns; j++) { const a = (j / ns) * TAU; ring.push(gb.v(x + Math.cos(a) * r, y, z + Math.sin(a) * r, g[0], g[1], g[2], g[3])); }
  for (let j = 0; j < ns; j++) { const a = ((j + 0.5) / ns) * TAU; gb.tri(ring[j], top, ring[(j + 1) % ns], Math.cos(a), 0.4, Math.sin(a)); }
}
// Tapered limb as PART.ARM: aG = (6, v, index, fraction along it x dScale).
function limb(gb, pts, r0, r1, sides, idx, v = 0, dScale = 1, point = true) {
  const n = pts.length, cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const Lt = cum[n - 1] || 1, rad = cum.map((c, i) => (point && i === n - 1 ? 0 : r0 + (r1 - r0) * (c / Lt)));
  tube(gb, pts, rad, sides, (i) => [PART.ARM, v, idx, (cum[i] / Lt) * dScale]);
  return cum.map((c) => c / Lt);
}
// Join two finished geometries (what GB.finish() returns).
function join(a, b) {
  const na = a.pos.length / 3, nb = b.pos.length / 3, n = na + nb;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), g = new Float32Array(n * 4);
  pos.set(a.pos); pos.set(b.pos, na * 3); nor.set(a.nor); nor.set(b.nor, na * 3); g.set(a.g); g.set(b.g, na * 4);
  const idx = n > 65535 ? new Uint32Array(a.idx.length + b.idx.length) : new Uint16Array(a.idx.length + b.idx.length);
  idx.set(a.idx);
  for (let i = 0, o = a.idx.length; i < b.idx.length; i++) idx[o + i] = b.idx[i] + na;
  return { ...a, pos, nor, g, idx, tris: a.tris + b.tris };
}

// ---------- sea stars ----------
// sp.star = { arms, disc (radius), h (disc height), w0 / w1 (arm half-width at the base / tip), ha (arm height),
//   blunt (tip height as a share of ha), rim (colour shift toward the pattern colour at the margins), tip (the same
//   at the arm tips), knobs (horns per arm, plus a ring on the disc), vary (arm length variation) }.
// Everything seen is PART.ARM (colour = mix(fin colour, pattern colour, v)); the only BODY part is a flat core hidden
// under the disc, which gives the separation capsule and the tap target. Arm tips are held a little off the ground
// (y = up * f^2): the walker's slow sway moves them by +-0.04 dS^2 f^2 (aG.w = dS f), so they never dip under the floor.
function buildSeaStar(sp, lod = 0) {
  const gb = new GB(), lv = levelOf(sp, lod), S = sp.star || {}, rng = mulberry32(S.seed ?? 57);
  const N = S.arms ?? 5, many = N > 8;
  const rd = S.disc ?? 0.14, hd = S.h ?? 0.075, w0 = S.w0 ?? 0.085, w1 = S.w1 ?? 0.04, ha = S.ha ?? hd * 0.8;
  const rim = S.rim ?? 0.25, tipV = S.tip ?? 0, vary = S.vary ?? 0.12, blunt = S.blunt ?? 0.5;
  const nL = pick(many ? [2, 3, 4, 5, 6] : [3, 4, 6, 8, 10], lv), nA = pick(many ? [2, 2, 3, 4, 4] : [2, 3, 4, 6, 6], lv);
  sphere(gb, 0, rd * 0.18, 0, rd * 0.9, 2, 4, PART.BODY, [0, 1, 0], [1, 0.2, 1]);
  dome(gb, 0, -0.004, 0, rd, hd, rd, pick([2, 3, 4, 5, 6], lv), Math.max(pick([6, 8, 10, 14, 18], lv), many ? N : 0), (f) => [PART.ARM, rim * f * f * 0.6, 10, 0]);
  const K = lv >= 1 ? S.knobs ?? 0 : 0, kr = S.knobR ?? 0.022, kh = S.knobH ?? 0.045, ks = lv >= 2 ? 4 : 3;
  for (let k = 0; k < N; k++) {
    const th = ((k + (rng() - 0.5) * (many ? 0.5 : 0.2)) / N) * TAU, ca = Math.cos(th), sa = Math.sin(th);
    const len = 0.5 * (1 - vary * rng()), bend = (rng() - 0.5) * (many ? 0.6 : 0.35), up = (many ? 0.028 : 0.042) + (rng() < 0.3 ? 0.04 * rng() : 0);
    const r0 = rd * 0.45, idx = 10 + k, dS = many ? 0.8 : 1;
    // centre line of the arm at fraction f: [x, y, z, half-width, height]
    const at = (f) => { const r = r0 + (len - r0) * f, off = bend * f * f * 0.25; return [ca * r - sa * off, up * f * f - 0.004, sa * r + ca * off, lerp(w0, w1, Math.pow(f, 0.8)), lerp(ha, ha * blunt, f)]; };
    let prev = null;
    for (let i = 0; i <= nL; i++) {
      const f = (i / nL) * 0.93, c0 = at(f), tv = tipV * sat((f - 0.6) / 0.35), ring = [];
      for (let j = 0; j <= nA; j++) {
        const ph = PI * (j / nA), c = Math.cos(ph), s = Math.pow(Math.sin(ph), 0.8);
        ring.push(gb.v(c0[0] - sa * c * c0[3], c0[1] + s * c0[4], c0[2] + ca * c * c0[3], PART.ARM, Math.min(1, rim * Math.pow(Math.abs(c), 1.5) + tv), idx, f * dS));
      }
      if (prev) for (let j = 0; j < nA; j++) {
        const cm = Math.cos(PI * (j + 0.5) / nA), sm = Math.sin(PI * (j + 0.5) / nA) + 0.2;
        gb.tri(prev[j], ring[j], prev[j + 1], -sa * cm, sm, ca * cm); gb.tri(prev[j + 1], ring[j], ring[j + 1], -sa * cm, sm, ca * cm);
      }
      prev = ring;
    }
    const e = at(1), tip = gb.v(e[0], e[1] + e[4] * 0.35, e[2], PART.ARM, Math.min(1, rim + tipV), idx, dS);
    for (let j = 0; j < nA; j++) { const cm = Math.cos(PI * (j + 0.5) / nA), sm = Math.sin(PI * (j + 0.5) / nA) + 0.2; gb.tri(prev[j], tip, prev[j + 1], ca * 0.7 - sa * cm, sm, sa * 0.7 + ca * cm); }
    for (let m = 0; m < K; m++) { // a row of horns along the ridge
      const f = ((m + 0.9) / (K + 0.7)) * 0.86, c0 = at(f), sc = 1 - 0.45 * f;
      cone(gb, c0[0], c0[1] + c0[4] * 0.85, c0[2], kr * sc, kh * sc, ks, [PART.ARM, 1, idx, f * dS]);
    }
    if (K) { const a2 = th + PI / N, rr = rd * 0.55; cone(gb, Math.cos(a2) * rr, hd * 0.78, Math.sin(a2) * rr, kr, kh, ks, [PART.ARM, 1, 10, 0]); }
  }
  if (K) cone(gb, 0, hd * 0.92, 0, kr, kh, ks, [PART.ARM, 1, 10, 0]);
  return gb.finish();
}

// ---------- feather stars (crinoids) ----------
// Upright (+y), the cirri grip at y = 0. sp.crinoid = { arms, len (arm length), e0 / e1 (elevation of the arm at its
// base / tip, rad: past PI / 2 the tip curls back in), vane (pinnule length), bands (colour bands along an arm: v
// alternates 0 / 1, so fin colour and pattern colour give banded arms), cirri }.
// Arms are PART.ARM with aG.z = arm number and aG.w = fraction along the arm: in the jelly mode they sway out of step
// and the crown opens and closes a little. Far levels draw each arm as a two-sided vane, near levels as two rows of
// pinnules (a saw-toothed vane) on a rachis.
function buildCrinoid(sp, lod = 0) {
  const gb = new GB(), lv = levelOf(sp, lod), C = sp.crinoid || {}, rng = mulberry32(C.seed ?? 23);
  const N = C.arms ?? 12, L = C.len ?? 0.62, e0 = C.e0 ?? 0.3, e1 = C.e1 ?? 2.0, vw = C.vane ?? 0.062, bands = C.bands ?? 0;
  const y0 = 0.085, rc = 0.05;
  sphere(gb, 0, y0, 0, rc, pick([2, 3, 3, 4, 5], lv), pick([4, 5, 6, 8, 10], lv), PART.BODY, [0, 1, 0], [1, 0.8, 1]);
  const nC = lv === 0 ? 0 : lv === 1 ? 4 : C.cirri ?? 7;
  for (let k = 0; k < nC; k++) { // cirri: short hooked legs that grip the perch
    const a = ((k + 0.5) / nC) * TAU, c = Math.cos(a), s = Math.sin(a);
    tube(gb, [[c * rc * 0.5, y0 - rc * 0.5, s * rc * 0.5], [c * 0.075, y0 * 0.55, s * 0.075], [c * 0.085, 0.012, s * 0.085], [c * 0.065, 0, s * 0.065]], [0.008, 0.006, 0.0045, 0], 3, () => [PART.BODY, -0.5, 0, 0]);
  }
  if (!nC) tube(gb, [[0, y0, 0], [0, 0, 0]], [rc * 0.7, rc * 1.3], 4, () => [PART.BODY, -0.5, 0, 0]);
  // Far levels draw an arm as a two-sided vane, the middle level gives the vane a zig-zag edge (it reads as pinnules),
  // near levels draw a rachis with a comb of pinnules on either side.
  const nS = pick([3, 5, 14, 12, 12], lv), zig = lv === 2, comb = lv >= 3;
  const hw = (f) => vw * (0.3 + 0.7 * Math.sin(PI * Math.pow(f, 0.75))) * (f > 0.9 ? (1 - f) / 0.1 : 1);
  const band = (f) => (bands ? 0.5 - 0.5 * Math.cos(f * bands * PI) : 0);
  for (let k = 0; k < N; k++) {
    const th = ((k + (rng() - 0.5) * 0.6) / N) * TAU, ca = Math.cos(th), sa = Math.sin(th);
    const Lk = L * (0.78 + 0.3 * rng()), a0 = e0 + (rng() - 0.5) * 0.4, a1 = e1 + (rng() - 0.5) * 0.8, lean = (rng() - 0.5) * 0.3;
    const P = [], Tn = [], Nn = [];
    let r = rc * 0.5, y = y0 + rc * 0.25;
    for (let i = 0; i <= nS; i++) { // an arc in the arm's radial plane; Tn = tangent, Nn = the vane's normal (oral side)
      const f = i / nS, el = a0 + (a1 - a0) * Math.pow(f, 1.3), off = lean * f * r, ce = Math.cos(el), se = Math.sin(el);
      P.push([ca * r - sa * off, y, sa * r + ca * off]); Tn.push([ca * ce, se, sa * ce]); Nn.push([-ca * se, ce, -sa * se]);
      if (i < nS) { const em = a0 + (a1 - a0) * Math.pow((i + 0.5) / nS, 1.3); r += (Lk / nS) * Math.cos(em); y += (Lk / nS) * Math.sin(em); }
    }
    if (!comb) {
      for (const side of [1, -1]) { // (two-sided: separate vertices, so each side has its own normal)
        const ids = [];
        for (let i = 0; i <= nS; i++) {
          const f = i / nS, w = hw(f) * (zig && (i & 1) ? 0.22 : 1), p = P[i], v = band(f);
          ids.push(gb.v(p[0] + sa * w, p[1], p[2] - ca * w, PART.ARM, v, k, f), gb.v(p[0] - sa * w, p[1], p[2] + ca * w, PART.ARM, v, k, f));
        }
        for (let i = 0; i < nS; i++) {
          const a = ids[i * 2], b = ids[i * 2 + 1], c = ids[i * 2 + 2], d = ids[i * 2 + 3], n = Nn[i];
          gb.tri(a, c, b, n[0] * side, n[1] * side, n[2] * side); gb.tri(b, c, d, n[0] * side, n[1] * side, n[2] * side);
        }
      }
      continue;
    }
    tube(gb, P, P.map((_, i) => (i === nS ? 0 : 0.009 * (1 - 0.6 * i / nS))), 3, (i) => [PART.ARM, band(i / nS), k, i / nS]);
    const hb = (Lk / nS) * 0.11;
    for (let i = 0; i < nS * 2; i++) { // two pairs of pinnules to a segment, each a thin two-sided sliver swept toward the tip
      const u = (i + 0.5) / (nS * 2), seg = Math.min(nS - 1, Math.floor(u * nS)), q = u * nS - seg, p0 = P[seg], p1 = P[seg + 1], T = Tn[seg], n = Nn[seg];
      const w = hw(u), v = band(u), bx = lerp(p0[0], p1[0], q), by = lerp(p0[1], p1[1], q), bz = lerp(p0[2], p1[2], q);
      for (const lr of [1, -1]) {
        const tx = bx - sa * w * lr + T[0] * w * 0.4, ty = by + T[1] * w * 0.4, tz = bz + ca * w * lr + T[2] * w * 0.4;
        for (const side of [1, -1]) {
          const i0 = gb.v(bx - T[0] * hb, by - T[1] * hb, bz - T[2] * hb, PART.ARM, v, k, u), i1 = gb.v(bx + T[0] * hb, by + T[1] * hb, bz + T[2] * hb, PART.ARM, v, k, u);
          gb.tri(i0, i1, gb.v(tx, ty, tz, PART.ARM, v, k, u), n[0] * side, n[1] * side, n[2] * side);
        }
      }
    }
  }
  return gb.finish();
}

// ---------- frogfish ----------
// buildFish with sp.rod = { t, h, fwd, r, esca }: the illicium (a thin rod on the snout, arched forward over the
// mouth) and its esca, a fleshy bait. They are PART.MEDIAN with aG.w rising to 2.8 at the tip, so the fins' ripple
// twitches the bait; with finEdge > 0 the rod and bait take the accent colour. Not GLOW: a frogfish's lure does
// not shine.
function buildFrogfish(sp, lod = 0) {
  const a = buildFish(sp, lod), R = sp.rod;
  if (!R || lod < -1) return a;
  const gb = new GB(), lv = levelOf(sp, lod), n = pick([3, 4, 6, 8, 8], lv), o = {};
  bodyProfile(sp.body)(R.t, o);
  const y0 = o.yc + o.top * 0.7, z0 = 0.5 - R.t, y1 = y0 + R.h, z1 = z0 + R.fwd * 0.25, y2 = y0 + R.h * 0.72, z2 = z0 + R.fwd;
  const pts = [], rad = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n, A = (1 - f) * (1 - f), B = 2 * f * (1 - f), Cc = f * f;
    pts.push([0, A * y0 + B * y1 + Cc * y2, A * z0 + B * z1 + Cc * z2]); rad.push(R.r * (1 - 0.45 * f));
  }
  tube(gb, pts, rad, 3, (i) => [PART.MEDIAN, 1, i / n, 0.3 + 2.5 * (i / n)]);
  const from = gb.count;
  sphere(gb, 0, y2 - R.esca * 0.3, z2 + R.esca * 0.5, R.esca, 2, lv >= 2 ? 5 : 4, PART.MEDIAN, [0, -0.5, 1], [0.8, 1, 1.5]);
  tag(gb, from, 1, 1, 2.8);
  if (lv >= 2) { // the mouth: a wide dark slit that opens upward (EYE part below the iris band = dark and glossy)
    const M = sp.mouth ?? 0.03, f2 = gb.count;
    bodyProfile(sp.body)(M, o);
    sphere(gb, 0, o.yc + o.top * 0.42, 0.5 - M + 0.004, 1, 3, lv >= 3 ? 8 : 6, PART.EYE, [0, 0.7, 0.7], [o.wid * 0.8, o.top * 0.2, 0.016]);
    tag(gb, f2, 0.2, null, null);
  }
  return join(a, gb.finish());
}

// ---------- nautilus ----------
// Fish frame (+z = direction of travel): a nautilus swims shell first, the tentacles trail behind. The shell is a
// tube swept along a logarithmic spiral in the y-z plane (whorls triple per turn; the tube is wide enough to overlap
// the whorl inside it). aG.y runs 0..1 along the coil, so pattern 2 (stripes by v) gives the tiger stripes that
// radiate across the shell, and pattern 12 (a band at v = 1) leaves the body chamber white. The aperture opens to
// the rear and a little upward: head mass, leathery hood (BEAK = accent colour) against the whorl above, eyes, and a
// bundle of tentacles (ARM).
function buildNautilus(sp, lod = 0) {
  const gb = new GB(), lv = levelOf(sp, lod), rng = mulberry32(41);
  // (kq: tube radius over spiral radius. At 0.8 the last whorl wraps the earlier ones, as in a real nautilus)
  const re = 0.26, b = 0.175, kq = 0.8, pe = PI / 2 + 0.5, ps = pe - 1.5 * TAU, cy = 0.09, cz = 0.175, sq = 0.88;
  const nR = pick([12, 16, 22, 30, 36], lv), sides = pick([6, 8, 10, 12, 14], lv), pts = [], rad = [];
  for (let i = 0; i <= nR; i++) {
    const ph = ps + (pe - ps) * Math.pow(i / nR, 0.8), r = re * Math.exp(b * (ph - pe));
    pts.push([0, cy - r * Math.sin(ph), cz + r * Math.cos(ph)]); rad.push(i === 0 ? 0 : r * kq);
  }
  const v0 = (ph) => (ph - ps) / (pe - ps);
  tube(gb, pts, rad, sides, (i) => [PART.SHELL, v0(ps + (pe - ps) * Math.pow(i / nR, 0.8)), 0, 0], sq);
  const A = pts[nR], rho = re * kq, lat = pick([2, 3, 4, 5, 6], lv), lon = pick([4, 6, 8, 10, 12], lv);
  const from = gb.count;
  sphere(gb, 0, A[1] + 0.004, A[2] - 0.012, 1, lat, lon, PART.ARM, [0, 0.32, -0.95], [rho * sq * 0.9, rho * 0.9, 0.09]);   // head
  tag(gb, from, 0.12, 60, 0);
  sphere(gb, 0, A[1] + 0.11, A[2] + 0.025, 1, lat, lon, PART.BEAK, [0, 1, 0], [rho * sq * 0.82, 0.07, 0.14]);              // hood
  for (const s of [1, -1]) sphere(gb, s * rho * sq * 0.82, A[1] - 0.01, A[2] - 0.035, 0.034, Math.max(3, lat), Math.max(5, lon - 2), PART.EYE, [s, 0.1, -0.25]);
  const nT = pick([10, 14, 20, 26, 30], lv), nSeg = pick([2, 3, 3, 4, 4], lv);
  for (let i = 0; i < nT; i++) {
    const a = rng() * TAU, rr = Math.sqrt(rng()), bx = Math.cos(a) * rr * 0.1, by = A[1] - 0.02 + Math.sin(a) * rr * 0.1, bz = A[2] - 0.07;
    const len = 0.22 + 0.2 * rng(), sx = bx * 0.9 + (rng() - 0.5) * 0.08, sy = (by - A[1]) * 0.6 - 0.04 + (rng() - 0.5) * 0.06, tp = [], tr = [];
    for (let j = 0; j <= nSeg; j++) { const f = j / nSeg; tp.push([bx + sx * f * f, by + sy * f * f, bz - len * f]); tr.push(j === nSeg ? 0 : 0.016 * (1 - 0.7 * f)); }
    tube(gb, tp, tr, 3, (j) => [PART.ARM, 0, i, (j / nSeg) * 0.8]);
  }
  return gb.finish();
}

// ---------- bigfin squid (Magnapinna) ----------
// Upright (+y), the head at y = 0: a small mantle with two large fins above, ten very long, thin arms below. Each arm
// goes straight out from the head, bends at an "elbow" and hangs down as a filament several times the body's length.
// Jelly mode: ARM parts sway with their distance aG.w; the fins are ARM too (small aG.w), so their edges flap gently.
function buildBigfin(sp, lod = 0) {
  const gb = new GB(), lv = levelOf(sp, lod), rng = mulberry32(67), X = sp.bigfin || {};
  const lat = pick([3, 4, 5, 6, 8], lv), lon = pick([5, 6, 8, 10, 12], lv);
  sphere(gb, 0, 0.105, 0, 1, lat + 1, lon, PART.BODY, [0, 1, 0], [0.03, 0.105, 0.03]);
  sphere(gb, 0, -0.005, 0, 0.03, lat, lon, PART.BODY, [0, -1, 0], [1, 0.9, 1]);
  for (const s of [1, -1]) sphere(gb, s * 0.026, -0.004, 0.008, 0.013, pick([2, 3, 4, 4, 5], lv), pick([4, 5, 6, 8, 8], lv), PART.EYE, [s, 0, 0.3]);
  for (const s of [1, -1]) {
    const from = gb.count;
    fin(gb, { nU: pick([3, 4, 5, 7, 8], lv), nW: pick([1, 2, 2, 3, 3], lv), pn: [0, 0, 1], part: PART.ARM, vN: 0.35, thick: 0.04,
      root: (u) => [s * 0.02, 0.065 + u * 0.14, 0], dir: () => [s * 0.99, 0.12, 0], H: (u) => 0.105 * ctrl(FIN_SHAPES.round, u) });
    for (let i = from; i < gb.count; i++) { gb.G[i * 4 + 3] *= 0.3; gb.G[i * 4 + 2] = s > 0 ? 30 : 32.2; }
  }
  const nA = X.arms ?? 10, nF = pick([3, 4, 6, 8, 10], lv), thin = lv === 0 ? 1.6 : 1;
  for (let k = 0; k < nA; k++) {
    const a = ((k + 0.4 * (rng() - 0.5)) / nA) * TAU, ca = Math.cos(a), sa = Math.sin(a);
    const R = 0.1 + 0.05 * rng(), drop = 0.6 + 0.18 * rng(), rise = 0.01 + 0.03 * rng(), yE = -0.02 + rise;
    const pts = [[ca * 0.012, -0.02, sa * 0.012], [ca * R * 0.5, -0.02 + rise * 0.8, sa * R * 0.5], [ca * R, yE, sa * R], [ca * (R + 0.014), yE - 0.03, sa * (R + 0.014)]];
    for (let j = 1; j <= nF; j++) { const f = j / nF, rr = R + 0.014 - 0.035 * f; pts.push([ca * rr, yE - 0.03 - drop * f, sa * rr]); }
    const n = pts.length, cum = [0];
    for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
    const Lt = cum[n - 1], rad = cum.map((c, i) => (i === n - 1 ? 0 : (i < 2 ? 0.007 : i === 2 ? 0.0052 : lerp(0.0036, 0.0022, (c / Lt))) * thin));
    tube(gb, pts, rad, 3, (i) => [PART.ARM, i < 3 ? 0.15 : 0.6, k, cum[i] / Lt]);
  }
  return gb.finish();
}

// ---------- yeti crab (Kiwa) ----------
// Walker frame, front toward +z: a smooth carapace longer than wide, no eyes to speak of, three pairs of walking legs
// (ARM, |index| 1..3: they step) and two long chelipeds held forward and up (ARM, index 10 / 11.7: they wave slowly),
// fringed with pale setae (v = 1: pattern colour).
function buildYetiCrab(sp, lod = 0) {
  const gb = new GB(), lv = levelOf(sp, lod), rng = mulberry32(19), sides = lv >= 2 ? 5 : lv >= 1 ? 4 : 3, y0 = 0.1;
  sphere(gb, 0, y0, -0.02, 1, pick([3, 4, 5, 6, 7], lv), pick([6, 8, 10, 12, 14], lv), PART.BODY, [0, 0, 1], [0.105, 0.06, 0.16]);
  tube(gb, [[0, y0 + 0.012, 0.11], [0, y0 + 0.006, 0.185]], [0.022, 0], sides, () => [PART.BODY, 0.6, 0, 0]);
  const hair = (p, dir, len, wid, idx, d) => { // one seta: a flat two-sided sliver
    const tx = p[0] + dir[0] * len, ty = p[1] + dir[1] * len, tz = p[2] + dir[2] * len;
    for (const s of [1, -1]) {
      const i0 = gb.v(p[0], p[1], p[2] - wid, PART.ARM, 1, idx, d), i1 = gb.v(p[0], p[1], p[2] + wid, PART.ARM, 1, idx, d), i2 = gb.v(tx, ty, tz, PART.ARM, 1, idx, d);
      if (s > 0) gb.tri(i0, i1, i2); else gb.tri(i0, i2, i1);
    }
  };
  const nH = pick([0, 8, 18, 30, 40], lv);
  for (const s of [1, -1]) {
    const idx = s > 0 ? 10 : 11.7;
    const pts = [[s * 0.07, y0, 0.09], [s * 0.2, y0 + 0.05, 0.2], [s * 0.25, y0 + 0.07, 0.36], [s * 0.18, y0 + 0.055, 0.52], [s * 0.14, y0 + 0.04, 0.6]];
    const fr = limb(gb, pts, 0.027, 0.036, sides, idx, 0, 1.4, false);
    const from = gb.count;
    for (const f of [1, -1]) limb(gb, [[s * (0.14 + f * 0.012), y0 + 0.04, 0.6], [s * (0.115 + f * 0.02), y0 + 0.035, 0.66], [s * 0.1, y0 + 0.03, 0.71]], 0.018, 0.004, 3, idx, 0.1, 0, true);
    tag(gb, from, null, null, 1.4); // (the fingers move with the hand)
    for (let h = 0; h < nH; h++) {
      const u = 0.12 + 0.85 * rng(), seg = Math.min(3, Math.floor(u * 4)), q = u * 4 - seg, p0 = pts[seg], p1 = pts[seg + 1];
      const p = [lerp(p0[0], p1[0], q), lerp(p0[1], p1[1], q), lerp(p0[2], p1[2], q)], a = rng() * TAU, d = lerp(fr[seg], fr[seg + 1], q) * 1.4;
      hair(p, [Math.cos(a) * s * 0.9, Math.sin(a), (rng() - 0.3) * 0.5], 0.045 + 0.035 * rng(), 0.01, idx, d);
    }
    for (let k = 0; k < 3; k++) {
      const z0 = 0.05 - k * 0.075, dz = (1 - k) * 0.1, li = s * (k + 1);
      const lp = [[s * 0.085, y0 - 0.02, z0], [s * 0.19, y0 + 0.075, z0 + dz * 0.4], [s * 0.29, y0 * 0.65, z0 + dz * 0.8], [s * 0.35, 0, z0 + dz]];
      limb(gb, lp, 0.018, 0.007, lv >= 2 ? 4 : 3, li, 0, 1, true);
      if (lv >= 2) for (let h = 0; h < 4; h++) { const q = 0.2 + 0.2 * h, sg = q < 0.4 ? 0 : q < 0.75 ? 1 : 2, e0 = lp[sg], e1 = lp[sg + 1], t = sg === 0 ? q / 0.4 : sg === 1 ? (q - 0.4) / 0.35 : (q - 0.75) / 0.25;
        hair([lerp(e0[0], e1[0], t), lerp(e0[1], e1[1], t), lerp(e0[2], e1[2], t)], [s * 0.3, 0.8, rng() - 0.5], 0.03 + 0.02 * rng(), 0.008, li, q); }
    }
  }
  return gb.finish();
}

registerPlan('seastar', buildSeaStar);
registerPlan('crinoid', buildCrinoid);
registerPlan('frogfish', buildFrogfish, { speck: true });
registerPlan('nautilus', buildNautilus);
registerPlan('bigfin', buildBigfin);
registerPlan('yeticrab', buildYetiCrab);
