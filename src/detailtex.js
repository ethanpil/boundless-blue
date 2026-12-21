// Close-up surface detail (high and ultra only): one small mipmapped texture array, generated once on the CPU at the
// first shader compile that needs it (water.js), like the creature pattern fields (creatures/patfield.js).
//
// Every layer holds one kind of millimetre-to-centimetre relief, tileable, as
//   R, G  slope of the height along u and v (0.5 = flat), in height units per tile, divided by DETAIL.K[layer]
//   B     height, 0..1
//   A     albedo detail with the cavities baked in (mean 0.5: the colour of a surface does not shift as it fades)
// so a shader gets a bump normal from one fetch (the slope, not screen derivatives of a height, which shade in
// 2 x 2 pixel blocks). The mips average the slopes toward flat, so the detail fades out by itself at range; the
// shaders also ease it out by distance (6-8 m) and pixel footprint.
//
//   layer 0  coral corallites: rimmed cups with radial septa and a central columella, 16 x 16 per tile, packed
//            loosely in offset rows, of mixed size and depth; walls shared where cups touch, a grainy coenosteum
//            where they do not
//   layer 1  rock grain: three octaves of grain, chips and sparse pits (a few larger ones with a faint rim)
//   layer 2  scales: imbricate rows (8 x 8 per tile, rows offset), each scale's free edge toward +u (the tail)
//   layer 3  barnacles: volcano cones of mixed sizes with wall plates, ribs and a dark orifice, on a crevice
//            ring; small ones fill the gaps
//
// Size: SIZE x SIZE x 4 layers RGBA8 (1 MB plus mips). DETAIL.ms holds the build time.
import * as THREE from 'three';
import { mulberry32 } from './noise.js';

export const DETAIL = { SIZE: 256, LAYERS: 4, K: [1, 1, 1, 1], ms: 0 };

const TAU = Math.PI * 2;

// Jittered grid of C x C cells (C a power of two) on a unit tile; rows offset by half a cell when `hex`.
function points(C, rng, jit, hex) {
  const n = C * C, px = new Float32Array(n), py = new Float32Array(n);
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    const k = j * C + i;
    px[k] = i + 0.5 + (hex && (j & 1) ? 0.5 : 0) + (rng() - 0.5) * 2 * jit;
    py[k] = j + 0.5 + (rng() - 0.5) * 2 * jit;
  }
  return { px, py, C, hex };
}
// Nearest and second nearest point to (fx, fy) in cell units (wrapping); out = [f1, f2, id, dx, dy]. Each point lies
// inside its own cell (of its row, offset by half a cell on odd rows when hex), so a 3 x 3 search is enough.
function nearest(P, fx, fy, out) {
  const { px, py, C, hex } = P, M = C - 1, cy = Math.floor(fy);
  let d1 = 1e9, d2 = 1e9, best = 0, bx = 0, by = 0;
  for (let j = -1; j <= 1; j++) {
    const gy = cy + j, wy = gy & M, oy = gy - wy, cx = Math.floor(fx - (hex && (gy & 1) ? 0.5 : 0));
    for (let i = -1; i <= 1; i++) {
      const gx = cx + i, wx = gx & M, ox = gx - wx, k = wy * C + wx;
      const dx = fx - (px[k] + ox), dy = fy - (py[k] + oy), d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; best = k; bx = dx; by = dy; } else if (d < d2) d2 = d;
    }
  }
  out[0] = Math.sqrt(d1); out[1] = Math.sqrt(d2); out[2] = best; out[3] = bx; out[4] = by;
}
// Periodic smooth value noise on an F x F lattice (F divides N), sampled at texel (x, y) of an N grid.
function valueNoise(N, F, rng) {
  const g = new Float32Array(F * F); for (let i = 0; i < g.length; i++) g[i] = rng();
  const out = new Float32Array(N * N), s = F / N;
  for (let y = 0; y < N; y++) {
    const fy = y * s, iy = Math.floor(fy), ty = fy - iy, wy = ty * ty * (3 - 2 * ty), y0 = iy % F, y1 = (iy + 1) % F;
    for (let x = 0; x < N; x++) {
      const fx = x * s, ix = Math.floor(fx), tx = fx - ix, wx = tx * tx * (3 - 2 * tx), x0 = ix % F, x1 = (ix + 1) % F;
      const a = g[y0 * F + x0] + (g[y0 * F + x1] - g[y0 * F + x0]) * wx, b = g[y1 * F + x0] + (g[y1 * F + x1] - g[y1 * F + x0]) * wx;
      out[y * N + x] = a + (b - a) * wy;
    }
  }
  return out;
}

