// Shared procedural shape generators (rocks, stones, branching structures and common organisms).
// Every function returns a Template, built once at startup. Colours are linear RGB; most are near-neutral
// so per-instance tints provide the hue. aFx semantics: see materials.js.
import { Builder, TAU, fbm3, vn3, sat, sstep, lerp, icosphere } from './core.js';
import { mulberry32 } from '../noise.js';
import { rockJob, drain, rockForm, creaseNormals, CLEFT } from './rock_recipes.js';

const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function rotAxis(v, k, ang) { // Rodrigues
  const c = Math.cos(ang), s = Math.sin(ang), d = v[0] * k[0] + v[1] * k[1] + v[2] * k[2], x = cross(k, v);
  return [v[0] * c + x[0] * s + k[0] * d * (1 - c), v[1] * c + x[1] * s + k[1] * d * (1 - c), v[2] * c + x[2] * s + k[2] * d * (1 - c)];
}
function perp(d, rng) {
  const r = norm([rng() - 0.5, rng() - 0.5, rng() - 0.5]);
  return norm(cross(d, r));
}

// ---------- rocks ----------
// form: an outline family of rock_recipes.rockForm ('facet', 'block', 'wedge', 'shelf', 'ledge', 'split'; default
// round): same vertices and triangles, a different silhouette, cut faces shaded flat with sharp edges.
export function rockInto(b, seed, { detail = 3, sx = 1, sy = 0.7, sz = 1, rough = 0.38, flat = 0.3, growth = 0.6, col = [0.85, 0.83, 0.8], strata = 0, form = null } = {}) {
  const v0 = b.vc, i0 = b.I.length, ox = (seed * 3.71) % 17;
  const F = form && form !== 'round' ? rockForm(form, mulberry32(seed * 1013 + 7), -flat) : null, p = [0, 0, 0];
  const tag = F ? new Uint8Array(icosphere(detail).pos.length / 3) : null;
  let vi = 0;
  const rk = F && (form === 'facet' || form === 'block' || form === 'wedge' || form === 'shelf' || form === 'ledge') ? 0.55 : 1; // cut forms: less lumpy
  b.blob(detail, (x, y, z, o) => {
    let d = 1 + rough * rk * fbm3(x * 1.1 + ox, y * 1.1, z * 1.1, 3, seed) + 0.09 * vn3(x * 4.3 + ox, y * 4.3, z * 4.3, seed + 3);
    if (strata) d += strata * Math.abs(Math.sin(y * 7 + vn3(x * 2, y * 2, z * 2, seed + 9) * 2)) - strata * 0.5;
    p[0] = x * d; p[1] = y * d; p[2] = z * d;
    let tg = F ? F.map(p) : 0;
    let px = p[0] * sx, py = p[1] * sy, pz = p[2] * sz;
    const fl = -flat * sy;
    if (py < fl) { py = fl + (py - fl) * 0.12; tg = 0; }
    if (tag) tag[vi++] = tg;
    o[0] = px; o[1] = py - fl; o[2] = pz;
  });
  if (F) creaseNormals(b, v0, i0, tag);
  let top = 0;
  for (let i = v0; i < b.vc; i++) top = Math.max(top, b.P[i * 3 + 1]);
  b.paint(v0, (i, x, y, z, nx, ny, nz, o) => {
    const h = sat(y / (top * 0.6 + 1e-3));
    const ao = (0.4 + 0.6 * sstep(0, 1, h)) * (0.75 + 0.25 * Math.max(0, ny));
    const v = (0.85 + 0.3 * vn3(x * 3, y * 3, z * 3, seed + 21)) * (tag && tag[i - v0] === CLEFT ? 0.55 : 1);
    o[0] = col[0] * ao * v; o[1] = col[1] * ao * v; o[2] = col[2] * ao * v;
    o[3] = growth * sstep(0.1, 0.7, ny); o[4] = 0;
  });
  return v0;
}
export function rock(seed, opts) { const b = new Builder(); rockInto(b, seed, opts); return b.build(); }

// superquadric "rounded box" stone, centred at origin (full sizes sx, sy, sz)
export function stoneInto(b, { sx = 1, sy = 1, sz = 1, p = 6, rough = 0.05, seed = 0, detail = 2, col = [0.8, 0.77, 0.7], growth = 0.8, mode = 0 } = {}) {
  const v0 = b.vc;
  b.blob(detail, (x, y, z, o) => {
    const k = Math.pow(Math.pow(Math.abs(x), p) + Math.pow(Math.abs(y), p) + Math.pow(Math.abs(z), p), 1 / p);
    const d = 1 + rough * fbm3(x * 2.1 + seed * 0.37, y * 2.1, z * 2.1, 2, seed);
    o[0] = (x / k) * d * sx * 0.5; o[1] = (y / k) * d * sy * 0.5; o[2] = (z / k) * d * sz * 0.5;
  });
  b.paint(v0, (i, x, y, z, nx, ny, nz, o) => {
    const v = 0.85 + 0.25 * vn3(x * 2.3 + seed, y * 2.3, z * 2.3, seed + 4);
    const ao = 0.7 + 0.3 * sat(y / (sy * 0.5) * 0.5 + 0.5);
    o[0] = col[0] * v * ao; o[1] = col[1] * v * ao; o[2] = col[2] * v * ao; o[3] = growth; o[4] = mode;
  });
  return v0;
}

// ---------- recursive branching (corals, fans, trees, soft corals) ----------
// spec: depth, len, rad, radial, segs, kids [min,max], spread, up, wiggle, lenK, radK, tipK, plane (bool),
//       childAt [a,b], paint(level, v, x,y,z,o) (o = grid out array), tip (bool), onTip(p, dir, level)
export function branchesInto(b, rng, spec, start = [0, 0, 0], dir0 = [0, 1, 0]) {
  const grow = (p, d, len, rad, level) => {
    const segs = spec.segs, pts = [p], radii = [rad];
    let c = p, dir = d;
    const last = level >= spec.depth;
    const tipR = last ? rad * (spec.tipK ?? 0.5) : rad * spec.radK;
    for (let i = 1; i <= segs; i++) {
      let w = [(rng() - 0.5) * spec.wiggle, (rng() - 0.5) * spec.wiggle + spec.up, spec.plane ? 0 : (rng() - 0.5) * spec.wiggle];
      if (spec.gravity) w[1] -= spec.gravity * (i / segs);
      dir = norm([dir[0] + w[0], dir[1] + w[1], dir[2] + w[2]]);
      c = [c[0] + dir[0] * len / segs, c[1] + dir[1] * len / segs, c[2] + dir[2] * len / segs];
      if (spec.plane) c[2] = spec.curve ? spec.curve * c[0] * c[0] : 0;
      pts.push(c); radii.push(lerp(rad, tipR, i / segs));
    }
    b.tube(pts, radii, spec.radial, (v, a, x, y, z, o, j) => spec.paint(level, j / segs, x, y, z, o), { tip: last && spec.tip !== false });
    if (spec.onTip && last) spec.onTip(c, dir, level);
    if (!last) {
      const nk = spec.kids[0] + Math.floor(rng() * (spec.kids[1] - spec.kids[0] + 1));
      for (let k = 0; k < nk; k++) {
        const t = lerp(spec.childAt[0], spec.childAt[1], nk === 1 ? 1 : k / (nk - 1)) * (0.92 + rng() * 0.08);
        const ji = Math.min(segs, Math.max(1, Math.round(t * segs)));
        const axis = spec.plane ? [0, 0, (k % 2 ? 1 : -1)] : perp(dir, rng);
        const ang = spec.spread * (0.6 + 0.6 * rng());
        const nd = rotAxis(dir, axis, ang);
        grow(pts[ji], nd, len * spec.lenK * (0.75 + 0.5 * rng()), radii[ji] * (spec.childRad ?? 0.85), level + 1);
      }
      if (spec.continueTrunk) grow(c, dir, len * spec.lenK, tipR, level + 1);
    }
  };
  grow(start, norm(dir0), spec.len, spec.rad, 0);
}

