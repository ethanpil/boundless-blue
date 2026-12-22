// Galapagos props: a black lava shore. Basalt boulders, piles and columnar outcrops, low cracked ledges and a boulder
// field (rock_gen providers: every segment makes its own), dressed with green and red algal turf, sea lettuce, pink
// crusts, barnacles toward the surface, orange cup corals on shaded flanks, pencil and green urchins, sea stars and a
// few sea fans. Set pieces from the zone module (zones/galapagos.js galOf): flat-topped grazing knolls ringed with
// boulders ('iguana-rock' POIs: marine iguanas graze the turf on top), one lava arch per segment ('gal-arch'), sand
// coves ('gal-cove': sea lions play there), and the surge line along the shore: a band of foam under the surface with
// curtains of bubbles driven down by the breaking swell ('gal-shore').
import * as THREE from 'three';
import { applyWater } from '../water.js';
import { Builder, Batch, TAU, presence, budgetK, CHUNK, vn3, fbm3, sat, sstep, lerp, rotY } from './core.js';
import { MAT } from './materials.js';
import { unit } from './units.js';
import { urchin, seastar, tuft, seaLettuce, barnacles, seaFan, pebblePatch, tubeSponges } from './shapes.js';
import { encrust, sunCorals } from './nb_shapes.js';
import { pathCache, clearBox, SOFT, seat, put, upTo, mix3, segFor, lowK, slice, nbFloor, decalDisc, builderMesh, NBMAT, lab, statWrap } from './nb_common.js';
import { poolOf, planned, itemSpots, seatOnItem, stagedNB2, initNB2Materials, bubbleMesh } from './nb2_common.js';
import { NB3, Space, initNB3Materials } from './nb3_common.js';
import { rockJob, drain, tiered } from './rock_recipes.js';
import { IBatch, iput, rr, pick, chunkRng, L, once, segSeed, grips, pressOn, gridded, warmTpl, addStaged } from './nb4_common.js';
import { provide } from './rock_gen.js';
import { mulberry32 } from '../noise.js';
import { sv } from '../zonekit.js';
import * as gal from '../zones/galapagos.js';
import * as pup from '../zones/pups.js';

const G = {}; // templates (both sites use them)
// basalt in every habit the recipes offer: rounded and angular boulders, blocks, pillows, cracked flows
const ROCKS = [{ r: 'boulder', litho: 'basalt', growth: 1 }, { r: 'boulder', litho: 'basalt', kind: 'angular', growth: 1 }, { r: 'pillow', growth: 0.8 },
  { r: 'boulder', litho: 'basalt', kind: 'block', growth: 1 }, { r: 'cracked', litho: 'basalt', growth: 1 }, { r: 'boulder', litho: 'basalt', kind: 'tafoni', growth: 1 },
  { r: 'boulder', litho: 'basalt', kind: 'wedge', growth: 1 }, { r: 'boulder', litho: 'basalt', kind: 'split', growth: 1 }, { r: 'columnar', growth: 0.9 }, { r: 'boulder', litho: 'basalt', kind: 'facet', growth: 1 }];
const COBBLE = [{ r: 'boulder', litho: 'basalt', detail: 2, growth: 1 }, { r: 'boulder', litho: 'basalt', kind: 'angular', detail: 2, growth: 1 }, { r: 'boulder', litho: 'basalt', kind: 'block', detail: 2, growth: 1 }, { r: 'boulder', litho: 'basalt', kind: 'facet', detail: 2, growth: 1 }];
const SLAB = [{ r: 'cracked', litho: 'basalt', growth: 0.25 }, { r: 'boulder', litho: 'basalt', kind: 'block', growth: 0.25 }, { r: 'pillow', growth: 0.25 }]; // big and flat: little growth
const SLAB_QY = [-3, -2, -1];
const BIG = [{ r: 'pile', lithos: ['basalt'], big: true, growth: 0.9 }, { r: 'columnar', big: true, growth: 0.8 }, { r: 'pillow', big: true, growth: 0.6 }];
// tints over the basalt templates (their own colour is a light grey): black, charcoal, brown-black, rust
const BASALT = [[0.2, 0.19, 0.2], [0.16, 0.155, 0.165], [0.25, 0.21, 0.2], [0.19, 0.19, 0.215], [0.42, 0.23, 0.15]];
const ROCK_GROWTH = 0.38; // a thin film only: the basalt stays black, and the placed turf, crusts and sponges carry the colour
const sub = (g) => (k) => sv(g, 500 + k);
// per-segment community: how bouldery, how much turf and of which colour, urchins, stars, cups, fans
const community = (u) => ({
  rocks: 0.7 + 0.7 * u(0), big: 0.6 + 0.9 * u(1), turf: 0.6 + 0.8 * u(2), red: 0.25 + 0.5 * u(3), urchins: 0.4 + 1.1 * u(4), stars: 0.4 + 1.0 * u(5),
  cups: 0.7 + 0.8 * u(6), fans: 0.35 + 0.9 * u(8), barn: 0.5 + 0.9 * u(9), rust: u(10), sponge: 0.6 + 0.8 * u(11),
});