// ---- layer 0: corallites ----
function corallites(N, H, A, rng) {
  const C = 16, P = points(C, rng, 0.3, true), n = C * C;
  const r0 = new Float32Array(n), ns = new Float32Array(n), ph = new Float32Array(n), dp = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    // sizes have a long tail toward small (young buds between the adults); depths vary
    const u = rng(); r0[k] = 0.2 + 0.28 * Math.sqrt(u); ns[k] = 6 + Math.floor(rng() * 7); ph[k] = rng() * TAU; dp[k] = 0.6 + 0.6 * rng();
  }
  const o = [0, 0, 0, 0, 0], k2 = C / N, grain = valueNoise(N, 64, rng);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    nearest(P, (x + 0.5) * k2, (y + 0.5) * k2, o);
    const d = o[0], c = o[2], e = (o[1] - o[0]) * 0.5;               // e: distance to the wall between two cups
    const R = Math.min(r0[c], d + e - 0.03);                         // a cup never runs past its neighbour's wall
    const t = d / Math.max(R, 0.05), ang = Math.atan2(o[4], o[3]);
    const rim = Math.exp(-(((t - 1) / 0.16) ** 2));
    let h, a;
    if (t < 1) {
      const sep = Math.pow(Math.max(0, Math.cos(ns[c] * ang + ph[c])), 3) * smooth(0.18, 0.95, t);
      h = 0.6 - 0.5 * dp[c] * (1 - t * t) + 0.2 * sep + 0.16 * Math.exp(-((t / 0.17) ** 2)) + 0.42 * rim;
      a = 0.32 + 0.22 * t + 0.16 * sep + 0.15 * Math.exp(-((t / 0.17) ** 2)) + 0.18 * rim;
    } else {
      // coenosteum between the cups: a little lower toward the shared wall's foot, grainy; a ridge where two walls meet
      const wall = Math.exp(-((e / 0.05) ** 2));
      h = 0.6 + 0.42 * rim + 0.18 * wall + 0.06 * (grain[y * N + x] - 0.5);
      a = 0.5 + 0.18 * rim + 0.1 * wall + 0.1 * (grain[y * N + x] - 0.5);
    }
    H[y * N + x] = h; A[y * N + x] = a;
  }
}

// ---- layer 1: rock grain and pits ----
function rockGrain(N, H, A, rng) {
  const g1 = valueNoise(N, 64, rng), g2 = valueNoise(N, 32, rng), g3 = valueNoise(N, 16, rng), sp = valueNoise(N, 128, rng);
  for (let i = 0; i < N * N; i++) {
    const v = g1[i] * 0.25 + g2[i] * 0.35 + g3[i] * 0.4;
    // chips: the grain cut into facets (the abs folds it, crisp ridges between grains)
    H[i] = 0.5 + 0.6 * (v - 0.5) - 0.22 * Math.abs(g2[i] - 0.5) - 0.08 * Math.abs(g1[i] - 0.5);
    // mineral speckle: sparse bright and dark grains
    const s = sp[i];
    A[i] = 0.5 + 0.35 * (v - 0.5) + (s > 0.78 ? 0.22 : 0) - (s < 0.2 ? 0.18 : 0);
  }
  // pits: many small, a few larger with a faint raised rim; dark inside (silt, shadow)
  const pit = (cx, cy, R, dep) => {
    const r = Math.ceil(R * 1.4);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const q = Math.hypot(i, j) / R; if (q > 1.4) continue;
      const k = ((cy + j) & (N - 1)) * N + ((cx + i) & (N - 1));
      if (q < 1) { const w = (1 - q * q); H[k] -= dep * w * w; A[k] -= 0.3 * w; }
      else H[k] += dep * 0.05 * Math.sin((q - 1) / 0.4 * Math.PI);
    }
  };
  for (let p = 0; p < 110; p++) pit(Math.floor(rng() * N), Math.floor(rng() * N), 2 + rng() * 3.5, 0.25 + 0.2 * rng());
  for (let p = 0; p < 14; p++) pit(Math.floor(rng() * N), Math.floor(rng() * N), 6 + rng() * 8, 0.35 + 0.2 * rng());
}

