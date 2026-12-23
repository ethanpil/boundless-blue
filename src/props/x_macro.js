// Small things beside the route for the macro moments (creatures/scenes/macro.js): a pair of nudibranchs crawling on
// a sponge mound, a peacock mantis shrimp at its burrow, a pygmy seahorse on a small sea fan. Each is one little
// stage (one mesh, 4-7k triangles, drawn within ~20 m) on a bare spot 1.2-1.8 m beside the route in the reef-like
// zones, with a 'macro' POI that carries the stand point of the lens.
//
// The animals are props with a vertex shader of their own (material 'xm-critter'): every vertex has a part kind, two
// part parameters, a phase (aAn), a pivot (aPiv) and an axis (aAx), and the shader moves the parts from uTime alone
// (crawl round the mound, mantle ripple, rhinophores and gills; eyes on stalks, strike, dart back, the knocked shell;
// the fan's surge with the seahorse riding its branch). No per-frame CPU work, no state.
//
// Placement (layout): a spot is taken only where
//   - the floor is 1.9-5.4 m below the route and nearly level, with no registered obstacle on it,
//   - no vertex of any prop already in the chunk stands on the spot, in the fan the lens moves through (from the
//     route line down to the stand point) or between the stand point and the subject,
// and an invisible sheet over that fan keeps the far field (registered after this) out of it.
import * as THREE from 'three';
import { Builder } from './core.js';
import { applyWater } from '../water.js';
import { SURGE } from './materials.js';
import { addStaged, chunkRng, L } from './nb4_common.js';
import { pathCache, slice } from './nb_common.js';
import { Obstacles } from '../obstacles.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const mixC = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const setC = (o, c, k = 1) => { o[3] = c[0] * k; o[4] = c[1] * k; o[5] = c[2] * k; };
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// zones with macro stages, and what lives there
const ZONES = {
  reef: ['nudi', 'mantis', 'seahorse'], softcoral: ['nudi', 'seahorse', 'nudi'], anemone: ['nudi', 'mantis'],
  wall: ['seahorse', 'nudi'], seagrass: ['mantis', 'nudi'], wreck: ['nudi', 'mantis'],
};
// per kind: label, target height above the stage's base, lens distance, elevation of the lens above the target
// (radians), lens angle (degrees), footprint radius
const KIND = {
  nudi: { name: 'Nudibranchs', ht: 0.09, dist: 0.42, el: 0.72, fov: 24, rad: 0.38 },
  mantis: { name: 'Peacock mantis shrimp', ht: 0.11, dist: 0.31, el: 0.55, fov: 22, rad: 0.42 },
  seahorse: { name: 'Pygmy seahorse', ht: 0.245, dist: 0.42, el: 0.1, fov: 14, rad: 0.3 },
};
const CRAWL = TAU / 256;   // rad/s: the nudibranchs' way round the mound (the shader's rate; a whole turn per 256 s)
const CYCLE = 8, STRIKE = 3.92 / CYCLE; // the mantis shrimp's cycle (s) and where in it the strike falls

// ------------------------------------------------------------------------------------------------ material
const VERT = /* glsl */`
attribute vec4 aAn;
attribute vec3 aPiv;
attribute vec3 aAx;
uniform float uTime;
uniform float uSurge;
varying vec3 vXm;
${SURGE}
vec3 xmRot(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * (dot(k, v) * (1.0 - c)); }
float xmHash(float n) { return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
// part kinds (aAn.x): 0 still | 1 nudibranch body, 2 its rhinophores and gills | 3 mantis shrimp body, 4 eye,
// 5 striking claw, 6 feelers and legs, 7 the shell it knocks | 8 sea fan, 9 seahorse. aAn.yz = two part
// parameters, aAn.w = phase.
void xmAnim(inout vec3 p, inout vec3 n) {
  float k = aAn.x, p1 = aAn.y, p2 = aAn.z, ph = aAn.w, t = uTime;
  if (k < 0.5) return;
  if (k < 2.5) {
    if (k < 1.5) p += aAx * (p1 * 0.0018 * sin(t * 2.4 + p2 * 15.0 + ph));  // the mantle's edge ripples from head to tail
    else p.xz += vec2(sin(t * 1.3 + ph), cos(t * 0.97 + ph * 1.7)) * (p1 * p1 * 0.0032);
    float a = t * ${CRAWL.toFixed(8)};                                      // round the axis of the sponge's top
    p = aPiv + xmRot(p - aPiv, aAx, a); n = xmRot(n, aAx, a);
    return;
  }
  if (k < 7.5) {
    float u = fract(t / ${CYCLE.toFixed(1)} + ph) * ${CYCLE.toFixed(1)};   // seconds into the cycle
    vec3 ax = aAx, lat = normalize(cross(vec3(0.0, 1.0, 0.0), ax));
    float cock = smoothstep(3.2, 3.85, u) * (1.0 - step(3.92, u));
    float sw = smoothstep(3.92, 3.97, u) * (1.0 - smoothstep(4.05, 4.5, u));
    if (k > 6.5) {
      // the shell: knocked away by the strike, lies still, then the hermit crab in it walks it back
      float hit = smoothstep(3.95, 4.32, u), back = smoothstep(5.7, 7.9, u), walk = step(5.7, u) * (1.0 - step(7.9, u));
      float hop = sin(clamp((u - 3.95) / 0.37, 0.0, 1.0) * 3.14159);
      vec3 d = xmRot(p - aPiv, lat, -6.28319 * hit); n = xmRot(n, lat, -6.28319 * hit);
      float rock = 0.14 * walk * sin(t * 11.0);
      d = xmRot(d, ax, rock); n = xmRot(n, ax, rock);
      p = aPiv + d + ax * (0.06 * hit * (1.0 - back)) + vec3(0.0, 0.02 * hop, 0.0);
      return;
    }
    float lunge = smoothstep(3.92, 3.98, u) * (1.0 - smoothstep(4.2, 4.5, u));
    float hide = smoothstep(4.3, 4.62, u) * (1.0 - smoothstep(6.1, 7.7, u));
    float slide = 0.026 * lunge - 0.006 * cock - 0.088 * hide;
    if (k > 3.5 && k < 4.5) {
      // an eye on its stalk: it looks about in jumps, each eye on its own
      float r = t * 0.85 + p2 * 7.0, i = floor(r), f = smoothstep(0.72, 1.0, fract(r));
      float yaw = (mix(xmHash(i + p2 * 31.0), xmHash(i + 1.0 + p2 * 31.0), f) - 0.5) * 1.3;
      float pit = (mix(xmHash(i * 1.7 + 5.0 + p2 * 13.0), xmHash((i + 1.0) * 1.7 + 5.0 + p2 * 13.0), f) - 0.5) * 0.8;
      vec3 d = xmRot(xmRot(p - aPiv, vec3(0.0, 1.0, 0.0), yaw), lat, pit);
      n = xmRot(xmRot(n, vec3(0.0, 1.0, 0.0), yaw), lat, pit);
      p = aPiv + d;
    } else if (k > 4.5 && k < 5.5) {
      // the folded claw: drawn back, then thrown forward
      float a = 0.16 * cock - 1.0 * sw;
      p = aPiv + xmRot(p - aPiv, lat, a) + ax * (0.012 * sw);
      n = xmRot(n, lat, a);
    } else if (k > 5.5) {
      p += (lat * sin(t * 5.2 + p2 * 9.0) + vec3(0.0, 1.0, 0.0) * cos(t * 4.1 + p2 * 5.0)) * (p1 * p1 * 0.0035 * (1.0 - hide));
      vec3 q = p - aPiv; q -= ax * dot(q, ax);
      p -= q * (0.62 * hide);                                               // folded to the body inside the burrow
    }
    p += ax * slide;
    return;
  }
  // sea fan and seahorse: the surge everything shares; the seahorse rides the branch it holds and rocks a little
  vec2 S = pSurge((modelMatrix * vec4(aPiv, 1.0)).xyz);
  if (k < 8.5) {
    p.xz += S * (0.012 * p1) + vec2(sin(t * 1.7 + ph), cos(t * 1.3 + ph * 1.3)) * (0.0016 * p2);
    return;
  }
  float a = 0.08 * sin(t * 0.8 + ph) + 0.04 * sin(t * 0.37 + 1.0);
  vec3 d = xmRot(p - aPiv, aAx, a); n = xmRot(n, aAx, a);
  d += n * (p2 * 0.0011 * sin(t * 26.0 + p.y * 900.0));                      // the dorsal fin beats
  p = aPiv + d;
  p.xz += S * (0.012 * p1);
}
`;
let MATC = null, KEEP = null;
function material() {
  if (MATC) return MATC;
  MATC = applyWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, side: THREE.DoubleSide }), {
    key: 'xm-critter', vertexHead: VERT, fragmentHead: 'varying vec3 vXm;\n',
    patch(sh) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 xmP = position; vXm = position; xmAnim(xmP, objectNormal);')
        .replace('#include <begin_vertex>', 'vec3 transformed = xmP;');
      // skin grain fixed to the body (the rest position), fine enough for the macro lens
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n{ vec3 g_ = texture2D(uNoiseTex, vXm.xz * 19.0 + vXm.y * 13.0).rgb; diffuseColor.rgb *= 0.84 + 0.3 * g_.g + 0.14 * (g_.r - 0.5); }');
    },
  });
  KEEP = new THREE.MeshBasicMaterial({ visible: false });
  return MATC;
}

