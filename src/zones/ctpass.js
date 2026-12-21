// Coral Triangle Pass: a fast current drift down a channel 15-20 m deep between steep walls and ridges. The walls are
// carpeted in soft corals (tree corals in orange, purple, pink and yellow, sea fans across the flow, whips, barrel
// sponges, feather stars on the high points) under hard-coral benches on top. The craft is carried along by the
// current (cruise 1.35), so the soft corals lean and stream downstream (props/z_ctpass.js), and the water is full of
// fish: anthias and fusiliers pouring along the walls, a barracuda tornado in every segment, trevally striking bait,
// mantas at a cleaning bommie, reef sharks hanging in the current, sweetlips under ledges and turtles.
// Worker-safe (no 'three'). Props: props/z_ctpass.js. Cast: creatures/packs/ctpass.js.
//
// The seabed: a sand channel under the route, its walls' feet 6-10 m to either side (each side its own distance and
// height, with buttresses and gullies every 15-25 m), a steep face (~65-70 degrees, as steep as the 1.5 m grid holds
// without stairs) up to a hard-coral bench 3-6 m wide, a second step and a crest 4-8 m below the surface, then the
// ridge falls away outward. Set pieces from ctpOf(g): bays where one wall stands back (the barracuda tornado turns
// in the open water there, and the cleaning bommie stands in one), and showpiece walls on the outside of bends, where
// the face comes in to 4.5 m and climbs almost sheer, so it rises dead ahead and the camera curves past it.
import { fbm2, noise2, hash1, smoothstep } from '../noise.js';
import { C, sv, pathXAt, pathBend } from '../zonekit.js';

const KEY = 'ctpass';
const CLEAR = 4.5; // the biome's clearance (the channel floor under the route = pathY - CLEAR)

// Set pieces of segment g, sorted by s:
//   bays     { s, side, wide, len, kind: 'tornado' | 'clean' }   one wall stands back by `wide` m over +-len m
//   walls    { s, side, len }                                     showpiece walls: the face comes in to 4.5 m
// The segment a dive starts in has a tornado bay 70 m ahead; every segment has one cleaning bay and at least one
// tornado; a showpiece wall every 110-170 m at the sharpest bend nearby, on its outside (the first 120-140 m after the start).
export function ctpOf(g) {
  if (!g) return NONE;
  if (g._ctp) return g._ctp;
  const h = (i, k) => hash1((g.seed ^ Math.imul(i + 1, 0x85ebca6b) ^ Math.imul(k + 1, 0x9e3779b1)) | 0);
  const bays = [], walls = [], L = g.end - g.start;
  const cam = g.camStart !== undefined && g.camStart >= g.start;
  const sharpest = (s0, r) => { let s = s0, b = pathBend(s0); for (let t = s0 - r; t <= s0 + r; t += 5) { const bt = pathBend(t); if (Math.abs(bt) > Math.abs(b)) { b = bt; s = t; } } return [s, b]; };
  const free = (s, d) => bays.every((q) => Math.abs(q.s - s) > d) && walls.every((q) => Math.abs(q.s - s) > d);
  // tornado bays: on the inside of a bend (the outside belongs to the showpiece walls)
  const nT = 1 + (L > 700 ? 1 : 0) + (sv(g, 30) < 0.4 ? 1 : 0);
  for (let i = 0; i < nT; i++) {
    let s = cam && i === 0 ? g.camStart + 70 : g.start + (0.12 + (i + 0.5) / nT * 0.76) * L + (h(i, 1) - 0.5) * 40;
    if (s < g.start + 45 || s > g.end - 45 || !free(s, 60)) continue;
    const b = pathBend(s), side = Math.abs(b) > 0.15 ? Math.sign(b) : h(i, 2) < 0.5 ? -1 : 1;
    bays.push({ s, side, wide: 6.5 + 2 * h(i, 3), len: 22 + 6 * h(i, 4), kind: 'tornado' });
  }
  // the cleaning bommie: one per segment, in a bay of its own
  for (let k = 0; k < 6; k++) {
    const s = g.start + (0.3 + 0.45 * h(9, k)) * L;
    if (s < g.start + 50 || s > g.end - 50 || !free(s, 55)) continue;
    bays.push({ s, side: h(10, k) < 0.5 ? -1 : 1, wide: 6 + 1.5 * h(11, k), len: 20, kind: 'clean' });
    break;
  }
  // showpiece walls (the dive's first one 120-140 m after the start, about 45 s in, where the first cast has been passed)
  for (let i = 0, s1 = cam ? g.camStart + 130 : g.start + 60 + 40 * sv(g, 31); s1 < g.end - 40 && i < 8; i++, s1 += 110 + 60 * h(i, 6)) {
    const [s, b] = sharpest(s1, cam && i === 0 ? 10 : 20);
    if (s < g.start + 40 || s > g.end - 40 || !free(s, 45)) continue;
    walls.push({ s, side: Math.abs(b) > 0.1 ? -Math.sign(b) : h(i, 7) < 0.5 ? -1 : 1, len: 18 + 8 * h(i, 8) });
  }
  bays.sort((a, b) => a.s - b.s); walls.sort((a, b) => a.s - b.s);
  g._ctp = { bays, walls };
  return g._ctp;
}
const NONE = { bays: [], walls: [] };