// ---------------------------------------------------------------- templates
// A lava arch: a ragged tube of basalt over an opening 2A wide and B high. Origin: the floor under the middle of the
// opening; x along the span, the passage along z; the legs reach `depth` below the floor.
function lavaArch(seed, { A = 3.6, B = 5.0, legR = 1.3, topR = 0.9, depth = 2.6, growth = 0.22 } = {}) {
  const rng = mulberry32(seed * 7717 + 3), b = new Builder(), pts = [], radii = [], N = 24;
  const wob = rng() * 10, lean = (rng() - 0.5) * 0.9, skew = (rng() - 0.5) * 0.5, col = [0.5, 0.47, 0.48];
  for (let k = 0; k <= 3; k++) { const t = k / 3; pts.push([-A - (1 - t) * 0.7, -depth * (1 - t), lean * (1 - t)]); radii.push(legR * (1.5 - 0.5 * t)); }
  for (let k = 1; k < N; k++) {
    const a = Math.PI - (k / N) * Math.PI, sa = Math.sin(a);
    pts.push([A * Math.cos(a) * (1 + 0.06 * Math.sin(a * 3 + wob)), B * Math.pow(sa, 0.8) * (1 + skew * Math.cos(a) * 0.3), 0.55 * Math.sin(a * 2.3 + wob) * sa]);
    radii.push(lerp(legR, topR, Math.pow(sa, 0.8)) * (1 + 0.16 * Math.sin(a * 5 + wob)));
  }
  for (let k = 0; k <= 3; k++) { const t = k / 3; pts.push([A + t * 0.7, -depth * t, -lean * t]); radii.push(legR * (1 + 0.5 * t)); }
  const key = 6.05 + rng() * 0.9, v0 = b.vc;
  b.tube(pts, radii, 12, (v, a, x, y, z, o) => { o[3] = col[0]; o[4] = col[1]; o[5] = col[2]; o[6] = growth; o[7] = key; });
  for (let i = v0; i < b.vc; i++) { // ropy relief along the normal
    const x = b.P[i * 3], y = b.P[i * 3 + 1], z = b.P[i * 3 + 2], r = lerp(topR, legR, sat(1 - y / B));
    const d = r * 0.32 * fbm3(x * 0.5 + seed, y * 0.5, z * 0.5, 3, seed) + 0.22 * vn3(x * 1.8, y * 1.8, z * 1.8, seed + 2);
    b.P[i * 3] += b.N[i * 3] * d; b.P[i * 3 + 1] += b.N[i * 3 + 1] * d; b.P[i * 3 + 2] += b.N[i * 3 + 2] * d;
  }
  b.smooth(v0, 0);
  b.paint(v0, (i, x, y, z, nx, ny, nz, o) => {
    const ao = 0.6 + 0.4 * sstep(-0.6, 0.8, ny), v = 0.85 + 0.25 * vn3(x * 0.8, y * 0.8, z * 0.8, seed + 5), ru = sstep(0.1, 0.5, vn3(x * 0.4, y * 0.4, z * 0.4, seed + 9));
    o[0] = col[0] * ao * v * (1 + 0.35 * ru); o[1] = col[1] * ao * v * (1 - 0.05 * ru); o[2] = col[2] * ao * v * (1 - 0.2 * ru); o[3] = growth * sstep(-0.2, 0.7, ny); o[4] = key;
  });
  b.obs = [];
  for (let i = 0; i + 1 < pts.length; i += 2) { const p = pts[i], q = pts[Math.min(pts.length - 1, i + 2)]; b.obs.push([p[0], p[1], p[2], q[0], q[1], q[2], radii[i] * 1.1]); }
  b.label = 'Lava arch';
  const t = b.build();
  t.arch = { A, B, legR, topR };
  return t;
}
// Slate pencil urchin: a dark test with a dozen thick, blunt spines (each a tapered 5-sided club, pale and crusted)
function pencilUrchin(seed) {
  const b = new Builder(), rng = mulberry32(seed), body = [0.2, 0.12, 0.12], n = 11 + ((rng() * 4) | 0), ga = Math.PI * (3 - Math.sqrt(5));
  b.blob(0, (x, y, z, o) => { o[0] = x * 0.8; o[1] = 0.5 + y * (y < 0 ? 0.4 : 0.6); o[2] = z * 0.8; o[3] = body[0]; o[4] = body[1]; o[5] = body[2]; });
  for (let i = 0; i < n; i++) {
    const yy = 0.95 - (i / (n - 1)) * 1.15, r = Math.sqrt(Math.max(0, 1 - yy * yy)), th = ga * i + rng() * 0.4;
    const d = [Math.cos(th) * r, yy * 0.8 + 0.15, Math.sin(th) * r], dl = Math.hypot(d[0], d[1], d[2]);
    d[0] /= dl; d[1] /= dl; d[2] /= dl;
    const Ls = 0.95 + 0.6 * rng(), w = 0.13 + 0.04 * rng(), c = 0.75 + 0.5 * rng();
    b.tube([[d[0] * 0.6, 0.5 + d[1] * 0.45, d[2] * 0.6], [d[0] * (0.6 + Ls * 0.6), 0.5 + d[1] * (0.45 + Ls * 0.6), d[2] * (0.6 + Ls * 0.6)], [d[0] * (0.6 + Ls), 0.5 + d[1] * (0.45 + Ls), d[2] * (0.6 + Ls)]],
      [w * 0.7, w, w * 0.75], 4, (v, an, x, y, z, o) => { const t = 0.55 + 0.45 * v; o[3] = 0.5 * c * t; o[4] = 0.4 * c * t; o[5] = 0.36 * c * t; o[6] = 0; o[7] = 2; }, { cap: true });
  }
  return b.build();
}
// Foam of the surge line, seen from below: bright torn patches sliding under the surface, swelling and thinning with
// the shared 11 s beat (aFx.x: cover across the band, aFx.y: phase along the shore). Additive, unlit.
function foamMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  return applyWater(m, {
    key: 'gal-foam', additive: true, noLight: true, vertexHead: 'attribute vec2 aFx; varying vec2 vFx;', fragmentHead: 'varying vec2 vFx;',
    patch(sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvFx = aFx;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', /* glsl */`
        {
          vec2 q = vWPos.xz;
          float beat = 0.5 + 0.5 * sin(uTime * 0.5706 + vFx.y);                // one swell every ~11 s
          float n1 = texture2D(uNoiseTex, q / 8.0 + vec2(uTime * 0.017, uTime * 0.011)).r;
          float n2 = texture2D(uNoiseTex, q / 2.0 - vec2(uTime * 0.045, uTime * 0.02)).g;
          float n3 = texture2D(uNoiseTex, q / 32.0 + vec2(0.0, uTime * 0.004)).b;
          float f = smoothstep(0.52 - 0.22 * beat, 0.8, n1 * 0.55 + n2 * 0.35 + n3 * 0.3) * vFx.x;
          vec3 sunL = uSunColor * uSunScatter * (1.0 - 0.9 * uNight);
          diffuseColor.rgb = (vec3(0.85, 0.95, 1.0) * sunL * 0.5 + uWaterUp * 0.35) * f * (0.55 + 0.6 * beat);
        }`);
    },
  });
}

function* initGal(tier) {
  if (G.rock) return G;
  G.rock = [0, 1].map((i) => drain(rockJob(tiered(ROCKS[i], tier), 8800 + i * 11))); yield;
  G.big = [drain(rockJob(tiered(BIG[0], tier), 8850))]; yield;
  G.slab = [drain(rockJob(tiered(SLAB[0], tier), 8860))]; yield;
  G.cobble = [0, 1].map((i) => drain(rockJob(COBBLE[i], 8865 + i))); yield;
  for (const t of [...G.rock, ...G.big]) warmTpl(t); yield;
  for (const t of G.slab) warmTpl(t, SLAB_QY); yield;
  G.arch = [lavaArch(8870)]; yield;
  G.pencil = [0, 1, 2].map((i) => lab(pencilUrchin(8880 + i), 'Pencil urchin', FACT.pencil)); yield;
  G.green = [0, 1].map((i) => lab(urchin(8890 + i, { spines: 26 + i * 6, len: 0.7 + i * 0.12, body: [0.22, 0.42, 0.16] }), 'Green sea urchin', FACT.green)); yield;
  G.star = [0, 1, 2].map((i) => lab(seastar(8900 + i, { arms: 5, fat: 2.3 + i * 0.25, curl: 0.03 + i * 0.02, thin: 1, detail: 2, spines: 12 + i * 4 }), 'Chocolate chip sea star', FACT.star)); yield;
  G.cushion = [0, 1].map((i) => lab(seastar(8905 + i, { arms: 5, fat: 2.9 + i * 0.2, curl: 0.02, thin: 0.9, detail: 2 }), 'Panamic cushion star', FACT.cushion)); yield;
  G.cups = [0, 1, 2].map((i) => { const hi = tier === 'high' || tier === 'ultra', t = sunCorals(8910 + i, { n: tier === 'low' ? 5 + i * 2 : hi ? 10 + i * 5 : 6 + i * 2, spread: hi ? 0.09 + i * 0.04 : 0.1 + i * 0.03 }); t.solid = false; return lab(t, 'Orange cup coral', FACT.cups); }); yield;
  G.barn = [0, 1].map((i) => { const t = barnacles(8920 + i, { n: tier === 'low' ? 12 : 22 + i * 8, r: 0.28 + i * 0.1 }); t.solid = false; return lab(t, 'Barnacles', FACT.barn); }); yield;
  G.turf = [0, 1, 2, 3].map((i) => { const t = tuft(8930 + i, { h: 0.07 + i * 0.025, depth: tier === 'high' || tier === 'ultra' ? 3 : 2 }); t.solid = false; return lab(t, 'Algal turf', FACT.turf); }); yield;
  G.lettuce = [0, 1, 2].map((i) => { const t = seaLettuce(8940 + i, { n: 3 + i, s: 0.2 + i * 0.05 }); t.solid = false; return lab(t, 'Sea lettuce', FACT.lettuce); }); yield;
  G.fan = [0, 1, 2].map((i) => lab(seaFan(8950 + i, { h: 0.7 + i * 0.25 }), 'Sea fan', FACT.fan)); yield;
  G.crust = [0, 1, 2, 3].map((i) => { const t = encrust(8960 + i, { r: 0.12 + i * 0.04, h: 0.012 + (i % 2) * 0.008, lobes: 0.6, detail: 2, elong: 1 + (i % 3) * 0.3 }); t.solid = false; return lab(t, 'Coralline algae crust', FACT.crust); }); yield;
  // sponges: clusters of small tubes (yellow, purple) and bright encrusting sheets; a slender blue star (names only)
  G.sponge = [0, 1, 2].map((i) => lab(tubeSponges(8980 + i, { n: tier === 'low' ? 2 + (i > 1) : tier === 'medium' ? 2 + (i > 0) : 3 + i, rings: tier === 'low' ? 3 : tier === 'medium' ? 4 : 5 }), 'Tube sponge', null)); yield;
  G.spcrust = [0, 1, 2].map((i) => { const t = encrust(8985 + i, { r: 0.16 + i * 0.05, h: 0.022 + i * 0.008, lobes: 0.7, detail: 2, elong: 1 + i * 0.25 }); t.solid = false; return lab(t, 'Encrusting sponge', null); }); yield;
  G.bstar = [0, 1].map((i) => lab(seastar(8990 + i, { arms: 5, fat: 1.5 + i * 0.2, curl: 0.03, thin: 1, detail: 2 }), 'Blue sea star', null)); yield;
  G.grit = [0, 1].map((i) => { const t = pebblePatch(8970 + i, { n: 16, r: 0.5, size: 0.05 + i * 0.02, flat: 0.5, col: [0.16, 0.15, 0.15], growth: 0.3, mode: 6.2 + i * 0.3 }); t.solid = false; return t; }); yield;
  return G;
}
// Facts shown on screen (FACT): none yet. The drafted ones below were written from search results, and their
// source pages could not be opened from the build environment (docs/FACTS_PENDING.md lists the claimed sources).
// Once a page has been opened and read, move the entry into FACT and list it in docs/SOURCES.md.
const FACT = {};
const PENDING_FACT = {
  pencil: 'This pencil urchin lives around the Galápagos, Cocos and Clipperton; it was once counted as the same species as its mainland relative.',
  green: null,
  star: 'The chocolate chip star of the eastern Pacific is the only species in its genus.',
  cushion: 'The Panamic cushion star lives on shallow rocky bottoms from the Gulf of California to northern Peru.',
  cups: 'Orange cup corals carry no symbiotic algae, so they can grow on shaded rock and in caverns.',
  barn: null,
  turf: 'Sea urchins, fishes and marine iguanas are the important grazers of the shallow rocks here.',
  lettuce: 'Sea lettuce is by far the most abundant seaweed of the shallow Galápagos shore, and grazers find it very palatable.',
  fan: null, crust: null, arch: null, surge: null, rock: null,
};
export const GAL_FACTS = FACT, GAL_PENDING_FACTS = PENDING_FACT;

// ---------------------------------------------------------------- the sites
// Two zones are laid out by this module: the black lava of the Galapagos and the pale granite of the sea lions'
// nursery (zones/pups.js), which has the same stars, urchins and cup corals. A site: key, the zone module's shape
// functions, rock recipes and tints, `mix` (multipliers on the community), and the names of its POIs.
const GRAN = (kind, growth = 1) => ({ r: 'boulder', litho: 'granite', kind, growth });
const PINK = (kind, growth = 1) => ({ r: 'boulder', litho: 'pinkGranite', kind, growth });
const SITES = [
  { KEY: 'galapagos', id: 'gal', galOf: gal.galOf, galLava: gal.galLava, galTurf: gal.galTurf, galShore: gal.galShore, ROCKS, COBBLE, SLAB, BIG, BASALT, ROCK_GROWTH, archTint: [0.5, 0.48, 0.5], archName: 'Lava arch', ledge: 'Lava ledge',
    grit: [[1, 1, 1], [1.2, 1.1, 1.0]], graze: 'iguana-rock', film: true, mix: {} },
  { KEY: 'pups', id: 'pup', galOf: pup.pupsOf, galLava: pup.pupsRock, galTurf: pup.pupsTurf, galShore: pup.pupsShore, ROCK_GROWTH: 0.45, archTint: [1.7, 1.3, 0.98], archName: 'Rock arch', ledge: 'Granite ledge',
    ROCKS: [GRAN('round'), PINK('round'), GRAN('split'), GRAN('facet'), PINK('tafoni'), GRAN('block'), PINK('wedge'), GRAN('tafoni')],
    COBBLE: [{ ...GRAN('round'), detail: 2 }, { ...PINK('round'), detail: 2 }, { ...GRAN('block'), detail: 2 }], SLAB: [GRAN('block', 0.3), PINK('facet', 0.3), GRAN('wedge', 0.3)],
    BIG: [{ r: 'pile', lithos: ['granite', 'pinkGranite'], big: true, growth: 0.9 }, { ...GRAN('split'), big: true }, { ...PINK('round'), big: true }],
    BASALT: [[1.12, 0.86, 0.64], [1.0, 0.82, 0.66], [1.22, 0.9, 0.68], [1.04, 0.9, 0.78], [1.18, 0.78, 0.56]], grit: [[4.2, 3.7, 3.0], [3.6, 3.3, 2.9]], graze: null, film: false,
    mix: { rocks: 1.15, stars: 1.7, sponge: 1.25, cups: 1.15, fans: 1.5, turf: 0.85 } },
];
function site(Z) {
const { KEY, id, galOf, galLava, galTurf, galShore, ROCKS, COBBLE, SLAB, BIG, BASALT, ROCK_GROWTH } = Z;
const recipeOf = (g) => { if (!g._galRc) { g._galRc = community(sub(g)); for (const k in Z.mix) g._galRc[k] *= Z.mix[k]; } return g._galRc; };

function providers(provide) {
  provide(KEY, 'galRock', 8, (seg, k, tier) => gridded(rockJob(tiered(ROCKS[(k + (seg.seed >>> 5)) % ROCKS.length], tier), segSeed(seg, k, 0x7feb352d))), 2);
  provide(KEY, 'galBig', 3, (seg, k, tier) => gridded(rockJob(tiered(BIG[(k + (seg.seed >>> 7)) % BIG.length], tier), segSeed(seg, k, 0x165667b1))), 2);
  provide(KEY, 'galCobble', 6, (seg, k) => rockJob(COBBLE[(k + (seg.seed >>> 11)) % COBBLE.length], segSeed(seg, k, 0x5bd1e995)), 2);
  provide(KEY, 'galSlab', 3, (seg, k, tier) => gridded(rockJob(tiered(SLAB[(k + (seg.seed >>> 9)) % SLAB.length], tier), segSeed(seg, k, 0x61c88647)), SLAB_QY), 2);
  // one arch shape per arch place of the segment (spans and heights from the zone module)
  provide(KEY, 'galArch', 2, (seg, k) => once(() => {
    const a = galOf(seg).arches[k] || galOf(seg).arches[0] || { span: 7, top: 5, seed: seg.seed };
    return lavaArch((a.seed >>> 0) % 100000, { A: a.span / 2, B: a.top, legR: 1.15 + 0.3 * sv(seg, 60 + k), topR: 0.75 + 0.3 * sv(seg, 62 + k) });
  })(), 3);
}

// ---------------------------------------------------------------- plan: set pieces and rocks
const shoreU = (g, pc, x, s) => (x - pc.x(s)) * galShore(g); // lateral offset toward the shore
const PL = planned(function* (ctx) {
  const Y = slice(2.5), out = { rocks: [], sp: new Space(), knolls: [], arches: [], rest: null };
  const g0 = segFor(ctx, ctx.s0 + 32, KEY);
  if (!g0) return out;
  const rng = chunkRng(ctx, 0x6a11), fs = nbFloor(ctx), pc = pathCache(ctx), bk = budgetK(ctx, KEY), rc0 = recipeOf(g0), surf = ctx.surfaceY;
  const rock = (tpl, x, s, sc, sy, follow, embed, extra) => { // seat a rock; null when it breaks the surface or the tube
    const R = upTo(mix3([0, 1, 0], [fs.nx, fs.ny, fs.nz], follow), rng() * TAU), P = [x, fs.at(x, s), s];
    seat(fs, tpl, R, sc, sy, sc, P, null, embed + (tpl.maxY - tpl.minY) * sy * 0.12);
    if (P[1] + tpl.maxY * sy > surf - 1.0 || !clearBox(pc, P[0], P[2], P[1], P[1] + (tpl.maxY - tpl.minY) * sy, tpl.r * sc)) return null;
    const it = { tpl, x: P[0], y: P[1], s: P[2], R, sc, sy, ...extra };
    out.rocks.push(it);
    return it;
  };
  for (const g of ctx.segments) {
    if (g.key !== KEY) continue;
    for (const k of galOf(g).knolls) {
      if (k.s < ctx.s0 || k.s >= ctx.s0 + CHUNK || ctx.weightOf(k.s, KEY) < 0.6) continue;
      if (k.arch) { // the arch: its legs sunk into the bench, boulders heaped at their feet
        const a = k.arch, tpl = pick(rng, poolOf(g, 'galArch', G.arch, 1)), A = tpl.arch.A, R = rotY(a.yaw);
        const lx = R[0] * A, lz = R[6] * A, y = Math.min(fs.at(a.x + lx, a.s - lz), fs.at(a.x - lx, a.s + lz), fs.at(a.x, a.s)) + 0.15;
        if (y + tpl.maxY > surf - 0.8) continue;
        out.arches.push({ tpl, x: a.x, y, s: a.s, R, g, a, lx, lz });
        for (const sg of [-1, 1]) {
          out.sp.add(a.x + sg * lx, a.s - sg * lz, tpl.arch.legR * 1.5);
          for (let q = 0; q < 3; q++) {
            const an = rng() * TAU, d = tpl.arch.legR * (1.1 + 0.7 * rng()), x = a.x + sg * lx + Math.cos(an) * d, s = a.s - sg * lz + Math.sin(an) * d, sc = 0.45 + 0.7 * rng();
            rock(pick(rng, poolOf(g, 'galRock', G.rock, 2)), x, s, sc, sc * (0.6 + 0.4 * rng()), 0.5, 0.06, { g });
          }
        }
        out.sp.add(a.x, a.s, 1.6); // the passage stays open
        continue;
      }
      // a grazing knoll: boulders ring its flanks; the turf on top stays clear for the iguanas
      const top = fs.at(k.x, k.s), n = 14 + ((rng() * 7) | 0), a0 = rng() * TAU;
      for (let q = 0; q < n; q++) {
        if (Y.over()) { yield; Y.reset(); }
        const an = a0 + (q / n) * TAU * 2 + (rng() - 0.5) * 0.5, d = k.r * (q & 1 ? 1.02 + 0.32 * rng() : 0.74 + 0.28 * rng()), x = k.x + Math.cos(an) * d, s = k.s + Math.sin(an) * d;
        const tpl = pick(rng, poolOf(g, 'galRock', G.rock, 2)), sc = 0.55 + 0.75 * rng(), y0 = fs.at(x, s);
        // (no boulder stands more than 0.3 m over the plateau: the grazers must stay in view from the route)
        const sy = Math.min(sc * (0.6 + 0.45 * rng()), Math.max(0.2, (top + 0.3 - y0) / Math.max(0.3, tpl.maxY)));
        const it = rock(tpl, x, s, sc, sy, 0.6, 0.08, { g });
        if (it) out.sp.add(it.x, it.s, tpl.r * sc * 0.85);
      }
      out.sp.add(k.x, k.s, k.r * 0.5);
      out.knolls.push({ k, g, top });
    }
  }
  // outcrops: boulder piles, columnar basalt and pillow mounds on the lava, most on the shore slope
  const nBig = Math.floor((1.5 + rng() * 3) * rc0.big * bk);
  for (let k = 0, n = 0; k < nBig * 5 && n < nBig; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + 4 + rng() * (CHUNK - 8), g = segFor(ctx, s, KEY);
    if (!g || ctx.weightOf(s, KEY) < 0.5) continue;
    const sd = rng() < 0.7 ? galShore(g) : -galShore(g), x = pc.x(s) + sd * (7 + Math.pow(rng(), 1.2) * 30);
    if (galLava(g, x, s) < 0.5) continue;
    const tpl = pick(rng, poolOf(g, 'galBig', G.big, 1)), sc = 1.0 + rng() * 1.1, r = tpl.r * sc * 0.9;
    if (!out.sp.free(x, s, r, 0.5)) continue;
    const it = rock(tpl, x, s, sc, sc * (0.75 + rng() * 0.45), 0.4, 0.08, { g, big: true });
    if (it) { out.sp.add(it.x, it.s, r); n++; }
  }
  // ledges: low cracked slabs stepping the flows (they may lie under the route: their tops stay well below it)
  const nSl = Math.round((6 + rng() * 5) * rc0.rocks * bk);
  for (let k = 0, n = 0; k < nSl * 5 && n < nSl; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + 3 + rng() * (CHUNK - 6), g = segFor(ctx, s, KEY);
    if (!g || ctx.weightOf(s, KEY) < 0.5) continue;
    const x = pc.x(s) + (rng() < 0.5 ? -1 : 1) * Math.pow(rng(), 1.2) * 28;
    if (galLava(g, x, s) < 0.5) continue;
    const tpl = pick(rng, poolOf(g, 'galSlab', G.slab, 1)), sc = 1.4 + rng() * 1.7, r = tpl.r * sc * 0.8;
    if (!out.sp.free(x, s, r, 0.3)) continue;
    const it = rock(tpl, x, s, sc, sc * (0.3 + rng() * 0.3), 0.85, 0.06, { g, slab: true });
    if (!it) continue;
    out.sp.add(it.x, it.s, r); n++;
    // the widest ledge 6-16 m beside the route is where a turtle rests
    const ad = Math.abs(it.x - pc.x(it.s));
    if (ad > 6 && ad < 16 && (!out.rest || sc > out.rest.sc)) out.rest = it;
  }
  // boulders: in clusters on the lava and up the shore slope, a few strays on the sand
  const nR = Math.round((70 + rng() * 30) * rc0.rocks * bk * (ctx.tier === 'low' ? 0.8 : 1)), base = out.rocks.length;
  let cx = 0, cs = 0, left = 0;
  for (let k = 0; k < nR * 5 && out.rocks.length < base + nR; k++) {
    if (Y.over()) { yield; Y.reset(); }
    if (left <= 0) { cs = ctx.s0 + rng() * CHUNK; cx = pc.x(cs) + (rng() < 0.5 ? -1 : 1) * (1.5 + Math.pow(rng(), 1.2) * 34); left = 4 + ((rng() * 8) | 0); }
    left--;
    const s = cs + (rng() - 0.5) * 9, x = cx + (rng() - 0.5) * 9, g = segFor(ctx, s, KEY);
    if (!g) continue;
    const lv = galLava(g, x, s), u = shoreU(g, pc, x, s);
    if (rng() > ctx.weightOf(s, KEY) * (0.12 + 0.88 * lv) * (0.7 + 0.5 * sstep(-10, 30, u))) continue;
    const tpl = pick(rng, poolOf(g, 'galRock', G.rock, 2)), sc = 0.4 + Math.pow(rng(), 1.3) * 1.7, r = tpl.r * sc * 0.85;
    if (!out.sp.free(x, s, r, 0.1)) continue;
    const it = rock(tpl, x, s, sc, sc * (0.65 + rng() * 0.5), 0.6, 0.04, { g });
    if (it) out.sp.add(it.x, it.s, r);
  }
  // heaps beside the route: one big boulder with smaller ones against it every 9-13 m, 4.5-9 m from the path line on
  // alternate sides, so the lens always passes real rock (chain B dresses these most richly: it.near)
  for (let q = 0, nH = Math.round((7 + rng() * 2) * Math.min(1, bk + 0.25) * (ctx.tier === 'low' ? 0.8 : 1)); q < nH; q++) {
    const s0 = ctx.s0 + (q + 0.15 + 0.7 * rng()) * (CHUNK / nH), g = segFor(ctx, s0, KEY);
    if (!g || ctx.weightOf(s0, KEY) < 0.5) continue;
    const sd = (q + (ctx.s0 / CHUNK | 0)) & 1 ? 1 : -1, x0 = pc.x(s0) + sd * (4.4 + rng() * 3.6);
    for (let j = 0, m = 3 + ((rng() * 4) | 0); j < m; j++) {
      if (Y.over()) { yield; Y.reset(); }
      const a = rng() * TAU, d = j ? 0.9 + rng() * 2.3 : 0, x = x0 + Math.cos(a) * d, s = s0 + Math.sin(a) * d;
      const tpl = pick(rng, poolOf(g, 'galRock', G.rock, 2)), sc = j ? 0.5 + rng() * 0.9 : 1.5 + rng() * 1.1, r = tpl.r * sc * 0.85;
      if (!out.sp.free(x, s, r, 0.15)) continue;
      const it = rock(tpl, x, s, sc, sc * (0.7 + rng() * 0.45), 0.5, 0.05, { g, near: true });
      if (it) out.sp.add(it.x, it.s, r);
    }
  }
  return out;
});
function layoutP(ctx) { return presence(ctx, KEY) > 0 ? PL.stage(ctx) : null; }

// The surge line at s: the lateral offset (toward the shore) where the floor comes within 2.6 m of the surface
function surgeU(ctx, fs, pc, g, s) {
  const sd = galShore(g), px = pc.x(s);
  for (let u = 16; u <= 76; u += 2) if (fs.at(px + sd * u, s) > ctx.surfaceY - 2.6) return u;
  return 0;
}

// ---------------------------------------------------------------- chain A: rocks, arch, boulder field, surge line
function* layoutA(ctx) {
  const Y = slice();
  if (presence(ctx, KEY) <= 0) return null;
  const P = PL.get(ctx), bk = budgetK(ctx, KEY), lk = lowK(ctx), pc = pathCache(ctx), fs = nbFloor(ctx), surf = ctx.surfaceY;
  const rng = chunkRng(ctx, 0x6a12), g0 = segFor(ctx, ctx.s0 + 32, KEY);
  if (!g0) return null;
  const rc0 = recipeOf(g0), st = new Batch(MAT.static, 70000 * bk), labels = [], pois = [], extra = [];
  const tint = (g) => { const c = pick(rng, rng() < 0.25 + 0.5 * recipeOf(g).rust ? BASALT : BASALT.slice(0, 4)), k = 0.9 + rng() * 0.2; return [c[0] * k, c[1] * k, c[2] * k]; };
  for (const R0 of P.rocks) {
    if (Y.over()) { yield; Y.reset(); }
    if (put(ctx, st, R0.tpl, R0.x, R0.y, R0.s, R0.R, R0.sc, R0.sy, R0.sc, tint(R0.g || g0), ROCK_GROWTH, 'floor')) R0.item = st.last;
  }
  for (const A0 of P.arches) {
    if (put(ctx, st, A0.tpl, A0.x, A0.y, A0.s, A0.R, 1, 1, 1, Z.archTint, 1, 'floor')) {
      A0.item = st.last; st.last.noLabel = true;
      const B = A0.tpl.arch.B;
      pois.push({ type: id + '-arch', x: A0.x, y: A0.y + B * 0.5, s: A0.s, r: A0.tpl.arch.A, data: { name: Z.archName, yaw: A0.a.yaw, top: A0.y + B + A0.tpl.arch.topR } });
      labels.push([Z.archName, A0.x, A0.y + B + 0.6, A0.s, FACT.arch || undefined]);
    }
  }
  for (const K of P.knolls) {
    const k = K.k;
    if (Z.graze) pois.push({ type: Z.graze, x: k.x, y: K.top, s: k.s, r: k.r * 0.5, data: { name: 'Grazing rock', side: k.side } });
    labels.push(['Algal turf', k.x, K.top + 0.4, k.s, FACT.turf || undefined]);
  }
  if (P.rest) { const it = P.rest; pois.push({ type: id + '-rest', x: it.x, y: it.y + it.tpl.maxY * it.sy, s: it.s, r: it.tpl.r * it.sc * 0.6, data: { name: Z.ledge } }); }
  for (const g of ctx.segments) {
    if (g.key !== KEY) continue;
    for (const c of galOf(g).coves) if (c.s >= ctx.s0 && c.s < ctx.s0 + CHUNK && ctx.weightOf(c.s, KEY) > 0.6) pois.push({ type: id + '-cove', x: c.x, y: Math.min(-2.5, fs.at(c.x, c.s) + 5), s: c.s, r: 6, data: { name: 'Sand cove' } });
  }
  yield;
  // the boulder field: low-poly cobbles and blocks strewn over the flows (denser on the shore slope)
  const sp = new Space(), fld = new Batch(MAT.static, (ctx.tier === 'low' ? 10000 : 18000) * bk); fld.lod = 'mid';
  for (const R0 of P.rocks) sp.add(R0.x, R0.s, R0.tpl.r * R0.sc * 0.85);
  for (const K of P.knolls) sp.add(K.k.x, K.k.s, K.k.r * 0.55);
  for (let k = 0, n = 0, want = Math.round(170 * rc0.rocks * bk * lk); k < want * 3 && n < want; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + rng() * CHUNK, g = segFor(ctx, s, KEY);
    if (!g) continue;
    const x = pc.x(s) + (rng() < 0.5 ? -1 : 1) * (0.5 + Math.pow(rng(), 1.4) * 30), lv = galLava(g, x, s);
    if (rng() > ctx.weightOf(s, KEY) * (0.1 + 0.9 * lv) * (0.6 + 0.5 * sstep(-10, 30, shoreU(g, pc, x, s))) * (0.55 + 0.45 * sstep(-0.2, 0.3, vn3(x / 9, 1.5, s / 9, 93)))) continue;
    const tpl = pick(rng, poolOf(g, 'galCobble', G.cobble, 3)), sc = 0.16 + Math.pow(rng(), 1.6) * 0.46, sy = sc * (0.45 + rng() * 0.45), r = tpl.r * sc * 0.85;
    if (!sp.free(x, s, r, 0.05) || fs.at(x, s) > surf - 0.9) continue;
    const R = upTo(mix3([0, 1, 0], [fs.nx, fs.ny, fs.nz], 0.7), rng() * TAU), Pp = [x, fs.at(x, s), s];
    seat(fs, tpl, R, sc, sy, sc, Pp, null, 0.03 + (tpl.maxY - tpl.minY) * sy * 0.15);
    if (!clearBox(pc, Pp[0], Pp[2], Pp[1], Pp[1] + (tpl.maxY - tpl.minY) * sy, tpl.r * sc)) continue;
    if (put(ctx, fld, tpl, Pp[0], Pp[1], Pp[2], R, sc, sy, sc, tint(g), 0.5)) { sp.add(x, s, r); n++; }
  }
  yield;
  // the surge line: foam under the surface along the shore, bubble curtains driven down where the swell breaks
  const fb = new Builder(), streams = [];
  let near = null;
  const ROWS = 32, DS = CHUNK / ROWS, COL = [[-1.5, 0], [2.5, 1], [8, 0.8], [15, 0]];
  const us = [];
  for (let j = 0; j <= ROWS; j++) {
    const s = ctx.s0 + j * DS, g = segFor(ctx, s, KEY), w = g ? sstep(0.3, 0.7, ctx.weightOf(s, KEY)) : 0, u = g && w > 0 ? surgeU(ctx, fs, pc, g, s) : 0;
    us.push(u);
    const sd = g ? galShore(g) : 1, px = pc.x(s), ph = (s / 1024) * TAU * 23; // (a whole number of beats per 1024 m: no jump at a rebase)
    for (const [du, a] of COL) fb.v(px + sd * ((u || 40) + du), surf - 0.05, -(s - ctx.s0), 0, -1, 0, 1, 1, 1, u ? a * w : 0, ph);
    if (u && w > 0.9 && (!near || u < near.u)) near = { u, s, x: px + sd * (u + 2), sd };
    if (u && j < ROWS && w > 0.5) {
      const nS = ctx.tier === 'low' ? 1 : 2;
      for (let q = 0; q < nS; q++) {
        const uu = u + 0.5 + rng() * 6, ss = s + rng() * DS, x = pc.x(ss) + sd * uu, depth = 0.9 + rng() * 1.3;
        if (fs.at(x, ss) > surf - depth - 0.2) continue;
        streams.push({ x, y: surf - depth, s: ss, n: ctx.tier === 'low' ? 10 : 18, rise: depth, speed: 0.5 + rng() * 0.4, size: 0.022 + rng() * 0.02, wob: 0.12, drift: 0, spread: 1.6 + rng() * 1.4, mea: 0.25 });
      }
    }
  }
  for (let j = 0; j < ROWS; j++) {
    if (!us[j] && !us[j + 1]) continue;
    for (let i = 0; i < COL.length - 1; i++) { const a = j * COL.length + i, b = a + COL.length; fb.t(a, b, a + 1); fb.t(a + 1, b, b + 1); }
  }
  if (fb.I.length) {
    const m = builderMesh(fb, G.foam, null, null);
    if (m) { m.renderOrder = 2; m.frustumCulled = true; extra.push(m); }
  }
  if (streams.length) { const m = bubbleMesh(ctx, streams, rng); if (m) extra.push(m); }
  if (near) {
    const y = fs.at(near.x, near.s);
    pois.push({ type: id + '-shore', x: near.x, y, s: near.s, r: 4, data: { name: 'Surge zone', side: near.sd } });
    labels.push(['Surge zone', near.x, surf - 0.8, near.s, FACT.surge || undefined]);
  }
  return { batches: [st, fld], extra, labels, pois };
}

// ---------------------------------------------------------------- chain B: life on the rocks and the floor
function* layoutB(ctx) {
  const Y = slice();
  if (presence(ctx, KEY) <= 0) return null;
  const P = PL.get(ctx), bk = budgetK(ctx, KEY), lk = lowK(ctx), pc = pathCache(ctx), fs = nbFloor(ctx), surf = ctx.surfaceY;
  const rng = chunkRng(ctx, 0x6a13), g0 = segFor(ctx, ctx.s0 + 32, KEY);
  if (!g0) return null;
  const rc0 = recipeOf(g0);
  // (medium: about 60% of the small life, and only on rocks within 20 m of the route; the full dressing made
  // this the heaviest zone of its tier, 260k triangles a chunk against the reef's 200k)
  const mk = ctx.tier === 'medium' ? 0.6 : 1;
  const st = new Batch(MAT.static, 60000 * bk * lk); st.lod = 'near';
  const an = new Batch(NB3.mat.anem, 44000 * bk * lk); an.lod = 'near'; an.soft = true;
  const sw = new Batch(MAT.sway, 40000 * bk * lk); sw.lod = 'mid'; sw.soft = true;
  const pk = Math.abs((ctx.s0 / 64) | 0);
  const pen = [new IBatch(G.pencil[pk % 3], MAT.static, 150, 'near')], grn = [new IBatch(G.green[pk % 2], MAT.static, 220, 'near')];
  const PENCIL = [[1, 1, 1], [1.15, 0.95, 0.9], [0.85, 0.9, 1.0]], GREEN = [[1, 1, 1], [0.85, 1.1, 0.8], [1.1, 1.0, 0.7]];
  const CHOC = [[0.95, 0.72, 0.4], [0.85, 0.6, 0.32], [1.0, 0.8, 0.5]], CUSH = [[1.0, 0.26, 0.12], [0.95, 0.16, 0.14], [1.0, 0.42, 0.16]];
  const CRUST = [L(0xd890a8), L(0xc07090), L(0xb06a9a), L(0xe0a0b0)], CUP = [[1, 1, 1], [1.1, 0.8, 0.6], [0.95, 1.05, 0.7]];
  const GTURF = [[0.3, 0.72, 0.2], [0.42, 0.8, 0.22], [0.24, 0.6, 0.26]], RTURF = [[0.75, 0.2, 0.26], [0.62, 0.16, 0.3], [0.8, 0.3, 0.24]];
  const FAN = [[1.0, 0.72, 0.15], [0.98, 0.5, 0.16], [0.85, 0.3, 0.45]];
  const SPONGE = [L(0xf5b81e), L(0xf07a1c), L(0x9a55e0), L(0xe23d6a)], TUBE = [L(0xf7c62a), L(0xa060e8), L(0xf5d84a)], BLUE = [[0.16, 0.34, 1.0], [0.2, 0.45, 0.95]];
  const urchinAt = (x, y, s, n, sup, green) => {
    const ib = green ? grn[0] : pen[0], t = ib.tpl, sc = green ? 0.022 + rng() * 0.01 : 0.03 + rng() * 0.014;
    const R = upTo(mix3([0, 1, 0], n, 0.85), rng() * TAU), Pp = [x, y, s];
    if (sup === 'floor') seat(fs, t, R, sc, sc, sc, Pp, null, 0.01);
    else if (!seatOnItem(sup.item, ctx.s0, t, R, sc, Pp, 0.01) || !grips(sup.item, ctx.s0, t, R, sc, sc, sc, Pp)) return false;
    return iput(ctx, ib, Pp[0], Pp[1], Pp[2], R, sc, sc * (0.9 + rng() * 0.2), sc, pick(rng, green ? GREEN : PENCIL), sup);
  };
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  // dress the rocks: turf and lettuce on sunlit tops (the shallower, the greener), crusts, barnacles toward the
  // surface, cup corals on shaded flanks, urchins wedged in, stars
  for (const R0 of P.rocks) {
    if (!R0.item || ((lk < 1 || mk < 1) && !R0.big && !R0.near && Math.abs(R0.x - pc.x(R0.s)) > (lk < 1 ? 12 : 20))) continue; // (low, medium: only the rocks near the route)
    if (Y.over()) { yield; Y.reset(); }
    const g = R0.g || g0, rc = recipeOf(g), depth = surf - R0.y, lit = sstep(13, 5, depth);
    const up = shuffle(itemSpots(R0.item, ctx, 40, 0.55)), side = shuffle(itemSpots(R0.item, ctx, 40, -0.3, (q) => q.n[1] < 0.45));
    // (life covers the rock: about twice as much on the heaps beside the route, which the lens passes at 4-9 m)
    const size = R0.big ? 2.4 : R0.slab ? 1.6 : 0.6 + R0.sc, nOn = Math.round((5 + rng() * 7) * size * (lk < 1 ? 0.42 : mk) * (R0.near ? (lk < 1 ? 1.5 : 2.2) : 1));
    const ds = 1 + 0.3 * Math.max(0, R0.sc - 1); // bigger sheets and tufts on bigger boulders
    let iu = 0, is = 0;
    for (let k = 0; k < nOn; k++) {
      if (Y.over()) { yield; Y.reset(); }
      const u = rng();
      if (u < 0.24 && iu < up.length) { // algal turf or sea lettuce on the top
        const p = up[iu++];
        if (rng() > rc.turf * (0.35 + 0.65 * lit)) continue;
        const red = rng() < rc.red, let_ = !red && rng() < 0.2, tpl = pick(rng, let_ ? G.lettuce : G.turf), sc = let_ ? 0.7 + rng() * 0.5 : (1.4 + rng() * 1.8) * ds;
        const R = upTo(mix3([0, 1, 0], p.n, 0.9), rng() * TAU), Pp = [p.x, p.y, p.s];
        if (seatOnItem(R0.item, ctx.s0, tpl, R, sc, Pp, 0.012) && grips(R0.item, ctx.s0, tpl, R, sc, sc, sc, Pp) && clearBox(pc, Pp[0], Pp[2], Pp[1], Pp[1] + 0.3, 0.3, SOFT)) put(ctx, sw, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, pick(rng, red ? RTURF : GTURF), let_ ? 1 : 0.5, { item: R0.item });
      } else if (u < 0.44 && (iu < up.length || is < side.length)) { // pink coralline crust, or a bright sheet of encrusting sponge (top or flank)
        const sp = rng() < 0.55 * rc.sponge, p = sp && is < side.length && rng() < 0.6 ? side[is++] : iu < up.length ? up[iu++] : null;
        if (!p || (!sp && p.n[1] < 0.8)) continue;
        const tpl = pick(rng, sp ? G.spcrust : G.crust), sc = (sp ? 1.0 + rng() * 1.2 : 1.0 + rng() * 1.4) * ds, R = upTo(mix3([0, 1, 0], p.n, 0.9), rng() * TAU), at = [p.x, p.y, p.s], sy = sc * (0.6 + rng() * 0.6);
        const ok = p.n[1] > 0.8 ? seatOnItem(R0.item, ctx.s0, tpl, R, sc, at, 0.008) : pressOn(R0.item, ctx.s0, tpl, R, sc, at, p.n, 0.01);
        if (ok && grips(R0.item, ctx.s0, tpl, R, sc, sy, sc, at)) put(ctx, st, tpl, at[0], at[1], at[2], R, sc, sy, sc, pick(rng, sp ? SPONGE : CRUST), sp ? 0 : 0.2, { item: R0.item });
      } else if (u < 0.64 && is < side.length) { // orange cup corals carpeting a shaded flank (two or three clusters side by side); barnacles instead near the surface
        const shallow = depth < 5.5 && rng() < rc.barn * 0.6;
        if (!shallow && rng() > rc.cups) continue;
        for (let q = 0, m = shallow ? 1 : 1 + ((rng() * 2.4) | 0); q < m && is < side.length; q++) {
          const p = side[is++], tpl = pick(rng, shallow ? G.barn : G.cups), sc = shallow ? 0.8 + rng() * 0.7 : (1.4 + rng() * 1.4) * ds, R = upTo(p.n, rng() * TAU);
          const at = [p.x, p.y, p.s], ok = pressOn(R0.item, ctx.s0, tpl, R, sc, at, p.n, 0.012) && grips(R0.item, ctx.s0, tpl, R, sc, sc, sc, at);
          if (ok) put(ctx, shallow ? st : an, tpl, at[0], at[1], at[2], R, sc, sc, sc, shallow ? [0.95, 0.93, 0.88] : pick(rng, CUP), shallow ? 0.3 : 0, { item: R0.item });
        }
      } else if (u < 0.75) { // a sea star on a flank or the top: red cushion stars, chocolate chip stars, a slender blue star
        const p = rng() < 0.5 && is < side.length ? side[is++] : iu < up.length ? up[iu++] : null;
        if (!p || rng() > rc.stars * 0.8) continue;
        const v = rng(), cush = v < 0.4, blue = v > 0.78, tpl = pick(rng, blue ? G.bstar : cush ? G.cushion : G.star), sc = cush ? 0.17 + rng() * 0.09 : 0.14 + rng() * 0.1, R = upTo(p.n, rng() * TAU), at = [p.x, p.y, p.s];
        if (pressOn(R0.item, ctx.s0, tpl, R, sc, at, p.n, cush ? 0.028 : 0.012) && grips(R0.item, ctx.s0, tpl, R, sc, sc, sc, at)) put(ctx, st, tpl, at[0], at[1], at[2], R, sc, sc, sc, pick(rng, blue ? BLUE : cush ? CUSH : CHOC), 1, { item: R0.item });
      } else if (u < 0.85 && iu < up.length) { // urchins on the top: pencil urchins singly, green urchins in twos and threes
        const p = up[iu++];
        if (rng() > rc.urchins * 0.5) continue;
        const green = rng() < 0.45;
        for (let q = 0, m = green ? 1 + ((rng() * 3) | 0) : 1; q < m; q++) urchinAt(p.x + (rng() - 0.5) * 0.25, p.y, p.s + (rng() - 0.5) * 0.25, p.n, { item: R0.item }, green);
      } else if (u < 0.93 && iu < up.length) { // a cluster of small tube sponges, yellow or purple
        const p = up[iu++];
        if (rng() > rc.sponge * 0.7) continue;
        const tpl = pick(rng, G.sponge), sc = 0.34 + rng() * 0.36, R = upTo(mix3([0, 1, 0], p.n, 0.6), rng() * TAU), Pp = [p.x, p.y, p.s];
        if (seatOnItem(R0.item, ctx.s0, tpl, R, sc, Pp, 0.02) && grips(R0.item, ctx.s0, tpl, R, sc, sc, sc, Pp) && clearBox(pc, Pp[0], Pp[2], Pp[1], Pp[1] + tpl.maxY * sc, tpl.r * sc, SOFT)) put(ctx, st, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, pick(rng, TUBE), 0, { item: R0.item });
      } else if (iu < up.length && depth > 5 && rng() < rc.fans * 0.6) { // a gold or red sea fan on a deeper rock
        const p = up[iu++], tpl = pick(rng, G.fan), sc = 0.6 + rng() * 0.7, R = upTo(mix3([0, 1, 0], p.n, 0.4), rng() * TAU), Pp = [p.x, p.y, p.s];
        if (seatOnItem(R0.item, ctx.s0, tpl, R, sc, Pp, 0.03) && grips(R0.item, ctx.s0, tpl, R, sc, sc, sc, Pp) && clearBox(pc, Pp[0], Pp[2], Pp[1], Pp[1] + tpl.maxY * sc, tpl.r * sc, SOFT)) put(ctx, sw, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, pick(rng, FAN), 1, { item: R0.item });
      }
    }
  }
  yield;
  // the arch: cup corals crowd its shaded underside and legs
  for (const A0 of P.arches) {
    if (!A0.item) continue;
    const spots = shuffle(itemSpots(A0.item, ctx, 110, -0.95, (q) => q.n[1] < 0.2 && q.y > A0.y + 0.4));
    for (let k = 0, n = Math.round(48 * lk * mk); k < spots.length && n > 0; k++) {
      if (Y.over()) { yield; Y.reset(); }
      const p = spots[k], tpl = pick(rng, G.cups), sc = 1.0 + rng() * 1.2, R = upTo(p.n, rng() * TAU), at = [p.x, p.y, p.s];
      if (pressOn(A0.item, ctx.s0, tpl, R, sc, at, p.n, 0.012) && grips(A0.item, ctx.s0, tpl, R, sc, sc, sc, at) && put(ctx, an, tpl, at[0], at[1], at[2], R, sc, sc, sc, pick(rng, CUP), 0, { item: A0.item })) n--;
    }
  }
  // the grazing knolls: a lawn of green and red turf with sea lettuce on the plateau (what the iguanas come for)
  for (const K of P.knolls) {
    const k = K.k, g = K.g, rc = recipeOf(g), n = Math.round((70 + 40 * rng()) * rc.turf * lk * mk);
    for (let q = 0; q < n; q++) {
      if (Y.over()) { yield; Y.reset(); }
      const a = rng() * TAU, d = Math.sqrt(rng()) * k.r * 0.7, x = k.x + Math.cos(a) * d, s = k.s + Math.sin(a) * d, y0 = fs.at(x, s);
      if (y0 < K.top - 0.7) continue;
      const tf = galTurf(g, x, s), red = tf < -0.2 || (tf < 0.2 && rng() < rc.red), let_ = !red && rng() < 0.3, tpl = pick(rng, let_ ? G.lettuce : G.turf), sc = let_ ? 0.8 + rng() * 0.9 : 1.2 + rng() * 1.6;
      const R = upTo(mix3([0, 1, 0], [fs.nx, fs.ny, fs.nz], 0.9), rng() * TAU), Pp = [x, y0, s];
      seat(fs, tpl, R, sc, sc, sc, Pp, null, 0.012);
      put(ctx, sw, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, pick(rng, red ? RTURF : GTURF), let_ ? 1 : 0.5);
    }
  }
  yield;
  // the floor between: urchins in the cracks of the flows, stars, turf up the shore slope, grit on the sand
  const sp = new Space();
  for (const R0 of P.rocks) sp.add(R0.x, R0.s, R0.tpl.r * R0.sc * 0.85);
  const nF = Math.round((lk < 1 ? 205 : 450) * bk * lk * mk);
  for (let k = 0; k < nF * 2 && k < 1100; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + rng() * CHUNK, g = segFor(ctx, s, KEY);
    if (!g || rng() > ctx.weightOf(s, KEY)) continue;
    // (two in three within 11 m of the route: the lava the lens passes over is where the colour has to be)
    const rc = recipeOf(g), x = pc.x(s) + (rng() < 0.5 ? -1 : 1) * (rng() < 0.66 ? 0.8 + rng() * 10 : Math.pow(rng(), 1.3) * 30), y0 = fs.at(x, s);
    if (y0 > surf - 0.7) continue;
    const n = [fs.nx, fs.ny, fs.nz], lv = galLava(g, x, s), u = rng(), depth = surf - y0;
    if (lv > 0.5 && u < 0.13 * rc.urchins) {
      if (!sp.free(x, s, 0.35)) continue;
      const green = rng() < 0.5;
      for (let q = 0, m = green ? 2 + ((rng() * 4) | 0) : 1 + ((rng() * 2) | 0); q < m; q++) { const a = rng() * TAU, d = rng() * 0.4; urchinAt(x + Math.cos(a) * d, y0, s + Math.sin(a) * d, n, 'floor', green); }
      sp.add(x, s, 0.35);
      continue;
    }
    const tfv = lv > 0.5 ? Math.min(1, Math.abs(galTurf(g, x, s)) + 0.3) : 0, v = rng();
    const e = lv <= 0.5 ? (lv < 0.3 && depth > 4 && u < 0.18 ? { t: G.grit, sc: [0.8, 1.6], b: st, col: Z.grit, fa: 1 } : null)
      : u < 0.2 ? (v < 0.4 ? { t: G.cushion, sc: [0.17, 0.26], b: st, col: CUSH, fa: 1 } : v < 0.8 ? { t: G.star, sc: [0.14, 0.24], b: st, col: CHOC, fa: 1 } : { t: G.bstar, sc: [0.14, 0.22], b: st, col: BLUE, fa: 1 })
        : u < 0.2 + 0.3 * tfv ? { t: v < 0.2 ? G.lettuce : G.turf, sc: v < 0.2 ? [0.7, 1.2] : [1.3, 3.0], b: sw, col: galTurf(g, x, s) < 0 || v > 0.85 ? RTURF : GTURF, fa: 0.6 }
          : u < 0.6 ? { t: G.crust, sc: [1.1, 2.6], b: st, col: CRUST, fa: 0.2 }
            : u < 0.72 ? { t: G.spcrust, sc: [0.9, 1.8], b: st, col: SPONGE, fa: 0 }
              : u < 0.83 ? { t: G.cups, sc: [1.4, 2.6], b: an, col: CUP, fa: 0 }
                : u < 0.93 ? { t: G.sponge, sc: [0.4, 0.8], b: st, col: TUBE, fa: 0 }
                  : depth > 5 ? { t: G.fan, sc: [0.6, 1.2], b: sw, col: FAN, fa: 1, abs: true } : null;
    if (!e) continue;
    const tpl = pick(rng, e.t), sc = rr(rng, e.sc[0], e.sc[1]), r = (tpl.nbR || tpl.r) * sc;
    if (!sp.free(x, s, r * 0.8, 0.03)) continue;
    const R = upTo(mix3([0, 1, 0], n, 0.9), rng() * TAU), Pp = [x, y0, s];
    seat(fs, tpl, R, sc, sc, sc, Pp, null, e.t === G.cushion ? 0.022 : 0.01);
    if (!clearBox(pc, Pp[0], Pp[2], Pp[1], Pp[1] + (tpl.maxY - tpl.minY) * sc, r, SOFT)) continue;
    if (put(ctx, e.b, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, pick(rng, e.col), e.abs ? e.fa : e.fa * sc)) sp.add(x, s, r * 0.8);
  }
  // films on the flows: green on the shore slope, pink coralline lower down
  const dec = new Builder();
  for (let k = 0; k < (Z.film ? 30 : 12) * bk; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + rng() * CHUNK, g = segFor(ctx, s, KEY);
    if (!g) continue;
    const x = pc.x(s) + (rng() - 0.5) * 2 * Math.pow(rng(), 1.1) * 34, r = 1.5 + rng() * 3.5;
    if (galLava(g, x, s) < 0.6) continue;
    const tf = galTurf(g, x, s);
    decalDisc(dec, fs, ctx, x, s, r, r * (0.5 + rng() * 0.5), rng() * TAU, tf > 0.15 ? pick(rng, [[0.1, 0.24, 0.07], [0.14, 0.28, 0.08]]) : tf < -0.15 ? [0.3, 0.09, 0.1] : pick(rng, [[0.27, 0.14, 0.2], [0.23, 0.12, 0.19]]), 3, 0.5, 5, 18); // (a dull mauve: as a bright pink these films read as plastic sheets)
  }
  const extra = [], dm = dec.vc ? builderMesh(dec, NBMAT.decal, null, 'mid') : null;
  if (dm) { dm.renderOrder = 1; extra.push(dm); }
  return { batches: [st, an, sw, ...pen, ...grn], extra };
}
return { id, providers, layoutP, layoutA, layoutB };
}

export function register(terrain, env) {
  initNB2Materials(); initNB3Materials();
  if (!G.foam) G.foam = foamMaterial();
  unit('galapagos', () => initGal(env.tier));
  for (const Z of SITES) {
    const L0 = site(Z);
    L0.providers(provide);
    stagedNB2(L0.layoutP, 8).forEach((p, i) => terrain.populators.push(statWrap(L0.id + 'P' + i, p)));
    addStaged(terrain, L0.id + 'A', L0.layoutA, 48);
    addStaged(terrain, L0.id + 'B', L0.layoutB, 56);
  }
}
