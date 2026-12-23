// Turns a CC0 model (GLB) into the two or three small files the site loads: models/<name>.bin (all detail levels, gzip)
// and models/<size>/<name>-c.webp / -n.webp (colour; slope in red and green, roughness in blue).
//   cd tools/models && npm install && node convert.mjs <folder with the GLBs> [name ...]
// What to convert, and how, is in list.mjs; the file format is read by src/creatures/models.js.
import { packHinge } from '../../src/creatures/hinge.js';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { MeshoptSimplifier as MS } from 'meshoptimizer';
import sharp from 'sharp';
import { LIST } from './list.mjs';

const OUT = fileURLToPath(new URL('../../models/', import.meta.url));
const P = { BODY: 0, MEDIAN: 1, PAIRED: 2, CAUDAL: 3, FLIPPER: 7, ARM: 6 };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- GLB (no compression) ----------
export function readGLB(file) {
  const b = fs.readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB: ' + file);
  const jl = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = b.subarray(28 + jl);
  const view = (i) => { const v = J.bufferViews[i]; return bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength); };
  const acc = (i) => {
    const a = J.accessors[i], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], v = J.bufferViews[a.bufferView], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
    const o = new T(a.count * n), sz = T.BYTES_PER_ELEMENT, st = v.byteStride || sz * n, base = (v.byteOffset || 0) + (a.byteOffset || 0);
    const get = { 5126: 'readFloatLE', 5125: 'readUInt32LE', 5123: 'readUInt16LE', 5121: 'readUInt8' }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) o[k * n + c] = bin[get](base + k * st + c * sz);
    return o;
  };
  const pos = [], nor = [], uv = [], idx = [];
  let mat = null;
  const walk = (ni, M) => {
    const N = J.nodes[ni], L = new THREE.Matrix4();
    if (N.matrix) L.fromArray(N.matrix); else L.compose(new THREE.Vector3(...(N.translation || [0, 0, 0])), new THREE.Quaternion(...(N.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(N.scale || [1, 1, 1])));
    L.premultiply(M);
    if (N.mesh !== undefined) for (const pr of J.meshes[N.mesh].primitives) {
      const p = acc(pr.attributes.POSITION), n = acc(pr.attributes.NORMAL), u = pr.attributes.TEXCOORD_0 !== undefined ? acc(pr.attributes.TEXCOORD_0) : new Float32Array(p.length / 3 * 2), b0 = pos.length / 3, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(L);
      for (let k = 0; k < p.length; k += 3) { v.fromArray(p, k).applyMatrix4(L); pos.push(v.x, v.y, v.z); v.fromArray(n, k).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); }
      for (const x of u) uv.push(x);
      for (const i of acc(pr.indices)) idx.push(b0 + i);
      if (pr.material !== undefined) mat ??= J.materials[pr.material];
    }
    for (const c of N.children || []) walk(c, L);
  };
  for (const n of J.scenes[J.scene || 0].nodes) walk(n, new THREE.Matrix4());
  const img = (t) => (t ? view(J.images[J.textures[t.index].source].bufferView) : null), pb = mat?.pbrMetallicRoughness || {};
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: Float32Array.from(uv), idx: Uint32Array.from(idx), color: img(pb.baseColorTexture), rough: img(pb.metallicRoughnessTexture), normal: img(mat?.normalTexture) };
}

