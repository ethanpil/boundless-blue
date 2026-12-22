// Rig Reef props (zone pack: src/zones/rigreef.js). The jackets of oil platforms: battered steel legs rising from the
// seabed through the surface, horizontal and X braces between them, a bay of conductor pipes, sacrificial anodes;
// all of it carpeted in life by depth (vertex colour and relief baked once per element, static mode 2 hummocks):
//   0-1 m    the splash zone: rusty steel, barnacles
//   1-6 m    mussel beds, thick and lumpy (blue-black, brown), barnacles, the orange mantles of rock scallops
//   6-14 m   mussels thinning out into strawberry anemone carpets (pink, red, orange, lilac), white plumose anemones
//   14 m+    white and cream plumose anemones with strawberry carpets and orange and yellow sponges
// Dressing on top (near the route): plumose anemones standing off the steel, mussel clumps, sea stars, sponges,
// strawberry patches; the shell mounds under the jackets with stars, scallop shells and shell hash; fallen pipe and
// beam debris on the sand.
// Every element (leg, brace, conductor, anode set) is its own small template built when its chunk is laid out, in
// absolute heights (placed at y = 0), and is kept by the chunk its midpoint stands in. Legs and braces register one
// obstacle capsule each; a leg (and its braces) that would come within the flight tube of the real route is left out.
import { Builder, Batch, TAU, vn3, fbm3, sstep, lerp, presence, budgetK, CHUNK, T } from './core.js';
import { MAT } from './materials.js';
import { unit } from './units.js';
import { seastar } from './shapes.js';
import { encrust, cheapMussels } from './nb_shapes.js';
import { cullBase } from './reef_shapes.js';
import { pathCache, clearSpine, clearBox, SOFT, seat, put, lab, segFor, lowK, upTo, mix3, nbFloor, slice } from './nb_common.js';
import { IBatch, iput, pick, chunkRng, L, addStaged, pressOn } from './nb4_common.js';
import { planned } from './nb2_common.js';
import { mulberry32 } from '../noise.js';
import { rigOf, legAt, rowU, colT, rigShell } from '../zones/rigreef.js';

const KEY = 'rigreef';
const G = {};
// names on screen (facts: none read for this zone; drafts in PENDING_FACT); the plumose and strawberry anemone
// facts are the catalogue's own (props/nb2_life.js, props/kelp.js)
const NAME = { leg: 'Platform leg', brace: 'Cross brace', cond: 'Conductor pipes', anode: 'Sacrificial anode', mound: 'Shell mound',
  metr: 'Plumose anemone', straw: 'Strawberry anemones', mussel: 'California mussels', scallop: 'Rock scallop', bat: 'Bat star',
  spined: 'Giant spined star', sunflower: 'Sunflower star', sponge: 'Encrusting sponge', pipe: 'Fallen pipe', beam: 'Fallen beam' };
const FACT = {
  metr: 'Plumose anemones clone themselves by tearing off bits of their base, carpeting wrecks and pilings.',
  straw: 'Strawberry anemones are not true anemones but corallimorphs, cloning themselves into bright carpets.',
};
const PENDING_FACT = {
  leg: 'Platforms off southern California stand in water from about 10 m to several hundred metres deep; their legs carry more fish per square metre than most natural reefs.',
  mound: 'Mussels and other animals that fall from a platform build a mound of shells on the seabed below it.',
  mussel: 'Mussels dominate the upper legs of the platforms, where the water is warm and full of plankton.',
  anode: 'Blocks of zinc or aluminium bolted to the steel corrode in its place, protecting the platform from rust.',
};
export const RIG_PENDING_FACTS = PENDING_FACT;

// ---------------------------------------------------------------- colours (linear)
const C = {
  musD: L(0x1c212e), musB: L(0x3b3026), barn: L(0xd2cabb), scal: L(0xe07028), rust: L(0x7a4a32), steel: L(0x66605c),
  straw: [L(0xff4a80), L(0xe8203a), L(0xff7a30), L(0xff3c22), L(0xff62b0)],
  metr: [L(0xf6f2ea), L(0xf0dcbc), L(0xffb870), L(0xe8e6e0)],
  spon: [L(0xffd02a), L(0xff7a1c), L(0xe8b040)],
  turf: L(0x6a5a32),
};
const mixc = (a, b, t, o) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };
const _c = [0, 0, 0], _c2 = [0, 0, 0];
// Colour, extra radius (relief) and mode of life on steel at local point (x, y, z) (y absolute: the surface is 0); up:
// how much the surface faces up (braces' tops carry more plumose); k: per-element seed. Writes o[3..7].
function lifeAt(x, y, z, up, k, o) {
  const d = -y, n1 = fbm3(x * 0.55 + k, y * 0.55, z * 0.55 + k * 0.3, 3, k), n2 = vn3(x * 1.9 + k, y * 1.9, z * 1.9, k + 3), n3 = vn3(x * 0.9, y * 0.35 + k, z * 0.9, k + 7);
  let lump = 0, col;
  if (d < 1.1) { // splash zone: rusty steel with barnacles
    col = mixc(C.rust, C.steel, sstep(-0.2, 0.4, n1), _c);
    mixc(col, C.barn, sstep(0.25, 0.6, n2) * sstep(-0.5, 0.8, d) * 0.8, col);
    lump = 0.03 * sstep(0, 1, d);
  } else {
    // the mussel band: thick up to ~5 m, thinning out by ~10 m with patches lower down
    const mus = sstep(10 + 2 * n3, 4.5 + 1.5 * n3, d) * sstep(-0.35, 0.05, n1 + 0.35 - 0.05 * Math.max(0, d - 4.5));
    // strawberry carpets (each colour in patches a metre or two across) with white plumose patches, more of them
    // deeper and on upward faces, sponge spots, and a little bare turf
    const deep = sstep(7, 14, d);
    const si = ((n3 * 2.1 + k * 1.7) % 1 + 1) % 1, sc = C.straw[Math.floor(si * C.straw.length) % C.straw.length];
    const mt = sstep(0.05, 0.3, -n3 * 0.8 + 0.2 * n2 + 0.35 * sstep(12, 24, d) + 0.25 * up - 0.08);
    const mc = C.metr[Math.floor(((n1 * 3.1 + k) % 1 + 1) % 1 * C.metr.length) % C.metr.length];
    col = mixc(sc, C.turf, sstep(-0.35, -0.6, n2) * 0.8, _c);
    mixc(col, mc, mt, col);
    const sp = sstep(0.4, 0.52, n2 * 0.7 + n1 * 0.5) * deep;
    mixc(col, C.spon[Math.floor(((k * 3.3 + n3 * 4) % 1 + 1) % 1 * 3) % 3], sp, col);
    // mussels over everything in the band: blue-black and brown, barnacle and scallop flecks
    const m = mixc(C.musD, C.musB, sstep(0.0, 0.5, n2), _c2);
    mixc(m, C.barn, sstep(0.55, 0.75, n2) * 0.6, m);
    mixc(m, C.scal, sstep(0.62, 0.72, n1 * 0.6 + n2 * 0.6) * 0.9, m);
    mixc(col, m, mus, col);
    // growth relief: big mounds (blobs of 1-2 m) and clumps on top, mussel beds lumpy all over: the silhouette of a
    // leg is a ragged column of life, not a pipe
    const big = sstep(-0.15, 0.55, vn3(x * 0.62 + k, y * 0.45, z * 0.62, k + 11)), clump = sstep(0.1, 0.6, n2);
    const knob = sstep(0.0, 0.7, vn3(x * 3.3 + k, y * 2.6, z * 3.3, k + 13)); // (knobs of ~30 cm: clumps of one colony)
    lump = mus * (0.14 + 0.16 * Math.max(0, n2 + 0.4) + 0.12 * big + 0.1 * knob) + (1 - mus) * (0.05 + 0.28 * big + 0.2 * clump * (0.5 + mt) + 0.16 * knob);
    // white plumose crowns on the knobs, the carpet colour darker in the hollows between (colour follows the relief,
    // so it reads as relief even where the vertices are sparse)
    mixc(col, C.metr[0], knob * sstep(0.3, 0.8, n1 + 0.4 * mt + 0.3 * deep) * (1 - mus) * 0.8, col);
    // (graded for the water as the reef palettes are: red dies first over the light path)
    const v = (1.0 + 0.15 * n2) * (0.62 + 0.38 * sstep(0.04, 0.3, lump));
    // (more with depth: the colour has to survive the light path down and back through green coastal water)
    const rl = (0.5 + 0.05 * Math.min(d, 20)) * (1 - mus);
    col[0] *= v * (1 + rl); col[1] *= v * (1 - 0.1 * (1 - mus)); col[2] *= v * (1 - 0.12 * (1 - mus));
  }
  o[3] = col[0]; o[4] = col[1]; o[5] = col[2]; o[6] = d < 1.1 ? 0.15 : 0; o[7] = d < 1.1 ? 4 : 8; // (8: matte hummocks with polyp speckle, no wet sheen)
  return lump;
}

