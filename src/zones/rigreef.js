// Rig Reef: the underwater legs of oil platforms off southern California, 6-30 m. Steel jackets (four to twelve
// battered legs tied by horizontal and X braces, a bay of conductor pipes) stand out of a shelly seabed and rise to
// the surface through green-blue coastal water; every surface is carpeted in life (mussels and scallops near the
// top, strawberry anemones, white plumose anemones and sponges lower down) and shell mounds lie under each jacket.
// The route threads each jacket down its middle aisle, between two rows of legs.
// Worker-safe (no 'three'). Props: props/z_rigreef.js. Cast: creatures/packs/rigreef.js.
import { fbm2, noise2, hash1, smoothstep } from '../noise.js';
import { C, sv, pathXAt, pathBend } from '../zonekit.js';

const KEY = 'rigreef';
export const RIG_CAMY = -12, RIG_CLEAR = 11; // the route about 12 m down, the seabed datum 11 m under it (23 m)
const NONE = [];

// ---------------------------------------------------------------- the jackets of a segment
// One jacket every 40-75 m of open water along the route. A jacket is a grid of legs: `ncol` columns along the route
// (span m apart) and two rows either side of the aisle the route flies down (+-w from the jacket's axis, a straight
// line fitted to the route through it), plus a third row on the outside of the bend (`side`, `bay` m beyond the
// aisle row) whose bay holds the conductor pipes. The legs lean outward with depth (batter `bat` m per m).
// Record: { i, sc (centre s), ax (axis x at sc), b (axis slope dx/ds), ncol, span, L, w, side, bay, legR, bat, seed,
//           s0, s1 (footprint along s, with the mound), mh (shell-mound height), cond (conductor grid: nx, ns) }
// The aisle half-width w is chosen so a leg stays >= 3.5 m (plus margin) from the route line where the route is; the
// props check every leg against the real path and drop one that would not (props/z_rigreef.js).
const _rx = [];
export function rigOf(g) {
  if (!g || g.key !== KEY) return NONE;
  if (g._rig) return g._rig;
  const out = [], h = (i, k) => hash1((g.seed ^ Math.imul(i + 1, 0x85ebca6b) ^ Math.imul(k + 1, 0x9e3779b1)) | 0);
  const cam = g.camStart !== undefined && g.camStart >= g.start;
  let s = cam ? g.camStart + 24 : g.start + 30 + 25 * sv(g, 20);
  for (let i = 0, tries = 0; s < g.end - 50 && i < 24 && tries < 60; tries++) {
    const ncol = h(i, 1) < 0.45 ? 3 : 4, span = 13 + 5 * h(i, 2), L = (ncol - 1) * span, sc = s + L / 2;
    if (sc + L / 2 > g.end - 30) break;
    // least-squares axis through the route over the jacket (and 6 m beyond each end)
    let sx = 0, sy = 0, sxx = 0, sxy = 0, n = 0;
    _rx.length = 0;
    for (let k = 0; k <= 12; k++) { const t = -L / 2 - 6 + (k / 12) * (L + 12), x = pathXAt(sc + t); _rx.push(t, x); sx += t; sy += x; sxx += t * t; sxy += t * x; n++; }
    const b = (n * sxy - sx * sy) / (n * sxx - sx * sx), ax = (sy - b * sx) / n;
    let dev = 0;
    for (let k = 0; k < _rx.length; k += 2) dev = Math.max(dev, Math.abs(_rx[k + 1] - (ax + b * _rx[k])));
    const legR = 0.85 + 0.3 * h(i, 3), bat = 1 / (10 + 6 * h(i, 4));
    // (at the route's depth, ~12 m, a leg has leaned out by bat x 12; the props test the real clearance)
    const w = Math.max(6.4 + 1.6 * h(i, 5), dev + legR + 4.4 - bat * 9);
    if (w > 12.5) { s += 12; continue; } // the route bends too much here: try a little further on
    const bend = pathBend(sc), side = Math.abs(bend) > 0.15 ? -Math.sign(bend) : h(i, 6) < 0.5 ? -1 : 1;
    const bay = 8.5 + 3.5 * h(i, 7);
    out.push({ i, sc, ax, b, ncol, span, L, w, side, bay, legR, bat, seed: (g.seed + i * 7919) | 0,
      s0: sc - L / 2 - 16, s1: sc + L / 2 + 16, mh: 1.6 + 1.6 * h(i, 8), cond: { nx: 2 + (h(i, 9) < 0.5 ? 1 : 0), ns: ncol >= 4 ? 3 : 2 } });
    i++;
    s = sc + L / 2 + 40 + 35 * h(i, 10);
  }
  g._rig = out;
  return out;
}
// the jacket whose footprint holds s (null: none)
export function jacketAt(g, s) {
  const J = rigOf(g);
  for (let i = 0; i < J.length; i++) if (s >= J[i].s0 && s <= J[i].s1) return J[i];
  return null;
}
// Lateral offset (from the axis) of row r of jacket J at the surface: rows 0 / 1 are the aisle rows (-w, +w), row 2 the
// conductor bay's outer row.
export const rowU = (J, r) => (r === 0 ? -J.w : r === 1 ? J.w : J.side * (J.w + J.bay));
// Column c's s offset from the jacket centre at the surface
export const colT = (J, c) => (c - (J.ncol - 1) / 2) * J.span;
// The leg (column c, row r) at height y: [x, s] (written into out). Legs lean outward from the jacket's centre by `bat`
// per metre of depth across the route and 0.6 x that along it (y <= 0; the surface is y = 0).
export function legAt(J, c, r, y, out) {
  const u0 = rowU(J, r), t0 = colT(J, c), d = Math.max(0, -y);
  const u = u0 + Math.sign(u0) * J.bat * d, t = t0 + Math.sign(t0) * J.bat * 0.6 * d;
  out[0] = J.ax + J.b * t + u; out[1] = J.sc + t;
  return out;
}