// ---------- shape: straighten, scale to the unit body the engine uses (nose at z = +0.5) ----------
const NZ = 48;
function slices(pos, use) { // per z slice: the box of the vertices for which use(v) holds
  let z0 = 1e9, z1 = -1e9;
  for (let i = 2; i < pos.length; i += 3) { z0 = Math.min(z0, pos[i]); z1 = Math.max(z1, pos[i]); }
  const S = Array.from({ length: NZ }, () => ({ x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, n: 0 }));
  for (let v = 0; v < pos.length / 3; v++) {
    if (use && !use(v)) continue;
    const s = S[clamp(Math.floor((pos[v * 3 + 2] - z0) / (z1 - z0) * NZ), 0, NZ - 1)], x = pos[v * 3], y = pos[v * 3 + 1];
    s.n++; s.x0 = Math.min(s.x0, x); s.x1 = Math.max(s.x1, x); s.y0 = Math.min(s.y0, y); s.y1 = Math.max(s.y1, y);
  }
  let last = null; // (an empty slice takes its neighbour's box)
  for (const s of S) if (s.n) last ??= s;
  for (let k = 0; k < NZ; k++) if (S[k].n) last = S[k]; else S[k] = { ...last };
  const at = (z) => { const f = clamp((z - z0) / (z1 - z0) * NZ - 0.5, 0, NZ - 1.001), k = Math.floor(f), t = f - k, A = S[k], B = S[k + 1]; const o = {}; for (const c of ['x0', 'x1', 'y0', 'y1']) o[c] = A[c] + (B[c] - A[c]) * t; return o; };
  return { S, z0, z1, at };
}
function polyfit(X, Y, W, d) { // weighted least squares
  const n = d + 1, A = Array.from({ length: n }, () => new Float64Array(n + 1));
  for (let i = 0; i < X.length; i++) for (let r = 0; r < n; r++) { for (let c = 0; c < n; c++) A[r][c] += W[i] * X[i] ** (r + c); A[r][n] += W[i] * Y[i] * X[i] ** r; }
  for (let i = 0; i < n; i++) { let p = i; for (let r = i; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c <= n; c++) A[r][c] -= f * A[i][c]; } }
  return A.map((r, i) => r[n] / r[i]);
}
// The spine's centre line over z (x, and y for spec.straightY), taken out: each cross-section is moved back to the axis and turned with it.
function straighten(m, deg, axis, thick) {
  const { pos, nor } = m, s = slices(pos, (v) => thick[v] > m.tMed * 0.6), X = [], Y = [], W = [];
  s.S.forEach((b, k) => { X.push(k / NZ - 0.5); Y.push(axis ? (b.y0 + b.y1) / 2 : (b.x0 + b.x1) / 2); W.push(b.n ? 1 : 0); });
  const c = polyfit(X, Y, W, deg), L = s.z1 - s.z0;
  const f = (u) => c.reduce((a, k, i) => a + k * u ** i, 0), df = (u) => c.reduce((a, k, i) => a + (i ? i * k * u ** (i - 1) : 0), 0) / L;
  const N = 400, zs = new Float64Array(N + 1); // arc length along the centre line: the straightened animal keeps its length
  for (let i = 1; i <= N; i++) zs[i] = zs[i - 1] + Math.hypot(1, df((i - 0.5) / N - 0.5)) * L / N;
  for (let v = 0; v < pos.length / 3; v++) {
    let u = clamp((pos[v * 3 + 2] - s.z0) / L - 0.5, -0.5, 0.5);
    for (let it = 0; it < 4; it++) { const th = Math.atan(df(u)), o = pos[v * 3 + axis] - f(u), z = pos[v * 3 + 2] - (s.z0 + (u + 0.5) * L); u = clamp(u + (z * Math.cos(th) + o * Math.sin(th)) / L * 0.8, -0.5, 0.5); }
    const th = Math.atan(df(u)), cs = Math.cos(th), sn = Math.sin(th), o = pos[v * 3 + axis] - f(u), z = pos[v * 3 + 2] - (s.z0 + (u + 0.5) * L);
    const q = clamp((u + 0.5) * N, 0, N - 1e-6), k = Math.floor(q);
    pos[v * 3 + axis] = o * cs - z * sn; pos[v * 3 + 2] = zs[k] + (zs[k + 1] - zs[k]) * (q - k) + z * cs + o * sn;
    const a = nor[v * 3 + axis], b = nor[v * 3 + 2]; nor[v * 3 + axis] = a * cs - b * sn; nor[v * 3 + 2] = b * cs + a * sn;
  }
}
// The same for an animal that sits up: `pts` ([z, y] in lengths of the file's box, tail first) is its spine, which is laid straight
// along z. axis 0: a spine seen from above ([z, x], x from the box's left side).
function unbend(m, pts, axis, rigid) { // rigid(z, a): what goes with the head as it is (a walrus's tusks hang nearer the chest)
  const { pos, nor } = m, b = measure(m), lo = b.min.toArray(), L = b.max.z - b.min.z, K = 160;
  const cv = new THREE.CatmullRomCurve3(pts.map(([z, a]) => new THREE.Vector3(z, a, 0)), false, 'centripetal'), C = [], T = [], S = [0];
  for (let i = 0; i <= K; i++) { C.push(cv.getPoint(i / K)); T.push(cv.getTangent(i / K)); if (i) S.push(S[i - 1] + C[i].distanceTo(C[i - 1])); }
  const at = (A, f, k) => { const i = Math.min(K - 1, Math.floor(f)), t = f - i; return A[i][k] + (A[i + 1][k] - A[i][k]) * t; };
  for (let v = 0; v < pos.length / 3; v++) {
    const z = (pos[v * 3 + 2] - lo[2]) / L, a = (pos[v * 3 + axis] - lo[axis]) / L; let d0 = 1e9, w = 0, f = 0;
    for (const c of C) d0 = Math.min(d0, (c.x - z) ** 2 + (c.y - a) ** 2);
    for (let i = 0; i <= K; i++) { const e = Math.exp(-((C[i].x - z) ** 2 + (C[i].y - a) ** 2 - d0) / 0.004); w += e; f += e * i; } // (a soft nearest point: no folds inside a bend)
    f = rigid?.(z, a) ? K * 0.93 : f / w;
    let tx = at(T, f, 'x'), ty = at(T, f, 'y'); const l = Math.hypot(tx, ty); tx /= l; ty /= l;
    const dz = z - at(C, f, 'x'), da = a - at(C, f, 'y'), i = Math.min(K - 1, Math.floor(f)), s = S[i] + (S[i + 1] - S[i]) * (f - i);
    pos[v * 3 + 2] = (s + dz * tx + da * ty) * L; pos[v * 3 + axis] = (da * tx - dz * ty) * L;
    const nz = nor[v * 3 + 2], na = nor[v * 3 + axis]; nor[v * 3 + 2] = nz * tx + na * ty; nor[v * 3 + axis] = na * tx - nz * ty;
  }
}
// Limbs turned about their root into a swimming pose (unit coordinates): x the root, z/y the box they are in, yaw swings the tip
// back, roll lifts it, pitch turns the blade; grow: longer; soft: how far from the root the turn is complete.
function pose(m, L) {
  const { pos, nor } = m, e = new THREE.Euler(), q = new THREE.Quaternion(), I = new THREE.Quaternion(), p = new THREE.Vector3(), D = Math.PI / 180;
  for (const l of L) for (let v = 0; v < pos.length / 3; v++) {
    const sx = pos[v * 3] < 0 ? -1 : 1, x = pos[v * 3] * sx, y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    if (x < l.x || z < l.z[0] || z > l.z[1] || (l.y && (y < l.y[0] || y > l.y[1]))) continue;
    const w = smooth(0, l.soft ?? 0.05, x - l.x);
    q.slerpQuaternions(I, new THREE.Quaternion().setFromEuler(e.set((l.pitch || 0) * D, (l.yaw || 0) * D, (l.roll || 0) * D, 'ZYX')), w);
    p.set(x - l.at[0], y - l.at[1], z - l.at[2]).applyQuaternion(q).multiplyScalar(1 + ((l.grow || 1) - 1) * w);
    pos[v * 3] = (p.x + l.at[0]) * sx; pos[v * 3 + 1] = p.y + l.at[1]; pos[v * 3 + 2] = p.z + l.at[2];
    p.set(nor[v * 3] * sx, nor[v * 3 + 1], nor[v * 3 + 2]).applyQuaternion(q); nor[v * 3] = p.x * sx; nor[v * 3 + 1] = p.y; nor[v * 3 + 2] = p.z;
  }
}
// A fin the scan lacks (the seahorse's, whose beating drives it): a small fan on the back between two heights, both faces.
// Its skin is a spot of the body beside its root.
function backFin(m, { y, z, h }) {
  const nU = 7, nW = 3, P0 = [], N0 = [], T0 = [], G = [], I = [], base = m.pos.length / 3;
  let b = 0, bd = 1e9; for (let v = 0; v < base; v++) { const d = Math.hypot(m.pos[v * 3 + 1] - (y[0] + y[1]) / 2, m.pos[v * 3 + 2] - (z[0] + z[1]) / 2); if (d < bd) { bd = d; b = v; } }
  for (const s of [1, -1]) {
    const o = base + P0.length / 3;
    for (let i = 0; i <= nU; i++) for (let k = 0; k <= nW; k++) {
      const u = i / nU, w = k / nW, H = h * Math.pow(Math.sin(Math.PI * (0.12 + 0.8 * u)), 0.6), a = 0.35 - 0.9 * u;
      P0.push(s * 0.003 * (1 - w), y[0] + (y[1] - y[0]) * u + Math.sin(a) * H * w, z[0] + (z[1] - z[0]) * u - Math.cos(a) * H * w + 0.012 * (1 - w)); N0.push(s, 0, 0); T0.push(m.uv[b * 2], m.uv[b * 2 + 1]); G.push(u, w);
    }
    for (let i = 0; i < nU; i++) for (let k = 0; k < nW; k++) { const q = o + i * (nW + 1) + k, r = q + nW + 1; if (s < 0) I.push(q, q + 1, r, q + 1, r + 1, r); else I.push(q, r, q + 1, q + 1, r, r + 1); }
  }
  const cat = (T, a, c) => { const e = new T(a.length + c.length); e.set(a); e.set(c, a.length); return e; };
  m.pos = cat(Float32Array, m.pos, P0); m.nor = cat(Float32Array, m.nor, N0); m.uv = cat(Float32Array, m.uv, T0); m.idx = cat(Uint32Array, m.idx, I);
  m.thick = cat(Float32Array, m.thick, new Float32Array(P0.length / 3).fill(0.01)); m.fin0 = base; m.finG = G; m.at = null;
}
// Wall thickness at every vertex (a ray inward): fins are thin, the body is not.
function thickness(m) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.pos.slice(), 3)); g.setIndex(new THREE.BufferAttribute(m.idx.slice(), 1));
  const bvh = new MeshBVH(g), ray = new THREE.Ray(), nv = m.pos.length / 3, t = new Float32Array(nv);
  for (let v = 0; v < nv; v++) {
    ray.direction.fromArray(m.nor, v * 3).negate().normalize();
    ray.origin.fromArray(m.pos, v * 3).addScaledVector(ray.direction, 1e-4 * m.size);
    const h = bvh.raycastFirst(ray, THREE.DoubleSide);
    t[v] = h ? h.distance : m.size;
  }
  // the median of the neighbours takes out rays that slip through an edge
  const nb = Array.from({ length: nv }, () => []);
  for (let i = 0; i < m.idx.length; i += 3) for (let k = 0; k < 3; k++) nb[m.idx[i + k]].push(m.idx[i + (k + 1) % 3], m.idx[i + (k + 2) % 3]);
  for (let it = 0; it < 2; it++) { const o = t.slice(); for (let v = 0; v < nv; v++) { const a = nb[v].map((j) => o[j]); a.push(o[v]); a.sort((x, y) => x - y); t[v] = a[a.length >> 1]; } }
  return t;
}
const measure = (m) => { const b = new THREE.Box3().setFromArray(m.pos); m.box = b; m.size = b.getSize(new THREE.Vector3()).length(); return b; };