// The wall of side `side` at s: [foot distance from the route line, face height fraction 0..1 of H (1 = the sheer
// showpiece), crest height] (the array is reused)
const _w = [0, 0, 0];
export function ctpWall(g, s, side) {
  const P = ctpOf(g);
  // each side its own setback and height, changing over ~40 m; buttresses and gullies every 15-25 m
  let W = 6.6 + 2.6 * sv(g, side > 0 ? 1 : 2) + 2.2 * noise2(s / 41, side * 3.7, 911) + 1.4 * noise2(s / 16, side * 5.1 + 2, 912);
  let sheer = 0;
  for (const b of P.bays) { const d = Math.abs(s - b.s); if (b.side === side && d < b.len + 14) W += b.wide * smoothstep(b.len + 14, b.len, d); }
  for (const q of P.walls) { const d = Math.abs(s - q.s); if (q.side === side && d < q.len + 16) { const k = smoothstep(q.len + 16, q.len * 0.5, d); W += (4.6 - W) * k; sheer = Math.max(sheer, k); } }
  _w[0] = Math.max(4.4, W); _w[1] = sheer;
  _w[2] = (9.5 + 4 * sv(g, side > 0 ? 3 : 4) + 1.6 * noise2(s / 55, side * 2.3, 913)) * (1 + 0.15 * sheer);
  return _w;
}
// 0..1: how far up the wall profile (x, s) is (0 on the channel floor, 1 on the crest): props pick their habitat by it
export function ctpLevel(g, x, s) {
  const dx = x - pathXAt(s), side = dx < 0 ? -1 : 1, w = ctpWall(g, s, side), t = Math.abs(dx) - w[0];
  return t <= 0 ? 0 : Math.min(1, t / (w[2] * 0.9 + 8));
}

