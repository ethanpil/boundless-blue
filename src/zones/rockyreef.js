// Southern Reef: a cool-temperate rocky reef of southern Australia, 8-16 m down in green-blue water with surge.
// Stepped rock ledges cut by sand gutters; the rock is hidden under invertebrates (jewel anemone carpets, sponge
// gardens, sea tulips, lace bryozoans, fans) with low golden kelp on the tops. Its signature is the giant cuttlefish
// aggregation: flat rock benches beside the route where dozens of cuttlefish gather and the big males display.
// Worker-safe (no 'three'). Props: props/z_rockyreef.js. Cast: creatures/packs/rockyreef.js.
import { fbm2, noise2, smoothstep } from '../noise.js';
import { C, sv, pathXAt, pathBend } from '../zonekit.js';

const KEY = 'rockyreef';
const NONE = [];

// Sand gutters: winding channels a few metres wide between the ledges, running roughly along the route (1 = gutter).
// Shared by the floor, its tint and the props.
export const rrGutter = (x, s) => 1 - smoothstep(0.045, 0.2, Math.abs(noise2(x / 27 + 1.5 * noise2(s / 60, 2.3, 852), s / 80, 851)));

// Ledge banks: for 20-70 m at a time the reef steps up 1.9-3.4 m on one side of the route, the foot of the riser
// BANK0 m from the route line and its lip 1.5 x the height further out (about 45 degrees: steeper renders as stairs
// on the 1.5 m grid). The side changes every ~70 m, with level stretches between, so a rock face stands 5-9 m from
// the lens for most of the flight. The props line the riser with blocks and slabs (props/z_rockyreef.js).
// -> [side (-1 / 1), height]; the array is reused.
export const BANK0 = 4.4;
const _bk = [1, 0];
export function rrBankAt(s) {
  const n = noise2(s / 46, 7.7, 848);
  _bk[0] = n < 0 ? -1 : 1;
  _bk[1] = smoothstep(0.06, 0.24, Math.abs(n)) * (1.9 + 1.5 * (0.5 + 0.6 * noise2(s / 29, 3.3, 849)));
  return _bk;
}

// The cuttlefish grounds of a segment: flat rock benches close beside the route (at the foot of a ledge bank where
// there is one, else on the outside of a bend), one ~60 m ahead of a camera that starts in the segment and one about
// every 170 m after.
// [{x, s, side (-1 / 1: which side of the route), R (bench radius), off (centre's distance from the route), h (bench
// height over the zone's floor datum), k}]
export function rrGrounds(g) {
  if (!g || g.key !== KEY) return NONE;
  if (g._rr) return g._rr;
  const out = [];
  const add = (s0, k, snap) => {
    let s = s0, b = pathBend(s0);
    if (snap) for (let t = s0 - 25; t <= s0 + 25; t += 5) { const bt = pathBend(t); if (Math.abs(bt) > Math.abs(b)) { b = bt; s = t; } }
    if (s < g.start + 55 || s > g.end - 55) return;
    for (const o of out) if (Math.abs(o.s - s) < 120) return;
    const bk = rrBankAt(s);
    const side = bk[1] > 1.2 ? bk[0] : Math.abs(b) > 0.2 ? -Math.sign(b) : sv(g, 860 + k) < 0.5 ? -1 : 1;
    // (the bench's near edge stays 3.7 m and more from the route line; the animals gather 5-8 m from it)
    const R = 4.6 + 1.2 * sv(g, 880 + k), off = R + 3.7 + 0.8 * sv(g, 870 + k);
    out.push({ x: pathXAt(s) + side * off, s, side, R, off, h: 0.9 + 0.5 * sv(g, 890 + k), k });
  };
  const cam = g.camStart !== undefined && g.camStart >= g.start;
  if (cam) add(g.camStart + 62, 9, false);
  for (let k = 0, s1 = cam ? g.camStart + 62 + 172 : g.start + 75; s1 < g.end - 55 && k < 8; k++, s1 += 158 + 40 * sv(g, 861 + k)) add(s1, k, true);
  out.sort((a, b) => a.s - b.s);
  g._rr = out;
  return out;
}
// nearest ground to (x, s) with d = its distance from the bench centre (null: none in the segment)
const _near = { G: null, d: 0 };
function nearGround(g, x, s) {
  const L = rrGrounds(g);
  let best = null, bd = 1e9;
  for (let i = 0; i < L.length; i++) { const G = L[i], ds = s - G.s; if (ds > 30 || ds < -30) continue; const d = Math.hypot(x - G.x, ds); if (d < bd) { bd = d; best = G; } }
  _near.G = best; _near.d = bd;
  return _near;
}
// 0..1: how much of the cuttlefish bench is at (x, s) (1 on the flat, fading over its last metres)
export function rrBench(g, x, s) {
  const n = nearGround(g, x, s);
  return n.G ? smoothstep(n.G.R + 4.5, n.G.R - 0.5, n.d) : 0;
}
// The community of a segment (weights 0..1.4 for the props): kelp-topped reef, sponge gully, anemone wall or a mix.
export function rrCommunity(g) {
  if (g && g._rc) return g._rc;
  const u = sv(g, 40), v = (k) => 0.75 + 0.5 * sv(g, 41 + k);
  const c = u < 0.3 ? { name: 'kelp', kelp: 1.4, sponge: 0.6, anem: 0.7, fans: 0.6, tulips: 0.8 }
    : u < 0.55 ? { name: 'sponge', kelp: 0.5, sponge: 1.4, anem: 0.8, fans: 1.0, tulips: 1.2 }
      : u < 0.8 ? { name: 'anemone', kelp: 0.6, sponge: 0.8, anem: 1.4, fans: 1.2, tulips: 0.8 }
        : { name: 'mixed', kelp: 1.0, sponge: 1.0, anem: 1.0, fans: 0.9, tulips: 1.0 };
  for (const k of ['kelp', 'sponge', 'anem', 'fans', 'tulips']) c[k] *= v(k.length);
  if (g) g._rc = c;
  return c;
}