// ---------------------------------------------------------------- element templates
// Canonical members, built once and shared by every jacket (a template per element and chunk cost 30-50 ms a stage
// and fed the collector): legs are vertical tubes of radius 1 from a few bottom depths up to 1.6 m above the surface,
// placed at y = 0 (so the life by depth is right) with the jacket's lean as a rotation and the leg radius as a scale;
// braces are horizontal or sloping tubes along x, cached by length (whole metres), end depths (2 m steps), radius
// class and variant, placed by their midpoint and stretched by under 4 % to meet the leg axes. Members cross the
// splash line in two pieces (rusty steel above, life below: the material's modes must not blend across one triangle).
// t.spots: x, y, z, nx, ny, nz for the dressing, on the life part.
function member(b, A, B, r, rad, dy, k, spots, spotEvery, yOf) {
  const L0 = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
  const pieces = [];
  const ySplit = -1.1, yA = yOf(A), yB = yOf(B);
  if ((yA - ySplit) * (yB - ySplit) < 0) { const t = (ySplit - yA) / (yB - yA); const M = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]; pieces.push([A, M], [M, B]); }
  else pieces.push([A, B]);
  for (const [P, Q] of pieces) {
    const Ll = Math.hypot(Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]), n = Math.max(1, Math.ceil(Ll / dy)), pts = [], radii = [];
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t, P[2] + (Q[2] - P[2]) * t]); radii.push(r); }
    const v0 = b.vc;
    b.tube(pts, radii, rad, null);
    const o = [0, 0, 0, 0, 0, 0, 0, 0], q = [0, 0, 0];
    for (let i = v0; i < b.vc; i++) {
      const x = b.P[i * 3], y = b.P[i * 3 + 1], z = b.P[i * 3 + 2], nx = b.N[i * 3], ny = b.N[i * 3 + 1], nz = b.N[i * 3 + 2];
      q[0] = x; q[1] = y; q[2] = z;
      const lump = lifeAt(x, yOf(q), z, Math.max(0, ny), k, o) * (r < 0.6 ? 0.7 : 1);
      b.P[i * 3] += nx * lump; b.P[i * 3 + 1] += ny * lump; b.P[i * 3 + 2] += nz * lump;
      b.C[i * 3] = o[3]; b.C[i * 3 + 1] = o[4]; b.C[i * 3 + 2] = o[5]; b.F[i * 2] = o[6]; b.F[i * 2 + 1] = o[7];
    }
    b.smooth(v0, b.I.length - n * rad * 6);
    if (spots) for (let i = v0; i < b.vc; i += spotEvery) {
      q[0] = b.P[i * 3]; q[1] = b.P[i * 3 + 1]; q[2] = b.P[i * 3 + 2];
      if (yOf(q) > -1.4) continue;
      spots.push(q[0], q[1], q[2], b.N[i * 3], b.N[i * 3 + 1], b.N[i * 3 + 2]);
    }
  }
  return L0;
}
const DET = { low: { rad: 12, dy: 0.8, brad: 8, bdy: 1.2 }, medium: { rad: 13, dy: 0.8, brad: 9, bdy: 1.1 },
  high: { rad: 14, dy: 0.75, brad: 9, bdy: 1.0 }, ultra: { rad: 17, dy: 0.5, brad: 11, bdy: 0.75 } };
const YID = (p) => p[1];
const LEGB = [-20, -26, -32, -38, -46]; // bottom depths of the leg templates
const LEGS = new Map(), BRACES = new Map();
// a leg template (radius 1, vertical, bottom at LEGB[cls], variant v)
function legTpl(cls, v, tier) {
  const key = cls * 4 + v;
  let t = LEGS.get(key);
  if (t) return t;
  const D = DET[tier] || DET.medium, b = new Builder(), spots = [], yb = LEGB[cls];
  member(b, [0, yb, 0], [0, 1.6, 0], 1, D.rad, D.dy, 3.1 + v * 17.3 + cls * 5.1, spots, 3, YID);
  b.obs = [[0, yb, 0, 0, 1.6, 0, 1.45]]; // (radius 1 plus up to ~0.43 of growth)
  b.label = v >= 2 ? NAME.cond : NAME.leg;
  t = b.build(); t.spots = Float32Array.from(spots); t.yb = yb;
  LEGS.set(key, t);
  return t;
}
// a brace template along x (length Lc m, centre at the origin), life as at depths y1 (x < 0 end) .. y2; r: radius
function braceTpl(Lc, q1, q2, r, v, tier) {
  const key = Lc + '|' + q1 + '|' + q2 + '|' + r + '|' + v;
  let t = BRACES.get(key);
  if (t) return t;
  const D = DET[tier] || DET.medium, b = new Builder(), spots = [], y1 = q1 * 2, y2 = q2 * 2;
  const yOf = (p) => y1 + (y2 - y1) * (p[0] / Lc + 0.5) + p[1];
  member(b, [-Lc / 2, 0, 0], [Lc / 2, 0, 0], r, D.brad, D.bdy, 7.7 + v * 13.1 + Lc * 0.71 + q1 * 1.3, spots, 2, yOf);
  b.obs = [[-Lc / 2, 0, 0, Lc / 2, 0, 0, r + 0.35]];
  b.label = NAME.brace;
  t = b.build(); t.spots = Float32Array.from(spots);
  BRACES.set(key, t);
  return t;
}
// rotation (row-major, batch frame: z = -s) whose y column is the unit vector a, yawed by w about it
function alongY(ax, ay, az, w) {
  let cx = ay * 1 - az * 0, cy = az * 0 - ax * 1, cz = 0; // a x (0, 0, 1)
  let l = Math.hypot(cx, cy, cz) || 1; cx /= l; cy /= l; cz /= l;
  const ex = cy * az - cz * ay, ey = cz * ax - cx * az, ez = cx * ay - cy * ax; // c x a
  const c = Math.cos(w), s = Math.sin(w);
  const ux = cx * c + ex * s, uy = cy * c + ey * s, uz = cz * c + ez * s, vx = -cx * s + ex * c, vy = -cy * s + ey * c, vz = -cz * s + ez * c;
  return [ux, ax, vx, uy, ay, vy, uz, az, vz];
}
// rotation whose x column is the unit vector d (batch frame) and whose y column leans up
function alongX(dx, dy, dz, flip) {
  let ux = -dx * dy, uy = 1 - dy * dy, uz = -dz * dy;
  const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
  const f = flip ? -1 : 1;
  dx *= f; dy *= f; dz *= f;
  const zx = dy * uz - dz * uy, zy = dz * ux - dx * uz, zz = dx * uy - dy * ux;
  return [dx, ux, zx, dy, uy, zy, dz, uz, zz];
}