function floor(x, s, ad, g, dx) {
  const side = dx < 0 ? -1 : 1, w = ctpWall(g, s, side), W = w[0], H = w[2], sheer = w[1], t = ad - W;
  // the channel bed: long current-swept sand swells, a little deeper toward the walls' feet
  let h = fbm2(x / 19, s / 31, 3, 914) * 0.9 - 0.6 * smoothstep(1, W, ad);
  if (t > -2) {
    // the face (~65-70 degrees), a hard-coral bench, a second step, the crest; then the ridge's outer slope
    const H1 = H * (0.6 + 0.3 * sheer), r1 = Math.max(3.2, H1 * (0.42 - 0.12 * sheer)), bw = (3 + 3 * sv(g, 5)) * (1 - 0.6 * sheer);
    const face = H1 * smoothstep(-0.5, r1, t);
    const step2 = (H - H1) * smoothstep(r1 + bw, r1 + bw + 3.5, t);
    const out = (5 + 3 * sv(g, 6)) * smoothstep(r1 + bw + 14, r1 + bw + 40, t);
    // ledges and knobs on the face, bumps on the benches (fading in from the foot, so the sand stays smooth)
    const rough = smoothstep(-1, 2, t) * (0.7 * fbm2(x / 4.5, s / 4.5, 2, 915) + 0.9 * fbm2(x / 11, s / 11, 2, 916));
    h += face + step2 - out + rough;
  }
  return h;
}
// linear colours: pale current-rippled sand in the channel, and on the walls rock hidden under living cover: rose and
// violet encrusting sponge, orange, coralline pink, olive turf; the benches a little paler and browner (hard coral)
function floorTint(x, s, nn, T, g) {
  const dx = x - pathXAt(s), side = dx < 0 ? -1 : 1, w = ctpWall(g, s, side), t = Math.abs(dx) - w[0];
  const rk = smoothstep(-1.2, 1.2, t);
  T[6] = 1.35 * (1 - rk) + 0.2; // the current ripples the channel sand strongly
  T[7] += rk * 0.95;
  // coarse coral sand with dark grains swept into streaks along the flow
  const st = smoothstep(0.15, 0.5, fbm2(x / 2.2, s / 9, 2, 917)) * 0.18 * (1 - rk);
  T[0] *= 1 - st; T[1] *= 1 - st * 0.9; T[2] *= 1 - st * 0.8;
  if (rk <= 0) return;
  // living cover in patches of a metre or two (the props sit on top): rose and violet sponge, orange and yellow
  // encrusting colonies, coralline pink, dark olive turf; the benches and crest paler and browner (hard coral)
  const c1 = smoothstep(-0.05, 0.35, noise2(x / 5.3, s / 5.3, 918)), c2 = smoothstep(0.1, 0.45, noise2(x / 6.1 + 5.5, s / 6.1, 919));
  const c3 = smoothstep(0.05, 0.4, noise2(x / 4.4, s / 4.4 + 3.5, 920)), c4 = smoothstep(0.15, 0.5, noise2(x / 7.7 + 2.5, s / 7.7 + 8.5, 921));
  const c5 = smoothstep(0.1, 0.45, noise2(x / 4.9 + 7.5, s / 4.9 + 1.5, 922)), bench = smoothstep(4, 8, t), k = rk * (1 - 0.5 * bench) * 1.35; // (strong: a face gets only 2-3 vertex columns)
  T[3] += k * (0.26 * c1 + 0.12 * c2 + 0.3 * c3 - 0.08 * c4 + 0.22 * c5) + rk * 0.06 * bench;
  T[4] += k * (-0.04 * c1 - 0.03 * c2 + 0.1 * c3 + 0.02 * c4 + 0.16 * c5) + rk * 0.05 * bench;
  T[5] += k * (0.1 * c1 + 0.22 * c2 - 0.08 * c3 - 0.06 * c4 - 0.08 * c5) + rk * 0.01 * bench;
}

