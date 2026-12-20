// Squid Run: a market-squid spawning night off southern California, over open sand 13-22 m down. Swarms of squid
// swirl in the craft's lamps, flushing red-brown and blanching white; pairs drop to the sand, where the females
// push their white egg capsules into the bottom, so the seabed is carpeted in clumps of white fingers. Bat rays,
// angel sharks and horn sharks work the egg beds; sea lions and blue sharks charge through the swarms.
// The spawning happens at night: the zone keeps a night look at any hour (`steady`, dark water colours, a weak
// sun), so the auto lamps are on and carry the frame.
// Worker-safe (no 'three'). Props: props/z_squidrun.js. Cast: creatures/packs/squidrun.js. Scene: scenes/squidrun.js.
import { fbm2, noise2, hash1, smoothstep } from '../noise.js';
import { C, sv, pathXAt, pathBend } from '../zonekit.js';

const KEY = 'squidrun';
const CLEAR = 3.3; // the biome's clearance (floor under the route = pathY - CLEAR): low, so the sand stays in the lamps
const NONE = [];
// the deep side of segment g (+1: toward +x): the sand shelves away there toward 22 m
const deepSide = (g) => (sv(g, 1) < 0.5 ? -1 : 1);

// The egg beds of a segment beside and under the route, sorted by s: { x, s, r, seed, i }. One every 30-52 m, the
// first 30 m ahead of a camera that starts in the segment; most lie across the route (the capsules are low: the
// tube rule for low props), every third one off to the outside of the nearest bend.
export function srBeds(g) {
  if (!g || g.key !== KEY) return NONE;
  if (g._srb) return g._srb;
  const out = [], h = (i, k) => hash1((g.seed ^ Math.imul(i + 1, 0x85ebca6b) ^ Math.imul(k + 1, 0x27d4eb2f)) | 0);
  let s = g.camStart !== undefined && g.camStart >= g.start ? g.camStart + 30 : g.start + 20 + 20 * sv(g, 2);
  for (let i = 0; s < g.end - 12 && i < 60; i++) {
    const b = pathBend(s), out_ = Math.abs(b) > 0.2 ? -Math.sign(b) : h(i, 1) < 0.5 ? -1 : 1;
    const side = i % 3 === 2 ? out_ * (5 + 6 * h(i, 2)) : (h(i, 3) - 0.5) * 5;
    out.push({ x: pathXAt(s) + side, s, r: 4.5 + 4 * h(i, 4), seed: (g.seed + i * 977) | 0, i });
    s += 30 + 22 * h(i, 5);
  }
  g._srb = out;
  return out;
}
// Egg-bed cover 0..1 at (x, s): the listed beds (a ragged edge) and, away from the route, a world-space patch field
// (the spawning ground goes on beyond the lamps). Floor tint, props and the far field read it.
export function srBedAt(g, x, s) {
  let w = 0;
  const B = srBeds(g);
  let lo = 0, hi = B.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (B[m].s < s - 10) lo = m + 1; else hi = m; }
  for (let i = lo; i < B.length && B[i].s < s + 10; i++) {
    const b = B[i], dx = x - b.x, ds = s - b.s, d = Math.hypot(dx, ds);
    if (d > b.r * 1.35) continue;
    const rr = b.r * (1 + 0.22 * noise2(dx / 2.6, ds / 2.6, (b.seed & 1023) + 7));
    w = Math.max(w, smoothstep(rr, rr * 0.55, d));
  }
  const ad = Math.abs(x - pathXAt(s));
  const f = fbm2(x / 19, s / 19, 3, 931) + 0.06 * Math.sin(s / 40.7436654); // (period 256 m: a whole fraction of 1024)
  return Math.max(w, smoothstep(0.1, 0.32, f) * smoothstep(7, 14, ad));
}

function floor(x, s, ad, g, dx) {
  const u = dx * deepSide(g);
  // broad sand swells, a shelving deep side, and long low sand waves crossing the route
  let h = fbm2(x / 45, s / 45, 3, 921) * 1.3 - (5.5 + 2.5 * sv(g, 3)) * smoothstep(10, 70, u) + 1.2 * smoothstep(12, 60, -u);
  const k = 0.11 + 0.05 * sv(g, 4), dir = (sv(g, 5) - 0.5) * 0.2;
  h += Math.sin(s * k + x * dir + noise2(x / 24, s / 24, 922) * 2.6) * (0.22 + 0.18 * sv(g, 6));
  // shallow scours and drifts round the egg beds: the capsules hold the sand a little higher
  h += 0.18 * srBedAt(g, x, s) - 0.25 * smoothstep(0.25, 0.6, noise2(x / 9, s / 9, 923));
  return h;
}
// linear colours: grey-tan sand, paler where egg capsules carpet it, darker drifts of detritus in the hollows
function floorTint(x, s, nn, T, g) {
  const b = srBedAt(g, x, s), dt = smoothstep(0.2, 0.55, fbm2(x / 7, s / 11, 2, 925)) * 0.22;
  const pale = 1 + 0.35 * b;
  T[0] *= (1 - dt) * pale; T[1] *= (1 - dt * 0.95) * pale; T[2] *= (1 - dt * 0.8) * (1 + 0.42 * b);
  T[6] = 1 - 0.7 * b; // (the ripples die out under the capsules)
}