// plumose anemone (Metridium): a smooth column and a fluffy, lobed crown (sway material: the crown stirs a little)
function metridium(seed, { h = 0.3, det = 1 } = {}) {
  const b = new Builder(), rng = mulberry32(seed * 977 + 5), r = h * (0.16 + 0.06 * rng()), lean = (rng() - 0.5) * 0.25;
  b.lathe(det ? 6 : 5, 2, (v) => [r * (1.15 - 0.25 * v), v * h - 0.02], null, (v, a, x, y, z, o) => { o[3] = o[4] = o[5] = 0.78 + 0.2 * v; o[6] = 0.004 * v; o[7] = 0; });
  const cr = r * (1.7 + 0.5 * rng()), ph = rng() * 9;
  b.blob(det, (x, y, z, o) => {
    const a = Math.atan2(z, x), lobe = 1 + 0.28 * Math.sin(a * (4 + (seed % 3)) + ph) + 0.14 * vn3(x * 3 + ph, y * 3, z * 3, seed);
    o[0] = x * cr * lobe + lean * h; o[1] = h + r * 0.3 + (y > 0 ? y * cr * 0.7 * (0.8 + 0.4 * lobe) : y * cr * 0.25); o[2] = z * cr * lobe;
    const c = y > 0 ? 1.0 + 0.08 * y : 0.82;
    o[3] = o[4] = o[5] = c; o[6] = 0.02 + 0.02 * Math.max(0, y); o[7] = 0;
  });
  const t = b.build();
  t.solid = false;
  return t;
}
// A clump of life to stand off the steel (static, matte): a lumpy base mound with, by kind, a crowd of small white
// plumose crowns ('metr'), a heaped strawberry-anemone carpet of one colour with paler oral discs ('straw') or
// rounded sponge lobes ('sponge'). Base at y = 0, about 0.5-0.8 m across: these give the legs their ragged outline.
function lifeClump(seed, kind, det) {
  const b = new Builder(), rng = mulberry32(seed * 389 + 17), ph = rng() * 9, rx = 0.26 + 0.1 * rng(), rz = rx * (0.75 + 0.4 * rng());
  const b0 = kind === 'straw' ? C.straw[seed % C.straw.length] : kind === 'sponge' ? C.spon[seed % C.spon.length] : C.straw[(seed + 2) % C.straw.length];
  const base = [b0[0] * 1.8, b0[1] * 0.92, b0[2] * 0.88]; // (lifted for the water, as the carpet on the steel is)
  const hB = kind === 'sponge' ? 0.12 : 0.1;
  b.blob(1, (x, y, z, o) => {
    const l = 1 + 0.3 * vn3(x * 2.6 + ph, y * 2.6, z * 2.6, seed) + 0.12 * vn3(x * 7 + ph, y * 7, z * 7, seed + 1);
    o[0] = x * rx * l; o[1] = (y < 0 ? y * 0.05 : y * hB * l * 1.6) - 0.02; o[2] = z * rz * l;
    const spot = sstep(0.25, 0.55, vn3(x * 9 + ph, y * 9, z * 9, seed + 2));
    const k = 0.75 + 0.35 * sstep(-0.2, 0.9, y);
    o[3] = (base[0] * (1 - 0.35 * spot) + 0.95 * 0.35 * spot) * k; o[4] = (base[1] * (1 - 0.35 * spot) + 0.75 * 0.35 * spot) * k; o[5] = (base[2] * (1 - 0.35 * spot) + 0.7 * 0.35 * spot) * k;
    o[6] = 0; o[7] = 8;
  });
  if (kind === 'metr' || kind === 'sponge') {
    const n = kind === 'metr' ? 4 + (seed % 4) : 3 + (seed % 3);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rng() * 0.8, rr0 = (0.2 + 0.5 * rng()), cx = Math.cos(a) * rx * rr0, cz = Math.sin(a) * rz * rr0;
      const h = kind === 'metr' ? 0.2 + 0.3 * rng() : 0.06 + 0.1 * rng(), cr = kind === 'metr' ? 0.09 + 0.06 * rng() : 0.08 + 0.05 * rng();
      const lean = (rng() - 0.5) * 0.3, mc = kind === 'metr' ? C.metr[(seed + i) % C.metr.length] : C.spon[(seed + i) % C.spon.length], q = rng() * 9;
      if (kind === 'metr') b.lathe(det ? 6 : 5, 2, (v) => [cr * 0.45 * (1.1 - 0.25 * v), v * h + hB * 0.6], null, (v, aa, x, y, z, o) => { o[3] = mc[0] * 0.8; o[4] = mc[1] * 0.8; o[5] = mc[2] * 0.8; o[6] = 0; o[7] = 8; });
      b.blob(det, (x, y, z, o) => {
        const lobe = 1 + 0.3 * Math.sin(Math.atan2(z, x) * 5 + q) + 0.15 * vn3(x * 4 + q, y * 4, z * 4, seed + i);
        o[0] = cx + x * cr * lobe + lean * h; o[1] = (kind === 'metr' ? h + hB * 0.6 : hB * 0.8) + (y > 0 ? y * cr * 0.8 : y * cr * 0.35); o[2] = cz + z * cr * lobe;
        const c = y > 0 ? 1.08 : 0.85;
        o[3] = mc[0] * c; o[4] = mc[1] * c; o[5] = mc[2] * c; o[6] = 0; o[7] = 8;
      });
    }
  }
  b.label = kind === 'metr' ? NAME.metr : kind === 'sponge' ? NAME.sponge : NAME.straw;
  if (kind !== 'sponge') b.fact = FACT[kind === 'metr' ? 'metr' : 'straw'];
  const t = b.build(); t.solid = false;
  return t;
}
// rock scallop: a rough, cemented shell with the orange mantle showing at the gape
function scallop(seed) {
  const b = new Builder(), rng = mulberry32(seed * 131 + 1), w = 1 + 0.2 * rng();
  b.blob(1, (x, y, z, o) => {
    const rough = 1 + 0.12 * vn3(x * 5 + seed, y * 5, z * 5, seed);
    o[0] = x * w * rough; o[1] = (y > 0 ? y * 0.35 : y * 0.12) * rough + 0.12; o[2] = z * rough;
    const gape = sstep(0.12, 0.0, Math.abs(y)) * sstep(0.2, 0.7, z + 0.6);
    const sh = 0.55 + 0.25 * vn3(x * 3, y * 3, z * 3, seed + 2);
    o[3] = lerp(sh * 0.8, 0.85, gape); o[4] = lerp(sh * 0.7, 0.38, gape); o[5] = lerp(sh * 0.62, 0.12, gape); o[6] = 0; o[7] = 8;
  });
  const t = b.build();
  t.solid = false;
  return t;
}
// a length of fallen pipe or I-beam lying on the sand, grown over (base at y = 0, along x)
function debris(seed, beam) {
  const b = new Builder(), rng = mulberry32(seed * 71 + 3), Lh = 1.5 + rng() * 2, k = seed * 0.37, o = [0, 0, 0, 0, 0, 0, 0, 0];
  if (beam) {
    const H = 0.32, W = 0.24, t = 0.05;
    b.box(Lh * 2, t, W, null, 0, t / 2, 0); b.box(Lh * 2, t, W, null, 0, H - t / 2, 0); b.box(Lh * 2, H, t, null, 0, H / 2, 0);
  } else {
    const r = 0.22 + 0.15 * rng();
    b.tube([[-Lh, r * 0.8, 0], [0, r * 0.85, 0], [Lh, r * 0.8, 0]], [r, r, r], 8, null, { cap: true });
  }
  for (let i = 0; i < b.vc; i++) {
    const x = b.P[i * 3], y = b.P[i * 3 + 1], z = b.P[i * 3 + 2];
    lifeAt(x, -16 - y * 3, z, Math.max(0, b.N[i * 3 + 1]), k, o);
    b.C[i * 3] = o[3]; b.C[i * 3 + 1] = o[4]; b.C[i * 3 + 2] = o[5]; b.F[i * 2] = 0; b.F[i * 2 + 1] = 8;
  }
  b.label = beam ? NAME.beam : NAME.pipe;
  return b.build();
}

