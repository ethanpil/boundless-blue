// Christmas tree worms on reef coral heads; they pull into their tubes as the craft comes close.
//
// The reef already sets a tuft or two of worms on each bommie (features.js xmasWorms, placed by reef.js). This adds
// what a diver sees on a big coral head: single worms dotted all over it, each one a pair of spiral crowns in one
// strong colour, next to a neighbour in another. Every worm is its own item on the shared sway material; the retract
// is sway style 5 in materials.js (vertex shader, from the craft's position), and each template carries its own
// offset in aFx.y so neighbours do not move together. When the crowns are gone the tube mouths stay.
//
// The reef's own heads stand 3-6 m from the camera line, where a crown is a few pixels. So most chunks also get one
// worm bommie: a tower of massive coral (a T.reefTower template) that rises under the route until its summit passes
// 1.45-1.75 m below the lens (the low-prop rule: top at least 1.3 m under the path), crowded with worms and
// registered as a 'worm-bommie' POI so the camera looks down at it on the way in.
import { Builder, Batch, T, TAU, staged, groundOf, presence, budgetK, orient, rotY, rotZ, poi } from './core.js';
import { MAT } from './materials.js';
import { unit } from './units.js';
import { statWrap } from './nb_common.js';
import { mulberry32 } from '../noise.js';

// One crown: a ribbon winding up a stalk, widest at the base whorl, a point at the tip, each whorl drooping at its
// edge. Alternate radioles are lighter and darker, which reads as the feathering. own: the per-worm offset (-0.43..0.43).
function crownInto(b, H, Rb, turns, seg, hand, own, dep, ph) {
  const n = Math.max(6, Math.round(turns * seg));
  return b.grid(n, 1, (u, v, i, j, o) => {
    const th = ph + hand * u * turns * TAU, taper = 0.1 + 0.9 * Math.pow(1 - u, 0.75);
    const r = j ? Rb * taper : 0.0035;
    o[0] = Math.cos(th) * r; o[2] = Math.sin(th) * r;
    o[1] = H * (0.12 + 0.88 * u) - (j ? H * 0.11 * taper : 0);
    o[3] = o[4] = o[5] = (j ? 1.0 : 0.5) * (i & 1 ? 0.74 : 1.1);
    o[6] = dep; o[7] = 5 + own;
  });
}
// One worm: two crowns side by side, leaning apart (mirror spirals), and the mouth of its tube in the coral.
function worm(seed, lo) {
  const b = new Builder(), rng = mulberry32(seed * 131 + 7);
  const H = 0.05 + rng() * 0.022, Rb = H * (0.42 + rng() * 0.12), turns = lo ? 2.6 : 3.1 + rng() * 0.5, seg = lo ? 5 : 7;
  const own = (rng() - 0.5) * 0.86, dep = H * 1.6 + 0.02, gap = Rb * (0.62 + rng() * 0.2), lean = 0.16 + rng() * 0.14;
  for (const sd of [-1, 1]) {
    const v0 = crownInto(b, H * (sd < 0 ? 1 : 0.86 + rng() * 0.2), Rb, turns, seg, sd, own, dep, rng() * TAU);
    b.xform(v0, rotZ(-sd * lean), sd * gap, 0.004, 0);
  }
  const c = b.v(0, 0.012, 0, 0, 1, 0, 0.1, 0.1, 0.1, 0, 5), m = lo ? 4 : 6, r0 = gap + 0.007; // a low dark cone, never moves
  for (let i = 0; i < m; i++) { const a = (i / m) * TAU; b.v(Math.cos(a) * r0, -0.012, Math.sin(a) * r0 * 0.6, 0, 1, 0, 0.5, 0.5, 0.5, 0, 5); }
  for (let i = 0; i < m; i++) b.t(c, c + 1 + ((i + 1) % m), c + 1 + i);
  b.solid = false;
  return b.build();
}

// strong colours, as the worms look close up: orange, yellow, blue, white, red, pink
const COLS = [[1.2, 0.42, 0.06], [1.2, 0.88, 0.08], [0.12, 0.38, 1.25], [1.1, 1.06, 0.98], [1.25, 0.1, 0.08], [1.2, 0.34, 0.62]];
// the reef's massive heads and knolls (their support surface is the solid coral body); never dead framework rock
const HOSTS = new Set(['Massive Porites coral', 'Brain coral', 'Coral bommie', 'Corymbose Acropora', 'Turbinaria coral', 'Finger coral', 'Staghorn coral', 'Table coral']);
const REACH = 8.5;                                 // m from the route: further off a 6 cm crown is a pixel
const CAP = { low: 36, medium: 64 }, CAP_HI = 96;   // worms per chunk
let W_HI = null, W_LO = null;

