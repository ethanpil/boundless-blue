// Procedural creature geometry. All bodies are built at UNIT length along local z
// (nose/front at z = +0.5, tail tip near z = -0.5, dorsal +y, lateral x) and scaled per
// instance. Upright plans (jellies, octopus, seahorse) use local +y as their axis.
// Vertex attribute aG = (part, v, u|lateral|rootX|index, w|flex|distance) — see shader.js.
import { packHinge } from './hinge.js';
import { modelGeo } from './models.js';
import { mulberry32 } from '../noise.js';

export const PART = { BODY: 0, MEDIAN: 1, PAIRED: 2, CAUDAL: 3, EYE: 4, GLOW: 5, ARM: 6, FLIPPER: 7, TOOTH: 8, BEAK: 9, SHELL: 10 };
const PI = Math.PI;

export class GB {
  constructor() { this.P = []; this.G = []; this.I = []; this.D = null; } // (D: vertex pairs at one place that share a normal)
  get count() { return this.P.length / 3; }
  v(x, y, z, a, b, c, d) { this.P.push(x, y, z); this.G.push(a, b, c, d); return this.P.length / 3 - 1; }
  // Triangle; if an outward hint is given the winding is flipped to face it.
  tri(a, b, c, ox, oy, oz) {
    if (a === b || b === c || a === c) return;
    if (ox !== undefined) {
      const P = this.P;
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
      const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * ox + ny * oy + nz * oz < 0) { this.I.push(a, c, b); return; }
    }
    this.I.push(a, b, c);
  }
  finish() {
    const n = this.count, P = this.P, I = this.I;
    const nor = new Float32Array(n * 3);
    for (let k = 0; k < I.length; k += 3) {
      const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const o of [a, b, c]) { nor[o] += nx; nor[o + 1] += ny; nor[o + 2] += nz; }
    }
    if (this.D) for (const [i, j] of this.D) for (let k = 0; k < 3; k++) nor[i * 3 + k] = nor[j * 3 + k] = nor[i * 3 + k] + nor[j * 3 + k];
    for (let i = 0; i < n * 3; i += 3) {
      const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]);
      if (l > 1e-12) { nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; } else nor[i + 1] = 1;
    }
    return {
      pos: new Float32Array(P), nor, g: new Float32Array(this.G),
      idx: n > 65535 ? new Uint32Array(I) : new Uint16Array(I), tris: I.length / 3,
    };
  }
}

