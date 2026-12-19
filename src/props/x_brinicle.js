// The brinicle under the polar ice: one per polar segment that has room (biomes.brinicleOf), on the outside of a
// bend, 5.4-6.2 m off the route. biomes.js raises a shoal there to 2.6 m under the route and thickens the floe above
// it, so the tube is 5-6 m long and reaches the seabed in view of the camera.
//
//   ice (one mesh, the props' ice shading)   the tube: tapering, crooked, knobbly, flared where it leaves the floe
//                                            and where it stands on the bed, with a few side buds; under it a low
//                                            crust of ice and a web of ice fingers that run out over the seabed
//                                            (branching, following the floor, 3-4.5 m long)
//   brine (one additive mesh)                a sleeve of faint streaks sliding down round the tube and spreading
//                                            out over the bed
//   animals                                  sea stars and urchins the web has run over, under a skin of ice (part
//                                            of the ice mesh), and others in their own colours just beyond its
//                                            edge (a batch of the shared templates)
//
// The tube registers an obstacle, a label and a `brinicle` POI (showpiece). Nothing here moves except the brine.
import * as THREE from 'three';
import { Builder, T, rotY, vn3 } from './core.js';
import { addStaged, Batch } from './nb4_common.js';
import { MAT } from './materials.js';
import { nbFloor, put, seat, slice, builderMesh } from './nb_common.js';
import { brinicleOf } from '../biomes.js';
import { applyWater } from '../water.js';
import { mulberry32 } from '../noise.js';

const TAU = Math.PI * 2;
const ICE = [0.84, 0.93, 1.0];
export const STAT = { made: 0, tris: 0, len: 0, web: 0 };

