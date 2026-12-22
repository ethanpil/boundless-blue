// Galapagos: a lava shore in cool, rich water. Marine iguanas graze the algae on the boulders, sea lions and
// penguins hunt through the baitfish, hammerheads school in the blue beyond the drop.
// Worker-safe (no 'three'). Props: props/z_galapagos.js. Cast: creatures/packs/galapagos.js.
//
// The seabed: one side of the route is the shore (galShore), a stepped slope of basalt benches rising to a surge
// platform a metre or two under the surface; the other side drops to sand in 16-20 m (the blue). Black lava flows
// with a lip of a few decimetres cross pale sand channels. Beside the route, on the outside of bends, stand
// flat-topped knolls whose turf the iguanas graze (galOf(g).knolls) and one lava arch per segment (.arch).
import { fbm2, noise2, ridge2, hash1, smoothstep } from '../noise.js';
import { C, sv, pathXAt, pathBend } from '../zonekit.js';

const KEY = 'galapagos';
const CLEAR = 4; // the biome's clearance (floor under the route = pathY - CLEAR)
// the shore side of segment g (+1: toward +x)
export const galShore = (g) => (sv(g, 1) < 0.5 ? -1 : 1);

// Set pieces of segment g beside the route, sorted by s:
//   knolls  { x, s, r, f, side, seed, i }  flat-topped lava knolls (f: the top as a floor() value; top = pathY - CLEAR + f)
//   arch    { x, s, side, yaw, seed }      the lava arch, on a low bench
//   coves   { x, s, side }                 open water over sand on the seaward side (sea lions play there)
// One slot every 58-88 m, at the sharpest bend nearby and on its outside, so each rises ahead of the camera, which
// then curves past it. The segment a dive starts in has its first knoll 40 m ahead.
export function galOf(g) {
  if (g._gal) return g._gal;
  const shore = galShore(g), knolls = [], coves = [];
  const h = (i, k) => hash1((g.seed ^ Math.imul(i + 1, 0x85ebca6b) ^ Math.imul(k + 1, 0x9e3779b1)) | 0);
  let arch = null, s = g.camStart !== undefined ? g.camStart + 40 : g.start + 46 + 24 * sv(g, 20);
  const archSlot = g.camStart !== undefined ? 2 : 1 + Math.floor(3 * sv(g, 22));
  for (let i = 0; s < g.end - 46; i++) {
    let b = pathBend(s);
    if (i > 0) { const s0 = s; for (let t = s0 + 5; t <= s0 + 20; t += 5) { const bt = pathBend(t); if (Math.abs(bt) > Math.abs(b)) { b = bt; s = t; } } }
    const out = Math.abs(b) > 0.25 ? -Math.sign(b) : h(i, 1) < 0.7 ? shore : -shore; // the outside of the bend
    if (i >= archSlot && (i - archSlot) % 6 === 0) { // an arch at the first such slot, then every sixth
      const a = { x: pathXAt(s) + out * (9.8 + 2 * h(i, 2)), s, side: out, yaw: 0, seed: (g.seed + i * 613) | 0, span: 6.4 + 2.2 * h(i, 3), top: 4.6 + 1.4 * h(i, 4) };
      // the opening faces the camera's approach: the span runs across the route's direction, turned a little outward
      const tx = pathXAt(s + 4) - pathXAt(s - 4), tl = Math.hypot(tx, 8);
      a.yaw = Math.atan2(tx / tl, 8 / tl) + out * (0.25 + 0.3 * h(i, 5)); // heading of the passage (0: along +s)
      if (!arch) arch = a;
      knolls.push({ x: a.x, s, r: 9.5, f: 1.0 + 0.5 * h(i, 6), side: out, seed: a.seed, i, arch: a });
    } else {
      // (the plateau's near edge comes to 3-4 m from the path line: its top is 1.9-2.7 m below the route's height,
      // so it may lie that close, and the camera looks down on the grazers from 4-7 m)
      const r = 4.6 + 2.2 * h(i, 3), d = 2.9 + 0.6 * r + 1.0 * h(i, 2);
      knolls.push({ x: pathXAt(s) + out * d, s, r, f: CLEAR - 1.9 - 0.8 * h(i, 4), side: out, seed: (g.seed + i * 613) | 0, i, arch: null });
      if (i % 2 === 1) coves.push({ x: pathXAt(s + 30) - shore * (6.5 + 4 * h(i, 7)), s: s + 30, side: -shore });
    }
    s += 58 + 30 * h(i, 5);
  }
  g._gal = { shore, knolls, arch, coves, arches: knolls.filter((k) => k.arch).map((k) => k.arch) };
  return g._gal;
}

