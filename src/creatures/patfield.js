// Baked pattern fields for creature skins: one small mipmapped texture array, generated once on the CPU.
//
// The skin shader (shader.js, crPat) used to evaluate every marking procedurally per fragment: a 9-tap Voronoi loop
// for spots, nets and scutes, and nothing that could make the labyrinths and merging spots that reaction-diffusion
// gives real animals (puffers, morays, boxfish, groupers). The fields here are tileable, smooth (stored like a
// distance field: 0.5 is the edge, so a threshold in the shader gives crisp edges at any magnification and the
// threshold itself sets how bold the marking is) and mip-filtered, so a fine pattern fades to its mean at range
// instead of shimmering. Every individual reads its own region through an offset from its seed.
//
//   layer 0  Voronoi over a jittered 16 x 16 grid (what crCell computed):
//            R = F1 / 1.5, G = (F2 - F1) / 1.5, B = cell id, A = broken rings around the cell centres (rosettes)
//   layer 1  activator-inhibitor (Turing) fields, 0.5 = edge:
//            R = labyrinth, G = spots, B = stripes flowing along x, A = big blotches (a coarser scale)
//
// Size: SIZE x SIZE x 2 layers RGBA8 (512 KB plus mips). The Turing fields are grown at half size (the blotches at
// quarter size) and upsampled. Cost: one synchronous build of 22-27 ms once the code is warm and 40-60 ms on its
// first (and only) run, measured on a shared 4-core VM; PATFIELD.ms holds the last build's time. Keep the grids
// powers of two (the blurs wrap with a mask).
import * as THREE from 'three';
import { mulberry32 } from '../noise.js';
import { waterQuality } from '../water.js';

export const PATFIELD = { SIZE: 256, CELLS: 16, LAYERS: 2, ms: 0 };

// ---- layer 0: Voronoi ----
function voronoi(out, N, C, seed) {
  const rng = mulberry32(seed), n = C * C, M = C - 1;   // C is a power of two
  const px = new Float32Array(n), py = new Float32Array(n), id = new Float32Array(n);
  // rosette per cell: ring radius, the phase of its shape wobble and of its breaks (as cos / sin), number of breaks
  const rr = new Float32Array(n), wc = new Float32Array(n), ws = new Float32Array(n);
  const gc = new Float32Array(n), gs = new Float32Array(n), nb = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    px[i] = rng(); py[i] = rng(); id[i] = rng();
    rr[i] = 0.25 + 0.07 * rng();
    const ph = rng() * 6.2831853, pg = rng() * 6.2831853;
    wc[i] = Math.cos(ph); ws[i] = Math.sin(ph); gc[i] = Math.cos(pg); gs[i] = Math.sin(pg);
    nb[i] = rng() < 0.5 ? 2 : 3;
  }
  const k = C / N;
  for (let y = 0; y < N; y++) {
    const fy = (y + 0.5) * k, cy = Math.floor(fy);
    for (let x = 0; x < N; x++) {
      const fx = (x + 0.5) * k, cx = Math.floor(fx);
      let d1 = 64, d2 = 64, best = 0, bx = 0, by = 0;
      for (let j = -1; j <= 1; j++) {
        const row = ((cy + j) & M) * C, oy = cy + j - fy;
        for (let i = -1; i <= 1; i++) {
          const c = row + ((cx + i) & M);
          const dx = cx + i + px[c] - fx, dy = oy + py[c], d = dx * dx + dy * dy;
          if (d < d1) { d2 = d1; d1 = d; best = c; bx = dx; by = dy; } else if (d < d2) d2 = d;
        }
      }
      const f1 = Math.sqrt(d1), f2 = Math.sqrt(d2);
      // broken ring: a band about the ring radius (wobbling with the angle a), cut by 2-3 gaps; 0.5 = its edge.
      // cos / sin of 2a and 3a come from the offset itself (no trig per texel).
      const q = f1 > 1e-6 ? 1 / f1 : 0, ca = bx * q, sa = by * q;
      const c2 = ca * ca - sa * sa, s2 = 2 * ca * sa;
      const r0 = rr[best] * (1 + 0.16 * (s2 * wc[best] + c2 * ws[best]));
      const band = 0.075 - Math.abs(f1 - r0);                       // > 0 inside the band
      const cg = nb[best] === 2 ? c2 * gc[best] - s2 * gs[best]
        : (4 * ca * ca - 3) * ca * gc[best] - (3 - 4 * sa * sa) * sa * gs[best];
      const gap = 0.6 - cg;                                         // < 0 inside a gap
      // (a ring cut by a neighbouring cell's border would show as a straight edge: fade it out toward the border)
      const edge = (f2 - f1) - 0.05;
      const ring = Math.min(band * 6.5, gap * 0.9, edge * 6);
      const o = (y * N + x) * 4;
      out[o] = Math.min(255, Math.round(f1 / 1.5 * 255));
      out[o + 1] = Math.min(255, Math.round((f2 - f1) / 1.5 * 255));
      out[o + 2] = Math.round(id[best] * 255);
      out[o + 3] = Math.max(0, Math.min(255, Math.round((0.5 + ring) * 255)));
    }
  }
}