// Set pieces at the zone's own POIs (props/z_ctpass.js registers them; director.js runs these through its zone-pack
// hook). Plain functions: nothing here runs in the world workers.
const TAU = Math.PI * 2;
const tierN = (d, a) => { const k = d.sys.tierScale; return a[k < 0.7 ? 0 : k < 1 ? 1 : k > 1 ? 3 : 2]; };
const setPieces = {
  // the barracuda tornado: a tight column of chevron barracuda milling in the open water of a bay, 5-7 m from the lens
  'ctp-tornado': (d, p) => {
    const sh = d.sys.shape;
    return !!d.spawnAt('ctpBarracuda', p, { kind: 'mill', route: 'hold', vs: 0, zone: 'mid', h0: p.y - sh.pathY(p.s), ringMin: 1.4, spacing: 0.55,
      n: tierN(d, [55, 70, 90, 110]), interest: 1.05, noSeek: true });
  },
  // the cleaning bommie: one or two mantas circling low over it in the current, cleaner wrasse and anthias on the coral
  'ctp-clean': (d, p) => {
    const r = d.rng, sh = d.sys.shape, nM = r() < 0.55 ? 1 : 2;
    let ok = false;
    for (let k = 0; k < nM; k++) {
      const rad = 3.6 + r() * 1.6, y = Math.min(p.y + 2.2 + k * 1.3, sh.pathY(p.s) + 1.5);
      ok = !!d.spawnAt('manta', p, { route: 'circle', kind: 'solo', zone: 'mid', n: 1, interest: 1.0,
        orbit: { x: p.x, s: p.s, y, r: rad, w: (0.8 + r() * 0.3) / rad * (k ? -1 : 1), a0: r() * TAU, T: 60 + r() * 40 } }) || ok;
    }
    d.spawnAt('cleanerWrasse', p, { kind: 'hover', homeY: p.y - 0.3, n: 3 + Math.floor(r() * 3), spread: 1.2, altMul: 0.3, noSeek: true });
    d.spawnAt('ctpAnthias', p, { kind: 'hover', homeY: p.y + 0.4, n: 30 + Math.floor(r() * 30), spread: 2.6, altMul: 0.6, noSeek: true });
    return ok;
  },
  // the showpiece wall: anthias and fusiliers pouring along the face, now and then grey reef sharks in the current off it
  'ctp-wall': (d, p) => {
    const r = d.rng, sh = d.sys.shape, D = p.data || {};
    const a = d.spawnAt(r() < 0.5 ? 'ctpAnthias' : 'purpleAnthias', p, { kind: 'hover', homeY: p.y, n: 60 + Math.floor(r() * 60), spread: 3.5, altMul: 0.9, noSeek: true });
    if (r() < 0.6) d.spawnAt('ctpFusilier', p, { kind: 'school', route: 'along', zone: 'mid', n: tierN(d, [60, 90, 120, 150]), vs: 1 });
    if (r() < 0.4) {
      const q = { ...p, x: sh.pathX(p.s) - (D.side || 1) * 4, y: sh.pathY(p.s) - 1 };
      d.spawnAt('ctpGreyReef', q, { kind: 'pod', route: 'along', zone: 'mid', n: 2 + Math.floor(r() * 3), interest: 0.95 });
    }
    return !!a;
  },
  // sweetlips holding under a ledge of the face, sometimes a turtle asleep on the bench above
  'ctp-ledge': (d, p) => {
    const r = d.rng;
    const a = d.spawnAt('sweetlips', p, { kind: 'shoal', homeY: p.y - 0.4, n: 6 + Math.floor(r() * 9), spread: 2.2, noSeek: true, interest: 0.85 });
    if (r() < 0.3) d.spawnAt(r() < 0.6 ? 'hawksbill' : 'turtleRest', { ...p, y: p.y + 1.2 }, { restY: p.y + 1.2, n: 1 });
    return !!a;
  },
};