// ---- layer 2: scales ----
function scales(N, H, A, rng) {
  const C = 8, n = C * C, cx = new Float32Array(n), cy = new Float32Array(n), sz = new Float32Array(n);
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    const k = j * C + i;
    cx[k] = i + (j & 1 ? 0.5 : 0) + (rng() - 0.5) * 0.08; cy[k] = j + 0.5 + (rng() - 0.5) * 0.08; sz[k] = 0.68 + 0.08 * rng();
  }
  const k2 = C / N;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) * k2, v = (y + 0.5) * k2, iu = Math.floor(u), iv = Math.floor(v);
    // the scale on top is the one whose centre lies furthest forward (smallest u) among those covering the point
    let best = -1, bu = 1e9, du = 0, dv = 0, bR = 1;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 2; i++) {
      const gu = iu + i, gv = iv + j, wu = ((gu % C) + C) % C, wv = ((gv % C) + C) % C, k = wv * C + wu;
      const ou = gu - wu, ov = gv - wv, sx = cx[k] + ou, sy = cy[k] + ov;
      const ex = (u - sx) / 1.08, ey = v - sy, R = sz[k];
      if (ex * ex + ey * ey < R * R && sx < bu) { bu = sx; best = k; du = ex; dv = ey; bR = R; }
    }
    let h = 0, a = 0.35;
    if (best >= 0) {
      const r = Math.hypot(du, dv) / bR;
      // rises toward the free (posterior) edge, domed across, the edge itself rounded off; circuli on the face
      h = 0.2 + 0.5 * smooth(-0.9, 0.9, du / bR) + 0.25 * (1 - (dv / bR) ** 2) - 0.35 * smooth(0.82, 1.0, r) * (du > 0 ? 1 : 0.3);
      a = 0.56 - 0.2 * smooth(0.7, 1.0, r) * (du > 0 ? 1 : 0.2) + 0.03 * Math.sin(r * 34);
    }
    H[y * N + x] = h; A[y * N + x] = a;
  }
}

// ---- layer 3: barnacles ----
function barnacles(N, H, A, rng) {
  const sets = [{ C: 8, s: [0.3, 0.46], p: 0.85 }, { C: 16, s: [0.22, 0.4], p: 0.6 }];
  const base = valueNoise(N, 32, rng);
  for (let i = 0; i < N * N; i++) { H[i] = 0.08 * base[i]; A[i] = 0.44 + 0.12 * (base[i] - 0.5); }
  const o = [0, 0, 0, 0, 0];
  for (const S of sets) {
    const P = points(S.C, rng, 0.3, true), n = S.C * S.C;
    const R = new Float32Array(n), on = new Uint8Array(n), ph = new Float32Array(n), ro = new Float32Array(n), op = new Float32Array(n);
    for (let k = 0; k < n; k++) { R[k] = S.s[0] + (S.s[1] - S.s[0]) * rng(); on[k] = rng() < S.p ? 1 : 0; ph[k] = rng() * TAU; ro[k] = 0.3 + 0.12 * rng(); op[k] = rng() * TAU; }
    const k2 = S.C / N, sc = S.C === 8 ? 1 : 0.7;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      nearest(P, (x + 0.5) * k2, (y + 0.5) * k2, o);
      const c = o[2]; if (!on[c]) continue;
      const r = o[0] / R[c]; if (r > 1.15) continue;
      const i = y * N + x, ang = Math.atan2(o[4], o[3]);
      let h, a;
      if (r > 1) { h = 0.06; a = 0.3; }                                    // the crevice round its foot
      else if (r > ro[c]) {
        const w = (1 - r) / (1 - ro[c]);                                  // 0 at the foot .. 1 at the orifice rim
        const plates = Math.pow(Math.abs(Math.cos(3 * ang + ph[c])), 10); // seams between the six wall plates
        h = sc * (0.25 + 0.75 * Math.pow(w, 0.8)) * (1 + 0.05 * Math.cos(22 * ang + ph[c]) * (1 - w) - 0.06 * plates);
        a = 0.72 + 0.1 * w - 0.22 * plates;
      } else {
        // orifice: the opercular plates sit low, split by a dark line
        const q = r / ro[c], line = Math.abs(o[3] * Math.cos(op[c]) + o[4] * Math.sin(op[c])) / (ro[c] * R[c]);
        h = sc * (0.6 - 0.15 * (1 - q) + 0.05 * Math.min(1, line * 5));
        a = 0.2 + 0.12 * Math.min(1, line * 4) + 0.15 * (1 - q);
      }
      if (h > H[i]) { H[i] = h; A[i] = a; }
    }
  }
}