// ---------- common organisms ----------
export function urchin(seed, { spines = 46, len = 1.3, body = [0.32, 0.26, 0.34] } = {}) {
  const b = new Builder(), rng = mulberry32(seed);
  b.blob(1, (x, y, z, o) => {
    o[0] = x; o[1] = 0.55 + y * (y < 0 ? 0.45 : 0.75); o[2] = z;
    o[3] = body[0]; o[4] = body[1]; o[5] = body[2];
  });
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < spines; i++) {
    const yy = 1 - (i / (spines - 1)) * 1.4, r = Math.sqrt(Math.max(0, 1 - yy * yy)), th = ga * i;
    const d = norm([Math.cos(th) * r + (rng() - 0.5) * 0.2, yy, Math.sin(th) * r + (rng() - 0.5) * 0.2]);
    const base = [d[0] * 0.85, 0.55 + d[1] * 0.6, d[2] * 0.85];
    const L = len * (0.7 + 0.5 * rng());
    const apex = [base[0] + d[0] * L, base[1] + d[1] * L, base[2] + d[2] * L];
    const p1 = perp(d, rng), p2 = cross(d, p1), w = 0.07;
    const v = [];
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU, c = Math.cos(a), s = Math.sin(a);
      const n = norm([p1[0] * c + p2[0] * s + d[0] * 0.3, p1[1] * c + p2[1] * s + d[1] * 0.3, p1[2] * c + p2[2] * s + d[2] * 0.3]);
      v.push(b.v(base[0] + (p1[0] * c + p2[0] * s) * w, base[1] + (p1[1] * c + p2[1] * s) * w, base[2] + (p1[2] * c + p2[2] * s) * w, n[0], n[1], n[2], body[0], body[1], body[2]));
    }
    const ap = b.v(apex[0], apex[1], apex[2], d[0], d[1], d[2], body[0] * 1.5, body[1] * 1.4, body[2] * 1.5);
    for (let k = 0; k < 3; k++) b.t(v[k], v[(k + 1) % 3], ap);
  }
  return b.build();
}

export function seastar(seed, { arms = 5, fat = 2.2, detail = 3, curl = 0.06, thin = 1, spines = 0, col = null } = {}) {
  const b = new Builder(), rng = mulberry32(seed * 13 + arms), rot = rng() * TAU;
  const armK = []; for (let k = 0; k < arms; k++) armK.push(rng() < 0.15 ? 0.45 + rng() * 0.35 : 0.85 + rng() * 0.3);
  const cl = curl * (0.5 + rng());
  b.blob(detail, (x, y, z, o) => {
    const th = Math.atan2(z, x) + rot, h = Math.hypot(x, z);
    const ai = (((Math.round((th * arms) / TAU) % arms) + arms) % arms);
    const arm = Math.pow(Math.abs(Math.cos((arms * th) / 2)), fat);
    const R = (0.22 + 0.78 * arm * armK[ai]) * (1 - 0.15 * (1 - thin));
    const rr = h * R;
    const thick = (0.2 * (1 - 0.65 * rr) + 0.03) * thin;
    let py = y * thick; if (py < 0) py *= 0.35;
    py += cl * rr * rr * (1 + 0.6 * Math.sin(ai * 2.3 + seed)) + thick * 0.35;
    o[0] = x * R; o[1] = py; o[2] = z * R;
    const ao = y < 0 ? 0.45 : 0.9 + 0.2 * arm;
    const c = col || [1, 1, 1];
    o[3] = c[0] * ao; o[4] = c[1] * ao; o[5] = c[2] * ao; o[6] = 0; o[7] = 2;
  });
  for (let k = 0; k < spines; k++) { // crown-of-thorns style spikes along the arms
    const ai = k % arms, th = (ai / arms) * TAU - rot + (rng() - 0.5) * 0.25, r = 0.15 + rng() * 0.65 * armK[ai];
    const base = [Math.cos(th) * r, 0.12 * (1 - 0.6 * r) + cl * r * r, Math.sin(th) * r];
    const d = norm([Math.cos(th) * 0.3 + (rng() - 0.5) * 0.4, 1, Math.sin(th) * 0.3 + (rng() - 0.5) * 0.4]);
    const p1 = perp(d, rng), p2 = cross(d, p1), w = 0.02, L = 0.07 + rng() * 0.06, v = [];
    for (let q = 0; q < 3; q++) { const a = (q / 3) * TAU; v.push(b.v(base[0] + (p1[0] * Math.cos(a) + p2[0] * Math.sin(a)) * w, base[1], base[2] + (p1[2] * Math.cos(a) + p2[2] * Math.sin(a)) * w, d[0], d[1], d[2], 0.9, 0.85, 0.7, 0, 2)); }
    const ap = b.v(base[0] + d[0] * L, base[1] + d[1] * L, base[2] + d[2] * L, d[0], d[1], d[2], 1.1, 1.0, 0.8, 0, 2);
    for (let q = 0; q < 3; q++) b.t(v[q], v[(q + 1) % 3], ap);
  }
  return b.build();
}

// form (opt-in): 'open' (default), 'retracted' (tentacles drawn in to short stubs on a taller, swollen column, as by
// day or in strong current), 'long' (long, thin, drooping tentacles) or 'oval' (a column squeezed into a crevice:
// an elliptic disc, the tentacles following it). Same triangle count for every form.
export function anemone(seed, { tentacles = 52, tlen = 0.55, rows = 3, body = [0.55, 0.42, 0.38], tent = [0.7, 0.9, 0.6], tipC = [1.2, 1.1, 1.3], disc = 0.3, height = 0.25, thick = 0.035, tseg = 3, form = 'open' } = {}) {
  const b = new Builder(), rng = mulberry32(seed);
  const ret = form === 'retracted', lng = form === 'long', el = form === 'oval' ? 1.3 + 0.2 * rng() : 1;
  if (ret) { height *= 1.25; tlen *= 0.3; thick *= 1.3; disc *= 0.8; } else if (lng) { tlen *= 1.55; thick *= 0.75; }
  const v00 = b.vc;
  b.lathe(12, 3, (v) => [disc * (0.85 + 0.25 * v + (v > 0.9 ? 0.05 : 0) + (ret ? 0.1 * Math.sin(v * Math.PI) : 0)), v * height], null, (v, a, x, y, z, o) => {
    const ao = 0.45 + 0.55 * v; o[3] = body[0] * ao; o[4] = body[1] * ao; o[5] = body[2] * ao; o[6] = 0.02 * v; o[7] = 0;
  });
  // oral disc
  const c = b.v(0, height + 0.02, 0, 0, 1, 0, body[0] * 0.8, body[1] * 0.7, body[2] * 0.8);
  const ring = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ring.push(b.v(Math.cos(a) * disc * 1.1, height, Math.sin(a) * disc * 1.1, 0, 1, 0, body[0], body[1], body[2])); }
  for (let i = 0; i < 12; i++) b.t(ring[(i + 1) % 12], ring[i], c);
  for (let i = 0; i < tentacles; i++) {
    const row = i % rows, a = (i / tentacles) * TAU + row * 0.4 + rng() * 0.1;
    const rr = disc * (0.45 + 0.6 * (row + 1) / rows);
    const out = [Math.cos(a), 0, Math.sin(a)];
    let d = norm([out[0] * (0.35 + row * 0.25), 1, out[2] * (0.35 + row * 0.25)]);
    let p = [out[0] * rr, height, out[2] * rr];
    const L = tlen * (0.5 + 0.9 * rng()) * (1 - row * 0.12), pts = [p], radii = [thick * (0.75 + 0.5 * rng())];
    const droop = lng ? 0.38 : ret ? 0.05 : 0.24;
    for (let k = 1; k <= tseg; k++) {
      d = norm([d[0] + out[0] * 0.45 * 3 / tseg, d[1] - droop * 3 / tseg, d[2] + out[2] * 0.45 * 3 / tseg]);
      p = [p[0] + d[0] * L / tseg, p[1] + d[1] * L / tseg, p[2] + d[2] * L / tseg];
      pts.push(p); radii.push(thick * (1 - k / (tseg + 1)));
    }
    b.tube(pts, radii, 3, (v, ang, x, y, z, o) => {
      const t = v; o[3] = lerp(tent[0], tipC[0] * tent[0], t); o[4] = lerp(tent[1], tipC[1] * tent[1], t); o[5] = lerp(tent[2], tipC[2] * tent[2], t);
      o[6] = 0.045 * Math.pow(t, 1.4) * (L / 0.5); o[7] = 3;
    }, { tip: true });
  }
  if (el !== 1) { for (let i = v00; i < b.vc; i++) { b.P[i * 3] *= el; b.P[i * 3 + 2] /= el; } b.smooth(v00, 0); }
  const t = b.build(); t.form = form;
  return t;
}