// Shell mound under a jacket: mussel and scallop shells shed from the legs over the years pile up into a low mound
// about the jacket's footprint. -> height in m (0 outside)
function moundAt(J, x, s) {
  const t = s - J.sc, u = x - (J.ax + J.b * t), uc = u - J.side * J.bay * 0.5;
  const ru = J.w + J.bay * 0.5 + 9, rs = J.L / 2 + 10;
  const q = Math.sqrt((uc / ru) ** 2 + (t / rs) ** 2);
  if (q >= 1.15) return 0;
  const lump = 0.75 + 0.25 * noise2(x / 6.5, s / 6.5, 871) + 0.12 * noise2(x / 2.2, s / 2.2, 872);
  return J.mh * smoothstep(1.15, 0.35, q) * lump;
}
// 0..1: how much shell mound is at (x, s) (props and the floor tint read it)
export function rigShell(g, x, s) {
  const J = jacketAt(g, s);
  return J ? Math.min(1, moundAt(J, x, s) / Math.max(0.5, J.mh * 0.6)) : 0;
}

function floor(x, s, ad, g) {
  let h = fbm2(x / 46, s / 46, 3, 861) * 1.3 + fbm2(x / 9, s / 9, 2, 862) * 0.25;
  // low sand waves across the route and a gentle rise toward the shore side of the segment
  h += 0.35 * Math.sin(s / 13 + 2 * noise2(x / 30, s / 60, 863)) * smoothstep(0, 0.4, noise2(x / 80, s / 80, 864) + 0.2);
  h += smoothstep(25, 120, ad) * (1.5 + 2.5 * sv(g, 2)) * (0.6 + 0.4 * noise2(x / 50, s / 50, 865));
  const J = jacketAt(g, s);
  if (J) h += moundAt(J, x, s);
  return h;
}
// grey-olive coastal sand with darker silt; pale shell hash with blue-black mussel flecks on the mounds
function floorTint(x, s, nn, T, g) {
  const J = jacketAt(g, s), m = J ? Math.min(1, moundAt(J, x, s) / Math.max(0.5, J.mh * 0.55)) : 0;
  const silt = smoothstep(0.05, 0.4, fbm2(x / 7.5, s / 7.5, 2, 866)) * 0.35;
  T[0] *= 1 - silt * 0.3; T[1] *= 1 - silt * 0.25; T[2] *= 1 - silt * 0.18;
  if (m <= 0) return;
  const fl = smoothstep(0.1, 0.5, noise2(x / 1.7, s / 1.7, 867)), wh = smoothstep(0.0, 0.45, noise2(x / 3.1 + 4.5, s / 3.1, 868));
  // shell hash: pale grey-white, blue-black where whole mussel shells lie thick, a rusty tint here and there
  T[0] += m * (0.16 + 0.12 * wh - 0.3 * fl); T[1] += m * (0.15 + 0.12 * wh - 0.28 * fl); T[2] += m * (0.16 + 0.12 * wh - 0.22 * fl);
  T[6] = 1 - 0.85 * m;
}

