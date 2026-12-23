// Finer twins of the hero props beside the route (high and ultra only; low and medium unchanged).
//
// The camera passes a few metres from rocks, coral heads and rig legs, where a template's coarse triangles show as
// straight outlines and flat facets. Each merge pipeline (core.staged, nb_common.stagedNB, nb2_common.stagedNB2,
// nb4_common.stagedNB4) calls fineSplitAll(ctx, batches) after its spatial sort: the items whose placed box comes
// within FINE.R m of the route line are taken out of their batches' merges and built twice, in 32 m bins along the
// route (one per material, whatever batch they came from), as the ordinary (coarse) mesh and as a mesh of finer
// twins, both in a LOD whose distance is measured to the bin's box: the twins are drawn within FINE.D m of it, the
// coarse mesh beyond (and nothing beyond the batches' own 'near' / 'mid' distance). Registration (obstacles, labels,
// POIs, the gap audit) still reads the whole batches, so nothing about a placement changes but the triangles drawn
// near the camera.
//
// A twin (fineOf, cached on the template as t._fine; null when not worth one):
//   - an edge is split where the surface curves (the corners' normals 10-60 degrees apart) or where it is long
//     (creases and thin 5-6 sided branches are left alone), its midpoint on the curved patch through the corners and
//     their normals (PN triangles), so outlines round off the way the coarse normals already shade them; a triangle
//     with one, two or three split edges becomes two, three or four (no cracks: the rule is per edge);
//   - every vertex is then pushed in or out by up to 10 % of the template's mean edge, by value noise whose cells are
//     one coarse edge across (the lumps the coarse mesh could not hold), faded to nothing over the contact band, so
//     the seat is unchanged. Zero on average and small: dressing pressed 2 cm into a host (rig steel, rock faces)
//     neither sinks out of sight nor stands off it (pushed out only, by 14 %, the twins buried thin sponges). A
//     template of mostly flat faces (under 30 % of its edges curved: masonry, planks) gets no lumps;
//   - positions are keyed by place, not by vertex index (normals welded by position), so split seams stay closed;
//   - normals: the coarse normals interpolated, plus the change the displacement makes to the mesh's own normals
//     (authored shading such as creased faces survives); colour, aFx.x and the baked tone are interpolated, the
//     material mode (aFx.y) is never blended. The per-placement colour hash keeps the coarse vertex count (t.hv).
// Templates over FINE.maxSrc triangles, swaying or transparent batches, drapes, hung items and anything whose
// coarse edges are under FINE.minEdge m once placed keep their one mesh. FINE.cap bounds the twin triangles per chunk.
// Flags: ?fine=0 (off), ?fine=1 (on in every tier, for comparisons).
import * as THREE from 'three';
import { Batch, vn3, CHUNK, templateTone } from './core.js';
import { scanSplit } from './scans.js';

const QP = typeof location !== 'undefined' && location.search ? new URLSearchParams(location.search) : null;
const FLAG = QP ? QP.get('fine') : typeof process !== 'undefined' && process.env ? process.env.FINE ?? null : null; // (Node tools: FINE=0|1)
export const FINE = {
  R: 6,          // m: items whose box comes this close to the route line get a twin
  D: 12,         // m from the bin's box: twins drawn nearer, the coarse mesh beyond
  BIN: 32,       // m along the route per LOD bin
  maxSrc: 3000,  // largest template (triangles) that gets a twin (a twin costs about 1-2 ms per 1000)
  minEdge: 0.06, // m: placed mean edge under this: already fine enough
  amp: 0.1,      // displacement (+-), in mean coarse edges
  cap: { high: 90000, ultra: 160000, medium: 50000, low: 50000 }, // twin triangles per chunk
  hide: { near: 70, mid: 150 }, // core.LOD_DIST.high: the batch's own draw distance, when it has one
  stats: { twins: 0, twinMs: 0, items: 0, tris: 0, bins: 0 },
  log: null, // (debug: [label, twin tris, placed edge, route distance] per item)
};
export const fineOn = (tier) => (FLAG === '0' ? false : FLAG === '1' ? true : tier === 'high' || tier === 'ultra');