// Tube sponges. Growth forms (by seed): 'tubes' (a cluster of open tubes of mixed height), 'chimney' (one or two tall,
// wide tubes with a flared lip), 'rope' (solid, thin branching ropes that arch and loop, as rope sponges do) and
// 'stubby' (many short, fat tubes, young and old together). Any tube may have a broken, ragged top (one side torn
// down) and leans as it grows.
const TUBE_FORMS = ['tubes', 'chimney', 'tubes', 'rope', 'stubby', 'tubes', 'rope', 'chimney'];
export function tubeSponges(seed, { n = 4, h = 1, r = 0.12, rings = 6, form = null } = {}) {
  const f = form || TUBE_FORMS[(seed * 3 + 1) % TUBE_FORMS.length];
  if (f === 'rope') return ropeSponge(seed, h, r, Math.max(2, Math.min(5, n)));
  if (f === 'chimney') { n = n > 4 ? 2 : 1; h *= 1.35; r *= 1.4; }
  else if (f === 'stubby') { n = Math.max(3, n); h *= 0.5; r *= 1.2; }
  const b = new Builder(), rng = mulberry32(seed);
  for (let k = 0; k < n; k++) {
    const hh = h * (f === 'stubby' && k > 0 ? 0.35 + 0.65 * rng() : 0.5 + 0.6 * rng()), rr = r * (0.75 + 0.5 * rng());
    const broken = rng() < 0.22, bph = rng() * TAU, bw = 1 + Math.floor(rng() * 2), flare = f === 'chimney' ? 0.25 : 0;
    const ox = k === 0 ? 0 : (rng() - 0.5) * r * 5, oz = k === 0 ? 0 : (rng() - 0.5) * r * 5;
    const lean = [(rng() - 0.5) * 0.25, (rng() - 0.5) * 0.25];
    const v0 = b.vc;
    const prof = (v) => rr * (0.8 + 0.3 * v + 0.06 * Math.sin(v * 9 + k) + flare * v * v * v);
    b.lathe(10, rings, (v) => [prof(v), v * hh], (a, v) => 1 + 0.05 * vn3(Math.cos(a) * 2, v * 4, Math.sin(a) * 2, seed + k), (v, a, x, y, z, o) => {
      const ao = 0.35 + 0.65 * sstep(0, 0.5, v); o[3] = o[4] = o[5] = ao; o[6] = 0; o[7] = 2;
    });
    // rim
    b.grid(10, 1, (u, v, i, j, o) => {
      const a = u * TAU, R = lerp(prof(1), prof(1) * 0.75, v);
      o[0] = Math.cos(a) * R; o[1] = hh + 0.005; o[2] = Math.sin(a) * R; o[3] = o[4] = o[5] = 1.05; o[7] = 2;
    }, { wrapU: true });
    // inner wall (dark)
    b.lathe(10, 2, (v) => [prof(1 - v * 0.6) * 0.75, hh * (1 - v * 0.6)], null, (v, a, x, y, z, o) => {
      const d = 0.5 - 0.42 * v; o[3] = o[4] = o[5] = d;
    }, { flip: true });
    for (let i = v0; i < b.vc; i++) {
      if (broken) { // a ragged top: one or two sides torn down (heights scaled, so the base stays put)
        const an = Math.atan2(b.P[i * 3 + 2], b.P[i * 3]), nt = Math.pow(Math.max(0, Math.cos(bw * (an - bph))), 1.5);
        b.P[i * 3 + 1] *= 1 - (0.32 + 0.06 * Math.sin(an * 7 + k)) * nt;
      }
      const y = b.P[i * 3 + 1] / hh;
      b.P[i * 3] += ox + lean[0] * y * hh; b.P[i * 3 + 2] += oz + lean[1] * y * hh;
    }
    if (broken) b.smooth(v0, 0);
  }
  const t = b.build(); t.form = f;
  return t;
}
// rope sponge: 2-5 solid ropes rising from one base, arching over and drooping, some forking once
function ropeSponge(seed, h, r, n) {
  const b = new Builder(), rng = mulberry32(seed * 7 + 5);
  const rope = (p0, d0, L, r0, a, arch) => {
    const pts = [p0], radii = [r0];
    let p = p0, d = d0;
    for (let i = 1; i <= 6; i++) {
      d = norm([d[0] + Math.cos(a) * arch, d[1] - arch * 0.9 * i / 6, d[2] + Math.sin(a) * arch]);
      p = [p[0] + d[0] * L / 6, Math.max(r0, p[1] + d[1] * L / 6), p[2] + d[2] * L / 6];
      pts.push(p); radii.push(r0 * (1 - 0.35 * i / 6) * (1 + 0.12 * Math.sin(i * 2.3 + seed)));
    }
    b.tube(pts, radii, 5, (v, an, x, y, z, o) => { const c = 0.7 + 0.35 * v; o[3] = o[4] = o[5] = c; o[6] = 0; o[7] = 2; }, { tip: true });
    return pts;
  };
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + rng() * 0.9, lean = 0.1 + rng() * 0.3, L = h * (0.7 + 0.7 * rng()), r0 = r * (0.45 + 0.2 * rng());
    const pts = rope([(rng() - 0.5) * r, 0, (rng() - 0.5) * r], norm([Math.cos(a) * lean, 1, Math.sin(a) * lean]), L, r0, a, 0.05 + rng() * 0.1);
    if (rng() < 0.4) { const j = 2 + Math.floor(rng() * 2), a2 = a + (rng() < 0.5 ? 1 : -1) * (0.6 + rng() * 0.6); rope(pts[j], norm([Math.cos(a2) * 0.6, 0.8, Math.sin(a2) * 0.6]), L * 0.5, r0 * 0.75, a2, 0.15); }
  }
  const t = b.build(); t.form = 'rope';
  return t;
}

