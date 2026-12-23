// Body plans beyond build.js: one module per plan family. Each module imports the builders it needs from
// '../build.js' (GB, PART, loft, fin, sphere, tube, bodyProfile, registerPlan) and calls registerPlan(name, build).
// build(sp, lod) returns what GB.finish() returns: { pos, nor, g, idx, tris }. Vertex attribute aG = (part, v, u, w)
// as documented at the top of build.js and in shader.js; unit body length along local z, nose at +0.5.
import './blackwater.js';
import './brinepool.js';
import './galapagos.js';
import './rockyreef.js';
import './groups.js';
import './events.js';
import './macro.js';
import './sardinerun.js';
import './newcomers.js';