// mean edge length of a template (template units), cached
function edgeOf(t) {
  if (t._edge !== undefined) return t._edge;
  const P = t.pos, I = t.idx;
  let s = 0, n = 0;
  for (let k = 0; k < I.length; k += 3) for (let e = 0; e < 3; e++) {
    const a = I[k + e] * 3, b = I[k + (e + 1) % 3] * 3;
    s += Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]); n++;
  }
  return (t._edge = n ? s / n : 0);
}
const sstep = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };
// area-weighted normals of a mesh, by vertex index, into N (zeroed here)
function topoNormals(P, I, N) {
  N.fill(0);
  for (let k = 0; k < I.length; k += 3) {
    const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
    const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
    const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz;
  }
}
function norm(N, o) { const l = Math.sqrt(N[o] * N[o] + N[o + 1] * N[o + 1] + N[o + 2] * N[o + 2]) || 1; N[o] /= l; N[o + 1] /= l; N[o + 2] /= l; }

// the finer twin of template t (null when it gets none), cached on t
export function fineOf(t, tone) {
  if (t._fine !== undefined) return t._fine;
  const t0 = performance.now();
  const P = t.pos, N = t.nor, C = t.col, F = t.fx, I = t.idx, n0 = t.vc, nT = I.length / 3;
  // geometric normals welded by position: the PN curve and the push direction agree across split seams
  const W = new Float32Array(n0 * 3);
  topoNormals(P, I, W);
  // position keys: 1/1024 units, packed into one number while every coordinate is within +-63 units
  let big = false;
  for (let i = 0; i < P.length; i++) if (P[i] > 63 || P[i] < -63) { big = true; break; }
  const key = big ? (i) => Math.round(P[i * 3] * 1024) + ',' + Math.round(P[i * 3 + 1] * 1024) + ',' + Math.round(P[i * 3 + 2] * 1024)
    : (i) => ((Math.round(P[i * 3] * 1024) + 65536) * 131072 + Math.round(P[i * 3 + 1] * 1024) + 65536) * 131072 + Math.round(P[i * 3 + 2] * 1024) + 65536;
  const weld = new Map(), rep = new Int32Array(n0);
  for (let i = 0; i < n0; i++) {
    const k = key(i);
    let r = weld.get(k);
    if (r === undefined) { weld.set(k, (r = i)); }
    else { W[r * 3] += W[i * 3]; W[r * 3 + 1] += W[i * 3 + 1]; W[r * 3 + 2] += W[i * 3 + 2]; }
    rep[i] = r;
  }
  for (let i = 0; i < n0; i++) { const r = rep[i]; if (r === i) norm(W, i * 3); }
  for (let i = 0; i < n0; i++) { const r = rep[i]; if (r !== i) { W[i * 3] = W[r * 3]; W[i * 3 + 1] = W[r * 3 + 1]; W[i * 3 + 2] = W[r * 3 + 2]; } }
  // which edges split: where the surface curves (welded normals 10-60 degrees apart) and the edge is not tiny, or
  // where the edge is long (0.9 mean edges and more: the lumps need points to sit on, as along a rig leg, whose rings
  // are 0.75 m apart). Across a crease or round a thin 5-6 sided branch (60+ degrees) a split point would lie on the
  // straight edge. The rule reads only positions and welded normals, so the copies of a seam edge agree.
  // A template made mostly of flat faces (masonry, planks, hull plates: under 30 % of its edges curved) is not
  // natural rock or growth: it gets no lumps, and so no splits along its flat parts either.
  const edges = new Map(), ek = (a, b) => (a < b ? a * n0 + b : b * n0 + a), e0 = edgeOf(t), lMin2 = (0.35 * e0) ** 2, lLong2 = (0.9 * e0) ** 2;
  let nv = n0, nE = 0, nC = 0;
  for (let pass = 0; pass < 2; pass++) {
    const nat = nC >= 0.3 * nE;
    for (let k = 0; k < I.length; k += 3) for (let e = 0; e < 3; e++) {
      const a = I[k + e], b = I[k + (e + 1) % 3], g = ek(a, b);
      if (edges.has(g)) continue;
      const a3 = a * 3, b3 = b * 3, dx = P[b3] - P[a3], dy = P[b3 + 1] - P[a3 + 1], dz = P[b3 + 2] - P[a3 + 2];
      const c = W[a3] * W[b3] + W[a3 + 1] * W[b3 + 1] + W[a3 + 2] * W[b3 + 2], l2 = dx * dx + dy * dy + dz * dz;
      const curved = c > 0.5 && c < 0.985 && l2 > lMin2;
      if (pass === 0) { edges.set(g, 0); nE++; if (curved) nC++; continue; }
      edges.set(g, curved || (nat && c > 0.5 && l2 > lLong2) ? nv++ : -1);
    }
    if (pass === 0) edges.clear();
  }
  const natural = nC >= 0.3 * nE;
  if (nv - n0 < 0.15 * n0) return (t._fine = null); // under ~30 % more triangles: not worth a level of its own
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), fx = new Float32Array(nv * 2);
  const wn = new Float32Array(nv * 3), ton = new Float32Array(nv), A0 = tone, tri = [];
  pos.set(P); nor.set(N); col.set(C); fx.set(F); wn.set(W);
  for (let i = 0; i < n0; i++) ton[i] = A0 ? A0[i] : 1;
  const done = new Uint8Array(nv);
  const mid = (a, b) => {
    const m = edges.get(ek(a, b));
    if (m < 0 || done[m]) return m;
    done[m] = 1;
    const a3 = a * 3, b3 = b * 3, m3 = m * 3;
    const dx = P[b3] - P[a3], dy = P[b3 + 1] - P[a3 + 1], dz = P[b3 + 2] - P[a3 + 2];
    const wax = W[a3], way = W[a3 + 1], waz = W[a3 + 2], wbx = W[b3], wby = W[b3 + 1], wbz = W[b3 + 2];
    // PN: the midpoint of the cubic edge curve through both corners along their normals
    const w01 = dx * wax + dy * way + dz * waz, w10 = -(dx * wbx + dy * wby + dz * wbz);
    pos[m3] = (P[a3] + P[b3]) * 0.5 - (w01 * wax + w10 * wbx) * 0.125;
    pos[m3 + 1] = (P[a3 + 1] + P[b3 + 1]) * 0.5 - (w01 * way + w10 * wby) * 0.125;
    pos[m3 + 2] = (P[a3 + 2] + P[b3 + 2]) * 0.5 - (w01 * waz + w10 * wbz) * 0.125;
    nor[m3] = N[a3] + N[b3]; nor[m3 + 1] = N[a3 + 1] + N[b3 + 1]; nor[m3 + 2] = N[a3 + 2] + N[b3 + 2]; norm(nor, m3);
    wn[m3] = wax + wbx; wn[m3 + 1] = way + wby; wn[m3 + 2] = waz + wbz; norm(wn, m3);
    col[m3] = (C[a3] + C[b3]) * 0.5; col[m3 + 1] = (C[a3 + 1] + C[b3 + 1]) * 0.5; col[m3 + 2] = (C[a3 + 2] + C[b3 + 2]) * 0.5;
    fx[m * 2] = (F[a * 2] + F[b * 2]) * 0.5;
    fx[m * 2 + 1] = F[(a < b ? a : b) * 2 + 1]; // a mode, never a blend of two
    ton[m] = (ton[a] + ton[b]) * 0.5;
    return m;
  };
  const d2 = (p, q) => { const x = pos[p * 3] - pos[q * 3], y = pos[p * 3 + 1] - pos[q * 3 + 1], z = pos[p * 3 + 2] - pos[q * 3 + 2]; return x * x + y * y + z * z; };
  for (let k = 0; k < I.length; k += 3) {
    let a = I[k], b = I[k + 1], c = I[k + 2], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    const ns = (ab >= 0) + (bc >= 0) + (ca >= 0);
    if (ns === 0) tri.push(a, b, c);
    else if (ns === 3) tri.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    else {
      // rotate (keeping the winding) so that edge a-b is split and, with two splits, b-c too
      for (let r = 0; r < 3 && !(ab >= 0 && (ns === 1 || bc >= 0)); r++) { const ta = a; a = b; b = c; c = ta; const tm = ab; ab = bc; bc = ca; ca = tm; }
      if (ns === 1) tri.push(a, ab, c, ab, b, c);
      else { // ab and bc split: a corner triangle and the quad a, ab, bc, c cut along its shorter diagonal
        tri.push(ab, b, bc);
        if (d2(a, bc) <= d2(ab, c)) tri.push(a, ab, bc, a, bc, c); else tri.push(a, ab, c, ab, bc, c);
      }
    }
  }
  const idx = Uint32Array.from(tri);
  // lumps, faded over the contact band; then the shading follows the change in the mesh normals
  const T0 = new Float32Array(nv * 3), T1 = new Float32Array(nv * 3);
  topoNormals(pos, idx, T0);
  for (let i = 0; i < nv * 3; i += 3) norm(T0, i);
  const e = e0, amp = natural ? FINE.amp * e : 0, f = 1 / Math.max(1e-4, e), y0 = t.minY + Math.max(0.02, t.band || 0), y1 = y0 + 1.5 * e;
  const sd = ((nT * 7919) ^ (n0 * 104729)) & 0xffff;
  for (let i = 0; i < nv; i++) {
    const o = i * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2];
    const d = amp * vn3(x * f + 0.37, y * f + 0.71, z * f + 0.13, sd) * sstep(y0, y1, y);
    pos[o] += wn[o] * d; pos[o + 1] += wn[o + 1] * d; pos[o + 2] += wn[o + 2] * d;
  }
  topoNormals(pos, idx, T1);
  for (let i = 0; i < nv * 3; i += 3) {
    norm(T1, i);
    nor[i] += T1[i] - T0[i]; nor[i + 1] += T1[i + 1] - T0[i + 1]; nor[i + 2] += T1[i + 2] - T0[i + 2];
    norm(nor, i);
  }
  const tw = Object.create(t); // everything else (box, band, labels, obstacles, flags) is the coarse template's
  tw.pos = pos; tw.nor = nor; tw.col = col; tw.fx = fx; tw.idx = idx; tw.vc = nv; tw.tris = idx.length / 3;
  tw._tone = ton; tw.hv = t.hv || n0; tw._fine = null; tw._geo = null; tw._rb = null; tw._ff = null; tw.fineTwin = true;
  FINE.stats.twins++; FINE.stats.twinMs += performance.now() - t0;
  return (t._fine = tw);
}

