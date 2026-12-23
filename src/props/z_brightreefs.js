// The coral of the brighter reef zones: each is the Coral Reef's own layout (reef.js layoutReefKind) with its own
// communities, colours, cover and showpieces. A colony kind's colours can be replaced per community (tints), written as
// the corals look in air, like every reef palette: reef.js grades them for the water.
//   parrotreef   candy-coloured branching corals packed on low spurs, anemones along the route
//   butterflylagoon  staghorn thickets in lilac, blue and gold and tiers of table coral, between lanes of white sand
//   dolphinbay   islands of small coral heads on white sand (zones/dolphinbay.js bayPatch), sand-flat life between them
import { Batch, Builder, TAU, presence, budgetK, tierK, reefK, floorSampler, staged, poi } from './core.js';
import { MAT } from './materials.js';
import { layoutReefKind, layoutReefMicroKind, reefTint, spurs, specs, REEF } from './reef.js';
import { putFloor, tintFrom, pickW, microSteps, clusterer, steps } from './scatter.js';
import { sandSpecs } from './sandflat.js';
import { mulberry32, noise2 } from '../noise.js';
import { statWrap } from './nb_common.js';
import { bayPatch } from '../zones/dolphinbay.js';
import { lagoonGarden } from '../zones/butterflylagoon.js';
import { passCover, passHalf } from '../zones/grouperpass.js';
import { anemoneFree } from './nb3_anemone.js';

// ---------------------------------------------------------------- Dolphin Playground
const BAY = {
  key: 'dolphinbay', thr: -9, arches: false, rows: 1.5, shows: ['bommie'],
  cover: (x, s) => bayPatch(x, s),
  comms: [
    { name: 'finger-coral heads', w: { stag: 3, finger: 3, boulder: 2 }, rows: 1.2, tint: [1.04, 1.0, 0.96], kn: { branchy: 2, massive: 2 } },
    { name: 'table and lettuce heads', w: { table: 3, plateC: 2, lettuce: 3 }, rows: 1.1, tint: [1.02, 1.0, 1.0], kn: { plating: 2, mixed: 1 } },
    { name: 'mixed heads', w: { soft: 3, fan: 2, brain: 2, tubeSp: 2 }, rows: 1.1, tint: [1.02, 0.98, 1.02], kn: { mixed: 2, massive: 1 } },
  ],
  patches: [
    { name: 'bommies', w: { brain: 2.5, boulder: 2, anem: 2.5 }, kn: { massive: 4 }, rows: 1.2 },
    { name: 'garden', w: { soft: 4, leather: 2, anem: 3, tubeSp: 2 }, kn: { mixed: 2, massive: 1 } },
    { name: 'thicket', w: { stag: 5, finger: 2 }, kn: { branchy: 4 } },
  ],
};
// what lies on the open sand: shells, sand dollars, stars, cucumbers, sprigs of grass; garden-eel burrows
const layoutSand = (key) => (ctx) => {
  if (presence(ctx, key) <= 0) return null;
  const S = sandSpecs(), rng = mulberry32((ctx.s0 * 2654435761) ^ 0x7d3), fs = floorSampler(ctx), bk = budgetK(ctx, key), tk = tierK(ctx);
  const st = new Batch(MAT.static, 46000 * bk * tk, 'near'), sw = new Batch(MAT.sway, 12000 * bk * tk, 'near');
  const more = microSteps(ctx, fs, st, rng, key, S.micro.filter((e) => e.spec !== S.algae), 230, 30, 20), nextP = clusterer(ctx, rng, 0, 26, 1.2);
  more.push(...steps(Math.round(70 * tk), 24, () => {
    const p = nextP();
    if (!p || rng() > ctx.weightOf(p.s, key) * 0.6) return;
    const e = pickW(rng, S.soft);
    putFloor(ctx, fs, sw, e.spec, p.x, p.s, rng, 0.9);
  }));
  return { batches: [st, sw], more };
};

// the reef's framework (knolls and pavement) takes a zone's own soft tints too, so the ground is not all one brown
const pastel = (pal) => { const t = tintFrom(pal, 0.08), o = { knollLo: t, pave: t }; for (const f of ['branchy', 'plating', 'massive', 'mixed']) o['knoll_' + f] = t; return o; };

