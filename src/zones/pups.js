// Sea Lion Nursery: a bright cove of pale granite boulders over white sand, a few metres under the sun. Sea lion pups
// tumble, race and blow bubbles there, and play catch with sea stars.
// Worker-safe (no 'three'). Props: props/z_galapagos.js (its second site: the same rock-shore life on granite). Cast:
// creatures/packs/pups.js. Acts: creatures/scenes/pups.js.
//
// The seabed: a sand floor with fields of boulders on it; one side of the route rises to a surf-washed shore, the other
// opens on a slightly deeper basin. Beside the route stand rock arches and boulder heaps on low benches (pupsOf).
import { fbm2, noise2, hash1, smoothstep } from '../noise.js';
import { C, sv, pathXAt, pathBend } from '../zonekit.js';
import { knollAt } from './galapagos.js';

const KEY = 'pups', CLEAR = 3.5; // the biome's clearance (floor under the route = pathY - CLEAR)
export const pupsShore = (g) => (sv(g, 1) < 0.5 ? -1 : 1);

// Set pieces of segment g beside the route, sorted by s (the shapes are galOf's, zones/galapagos.js): knolls (each with
// an arch, or a bench ringed with boulders), arches, coves (sand pools where pups play)
export function pupsOf(g) {
  if (g._pups) return g._pups;
  const shore = pupsShore(g), knolls = [], coves = [];
  const h = (i, k) => hash1((g.seed ^ Math.imul(i + 1, 0x85ebca6b) ^ Math.imul(k + 1, 0x9e3779b1)) | 0);
  let s = g.camStart !== undefined ? g.camStart + 36 : g.start + 44 + 20 * sv(g, 20);
  for (let i = 0; s < g.end - 44; i++) {
    let b = pathBend(s);
    if (i > 0) { const s0 = s; for (let t = s0 + 5; t <= s0 + 15; t += 5) { const bt = pathBend(t); if (Math.abs(bt) > Math.abs(b)) { b = bt; s = t; } } }
    const out = Math.abs(b) > 0.25 ? -Math.sign(b) : h(i, 1) < 0.6 ? shore : -shore; // the outside of the bend
    if (i % 3 === 0) {
      const a = { x: pathXAt(s) + out * (9.4 + 1.6 * h(i, 2)), s, side: out, yaw: 0, seed: (g.seed + i * 613) | 0, span: 6.0 + 1.8 * h(i, 3), top: 3.7 + 0.9 * h(i, 4) };
      const tx = pathXAt(s + 4) - pathXAt(s - 4), tl = Math.hypot(tx, 8);
      a.yaw = Math.atan2(tx / tl, 8 / tl) + out * (0.2 + 0.3 * h(i, 5));
      knolls.push({ x: a.x, s, r: 8.5, f: 0.5 + 0.4 * h(i, 6), side: out, seed: a.seed, i, arch: a });
    } else {
      const r = 3.8 + 1.8 * h(i, 3), d = 3.1 + 0.6 * r + 1.2 * h(i, 2);
      knolls.push({ x: pathXAt(s) + out * d, s, r, f: CLEAR - 1.9 - 0.7 * h(i, 4), side: out, seed: (g.seed + i * 613) | 0, i, arch: null });
    }
    coves.push({ x: pathXAt(s + 22) - out * (4.5 + 2.5 * h(i, 7)), s: s + 22, side: -out });
    s += 46 + 22 * h(i, 5);
  }
  g._pups = { shore, knolls, coves, arches: knolls.filter((k) => k.arch).map((k) => k.arch) };
  return g._pups;
}

// boulder fields 0..1 (soft-edged: sand lies between the stones), more on the shore side, thinner under the route
function field(x, s, u, ad) {
  const n = fbm2(x / 17, s / 17, 3, 1041) - 0.03 + 0.36 * smoothstep(9, 28, u) - 0.1 * smoothstep(12, 45, -u) - 0.08 * smoothstep(5, 1.5, ad);
  return smoothstep(-0.04, 0.05, n);
}
export function pupsRock(g, x, s) {
  const dx = x - pathXAt(s);
  return Math.max(field(x, s, dx * pupsShore(g), Math.abs(dx)), smoothstep(0, 0.25, knollAt(pupsOf(g).knolls, x, s).w));
}
// algal turf: > 0 green, < 0 red
export function pupsTurf(g, x, s) {
  const u = (x - pathXAt(s)) * pupsShore(g);
  return (0.35 + 0.5 * smoothstep(8, 28, u)) * fbm2(x / 5.5, s / 5.5, 2, 1042) * 3;
}