// The first vertex at the same place, for every vertex (a skin's seams split the mesh there).
function seams(m) {
  if (m.at && m.atPos === m.pos[0]) return m.at;
  const id = new Map(), at = new Int32Array(m.pos.length / 3);
  for (let v = 0; v < at.length; v++) { const k = [0, 1, 2].map((c) => Math.round(m.pos[v * 3 + c] * 1e4)).join(); if (!id.has(k)) id.set(k, v); at[v] = id.get(k); }
  m.atPos = m.pos[0]; return (m.at = at);
}
// Pieces of the skin that hang together: comps(m, mask)[v] = one number per piece of the vertices in the mask, -1 outside.
// Arms and legs: every piece of the skin outside the ellipse r = [x, z] about [0, c] and not `body(x, y, z)`. aG.z: a number of
// its own (len: 1; rest: the part everything else becomes)
// (rings: 0..7 round the body; pairs: +-1.. from the front back, by side, feelers from 10), aG.w: 0 at the body to 1
// at the tip, measured along the limb.
function limbs(m, { r, c = 0, body, pairs, feelers, still, split, len = 1, rest, min = 0.02 }) {
  const { pos, g } = m, nv = pos.length / 3, at = seams(m), X = (v) => pos[v * 3], Y = (v) => pos[v * 3 + 1], Z = (v) => pos[v * 3 + 2];
  const out = (v, f) => Math.hypot(X(v) / r[0], (Z(v) - c) / r[1]) > f && !body?.(X(v), Y(v), Z(v)), id = comps(m, Array.from({ length: nv }, (_, v) => (out(v, split || 1) ? 1 : 0)));
  if (split) { // arms joined by a web: told apart farther out, then each point between belongs to the arm in its direction
    const A = new Map(); for (let v = 0; v < nv; v++) if (id[v] >= 0) { const a = A.get(id[v]) || A.set(id[v], [0, 0, 0]).get(id[v]); a[0] += X(v); a[1] += Z(v) - c; a[2]++; }
    const B = [...A].filter(([, a]) => a[2] > nv * min).map(([k, a]) => [k, Math.atan2(a[0], a[1])]);
    for (let v = 0; v < nv; v++) if (id[v] < 0 && out(v, 1)) { const t = Math.atan2(X(v), Z(v) - c); let b = 9; for (const [k, a] of B) { const d = Math.abs(Math.atan2(Math.sin(a - t), Math.cos(a - t))); if (d < b) { b = d; id[v] = k; } } }
  }
  const N = Array.from({ length: nv }, () => null), link = (a, b) => { (N[a] ||= []).push(b); };
  for (let i = 0; i < m.idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = at[m.idx[i + k]], b = at[m.idx[i + (k + 1) % 3]]; link(a, b); link(b, a); }
  const L = new Map(); for (let v = 0; v < nv; v++) if (id[v] >= 0) { const l = L.get(id[v]) || L.set(id[v], { v: [], x: 0, z: 0 }).get(id[v]); l.v.push(v); l.x += X(v); l.z += Z(v); }
  const all = [...L.entries()].filter(([, l]) => l.v.length > nv * min), D = new Float32Array(nv).fill(1e9);
  for (const [k, l] of all) {
    let q = [...new Set(l.v.map((v) => at[v]))].filter((v) => N[v]?.some((w) => id[w] !== k)); l.root = q.length; for (const v of q) D[v] = 0;
    if (!q.length) { const v = l.v.reduce((a, b) => (Math.hypot(X(a), Z(a) - c) < Math.hypot(X(b), Z(b) - c) ? a : b)); D[at[v]] = 0; q = [at[v]]; } // (a shell of its own, such as a leg pushed into the body)
    while (q.length) { const n = new Set(); for (const v of q) for (const w of N[v] || []) if (id[w] === k) { const d = D[v] + Math.hypot(X(v) - X(w), Y(v) - Y(w), Z(v) - Z(w)); if (d < D[w] - 1e-6) { D[w] = d; n.add(w); } } q = [...n]; }
    l.max = 0; for (const v of l.v) if (D[at[v]] < 1e8) l.max = Math.max(l.max, D[at[v]]);
    l.x /= l.v.length; l.z = l.z / l.v.length - c; l.a = Math.atan2(l.x, l.z);
  }
  const S = all.map(([, l]) => l).sort((a, b) => a.a - b.a); S.forEach((l, i) => { l.id = i; });
  if (pairs) for (const sd of [-1, 1]) S.filter((l) => l.x * sd > 0).sort((a, b) => b.z - a.z).forEach((l, i) => { l.id = sd * (i + 1); if (feelers?.(l.x, l.z + c, l.max)) l.id = 10 + (sd > 0 ? 0.5 : 0) + i * 0.1; });
  for (const l of S) { if (still?.(l.x, l.z + c)) continue; for (const v of l.v) { g.part[v] = P.ARM; g.gz[v] = l.id / 8; g.gw[v] = clamp(D[at[v]] / l.max, 0, 1) * len; } } // (/ 8: models.js decode() undoes it)
  if (rest) for (let v = 0; v < nv; v++) if (g.part[v] === P.BODY) g.part[v] = rest;
  console.log('  limbs', S.map((l) => `${l.id}: ${l.x.toFixed(2)},${(l.z + c).toFixed(2)} len ${l.max.toFixed(2)}`).join(' | '));
}
function comps(m, mask) {
  const nv = mask.length, at = seams(m), up = Int32Array.from(at, (_, v) => v);
  const root = (v) => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; };
  const on = new Uint8Array(nv); for (let v = 0; v < nv; v++) if (mask[v]) on[at[v]] = 1; // (copies of a vertex along a seam count as one)
  for (let i = 0; i < m.idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = at[m.idx[i + k]], b = at[m.idx[i + (k + 1) % 3]]; if (on[a] && on[b]) up[root(a)] = root(b); }
  return at.map((a, v) => (mask[v] ? root(a) : -1));
}
// Which vertex belongs to a fin, a flipper or the tail, and how far out it is: the engine's swimming motion reads this (see aG in
// src/creatures/build.js). Fins are pieces of skin much thinner than the body beside them.
//   spec.flip: 'auto' the largest pair of side fins ahead of the tail beats about its root; or boxes [{ x, z: [a, b], y? }]
function parts(m, spec) {
  const { pos } = m, nv = pos.length / 3, thin = spec.thin ?? 0.03, part = new Uint8Array(nv), gz = new Float32Array(nv), gw = new Float32Array(nv), mask = new Uint8Array(nv);
  const t = m.thick, b0 = slices(pos), slot = (v) => clamp(Math.floor((pos[v * 3 + 2] - b0.z0) / (b0.z1 - b0.z0) * NZ), 0, NZ - 1), T = Array.from({ length: NZ }, () => []);
  for (let v = 0; v < nv; v++) T[slot(v)].push(t[v]);
  const p85 = T.map((a) => a.sort((x, y) => x - y)[Math.floor(a.length * 0.85)] || 0), plain = spec.type === 'static' || spec.type === 'ray';
  const lim = p85.map((_, k) => Math.max(thin, (spec.rel ?? 0.33) * Math.max(p85[k], p85[Math.max(0, k - 1)] * 0.7, p85[Math.min(NZ - 1, k + 1)] * 0.7)));
  for (let v = 0; v < nv; v++) mask[v] = !plain && !spec.nofin && pos[v * 3 + 2] < (spec.head ?? 0.4) && t[v] < lim[slot(v)] ? 1 : 0;
  { const at = seams(m); for (let v = 0; v < nv; v++) if (mask[v]) mask[at[v]] = 1; for (let v = 0; v < nv; v++) mask[v] = mask[at[v]]; } // (both sides of a seam alike)
  let core = slices(pos, (v) => !mask[v]);
  // the tail stock: the lowest cross-section of the rear part
  let zc = spec.tail;
  if (zc === undefined && !plain) {
    let best = 1e9;
    for (let k = 0; k < NZ; k++) { const z = core.z0 + (k + 0.5) / NZ * (core.z1 - core.z0), s = core.S[k]; if (z > -0.18 || z < core.z0 + 0.08) continue; const h = s.y1 - s.y0 + (spec.type === 'whale' ? s.x1 - s.x0 : 0); if (h < best) { best = h; zc = z; } }
  }
  if (Array.isArray(spec.flip)) for (let v = 0; v < nv; v++) for (const f of spec.flip) { const y = pos[v * 3 + 1], z = pos[v * 3 + 2]; if (Math.abs(pos[v * 3]) > f.x && z > f.z[0] && z < f.z[1] && (!f.y || y > f.y[0] && y < f.y[1])) mask[v] = 2; }
  // the pieces: small ones (lips, gill slits, whiskers) are body, the others side fins or median fins
  const box2 = mask.map((x) => (x === 2 ? 1 : 0)), one = comps(m, mask.map((x) => (x === 1 ? 1 : 0))), two = comps(m, box2), C = new Map();
  for (let v = 0; v < nv; v++) {
    const id = mask[v] === 2 ? two[v] : one[v]; if (id < 0) continue;
    const c = C.get(id) || C.set(id, { id, n: 0, back: 0, x: 0, z: 0, lo: [9, 9, 9], hi: [-9, -9, -9], box: mask[v] === 2 }).get(id);
    c.n++; if (zc !== undefined && pos[v * 3 + 2] < zc) c.back++; c.x += pos[v * 3]; c.z += pos[v * 3 + 2]; for (let k = 0; k < 3; k++) { c.lo[k] = Math.min(c.lo[k], pos[v * 3 + k]); c.hi[k] = Math.max(c.hi[k], pos[v * 3 + k]); }
  }
  for (const c of C.values()) { c.x /= c.n; c.z /= c.n; c.size = Math.hypot(...c.lo.map((l, k) => c.hi[k] - l)); c.p = spec.type !== 'fish' && c.back > c.n * 0.2 ? P.CAUDAL : c.size < (spec.small ?? 0.045) ? P.BODY : Math.abs(c.x) > 0.012 ? P.PAIRED : P.MEDIAN; }
  if (spec.flip) for (const sd of [-1, 1]) {
    let best = null; for (const c of C.values()) if (c.x * sd > 0.012 && c.p !== P.CAUDAL && c.z > Math.max(-0.2, zc + 0.05) && (spec.flip === 'auto' || c.box) && (!best || c.size > best.size)) best = c;
    if (best) best.p = P.FLIPPER; else console.log('  no flipper on side', sd);
  }
  for (const c of C.values()) if ((c.box || spec.shell) && c.p !== P.FLIPPER && c.p !== P.CAUDAL) c.p = P.BODY; // (shell: the rim of a turtle's shell is thin as well)
  const of = (v) => C.get(mask[v] === 2 ? two[v] : one[v]);
  for (let v = 0; v < nv; v++) if (mask[v]) part[v] = of(v).p;
  { // bits of body inside a fin (its thicker leading edge, a shell of its own such as a claw) go with the fin
    const rest = comps(m, part.map((p) => (p === P.BODY ? 1 : 0))), N = new Map(), touch = new Map();
    for (let v = 0; v < nv; v++) if (rest[v] >= 0) N.set(rest[v], (N.get(rest[v]) || 0) + 1);
    for (let i = 0; i < m.idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = m.idx[i + k], b = m.idx[i + (k + 1) % 3]; if (rest[a] >= 0 && mask[b] && part[b] !== P.BODY) touch.set(rest[a], b); if (rest[b] >= 0 && mask[a] && part[a] !== P.BODY) touch.set(rest[b], a); }
    for (let v = 0; v < nv; v++) if (rest[v] >= 0 && touch.has(rest[v]) && N.get(rest[v]) < nv * 0.06) { const w = touch.get(rest[v]); part[v] = part[w]; mask[v] = mask[w]; one[v] = one[w]; two[v] = two[w]; }
  }
  for (let v = 0; v < nv; v++) if (zc !== undefined && (pos[v * 3 + 2] < zc || part[v] === P.CAUDAL) && part[v] !== P.FLIPPER) { part[v] = P.CAUDAL; gw[v] = clamp((zc - pos[v * 3 + 2]) / (zc - core.z0), 0, 1); }
  // the side fins' hinges (aG.z: where each meets the body, hinge.js): the shader strokes a fin about it
  if (!plain) { const S = new Map(); for (let i = 0; i < m.idx.length; i += 3) { const q = [m.idx[i], m.idx[i + 1], m.idx[i + 2]]; if (q.some((v) => part[v] === P.PAIRED) && q.some((v) => part[v] !== P.PAIRED)) for (const v of q) if (part[v] === P.PAIRED) { const k = mask[v] === 2 ? two[v] : one[v], s = S.get(k) || S.set(k, [0, 0, 0, 0, 0, 0]).get(k); s[0]++; s[1] += pos[v * 3]; s[2] += pos[v * 3 + 1]; } }
    const kOf = (v) => (mask[v] === 2 ? two[v] : one[v]);
    for (let v = 0; v < nv; v++) { const s = part[v] === P.PAIRED && S.get(kOf(v)); if (s) { const x = pos[v * 3] - s[1] / s[0], y = pos[v * 3 + 1] - s[2] / s[0]; if (Math.hypot(x, y) > Math.hypot(s[3], s[4])) { s[3] = x; s[4] = y; } } }
    // (pelvic: rooted low and hanging more than it stands out)
    for (let v = 0; v < nv; v++) if (part[v] === P.PAIRED) { const s = S.get(kOf(v)); gz[v] = ((s ? packHinge(s[1] / s[0], s[2] / s[0], -s[4] > Math.abs(s[3]) && Math.abs(s[1] / s[0]) < 0.05) : packHinge(pos[v * 3] * 0.6, pos[v * 3 + 1])) - 32768) / 32767 * 2; } }
  // a flipper's hinge: the middle of the ring where it meets the body (aG.z = +-x, aG.w = y), the same on both sides
  const R = [0, 0, 0];
  for (let i = 0; i < m.idx.length; i += 3) { const q = [m.idx[i], m.idx[i + 1], m.idx[i + 2]]; if (q.some((v) => part[v] === P.FLIPPER) && q.some((v) => part[v] !== P.FLIPPER)) for (const v of q) if (part[v] === P.FLIPPER) { R[0]++; R[1] += Math.abs(pos[v * 3]); R[2] += pos[v * 3 + 1]; } }
  if (process.env.DBG && spec.flip) console.log('  hinge', (R[1] / R[0]).toFixed(3), (R[2] / R[0]).toFixed(3), [...C.values()].filter((c) => c.p === P.FLIPPER).map((c) => 'z ' + c.lo[2].toFixed(2) + '..' + c.hi[2].toFixed(2) + ' n' + c.n).join(' | '));
  for (let v = 0; v < nv; v++) if (part[v] === P.FLIPPER) { gz[v] = Math.sign(of(v).x) * R[1] / Math.max(1, R[0]); gw[v] = R[2] / Math.max(1, R[0]); }
  core = slices(pos, (v) => part[v] === P.BODY);
  const body = [];
  for (let v = 0; v < nv; v++) if (part[v] === P.BODY) {
    body.push(v);
    const c = core.at(pos[v * 3 + 2]), yc = (c.y0 + c.y1) / 2, h = Math.max(1e-3, (c.y1 - c.y0) / 2);
    gw[v] = spec.type === 'ray' ? clamp(m.nor[v * 3 + 1] * 2.5, -1, 1) : clamp((pos[v * 3 + 1] - yc) / h, -1, 1); // (a ray: its upper or under side) the height on the body, for skin patterns drawn on the model
  }
  // fins: the distance from the body (0 at the root, 1 at the tip of the largest fin of its kind)
  const cell = 0.03, H = new Map(), key = (a, b, c) => a + ',' + b + ',' + c;
  for (const v of body) { const k = key(Math.round(pos[v * 3] / cell), Math.round(pos[v * 3 + 1] / cell), Math.round(pos[v * 3 + 2] / cell)); if (!H.has(k)) H.set(k, []); H.get(k).push(v); }
  const near = (v) => { const a = Math.round(pos[v * 3] / cell), b = Math.round(pos[v * 3 + 1] / cell), c = Math.round(pos[v * 3 + 2] / cell); let d = 1e9;
    for (let r = 0; r < 14; r++) { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) { if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue; for (const w of H.get(key(a + i, b + j, c + k)) || []) d = Math.min(d, Math.hypot(pos[w * 3] - pos[v * 3], pos[w * 3 + 1] - pos[v * 3 + 1], pos[w * 3 + 2] - pos[v * 3 + 2])); } if (d <= r * cell) break; }
    return d; };
  const D = new Float32Array(nv), max = {};
  for (let v = 0; v < nv; v++) if (part[v] === P.PAIRED || part[v] === P.MEDIAN) { D[v] = near(v); max[part[v]] = Math.max(max[part[v]] || 0.02, D[v]); }
  for (let v = 0; v < nv; v++) if (part[v] === P.PAIRED || part[v] === P.MEDIAN) { gw[v] = clamp(D[v] / Math.max(0.06, max[part[v]]), 0, 1); if (part[v] === P.MEDIAN) gz[v] = clamp(0.5 - pos[v * 3 + 2], 0, 1); }
  if (spec.sail) { const [z0, z1, y0, y1] = spec.sail; for (let v = 0; v < nv; v++) { const z = pos[v * 3 + 2], r = y0 + (y1 - y0) * (z - z0) / (z1 - z0); if (z > z0 && z < z1 && pos[v * 3 + 1] > r) { part[v] = P.MEDIAN; gz[v] = 1.5 + r; gw[v] = clamp((pos[v * 3 + 1] - r) / 0.2, 0, 1); } } }
  if (spec.glow) for (let v = 0; v < nv; v++) if (Math.hypot(pos[v * 3 + 2] - spec.glow[0], pos[v * 3 + 1] - spec.glow[1]) < spec.glow[2]) { part[v] = 5; gz[v] = 0; gw[v] = 2; }
  if (spec.hind) { // hind flippers (seals with ears, turtles): aG.z = +-1 by side, aG.w = 0 at the root to 1 at the tip; the rest of the rear is body
    const { x, z: [z1, z0], y } = spec.hind, at = [0, 0, 0];
    for (let v = 0; v < nv; v++) {
      const X = Math.abs(pos[v * 3]), Y = pos[v * 3 + 1], Z = pos[v * 3 + 2], on = Z < z0 && X > x && (!y || Y < y);
      if (on) { part[v] = P.CAUDAL; gz[v] = Math.sign(pos[v * 3]); gw[v] = smooth(0, 1, clamp((z0 - Z) / (z0 - z1), 0, 1)) * smooth(0, 0.03, X - x); } // (eased in: no crease at the root)
      else if (part[v] === P.CAUDAL) { part[v] = P.BODY; gz[v] = 0; gw[v] = 0; }
    }
  }
  if (spec.fins) for (let v = 0; v < nv; v++) for (const f of spec.fins) { const r = f.reach(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); if (r > 0) { part[v] = f.part; gw[v] = clamp(r, 0, 1); gz[v] = f.gz ? f.gz(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]) : 0; } }
  const count = {}; for (const p of part) count[p] = (count[p] || 0) + 1;
  return { part, gz, gw, count, zc };
}

