// Species packs: each newer cast in its own module (see the hook at the end of species.js for what a pack returns).
import blackwater from './blackwater.js';
import brinepool from './brinepool.js';
import galapagos from './galapagos.js';
import rockyreef from './rockyreef.js';
import rigreef from './rigreef.js';
import ctpass from './ctpass.js';
import groups from './groups.js';
import events from './events.js';
import macro from './macro.js';
import bluechase from './bluechase.js';
import sardinerun from './sardinerun.js';
import squidrun from './squidrun.js';
import dolphinbay from './dolphinbay.js';
import mobulas from './mobulas.js';
import parrotreef from './parrotreef.js';
import butterflylagoon from './butterflylagoon.js';

export const SPECIES_PACKS = [blackwater, brinepool, galapagos, rockyreef, groups, events, macro];
SPECIES_PACKS.push(bluechase);
SPECIES_PACKS.push(rigreef);
SPECIES_PACKS.push(sardinerun);
SPECIES_PACKS.push(squidrun);
SPECIES_PACKS.push(ctpass);
SPECIES_PACKS.push(dolphinbay);
SPECIES_PACKS.push(mobulas);
SPECIES_PACKS.push(parrotreef);
SPECIES_PACKS.push(butterflylagoon);