// a sacrificial anode: a pale grey block on two short stand-off bars, long axis along x (base at y = 0)
function anode(seed) {
  const b = new Builder(), rng = mulberry32(seed * 53 + 9), Lh = 0.5 + 0.15 * rng();
  b.box(0.08, 0.16, 0.08, null, -Lh * 0.8, 0.08, 0); b.box(0.08, 0.16, 0.08, null, Lh * 0.8, 0.08, 0);
  b.box(Lh * 2, 0.2, 0.24, null, 0, 0.24, 0);
  for (let i = 0; i < b.vc; i++) {
    const g = 0.55 + 0.12 * vn3(b.P[i * 3] * 4 + seed, b.P[i * 3 + 1] * 4, b.P[i * 3 + 2] * 4, seed);
    b.C[i * 3] = g; b.C[i * 3 + 1] = g * 0.98; b.C[i * 3 + 2] = g * 0.93; b.F[i * 2] = 0; b.F[i * 2 + 1] = 8;
  }
  b.label = NAME.anode;
  const t = b.build(); t.solid = false; return t;
}

// ---------------------------------------------------------------- far-field templates (kit.T.rig)
function farJacket(seed) {
  const b = new Builder(), rng = mulberry32(seed * 313 + 7), W = 4.5 + 2 * rng(), Ls = 6 + 3 * rng(), H = 10, bt = 0.08, o = [0, 0, 0, 0, 0, 0, 0, 0];
  const legs = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) legs.push([sx, sz]);
  if (rng() < 0.5) legs.push([-1, 0], [1, 0]);
  const at = (sx, sz, y) => [sx * (W + bt * (H - y)), y, sz * (Ls + bt * 0.6 * (H - y))];
  for (const [sx, sz] of legs) { const pts = [], rr = []; for (let j = 0; j <= 6; j++) { pts.push(at(sx, sz, -0.3 + (H + 0.3) * j / 6)); rr.push(0.75); } b.tube(pts, rr, 6, null); }
  const lv = [0.8, 5.2, 9.2];
  for (const y of lv) {
    for (const sz of [-1, 1]) b.tube([at(-1, sz, y), at(1, sz, y)], [0.3, 0.3], 4, null);
    for (const sx of [-1, 1]) b.tube([at(sx, -1, y), at(sx, 1, y)], [0.3, 0.3], 4, null);
  }
  for (const sx of [-1, 1]) { b.tube([at(sx, -1, lv[0]), at(sx, 1, lv[1])], [0.25, 0.25], 4, null); b.tube([at(sx, 1, lv[1]), at(sx, -1, lv[2])], [0.25, 0.25], 4, null); }
  for (let i = 0; i < b.vc; i++) {
    const x = b.P[i * 3], y = b.P[i * 3 + 1], z = b.P[i * 3 + 2];
    const lump = lifeAt(x, -24 + y * 2.3, z, Math.max(0, b.N[i * 3 + 1]), seed, o) * 0.8;
    b.P[i * 3] += b.N[i * 3] * lump; b.P[i * 3 + 2] += b.N[i * 3 + 2] * lump;
    b.C[i * 3] = o[3]; b.C[i * 3 + 1] = o[4]; b.C[i * 3 + 2] = o[5]; b.F[i * 2] = 0; b.F[i * 2 + 1] = 8;
  }
  const t = b.build(); t.solid = false; return t;
}
function farPile(seed) {
  const b = new Builder(), rng = mulberry32(seed * 17 + 3), o = [0, 0, 0, 0, 0, 0, 0, 0], r = 0.55 + 0.3 * rng();
  { const pts = [], rr = []; for (let j = 0; j <= 8; j++) { pts.push([0, -0.3 + 10.3 * j / 8, 0]); rr.push(r); } b.tube(pts, rr, 6, null); }
  for (let i = 0; i < b.vc; i++) {
    const x = b.P[i * 3], y = b.P[i * 3 + 1], z = b.P[i * 3 + 2], lump = lifeAt(x, -24 + y * 2.3, z, 0, seed, o);
    b.P[i * 3] += b.N[i * 3] * lump; b.P[i * 3 + 2] += b.N[i * 3 + 2] * lump;
    b.C[i * 3] = o[3]; b.C[i * 3 + 1] = o[4]; b.C[i * 3 + 2] = o[5]; b.F[i * 2] = 0; b.F[i * 2 + 1] = 8;
  }
  const t = b.build(); t.solid = false; return t;
}
function farMound(seed, { rx = 1.8, h = 0.5, det = 1, pal }) {
  const b = new Builder(), rng = mulberry32(seed * 7 + 1), ph = rng() * 9;
  b.blob(det, (x, y, z, o) => {
    const l = 1 + 0.25 * vn3(x * 2 + ph, y * 2, z * 2, seed);
    o[0] = x * rx * l; o[1] = (y < 0 ? y * 0.08 : y) * h * l; o[2] = z * rx * 0.8 * l;
    const c = pal[Math.floor((vn3(x * 2.5, y * 2.5, z * 2.5 + ph, seed + 1) * 0.5 + 0.5) * pal.length * 0.999)] || pal[0];
    const kk = 0.6 + 0.4 * sstep(-0.1, 0.8, y);
    o[3] = c[0] * kk; o[4] = c[1] * kk; o[5] = c[2] * kk; o[6] = 0; o[7] = 8;
  });
  cullBase(b, 0.005);
  const t = b.build(); t.solid = false; return t;
}

