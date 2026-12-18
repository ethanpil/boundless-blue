// Props of the zone packs (src/zones/): one module per zone, each exporting register(terrain, env).
import { ENV } from './core.js';
import { initMaterials } from './materials.js';
import { initNBMaterials, NBSTATS } from './nb_common.js';
import { initNB4Materials } from './nb4_common.js';
import { register as blackwater } from './z_blackwater.js';
import { register as brinepool } from './z_brinepool.js';
import { register as galapagos } from './z_galapagos.js';
import { register as rockyreef } from './z_rockyreef.js';

export function registerNewBiomeProps8(terrain, env) {
  const t0 = performance.now();
  if (!ENV.shape) ENV.shape = env.shape;
  initMaterials();
  initNBMaterials();
  initNB4Materials();
  for (const reg of [blackwater, brinepool, galapagos, rockyreef]) reg(terrain, env);
  const ms = performance.now() - t0;
  NBSTATS.init8 = ms;
  if (typeof window !== 'undefined' && window.__props) window.__props.initNew8 = ms;
  if (typeof console !== 'undefined') console.info(`new-biome props 8: templates built in ${ms.toFixed(0)} ms`);
}
