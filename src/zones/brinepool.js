// Brine Pool: a cold seep on the continental slope, lit only by the lamps. Every segment has a lake of dense brine
// lying in a basin on the seabed, on the outside of a bend, so it appears ahead and the route skirts its shore: a
// level, mirror-dark surface inside a broad ring of mussels; long segments have a smaller pond further on. Between
// them the seep runs on in patches: mussel and clam beds, sheets of white and orange bacterial mat, tubeworm
// thickets, carbonate pavement, hydrate mounds, strings of rising bubbles.
// Worker-safe (no 'three'). Props: props/z_brinepool.js. Cast: creatures/packs/brinepool.js.
import { fbm2, noise1, ridge2, smoothstep } from '../noise.js';
import { C, sv, pathXAt, pathBend } from '../zonekit.js';

const KEY = 'brinepool', CLEAR = 3.6, TAU = Math.PI * 2, NONE = [];
// the route's own rise and fall (as WorldShape.pathY once the zone's camY is deeper than 8 m): the basin is cut
// level in absolute height, so the shoreline is the designed outline
const pyN = (s) => 1.1 * noise1(s / 70, 7);

// One lake: { x, s, side, a, b (half-lengths along / across the route), R (largest radius), lv (level above the
// base floor), frame (ux, us along; vx, vs across, pointing away from the route), sr (where the route is abeam) }.
// It lies on the outside of the sharpest bend within `scan` metres after s; its near shore is ~4 m from the route
// (so the lamps reach the far shore of a lake 13-18 m across), pushed out where the route swings towards it.
function makeLake(g, s, scan, i, a, b) {
  const q = 30 + i * 20;
  let bd = pathBend(s);
  for (let t = s + 5, s0 = s; t <= s0 + scan; t += 5) { const bt = pathBend(t); if (Math.abs(bt) > Math.abs(bd)) { bd = bt; s = t; } }
  const side = Math.abs(bd) > 0.25 ? -Math.sign(bd) : sv(g, q + 1) < 0.5 ? -1 : 1;
  const m = (pathXAt(s + 3) - pathXAt(s - 3)) / 6, l = Math.hypot(1, m), ux = m / l, us = 1 / l, vx = side * us, vs = -side * ux;
  const L = {
    x: 0, s: 0, side, a, b, R: 0, lv: 0.15 + 0.45 * sv(g, q + 4), ux, us, vx, vs, idx: i,
    k: [0.05 + 0.05 * sv(g, q + 5), 0.05 + 0.05 * sv(g, q + 6), 0.02 + 0.03 * sv(g, q + 7)], ph: [sv(g, q + 8) * TAU, sv(g, q + 9) * TAU, sv(g, q + 10) * TAU],
    py0: pyN(s), seed: (g.seed ^ Math.imul(i, 0x9e3779b1)) >>> 0, sr: s, off: 0,
  };
  for (let k = 0; k < 64; k++) L.R = Math.max(L.R, lakeRad(L, (k / 64) * TAU));
  let off = lakeRad(L, -Math.PI / 2) + 4;
  const px = pathXAt(s);
  for (let it = 0; it < 3; it++) {
    L.x = px + vx * off; L.s = s + vs * off;
    let gap = 1e9;
    for (let t = s - 48; t <= s + 48; t += 3) gap = Math.min(gap, lakeE(L, pathXAt(t), t));
    if (gap >= 3.4) break;
    off += 3.4 - gap + 0.2;
  }
  L.x = px + vx * off; L.s = s + vs * off; L.off = off;
  return L;
}
// The segment's lakes: the main lake (on the segment the camera starts in, its middle is 40-70 m ahead of the
// camera: 20-35 s of travel) and, where the segment is long enough, a smaller pond 230-300 m further on.
export function brineLakesOf(g) {
  if (!g || g.key !== KEY) return NONE;
  if (g._bps) return g._bps;
  const Lg = g.end - g.start, cam = g.camStart !== undefined && g.camStart > g.start, out = [];
  out.push(makeLake(g, cam ? g.camStart + 40 : g.start + Lg * (0.28 + 0.14 * sv(g, 30)), cam ? 30 : 50, 0, 19 + 6 * sv(g, 32), 6.5 + 2.5 * sv(g, 33)));
  const s1 = out[0].sr + 230 + 70 * sv(g, 41);
  if (s1 < g.end - 150) out.push(makeLake(g, s1, 40, 1, 10 + 4 * sv(g, 52), 4.6 + 2 * sv(g, 53)));
  return (g._bps = out);
}
export const brineLakeOf = (g) => brineLakesOf(g)[0] || null;
// shore radius at angle th of the lake's own frame (0 = along the route, +pi/2 = away from it)
export function lakeRad(L, th) {
  const e = 1 / Math.hypot(Math.cos(th) / L.a, Math.sin(th) / L.b);
  return e * (1 + L.k[0] * Math.sin(2 * th + L.ph[0]) + L.k[1] * Math.sin(3 * th + L.ph[1]) + L.k[2] * Math.sin(5 * th + L.ph[2]));
}
// metres outside the designed shoreline (negative inside the lake), measured along the ray from its centre
export function lakeE(L, x, s) {
  const dx = x - L.x, ds = s - L.s, p = dx * L.ux + ds * L.us, q = dx * L.vx + ds * L.vs;
  return Math.hypot(p, q) - lakeRad(L, Math.atan2(q, p));
}
// a point on the lake's frame: angle th, r metres from the centre -> [x, s]
export function lakePoint(L, th, r) {
  const p = Math.cos(th) * r, q = Math.sin(th) * r;
  return [L.x + p * L.ux + q * L.vx, L.s + p * L.us + q * L.vs];
}
// the brine surface's height, given the route height where the lake is abeam (shape.pathY(L.sr))
export const brineLevel = (L, pathY) => pathY - CLEAR + L.lv;
// basin and bank relative to the brine level: a definite slope at the shoreline (1 : 3.5, so the waterline sits
// where it was drawn on the 1.5 m grid), a basin ~2 m deep, a low bank of mussel rubble around it
const DEPTH = 2.1, BANK = 0.55, SLOPE = 0.28;
const profile = (e) => (e < 0 ? -DEPTH * (1 - Math.exp((SLOPE * e) / DEPTH)) : BANK * (1 - Math.exp((-SLOPE * e) / BANK)));

