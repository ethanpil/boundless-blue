// Does every zone name all the scenery units it reads (USES in src/props/units.js)?
// Usage, from tools/: node --import ./audit/register.mjs audit/units.mjs [zones comma|all] [tier] [chunks]
// Builds the same chunks of each zone twice, each time in a fresh process: with every unit made, and with only the
// zone's own. The meshes, labels and obstacles must be the same; a missing unit shows as a difference or an error.
import { spawn } from 'node:child_process';
import os from 'node:os';
const [zonesArg = 'all', tier = 'low', n = '3', child] = process.argv.slice(2);
const SRC = new URL('../../src/', import.meta.url).href;
const { BiomeSequence, WorldShape, BIOME_KEYS } = await import(SRC + 'biomes.js');
if (child) {
  globalThis.window = {}; console.info = () => {};
  const units = await import(SRC + 'props/units.js'), { mulberry32 } = await import(SRC + 'noise.js');
  const seq = new BiomeSequence(3, zonesArg, 24000), shape = new WorldShape(seq), g = seq.segs[0];
  const env = { shape, seq, tier, U: { uSunDir: { value: new (await import('three')).Vector3(0.3, 0.9, 0.1).normalize() } } };
  const term = { populators: [] };
  units.setLazy(child === 'own');
  (await import(SRC + 'props/index.js')).registerProps(term, env);
  for (const k of ['', 2, 3, 4, 5, 6, 7, 8]) (await import(SRC + 'props/newbiomes' + k + '.js'))['registerNewBiomeProps' + k](term, env);
  (await import(SRC + 'props/farfield.js')).registerFarField(term, env);
  units.unitsDone();
  console.error = (...a) => { out.push('ERROR ' + a.map((x) => x?.stack || x).join(' ').slice(0, 300)); }; // (stages catch their own errors)
  const out = [], hash = (h, a) => { for (let i = 0; i < a.length; i++) h = Math.imul(h ^ (typeof a[i] === 'number' ? Math.round(a[i] * 1e3) : 7), 16777619) >>> 0; return h; };
  const first = Math.ceil(g.start / 64) + 2, idxs = [];
  for (let idx = first; idx < first + +n && (idx + 1) * 64 < g.end; idx++) idxs.push(idx);
  seq.weights(g.end - 1); // (and the two chunks before and after the border with the next zone, where both show)
  for (let k = -2; k < 2; k++) { const idx = Math.floor(g.end / 64) + k; if (!idxs.includes(idx)) idxs.push(idx); }
  for (const idx of idxs) {
    const s0 = idx * 64, xMin = Math.floor((shape.pathX(s0 + 32) - 165) / 1.5) * 1.5, extra = [];
    const ctx = { s0, s1: s0 + 64, xMin, xMax: xMin + 330, rng: mulberry32((idx * 2654435761) ^ seq.seed), group: {}, tier, surfaceY: 0,
      floorAt: (x, s) => shape.floorExact(x, s), floorNormal: (x, s) => shape.floorNormal(x, s), ceilingAt: (x, s) => shape.ceilingExact(x, s),
      pathX: (s) => shape.pathX(s), pathY: (s) => shape.pathY(s), weights: (s) => seq.weights(s), weightOf: (s, k) => seq.weightOf(s, k),
      segments: seq.segmentsBetween(s0, s0 + 64), addObstacle: (...a) => extra.push(...a), addLabel: (...a) => extra.push(a[0].length, ...a.slice(1, 4)), addPOI: (...a) => extra.push(...a.slice(1, 5)) };
    units.drainUnits(units.zonesNear(seq, s0, s0 + 64));
    term.populators.forEach((p, i) => {
      let r; try { r = p(ctx); } catch (e) { out.push(`${idx}/${i} ERROR ${e.message}`); return; }
      if (!r) return;
      // (per mesh, without the stage: how many stages a layout takes depends on the clock)
      r.object.traverse((o) => { if (!o.isMesh) return; const G = o.geometry; let h = 0; for (const k of ['position', 'color']) if (G.attributes[k]) h = hash(h, G.attributes[k].array); if (o.isInstancedMesh) h = hash(h, o.instanceMatrix.array); out.push(`${idx} ${o.material.name || o.material.type} ${G.index ? G.index.count / 3 : 0} ${h}`); });
    });
    out.push(`${idx} extra ${extra.length} ${hash(0, extra)}`);
  }
  process.stdout.write(JSON.stringify(out));
} else {
  const zones = zonesArg === 'all' ? BIOME_KEYS : zonesArg.split(',');
  const run = (z, m) => new Promise((res) => {
    const p = spawn(process.execPath, ['--import', './audit/register.mjs', './audit/units.mjs', z, tier, n, m], { stdio: ['ignore', 'pipe', 'inherit'] });
    let s = ''; p.stdout.on('data', (d) => { s += d; }); p.on('close', () => { try { res(JSON.parse(s)); } catch (e) { res(['no result: ' + s.slice(0, 200)]); } });
  });
  let bad = 0;
  await Promise.all(Array.from({ length: Math.max(1, os.cpus().length - 1) }, async () => {
    while (zones.length) {
      const z = zones.shift(), a = await run(z, 'all'), b = await run(z, 'own');
      const d = [...a.filter((x) => !b.includes(x)).map((x) => 'all ' + x), ...b.filter((x) => !a.includes(x)).map((x) => 'own ' + x)];
      const err = a.filter((x) => /ERROR|no result/.test(x)); // (the same error with every unit made is no missing unit, but no pass)
      if (d.length || err.length) bad++;
      console.log(d.length || err.length ? 'DIFF' : 'ok  ', z, a.length, [...d, ...err].slice(0, 4).join(' | '));
    }
  }));
  process.exit(bad ? 1 : 0);
}
