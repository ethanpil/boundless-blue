// Coral Triangle Pass props (zones/ctpass.js): the walls of a current-swept channel carpeted in soft coral.
// Templates are the soft coral garden's (tree corals, fans, whips, leather corals, feather stars, encrusting sponge,
// bommies: props/softcoral.js), the wall's (big fans, elephant ears, plate shelves, black coral, ledges, sun corals:
// props/wall.js) and the reef's hard corals and barrel sponges (core T, with per-segment pools: reef.js POOL_USERS).
// What is this zone's own is the arrangement and the current:
//   chain A: the faces: tree corals crowding out of the rock, fans broadside to the flow, whips, sponges, plates;
//   chain B: the benches and crests: hard-coral terraces, barrel sponges, soft trees, feather stars on the high points;
//            the channel floor: scattered heads, rubble and small fans on the rippled sand;
//   chain C: set pieces: the cleaning bommie ('ctp-clean'), the barracuda tornado's open water ('ctp-tornado'),
//            showpiece walls with a giant fan ('ctp-wall'), ledges with sweetlips beneath ('ctp-ledge').
// The current: every soft, swaying thing is leaned and bent downstream per placement (core flexVerts, it.df: a lean
// toward the route's direction of travel in the template's own frame), so the walls stream one way; the shared surge
// (pSurge) sways them on top. Nothing here adds a shader or a texture tap.
import { Batch, TAU, CHUNK, presence, budgetK, T, rotY, rotX, mul3 } from './core.js';
import { MAT } from './materials.js';
import { NBMAT, pathCache, clearBox, SOLID, SOFT, seat, put, upTo, mix3, segFor, lowK, nbFloor, itemSupport, slice } from './nb_common.js';
import { tintFrom } from './scatter.js';
import { addStaged, chunkRng, pick, rr } from './nb4_common.js';
import { SOFT_T } from './softcoral.js';
import { WALL_T } from './wall.js';
import { sv } from '../zonekit.js';
import { ctpOf, ctpWall } from '../zones/ctpass.js';

const KEY = 'ctpass';
const UP = [0, 1, 0];
const tint = (rng, list, amt = 0.15) => tintFrom(list, amt)(rng);

// ---------------------------------------------------------------- palettes (linear, authored for blue water)
// tree corals: the segment picks two or three of these hue families (as in the soft coral garden)
const DEN = {
  orange: [[1.1, 0.32, 0.04], [1.05, 0.42, 0.08], [1.0, 0.24, 0.06]],
  purple: [[0.78, 0.08, 0.72], [0.66, 0.1, 0.8], [0.88, 0.16, 0.66]],
  pink: [[1.0, 0.16, 0.45], [1.0, 0.3, 0.6], [1.0, 0.12, 0.32]],
  yellow: [[1.15, 0.62, 0.05], [1.1, 0.55, 0.06], [1.15, 0.7, 0.12]], // (red-biased: the water turns yellow to lime)
  red: [[1.0, 0.07, 0.09], [1.0, 0.18, 0.1], [0.88, 0.05, 0.2]],
  white: [[1.05, 0.9, 0.86], [1.0, 0.84, 0.84]],
};
const DKEYS = ['orange', 'purple', 'pink', 'yellow', 'red'];
const FANS = [[1.05, 0.12, 0.12], [1.1, 0.45, 0.06], [0.75, 0.1, 0.9], [1.12, 0.62, 0.08], [0.95, 0.15, 0.6]];
const WHIPS = [[1.1, 0.4, 0.06], [1.0, 0.1, 0.12], [1.1, 0.85, 0.15], [0.95, 0.92, 0.85]];
const ENC = [[1.0, 0.35, 0.5], [0.9, 0.08, 0.15], [0.6, 0.15, 0.85], [1.05, 0.55, 0.1], [0.95, 0.85, 0.2], [0.2, 0.5, 1.0]];
const EAR = [[1.0, 0.42, 0.1], [0.9, 0.25, 0.08], [0.95, 0.55, 0.15], [0.7, 0.3, 0.55]];
const PLATE = [[0.6, 0.45, 0.28], [0.45, 0.55, 0.3], [0.65, 0.38, 0.55], [0.75, 0.6, 0.35]];
const BARREL = [[0.85, 0.32, 0.22], [0.7, 0.3, 0.26], [0.9, 0.45, 0.38], [0.7, 0.22, 0.6]];
const CRIN = [[1.1, 0.85, 0.1], [1.0, 0.35, 0.05], [0.95, 0.1, 0.12], [0.9, 0.9, 0.85], [0.2, 0.2, 0.22], [0.55, 0.2, 0.75]];
const BLACK = [[0.9, 0.9, 0.85], [0.95, 0.65, 0.3], [0.55, 0.75, 0.4]];
const TABLE = [[0.95, 0.62, 0.3], [0.62, 0.78, 0.22], [0.8, 0.36, 0.86], [1.0, 0.82, 0.3], [0.5, 0.6, 1.0]];
const STAG = [[0.95, 0.55, 0.2], [0.35, 0.6, 1.05], [0.2, 0.82, 0.7], [1.0, 0.42, 0.62], [0.95, 0.85, 0.45]];
const MASS = [[1.0, 0.68, 0.32], [0.84, 0.5, 0.26], [0.7, 0.78, 0.3], [1.05, 0.86, 0.5], [0.95, 0.52, 0.5], [0.76, 0.5, 0.78]];
const SOFTC = [[1.05, 0.4, 0.66], [1.05, 0.9, 0.6], [0.8, 0.42, 1.0], [1.15, 0.5, 0.26], [1.1, 0.86, 0.3]];
const LEATHER = [[0.95, 0.85, 0.45], [0.7, 0.85, 0.4], [1.0, 0.7, 0.55]];