const _kn = { w: 0, f: 0, k: null };
// The knoll of the sorted list K at (x, s) (zones/pups.js uses it too): blend weight w (1 on the plateau), its top f; outline wobbled by noise sampled on a circle
export function knollAt(K, x, s) {
  let lo = 0, hi = K.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (K[m].s < s - 12) lo = m + 1; else hi = m; }
  _kn.w = 0; _kn.k = null;
  for (let i = lo; i < K.length && K[i].s < s + 12; i++) {
    const k = K[i], dx = x - k.x, ds = s - k.s;
    if (Math.abs(dx) > k.r * 1.3) continue;
    const d = Math.hypot(dx, ds) || 1e-6, cx = dx / d, cs = ds / d;
    const rr = k.r * (1 + 0.16 * noise2(cx * 1.5, cs * 1.5, k.seed & 1023) + 0.07 * noise2(cx * 3.4 + 7, cs * 3.4, (k.seed + 1) & 1023));
    const w = k.arch ? smoothstep(1, 0.35, d / rr) : smoothstep(1, 0.6, d / rr);
    if (w > _kn.w) { _kn.w = w; _kn.f = k.f; _kn.k = k; }
  }
  return _kn;
}
// Lava cover 0..1 (flows with a sharp edge): most of the shore slope, half of the ground beside the route, patches
// on the seaward sand; the strip under the camera is mostly pale sand, so the foreground stays bright.
function flow(x, s, u, ad) {
  const n = fbm2(x / 21, s / 21, 3, 841) + 0.07 + 0.3 * smoothstep(6, 30, u) - 0.16 * smoothstep(10, 45, -u) - 0.12 * smoothstep(8, 2.5, ad);
  return smoothstep(-0.035, 0.035, n);
}
// Lava cover at (x, s) of segment g, knolls included (props and the far field read it)
export function galLava(g, x, s) {
  const dx = x - pathXAt(s), m = flow(x, s, dx * galShore(g), Math.abs(dx));
  return Math.max(m, smoothstep(0, 0.25, knollAt(galOf(g).knolls, x, s).w));
}
// Algal turf 0..1 at (x, s): on rock near the light (the shore slope, the knoll tops); > 0: green, < 0: red
export function galTurf(g, x, s) {
  const u = (x - pathXAt(s)) * galShore(g), sh = Math.max(smoothstep(8, 30, u) * 0.85, smoothstep(0.8, 1, knollAt(galOf(g).knolls, x, s).w));
  return sh * fbm2(x / 5.5, s / 5.5, 2, 848) * 3;
}