// ---------------------------------------------------------------- route table and per-chunk budget
const CH = new WeakMap();
function chunkState(ctx) {
  let c = CH.get(ctx.group);
  if (!c) {
    const a = ctx.s0 - 24, n = CHUNK + 49, X = new Float32Array(n), Y = new Float32Array(n);
    for (let i = 0; i < n; i++) { X[i] = ctx.pathX(a + i); Y[i] = ctx.pathY(a + i); }
    c = { a, n, X, Y, left: FINE.cap[ctx.tier] ?? FINE.cap.high };
    CH.set(ctx.group, c);
  }
  return c;
}
function routeAt(c, s, out) {
  const u = Math.max(0, Math.min(c.n - 1.001, s - c.a)), k = u | 0, f = u - k;
  out[0] = c.X[k] + (c.X[k + 1] - c.X[k]) * f; out[1] = c.Y[k] + (c.Y[k + 1] - c.Y[k]) * f;
}
const _r = [0, 0];

// Split a layout's batches for the chunk: null (nothing near the route, or not this tier), or { far, jobs }: far maps
// a batch to its merge view without the near items (an Object.create(b) with its own items / vc / ic; batches not in
// it merge as they are), jobs are objects with build(): twin steps (returning null), then the LOD bins. Batches of
// one material share their bins (one draw call per bin, not per batch).
// The scanned corals (scans.js, every tier) leave the merge first; what they leave of a batch goes on here.
export function fineSplitAll(ctx, batches) {
  const S = scanSplit(ctx, batches), F = fineSplit(ctx, S ? batches.map((b) => S.far.get(b) || b) : batches);
  if (!S) return F;
  if (F) for (const b of batches) { const v = S.far.get(b) || b, w = F.far.get(v); if (w) S.far.set(b, w); }
  if (F) S.jobs.push(...F.jobs);
  return S;
}
function fineSplit(ctx, batches) {
  if (!fineOn(ctx.tier) || !batches) return null;
  const c = chunkState(ctx);
  if (c.left <= 0) return null;
  const s0 = ctx.s0, R = FINE.R, cand = [];
  for (const b of batches) {
    if (!(b instanceof Batch) || b.soft || b.noFine || !b.mat || b.mat.transparent || b.mat.side === THREE.DoubleSide) continue;
    const its = b.items;
    for (let i = 0; i < its.length; i++) {
      const it = its[i], t = it.tpl;
      if (!t || t._fine === null || t.drape || it.drape || it.hang || t.noFine || t.fineTwin || t.tris < 12 || t.tris > FINE.maxSrc) continue;
      const k = Math.max(it.sx, it.sy, it.sz);
      // quick reject on the origin and a generous reach
      const reach = Math.max(t.r || 0, Math.abs(t.maxY), Math.abs(t.minY)) * k * 1.8 + R;
      routeAt(c, s0 - it.z, _r);
      if (Math.abs(it.x - _r[0]) > reach || Math.abs(it.y - _r[1]) > reach) continue;
      if (edgeOf(t) * k < FINE.minEdge) continue;
      // the placed box (the template box's corners), grown for a per-placement lean
      const B = t.box, M = it.R;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let q = 0; q < 8; q++) {
        const px = B[q & 1 ? 3 : 0] * it.sx, py = B[q & 2 ? 4 : 1] * it.sy, pz = B[q & 4 ? 5 : 2] * it.sz;
        const x = M[0] * px + M[1] * py + M[2] * pz + it.x, y = M[3] * px + M[4] * py + M[5] * pz + it.y, z = M[6] * px + M[7] * py + M[8] * pz + it.z;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      if (it.df) { const g = 0.15 * (y1 - y0); x0 -= g; x1 += g; z0 -= g; z1 += g; }
      let best = Infinity;
      for (let j = 0; j < 3; j++) {
        routeAt(c, s0 - (j === 0 ? z0 : j === 1 ? (z0 + z1) / 2 : z1), _r);
        const dx = Math.max(x0 - _r[0], 0, _r[0] - x1), dy = Math.max(y0 - _r[1], 0, _r[1] - y1), d = Math.hypot(dx, dy);
        if (d < best) best = d;
      }
      if (best < R) cand.push({ b, i, d: best, it, box: [x0, y0, z0, x1, y1, z1] });
    }
  }
  if (!cand.length) return null;
  cand.sort((p, q) => p.d - q.d);
  // nearest first, within the chunk's budget of twin triangles; grouped by material (and draw order, shadow flag)
  const groups = new Map(), take = new Map(), need = new Set();
  for (const e of cand) {
    const t = e.it.tpl, tt = t._fine ? t._fine.tris : t.tris * 3; // (a twin not yet made: about 3x)
    if (tt > c.left) continue;
    c.left -= tt;
    let tk = take.get(e.b);
    if (!tk) take.set(e.b, (tk = new Uint8Array(e.b.items.length)));
    tk[e.i] = 1;
    const b = e.b, gk = b.mat.uuid + '|' + (b.order || 0) + '|' + (b.noCast ? 1 : 0);
    let G = groups.get(gk);
    if (!G) groups.set(gk, (G = { mat: b.mat, order: b.order || 0, noCast: !!b.noCast, pad: 0, lod: 'near', bins: new Map() }));
    G.pad = Math.max(G.pad, b.pad ?? 1);
    if (!b.lod) G.lod = null; else if (b.lod === 'mid' && G.lod) G.lod = 'mid'; // the farthest draw distance of its batches
    const bi = Math.max(0, Math.min(CHUNK / FINE.BIN - 1, Math.floor(-(e.box[2] + e.box[5]) / 2 / FINE.BIN)));
    let L = G.bins.get(bi);
    if (!L) G.bins.set(bi, (L = []));
    L.push(e);
    if (t._fine === undefined) need.add(t);
    FINE.stats.items++; FINE.stats.tris += tt;
    if (FINE.log) FINE.log.push([t.label || '?', tt, +(edgeOf(t) * Math.max(e.it.sx, e.it.sy, e.it.sz)).toFixed(3), +e.d.toFixed(1)]);
  }
  if (!take.size) return null;
  const far = new Map();
  for (const [b, tk] of take) {
    const v = Object.create(b), its = b.items;
    v.items = []; v.vc = 0; v.ic = 0;
    for (let i = 0; i < its.length; i++) if (!tk[i]) { const it = its[i]; v.items.push(it); v.vc += it.tpl.vc; v.ic += it.tpl.idx.length; }
    far.set(b, v);
  }
  const jobs = [];
  // twins first: steps that take templates from a shared queue for ~2 ms each (about 1.5 us per source triangle is
  // planned; a bin makes whatever twin is still missing itself)
  const q = [...need];
  let est = 0;
  for (const t of q) est += t.tris * 0.0015;
  for (let k = Math.ceil(est / 2); k > 0; k--) jobs.push({ build() {
    const t0 = performance.now();
    while (q.length && performance.now() - t0 < 2) { const t = q.shift(); if (t._fine === undefined) fineOf(t, toneOf(t)); }
    return null;
  } });
  // the bins, cut so that one bin's twins stay under ~12k vertices (a merge of ~2 ms)
  for (const G of groups.values()) for (const L of [...G.bins.keys()].sort((p, q) => p - q).map((k) => G.bins.get(k))) {
    let part = [], pv = 0;
    for (const e of L) {
      const v = e.it.tpl._fine ? e.it.tpl._fine.vc : e.it.tpl.vc * 3;
      if (part.length && pv + v > 12000) { jobs.push(binJob(ctx, G, part)); part = []; pv = 0; }
      part.push(e); pv += v;
    }
    if (part.length) jobs.push(binJob(ctx, G, part));
  }
  FINE.stats.bins += jobs.length - Math.ceil(est / 2);
  return { far, jobs };
}
// the coarse template's baked tone, interpolated onto the twin (unlit materials ignore it: tintItem's tone flag)
const toneOf = (t) => templateTone(t);

