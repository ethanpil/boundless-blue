// Zone packs: each newer zone is one worker-safe module (no 'three' import: the world workers load this graph).
// A zone object carries everything the registries need, so adding a zone touches no shared file but this list:
//   key      the zone key (URL ?biome=, tables, labels)
//   biome    a BIOMES entry: label, camY, clearance, len, weight, sigma, lightSigma, deep, up (zonekit C(hex), sRGB),
//            sun, caustic, shafts, ambient, glow, snow, sand, rock ([r, g, b] sRGB 0..1), floor(x, s, ad, g, dx)
//            [, mirror [r, g, b] (tint of the seabed's reflection in the surface), ceil, canopy, floorTint(x, s, nn, T, g), cruise, lampMax, lenAhead], subtitle, tempC, ripple
//   grade    colour grade (terrain.js GRADE: 10 numbers, see the neighbours there)
//   life     [amount 0..1, palette 0 tropical .. 0.5 temperate .. 1 bacterial] of encrusting seabed life
//   hud      zone-picker group id (hud/picker.js ZONE_GROUPS; also list the zone in its MOODS, and run tools/animals.mjs): shallows | reefs | open | caves | ice | deep
//   depthOffset  metres added to the instrument depth (deep zones are drawn ~40-70 m down)
//   deep     true for a lamp-lit zone (no coastal fish blended in over it)
//   table    creature table { cover, target, lat, list: [[speciesKey, weight, cooldown s], ...], night?, dusk? }
//   poiSpecies / poiInterest   casts at the zone's POIs (director.js) and their camera interest (camera.js)
//   bg       background life [groups, near edge m, far cap m, 'reef' | 'open' | 'deep'] (creatures/background.js)
//   audio    { fam: an audio FAMILY key, family?: a new family's settings, profile: PROFILE amounts }
//   far      (kit) => far-field recipe (props/farfield.js; kit = K, rock, coral, deep, ... template families)
// Props live in src/props/z_<key>.js (registered by props/newbiomes8.js), the cast in creatures/packs/<key>.js.
import { zone as blackwater } from './blackwater.js';
import { zone as brinepool } from './brinepool.js';
import { zone as galapagos } from './galapagos.js';
import { zone as rockyreef } from './rockyreef.js';
import { zone as bluechase } from './bluechase.js';
import { zone as rigreef } from './rigreef.js';
import { zone as sardinerun } from './sardinerun.js';
import { zone as squidrun } from './squidrun.js';
import { zone as ctpass } from './ctpass.js';
import { zone as dolphinbay } from './dolphinbay.js';
import { zone as mobulas } from './mobulas.js';
import { zone as parrotreef } from './parrotreef.js';
import { zone as butterflylagoon } from './butterflylagoon.js';
import { zone as pups } from './pups.js';
import { zone as grouperpass } from './grouperpass.js';

export const ZONES = [blackwater, brinepool, galapagos, rockyreef];
ZONES.push(bluechase);
ZONES.push(rigreef);
ZONES.push(sardinerun);
ZONES.push(squidrun);
ZONES.push(ctpass);
ZONES.push(dolphinbay);
ZONES.push(mobulas);
ZONES.push(parrotreef);
ZONES.push(butterflylagoon);
ZONES.push(pups);
ZONES.push(grouperpass);