// per-segment community: which hue families the tree corals take, and how the face is shared out
const recipeOf = (g) => g._ctpRc || (g._ctpRc = (() => {
  const a = Math.floor(sv(g, 50) * 5), b = (a + 1 + Math.floor(sv(g, 51) * 4)) % 5, c = (b + 1 + Math.floor(sv(g, 52) * 3)) % 5;
  const pal = [...DEN[DKEYS[a]], ...DEN[DKEYS[a]], ...DEN[DKEYS[b]], ...(sv(g, 53) < 0.6 ? DEN[DKEYS[c]] : []), ...(sv(g, 54) < 0.25 ? DEN.white : [])];
  const u = (k) => 0.7 + 0.6 * sv(g, 55 + k);
  return { pal, den: 4.2 * u(0), fan: 1.6 * u(1), whip: 1.0 * u(2), enc: 1.8 * u(3), barrel: 0.7 * u(4), ear: 0.5 * u(5), plate: 0.6 * u(6), black: 0.35 * u(7),
    crin: 0.7 * u(8), table: 2.0 * u(9), stag: 2.4 * u(10), brain: 1.4 * u(11), lean: 0.8 + 0.4 * sv(g, 66) };
})());

// ---------------------------------------------------------------- the current
// it.df that leans and bends a placement downstream (along the route's direction of travel), in the template's own
// frame (flexVerts deforms before the rotation R), with a little lumpiness so neighbours differ. k: lean per unit
// height, b: extra bend toward the top.
function downstream(pc, s, R, k, b, rng) {
  const tx = (pc.x(s + 2) - pc.x(s - 2)) / 4, l = Math.hypot(tx, 1), wx = tx / l, wz = -1 / l; // (local frame z = -s)
  const lx = R[0] * wx + R[6] * wz, lz = R[2] * wx + R[8] * wz, j = 0.8 + 0.4 * rng();
  const D = new Float32Array(12);
  D[0] = lx * k * j; D[1] = lz * k * j; D[2] = lx * b * j; D[3] = lz * b * j;
  for (let i = 4; i < 12; i++) D[i] = (rng() - 0.5) * 0.25;
  return D;
}
const flowYaw = (pc, s) => { const tx = (pc.x(s + 2) - pc.x(s - 2)) / 4; return Math.atan2(tx, -1); }; // yaw that turns local +z downstream

// A point on the wall of `side` where the floor climbs through height yT (marching out from the foot), else null
function wallSpot(fs, pc, g, s, side, yT) {
  const w = ctpWall(g, s, side), px = pc.x(s), X = (t) => px + side * t;
  let t0 = w[0] - 1.5;
  if (fs.at(X(t0), s) >= yT) return null;
  let t1 = -1;
  for (let t = t0 + 1; t < w[0] + 26; t += 1) { if (fs.at(X(t), s) >= yT) { t1 = t; break; } t0 = t; }
  if (t1 < 0) return null;
  for (let k = 0; k < 4; k++) { const m = (t0 + t1) / 2; if (fs.at(X(m), s) >= yT) t1 = m; else t0 = m; }
  const x = X(t1), y = fs.at(x, s), hl = Math.hypot(fs.nx, fs.nz) || 1;
  return { x, y, t: t1 - w[0], H: w[2], n: [fs.nx, fs.ny, fs.nz], hn: [fs.nx / hl, 0, fs.nz / hl], ad: t1 };
}
const floorY = (pc, s) => pc.y(s) - 4.5; // the channel bed under the route (the zone's clearance)