// Soft coral. Growth forms (by seed): 'tree' (a branching colony with polyp lobes at the twig tips), 'finger' (a low
// fleshy base crowded with short blunt fingers, as Sinularia) and 'cauliflower' (a short trunk under a compact head of
// rounded lobes, as Capnella). The paint and sway terms are those of the tree, so tints and the shader read the same.
const SOFT_FORMS = ['tree', 'finger', 'tree', 'cauliflower', 'finger', 'tree', 'cauliflower'];
export function softCoral(seed, { h = 0.8, form = null } = {}) {
  const f = form || SOFT_FORMS[(seed * 3 + 2) % SOFT_FORMS.length];
  if (f === 'finger') return fingerSoft(seed, h);
  if (f === 'cauliflower') return cauliSoft(seed, h);
  const b = new Builder(), rng = mulberry32(seed);
  const lobes = [];
  branchesInto(b, rng, {
    depth: 1 + Math.floor(rng() * 2.5), len: h * (0.3 + rng() * 0.3), rad: h * 0.06, radial: 5, segs: 2, kids: [1, 4], spread: 0.4 + rng() * 0.5, up: 0.1 + rng() * 0.3, wiggle: 0.3 + rng() * 0.3,
    lenK: 0.6, radK: 0.7, tipK: 0.6, childAt: [0.45, 1], tip: false,
    paint(level, v, x, y, z, o) { const t = sat(y / h); o[3] = o[4] = o[5] = 1.0 + 0.25 * t; o[6] = 0.06 * h * t * t; o[7] = 0; },
    onTip(p) { lobes.push(p); },
  });
  for (const p of lobes) {
    const n = 1 + Math.floor(rng() * 2);
    for (let k = 0; k < n; k++) {
      const s = h * (0.08 + 0.06 * rng()), q = [p[0] + (rng() - 0.5) * s * 1.6, p[1] + (rng() - 0.2) * s * 1.2, p[2] + (rng() - 0.5) * s * 1.6];
      b.blob(0, (x, y, z, o) => {
        const d = 1 + 0.25 * vn3(x * 3 + k, y * 3, z * 3, seed);
        o[0] = q[0] + x * s * d; o[1] = q[1] + y * s * d * 0.85; o[2] = q[2] + z * s * d;
        const t = sat(o[1] / h);
        o[3] = 0.9 + 0.3 * Math.max(0, y); o[4] = o[3] * 0.97; o[5] = o[3]; o[6] = 0.06 * h * t * t; o[7] = 0;
      });
    }
  }
  const t = b.build();
  t.form = 'tree';
  return t;
}
// finger soft coral: a low lobed cushion with 10-22 short, blunt, leaning fingers (the tall ones in the middle)
function fingerSoft(seed, h) {
  const b = new Builder(), rng = mulberry32(seed), R = h * (0.32 + 0.14 * rng()), H0 = h * (0.16 + 0.08 * rng()), el = 0.75 + 0.5 * rng();
  b.lathe(10, 3, (v) => [R * Math.pow(Math.cos(v * Math.PI / 2), 0.6) + 0.002, H0 * Math.sin(v * Math.PI / 2)], (a) => 1 + 0.16 * Math.sin(a * 3 + seed) + 0.08 * Math.sin(a * 5 + seed * 2), (v, a, x, y, z, o) => {
    o[3] = o[4] = o[5] = 0.8 + 0.25 * v; o[6] = 0.02 * h * v; o[7] = 0;
  });
  for (let i = 0; i < b.vc; i++) b.P[i * 3] *= el;
  b.smooth(0, 0);
  const n = 7 + Math.floor(rng() * 7);
  for (let k = 0; k < n; k++) {
    const q = Math.sqrt(rng()) * 0.8, a = rng() * TAU, x = Math.cos(a) * R * q * el, z = Math.sin(a) * R * q;
    const L = h * (0.18 + 0.32 * rng()) * (1.15 - 0.55 * q), r = h * (0.035 + 0.02 * rng()), lean = 0.15 + 0.5 * q;
    const y0 = H0 * Math.sqrt(Math.max(0, 1 - q * q)) * 0.9, lx = Math.cos(a) * lean + (rng() - 0.5) * 0.3, lz = Math.sin(a) * lean + (rng() - 0.5) * 0.3;
    b.tube([[x, y0 - r, z], [x + lx * L * 0.45, y0 + L * 0.5, z + lz * L * 0.45], [x + lx * L * 0.76, y0 + L * 0.9, z + lz * L * 0.76], [x + lx * L * 0.8, y0 + L * 0.97, z + lz * L * 0.8]], [r * 1.15, r, r * 0.9, r * 0.5], 4, (v, an, px, py, pz, o) => {
      const t = sat(py / h); o[3] = o[4] = o[5] = 0.95 + 0.25 * v; o[6] = 0.06 * h * t * t; o[7] = 0;
    }, { tip: true });
  }
  const t = b.build(); t.form = 'finger';
  return t;
}
// cauliflower soft coral: a short, stout trunk under a compact, rounded head of crowded lobes
function cauliSoft(seed, h) {
  const b = new Builder(), rng = mulberry32(seed), th = h * (0.22 + 0.12 * rng()), hr = h * (0.24 + 0.1 * rng()), lx = (rng() - 0.5) * 0.15 * h;
  b.tube([[0, -0.01, 0], [lx * 0.5, th * 0.6, 0], [lx, th, 0]], [h * 0.1, h * 0.08, h * 0.075], 5, (v, a, x, y, z, o) => { o[3] = o[4] = o[5] = 0.85; o[6] = 0.02 * h * v; o[7] = 0; });
  const n = 14 + Math.floor(rng() * 7), cy = th + hr * 0.55;
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) / n, phi = Math.acos(1 - u * 1.3), a = k * 2.39996 + rng() * 0.4;
    const s = hr * (0.26 + 0.12 * rng()) * (1 - 0.3 * u), q = [lx + Math.sin(phi) * Math.cos(a) * hr * 0.75, cy + Math.cos(phi) * hr * 0.6, Math.sin(phi) * Math.sin(a) * hr * 0.75];
    b.blob(0, (x, y, z, o) => {
      const d = 1 + 0.2 * vn3(x * 3 + k, y * 3, z * 3, seed);
      o[0] = q[0] + x * s * d; o[1] = q[1] + y * s * d * 0.85; o[2] = q[2] + z * s * d;
      const t = sat(o[1] / h); o[3] = 0.82 + 0.35 * Math.max(0, y); o[4] = o[3] * 0.97; o[5] = o[3]; o[6] = 0.05 * h * t * t; o[7] = 0;
    });
  }
  const t = b.build(); t.form = 'cauliflower';
  return t;
}

// Leather coral. Growth forms (by seed): 'toadstool' (Sarcophyton: a stalk under a folded cap), 'ruffled' (a taller
// stalk under a smaller cap whose rim is thrown into deep folds and turned up), 'tilted' (a cap leaning off its stalk,
// oval, half retracted on the low side) and 'lobed' (Lobophytum-like: a low encrusting plate raised into ridges, no
// stalk). Same grids as before.
const LEATHER_FORMS = ['toadstool', 'ruffled', 'lobed', 'tilted', 'toadstool', 'lobed'];
export function leatherCoral(seed, { form = null } = {}) {
  const b = new Builder(), rng = mulberry32(seed * 131 + 7), f = form || LEATHER_FORMS[(seed * 5 + 2) % LEATHER_FORMS.length];
  if (f === 'lobed') {
    const R = 0.38 + 0.14 * rng(), nl = 4 + Math.floor(rng() * 4), ph = rng() * TAU, el = 0.75 + 0.45 * rng();
    // a plate hugging the ground, thrown into radial ridges and knobs that stand up toward the middle
    b.grid(24, 5, (u, v, i, j, o) => {
      const a = u * TAU, r = v * R * (1 + 0.12 * Math.sin(a * 3 + seed)), rid = Math.pow(Math.abs(Math.sin(a * nl * 0.5 + ph + 2 * v)), 2);
      o[0] = Math.cos(a) * r * el; o[1] = 0.01 + (0.06 + 0.11 * rid * (1 - v * 0.6)) * Math.sin(Math.PI * Math.min(1, v * 1.25)) + 0.04 * (1 - v); o[2] = Math.sin(a) * r;
      o[3] = o[4] = o[5] = 0.7 + 0.35 * rid * (1 - v * 0.5); o[6] = 0.015 * v; o[7] = 2;
    }, { wrapU: true, flip: true });
    b.grid(24, 2, (u, v, i, j, o) => { // the skirt down to the ground
      const a = u * TAU, r = R * (1 + 0.12 * Math.sin(a * 3 + seed)) * (1 + 0.04 * v);
      o[0] = Math.cos(a) * r * el; o[1] = 0.01 * (1 - v) - 0.02 * v; o[2] = Math.sin(a) * r; o[3] = o[4] = o[5] = 0.5; o[7] = 0;
    }, { wrapU: true, flip: true });
    const t = b.build(); t.form = f;
    return t;
  }
  const ruf = f === 'ruffled', tilt = f === 'tilted';
  const sh = ruf ? 0.3 + 0.1 * rng() : 0.18 + 0.08 * rng(), sr = ruf ? 0.09 : 0.12, cr = ruf ? 0.34 + 0.06 * rng() : 0.42 + 0.08 * rng();
  const fq = ruf ? 5 + Math.floor(rng() * 4) : 7, fa = ruf ? 0.1 + 0.03 * rng() : 0.07, up = ruf ? 0.04 : 0, el = tilt ? 0.7 + 0.15 * rng() : 1;
  const ta = tilt ? 0.25 + 0.2 * rng() : 0, tc = Math.cos(ta), ts = Math.sin(ta);
  b.lathe(10, 3, (v) => [sr + 0.03 * v, v * sh], null, (v, a, x, y, z, o) => { o[3] = o[4] = o[5] = 0.55 + 0.4 * v; o[6] = 0.01 * v; });
  const cap = (top) => b.grid(24, 5, (u, v, i, j, o) => {
    const a = u * TAU, rr = (top ? v : 1 - v), low = tilt ? 1 - 0.3 * sstep(0.3, 1, -Math.cos(a)) : 1; // tilted: the low side half drawn in
    const r = rr * (cr + 0.05 * Math.sin(a * 3 + seed)) * low;
    const fold = fa * Math.sin(a * fq + seed) * r * r * 4 + up * rr * rr;
    let x = Math.cos(a) * r, y = 0.06 * r + fold + (top ? 0.035 * (1 - r) : -0.01), z = Math.sin(a) * r * el;
    if (tilt) { const x2 = x * tc - y * ts; y = x * ts + y * tc; x = x2; }
    o[0] = x; o[1] = sh + y; o[2] = z;
    const c = top ? 0.95 + 0.15 * (1 - r) : 0.45; o[3] = o[4] = o[5] = c; o[6] = 0.03 * r; o[7] = top ? 2 : 0;
  }, { wrapU: true, flip: true });
  cap(true); cap(false);
  const t = b.build(); t.form = f;
  return t;
}