// ---------- detail levels ----------
// The finer levels keep the uv. A skin cut into many patches cannot be simplified far that way (the seams stay), so past
// that point a level is welded and carries the skin's colour at its vertices instead (col).
function level(m, tris, w = 1) {
  const target = tris * 3;
  if (m.idx.length <= target) return emit(m, m.idx, false);
  const nv = m.pos.length / 3, A = new Float32Array(nv * 5);
  for (let v = 0; v < nv; v++) { for (let k = 0; k < 3; k++) A[v * 5 + k] = m.nor[v * 3 + k]; A[v * 5 + 3] = m.uv[v * 2]; A[v * 5 + 4] = m.uv[v * 2 + 1]; }
  let [idx] = MS.simplifyWithAttributes(m.idx, m.pos, 3, A, 5, [0.35 * w, 0.35 * w, 0.35 * w, 0.6 * w, 0.6 * w], null, target, 1, []);
  if (idx.length <= target * 1.1) return emit(m, idx, false);
  const o = weld(m), n = o.pos.length / 3, B = new Float32Array(n * 6);
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { B[v * 6 + k] = o.nor[v * 3 + k]; B[v * 6 + 3 + k] = o.col[v * 3 + k] / 255; }
  [idx] = MS.simplifyWithAttributes(o.idx, o.pos, 3, B, 6, [0.3 * w, 0.3 * w, 0.3 * w, 0.25, 0.25, 0.25], null, target, 1, []);
  if (idx.length > target * 1.3) { const j = MS.simplifySloppy(idx, o.pos, 3, null, target, 1); if (j[0].length) [idx] = j; }
  return emit(o, idx, true);
}
// one vertex per position: normals and colours averaged, the part that reaches furthest wins
function weld(m) {
  if (m.welded) return m.welded;
  const id = new Map(), at = [], o = { pos: [], nor: [], col: [], n: [], g: { part: [], gz: [], gw: [] } };
  for (let v = 0; v < m.pos.length / 3; v++) {
    const k = [0, 1, 2].map((c) => Math.round(m.pos[v * 3 + c] * 2e4)).join();
    let j = id.get(k);
    if (j === undefined) { j = o.n.length; id.set(k, j); o.n.push(0); for (const a of [o.nor, o.col]) a.push(0, 0, 0); for (let c = 0; c < 3; c++) o.pos.push(m.pos[v * 3 + c]); o.g.part.push(m.g.part[v]); o.g.gz.push(m.g.gz[v]); o.g.gw.push(m.g.gw[v]); }
    at.push(j); o.n[j]++;
    const x = Math.min(m.px - 1, Math.floor((m.uv[v * 2] % 1) * m.px)), y = Math.min(m.px - 1, Math.floor((m.uv[v * 2 + 1] % 1) * m.px));
    for (let c = 0; c < 3; c++) { o.nor[j * 3 + c] += m.nor[v * 3 + c]; o.col[j * 3 + c] += m.skin[(y * m.px + x) * 3 + c]; }
  }
  for (let j = 0; j < o.n.length; j++) { const l = Math.hypot(o.nor[j * 3], o.nor[j * 3 + 1], o.nor[j * 3 + 2]) || 1; for (let c = 0; c < 3; c++) { o.nor[j * 3 + c] /= l; o.col[j * 3 + c] /= o.n[j]; } }
  const idx = [];
  for (let i = 0; i < m.idx.length; i += 3) { const a = at[m.idx[i]], b = at[m.idx[i + 1]], c = at[m.idx[i + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  o.pos = Float32Array.from(o.pos); o.idx = Uint32Array.from(idx);
  return (m.welded = o);
}
function emit(m, idx, col) {
  // one vertex per part it is used in: a triangle with any fin corner belongs to the fin (its body corners have no reach, and a hinge out at 1.9: they do not move)
  const map = new Map(), V = [], I = [], g = m.g;
  for (let i = 0; i < idx.length; i += 3) {
    let p = 0, z = 0;
    for (let k = 0; k < 3; k++) { const v = idx[i + k]; if (g.part[v] > p) { p = g.part[v]; z = g.gz[v]; } }
    for (let k = 0; k < 3; k++) {
      const v = idx[i + k], own = g.part[v] === p, kk = v * 16 + p; let j = map.get(kk);
      if (j === undefined) { j = V.length; map.set(kk, j); V.push({ v, p, z: own ? g.gz[v] : p === P.FLIPPER ? Math.sign(z) * 1.9 : g.gz[v], w: own ? g.gw[v] : 0 }); }
      I.push(j);
    }
  }
  return { V, I, m, col };
}
function pack(levels, meta) {
  const bufs = [], info = [];
  for (const { V, I, m, col } of levels) {
    const n = V.length; if (n > 65535) throw new Error('too many vertices');
    const pos = new Int16Array(n * 3), nor = new Int8Array(n * 4), uv = new Uint16Array(n * 2), g = new Int16Array(n * 2);
    V.forEach((q, i) => {
      for (let k = 0; k < 3; k++) { pos[i * 3 + k] = Math.round(clamp(m.pos[q.v * 3 + k] / 2, -1, 1) * 32767); nor[i * 4 + k] = Math.round(m.nor[q.v * 3 + k] * 127); }
      nor[i * 4 + 3] = q.p;
      if (col) { const c = [0, 1, 2].map((k) => Math.round(clamp(m.col[q.v * 3 + k], 0, 255))); uv[i * 2] = c[0] * 16 + (c[1] >> 4); uv[i * 2 + 1] = (c[1] & 15) * 256 + c[2]; } // (24 bits in the same 2 x 12)
      else for (let k = 0; k < 2; k++) uv[i * 2 + k] = Math.round(clamp(m.uv[q.v * 2 + k], 0, 1) * 4095);
      g[i * 2] = Math.round(clamp(q.z / 2, -1, 1) * 32767); g[i * 2 + 1] = Math.round(clamp(q.w / 2, -1, 1) * 32767);
    });
    const id = Uint16Array.from(I);
    info.push([n, I.length / 3, col ? 1 : 0]);
    for (const a of [pos, nor, uv, g, id]) { bufs.push(Buffer.from(a.buffer)); const r = a.byteLength % 4; if (r) bufs.push(Buffer.alloc(4 - r)); }
  }
  let js = JSON.stringify({ ...meta, lods: info }); js += ' '.repeat((4 - (js.length % 4)) % 4);
  const h = Buffer.alloc(8); h.write('BBM1', 0, 'latin1'); h.writeUInt32LE(js.length, 4);
  return zlib.gzipSync(Buffer.concat([h, Buffer.from(js, 'latin1'), ...bufs]), { level: 9 });
}
// The pixels no triangle uses take the colour of the nearest ones that are used, or they bleed in along the seams.
function fillGaps(px, W, m) {
  const on = new Uint8Array(W * W), uv = src2(m), q = [];
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [uv(m.idx[i + k], 0) * W - 0.5, uv(m.idx[i + k], 1) * W - 0.5]), d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(d) < 1e-9) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))); y <= Math.min(W - 1, Math.max(a[1], b[1], c[1])); y++) for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))); x <= Math.min(W - 1, Math.max(a[0], b[0], c[0])); x++) {
      const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d;
      if (u >= 0 && v >= 0 && u + v <= 1) on[y * W + x] = 1;
    }
  }
  // (the outermost used pixels are mixed with the background already: they are filled from inside as well)
  const in2 = on.slice(); for (let y = 1; y < W - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (on[i] && !(on[i - 1] && on[i + 1] && on[i - W] && on[i + W])) in2[i] = 0; }
  for (let i = 0; i < W * W; i++) if (in2[i]) q.push(i);
  for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * W && !in2[j]) { in2[j] = 1; for (let k = 0; k < 3; k++) px[j * 3 + k] = px[i * 3 + k]; q.push(j); } }
  return px;
}
const src2 = (m) => (v, k) => m.uv[v * 2 + k] - Math.floor(m.uv[v * 2 + k] === 1 ? 0 : m.uv[v * 2 + k]);
async function textures(src, name, spec, dir) {
  const gm = await sharp(src.normal).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let r = src.rough ? await sharp(src.rough).removeAlpha().resize(gm.info.width, gm.info.height).raw().toBuffer() : null;
  const W = gm.info.width, N = Buffer.from(gm.data), C = fillGaps(await sharp(src.color).removeAlpha().resize(W, W).raw().toBuffer(), W, src); for (let i = 0; i < N.length; i += 3) N[i + 2] = r ? r[i + 1] : 170;
  fillGaps(N, W, src);
  const kb = [];
  for (const px of spec.sizes || [512, 1024]) {
    const d = path.join(dir, String(px)); fs.mkdirSync(d, { recursive: true });
    let c = sharp(C, { raw: { width: W, height: W, channels: 3 } });
    if (spec.level) c = c.linear(spec.level[0], spec.level[1] || 0);
    if (spec.sat) c = c.modulate({ saturation: spec.sat });
    await c.resize(px, px).webp({ quality: 82, smartSubsample: true, effort: 6 }).toFile(path.join(d, name + '-c.webp'));
    await sharp(N, { raw: gm.info }).resize(px, px).webp({ quality: 80, smartSubsample: true, effort: 6 }).toFile(path.join(d, name + '-n.webp'));
    kb.push(px + ': ' + ['-c', '-n'].map((s) => Math.round(fs.statSync(path.join(d, name + s + '.webp')).size / 1024)).join('+') + ' KB');
  }
  return kb.join(', ');
}