// ------------------------------------------------------------------------------------------------ stage builder
// A Builder plus the per-vertex animation data. part() runs a block of Builder calls and tags the vertices it made:
// the two part parameters are what the block wrote as fx (o[6], o[7] of a grid / tube / blob callback).
class Stage {
  constructor() { this.b = new Builder(); this.an = []; this.piv = []; this.ax = []; this.ga = []; }
  // ground: [x, z, weight] or null: at placement the vertices are lifted by weight x (floor there - floor at the
  // stage's centre); x, z null = each vertex's own place
  part(kind, ph, piv, ax, fn, ground = null) {
    const b = this.b, v0 = b.vc;
    fn(b);
    for (let i = v0; i < b.vc; i++) {
      this.an.push(kind, b.F[i * 2], b.F[i * 2 + 1], ph);
      this.piv.push(piv[0], piv[1], piv[2]); this.ax.push(ax[0], ax[1], ax[2]);
      if (!ground) this.ga.push(0, 0, 0);
      else if (ground[0] === null) this.ga.push(b.P[i * 3], b.P[i * 3 + 2], ground[2]);
      else this.ga.push(ground[0], ground[1], ground[2]);
    }
    return v0;
  }
  // rigid move of everything from vertex v0 on: p' = R p + t (R row-major)
  move(v0, R, tx, ty, tz) {
    this.b.xform(v0, R, tx, ty, tz);
    for (let i = v0 * 3; i < this.piv.length; i += 3) {
      const P = this.piv, A = this.ax, x = P[i], y = P[i + 1], z = P[i + 2], a = A[i], b = A[i + 1], c = A[i + 2];
      P[i] = R[0] * x + R[1] * y + R[2] * z + tx; P[i + 1] = R[3] * x + R[4] * y + R[5] * z + ty; P[i + 2] = R[6] * x + R[7] * y + R[8] * z + tz;
      A[i] = R[0] * a + R[1] * b + R[2] * c; A[i + 1] = R[3] * a + R[4] * b + R[5] * c; A[i + 2] = R[6] * a + R[7] * b + R[8] * c;
    }
  }
  done(extra) {
    const b = this.b;
    return Object.assign({
      vc: b.vc, pos: Float32Array.from(b.P), nor: Float32Array.from(b.N), col: Float32Array.from(b.C),
      an: Float32Array.from(this.an), piv: Float32Array.from(this.piv), ax: Float32Array.from(this.ax), ga: Float32Array.from(this.ga),
      idx: Uint16Array.from(b.I),
    }, extra);
  }
}
// Catmull-Rom through points [x, y, z, r], `sub` steps per span
function spline(pts, sub) {
  const P = [], R = [], n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n - 1, i + 2)];
    for (let k = 0; k < sub; k++) {
      const t = k / sub, t2 = t * t, t3 = t2 * t, q = [];
      for (let j = 0; j < 4; j++) q.push(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - 3 * c[j] + d[j] - a[j]) * t3));
      P.push([q[0], q[1], q[2]]); R.push(Math.max(1e-5, q[3]));
    }
  }
  const e = pts[n - 1];
  P.push([e[0], e[1], e[2]]); R.push(e[3]);
  return { P, R };
}
// a lumpy pebble / rubble piece
function pebble(b, x, y, z, rx, ry, rz, col, seed, k = 0.25, det = 1) {
  const v0 = b.vc, c2 = mixC(col, [1, 1, 1], 0.12);
  b.blob(det, (nx, ny, nz, o) => {
    const d = 1 + k * Math.sin(nx * 2.3 + seed) * Math.sin(ny * 2.9 + seed * 1.7) * Math.sin(nz * 2.6 + seed * 0.6) + 0.12 * Math.sin(nx * 4 + seed) * Math.sin(nz * 5 + seed * 2);
    o[0] = x + nx * rx * d; o[1] = y + ny * ry * d; o[2] = z + nz * rz * d;
    setC(o, mixC(col, c2, hash(seed * 3 + nx * 11 + nz * 17)), 0.75 + 0.35 * (ny * 0.5 + 0.5));
  });
  return v0;
}
// a low mound as a polar grid: prof(rho) -> height for rho 0..1, a skirt down to -0.07 beyond; fn tunes each vertex
function mound(b, R, prof, nu, nv, fn) {
  return b.grid(nu, nv, (u, v, i, j, o) => {
    // (v runs from the rim to the middle so the grid's normals point up)
    const rho = 1.14 * Math.pow(1 - v, 0.85), phi = u * TAU;
    o[0] = rho * R; o[1] = rho <= 1 ? prof(rho) : -(rho - 1) * R * 2.6; o[2] = phi;
    fn(rho, phi, o, i, j);
    const r = o[0], a = o[2];
    o[0] = Math.cos(a) * r; o[2] = Math.sin(a) * r;
  }, { wrapU: true });
}