function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

// The raw data: LAYERS x SIZE x SIZE RGBA8, layer after layer; fills DETAIL.K with each layer's slope scale.
export function buildDetail(seed = 0xde7a11) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const N = DETAIL.SIZE, NN = N * N, M = N - 1, data = new Uint8Array(NN * 4 * DETAIL.LAYERS);
  const H = new Float32Array(NN), A = new Float32Array(NN), S = new Float32Array(NN * 2), mags = new Float32Array(NN);
  const gens = [corallites, rockGrain, scales, barnacles];
  for (let L = 0; L < DETAIL.LAYERS; L++) {
    gens[L](N, H, A, mulberry32(seed + L * 101));
    let hmin = 1e9, hmax = -1e9, am = 0;
    for (let i = 0; i < NN; i++) { hmin = Math.min(hmin, H[i]); hmax = Math.max(hmax, H[i]); am += A[i]; }
    am /= NN;
    const hs = 1 / Math.max(hmax - hmin, 1e-6);
    // slopes in normalised height units per tile (central differences, wrapping)
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const sx = (H[y * N + ((x + 1) & M)] - H[y * N + ((x - 1) & M)]) * 0.5 * N * hs;
      const sy = (H[((y + 1) & M) * N + x] - H[((y - 1) & M) * N + x]) * 0.5 * N * hs;
      S[i * 2] = sx; S[i * 2 + 1] = sy; mags[i] = Math.max(Math.abs(sx), Math.abs(sy));
    }
    // scale: the 98th percentile slope maps to the full byte range (steeper walls clip)
    let mx = 1e-3;
    for (let i = 0; i < NN; i++) if (mags[i] > mx) mx = mags[i];
    const hist = new Uint32Array(1024);
    for (let i = 0; i < NN; i++) hist[Math.min(1023, Math.floor(mags[i] / mx * 1024))]++;
    let K = mx;
    for (let b = 0, acc = 0; b < 1024; b++) { acc += hist[b]; if (acc >= NN * 0.98) { K = Math.max((b + 1) / 1024 * mx, 1e-3); break; } }
    DETAIL.K[L] = K;
    const out = data.subarray(L * NN * 4, (L + 1) * NN * 4);
    const q = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
    for (let i = 0; i < NN; i++) {
      out[i * 4] = q(0.5 + 0.5 * S[i * 2] / K);
      out[i * 4 + 1] = q(0.5 + 0.5 * S[i * 2 + 1] / K);
      out[i * 4 + 2] = q((H[i] - hmin) * hs);
      out[i * 4 + 3] = q(A[i] - am + 0.5);
    }
  }
  if (t0) DETAIL.ms = performance.now() - t0;
  return data;
}

let tex = null;
// The shared texture, built on first use (water.js calls this while compiling a high or ultra shader).
export function detailTexture() {
  if (tex) return tex;
  const N = DETAIL.SIZE;
  tex = new THREE.DataArrayTexture(buildDetail(), N, N, DETAIL.LAYERS);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;   // (three clamps it to what the device has)
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  tex.name = 'close-up detail';
  return tex;
}