// What grows where along the seep (world space): patches 7-14 m across on a jittered 9 m grid, each of one kind,
// their outlines bent by noise, bare mud between them. out = [kind, strength 0..1 (1 in the patch's core), id].
// Kinds: 1 mussel bed, 2 white bacterial mat, 3 orange mat, 4 clams in dark mud, 5 tubeworm thicket, 6 carbonate
// pavement. The props lay their carpets and pieces by it, and the floor crops out as rock under the pavement.
const CELL = 9;
const h2 = (i, j, k) => { let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export function seepAt(x, s, out) {
  const wx = x + 4.8 * (fbm2(x / 6.5, s / 6.5, 2, 841) - 0.5), ws = s + 4.8 * (fbm2(x / 6.5, s / 6.5, 2, 843) - 0.5);
  const ci = Math.floor(wx / CELL), cj = Math.floor(ws / CELL);
  let best = 0, kind = 0, id = 0;
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    const px = (i + 0.15 + 0.7 * h2(i, j, 1)) * CELL, ps = (j + 0.15 + 0.7 * h2(i, j, 2)) * CELL, r = 3.6 + 3.6 * h2(i, j, 3);
    const d = Math.hypot(wx - px, ws - ps) / r;
    if (d >= 1) continue;
    const st = 1 - smoothstep(0.55, 1, d);
    if (st > best) { best = st; const u = h2(i, j, 4); kind = u < 0.27 ? 1 : u < 0.42 ? 2 : u < 0.5 ? 3 : u < 0.63 ? 4 : u < 0.83 ? 5 : 6; id = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0; }
  }
  out[0] = kind; out[1] = best; out[2] = id;
  return out;
}
const _sp = [0, 0, 0];