// ---------------------------------------------------------------- chain A: the faces
function* layoutA(ctx) {
  const Y = slice();
  if (presence(ctx, KEY) <= 0) return null;
  const S = SOFT_T, W = WALL_T, bk = budgetK(ctx, KEY), pc = pathCache(ctx), fs = nbFloor(ctx), rng = chunkRng(ctx, 0x7c71);
  const ti = ctx.tier === 'low' ? 0 : ctx.tier === 'medium' ? 1 : 2;
  const near = new Batch(NBMAT.soft, 50000 * bk); near.lod = 'mid'; near.soft = true;
  const far = new Batch(NBMAT.soft, 70000 * bk); far.soft = true; far.noCast = true; // shadow-free on high: see terrain.js
  const sw = new Batch(MAT.sway, 44000 * bk); sw.lod = 'mid'; sw.soft = true; sw.noCast = true;
  const st = new Batch(MAT.static, 40000 * bk); st.lod = 'mid';
  const enc = new Batch(MAT.static, 30000 * bk); enc.lod = 'mid'; enc.noCast = true;
  // tree corals in clusters (clones of one colony share a hue), crowding the face: the detailed build low on the face
  // near the route, the coarse one (~230 triangles) everywhere else; per chunk [low, medium, high]
  const wantN = Math.round([6, 10, 12][ti] * bk), wantM = Math.round([110, 115, 110][ti] * bk);
  let nN = 0, nM = 0;
  for (let k = 0; k < 400 && (nN < wantN || nM < wantM); k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s0 = ctx.s0 + rng() * CHUNK, g = segFor(ctx, s0, KEY);
    if (!g || rng() > ctx.weightOf(s0, KEY)) continue;
    const rc = recipeOf(g), side = rng() < 0.5 ? -1 : 1, H = ctpWall(g, s0, side)[2], y0 = floorY(pc, s0), h0 = 0.4 + Math.pow(rng(), 1.2) * (H - 0.8);
    const col0 = pick(rng, rc.pal), n = 3 + ((rng() * 5) | 0);
    for (let q = 0; q < n; q++) {
      const s = s0 + (rng() - 0.5) * 3.2, spot = wallSpot(fs, pc, g, s, side, y0 + Math.max(0.3, h0 + (rng() - 0.5) * 2.4));
      if (!spot || spot.n[1] > 0.95) continue;
      const isNear = spot.ad < 10 && spot.y < pc.y(s) + 2 && nN < wantN;
      if (!isNear && nM >= wantM) continue;
      const tpl = pick(rng, isNear ? S.dNear : S.dMid), sc = (isNear ? 0.85 + Math.pow(rng(), 1.5) * 1.2 : 1.15 + Math.pow(rng(), 1.4) * 1.5) * (rng() < 0.04 ? 1.5 : 1);
      const R = upTo(mix3(spot.n, UP, 0.5), rng() * TAU), df = downstream(pc, s, R, 0.42 * rc.lean, 0.3 * rc.lean, rng), h = tpl.maxY * sc;
      if (!clearBox(pc, spot.x, s, spot.y, spot.y + h, tpl.r * sc + h * 0.4, SOFT, 1.6)) continue;
      const Pp = [spot.x, spot.y, s], b = isNear ? near : far;
      seat(fs, tpl, R, sc, sc, sc, Pp, spot.n, 0.04);
      const col = rng() < 0.75 ? tint(rng, [col0], 0.12) : tint(rng, rc.pal, 0.18);
      if (put(ctx, b, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, col, sc)) { b.last.df = df; if (isNear) nN++; else nM++; }
    }
  }
  // splashes of encrusting sponge over the bare rock between the colonies
  for (let k = 0, want = Math.round([80, 150, 170][ti] * bk), n = 0, kMax = want * 1.6; k < kMax && n < want; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + rng() * CHUNK, g = segFor(ctx, s, KEY);
    if (!g || rng() > ctx.weightOf(s, KEY)) continue;
    const side = rng() < 0.5 ? -1 : 1, H = ctpWall(g, s, side)[2], spot = wallSpot(fs, pc, g, s, side, floorY(pc, s) + 0.3 + rng() * (H - 0.5));
    if (!spot || spot.n[1] > 0.9) continue;
    const tpl = pick(rng, rng() < 0.5 ? W.enc : S.enc), sc = 0.9 + rng() * 1.6, sy = sc * (0.6 + 0.5 * rng()), R = upTo(spot.n, rng() * TAU), Pp = [spot.x, spot.y, s];
    seat(fs, tpl, R, sc, sy, sc, Pp, spot.n, 0.025);
    if (put(ctx, enc, tpl, Pp[0], Pp[1], Pp[2], R, sc, sy, sc, tint(rng, ENC, 0.2))) n++;
  }
  // the rest of the face: fans, whips, sponges, plates, black coral, feather stars
  const N = Math.round([60, 75, 75][ti] * bk * 1.5);
  for (let k = 0; k < N; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + rng() * CHUNK, g = segFor(ctx, s, KEY);
    if (!g || rng() > ctx.weightOf(s, KEY)) continue;
    const rc = recipeOf(g), side = rng() < 0.5 ? -1 : 1, H = ctpWall(g, s, side)[2];
    // (more growth low on the face, where the lens passes it at 5-9 m)
    const spot = wallSpot(fs, pc, g, s, side, floorY(pc, s) + 0.4 + Math.pow(rng(), 1.3) * (H - 0.6));
    if (!spot || spot.n[1] > 0.82) continue; // (benches and crests are chain B's)
    const hi = (spot.y - floorY(pc, s)) / H;
    const tot = rc.fan + rc.whip + rc.barrel + rc.ear + rc.plate + rc.black + rc.crin * hi;
    let u = rng() * tot, tpl, sc, R, b, col, fa = 1, df = null, embed = 0.03, kind = SOLID, tube = 0;
    if ((u -= rc.fan) < 0) { // a sea fan broadside to the flow, bowed by it
      tpl = pick(rng, rng() < 0.5 ? W.fan : S.fan); sc = 0.8 + Math.pow(rng(), 1.3) * 1.3; b = sw; fa = sc * 0.6; col = tint(rng, FANS, 0.2);
      R = mul3(rotY(flowYaw(pc, s) + (rng() - 0.5) * 0.5), rotX(0.1 + rng() * 0.2)); df = downstream(pc, s, R, 0.12, 0.18, rng); kind = SOFT; tube = 1.2;
    } else if ((u -= rc.whip) < 0) {
      tpl = pick(rng, W.whip); sc = 0.7 + rng() * 0.6; b = sw; fa = sc; col = tint(rng, WHIPS);
      R = upTo(mix3(spot.n, UP, 0.4), rng() * TAU); df = downstream(pc, s, R, 0.35, 0.45, rng); kind = SOFT; tube = 1.2;
    } else if ((u -= rc.barrel) < 0) {
      if (!T.barrel || !T.barrel.length) continue;
      tpl = pick(rng, T.barrel); sc = 0.6 + rng() * 0.8; b = st; col = tint(rng, BARREL, 0.1); R = upTo(mix3(UP, spot.n, 0.35), rng() * TAU); embed = 0.06;
    } else if ((u -= rc.ear) < 0) {
      tpl = pick(rng, W.ear); sc = 0.7 + rng() * 0.6; b = st; col = tint(rng, EAR);
      R = mul3(rotY(Math.atan2(spot.hn[0], spot.hn[2]) + (rng() - 0.5) * 0.6), rotX(0.15 + rng() * 0.3));
    } else if ((u -= rc.plate) < 0) {
      tpl = pick(rng, W.plate); sc = 0.8 + rng() * 0.6; b = st; col = tint(rng, PLATE, 0.18); R = rotY(Math.atan2(spot.hn[0], spot.hn[2]) + (rng() - 0.5) * 0.5);
      const Pp = [spot.x, spot.y, s];
      if (!clearBox(pc, spot.x, s, spot.y - 0.3, spot.y + 0.4, tpl.r * sc)) continue;
      seat(fs, tpl, R, sc, sc, sc, Pp, spot.hn, 0.03);
      put(ctx, b, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, col);
      continue;
    } else if ((u -= rc.black) < 0) {
      tpl = pick(rng, W.black); sc = 0.7 + rng() * 0.7; b = sw; fa = sc * 0.4; col = tint(rng, BLACK, 0.12);
      R = upTo(mix3(spot.n, UP, 0.3), rng() * TAU); df = downstream(pc, s, R, 0.25, 0.3, rng); kind = SOFT; tube = 1.2;
    } else { // a feather star high on the face, arms spread into the current
      tpl = pick(rng, W.crin); sc = 0.9 + rng() * 0.8; b = sw; fa = sc; col = tint(rng, CRIN, 0.1); R = upTo(spot.n, rng() * TAU); embed = 0.01; kind = SOFT; tube = 0.8;
    }
    const h = (tpl.maxY - tpl.minY) * sc, reach = tpl.r * sc + h * (0.3 + (df ? 0.5 : 0));
    if (!clearBox(pc, spot.x, s, spot.y - reach * 0.5, spot.y + h, reach, kind, tube)) continue;
    const Pp = [spot.x, spot.y, s];
    seat(fs, tpl, R, sc, sc, sc, Pp, spot.n, embed);
    if (put(ctx, b, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, col, fa) && df) b.last.df = df;
  }
  return { batches: [near, far, sw, st, enc] };
}