// terraces: a height quantised into ledges with risers of 35-45 degrees (steeper ones render as stairs on the 1.5 m grid)
const terr = (h, step) => { const q = h / step, i = Math.floor(q), f = q - i; return (i + smoothstep(0.36, 0.64, f)) * step; };

export const zone = {
  key: KEY,
  biome: {
    // (the lens rides 3.5 m over the route's floor: the small animals that are the point of this reef need it close)
    label: 'Southern Reef', camY: -12, clearance: 3.5, len: [650, 1000], weight: 1.0,
    // green-blue, clearer than the kelp forest: the colour of the walls should carry 15-20 m
    // (red a little less absorbed than in the kelp forest, or the anemones' pinks and oranges go brown within metres)
    // (blue-green, not the kelp forest's green: against green murk the pinks and purples went grey)
    sigma: [0.086, 0.041, 0.041], lightSigma: [0.037, 0.02, 0.022],
    deep: C(0x1b6884), up: C(0x8ecfd6), sun: 1.3, caustic: 0.95, shafts: 1.35, ambient: 1.12, glow: 0, snow: 0.9,
    // (the rock is dark and warm, as under coralline crust and turf: pale rock read as one sand slope with the
    // gutters, and the bright animals need the dark ground to stand out from)
    sand: [0.76, 0.71, 0.58], rock: [0.4, 0.32, 0.29],
    // Stepped ledges and boulder slopes cut by sand gutters; the reef climbs in terraces to either side of the route.
    floor(x, s, ad, g, dx) {
      const near = 0.55 + 0.45 * smoothstep(2, 11, ad);
      const relief = (fbm2(x / 23, s / 23, 3, 841) * 3.4 * (0.65 + 0.7 * sv(g, 3)) + 1.1) * near;
      const wall = smoothstep(20, 68, ad) * (6 + 3 * sv(g, 1)) * (0.75 + 0.5 * noise2(x / 40, s / 40, 844));
      let h = terr(relief + wall + 6, 1.45) - 6 + fbm2(x / 5, s / 5, 2, 843) * 0.22;
      // the ledge bank on one side (the gutters cut gullies through it; a cuttlefish bench is a shelf at its foot)
      const bk = rrBankAt(s), bd = (dx === undefined ? x - pathXAt(s) : dx) * bk[0];
      if (bk[1] > 0 && bd > BANK0) h += bk[1] * smoothstep(BANK0, BANK0 + 1.5 * bk[1], bd) * (0.85 + 0.3 * noise2(x / 7, s / 7, 850));
      // gutters: flat sand a little below the ledges' feet, fading out up the side walls
      const gut = rrGutter(x, s) * (1 - smoothstep(24, 44, ad));
      if (gut > 0) h += (-0.9 + 0.12 * noise2(x / 6, s / 6, 845) - h) * gut;
      // the cuttlefish bench: a level shelf of bedrock
      const n = nearGround(g, x, s);
      if (n.G && n.d < n.G.R + 4.5) h += (n.G.h + 0.1 * noise2(x / 3, s / 3, 846) - h) * smoothstep(n.G.R + 4.5, n.G.R - 0.5, n.d);
      return h;
    },
    // rock everywhere but the gutters (ledge tops are flat: slope alone would paint them as sand); coralline pink and
    // sponge orange in the rock's own colour; pale shelly sand in the gutters, rippled only there
    floorTint(x, s, nn, T, g) {
      // (only the gutter's level bed is sand: coloured by the raw mask, its sloping sides read as dunes)
      const gut = smoothstep(0.55, 0.9, rrGutter(x, s) * (1 - smoothstep(0.55, 0.9, rrBench(g, x, s))));
      T[7] += (1 - gut) * (0.72 + 0.28 * smoothstep(-0.3, 0.3, nn));
      T[6] = 0.2 + 0.8 * gut;
      const p = smoothstep(0.05, 0.55, nn), q = smoothstep(0.1, 0.6, noise2(x / 4.3, s / 4.3, 847));
      T[3] += 0.05 * p + 0.04 * q; T[4] += 0.01 * p + 0.015 * q; T[5] += 0.015 * p - 0.01 * q;
      T[0] += 0.05 * gut; T[1] += 0.045 * gut; T[2] += 0.03 * gut;
      // the cover seen from a distance: soft patches a few metres across of coralline pink, sponge orange, ascidian
      // mauve and dark algal turf in the rock's own colour (the props' skin and carpets sit on top of these)
      const c1 = smoothstep(0.12, 0.42, noise2(x / 3.4, s / 3.4, 851)), c2 = smoothstep(0.2, 0.5, noise2(x / 4.1 + 9.5, s / 4.1, 853));
      const c3 = smoothstep(0.22, 0.5, noise2(x / 2.9, s / 2.9 + 5.5, 857)), c4 = smoothstep(0.18, 0.5, noise2(x / 5.3 + 3.5, s / 5.3 + 7.5, 859));
      // (kept small against the dark rock: at the pale rock's strength the mauve turned whole ledges purple)
      T[3] += 0.1 * c1 + 0.15 * c2 + 0.03 * c3 - 0.06 * c4; T[4] += -0.01 * c1 + 0.04 * c2 - 0.02 * c3 - 0.035 * c4; T[5] += 0.02 * c1 - 0.06 * c2 + 0.04 * c3 - 0.05 * c4;
      // the segment's rock: limestone country is paler and creamier than granite (props/z_rockyreef.js lithOf)
      if (sv(g, 44) >= 0.5) { T[3] += 0.05; T[4] += 0.042; T[5] += 0.015; }
    },
    subtitle: 'cool-water ledges of jewel anemones, sponges and giant cuttlefish', tempC: 16, ripple: 0.75,
  },
  // a touch more saturation than the kelp zones (the invertebrate colour is the point), neutral highlights
  grade: [1.16, 1.12, 0.26, 0.26, 0, 0.005, 0.005, 1.04, 1.02, 0.96],
  // (the floor shader's own encrusting film is dark red-brown and olive: at full strength it hid the rock's colour
  // and the whole seabed read as a dark slab; the props' skin carries the colour instead)
  life: [0.5, 0.36],
  hud: 'reefs',
  table: { cover: 3, target: 16, lat: 24, list: [
    ['oldWife', 5, 30], ['seaSweep', 5, 30], ['zebraFish', 4, 40], ['magpiePerch', 3.5, 45], ['senatorWrasse', 4, 40], ['leatherjacket', 3.5, 45],
    ['blueGroper', 3.4, 60], ['harlequinFish', 2, 80], ['blueDevil', 2.5, 60], ['boarfish', 2, 80], ['bullseye', 3, 50],
    ['giantCuttle', 2.5, 70], ['portJackson', 2.2, 80], ['weedyDragon', 1.6, 90], ['leafyDragon', 1.4, 110], ['smoothRay', 1.4, 120],
    ['rockLobster', 1.5, 80], ['ausSeaLion', 1.5, 130], ['pilchard', 1.8, 90], ['moonJelly', 1, 140], ['maoriOcto', 1.2, 110],
    ['greatWhite', 0.25, 600],
  ], night: [['rockLobster', 4, 35], ['portJackson', 3.2, 50], ['giantCuttle', 3, 50], ['maoriOcto', 2.5, 60], ['bullseye', 4, 35],
    ['calamari', 3, 50], ['smoothRay', 1.5, 100], ['combJelly', 1.5, 90], ['moonJelly', 1.5, 90], ['blueDevil', 2, 60]] },
  poiSpecies: { 'cuttle-ground': ['giantCuttle', 'giantCuttleMale'], seadragon: ['leafyDragon', 'weedyDragon'], 'sponge-garden': ['blueDevil', 'harlequinFish'], 'pj-gutter': ['portJackson'] },
  poiInterest: { 'cuttle-ground': 0.95, seadragon: 0.85, 'sponge-garden': 0.5, 'pj-gutter': 0.7 },
  // set pieces at the zone's POIs (director.js runs these through its zone-pack hook; d = the creature director)
  setPieces: {
    // The gathering: big males side by side in display (pairs with banded skins and flared arms), smaller animals
    // hovering over the ledge and at its crevices. 14 / 24 / 36 animals by tier.
    'cuttle-ground'(d, p) {
      const r = d.rng, k = d.sys.tierScale, total = k < 0.7 ? 14 : k < 1 ? 24 : 36;
      const D = p.data || {}, R = Math.max(3, (D.R || 5) * 0.8), spots = D.spots || [], pairs = Math.min(spots.length, k < 0.7 ? 2 : k < 1 ? 4 : 6);
      let left = total;
      // (the display spots come nearest the route first: the first pairs are the ones the camera passes at 5-7 m)
      for (let i = 0; i < pairs && left > 2; i++) {
        const q = spots[i], n = r() < 0.3 ? 3 : 2;
        if (d.spawnAt('giantCuttleMale', { x: q[0], y: q[1], s: q[2], r: 1, type: p.type, data: p.data }, { kind: 'hover', homeY: q[1] + 0.4, n, spread: 0.6, altMul: 0.25, noSeek: true, interest: 0.95 })) left -= n;
      }
      // the rest hover low over the bench (the nearer cloud on the route's side of it) and by the crevices of its rim
      const clouds = k < 0.7 ? 1 : 2;
      for (let i = 0; i < clouds && left > 0; i++) {
        const n = Math.ceil(left / (clouds - i)), at = i ? { x: D.cx ?? p.x, y: p.y, s: p.s, r: 1, type: p.type, data: p.data } : p;
        if (d.spawnAt('giantCuttle', at, { kind: 'hover', homeY: p.y + 0.1, n, spread: R * (i ? 1.1 : 0.75), altMul: i ? 0.7 : 0.4, noSeek: true, interest: 0.8 })) left -= n;
      }
      return left < total;
    },
    // Port Jackson sharks lying together on the sand of a gutter beside the route
    'pj-gutter'(d, p) {
      return !!d.spawnAt('portJackson', p, { n: 2 + Math.floor(d.rng() * 3), noSeek: true, interest: 0.85 });
    },
    // a sea dragon (sometimes a pair) holding station in the kelp
    seadragon(d, p) {
      const leafy = p.data && p.data.kind === 'leafy';
      return !!d.spawnAt(leafy ? 'leafyDragon' : 'weedyDragon', p, { kind: 'hover', homeY: p.y, n: d.rng() < 0.35 ? 2 : 1, spread: 0.9, altMul: 0.4, noSeek: true, interest: 0.9 });
    },
    // blue devils under the ledge of a sponge garden, now and then a harlequin fish resting among the sponges
    'sponge-garden'(d, p) {
      const a = d.spawnAt('blueDevil', p, { kind: 'hover', homeY: p.y + 0.25, n: 1 + Math.floor(d.rng() * 3), spread: 1.4, altMul: 0.3, noSeek: true });
      if (d.rng() < 0.4) d.spawnAt('harlequinFish', p, { kind: 'hover', homeY: p.y + 0.3, n: 1, noSeek: true });
      return !!a;
    },
  },
  bg: [11, 9, 50, 'reef'],
  audio: { fam: 'forest', profile: { kelp: 0.45, shrimp: 0.55, wash: 1.2, chorus: 0.3 } },
  // far field: kelp-topped rock, sponge-crowned bommies and bare outcrops out to the visibility
  far(kit) {
    const { K, rock: r, coral: c, kelp: kp, rockTint } = kit;
    // (coarse twins at the default 20 m: this water is clear enough near the lens that boxes and planks showed at 10 m)
    return { capK: 0.8, swayLow: true, in: [9, 18], cell: 5, dens: 2.3, floor: 0.3, maxSlope: 0.5,
      // (no soft-coral-crowned rock: its pastel crowns sat on the boulders like ice cream, and belong to warm reefs)
      far: [K(3, r.pile, [1.1, 2.0], { tint: rockTint(KEY, 0.75), big: 2.2 }), K(2, r.outcrop, [1.0, 1.7], { tint: rockTint(KEY, 0.75) }), K(1.5, kp.turfRock, [1.0, 1.6])],
      kinds: [
        K(3, kp.turfRock, [0.8, 1.7], { n: [1, 3] }), K(1.5, c.sponge, [0.8, 1.5], { n: [2, 4] }), K(1.5, r.algae, [0.8, 1.5], { n: [1, 3] }), K(2.4, r.pile, [0.8, 1.7], { tint: rockTint(KEY, 0.75), big: 2.2 }),
        K(2, r.rock, [0.7, 1.8], { tint: rockTint(KEY, 0.75) }), K(1.4, r.outcrop, [0.8, 1.4], { tint: rockTint(KEY, 0.75) }),
      ] };
  },
};