// carbonate pavement: low pale slabs and ledges cropping out of the mud (0..1)
const pavement = (x, s) => smoothstep(0.52, 0.7, ridge2(x / 17, s / 17, 2, 824) * 0.7 + fbm2(x / 31, s / 31, 2, 827) * 0.5 + 0.25);

export const zone = {
  key: KEY,
  biome: {
    label: 'Brine Pool', camY: -60, clearance: CLEAR, len: [550, 850], weight: 0.7,
    // (clear, with red absorbed only a little more than green and blue, as at Lost City: lamp-lit mussels and
    // bacterial mats keep their own colours over the 5-20 m they are seen at)
    sigma: [0.055, 0.036, 0.031], lightSigma: [0.05, 0.02, 0.015],
    // (glow sets the exposure: 0.55 puts the lamps' reach between Lost City's and the vents'. steady: far below
    // daylight, the hour and the weather above change nothing; see the hook in main.js)
    deep: C(0x01060c), up: C(0x06141e), sun: 0.03, caustic: 0, shafts: 0, ambient: 0.36, glow: 0.55, snow: 1.6, steady: 1,
    sand: [0.38, 0.365, 0.335], rock: [0.52, 0.5, 0.45],
    // hummocky mud with low carbonate ledges, rising away from the route; the lakes' basins and banks
    floor(x, s, ad, g) {
      const pv = pavement(x, s);
      let h = fbm2(x / 26, s / 26, 3, 821) * 1.3 + fbm2(x / 7, s / 7, 2, 823) * 0.2
        + pv * (0.35 + 0.3 * fbm2(x / 5, s / 5, 2, 828)) * smoothstep(3.5, 8, ad)
        + smoothstep(16, 70, ad) * 5.5 * (0.45 + 0.55 * fbm2(x / 45, s / 45, 2, 822));
      const Ls = brineLakesOf(g);
      for (let i = 0; i < Ls.length; i++) {
        const L = Ls[i];
        if (Math.abs(s - L.s) > L.R + 14 || Math.abs(x - L.x) > L.R + 14) continue;
        const e = lakeE(L, x, s);
        if (e < 12) {
          const k = 1 - smoothstep(2.5, 12, e);
          const t = L.lv + profile(e) - (pyN(s) - L.py0) + 0.1 * fbm2(x / 2.3, s / 2.3, 2, 825) * smoothstep(0.5, 1.8, e);
          h += (t - h) * k;
        }
      }
      return h;
    },
    // dark reduced mud in patches, pale carbonate where the pavement crops out; a pale bank round the lakes
    floorTint(x, s, nn, T, g) {
      const p = smoothstep(0.3, 0.7, fbm2(x / 11, s / 11, 2, 826));
      T[0] -= 0.05 * p; T[1] -= 0.048 * p; T[2] -= 0.04 * p;
      seepAt(x, s, _sp);
      let pv = Math.max(pavement(x, s), _sp[0] === 6 ? _sp[1] : 0);
      const Ls = brineLakesOf(g);
      for (let i = 0; i < Ls.length; i++) {
        const L = Ls[i];
        if (Math.abs(s - L.s) > L.R + 14 || Math.abs(x - L.x) > L.R + 14) continue;
        const e = lakeE(L, x, s);
        if (e < 12) {
          const w = smoothstep(5.5, 1.2, e) * smoothstep(-3, -0.5, e); // the bank: shell hash and pale film
          T[0] += 0.1 * w; T[1] += 0.095 * w; T[2] += 0.08 * w;
          const st = smoothstep(-0.5, -3, e);                          // under the brine: black mud
          T[0] -= 0.07 * st; T[1] -= 0.065 * st; T[2] -= 0.055 * st;
          const k = smoothstep(3, 10, e);
          T[6] *= k; pv *= k;
        }
      }
      T[7] += 0.85 * pv;
    },
    subtitle: 'a lake on the seabed, with a shore of mussels', tempC: 6, ripple: 0.15, zoom: 1.2, cruise: 0.85,
  },
  // (lamp-lit: strong white balance against the water cast and some subject colour restoration, so the tan
  // mussels, white mats and red plumes keep their colours instead of going teal)
  grade: [1.1, 1.17, 0.34, 0.26, 0, 0.001, 0.004, 1.03, 1.01, 0.99, 0.5],
  life: [0.12, 0.9],
  hud: 'deep',
  depthOffset: 590,
  deep: true,
  // The slope's swimmers, kept near the route (lat) where the lamps show them; the jellies, lanternfish and the
  // vampire squid glow, so they also live in the dark beyond the lamps (bg). The walkers mostly come with the
  // lakes' shores, the mounds, thickets, mussel beds and pavements (the props' POIs carry their casts).
  table: { cover: 3.2, target: 14, lat: 11, list: [
    ['seepRattail', 4, 30], ['chimaera', 2.5, 60], ['hagfish', 2, 60], ['seepEelpout', 3, 35], ['cuskEel', 2, 60], ['seepEel', 1.5, 70],
    ['giantIsopod', 1.2, 80], ['seepCrab', 1.2, 60], ['seepSpiderCrab', 1.2, 80], ['squatLobster', 1.2, 60], ['vampireSquid', 0.8, 160],
    ['atolla', 1.2, 100], ['combJelly', 1.5, 80], ['lanternfish', 1.5, 80], ['helmetJelly', 0.8, 140],
  ] },
  poiSpecies: {
    'brine-shore': ['squatLobster', 'seepSpiderCrab', 'seepShrimp', 'seepEelpout', 'seepCrab', 'seepRattail'], 'seep-mound': ['seepShrimp', 'squatLobster'],
    'seep-bush': ['hagfish', 'seepEelpout', 'seepRattail'], 'seep-bed': ['seepCrab', 'seepSpiderCrab', 'seepEelpout'], 'seep-carb': ['squatLobster', 'seepSpiderCrab'],
  },
  poiInterest: { 'brine-lake': 0.95, 'brine-shore': 0.6, 'seep-mound': 0.7, 'seep-bush': 0.5, 'seep-bed': 0.5, 'seep-carb': 0.5 },
  bg: [5, 8, 40, 'deep'],
  // the deep bed with slow gas streams and seeps, a soft gurgle now and then
  audio: {
    fam: 'brine',
    family: { sl: 0.45, slLo: 60, slHi: 170, up: 3, gap: 3, width: 0.8, deep: 0.8, seep: 0.8, fizz: 0.2, bubD: 0.55, bubF: 0.8, belch: 0.3, curtain: 0 },
    profile: { hum: 0.75, bubbles: 0.3 },
  },
  // (beyond the props' own band, which already thins out to ~30 m: rubble and outcrops out to lamp reach)
  far(kit) {
    const { K, tinted, vent: vt, carb: cb, rock: r } = kit;
    return { in: [7, 18], cell: 8, dens: 1.1, dark: 60, floor: 0.3, capK: 0.8, kinds: [
      K(3.5, vt.worms, [0.55, 1], { n: [2, 5], upright: true }), K(2, cb.rubble, [0.7, 1.4], { n: [1, 3] }),
      K(1.5, r.outcrop, [0.6, 1.2], { tint: tinted([[0.62, 0.6, 0.55], [0.5, 0.48, 0.44]]) }), K(1, r.shells, [0.8, 1.4]),
    ] };
  },
};