// Drop the triangles from index i0 on whose corners `cut` (one flag per vertex from v0) marks: torn tissue,
// broken-off parts. The vertices stay (unreferenced); only triangles go, so the count can only fall.
function cutTris(b, i0, v0, cut) {
  const I = b.I, keep = I.slice(0, i0);
  for (let k = i0; k < I.length; k += 3) {
    const a = I[k] - v0, c = I[k + 1] - v0, d = I[k + 2] - v0;
    if (cut[a] || cut[c] || cut[d]) continue;
    keep.push(I[k], I[k + 1], I[k + 2]);
  }
  b.I = keep;
}

// Gorgonian sea fan: a planar branching skeleton under a netted sheet (style 4, netted by the shader). Growth forms
// (by seed): 'broad' (the classic wide fan), 'tall' (a narrow upright paddle on a longer stalk), 'twin' (the stalk forks
// low into two smaller fans set at an angle, as old colonies do) and 'young' (a small, open recruit with few branches
// and a sparse net). Some colonies are damaged: a torn sector of the net leaves the bare branches showing, or the lower
// part has died back to a dark, turfed skeleton. About the old triangle count (twin: two 8 x 7 nets for one 12 x 8).
const FAN_FORMS = ['broad', 'tall', 'broad', 'twin', 'young', 'broad', 'tall', 'twin'];
function fanUnit(b, rng, seed, h, W, o) {
  const dead = o.dead || 0, dk = (y) => (y < dead ? 0.42 : 1);
  branchesInto(b, rng, {
    depth: o.depth, len: h * o.len, rad: h * 0.026 * (o.radK || 1), radial: 3, segs: 2, kids: o.kids, spread: o.spread, up: o.up, wiggle: 0.3 + rng() * 0.3,
    lenK: 0.78, radK: 0.72, tipK: 0.5, childAt: [0.55, 1], plane: true, curve: 0.08, childRad: 0.9,
    paint(level, v, x, y, z, q) { const t = sat(y / h); q[3] = q[4] = q[5] = (0.55 + 0.45 * t) * dk(y); q[6] = 0.1 * h * Math.pow(t, 1.5); q[7] = 0; },
  });
  // lattice sheet, fan outline with an irregular rim
  const v0 = b.vc, i0 = b.I.length, cut = [], span = o.span, tear = o.tear;
  b.grid(o.nu, o.nv, (u, v, i, j, q) => {
    const rk = o.rimK ?? 1, a = (u - 0.5) * span, rim = 1 + rk * (0.07 * Math.sin(u * (11 + seed % 9) + seed) + 0.14 * Math.sin(u * 5 + seed * 3) + 0.07 * Math.sin(u * 2.3 + seed * 5));
    const r = h * 0.12 + v * (h * 0.95 - h * 0.12) * rim;
    const x = Math.sin(a) * r * (W / h) * 1.15, y = Math.cos(a) * r * 0.95 + h * 0.05;
    q[0] = x; q[1] = y; q[2] = 0.08 * x * x + 0.01 * Math.sin(x * 9 + y * 7);
    const t = sat(y / h); q[3] = q[4] = q[5] = (0.6 + 0.45 * t) * dk(y) * (o.thin ? 0.85 : 1); q[6] = 0.1 * h * Math.pow(t, 1.5); q[7] = 4;
    cut.push(tear ? Math.abs(u - tear[0]) < tear[1] * (0.6 + 0.4 * v) && v > tear[2] : false);
  });
  if (tear) cutTris(b, i0, v0, cut);
}
export function seaFan(seed, { h = 1.2, form = null } = {}) {
  const b = new Builder(), rng = mulberry32(seed), f = form || FAN_FORMS[(seed * 7 + 3) % FAN_FORMS.length];
  const dmg = rng(), sp0 = 1.6 + (seed % 5) * 0.25;
  // damage: a torn sector (u centre, half width, from v) or a dead lower part (height fraction)
  const tear = dmg < 0.2 ? [0.2 + rng() * 0.6, 0.1 + rng() * 0.12, 0.25 + rng() * 0.35] : null, dead = dmg > 0.8 ? (0.2 + rng() * 0.25) : 0;
  const base = { depth: 2 + Math.floor(rng() * 2), len: 0.26 + rng() * 0.16, kids: [1, 3], spread: 0.4 + rng() * 0.45, up: 0.1 + rng() * 0.2, nu: 12, nv: 8, span: sp0, tear, dead: dead * h };
  if (f === 'tall') { // a narrow upright paddle: a longer, straighter stalk and a slim net
    fanUnit(b, rng, seed, h * 1.15, h * (0.45 + 0.1 * rng()), { ...base, kids: [1, 2], len: base.len * 1.25, spread: base.spread * 0.6, up: base.up + 0.1, span: 1.3 + 0.25 * rng(), rimK: 0.5, nu: 10, nv: 9, dead: dead * h * 1.15 });
  } else if (f === 'young') { // a recruit: a few open branches, a sparse little net
    const hy = h * (0.45 + 0.15 * rng());
    fanUnit(b, rng, seed, hy, hy * (0.6 + 0.2 * rng()), { ...base, depth: 1 + Math.floor(rng() * 2), kids: [1, 2], nu: 8, nv: 5, span: sp0 * 0.9, thin: true, tear: null, dead: 0 });
  } else if (f === 'twin') { // the stalk forks low: two smaller fans side by side at an angle
    const stalk = h * (0.08 + 0.06 * rng());
    b.tube([[0, 0, 0], [0, stalk, 0]], [h * 0.03, h * 0.026], 3, (v, a, x, y, z, q) => { q[3] = q[4] = q[5] = 0.55 * (dead ? 0.42 : 1); q[6] = 0; q[7] = 0; });
    for (let k = 0; k < 2; k++) {
      const v0 = b.vc, hk = h * (k ? 0.62 + 0.15 * rng() : 0.78 + 0.12 * rng()), ang = (k ? -1 : 1) * (0.28 + 0.2 * rng()), yaw = (k ? 1 : -1) * (0.25 + 0.35 * rng());
      fanUnit(b, rng, seed + k * 31, hk, hk * (0.5 + 0.15 * rng()), { ...base, depth: 2, kids: k ? [1, 2] : [1, 3], nu: 8, nv: 7, span: sp0 * 0.85, tear: k ? null : tear, dead: dead * hk });
      // lean the fan out from the fork (about z, in its own plane) and turn it a little out of the other's plane
      const ca = Math.cos(ang), sa = Math.sin(ang), cy = Math.cos(yaw), sy = Math.sin(yaw);
      b.xform(v0, [cy * ca, -cy * sa, sy, sa, ca, 0, -sy * ca, sy * sa, cy], 0, stalk, 0);
    }
  } else {
    fanUnit(b, rng, seed, h, h * (0.55 + 0.15 * rng()), base);
  }
  const t = b.build();
  t.form = f;
  return t;
}