// ---------- curves ----------
export function ctrl(arr, u) { // uniform Catmull-Rom over control values, clamped >= 0
  const n = arr.length - 1, x = Math.min(Math.max(u, 0), 1) * n;
  const i = Math.min(Math.floor(x), n - 1), f = x - i;
  const p0 = arr[Math.max(i - 1, 0)], p1 = arr[i], p2 = arr[i + 1], p3 = arr[Math.min(i + 2, n)];
  return Math.max(0, 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f));
}
export function monoCurve(ts, vs) { // Fritsch-Carlson monotone cubic through stations
  const n = ts.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (t) => {
    if (t <= ts[0]) return vs[0];
    if (t >= ts[n - 1]) return vs[n - 1];
    let i = 0; while (t > ts[i + 1]) i++;
    const h = ts[i + 1] - ts[i], s = (t - ts[i]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * vs[i] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * vs[i + 1] + (s3 - s2) * h * m[i + 1];
  };
}

export const FIN_SHAPES = {
  round: [0.3, 0.8, 1, 1, 0.92, 0.7, 0.25],
  tri: [0.25, 0.85, 1, 0.75, 0.45, 0.2, 0.05],
  shark: [0.4, 0.95, 1, 0.55, 0.28, 0.12, 0.05],
  falcate: [0.45, 1, 0.62, 0.34, 0.2, 0.12, 0.08],
  long: [0.45, 0.9, 1, 1, 1, 0.95, 0.6],
  sail: [0.75, 1, 1, 0.97, 0.9, 0.75, 0.45],
  spiny: [0.6, 1, 0.95, 0.8, 0.7, 0.85, 0.5],
  pect: [0.55, 0.9, 1, 0.9, 0.7, 0.45, 0.2],
  paddle: [0.5, 0.85, 1, 1, 0.95, 0.7, 0.3],
  low: [0.2, 0.6, 0.8, 0.8, 0.75, 0.6, 0.2],
  rhomb: [0.1, 0.6, 1, 0.75, 0.45, 0.2, 0.05],
  idol: [1, 0.85, 0.5, 0.35, 0.3, 0.25, 0.15],
  wing: [0.3, 0.75, 1, 0.9, 0.6, 0.3, 0.08],
  flipper: [0.55, 0.9, 1, 0.95, 0.8, 0.55, 0.2],
  hump: [0.1, 0.5, 0.9, 1, 0.8, 0.4, 0.05],
};
const CAUDAL = {
  forked: { H: [1, 0.62, 0.42, 0.62, 1], a0: -0.62, a1: 0.62, root: 0.8 },
  lunate: { H: [1, 0.5, 0.3, 0.5, 1], a0: -0.98, a1: 0.98, root: 0.45 },
  truncate: { H: [1.04, 1, 1, 1, 1.04], a0: -0.42, a1: 0.42, root: 1 },
  rounded: { H: [0.62, 0.92, 1, 0.92, 0.62], a0: -0.62, a1: 0.62, root: 1 },
  emarginate: { H: [1, 0.86, 0.78, 0.86, 1], a0: -0.5, a1: 0.5, root: 0.9 },
  hetero: { H: [0.6, 0.48, 0.36, 0.72, 1.15], a0: -0.88, a1: 0.6, root: 0.8 },
  pointed: { H: [0.25, 0.7, 1, 0.7, 0.25], a0: -0.3, a1: 0.3, root: 1 },
  fluke: { H: [1, 0.58, 0.4, 0.58, 1], a0: -1.08, a1: 1.08, root: 0.55 },
  seal: { H: [0.8, 1, 0.45, 1, 0.8], a0: -0.55, a1: 0.55, root: 1 },
  lyre: { H: [1.3, 0.6, 0.4, 0.6, 1.3], a0: -0.55, a1: 0.55, root: 0.8 },
  paddle: { H: [0.7, 0.95, 1, 0.95, 0.7], a0: -0.9, a1: 0.9, root: 0.6 },
  thresher: { H: [0.15, 0.11, 0.1, 0.34, 1], a0: -0.95, a1: 0.3, root: 0.8 }, // (packs/events.js: a scythe as long as the body)
};

// ---------- body profile ----------
// Returns prof(t, o) filling o.top/bot/wid/yc/n/nb/thinB/thinW, plus prof.tEnd (end of loft).
export function bodyProfile(B) {
  let top, bot, wid, yc, tEnd, tLast;
  if (B.st) {
    const T = B.st.t;
    top = monoCurve(T, B.st.top); bot = monoCurve(T, B.st.bot); wid = monoCurve(T, B.st.wid);
    yc = B.st.yc ? monoCurve(T, B.st.yc) : () => 0;
    tLast = T[T.length - 1];
    tEnd = B.st.tEnd ?? tLast - 0.02; // caudal attaches just before the station end
  } else {
    const D = B.depth, W = B.width ?? 0.5;
    const tm = B.tm ?? 0.35, tmb = B.tmb ?? tm, tmw = B.tmw ?? tm * 0.85;
    const nose = B.nose ?? 0.65, noseB = B.noseB ?? nose, noseW = B.noseW ?? nose;
    const tail = B.tail ?? 1.5, ped = B.ped ?? 0.12, pedW = B.pedW ?? ped * 0.75;
    tEnd = B.tEnd ?? 0.8;
    const cap = Math.max(0.012, ped * D * 0.6);
    tLast = tEnd + cap;
    const f = (t, tmx, ns, pd) => {
      if (t <= tmx) return Math.pow(Math.sin((t / tmx) * PI / 2), ns);
      if (t <= tEnd) { const y = (t - tmx) / (tEnd - tmx); return pd + (1 - pd) * Math.pow(1 - Math.pow(y, 1.6), tail); }
      const y = (t - tEnd) / cap; return y >= 1 ? 0 : pd * Math.sqrt(1 - y * y);
    };
    const hump = B.hump ?? 0, belly = B.belly ?? 0, snout = B.snout ?? 0;
    top = (t) => 0.5 * D * (1 + hump) * f(t, tm, nose, ped);
    bot = (t) => 0.5 * D * (1 + belly) * f(t, tmb, noseB, ped);
    wid = (t) => 0.5 * D * W * f(t, tmw, noseW, pedW);
    yc = (t) => snout * 0.5 * D * (1 - Math.min(1, t / 0.22)) ** 2;
  }
  const bumps = B.bumps || [];
  const prof = (t, o) => {
    let a = Math.max(0, top(t)), b = Math.max(0, bot(t)), w = Math.max(0, wid(t));
    for (const [k, c, s, amt] of bumps) {
      const g = 1 + amt * Math.exp(-(((t - c) / s) ** 2));
      if (k === 't' || k === 'a') a *= g;
      if (k === 'b' || k === 'a') b *= g;
      if (k === 'w' || k === 'a') w *= g;
    }
    o.top = a; o.bot = b; o.wid = w; o.yc = yc(t);
    o.n = B.n ?? 2.2; o.nb = B.nb ?? o.n; o.thinB = B.thinB ?? 0; o.thinW = B.thinW ?? 0;
  };
  prof.tEnd = tEnd; prof.tLast = tLast;
  return prof;
}

// Point on a body cross-section at angle a (0 = +x lateral, PI/2 = dorsal). Returns [x, y, v].
function section(o, a, out) {
  const c = Math.cos(a), s = Math.sin(a);
  const e = 2 / (s >= 0 ? o.n : o.nb);
  const cx = Math.sign(c) * Math.pow(Math.abs(c), e);
  const sy = Math.sign(s) * Math.pow(Math.abs(s), e);
  const x = o.wid * cx;
  let y = sy >= 0 ? o.top * sy : o.bot * sy;
  if (o.thinW > 0) y *= o.thinB + (1 - o.thinB) * Math.exp(-(x * x) / (o.thinW * o.thinW));
  out[0] = x; out[1] = y + o.yc; out[2] = sy;
  return out;
}

export function loft(gb, prof, nL, nA, partFn) {
  const o = {}, sp = [0, 0, 0], rings = [];
  const t1 = prof.tLast;
  for (let i = 0; i <= nL; i++) {
    const u = i / nL;
    const t = t1 * (0.5 - 0.5 * Math.cos(PI * u));
    prof(t, o);
    const z = 0.5 - t, part = partFn ? partFn(t) : 0, gw = part === PART.BEAK ? 2 : 0; // (aG.w 2: takes the girth gene with the skin)
    if (i === 0 || i === nL || (o.wid < 1e-5 && o.top < 1e-5)) {
      const id = gb.v(0, o.yc, z, part, 0, 0, gw);
      rings.push(new Array(nA).fill(id));
      continue;
    }
    const ring = [];
    for (let j = 0; j < nA; j++) {
      section(o, (j / nA) * PI * 2, sp);
      ring.push(gb.v(sp[0], sp[1], z, part, sp[2], o.wid > 0 ? sp[0] / o.wid : 0, gw));
    }
    rings.push(ring);
  }
  const G = gb.G, P = gb.P;
  for (let i = 0; i < nL; i++) {
    const A = rings[i]; let B = rings[i + 1];
    // Where one part ends and the next begins (neck and shell, beak and head) the ring is doubled: a shared vertex would
    // blend the part number, and the pixels between "skin" and "shell" ran through every material in between.
    if (G[A[0] * 4] !== G[B[0] * 4] && i > 0 && i < nL - 1) {
      const pt = G[A[0] * 4];
      B = B.map((b) => { const d = gb.v(P[b * 3], P[b * 3 + 1], P[b * 3 + 2], pt, G[b * 4 + 1], G[b * 4 + 2], pt === PART.BEAK ? 2 : 0); (gb.D || (gb.D = [])).push([d, b]); return d; });
    }
    for (let j = 0; j < nA; j++) {
      const j1 = (j + 1) % nA;
      gb.tri(A[j], B[j], A[j1]);
      gb.tri(A[j1], B[j], B[j1]);
    }
  }
}

// --- gape --- A rorqual's lunge (sp.gape, the Sardine Run's Bryde's whale): the head is lofted split along the mouth
// line (section height GAPE_M on the lower flank) from the snout back to the jaw joint at GAPE_J, so the shader can drop
// the lower jaw about the joint (shader.js, VERT_MAIN: --- gape ---). Inside, a palate (PART.BEAK, the accent colour:
// baleen), the floor of the mouth (PART.TOOTH, pale) and the back of the mouth (PART.BEAK) close both halves; closed,
// they lie flat on each other inside the body. aG.w = 2.5 + F + (the joint's height) on the moving vertices: F 0 the
// lower jaw and the floor's edges (turn with the jaw), 1 the floor's centre line (turns, and sinks as the pouch fills),
// 2 the palate (still). Everything else keeps aG.w = 0 (fin vertices <= 1), so nothing else is touched.
export const GAPE_J = 0.2, GAPE_M = -0.3;
function loftGape(gb, prof, nL, nA, partFn) {
  const o = {}, sp = [0, 0, 0], rings = [], low = [], mouth = [];
  const t1 = prof.tLast, ts = [];
  for (let i = 0; i <= nL; i++) ts.push(t1 * (0.5 - 0.5 * Math.cos(PI * i / nL)));
  let iJ = ts.findIndex((t) => t >= GAPE_J); if (iJ < 2) iJ = 2;
  // mouth columns: the lower-flank angle where the section's height reaches GAPE_M (symmetric, nA even)
  prof(ts[iJ], o);
  const al = Math.asin(Math.pow(-GAPE_M, o.nb / 2)), d = Math.max(1, Math.round(al / (2 * PI) * nA));
  const jL = nA / 2 + d, jR = nA - d;
  section(o, (jR / nA) * PI * 2, sp);
  const yh = sp[1], W = (F) => 2.5 + F + yh;
  for (let i = 0; i <= nL; i++) {
    const t = ts[i];
    prof(t, o);
    const z = 0.5 - t, part = partFn ? partFn(t) : 0, split = i < iJ;
    if (i === 0 || i === nL || (o.wid < 1e-5 && o.top < 1e-5)) {
      const id = gb.v(0, o.yc, z, part, 0, 0, 0);
      rings.push(new Array(nA).fill(id));
      low.push(split ? new Array(nA).fill(gb.v(0, o.yc, z, part, -1, 0, W(0))) : null);
      if (i <= iJ) mouth[i] = [[0, o.yc, z], [0, o.yc, z]];
      continue;
    }
    const ring = [], lr = split ? new Array(nA) : null;
    for (let j = 0; j < nA; j++) {
      section(o, (j / nA) * PI * 2, sp);
      const lat = o.wid > 0 ? sp[0] / o.wid : 0;
      ring.push(gb.v(sp[0], sp[1], z, part, sp[2], lat, 0));
      if (split && j >= jL && j <= jR) lr[j] = gb.v(sp[0], sp[1], z, part, sp[2], lat, W(0));
      if (i <= iJ && (j === jR || j === jL)) (mouth[i] || (mouth[i] = [null, null]))[j === jR ? 0 : 1] = [sp[0], sp[1], z];
    }
    rings.push(ring); low.push(lr);
  }
  for (let i = 0; i < nL; i++) {
    const A = rings[i], B = rings[i + 1], AL = low[i], BL = low[i + 1];
    for (let j = 0; j < nA; j++) {
      const j1 = (j + 1) % nA, lo = AL && j >= jL && j < jR;
      const a0 = lo ? AL[j] : A[j], a1 = lo ? AL[j1] : A[j1], b0 = lo && BL ? BL[j] : B[j], b1 = lo && BL ? BL[j1] : B[j1];
      gb.tri(a0, b0, a1);
      gb.tri(a1, b0, b1);
    }
  }
  // inside the mouth: palate (facing down), floor (facing up, a centre line that sinks with the pouch), back wall
  const P = [], Fl = [];
  for (let i = 0; i <= iJ; i++) {
    const [r, l] = mouth[i], tip = r[0] === 0 && l[0] === 0;
    const pr = gb.v(r[0], r[1], r[2], PART.BEAK, 0, 1, W(2)), pl = tip ? pr : gb.v(l[0], l[1], l[2], PART.BEAK, 0, -1, W(2));
    const fr = gb.v(r[0], r[1], r[2], PART.TOOTH, 0, 1, W(0)), fl = tip ? fr : gb.v(l[0], l[1], l[2], PART.TOOTH, 0, -1, W(0));
    const fc = tip ? fr : gb.v(0, (r[1] + l[1]) * 0.5, r[2], PART.TOOTH, 0, 0, W(1));
    P.push([pr, pl]); Fl.push([fr, fc, fl]);
  }
  for (let i = 0; i < iJ; i++) {
    const [a, b] = P[i], [c, e] = P[i + 1];
    gb.tri(a, c, b, 0, -1, 0); gb.tri(b, c, e, 0, -1, 0);
    for (let k = 0; k < 2; k++) {
      const u0 = Fl[i][k], u1 = Fl[i][k + 1], v0 = Fl[i + 1][k], v1 = Fl[i + 1][k + 1];
      gb.tri(u0, v0, u1, 0, 1, 0); gb.tri(u1, v0, v1, 0, 1, 0);
    }
  }
  const [r, l] = mouth[iJ];
  const br = gb.v(r[0], r[1], r[2], PART.BEAK, 0, 1, W(2)), bl = gb.v(l[0], l[1], l[2], PART.BEAK, 0, -1, W(2)), bc = gb.v(0, r[1], r[2], PART.BEAK, 0, 0, W(1));
  gb.tri(br, bc, bl, 0, 0, 1);
}

// Fin plate with a little thickness. o.root(u)->[x,y,z], o.dir(u)->[dx,dy,dz] (unit), o.H(u)->length.
export function fin(gb, o) {
  const nU = o.nU, nW = o.nW, pn = o.pn, part = o.part ?? PART.MEDIAN, vN = o.vN ?? 0;
  for (const side of [1, -1]) {
    const base = gb.count;
    for (let i = 0; i <= nU; i++) {
      const u = i / nU, R = o.root(u), D = o.dir(u), h = o.H(u);
      const su = Math.sqrt(Math.max(0, Math.sin(PI * u)));
      for (let k = 0; k <= nW; k++) {
        const w = k / nW;
        const off = side * (o.thick ?? 0.03) * h * su * Math.pow(1 - w, 0.6) + (o.cup ?? 0) * h * w * w;
        const x = R[0] + D[0] * h * w + pn[0] * off;
        const y = R[1] + D[1] * h * w + pn[1] * off;
        const z = R[2] + D[2] * h * w + pn[2] * off;
        gb.v(x, y, z, part, vN, part === PART.FLIPPER ? R[0] : u, w);
      }
    }
    const ox = pn[0] * side, oy = pn[1] * side, oz = pn[2] * side;
    for (let i = 0; i < nU; i++) for (let k = 0; k < nW; k++) {
      const a = base + i * (nW + 1) + k, b = a + nW + 1;
      gb.tri(a, b, a + 1, ox, oy, oz);
      gb.tri(a + 1, b, b + 1, ox, oy, oz);
    }
  }
}

// Sphere with its pole along `axis` so the pupil (aG.y = cos to axis) is perfectly round.
export function sphere(gb, cx, cy, cz, r, nLat, nLon, part, axis, scale = [1, 1, 1], g2 = 0) {
  let [ax, ay, az] = axis; const al = Math.hypot(ax, ay, az); ax /= al; ay /= al; az /= al;
  let ux = -ay, uy = ax, uz = 0; if (Math.abs(az) > 0.9) { ux = 1; uy = 0; uz = 0; }
  // make u perpendicular
  let d = ux * ax + uy * ay + uz * az; ux -= d * ax; uy -= d * ay; uz -= d * az;
  const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
  const vx = ay * uz - az * uy, vy = az * ux - ax * uz, vz = ax * uy - ay * ux;
  const rings = [];
  for (let i = 0; i <= nLat; i++) {
    const th = (i / nLat) * PI, ct = Math.cos(th), st = Math.sin(th);
    if (i === 0 || i === nLat) {
      const id = gb.v(cx + ax * ct * r * scale[0], cy + ay * ct * r * scale[1], cz + az * ct * r * scale[2], part, ct, g2, 0);
      rings.push(new Array(nLon).fill(id)); continue;
    }
    const ring = [];
    for (let j = 0; j < nLon; j++) {
      const ph = (j / nLon) * PI * 2, cp = Math.cos(ph), sp = Math.sin(ph);
      const dx = ax * ct + (ux * cp + vx * sp) * st, dy = ay * ct + (uy * cp + vy * sp) * st, dz = az * ct + (uz * cp + vz * sp) * st;
      ring.push(gb.v(cx + dx * r * scale[0], cy + dy * r * scale[1], cz + dz * r * scale[2], part, ct, g2, 0));
    }
    rings.push(ring);
  }
  const P = gb.P;
  for (let i = 0; i < nLat; i++) for (let j = 0; j < nLon; j++) {
    const j1 = (j + 1) % nLon, A = rings[i], B = rings[i + 1];
    const o = A[j] * 3;
    const hx = P[o] - cx, hy = P[o + 1] - cy, hz = P[o + 2] - cz;
    const o2 = B[j] * 3;
    const kx = hx + P[o2] - cx, ky = hy + P[o2 + 1] - cy, kz = hz + P[o2 + 2] - cz;
    gb.tri(A[j], B[j], A[j1], kx, ky, kz);
    gb.tri(A[j1], B[j], B[j1], kx, ky, kz);
  }
}

// Tube along a polyline with parallel-transport frames. gfn(i) -> [part, v, z, w] per ring.
export function tube(gb, pts, radii, sides, gfn, squash = 1, twist = 0) {
  const n = pts.length, rings = [];
  let Nx = 0, Ny = 0, Nz = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    if (i === 0) { // initial normal: perpendicular to tangent, prefer horizontal
      Nx = -tz; Ny = 0; Nz = tx;
      if (Math.hypot(Nx, Nz) < 0.1) { Nx = 1; Ny = 0; Nz = 0; }
    }
    const d = Nx * tx + Ny * ty + Nz * tz; Nx -= d * tx; Ny -= d * ty; Nz -= d * tz;
    const nl = Math.hypot(Nx, Ny, Nz) || 1; Nx /= nl; Ny /= nl; Nz /= nl;
    const Bx = Ny * tz - Nz * ty, By = Nz * tx - Nx * tz, Bz = Nx * ty - Ny * tx; // B = N x T
    const g = gfn(i), r = radii[i];
    if (r < 1e-6) { const id = gb.v(p[0], p[1], p[2], g[0], g[1], g[2], g[3]); rings.push({ ids: new Array(sides).fill(id), c: p }); continue; }
    const ids = [];
    for (let j = 0; j < sides; j++) { // (twist: each ring turned a little further, a spiralled prism)
      const an = (j / sides) * PI * 2 + twist * i, c = Math.cos(an) * r * squash, s = Math.sin(an) * r;
      ids.push(gb.v(p[0] + Nx * c + Bx * s, p[1] + Ny * c + By * s, p[2] + Nz * c + Bz * s, g[0], g[1], g[2], g[3]));
    }
    rings.push({ ids, c: p });
  }
  const P = gb.P;
  for (let i = 0; i < n - 1; i++) {
    const A = rings[i].ids, B = rings[i + 1].ids;
    const c = rings[i].c, c2 = rings[i + 1].c;
    for (let j = 0; j < sides; j++) {
      const j1 = (j + 1) % sides;
      const ref = A[j] !== A[j1] ? A[j] : B[j];
      const cc = A[j] !== A[j1] ? c : c2;
      const ox = P[ref * 3] - cc[0], oy = P[ref * 3 + 1] - cc[1], oz = P[ref * 3 + 2] - cc[2];
      gb.tri(A[j], B[j], A[j1], ox, oy, oz);
      gb.tri(A[j1], B[j], B[j1], ox, oy, oz);
    }
  }
}

// Double-sided ribbon strip (for jelly tentacles / oral arms). Two crossed strips.
function ribbon(gb, pts, widths, g, twist = 0, frill = 0) {
  const n = pts.length;
  for (const rot of [0, PI / 2]) {
    const ids = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = rot + twist * i / (n - 1) * PI * 2;
      const w = widths[i] * (1 + frill * Math.sin(i * 2.7));
      const dx = Math.cos(a) * w, dz = Math.sin(a) * w;
      const gi = g(i);
      ids.push(gb.v(p[0] - dx, p[1], p[2] - dz, gi[0], gi[1], gi[2], gi[3]));
      ids.push(gb.v(p[0] + dx, p[1], p[2] + dz, gi[0], gi[1], gi[2], gi[3]));
    }
    for (let i = 0; i < n - 1; i++) {
      const a = ids[i * 2], b = ids[i * 2 + 1], c = ids[i * 2 + 2], d = ids[i * 2 + 3];
      gb.tri(a, c, b); gb.tri(b, c, d);
    }
  }
}

