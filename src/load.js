// How much there is to draw and simulate, set by the quality controller (quality.js) when a device is held up by its
// processor or by the number of shapes rather than by pixels. Read every frame, so a change needs no rebuild.
//   lod  factor on the distances up to which small scenery is drawn (terrain.js)
//   cr   factor on the animals' budgets and on the distances of their finer geometry (creatures/)
const LEVELS = [[1, 1], [0.8, 0.8], [0.62, 0.62], [0.48, 0.5]];
export const LOAD = { level: 0, max: LEVELS.length - 1, lod: 1, cr: 1 };
export function setLoad(level) {
  LOAD.level = Math.max(0, Math.min(LOAD.max, level | 0));
  [LOAD.lod, LOAD.cr] = LEVELS[LOAD.level];
}