// ---- layer 1: Turing fields ----
// Periodic box blur of src into dst along x or y, radius r (running sums).
function boxBlur(src, dst, N, r, alongX) {
  const inv = 1 / (2 * r + 1), M = N - 1;   // N is a power of two
  if (alongX) {
    for (let y = 0; y < N; y++) {
      const row = y * N;
      let s = 0;
      for (let i = -r; i <= r; i++) s += src[row + (i & M)];
      for (let x = 0; x < N; x++) {
        dst[row + x] = s * inv;
        s += src[row + ((x + r + 1) & M)] - src[row + ((x - r) & M)];
      }
    }
  } else {
    // (column sums for a whole row at a time: walks memory in order)
    const acc = new Float32Array(N);
    for (let i = -r; i <= r; i++) { const row = (i & M) * N; for (let x = 0; x < N; x++) acc[x] += src[row + x]; }
    for (let y = 0; y < N; y++) {
      const row = y * N, ra = ((y + r + 1) & M) * N, rb = ((y - r) & M) * N;
      for (let x = 0; x < N; x++) { dst[row + x] = acc[x] * inv; acc[x] += src[ra + x] - src[rb + x]; }
    }
  }
}
// One activator-inhibitor field (after McCabe's multi-scale Turing patterns, one scale): every step each cell moves a
// little toward the side its near neighbourhood (activator) favours over its wide one (inhibitor). ra is the
// activator radius and rj the extra radius of the inhibitor (the stripe width comes out between them), [ax, ay]
// stretches both along an axis (flowing stripes), and bias pushes toward islands (spots) instead of a labyrinth.
// The activator is two box passes per axis (a triangle kernel); the inhibitor is one more box pass per axis over the
// activator, so it is smoother still and costs half as much as blurring the field again.
// Returns the field smoothed to a ramp across each edge, stretched to -1..1.
function turing(N, seed, { ra, rj, ax = 1, ay = 1, bias = 0, iters = 10, step = 0.18 }) {
  const rng = mulberry32(seed), n = N * N;
  const v = new Float32Array(n), A = new Float32Array(n), I = new Float32Array(n), t = new Float32Array(n);
  for (let i = 0; i < n; i++) v[i] = rng() * 2 - 1;
  const rax = Math.max(1, Math.round(ra * ax)), ray = Math.max(1, Math.round(ra * ay));
  const rjx = Math.max(1, Math.round(rj * ax)), rjy = Math.max(1, Math.round(rj * ay));
  for (let it = 0; it < iters; it++) {
    boxBlur(v, t, N, rax, true); boxBlur(t, A, N, rax, true);
    boxBlur(A, t, N, ray, false); boxBlur(t, A, N, ray, false);
    boxBlur(A, t, N, rjx, true); boxBlur(t, I, N, rjy, false);
    // (larger steps at first let the pattern find its wavelength, smaller ones settle the edges)
    const s = step * (it < iters * 0.6 ? 1.6 : 0.8);
    for (let i = 0; i < n; i++) {
      const x = v[i] + (A[i] - I[i] + bias > 0 ? s : -s);
      v[i] = x > 1 ? 1 : x < -1 ? -1 : x;
    }
  }
  const sx = Math.max(1, rax >> 1), sy = Math.max(1, ray >> 1);
  boxBlur(v, t, N, sx, true); boxBlur(t, A, N, sx, true);
  boxBlur(A, t, N, sy, false); boxBlur(t, A, N, sy, false);
  // stretch to the full range, so thresholds mean the same for every field
  let mx = 1e-6;
  for (let i = 0; i < n; i++) { const a = Math.abs(A[i]); if (a > mx) mx = a; }
  const k = 1 / mx;
  for (let i = 0; i < n; i++) A[i] *= k;
  return A;
}
// Write field f (n x n, -1..1, periodic; n a power of two) into channel ch of out (N x N RGBA8), bilinear upsampling.
function putField(out, N, f, n, ch) {
  const k = n / N, M = n - 1;
  const i0 = new Int32Array(N), i1 = new Int32Array(N), tt = new Float32Array(N);
  for (let x = 0; x < N; x++) {
    const fx = (x + 0.5) * k - 0.5, x0 = Math.floor(fx);
    i0[x] = x0 & M; i1[x] = (x0 + 1) & M; tt[x] = fx - x0;
  }
  for (let y = 0; y < N; y++) {
    const r0 = i0[y] * n, r1 = i1[y] * n, ty = tt[y];
    let o = y * N * 4 + ch;
    for (let x = 0; x < N; x++, o += 4) {
      const c0 = i0[x], c1 = i1[x], tx = tt[x];
      const a = f[r0 + c0] + (f[r0 + c1] - f[r0 + c0]) * tx, b = f[r1 + c0] + (f[r1 + c1] - f[r1 + c0]) * tx;
      const q = (0.5 + 0.5 * (a + (b - a) * ty)) * 255 + 0.5;
      out[o] = q < 0 ? 0 : q > 255 ? 255 : q;
    }
  }
}