// Up-facing points on the top surface of a support template, [x, y, z, nx, ny, nz] each, highest first, in template
// space: picked from its own triangles (by area), so a worm sits exactly on the coral with the true normal and no ray
// casts at placement. A few rays per candidate here drop points that another lobe of the same head covers and
// points on an edge or in a crease. Once per template.
const SPOTS = new WeakMap();
function spots(t) {
  let P = SPOTS.get(t);
  if (P) return P;
  const pos = t.pos, nor = t.nor, I = t.idx, nT = I.length / 3, cum = new Float32Array(nT), rng = mulberry32(t.vc * 31 + nT), out = [];
  let A = 0;
  for (let k = 0; k < nT; k++) {
    const a = I[k * 3] * 3, b = I[k * 3 + 1] * 3, c = I[k * 3 + 2] * 3;
    if (nor[a + 1] + nor[b + 1] + nor[c + 1] > 2.25) {
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      A += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) * 0.5;
    }
    cum[k] = A;
  }
  const tries = Math.max(120, Math.min(480, Math.round(A * 60)));
  for (let q = 0; q < tries && out.length < tries * 0.3 && A > 0; q++) {
    const r = rng() * A;
    let lo = 0, hi = nT - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
    const a = I[lo * 3] * 3, b = I[lo * 3 + 1] * 3, c = I[lo * 3 + 2] * 3;
    let u = rng(), v = rng();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w = 1 - u - v, x = pos[a] * w + pos[b] * u + pos[c] * v, y = pos[a + 1] * w + pos[b + 1] * u + pos[c + 1] * v, z = pos[a + 2] * w + pos[b + 2] * u + pos[c + 2] * v;
    if (t.rayDown(x, z) > y + 0.012) continue;
    const nx = nor[a] * w + nor[b] * u + nor[c] * v, ny = nor[a + 1] * w + nor[b + 1] * u + nor[c + 1] * v, nz = nor[a + 2] * w + nor[b + 2] * u + nor[c + 2] * v;
    let flat = ny > 0.7; // and no lobe edge, crease or rim under the worm's footprint
    for (let k = 0; k < 4 && flat; k++) {
      const ex = k === 0 ? 0.05 : k === 1 ? -0.05 : 0, ez = k === 2 ? 0.05 : k === 3 ? -0.05 : 0;
      flat = Math.abs(t.rayDown(x + ex, z + ez) - (y - (nx * ex + nz * ez) / ny)) < 0.03;
    }
    if (flat) out.push([x, y, z, nx, ny, nz]);
  }
  out.sort((p, q) => q[1] - p[1]);
  P = Float32Array.from(out.flat()); SPOTS.set(t, P);
  return P;
}

// The worm bommie: a coral tower under the route, its summit just below the lens. Returns its support or null.
function bommie(ctx, gnd, rng, st) {
  const pool = T.reefTower; // (its worms sit on this very shape: `raw` keeps the scans off it)
  if (!pool || !pool.length || rng() > 0.7) return null;
  for (let tries = 0; tries < 3; tries++) {
    const s = ctx.s0 + 8 + rng() * 48, t = pool[Math.floor(rng() * pool.length)], yaw = rng() * TAU;
    if (ctx.weightOf(s, 'reef') < 0.75) continue;
    const x = ctx.pathX(s) + (rng() < 0.5 ? -1 : 1) * (0.25 + rng() * 0.5);
    let y0 = gnd.floor(x, s), py = ctx.pathY(s);
    for (let k = 0; k < 4; k++) { const a = k * TAU / 4; y0 = Math.min(y0, gnd.floor(x + Math.cos(a) * 0.9, s + Math.sin(a) * 0.9)); py = Math.min(py, ctx.pathY(s + (k - 1.5) * 1.6)); }
    y0 -= 0.15;
    const sy = (py - (1.45 + rng() * 0.3) - y0) / t.maxY;
    if (sy < 0.85 || sy > 1.9) continue;                     // the route is too low or too high above the floor here
    const sx = Math.min(1.5, Math.max(1, sy)), k = 0.92 + rng() * 0.16;
    if (!st.add(t, x, y0, -(s - ctx.s0), rotY(yaw), sx, sy, sx, k, k, k)) return null;
    st.last.g = 1; st.last.raw = true;
    return gnd.addSupport(st.last, s);
  }
  return null;
}