// ---------- detail ----------
// Levels: species det 0..2 map to levels 1..3; LOD -1 (beyond ~40 m) drops one level, LOD +1
// (close passes within a few metres) adds one: smooth silhouettes and round eyes up close.
const DET = [
  { nL: 10, nA: 6, fu: 2, fw: 1, cu: 3, eLat: 3, eLon: 5 },
  { nL: 14, nA: 8, fu: 3, fw: 1, cu: 4, eLat: 4, eLon: 6 },
  { nL: 22, nA: 12, fu: 5, fw: 2, cu: 6, eLat: 5, eLon: 8 },
  { nL: 34, nA: 18, fu: 8, fw: 3, cu: 10, eLat: 7, eLon: 12 },
  { nL: 46, nA: 26, fu: 10, fw: 3, cu: 12, eLat: 10, eLon: 18 },
];
// Speck (LOD -3, low / medium tiers, fish-like plans only): animals a few pixels long on screen. A coarse body,
// minimal fins and no eyes keep the silhouette and tail beat at a fraction of level 0's triangles.
const SPECK = { nL: 6, nA: 4, fu: 1, fw: 1, cu: 2, eLat: 2, eLon: 4, speck: true };
export const levelOf = (sp, lod = 0) => Math.max(0, Math.min(4, (sp.det ?? 1) + 1 + lod));
const detOf = (sp, lod = 0) => (lod <= -3 ? SPECK : DET[levelOf(sp, lod)]);

// ---------- fish-like plan (fish, sharks, eels, rays, cetaceans, seals, penguins, turtles) ----------
export function buildFish(sp, lod = 0) {
  const gb = new GB();
  const B = sp.body, det = detOf(sp, lod);
  const prof = bodyProfile(B);
  const parts = B.parts;
  const partFn = parts ? (t) => { for (const [a, b, p] of parts) if (t >= a && t <= b) return p; return 0; } : null;
  const nA = Math.round(det.nA * (B.segA ?? 1));
  if (sp.gape && !det.speck) loftGape(gb, prof, Math.round(det.nL * (B.segL ?? 1)), nA + (nA & 1), partFn); // --- gape ---
  else loft(gb, prof, Math.round(det.nL * (B.segL ?? 1)), nA, partFn);
  const o = {}, sp3 = [0, 0, 0];
  const F = sp.fins || {};
  const shapeOf = (s) => (Array.isArray(s) ? s : FIN_SHAPES[s || 'round']);
  // median fins
  for (const kind of ['dorsal', 'anal']) {
    for (const f of F[kind] || []) {
      const up = kind === 'dorsal' ? 1 : -1;
      const shp = shapeOf(f.shape);
      const nU = det.speck ? (f.t1 - f.t0 > 0.35 ? 3 : 2) : Math.max(det.fu, f.spikes ? Math.min(f.spikes * 2, 26) : 0, f.t1 - f.t0 > 0.35 ? det.fu * 2 : 0);
      const dl = Math.hypot(1, f.sweep ?? 0.4), g0 = gb.count;
      fin(gb, {
        nU, nW: det.fw, pn: [1, 0, 0], part: PART.MEDIAN, vN: up, thick: f.thick ?? 0.025,
        root: (u) => {
          const t = f.t0 + (f.t1 - f.t0) * u; prof(t, o);
          return [0, o.yc + up * (up > 0 ? o.top : o.bot) * 0.86, 0.5 - t];
        },
        dir: () => [0, up / dl, -(f.sweep ?? 0.4) / dl],
        H: (u) => {
          let h = f.h * ctrl(shp, u);
          if (f.spikes) h *= 0.55 + 0.45 * Math.pow(Math.abs(Math.cos(u * f.spikes * PI)), 0.5);
          return h;
        },
      });
      // a dorsal fin that folds into a groove along the back (billfish, packs/bluechase.js): aG.y = 1.5 + the height
      // of the fin's root at that station, which the shader's fold turns the fin about (crDeform; sweep 0.25 assumed)
      if (f.fold && up > 0) { const G = gb.G, P = gb.P, w1 = det.fw + 1; for (let v = g0; v < gb.count; v++) G[v * 4 + 1] = 1.5 + P[(v - ((v - g0) % w1)) * 3 + 1]; }
    }
  }
  // paired fins / flippers
  for (const kind of ['pect', 'pelv', 'flip', 'flip2', 'ceph']) {
    const f = F[kind]; if (!f || (det.speck && kind === 'pelv')) continue;
    const shp = shapeOf(f.shape || 'pect');
    for (const side of [1, -1]) {
      const dip = f.dip ?? 0.5, sw = f.sweep ?? 0.8, fwd = f.fwd ?? 0;
      let dx = side * Math.cos(dip), dy = -Math.sin(dip), dz = -sw + fwd;
      const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
      // plane normal = (root line) x (fin direction)
      const rootAt = (u) => { const t = f.t + (f.span ?? 0.05) * u; prof(t, o); section(o, f.a + (f.aSpan ?? 0) * u, sp3); return [side * sp3[0] * (f.inset ?? 0.9), sp3[1], 0.5 - t]; };
      const r0 = rootAt(0), r1 = rootAt(1);
      const rx = r1[0] - r0[0], ry = r1[1] - r0[1], rz = r1[2] - r0[2];
      let px = ry * dz - rz * dy, py = rz * dx - rx * dz, pz = rx * dy - ry * dx;
      const pl = Math.hypot(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl;
      const g0 = gb.count;
      fin(gb, {
        nU: f.spikes ? Math.min(f.spikes * 2, det.speck ? 8 : 24) : Math.max(det.speck ? 2 : 3, det.fu - 1), nW: det.fw + (f.thick > 0.08 && !det.speck ? 1 : 0), pn: [px, py, pz],
        part: f.part ?? (kind === 'flip' ? PART.FLIPPER : kind === 'ceph' ? PART.PAIRED : PART.PAIRED),
        vN: f.vN ?? -0.2, thick: f.thick ?? 0.03, cup: f.cup ?? 0,
        root: rootAt,
        dir: () => [dx, dy, dz],
        H: (u) => f.h * ctrl(shp, u) * (f.spikes ? 0.3 + 0.7 * Math.pow(Math.abs(Math.cos(u * f.spikes * PI)), 0.5) : 1), // (spikes: a row of legs)
      });
      // (a fin that strokes about its root, shader crStroke: aG.y = 10 + the root's place, hinge.js)
      if ((kind === 'pect' || kind === 'pelv') && !f.part && !f.spikes) { const x0 = 10 + packHinge((r0[0] + r1[0]) / 2, (r0[1] + r1[1]) / 2, kind === 'pelv'); for (let v = g0; v < gb.count; v++) gb.G[v * 4 + 1] = x0; }
    }
  }
  // caudal fin / flukes
  const C = F.caudal;
  if (C) {
    const sh = CAUDAL[C.shape] || CAUDAL.forked;
    const te = prof.tEnd - (C.inset ?? 0.012);
    prof(te, o);
    const z0 = 0.5 - te, horiz = C.shape === 'fluke' || C.horiz;
    const hp = (horiz ? o.wid : Math.max(o.top, o.bot)) * sh.root * (C.root ?? 1);
    const ycc = o.yc + (C.lift ?? 0);
    const tilt = C.tilt ?? 0;
    fin(gb, {
      nU: det.cu, nW: det.fw + 1, pn: horiz ? [0, 1, 0] : [1, 0, 0], part: PART.CAUDAL, vN: 0,
      thick: C.thick ?? (horiz ? 0.09 : 0.025),
      root: (u) => (horiz ? [(u - 0.5) * 2 * hp, ycc, z0] : [0, ycc + (u - 0.5) * 2 * hp, z0]),
      dir: (u) => {
        const a = sh.a0 + (sh.a1 - sh.a0) * u + tilt;
        return horiz ? [Math.sin(a), 0, -Math.cos(a)] : [0, Math.sin(a), -Math.cos(a)];
      },
      H: (u) => C.size * ctrl(sh.H, u),
    });
  }
  // eyes
  const E = sp.eye;
  if (E && !det.speck) {
    prof(E.t, o);
    const n = E.v >= 0 ? o.n : o.nb;
    const hy = E.v >= 0 ? o.top : o.bot;
    const y = o.yc + E.v * hy;
    let x = o.wid * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(E.v), n)), 1 / n);
    if (E.x !== undefined) x = E.x;
    x = Math.max(0.0005, x - E.r * (E.inset ?? ((sp.det ?? 1) > 1 ? 0.58 : 0.45))); // (big animals: set into the head)
    const ax = E.axis || [1, 0.12, 0.25];
    for (const side of [1, -1]) {
      sphere(gb, side * x, y, 0.5 - E.t, E.r, det.eLat, det.eLon, PART.EYE, [side * ax[0], ax[1], ax[2]]);
    }
  }
  extras(gb, sp, prof, det);
  return gb.finish();
}

// A face for the animals seen close (sp.face; the finest mesh only): mouth line, nose pad, nostrils, blowhole, whiskers and
// ear flaps, laid on the skin as thin tubes and pads. Black parts are PART.EYE with aG.y = 1 (the pupil's black) and aG.z > 0 (no gloss).
//   mouth: [t0, t1, v0, v1, curl]  one line each side from station t0 back to t1, at section height v0 -> v1 (curl: its end
//          turns up), or under: { t, back, a } a crescent under the snout (sharks); w: line half-width (body lengths)
//   nose: { t, v, r }  black pad on the tip; nostrils: [t, v, r]; blow: [t, r]; ear: { t, v, len }
//   whisk: { n, t, v, len }  each side; beak: { t, v, w, h, d }  a parrotfish's tooth plates
function face(gb, sp, prof, det, X) {
  const o = {}, s3 = [0, 0, 0], blk = () => [PART.EYE, 1, 1, 0]; // (aG.z = 1: matt)
  const at = (t, v, side) => { // the point of the skin at station t and section height v
    prof(t, o); const n = v >= 0 ? o.n : o.nb;
    section(o, Math.asin(Math.sign(v) * Math.pow(Math.min(1, Math.abs(v)), n / 2)), s3);
    return [side * s3[0], s3[1], 0.5 - t];
  };
  const dab = (x, y, z, r, a, b, ax, sc) => { const n0 = gb.count, G = gb.G; sphere(gb, x, y, z, r, a, b, PART.EYE, ax, sc, 0.6); for (let i = n0; i < gb.count; i++) G[i * 4 + 1] = 1; };
  const w = X.w ?? 0.0014, fine = Math.max(6, Math.round(det.nL / 4));
  for (const side of [1, -1]) {
    if (X.mouth) {
      const [t0, t1, v0, v1, curl = 0] = X.mouth, pts = [], rad = [];
      for (let i = 0; i <= fine; i++) { const f = i / fine; pts.push(at(t0 + (t1 - t0) * f, v0 + (v1 - v0) * f + curl * f * f * f, side)); rad.push(i === fine ? 0 : w * (1 - 0.35 * f)); }
      tube(gb, pts, rad, 3, blk);
    }
    if (X.nostrils) { const [t, v, r] = X.nostrils, p = at(t, v, side); dab(p[0], p[1], p[2], r, 3, 5, [side, 0.4, 0.4], [1, 0.7, 1.3]); }
    if (X.ear) {
      const p = at(X.ear.t, X.ear.v, side), L = X.ear.len;
      tube(gb, [[p[0] * 0.92, p[1], p[2]], [p[0] + side * L * 0.32, p[1] - L * 0.12, p[2] - L * 0.5], [p[0] + side * L * 0.3, p[1] - L * 0.4, p[2] - L]], [L * 0.2, L * 0.17, 0], 4, () => [PART.BODY, 0.6, 0, 0], 0.6);
    }
    if (X.whisk) {
      const K = X.whisk;
      for (let i = 0; i < K.n; i++) {
        const f = K.n > 1 ? i / (K.n - 1) : 0.5, p = at(K.t * (0.75 + 0.5 * ((i * 0.618) % 1)), K.v - 0.3 * f, side), L = K.len * (0.65 + 0.35 * Math.sin((0.25 + f * 0.6) * PI)), dn = 0.1 + 0.5 * f;
        tube(gb, [p, [p[0] + side * L * 0.55, p[1] - L * dn * 0.4, p[2] - L * 0.12], [p[0] + side * L * 0.85, p[1] - L * dn, p[2] - L * 0.45]], [L * 0.012, L * 0.008, 0], 3, () => [PART.TOOTH, 0, 0, 2]);
      }
    }
  }
  if (X.under) { // a shark's mouth: a wide crescent on the flat underside of the snout, corners back
    const U = X.under, pts = [], rad = [], n = fine + 4;
    for (let i = 0; i <= n; i++) {
      const f = i / n * 2 - 1, t = U.t + U.back * f * f; prof(t, o); section(o, -PI / 2 + f * U.a, s3);
      pts.push([s3[0], s3[1], 0.5 - t]); rad.push(i === 0 || i === n ? 0 : w * 1.5 * (1 - 0.4 * f * f));
    }
    tube(gb, pts, rad, 3, blk);
  }
  const pad = (t, v, r, sc, ax) => { const p = at(t, v, 1); dab(0, p[1], p[2], r, 4, 7, ax, sc); };
  if (X.nose) pad(X.nose.t, X.nose.v ?? 0.3, X.nose.r, [1.15, 0.8, 0.8], [0, 0.3, 1]);
  if (X.beak) { // a parrotfish's fused teeth: a pale plate above and one below the mouth line, on the front of the face
    const K = X.beak, p = at(K.t, K.v, 1);
    const n0 = gb.count, G = gb.G;
    for (const q of [0.42, -0.42]) sphere(gb, 0, p[1] + q * K.h, p[2] - 0.004, 1, 4, 10, PART.TOOTH, [0, 0, 1], [K.w, K.h * 0.5, K.d], 0);
    for (let i = n0; i < gb.count; i++) G[i * 4 + 3] = 2; // (as the whiskers: they ride on the skin, whatever the girth)
  }
  if (X.blow) pad(X.blow[0], 1, X.blow[1], [1.3, 0.3, 0.8], [0, 1, 0]);
}