// The raw data: LAYERS x SIZE x SIZE RGBA8, layer after layer (also used by the dev dump in tools).
export function buildPatternFields(seed = 0x5eaf00d) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const N = PATFIELD.SIZE, H = N >> 1, data = new Uint8Array(N * N * 4 * PATFIELD.LAYERS);
  voronoi(data.subarray(0, N * N * 4), N, PATFIELD.CELLS, seed);
  const L1 = data.subarray(N * N * 4, N * N * 8);
  // (radii in texels of the grid each field is grown on: half size, and quarter size for the big blotches)
  putField(L1, N, turing(H, seed + 1, { ra: 2, rj: 3 }), H, 0);                          // labyrinth
  putField(L1, N, turing(H, seed + 2, { ra: 2, rj: 4, bias: -0.05 }), H, 1);             // spots
  putField(L1, N, turing(H, seed + 3, { ra: 2, rj: 3, ax: 2.5, ay: 0.75 }), H, 2);       // stripes flowing along x
  putField(L1, N, turing(H >> 1, seed + 4, { ra: 2, rj: 4, bias: -0.02 }), H >> 1, 3);   // big blotches
  if (t0) PATFIELD.ms = performance.now() - t0;
  return data;
}

let tex = null;
// The shared texture (built on first use: every entry point that makes creature materials gets it).
export function patternTexture() {
  if (tex) return tex;
  const N = PATFIELD.SIZE;
  tex = new THREE.DataArrayTexture(buildPatternFields(), N, N, PATFIELD.LAYERS);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = waterQuality() > 0 ? 4 : 1;   // (three clamps it to what the device has)
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  tex.name = 'creature pattern fields';
  return tex;
}
