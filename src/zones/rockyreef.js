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

// The cuttlefish grounds of a segment: flat rock benches beside the route on the outside of a bend (they open up dead
// ahead and the camera curves past), about two per segment and one ~85 m ahead of a camera that starts in the segment.
// [{x, s, side (-1 / 1: which side of the route), R (bench radius), off (centre's distance from the route), h (bench
// height over the zone's floor datum), k}]
export function rrGrounds(g) {
  if (!g || g.key !== KEY) return NONE;
  if (g._rr) return g._rr;
  const out = [];
  const add = (s0, k, snap) => {
    let s = s0, b = pathBend(s0);
    if (snap) for (let t = s0 - 35; t <= s0 + 35; t += 5) { const bt = pathBend(t); if (Math.abs(bt) > Math.abs(b)) { b = bt; s = t; } }
    if (s < g.start + 55 || s > g.end - 55) return;
    for (const o of out) if (Math.abs(o.s - s) < 140) return;
    const side = Math.abs(b) > 0.2 ? -Math.sign(b) : sv(g, 860 + k) < 0.5 ? -1 : 1;
    const R = 6 + 2 * sv(g, 880 + k), off = R + 3.6 + 1.6 * sv(g, 870 + k);
    out.push({ x: pathXAt(s) + side * off, s, side, R, off, h: 1.0 + 0.6 * sv(g, 890 + k), k });
  };
  if (g.camStart !== undefined && g.camStart >= g.start) add(g.camStart + 85, 9, false);
  const Lg = g.end - g.start;
  add(g.start + Lg * (0.27 + 0.06 * sv(g, 861)), 0, true);
  add(g.start + Lg * (0.68 + 0.08 * sv(g, 862)), 1, true);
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
    label: 'Southern Reef', camY: -12, clearance: 4, len: [650, 1000], weight: 1.0,
    // green-blue, clearer than the kelp forest: the colour of the walls should carry 15-20 m
    // (red a little less absorbed than in the kelp forest, or the anemones' pinks and oranges go brown within metres)
    sigma: [0.112, 0.044, 0.05], lightSigma: [0.046, 0.02, 0.025],
    deep: C(0x1d6a70), up: C(0x8ed0c6), sun: 1.3, caustic: 0.95, shafts: 1.35, ambient: 1.12, glow: 0, snow: 0.9,
    sand: [0.74, 0.69, 0.56], rock: [0.58, 0.53, 0.49],
    // Stepped ledges and boulder slopes cut by sand gutters; the reef climbs in terraces to either side of the route.
    floor(x, s, ad, g) {
      const near = 0.55 + 0.45 * smoothstep(2, 11, ad);
      const relief = (fbm2(x / 23, s / 23, 3, 841) * 3.4 * (0.65 + 0.7 * sv(g, 3)) + 1.1) * near;
      const wall = smoothstep(20, 68, ad) * (6 + 3 * sv(g, 1)) * (0.75 + 0.5 * noise2(x / 40, s / 40, 844));
      let h = terr(relief + wall + 6, 1.45) - 6 + fbm2(x / 5, s / 5, 2, 843) * 0.22;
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
      const gut = rrGutter(x, s) * (1 - smoothstep(0.55, 0.9, rrBench(g, x, s)));
      T[7] += (1 - gut) * (0.72 + 0.28 * smoothstep(-0.3, 0.3, nn));
      T[6] = 0.2 + 0.8 * gut;
      const p = smoothstep(0.05, 0.55, nn), q = smoothstep(0.1, 0.6, noise2(x / 4.3, s / 4.3, 847));
      T[3] += 0.07 * p + 0.05 * q; T[4] += 0.01 * p + 0.02 * q; T[5] += 0.04 * p - 0.01 * q;
      T[0] += 0.05 * gut; T[1] += 0.045 * gut; T[2] += 0.03 * gut;
      // the cover seen from a distance: soft patches a few metres across of coralline pink, sponge orange, ascidian
      // mauve and dark algal turf in the rock's own colour (the props' skin and carpets sit on top of these)
      const c1 = smoothstep(0.12, 0.42, noise2(x / 3.4, s / 3.4, 851)), c2 = smoothstep(0.2, 0.5, noise2(x / 4.1 + 9.5, s / 4.1, 853));
      const c3 = smoothstep(0.22, 0.5, noise2(x / 2.9, s / 2.9 + 5.5, 857)), c4 = smoothstep(0.18, 0.5, noise2(x / 5.3 + 3.5, s / 5.3 + 7.5, 859));
      T[3] += 0.13 * c1 + 0.2 * c2 + 0.05 * c3 - 0.09 * c4; T[4] += -0.015 * c1 + 0.05 * c2 - 0.045 * c3 - 0.05 * c4; T[5] += 0.045 * c1 - 0.09 * c2 + 0.11 * c3 - 0.085 * c4;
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
  table: { cover: 3, target: 15, lat: 40, list: [
    ['oldWife', 5, 30], ['seaSweep', 5, 30], ['zebraFish', 4, 40], ['magpiePerch', 3.5, 45], ['senatorWrasse', 4, 40], ['leatherjacket', 3.5, 45],
    ['blueGroper', 2.6, 80], ['harlequinFish', 2, 80], ['blueDevil', 2.5, 60], ['boarfish', 2, 80], ['bullseye', 3, 50],
    ['giantCuttle', 2.5, 70], ['portJackson', 2.2, 80], ['weedyDragon', 1.6, 90], ['leafyDragon', 1.4, 110], ['smoothRay', 1.4, 120],
    ['rockLobster', 1.5, 80], ['ausSeaLion', 1.5, 130], ['pilchard', 1.8, 90], ['moonJelly', 1, 140], ['maoriOcto', 1.2, 110],
    ['greatWhite', 0.25, 600],
  ], night: [['rockLobster', 4, 35], ['portJackson', 3.2, 50], ['giantCuttle', 3, 50], ['maoriOcto', 2.5, 60], ['bullseye', 4, 35],
    ['calamari', 3, 50], ['smoothRay', 1.5, 100], ['combJelly', 1.5, 90], ['moonJelly', 1.5, 90], ['blueDevil', 2, 60]] },
  poiSpecies: { 'cuttle-ground': ['giantCuttle', 'giantCuttleMale'], seadragon: ['leafyDragon', 'weedyDragon'], 'sponge-garden': ['blueDevil', 'harlequinFish'] },
  poiInterest: { 'cuttle-ground': 0.95, seadragon: 0.8, 'sponge-garden': 0.5 },
  // set pieces at the zone's POIs (director.js runs these through its zone-pack hook; d = the creature director)
  setPieces: {
    // The gathering: big males side by side in display (pairs with banded skins and flared arms), smaller animals
    // hovering over the ledge and at its crevices. 14 / 24 / 36 animals by tier.
    'cuttle-ground'(d, p) {
      const r = d.rng, k = d.sys.tierScale, total = k < 0.7 ? 14 : k < 1 ? 24 : 36;
      const R = Math.max(3, (p.r || 6) * 0.8), spots = (p.data && p.data.spots) || [], pairs = Math.min(spots.length, k < 0.7 ? 2 : k < 1 ? 4 : 6);
      let left = total;
      for (let i = 0; i < pairs && left > 2; i++) {
        const q = spots[i], n = r() < 0.3 ? 3 : 2;
        if (d.spawnAt('giantCuttleMale', { x: q[0], y: q[1], s: q[2], r: 1, type: p.type, data: p.data }, { kind: 'hover', homeY: q[1] + 0.45, n, spread: 0.55, altMul: 0.25, noSeek: true, interest: 0.95 })) left -= n;
      }
      const clouds = k < 0.7 ? 1 : 2;
      for (let i = 0; i < clouds && left > 0; i++) {
        const n = Math.ceil(left / (clouds - i));
        if (d.spawnAt('giantCuttle', p, { kind: 'hover', homeY: p.y + 0.5, n, spread: R * (i ? 1.15 : 0.7), altMul: i ? 0.9 : 0.4, noSeek: true, interest: 0.8 })) left -= n;
      }
      return left < total;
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
    const { K, rock: r, coral: c, cold: cc, kelp: kp, rockTint } = kit;
    return { capK: 0.8, swayLow: true, in: [5, 15], cell: 5, dens: 2.3, floor: 0.3, maxSlope: 0.5, loD: 10,
      far: [K(3, r.pile, [1.1, 2.0], { tint: rockTint(KEY, 1.1), big: 2.2 }), K(2, r.outcrop, [1.0, 1.7], { tint: rockTint(KEY, 1.1) }), K(1.5, c.softRock, [1.0, 1.6])],
      kinds: [
        K(3, kp.turfRock, [0.8, 1.7], { n: [1, 3] }), K(2.5, c.softRock, [0.8, 1.5], { n: [1, 3] }), K(2, r.pile, [0.8, 1.7], { tint: rockTint(KEY, 1.1), big: 2.2 }),
        K(2, r.rock, [0.7, 1.8], { tint: rockTint(KEY, 1.1) }), K(1.5, cc.sponge, [0.8, 1.5], { n: [2, 4] }), K(2, kp.under, [0.8, 1.3], { sway: true, n: [2, 5], lowSkip: true }),
        K(1.2, c.fan, [0.8, 1.4], { sway: true, lowSkip: true, n: [1, 3] }), K(1, r.outcrop, [0.8, 1.4], { tint: rockTint(KEY, 1.1) }),
      ] };
  },
};