export async function convert(name, spec, srcDir, { tex = true } = {}) {
  await MS.ready;
  const src = readGLB(path.join(srcDir, spec.src + '.glb')), m = { ...src };
  if (spec.rot) { const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...spec.rot.map((d) => d * Math.PI / 180))), v = new THREE.Vector3(); for (const a of [m.pos, m.nor]) for (let i = 0; i < a.length; i += 3) v.fromArray(a, i).applyMatrix4(e).toArray(a, i); }
  measure(m); m.thick = thickness(m); m.tMed = m.thick.slice().sort()[m.thick.length >> 1];
  if (spec.spine) unbend(m, spec.spine, 1, spec.rigid);
  if (spec.spineX) unbend(m, spec.spineX, 0);
  if (spec.straight) straighten(m, spec.straight, 0, m.thick);
  if (spec.straightY) straighten(m, spec.straightY, 1, m.thick);
  const b = measure(m), fit = spec.box || [-0.44, 0.5]; // where the tail's and the nose's ends go
  let k = spec.span ? spec.span / (b.max.x - b.min.x) : (fit[1] - fit[0]) / (b.max.z - b.min.z);
  const mid = slices(m.pos, (v) => m.thick[v] > m.tMed * 0.6).at(b.max.z - (b.max.z - b.min.z) * 0.35);
  const cx = spec.straight || spec.asym ? (mid.x0 + mid.x1) / 2 : (b.min.x + b.max.x) / 2, cy = spec.floor ? b.min.y : (mid.y0 + mid.y1) / 2, kz = spec.stretch || 1;
  for (let v = 0; v < m.pos.length; v += 3) { m.pos[v] = (m.pos[v] - cx) * k; m.pos[v + 1] = (m.pos[v + 1] - cy) * k + (spec.lift || 0); m.pos[v + 2] = fit[1] + (m.pos[v + 2] - b.max.z) * k * kz; }
  for (let v = 0; v < m.thick.length; v++) m.thick[v] *= k;
  if (spec.girth) for (let v = 0; v < m.pos.length; v += 3) { const g = typeof spec.girth === 'function' ? spec.girth(m.pos[v + 2]) : spec.girth; m.pos[v] *= g[0] ?? g; m.pos[v + 1] *= g[1] ?? g; }
  if (spec.pose) { pose(m, spec.pose); const c = measure(m), g = (fit[1] - fit[0]) / (c.max.z - c.min.z); for (let v = 0; v < m.pos.length; v += 3) { m.pos[v] *= g; m.pos[v + 1] *= g; m.pos[v + 2] = fit[1] + (m.pos[v + 2] - c.max.z) * g; } for (let v = 0; v < m.thick.length; v++) m.thick[v] *= g; }
  spec.warp?.(m);
  if (spec.dorsal) backFin(m, spec.dorsal);
  m.g = parts(m, spec);
  if (m.fin0) for (let v = m.fin0; v < m.pos.length / 3; v++) { m.g.part[v] = P.MEDIAN; m.g.gz[v] = m.finG[(v - m.fin0) * 2]; m.g.gw[v] = m.finG[(v - m.fin0) * 2 + 1]; }
  if (spec.limbs) limbs(m, spec.limbs);
  { // the skin, softened, for the vertex colours of the coarse levels
    let c = sharp(src.color).removeAlpha();
    if (spec.level) c = c.linear(spec.level[0], spec.level[1] || 0);
    if (spec.sat) c = c.modulate({ saturation: spec.sat });
    m.px = 256; m.skin = await c.resize(256, 256).blur(1).raw().toBuffer();
  }
  const T = spec.tris || [7000, 2600, 950, 380, 130, 60], levels = T.map((t) => level(m, t, spec.w));
  const nb = measure(m), meta = { name, det: spec.det ?? (T[1] > 1800 ? 2 : T[1] > 700 ? 1 : 0), src: spec.src, box: [...nb.min.toArray(), ...nb.max.toArray()].map((x) => +x.toFixed(3)) };
  if (spec.eye) meta.eye = eye(m, spec.eye);
  if (process.env.DBG) { const c = slices(m.pos, (v) => m.g.part[v] === 0); console.log('half width at z:', [0.45, 0.35, 0.25, 0.15, 0.05, -0.05, -0.15, -0.25, -0.35].map((z) => { const b = c.at(z); return z + ' ' + Math.max(-b.x0, b.x1).toFixed(2); }).join('  ')); }
  const bin = pack(levels.slice(1), meta), hi = pack(levels.slice(0, 1), { name }); // (the finest level is for high and ultra only: a file of its own)
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(OUT + name + '.bin', bin); fs.writeFileSync(OUT + name + '-hi.bin', hi);
  const kb = tex ? await textures(src, name, spec, OUT) : '';
  console.log(name.padEnd(18), 'tris', levels.map((l) => l.I.length / 3 + (l.col ? 'c' : '')).join('/'), 'bin', Math.round(bin.length / 1024) + '+' + Math.round(hi.length / 1024) + ' KB', kb, 'box', meta.box.join(' '), 'parts', JSON.stringify(m.g.count), 'tail', m.g.zc?.toFixed(2));
}
// Where the skin's painted eye is: a dark round spot in a lighter ring on the side of the head ([z, y]: near there; true: anywhere on
// the head). For relatives in their own colours, which get eyes of glass there (models.js eyes()).
function eye(m, at) {
  const nv = m.pos.length / 3, R = at[2] || 0.022, L = new Float32Array(nv), H = [];
  for (let v = 0; v < nv; v++) { const x = Math.min(255, Math.floor(m.uv[v * 2] % 1 * 256)), y = Math.min(255, Math.floor(m.uv[v * 2 + 1] % 1 * 256)), i = (y * 256 + x) * 3; L[v] = (m.skin[i] * 0.3 + m.skin[i + 1] * 0.55 + m.skin[i + 2] * 0.15) / 255; if (m.pos[v * 3 + 2] > 0 && m.g.part[v] === P.BODY && m.pos[v * 3] > 0) H.push(v); }
  let best = null;
  for (const v of H) {
    const p = [0, 1, 2].map((k) => m.pos[v * 3 + k]);
    if (Array.isArray(at)) { const d = Math.hypot(p[2] - at[0], p[1] - at[1]); if (m.nor[v * 3] > 0.3 && (!best || d < best.d)) best = { d, s: 0, v, p: [p[0], at[1], at[0]] }; continue; }
    if (p[2] < 0.15 || p[2] > 0.42 || m.nor[v * 3] < 0.6) continue;
    let a = 0, na = 0, b = 0, nb = 0; for (const w of H) { const d = Math.hypot(m.pos[w * 3] - p[0], m.pos[w * 3 + 1] - p[1], m.pos[w * 3 + 2] - p[2]); if (d < R * 0.8) { a += L[w]; na++; } else if (d > R * 1.2 && d < R * 2.4) { b += L[w]; nb++; } }
    if (!na || nb < 4) continue;
    const s = b / nb - a / na; if (!best || s > best.s) best = { s, v, p };
  }
  const n = [0, 0, 0]; for (const w of H) if (Math.hypot(...best.p.map((c, k) => m.pos[w * 3 + k] - c)) < R * 1.6) for (let k = 0; k < 3; k++) n[k] += m.nor[w * 3 + k];
  const l = Math.hypot(...n); console.log('  eye', best.p.map((x) => x.toFixed(3)).join(' '), 'contrast', best.s.toFixed(2));
  return [...best.p, ...n.map((x) => x / l), R].map((x) => +x.toFixed(4));
}
// The version of every model (a hash of its files), which the site puts in their addresses.
function versions() {
  const files = [], walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(path.join(d, f.name)) : files.push(path.join(d, f.name)); };
  walk(OUT);
  const h = {};
  for (const f of files.sort()) { const n = path.basename(f).replace(/(-c|-n|-hi)?\.(bin|webp)$/, ''); (h[n] ??= createHash('sha256')).update(fs.readFileSync(f)); }
  fs.writeFileSync(new URL('../../src/creatures/modelver.js', import.meta.url), '// Generated by tools/models/convert.mjs: the version of every file in models/\nexport const VER = {\n' + Object.keys(h).sort().map((n) => `  ${JSON.stringify(n)}: '${h[n].digest('hex').slice(0, 8)}',\n`).join('') + '};\n');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2).filter((x) => x !== '--notex'), dir = a.shift();
  for (const n of a.length ? a : Object.keys(LIST)) try { await convert(n, LIST[n], dir, { tex: !process.argv.includes('--notex') }); } catch (e) { console.log(n, 'FAILED', e.stack.slice(0, 200)); process.exitCode = 1; }
  versions();
}