function* init(tier) {
  if (G.metr) return G;
  const hi = tier === 'high' || tier === 'ultra';
  G.metr = [0, 1, 2, 3, 4, 5].map((i) => lab(metridium(9100 + i, { h: 0.26 + (i % 3) * 0.09, det: tier === 'low' ? 0 : 1 }), NAME.metr, FACT.metr)); yield;
  G.straw = [0, 1, 2, 3].map((i) => { const t = encrust(9120 + i, { r: 0.16 + i * 0.05, h: 0.03 + (i % 2) * 0.012, lobes: 0.7, detail: hi ? 2 : 1, elong: 1 + (i % 3) * 0.3 }); t.solid = false; return lab(t, NAME.straw, FACT.straw); }); yield;
  G.sponge = [0, 1, 2].map((i) => { const t = encrust(9130 + i, { r: 0.14 + i * 0.05, h: 0.035 + i * 0.01, lobes: 0.6, detail: 1, elong: 1 + i * 0.3 }); t.solid = false; return lab(t, NAME.sponge, null); }); yield;
  G.mussel = [0, 1, 2].map((i) => { const t = cheapMussels(9140 + i, { n: tier === 'low' ? 7 : 10 + i * 3, r: 0.12 + i * 0.04, L: 0.08, col: [0.06, 0.065, 0.09], edge: [0.3, 0.25, 0.2] }); t.solid = false; return lab(t, NAME.mussel, null); }); yield;
  G.scallop = [0, 1].map((i) => lab(scallop(9150 + i), NAME.scallop, null)); yield;
  G.bat = [0, 1, 2].map((i) => lab(seastar(9160 + i, { arms: 5, fat: 1.3 + i * 0.2, curl: 0.02, thin: 0.75, detail: 2 }), NAME.bat, null)); yield;
  G.spined = [0, 1].map((i) => lab(seastar(9165 + i, { arms: 5, fat: 2.4, curl: 0.05, thin: 1, detail: 2, spines: hi ? 14 : 6 }), NAME.spined, null)); yield;
  G.sunflower = [0, 1].map((i) => lab(seastar(9170 + i, { arms: 16 + i * 4, fat: 2.6, curl: 0.03, thin: 0.8, detail: hi ? 3 : 2 }), NAME.sunflower, null)); yield;
  G.anode = [0, 1].map((i) => anode(9175 + i)); yield;
  const cd = hi ? 1 : 0;
  G.clump = { metr: [0, 1, 2, 3].map((i) => lifeClump(9300 + i, 'metr', cd)), straw: [0, 1, 2, 3, 4].map((i) => lifeClump(9310 + i, 'straw', cd)), sponge: [0, 1].map((i) => lifeClump(9320 + i, 'sponge', cd)) }; yield;
  G.pipe = [0, 1].map((i) => debris(9180 + i, false)); yield;
  G.beam = [0, 1].map((i) => debris(9185 + i, true)); yield;
  // far field (zones/rigreef.js far(kit) reads kit.T.rig)
  const shellPal = [[0.82, 0.8, 0.76], [0.55, 0.56, 0.6], [0.72, 0.66, 0.58], [0.3, 0.3, 0.36]];
  const lifePal = [C.metr[0], C.straw[0], C.straw[2], C.musD, C.spon[0], C.metr[1]].map((c) => c.map((v) => Math.min(1, v * 1.15)));
  T.rig = {
    jacket: [0, 1, 2].map((i) => farJacket(9200 + i)),
    pile: [0, 1].map((i) => farPile(9210 + i)),
    mound: [0, 1, 2].map((i) => farMound(9220 + i, { rx: 2.2, h: 0.55, pal: shellPal })),
    clump: [0, 1, 2].map((i) => farMound(9230 + i, { rx: 0.9, h: 0.6, pal: lifePal, det: 1 })),
    debris: [G.pipe[0], G.beam[0]].map((t) => { const c = Object.create(Object.getPrototypeOf(t)); Object.assign(c, t); c.solid = false; c.label = null; return c; }),
  }; yield;
  return G;
}

// ---------------------------------------------------------------- the plan: elements of the jackets in this chunk
// Each element: { kind: 'leg' | 'brace' | 'cond' | 'anode', J, members: [[A, B, r, kind]] (global: [x, y, s]),
// anchor: [x, s], legs: [ids it hangs on] }. Elements are generated for whole jackets (cheap) and kept by the chunk
// that holds their anchor; a leg that fails the flight tube drops every element that touches it.
const _p = [0, 0];
function jacketElements(J, pc, floorAt, surf) {
  const els = [], ok = new Map(), legPts = new Map();
  const yTop = surf + 1.6;
  const rows = [0, 1, 2], cols = [];
  for (let c = 0; c < J.ncol; c++) cols.push(c);
  const id = (c, r) => c * 4 + r;
  // the legs, from below the seabed to above the surface
  let yBmin = -1e9, pyMin = 1e9, pyMax = -1e9;
  for (let s = J.sc - J.L / 2 - 4; s <= J.sc + J.L / 2 + 4; s += 2) { const y = pc.y(s); pyMin = Math.min(pyMin, y); pyMax = Math.max(pyMax, y); }
  for (const c of cols) for (const r of rows) {
    legAt(J, c, r, -18, _p);
    const fl = floorAt(_p[0], _p[1]);
    const y0 = fl - 1.2;
    const A = legAt(J, c, r, y0, [0, 0]), B = legAt(J, c, r, yTop, [0, 0]);
    const pts = [];
    for (let q = 0; q <= 8; q++) { const t = q / 8, y = y0 + (yTop - y0) * t; pts.push(A[0] + (B[0] - A[0]) * t, y, A[1] + (B[1] - A[1]) * t, J.legR * 1.45 + 0.1); }
    const clear = clearSpine(pc, pts, 0, 0.4);
    ok.set(id(c, r), clear);
    legPts.set(id(c, r), { A: [A[0], y0, A[1]], B: [B[0], yTop, B[1]], fl });
    if (r < 2) yBmin = Math.max(yBmin, fl);
    if (clear) els.push({ kind: 'leg', J, c, r, members: [[[A[0], y0, A[1]], [B[0], yTop, B[1]], J.legR, 'leg']], anchor: [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], legs: [id(c, r)] });
  }
  // brace levels: one just under the surface, one over the shell mound; the middle one only on faces the route does
  // not cross (the aisle stays open from 4.5 m above the route to 4.5 m below it)
  const yT = Math.min(surf - 2.8 - 0.8 * (J.seed % 7) / 7, pyMax + 8);
  const yB = Math.min(yBmin + 1.3, pyMin - 4.6), hasB = yB > yBmin + 0.4;
  const yM = (yT + (hasB ? yB : yBmin + 1)) / 2;
  const at = (c, r, y) => { legAt(J, c, r, y, _p); return [_p[0], y, _p[1]]; };
  const brace = (c1, r1, y1, c2, r2, y2, rad, kind = 'brace') => {
    const a = id(c1, r1), b = id(c2, r2);
    if (!ok.get(a) || !ok.get(b)) return;
    const A = at(c1, r1, y1), B = at(c2, r2, y2);
    // pull the ends into the legs' axes (their surfaces sit inside the leg radius)
    els.push({ kind, J, members: [[A, B, rad, kind]], anchor: [(A[0] + B[0]) / 2, (A[2] + B[2]) / 2], legs: [a, b] });
  };
  const rb = 0.32 + 0.12 * J.legR, rx = rb * 0.85;
  const levelsSide = hasB ? [yT, yM, yB] : [yT, yM];
  // faces along the route: the two aisle rows the camera flies between keep only their top and bottom horizontals and
  // one X panel in the lower half, in every other bay (the jacket still reads as a jacket, but the walls beside the
  // route are open); the conductor bay's outer row is fully braced
  for (const r of rows) for (let c = 0; c + 1 < J.ncol; c++) {
    if (r === 2) {
      for (const y of levelsSide) brace(c, r, y, c + 1, r, y, rb);
      for (let q = 0; q + 1 < levelsSide.length; q++) { brace(c, r, levelsSide[q], c + 1, r, levelsSide[q + 1], rx); brace(c, r, levelsSide[q + 1], c + 1, r, levelsSide[q], rx); }
    } else {
      brace(c, r, yT, c + 1, r, yT, rb);
      if (hasB) brace(c, r, yB, c + 1, r, yB, rb);
      if (hasB && ((c + r + J.seed) & 1) === 0) { brace(c, r, yM, c + 1, r, yB, rx); brace(c, r, yB, c + 1, r, yM, rx); }
    }
  }
  // faces across the aisle: top and bottom only; across the conductor bay: every level with X braces
  const inner = J.side < 0 ? 0 : 1; // the aisle row on the bay's side
  for (const c of cols) {
    brace(c, 0, yT, c, 1, yT, rb);
    if (hasB) brace(c, 0, yB, c, 1, yB, rb);
    for (const y of levelsSide) brace(c, inner, y, c, 2, y, rb);
    for (let q = 0; q + 1 < levelsSide.length; q++) { brace(c, inner, levelsSide[q], c, 2, levelsSide[q + 1], rx); brace(c, inner, levelsSide[q + 1], c, 2, levelsSide[q], rx); }
  }
  // plan bracing in the conductor bay only (the aisle stays open overhead)
  for (let c = 0; c + 1 < J.ncol; c++) if (hasB) brace(c, inner, yB, c + 1, 2, yB, rx);
  // conductor pipes: a grid in the bay, guided at each level
  const uIn = rowU(J, inner), uOut = rowU(J, 2), nx = J.cond.nx, ns = J.cond.ns;
  const span = colT(J, J.ncol - 1) - colT(J, 0);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ns; j++) {
    const u = uIn + (uOut - uIn) * (i + 1) / (nx + 1), t = -span * 0.3 + span * 0.6 * (ns > 1 ? j / (ns - 1) : 0.5);
    const x = J.ax + J.b * t + u, s = J.sc + t;
    if (!ok.get(id(0, inner)) || !ok.get(id(0, 2))) continue;
    const fl = floorAt(x, s), A = [x, fl - 1, s], B = [x, yTop, s];
    const pts = [];
    for (let q = 0; q <= 6; q++) pts.push(x, A[1] + (B[1] - A[1]) * q / 6, s, 0.6);
    if (!clearSpine(pc, pts, 0, 0.4)) continue;
    els.push({ kind: 'cond', J, members: [[A, B, 0.34 + 0.06 * ((i + j) % 2), 'cond']], anchor: [x, s], legs: [] });
  }
  return { els, ok, legPts, yT, yB, yM, hasB, inner };
}