function layout(ctx) {
  if (presence(ctx, 'reef') <= 0) return null;
  const gnd = groundOf(ctx), near = [];
  const rng = mulberry32((Math.round(ctx.s0 / 64) * 40503 + 977) | 0);
  const st = new Batch(MAT.static, 4000), b = new Batch(MAT.sway, 16000, 'near');
  const hero = bommie(ctx, gnd, rng, st);
  for (const sp of gnd.list) {
    const t = sp.it.tpl;
    if (!t.support || !HOSTS.has(t.label)) continue;
    const off = Math.abs(sp.x - ctx.pathX(sp.s));
    if (off < REACH) near.push([sp === hero ? -1 : off, sp]);
  }
  if (!near.length) return null;
  near.sort((p, q) => p[0] - q[0]); // the worm bommie, then the heads beside the route
  const pool = ctx.tier === 'low' ? W_LO : W_HI;
  let left = Math.round((CAP[ctx.tier] || CAP_HI) * budgetK(ctx, 'reef')), labels = 0;
  const at = new Float32Array(3 * 20);
  const one = (sp) => {
    const P = spots(sp.tpl), m = P.length / 6, top = sp === hero;
    if (!m) return;
    const rad = Math.sqrt(sp.r2) - 0.2, n = Math.min(left, top ? 14 + Math.floor(rng() * 5) : Math.min(12, Math.round((2 + rng() * 4) * Math.min(1.8, Math.max(0.6, rad)))));
    let put = 0;
    for (let k = 0, i = top ? 0 : Math.floor(rng() * m); k < m && put < n; k++, i = (i + (top ? 1 : 7)) % m) { // the bommie: from its summit down
      const o = i * 6, lx = P[o] * sp.sx, lz = P[o + 2] * sp.sz;
      const x = sp.x + sp.c * lx + sp.sn * lz, dz = -sp.sn * lx + sp.c * lz, s = sp.s - dz, y = sp.y + P[o + 1] * sp.sy;
      const n0 = P[o + 3] / sp.sx, n1 = P[o + 4] / sp.sy, n2 = P[o + 5] / sp.sz, l = Math.hypot(n0, n1, n2) || 1;
      if (n1 / l < 0.74) continue;                                   // the upper dome only: the retract runs straight down
      if (y < gnd.floor(x, s) + 0.06) continue;                      // the part of the head that the sand buries
      if (Math.abs(x - ctx.pathX(s)) < 0.9 && Math.abs(y - ctx.pathY(s)) < 0.9) continue;
      let ok = true;
      for (let j = 0; j < put && ok; j++) { const ex = at[j * 3] - x, ey = at[j * 3 + 1] - y, es = at[j * 3 + 2] - s; ok = ex * ex + ey * ey + es * es > 0.022; }
      if (!ok) continue;
      const sc = (top ? 1.75 : 1.3) + rng() * 0.8, col = COLS[Math.floor(rng() * COLS.length)], sh = 0.85 + rng() * 0.3;
      const R = orient((sp.c * n0 + sp.sn * n2) / l, n1 / l, (-sp.sn * n0 + sp.c * n2) / l, 1, rng() * TAU);
      if (!b.add(pool[Math.floor(rng() * pool.length)], x, y - 0.006, -(s - ctx.s0), R, sc, sc, sc, col[0] * sh, col[1] * sh, col[2] * sh, sc)) return;
      b.last.g = 1;
      at[put * 3] = x; at[put * 3 + 1] = y; at[put * 3 + 2] = s; put++;
    }
    left -= put;
    if (!put) return;
    let hi = 0;
    for (let j = 1; j < put; j++) if (at[j * 3 + 1] > at[hi * 3 + 1]) hi = j;
    if ((top || put >= 3) && labels < 5 && ctx.addLabel) { ctx.addLabel('Christmas tree worms', at[hi * 3], at[hi * 3 + 1] + 0.05, at[hi * 3 + 2]); labels++; }
    if (top && put >= 6) poi(ctx, 'worm-bommie', at[hi * 3], at[hi * 3 + 1] - 0.4, at[hi * 3 + 2], 1.5, { name: 'Christmas tree worms' });
  };
  const more = near.map((e) => () => { if (left > 0) one(e[1]); });
  return { batches: [st, b], more };
}

export function register(terrain, env) {
  unit('worms', function* () {
    W_HI = Array.from({ length: 12 }, (_, i) => worm(i + 1, false)); yield;
    W_LO = Array.from({ length: 8 }, (_, i) => worm(i + 31, true));
  });
  staged(layout, 6).forEach((p, i) => terrain.populators.push(statWrap('xworm' + i, p)));
}