// ---- cushions (free: a test for room among another layer's things): palm-sized to bucket-sized branching corals (cauliflower corals, young staghorns), pale at the tips,
// growing in patches of one colour all over the reef beside the route
const CUSHIONS = { m: ['poci', 'cory', 'stag', 'poci', 'turb', 'digit', 'cactus'], lo: 0.6 };
function cushion(seed) {
  const b = new Builder(), rng = mulberry32(seed * 977 + 5), n = 15 + Math.floor(rng() * 7), W = 0.4 + 0.12 * rng(), H = 0.42 + 0.2 * rng(), fat = 0.8 + 0.5 * rng();
  for (let k = 0; k < n; k++) {
    // branches fan out from the middle over a dome (golden-angle spacing, jittered)
    const e = Math.acos(1 - (k + 0.5) / n * 0.86), a = k * 2.39996 + rng() * 0.5, d = [Math.sin(e) * Math.cos(a), Math.cos(e), Math.sin(e) * Math.sin(a)], L = 0.86 + 0.28 * rng();
    const p0 = [d[0] * W * 0.25, 0, d[2] * W * 0.25], p1 = [d[0] * W * L, Math.max(0.07, d[1] * H * L), d[2] * W * L];
    b.tube([p0, p1], [0.05 * fat, 0.062 * fat], 4, (v, an, x, y, z, o) => { const q = 0.48 + 0.56 * v; o[3] = o[4] = o[5] = q; o[7] = 2; }, { tip: true });
    // (the growing tip is pale)
    const i = b.vc - 1; b.C[i * 3] = b.C[i * 3 + 1] = b.C[i * 3 + 2] = 1.5; b.P[i * 3] += d[0] * 0.03; b.P[i * 3 + 1] += d[1] * 0.03; b.P[i * 3 + 2] += d[2] * 0.03;
  }
  const t = b.build(); t.solid = false; t.label = 'Cauliflower coral'; t.scan = CUSHIONS; return t;
}
const CUSH = []; // (made one per step, by the first chunk that needs them)
// pal: colours; per: patches per chunk at full budget; reach: metres to the sides
const layoutCushions = (key, seed, pal, per, reach, thr = -9, cover = null, free = null) => (ctx) => {
  if (presence(ctx, key) <= 0) return null;
  const rng = mulberry32((ctx.s0 * 2654435761) ^ seed), fs = floorSampler(ctx), tk = reefK(ctx), C = CUSH, st = new Batch(MAT.static, 90000 * budgetK(ctx, key) * tk, 'mid');
  const more = steps(Math.round(per * tk), 2, () => {
    const s0 = ctx.s0 + rng() * 64, x0 = ctx.pathX(s0) + (rng() < 0.5 ? -1 : 1) * reach * Math.pow(rng(), 1.3), n = 4 + Math.floor(rng() * 7), c = pal[Math.floor(rng() * pal.length)], tpl = C[Math.floor(rng() * C.length)], R = 0.5 + 0.8 * rng(), big = 0.7 + 0.7 * rng();
    if (rng() > ctx.weightOf(s0, key) || spurs(x0, s0) < thr || (cover && rng() > cover(x0, s0))) return;
    const spec = { tpl, scale: [0.3, 0.8], follow: 0.75, embed: true, tint: reefTint([c], 0.1) };
    for (let k = 0; k < n; k++) { const a = rng() * TAU, r = R * Math.sqrt(rng()), x = x0 + Math.cos(a) * r, s = s0 + Math.sin(a) * r; if (!free || free(ctx, x, s, 0.3 * big)) putFloor(ctx, fs, st, spec, x, s, rng, big); }
  });
  for (let k = C.length + 1; k <= 8; k++) more.unshift(() => { if (C.length < 8) C.push(cushion(C.length + 1)); });
  return { batches: [st], more };
};

