// The coral of the brighter reef zones: each is the Coral Reef's own layout (reef.js layoutReefKind) with its own
// communities, colours, cover and showpieces. A colony kind's colours can be replaced per community (tints), written as
// the corals look in air, like every reef palette: reef.js grades them for the water.
//   dolphinbay   islands of small coral heads on white sand (zones/dolphinbay.js bayPatch), sand-flat life between them
import { Batch, presence, budgetK, tierK, floorSampler, staged } from './core.js';
import { MAT } from './materials.js';
import { layoutReefKind, layoutReefMicroKind } from './reef.js';
import { putFloor, pickW, microSteps, clusterer, steps } from './scatter.js';
import { sandSpecs } from './sandflat.js';
import { mulberry32 } from '../noise.js';
import { statWrap } from './nb_common.js';
import { bayPatch } from '../zones/dolphinbay.js';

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
function layoutBaySand(ctx) {
  if (presence(ctx, 'dolphinbay') <= 0) return null;
  const S = sandSpecs(), rng = mulberry32((ctx.s0 * 2654435761) ^ 0x7d3), fs = floorSampler(ctx), bk = budgetK(ctx, 'dolphinbay'), tk = tierK(ctx);
  const st = new Batch(MAT.static, 46000 * bk * tk, 'near'), sw = new Batch(MAT.sway, 12000 * bk * tk, 'near');
  const more = microSteps(ctx, fs, st, rng, 'dolphinbay', S.micro.filter((e) => e.spec !== S.algae), 230, 30, 20), nextP = clusterer(ctx, rng, 0, 26, 1.2);
  more.push(...steps(Math.round(70 * tk), 24, () => {
    const p = nextP();
    if (!p || rng() > ctx.weightOf(p.s, 'dolphinbay') * 0.6) return;
    const e = pickW(rng, S.soft);
    putFloor(ctx, fs, sw, e.spec, p.x, p.s, rng, 0.9);
  }));
  return { batches: [st, sw], more };
}

const ZS = [BAY];
const addStaged = (terrain, name, layout, n) => staged(layout, n).forEach((p, i) => terrain.populators.push(statWrap(name + i, p)));
export function register(terrain) {
  for (const Z of ZS) {
    addStaged(terrain, Z.key, (ctx) => layoutReefKind(Z, ctx), 96);
    addStaged(terrain, Z.key + 'M', (ctx) => layoutReefMicroKind(Z, ctx), 40);
  }
  addStaged(terrain, 'dolphinbayS', layoutBaySand, 48);
}