// ---------------------------------------------------------------- chain B: benches, crests and the channel floor
function* layoutB(ctx) {
  const Y = slice();
  if (presence(ctx, KEY) <= 0) return null;
  const S = SOFT_T, W = WALL_T, bk = budgetK(ctx, KEY), lk = lowK(ctx), pc = pathCache(ctx), fs = nbFloor(ctx), rng = chunkRng(ctx, 0x7c72);
  const st = new Batch(MAT.static, 56000 * bk);
  const sm = new Batch(MAT.static, 20000 * bk); sm.lod = 'mid';
  const sw = new Batch(MAT.sway, 30000 * bk); sw.lod = 'mid'; sw.soft = true; sw.noCast = true;
  const soft = new Batch(NBMAT.soft, 30000 * bk); soft.soft = true;
  const HARD = [
    { t: T.table, w: 'table', sc: [0.8, 1.7], tint: TABLE, b: st, follow: 0.15 },
    { t: T.reefStag && T.reefStag.length ? T.reefStag : T.stag, w: 'stag', sc: [0.8, 1.8], tint: STAG, b: st, follow: 0.3 },
    { t: T.brain, w: 'brain', sc: [0.5, 1.3], tint: MASS, b: st, follow: 0.7 },
    { t: T.plateC, w: 0.9, sc: [0.9, 1.8], tint: PLATE, b: st, follow: 0.3 },
    { t: T.boulder, w: 0.6, sc: [0.9, 1.9], tint: MASS, b: st, follow: 0.6 },
    { t: T.finger, w: 0.7, sc: [0.8, 1.6], tint: [[1.05, 0.72, 0.38], [0.86, 0.44, 1.0], [1.1, 0.9, 0.34]], b: st, follow: 0.5 },
    { t: T.barrel, w: 0.9, sc: [0.7, 1.7], tint: BARREL, b: st, follow: 0.3 },
    { t: T.soft, w: 1.2, sc: [0.9, 1.7], tint: SOFTC, b: sw, follow: 0.4, sway: true, lean: 0.3 },
    { t: S.leather, w: 0.6, sc: [0.9, 1.7], tint: LEATHER, b: sw, follow: 0.6, sway: true, lean: 0.12 },
    { t: S.dMid, w: 1.4, sc: [0.8, 1.8], tint: null, b: soft, follow: 0.4, sway: true, lean: 0.4 },
    { t: S.fan, w: 0.8, sc: [0.7, 1.4], tint: FANS, b: sw, follow: 0.15, sway: true, fan: true },
    { t: T.tubeSp, w: 0.6, sc: [0.8, 1.5], tint: [[0.72, 0.12, 0.98], [1.1, 0.42, 0.05], [1.1, 0.86, 0.08]], b: sm, follow: 0.4 },
    { t: S.crin, w: 'crin', sc: [1.0, 1.7], tint: CRIN, b: sw, follow: 0.8, sway: true, crest: true },
  ].filter((e) => e.t && e.t.length);
  // the benches and crest: a hard-coral terrace with soft corals, barrels and feather stars between
  // (the lens rides in the channel, below the benches: what it sees of them is the skyline along their lips, so the
  // growth crowds the lips and thins out over the hidden tops)
  const nB = Math.round((ctx.tier === 'low' ? 140 : ctx.tier === 'medium' ? 85 : 90) * bk * lk);
  for (let k = 0; k < nB; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + rng() * CHUNK, g = segFor(ctx, s, KEY);
    if (!g || rng() > ctx.weightOf(s, KEY)) continue;
    const rc = recipeOf(g), side = rng() < 0.5 ? -1 : 1, w = ctpWall(g, s, side);
    const t = 1.2 + Math.pow(rng(), 2.2) * (w[2] * 0.55 + 12), x = pc.x(s) + side * (w[0] + t), y = fs.at(x, s);
    if (fs.ny < 0.82) continue;
    const crest = y > floorY(pc, s) + w[2] * 0.75;
    let tot = 0;
    const wt = (e) => (typeof e.w === 'string' ? rc[e.w] : e.w) * (e.crest ? (crest ? 2 : 0.15) : 1);
    for (const e of HARD) tot += wt(e);
    let u = rng() * tot, e = HARD[0];
    for (const q of HARD) { if ((u -= wt(q)) < 0) { e = q; break; } }
    const tpl = pick(rng, e.t), sc = rr(rng, e.sc[0], e.sc[1]);
    const R = e.fan ? mul3(rotY(flowYaw(pc, s) + (rng() - 0.5) * 0.5), rotX(0.08)) : upTo(mix3(UP, [fs.nx, fs.ny, fs.nz], e.follow), rng() * TAU);
    const h = (tpl.maxY - tpl.minY) * sc;
    if (!clearBox(pc, x, s, y, y + h, tpl.r * sc * (e.lean ? 1.3 : 1), e.sway ? SOFT : SOLID, e.sway ? 1.5 : 0)) continue;
    const Pp = [x, y, s];
    seat(fs, tpl, R, sc, sc, sc, Pp, null, 0.03);
    const col = e.tint ? tint(rng, e.tint, 0.18) : tint(rng, rc.pal, 0.15);
    if (put(ctx, e.b, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, col, e.sway ? sc : 1) && (e.lean || e.fan)) e.b.last.df = downstream(pc, s, R, e.fan ? 0.12 : e.lean * rc.lean, e.fan ? 0.15 : e.lean * 0.7, rng);
  }
  // the channel floor: patches of life on the current-rippled sand. Each patch is rubble with sponges, stars, small
  // fans and whips round a coral head (often crowned with tree corals and a feather star); between them sea-whip
  // gardens, and barrels at the walls' feet. Under the route the heads keep their tops >= 1.3 m below the lens
  // (clearBox's low-prop rule) and the swaying crowns 1.3 m.
  const FL = [
    { t: T.rubble, w: 3.2, sc: [0.8, 1.8], col: [[0.86, 0.8, 0.7], [0.78, 0.72, 0.64], [0.92, 0.8, 0.72]], b: sm },
    { t: S.enc, w: 2.4, sc: [0.7, 1.5], col: ENC, b: sm },
    { t: T.brain, w: 1.1, sc: [0.3, 0.6], col: MASS, b: st },
    { t: T.finger, w: 0.7, sc: [0.5, 0.9], col: [[1.05, 0.72, 0.38], [0.86, 0.44, 1.0], [1.1, 0.9, 0.34]], b: sm },
    { t: T.star, w: 0.4, sc: [0.12, 0.2], col: [[1.0, 0.45, 0.12], [0.25, 0.45, 1.0], [0.95, 0.2, 0.2]], b: sm },
    { t: T.urchin, w: 0.3, sc: [0.07, 0.11], col: [[1, 1, 1]], b: sm },
    { t: S.fan, w: 1.4, sc: [0.45, 0.9], col: FANS, b: sw, sway: true, fan: true },
    { t: W.whip, w: 1.3, sc: [0.5, 0.9], col: WHIPS, b: sw, sway: true },
    { t: S.leather, w: 0.8, sc: [0.5, 0.9], col: LEATHER, b: sw, sway: true },
    { t: S.dMid, w: 1.5, sc: [0.5, 1.0], col: null, b: soft, sway: true },
    { t: S.anem, w: 0.12, sc: [0.7, 1.1], col: [[1, 1, 1]], b: sw, sway: true },
  ].filter((e) => e.t && e.t.length);
  let flTot = 0; for (const e of FL) flTot += e.w;
  const HEADS = [T.brain, T.brain, T.coralMound, T.boulder].filter((t) => t && t.length);
  const HEADC = [[1.05, 0.6, 0.35], [0.95, 0.45, 0.6], [0.72, 0.8, 0.38], [1.1, 0.85, 0.45], [0.72, 0.5, 0.95]];
  const floorItem = (e, x, s, rc, scK = 1) => {
    const y = fs.at(x, s);
    if (fs.ny < 0.85) return false;
    const tpl = pick(rng, e.t), sc = rr(rng, e.sc[0], e.sc[1]) * scK, h = (tpl.maxY - tpl.minY) * sc;
    const R = e.fan ? mul3(rotY(flowYaw(pc, s) + (rng() - 0.5) * 0.5), rotX(0.06)) : upTo(mix3(UP, [fs.nx, fs.ny, fs.nz], 0.7), rng() * TAU);
    if (!clearBox(pc, x, s, y, y + h, tpl.r * sc, e.sway ? SOFT : SOLID, e.sway ? 1.3 : 0)) return false;
    const Pp = [x, y, s];
    seat(fs, tpl, R, sc, sc, sc, Pp, null, 0.03);
    const col = e.col ? tint(rng, e.col, 0.18) : tint(rng, rc.pal, 0.15);
    if (put(ctx, e.b, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, col, e.sway ? sc : 1) && e.sway && !e.t.drape) e.b.last.df = downstream(pc, s, R, e.fan ? 0.12 : 0.3, e.fan ? 0.15 : 0.3, rng);
    return true;
  };
  const pickFL = () => { let u = rng() * flTot; for (const q of FL) if ((u -= q.w) < 0) return q; return FL[0]; };
  const nP = Math.round([9, 9, 10][ctx.tier === 'low' ? 0 : ctx.tier === 'medium' ? 1 : 2] * bk * lk);
  for (let k = 0; k < nP; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + (k + rng()) * (CHUNK / nP), g = segFor(ctx, s, KEY);
    if (!g || rng() > ctx.weightOf(s, KEY)) continue;
    const rc = recipeOf(g), side = rng() < 0.5 ? -1 : 1, w = ctpWall(g, s, side), d = rng() * Math.max(0.5, w[0] - 1.6), cx = pc.x(s) + side * d;
    const pr = 1.6 + rng() * 1.6;
    // the head: a coral mound, brain or boulder, as tall as the room under the lens allows
    if (HEADS.length && rng() < 0.75) {
      const tpl = pick(rng, pick(rng, HEADS)), y = fs.at(cx, s), room = pc.y(s) - 1.45 - y, H0 = tpl.maxY - tpl.minY;
      let sc = Math.min(0.5 + rng() * 0.6, d < 3.2 ? room / H0 : 9);
      if (sc > 0.35 && fs.ny > 0.8) {
        const R = rotY(rng() * TAU), Pp = [cx, y, s];
        if (clearBox(pc, cx, s, y, y + H0 * sc, tpl.r * sc)) {
          seat(fs, tpl, R, sc, sc, sc, Pp, null, 0.12);
          if (put(ctx, st, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, tint(rng, HEADC, 0.15))) {
            const item = st.last, top = itemSupport(tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, true, fs);
            const nc = 4 + ((rng() * 4) | 0);
            for (let q = 0; q < nc; q++) {
              const a = rng() * TAU, r = rng() * tpl.r * sc * 0.6, x2 = Pp[0] + Math.cos(a) * r, s2 = Pp[2] + Math.sin(a) * r, cy = top.at(x2, s2);
              if (top.miss) { top.miss = 0; continue; }
              const u = rng(), t2 = u < 0.5 ? pick(rng, S.dMid) : u < 0.82 ? pick(rng, S.enc) : u < 0.96 ? pick(rng, S.crin) : pick(rng, S.anem);
              const sc2 = u < 0.5 ? 0.5 + rng() * 0.5 : u < 0.82 ? 0.6 + rng() * 0.45 : 0.6 + rng() * 0.6, h2 = (t2.maxY - t2.minY) * sc2;
              if (!clearBox(pc, x2, s2, cy, cy + h2, t2.r * sc2, SOFT, 1.3)) continue;
              { // only where the head's top is flat enough under the base (the whole rim, for a flat sponge)
                let drop = 0; const rr2 = t2.r * sc2 * (u >= 0.5 && u < 0.82 ? 0.85 : 0.35);
                for (let j = 0; j < 6; j++) { const aj = j * TAU / 6, yj = top.at(x2 + Math.cos(aj) * rr2, s2 + Math.sin(aj) * rr2); drop = Math.max(drop, top.miss ? 1 : cy - yj); }
                if (drop > 0.05) { top.miss = 0; continue; }
              }
              const R2 = rotY(rng() * TAU), P2 = [x2, cy, s2];
              seat(top, t2, R2, sc2, sc2, sc2, P2, null, u >= 0.5 && u < 0.82 ? 0.08 : 0.04); // (flat sponge on a dome: pressed in)
              if (top.miss) { top.miss = 0; continue; }
              const bb = u < 0.5 ? soft : u < 0.82 ? sm : sw, col = u < 0.5 ? tint(rng, rc.pal, 0.15) : u < 0.82 ? tint(rng, ENC, 0.15) : u < 0.96 ? tint(rng, CRIN, 0.1) : [1, 1, 1];
              if (put(ctx, bb, t2, P2[0], P2[1], P2[2], R2, sc2, sc2, sc2, col, bb === sm ? 1 : sc2, { item }) && bb !== sm) bb.last.df = downstream(pc, s2, R2, 0.3, 0.25, rng);
            }
          }
        }
      }
    }
    // the patch round it
    const nI = 4 + ((rng() * 6) | 0);
    for (let q = 0; q < nI; q++) {
      const a = rng() * TAU, r = pr * Math.sqrt(rng()) + 0.6, x = cx + Math.cos(a) * r, s2 = s + Math.sin(a) * r;
      floorItem(pickFL(), x, s2, rc);
    }
  }
  // sea-whip gardens on the open sand, and barrels and fans at the walls' feet
  const nG = Math.round(3 * bk * lk), WH = FL.find((e) => e.t === W.whip);
  for (let k = 0; WH && k < nG; k++) {
    const s = ctx.s0 + rng() * CHUNK, g = segFor(ctx, s, KEY);
    if (!g || rng() > ctx.weightOf(s, KEY)) continue;
    const rc = recipeOf(g), side = rng() < 0.5 ? -1 : 1, w = ctpWall(g, s, side), cx = pc.x(s) + side * rng() * Math.max(0.5, w[0] - 1.5);
    for (let q = 0, n = 4 + ((rng() * 6) | 0); q < n; q++) floorItem(WH, cx + (rng() - 0.5) * 3, s + (rng() - 0.5) * 3, rc, 0.8 + rng() * 0.5);
  }
  const nF = Math.round(18 * bk * lk);
  for (let k = 0; k < nF; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + rng() * CHUNK, g = segFor(ctx, s, KEY);
    if (!g || rng() > ctx.weightOf(s, KEY)) continue;
    const side = rng() < 0.5 ? -1 : 1, w = ctpWall(g, s, side), x = pc.x(s) + side * (w[0] - 0.6 - rng() * 1.6), y = fs.at(x, s);
    if (fs.ny < 0.85) continue;
    const u = rng(), rc = recipeOf(g);
    if (u < 0.45 && T.barrel && T.barrel.length) {
      const tpl = pick(rng, T.barrel), sc = 0.6 + rng() * 0.7, R = upTo(mix3(UP, [fs.nx, fs.ny, fs.nz], 0.3), rng() * TAU);
      if (!clearBox(pc, x, s, y, y + (tpl.maxY - tpl.minY) * sc, tpl.r * sc)) continue;
      const Pp = [x, y, s];
      seat(fs, tpl, R, sc, sc, sc, Pp, null, 0.12);
      put(ctx, st, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, tint(rng, BARREL, 0.1));
    } else floorItem(u < 0.75 ? FL.find((e) => e.fan) || FL[0] : pickFL(), x, s, rc, 1.3);
  }
  return { batches: [st, sm, sw, soft] };
}