// ------------------------------------------------------------------------------------------------ nudibranchs
const NUDI_FORMS = [
  // blue with black lines and a white and yellow margin, on an ochre sponge
  { body: L(0x1b55d8), line: L(0x05070d), edge: L(0xf4f1e4), rim: L(0xf2a81d), rh: L(0xf59a1c), gill: L(0xf7b02a), sponge: L(0xc8742a), sponge2: L(0xe09a3a) },
  // orange with white spots and margin, on a lilac sponge
  { body: L(0xf06a12), line: L(0xfdf8ee), edge: L(0xfdf8ee), rim: L(0xfdf8ee), rh: L(0xd9480f), gill: L(0xfbe9d2), sponge: L(0x7a5a9a), sponge2: L(0x9a7fb8) },
  // purple with a pale margin and orange gills and rhinophores, on a yellow-green sponge
  { body: L(0x8a2fb0), line: L(0xb45fd0), edge: L(0xf3e6f7), rim: L(0xf3e6f7), rh: L(0xf7931e), gill: L(0xf9a02c), sponge: L(0x9a9a3a), sponge2: L(0xc2bb55) },
];
// The sponge: a low mound with a flat top tilted toward the lens. The animals crawl in a circle on that plane, round
// its normal through its middle (N_C, N_N): the shader turns them about that axis, and a plane stays under them.
const N_TILT = 0.35, N_C = [0, 0.085, 0], N_N = [0, Math.cos(N_TILT), Math.sin(N_TILT)], N_E2 = [0, Math.sin(N_TILT), -Math.cos(N_TILT)];
const N_FLAT = 0.125, RING = 0.078;
// a point of the top's frame: r, phi in the plane (phi from +x toward the high side), w above it
const nPt = (r, phi, w) => { const c = Math.cos(phi) * r, s = Math.sin(phi) * r; return [N_C[0] + c, N_C[1] + N_E2[1] * s + N_N[1] * w, N_C[2] + N_E2[2] * s + N_N[2] * w]; };
function nudiColour(F, form, a, ca, sa, rim, o) {
  const lat = Math.abs(ca);
  let c = F.body;
  if (form === 0) {
    const ends = sst(0.05, 0.13, a) * (1 - sst(0.88, 0.96, a));
    const line = Math.max(1 - sst(0.05, 0.13, lat), sst(0.4, 0.47, lat) * (1 - sst(0.6, 0.67, lat)));
    c = mixC(c, F.line, line * ends);
    c = mixC(c, F.edge, sst(0.12, 0.4, rim)); c = mixC(c, F.rim, sst(0.55, 0.9, rim));
  } else if (form === 1) {
    const sp = Math.sin(a * 52 + 1.0) * Math.sin(Math.acos(clamp(ca, -1, 1)) * 9.0);
    c = mixC(c, F.line, sst(0.5, 0.8, sp) * (1 - sst(0.05, 0.3, rim)));
    c = mixC(c, F.edge, sst(0.2, 0.55, rim));
  } else {
    c = mixC(c, F.line, 0.5 * sa * sa * (0.6 + 0.4 * Math.sin(a * 37)));
    c = mixC(c, F.edge, sst(0.15, 0.6, rim));
  }
  setC(o, c);
}
// one nudibranch lying along the ring round the mound's axis: theta = where its middle is, len/wid/hgt its size
// one nudibranch lying along the ring: theta = where its middle is, len/wid/hgt its size (it crawls toward +phi)
function nudibranch(S, F, form, theta, r0, len, wid, hgt, ph) {
  // a point of its back: a 0 (tail) .. 1 (head), al 0 (outer edge) .. pi (inner edge); lift = extra height
  const at = (a, al, lift, out) => {
    const e = Math.abs(2 * a - 1);
    const wd = wid * Math.sqrt(Math.max(0, 1 - Math.pow(e, 2.6))) * (0.8 + 0.34 * a);
    const hh = hgt * Math.sqrt(Math.max(0, 1 - Math.pow(e, 3))) * (0.78 + 0.3 * Math.sin(Math.PI * Math.min(1, a * 1.15)));
    const sa = Math.sin(al), ca = Math.cos(al), rim = Math.pow(1 - sa, 4);
    const lt = wd * ca * (1 + 0.16 * Math.pow(1 - sa, 3));
    const w = hh * Math.pow(Math.max(0, sa), 0.75) + 0.0011 + rim * 0.001 * Math.sin(a * 46 + (ca > 0 ? 0 : 2)) + lift;
    const phi = theta + ((a - 0.5) * len) / r0, cx = Math.cos(phi), sx = Math.sin(phi);
    out.p = nPt(r0 + lt, phi, w);
    out.head = [-sx, cx * N_E2[1], cx * N_E2[2]]; out.side = [cx, sx * N_E2[1], sx * N_E2[2]];
    out.rim = rim; out.sa = sa; out.ca = ca;
    return out;
  };
  const q = {}, n = N_N;
  S.part(1, ph, N_C, N_N, (b) => b.grid(26, 46, (u, v, i, j, o) => {
    at(v, u * Math.PI, 0, q);
    o[0] = q.p[0]; o[1] = q.p[1]; o[2] = q.p[2];
    nudiColour(F, form, v, q.ca, q.sa, q.rim, o);
    o[6] = q.rim; o[7] = v;
  }));
  // rhinophores: two ringed clubs on the head
  for (const sd of [-1, 1]) {
    at(0.85, Math.PI / 2 + sd * 0.5, -0.0008, q);
    const d = norm([n[0] * 0.9 + q.head[0] * 0.38 + q.side[0] * 0.22 * -sd, n[1] * 0.9 + q.head[1] * 0.38 + q.side[1] * 0.22 * -sd, n[2] * 0.9 + q.head[2] * 0.38 + q.side[2] * 0.22 * -sd]);
    const hl = hgt * 0.8, rr = [0.6, 0.72, 1.05, 0.86, 1.14, 0.9, 1.1, 0.78, 0.5], pts = [];
    for (let k = 0; k < rr.length; k++) pts.push([q.p[0] + d[0] * hl * (k / 8), q.p[1] + d[1] * hl * (k / 8), q.p[2] + d[2] * hl * (k / 8)]);
    S.part(2, ph + 1.3 + sd, N_C, N_N, (b) => b.tube(pts, rr.map((x) => x * wid * 0.17), 8, (v, a, x, y, z, o) => {
      setC(o, mixC(F.rh, F.edge, form === 1 ? sst(0.7, 1, v) : 0), 0.85 + 0.3 * v); o[6] = v; o[7] = 0;
    }, { tip: true }));
  }
  // gills: a ring of feathery branches on the back, toward the tail
  at(0.25, Math.PI / 2, -0.0006, q);
  const g0 = q.p.slice(), gh = q.head.slice(), gs = q.side.slice();
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU + 0.3, ca = Math.cos(a), sa = Math.sin(a);
    const out = [gh[0] * ca + gs[0] * sa, gh[1] * ca + gs[1] * sa, gh[2] * ca + gs[2] * sa], gl = hgt * (0.82 + 0.2 * hash(k + form * 7)), pts = [], rad = [];
    for (let j = 0; j <= 6; j++) {
      const t = j / 6, o1 = wid * 0.13 + gl * 0.6 * t * t;
      pts.push([g0[0] + out[0] * o1 + n[0] * gl * t, g0[1] + out[1] * o1 + n[1] * gl * t, g0[2] + out[2] * o1 + n[2] * gl * t]);
      rad.push(wid * 0.09 * (1 - 0.72 * t) * (j % 2 ? 1.35 : 0.85));
    }
    S.part(2, ph + k * 0.9, N_C, N_N, (b) => b.tube(pts, rad, 6, (v, an, x, y, z, o) => { setC(o, F.gill, 0.8 + 0.35 * v); o[6] = v; o[7] = 0; }, { tip: true }));
  }
}
function* nudiStage(form) { // (a generator: it yields between parts, so no stage builds a whole template)
  const S = new Stage(), F = NUDI_FORMS[form];
  // the sponge: flat where the animals crawl, lumpy and lobed outside that, falling away to the floor; vents in the middle
  S.part(0, 0, [0, 0, 0], [0, 1, 0], (b) => b.grid(56, 24, (u, v, i, j, o) => {
    const r = 0.25 * Math.pow(v, 1.15), phi = u * TAU, m = sst(0.105, 0.2, r), mid = 1 - sst(0.03, 0.05, r);
    const rr = r * (1 + m * (0.12 * Math.sin(3 * phi + 0.7) + 0.07 * Math.sin(7 * phi + 2.1)));
    const drop = r <= N_FLAT ? 0 : -0.25 * Math.pow((r - N_FLAT) / 0.125, 1.6);
    const p = nPt(rr, phi, drop + m * 0.006 * Math.sin(phi * 9 + r * 150) + mid * 0.003 * Math.sin(phi * 5 + r * 200));
    o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    const sp = hash(i * 7.3 + j * 13.1);
    setC(o, mixC(F.sponge, F.sponge2, 0.5 + 0.5 * Math.sin(phi * 4 + r * 45)), (sp > 0.9 ? 0.55 : 0.8 + 0.3 * sp) * (p[1] < 0 ? 0.6 : 1));
  }, { wrapU: true }), [null, null, 1]);
  // (what lies at the floor follows it; the top must not shear)
  for (let i = 0; i < S.b.vc; i++) S.ga[i * 3 + 2] = 1 - sst(-0.02, 0.03, S.b.P[i * 3 + 1]);
  for (let k = 0; k < 3; k++) {
    const p0 = nPt(0.014 + 0.009 * k, k * 2.1 + 0.4, -0.004), n = N_N, at = (h) => [p0[0] + n[0] * h, p0[1] + n[1] * h, p0[2] + n[2] * h];
    S.part(0, 0, [0, 0, 0], [0, 1, 0], (b) => b.tube([at(0), at(0.02), at(0.028), at(0.0275), at(0.018)], [0.0125, 0.0095, 0.008, 0.0055, 0.0035], 10,
      (v, an, px, py, pz, o, j) => setC(o, F.sponge2, j < 3 ? 0.95 : 0.12), { cap: true }));
  }
  yield;
  const peb = [L(0xb9ad92), L(0x8d8778), L(0xa98f86), L(0xcfc4ad)];
  for (let k = 0; k < 9; k++) {
    const a = k * 0.7 + hash(k + form) * 0.5, r = 0.29 + 0.08 * hash(k * 3 + 1), rx = 0.014 + 0.02 * hash(k * 5 + 2), x = Math.cos(a) * r, z = Math.sin(a) * r;
    S.part(0, 0, [0, 0, 0], [0, 1, 0], (b) => pebble(b, x, rx * 0.25, z, rx, rx * 0.6, rx * (0.7 + 0.5 * hash(k)), peb[k % 4], k * 9.1 + form), [x, z, 1]);
  }
  const t1 = 0.6, t2 = t1 - 1.5;
  yield;
  nudibranch(S, F, form, t1, RING, 0.086, 0.0135, 0.0125, 0.3);
  yield;
  nudibranch(S, F, form, t2, RING - 0.003, 0.07, 0.0115, 0.0105, 2.1);
  yield;
  // the lens looks at the pair's middle, which goes round the axis: `orb` = centre, the middle's offset U at uTime 0
  // and V = axis x U, so its place is centre + U cos(wt) + V sin(wt)
  const tm = (t1 + t2) / 2 + 0.1, U = nPt(RING * 0.8, tm, 0.006).map((q, k) => q - N_C[k]), V = cross(N_N, U);
  return S.done({ kind: 'nudi', tgt: [N_C[0], N_C[1] + 0.006, N_C[2]], orb: [U, V], top: 0.17 });
}