function floor(x, s, ad, g, dx) {
  const u = dx * galShore(g), k = 0.75 + 0.5 * sv(g, 3);
  // the shore slope (benches along the shore) and the seaward drop
  const rise = 8.0 * smoothstep(8, 42 + 10 * sv(g, 4), u), q = rise / 1.35, qf = Math.floor(q);
  let h = rise * 0.45 + (qf + smoothstep(0.35, 1, q - qf)) * 1.35 * 0.55 - (5.5 + 3 * sv(g, 5)) * smoothstep(9, 52, -u);
  h += fbm2(x / 34, s / 34, 2, 842) * 0.9; // long swells of the sand
  const m = flow(x, s, u, ad);
  if (m > 0) {
    // flows: soft steps of 0.8 m (a 1.5 m grid cannot hold a wall) under ropy ridges
    const t = (0.5 + 1.25 * fbm2(x / 15, s / 15, 3, 843)) * 2.4 * k, tq = t > 0 ? t / 0.8 : 0, tf = Math.floor(tq);
    h += m * (0.28 + (tf + smoothstep(0.5, 1, tq - tf)) * 0.8 * 0.75 + 0.3 * ridge2(x / 3.4, s / 3.4, 2, 844));
  }
  const kn = knollAt(galOf(g).knolls, x, s);
  if (kn.w > 0) {
    const top = kn.f + 0.22 * ridge2(x / 2.6, s / 2.6, 2, 845) + 0.25 * noise2(x / 4.2, s / 4.2, 846);
    h += (Math.max(h, top) - h) * kn.w;
  }
  return Math.min(h, 8.3); // the surge platform stays under water (the route's height varies by +-0.9 m)
}
// linear colours: basalt, rust-stained basalt, green and red algal turf, pink coralline crust
function floorTint(x, s, nn, T, g) {
  const dx = x - pathXAt(s), ad = Math.abs(dx), u = dx * galShore(g);
  const kn = knollAt(galOf(g).knolls, x, s), m = Math.max(flow(x, s, u, ad), smoothstep(0, 0.25, kn.w));
  // dark volcanic grains gathered in drifts on the pale sand
  const gr = smoothstep(0.12, 0.45, fbm2(x / 6.5, s / 9, 2, 847)) * 0.3;
  T[0] *= 1 - gr; T[1] *= 1 - gr * 0.95; T[2] *= 1 - gr * 0.85;
  if (m <= 0) return;
  const ru = smoothstep(0.02, 0.4, fbm2(x / 8, s / 8, 2, 849));
  // near-black basalt, rust-brown where iron has weathered out
  let r = 0.017 + 0.085 * ru * ru, gg = 0.016 + 0.022 * ru * ru, b = 0.019 - 0.006 * ru;
  const sh = Math.max(smoothstep(8, 30, u) * 0.85, smoothstep(0.8, 1, kn.w)), a = fbm2(x / 5.5, s / 5.5, 2, 848) * 3;
  if (sh > 0) {
    const gt = sh * smoothstep(-0.1, 0.55, a) * 0.85, rt = sh * smoothstep(0.2, 0.7, -a) * 0.8, pk = sh * smoothstep(0.3, 0.6, nn) * 0.3;
    r += (0.07 - r) * gt; gg += (0.26 - gg) * gt; b += (0.04 - b) * gt;
    r += (0.3 - r) * rt; gg += (0.045 - gg) * rt; b += (0.06 - b) * rt;
    r += (0.36 - r) * pk; gg += (0.13 - gg) * pk; b += (0.2 - b) * pk;
  }
  // pink coralline crust in patches on any lava below the turf line, and smaller rusty-orange patches (cup corals, sponge)
  {
    const cp = m * (1 - sh) * smoothstep(0.0, 0.6, fbm2(x / 6.4, s / 6.4, 2, 852)) * 0.4, oc = m * smoothstep(0.35, 0.7, nn) * smoothstep(0.0, 0.5, fbm2(x / 5.1, s / 5.1, 2, 853)) * 0.4;
    // (and turf below the shore slope too, thinner: the sunlit lava beside the route is green and wine-red in broad patches)
    const tf = fbm2(x / 7.3, s / 7.3, 2, 854), gt = m * (1 - sh) * smoothstep(0.08, 0.5, tf) * 0.6, rt = m * (1 - sh) * smoothstep(0.12, 0.5, -tf) * 0.5;
    r += (0.36 - r) * cp; gg += (0.12 - gg) * cp; b += (0.2 - b) * cp;
    r += (0.06 - r) * gt; gg += (0.22 - gg) * gt; b += (0.035 - b) * gt;
    r += (0.28 - r) * rt; gg += (0.04 - gg) * rt; b += (0.055 - b) * rt;
    r += (0.7 - r) * oc; gg += (0.22 - gg) * oc; b += (0.03 - b) * oc;
  }
  T[3] = r; T[4] = gg; T[5] = b; T[7] = 0.92 * m; T[6] = 1 - m;
}