function extras(gb, sp, prof, det) {
  // (bony fish without a face of their own get a plain mouth line, once they are close enough for the fine mesh)
  if (det.nL > 30) {
    const F = sp.face, bony = F === undefined && sp.eye && sp.mot && sp.mot.mode === 0 && sp.gill !== false && !sp.translucent && !(sp.extra && (sp.extra.bill || sp.extra.gape || sp.extra.teeth));
    if (F && !sp.gape && !(sp.extra && sp.extra.gape)) face(gb, sp, prof, det, F);
    else if (bony) face(gb, sp, prof, det, { mouth: [0.003, Math.min(0.075, sp.eye.t * 0.85), -0.05, -0.42, 0.04], w: 0.0016 });
  }
  const X = sp.extra || {}, o = {};
  const sides = Math.max(4, det.eLon - 2);
  if (X.bill) { // sailfish / marlin / narwhal tusk (single, forward)
    // a narwhal's tusk is a left-handed spiral: a five-sided prism twisted along its length shows the grooves
    const L = X.bill.len, r = X.bill.r, pts = [], rad = [], sp = X.bill.spiral, nr = sp ? 18 : 6;
    const y0 = X.bill.y ?? 0, x0 = X.bill.x ?? 0;
    for (let i = 0; i <= nr; i++) { const f = i / nr; pts.push([x0 * (1 - f * 0.3), y0 + (X.bill.rise ?? 0) * f * f, 0.5 - 0.02 + L * f]); rad.push(i === nr ? 0 : r * (X.bill.blunt ? 1 - 0.45 * f : sp ? 1 - 0.75 * f : Math.pow(1 - f, 0.8))); }
    tube(gb, pts, rad, sp ? 5 : sides, () => [X.bill.part ?? PART.TOOTH, 0, 0, 0], 1, sp ? -0.55 : 0);
  }
  if (X.tusks) { // a walrus's pair, down from the muzzle
    const T = X.tusks; prof(T.t, o);
    for (const s of [1, -1]) { const x = s * o.wid * 0.5, y = o.yc - o.bot * 0.3, z = 0.5 - T.t; tube(gb, [[x, y, z], [x * 1.1, y - T.len * 0.5, z + 0.012], [x * 1.15, y - T.len, z]], [T.r, T.r * 0.8, 0], 5, () => [PART.TOOTH, 0, 0, 0]); }
  }
  if (X.fringe) { // a wobbegong's beard: branched skin flaps all round the edge of the head
    const F = X.fringe, rng = mulberry32(53), n = det.nL > 20 ? F.n : Math.ceil(F.n * 0.5);
    for (let i = 0; i < n; i++) {
      const s = i & 1 ? 1 : -1, t = F.t0 + (F.t1 - F.t0) * ((i >> 1) + rng() * 0.7) / (n / 2), l = F.len * (0.6 + 0.6 * rng()), fw = 1 - (t - F.t0) / (F.t1 - F.t0); prof(t, o);
      const p = [s * o.wid * 0.93, o.yc - o.bot * 0.1, 0.5 - t], q = [p[0] + s * l * 0.6, p[1] - l * 0.12, p[2] + l * 0.7 * fw];
      tube(gb, [p, q], [0.006, 0.004], 3, () => [PART.MEDIAN, 0.3, 0.5, 0.2]);
      for (const b of [0.5, -0.4]) tube(gb, [q, [q[0] + s * l * 0.4 * (1 - b * 0.4), q[1] - l * 0.06, q[2] + l * b * 0.8]], [0.004, 0], 3, () => [PART.MEDIAN, 0.3, 0.8, 0.5]);
    }
  }
  if (X.tailLight) { // the glowing organ at the tip of a gulper eel's whip tail
    sphere(gb, 0, 0, 0.5 - prof.tLast, X.tailLight.r, 3, 5, PART.GLOW, [0, 0, -1], [1, 1, 2.2]);
  }
  if (X.saw) { // a sawfish's rostrum: a flat blade out of the snout, teeth along both edges
    const W = X.saw, n = det.nL > 20 ? 8 : 4, q = det.nL > 20 ? W.n : W.n >> 1, y = W.y ?? 0, z0 = 0.5 - 0.015, w = (f) => W.w * (1 - 0.42 * f);
    const pts = [], rad = [];
    for (let i = 0; i <= n; i++) { const f = i / n; pts.push([0, y, z0 + W.len * f]); rad.push(i === n ? W.w * 0.3 : w(f)); }
    pts.push([0, y, z0 + W.len * 1.02]); rad.push(0);
    const from = gb.P.length / 3;
    tube(gb, pts, rad, 6, () => [PART.BODY, 0.7, 0, 0]);
    for (let v = from; v < gb.P.length / 3; v++) gb.P[v * 3 + 1] = y + (gb.P[v * 3 + 1] - y) * 0.2;
    for (let i = 0; i < q; i++) for (const s of [1, -1]) {
      const f = 0.1 + 0.87 * (i + 0.5) / q, z = z0 + W.len * f, b = w(f) * 0.8;
      tube(gb, [[s * b, y, z], [s * (b + W.tooth * (1 - 0.35 * f)), y, z + W.tooth * 0.12]], [W.tooth * 0.16, 0], 3, () => [PART.TOOTH, 0, 0, 0]);
    }
  }
  if (X.gape) { // an open mouth (whale sharks ram-feeding): a dark oval filling the blunt front of the head
    const G = X.gape; prof(G.t, o);
    sphere(gb, 0, o.yc - o.bot * 0.12, 0.5 - G.t + G.d * 0.45, 1, Math.max(4, det.eLat), Math.max(8, det.eLon), PART.BEAK, [0, 0, 1], [o.wid * G.w, (o.top + o.bot) * 0.5 * G.h, G.d], 0);
  }
  if (X.urchin) { // a purple sea urchin held on the chest (sea otters eat floating on their backs)
    const Ur = X.urchin; prof(Ur.t, o);
    const cy = o.yc - o.bot - Ur.r * 0.75, cz = 0.5 - Ur.t, nS = det.nL > 20 ? 46 : 22;
    sphere(gb, 0, cy, cz, Ur.r, Math.max(4, det.eLat), Math.max(6, det.eLon), PART.BEAK, [0, -1, 0], [1, 0.8, 1], 0);
    for (let i = 0; i < nS; i++) { // spines radiating from the test (none into the otter's chest)
      const y = 1 - (2 * (i + 0.5)) / nS, rr = Math.sqrt(1 - y * y), th = i * 2.399963;
      if (y > 0.35) continue;
      const dx = rr * Math.cos(th), dz = rr * Math.sin(th), b = [dx * Ur.r * 0.9, cy + y * Ur.r * 0.75, cz + dz * Ur.r * 0.9];
      tube(gb, [b, [b[0] + dx * Ur.r, b[1] + y * Ur.r, b[2] + dz * Ur.r]], [Ur.r * 0.09, 0], 3, () => [PART.BEAK, 0, 0, 0]);
    }
  }
  if (X.lure) { // anglerfish illicium + esca
    const Lr = X.lure; prof(Lr.t, o);
    const p0 = [0, o.yc + o.top * 0.95, 0.5 - Lr.t], p2 = [0, p0[1] + Lr.h * 0.5, 0.5 + Lr.fwd];
    const p1 = [0, p0[1] + Lr.h, (p0[2] + p2[2]) * 0.5];
    const pts = [], rad = [];
    for (let i = 0; i <= 8; i++) {
      const f = i / 8, a = (1 - f) * (1 - f), b = 2 * f * (1 - f), c = f * f;
      pts.push([0, a * p0[1] + b * p1[1] + c * p2[1], a * p0[2] + b * p1[2] + c * p2[2]]); rad.push(Lr.r * (1 - f * 0.6));
    }
    tube(gb, pts, rad, 4, () => [PART.BODY, 1, 0, 0]);
    sphere(gb, 0, p2[1], p2[2], Lr.glow, 5, 8, PART.GLOW, [0, -1, 0]);
  }
  if (X.barbel) { // dragonfish chin barbel with glowing tip
    const Br = X.barbel; prof(0.06, o);
    const pts = [], rad = [];
    for (let i = 0; i <= 8; i++) { const f = i / 8; pts.push([0.004 * Math.sin(f * 5), o.yc - o.bot * 0.8 - Br.len * f, 0.5 - 0.06 - Br.len * 0.25 * f * f]); rad.push(0.004 * (1 - f * 0.7)); }
    tube(gb, pts, rad, 4, () => [PART.BODY, -1, 0, 0]);
    const e = pts[pts.length - 1];
    sphere(gb, e[0], e[1], e[2], Br.glow, 4, 6, PART.GLOW, [0, -1, 0]);
  }
  if (X.teeth) { // fangs around the mouth
    const T = X.teeth; prof(T.t, o);
    const rng = mulberry32(77);
    for (let i = 0; i < T.n; i++) {
      const f = i / (T.n - 1), side = f < 0.5 ? -1 : 1, g = Math.abs(f - 0.5) * 2;
      const x = side * o.wid * 0.85 * g, z = 0.5 - T.t + (1 - g) * T.t * 0.9;
      const upper = i % 2 === 0;
      const y0 = o.yc + (upper ? 0.15 : -0.35) * o.top;
      const len = T.len * (0.6 + 0.6 * rng());
      const pts = [[x, y0, z], [x * 1.02, y0 + (upper ? -1 : 1) * len * 0.6, z + len * 0.3], [x, y0 + (upper ? -1 : 1) * len, z + len * 0.25]];
      tube(gb, pts, [T.r, T.r * 0.5, 0], 3, () => [PART.TOOTH, 0, 0, 0]);
    }
  }
  if (X.photo) { // row(s) of glowing photophores along the belly
    for (const row of X.photo.rows) for (let i = 0; i < X.photo.n; i++) {
      const t = X.photo.t0 + (X.photo.t1 - X.photo.t0) * (i / (X.photo.n - 1));
      prof(t, o);
      for (const side of [1, -1]) {
        const a = row, sp = [0, 0, 0];
        section(o, a, sp);
        sphere(gb, side * sp[0], sp[1], 0.5 - t, X.photo.r, 2, 4, PART.GLOW, [side, -0.5, 0]);
      }
    }
  }
  if (X.barbels) { // pair of chin barbels (goatfish, nurse shark)
    prof(0.05, o);
    for (const side of [1, -1]) {
      const L = X.barbels.len, x0 = side * o.wid * 0.35, y0 = o.yc - o.bot * 0.75, z0 = 0.5 - 0.05, pts = [];
      for (let i = 0; i <= 5; i++) { const f = i / 5; pts.push([x0 * (1 + f * 0.4), y0 - L * 0.8 * f, z0 - L * 0.5 * f * f]); }
      tube(gb, pts, [0.004, 0.0035, 0.003, 0.0025, 0.002, 0], 4, () => [PART.BODY, -1, 0, 0]);
    }
  }
  if (X.stilts) { // tripod fish: two elongated pelvic rays + the lower caudal ray, tips on the sea floor
    const H = sp.beh.perch ?? 2;
    prof(0.38, o);
    for (const s of [1, -1]) tube(gb, [[s * o.wid * 0.5, o.yc - o.bot * 0.85, 0.12], [s * 0.05, -H * 0.5, 0.15], [s * 0.1, -H, 0.2]], [0.007, 0.0045, 0], 4, () => [PART.PAIRED, -1, 0, 0]);
    prof(prof.tEnd - 0.02, o);
    const zc = 0.5 - prof.tEnd + 0.02;
    tube(gb, [[0, o.yc - o.bot * 0.9, zc], [0, -H * 0.5, zc - 0.05], [0, -H, zc - 0.1]], [0.007, 0.0045, 0], 4, () => [PART.PAIRED, -1, 0, 0]);
  }
  if (X.feelers) { // tripod fish: long pectoral rays held up and forward like antennae
    const Lf = X.feelers.len; prof(0.22, o);
    for (const s of [1, -1]) tube(gb, [[s * o.wid * 0.8, o.yc + o.top * 0.3, 0.28], [s * 0.07, o.top + Lf * 0.45, 0.3 + Lf * 0.3], [s * 0.13, o.top + Lf * 0.62, 0.34 + Lf * 0.6]], [0.004, 0.003, 0], 4, () => [PART.PAIRED, -1, 0, 0]);
  }
  if (X.tassels) { // frogfish skin flaps: short fleshy filaments all over the body (sargassumfish)
    const T = X.tassels, rng = mulberry32(91), s3 = [0, 0, 0], n = det.nL > 20 ? T.n : Math.ceil(T.n * 0.5);
    for (let i = 0; i < n; i++) {
      const t = 0.08 + 0.75 * rng(), a = rng() * PI * 2;
      prof(t, o); section(o, a, s3);
      const x = s3[0], y = s3[1], ox = x, oy = y - o.yc, ol = Math.hypot(ox, oy) || 1, L = T.len * (0.4 + 0.8 * rng());
      const dx = ox / ol, dy = oy / ol, z = 0.5 - t, bend = (rng() - 0.5) * 0.6;
      tube(gb, [[x, y, z], [x + dx * L * 0.55, y + dy * L * 0.55, z - L * 0.15], [x + dx * L + bend * L * 0.3, y + dy * L, z - L * 0.35]],
        [0.009, 0.006, 0], 3, () => [PART.BODY, s3[2], 0, 0]);
    }
  }
  if (X.disc) { // remora: the flat, ridged sucking disc on top of the head
    prof(0.14, o);
    sphere(gb, 0, o.yc + o.top * 0.9, 0.5 - 0.14, 1, Math.max(3, det.eLat), Math.max(6, det.eLon), PART.BEAK, [0, 1, 0], [o.wid * 0.75, o.top * 0.22, 0.11], 0);
  }
}