let brineMat = null;
function brine() {
  if (brineMat) return brineMat;
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  // aBr: u round the tube (or round the pool), metres down the tube (or out from its foot), 0 sleeve / 1 pool, fade
  brineMat = applyWater(m, {
    key: 'x-brine', additive: true, noLight: true,
    vertexHead: 'attribute vec4 aBr; varying vec4 vBr;',
    fragmentHead: 'varying vec4 vBr;',
    patch(sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vBr = aBr;');
      // (the scroll rates are whole cycles per uTime wrap: 128 and 64)
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', /* glsl */`
        {
          vec2 q = vBr.z < 0.5 ? vec2(vBr.x * 2.0, vBr.y * 0.1 - uTime * 0.03125) : vec2(vBr.x * 3.0, vBr.y * 0.2 - uTime * 0.015625);
          float n = texture2D(uNoiseTex, q).r, n2 = texture2D(uNoiseTex, q * vec2(2.0, 0.5) + vec2(0.37, uTime * 0.015625)).g;
          float streak = smoothstep(0.52, 0.86, n * 0.62 + n2 * 0.55);
          float camF = smoothstep(0.6, 2.2, length(vWPos - cameraPosition));
          diffuseColor.rgb = vec3(0.55, 0.78, 0.95) * (streak * vBr.w * camF * 0.16);
        }`);
    },
  });
  return brineMat;
}

// triangle a-b-c wound so that it faces up
function up(b, i, j, k) {
  const P = b.P, ax = P[i * 3], az = P[i * 3 + 2];
  const ny = (P[j * 3 + 2] - az) * (P[k * 3] - ax) - (P[j * 3] - ax) * (P[k * 3 + 2] - az);
  if (ny >= 0) b.t(i, j, k); else b.t(i, k, j);
}

// One finger of the web from (x, z) (chunk coordinates) heading hd: a low arched ribbon on the floor that meanders,
// thins to a point and buds side fingers. `spots` collects places along it where an animal can lie under the ice.
function finger(b, at, x, z, hd, len, w0, depth, rng, spots, lim) {
  const step = 0.13, n = Math.max(3, Math.round(len / step));
  let px = x, pz = z, prev = -1;
  for (let k = 0; k <= n; k++) {
    const t = k / n, w = w0 * Math.pow(1 - t, 0.75) + 0.012 * (1 - t), hC = (0.022 + 0.3 * w) * (1 - 0.6 * t);
    const dx = Math.cos(hd), dz = Math.sin(hd), ox = -dz * w, oz = dx * w;
    const c = [0.93 + 0.1 * rng(), 0, 0]; c[1] = c[0] * ICE[1]; c[2] = c[0] * ICE[2]; c[0] *= ICE[0];
    const fx = 0.7 + 0.5 * (1 - t);
    const i0 = b.v(px + ox, at(px + ox, pz + oz) - 0.02, pz + oz, 0, 1, 0, c[0], c[1], c[2], fx, 5);
    b.v(px, at(px, pz) + hC, pz, 0, 1, 0, c[0] * 1.06, c[1] * 1.05, c[2] * 1.03, fx, 5);
    b.v(px - ox, at(px - ox, pz - oz) - 0.02, pz - oz, 0, 1, 0, c[0], c[1], c[2], fx, 5);
    if (prev >= 0) { up(b, prev, prev + 1, i0); up(b, prev + 1, i0 + 1, i0); up(b, prev + 1, prev + 2, i0 + 1); up(b, prev + 2, i0 + 2, i0 + 1); }
    prev = i0;
    if (depth === 0 && k > n * 0.25 && k < n * 0.8 && k % 5 === 2) spots.push([px, pz, hd, w]);
    if (depth < 2 && k > 2 && k < n - 3 && rng() < (depth ? 0.07 : 0.13) && lim.n < lim.max) {
      lim.n++;
      finger(b, at, px, pz, hd + (rng() < 0.5 ? -1 : 1) * (0.45 + 0.6 * rng()), len * (1 - t) * (0.45 + 0.4 * rng()), w * 0.72, depth + 1, rng, spots, lim);
    }
    hd += (rng() - 0.5) * 0.42;
    px += dx * step; pz += dz * step;
  }
}

// The whole piece in chunk coordinates (x, y, z = -(s - s0)): returns the ice builder, the brine builder with its
// attribute, the tube's ends and the web's reach.
function* build(ctx, bn, seed) { // (a generator: it yields between the tube, the web and the brine)
  const rng = mulberry32(seed), fs = nbFloor(ctx), s0 = ctx.s0;
  const at = (x, z) => fs.at(x, s0 - z);
  const X = bn.x, Z = -(bn.s - s0);
  const yBot = at(X, Z), yTop = Math.min(ctx.surfaceY - 0.3, ctx.ceilingAt(X, bn.s)) + 0.45, H = yTop - yBot;
  if (!(H > 2.5 && H < 9)) return null;
  const b = new Builder(), ph = rng() * TAU, ph2 = rng() * TAU, lean = 0.1 + 0.2 * rng();
  // the axis: v = 0 at the floe, 1 on the bed; crooked (one slow bow and two kinks), ending at (X, Z)
  const ax = (v) => { const e = 1 - v; return [X + e * lean * H * Math.cos(ph) * 0.5 + 0.16 * Math.sin(v * 7 + ph2) * Math.sin(v * Math.PI), Z + e * lean * H * Math.sin(ph) * 0.5 + 0.13 * Math.sin(v * 9.5 + ph) * Math.sin(v * Math.PI)]; };
  const rad = (v) => 0.1 + 0.25 * Math.pow(1 - v, 1.25) + 0.42 * Math.pow(Math.max(0, 0.12 - v) / 0.12, 2) + 0.3 * Math.pow(Math.max(0, v - 0.88) / 0.12, 2) + 0.022 * Math.sin(v * 46 + ph);
  const NU = 16, NV = 44;
  b.grid(NU, NV, (u, v, i, j, o) => {
    const a = u * TAU, c = ax(v), ca = Math.cos(a), sa = Math.sin(a);
    const r = rad(v) * (1 + 0.24 * vn3(ca * 1.6, v * H * 2.2, sa * 1.6, seed & 255) + 0.1 * vn3(ca * 4, v * H * 6, sa * 4, 7));
    o[0] = c[0] + ca * r; o[2] = c[1] + sa * r;
    o[1] = v > 0.985 ? at(o[0], o[2]) - 0.04 : yTop - v * H;
    const k = 0.8 + 0.3 * vn3(ca * 2, v * H * 3, sa * 2, 31);
    o[3] = ICE[0] * k; o[4] = ICE[1] * k; o[5] = ICE[2] * k; o[6] = 0.85 - 0.3 * v; o[7] = 5;
  }, { wrapU: true, flip: true });
  // side buds: short icicles off the upper half
  for (let q = 0, nq = 3 + ((rng() * 3) | 0); q < nq; q++) {
    const v = 0.1 + 0.5 * rng(), c = ax(v), a = rng() * TAU, r0 = rad(v) * 0.8, l = 0.35 + 0.6 * rng(), y0 = yTop - v * H;
    const pts = [], rr = [];
    for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push([c[0] + Math.cos(a) * (r0 + 0.16 * Math.sqrt(t) * l), y0 - t * l, c[1] + Math.sin(a) * (r0 + 0.16 * Math.sqrt(t) * l)]); rr.push(0.07 * (1 - t) + 0.012); }
    b.tube(pts, rr, 6, (vv, an, x, y, z, o) => { o[3] = ICE[0]; o[4] = ICE[1]; o[5] = ICE[2]; o[6] = 0.8; o[7] = 5; }, { tip: true });
  }
  yield;
  // the crust round its foot: a low, lumpy cap of ice on the bed with a ragged outline
  const v0 = b.vc, RG = 7, SG = 22, cr = 0.75 + 0.25 * rng();
  for (let j = 0; j <= RG; j++) for (let i = 0; i < (j ? SG : 1); i++) {
    const t = j / RG, a = (i / SG) * TAU, r = t * cr * (1 + 0.35 * vn3(Math.cos(a) * 1.3, 3, Math.sin(a) * 1.3, 11));
    const x = X + Math.cos(a) * r, z = Z + Math.sin(a) * r, k = 0.92 + 0.12 * rng();
    b.v(x, at(x, z) + (t < 1 ? 0.03 + 0.2 * (1 - t) * (1 - t) + 0.03 * vn3(x * 5, 0, z * 5, 3) : -0.03), z, 0, 1, 0, ICE[0] * k, ICE[1] * k, ICE[2] * k, 1.0, 5);
  }
  const i0 = b.I.length;
  for (let i = 0; i < SG; i++) up(b, v0, v0 + 1 + i, v0 + 1 + (i + 1) % SG);
  for (let j = 1; j < RG; j++) for (let i = 0; i < SG; i++) {
    const a = v0 + 1 + (j - 1) * SG + i, a2 = v0 + 1 + (j - 1) * SG + (i + 1) % SG, c = a + SG, c2 = a2 + SG;
    up(b, a, c, a2); up(b, a2, c, c2);
  }
  b.smooth(v0, i0);
  // the web
  const v1 = b.vc, i1 = b.I.length, spots = [], lim = { n: 0, max: 26 }, nf = 9 + ((rng() * 3) | 0);
  let reach = 0;
  for (let f = 0; f < nf; f++) {
    const hd = (f + 0.2 + 0.6 * rng()) / nf * TAU, len = 2.6 + 1.9 * rng();
    reach = Math.max(reach, len);
    finger(b, at, X + Math.cos(hd) * 0.3, Z + Math.sin(hd) * 0.3, hd, len, 0.11 + 0.07 * rng(), 0, rng, spots, lim);
  }
  b.smooth(v1, i1);
  yield;
  // animals the web has run over: sea stars and urchins under a skin of ice, their own colour showing through
  const v2 = b.vc, i2 = b.I.length, STAR = [[0.95, 0.5, 0.3], [0.9, 0.72, 0.4], [0.9, 0.42, 0.45]], caught = [];
  for (let k = 0, n = Math.min(spots.length, 8); k < n; k++) {
    const q = spots[(k * 7 + 3) % spots.length], star = k % 3 !== 2, rot = rng() * TAU;
    const R = star ? 0.12 + 0.07 * rng() : 0.06 + 0.03 * rng(), sc = star ? STAR[(rng() * 3) | 0] : [0.62, 0.5, 0.72];
    const col = [sc[0] * 0.45 + ICE[0] * 0.55, sc[1] * 0.45 + ICE[1] * 0.55, sc[2] * 0.45 + ICE[2] * 0.55];
    const cx = q[0] + Math.cos(q[2] + 1.57) * q[3] * 0.6, cz = q[1] + Math.sin(q[2] + 1.57) * q[3] * 0.6, SG2 = star ? 30 : 12, RG2 = 3;
    const c0 = b.v(cx, at(cx, cz) + (star ? 0.34 : 0.85) * R, cz, 0, 1, 0, col[0], col[1], col[2], 0.45, 5);
    for (let j = 1; j <= RG2; j++) for (let i = 0; i < SG2; i++) {
      const tt = j / RG2, a = (i / SG2) * TAU, rr = R * tt * (star ? 0.3 + 0.7 * Math.pow(Math.abs(Math.cos(2.5 * (a - rot))), 2.2) : 1);
      const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      b.v(x, at(x, z) + (j === RG2 ? -0.012 : (star ? 0.34 : 0.85) * R * (1 - tt * tt) + 0.006), z, 0, 1, 0, col[0], col[1], col[2], 0.45, 5);
    }
    for (let i = 0; i < SG2; i++) up(b, c0, c0 + 1 + i, c0 + 1 + (i + 1) % SG2);
    for (let j = 1; j < RG2; j++) for (let i = 0; i < SG2; i++) { const a = c0 + 1 + (j - 1) * SG2 + i, a2 = c0 + 1 + (j - 1) * SG2 + (i + 1) % SG2; up(b, a, a + SG2, a2); up(b, a2, a + SG2, a2 + SG2); }
    caught.push([cx, cz, R]);
  }
  b.smooth(v2, i2);
  // frozen urchins keep their spines: short needles of ice-coated spine
  for (let k = 0; k < caught.length; k++) {
    if (k % 3 !== 2) continue;
    const [cx, cz, R] = caught[k], y0 = at(cx, cz) + 0.5 * R;
    for (let q = 0; q < 12; q++) {
      const a = (q + rng()) / 12 * TAU, el = 0.15 + 0.9 * rng(), l = R * (1.5 + 0.8 * rng()), dx = Math.cos(a) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(a) * Math.cos(el);
      b.tube([[cx + dx * R * 0.6, y0 + dy * R * 0.4, cz + dz * R * 0.6], [cx + dx * l, y0 + dy * l, cz + dz * l]], [0.007, 0.002], 4, (vv, an, x, y, z, o) => { o[3] = 0.8; o[4] = 0.82; o[5] = 0.95; o[6] = 0.5; o[7] = 5; });
    }
  }
  // the brine: a sleeve round the tube, widening down to the bed, and a thin sheet spreading over it
  const br = new Builder(), A = [];
  const BU = 14, BV = 12;
  for (let j = 0; j <= BV; j++) for (let i = 0; i <= BU; i++) {
    const v = 0.06 + 0.94 * (j / BV), a = (i / BU) * TAU, c = ax(v), r = rad(v) * 1.5 + 0.14 + 0.5 * Math.pow(Math.max(0, v - 0.7) / 0.3, 2);
    const x = c[0] + Math.cos(a) * r, z = c[1] + Math.sin(a) * r;
    br.v(x, Math.max(yTop - v * H, at(x, z) + 0.06), z);
    A.push(i / BU, v * H, 0, Math.min(1, j / 2) * (0.55 + 0.45 * v));
  }
  for (let j = 0; j < BV; j++) for (let i = 0; i < BU; i++) { const a = j * (BU + 1) + i, c = a + BU + 1; br.t(a, c, a + 1); br.t(a + 1, c, c + 1); }
  const p0 = br.vc, PR = 6, PS = 24, pr = Math.min(3.2, reach * 0.8);
  for (let j = 0; j <= PR; j++) for (let i = 0; i <= PS; i++) {
    const t = j / PR, a = (i / PS) * TAU, r = 0.35 + t * pr, x = X + Math.cos(a) * r, z = Z + Math.sin(a) * r;
    br.v(x, at(x, z) + 0.09, z);
    A.push(i / PS, r, 1, (1 - t) * Math.min(1, t * 4 + 0.4));
  }
  for (let j = 0; j < PR; j++) for (let i = 0; i < PS; i++) { const a = p0 + j * (PS + 1) + i, c = a + PS + 1; br.t(a, c, a + 1); br.t(a + 1, c, c + 1); }
  return { b, br, A, X, Z, yTop, yBot, H, spots, reach, top: ax(0), rng };
}

export function register(terrain, env) {
  function* layout(ctx) {
    let bn = null, seg = null;
    for (const g of ctx.segments) if (g.key === 'polar') { const c = brinicleOf(g); if (c && c.s >= ctx.s0 && c.s < ctx.s1) { bn = c; seg = g; } }
    if (!bn || ctx.weightOf(bn.s, 'polar') < 0.9) return null;
    if (!(ctx.ceilingAt(bn.x, bn.s) < ctx.surfaceY - 0.3)) return null;              // no ice over it: no brinicle
    if (Math.abs(bn.x - ctx.pathX(bn.s)) < 4.4) return null;                          // (never: 5.4 m by construction)
    const Y = slice(3);
    const P = yield* build(ctx, bn, (seg.seed ^ 0x6b21c9) >>> 0);
    if (!P) return null;
    yield;
    const { X, Z, yTop, yBot, H, spots, reach, rng } = P, s0 = ctx.s0, fs = nbFloor(ctx);
    const ice = builderMesh(P.b, MAT.static);
    const brm = builderMesh(P.br, brine(), { aBr: [P.A, 4] }, 'mid');
    if (brm) brm.renderOrder = 2;
    STAT.made++; STAT.tris += P.b.I.length / 3 + P.br.I.length / 3; STAT.len = H; STAT.web = reach;
    yield;
    // sea stars and urchins beyond the web's edge, in their own colours (the frozen ones are part of the ice mesh)
    const live = new Batch(MAT.static, 20000);
    const starT = T.star || [], urT = T.urchin || [];
    const place = (batch, x, z, star, col, sink) => {
      const pool = star ? starT : urT;
      if (!pool.length) return;
      const tpl = pool[(rng() * pool.length) | 0], sc = star ? 0.17 + 0.12 * rng() : 0.085 + 0.04 * rng(), R = rotY(rng() * TAU), Q = [x, fs.at(x, s0 - z), s0 - z];
      seat(fs, tpl, R, sc, sc, sc, Q, null, sink);
      put(ctx, batch, tpl, Q[0], Q[1], Q[2], R, sc, sc, sc, col, 1, 'floor');
    };
    const LIVE = [[0.9, 0.3, 0.1], [0.8, 0.6, 0.2], [0.85, 0.2, 0.25], [0.7, 0.45, 0.8]];
    for (let k = 0; k < 9; k++) {
      const a = (k + rng()) / 9 * TAU, r = reach + 0.25 + 1.3 * rng(), x = X + Math.cos(a) * r, z = Z + Math.sin(a) * r, star = k % 3 !== 1;
      place(live, x, z, star, star ? LIVE[(rng() * 3) | 0] : LIVE[3], 0.006);
    }
    if (Y.over()) { yield; Y.reset(); }
    // solid, notable: an obstacle, a label, a POI
    ctx.addObstacle(P.top[0], yTop, s0 - P.top[1], X, yBot, s0 - Z, 0.5);
    const ym = yBot + H * 0.45;
    return {
      batches: [live], extra: [ice, brm],
      labels: [['Brinicle', X, ym, s0 - Z, undefined]],
      pois: [{ type: 'brinicle', x: X, y: yBot + H * 0.35, s: s0 - Z, r: 3, data: { name: 'Brinicle', showpiece: true, len: H, web: reach } }],
    };
  }
  addStaged(terrain, 'xBrinicle', layout, 8);
}