const PL = planned(function* (ctx) {
  const out = { els: [], jackets: [] };
  const g0 = segFor(ctx, ctx.s0 + 32, KEY);
  if (!g0) return out;
  const pc = pathCache(ctx), fs = nbFloor(ctx), surf = ctx.surfaceY, s0 = ctx.s0, s1 = ctx.s0 + CHUNK;
  const floorAt = (x, s) => fs.at(x, s);
  for (const g of ctx.segments) {
    if (g.key !== KEY) continue;
    for (const J of rigOf(g)) {
      if (J.s1 < s0 - 30 || J.s0 > s1 + 30) continue;
      const E = jacketElements(J, pc, floorAt, surf);
      out.jackets.push({ J, g, E, own: J.sc >= s0 && J.sc < s1 });
      for (const e of E.els) if (e.anchor[1] >= s0 && e.anchor[1] < s1) out.els.push(e);
      yield;
    }
  }
  return out;
});
function layoutP(ctx) { return presence(ctx, KEY) > 0 ? PL.stage(ctx) : null; }

// ---------------------------------------------------------------- chain A: the structures
function* layoutA(ctx) {
  const Y = slice();
  if (presence(ctx, KEY) <= 0) return null;
  const P = PL.get(ctx);
  if (!P.els.length && !P.jackets.length) return null;
  const tier = ctx.tier, st = new Batch(MAT.static, 400000), labels = [], pois = [], pc = pathCache(ctx), fs = nbFloor(ctx), rng = chunkRng(ctx, 0x51a1);
  for (const e of P.els) {
    if (Y.over()) { yield; Y.reset(); }
    const [A, B, r] = e.members[0], v = ((e.J.seed >>> 3) + Math.round(A[0] * 7 + A[2] * 3)) & 1;
    let t, R, x, y, sP, sx, sy, sz;
    if (e.kind === 'leg' || e.kind === 'cond') {
      // the axis point at the surface, the lean as a rotation, the radius as a scale (sy keeps local y = world y)
      let cls = 0;
      while (cls < LEGB.length - 1 && LEGB[cls] > A[1] + 0.6) cls++;
      t = legTpl(cls, v + (e.kind === 'cond' ? 2 : 0), tier);
      const dx = B[0] - A[0], dy = B[1] - A[1], dz = -(B[2] - A[2]), l = Math.hypot(dx, dy, dz), f = -A[1] / dy;
      R = alongY(dx / l, dy / l, dz / l, rng() * TAU);
      x = A[0] + dx * f; y = 0; sP = A[2] + (B[2] - A[2]) * f; sx = sz = r; sy = l / dy;
    } else {
      const dx = B[0] - A[0], dy = B[1] - A[1], dz = -(B[2] - A[2]), l = Math.hypot(dx, dy, dz), Lc = Math.max(2, Math.round(l));
      t = braceTpl(Lc, Math.round(A[1] / 2), Math.round(B[1] / 2), Math.round(r * 20) / 20, v, tier);
      R = alongX(dx / l, dy / l, dz / l, false);
      x = (A[0] + B[0]) / 2; y = (A[1] + B[1]) / 2; sP = (A[2] + B[2]) / 2; sx = l / Lc; sy = sz = 1;
    }
    if (put(ctx, st, t, x, y, sP, R, sx, sy, sz, [1, 1, 1], 1, e.kind === 'leg' || e.kind === 'cond' ? 'floor' : 'surface')) {
      e.item = st.last;
      if (e.kind === 'brace') st.last.noLabel = rng() < 0.85;
    }
  }
  // POIs of the jackets centred in this chunk
  for (const { J, g, E, own } of P.jackets) {
    if (!own || ctx.weightOf(J.sc, KEY) < 0.5) continue;
    const pyc = pc.y(J.sc);
    // the showpiece leg: the aisle leg on the outside of the bend nearest the middle of the jacket
    const rOut = J.side > 0 ? 1 : 0, cMid = Math.floor((J.ncol - 1) / 2);
    if (E.ok.get(cMid * 4 + rOut)) {
      legAt(J, cMid, rOut, pyc, _p);
      const toward = Math.sign(pc.x(_p[1]) - _p[0]) || 1;
      pois.push({ type: 'rig-leg', x: _p[0] + toward * (J.legR + 1.2), y: pyc, s: _p[1], r: J.legR + 1, data: { name: NAME.leg, brace: E.yM, legR: J.legR, cd: 8 } });
    }
    // the silvery school milling in the aisle above the route
    pois.push({ type: 'rig-mill', x: J.ax, y: Math.min(pyc - 0.3, E.yT - 2), s: J.sc + J.span * 0.5, r: J.w, data: { name: 'Rig', cd: 8 } });
    // cormorants: a dive at an outer corner of the aisle row away from the conductor bay (outside the corner, where
    // no brace runs: open water on two sides), 8-11 m from the route
    const cc = rng() < 0.5 ? 0 : J.ncol - 1, rc = J.side < 0 ? 1 : 0;
    if (E.ok.get(cc * 4 + rc)) {
      legAt(J, cc, rc, -6, _p);
      const du = Math.sign(rowU(J, rc)), dt = Math.sign(colT(J, cc)) || 1, D = J.legR + 2.4;
      const x = _p[0] + du * D * 0.72, s = _p[1] + dt * D * 0.72;
      pois.push({ type: 'rig-dive', x, y: pyc, s, r: 2, data: { name: 'Cormorant dive', legR: 0.25, cd: 10, yLo: Math.max(E.yB, E.legPts.get(cc * 4 + rc).fl + 2.5) } });
    }
    // the shell mound beside the route
    {
      const s = J.sc + (rng() - 0.5) * J.L * 0.6, x = pc.x(s) - J.side * (2 + rng() * 3), y = fs.at(x, s);
      pois.push({ type: 'rig-mound', x, y, s, r: 3, data: { name: NAME.mound } });
      labels.push([NAME.mound, x, y + 0.6, s, undefined]);
    }
  }
  // sea lions play in the open water between jackets: a spot 7-9 m to the side of the route, mid-way between jackets
  for (const g of ctx.segments) {
    if (g.key !== KEY) continue;
    const Js = rigOf(g);
    for (let i = 0; i + 1 < Js.length; i++) {
      const s = (Js[i].s1 + Js[i + 1].s0) / 2 + 5;
      if (s < ctx.s0 || s >= ctx.s0 + CHUNK || ctx.weightOf(s, KEY) < 0.6) continue;
      const side = rng() < 0.5 ? -1 : 1, x = pc.x(s) + side * (7 + rng() * 2), y = pc.y(s) + 0.5;
      pois.push({ type: 'rig-play', x, y, s, r: 4.5, data: { name: 'Sea lions', cd: 10, yLo: Math.max(y - 6, fs.at(x, s) + 3), yHi: Math.min(-3.5, y + 4) } });
    }
  }
  return { batches: [st], labels, pois };
}