// A LOD whose distance is measured to its bin's box (relative to its position), not to a point: a 32 m bin turns
// fine as the camera comes within FINE.D m of any of it.
const _c = new THREE.Vector3(), _o = new THREE.Vector3();
class BinLOD extends THREE.LOD {
  constructor(box) { super(); this.box = box; }
  update(camera) {
    const L = this.levels;
    if (L.length < 2) return;
    _c.setFromMatrixPosition(camera.matrixWorld); _o.setFromMatrixPosition(this.matrixWorld);
    const B = this.box, x = _c.x - _o.x, y = _c.y - _o.y, z = _c.z - _o.z;
    const dx = Math.max(B[0] - x, 0, x - B[3]), dy = Math.max(B[1] - y, 0, y - B[4]), dz = Math.max(B[2] - z, 0, z - B[5]);
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / camera.zoom;
    L[0].object.visible = true;
    let i = 1;
    for (; i < L.length; i++) {
      let ld = L[i].distance;
      if (L[i].object.visible) ld -= ld * L[i].hysteresis;
      if (d >= ld) { L[i - 1].object.visible = false; L[i].object.visible = true; } else break;
    }
    this._currentLevel = i - 1;
    for (; i < L.length; i++) L[i].object.visible = false;
  }
}

function binJob(ctx, G, L) {
  return { build() { return binLod(ctx, G, L); } };
}
function viewOf(G, items) {
  const v = new Batch(G.mat, Infinity, null);
  v.items = items; v.vc = 0; v.ic = 0;
  for (const it of items) { v.vc += it.tpl.vc; v.ic += it.tpl.idx.length; }
  return v;
}
function binLod(ctx, G, L) {
  const items = L.map((e) => e.it);
  let nTw = 0;
  const fItems = items.map((it) => { const tw = fineOf(it.tpl, toneOf(it.tpl)); if (tw) nTw++; return tw ? { ...it, tpl: tw } : it; });
  const coarse = viewOf(G, items).build(0, 1, G.pad);
  if (!coarse) return null;
  if (G.noCast) coarse.userData.noCast = true;
  if (G.order) coarse.renderOrder = G.order;
  if (!nTw) { // none of these turned out worth a twin: the plain mesh, as its batches would have built it
    if (G.lod) coarse.userData.lod = G.lod;
    return coarse;
  }
  const fine = viewOf(G, fItems).build(0, 1, G.pad);
  if (G.noCast) fine.userData.noCast = true;
  if (G.order) fine.renderOrder = G.order;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const e of L) { const B = e.box; x0 = Math.min(x0, B[0]); y0 = Math.min(y0, B[1]); z0 = Math.min(z0, B[2]); x1 = Math.max(x1, B[3]); y1 = Math.max(y1, B[4]); z1 = Math.max(z1, B[5]); }
  const ax = (x0 + x1) / 2, ay = (y0 + y1) / 2, az = (z0 + z1) / 2;
  const lod = new BinLOD([x0 - ax, y0 - ay, z0 - az, x1 - ax, y1 - ay, z1 - az]);
  lod.position.set(ax, ay, az); lod.updateMatrix(); lod.matrixAutoUpdate = false;
  for (const m of [fine, coarse]) { m.position.set(-ax, -ay, -az); m.updateMatrix(); }
  fine.userData.fineTwin = true; // far field and macro scans read the coarse level only
  lod.addLevel(fine, 0, 0.1); lod.addLevel(coarse, FINE.D, 0.1);
  const hide = G.lod && FINE.hide[G.lod];
  if (hide) lod.addLevel(new THREE.Object3D(), hide);
  if (G.lod) lod.userData.lod = G.lod;
  lod.userData.itemR = coarse.userData.itemR;
  lod.userData.items = L.map((e) => ({ b: e.box, n: e.it.tpl.label || '' })); // (debug: close-up tools)
  lod.geometry = { dispose() { fine.geometry.dispose(); coarse.geometry.dispose(); } }; // (the pipelines dispose part.geometry)
  return lod;
}