// ---------------------------------------------------------------- Parrotfish Parade
// bright pinks, lilacs, limes and blues: Pocillopora, Acropora tips and fire corals of a sunlit reef top
const ANEMC = [[1.1, 0.4, 0.66], [0.72, 0.42, 1.1], [0.55, 1.0, 0.36], [1.12, 0.62, 0.24], [0.36, 0.86, 0.86], [1.1, 0.9, 0.36], [1.02, 0.3, 0.3]];
const REEFC = [[0.98, 0.5, 0.6], [0.7, 0.52, 0.95], [0.72, 0.86, 0.42], [1.02, 0.74, 0.36], [0.5, 0.66, 0.98], [1.0, 0.6, 0.42]];
const CANDY = [[1.05, 0.42, 0.62], [0.78, 0.5, 1.05], [0.62, 0.95, 0.42], [1.1, 0.8, 0.3], [0.5, 0.72, 1.1], [1.08, 0.56, 0.36], [1.0, 0.66, 0.86]];
const candy = { stag: reefTint(CANDY, 0.16), finger: reefTint(CANDY, 0.16), lettuce: reefTint([[1.02, 0.5, 0.5], [0.72, 0.95, 0.36], [0.9, 0.6, 1.0]], 0.15), plateC: reefTint([[0.98, 0.52, 0.56], [0.66, 0.8, 1.0], [1.0, 0.8, 0.36]], 0.15),
  ...pastel([[1.12, 0.8, 1.12], [0.9, 0.88, 1.4], [0.84, 1.16, 0.92], [1.14, 1.06, 0.82], [0.74, 1.02, 1.36]]),
  table: reefTint([[0.9, 0.62, 0.98], [0.62, 0.92, 0.6], [1.0, 0.7, 0.5], [0.6, 0.74, 1.05]], 0.14), brain: reefTint([[0.72, 0.95, 0.4], [1.02, 0.8, 0.4], [0.95, 0.56, 0.6]], 0.14) };
const PARROT = {
  key: 'parrotreef', thr: -0.42, arches: false, rows: 1.0, shows: ['bommie', 'tables', 'bommie', 'fans'],
  comms: [
    { name: 'candy thicket', w: { stag: 6, finger: 4, elkhorn: 1.5 }, rows: 1.15, tint: [1.04, 1.0, 1.0], kn: { branchy: 3, mixed: 1 }, tints: candy },
    { name: 'plates and lettuce', w: { plateC: 4, lettuce: 4, table: 3 }, rows: 1.1, tint: [1.04, 1.0, 0.98], kn: { plating: 3, mixed: 1 }, tints: candy },
    { name: 'bouquet', w: { soft: 4, anem: 3, brain: 2.5, vase: 2, tubeSp: 2 }, rows: 1.1, tint: [1.04, 0.98, 1.02], kn: { mixed: 2, branchy: 1 }, tints: candy },
  ],
  patches: [
    { name: 'thicket', w: { stag: 5, finger: 3 }, kn: { branchy: 4 } },
    { name: 'heads', w: { brain: 3, boulder: 2, anem: 2.5 }, kn: { massive: 4 }, rows: 1.2 },
    { name: 'garden', w: { soft: 4, leather: 2, anem: 3, tubeSp: 2, vase: 1.5 }, kn: { mixed: 3 } },
    { name: 'fans', w: { fan: 4, whip: 2, soft: 3 }, kn: { mixed: 2, plating: 1 } },
  ],
};
// Host anemones beside the route, a bouquet every 11-19 m, each a POI: a clownfish family moves in (director.js)
const HOSTS = ['clownfish', 'pinkSkunkClown', 'tomatoClown', 'clarkClown'];
const layoutHosts = (key, seed) => (ctx) => {
  if (presence(ctx, key) <= 0) return null;
  const rng = mulberry32((ctx.s0 * 2654435761) ^ seed), fs = floorSampler(ctx), sw = new Batch(MAT.sway, 14000 * budgetK(ctx, key), 'mid'), more = [];
  for (let s = ctx.s0 + rng() * 9; s < ctx.s1; s += 11 + rng() * 8) more.push(() => {
    if (rng() > ctx.weightOf(s, key)) return;
    const side = rng() < 0.5 ? -1 : 1, x = ctx.pathX(s) + side * (1.6 + rng() * 2.6), n = 2 + Math.floor(rng() * 3);
    let r = 0;
    for (let k = 0; k < n; k++) {
      const a = rng() * 6.283, d = k ? 0.35 + rng() * 0.35 : 0;
      if (putFloor(ctx, fs, sw, REEF.anem, x + Math.cos(a) * d, s + Math.sin(a) * d, rng, 1.35)) r = Math.max(r, d + 0.3);
    }
    if (r) poi(ctx, 'anemone', x, fs.at(x, s) + 0.25, s, r, { clown: HOSTS[Math.floor(rng() * HOSTS.length)], cd: 4 });
  });
  return { batches: [sw], more };
};