// ------------------------------------------------------------------------------------------------ mantis shrimp
const MR = 0.24, MH = 0.11;
const mProf = (r) => MH * Math.pow(1 - Math.pow(Math.min(1, r / MR), 2.0), 0.7);
function* mantisStage() {
  const S = new Stage();
  const az = 0.2, el = 0.36;                                 // the burrow's axis: a little to one side of the lens, rising
  const ax = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  const X = norm(cross([0, 1, 0], ax)), Yb = cross(ax, X);
  const hd = norm([ax[0], 0, ax[2]]);
  const rm = 0.095, M = [hd[0] * rm, mProf(rm) + 0.004, hd[2] * rm]; // the burrow's mouth on the mound's front
  const sand = L(0xbfb294), sand2 = L(0x9c917c), pink = L(0xb98a94), dark = L(0x3a3630);
  // rubble mound with a pit where the burrow goes in
  S.part(0, 0, [0, 0, 0], [0, 1, 0], (b) => mound(b, MR, (rho) => mProf(rho * MR), 60, 28, (rho, phi, o, i, j) => {
    const m = sst(0.5, 1.0, rho);
    o[0] *= 1 + m * (0.14 * Math.sin(3 * phi + 1.9) + 0.08 * Math.sin(8 * phi + 0.4));
    o[1] += (rho <= 1 ? 1 : 0.3) * (0.004 * Math.sin(phi * 7 + rho * 9) + 0.003 * Math.sin(phi * 4 - rho * 13));
    const sp = hash(i * 5.3 + j * 9.7);
    setC(o, mixC(mixC(sand, sand2, 0.5 + 0.5 * Math.sin(phi * 5 + rho * 11)), pink, sp > 0.9 ? 0.35 : 0), 0.86 + 0.2 * sp);
  }), [null, null, 1]);
  {
    const P = S.b.P, C = S.b.C;
    for (let i = 0; i < S.b.vc; i++) {
      const qx = P[i * 3] - M[0], qy = P[i * 3 + 1] - M[1], qz = P[i * 3 + 2] - M[2], t = qx * ax[0] + qy * ax[1] + qz * ax[2];
      const rad = Math.hypot(qx - ax[0] * t, qy - ax[1] * t, qz - ax[2] * t);
      S.ga[i * 3 + 2] = sst(0.8 * MR, 1.1 * MR, Math.hypot(P[i * 3], P[i * 3 + 2]));
      if (rad > 0.04 || t < -0.05 || t > 0.05) continue;
      const k = 1 - sst(0.02, 0.04, rad);
      P[i * 3] -= ax[0] * 0.1 * k; P[i * 3 + 1] -= ax[1] * 0.1 * k; P[i * 3 + 2] -= ax[2] * 0.1 * k;
      C[i * 3] *= 1 - 0.8 * k; C[i * 3 + 1] *= 1 - 0.8 * k; C[i * 3 + 2] *= 1 - 0.8 * k;
    }
    S.b.smooth(0, 0);
  }
  yield;
  // the burrow: a dark tube, a collar of rubble round its mouth
  const R = [X[0], Yb[0], ax[0], X[1], Yb[1], ax[1], X[2], Yb[2], ax[2]];
  let v0 = S.part(0, 0, [0, 0, 0], [0, 1, 0], (b) => b.tube([[0, 0, 0.006], [0, 0, -0.01], [0, 0, -0.06], [0, 0, -0.13]], [0.0245, 0.0235, 0.022, 0.02], 14,
    (v, an, x, y, z, o, j) => setC(o, mixC(sand2, dark, j ? 1 : 0.35), j > 1 ? 0.12 : j ? 0.4 : 1), { cap: true }));
  S.move(v0, R, M[0], M[1], M[2]);
  for (let k = 0; k < 8; k++) {
    const a = k * (TAU / 8) + 0.3, rr = 0.033 + 0.006 * hash(k), c = [M[0] + (X[0] * Math.cos(a) + Yb[0] * Math.sin(a)) * rr, 0, M[2] + (X[2] * Math.cos(a) + Yb[2] * Math.sin(a)) * rr];
    c[1] = Math.max(mProf(Math.hypot(c[0], c[2])), M[1] + (X[1] * Math.cos(a) + Yb[1] * Math.sin(a)) * rr - 0.004);
    const s = 0.009 + 0.008 * hash(k * 3 + 5);
    S.part(0, 0, [0, 0, 0], [0, 1, 0], (b) => pebble(b, c[0], c[1], c[2], s, s * 0.7, s * 0.9, [sand, L(0xc9b7a8), sand2, L(0xd8cfbb)][k % 4], k * 4.3, 0.3, 2));
  }
  const peb = [L(0xb9ad92), L(0x8d8778), L(0xc9a9a0), L(0xcfc4ad)];
  for (let k = 0; k < 10; k++) {
    const a = k * 0.63 + 2.2 + hash(k + 40) * 0.4, r = 0.27 + 0.1 * hash(k * 3 + 41), rx = 0.012 + 0.02 * hash(k * 5 + 42), x = Math.cos(a) * r, z = Math.sin(a) * r;
    S.part(0, 0, [0, 0, 0], [0, 1, 0], (b) => pebble(b, x, rx * 0.25, z, rx, rx * 0.6, rx * (0.7 + 0.5 * hash(k)), peb[k % 4], k * 7.7 + 3), [x, z, 1]);
  }

  yield;
  // ---- the animal, in its own frame (x right, y up, z forward out of the burrow), moved to the mouth at the end
  const vA = S.b.vc, ZB = [0, 0, 1], O0 = [0, 0, 0];
  const green = L(0x2f9a58), teal = L(0x1c8f96), dkg = L(0x15502f), red = L(0xd8401c), orange = L(0xf2a52a), cream = L(0xe9e0c4), brown = L(0x5a3418);
  const part = (kind, piv, fn) => S.part(kind, 0, piv, ZB, fn);
  // trunk and carapace
  {
    const pts = [], rad = [];
    for (let z = -0.1; z <= 0.0361; z += 0.004) {
      pts.push([0, 0, z]);
      const seg = z < 0.002 ? Math.pow(Math.abs(Math.sin((z / 0.0115) * Math.PI)), 0.35) : 1;
      rad.push(0.0128 * (0.93 + 0.07 * seg) * (1 - 0.34 * sst(0.022, 0.036, z)));
    }
    const v = part(3, O0, (b) => b.tube(pts, rad, 18, (vv, a, x, y, z, o, j) => {
      const zz = pts[j][2], up = y / (rad[j] || 1), side = Math.abs(x) / (rad[j] || 1);
      const seg = zz < 0.002 ? Math.pow(Math.abs(Math.sin((zz / 0.0115) * Math.PI)), 0.35) : 1;
      let c = mixC(teal, green, sst(-0.3, 0.6, up));
      c = mixC(c, dkg, (1 - seg) * 0.8);
      if (zz < 0.002 && seg > 0.55 && seg < 0.8) c = mixC(c, red, 0.45);            // red-lined segment edges
      if (zz > 0.004 && zz < 0.031 && side > 0.62 && up > -0.5 && up < 0.55) {       // spotted patch on the carapace's side
        const sp = hash(Math.round(zz * 500) * 3.7 + Math.round(up * 5) * 11.3);
        c = sp > 0.45 ? cream : brown;
      }
      if (up < -0.55) c = mixC(c, red, 0.5);
      setC(o, c);
    }, { tip: true }));
    S.b.xform(v, [1, 0, 0, 0, 1, 0, 0, 0, 1], 0, 0, 0, 1, 0.84, 1);
  }
  // head block the eyes stand on, and the rostral plate
  part(3, O0, (b) => pebble(b, 0, 0.0035, 0.0375, 0.0062, 0.0042, 0.0052, green, 77, 0.05));
  yield;
  // eyes on stalks
  for (const sd of [-1, 1]) {
    const pv = [sd * 0.0042, 0.0058, 0.039], d = norm([sd * 0.5, 0.74, 0.45]), e = [pv[0] + d[0] * 0.0095, pv[1] + d[1] * 0.0095, pv[2] + d[2] * 0.0095];
    const u1 = norm(cross(d, [0, 0, 1])), u2 = cross(d, u1), violet = L(0x9a86e0), band = L(0x2a1c48), rose = L(0xe6a8d8);
    S.part(4, 0, pv, ZB, (b) => {
      b.tube([pv, [pv[0] + d[0] * 0.004, pv[1] + d[1] * 0.004, pv[2] + d[2] * 0.004], [pv[0] + d[0] * 0.0075, pv[1] + d[1] * 0.0075, pv[2] + d[2] * 0.0075]], [0.0017, 0.0015, 0.002], 8,
        (v, a, x, y, z, o) => { setC(o, mixC(green, violet, v)); o[6] = 0; o[7] = sd > 0 ? 0.71 : 0.13; });
      b.blob(2, (nx, ny, nz, o) => {
        // long axis along the stalk; a dark band round the middle, a dark spot facing forward
        o[0] = e[0] + d[0] * ny * 0.0054 + u1[0] * nx * 0.0034 + u2[0] * nz * 0.0034;
        o[1] = e[1] + d[1] * ny * 0.0054 + u1[1] * nx * 0.0034 + u2[1] * nz * 0.0034;
        o[2] = e[2] + d[2] * ny * 0.0054 + u1[2] * nx * 0.0034 + u2[2] * nz * 0.0034;
        const fz = d[2] * ny + u1[2] * nx + u2[2] * nz;
        let c = mixC(violet, rose, 0.5 + 0.5 * ny);
        c = mixC(c, band, 1 - sst(0.1, 0.24, Math.abs(ny)));
        c = mixC(c, band, sst(0.8, 0.93, fz) * 0.9);
        setC(o, c); o[6] = 0; o[7] = sd > 0 ? 0.71 : 0.13;
      });
    });
  }
  // antennules: a stalk and two whips each
  for (const sd of [-1, 1]) {
    const a0 = [sd * 0.0022, 0.0026, 0.04], a1 = [sd * 0.0045, 0.006, 0.05], a2 = [sd * 0.0065, 0.011, 0.058];
    part(6, O0, (b) => {
      b.tube([a0, a1, a2], [0.0011, 0.001, 0.0009], 6, (v, a, x, y, z, o) => { setC(o, red); o[6] = v * 0.4; o[7] = 0.2 + sd * 0.1; });
      for (const w of [-1, 1]) b.tube([a2, [a2[0] + sd * 0.004 + w * 0.003, a2[1] + 0.007, a2[2] + 0.008], [a2[0] + sd * 0.009 + w * 0.007, a2[1] + 0.012 + w * 0.003, a2[2] + 0.018]], [0.0006, 0.00045, 0.0002], 5,
        (v, a, x, y, z, o, j) => { setC(o, mixC(orange, cream, j % 2)); o[6] = 0.4 + 0.6 * v; o[7] = 0.5 + sd * 0.2 + w * 0.1; }, { tip: true });
    });
  }
  // antennal scales: two flat paddles held out to the sides
  for (const sd of [-1, 1]) {
    const c = [sd * 0.0185, 0.001, 0.041], dl = norm([sd * 0.82, 0.12, 0.55]), dw = norm(cross([0, 1, 0], dl)), dt = cross(dl, dw), rimC = L(0x7a1410);
    part(6, O0, (b) => b.blob(2, (nx, ny, nz, o) => {
      o[0] = c[0] + dl[0] * nx * 0.0115 + dw[0] * nz * 0.0056 + dt[0] * ny * 0.0008;
      o[1] = c[1] + dl[1] * nx * 0.0115 + dw[1] * nz * 0.0056 + dt[1] * ny * 0.0008;
      o[2] = c[2] + dl[2] * nx * 0.0115 + dw[2] * nz * 0.0056 + dt[2] * ny * 0.0008;
      setC(o, mixC(orange, rimC, sst(0.72, 0.95, Math.hypot(nx, nz)))); o[6] = 0.35 + 0.3 * (nx + 1); o[7] = 0.6 + sd * 0.25;
    }));
  }
  yield;
  // the raptorial claws, folded under the head: upper arm, the folded fore part, and the club at the fold
  for (const sd of [-1, 1]) {
    const sh = [sd * 0.0112, -0.0035, 0.018], eb = [sh[0] + sd * 0.0022, sh[1] - 0.0112, sh[2] + 0.0125], wr = [sh[0] + sd * 0.003, sh[1] - 0.0015, sh[2] + 0.021];
    const clubC = L(0xf58a62), white = L(0xf6ead8);
    S.part(5, 0, sh, ZB, (b) => {
      b.tube([sh, [(sh[0] + eb[0]) / 2 + sd * 0.0012, (sh[1] + eb[1]) / 2, (sh[2] + eb[2]) / 2 - 0.001], eb], [0.0036, 0.005, 0.0044], 9, (v, a, x, y, z, o) => setC(o, mixC(red, white, sst(0.55, 0.8, Math.sin(a * 2 + v * 6))), 0.9));
      b.tube([eb, [(wr[0] + eb[0]) / 2 + sd * 0.001, (wr[1] + eb[1]) / 2 - 0.001, (wr[2] + eb[2]) / 2 + 0.003], wr], [0.004, 0.0036, 0.0022], 8, (v, a, x, y, z, o) => setC(o, mixC(red, orange, v)), { tip: true });
      b.blob(2, (nx, ny, nz, o) => {
        o[0] = eb[0] + nx * 0.0052; o[1] = eb[1] - 0.0012 + ny * 0.0056; o[2] = eb[2] + 0.001 + nz * 0.0058;
        setC(o, mixC(clubC, white, sst(0.2, 0.9, nz - ny * 0.4)));
      });
    });
  }
  // legs reaching to the burrow's rim
  for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) {
    const z = 0.014 - k * 0.011, a = [sd * 0.007, -0.008, z], kn = [sd * 0.016, -0.011, z + 0.008], f = [sd * 0.02, -0.021, z + 0.014];
    part(6, O0, (b) => b.tube([a, kn, f], [0.0011, 0.0009, 0.0005], 5, (v, an, x, y, zz, o) => { setC(o, mixC(red, orange, v)); o[6] = v * 0.7; o[7] = k * 0.3 + sd * 0.2 + 0.5; }, { tip: true }));
  }
  const body = [M[0] + ax[0] * 0.016, M[1] + ax[1] * 0.016 + 0.002, M[2] + ax[2] * 0.016];
  S.move(vA, R, body[0], body[1], body[2]);
  // (body parts: the axis is the burrow's; kind 3 / 6 use the body's origin as the point the fold shrinks toward)

  yield;
  // ---- the shell on the mound in front of the burrow (a hermit crab's): the strike knocks it 6 cm down the slope,
  // across the view
  const sx = norm([hd[2], 0, -hd[0]]);
  const onM = (x, z) => [x, mProf(Math.hypot(x, z)) + 0.0064, z];
  const sc = onM(M[0] + hd[0] * 0.05 + sx[0] * 0.012, M[2] + hd[2] * 0.05 + sx[2] * 0.012), se = onM(sc[0] + hd[0] * 0.03 + sx[0] * 0.05, sc[2] + hd[2] * 0.03 + sx[2] * 0.05);
  const kd = norm([se[0] - sc[0], se[1] - sc[1], se[2] - sc[2]]);
  const shellC = L(0xeadfc6), shellB = L(0x8a5a34), leg = L(0xc8502a);
  S.part(7, 0, sc, kd, (b) => {
    const v = b.lathe(12, 14, (t) => [0.0066 * Math.pow(1 - t, 0.8) * (1 + 0.13 * Math.cos(t * TAU * 3.5)) * sst(0, 0.06, t) + 0.0004, (t - 0.42) * 0.019], null,
      (t, a, x, y, z, o) => setC(o, mixC(shellC, shellB, 0.55 * sst(0.3, 0.7, Math.sin(t * TAU * 3.5 + a * 0.5))), 0.9 + 0.2 * Math.sin(a)));
    // on its side, the spire pointing along the slope's contour
    b.xform(v, [sx[0], hd[0], 0, 0, 0, 1, sx[2], hd[2], 0], sc[0], sc[1], sc[2]);
    for (let k = 0; k < 3; k++) {
      const o0 = [sc[0] + hd[0] * 0.006 + sx[0] * (k - 1) * 0.003, sc[1] - 0.003, sc[2] + hd[2] * 0.006 + sx[2] * (k - 1) * 0.003];
      b.tube([o0, [o0[0] + hd[0] * 0.004, sc[1] - 0.0035, o0[2] + hd[2] * 0.004], [o0[0] + hd[0] * 0.006 + sx[0] * (k - 1) * 0.002, sc[1] - 0.0066, o0[2] + hd[2] * 0.006 + sx[2] * (k - 1) * 0.002]], [0.0008, 0.0007, 0.0004], 4, (t, a, x, y, z, o) => setC(o, leg));
    }
  });
  return S.done({ kind: 'mantis', tgt: [M[0] + ax[0] * 0.045, M[1] + ax[1] * 0.045 - 0.004, M[2] + ax[2] * 0.045], top: MH + 0.06, period: CYCLE, at: STRIKE });
}