// Set pieces at the zone's own POIs (props/z_galapagos.js registers them; director.js runs these through its
// zone-pack hook: (director, poi, cam) => spawned?). Plain functions: nothing here runs in the world workers.
const TAU = Math.PI * 2;
const setPieces = {
  // marine iguanas grazing on the knoll, on the side of the plateau that faces the route; often one or two more
  // swimming in a slow circle above them
  'iguana-rock': (dir, p) => {
    const r = dir.rng, sys = dir.sys;
    if (sys.U && sys.U.uNight.value > 0.5) return false; // they feed by day
    // (on the part of the plateau nearest the route, 3.5-5 m from the path line; interest > 1: the camera holds on them)
    const rad = p.r || 2.5, tw = Math.sign(sys.shape.pathX(p.s) - p.x) || 1;
    const g = dir.spawnAt('marineIguana', { ...p, x: p.x + tw * rad * 0.9 }, { n: 5 + Math.floor(r() * 5), interest: 1.05 });
    // one or two more on their way between the rock and the surface, circling over the grazers
    dir.spawnAt('iguanaSwim', p, { kind: 'pod', route: 'circle', zone: 'surface', n: 1 + (r() < 0.55 ? 1 : 0), spacing: 0.6, interest: 0.95,
      orbit: { x: p.x + tw * rad * 0.4, s: p.s, y: Math.min(p.y + 1.7 + r() * 1.3, -1.6), r: rad + 0.8 + r() * 1.4, w: (0.1 + r() * 0.05) * (r() < 0.5 ? 1 : -1), a0: r() * TAU, T: 50 + r() * 30 } });
    return !!g;
  },
  // fish holding in the lava arch: surgeonfish picking at its walls, or a school turning round it
  'gal-arch': (dir, p) => {
    const r = dir.rng, sh = dir.sys.shape;
    if (r() < 0.55) return !!dir.spawnAt('galSurgeon', p, { kind: 'shoal', homeY: p.y - 1, n: 14 + Math.floor(r() * 14) });
    return !!dir.spawnAt(r() < 0.5 ? 'jack' : 'galSalemaRun', p, { kind: 'mill', route: 'hold', vs: 0, zone: 'mid', h0: p.y - sh.pathY(p.s), ringMin: dir.extentAt(p, 14) + 1.2 });
  },
  // sea lions looping over a sand cove
  'gal-cove': (dir, p) => {
    const r = dir.rng;
    if (dir.sys.U && dir.sys.U.uNight.value > 0.5) return false; // by night they are hauled out ashore
    return !!dir.spawnAt('galSeaLion', p, { kind: 'pod', route: 'circle', zone: 'mid', n: 2 + Math.floor(r() * 3), spacing: 0.5,
      orbit: { x: p.x, s: p.s, y: Math.min(p.y, -2), r: Math.max(4 + r() * 2, dir.extentAt(p, 6) + 2), w: 0.35 + r() * 0.15, a0: r() * TAU, T: 40 + r() * 20 } });
  },
  // a green turtle resting on a lava ledge
  'gal-rest': (dir, p) => dir.rng() < 0.7 && !!dir.spawnAt('turtleRest', p, { restY: p.y, n: 1 }),
  // the surge line: Sally Lightfoot crabs on the wet rock (by day), penguins darting along the foam
  'gal-shore': (dir, p) => {
    const r = dir.rng, sys = dir.sys, day = !(sys.U && sys.U.uNight.value > 0.5);
    let ok = false;
    if (r() < 0.6) ok = !!dir.spawnAt('galCrab', p, { n: 4 + Math.floor(r() * 5) });
    if (day && r() < 0.35) {
      ok = !!dir.spawnAt('galPenguin', p, { kind: 'pod', route: 'circle', zone: 'surface', n: 3 + Math.floor(r() * 4),
        orbit: { x: p.x, s: p.s, y: -1.6, r: 5 + r() * 3, w: (0.4 + r() * 0.15) * (r() < 0.5 ? 1 : -1), a0: r() * TAU, T: 35 + r() * 20 } }) || ok;
    }
    return ok;
  },
};