// ---------------------------------------------------------------- Butterflyfish Lagoon
const LAGOON = [[0.72, 0.6, 1.1], [0.5, 0.74, 1.12], [1.08, 0.82, 0.4], [1.05, 0.62, 0.72], [0.96, 0.92, 0.7]];
const lagoon = { stag: reefTint(LAGOON, 0.14), elkhorn: reefTint([[1.08, 0.8, 0.4], [1.02, 0.9, 0.62]], 0.12), finger: reefTint(LAGOON, 0.14), plateC: reefTint([[1.0, 0.78, 0.44], [0.72, 0.68, 1.05], [0.7, 0.95, 0.6]], 0.14),
  table: reefTint([[1.02, 0.82, 0.5], [0.76, 0.7, 1.08], [0.62, 0.86, 1.0], [0.98, 0.66, 0.7]], 0.12), brain: reefTint([[1.02, 0.86, 0.5], [0.8, 0.95, 0.5]], 0.12),
  ...pastel([[1.1, 1.02, 0.86], [0.92, 0.92, 1.3], [0.86, 1.1, 1.06], [1.12, 0.86, 1.0]]) };
const LAG = {
  key: 'butterflylagoon', thr: -9, arches: false, rows: 1.15, shows: ['tables', 'tables', 'bommie', 'fans'],
  cover: (x, s) => lagoonGarden(x, s),
  comms: [
    { name: 'staghorn lagoon', w: { stag: 7, table: 2, elkhorn: 2 }, rows: 1.15, tint: [1.03, 1.0, 1.0], kn: { branchy: 4, mixed: 1 }, tints: lagoon },
    { name: 'table terraces', w: { table: 6, stag: 3, plateC: 2 }, rows: 1.1, tint: [1.03, 1.0, 0.98], kn: { plating: 3, branchy: 1 }, tints: lagoon },
    { name: 'lagoon garden', w: { stag: 3, soft: 3, brain: 2, anem: 2, fan: 1.5 }, rows: 1.05, tint: [1.03, 0.99, 1.0], kn: { mixed: 2, massive: 1 }, tints: lagoon },
  ],
  patches: [
    { name: 'thicket', w: { stag: 6, finger: 1.5 }, kn: { branchy: 4 } },
    { name: 'tables', w: { table: 5, plateC: 2 }, kn: { plating: 4 } },
    { name: 'heads', w: { brain: 3, boulder: 2, anem: 2 }, kn: { massive: 4 }, rows: 1.2 },
  ],
};

// Grouper Gathering: the slopes and terraces of a pass, carpeted with small plating and bushy corals; in the channel
// between them only scattered heads on current-swept rubble and sand
const PASSC = [[0.92, 0.55, 1.12], [1.15, 0.62, 0.34], [0.5, 0.74, 1.1], [1.12, 0.88, 0.32], [1.12, 0.46, 0.64], [0.7, 0.95, 0.42]];
const passT = { stag: reefTint(PASSC, 0.14), finger: reefTint(PASSC, 0.14), plateC: reefTint([[1.05, 0.74, 0.5], [0.8, 0.68, 1.1], [0.66, 0.92, 0.72]], 0.14), lettuce: reefTint(PASSC, 0.12),
  table: reefTint([[1.0, 0.76, 0.52], [0.82, 0.7, 1.1], [0.64, 0.84, 1.02]], 0.12), brain: reefTint([[1.02, 0.84, 0.5], [0.76, 0.95, 0.54]], 0.12), ...pastel([[1.1, 0.9, 1.2], [1.12, 0.84, 0.7], [0.9, 0.96, 1.28]]) };
const PASS = {
  key: 'grouperpass', thr: -9, arches: false, rows: 0.95, shows: ['tables', 'bommie', 'fans', 'tables'],
  cover: (x, s) => passCover(x, s),
  comms: [
    { name: 'plating slope', w: { plateC: 5, table: 3, lettuce: 2 }, rows: 1.15, tint: [1.03, 1.0, 1.0], kn: { plating: 3, mixed: 1 }, tints: passT },
    { name: 'bushy slope', w: { stag: 5, finger: 4, brain: 1.5 }, rows: 1.15, tint: [1.03, 1.0, 1.0], kn: { branchy: 3, massive: 1 }, tints: passT },
    { name: 'pass garden', w: { soft: 3, fan: 2.5, stag: 2, anem: 1.5, brain: 1.5 }, rows: 1.1, tint: [1.03, 0.99, 1.02], kn: { mixed: 3 }, tints: passT },
  ],
  patches: [
    { name: 'thicket', w: { stag: 5, finger: 3 }, kn: { branchy: 4 } },
    { name: 'plates', w: { plateC: 4, table: 3 }, kn: { plating: 4 } },
    { name: 'heads', w: { brain: 3, boulder: 2, anem: 2 }, kn: { massive: 4 }, rows: 1.2 },
    { name: 'fans', w: { fan: 4, whip: 2, soft: 3 }, kn: { mixed: 2, plating: 1 } },
  ],
};