// ---------------------------------------------------------------- chain C: set pieces and POIs
function* layoutC(ctx) {
  if (presence(ctx, KEY) <= 0) return null;
  const S = SOFT_T, W = WALL_T, bk = budgetK(ctx, KEY), pc = pathCache(ctx), fs = nbFloor(ctx), rng = chunkRng(ctx, 0x7c73);
  const st = new Batch(MAT.static, 30000 * bk), sw = new Batch(MAT.sway, 16000 * bk), soft = new Batch(NBMAT.soft, 20000 * bk);
  sw.soft = true; soft.soft = true;
  const labels = [], pois = [];
  const inChunk = (s) => s >= ctx.s0 && s < ctx.s0 + CHUNK && ctx.weightOf(s, KEY) > 0.6;
  for (const g of ctx.segments) {
    if (g.key !== KEY) continue;
    const P = ctpOf(g), rc = recipeOf(g);
    for (const B of P.bays) {
      if (!inChunk(B.s)) continue;
      const px = pc.x(B.s), py = pc.y(B.s);
      if (B.kind === 'tornado') { // open water in the bay: the tornado turns 7-9 m off the route, at the lens's height
        const x = px + B.side * (7.6 + 1.2 * sv(g, 70)), y = Math.max(py - 0.8, fs.at(x, B.s) + 5.5);
        pois.push({ type: 'ctp-tornado', x, y, s: B.s, r: 4, data: { name: 'Barracuda tornado', side: B.side, cd: 20 } });
        continue;
      }
      // the cleaning bommie: a coral head 7-8 m off the route, crowned with tree corals, a feather star and an anemone
      if (!T.coralMound || !T.coralMound.length) continue;
      for (let tries = 0; tries < 4; tries++) {
        const x = px + B.side * (7.2 + tries * 0.8), tpl = T.coralMound[(sv(g, 71) * T.coralMound.length) | 0], sc = 1.5, R = rotY(rng() * TAU);
        const y = fs.at(x, B.s), h = tpl.maxY * sc;
        if (!clearBox(pc, x, B.s, y, y + h, tpl.r * sc)) continue;
        const Pp = [x, y, B.s];
        seat(fs, tpl, R, sc, sc, sc, Pp, null, 0.15);
        if (!put(ctx, st, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, [0.95, 0.8, 0.75])) continue;
        const item = st.last, top = itemSupport(tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, true, fs);
        const crown = [[S.anem[0], 0, 0, 1.4, [1, 1, 1], sw, 1], [pick(rng, S.crin), -0.7, 0.4, 1.4, pick(rng, CRIN), sw, 1]];
        for (let q = 0; q < 6; q++) { const a = rng() * TAU, r = 0.5 + rng() * tpl.r * sc * 0.55; crown.push([pick(rng, S.dNear), Math.cos(a) * r, Math.sin(a) * r, 0.8 + rng() * 0.6, tint(rng, rc.pal, 0.15), soft, 0]); }
        let topY = Pp[1] + h * 0.8;
        for (const [t2, ox, oz, sc2, col, bb, kk] of crown) {
          const cx = Pp[0] + ox, cs = Pp[2] + oz, cy = top.at(cx, cs);
          if (top.miss) { top.miss = 0; continue; }
          const e = 0.2, sl = Math.max(Math.abs(top.at(cx + e, cs) - top.at(cx - e, cs)), Math.abs(top.at(cx, cs + e) - top.at(cx, cs - e))) / (2 * e);
          if (top.miss || sl > 0.9) { top.miss = 0; continue; }
          const R2 = rotY(rng() * TAU), P2 = [cx, cy, cs];
          seat(top, t2, R2, sc2, sc2, sc2, P2, null, 0.04);
          if (top.miss) { top.miss = 0; continue; }
          if (put(ctx, bb, t2, P2[0], P2[1], P2[2], R2, sc2, sc2, sc2, col, sc2, { item }) && !kk) bb.last.df = downstream(pc, cs, R2, 0.35, 0.25, rng);
          if (kk) topY = Math.max(topY, cy);
        }
        pois.push({ type: 'ctp-clean', x: Pp[0], y: topY + 0.8, s: B.s, r: 2.5, data: { name: 'Cleaning station', side: B.side } });
        labels.push(['Cleaning station', Pp[0], topY + 1.0, B.s]);
        break;
      }
    }
    // showpiece walls: a giant fan on the face and the wall's own crowd
    for (const Q of P.walls) {
      if (!inChunk(Q.s)) continue;
      const H = ctpWall(g, Q.s, Q.side)[2], y0 = floorY(pc, Q.s);
      const mid = wallSpot(fs, pc, g, Q.s, Q.side, y0 + H * 0.45);
      if (!mid) continue;
      pois.push({ type: 'ctp-wall', x: mid.x - Q.side * 2.2, y: mid.y, s: Q.s, r: 5, data: { name: 'Soft coral wall', side: Q.side } });
      for (let k = 0; k < 6; k++) {
        const s = Q.s + (rng() - 0.5) * 16, spot = wallSpot(fs, pc, g, s, Q.side, y0 + H * (0.3 + 0.4 * rng()));
        if (!spot || spot.n[1] > 0.75) continue;
        const tpl = pick(rng, W.fan), sc = 2.4 + rng() * 0.8, R = mul3(rotY(flowYaw(pc, s) + (rng() - 0.5) * 0.3), rotX(0.12)), h = tpl.maxY * sc;
        if (!clearBox(pc, spot.x, s, spot.y, spot.y + h, tpl.r * sc + 0.4)) continue;
        const Pp = [spot.x, spot.y, s];
        seat(fs, tpl, R, sc, sc, sc, Pp, spot.n, 0.06);
        if (put(ctx, sw, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, tint(rng, FANS, 0.1), sc * 0.5)) {
          sw.last.lbl = 'Giant gorgonian sea fan'; sw.last.df = downstream(pc, s, R, 0.1, 0.16, rng);
          labels.push(['Giant gorgonian sea fan', Pp[0], Pp[1] + h * 0.5, Pp[2]]);
          break;
        }
      }
    }
  }
  // ledges on the faces with sweetlips beneath (one or two per chunk), sun corals under the overhang
  for (let k = 0; k < 2; k++) {
    const s = ctx.s0 + (k + 0.2 + 0.6 * rng()) * (CHUNK / 2), g = segFor(ctx, s, KEY);
    if (!g || ctx.weightOf(s, KEY) < 0.6 || rng() > 0.75) continue;
    const side = rng() < 0.5 ? -1 : 1, H = ctpWall(g, s, side)[2], spot = wallSpot(fs, pc, g, s, side, floorY(pc, s) + 2.2 + rng() * H * 0.35);
    if (!spot || spot.n[1] > 0.7) continue;
    const tpl = pick(rng, W.ledge), sc = 0.9 + rng() * 0.4, R = rotY(Math.atan2(spot.hn[0], spot.hn[2]) + (rng() - 0.5) * 0.4), Pp = [spot.x, spot.y, s];
    seat(fs, tpl, R, sc, sc, sc, Pp, spot.hn, 0.12);
    const reach = tpl.r * sc;
    if (!clearBox(pc, Pp[0], Pp[2], Pp[1] - reach, Pp[1] + reach, reach)) continue;
    if (!put(ctx, st, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, tint(rng, [[1, 0.92, 0.9], [0.92, 0.88, 0.95]], 0.1))) continue;
    const o = tpl.box[5] * sc * 0.8;
    pois.push({ type: 'ctp-ledge', x: Pp[0] + spot.hn[0] * o, y: Pp[1] - 0.7, s: s - spot.hn[2] * o, r: 2.5, data: { name: 'Ledge overhang' } });
  }
  return { batches: [st, sw, soft], labels, pois };
}

export function register(terrain) {
  addStaged(terrain, 'ctpA', layoutA, 40);
  addStaged(terrain, 'ctpB', layoutB, 32);
  addStaged(terrain, 'ctpC', layoutC, 12);
}