// ---------- hero variants ----------
// Turtles, sharks, groupers and rays are seen one at a time and close, so one mesh per species read as a stamp. Each has
// HERO_NV builds: the authored one (variant 0) and seeded variants of it (shell or wing outline, body and head profile,
// fin shapes and sizes, scute scale). A variant is a copy of the species with its own `body` / `fins` and its own
// geometry key `gk` (GeoCache); `key` stays, since audio, labels, facts and the spawn tables read it. The segment counts
// are untouched, so every variant has the triangle count the director budgets with. One variant per group (encounter.js
// heroPick); the per-individual shape genes (encounter.js, packed in aVar) vary the members on top.
const HERO_NV = 4;
const HERO_GROUPER = new Set(['coralGrouper', 'goliath', 'potatoGrouper', 'giantSeaBass', 'napoleon', 'wreckfish']);
const heroVars = new Map(); // species key -> [authored, variants ...]; null: not a hero species
const heroKind = (sp) => {
  if (sp.plan !== 'fish' || !sp.body || !sp.mot || sp.key.startsWith('wf')) return 0; // (the whale-fall sharks are posed)
  const md = sp.mot.mode, C = sp.fins && sp.fins.caudal;
  if (md === 3 && sp.body.parts && sp.body.parts.some((p) => p[2] === PART.SHELL)) return 1;         // turtles
  if (md === 0 && sp.gill === false && C && (C.shape === 'hetero' || C.shape === 'lunate')) return 2; // sharks
  if (md === 0 && HERO_GROUPER.has(sp.key)) return 3;                                                // groupers
  if (md === 2) return 4;                                                                             // rays
  return 0;
};
const heroList = (sp) => {
  let L = heroVars.get(sp.key);
  if (L === undefined) {
    const kind = sp.gk ? 0 : heroKind(sp);
    L = kind ? [sp] : null;
    if (L) for (let v = 1; v < HERO_NV; v++) L.push(heroBuild(sp, v, kind));
    heroVars.set(sp.key, L);
  }
  return L;
};
// number of builds of a species (1: only the authored one), and build v of it (0 = the species itself)
export const heroCount = (sp) => (heroList(sp) ? HERO_NV : 1);
export const heroVariant = (sp, v) => { const L = v ? heroList(sp) : null; return L ? L[v] : sp; };
function heroBuild(sp, v, kind) {
  let h = 2166136261;
  for (let i = 0; i < sp.key.length; i++) h = Math.imul(h ^ sp.key.charCodeAt(i), 16777619);
  const r = mulberry32((h + v * 7919) >>> 0), rr = (a, b) => a + (b - a) * r(), pm = (a, b) => (r() < 0.5 ? -1 : 1) * rr(a, b);
  const B = JSON.parse(JSON.stringify(sp.body)), F = JSON.parse(JSON.stringify(sp.fins || {}));
  const bumps = B.bumps || (B.bumps = []);
  const out = { ...sp, body: B, fins: F, gk: sp.key + '~' + v };
  const scale = (f, k, a, b) => { if (f && typeof f[k] === 'number') f[k] *= rr(a, b); };
  // a fin outline part of the way to another shape (seven control values each)
  const blend = (f, to, a, b) => {
    const s0 = Array.isArray(f.shape) ? f.shape : FIN_SHAPES[f.shape || 'round'], s1 = FIN_SHAPES[to], k = rr(a, b);
    if (s0 && s1 && s0.length === s1.length) f.shape = s0.map((x, i) => x + (s1[i] - x) * k);
  };
  // the three variants lean different ways (1 fuller, 2 leaner, 3 either), by seeded amounts
  const sg = v === 1 ? 1 : v === 2 ? -1 : r() < 0.5 ? 1 : -1;
  const prof = bodyProfile(sp.body), o = {};
  if (kind === 1) { // turtle: shell outline (heart / oval / round), dome, head, flippers, scute scale
    const sh = sp.body.parts.find((p) => p[2] === PART.SHELL), t0 = sh[0], len = sh[1] - sh[0];
    if (v === 1) bumps.push(['w', t0 + 0.24 * len, 0.2 * len, rr(0.08, 0.14)], ['w', t0 + 0.8 * len, 0.2 * len, -rr(0.1, 0.18)]);
    else if (v === 2) bumps.push(['w', t0 + 0.5 * len, 0.42 * len, -rr(0.07, 0.12)], ['w', t0 + 0.82 * len, 0.16 * len, rr(0.06, 0.12)]);
    else bumps.push(['w', t0 + 0.55 * len, 0.36 * len, rr(0.07, 0.12)], ['w', t0 + 0.16 * len, 0.16 * len, -rr(0.05, 0.1)]);
    bumps.push(['t', t0 + 0.42 * len, 0.36 * len, sg * rr(0.08, 0.2)], ['a', t0 * 0.4, t0 * 0.38, pm(0.05, 0.14)]);
    scale(F.flip, 'h', 0.86, 1.16); scale(F.flip, 'sweep', 0.84, 1.16); if (F.flip) F.flip.dip = (F.flip.dip ?? 0.5) + rr(-0.08, 0.08);
    scale(F.pelv, 'h', 0.82, 1.22);
    if (sp.pat) out.pat = [sp.pat[0], sp.pat[1] * rr(0.84, 1.18), sp.pat[2]];
  } else if (kind === 4) { // ray: wing outline (broad / swept / full trailing edge), disc thickness, cephalic fins
    let tp = 0.35, wp = 0;
    for (let t = 0.1; t < 0.75; t += 0.02) { prof(t, o); if (o.wid > wp) { wp = o.wid; tp = t; } }
    if (v === 1) bumps.push(['w', tp, 0.12, rr(0.07, 0.13)], ['w', tp - 0.15, 0.1, rr(0.06, 0.12)]);
    else if (v === 2) bumps.push(['w', tp - 0.14, 0.1, -rr(0.08, 0.15)], ['w', tp + 0.07, 0.08, rr(0.05, 0.1)]);
    else bumps.push(['w', tp + 0.12, 0.1, rr(0.1, 0.18)], ['w', tp - 0.02, 0.1, -rr(0.04, 0.08)]);
    bumps.push(['t', 0.3, 0.2, pm(0.06, 0.14)]);
    scale(F.ceph, 'h', 0.85, 1.2); if (F.ceph) F.ceph.fwd = (F.ceph.fwd ?? 0) + rr(-0.15, 0.15);
  } else { // sharks and groupers: girth along the body, head bulk, snout, fin sizes and outlines
    const tm = B.tm ?? 0.35, gr = kind === 3;
    bumps.push(['t', tm, 0.2, sg * rr(0.05, gr ? 0.13 : 0.1)], ['b', tm + 0.05, 0.22, sg * rr(0.04, 0.12)], ['w', tm, 0.22, pm(0.03, 0.09)]);
    bumps.push(['a', 0.07, 0.07, pm(0.03, 0.1)], ['a', 0.62, 0.1, pm(0.03, gr ? 0.12 : 0.08)]);
    if (gr) bumps.push(['t', 0.19, 0.07, rr(0, 0.12)]); // forehead: old groupers and wrasses grow a nape hump
    if (!B.st) {
      scale(B, 'nose', 0.86, 1.16); if (B.noseB !== undefined) B.noseB *= rr(0.9, 1.12);
      B.snout = (B.snout ?? 0) + rr(-0.08, 0.08);
    }
    const D = F.dorsal || [], A = F.anal || [];
    for (let i = 0; i < D.length; i++) {
      const f = D[i];
      scale(f, 'h', i ? 0.8 : 0.84, i ? 1.25 : 1.2); scale(f, 'sweep', 0.85, 1.2);
      const dt = rr(-0.015, 0.015); f.t0 += dt; f.t1 += dt; // (same span: the fin keeps its segment count)
      if (!i && !f.spikes) blend(f, gr ? (v === 2 ? 'low' : 'spiny') : v === 2 ? 'tri' : 'falcate', 0.15, 0.55);
    }
    for (const f of A) scale(f, 'h', 0.8, 1.25);
    scale(F.pect, 'h', 0.85, 1.18); scale(F.pect, 'sweep', 0.88, 1.14); if (F.pect) F.pect.dip = (F.pect.dip ?? 0.5) + rr(-0.08, 0.08);
    scale(F.pelv, 'h', 0.85, 1.2);
    scale(F.caudal, 'size', 0.9, gr ? 1.15 : 1.12);
    if (F.caudal && F.caudal.shape === 'hetero') F.caudal.tilt = (F.caudal.tilt ?? 0) + rr(-0.05, 0.05);
  }
  return out;
}