// The slopes themselves: plates, tables, bushes and fans side by side up both faces, on a jittered 2.1 m lattice (the
// shared layout spreads its colonies over the whole valley, which left the faces the viewer looks at half bare)
const SLOPE = [['cushion', 9], ['plateC', 3.5], ['table', 1.6], ['stag', 4], ['finger', 3], ['lettuce', 0.5], ['brain', 1], ['fan', 1], ['soft', 1.2]].map(([k, w]) => ({ k, w }));
const layoutSlope = (ctx) => {
  const key = 'grouperpass';
  if (presence(ctx, key) <= 0) return null;
  const rng = mulberry32((ctx.s0 * 2654435761) ^ 0x7d5), fs = floorSampler(ctx), tk = tierK(ctx), R = specs(), more = [], D = 64 / 30;
  const st = new Batch(MAT.static, 130000 * budgetK(ctx, key) * tk, 'mid'), sw = new Batch(MAT.sway, 24000 * budgetK(ctx, key) * tk, 'mid');
  for (let i = 0; i < 30; i++) for (const side of [-1, 1]) more.push(() => {
    for (let t = -1.2 + rng() * D; t < 13; t += D * (0.8 + 0.4 * rng())) {
      const s = ctx.s0 + (i + rng()) * D, x = ctx.pathX(s) + side * (passHalf(s, side) + t), e = pickW(rng, SLOPE), n = noise2(x / 9, s / 9, 1073);
      if (rng() > ctx.weightOf(s, key) * (0.76 + 0.45 * n) * (0.62 + 0.38 * Math.min(1, tk))) continue;
      if (e.k === 'cushion') { // a clump of small bushy heads
        const c = PASSC[Math.floor(rng() * PASSC.length)], spec = { tpl: CUSH[Math.floor(rng() * CUSH.length)], scale: [0.9, 2.0], follow: 0.75, embed: true, tint: reefTint([c], 0.12) };
        for (let k = 0, m = 2 + Math.floor(rng() * 3); k < m; k++) { const a = rng() * TAU, r = 1.0 * Math.sqrt(rng()); putFloor(ctx, fs, st, spec, x + Math.cos(a) * r, s + Math.sin(a) * r, rng, 1); }
        continue;
      }
      const tint = passT[e.k];
      putFloor(ctx, fs, e.sway || R[e.k].sway ? sw : st, { ...R[e.k], ...(tint ? { tint } : {}), layer: 1, embed: true }, x, s, rng, 0.7 + 0.35 * rng());
    }
  });
  for (let k = CUSH.length + 1; k <= 8; k++) more.unshift(() => { if (CUSH.length < 8) CUSH.push(cushion(CUSH.length + 1)); });
  return { batches: [st, sw], more };
};

const ZS = [BAY, PARROT, LAG, PASS];
const addStaged = (terrain, name, layout, n) => staged(layout, n).forEach((p, i) => terrain.populators.push(statWrap(name + i, p)));
export function register(terrain) {
  for (const Z of ZS) {
    addStaged(terrain, Z.key, (ctx) => layoutReefKind(Z, ctx), 96);
    addStaged(terrain, Z.key + 'M', (ctx) => layoutReefMicroKind(Z, ctx), 40);
  }
  addStaged(terrain, 'dolphinbayS', layoutSand('dolphinbay'), 48);
  addStaged(terrain, 'butterflylagoonS', layoutSand('butterflylagoon'), 48);
  addStaged(terrain, 'butterflylagoonC', layoutCushions('butterflylagoon', 0x91d, LAGOON, 60, 10, -9, lagoonGarden), 48);
  addStaged(terrain, 'grouperpassW', layoutSlope, 64);
  addStaged(terrain, 'grouperpassC', layoutCushions('grouperpass', 0xa47, PASSC, 60, 13, -9, passCover), 48);
  addStaged(terrain, 'anemoneC', layoutCushions('anemone', 0x2c7, ANEMC, 95, 13, -9, null, anemoneFree), 48);
  addStaged(terrain, 'reefC', layoutCushions('reef', 0x7b1, REEFC, 34, 11), 32);
  addStaged(terrain, 'parrotreefA', layoutHosts('parrotreef', 0x3b1), 12);
  addStaged(terrain, 'parrotreefC', layoutCushions('parrotreef', 0x5e3, CANDY, 78, 9, -0.6), 48);
}