// Set pieces at the zone's own POIs (props/z_squidrun.js registers one 'squid-bed' per listed bed; director.js runs
// these through its zone-pack hook). Plain functions: nothing here runs in the world workers.
const TAU = Math.PI * 2;
const setPieces = {
  // over an egg bed: squid low over the capsules (pairs, females at the sand), and often an egg eater on it
  'squid-bed': (dir, p) => {
    const r = dir.rng, rad = p.r || 5;
    let ok = !!dir.spawnAt('srSquidSpawn', p, { kind: 'shoal', homeY: p.y + 0.5, n: 8 + Math.floor(r() * 10) });
    const u = r();
    if (u < 0.4) {
      ok = !!dir.spawnAt('srBatRay', p, { kind: 'pod', route: 'circle', zone: 'floor', n: 1 + (r() < 0.4 ? 1 : 0), spacing: 0.7, interest: 0.95,
        orbit: { x: p.x, s: p.s, y: p.y + 0.6 + r() * 0.5, r: rad * (0.5 + 0.3 * r()), w: (0.16 + r() * 0.06) * (r() < 0.5 ? 1 : -1), a0: r() * TAU, T: 45 + r() * 25 } }) || ok;
    } else if (u < 0.65) {
      const a = r() * TAU, d = rad * (0.4 + 0.4 * r());
      ok = !!dir.spawnAt('srAngelShark', { ...p, x: p.x + Math.cos(a) * d, s: p.s + Math.sin(a) * d }, { restY: p.y, n: 1 }) || ok;
    } else if (u < 0.85) {
      ok = !!dir.spawnAt('srHornShark', p, { kind: 'shoal', homeY: p.y + 0.3, n: 1 + (r() < 0.3 ? 1 : 0) }) || ok;
    }
    return ok;
  },
};

export const zone = {
  key: KEY,
  biome: {
    label: 'Squid Run', camY: -12.5, clearance: CLEAR, len: [520, 800], weight: 0.9,
    // Coastal water at night: plankton-rich (fog ~55 m, the lamps carry ~15 m). The water colours are a moonlit
    // navy and the sun is weak whatever the hour (steady), so the auto lamps come on (deepDark in main.js) and the
    // squid are always seen in their light.
    // (a flat absorption, as at Lost City: the default red-heavy one turned the lamp-lit sand and the white capsules teal)
    sigma: [0.082, 0.058, 0.054], lightSigma: [0.05, 0.026, 0.022],
    deep: C(0x04162a), up: C(0x0d3656), sun: 0.17, caustic: 0.12, shafts: 0.12, ambient: 0.45, glow: 0.42, snow: 1.5, steady: 1,
    sand: [0.62, 0.58, 0.5], rock: [0.4, 0.38, 0.36], floor, floorTint,
    zoom: 1.2,     // a slightly longer lens: the squid are 20-30 cm long
    cruise: 0.7,   // slower than the reef's cruise: the swarm lingers in the lamps
    subtitle: 'a night of spawning squid in the lamps', tempC: 14, ripple: 0.8,
  },
  grade: [1.06, 1.12, 0.1, 0.2, 0, 0.002, 0.005, 1.02, 1.0, 1.0],
  life: [0.06, 0.5],
  hud: 'shallows',
  deep: true,
  // The first four rows are swarms that keep the camera company (Encounter._recycle); then the squid schools met
  // along the way (the bait-ball form is the one the hunters strike), then the predators and egg eaters.
  table: { cover: 4, target: 26, lat: 18, list: [
    ['srSwarmA', 5, 15], ['srSwarmB', 5, 15], ['srSwarmC', 4, 18], ['srSwarmD', 4, 18],
    ['srSquidBall', 4, 35], ['srSquidRun', 4, 30], ['srSquidSpawn', 3, 40],
    ['srSeaLion', 5, 25], ['srBlueShark', 2.5, 50], ['srBatRay', 3, 40], ['srAngelShark', 1.5, 70], ['srHornShark', 1.6, 70],
  ] },
  poiSpecies: { 'squid-bed': ['srSquidSpawn', 'srBatRay', 'srAngelShark', 'srHornShark'] },
  poiInterest: { 'squid-bed': 0.7 },
  hunters: ['srSeaLion', 'srBlueShark'], // strike the squid balls
  playful: ['srSeaLion'],
  setPieces,
  // Lamp-lit: background life only gets animals that glow, and none of these do, so it is kept to a minimum.
  bg: [2, 9, 26, 'open'],
  // soft sand and water: the reef family's slosh and swell (as the sand flats), few shrimp
  audio: { fam: 'reef', profile: { shrimp: 0.3 } },
  // far field: egg beds (props/z_squidrun.js builds the low-poly mats as T.srFarEggs), shell hash and a few sea pens,
  // within the lamps' reach
  far: (k) => {
    const eggs = (k.T && k.T.srFarEggs) || k.rock.shells, r = k.rock, d = k.deep, K = k.K;
    return { capK: 0.55, in: [5, 14], cell: 6, dens: 1.4, dark: 40, floor: 0.4, hk: 1.4, loD: 12,
      kinds: [
        K(5, eggs, [0.8, 1.5], { n: [2, 5], cr: 3.5, tint: k.tinted([[1, 1, 1], [1.02, 0.98, 0.94]], 0.06) }),
        K(1.5, r.shells, [0.8, 1.4], { n: [1, 2], tint: k.sandTint(KEY, 1.05) }), K(1, r.burrow, [0.7, 1.2], { n: [1, 3], tint: k.sandTint(KEY, 0.95) }),
        K(0.8, d.pen, [0.7, 1.2], { n: [2, 4], cr: 2.5, sway: true, lowSkip: true }),
      ] };
  },
};
