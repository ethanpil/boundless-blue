// Cenote set pieces in the cave zone (one of each per cave segment that has room, biomes.cenoteOf):
//
//   Halocline       where the route meets the layer between fresh and salt water (about 75-110 m into the segment).
//                   Nothing is drawn for it: the post composite (post.js, uHalo / uHaloK) makes whatever is seen through
//                   the layer shimmer and soften, most of all while the lens is inside it, and marks a faint line
//                   where it meets rock. The layer is 1.3 m under the route 30 m before `hs` and 2.9 m over it 40 m
//                   after, so the lens passes down through it wherever it happens to ride. (A real one is level and
//                   lies a few metres under the fresh pool; the route here is 13 m down and does not change depth,
//                   so this one slopes 3-6 degrees against it.)
//   Sulphide cloud  140-210 m further on, a wide chamber with a level floor (biomes.js cave.floor / ceil) under a
//                   skylight and its debris cone. A hydrogen-sulphide cloud about 2 m thick lies on the floor: a
//                   height-fog term in every water material (water.js gasCloud, uGas / uGasP / uGasCol), so it has
//                   no surface and thins out where rock or wood comes up through it. This module stands dead trees
//                   and breakdown blocks on the cone and in the cloud, and registers the 'sulfide-cloud' POI and the
//                   labels. (cave.js finds the skylight itself and adds its light shaft and fallen trees.)
//
// The uniforms are written each frame from the scene's onBeforeRender (in render space; zero when no cave is near).
import { T, rotY, tubeClear } from './core.js';
import { addStaged, Batch } from './nb4_common.js';
import { MAT } from './materials.js';
import { nbFloor, put, seat, slice } from './nb_common.js';
import { cenoteOf } from '../biomes.js';
import { U } from '../water.js';
import { mulberry32 } from '../noise.js';

const TOP = -2.9;                 // the cloud's top, relative to the route's height at the chamber's middle
const HALO_SLOPE = 0.06, HALO_Y = 0.5; // the halocline against the route: rise per metre, height over the route at `hs`
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// height of the halocline at travel distance s
const haloY = (shape, cn, s) => shape.pathY(s) + HALO_Y + HALO_SLOPE * (s - cn.hs);

function frameHook(env) {
  const { scene, camera, world, shape, seq } = env;
  if (!scene || !camera || !world) return;
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = function (...a) {
    if (prev) prev.apply(this, a);
    const zr = camera.position.z, s = -(zr - world.position.z);
    let gas = 0, halo = 0;
    const ws = seq.weights(s);
    for (let i = 0; i < ws.length; i++) {
      const e = ws[i];
      if (e.key !== 'cave' || e.w < 0.02) continue;
      const cn = cenoteOf(e.g);
      if (!cn) continue;
      const dc = Math.abs(s - cn.cs);
      if (dc < 120) {
        if (cn.top === undefined) { cn.top = shape.pathY(cn.cs) + TOP; cn.gx = shape.pathX(cn.cs) + cn.side * 2; }
        gas = 1.1 * e.w * (1 - sst(90, 120, dc));
        U.uGas.value.set(cn.gx, cn.top, -cn.cs + world.position.z, cn.R * 1.55 + 6);
        U.uGasP.value.set(gas, 0.45, 0.3);
      }
      const dh = s - cn.hs;
      if (dh > -50 && dh < 60) {
        halo = e.w * sst(-50, -38, dh) * (1 - sst(48, 60, dh));
        const y = haloY(shape, cn, s), m = (haloY(shape, cn, s + 1) - haloY(shape, cn, s - 1)) / 2, l = Math.hypot(1, m);
        // the layer near the lens as a plane: y = Y + m (s' - s), with s' = -(z + Oz)
        U.uHalo.value.set(0, 1 / l, m / l, (y + m * zr) / l);
      }
    }
    if (!gas && U.uGasP.value.x) U.uGasP.value.x = 0;
    U.uHaloK.value = halo;
  };
}