function floor(x, s, ad, g, dx) {
  const u = dx * pupsShore(g), m = field(x, s, u, ad);
  let h = 6.4 * smoothstep(9, 40 + 8 * sv(g, 4), u) - 2.6 * smoothstep(10, 50, -u) + fbm2(x / 30, s / 30, 2, 1043) * 0.6;
  // (rounded humps of bedrock under the boulder fields)
  if (m > 0) h += m * (0.25 + 0.9 * Math.max(0, noise2(x / 7, s / 7, 1044) + 0.2) + 0.5 * Math.max(0, noise2(x / 3.4, s / 3.4, 1045)));
  const kn = knollAt(pupsOf(g).knolls, x, s);
  if (kn.w > 0) { const top = kn.f + 0.3 * noise2(x / 3.6, s / 3.6, 1046); h += (Math.max(h, top) - h) * kn.w; }
  return Math.min(h, 6.6); // the shore stays under water
}
// linear colours: pale warm granite under green and wine-red turf and pink crusts
function floorTint(x, s, nn, T, g) {
  const dx = x - pathXAt(s), m = Math.max(field(x, s, dx * pupsShore(g), Math.abs(dx)), smoothstep(0, 0.25, knollAt(pupsOf(g).knolls, x, s).w));
  if (m <= 0) return;
  const w = fbm2(x / 9, s / 9, 2, 1047), a = fbm2(x / 5.5, s / 5.5, 2, 1042), p = fbm2(x / 6.2, s / 6.2, 2, 1048);
  let r = 0.62 + 0.2 * w, gg = 0.45 + 0.1 * w, b = 0.32 + 0.05 * w;
  const gt = m * smoothstep(0.1, 0.45, a) * 0.5, rt = m * smoothstep(0.12, 0.45, -a) * 0.4, pk = m * smoothstep(0.02, 0.45, p) * 0.5, oc = m * smoothstep(0.3, 0.65, nn) * smoothstep(0, 0.4, -p) * 0.45;
  r += (0.3 - r) * gt; gg += (0.42 - gg) * gt; b += (0.1 - b) * gt;
  r += (0.55 - r) * rt; gg += (0.16 - gg) * rt; b += (0.17 - b) * rt;
  r += (0.8 - r) * pk; gg += (0.36 - gg) * pk; b += (0.5 - b) * pk;
  r += (0.75 - r) * oc; gg += (0.3 - gg) * oc; b += (0.05 - b) * oc;
  T[3] = r; T[4] = gg; T[5] = b; T[7] = 0.9 * m; T[6] = 1 - m;
}

const TAU = Math.PI * 2;
const setPieces = {
  // pups chasing round a sand pool
  'pup-cove': (dir, p) => {
    const r = dir.rng;
    if (dir.sys.U && dir.sys.U.uNight.value > 0.5) return false; // by night they are ashore with their mothers
    return !!dir.spawnAt('puPup', p, { kind: 'pod', route: 'circle', zone: 'mid', n: 3 + Math.floor(r() * 3), spacing: 0.45,
      orbit: { x: p.x, s: p.s, y: Math.min(p.y, -2), r: Math.max(2.6 + r() * 1.5, dir.extentAt(p, 5) + 1.5), w: (0.45 + r() * 0.2) * (r() < 0.5 ? 1 : -1), a0: r() * TAU, T: 40 + r() * 20 } });
  },
  // a mother and her pups through the arch, or a school turning in it
  'pup-arch': (dir, p) => {
    const r = dir.rng, day = !(dir.sys.U && dir.sys.U.uNight.value > 0.5);
    if (day && r() < 0.6) return !!dir.spawnAt('puPup', p, { kind: 'pod', route: 'circle', zone: 'mid', n: 2 + Math.floor(r() * 3), spacing: 0.5,
      orbit: { x: p.x, s: p.s, y: Math.min(p.y + 1, -2), r: p.r + 2.4, w: 0.4 + r() * 0.15, a0: r() * TAU, T: 40 + r() * 20 } });
    return !!dir.spawnAt('puGrunt', p, { kind: 'mill', route: 'hold', vs: 0, zone: 'mid', h0: p.y - dir.sys.shape.pathY(p.s), ringMin: dir.extentAt(p, 14) + 1.2 });
  },
  'pup-rest': (dir, p) => dir.rng() < 0.6 && !!dir.spawnAt('turtleRest', p, { restY: p.y, n: 1 }),
  'pup-shore': (dir, p) => {
    const r = dir.rng;
    if (dir.sys.U && dir.sys.U.uNight.value > 0.5) return false;
    return !!dir.spawnAt('puMother', p, { kind: 'pod', route: 'circle', zone: 'surface', n: 1 + Math.floor(r() * 2), spacing: 0.6,
      orbit: { x: p.x - p.data.side * 7, s: p.s, y: -1.8, r: 5 + r() * 2, w: 0.3 + r() * 0.1, a0: r() * TAU, T: 35 + r() * 20 } });
  },
};

