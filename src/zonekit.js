// Helpers shared by the zone catalogue (biomes.js) and the zone packs (src/zones/*.js).
// Worker-safe: imports only noise.js (the world workers load this module graph; no 'three').
import { noise1, hash1 } from './noise.js';

// sRGB hex -> [r, g, b] in 0..1 (zone colours are authored in sRGB; biomes.js converts them to linear)
export const C = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

// Per-segment random value in [0,1): every biome segment varies its own shape and character.
export const sv = (g, k) => (g ? hash1((g.seed ^ Math.imul(k + 1, 0x9e3779b1)) | 0) : 0.5);

// The camera path's lateral position (same formula as WorldShape.pathX), so set pieces can sit beside it.
export const pathXAt = (s) => 30 * noise1(s / 260, 3) + 9 * noise1(s / 85, 5) + 3.5 * noise1(s / 38, 9);

// Curvature of the path at s (+ = bending toward +x): set pieces go on the outside of a bend, so they rise dead
// ahead and the camera curves past them.
export const pathBend = (s) => pathXAt(s + 20) - 2 * pathXAt(s) + pathXAt(s - 20);
