// Brine Pool: a cold seep on the continental slope, lit only by the lamps. Every segment has one lake of dense
// brine lying in a basin on the seabed, on the outside of a bend, so it appears ahead and the route skirts its
// shore: a level, mirror-dark surface inside a pale bank of mussels. Around it: tubeworm bushes, carbonate
// ledges and chimlets, bacterial mats, clam beds, a mound of methane hydrate, strings of rising bubbles.
// Worker-safe (no 'three'). Props: props/z_brinepool.js. Cast: creatures/packs/brinepool.js.
import { fbm2, noise1, ridge2, smoothstep } from '../noise.js';
import { C, sv, pathXAt, pathBend } from '../zonekit.js';

const KEY = 'brinepool', CLEAR = 3.6, TAU = Math.PI * 2;
// the route's own rise and fall (as WorldShape.pathY once the zone's camY is deeper than 8 m): the basin is cut
// level in absolute height, so the shoreline is the designed outline
const pyN = (s) => 1.1 * noise1(s / 70, 7);

// The segment's lake: { x, s, side, a, b (half-lengths along / across the route), R (largest radius), lv (level
// above the base floor), frame (ux, us along; vx, vs across, pointing away from the route) }. A segment the camera
// starts in has it ~85 m ahead.
export function brineLakeOf(g) {
  if (!g || g.key !== KEY) return null;
  if (g._bp) return g._bp;
  const Lg = g.end - g.start;
  let s = g.camStart !== undefined && g.camStart > g.start ? g.camStart + 84 : g.start + Lg * (0.34 + 0.18 * sv(g, 30));
  let b = pathBend(s);
  for (let t = s + 5, s0 = s; t <= s0 + 50; t += 5) { const bt = pathBend(t); if (Math.abs(bt) > Math.abs(b)) { b = bt; s = t; } }
  const side = Math.abs(b) > 0.25 ? -Math.sign(b) : sv(g, 31) < 0.5 ? -1 : 1;
  const m = (pathXAt(s + 3) - pathXAt(s - 3)) / 6, l = Math.hypot(1, m), ux = m / l, us = 1 / l, vx = side * us, vs = -side * ux;
  const L = {
    x: 0, s: 0, side, a: 15 + 7 * sv(g, 32), b: 10 + 4.5 * sv(g, 33), R: 0, lv: 0.15 + 0.45 * sv(g, 34), ux, us, vx, vs,
    k: [0.05 + 0.05 * sv(g, 35), 0.05 + 0.05 * sv(g, 36), 0.02 + 0.03 * sv(g, 37)], ph: [sv(g, 38) * TAU, sv(g, 39) * TAU, sv(g, 40) * TAU],
    py0: pyN(s), seed: g.seed, sr: s, // (sr: where the route passes abeam of the lake)
  };
  for (let k = 0; k < 64; k++) L.R = Math.max(L.R, lakeRad(L, (k / 64) * TAU));
  // the shore nearest the route lies ~5.5 m from it; pushed further out wherever the route swings towards the lake
  let off = lakeRad(L, Math.PI / 2 * -1) + 5.5;
  const px = pathXAt(s);
  for (let it = 0; it < 3; it++) {
    L.x = px + vx * off; L.s = s + vs * off;
    let gap = 1e9;
    for (let t = s - 48; t <= s + 48; t += 3) gap = Math.min(gap, lakeE(L, pathXAt(t), t));
    if (gap >= 4.8) break;
    off += 4.8 - gap + 0.2;
  }
  L.x = px + vx * off; L.s = s + vs * off; L.off = off;
  return (g._bp = L);
}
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

// carbonate pavement: low pale slabs and ledges cropping out of the mud (0..1)
const pavement = (x, s) => smoothstep(0.52, 0.7, ridge2(x / 17, s / 17, 2, 824) * 0.7 + fbm2(x / 31, s / 31, 2, 827) * 0.5 + 0.25);