export const zone = {
  key: KEY,
  biome: {
    label: 'Sea Lion Nursery', camY: -5.0, clearance: CLEAR, len: [600, 900], weight: 1.0,
    sigma: [0.1, 0.03, 0.028], lightSigma: [0.038, 0.013, 0.012],
    deep: C(0x1290bc), up: C(0x7edcee), sun: 1.25, caustic: 1.15, shafts: 1.1, ambient: 1.14, glow: 0, snow: 0.45,
    sand: [0.97, 0.93, 0.84], rock: [0.8, 0.7, 0.58], floor, floorTint, mirror: [0.7, 0.98, 1.0],
    cruise: 0.9, subtitle: 'pups at play among sunlit boulders', tempC: 23, ripple: 1.0,
  },
  grade: [1.16, 1.1, 0.23, 0.26, 0, 0.004, 0.007, 1.04, 1.01, 0.97],
  life: [0.3, 0.35],
  hud: 'shallows',
  table: { cover: 3.6, target: 17, lat: 30, spawnD: [0.3, 0.6], list: [
    ['puPup', 9, 12], ['puMother', 4.5, 30], ['puGrunt', 6.5, 24], ['puSergeant', 5, 25], ['puBarber', 6, 26], ['galKingAngel', 4, 35], ['galSurgeon', 4, 35], ['galHogfish', 3, 45],
    ['moorish', 2, 60], ['puffer', 1.5, 90], ['greenTurtle', 2, 80], ['silverside', 3, 50], ['jack', 0.7, 160], ['galCowray', 1.2, 130], ['eagleRay', 1, 140], ['proc:pups', 5, 12],
  ], night: [['whitetipNight', 1.5, 80], ['octopus', 2.5, 60], ['turtleRest', 2, 70], ['cardinalfish', 3, 40]],
  dusk: [['jack', 2.5, 60], ['puGrunt', 2, 60]] },
  poiSpecies: { 'pup-cove': ['puPup'], 'pup-arch': ['puPup', 'puGrunt'], 'pup-rest': ['turtleRest'], 'pup-shore': ['puMother'] },
  poiInterest: { 'pup-cove': 0.6, 'pup-arch': 0.8, 'pup-rest': 0.5, 'pup-shore': 0.4 },
  playful: ['puPup', 'puMother'],
  setPieces,
  bg: [12, 8, 50, 'reef'],
  audio: { fam: 'lavashore', profile: { shrimp: 0.4, wash: 1.2 }, calls: { puPup: 'sealion', puMother: 'sealion', puSergeant: 'damsel' }, plunge: ['puPup', 'puMother'] },
  // far field: heaps of pale granite, sea fans and algae between them
  far: (k) => {
    const gran = k.tinted([[0.92, 0.83, 0.72], [0.8, 0.74, 0.67], [0.98, 0.84, 0.7]], 0.1), r = k.rock, c = k.coral, K = k.K;
    return { capK: 1.0, in: [6, 18], cell: 6, dens: 2.0, floor: 0.35, maxSlope: 0.5, loD: 12,
      far: [K(3, r.pile, [1.0, 1.9], { tint: gran, big: 2 }), K(2, r.outcrop, [0.9, 1.5], { tint: gran })],
      kinds: [K(3.5, r.pile, [0.8, 1.7], { tint: gran, big: 2 }), K(2, r.outcrop, [0.7, 1.4], { tint: gran }), K(3, r.rock, [0.8, 2.0], { tint: gran }),
        K(1.5, r.algae, [0.7, 1.3], { n: [2, 4] }), K(1.4, c.fan, [0.9, 1.4], { sway: true, lowSkip: true }), K(0.6, c.head, [0.6, 1.1])] };
  },
};
