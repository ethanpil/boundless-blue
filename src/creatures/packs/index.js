// Species packs: each newer cast in its own module (see the hook at the end of species.js for what a pack returns).
import blackwater from './blackwater.js';
import brinepool from './brinepool.js';
import galapagos from './galapagos.js';
import rockyreef from './rockyreef.js';
import groups from './groups.js';
import events from './events.js';
import macro from './macro.js';
import sardinerun from './sardinerun.js';

export const SPECIES_PACKS = [blackwater, brinepool, galapagos, rockyreef, groups, events, macro, sardinerun];