// ------------------------------------------------------------------------------------------------ pygmy seahorse
const FAN_FORMS = [
  { stem: L(0xb0486a), polyp: L(0xf4c6d0), horse: L(0xd6c6d6), knob: L(0xe2506e), rock: L(0x7d776c) },   // pink fan, pale grey animal with red knobs
  { stem: L(0xd49a1a), polyp: L(0xf7e3a0), horse: L(0xeccf62), knob: L(0xe8762a), rock: L(0x857c6a) },   // yellow fan, yellow animal with orange knobs
];
const FAN_Y0 = 0.06, FAN_TOP = 0.37, GRIP_Y = 0.212;
const fanW = (y) => Math.pow(sst(FAN_Y0, FAN_TOP + 0.02, y), 1.2);
function* seahorseStage(form) {
  const S = new Stage(), F = FAN_FORMS[form], fb = [0, FAN_Y0, 0], ZA = [0, 0, 1];
  // the rock the fan grows from
  S.part(0, 0, [0, 0, 0], [0, 1, 0], (b) => b.blob(2, (nx, ny, nz, o) => {
    const d = 1 + 0.2 * Math.sin(nx * 5 + 1) * Math.sin(nz * 4 + 2) + 0.1 * Math.sin(ny * 9 + nx * 7);
    o[0] = nx * 0.115 * d; o[1] = 0.012 + ny * 0.062 * d; o[2] = nz * 0.095 * d;
    const sp = hash(nx * 31 + ny * 57 + nz * 13);
    setC(o, sp > 0.8 ? L(0xa87a8c) : sp < 0.15 ? L(0xb89a4a) : F.rock, 0.7 + 0.4 * (ny * 0.5 + 0.5));
  }));
  yield;
  // the fan: a stem with side branches in one plane (x, y), branching again; knobbly with polyps
  const segs = [];
  let seed = 11 + form * 100;
  const rnd = () => hash(seed++);
  const grow = (x, y, ang, len, r, depth) => {
    const n = depth === 0 ? 7 : depth === 1 ? 4 : depth === 2 ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const a = ang + (depth === 0 ? 0.07 * Math.sin(k * 2.3) : (rnd() - 0.5) * 0.3 - 0.06 * Math.sign(Math.sin(ang)));
      const l = len * (0.85 + 0.3 * rnd()), x1 = x + Math.sin(a) * l, y1 = y + Math.cos(a) * l, r1 = r * (depth === 0 ? 0.88 : 0.8);
      if (Math.abs(x1) > 0.17 || y1 > FAN_TOP || y1 < 0.09) return;
      segs.push({ x0: x, y0: y, x1, y1, r0: r, r1, depth });
      if (depth < 3 && rnd() < [1, 0.85, 0.45][depth]) {
        // side branches alternate; the ones beside the animal go behind its back (-x), so its front stays clear
        const side = depth === 0 ? (k % 2 ? 1 : -1) : rnd() < 0.5 ? -1 : 1;
        const sdd = depth === 0 && Math.abs(y1 - 0.22) < 0.05 ? -1 : side;
        grow(x1, y1, a + sdd * (0.65 + 0.3 * rnd()), l * (depth === 0 ? 1.0 : 0.82), r1 * 0.72, depth + 1);
      }
      x = x1; y = y1; r = r1; ang = a;
    }
  };
  grow(0, FAN_Y0 - 0.01, 0, 0.048, 0.0052, 0);
  for (const g of segs) {
    const near = Math.hypot((g.x0 + g.x1) / 2, (g.y0 + g.y1) / 2 - (GRIP_Y + 0.012)) < 0.085;
    const len = Math.hypot(g.x1 - g.x0, g.y1 - g.y0), n = near ? Math.max(3, Math.round(len / 0.0042)) : 2, pts = [], rad = [];
    for (let j = 0; j <= n; j++) {
      const t = j / n;
      pts.push([lerp(g.x0, g.x1, t), lerp(g.y0, g.y1, t), 0.0012 * Math.sin(g.x0 * 90 + t * 2)]);
      rad.push(lerp(g.r0, g.r1, t) * (near ? (j % 2 ? 1.42 : 0.92) : 1.15));
    }
    const ph = hash(g.x0 * 37 + g.y0 * 91) * 6, tw = g.depth >= 2 ? 1 : g.depth === 1 ? 0.4 : 0;
    S.part(8, ph, fb, ZA, (b) => b.tube(pts, rad, near ? 7 : 4, (v, a, x, y, z, o, j) => {
      const pol = near ? (j % 2 ? 1 : 0) * (0.6 + 0.4 * Math.sin(a * 3 + j)) : 0.35 + 0.3 * hash(j * 7 + g.x0 * 50);
      setC(o, mixC(F.stem, F.polyp, pol), 0.85 + 0.2 * Math.sin(a));
      o[6] = fanW(y); o[7] = tw * sst(0.0, 1.0, v);
    }, { tip: true }));
  }
  yield;
  // the seahorse: tail wound round the stem at the grip, body upright in front of the fan, facing +x
  let gx = 0, rs = 0.004;
  for (const g of segs) if (g.depth === 0 && g.y0 <= GRIP_Y && g.y1 >= GRIP_Y) { const t = (GRIP_Y - g.y0) / (g.y1 - g.y0); gx = lerp(g.x0, g.x1, t); rs = lerp(g.r0, g.r1, t) * 1.2; }
  const h = 0.036, G = [gx, GRIP_Y, 0], wG = fanW(GRIP_Y), php = 1.7;
  const sp = [];
  for (let k = 0; k <= 10; k++) { // the tail's turns round the stem, from the tip up
    const t = k / 10, a = -2.2 + t * 1.45 * TAU, rt = 0.0006 + 0.0016 * t, rh = rs + rt;
    sp.push([gx + Math.sin(a) * rh, GRIP_Y - 0.007 + 0.009 * t, Math.cos(a) * rh, rt]);
  }
  const zf = 0.0082;
  for (const q of [[0.035, 0.12, 0.062], [0.085, 0.27, 0.1], [0.135, 0.43, 0.136], [0.105, 0.59, 0.12], [0.06, 0.73, 0.09], [0.095, 0.86, 0.1], [0.215, 0.905, 0.108], [0.33, 0.845, 0.056], [0.425, 0.8, 0.036]]) sp.push([gx + q[0] * h, GRIP_Y + q[1] * h, zf, q[2] * h]);
  const sl = spline(sp, 4), nP = sl.P.length;
  const part9 = (fn) => S.part(9, php, G, ZA, fn);
  part9((b) => b.tube(sl.P, sl.R, 12, (v, a, x, y, z, o, j) => {
    const rib = 0.5 + 0.5 * Math.sin(j * 1.9);                   // faint body rings
    setC(o, mixC(F.horse, F.knob, 0.1 * rib), 0.82 + 0.25 * Math.sin(a + 1));
    o[6] = wG; o[7] = 0;
  }, { tip: true }));
  yield;
  // the knobs that make it look like the fan's polyps
  const frame = (j) => {
    const a = sl.P[Math.max(0, j - 1)], c = sl.P[Math.min(nP - 1, j + 1)], t = norm([c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
    const nu = norm([-t[1], t[0], 0]);
    return { p: sl.P[j], r: sl.R[j], nu, bz: cross(t, nu) };
  };
  let kn = 0;
  for (let j = 44; j < nP - 6; j += 3) for (const an of [0.6 + (kn % 2) * 0.5, 2.5 + (kn % 3) * 0.4, 4.2 + (kn % 2) * 0.7]) {
    kn++;
    if (hash(kn * 3.3) < 0.25) continue;
    const f = frame(j), ca = Math.cos(an), sa = Math.sin(an), d = [f.nu[0] * ca + f.bz[0] * sa, f.nu[1] * ca + f.bz[1] * sa, f.nu[2] * ca + f.bz[2] * sa];
    const rr = h * (0.036 + 0.026 * hash(kn * 7.1)), c = [f.p[0] + d[0] * f.r * 0.86, f.p[1] + d[1] * f.r * 0.86, f.p[2] + d[2] * f.r * 0.86];
    part9((b) => b.blob(1, (nx, ny, nz, o) => { o[0] = c[0] + nx * rr; o[1] = c[1] + ny * rr; o[2] = c[2] + nz * rr; setC(o, F.knob, 0.85 + 0.3 * (ny * 0.5 + 0.5)); o[6] = wG; o[7] = 0; }));
  }
  yield;
  // eyes, and the fin on its back
  const hd = sl.P[nP - 9];
  for (const sd of [-1, 1]) part9((b) => b.blob(1, (nx, ny, nz, o) => {
    o[0] = hd[0] + 0.0012 + nx * 0.0011; o[1] = hd[1] + 0.0008 + ny * 0.0011; o[2] = hd[2] + sd * h * 0.098 + nz * 0.0009;
    setC(o, [0.02, 0.02, 0.025]); o[6] = wG; o[7] = 0;
  }));
  {
    const f0 = frame(49), f1 = frame(58), fin = L(0xf0e6ee);
    part9((b) => b.grid(5, 2, (u, v, i, j, o) => {
      const px = lerp(f0.p[0], f1.p[0], u), py = lerp(f0.p[1], f1.p[1], u), rr = lerp(f0.r, f1.r, u), out = rr * 0.9 + v * h * 0.11 * Math.sin(Math.PI * (0.15 + 0.7 * u));
      o[0] = px - out; o[1] = py + v * h * 0.03; o[2] = zf + 0.0004 * Math.sin(u * 9);
      setC(o, mixC(F.horse, fin, v)); o[6] = wG; o[7] = v;
    }));
  }
  return S.done({ kind: 'seahorse', tgt: [gx + 0.006, GRIP_Y - 0.014, zf], top: FAN_TOP + 0.02 });
}

const TPL = new Map();
function* template(kind, variant) {
  const key = kind + variant;
  let t = TPL.get(key);
  if (!t) { t = yield* (kind === 'nudi' ? nudiStage(variant) : kind === 'mantis' ? mantisStage() : seahorseStage(variant)); TPL.set(key, t); }
  return t;
}
const VARIANTS = { nudi: 3, mantis: 1, seahorse: 2 };
// why spots were turned down, and how many stages were made (tools read it)
export const STAT = { chunks: 0, tries: 0, depth: 0, slope: 0, obs: 0, reach: 0, fan: 0, cand: 0, scanBad: 0, made: 0 };

// ------------------------------------------------------------------------------------------------ placement
// the template turned so its +z looks along (hx, hs) (x, travel) and set down at (x, y, s): a mesh in chunk coordinates
function stageMesh(ctx, t, x, y, s, hx, hs, ph, tier) {
  const sn = hx, cs = -hs, zl = -(s - ctx.s0), n = t.vc;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), piv = new Float32Array(n * 3), ax = new Float32Array(n * 3), an = new Float32Array(t.an);
  const rot = (A, B, i, tx, ty, tz) => { const px = A[i], pz = A[i + 2]; B[i] = cs * px + sn * pz + tx; B[i + 1] = A[i + 1] + ty; B[i + 2] = cs * pz - sn * px + tz; };
  for (let i = 0; i < n * 3; i += 3) {
    rot(t.pos, pos, i, x, y, zl); rot(t.nor, nor, i, 0, 0, 0); rot(t.piv, piv, i, x, y, zl); rot(t.ax, ax, i, 0, 0, 0);
    const w = t.ga[i + 2];
    if (w > 0) { // seated on the floor where it is (pebbles, the shell, the mounds' skirts)
      const gx = t.ga[i], gz = t.ga[i + 1], wx = cs * gx + sn * gz + x, wz = cs * gz - sn * gx + zl, dy = (ctx.floorAt(wx, ctx.s0 - wz) - y) * w;
      pos[i + 1] += dy;
      if (an[(i / 3) * 4] > 6.5) piv[i + 1] += dy;
    }
  }
  if (ph) for (let i = 0; i < n; i++) if (an[i * 4] > 2.5 && an[i * 4] < 7.5) an[i * 4 + 3] = ph;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(t.col, 3));
  g.setAttribute('aAn', new THREE.BufferAttribute(an, 4));
  g.setAttribute('aPiv', new THREE.BufferAttribute(piv, 3));
  g.setAttribute('aAx', new THREE.BufferAttribute(ax, 3));
  g.setIndex(new THREE.BufferAttribute(t.idx, 1));
  const c = new THREE.Vector3(x, y + t.top * 0.5, zl);
  g.boundingSphere = new THREE.Sphere(c.clone(), 0.5);
  const m = new THREE.Mesh(g, material());
  // drawn only from close by: a LOD of its own (the chunk-level 'near' distance is 45-70 m)
  const lod = new THREE.LOD();
  lod.position.copy(c); lod.updateMatrix(); lod.matrixAutoUpdate = false;
  m.position.copy(c).negate(); m.updateMatrix(); m.matrixAutoUpdate = false;
  lod.addLevel(m, 0); lod.addLevel(new THREE.Object3D(), tier === 'low' ? 14 : 22);
  lod.geometry = g; // (finishNB disposes mesh.geometry of what it is given)
  lod.userData.macro = t.kind;
  return lod;
}
// an invisible sheet over the lens's fan and the stage (the far field keeps its items from under hero meshes)
function keepOut(ctx, c) {
  const z = (s) => -(s - ctx.s0), P = [c.ax, c.ay, z(c.as), c.bx, c.by, z(c.bs), c.sx, c.sy, z(c.ss)];
  const r = 0.5, y = c.fy + 0.35;
  P.push(c.x - r, y, z(c.s - r), c.x + r, y, z(c.s - r), c.x + r, y, z(c.s + r), c.x - r, y, z(c.s + r));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P), 3));
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from([0, 1, 2, 3, 4, 5, 3, 5, 6]), 1));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, KEEP);
  m.visible = false; m.matrixAutoUpdate = false;
  return m;
}