export const zone = {
  key: KEY,
  biome: {
    label: 'Coral Triangle Pass', camY: -13, clearance: CLEAR, len: [650, 950], weight: 1.0,
    // clear tropical blue under a strong sun; a little particulate stirred up by the current
    sigma: [0.105, 0.032, 0.024], lightSigma: [0.043, 0.015, 0.012],
    deep: C(0x0a62a0), up: C(0x5fd2f4), sun: 1.25, caustic: 1.05, shafts: 1.2, ambient: 1.06, glow: 0, snow: 1.05,
    sand: [0.88, 0.83, 0.7], rock: [0.6, 0.5, 0.52], floor, floorTint,
    cruise: 1.35, // carried along by the current
    subtitle: 'a fast drift between walls of soft coral', tempC: 28, ripple: 1.0,
  },
  grade: [1.22, 1.1, 0.24, 0.3, 0, 0.004, 0.009, 1.04, 1.0, 0.97],
  life: [0.45, 0.0],
  hud: 'reefs',
  // everything big or numerous, close: anthias and fusiliers along the walls, schools of trevally and snapper, reef
  // sharks and turtles; the barracuda tornado, the manta station and the wall's own crowd come with their POIs
  // (spawnD: new groups appear 60-90 m ahead, faded in, not at the fog edge: the craft drifts fast and the walls hide
  // the far channel, so the first cast was passed long before the first refills arrived; `ensure` + `ensureLead` keep a
  // fusilier stream leading the craft from the first second)
  table: { cover: 4, target: 18, lat: 12, spawnD: [0.5, 0.72], ensure: { N: ['ctpFusilierRun'], S: ['ctpFusilierRun'] }, ensureLead: true, list: [ // (lat 12: beyond that the walls hide them)
    ['ctpAnthias', 9, 10], ['purpleAnthias', 6, 14], ['ctpFusilier', 8, 12], ['ctpFusilierRun', 6, 20], ['chromis', 3, 30], ['bannerfish', 2.5, 50],
    ['butterfly', 2.5, 50], ['moorish', 2, 60], ['emperorAngel', 1.5, 80], ['bluetang', 2.5, 50], ['parrotfish', 2, 60], ['napoleon', 1.2, 140],
    ['sweetlips', 2, 60], ['snapper', 2.5, 50], ['bluefinTrevally', 3, 45], ['giantTrevally', 2.5, 60], ['ctpSilverside', 3.5, 45],
    ['ctpBarracuda', 1.5, 110], ['ctpGreyReef', 3, 55], ['whitetip', 1.5, 90], ['blacktip', 1.2, 110], ['greenTurtle', 2.2, 80], ['hawksbill', 1.8, 90],
    ['eagleRay', 1, 150], ['manta', 0.7, 240], ['coralGrouper', 1.5, 70], ['moray', 1.2, 80], ['lionfish', 1, 90], ['gardenEel', 2, 70], ['proc:softcoral', 5, 10],
  ], night: [['whitetipNight', 2.5, 60], ['morayNight', 2, 60], ['soldierfish', 3, 40], ['sweeper', 3, 45], ['reefSquid', 2.5, 60], ['octopus', 2, 70],
    ['spinyLobster', 2, 60], ['combJelly', 1.5, 90], ['lanternfish', 1, 110]],
  dusk: [['giantTrevally', 3, 50], ['ctpBarracuda', 2.5, 60], ['bluefinTrevally', 2.5, 60]] },
  poiSpecies: { 'ctp-tornado': ['ctpBarracuda'], 'ctp-clean': ['manta', 'cleanerWrasse', 'ctpAnthias'], 'ctp-wall': ['ctpAnthias', 'purpleAnthias', 'ctpFusilier', 'ctpGreyReef'],
    'ctp-ledge': ['sweetlips', 'hawksbill', 'turtleRest'] },
  poiInterest: { 'ctp-tornado': 1.05, 'ctp-clean': 1.0, 'ctp-wall': 0.8, 'ctp-ledge': 0.6 },
  hunters: ['giantTrevally', 'bluefinTrevally', 'ctpGreyReef'], // strike the silverside and fusilier bait balls
  setPieces,
  bg: [13, 8, 55, 'reef'],
  // the reef's slow swell, but quicker and busier: water rushing past the walls, sand shifting in the channel
  audio: { fam: 'current', family: { sl: 1.25, slLo: 100, slHi: 340, up: 1.0, gap: 0.9, width: 0.8, swell: 1.2, pebble: 0.45, bubD: 1.1, curtain: 0.5, belch: 0.35 },
    profile: { shrimp: 0.8, chorus: 0.8, wash: 1.2 } },
  // far field: soft-coral-crowned rock and bommies on the ridges, reef heads and fans
  far(kit) {
    const { K, coral: c, rock: r, rockTint } = kit;
    // (the channel's walls hide most of the ground beyond them: a light far field on the ridges)
    return { capK: 0.6, far: [K(3, c.softRock, [1.1, 1.9], { big: 2.5 }), K(2, c.bommie, [0.9, 1.5], { big: 2.5 }), K(1.5, c.crust, [1.0, 1.7])], maxSlope: 0.45, in: [16, 26], cell: 5, dens: 1.6, floor: 0.35, loD: 12,
      kinds: [
        K(1.5, c.softRock, [0.9, 1.8], { n: [1, 3], cr: 4, big: 2.5 }), K(3.5, c.softTree, [0.9, 1.8], { n: [3, 6], cr: 3 }), K(1.5, c.crust, [0.9, 1.6], { cr: 4 }),
        K(1.2, c.head, [0.8, 1.6], { big: 2.2 }), K(1.0, c.table, [0.8, 1.5]), K(1.2, c.fan, [0.9, 1.6], { sway: true, lowSkip: true }),
        K(0.6, r.pile, [0.8, 1.5], { tint: rockTint(KEY) }),
      ] };
  },
};