// ---------- jellyfish ----------
export function buildJelly(sp, lod = 0) {
  const gb = new GB(), J = sp.jelly, lv = levelOf(sp, lod), det = lv <= 1 ? 0 : 1;
  const rng = mulberry32(J.seed ?? 5);
  // swarm jellies (hundreds at once) use a much lighter bell
  const nR = J.cheap ? (lv <= 1 ? 5 : 11) : lv <= 1 ? 7 : lv >= 3 ? 13 : 10, nA = J.cheap ? (lv < 1 ? 10 : lv === 1 ? 14 : 32) : lv <= 1 ? 20 : lv >= 3 ? 40 : 32;
  const scal = nA >= (J.lappets ?? 8) * 3 ? J.scallop ?? 0.04 : 0; // (fewer points than that per lappet drew a star-shaped rim)
  const H = J.h, thMax = J.th ?? 1.7;
  const rings = [];
  const rN = thMax > PI / 2 ? 1 : Math.sin(thMax), rimR = 0.5 * Math.sin(thMax) / rN + (J.flare ?? 0) * 0.5;
  for (let i = 0; i <= nR; i++) {
    const u = i / nR, th = u * thMax;
    const y = H * (Math.cos(th) - Math.cos(thMax)) / (1 - Math.cos(thMax));
    let r = 0.5 * Math.sin(th) / rN;
    r += (J.flare ?? 0) * Math.max(0, u - 0.75) * 2;
    if (i === 0) { const id = gb.v(0, y, 0, PART.BODY, 1, 0, 0); rings.push(new Array(nA).fill(id)); continue; }
    if (J.closed && i === nR) { const id = gb.v(0, y, 0, PART.BODY, 0, 0, 0); rings.push(new Array(nA).fill(id)); continue; }
    const ring = [];
    for (let j = 0; j < nA; j++) {
      const ph = (j / nA) * PI * 2;
      const rr = r * (1 + scal * Math.cos(ph * (J.lappets ?? 8)) * Math.max(0, u - 0.8) * 5);
      ring.push(gb.v(Math.cos(ph) * rr, y, Math.sin(ph) * rr, PART.BODY, H > 0 ? y / H : 0, j / nA, 0));
    }
    rings.push(ring);
  }
  const P = gb.P;
  for (let i = 0; i < nR; i++) for (let j = 0; j < nA; j++) {
    const j1 = (j + 1) % nA, A = rings[i], B = rings[i + 1], ref = B[j] * 3;
    gb.tri(A[j], B[j], A[j1], P[ref], P[ref + 1] - H * 0.3, P[ref + 2]);
    gb.tri(A[j1], B[j], B[j1], P[ref], P[ref + 1] - H * 0.3, P[ref + 2]);
  }
  // tentacles from the rim
  const nT = det === 0 ? Math.min(J.nT ?? 0, 8) : J.nT ?? 0, seg = det === 0 ? 8 : 12;
  for (let k = 0; k < nT; k++) {
    const ph = (k / nT) * PI * 2 + rng() * 0.2, L = J.tl * (0.6 + 0.4 * rng());
    const r0 = rimR * 0.94, pts = [], w = [];
    for (let i = 0; i <= seg; i++) {
      const f = i / seg, d = f * L;
      pts.push([Math.cos(ph) * r0 * (1 - 0.25 * f), -d + 0.01, Math.sin(ph) * r0 * (1 - 0.25 * f)]);
      w.push((J.tw ?? 0.006) * (1 - 0.7 * f));
    }
    ribbon(gb, pts, w, (i) => [PART.ARM, 0, k * 1.37, (i / seg) * L]);
  }
  // oral arms (frilly, from the centre); club-ended tubes for Mastigias-like swarm jellies
  const nO = J.nO ?? 0;
  if (J.club) {
    sphere(gb, 0, -0.05, 0, 1, lv <= 1 ? 3 : 6, lv <= 1 ? 6 : 14, PART.ARM, [0, 1, 0], [0.16, 0.09, 0.16], 0); // dense oral mass under the bell
    const ns = lv <= 1 ? 3 : 8, sides = lv <= 1 ? 3 : 7;
    for (let k = 0; k < nO; k++) {
      const ph = (k / nO) * PI * 2 + 0.3, L = J.ol * (0.75 + 0.35 * rng()), pts = [], rad = [];
      for (let i = 0; i <= ns; i++) {
        const f = i / ns;
        pts.push([Math.cos(ph) * (0.06 + 0.1 * f), -0.04 - f * L, Math.sin(ph) * (0.06 + 0.1 * f)]);
        // (fine: a slim arm that swells into a rounded, tapering club)
        rad.push(i === ns ? 0 : lv > 1 ? (J.ow ?? 0.04) * (0.75 - 0.2 * f) + (J.club * 0.5 + (J.ow ?? 0.04) * 0.7) * Math.pow(Math.sin(PI * Math.min(1, Math.max(0, (f - 0.3) / 0.7))), 1.2)
          : (J.ow ?? 0.04) * (i === ns - 1 ? 1.6 : 0.8 - 0.15 * f) + (i === ns - 1 ? J.club : 0) * 0.5);
      }
      tube(gb, pts, rad, sides, (i) => [PART.ARM, 1, k * 2.11 + 5, (i / ns) * L]);
    }
    return gb.finish();
  }
  for (let k = 0; k < nO; k++) {
    const ph = (k / nO) * PI * 2 + 0.4, L = J.ol * (0.8 + 0.3 * rng()), pts = [], w = [];
    for (let i = 0; i <= seg; i++) {
      const f = i / seg;
      pts.push([Math.cos(ph) * (0.05 + 0.06 * f), -f * L + 0.02, Math.sin(ph) * (0.05 + 0.06 * f)]);
      w.push((J.ow ?? 0.04) * (1 - 0.6 * f));
    }
    ribbon(gb, pts, w, (i) => [PART.ARM, 1, k * 2.11 + 5, (i / seg) * L], J.twist ?? 1, 0.35);
  }
  return gb.finish();
}

// ---------- siphonophore: long translucent chain with glowing nodes ----------
export function buildSiphonophore(sp) {
  const gb = new GB(), nS = 90, pts = [], rad = [];
  for (let i = 0; i <= nS; i++) {
    const t = i / nS;
    pts.push([0, 0, 0.5 - t]);
    rad.push(i === 0 || i === nS ? 0 : 0.004 + 0.0035 * Math.abs(Math.sin(t * 160)));
  }
  tube(gb, pts, rad, 6, (i) => [PART.BODY, 0, 0, 0]);
  // the gas float at the tip, then pairs of swimming bells down the first stretch of the stem
  sphere(gb, 0, 0, 0.5, 0.011, 7, 12, PART.BODY, [0, 0, 1], [0.8, 0.8, 1.5]);
  for (let i = 0; i < 5; i++) for (const q of [1, -1]) sphere(gb, q * 0.0115, 0.002, 0.478 - i * 0.0125 - (q > 0 ? 0 : 0.006), 0.0105, 5, 10, PART.BODY, [q, 0.2, 0.3], [1.15, 0.85, 0.75]);
  for (let i = 0; i < 40; i++) {
    const t = 0.08 + 0.9 * (i / 39);
    sphere(gb, 0, -0.006, 0.5 - t, 0.0045, 2, 4, PART.GLOW, [0, -1, 0]);
  }
  const rng = mulberry32(17);
  for (let i = 0; i < 26; i++) { // feeding tentacles of uneven length, trailing back and hooked at the tips (the shader sways them)
    const t = 0.1 + 0.88 * ((i + (rng() - 0.5) * 0.7) / 25), L = 0.035 + 0.09 * rng() * rng() + 0.02 * rng(), side = (rng() - 0.5) * 0.012;
    const pts2 = [], w = [], ns = 7;
    for (let k = 0; k <= ns; k++) {
      const f = k / ns;
      pts2.push([side * f + Math.sin(f * 2.4 + i) * 0.004 * f, -f * L * (1 - 0.25 * f * f), 0.5 - t - f * L * 0.3]);
      w.push(0.0013 * (1 - 0.5 * f));
    }
    ribbon(gb, pts2, w, (k) => [PART.ARM, 0, i, (k / ns) * L]);
  }
  return gb.finish();
}

// ---------- squid / cuttlefish ----------
export function buildSquid(sp, lod = 0) {
  const gb = new GB(), S = sp.squid, det = detOf(sp, lod);
  const prof = bodyProfile(sp.body);
  loft(gb, prof, det.nL, det.nA);
  const o = {}, s3 = [0, 0, 0];
  // fins
  if (S.fin) {
    const f = S.fin;
    for (const side of [1, -1]) fin(gb, {
      nU: det.fu + 2, nW: det.fw, pn: [0, 1, 0], part: PART.MEDIAN, vN: 0, thick: 0.02,
      root: (u) => { const t = f.t0 + (f.t1 - f.t0) * u; prof(t, o); return [side * o.wid * 0.92, o.yc, 0.5 - t]; },
      dir: () => [side * 0.94, 0, -(f.sweep ?? 0.3)],
      H: (u) => f.h * ctrl(FIN_SHAPES[f.shape || 'rhomb'], u),
    });
  }
  // eyes
  prof(S.eyeT, o);
  for (const side of [1, -1]) sphere(gb, side * o.wid * 0.82, o.yc + o.top * 0.15, 0.5 - S.eyeT, S.eyeR, det.eLat, det.eLon, PART.EYE, [side, 0.1, 0]);
  // arms
  const front = S.armsFront;
  const tA = front ? 0.0 : prof.tLast - 0.01;
  prof(front ? 0.04 : tA - 0.03, o);
  const r0 = Math.max(o.wid, o.top) * 0.55;
  const nArms = S.arms ?? 8;
  // --- squidrun --- S.lite (squid seen in swarms of hundreds): arms of 4 segments and 3 sides, and below level 0 the
  // eight arms drawn as one tapering bundle (they are held together while it swims), the tentacles kept
  const lite = !!S.lite, bundle = lite && lod < 0;
  if (bundle) {
    const pts = [], rad = [], dir = front ? 1 : -1, L = S.armLen;
    for (let i = 0; i <= 3; i++) { const f = i / 3; pts.push([0, o.yc, 0.5 - tA + dir * f * L]); rad.push(i === 3 ? 0 : r0 * (1 - 0.7 * f)); }
    tube(gb, pts, rad, 4, (i) => [PART.ARM, 0, 0, (i / 3) * L]);
  }
  for (let k = bundle ? nArms : 0; k < nArms + (S.tentacles ? 2 : 0); k++) {
    const isT = k >= nArms;
    const a = isT ? (k === nArms ? 0.3 : PI - 0.3) : (k / nArms) * PI * 2;
    const L = isT ? S.tentLen : S.armLen * (0.8 + 0.2 * Math.cos(a * 2));
    const n = lite ? (lod < 0 ? 3 : 4) : det.nL > 20 ? 10 : 6, pts = [], rad = [];
    const dir = front ? 1 : -1;
    for (let i = 0; i <= n; i++) {
      const f = i / n, spread = (S.spread ?? 0.4) * Math.sin(f * PI * 0.8);
      const rr = r0 * (1 + spread * (front ? 0.3 : 1.5));
      pts.push([Math.cos(a) * rr, o.yc + Math.sin(a) * rr * 0.8, 0.5 - tA + dir * f * L]);
      let r = S.armR * (1 - 0.85 * f);
      if (isT && f > 0.8) r = S.armR * 1.1;
      if (i === n) r = 0;
      rad.push(r);
    }
    tube(gb, pts, rad, lite ? 3 : det.nL > 20 ? 5 : 4, (i) => [PART.ARM, 0, k, (i / n) * L]);
    if (S.glowTips) { const e = pts[n - 1]; sphere(gb, e[0], e[1], e[2], S.armR * 0.9, 2, 4, PART.GLOW, [0, 1, 0]); }
  }
  // cuttlefish skirt fin along the mantle
  if (S.skirt) {
    const f = S.skirt;
    for (const side of [1, -1]) fin(gb, {
      nU: det.fu * 3, nW: Math.max(1, det.fw), pn: [0, 1, 0], part: PART.MEDIAN, vN: 0, thick: 0.02,
      root: (u) => { const t = f.t0 + (f.t1 - f.t0) * u; prof(t, o); section(o, 0, s3); return [side * s3[0] * 0.95, s3[1], 0.5 - t]; },
      dir: () => [side, -0.05, 0],
      H: (u) => f.h * (0.4 + 0.6 * Math.sin(PI * Math.min(1, u * 1.05))),
    });
  }
  return gb.finish();
}

// ---------- octopus (upright, resting on the floor; local +y up, +z front) ----------
export function buildOctopus(sp, lod = 0) {
  const gb = new GB(), det = detOf(sp, lod), O = sp.octo || {};
  const lat = det.eLat + 3, lon = det.eLon + 4;
  sphere(gb, 0, 0.26, -0.12, 0.15, lat, lon, PART.BODY, [0, 0.6, -0.8], [0.8, 1, 1], 0);
  sphere(gb, 0, 0.12, 0.02, 0.1, lat - 1, lon, PART.BODY, [0, 1, 0], [1, 0.8, 1]);
  for (const s of [1, -1]) sphere(gb, s * 0.065, 0.17, 0.06, 0.02, det.eLat, det.eLon, PART.EYE, [s, 0.4, 0.4]);
  const n = det.nL > 20 ? 14 : 9, L = O.armLen ?? 0.55;
  for (let k = 0; k < 8; k++) {
    const a0 = ((k + 0.5) / 8) * PI * 2, pts = [], rad = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n, d = f * L;
      const a = a0 + 0.5 * Math.sin(k * 1.7 + 1) * f;
      let r = 0.06 + d, y = 0.07 * Math.exp(-f * 6) + 0.018;
      if (f > 0.75) { const c = (f - 0.75) / 0.25; r -= c * c * 0.05; y += c * c * 0.06; }
      pts.push([Math.cos(a) * r, y, Math.sin(a) * r]);
      rad.push(i === n ? 0 : 0.045 * (1 - 0.9 * Math.pow(f, 0.8)));
    }
    tube(gb, pts, rad, det.nL > 20 ? 6 : 4, (i) => [PART.ARM, 0, k, (i / n) * L], 1);
  }
  return gb.finish();
}