export const zone = {
  key: KEY,
  biome: {
    label: 'Brine Pool', camY: -60, clearance: CLEAR, len: [550, 850], weight: 0.7,
    // (clear, with red absorbed only a little more than green and blue, as at Lost City: lamp-lit mussels and
    // bacterial mats keep their own colours over the 5-20 m they are seen at)
    sigma: [0.055, 0.036, 0.031], lightSigma: [0.05, 0.02, 0.015],
    deep: C(0x01060c), up: C(0x06141e), sun: 0.03, caustic: 0, shafts: 0, ambient: 0.36, glow: 0.4, snow: 1.6,
    sand: [0.38, 0.365, 0.335], rock: [0.52, 0.5, 0.45],
    // hummocky mud with low carbonate ledges, rising away from the route; the lake's basin and bank
    floor(x, s, ad, g) {
      const pv = pavement(x, s);
      let h = fbm2(x / 26, s / 26, 3, 821) * 1.3 + fbm2(x / 7, s / 7, 2, 823) * 0.2
        + pv * (0.35 + 0.3 * fbm2(x / 5, s / 5, 2, 828)) * smoothstep(3.5, 8, ad)
        + smoothstep(16, 70, ad) * 5.5 * (0.45 + 0.55 * fbm2(x / 45, s / 45, 2, 822));
      const L = brineLakeOf(g);
      if (L && Math.abs(s - L.s) < L.R + 14) {
        const e = lakeE(L, x, s);
        if (e < 12) {
          const k = 1 - smoothstep(2.5, 12, e);
          const t = L.lv + profile(e) - (pyN(s) - L.py0) + 0.1 * fbm2(x / 2.3, s / 2.3, 2, 825) * smoothstep(0.5, 1.8, e);
          h += (t - h) * k;
        }
      }
      return h;
    },
    // dark reduced mud in patches, pale carbonate where the pavement crops out; a pale bank round the lake
    floorTint(x, s, nn, T, g) {
      const p = smoothstep(0.3, 0.7, fbm2(x / 11, s / 11, 2, 826));
      T[0] -= 0.05 * p; T[1] -= 0.048 * p; T[2] -= 0.04 * p;
      let pv = pavement(x, s);
      const L = brineLakeOf(g);
      if (L && Math.abs(s - L.s) < L.R + 14) {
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
    subtitle: 'a lake on the seabed, with a shore of mussels', tempC: 6, ripple: 0.15,
  },
  // (lamp-lit: strong white balance against the water cast and some subject colour restoration, so the tan
  // mussels, white mats and red plumes keep their colours instead of going teal)
  grade: [1.1, 1.17, 0.34, 0.26, 0, 0.001, 0.004, 1.03, 1.01, 0.99, 0.5],
  life: [0.12, 0.9],
  hud: 'deep',
  depthOffset: 590,
  deep: true,
  // the slope's own cast along the route; the lake's shore gets its own (props register `brine-shore`,
  // `seep-mound` and `seep-bush` POIs that carry their casts)
  table: { cover: 2.6, target: 8, lat: 20, list: [
    ['hagfish', 2.5, 55], ['seepEelpout', 3, 45], ['rattail', 2.5, 60], ['cuskEel', 2, 70], ['seepEel', 2, 70], ['chimaera', 1.2, 120],
    ['giantIsopod', 1.5, 90], ['deepCrab', 2.5, 50], ['seepSpiderCrab', 1.6, 80], ['squatLobster', 2.5, 50], ['vampireSquid', 0.7, 200],
  ] },
  poiSpecies: { 'brine-shore': ['squatLobster', 'seepSpiderCrab', 'seepShrimp', 'seepEelpout'], 'seep-mound': ['seepShrimp', 'squatLobster'], 'seep-bush': ['hagfish', 'seepEelpout'] },
  poiInterest: { 'brine-lake': 0.95, 'brine-shore': 0.6, 'seep-mound': 0.7, 'seep-bush': 0.5 },
  bg: [0, 0, 0, 'deep'],
  // the deep bed with slow gas streams and seeps, a soft gurgle now and then
  audio: {
    fam: 'brine',
    family: { sl: 0.45, slLo: 60, slHi: 170, up: 3, gap: 3, width: 0.8, deep: 0.8, seep: 0.8, fizz: 0.2, bubD: 0.55, bubF: 0.8, belch: 0.3, curtain: 0 },
    profile: { hum: 0.75, bubbles: 0.3 },
  },
  far(kit) {
    const { K, tinted, vent: vt, carb: cb, rock: r } = kit;
    return { in: [7, 18], cell: 8, dens: 1.1, dark: 60, floor: 0.3, capK: 0.8, kinds: [
      K(3.5, vt.worms, [0.55, 1], { n: [2, 5], upright: true }), K(2, cb.rubble, [0.7, 1.4], { n: [1, 3] }),
      K(1.5, r.outcrop, [0.6, 1.2], { tint: tinted([[0.62, 0.6, 0.55], [0.5, 0.48, 0.44]]) }), K(1, r.shells, [0.8, 1.4]),
    ] };
  },
};