export const zone = {
  key: KEY,
  biome: {
    label: 'Galápagos', camY: -6.5, clearance: CLEAR, len: [650, 1000], weight: 1.0,
    sigma: [0.115, 0.037, 0.034], lightSigma: [0.047, 0.017, 0.015],
    deep: C(0x0c5f86), up: C(0x5ec8e0), sun: 1.15, caustic: 1.1, shafts: 1.05, ambient: 1.05, glow: 0, snow: 0.9,
    sand: [0.85, 0.81, 0.69], rock: [0.36, 0.34, 0.34], floor, floorTint,
    subtitle: 'lava shores where iguanas graze under water', tempC: 21, ripple: 0.85,
  },
  grade: [1.14, 1.1, 0.22, 0.24, 0, 0.004, 0.008, 1.03, 1.01, 0.97],
  life: [0.22, 0.4],
  hud: 'reefs',
  // schools and shore fishes over the lava, sea lions and penguins near the surface, sharks and rays on the seaward
  // side; the grazing iguanas come with their rocks (setPieces). (The hammerhead-school event needs a pinnacle with
  // open water above it: this shore is too shallow, so hammerheads are table rows here.)
  // (a narrow band beside the route and short cooldowns for the sea lions, penguins and schools: something big or
  // numerous should be within a few metres of the lens most of the time)
  table: { cover: 6.5, target: 25, lat: 30, list: [
    ['galSalema', 5, 30], ['galSalemaRun', 5, 28], ['galSurgeon', 7, 18], ['galKingAngel', 4.5, 30], ['galHogfish', 3.5, 40], ['galParrot', 4, 35],
    ['galDamsel', 3.5, 35], ['moorish', 2.5, 55], ['puffer', 1.2, 110], ['galSeaLion', 8, 12], ['galPenguin', 4.5, 28], ['iguanaSwim', 2.6, 55],
    ['greenTurtle', 3.5, 45], ['galShark', 2.5, 60], ['hammerhead', 1.4, 120], ['hammerheadSchool', 1.1, 170], ['galCowray', 1.6, 110],
    ['eagleRay', 0.8, 160], ['jack', 1.4, 130], ['mola', 0.35, 420], ['whaleShark', 0.3, 600], ['proc:galapagos', 6, 10],
  ], night: [
    ['whitetipNight', 2, 70], ['galShark', 2, 80], ['hammerhead', 1.5, 110], ['turtleRest', 2.5, 60], ['octopus', 2.5, 60],
    ['combJelly', 1.5, 90], ['lanternfish', 1, 110],
  ], dusk: [['jack', 2.5, 60], ['galSalema', 2.5, 70], ['galSeaLion', 2, 80]] },
  poiSpecies: { 'iguana-rock': ['marineIguana', 'iguanaSwim'], 'gal-arch': ['galSurgeon', 'jack', 'galSalemaRun'], 'gal-cove': ['galSeaLion'],
    'gal-rest': ['turtleRest'], 'gal-shore': ['galCrab', 'galPenguin'] },
  poiInterest: { 'iguana-rock': 1.0, 'gal-arch': 0.85, 'gal-cove': 0.6, 'gal-rest': 0.5, 'gal-shore': 0.45 },
  hunters: ['galPenguin', 'galSeaLion', 'galShark'], // strike the salema bait balls
  playful: ['galSeaLion'],
  setPieces,
  bg: [12, 9, 60, 'reef'],
  // a surging rocky shore: quick surges, lapping and breakers overhead, pebbles knocking, many small bubbles
  audio: { fam: 'lavashore', family: { sl: 1.05, slLo: 120, slHi: 460, up: 1.0, gap: 1.0, width: 0.65, swell: 0.7, lap: 0.6, pebble: 0.7, bubD: 1.25, bubF: 1.05, curtain: 0.6, belch: 0.3 },
    profile: { shrimp: 0.3, wash: 1.3 } },
  // far field: dark basalt piles and outcrops with algae between them, a few sea fans
  far: (k) => {
    const basalt = k.tinted([[0.34, 0.32, 0.33], [0.28, 0.27, 0.28], [0.4, 0.33, 0.3]], 0.1), r = k.rock, c = k.coral, K = k.K;
    return { capK: 1.0, in: [6, 18], cell: 6, dens: 2.0, floor: 0.35, maxSlope: 0.5, loD: 12,
      far: [K(3, r.pile, [1.2, 2.2], { tint: basalt, big: 2 }), K(2, r.outcrop, [1.0, 1.8], { tint: basalt })],
      kinds: [
        K(3.5, r.pile, [0.9, 2.0], { tint: basalt, big: 2 }), K(2.5, r.outcrop, [0.8, 1.6], { tint: basalt }), K(2, r.rock, [0.8, 2.0], { tint: basalt }),
        K(2, r.algae, [0.7, 1.4], { n: [2, 4] }), K(0.6, c.fan, [0.8, 1.3], { sway: true, lowSkip: true }), K(0.4, c.head, [0.6, 1.1]),
      ] };
  },
};