// Does a prop vertex at (x, y, s) spoil candidate c? On the stage's spot, in the fan the lens crosses (plan view:
// the triangle route-line A-B and the stand point S; the lens is at the height interpolated across it), or at the
// stand point itself.
function spoils(ctx, c, x, y, s) {
  if (y - ctx.floorAt(x, s) < 0.05) return false;
  const dx = x - c.x, ds = s - c.s;
  if (dx * dx + ds * ds < c.rad * c.rad) return y > c.fy + 0.04;
  const ex = x - c.sx, ey = y - c.sy, es = s - c.ss;
  if (ex * ex + ey * ey + es * es < 0.2) return true;
  // barycentric coordinates in the fan
  const d = (c.bs - c.ss) * (c.ax - c.sx) + (c.sx - c.bx) * (c.as - c.ss);
  const wa = ((c.bs - c.ss) * (x - c.sx) + (c.sx - c.bx) * (s - c.ss)) / d, wb = ((c.ss - c.as) * (x - c.sx) + (c.ax - c.sx) * (s - c.ss)) / d, ws = 1 - wa - wb;
  if (wa < -0.08 || wb < -0.08 || ws < -0.25) return false;
  return y > wa * c.ay + wb * c.by + Math.max(0, ws) * c.sy - 0.42;
}
// every vertex of the props already in the chunk against the candidates (sliced)
function* scan(ctx, C, Y) {
  const s0 = ctx.s0, meshes = [], copies = [], M = new THREE.Matrix4(), v = new THREE.Vector3();
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const c of C) {
    c.bx0 = Math.min(c.ax, c.bx, c.sx, c.x) - 0.6; c.bx1 = Math.max(c.ax, c.bx, c.sx, c.x) + 0.6;
    c.bz0 = -Math.max(c.as, c.bs, c.ss, c.s) - 0.6 + s0; c.bz1 = -Math.min(c.as, c.bs, c.ss, c.s) + 0.6 + s0;
    x0 = Math.min(x0, c.bx0); x1 = Math.max(x1, c.bx1); z0 = Math.min(z0, c.bz0); z1 = Math.max(z1, c.bz1);
  }
  /* (the Node audit's mock chunk has no meshes) */
  if (ctx.group && ctx.group.traverse) ctx.group.traverse((m) => { if (m.userData.scans) copies.push(m.userData.scans); if (m.isMesh && m.geometry && !m.userData.fineTwin && m.material && !m.material.transparent && m.material.depthWrite !== false && m.material !== KEEP) meshes.push(m); });
  const test = (x, y, z) => {
    for (let k = 0; k < C.length; k++) {
      const c = C[k];
      if (c.bad || x < c.bx0 || x > c.bx1 || z < c.bz0 || z > c.bz1) continue;
      if (spoils(ctx, c, x, y, s0 - z)) c.bad = true;
    }
  };
  for (const L of copies) for (const e of L) { // scanned corals (scans.js): their coarse copies stand for them
    const z = e.z - e.oz, r = e.r + 0.6;
    if (e.x < x0 - r || e.x > x1 + r || z < z0 - r || z > z1 + r || !e.rc.lods) continue;
    if (Y.over()) { yield; Y.reset(); }
    const P = e.rc.lods[2].attributes.position.array, m = e.M;
    for (let i = 0; i < P.length; i += 3) test(m[0] * P[i] + m[3] * P[i + 1] + m[6] * P[i + 2] + m[9], m[1] * P[i] + m[4] * P[i + 1] + m[7] * P[i + 2] + m[10], m[2] * P[i] + m[5] * P[i + 1] + m[8] * P[i + 2] + m[11]);
  }
  for (const m of meshes) {
    // the mesh's matrix relative to the chunk group
    M.identity();
    for (let o = m; o && o !== ctx.group; o = o.parent) { if (o.matrixAutoUpdate) o.updateMatrix(); M.premultiply(o.matrix); }
    const e = M.elements, id = e[0] === 1 && e[5] === 1 && e[10] === 1 && !e[12] && !e[13] && !e[14] && !e[1] && !e[2] && !e[4] && !e[6] && !e[8] && !e[9];
    const geo = m.geometry, bs = geo.boundingSphere;
    if (m.isInstancedMesh) {
      if (!geo.boundingBox) geo.computeBoundingBox();
      const bb = geo.boundingBox, A = m.instanceMatrix.array, I = new THREE.Matrix4();
      for (let i = 0; i < m.count; i++) {
        I.fromArray(A, i * 16).premultiply(M);
        const q = I.elements;
        if (q[12] < x0 - 3 || q[12] > x1 + 3 || q[14] < z0 - 3 || q[14] > z1 + 3) continue;
        for (let k = 0; k < 9; k++) {
          if (k < 8) v.set(k & 1 ? bb.max.x : bb.min.x, k & 2 ? bb.max.y : bb.min.y, k & 4 ? bb.max.z : bb.min.z); else v.set((bb.min.x + bb.max.x) / 2, bb.max.y, (bb.min.z + bb.max.z) / 2);
          v.applyMatrix4(I); test(v.x, v.y, v.z);
        }
        if ((i & 255) === 255 && Y.over()) { yield; Y.reset(); }
      }
      continue;
    }
    const P = geo.attributes.position && geo.attributes.position.array;
    if (!P) continue;
    if (bs) {
      v.copy(bs.center).applyMatrix4(M);
      if (v.x + bs.radius < x0 || v.x - bs.radius > x1 || v.z + bs.radius < z0 || v.z - bs.radius > z1) continue;
    }
    for (let i = 0; i < P.length; i += 3) {
      let x = P[i], y = P[i + 1], z = P[i + 2];
      if (!id) { v.set(x, y, z).applyMatrix4(M); x = v.x; y = v.y; z = v.z; }
      if (x >= x0 && x <= x1 && z >= z0 && z <= z1) test(x, y, z);
      if ((i & 8191) === 8190 && Y.over()) { yield; Y.reset(); }
    }
    if (Y.over()) { yield; Y.reset(); }
  }
}