// Whip corals. Growth forms (by seed): 'whips' (a tuft of straight and leaning whips of mixed length), 'spiral' (wire
// coral: one or two long whips coiling into a loose corkscrew in their upper part), 'forked' (a candelabra: whips
// branching off a few short common stems) and 'stiff' (fewer, thicker, nearly upright rods). Any whip may be broken
// off short (a blunt, darker stub) and a tuft carries young whips among the long ones. Same 8-point, 4-sided
// tubes as before (the spiral's coil spends the points of the whips it replaces).
const WHIP_FORMS = ['whips', 'spiral', 'forked', 'whips', 'stiff', 'forked', 'whips', 'spiral'];
export function seaWhips(seed, { n = 5, h = 1.4, form = null } = {}) {
  const b = new Builder(), rng = mulberry32(seed), f = form || WHIP_FORMS[(seed * 5 + 1) % WHIP_FORMS.length];
  const whip = (p0, d0, L, r0, a, bend, broken, coil) => {
    const segs = coil ? 13 : 7, pts = [p0], radii = [r0], len = broken ? L * (0.25 + 0.3 * rng()) : L;
    let d = d0, p = p0;
    for (let i = 1; i <= segs; i++) {
      if (coil && i > segs * 0.35) { // helix about the whip's own axis
        const ph = coil[0] + (i - segs * 0.35) * coil[1];
        d = norm([Math.cos(ph) * coil[2] + d0[0] * 0.4, 0.75, Math.sin(ph) * coil[2] + d0[2] * 0.4]);
      } else d = norm([d[0] + Math.cos(a) * bend, d[1], d[2] + Math.sin(a) * bend]);
      p = [p[0] + d[0] * len / segs, p[1] + d[1] * len / segs, p[2] + d[2] * len / segs];
      pts.push(p); radii.push(r0 * (1 - (broken ? 0.4 : 1) * i / (segs + 1.5)));
    }
    const dk = broken ? 0.55 : 1;
    b.tube(pts, radii, 4, (v, ang, x, y, z, o) => { o[3] = o[4] = o[5] = (0.7 + 0.4 * v) * dk; o[6] = 0.22 * len * v * v; o[7] = 0; }, { tip: !broken, cap: broken });
    return pts;
  };
  const brk = () => rng() < 0.12;
  if (f === 'spiral') {
    const m = 1 + (rng() < 0.4 ? 1 : 0);
    for (let k = 0; k < m; k++) {
      const a = rng() * TAU, lean = 0.05 + rng() * 0.15, L = h * (1.0 + 0.4 * rng());
      whip([(rng() - 0.5) * 0.05, 0, (rng() - 0.5) * 0.05], norm([Math.cos(a) * lean, 1, Math.sin(a) * lean]), L, 0.013, a, 0.03, false, [rng() * TAU, 0.9 + rng() * 0.5, 0.45 + rng() * 0.25]);
    }
    for (let k = m * 2; k < n; k++) { // young whips at the foot
      const a = rng() * TAU, lean = 0.1 + rng() * 0.4;
      whip([(rng() - 0.5) * 0.08, 0, (rng() - 0.5) * 0.08], norm([Math.cos(a) * lean, 1, Math.sin(a) * lean]), h * (0.15 + 0.25 * rng()), 0.01, a, 0.05, false, null);
    }
  } else if (f === 'forked') {
    const stems = Math.max(1, Math.round(n / 3));
    let left = n;
    for (let s = 0; s < stems && left > 0; s++) {
      const a = rng() * TAU, lean = 0.05 + rng() * 0.3, sh = h * (0.12 + 0.12 * rng());
      const st = whip([(rng() - 0.5) * 0.06, 0, (rng() - 0.5) * 0.06], norm([Math.cos(a) * lean, 1, Math.sin(a) * lean]), sh, 0.02, a, 0.02, false, null);
      const top = st[st.length - 1];
      for (let k = 0, m = Math.min(left, 2 + (rng() < 0.5 ? 1 : 0)); k < m; k++, left--) { // the branches turn up from the fork
        const a2 = a + (k - (m - 1) / 2) * (0.9 + 0.5 * rng()), sp = 0.35 + rng() * 0.35;
        whip(top, norm([Math.cos(a2) * sp, 1, Math.sin(a2) * sp]), h * (0.45 + 0.6 * rng()), 0.014, a2, 0.03, brk(), null);
      }
    }
  } else {
    const stiff = f === 'stiff', m = stiff ? Math.max(1, Math.ceil(n * 0.6)) : n;
    for (let k = 0; k < m; k++) {
      const young = !stiff && k > 0 && rng() < 0.3;
      const L = h * (young ? 0.15 + 0.25 * rng() : stiff ? 0.6 + 0.6 * rng() : 0.3 + 0.9 * rng()), a = rng() * TAU, lean = stiff ? 0.02 + rng() * 0.12 : 0.05 + rng() * 0.5;
      whip([(rng() - 0.5) * 0.06, 0, (rng() - 0.5) * 0.06], norm([Math.cos(a) * lean, 1, Math.sin(a) * lean]), L, stiff ? 0.022 : young ? 0.011 : 0.016, a, stiff ? 0.015 : 0.05, !young && brk(), null);
    }
  }
  const t = b.build();
  t.form = f;
  return t;
}

export function musselBed(seed, { n = 55, r = 0.6, col = [0.08, 0.085, 0.12], edge = [0.35, 0.28, 0.15], len = 0.07 } = {}) {
  const b = new Builder(), rng = mulberry32(seed);
  for (let k = 0; k < n; k++) {
    const rr = r * Math.sqrt(rng()), a = rng() * TAU, cx = Math.cos(a) * rr, cz = Math.sin(a) * rr;
    const yaw = rng() * TAU, up = 0.3 + rng() * 0.9, s = len * (0.6 + 0.6 * rng());
    const dir = norm([Math.cos(yaw), up, Math.sin(yaw)]), side = norm(cross(dir, [0, 1, 0]));
    const nrm = cross(side, dir);
    const hgt = (1 - rr / r) * 0.04;
    b.blob(1, (x, y, z, o) => {
      const t = x; // along length
      const w = 0.42 * (1 - 0.35 * t) * Math.sqrt(Math.max(0, 1 - t * t * 0.2));
      const lx = t * 0.5 * s, ly = y * w * 0.5 * s * 0.8, lz = z * w * 0.5 * s;
      o[0] = cx + dir[0] * lx + nrm[0] * ly + side[0] * lz;
      o[1] = hgt + 0.012 + dir[1] * lx + nrm[1] * ly + side[1] * lz;
      o[2] = cz + dir[2] * lx + nrm[2] * ly + side[2] * lz;
      const e = sstep(0.6, 1, Math.abs(z)) * 0.6;
      o[3] = lerp(col[0], edge[0], e); o[4] = lerp(col[1], edge[1], e); o[5] = lerp(col[2], edge[2], e); o[7] = 0;
    });
  }
  return b.build();
}