// ---------- seahorse (upright: local +y up, snout toward +z) ----------
export function buildSeahorse(sp, lod = 0) {
  const gb = new GB(), det = detOf(sp, lod);
  const spine = [[0, 0.40, -0.01], [0, 0.34, 0.03], [0, 0.26, 0.055], [0, 0.16, 0.06], [0, 0.05, 0.035], [0, -0.06, -0.01],
    [0, -0.17, -0.035], [0, -0.27, -0.02], [0, -0.33, 0.03], [0, -0.32, 0.085], [0, -0.27, 0.095], [0, -0.245, 0.06]];
  const rad = [0.0, 0.045, 0.06, 0.075, 0.075, 0.06, 0.04, 0.028, 0.02, 0.014, 0.009, 0];
  // resample for smoothness
  const pts = [], rr = [], N = det.nL;
  for (let i = 0; i <= N; i++) {
    const x = (i / N) * (spine.length - 1), k = Math.min(Math.floor(x), spine.length - 2), f = x - k;
    const a = spine[Math.max(k - 1, 0)], b = spine[k], c = spine[k + 1], d = spine[Math.min(k + 2, spine.length - 1)];
    const cr = (j) => 0.5 * (2 * b[j] + (-a[j] + c[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * f * f * f);
    pts.push([0, cr(1), cr(2)]);
    rr.push(i === 0 || i === N ? 0 : rad[k] + (rad[k + 1] - rad[k]) * f);
  }
  tube(gb, pts, rr, det.nA, (i) => [PART.BODY, 1 - (2 * i) / N, 0, 0], 0.8);
  // head + snout
  const hp = [[0, 0.405, -0.035], [0, 0.415, 0.02], [0, 0.41, 0.07], [0, 0.402, 0.13], [0, 0.4, 0.17], [0, 0.4, 0.172]];
  tube(gb, hp, [0, 0.045, 0.034, 0.014, 0.017, 0], det.nA, () => [PART.BODY, 0.8, 0, 0], 0.8);
  // crown (coronet)
  tube(gb, [[0, 0.43, -0.01], [0, 0.47, -0.02], [0, 0.48, -0.025]], [0.018, 0.01, 0], 5, () => [PART.BODY, 1, 0, 0]);
  for (const s of [1, -1]) sphere(gb, s * 0.03, 0.415, 0.04, 0.014, det.eLat, det.eLon, PART.EYE, [s, 0.2, 0.3]);
  // dorsal fin on the back
  fin(gb, {
    nU: det.fu + 2, nW: det.fw, pn: [1, 0, 0], part: PART.MEDIAN, vN: 0.5, thick: 0.02,
    root: (u) => [0, 0.1 - u * 0.12, -0.0 - 0.035 - u * 0.02], dir: () => [0, 0.1, -1], H: () => 0.045,
  });
  for (const s of [1, -1]) fin(gb, {
    nU: 3, nW: 1, pn: [0, 0, 1], part: PART.PAIRED, vN: 0, thick: 0.02,
    root: (u) => [s * 0.035, 0.36 - u * 0.02, 0.0], dir: () => [s * 0.8, 0, -0.6], H: () => 0.025,
  });
  return gb.finish();
}

// ---------- walkers: local +y up, feet on y = 0, +z = direction of travel ----------
// Legs and antennae are PART.ARM with aG = (6, band 0/1, index, fraction along it): |index| 1..9 legs
// (sign = side, stepping in a metachronal wave in the shader), |index| >= 10 antennae / papillae (sway).
function leg(gb, pts, r0, r1, sides, idx, band = true) {
  const n = pts.length, rad = [], cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const Lt = cum[n - 1] || 1;
  for (let i = 0; i < n; i++) rad.push(i === n - 1 ? 0 : r0 + (r1 - r0) * (cum[i] / Lt));
  tube(gb, pts, rad, sides, (i) => [PART.ARM, band ? Math.floor((cum[i] / Lt) * 3.999) & 1 : 0, idx, cum[i] / Lt]);
}
const flatY = (T, y) => T.map(() => y);

// Crab: walks sideways, so the wide carapace lies along local z; eyes and claws face +x.
export function buildCrab(sp, lod = 0) {
  const gb = new GB(), L = detOf(sp, lod), C = sp.crab || {}, sides = L.nA >= 12 ? 6 : 4;
  const cw = C.w ?? 0.33, cl = C.l ?? 0.25, ch = C.h ?? 0.1, cy = C.y ?? 0.15;
  sphere(gb, 0, cy, 0, 1, L.eLat + 3, L.eLon + 6, PART.BODY, [0, 1, 0], [cl, ch, cw]);
  for (const s of [1, -1]) { // eyes on stalks
    tube(gb, [[cl * 0.8, cy + ch * 0.4, s * 0.06], [cl * 0.95, cy + ch * 1.15, s * 0.075]], [0.013, 0.01], 4, () => [PART.BODY, 0.6, 0, 0]);
    sphere(gb, cl * 0.96, cy + ch * 1.3, s * 0.077, 0.019, L.eLat, L.eLon, PART.EYE, [1, 0.7, s * 0.4]);
  }
  const span = C.span ?? 0.52, kneeH = C.knee ?? 0.24, lr = C.legR ?? 0.024;
  for (const s of [1, -1]) for (let k = 0; k < 4; k++) { // walking legs, knee raised, tips on the floor
    const x0 = cl * (0.42 - k * 0.36), z0 = s * cw * 0.82;
    const xk = x0 * 1.2 + (k - 1.5) * 0.04, zk = s * (cw + (span - cw) * 0.55);
    const xt = x0 * 1.5 + (k - 1.5) * 0.1, zt = s * span;
    leg(gb, [[x0, cy - ch * 0.25, z0], [(x0 + xk) / 2, (cy + kneeH) / 2 + 0.02, (z0 + zk) / 2], [xk, kneeH, zk], [(xk + xt) / 2, kneeH * 0.5, (zk + zt) / 2], [xt, 0, zt]], lr, lr * 0.45, sides, s * (k + 1));
  }
  const cs = C.claw ?? 1;
  for (const s of [1, -1]) { // claws: arm, swollen palm, two fingers
    const a0 = [cl * 0.7, cy - ch * 0.15, s * cw * 0.45], a1 = [cl * 1.12, cy + 0.02, s * cw * 0.62], a2 = [cl * 1.42, cy - 0.01, s * cw * 0.36];
    tube(gb, [a0, a1, a2], [lr * 1.3 * cs, lr * 1.25 * cs, lr * 1.5 * cs], sides, () => [PART.BODY, 0.3, 0, 0]);
    sphere(gb, a2[0] + 0.05 * cs, a2[1], a2[2], 0.065 * cs, Math.max(3, L.eLat), Math.max(6, L.eLon), PART.BODY, [1, 0, 0], [1, 0.55, 0.62], 0);
    for (const f of [1, -1]) tube(gb, [[a2[0] + 0.1 * cs, a2[1] + f * 0.012 * cs, a2[2]], [a2[0] + 0.17 * cs, a2[1] + f * 0.004 * cs, a2[2] - s * 0.01]], [0.016 * cs, 0], 4, () => [PART.BEAK, 0, 0, 0]);
  }
  return gb.finish();
}

// Spiny lobster: carapace + segmented abdomen + tail fan, very long spiny antennae, 5 pairs of legs.
export function buildLobster(sp, lod = 0) {
  const gb = new GB(), L = detOf(sp, lod), X = sp.lobster || {}, sides = L.nA >= 12 ? 6 : 4, y0 = X.y ?? 0.13;
  const T = [0, 0.03, 0.1, 0.2, 0.3, 0.38, 0.42, 0.5, 0.58, 0.66, 0.74, 0.8, 0.84];
  const prof = bodyProfile({ st: { t: T,
    top: [0.02, 0.068, 0.098, 0.11, 0.108, 0.092, 0.078, 0.079, 0.075, 0.069, 0.059, 0.045, 0],
    bot: [0.015, 0.045, 0.065, 0.072, 0.07, 0.058, 0.05, 0.049, 0.045, 0.04, 0.034, 0.025, 0],
    wid: [0.027, 0.078, 0.115, 0.128, 0.125, 0.108, 0.095, 0.1, 0.096, 0.088, 0.076, 0.061, 0], yc: flatY(T, y0) }, n: 2.3, nb: 2.8 });
  loft(gb, prof, L.nL, L.nA);
  const o = {}; prof(0.8, o);
  fin(gb, { nU: Math.max(3, L.cu - 2), nW: L.fw + 1, pn: [0, 1, 0], part: PART.CAUDAL, vN: 0, thick: 0.05,
    root: (u) => [(u - 0.5) * 2 * o.wid * 0.95, y0, 0.5 - 0.8],
    dir: (u) => { const a = (u - 0.5) * 1.6; return [Math.sin(a), -0.06, -Math.cos(a)]; },
    H: (u) => 0.18 * (0.82 + 0.18 * Math.cos((u - 0.5) * 3)) });
  const N = L.nL > 20 ? 12 : 8, len = X.ant ?? 1.2;
  for (const s of [1, -1]) {
    const pts = [];
    for (let i = 0; i <= N; i++) { const f = i / N; pts.push([s * (0.03 + 0.05 * f + 0.32 * f * f), y0 + 0.05 + 0.09 * Math.sin(f * 2.2) - 0.06 * f, 0.47 + len * f * (1 - 0.3 * f)]); }
    leg(gb, pts, 0.022, 0.004, sides, s * 10);
    leg(gb, [[s * 0.012, y0 + 0.03, 0.48], [s * 0.03, y0 + 0.08, 0.57], [s * 0.05, y0 + 0.09, 0.66]], 0.005, 0.002, 4, s * 11, false);
    sphere(gb, s * 0.03, y0 + 0.055, 0.47, 0.012, L.eLat, L.eLon, PART.EYE, [s * 0.6, 0.4, 1]);
    tube(gb, [[s * 0.022, y0 + 0.05, 0.44], [s * 0.034, y0 + 0.1, 0.5]], [0.01, 0], 4, () => [PART.BEAK, 0, 0, 0]);
    for (let k = 0; k < 5; k++) {
      const z0 = 0.5 - (0.12 + k * 0.055), dz = (2 - k) * 0.045;
      leg(gb, [[s * 0.05, y0 - 0.04, z0], [s * 0.1, y0 + 0.005, z0 + dz * 0.4], [s * 0.13, y0 + 0.015, z0 + dz * 0.6], [s * 0.155, y0 * 0.45, z0 + dz * 0.85], [s * 0.17, 0, z0 + dz]], 0.011, 0.005, sides, s * (k + 1));
    }
  }
  return gb.finish();
}

// Giant isopod: broad armoured body of overlapping plates, big compound eyes, 7 pairs of short legs.
export function buildIsopod(sp, lod = 0) {
  const gb = new GB(), L = detOf(sp, lod), y0 = 0.075;
  const T = [0, 0.03, 0.08, 0.16, 0.3, 0.5, 0.7, 0.82, 0.9, 0.95];
  const bumps = []; for (let k = 0; k < 7; k++) bumps.push(['t', 0.24 + k * 0.08, 0.018, 0.07]);
  const prof = bodyProfile({ st: { t: T, top: [0.012, 0.04, 0.058, 0.068, 0.074, 0.075, 0.068, 0.054, 0.034, 0],
    bot: [0.008, 0.014, 0.018, 0.02, 0.022, 0.022, 0.02, 0.016, 0.011, 0],
    wid: [0.04, 0.12, 0.165, 0.195, 0.21, 0.215, 0.195, 0.155, 0.1, 0], yc: flatY(T, y0) }, n: 1.7, nb: 3.4, bumps });
  loft(gb, prof, L.nL, L.nA);
  const o = {}; prof(0.88, o);
  fin(gb, { nU: Math.max(3, L.cu - 2), nW: L.fw, pn: [0, 1, 0], part: PART.CAUDAL, vN: 0, thick: 0.05,
    root: (u) => [(u - 0.5) * 2 * o.wid * 0.9, y0, 0.5 - 0.88], dir: (u) => { const a = (u - 0.5) * 1.2; return [Math.sin(a), -0.05, -Math.cos(a)]; },
    H: (u) => 0.08 * (0.7 + 0.3 * Math.cos((u - 0.5) * 3)) });
  for (const s of [1, -1]) {
    sphere(gb, s * 0.115, y0 + 0.03, 0.43, 0.036, L.eLat, L.eLon, PART.EYE, [s, 0.3, 0.5], [0.55, 0.75, 1.25]);
    const pts = [];
    for (let i = 0; i <= 8; i++) { const f = i / 8; pts.push([s * (0.05 + 0.22 * f), y0 + 0.02 + 0.03 * Math.sin(f * 3), 0.47 + 0.12 * f - 0.5 * f * f]); }
    leg(gb, pts, 0.008, 0.003, 4, s * 10, false);
    leg(gb, [[s * 0.03, y0 + 0.01, 0.48], [s * 0.06, y0 + 0.03, 0.56], [s * 0.08, y0 + 0.02, 0.6]], 0.006, 0.003, 4, s * 11, false);
    for (let k = 0; k < 7; k++) {
      const z0 = 0.5 - (0.16 + k * 0.095), dz = (3 - k) * 0.025;
      leg(gb, [[s * 0.12, y0 - 0.012, z0], [s * 0.2, y0 + 0.01, z0 + dz * 0.5], [s * 0.245, y0 * 0.5, z0 + dz * 0.8], [s * 0.265, 0, z0 + dz]], 0.012, 0.006, 4, s * (k + 1), false);
    }
  }
  return gb.finish();
}

// Sea pig (Scotoplanes): a plump holothurian on tube-feet "legs", with dorsal papillae waving like antennae.
export function buildSeaPig(sp, lod = 0) {
  const gb = new GB(), L = detOf(sp, lod), y0 = 0.1;
  const T = [0, 0.05, 0.18, 0.45, 0.75, 0.92, 1];
  const prof = bodyProfile({ st: { t: T, top: [0.02, 0.09, 0.13, 0.145, 0.13, 0.08, 0], bot: [0.015, 0.05, 0.075, 0.08, 0.075, 0.05, 0],
    wid: [0.02, 0.09, 0.14, 0.155, 0.14, 0.085, 0], yc: flatY(T, y0) }, n: 2.1, nb: 3.0 });
  loft(gb, prof, L.nL, L.nA);
  const o = {};
  for (const s of [1, -1]) {
    for (let k = 0; k < 6; k++) { // tube feet
      const t = 0.16 + k * 0.13; prof(t, o);
      leg(gb, [[s * o.wid * 0.75, y0 - o.bot * 0.6, 0.5 - t], [s * (o.wid * 0.95 + 0.02), y0 * 0.45, 0.5 - t + 0.01], [s * (o.wid + 0.04), 0, 0.5 - t + 0.02]], 0.028, 0.012, 4, s * (k + 1), false);
    }
    prof(0.2, o); // two pairs of long dorsal papillae
    leg(gb, [[s * 0.05, y0 + o.top * 0.9, 0.3], [s * 0.07, y0 + o.top + 0.12, 0.34], [s * 0.1, y0 + o.top + 0.25, 0.38]], 0.022, 0.008, 4, s * 10, false);
    prof(0.3, o);
    leg(gb, [[s * 0.06, y0 + o.top * 0.92, 0.2], [s * 0.09, y0 + o.top + 0.08, 0.22], [s * 0.12, y0 + o.top + 0.15, 0.24]], 0.018, 0.007, 4, s * 12, false);
  }
  return gb.finish();
}

// Dumbo octopus (local +y up): mantle with two ear-like fins, webbed umbrella of arms beneath.
export function buildDumbo(sp, lod = 0) {
  const gb = new GB(), L = detOf(sp, lod), lat = L.eLat + 3, lon = L.eLon + 6;
  sphere(gb, 0, 0.3, -0.03, 0.15, lat, lon, PART.BODY, [0, 1, -0.2], [0.95, 1.2, 1]);
  sphere(gb, 0, 0.15, 0, 0.12, lat - 1, lon, PART.BODY, [0, 1, 0], [1.05, 0.85, 1.05]);
  for (const s of [1, -1]) sphere(gb, s * 0.085, 0.17, 0.075, 0.028, L.eLat, L.eLon, PART.EYE, [s, 0.2, 0.6]);
  sphere(gb, 0, 0.03, 0, 1, lat, lon * 2, PART.BODY, [0, 1, 0], [0.4, 0.07, 0.4]); // the web
  const n = L.nL > 20 ? 8 : 5;
  for (let k = 0; k < 8; k++) { // arm ridges under the web, tips curling past the rim
    const a = ((k + 0.5) / 8) * PI * 2, pts = [], rad = [];
    for (let i = 0; i <= n; i++) { const f = i / n, r = 0.05 + 0.4 * f; pts.push([Math.cos(a) * r, 0.0 - 0.02 * f + 0.05 * Math.max(0, f - 0.85) * 6, Math.sin(a) * r]); rad.push(i === n ? 0 : 0.03 * (1 - 0.7 * f)); }
    tube(gb, pts, rad, 4, (i) => [PART.ARM, 0, k, (i / n) * 0.4]);
  }
  for (const s of [1, -1]) fin(gb, { nU: 4, nW: Math.max(1, L.fw), pn: [0, 0, 1], part: PART.PAIRED, vN: 0, thick: 0.06,
    root: (u) => [s * 0.125, 0.27 + u * 0.1, -0.03], dir: () => [s * 0.96, 0.26, -0.1], H: (u) => 0.13 * ctrl(FIN_SHAPES.paddle, u) });
  return gb.finish();
}

// Cassiopea (local +y up): the bell lies upside down on the mud; eight branched, frilly oral arms reach up.
export function buildCassiopea(sp, lod = 0) {
  const gb = new GB(), L = detOf(sp, lod), rng = mulberry32(31);
  sphere(gb, 0, 0.025, 0, 1, Math.max(4, L.eLat), L.eLon * 2 + 8, PART.BODY, [0, 1, 0], [0.5, 0.05, 0.5]);
  const N = L.nL > 20 ? 6 : 4;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * PI * 2 + 0.2, ca = Math.cos(a), sa = Math.sin(a), pts = [], rad = [];
    for (let i = 0; i <= N; i++) { const f = i / N; pts.push([ca * (0.04 + 0.3 * f), 0.05 + 0.13 * Math.sin(f * 1.7), sa * (0.04 + 0.3 * f)]); rad.push(i === N ? 0 : 0.034 * (1 - 0.55 * f)); }
    tube(gb, pts, rad, 5, (i) => [PART.ARM, 0, k, (i / N) * 0.35]);
    for (let b = 0; b < 4; b++) { // frilly side branches tipped with vesicles
      const f = 0.3 + b * 0.17, p = pts[Math.min(N, Math.round(f * N))], side = b % 2 ? 1 : -1;
      const bx = ca * Math.cos(side * 0.9) - sa * Math.sin(side * 0.9), bz = sa * Math.cos(side * 0.9) + ca * Math.sin(side * 0.9);
      const q1 = [p[0] + bx * 0.06, p[1] + 0.05, p[2] + bz * 0.06], q2 = [p[0] + bx * 0.1, p[1] + 0.06 + rng() * 0.03, p[2] + bz * 0.1];
      tube(gb, [p, q1, q2], [0.018, 0.013, 0], 4, () => [PART.ARM, 0.3, k + b, f * 0.35]);
      sphere(gb, q2[0], q2[1], q2[2], 0.022 + rng() * 0.012, 3, 5, PART.ARM, [0, 1, 0], [1, 0.8, 1], 0);
    }
  }
  return gb.finish();
}

// plans built by buildFish have LOD -2 and the speck (-3); the others clamp both to -1
const NOT_FISH = new Set(['jelly', 'siphon', 'squid', 'octopus', 'seahorse', 'crab', 'lobster', 'isopod', 'seapig', 'dumbo', 'cassiopea']);
export const hasSpeck = (sp) => !NOT_FISH.has(sp.plan);
// Body plans added by modules under creatures/plans/ (each calls registerPlan; plans/index.js is imported by
// encounter.js). A registered plan has no LOD -2 / speck unless it says so: build(sp, lod) gets lod >= -1 then.
const PLAN_EXT = new Map();
export function registerPlan(name, build, { speck = false } = {}) { PLAN_EXT.set(name, build); if (!speck) NOT_FISH.add(name); }
export function buildSpecies(sp, lod = 0) {
  if (sp.model) return modelGeo(sp, hasSpeck(sp) ? lod : Math.max(lod, -1)); // (models.js)
  if (lod < -1 && !hasSpeck(sp)) lod = -1;
  const ext = PLAN_EXT.get(sp.plan);
  if (ext) return ext(sp, Math.max(lod, -3)); // (registered plans have no card: see hasCard)
  if (lod <= -4 && hasCard(sp)) return buildCard(sp);
  switch (sp.plan) {
    case 'jelly': return buildJelly(sp, lod);
    case 'siphon': return buildSiphonophore(sp);
    case 'squid': return buildSquid(sp, lod);
    case 'octopus': return buildOctopus(sp, lod);
    case 'seahorse': return buildSeahorse(sp, lod);
    case 'crab': return buildCrab(sp, lod);
    case 'lobster': return buildLobster(sp, lod);
    case 'isopod': return buildIsopod(sp, lod);
    case 'seapig': return buildSeaPig(sp, lod);
    case 'dumbo': return buildDumbo(sp, lod);
    case 'cassiopea': return buildCassiopea(sp, lod);
    default: return buildFish(sp, lod);
  }
}

// ---------- card (LOD -4): the impostor below the speck ----------
// Fish-like plans a few pixels long. Two four-point rings (the side and the top silhouette, at the body's fullest
// station and at the tail stock) closed at the nose and the tail, plus the caudal fin or flukes as one two-sided
// plate: 20 triangles against the speck's ~100. It is a closed body with smooth normals and the same aG parts, so
// the creature material draws it unchanged: colour, countershading, the tail beat, the spine bend and the flash
// that runs through a school. No eyes, no median or paired fins (under a pixel at this size). Rays have no caudal
// and their wings are body width: 16 triangles. Used by encounter.js (_lodTick, _bgLod) and by farschool.js.
export const hasCard = (sp) => hasSpeck(sp) && !PLAN_EXT.has(sp.plan) && !!sp.body;
export function buildCard(sp) {
  const gb = new GB(), B = sp.body, prof = bodyProfile(B), o = {}, q = [0, 0, 0];
  const parts = B.parts;
  const partOf = (t) => { if (parts) for (const [a, b, p] of parts) if (t >= a && t <= b) return p; return 0; };
  // the fullest station (depth, or width for rays) and one at the tail stock
  let tm = prof.tLast * 0.35, best = -1;
  for (let i = 3; i <= 12; i++) {
    const t = (prof.tLast * i) / 20;
    prof(t, o);
    const a = o.top + o.bot + o.wid;
    if (a > best) { best = a; tm = t; }
  }
  const T = [0, tm, tm + (prof.tLast - tm) * 0.64, prof.tLast], rings = [];
  for (let i = 0; i < 4; i++) {
    const t = T[i], z = 0.5 - t, part = partOf(t);
    prof(t, o);
    if (i === 0 || i === 3) { rings.push(new Array(4).fill(gb.v(0, o.yc, z, part, 0, 0, 0))); continue; }
    const ring = [];
    for (let j = 0; j < 4; j++) {
      section(o, (j / 4) * PI * 2, q);
      ring.push(gb.v(q[0], q[1], z, part, q[2], o.wid > 0 ? q[0] / o.wid : 0, 0));
    }
    rings.push(ring);
  }
  for (let i = 0; i < 3; i++) { // (winding as loft(); the end caps skip the degenerate half)
    const A = rings[i], R = rings[i + 1];
    for (let j = 0; j < 4; j++) {
      const j1 = (j + 1) % 4;
      if (i > 0) gb.tri(A[j], R[j], A[j1]);
      if (i < 2) gb.tri(A[j1], R[j], R[j1]);
    }
  }
  const C = (sp.fins || {}).caudal;
  if (C) { // one plate from the root to the lobe tips (a rounded tail keeps 70% of its length at the corners)
    const sh = CAUDAL[C.shape] || CAUDAL.forked;
    const te = prof.tEnd - (C.inset ?? 0.012);
    prof(te, o);
    const z0 = 0.5 - te, horiz = C.shape === 'fluke' || C.horiz;
    const hp = (horiz ? o.wid : Math.max(o.top, o.bot)) * sh.root * (C.root ?? 1);
    const ycc = o.yc + (C.lift ?? 0), tilt = C.tilt ?? 0, hMax = Math.max(...sh.H) * 0.7;
    fin(gb, {
      nU: 1, nW: 1, pn: horiz ? [0, 1, 0] : [1, 0, 0], part: PART.CAUDAL, vN: 0, thick: 0,
      root: (u) => (horiz ? [(u - 0.5) * 2 * hp, ycc, z0] : [0, ycc + (u - 0.5) * 2 * hp, z0]),
      dir: (u) => {
        const a = sh.a0 + (sh.a1 - sh.a0) * u + tilt;
        return horiz ? [Math.sin(a), 0, -Math.cos(a)] : [0, Math.sin(a), -Math.cos(a)];
      },
      H: (u) => C.size * Math.max(ctrl(sh.H, u), hMax),
    });
  }
  return gb.finish();
}