// ---------------------------------------------------------------- set pieces (director.js zone-pack hook)
const TAU = Math.PI * 2;
const setPieces = {
  // the showpiece leg: garibaldi holding station on it, blacksmith hanging in the lee, rockfish under the brace
  'rig-leg': (dir, p) => {
    const r = dir.rng, D = p.data || {};
    let ok = false;
    ok = !!dir.spawnAt('garibaldi', p, { kind: 'hover', homeY: p.y, n: 2 + Math.floor(r() * 3), spread: 2.5, altMul: 0.5, noSeek: true, interest: 0.8 }) || ok;
    // a cloud of blacksmith (and a few señoritas) milling round the leg itself (ringed round everything within 10 m, the
    // braces and the next legs, 130 fish made an 18 m ring a fish a metre apart: no cloud in view)
    const sh = dir.sys.shape, q = { ...p, x: p.x + Math.sign(p.x - sh.pathX(p.s)) * ((D.legR || 1) + 1.2), y: p.y + 1 };
    ok = !!dir.spawnAt('blacksmith', q, { kind: 'mill', route: 'hold', vs: 0, zone: 'mid', n: 90 + Math.floor(r() * 80), h0: q.y - sh.pathY(q.s), ringMin: (D.legR || 1) + 0.8, interest: 0.85 }) || ok;
    if (r() < 0.6) ok = !!dir.spawnAt('senorita', p, { kind: 'shoal', n: 12 + Math.floor(r() * 14), spread: 4, noSeek: true }) || ok;
    if (D.brace !== undefined) ok = !!dir.spawnAt(r() < 0.5 ? 'vermilionRockfish' : 'kelpRockfish', { ...p, y: D.brace - 1.2 }, { kind: 'hover', homeY: D.brace - 1.2, n: 3 + Math.floor(r() * 5), spread: 2.2, altMul: 0.3, noSeek: true }) || ok;
    return ok;
  },
  // sea lions spiralling and looping in the open bay beside the aisle (scenes/rigreef.js makes the loops climb and dive)
  'rig-play': (dir, p) => {
    const r = dir.rng;
    if (dir.sys.U && dir.sys.U.uNight.value > 0.6) return false;
    const R = p.r || 4.5;
    return !!dir.spawnAt('rigSeaLion', p, { kind: 'pod', route: 'circle', zone: 'mid', vh: 0, n: 2 + Math.floor(r() * 3), spacing: 0.6, interest: 1.0,
      orbit: { x: p.x, s: p.s, y: p.y, r: R, w: (0.42 + r() * 0.15) * (r() < 0.5 ? 1 : -1), a0: r() * TAU, T: 45 + r() * 25, rig: 'play', ph: 0, t: 0, y0: p.y, yLo: (p.data && p.data.yLo) ?? p.y - 6, yHi: (p.data && p.data.yHi) ?? -2.5 } });
  },
  // cormorants diving from the surface down along a leg, and back up (scenes/rigreef.js steps the dive)
  'rig-dive': (dir, p) => {
    const r = dir.rng;
    if (dir.sys.U && dir.sys.U.uNight.value > 0.45) return false;
    const D = p.data || {}, R = (D.legR || 1) + 1.1 + r() * 0.8;
    return !!dir.spawnAt('cormorant', p, { kind: 'pod', route: 'circle', zone: 'mid', vh: 0, n: 1 + (r() < 0.5 ? 1 : 0) + (r() < 0.2 ? 1 : 0), spacing: 0.6, interest: 1.05,
      orbit: { x: p.x, s: p.s, y: -0.45, r: R, w: (0.65 + r() * 0.2) * (r() < 0.5 ? 1 : -1), a0: r() * TAU, T: 60, rig: 'dive', ph: 0, t: 0, y0: -0.45, yLo: Math.max(D.yLo ?? -18, -22), yHi: -1.2 } });
  },
  // the silvery school milling in the aisle between the legs, a compact column the craft flies into (it parts round the
  // lens). (Ringed round the whole jacket, ringMin = its extent, it was an 18 m ring of scattered fish.)
  'rig-mill': (dir, p) => {
    const sh = dir.sys.shape;
    return !!dir.spawnAt('jackMackerel', p, { kind: 'mill', route: 'hold', vs: 0, zone: 'mid', h0: p.y - sh.pathY(p.s), interest: 0.95 });
  },
  // the shell mound: a giant sea bass hanging over it now and then, sea stars and rock crabs on the shells
  'rig-mound': (dir, p) => {
    const r = dir.rng;
    let ok = false;
    if (r() < 0.45) ok = !!dir.spawnAt('giantSeaBass', p, { kind: 'hover', homeY: p.y + 2.2, n: 1, noSeek: true, interest: 0.95 }) || ok;
    if (r() < 0.6) ok = !!dir.spawnAt('rockCrab', p, { n: 2 + Math.floor(r() * 4) }) || ok;
    return ok;
  },
};