export function register(terrain, env) {
  frameHook(env || {});
  function* layout(ctx) {
    let cn = null, seg = null;
    for (const g of ctx.segments) if (g.key === 'cave') { const c = cenoteOf(g); if (c && (Math.abs(ctx.s0 + 32 - c.cs) < 32 + c.R * 1.7 || (c.hs >= ctx.s0 && c.hs < ctx.s1))) { cn = c; seg = g; } }
    if (!cn) return null;
    const labels = [], pois = [], Y = slice(2.5);
    if (cn.hs >= ctx.s0 && cn.hs < ctx.s1 && ctx.weightOf(cn.hs, 'cave') > 0.5) labels.push(['Halocline', ctx.pathX(cn.hs), ctx.pathY(cn.hs) + HALO_Y, cn.hs, undefined]);
    if (Math.abs(ctx.s0 + 32 - cn.cs) >= 32 + cn.R * 1.7 || ctx.weightOf(cn.cs, 'cave') < 0.5) return labels.length ? { batches: [], labels, pois } : null;
    const top = ctx.pathY(cn.cs) + TOP, px = ctx.pathX(cn.cs), fs = nbFloor(ctx);
    if (cn.cs >= ctx.s0 && cn.cs < ctx.s1) {
      // the camera glances down at the cloud between the route and the cone
      pois.push({ type: 'sulfide-cloud', x: px + cn.side * 4.5, y: top - 0.2, s: cn.cs, r: cn.R, data: { name: 'Hydrogen sulphide cloud', top, R: cn.R } });
      labels.push(['Hydrogen sulphide cloud', px + cn.side * 3.5, top, cn.cs + 2, undefined]);
    }
    // what stands in the chamber, the same list for every chunk that holds a part of it (seeded by the segment)
    if (!cn.items) {
      const rng = mulberry32((seg.seed ^ 0x5d1f1de) >>> 0), it = [];
      // dead trees on the debris cone, leaning out from its top, and breakdown blocks among them
      for (let k = 0; k < 7; k++) { const a = rng() * 6.283, r = 0.6 + rng() * 3.2; it.push({ tree: true, x: cn.kx + Math.cos(a) * r, s: cn.cs + Math.sin(a) * r, a, lean: 0.12 + rng() * 0.3, sc: 0.75 + rng() * 0.55, q: rng() }); }
      for (let k = 0; k < 6; k++) { const a = rng() * 6.283, r = 1 + rng() * 4.5; it.push({ tree: false, x: cn.kx + Math.cos(a) * r, s: cn.cs + Math.sin(a) * r, a, sc: 0.5 + rng() * 0.7, q: rng() }); }
      // snags standing in the cloud across the chamber (tall ones only: their tops clear it), never near the route
      for (let k = 0; k < 9; k++) {
        const s = cn.cs + (rng() * 2 - 1) * cn.R * 1.1, sd = rng() < 0.65 ? cn.side : -cn.side;
        it.push({ tree: true, far: true, lat: sd * (7.5 + rng() * 8), s, a: rng() * 6.283, lean: 0.05 + rng() * 0.22, sc: 0.9 + rng() * 0.5, q: rng() });
      }
      cn.items = it;
    }
    const wood = new Batch(MAT.static, 60000), rock = new Batch(MAT.static, 60000);
    for (const it of cn.items) {
      if (it.s < ctx.s0 || it.s >= ctx.s1) continue;
      const x = it.far ? ctx.pathX(it.s) + it.lat : it.x;
      const y = fs.at(x, it.s);
      if (it.tree) {
        if (!T.deadTree || !T.deadTree.length) continue;
        const tpl = T.deadTree[(it.q * T.deadTree.length) | 0];
        const h = (tpl.maxY - tpl.minY) * it.sc;
        if (it.far && h < top + 0.4 - y) continue;                              // would drown in the cloud
        if (!tubeClear(ctx, x, it.s, y, y + h, (tpl.r || 1) * it.sc + h * Math.sin(it.lean))) continue; // flight tube
        // leaning away from the cone's top (or anywhere, out in the cloud)
        const ca = Math.cos(it.a), sa = Math.sin(it.a), l = it.lean, R = mulR(tilt(ca * l, sa * l), rotY(it.q * 6.283));
        const P = [x, y, it.s];
        seat(fs, tpl, R, it.sc, it.sc, it.sc, P, null, 0.12);
        put(ctx, wood, tpl, P[0], P[1], P[2], R, it.sc, it.sc, it.sc, [0.9, 0.86, 0.8], 1, 'floor');
      } else {
        const pool = T.caveBlock && it.q < 0.4 ? T.caveBlock : T.rocks;
        if (!pool || !pool.length) continue;
        const tpl = pool[(it.q * 7.3 * pool.length | 0) % pool.length], R = rotY(it.a), P = [x, y, it.s];
        if (!tubeClear(ctx, x, it.s, y, y + (tpl.maxY - tpl.minY) * it.sc, (tpl.r || 1) * it.sc)) continue;
        seat(fs, tpl, R, it.sc, it.sc, it.sc, P, null, 0.1);
        put(ctx, rock, tpl, P[0], P[1], P[2], R, it.sc, it.sc, it.sc, [1, 1, 1], 1, 'floor');
      }
      if (Y.over()) { yield; Y.reset(); }
    }
    return { batches: [wood, rock], labels, pois };
  }
  addStaged(terrain, 'xHalocline', layout, 8);
}

// rotation that tips +y toward (tx, 0, tz) by the length of (tx, tz) (radians, small angles), row-major
function tilt(tx, tz) {
  const a = Math.hypot(tx, tz);
  if (a < 1e-4) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const ux = tz / a, uz = -tx / a, c = Math.cos(a), s = Math.sin(a), k = 1 - c; // axis = (tz, 0, -tx) / a
  return [c + ux * ux * k, -uz * s, ux * uz * k, uz * s, c, -ux * s, uz * ux * k, ux * s, c + uz * uz * k];
}
function mulR(A, B) {
  const o = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
  return o;
}