export function barnacles(seed, { n = 36, r = 0.35 } = {}) {
  const b = new Builder(), rng = mulberry32(seed);
  for (let k = 0; k < n; k++) {
    const rr = r * Math.sqrt(rng()), a = rng() * TAU, cx = Math.cos(a) * rr, cz = Math.sin(a) * rr, s = 0.6 + 0.8 * rng();
    const v0 = b.vc;
    b.lathe(7, 2, (v) => [lerp(0.024, 0.011, v), 0.02 * Math.sqrt(v)], (ang) => 1 + 0.12 * Math.sin(ang * 6),
      (v, ang, x, y, z, o) => { o[3] = 0.82 - 0.2 * v; o[4] = 0.8 - 0.2 * v; o[5] = 0.74 - 0.2 * v; });
    const c = b.v(0, 0.012, 0, 0, 1, 0, 0.12, 0.1, 0.1);
    const top = v0 + 7 * 2;
    for (let i = 0; i < 7; i++) b.t(top + ((i + 1) % 7), top + i, c);
    b.xform(v0, [1, 0, 0, 0, 1, 0, 0, 0, 1], cx, 0, cz, s, s, s);
  }
  return b.build();
}

export function snail(seed, { col = [0.35, 0.26, 0.18] } = {}) {
  const b = new Builder();
  b.lathe(9, 6, (v) => [0.5 * Math.pow(1 - v, 0.8) + 0.02, v * 0.9], (a, v) => 1 + 0.12 * Math.sin(a + v * 22), (v, a, x, y, z, o) => {
    const band = 0.75 + 0.35 * Math.sin(a + v * 22 + 1);
    o[3] = col[0] * band; o[4] = col[1] * band; o[5] = col[2] * band; o[7] = 2;
  });
  return b.build();
}

// seagrass / surfgrass patch: n ribbon blades in a disc of radius r. sway style 2.
export function grassPatch(seed, { n = 16, r = 0.6, h = 0.55, w = 0.022, segs = 3, base = [0.06, 0.12, 0.04], mid = [0.2, 0.42, 0.1], tipc = [0.42, 0.42, 0.16], sway = 0.18 } = {}) {
  const b = new Builder(), rng = mulberry32(seed);
  for (let k = 0; k < n; k++) {
    const rr = r * Math.sqrt(rng()), a = rng() * TAU, cx = Math.cos(a) * rr, cz = Math.sin(a) * rr;
    const L = h * (0.3 + 1.2 * Math.pow(rng(), 0.8)), lean = rng() * TAU, la = 0.05 + rng() * 0.5, face = rng() * TAU;
    const lx = Math.cos(lean), lz = Math.sin(lean);
    const fx = Math.cos(face), fz = Math.sin(face); // ribbon width direction
    const ww = w * (0.5 + 1.1 * rng()), ck = 0.75 + 0.5 * rng(), cy = rng() * 0.25;
    let px = cx, py = 0, pz = cz, ang = la;
    const rows = [];
    for (let i = 0; i <= segs; i++) {
      rows.push([px, py, pz, i / segs]);
      ang += 0.1 + 0.4 * rng();
      const st = L / segs;
      px += Math.sin(ang) * lx * st; pz += Math.sin(ang) * lz * st; py += Math.cos(ang) * st;
    }
    for (let i = 0; i <= segs; i++) {
      const [x, y, z, t] = rows[i], wt = ww * (i === segs ? 0.25 : 1 - 0.3 * t);
      const c0 = t < 0.5 ? [lerp(base[0], mid[0], t * 2), lerp(base[1], mid[1], t * 2), lerp(base[2], mid[2], t * 2)]
        : [lerp(mid[0], tipc[0], (t - 0.5) * 2), lerp(mid[1], tipc[1], (t - 0.5) * 2), lerp(mid[2], tipc[2], (t - 0.5) * 2)];
      const c = [c0[0] * ck * (1 + cy), c0[1] * ck, c0[2] * ck * (1 - cy)];
      const sw = sway * L * Math.pow(t, 1.5);
      const nx = -fz * 0.45, nz = fx * 0.45; // normals biased upward for soft lighting
      b.v(x - fx * wt, y, z - fz * wt, nx, 0.9, nz, c[0], c[1], c[2], sw, 2);
      b.v(x + fx * wt, y, z + fz * wt, nx, 0.9, nz, c[0], c[1], c[2], sw, 2);
    }
    const v0 = b.vc - (segs + 1) * 2;
    for (let i = 0; i < segs; i++) { const a0 = v0 + i * 2; b.t(a0, a0 + 1, a0 + 2); b.t(a0 + 1, a0 + 3, a0 + 2); }
  }
  // normalise normals
  for (let i = 0; i < b.N.length; i += 3) { const l = Math.hypot(b.N[i], b.N[i + 1], b.N[i + 2]); b.N[i] /= l; b.N[i + 1] /= l; b.N[i + 2] /= l; }
  return b.build();
}

// small branching tuft (coralline algae, bryozoans), pink by tint
export function tuft(seed, { h = 0.12, depth = 3 } = {}) {
  const b = new Builder(), rng = mulberry32(seed);
  for (let k = 0; k < 3; k++) {
    branchesInto(b, rng, {
      depth, len: h * 0.4, rad: h * 0.05, radial: 3, segs: 1, kids: [2, 2], spread: 0.5, up: 0.2, wiggle: 0.3,
      lenK: 0.75, radK: 0.8, tipK: 0.7, childAt: [1, 1],
      paint(level, v, x, y, z, o) { o[3] = o[4] = o[5] = 0.7 + 0.5 * sat(y / h); },
    }, [(rng() - 0.5) * h * 0.6, 0, (rng() - 0.5) * h * 0.6], [(rng() - 0.5) * 0.6, 1, (rng() - 0.5) * 0.6]);
  }
  return b.build();
}

// wavy translucent sheets (sea lettuce, Ulva). sway style 0.
export function seaLettuce(seed, { n = 4, s = 0.25 } = {}) {
  const b = new Builder(), rng = mulberry32(seed);
  for (let k = 0; k < n; k++) {
    const yaw = rng() * TAU, up = 0.5 + rng() * 0.6, L = s * (0.6 + 0.7 * rng());
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    b.grid(5, 4, (u, v, i, j, o) => {
      const wdt = L * 0.55 * Math.sin(Math.min(1, v * 1.3 + 0.15) * Math.PI) * (u - 0.5) * 2;
      const ruffle = 0.04 * L * Math.sin(u * 13 + v * 7 + k) * v;
      const along = v * L, lift = along * up;
      const lx = along * Math.sqrt(Math.max(0, 1 - up * up * 0.5));
      const x = cy * lx - sy * wdt, z = sy * lx + cy * wdt;
      o[0] = x + ruffle * sy; o[1] = lift * 0.7 + ruffle + 0.01; o[2] = z - ruffle * cy;
      o[3] = 0.25 + 0.15 * v; o[4] = 0.62 + 0.25 * v; o[5] = 0.12 + 0.05 * v; o[6] = 0.05 * v; o[7] = 0;
    });
  }
  return b.build();
}