// ---------------------------------------------------------------- chain B: life on the steel and on the shell mounds
function* layoutB(ctx) {
  const Y = slice();
  if (presence(ctx, KEY) <= 0) return null;
  const P = PL.get(ctx);
  const g0 = segFor(ctx, ctx.s0 + 32, KEY);
  if (!g0) return null;
  init(ctx.tier);
  const lk = lowK(ctx), bk = budgetK(ctx, KEY), pc = pathCache(ctx), fs = nbFloor(ctx), rng = chunkRng(ctx, 0x51a2), low = ctx.tier === 'low';
  const mk = ctx.tier === 'medium' ? 0.6 : ctx.tier === 'low' ? 1 : 0.48, ck = ctx.tier === 'medium' ? 0.8 : ctx.tier === 'low' ? 1 : 0.75;
  const sw = new Batch(MAT.sway, 90000 * bk * lk); sw.lod = 'near'; sw.soft = true;
  const st = new Batch(MAT.static, 140000 * bk * lk); st.lod = 'near';
  const pk = Math.abs((ctx.s0 / 64) | 0);
  const mus = new IBatch(G.mussel[pk % 3], MAT.static, low ? 150 : 320, 'near');
  const stars = new IBatch(G.bat[pk % 3], MAT.static, low ? 90 : 160, 'near');
  const BAT = [L(0xe0462a), L(0xf09030), L(0x8a4aa8), L(0xd8c040), L(0xd03050), L(0x5a7ad0)], SPINED = [L(0xd88a8a), L(0xc87a6a)], SUN = [L(0xf07a3a), L(0xb85ab8), L(0xe0a040)];
  const METR = [[1, 1, 1], [1.02, 0.95, 0.86], [1.05, 0.82, 0.62], [0.95, 0.95, 0.97]];
  const STRAW = C.straw.map((c) => [c[0] * 1.2, c[1] * 1.2, c[2] * 1.2]);
  const SPON = C.spon;
  // dress the steel: plumose anemones and strawberry carpets on the deeper parts, mussel clumps in the upper band,
  // sponges and stars; most on the members that face the route and lie within ~25 m of it
  const PP = [0, 0, 0];
  // press a decoration onto its host (every base point a little inside the steel), then place it
  const onSteel = (it, b, tpl, R, sc, x, y, s, n, col, fa, embed) => {
    PP[0] = x; PP[1] = y; PP[2] = s;
    if (!pressOn(it, ctx.s0, tpl, R, sc, PP, n, embed)) return false;
    return b instanceof Batch ? put(ctx, b, tpl, PP[0], PP[1], PP[2], R, sc, sc, sc, col, fa, { item: it }) : iput(ctx, b, PP[0], PP[1], PP[2], R, sc, sc, sc, col, { item: it });
  };
  // clumps of life standing off the steel near the route: white plumose crowds, heaped strawberry carpets, sponges
  // (below the mussel band); they give the legs and braces their ragged, living outline
  const CL = G.clump;
  for (const e of P.els) {
    if (!e.item) continue;
    const it = e.item, S = it.tpl.spots;
    if (!S || !S.length) continue;
    const dpath = Math.abs(e.anchor[0] - pc.x(e.anchor[1]));
    if (dpath > (low ? 18 : 28)) continue;
    const Rh = it.R, nS = S.length / 6, near = dpath < 14;
    let want = Math.round((e.kind === 'leg' ? (low ? 20 : 30) : e.kind === 'cond' ? 4 : (low ? 3 : 5)) * (near ? 1 : 0.45) * ck);
    for (let q = 0; q < want * 3 && want > 0; q++) {
      if (Y.over()) { yield; Y.reset(); }
      const i = ((rng() * nS) | 0) * 6;
      const px = S[i] * it.sx, py = S[i + 1] * it.sy, pz = S[i + 2] * it.sz, a0 = S[i + 3] / it.sx, a1 = S[i + 4] / it.sy, a2 = S[i + 5] / it.sz;
      const n0 = Rh[0] * a0 + Rh[1] * a1 + Rh[2] * a2, n1 = Rh[3] * a0 + Rh[4] * a1 + Rh[5] * a2, n2 = Rh[6] * a0 + Rh[7] * a1 + Rh[8] * a2;
      const nl = Math.hypot(n0, n1, n2) || 1, n = [n0 / nl, n1 / nl, n2 / nl];
      if (n[1] < -0.55) continue; // (not hanging from undersides)
      const x = Rh[0] * px + Rh[1] * py + Rh[2] * pz + it.x, y = Rh[3] * px + Rh[4] * py + Rh[5] * pz + it.y, s = ctx.s0 - (Rh[6] * px + Rh[7] * py + Rh[8] * pz + it.z);
      if (y > -4.5 || y < fs.at(x, s) + 0.4) continue;
      const tx = pc.x(s) - x;
      if (rng() > 0.25 + 0.75 * (n[0] * Math.sign(tx) + 1) * 0.5) continue;
      const u = rng(), tpl = u < 0.46 ? pick(rng, CL.metr) : u < 0.86 ? pick(rng, CL.straw) : pick(rng, CL.sponge);
      const sc = (e.kind === 'leg' ? 1.4 + rng() * 1.0 : 0.75 + rng() * 0.45) * (-y > 14 ? 1.15 : 1);
      if (onSteel(it, st, tpl, upTo(n, rng() * TAU), sc, x, y, s, n, [0.9 + rng() * 0.2, 0.9 + rng() * 0.2, 0.9 + rng() * 0.2], 0, 0.05)) want--;
    }
  }
  for (const e of P.els) {
    if (!e.item) continue;
    const it = e.item, t = it.tpl, S = t.spots;
    if (!S || !S.length) continue;
    const mx = e.anchor[0], ms = e.anchor[1], dpath = Math.abs(mx - pc.x(ms));
    if (dpath > (low ? 16 : 26)) continue;
    const near = dpath < 13, kind = e.kind, Rh = it.R;
    const per = (kind === 'leg' ? (low ? 0.13 : 0.28) : kind === 'cond' ? 0.16 : (low ? 0.12 : 0.22)) * mk;
    const nS = S.length / 6, want = Math.round(nS * per * (near ? 1 : 0.5) * bk);
    let anodes = kind === 'leg' && near ? (rng() < 0.7 ? 1 : 0) + (rng() < 0.3 ? 1 : 0) : 0;
    for (let q = 0; q < want + anodes * 4; q++) {
      if (Y.over()) { yield; Y.reset(); }
      const i = ((rng() * nS) | 0) * 6;
      const px = S[i] * it.sx, py = S[i + 1] * it.sy, pz = S[i + 2] * it.sz, a0 = S[i + 3] / it.sx, a1 = S[i + 4] / it.sy, a2 = S[i + 5] / it.sz;
      let n0 = Rh[0] * a0 + Rh[1] * a1 + Rh[2] * a2, n1 = Rh[3] * a0 + Rh[4] * a1 + Rh[5] * a2, n2 = Rh[6] * a0 + Rh[7] * a1 + Rh[8] * a2;
      const nl = Math.hypot(n0, n1, n2) || 1, n = [n0 / nl, n1 / nl, n2 / nl];
      const x = Rh[0] * px + Rh[1] * py + Rh[2] * pz + it.x, y = Rh[3] * px + Rh[4] * py + Rh[5] * pz + it.y, s = ctx.s0 - (Rh[6] * px + Rh[7] * py + Rh[8] * pz + it.z);
      const d = -y, u = rng();
      if (y < fs.at(x, s) + 0.3) continue; // (the buried foot of a leg)
      // facing the route? (the side the camera sees gets most)
      const tx = pc.x(s) - x, face = (n[0] * Math.sign(tx) + 1) * 0.5;
      if (rng() > 0.3 + 0.7 * face) continue;
      if (anodes > 0 && q >= want) { // (the extra draws are for anodes only)
        if (d < 3 || d > 18) continue;
        // yaw so the block's long axis (local x) runs up the leg: the steepest of the frames upTo can give
        const R0 = upTo(n, 0), R9 = upTo(n, Math.PI / 2), yaw = Math.atan2(R9[3], R0[3]);
        if (onSteel(it, st, pick(rng, G.anode), upTo(n, yaw), 0.95 + rng() * 0.2, x, y, s, n, [1, 1, 1], 1, 0.03)) anodes--;
        continue;
      }
      if (q >= want) continue;
      if (d < 6.5) { // the upper band: mussel clumps, scallops, a few stars
        const R = upTo(n, rng() * TAU);
        if (u < 0.7) onSteel(it, mus, mus.tpl, R, 0.7 + rng() * 0.6, x, y, s, n, [0.9 + rng() * 0.2, 0.9 + rng() * 0.2, 0.9 + rng() * 0.25], 1, 0.02);
        else if (u < 0.85) onSteel(it, st, pick(rng, G.scallop), R, 0.09 + rng() * 0.05, x, y, s, n, [1, 1, 1], 1, 0.02);
        else onSteel(it, stars, stars.tpl, R, 0.12 + rng() * 0.08, x, y, s, n, pick(rng, BAT), 1, 0.015);
        continue;
      }
      if (u < 0.4) { // plumose anemones in clusters of one to five
        const m = 1 + ((rng() * (near ? 5 : 3)) | 0), ref = mix3(n, [0, 1, 0], 0.25);
        for (let j = 0; j < m; j++) {
          const sc = (0.8 + rng() * 1.0) * (d > 15 ? 1.15 : 0.9), R = upTo(ref, rng() * TAU), jx = (rng() - 0.5) * 0.3, jy = (rng() - 0.5) * 0.3;
          // (spread in the plane of the normal; pressOn brings each back onto the steel)
          const ox = jx * (1 - Math.abs(n[0])), oy = jy * (1 - Math.abs(n[1])), oz = (jx + jy) * 0.5 * (1 - Math.abs(n[2]));
          onSteel(it, sw, pick(rng, G.metr), R, sc, x + ox, y + oy, s - oz, n, pick(rng, METR), sc, 0.03);
        }
      } else if (u < 0.82) { // a strawberry anemone patch
        onSteel(it, st, pick(rng, G.straw), upTo(n, rng() * TAU), 0.7 + rng() * 0.7, x, y, s, n, pick(rng, STRAW), 0, 0.012);
      } else if (u < 0.9) { // sponge
        onSteel(it, st, pick(rng, G.sponge), upTo(n, rng() * TAU), 0.8 + rng() * 0.6, x, y, s, n, pick(rng, SPON), 0, 0.012);
      } else { // a sea star
        onSteel(it, stars, stars.tpl, upTo(n, rng() * TAU), 0.13 + rng() * 0.09, x, y, s, n, pick(rng, BAT), 1, 0.015);
      }
    }
  }
  yield;
  // the shell mounds and the sand between: stars (bat, spined, sunflower), scallop shells, mussel clumps fallen from
  // the legs, plumose anemones on the bigger shells, fallen pipe and beam
  const nF = Math.round((low ? 140 : 320) * bk * lk * mk);
  for (let k = 0; k < nF * 2 && k < 900; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + rng() * CHUNK, g = segFor(ctx, s, KEY);
    if (!g || rng() > ctx.weightOf(s, KEY)) continue;
    const x = pc.x(s) + (rng() < 0.5 ? -1 : 1) * Math.pow(rng(), 1.2) * 30, y0 = fs.at(x, s), sh = rigShell(g, x, s), u = rng();
    if (rng() > 0.15 + 0.85 * sh) continue;
    const n = [fs.nx, fs.ny, fs.nz];
    let tpl, sc, b = st, col = [1, 1, 1], fa = 1;
    if (u < 0.22) { tpl = pick(rng, G.bat); sc = 0.13 + rng() * 0.09; col = pick(rng, BAT); }
    else if (u < 0.3) { tpl = pick(rng, G.spined); sc = 0.2 + rng() * 0.1; col = pick(rng, SPINED); }
    else if (u < 0.36) { tpl = pick(rng, G.sunflower); sc = 0.28 + rng() * 0.18; col = pick(rng, SUN); }
    else if (u < 0.6) { const R = upTo(mix3([0, 1, 0], n, 0.8), rng() * TAU), scm = 0.9 + rng() * 1.1, Pp = [x, y0, s]; seat(fs, mus.tpl, R, scm, scm, scm, Pp, null, 0.015); iput(ctx, mus, Pp[0], Pp[1], Pp[2], R, scm, scm, scm, [1, 1, 1]); continue; }
    else if (u < 0.72) { tpl = pick(rng, G.scallop); sc = 0.09 + rng() * 0.06; }
    else if (u < 0.88) { tpl = pick(rng, G.metr); sc = 0.9 + rng() * 0.9; b = sw; col = pick(rng, METR); fa = sc; }
    else if (u < 0.94) { tpl = pick(rng, G.straw); sc = 1.2 + rng() * 1.4; col = pick(rng, STRAW); fa = 0; }
    else { tpl = pick(rng, rng() < 0.6 ? G.pipe : G.beam); sc = 0.8 + rng() * 0.5; fa = 0.2; }
    const R = upTo(mix3([0, 1, 0], n, 0.85), rng() * TAU), Pp = [x, y0, s];
    seat(fs, tpl, R, sc, sc, sc, Pp, null, tpl === G.pipe[0] || tpl === G.pipe[1] ? 0.06 : 0.012);
    if (!clearBox(pc, Pp[0], Pp[2], Pp[1], Pp[1] + (tpl.maxY - tpl.minY) * sc, (tpl.r || 0.3) * sc, tpl.solid ? 0 : SOFT)) continue;
    put(ctx, b, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, col, fa);
  }
  return { batches: [sw, st, mus, stars] };
}

export function register(terrain, env) {
  unit('rigreef', () => init(env.tier));
  addStaged(terrain, 'rigP', layoutP, 4);
  addStaged(terrain, 'rigA', layoutA, 40);
  addStaged(terrain, 'rigB', layoutB, 60);
}