export const zone = {
  key: KEY,
  biome: {
    label: 'Rig Reef', camY: RIG_CAMY, clearance: RIG_CLEAR, len: [650, 1000], weight: 1.0,
    // green-blue coastal water, plankton-rich: the legs fade out from about 25 m, red goes first
    sigma: [0.092, 0.039, 0.047], lightSigma: [0.042, 0.019, 0.024],
    deep: C(0x1b5f66), up: C(0x86cdbd), sun: 1.3, caustic: 0.95, shafts: 1.7, ambient: 1.12, glow: 0, snow: 1.15,
    sand: [0.6, 0.58, 0.5], rock: [0.36, 0.34, 0.33], floor, floorTint,
    subtitle: 'the living legs of an oil platform', tempC: 17, ripple: 0.9,
  },
  grade: [1.15, 1.12, 0.26, 0.24, 0, 0.005, 0.004, 1.05, 1.02, 0.95],
  life: [0.35, 0.45],
  hud: 'caves',
  // schools all round: blacksmith and señoritas around the legs, the silvery jack mackerel milling between them,
  // garibaldi on the legs, rockfish under the braces, sea lions passing and playing, sheephead and kelp bass.
  // `ensure` + `ensureLead`: a big school, travelling jack mackerel or a blacksmith cloud, always leads the craft down
  // the aisle between the legs, 8-13 m ahead so it reads through the green water (before, the big schools were mostly
  // rings round whole jackets, see the set pieces, and were seldom in view)
  table: { cover: 8, target: 18, lat: 24, ensure: { N: ['jackRun', 'blacksmithCloud'], S: ['jackRun', 'blacksmithCloud'] }, ensureLead: [8, 13], list: [
    ['blacksmith', 12, 10], ['senorita', 8, 14], ['jackMackerel', 7, 22], ['jackRun', 2.5, 60], ['garibaldi', 8, 14], ['kelpRockfish', 3, 40],
    ['vermilionRockfish', 3.5, 40], ['copperRockfish', 2.5, 50], ['bocaccio', 2.5, 55], ['sheephead', 3, 45], ['kelpBass', 3, 45], ['opaleye', 2.5, 50],
    ['halfmoon', 3, 45], ['rigSeaLion', 6, 24], ['cormorant', 2.5, 60], ['giantSeaBass', 1.2, 160], ['batRay', 1, 140], ['sardine', 1, 120],
    ['seaNettle', 1.5, 100], ['moonJelly', 1.2, 120], ['rockCrab', 1.5, 70],
  ], night: [['kelpRockfish', 3, 40], ['vermilionRockfish', 3, 40], ['bocaccio', 2, 60], ['batRay', 1.5, 100], ['seaNettle', 2, 80],
    ['moonJelly', 1.5, 90], ['octopus', 2, 80], ['reefSquid', 2, 80], ['rockCrab', 2.5, 50], ['harbourSeal', 1, 150]],
  dusk: [['rigSeaLion', 3, 50], ['jackMackerel', 3, 50], ['giantSeaBass', 1.5, 120]] },
  poiSpecies: { 'rig-leg': ['garibaldi', 'kelpRockfish', 'vermilionRockfish'], 'rig-play': ['rigSeaLion'], 'rig-dive': ['cormorant'],
    'rig-mill': ['jackMackerel'], 'rig-mound': ['giantSeaBass', 'rockCrab'] },
  poiInterest: { 'rig-leg': 0.75, 'rig-play': 1.0, 'rig-dive': 1.0, 'rig-mill': 0.9, 'rig-mound': 0.6 },
  hunters: ['rigSeaLion', 'kelpBass'],
  playful: ['rigSeaLion'],
  setPieces,
  bg: [12, 9, 50, 'reef'],
  // the kelp-forest bed (slow surges, soft knocks: here the swell knocking round the steel) with metal groans
  audio: { fam: 'rig', family: { sl: 0.95, slLo: 100, slHi: 360, up: 1.4, gap: 1.4, width: 0.6, wood: 0.7, metal: 1, swell: 0.6, pebble: 0.3, bubD: 1.0, curtain: 0.3, belch: 0.2 },
    profile: { kelp: 0.2, shrimp: 0.45, wash: 1.0, chorus: 0.2 } },
  // far field: more jackets fading into the haze (per-segment landmarks), lone piles and conductors reaching to the
  // surface, shell mounds, mussel clumps and rubble on the sand (templates from props/z_rigreef.js, kit.T.rig)
  far(kit) {
    const { K, rock: r, T } = kit, R = T.rig;
    if (!R) return null;
    const shell = kit.tinted([[0.75, 0.74, 0.72], [0.62, 0.62, 0.64], [0.7, 0.66, 0.6]], 0.08);
    return { capK: 0.6, in: [10, 22], cell: 7, dens: 1.3, floor: 0.45, maxSlope: 0.5,
      far: [K(2, R.pile, [1, 1.3], { fit: 0.97, upright: true, big: 3 }), K(2, R.mound, [1.2, 2.2], { tint: shell }), K(1.5, r.outcrop, [0.8, 1.4], { tint: shell })],
      kinds: [
        K(3, R.mound, [0.7, 1.6], { tint: shell, n: [1, 2] }), K(2, R.clump, [0.8, 1.5], { n: [1, 3], cr: 3 }), K(1.5, R.debris, [0.8, 1.3], { n: [1, 2] }),
        K(0.6, R.pile, [0.9, 1.2], { fit: 0.97, upright: true, big: 3, dMin: 24 }), K(1.2, r.rock, [0.6, 1.2], { tint: shell }),
      ],
      feats: { n: [3, 5], kind: { t: R.jacket, sc: [1, 1], fit: 0.98, upright: true, big: 4 }, d: [38, 75] } };
  },
};
