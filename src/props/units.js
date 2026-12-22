// Scenery templates by zone, made when a dive first needs them.
//
// Every init* function of the prop modules is a generator that builds that module's templates (T.*, or a table of its
// own) and yields between groups. unit(name, init) either runs it on the spot (tools, tests) or, after setLazy(true)
// (main.js), keeps it until a zone that uses it is near. Populators are all registered at start-up in the fixed order:
// each returns at once for zones it does not dress, so only the templates wait.
//   terrain.js   finishes the units of a chunk's zones before the chunk's populators run (need), and makes the
//                units of the zones further ahead in spare time, one step a frame (ahead)
//   rock_gen.js  generates no palette for a zone whose units are not ready (ready): its jobs may use them
// USES: the units each zone's populators, providers and far-field recipe read. A new zone, or a populator that starts
// using another module's templates, needs its line here: tools/audit/units.mjs builds every zone with only its own units
// and compares it with the full set.
const LIST = new Map();  // name -> { init, it, done }
let lazy = false;
export const setLazy = (v) => { lazy = v; };
export const UNITSTATS = {}; // name -> [ms in all, longest step]

function step(u, name) {
  const t0 = performance.now();
  if (!u.it) u.it = u.init() || null;
  u.done = !u.it || u.it.next().done;
  const ms = performance.now() - t0, st = UNITSTATS[name] || (UNITSTATS[name] = [0, 0]);
  st[0] += ms; if (ms > st[1]) st[1] = ms;
}
export function unit(name, init) {
  const u = { init, it: null, done: false };
  LIST.set(name, u);
  if (!lazy) while (!u.done) step(u, name);
}

const FAR = ['base', 'seagrass', 'rigreef', 'squidrun', 'far']; // (the far field's recipes read the grass, rig and egg-bed templates)
const REEF = ['reef', 'features'];
export const USES = {
  reef: [...REEF, 'worms'], wall: [...REEF, 'wall'], softcoral: ['reef', 'softcoral'], anemone: [...REEF, 'anemone'],
  champagne: [...REEF, 'champagne'], bluehole: [...REEF, 'bluehole'], ctpass: [...REEF, 'softcoral', 'wall'],
  dolphinbay: [...REEF, 'sandflat'], parrotreef: REEF, butterflylagoon: [...REEF, 'sandflat'], grouperpass: REEF,
  whaleshark: ['reef', 'whaleshark'], whalefall: ['reef', 'whalefall'], seamount: ['reef', 'seamount'],
  kelp: ['reef', 'features', 'tidepool', 'kelp'], otterkelp: ['kelp', 'otterkelp'], rockyreef: ['rockyreef'], galapagos: ['galapagos'], pups: ['galapagos'],
  tidepool: ['features', 'kelp', 'tidepool'], seagrass: ['features', 'sandflat', 'seagrass'], sandflat: ['reef', 'features', 'seagrass', 'sandflat'],
  mangrove: ['mangrove'], biobay: ['biobay'], jellylake: ['jellylake'],
  pelagic: ['pelagic'], sargassum: ['sargassum'], blackwater: [], bluechase: [], mobulas: [], sardinerun: ['reef', 'sandflat'],
  cave: ['cave'], sunkenforest: ['tidepool', 'sunkenforest'], wreck: ['reef', 'features', 'wreck'], ruins: ['reef', 'ruins'], rigreef: ['rigreef'],
  polar: ['reef', 'polar'], iceedge: ['iceedge'], vents: ['vents'], lostcity: ['lostcity'], coldcoral: ['coldcoral'],
  abyss: ['deepplain'], deepplain: ['deepplain', 'octogarden'], hadal: ['hadal'], brinepool: ['brinepool'], squidrun: ['squidrun'],
};
for (const k in USES) USES[k] = [...new Set([...FAR, ...USES[k]])];
const usesOf = (zone) => USES[zone] || ALL;
let ALL = [];
export const unitsDone = () => { ALL = [...LIST.keys()]; }; // (once all are registered: a zone without a line gets everything)
// list.map(f) inside an init: a pause after every item, so that one template is the longest step. (A number: that many.)
export function* each(list, f) {
  const L = typeof list === 'number' ? Array.from({ length: list }) : list, out = [];
  for (let i = 0; i < L.length; i++) { out.push(f(L[i], i, L)); yield; }
  return out;
}
export const ready = (zone) => usesOf(zone).every((n) => { const u = LIST.get(n); return !u || u.done; });
// The segments whose scenery a chunk may hold: a zone starts to show in the cross-fade before its own segment begins
// (90 m, TH in biomes.js), and layouts look a little past their chunk.
export const zonesNear = (seq, s0, s1) => seq.segmentsBetween(s0 - 125, s1 + 125);
// Finish the units of these zones (segments or keys), yielding the fraction done between steps.
export function* need(zones) {
  for (const z of zones) {
    const names = usesOf(z.key || z);
    for (let i = 0; i < names.length; i++) {
      const u = LIST.get(names[i]);
      while (u && !u.done) { step(u, names[i]); yield i / names.length; }
    }
  }
}
// A few milliseconds of what a zone ahead still needs; true if there was something.
export function ahead(zone, ms = 3) {
  if (ready(zone)) return false;
  const t0 = performance.now();
  for (const it = need([zone]); !it.next().done && performance.now() - t0 < ms;);
  return true;
}
export function drainUnits(zones) { for (const it = need(zones); !it.next().done;); }