// ---------- floor micro detail ----------
// patch of pebbles / rubble / shell grit: n small flattened lumps in a disc of radius r
export function pebblePatch(seed, { n = 16, r = 0.5, size = 0.05, flat = 0.5, col = [0.8, 0.78, 0.72], growth = 0.3, mode = 0, elong = 1 } = {}) {
  const b = new Builder(), rng = mulberry32(seed);
  for (let k = 0; k < n; k++) {
    const rr = r * Math.sqrt(rng()), a = rng() * TAU, cx = Math.cos(a) * rr, cz = Math.sin(a) * rr;
    const sz = size * (0.4 + rng() * 1.2), yaw = rng() * TAU, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const el = 1 + (elong - 1) * rng(), k2 = 0.75 + 0.5 * rng(), seedK = (rng() * 100) | 0;
    b.blob(0, (x, y, z, o) => {
      const d = 1 + 0.3 * vn3(x * 2 + seedK, y * 2, z * 2, seed);
      const lx = x * sz * el * d, lz = z * sz * d, ly = Math.max(-0.3, y) * sz * flat * d, b0 = 0.21 * sz * flat;
      // every pebble's underside is flush with y = 0 (partly buried), so a draped patch has no hovering stones
      o[0] = cx + cy * lx - sy * lz; o[1] = Math.max(ly, -b0) + b0; o[2] = cz + sy * lx + cy * lz;
      const ao = y < 0 ? 0.55 : 1;
      o[3] = col[0] * k2 * ao; o[4] = col[1] * k2 * ao; o[5] = col[2] * k2 * ao; o[6] = growth; o[7] = mode;
    });
  }
  return b.build();
}

// low irregular algae / turf / microbial film patch hugging the floor (slightly domed)
export function algaePatch(seed, { r = 0.8, col = [0.3, 0.38, 0.12] } = {}) {
  const b = new Builder();
  b.grid(16, 3, (u, v, i, j, o) => {
    const a = u * TAU, R = r * (1 + 0.35 * vn3(Math.cos(a) * 1.3, Math.sin(a) * 1.3, seed, seed) + 0.15 * Math.sin(a * 5 + seed));
    const rr = v * R;
    o[0] = Math.cos(a) * rr; o[2] = Math.sin(a) * rr;
    o[1] = 0.025 * (1 - v * v) + 0.012 * vn3(o[0] * 6, 0, o[2] * 6, seed + 1) + 0.01;
    const c = 0.75 + 0.35 * vn3(o[0] * 4, 1, o[2] * 4, seed + 2);
    o[3] = col[0] * c; o[4] = col[1] * c; o[5] = col[2] * c; o[6] = 0; o[7] = 2;
  }, { wrapU: true, flip: true });
  return b.build();
}

// ---------- rock library: many distinct shapes + per-rock texture key (static mode 6.x) ----------
const ROCK_TYPES = {
  boulder: { col: [1.0, 0.97, 0.92], name: 'Granite boulder' },
  angular: { col: [1.02, 1.0, 0.97], name: 'Fractured granite' },
  slab: { col: [1.15, 0.95, 0.72], name: 'Sandstone slab' },
  pinnacle: { col: [0.92, 0.9, 0.86], name: 'Rock pinnacle' },
  sediment: { col: [1.12, 0.9, 0.62], name: 'Sedimentary ledge' },
  volcanic: { col: [0.46, 0.45, 0.47], name: 'Basalt outcrop' },
  undercut: { col: [1.2, 1.14, 1.0], name: 'Undercut limestone' },
};
export const ROCK_TYPE_KEYS = Object.keys(ROCK_TYPES);
// Newer generated recipes (rock_recipes.js), also reachable through rockLib / rockSet by these type names;
// extra options pass through (litho: 'granite' | 'basalt' | 'sandstone' | ..., kind, big, vent).
const RECIPE_TYPES = { boulder2: 'boulder', cracked: 'cracked', columnar: 'columnar', eroded: 'eroded', pillow: 'pillow', conglomerate: 'conglomerate', pile: 'pile' };
export const ROCK_RECIPE_KEYS = Object.keys(RECIPE_TYPES);
export function rockLib(seed, type, opts = {}) {
  if (!ROCK_TYPES[type] && RECIPE_TYPES[type]) return drain(rockJob({ ...opts, r: RECIPE_TYPES[type] }, (seed * 7919 + type.length) >>> 0));
  const { detail = 3, growth = 0.7 } = opts;
  const b = new Builder(), rng = mulberry32(seed * 7919 + type.length);
  const T0 = ROCK_TYPES[type], ox = rng() * 20;
  const sx = 0.8 + rng() * 0.5, sz = 0.7 + rng() * 0.5;
  let sy = { boulder: 0.55 + rng() * 0.35, angular: 0.5 + rng() * 0.5, slab: 0.22 + rng() * 0.15, pinnacle: 1.8 + rng() * 1.4, sediment: 0.6 + rng() * 0.5, volcanic: 0.5 + rng() * 0.4, undercut: 0.7 + rng() * 0.4 }[type];
  const planes = [];
  const np = type === 'angular' ? 6 + Math.floor(rng() * 4) : type === 'slab' ? 4 : type === 'pinnacle' ? 3 : 0;
  for (let k = 0; k < np; k++) {
    const a = rng() * TAU, e = (rng() - 0.5) * (type === 'slab' ? 0.5 : 1.4);
    const n = norm([Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]);
    planes.push([n, 0.5 + rng() * 0.35]);
  }
  const bandF = 4 + rng() * 5, pitT = 0.35 + rng() * 0.2;
  b.blob(detail, (x, y, z, o) => {
    const amp = type === 'boulder' ? 0.32 : type === 'volcanic' ? 0.28 : 0.18;
    let d = 1 + amp * fbm3(x * 1.1 + ox, y * 1.1, z * 1.1, 3, seed) + 0.07 * vn3(x * 4.5 + ox, y * 4.5, z * 4.5, seed + 3);
    if (type === 'volcanic') d -= 0.12 * sstep(pitT, pitT + 0.1, vn3(x * 7 + ox, y * 7, z * 7, seed + 5));
    let p = [x * d, y * d, z * d];
    for (const [n, c] of planes) { const q = p[0] * n[0] + p[1] * n[1] + p[2] * n[2]; if (q > c) { p = [p[0] - (q - c) * n[0], p[1] - (q - c) * n[1], p[2] - (q - c) * n[2]]; } }
    if (type === 'sediment') { const band = (p[1] * bandF + 0.4 * vn3(x * 2, y * 2, z * 2, seed)) % 1; const k = 0.9 + 0.1 * sstep(0, 0.2, band < 0 ? band + 1 : band); p[0] *= k; p[2] *= k; }
    if (type === 'undercut') { const k = 0.55 + 0.45 * sstep(-0.7, 0.25, y); p[0] *= k; p[2] *= k; }
    if (type === 'pinnacle') { const t = sat((y + 1) / 2); p[0] *= 1 - 0.55 * t; p[2] *= 1 - 0.55 * t; }
    let px = p[0] * sx, py = p[1] * sy, pz = p[2] * sz;
    const fl = -0.3 * sy;
    if (py < fl) py = fl + (py - fl) * 0.12;
    o[0] = px; o[1] = py - fl; o[2] = pz;
  });
  let top = 0;
  for (let i = 0; i < b.vc; i++) top = Math.max(top, b.P[i * 3 + 1]);
  const key = 6 + 0.05 + rng() * 0.9;
  b.paint(0, (i, x, y, z, nx, ny, nz, o) => {
    const h = sat(y / (top * 0.6 + 1e-3));
    const ao = (0.4 + 0.6 * sstep(0, 1, h)) * (0.75 + 0.25 * Math.max(0, ny));
    let c = T0.col;
    if (type === 'sediment') { const bnd = 0.85 + 0.25 * Math.sin(y * bandF * 6.28 / Math.max(sy, 0.3) + seed); c = [c[0] * bnd, c[1] * (0.95 + 0.1 * bnd), c[2]]; }
    const v = 0.85 + 0.3 * vn3(x * 2.5, y * 2.5, z * 2.5, seed + 21);
    o[0] = c[0] * ao * v; o[1] = c[1] * ao * v; o[2] = c[2] * ao * v;
    o[3] = growth * sstep(0.1, 0.7, ny); o[4] = key;
  });
  const t = b.build();
  t.label = T0.name;
  return t;
}
export function rockSet(types, n, opts) {
  const out = [];
  types.forEach((ty, i) => { for (let k = 0; k < n; k++) out.push(rockLib(101 + i * 37 + k * 11, ty, opts)); });
  return out;
}