export function register(terrain, env) {
  const reg = env && env.obstacles, oq = [];
  const obsClear = (x, y, s, r) => {
    if (!reg) return true;
    reg.query(x, s, r + 1.5, oq);
    for (let i = 0; i < oq.length; i++) if (Obstacles.dist(oq[i], x, y, s, null) < r) return false;
    return true;
  };
  function* layout(ctx) {
    const sm = ctx.s0 + 32;
    let zone = null, wz = 0.6;
    for (const k in ZONES) { const w = ctx.weightOf(sm, k); if (w > wz) { wz = w; zone = k; } }
    if (!zone) return null;
    material();
    // (where spots are easy to find, not every chunk gets a stage: 4-7k triangles each)
    if (hash(Math.round(ctx.s0 / 64) * 7.31 + 0.5) > (zone === 'reef' || zone === 'wall' ? 1 : 0.7)) return null;
    const rng = chunkRng(ctx, 0x6d6163), pc = pathCache(ctx), Y = slice(1.5), ci = Math.round(ctx.s0 / 64);
    const kinds = ZONES[zone], kind = kinds[((ci % kinds.length) + kinds.length) % kinds.length], K = KIND[kind];
    // candidate spots
    const C = [];
    STAT.chunks++;
    for (let t = 0; t < 40 && C.length < 6; t++) {
      STAT.tries++;
      const sr = ctx.s0 + 7 + rng() * 52, side = rng() < 0.5 ? -1 : 1, lat = 1.2 + rng() * 0.6;
      if (ctx.weightOf(sr, zone) < 0.6) continue;
      const px = pc.x(sr), py = pc.y(sr), dxr = pc.x(sr + 0.5) - pc.x(sr - 0.5), hl = Math.hypot(dxr, 1), fx = dxr / hl, fs = 1 / hl;
      const lx = fs * side, ls = -fx * side, x = px + lx * lat, s = sr + ls * lat, fy = ctx.floorAt(x, s);
      if (fy > py - 1.95 || fy < py - 5.4) { STAT.depth++; continue; }
      let lvl = true;
      for (let k = 0; k < 4 && lvl; k++) { const a = k * (Math.PI / 2) + 0.4; if (Math.abs(ctx.floorAt(x + Math.cos(a) * 0.27, s + Math.sin(a) * 0.27) - fy) > 0.055) lvl = false; }
      if (!lvl) { STAT.slope++; continue; }
      if (!obsClear(x, fy + 0.2, s, 0.44)) { STAT.obs++; continue; }
      // the lens stands toward the route and a little behind (the craft is still moving up when it settles)
      let hx = -lx * 0.82 - fx * 0.57, hs = -ls * 0.82 - fs * 0.57;
      const hn = Math.hypot(hx, hs); hx /= hn; hs /= hn;
      const ty = fy + K.ht, sx = x + hx * K.dist * Math.cos(K.el), ss = s + hs * K.dist * Math.cos(K.el), sy = Math.max(ty + K.dist * Math.sin(K.el), ctx.floorAt(sx, ss) + 0.27);
      if (Math.abs(sx - pc.x(ss)) > 1.65) { STAT.reach++; continue; }
      // the fan: the route line from 5 m before the stand point to 2.5 m past it, at the height the lens rides
      const c = { x, s, fy, ty, sx, sy, ss, hx, hs, rad: K.rad, bad: false,
        ax: pc.x(ss - 5), ay: pc.y(ss - 5) - 0.6, as: ss - 5, bx: pc.x(ss + 2.5), by: pc.y(ss + 2.5) - 0.6, bs: ss + 2.5 };
      let ok = obsClear(sx, sy, ss, 0.4);
      for (let u = 0; u <= 1 && ok; u += 0.125) for (let w = 0.2; w <= 1 && ok; w += 0.2) {
        const rx = lerp(c.ax, c.bx, u), ry = lerp(c.ay, c.by, u), rs = lerp(c.as, c.bs, u);
        const qx = lerp(rx, sx, w), qy = lerp(ry, sy, w), qs = lerp(rs, ss, w);
        if (qy < ctx.floorAt(qx, qs) + 0.24 || !obsClear(qx, qy, qs, 0.35)) ok = false;
      }
      if (ok) C.push(c); else STAT.fan++;
      if (Y.over()) { yield; Y.reset(); }
    }
    if (!C.length) return null;
    yield;
    Y.reset();
    yield* scan(ctx, C, Y);
    const c = C.find((q) => !q.bad);
    STAT.cand += C.length; for (const q of C) if (q.bad) STAT.scanBad++;
    if (!c) return null;
    STAT.made++;
    yield;
    const variant = Math.floor(rng() * VARIANTS[kind]) % VARIANTS[kind];
    const t = yield* template(kind, variant);
    yield;
    const ph = rng(), lod = stageMesh(ctx, t, c.x, c.fy, c.s, c.hx, c.hs, kind === 'mantis' ? ph : 0, ctx.tier);
    // the subject in world terms: template (x, z) -> (x, travel)
    const sn = c.hx, cs = -c.hs, wx = (mx, mz) => cs * mx + sn * mz + c.x, wsv = (mx, mz) => c.s + (cs * mz - sn * mx) * -1;
    const tx = wx(t.tgt[0], t.tgt[2]), ts = wsv(t.tgt[0], t.tgt[2]), ty = c.fy + t.tgt[1];
    // the stand point again, now from the template's own target
    const sx = tx + c.hx * K.dist * Math.cos(K.el), ss = ts + c.hs * K.dist * Math.cos(K.el), sy = Math.max(ty + K.dist * Math.sin(K.el), ctx.floorAt(sx, ss) + 0.27);
    const data = { kind, name: K.name, tx, ty, ts, sx, sy, ss, fov: K.fov, period: t.period || 0, at: t.at || 0, ph };
    if (t.orb) { // the pair's way round the top: centre, and two vectors (x, y, travel)
      const [U, V] = t.orb;
      data.orb = { x: tx, y: ty, s: ts, ux: wx(U[0], U[2]) - c.x, uy: U[1], us: wsv(U[0], U[2]) - c.s, vx: wx(V[0], V[2]) - c.x, vy: V[1], vs: wsv(V[0], V[2]) - c.s, w: CRAWL };
    }
    c.sx = sx; c.sy = sy; c.ss = ss;
    return {
      batches: [], labels: [[K.name, tx, ty + 0.02, ts, undefined]],
      pois: [{ type: 'macro', x: tx, y: ty, s: ts, r: 0.4, data }],
      extra: [lod, keepOut(ctx, c)],
    };
  }
  addStaged(terrain, 'xMacro', layout, 10);
}
// (tools) every template, built: [[name, template]...]
export function _test() { const out = []; for (const k in VARIANTS) for (let v = 0; v < VARIANTS[k]; v++) { const g = template(k, v); let r = g.next(); while (!r.done) r = g.next(); out.push([k + v, r.value]); } return out; }
