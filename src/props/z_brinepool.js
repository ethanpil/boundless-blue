// Brine Pool props (zone pack: src/zones/brinepool.js). A cold seep, lit only by the lamps.
// Set pieces per segment: the brine lakes (zones/brinepool.js cuts their basins and banks into the floor). Here:
// the surface (a level, mirror-dark sheet with ripples, the far bank mirrored in it and a halocline shimmer where
// the brine thins at the shore) and the ring of mussels round it; and, along the whole zone, the seep's patch
// field (zones/brinepool.js seepAt): mussel and clam beds, sheets of white and orange bacterial mat, tubeworm
// thickets, carbonate pavement with ledges and chimlets, mounds of methane hydrate with ice worms, gas strings.
// Every chunk the lake reaches builds its own part of the surface and the shore (items are drawn from the lake's
// own random stream and kept by the chunk they stand in), so slices cull well and the far field's footprint grid
// sees the brine in each chunk (nothing of the far field stands in the lake).
import * as THREE from 'three';
import { applyWater } from '../water.js';
import { Builder, Batch, TAU, vn3, fbm3, sstep, rotY, rotZ, mul3, presence, budgetK } from './core.js';
import { MAT } from './materials.js';
import { unit } from './units.js';
import { stoneInto } from './shapes.js';
import { mulberry32 } from '../noise.js';
import { pathXAt } from '../zonekit.js';
import { pathCache, clearBox, SOLID, SOFT, seat, put, setBase, lab, segFor, lowK, upTo, builderMesh, nbFloor, slice } from './nb_common.js';
import { addStaged, chunkRng } from './nb4_common.js';
import { initNB2Materials, bubbleMesh } from './nb2_common.js';
import { brineLakesOf, seepAt, lakeRad, lakeE, lakePoint, brineLevel } from '../zones/brinepool.js';

const KEY = 'brinepool';
const H = { mat: {}, mussel: [], musselMid: [], musselLo: [], bush: [], bushLo: [], bushFar: [], slab: [], pave: [], chim: [], clam: [], clamLo: [], mound: [] };
// names on screen (no facts: none was read for this zone)
const NAME = {
  lake: 'Brine lake', mussel: 'Seep mussels', bush: 'Seep tubeworms', slab: 'Carbonate ledge', chim: 'Carbonate chimlet',
  clam: 'Seep clams', mound: 'Methane hydrate mound', worm: 'Ice worms', mat: 'Bacterial mat', gas: 'Gas seep',
};
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------------------------------------------------------------- materials
// Pale seep material (mussels, clams, carbonate, hydrate): MAT.static plus a glow in proportion to the lamps that
// grows with distance, so the pale shore of the lake still outlines it at 20-30 m, where the lamps alone leave
// almost nothing (as the carbonate at Lost City and the whale-fall bones).
const GLOW = (k0, k1, lo = 0.04, hi = 0.26) => /* glsl */`#include <emissivemap_fragment>
  {
    float bpD = length(vWPos - cameraPosition);
    totalEmissiveRadiance += diffuseColor.rgb * uLamp * (${k0.toFixed(3)} + ${k1.toFixed(3)} * smoothstep(5.0, 22.0, bpD)) * smoothstep(${lo.toFixed(3)}, ${hi.toFixed(3)}, dot(diffuseColor.rgb, vec3(0.333)));
  }`;
// (base: MAT.static, or MAT.sway for the tubeworm bushes, whose pale tubes and red plumes should carry as far)
function paleMaterial(base, tag, sway) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: sway ? 0.75 : 0.9, metalness: 0, side: sway ? THREE.DoubleSide : THREE.FrontSide });
  const glow = sway ? GLOW(0.05, 0.36, 0.02, 0.2) : GLOW(0.05, 0.3);
  m.onBeforeCompile = (sh, r) => {
    const keep = base.userData.shader;
    base.onBeforeCompile(sh, r);
    base.userData.shader = keep; m.userData.shader = sh;
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', glow);
  };
  m.customProgramCacheKey = () => 'water:z-bp-' + tag + ':' + base.customProgramCacheKey();
  return m;
}
// Films on the seabed (conforming decals). aFx.x = alpha, aFx.y = mode: 0 mussel carpet (dark gaps, tan shells,
// pale film patches), 1 white bacterial mat, 2 orange mat, 3 dark reduced mud. The same distance glow.
function filmMaterial() {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, metalness: 0, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
  });
  return applyWater(m, {
    key: 'z-bp-film', vertexHead: 'attribute vec2 aFx; varying vec2 vFx;', fragmentHead: 'varying vec2 vFx;',
    patch(sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvFx = aFx;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        {
          vec4 n = texture2D(uNoiseTex, vWPos.xz / 4.0);
          vec4 n2 = texture2D(uNoiseTex, vWPos.xz / 0.5);
          float a = vFx.x;
          float bpFar = smoothstep(6.0, 24.0, length(vWPos - cameraPosition));
          if (vFx.y < 0.5) {
            // (two reads turned against each other hide the noise lattice; both shift by whole periods per 1024 m)
            vec4 m1 = texture2D(uNoiseTex, vec2(0.75 * vWPos.x + 0.625 * vWPos.z, -0.625 * vWPos.x + 0.75 * vWPos.z) / 0.5);
            vec4 m2 = texture2D(uNoiseTex, vec2(0.5 * vWPos.x - 0.875 * vWPos.z, 0.875 * vWPos.x + 0.5 * vWPos.z));
            float shell = smoothstep(0.44, 0.56, m1.g * 0.55 + m2.r * 0.45);
            vec3 c = mix(vec3(0.03, 0.024, 0.018), diffuseColor.rgb * (0.5 + 0.75 * m2.b), shell) * (0.7 + 0.6 * m1.r);
            c = mix(c, vec3(0.43, 0.41, 0.36), smoothstep(0.58, 0.74, n.b) * 0.7);
            diffuseColor.rgb = mix(c, vec3(0.46, 0.41, 0.3) * (0.6 + 0.8 * n.b), bpFar * 0.8);   // (at range: the pale band that outlines the lake)
            a = smoothstep(0.25, 0.6, a + (n.r - 0.5) * 0.5 * (1.0 - bpFar));
          } else if (vFx.y < 1.5) {
            // a white mat: thick and creamy in the middle, torn into wisps towards the edge, grey where it is thin
            float cov = (n.g - 0.5) * 2.2 + (n2.b - 0.5) * 0.8 + a * 1.3 - 0.35;
            diffuseColor.rgb *= (0.5 + 0.5 * smoothstep(0.5, 1.1, cov)) * (0.8 + 0.4 * n2.r);
            a = smoothstep(0.25, 0.55, cov);
          } else if (vFx.y < 2.5) {
            float cov = (n.g - 0.5) * 2.2 + (n2.b - 0.5) * 0.8 + a * 1.3 - 0.35;
            a = smoothstep(0.25, 0.55, cov);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.25, 0.06), smoothstep(0.4, 0.62, n.b)) * (0.55 + 0.45 * smoothstep(0.5, 1.1, cov)) * (0.75 + 0.5 * n2.r);
          } else {
            a = smoothstep(0.0, 0.8, a + (n.r - 0.5) * 0.5);
          }
          diffuseColor.a *= clamp(a, 0.0, 1.0);
        }`).replace('#include <emissivemap_fragment>', GLOW(0.03, 0.36, 0.03, 0.2));
    },
  });
}
// The brine surface: a dark, mirror-like sheet with a sharp shoreline (the plane meets the floor; alpha only
// softens the last centimetres). It reflects the black water above and, towards the far shore, the lamp-lit bank:
// aShore = (outward shore direction in render xz, metres inside the shore), so the height at which the mirrored
// ray crosses the shore is known, and the bank (mussels, then the tubeworm hedge, from one noise read) shows
// upside down under the far waterline. Under the lamps the brine itself is a dark sheet with slow milky streaks
// (the interface haze) and a crisp sheen from the two lamps, broken by ripples: two slow swells, rings spreading
// from the craft's wash and, on medium and up, rings where something touched the surface (hashed 4 m cells, ids
// wrapped at 1024 m; one touch per 8 s). Where the brine thins at the shore (aDepth = brine depth, 0 at the
// waterline) the halocline shows as a wavering milky band and a pale waterline, which keep a little light at
// range. Wave vectors and noise periods divide 1024 m; drift rates are whole cycles per uTime wrap.
function lakeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0, 0, 0), roughness: 0.9, metalness: 0, transparent: true });
  return applyWater(m, {
    key: 'z-bp-lake', noLight: true,
    vertexHead: 'attribute float aDepth; attribute vec3 aShore; varying float vDepth; varying vec3 vShore;',
    fragmentHead: 'varying float vDepth; varying vec3 vShore;\nvec3 bpN;',
    patch(sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvDepth = aDepth; vShore = aShore;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <normal_fragment_maps>', /* glsl */`
          #include <normal_fragment_maps>
          {
            vec2 q = vWPos.xz;
            float p1 = dot(q, vec2(0.9817477, 0.3926991)) - uTime * 0.32;
            float p2 = dot(q, vec2(-0.4908739, 1.1780972)) - uTime * 0.25;
            vec3 g = vec3(0.9817477, 0.0, 0.3926991) * cos(p1) * 0.02 + vec3(-0.4908739, 0.0, 1.1780972) * cos(p2) * 0.015;
            // the craft's wash: rings spreading from under the camera
            vec2 dc = q - cameraPosition.xz;
            float rc = max(length(dc), 0.05);
            g.xz += dc / rc * cos(rc * 6.2831853 - uTime * 2.4543693) * 0.05 * exp(-rc * 0.13) * smoothstep(1.0, 4.0, rc);
            #if WQ > 0
            // a touch on the surface now and then: one ring per 4 m cell, spreading and dying over 8 s
            vec2 ci = floor(q / 4.0), hc = mod(ci, 256.0);
            float h1 = fract(sin(dot(hc, vec2(127.1, 311.7))) * 43758.5453), h2 = fract(h1 * 57.31 + 0.37), h3 = fract(h1 * 113.7 + 0.11);
            vec2 dr = q - (ci + 0.35 + 0.3 * vec2(h2, h3)) * 4.0;
            float tt = fract(uTime / 8.0 + h1), rr = max(length(dr), 0.05), w = rr - tt * 1.3;
            g.xz += dr / rr * sin(w * 16.0) * exp(-w * w * 9.0) * (1.0 - tt) * (1.0 - tt) * 0.1 * step(0.4, h2);
            vec2 o1 = vec2(uTime * 0.005859375, uTime * 0.00390625);
            float e = 0.1, h0 = texture2D(uNoiseTex, q / 8.0 + o1).r;
            g += vec3(texture2D(uNoiseTex, (q + vec2(e, 0.0)) / 8.0 + o1).r - h0, 0.0, texture2D(uNoiseTex, (q + vec2(0.0, e)) / 8.0 + o1).r - h0) / e * 0.016;
            #endif
            bpN = normalize(vec3(0.0, 1.0, 0.0) - g);
            normal = normalize(mat3(viewMatrix) * bpN);
          }`)
        .replace('#include <emissivemap_fragment>', /* glsl */`
          #include <emissivemap_fragment>
          {
            vec3 toP = vWPos - cameraPosition;
            float dist = length(toP);
            vec3 vd = toP / max(dist, 1e-3);
            vec3 Rr = reflect(vd, bpN);
            Rr.y = abs(Rr.y);
            float F = 0.05 + 0.95 * pow(1.0 - max(dot(-vd, bpN), 0.0), 3.0);
            float farK = smoothstep(7.0, 28.0, dist);
            // the lamps on the sheet
            vec3 Vv = normalize(vViewPosition);
            vec3 lit = vec3(0.0), spec = vec3(0.0);
            float coneS = 0.0;
            for (int k = 0; k < 2; k++) {
              vec3 lp = vec3(k == 0 ? -0.8 : 0.8, -0.3, 0.0);
              vec3 toL = lp + vViewPosition;
              float d = length(toL);
              vec3 Ld = toL / d;
              float ca2 = dot(-Ld, normalize(vec3(-lp.x * 0.04, 0.02, -1.0)));
              float cone = smoothstep(0.6, 0.92, ca2) * 0.75 + smoothstep(0.88, 0.99, ca2) * 0.5;
              vec3 irr = vec3(1.0, 0.94, 0.85) * uLamp * 14.0 * cone * exp(-uSigma * d) / (1.0 + 0.04 * d * d) * (d * d / (d * d + 5.0));
              lit += irr * max(dot(normal, Ld), 0.0);
              float nh = max(dot(normal, normalize(Ld + Vv)), 0.0);
              spec += irr * (pow(nh, 260.0) * 1.2 + pow(nh, 60.0) * 0.06);
              coneS += cone * 0.5;
            }
            // the mirror: black water, and under the far waterline the lamp-lit bank upside down
            vec2 rh = Rr.xz / max(length(Rr.xz), 1e-3);
            float along = dot(rh, vShore.xy / max(length(vShore.xy), 1e-3));
            float tS = vShore.z / max(along, 0.3);
            float hS = tS * Rr.y / max(length(Rr.xz), 1e-3);
            float bush = texture2D(uNoiseTex, (vWPos.xz + rh * tS) / 8.0).r;
            float top = 0.5 + 1.5 * smoothstep(0.42, 0.72, bush);
            float bankM = (1.0 - smoothstep(top * 0.2, top, hS)) * (0.35 + 0.65 * exp(-hS * 2.2)) * smoothstep(0.0, 0.35, along);
            float d2 = dist + tS;
            vec3 shoreC = mix(vec3(0.3, 0.22, 0.12), vec3(0.33, 0.29, 0.23), smoothstep(0.3, 1.2, hS));
            vec3 shoreL = shoreC * uLamp * (14.0 * coneS * exp(-uSigma * d2) / (1.0 + 0.04 * d2 * d2) * 0.32 + 0.3 * smoothstep(5.0, 22.0, d2));
            vec3 col = (waterColor(Rr) * 1.5 + shoreL * bankM) * F * vec3(0.8, 0.95, 1.0);
            // the brine under the lamps: dark, with slow milky streaks at the interface; the lamps' sheen
            vec2 q2 = vWPos.xz;
            float s1 = texture2D(uNoiseTex, q2 / 32.0 + vec2(uTime * 0.00146484375, -uTime * 0.0009765625)).g;
            #if WQ > 0
            float s2 = texture2D(uNoiseTex, q2 / 8.0 - vec2(uTime * 0.0029296875, uTime * 0.00390625)).r;
            #else
            float s2 = s1;
            #endif
            float swirl = smoothstep(0.35, 0.75, s1 * 0.6 + s2 * 0.4);
            col += vec3(0.008, 0.012, 0.013) * (0.45 + 1.7 * swirl) * lit;
            col += spec * (0.3 + F);
            col += vec3(0.003, 0.006, 0.007) * uLamp * farK;   // (beyond the lamps the sheet keeps a trace of light)
            // halocline at the shore: a wavering milky band where the brine is thin, a pale waterline
            float shb = 1.0 - smoothstep(0.0, 0.45, vDepth);
            float rim = 1.0 - smoothstep(0.0, 0.07, vDepth);
            float wv = texture2D(uNoiseTex, q2 / 2.0 + vec2(uTime * 0.0126953125, -uTime * 0.009765625)).r;
            float wav = smoothstep(0.38, 0.7, wv * 0.6 + s2 * 0.4);
            float glowK = 0.012 + 0.05 * dot(lit, vec3(0.333)) + uLamp * (0.03 + 0.2 * farK);
            col += vec3(0.5, 0.56, 0.56) * (shb * (0.2 + 0.6 * wav) + rim * 1.4) * glowK;
            totalEmissiveRadiance += col;
            diffuseColor.a = clamp(smoothstep(-0.015, 0.035, vDepth) * 0.97 + rim * 0.2 * step(0.0, vDepth), 0.0, 1.0);
          }`);
    },
  });
}

// ---------------------------------------------------------------- templates
const TAN = [0.23, 0.14, 0.055], TAN2 = [0.33, 0.215, 0.09], DARK = [0.07, 0.045, 0.02], BONE = [0.66, 0.62, 0.52];
// triangle (i, j, k) wound to face away from (cx, cy, cz)
function otri(b, cx, cy, cz, i, j, k) {
  const P = b.P, ax = P[i * 3], ay = P[i * 3 + 1], az = P[i * 3 + 2];
  const ux = P[j * 3] - ax, uy = P[j * 3 + 1] - ay, uz = P[j * 3 + 2] - az, vx = P[k * 3] - ax, vy = P[k * 3 + 1] - ay, vz = P[k * 3 + 2] - az;
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const mx = (ax + P[j * 3] + P[k * 3]) / 3 - cx, my = (ay + P[j * 3 + 1] + P[k * 3 + 1]) / 3 - cy, mz = (az + P[j * 3 + 2] + P[k * 3 + 2]) / 3 - cz;
  if (nx * mx + ny * my + nz * mz < 0) b.t(i, k, j); else b.t(i, j, k);
}
// A clump of seep mussels standing packed on their pointed ends: 8 triangles a shell (long shorelines of them).
// Golden-brown, darker at the buried end, a share of bleached dead shells.
function musselClump(seed, { n = 40, r = 0.5, L = 0.16, dead = 0.14 } = {}) {
  const b = new Builder(), rng = mulberry32(seed);
  for (let k = 0; k < n; k++) {
    const rr = r * Math.sqrt(rng()), a = rng() * TAU, cx = Math.cos(a) * rr, cz = Math.sin(a) * rr;
    const yaw = rng() * TAU, up = 0.35 + rng() * 1.1, s = L * (0.65 + 0.6 * rng());
    const d = norm([Math.cos(yaw), up, Math.sin(yaw)]), sd = norm(cross(d, [0, 1, 0])), nr = cross(sd, d);
    const w = s * 0.25, t = s * 0.17, cy = (1 - rr / r) * 0.035 + s * 0.42 * d[1];
    const isDead = rng() < dead, c = isDead ? BONE : rng() < 0.5 ? TAN : TAN2, k1 = 0.8 + 0.4 * rng(), c0 = isDead ? BONE : DARK;
    const P = (f, e1, e2) => [cx + d[0] * f * s + sd[0] * e1 + nr[0] * e2, cy + d[1] * f * s + sd[1] * e1 + nr[1] * e2, cz + d[2] * f * s + sd[2] * e1 + nr[2] * e2];
    const V = [P(-0.5, 0, 0), P(0.5, 0, 0), P(0.12, w, 0), P(0.12, 0, t), P(0.12, -w, 0), P(0.12, 0, -t)], v0 = b.vc;
    V.forEach((p, i) => { const q = i === 0 ? c0 : c, kk = k1 * (i === 1 ? 1.25 : 1); b.v(p[0], Math.max(0, p[1]), p[2], 0, 1, 0, q[0] * kk, q[1] * kk, q[2] * kk, 0, 0); });
    for (let i = 0; i < 4; i++) { otri(b, cx, cy, cz, v0, v0 + 2 + i, v0 + 2 + ((i + 1) % 4)); otri(b, cx, cy, cz, v0 + 1, v0 + 2 + i, v0 + 2 + ((i + 1) % 4)); }
  }
  b.smooth(0, 0);
  b.band = 0.02;
  const t = b.build(); t.solid = false;
  return lab(t, NAME.mussel);
}
// A bush of seep tubeworms: long thin tubes rising out of a tangled base and curling outward, stained brown low
// down and pale towards the mouth, each with a small red plume (sway style 5: it pulls back as the camera passes).
function wormBush(seed, { n = 38, r = 0.5, h = 1.4, lo = false } = {}) {
  const b = new Builder(), rng = mulberry32(seed), radial = lo ? 3 : 4, nseg = lo ? 3 : 4;
  for (let k = 0; k < n; k++) {
    const g = Math.sqrt(-2 * Math.log(1 - rng() * 0.93)) * 0.45, a = rng() * TAU, bx = Math.cos(a) * g * r, bz = Math.sin(a) * g * r;
    const Lt = h * (0.4 + 0.75 * Math.pow(rng(), 0.7)) * (1 - 0.3 * Math.min(1, g)), rr = (lo ? 0.027 : 0.018) + rng() * 0.009;
    const da = a + (rng() - 0.5) * 1.2, spl = 0.15 + 0.5 * Math.min(1.2, g) + rng() * 0.25, hook = rng() < 0.35 ? 0.3 + rng() * 0.3 : 0;
    const sx = Math.cos(da), sz = Math.sin(da), wph = rng() * TAU, wig = (0.04 + rng() * 0.07) * Lt;
    const pts = [], radii = [];
    for (let i = 0; i <= nseg; i++) {
      const t = i / nseg, out = spl * Lt * (0.2 * t + 0.6 * t * t), side = wig * Math.sin(wph + t * 4.5) * t;
      pts.push([bx + sx * out - sz * side, Lt * t * (1 - 0.2 * spl * t - hook * t * t) - 0.04, bz + sz * out + sx * side]);
      radii.push(rr * (0.8 + 0.3 * t));
    }
    const dirt = 0.25 + rng() * 0.45, tk = 0.85 + rng() * 0.3, warm = rng();
    b.tube(pts, radii, radial, (v, an, x, y, z, o) => {
      const m = sstep(dirt * 0.4, dirt + 0.3, v);
      o[3] = (0.2 + 0.42 * m) * tk; o[4] = (0.13 + 0.44 * m) * tk; o[5] = (0.07 + (0.34 + 0.08 * warm) * m) * tk; o[6] = 0.014 * Lt * v * v; o[7] = 0;
    });
    const top = pts[nseg], p3 = pts[nseg - 1], sl = Math.hypot(top[0] - p3[0], top[1] - p3[1], top[2] - p3[2]) || 1;
    const dx = (top[0] - p3[0]) / sl, dy = (top[1] - p3[1]) / sl, dz = (top[2] - p3[2]) / sl;
    const pl = (lo ? 0.11 : 0.07) + rng() * 0.07, pk = 0.75 + rng() * 0.4, nu = lo ? 4 : 5;
    b.lathe(nu, 2, (v) => [rr * 1.1 * (0.7 + 1.5 * Math.sin(Math.PI * v * 0.9)) * (v > 0.99 ? 0.4 : 1), v * pl], null, (v, an, x, y, z, o) => {
      const s = (0.6 + 0.6 * v) * pk;
      o[3] = 0.74 * s; o[4] = 0.05 * s * (1 + 0.6 * v); o[5] = 0.035 * s; o[6] = pl * 0.8 + 0.02; o[7] = 5;
    });
    for (let i = b.vc - nu * 3; i < b.vc; i++) { const y = b.P[i * 3 + 1]; b.P[i * 3] += top[0] + dx * y; b.P[i * 3 + 1] = top[1] - 0.01 + dy * y; b.P[i * 3 + 2] += top[2] + dz * y; }
  }
  b.band = 0.03;
  const t = b.build(); t.solid = false;
  setBase(t, [0, 0, 0, r * 0.5, 0, 0, -r * 0.5, 0, 0, 0, 0, r * 0.5, 0, 0, -r * 0.5]);
  return lab(t, NAME.bush);
}
// Carbonate: pale buff rock made where methane meets seawater. A ledge is a few broken slabs lying on each other.
const CARB = [0.5, 0.47, 0.4];
function carbSlab(seed) {
  const b = new Builder(), rng = mulberry32(seed), n = 1 + Math.floor(rng() * 2.6);
  let y = 0;
  for (let k = 0; k < n; k++) {
    const sx = (1.0 + 1.3 * rng()) * (1 - 0.22 * k), sy = 0.16 + 0.16 * rng(), sz = (0.7 + 0.9 * rng()) * (1 - 0.2 * k), v0 = b.vc, kc = 0.85 + 0.3 * rng();
    stoneInto(b, { sx, sy, sz, p: 4, rough: 0.16, seed: seed + k * 7, detail: 2, col: [CARB[0] * kc, CARB[1] * kc, CARB[2] * kc], growth: 0.12, mode: 6 + 0.1 + 0.8 * rng() });
    b.xform(v0, mul3(rotY(rng() * TAU), rotZ((rng() - 0.5) * 0.22)), (rng() - 0.5) * 0.5 * k, y + sy * 0.42, (rng() - 0.5) * 0.5 * k);
    y += sy * 0.72;
  }
  b.band = 0.05;
  return lab(b.build(), NAME.slab);
}
// A chimlet: a small knobbly carbonate spire on a swollen foot (0.5-1.3 m).
function chimlet(seed) {
  const b = new Builder(), rng = mulberry32(seed), Hh = 0.55 + 0.8 * rng(), R0 = 0.16 + 0.1 * rng(), lean = (rng() - 0.5) * 0.3, key = 6 + 0.1 + 0.8 * rng();
  b.lathe(8, 9, (v) => [R0 * (1.25 * Math.pow(1 - v, 0.7) + 0.12) * (1 + 0.28 * Math.sin(v * 13 + seed)) * (v > 0.995 ? 0.05 : 1), v * Hh - 0.05],
    (a, v) => 1 + 0.3 * vn3(Math.cos(a) * 2 + seed, v * 5, Math.sin(a) * 2, seed + 3), (v, a, x, y, z, o) => {
      const k = 0.8 + 0.35 * vn3(x * 5, y * 5, z * 5, seed + 5), w = sstep(0.75, 1, v);
      o[3] = (CARB[0] * 0.72 + 0.14 * w) * k; o[4] = (CARB[1] * 0.72 + 0.15 * w) * k; o[5] = (CARB[2] * 0.72 + 0.16 * w) * k; o[6] = 0.1; o[7] = key;
    });
  for (let i = 0; i < b.vc; i++) { const y = b.P[i * 3 + 1]; b.P[i * 3] += lean * y * y; }
  b.band = 0.04;
  const t = b.build();
  t.gasTop = [lean * Hh * Hh, Hh - 0.05, 0];
  return lab(t, NAME.chim);
}
// Seep clams: white shells standing half buried in the mud along a crack, a few dead ones lying open.
// (wid: how far they stray from the crack; lo: coarse shells for beds away from the route)
function clamBed(seed, { n = 12, L = 1.5, wid = 0.22, lo = false } = {}) {
  const b = new Builder(), rng = mulberry32(seed), a0 = rng() * TAU, bend = (rng() - 0.5) * 0.7, base = [];
  for (let k = 0; k < n; k++) {
    const t = (k / Math.max(1, n - 1) - 0.5) * L, off = (rng() - 0.5) * wid + bend * t * t, s = (0.13 + 0.09 * rng()) * (lo ? 1.2 : 1);
    const cx = Math.cos(a0) * t - Math.sin(a0) * off, cz = Math.sin(a0) * t + Math.cos(a0) * off;
    const yaw = a0 + (rng() - 0.5) * 1.0, cy = Math.cos(yaw), sy = Math.sin(yaw), dead = rng() < 0.2, kc = 0.85 + 0.25 * rng();
    b.blob(lo ? 0 : 1, (x, y, z, o) => {
      const lx = x * s * 0.5, ly = y * s * (dead ? 0.12 : 0.34), lz = z * s * (dead ? 0.36 : 0.16);
      o[0] = cx + cy * lx - sy * lz; o[1] = ly + (dead ? 0.012 : s * 0.1); o[2] = cz + sy * lx + cy * lz;
      const e = sstep(0.5, 0.95, Math.abs(x)) * (dead ? 0.1 : 0.5);
      o[3] = (0.7 - 0.38 * e) * kc; o[4] = (0.68 - 0.44 * e) * kc; o[5] = (0.6 - 0.46 * e) * kc; o[7] = 0;
    });
    if (k % 3 === 0) base.push(cx, 0, cz);
  }
  const t = b.build(); t.solid = false;
  setBase(t, base);
  return lab(t, NAME.clam);
}
// A mound of methane hydrate: a dark mud dome with the hydrate breaking out on two opposite flanks (one always faces
// the route) as stacked, ice-like lumps, yellow-white and stained orange, and ice worms lying on them (small pink
// worms, drawn a little larger than life so that they read as a pink stippling from a few metres).
// Modes: the mud is 3 with no amount (plain: the shared sediment dusting would turn a low dome pale), the hydrate
// 5 with no amount (the ice texture and gloss, no glow).
function hydrateMound(seed) {
  const b = new Builder(), rng = mulberry32(seed), R = 1.5 + 0.5 * rng(), Hh = 0.8 + 0.3 * rng(), ph = rng() * 10, az0 = rng() * TAU;
  const win = (x, z) => { const a = Math.atan2(z, x) - az0; return Math.max(Math.cos(a), Math.cos(a + Math.PI + 0.7) * 0.92); };
  const dome = (x, y, z, o) => {
    const d = 1 + 0.22 * fbm3(x * 1.3 + ph, y * 1.3, z * 1.3, 3, seed) + 0.05 * vn3(x * 7, y * 7, z * 7, seed + 3);
    o[0] = x * d * R; o[1] = Math.max(-0.08, y) * (0.6 + 0.4 * d) * Hh - 0.06; o[2] = z * d * R * 0.85;
  };
  b.blob(3, (x, y, z, o) => {
    dome(x, y, z, o);
    const e = sstep(0.45, 0.8, win(x, z)) * sstep(0.02, 0.12, y) * (1 - sstep(0.5, 0.75, y)), k = 0.7 + 0.6 * vn3(x * 9, y * 9, z * 9, seed + 6);
    o[3] = (0.05 + 0.06 * e) * k; o[4] = (0.045 + 0.03 * e) * k; o[5] = (0.04 - 0.012 * e) * k; o[6] = 0; o[7] = 3; // (mud, stained beside the outcrops)
  });
  const o = [0, 0, 0], worms = [], lumps = [];
  for (let k = 0, tries = 0; k < 13 && tries < 400; tries++) {
    const a = rng() * TAU, y = 0.1 + 0.42 * rng(), q = Math.sqrt(1 - y * y), x = Math.cos(a) * q, z = Math.sin(a) * q;
    if (win(x, z) < 0.62 + 0.25 * rng()) continue;
    dome(x, y, z, o);
    const c = [o[0] * 0.97, o[1] - 0.04, o[2] * 0.97], r = 0.24 + 0.26 * rng(), fy = 0.5 + 0.3 * rng(), yaw = rng() * TAU, cy = Math.cos(yaw), sy = Math.sin(yaw), sx = 1 + 0.5 * rng();
    const st = rng(), ice = rng() < 0.3 ? 0.6 + 0.4 * rng() : 0, sd = seed + 20 + k * 3;
    const lump = (px, py, pz, oo) => {
      const d = 1 + 0.3 * (vn3(px * 2.2 + sd, py * 2.2, pz * 2.2, sd) - 0.5) + 0.1 * Math.sin(py * 9 + sd), lx = px * d * r * sx, lz = pz * d * r;
      oo[0] = c[0] + cy * lx - sy * lz; oo[1] = c[1] + py * d * r * fy; oo[2] = c[2] + sy * lx + cy * lz;
    };
    b.blob(2, (px, py, pz, oo) => {
      lump(px, py, pz, oo);
      const kk = (0.7 + 0.5 * vn3(px * 5 + sd, py * 5, pz * 5, sd + 1)) * (0.62 + 0.38 * sstep(-0.6, 0.5, py)), s2 = sstep(0.35, 0.7, st * 0.6 + 0.6 * vn3(px * 3, py * 3 + sd, pz * 3, sd + 2) - 0.1);
      oo[3] = (0.24 + 0.02 * s2 - 0.09 * ice) * kk; oo[4] = (0.21 - 0.1 * s2 - 0.04 * ice) * kk; oo[5] = (0.11 - 0.08 * s2 + 0.06 * ice) * kk; oo[6] = 0; oo[7] = 5;
    });
    lumps.push({ lump, r, yaw });
    k++;
  }
  for (let k = 0, tries = 0; lumps.length && k < 64 && tries < 600; tries++) { // ice worms on the up-facing hydrate
    const Lm = lumps[Math.floor(rng() * lumps.length)], a = rng() * TAU, y = 0.25 + 0.7 * rng(), q = Math.sqrt(1 - y * y), x = Math.cos(a) * q, z = Math.sin(a) * q;
    Lm.lump(x, y, z, o);
    if (o[1] < 0.12) continue;
    const c = [o[0], o[1], o[2]], yaw = rng() * TAU, len = 0.1 + 0.06 * rng(), cy = Math.cos(Lm.yaw), sy = Math.sin(Lm.yaw), nx = (cy * x - sy * z) * 0.6, ny = y + 0.4, nz = (sy * x + cy * z) * 0.6, nl = Math.hypot(nx, ny, nz);
    const tx = Math.cos(yaw), tz = Math.sin(yaw), bend = (rng() - 0.5) * 0.6, kc = 0.85 + 0.3 * rng();
    b.blob(0, (px, py, pz, oo) => {
      const u = px * len * 0.5;
      oo[0] = c[0] + tx * u - tz * bend * u * px + (nx / nl) * (0.012 + py * 0.014) + (-tz) * pz * 0.014;
      oo[1] = c[1] + (ny / nl) * (0.012 + py * 0.014) + 0.002;
      oo[2] = c[2] + tz * u + tx * bend * u * px + (nz / nl) * (0.012 + py * 0.014) + tx * pz * 0.014;
      oo[3] = 0.5 * kc; oo[4] = 0.19 * kc; oo[5] = 0.19 * kc; oo[6] = 0; oo[7] = 3;
    });
    if (k % 16 === 0) worms.push(c);
    k++;
  }
  b.band = 0.08;
  const t = b.build();
  t.worms = worms; t.top = [0, Hh * 1.05 - 0.06, 0];
  return lab(t, NAME.mound);
}

// Pavement: two to four broken plates of carbonate lying edge to edge in the mud (low enough to lie under the
// route). Flat-shaded polygons with a chipped rim: plain rock (mode 3, no amount: no sediment dusting, which
// would turn a flat plate white under the lamps).
function paveSlab(seed) {
  const b = new Builder(), rng = mulberry32(seed), n = 2 + Math.floor(rng() * 2.6);
  let cx = 0, cz = 0;
  for (let k = 0; k < n; k++) {
    const sides = 5 + Math.floor(rng() * 3), r = 0.34 + 0.34 * rng(), th = 0.07 + 0.1 * rng(), a0 = rng() * TAU, tx = (rng() - 0.5) * 0.16, tz = (rng() - 0.5) * 0.16, kc = 0.75 + 0.4 * rng();
    const top = [], col = [0.3 * kc, 0.28 * kc, 0.235 * kc];
    for (let i = 0; i < sides; i++) { const a = a0 + (i + (rng() - 0.5) * 0.5) * TAU / sides, rr = r * (0.75 + 0.5 * rng()), x = Math.cos(a) * rr, z = Math.sin(a) * rr; top.push([cx + x, th + tx * x + tz * z, cz + z]); }
    const nl = Math.hypot(tx, 1, tz), v0 = b.vc;
    b.v(cx, th + 0.012, cz, -tx / nl, 1 / nl, -tz / nl, col[0] * 1.08, col[1] * 1.08, col[2] * 1.08, 0, 3);
    for (const p of top) { const e = 0.8 + 0.3 * rng(); b.v(p[0], p[1], p[2], -tx / nl, 1 / nl, -tz / nl, col[0] * e, col[1] * e, col[2] * e, 0, 3); }
    for (let i = 0; i < sides; i++) b.t(v0, v0 + 1 + ((i + 1) % sides), v0 + 1 + i);
    for (let i = 0; i < sides; i++) { // the rim: each side its own face, darker towards the mud
      const p = top[i], q = top[(i + 1) % sides], ex = q[0] - p[0], ez = q[2] - p[2], el = Math.hypot(ex, ez) || 1, nx = ez / el, nz = -ex / el, sgn = (nx * (p[0] - cx) + nz * (p[2] - cz)) < 0 ? -1 : 1;
      const w0 = b.v(p[0], p[1], p[2], nx * sgn, 0.15, nz * sgn, col[0] * 0.8, col[1] * 0.8, col[2] * 0.8, 0, 3), w1 = b.v(q[0], q[1], q[2], nx * sgn, 0.15, nz * sgn, col[0] * 0.8, col[1] * 0.8, col[2] * 0.8, 0, 3);
      const w2 = b.v(p[0] * 1.0 + nx * sgn * 0.03, -0.06, p[2] + nz * sgn * 0.03, nx * sgn, 0.15, nz * sgn, col[0] * 0.4, col[1] * 0.4, col[2] * 0.4, 0, 3), w3 = b.v(q[0] + nx * sgn * 0.03, -0.06, q[2] + nz * sgn * 0.03, nx * sgn, 0.15, nz * sgn, col[0] * 0.4, col[1] * 0.4, col[2] * 0.4, 0, 3);
      if (sgn > 0) { b.t(w0, w1, w3); b.t(w0, w3, w2); } else { b.t(w0, w3, w1); b.t(w0, w2, w3); }
    }
    const a = rng() * TAU, d = r + 0.3 + 0.25 * rng(); cx += Math.cos(a) * d * (k % 2 ? 1 : 0.6); cz += Math.sin(a) * d;
  }
  b.band = 0.04;
  const t = b.build(); t.solid = false;
  return lab(t, NAME.slab);
}

function* initTemplates() {
  if (H.mussel.length) return;
  for (let k = 0; k < 4; k++) { H.mussel.push(musselClump(9100 + k * 17, { n: 34 + k * 3, r: 0.55 })); yield; }
  for (let k = 0; k < 3; k++) { H.musselMid.push(musselClump(9200 + k * 13, { n: 21 + k, r: 0.6, L: 0.175, dead: 0.18 })); yield; }
  for (let k = 0; k < 2; k++) { H.musselLo.push(musselClump(9300 + k * 13, { n: 13, r: 0.55, L: 0.22, dead: 0.25 })); yield; }
  for (let k = 0; k < 4; k++) { H.bush.push(wormBush(9400 + k * 31, { n: 32 + k * 5, r: 0.5 + 0.08 * k, h: 1.3 + 0.3 * k })); yield; }
  for (let k = 0; k < 3; k++) { H.bushLo.push(wormBush(9500 + k * 29, { n: 17 + k * 2, r: 0.6, h: 1.5 + 0.3 * k, lo: true })); yield; }
  for (let k = 0; k < 2; k++) { H.bushFar.push(wormBush(9550 + k * 29, { n: 9 + k, r: 0.7, h: 1.7 + 0.2 * k, lo: true })); yield; }
  for (let k = 0; k < 5; k++) { H.slab.push(carbSlab(9600 + k * 23)); yield; }
  for (let k = 0; k < 4; k++) { H.pave.push(paveSlab(9650 + k * 23)); yield; }
  for (let k = 0; k < 4; k++) { H.chim.push(chimlet(9700 + k * 19)); yield; }
  for (let k = 0; k < 3; k++) { H.clam.push(clamBed(9800 + k * 11, { n: 9 + k * 3, L: 1.2 + 0.4 * k, wid: 0.22 + 0.5 * k })); yield; }
  for (let k = 0; k < 2; k++) { H.clamLo.push(clamBed(9850 + k * 11, { n: 11 + k * 3, L: 1.7, wid: 1.2, lo: true })); yield; }
  for (let k = 0; k < 2; k++) { H.mound.push(hydrateMound(9900 + k * 37)); yield; }
}

// ---------------------------------------------------------------- the lake's own dressing
// Everything that belongs to one lake, drawn once from its seed (no floor needed): [kind, x, s, a, b, c] rows.
// Kinds: m mussel clump (a yaw, b scale, c 0 packed / 2 medium / 1 coarse), u tubeworm bush (c 1 = coarse),
// s slab, h chimlet (c 1 = gas), y hydrate mound, g gas stream (c 1 = out of the brine, 0 = out of the bank),
// p shore POI.
function dressing(L) {
  if (L._dress) return L._dress;
  const rng = mulberry32((L.seed ^ 0x5eeb1a) >>> 0), D = [], side = L.side;
  const add = (k, x, s, a = 0, b = 1, c = 0) => D.push([k, x, s, a, b, c]);
  const off = (x, s) => Math.abs(x - pathXAt(s));
  const at = (s, d) => [pathXAt(s) + side * d, s]; // d metres off the route, on the lake's side
  const arc = (th) => { const r = lakeRad(L, th); return Math.hypot(r, (lakeRad(L, th + 0.01) - r) / 0.01); }; // shore length per radian
  const nearTh = (f) => Math.atan2(-L.b * Math.sqrt(1 - f * f), L.a * f); // the near shore at f x half-length along the lake
  // mussels all round the shore, a ring about 5 m wide: packed clumps on the side the route passes (medium ones
  // behind them), coarse ones on the far side
  for (let th = -Math.PI; th < Math.PI;) {
    const rad = lakeRad(L, th), p1 = lakePoint(L, th, rad + 1), near = off(p1[0], p1[1]) < 17, ak = arc(th);
    const place = (e, c) => { const p = lakePoint(L, th + (rng() - 0.5) * 0.9 / ak, rad + e); add('m', p[0], p[1], rng() * TAU, 0.85 + 0.5 * rng(), c); };
    if (near) { for (let i = 0; i < 3; i++) place(-0.25 + 3.0 * Math.pow(rng(), 1.5), 0); for (let i = 0; i < 2; i++) place(2.4 + 3.0 * rng(), 2); }
    else { if (rng() < 0.8) place(-0.25 + 2.4 * Math.pow(rng(), 1.5), 1); if (rng() < 0.5) place(2.2 + 3.0 * rng(), 1); }
    th += 0.8 / ak;
  }
  // a hedge of tubeworms behind the far bank (the lamps pick it out and the brine mirrors it) and round both ends
  for (let th = 0.12; th < Math.PI - 0.12;) {
    const rad = lakeRad(L, th), p = lakePoint(L, th, rad + 3.4 + 3 * rng());
    add('u', p[0], p[1], rng() * TAU, 1.1 + 0.8 * rng(), 1);
    if (rng() < 0.3) { const q = lakePoint(L, th + 1.5 / arc(th), rad + 3 + 3 * rng()); add('s', q[0], q[1], rng() * TAU, 1 + 0.7 * rng()); }
    th += (2.2 + 2 * rng()) / arc(th);
  }
  for (const end of [-1, 1]) for (let i = 0, n = 3 + Math.floor(rng() * 2); i < n; i++) {
    const th = nearTh(end * (0.8 + 0.19 * rng())), rad = lakeRad(L, th), p = lakePoint(L, th, rad + 2.8 + 3 * rng()); // (the route's side of each end)
    add('u', p[0], p[1], rng() * TAU, 0.9 + 0.7 * rng(), off(p[0], p[1]) > 10 ? 1 : 0);
  }
  // the hydrate mound before the lake and carbonate after it, on the lake's side of the route
  const m = at(L.sr - L.a - 12 - 5 * rng(), 4.9 + 1.1 * rng());
  if (lakeE(L, m[0], m[1]) > 4) add('y', m[0], m[1], rng() * TAU, 0.9 + 0.25 * rng());
  const k0 = at(L.sr + L.a + 8 + 5 * rng(), 4.6 + 1.6 * rng());
  if (lakeE(L, k0[0], k0[1]) > 6.5) {
    for (let i = 0, n = 3 + Math.floor(rng() * 2); i < n; i++) { const a = rng() * TAU, d = 0.6 + 1.6 * rng(); add('s', k0[0] + Math.cos(a) * d, k0[1] + Math.sin(a) * d, rng() * TAU, 0.9 + 0.6 * rng()); }
    for (let i = 0; i < 2; i++) { const a = rng() * TAU, d = 1 + 1.4 * rng(); add('h', k0[0] + Math.cos(a) * d, k0[1] + Math.sin(a) * d, rng() * TAU, 0.9 + 0.5 * rng(), rng() < 0.6 ? 1 : 0); }
  }
  // gas rising through the brine and out of the bank, along the near shore
  for (let i = 0; i < 4; i++) { const th = nearTh((i - 1.5) * 0.42 + (rng() - 0.5) * 0.2), rad = lakeRad(L, th), p = lakePoint(L, th, rad - 1.3 - 2.5 * rng()); add('g', p[0], p[1], 0, 1, 1); }
  for (let i = 0; i < 3; i++) { const th = nearTh((i - 1) * 0.55 + (rng() - 0.5) * 0.3), rad = lakeRad(L, th), p = lakePoint(L, th, rad + 1.2 + 2.5 * rng()); add('g', p[0], p[1], 0, 1, 0); }
  // where animals gather on the near shore
  for (const f of [-0.55, 0.02, 0.6]) { const th = nearTh(f), rad = lakeRad(L, th), p = lakePoint(L, th, rad + 2.1); add('p', p[0], p[1]); }
  return (L._dress = D);
}
const lakesOf = (ctx) => { const out = []; for (const g of ctx.segments) for (const L of brineLakesOf(g)) out.push(L); return out; };
// a steady random per lattice node
const hh = (i, j, k) => { let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

// ---------------------------------------------------------------- chain A: the lake, its bank and its mussels
function* layoutLake(ctx) {
  const Y = slice(2);
  if (presence(ctx, KEY) <= 0) return null;
  const lakes = lakesOf(ctx).filter((L) => L.s + L.R + 8 > ctx.s0 && L.s - L.R - 8 < ctx.s1);
  if (!lakes.length) return null;
  const fs = nbFloor(ctx), lk = lowK(ctx), inChunk = (s) => s >= ctx.s0 && s < ctx.s1;
  const near = new Batch(H.mat.pale, 100000 * lk); near.lod = 'near'; near.soft = true;
  const farB = new Batch(H.mat.pale, 24000); farB.soft = true;
  const labels = [], pois = [], extra = [];
  for (const L of lakes) {
    const level = brineLevel(L, ctx.pathY(L.sr));
    // ---- the surface: a 1 m lattice (global, so the parts of neighbouring chunks meet); per vertex the brine
    // depth, the outward shore direction and the distance inside the shore (E / |grad E|)
    const b = new Builder(), depth = [], shore = [], x0 = Math.floor(L.x - L.R - 2), x1 = Math.ceil(L.x + L.R + 2);
    const j0 = Math.max(Math.floor(L.s - L.R - 2), ctx.s0), j1 = Math.min(Math.ceil(L.s + L.R + 2), ctx.s1), W = x1 - x0 + 1, nJ = Math.max(0, j1 - j0 + 1);
    const E = new Float32Array(W * nJ), id = new Int32Array(W * nJ).fill(-1);
    for (let j = 0; j < nJ; j++) for (let i = 0; i < W; i++) E[j * W + i] = lakeE(L, x0 + i, j0 + j);
    const vert = (i, j) => {
      const k = j * W + i;
      if (id[k] < 0) {
        const x = x0 + i, s = j0 + j, gx = lakeE(L, x + 0.5, s) - lakeE(L, x - 0.5, s), gs = lakeE(L, x, s + 0.5) - lakeE(L, x, s - 0.5), gl = Math.hypot(gx, gs) || 1;
        id[k] = b.v(x, level, -(s - ctx.s0), 0, 1, 0, 1, 1, 1);
        depth.push(Math.max(-1, level - fs.at(x, s)));
        shore.push(gx / gl, -gs / gl, Math.max(0, -E[k] / gl));
      }
      return id[k];
    };
    for (let j = 0; j < nJ - 1; j++) {
      for (let i = 0; i < W - 1; i++) { // every quad that reaches the brine (the bank hides what lies past the waterline)
        const k = j * W + i;
        if (Math.min(E[k], E[k + 1], E[k + W], E[k + W + 1]) >= 0.9) continue;
        const a = vert(i, j), c = vert(i + 1, j), d = vert(i, j + 1), e = vert(i + 1, j + 1);
        b.t(a, c, d); b.t(c, e, d); // (counter-clockwise in (x, s): faces up)
      }
      if (Y.over()) { yield; Y.reset(); }
    }
    yield; Y.reset();
    const lm = builderMesh(b, H.mat.lake, { aDepth: [depth, 1], aShore: [shore, 3] });
    if (lm) { lm.renderOrder = 1; extra.push(lm); }
    // ---- keep animals out of the brine: capsules across the lake every 2.2 m, their tops just over the surface
    for (let p = -L.a - 2; p <= L.a + 2; p += 2.2) {
      let q0 = 1e9, q1 = -1e9;
      for (let q = -L.R - 2; q <= L.R + 2; q += 0.5) {
        const x = L.x + p * L.ux + q * L.vx, s = L.s + p * L.us + q * L.vs;
        if (lakeE(L, x, s) < -1.3) { q0 = Math.min(q0, q); q1 = Math.max(q1, q); }
      }
      if (q1 - q0 < 0.4) continue;
      const qm = (q0 + q1) / 2, sm = L.s + p * L.us + qm * L.vs;
      if (!inChunk(sm) || !ctx.addObstacle) continue;
      ctx.addObstacle(L.x + p * L.ux + q0 * L.vx, level - 1.2, L.s + p * L.us + q0 * L.vs, L.x + p * L.ux + q1 * L.vx, level - 1.2, L.s + p * L.us + q1 * L.vs, 1.5);
    }
    // ---- the bank: a carpet of mussels all round the shore, ~5 m wide (a film that follows the floor)
    const film = new Builder(), ES = [-0.9, -0.1, 0.7, 1.6, 2.7, 3.9, 5.0, 5.9], AL = [0, 0.9, 1, 1, 0.95, 0.85, 0.5, 0], NE = ES.length;
    for (let th = -Math.PI; th < Math.PI;) {
      const rad = lakeRad(L, th), r1 = lakeRad(L, th + 0.01), dth = 1.1 / Math.hypot(rad, (r1 - rad) / 0.01), th1 = Math.min(Math.PI, th + dth), mid = lakePoint(L, th + dth / 2, rad);
      if (inChunk(mid[1])) {
        const v0 = film.vc;
        for (const t of [th, th1]) {
          const r = lakeRad(L, t);
          for (let k = 0; k < NE; k++) { const p = lakePoint(L, t, r + ES[k]), y = fs.at(p[0], p[1]); film.v(p[0], y + 0.004, -(p[1] - ctx.s0), fs.nx, fs.ny, fs.nz, TAN2[0], TAN2[1], TAN2[2], AL[k], 0); }
        }
        for (let k = 0; k < NE - 1; k++) { // (th runs counter-clockwise in (x, s) when the lake lies on the -x side)
          const a = v0 + k, c = v0 + NE + k;
          if (L.side < 0) { film.t(a, a + 1, c + 1); film.t(a, c + 1, c); } else { film.t(a, c + 1, a + 1); film.t(a, c, c + 1); }
        }
      }
      th = th1;
      if (Y.over()) { yield; Y.reset(); }
    }
    yield; Y.reset();
    const fm = builderMesh(film, H.mat.film);
    if (fm) extra.push(fm);
    // ---- mussel clumps, shore POIs, the lake's own POIs and label
    for (const it of dressing(L)) {
      const x = it[1], s = it[2];
      if (it[0] === 'p') {
        if (!inChunk(s)) continue;
        const y = fs.at(x, s);
        const v = pois.length % 3; // (each gathering is two or three groups; the next shore's differs)
        pois.push({ type: 'brine-shore', x, y: y + 0.15, s, r: 2.5, data: { name: NAME.mussel, cd: 3, cast: v === 0
          ? [['seepCrab', { ring: 1.6, n: 5 }], ['squatLobster', { ring: 1.1, n: 6 }], ['seepRattail', { kind: 'hover', homeY: level + 1.5, n: 3, spread: 4 }]]
          : v === 1 ? [['seepSpiderCrab', { ring: 2.0, n: 2 }], ['squatLobster', { ring: 1.2, n: 7 }], ['seepShrimp', { ring: 0.9 }, 0.5]]
            : [['seepCrab', { ring: 1.5, n: 4 }], ['seepSpiderCrab', { ring: 2.4, n: 1 }, 0.6], ['seepEelpout', { kind: 'hover', homeY: y + 0.35, n: 4, spread: 2.5 }, 0.7]] } });
        continue;
      }
      if (it[0] !== 'm' || !inChunk(s)) continue;
      const cls = it[5], u = ((x * 13.7 + s * 7.3) % 1 + 1) % 1;
      if (lk < 1 && cls !== 1 && u > (cls ? 0.6 : 0.72)) continue; // (low tier: a thinner bank)
      const list = cls === 1 ? H.musselLo : cls ? H.musselMid : H.mussel, tpl = list[Math.floor((((x * 3.1 + s * 5.7) % 1 + 1) % 1) * list.length)];
      const P = [x, fs.at(x, s), s], R = upTo([fs.nx, fs.ny, fs.nz], it[3]), sc = it[4] * (cls === 1 ? 1.25 : 1);
      seat(fs, tpl, R, sc, sc, sc, P, null, 0.012);
      const k = 0.85 + 0.3 * (((x * 5.3 + s * 2.9) % 1 + 1) % 1);
      put(ctx, cls === 1 ? farB : near, tpl, P[0], P[1], P[2], R, sc, sc, sc, [k, k * 0.97, k * 0.92]);
      if (Y.over()) { yield; Y.reset(); }
    }
    // the camera's subjects: three points on the brine along the lake, past its middle line (the gaze sweeps along
    // it, over the sheet to the far shore); the label at the waterline
    for (const f of [-0.5, 0, 0.5]) {
      const c = [L.x + f * L.a * L.ux + 0.15 * L.b * L.vx, L.s + f * L.a * L.us + 0.15 * L.b * L.vs];
      if (inChunk(c[1]) && lakeE(L, c[0], c[1]) < -1.5) pois.push({ type: 'brine-lake', x: c[0], y: level - 0.2, s: c[1], r: 4, data: { name: NAME.lake, level } });
    }
    const th = -Math.PI / 2, w = lakePoint(L, th, lakeRad(L, th) - 0.6);
    if (inChunk(w[1])) labels.push([NAME.lake, w[0], level + 0.25, w[1]]);
  }
  return { batches: [near, farB], extra, labels, pois };
}

// ---------------------------------------------------------------- chain B: the seep along the whole zone
// The patch field of the zone (zones/brinepool.js seepAt) laid out: carpets (films on a 1 m lattice that follows the
// floor: mussel carpet, white and orange bacterial sheets, dark clam mud, a thin white mat under the thickets),
// then the pieces on a jittered 1.6 m grid, each patch with its own kind (mussel beds, clam beds, tubeworm
// thickets of mixed height with a few tall ones beside the route and short ones under it, carbonate plates,
// ledges and chimlets), gas strings, a hydrate mound in some chunks, and an outer ring of coarse bushes and
// slabs 14-34 m out, which keep a glow at range, so the seep fades into the dark instead of ending.
const WHITE = [0.42, 0.42, 0.39], ORANGE = [0.46, 0.31, 0.14], MUD = [0.03, 0.03, 0.028], ONE = [1, 1, 1], SHELL = [1, 0.97, 0.92];
const MODE_OF = [-1, 0, 1, 2, 3, 1, -1], MODE_COL = [TAN2, WHITE, ORANGE, MUD], KIND_A = [0, 1, 1, 1, 0.9, 0.75, 0];
function* layoutSeep(ctx) {
  const Y = slice(2);
  if (presence(ctx, KEY) <= 0) return null;
  if (!segFor(ctx, ctx.s0 + 32, KEY)) return null;
  const fs = nbFloor(ctx), pc = pathCache(ctx), bk = budgetK(ctx, KEY), lk = lowK(ctx), rng = chunkRng(ctx, 0xb51e), low = ctx.tier === 'low';
  const st = new Batch(H.mat.pale, 50000 * bk); st.lod = 'mid';                              // ledges, chimlets, mounds
  const sm = new Batch(H.mat.pale, 120000 * bk * lk); sm.lod = 'near'; sm.soft = true;        // mussels, clams, plates
  const sw = new Batch(H.mat.sway, 140000 * bk * lk); sw.lod = 'near'; sw.soft = true;        // tubeworms
  const fr = new Batch(H.mat.sway, 40000 * bk); fr.soft = true;                              // the outer ring
  const frS = new Batch(H.mat.pale, 30000 * bk); frS.soft = true;
  const labels = [], pois = [], streams = [], occ = [], SP = [0, 0, 0];
  const farD = ctx.tier === 'medium' ? 5.5 : 8.5; // beyond it the coarse bushes
  const lakes = lakesOf(ctx), inChunk = (s) => s >= ctx.s0 && s < ctx.s1;
  const lakeGap = (x, s) => { let e = 99; for (const L of lakes) if (Math.abs(s - L.s) < L.R + 12 && Math.abs(x - L.x) < L.R + 12) e = Math.min(e, lakeE(L, x, s)); return e; };
  const dry = (x, s, pad) => lakeGap(x, s) >= pad;
  const free = (x, s, r) => { for (const o of occ) if (Math.hypot(x - o[0], s - o[1]) < r + o[2]) return false; return true; };
  const off = (x, s) => Math.abs(x - pc.x(s));
  const u01 = (x, s, k) => (((x * (3.1 + k) + s * (5.7 - k * 0.7)) % 1) + 1) % 1; // a steady random per place
  // --- placement of one piece each (they return the seated position, or null)
  const bush = (x, s, yaw, sc, far, hedge) => { // (hedge: the lake's own bushes keep the fuller coarse form on medium)
    if (!inChunk(s) || !dry(x, s, 1.0) || !free(x, s, 0.2)) return null;
    const Ls = low ? (far ? H.bushFar : H.bushLo) : far ? (ctx.tier === 'medium' && !hedge && off(x, s) > 11 ? H.bushFar : H.bushLo) : H.bush, tpl = Ls[Math.floor(u01(x, s, 1) * Ls.length)], R = rotY(yaw), P = [x, fs.at(x, s), s];
    sc = Math.min(sc, 3.1 / tpl.maxY);
    if (off(x, s) < 2.3 + 0.4 * sc && tpl.maxY * sc > 1.3) return null; // (beside the route, or short enough to stand under it)
    seat(fs, tpl, R, sc, sc, sc, P, null, 0.03);
    if (!clearBox(pc, P[0], P[2], P[1], P[1] + tpl.maxY * sc, tpl.r * sc * 0.6, SOFT)) return null;
    const k = (0.85 + 0.3 * u01(x, s, 2)) * (off(x, s) < 5.5 ? 0.64 : 1); // (darker beside the route: pale tubes a metre from the lamps burn out)
    return put(ctx, sw, tpl, P[0], P[1], P[2], R, sc, sc, sc, [k, k, k]) ? P : null;
  };
  const solid = (list, x, s, yaw, sc, embed) => {
    if (!inChunk(s) || !dry(x, s, 1.5)) return null;
    const tpl = list[Math.floor(u01(x, s, 3) * list.length)], R = rotY(yaw), P = [x, fs.at(x, s), s], r = tpl.r * sc;
    if ((tpl.maxY * sc > 1.1 && off(x, s) < 2.6 + r * 0.5) || !free(x, s, r * 0.55)) return null;
    seat(fs, tpl, R, sc, sc, sc, P, null, embed);
    if (!clearBox(pc, P[0], P[2], P[1], P[1] + tpl.maxY * sc, r, SOLID)) return null;
    const k = 0.88 + 0.24 * u01(x, s, 4);
    if (!put(ctx, st, tpl, P[0], P[1], P[2], R, sc, sc, sc, [k, k, k * 0.97])) return null;
    occ.push([x, s, r * 0.55]);
    return { tpl, P, sc, R };
  };
  // (small soft things lying on the floor: mussels, clams, carbonate plates)
  const flat = (list, batch, x, s, yaw, sc, embed, col) => {
    if (!inChunk(s) || !dry(x, s, 0.4) || !free(x, s, 0.3)) return null;
    const tpl = list[Math.floor(u01(x, s, 5) * list.length)], P = [x, fs.at(x, s), s], R = upTo([fs.nx, fs.ny, fs.nz], yaw);
    seat(fs, tpl, R, sc, sc, sc, P, null, embed);
    return put(ctx, batch, tpl, P[0], P[1], P[2], R, sc, sc, sc, col) ? P : null;
  };
  const gas = (x, y, s, k = 1) => {
    const n = Math.round((12 + 12 * u01(x, s, 7)) * k * (low ? 0.6 : 1)) + 4;
    streams.push({ x, y, s, n, rise: 9 + 5 * u01(x, s, 8), speed: 0.26 + 0.14 * u01(x, s, 9), size: 0.012 + 0.008 * u01(x, s, 10), wob: 0.02 + 0.02 * u01(x, s, 11),
      drift: 0.25 * (u01(x, s, 12) - 0.5), spread: 0.05, ph: u01(x, s, 13), mea: 0.06 + 0.06 * u01(x, s, 14) });
  };
  const mound = (x, s, yaw, sc) => {
    const m = solid(H.mound, x, s, yaw, sc, 0.1);
    if (!m) return false;
    const tp = m.tpl.top, w = m.tpl.worms[0];
    const g = (p) => { const lx = p[0] * sc, lz = p[2] * sc; return [m.P[0] + m.R[0] * lx + m.R[2] * lz, m.P[1] + p[1] * sc, m.P[2] - (m.R[6] * lx + m.R[8] * lz)]; };
    const top = g(tp);
    gas(top[0] + 0.3, top[1] - 0.05, top[2], 1.3); gas(top[0] - 0.5, top[1] - 0.2, top[2] + 0.4, 0.8);
    if (w) { const q = g(w); labels.push([NAME.worm, q[0], q[1] + 0.1, q[2]]); }
    pois.push({ type: 'seep-mound', x: m.P[0], y: m.P[1] + 0.5 * sc, s: m.P[2], r: 2, data: { name: NAME.mound, cast: [['seepShrimp', { ring: 1.9 * sc }], ['squatLobster', { ring: 2.3 * sc, n: 5 }, 0.7]] } });
    return true;
  };
  const chim = (x, s, yaw, sc, vent) => {
    const c = solid(H.chim, x, s, yaw, sc, 0.06);
    if (c && vent) { const t = c.tpl.gasTop; gas(c.P[0], c.P[1] + t[1] * c.sc, c.P[2], 0.9); if (labels.length < 6) labels.push([NAME.gas, c.P[0], c.P[1] + t[1] * c.sc + 0.3, c.P[2]]); }
    return c;
  };
  // --- the lakes' own pieces
  for (const L of lakes) {
    if (L.s + L.R + 30 < ctx.s0 || L.s - L.R - 30 > ctx.s1) continue;
    const level = brineLevel(L, ctx.pathY(L.sr));
    for (const it of dressing(L)) {
      const k = it[0], x = it[1], s = it[2];
      if (k === 'm' || k === 'p' || !inChunk(s)) continue;
      if (k === 'u') bush(x, s, it[3], it[4], it[5] > 0.5, true);
      else if (k === 's') solid(H.slab, x, s, it[3], it[4], 0.05);
      else if (k === 'h') chim(x, s, it[3], it[4], it[5] > 0.5);
      else if (k === 'y') mound(x, s, it[3], it[4]);
      else if (k === 'g' && it[5] === 1) gas(x, level + 0.02, s, 1.1);
      else if (k === 'g' && it[5] === 0) gas(x, fs.at(x, s) + 0.03, s, 0.8);
      if (Y.over()) { yield; Y.reset(); }
    }
  }
  // --- a hydrate mound now and then, beside the route
  if (rng() < 0.4) {
    const s = ctx.s0 + 6 + 52 * rng(), x = pc.x(s) + (rng() < 0.5 ? -1 : 1) * (4.9 + 2.5 * rng());
    if (ctx.weightOf(s, KEY) > 0.6 && lakeGap(x, s) > 14) mound(x, s, rng() * TAU, 0.9 + 0.3 * rng());
  }
  yield; Y.reset();
  // --- carpets
  let xa = 1e9, xb = -1e9;
  for (let s = ctx.s0; s <= ctx.s1; s += 4) { const x = pc.x(s); xa = Math.min(xa, x); xb = Math.max(xb, x); }
  const HALF = 21, i0 = Math.floor(xa - HALF - 1), W = Math.ceil(xb + HALF + 1) - i0 + 1, nJ = 65, NV = W * nJ;
  const KD = new Uint8Array(NV), AL = new Float32Array(NV), YY = new Float32Array(NV), NN = new Float32Array(NV * 3);
  for (let j = 0; j < nJ; j++) {
    const s = ctx.s0 + j, px = pc.x(s), wz = sstep(0.35, 0.7, ctx.weightOf(s, KEY));
    for (let i = 0; i < W; i++) {
      const x = i0 + i, o = Math.abs(x - px), k = j * W + i;
      if (o > HALF + 1.5) continue;
      YY[k] = fs.at(x, s) + 0.006; NN[k * 3] = fs.nx; NN[k * 3 + 1] = fs.ny; NN[k * 3 + 2] = fs.nz;
      if (o > HALF || wz <= 0) continue;
      seepAt(x, s, SP);
      const a = SP[1] * KIND_A[SP[0]] * (1 - sstep(15, HALF, o)) * wz;
      if (a <= 0.01) continue;
      const e = lakeGap(x, s);
      if (e < 4.5) continue;
      KD[k] = SP[0]; AL[k] = a * sstep(4.5, 7.5, e);
    }
    if ((j & 3) === 3 && Y.over()) { yield; Y.reset(); }
  }
  yield; Y.reset();
  const film = new Builder(), ids = new Int32Array(4 * NV).fill(-1);
  const fv = (mode, k, i, j) => {
    const q = mode * NV + k;
    if (ids[q] < 0) { const c = MODE_COL[mode]; ids[q] = film.v(i0 + i, YY[k], -j, NN[k * 3], NN[k * 3 + 1], NN[k * 3 + 2], c[0], c[1], c[2], AL[k] > 0 && MODE_OF[KD[k]] === mode ? AL[k] : 0, mode); }
    return ids[q];
  };
  for (let j = 0; j < nJ - 1; j++) {
    for (let i = 0; i < W - 1; i++) {
      const k = j * W + i;
      if (AL[k] + AL[k + 1] + AL[k + W] + AL[k + W + 1] <= 0 || YY[k] === 0 || YY[k + 1] === 0 || YY[k + W] === 0 || YY[k + W + 1] === 0) continue;
      let done = 0;
      for (let c = 0; c < 4; c++) {
        const kk = k + (c & 1) + (c >> 1) * W, md = AL[kk] > 0 ? MODE_OF[KD[kk]] : -1;
        if (md < 0 || (done & (1 << md))) continue;
        done |= 1 << md;
        const a = fv(md, k, i, j), b2 = fv(md, k + 1, i + 1, j), d = fv(md, k + W, i, j + 1), e = fv(md, k + W + 1, i + 1, j + 1);
        film.t(a, b2, d); film.t(b2, e, d);
      }
    }
    if ((j & 7) === 7 && Y.over()) { yield; Y.reset(); }
  }
  yield; Y.reset();
  const carpet = builderMesh(film, H.mat.film, null, 'mid');
  yield; Y.reset();
  // --- the pieces, patch by patch
  const G = 1.6, gj0 = Math.floor(ctx.s0 / G), gj1 = Math.ceil(ctx.s1 / G);
  let poiBed = null, poiCarb = null, poiBush = null, nMat = 0, nGas = 0;
  for (let gj = gj0; gj < gj1; gj++) {
    const px = pc.x((gj + 0.5) * G), gi0 = Math.floor((px - 16.5) / G), gi1 = Math.ceil((px + 16.5) / G);
    for (let gi = gi0; gi <= gi1; gi++) {
      const x = (gi + 0.15 + 0.7 * hh(gi, gj, 1)) * G, s = (gj + 0.15 + 0.7 * hh(gi, gj, 2)) * G;
      if (!inChunk(s)) continue;
      const o = off(x, s);
      if (o > 16 || ctx.weightOf(s, KEY) < 0.35 + 0.4 * hh(gi, gj, 9) || lakeGap(x, s) < 6.3) continue;
      seepAt(x, s, SP);
      const kd = SP[0], sp = SP[1], u = hh(gi, gj, 3), u2 = hh(gi, gj, 4), yaw = hh(gi, gj, 5) * TAU, lat = 0.3 + 0.7 * (1 - sstep(8, 16, o));
      const pcol = [0.72 + 0.25 * u2, 0.72 + 0.25 * u2, 0.7 + 0.24 * u2];
      if (kd === 1 && sp > 0.12) { // a mussel bed
        if (u < 0.62 * sp * lat * (low ? 0.75 : 1)) {
          const cls = o < 5.5 ? H.mussel : o < 10 ? H.musselMid : H.musselLo, P = flat(cls, sm, x, s, yaw, (cls === H.musselLo ? 1.25 : 1.1) + 0.4 * u2, 0.012, SHELL);
          if (P && !poiBed && sp > 0.8 && o > 2.5 && o < 7) poiBed = [x, P[1], s];
        } else if (u > 0.94 && o > 2.6) bush(x, s, yaw, 0.6 + 0.5 * u2, o > farD);
        else if (u > 0.9) flat(H.pave, sm, x, s, yaw, 0.8 + 0.5 * u2, 0.03, pcol);
      } else if ((kd === 2 || kd === 3) && sp > 0.3) { // a bacterial mat: little stands on it; gas comes up through it
        if (u < 0.05) flat(H.clamLo, sm, x, s, yaw, 0.9 + 0.4 * u2, 0, ONE);
        else if (u < 0.09) flat(H.musselMid, sm, x, s, yaw, 0.9 + 0.4 * u2, 0.012, SHELL);
        else if (u < 0.12 && sp > 0.7 && nGas < 5) { const y = fs.at(x, s); gas(x, y + 0.03, s, 1); if (nGas++ < 2) labels.push([NAME.gas, x, y + 0.5, s]); }
        else if (u > 0.98 && sp > 0.8 && nMat < 2) { nMat++; labels.push([NAME.mat, x, fs.at(x, s) + 0.15, s]); }
      } else if (kd === 4 && sp > 0.15) { // clams in dark mud
        if (u < 0.5 * sp * lat) flat(!low && o < 6.5 ? H.clam : H.clamLo, sm, x, s, yaw, 0.9 + 0.5 * u2, 0, ONE);
        else if (u > 0.95) flat(H.musselMid, sm, x, s, yaw, 0.9 + 0.4 * u2, 0.012, SHELL);
      } else if (kd === 5 && sp > 0.12) { // a tubeworm thicket
        if (u < 0.6 * sp * lat) {
          const tall = o > 3.8 && o < 7.5 && hh(gi, gj, 6) < 0.25, P = bush(x, s, yaw, o < 2.6 ? 0.34 + 0.2 * u2 : tall ? 1.7 + 0.6 * u2 : 0.6 + u2 * u2, o > farD);
          if (P && tall && !poiBush) poiBush = [x, P[1], s];
        } else if (u > 0.9) flat(H.musselMid, sm, x, s, yaw, 0.9 + 0.4 * u2, 0.012, SHELL);
      } else if (kd === 6 && sp > 0.12) { // carbonate pavement: plates, a ledge, a chimlet
        const p0 = 0.5 * sp * lat;
        if (u < p0) { const P = flat(H.pave, sm, x, s, yaw, 0.9 + 0.7 * u2, 0.03, pcol); if (P && !poiCarb && sp > 0.7 && o > 2.5 && o < 8) poiCarb = [x, P[1], s]; }
        else if (u < p0 + 0.07 && o > 3.6) solid(H.slab, x, s, yaw, 1.2 + 0.8 * u2, 0.05);
        else if (u > 0.95 && o > 3) chim(x, s, yaw, 0.9 + 0.6 * u2, u2 < 0.5);
        else if (u > 0.91) bush(x, s, yaw, 0.5 + 0.4 * u2, o > farD);
      } else if (u < 0.03) { // bare mud: a lone bush, plate or a few clams
        if (u2 < 0.4) bush(x, s, yaw, 0.5 + 0.5 * u2, true); else if (u2 < 0.7) flat(H.pave, sm, x, s, yaw, 0.8 + 0.4 * u2, 0.03, pcol); else flat(H.clamLo, sm, x, s, yaw, 0.8 + 0.4 * u2, 0, ONE);
      }
      if (Y.over()) { yield; Y.reset(); }
    }
  }
  yield; Y.reset();
  // --- the outer ring: coarse bushes, slabs and mussel clumps where the patches run on into the dark
  const G2 = 4, hj0 = Math.floor(ctx.s0 / G2), hj1 = Math.ceil(ctx.s1 / G2);
  for (let gj = hj0; gj < hj1; gj++) {
    const px = pc.x((gj + 0.5) * G2), gi0 = Math.floor((px - 36) / G2), gi1 = Math.ceil((px + 36) / G2);
    for (let gi = gi0; gi <= gi1; gi++) {
      const x = (gi + 0.1 + 0.8 * hh(gi, gj, 11)) * G2, s = (gj + 0.1 + 0.8 * hh(gi, gj, 12)) * G2;
      if (!inChunk(s)) continue;
      const o = off(x, s);
      if (o < 14.5 || o > 34 || (low && hh(gi, gj, 18) < 0.35) || ctx.weightOf(s, KEY) < 0.5 || lakeGap(x, s) < 6.3) continue;
      seepAt(x, s, SP);
      const kd = SP[0], sp = SP[1], u = hh(gi, gj, 13), u2 = hh(gi, gj, 14), yaw = hh(gi, gj, 15) * TAU, fade = 1 - sstep(24, 34, o);
      let tpl = null, bt = frS, sc = 1, R = null;
      if ((kd === 5 && u < 0.65 * sp * fade + 0.05) || (kd !== 5 && u < 0.07 * fade)) { tpl = H.bushFar[u2 < 0.5 ? 0 : 1]; bt = fr; sc = Math.min(1.3 + 1.0 * u2, 3.1 / tpl.maxY); R = rotY(yaw); }
      else if (kd === 6 && u < 0.45 * sp * fade) { tpl = H.slab[Math.floor(u2 * H.slab.length)]; sc = 1.5 + 0.9 * u2; R = rotY(yaw); }
      else if (kd === 1 && u < 0.5 * sp * fade) { tpl = H.musselLo[u2 < 0.5 ? 0 : 1]; sc = 1.8 + 0.6 * u2; }
      if (!tpl) continue;
      const P = [x, fs.at(x, s), s];
      if (!R) R = upTo([fs.nx, fs.ny, fs.nz], yaw);
      seat(fs, tpl, R, sc, sc, sc, P, null, 0.03);
      put(ctx, bt, tpl, P[0], P[1], P[2], R, sc, sc, sc, ONE);
    }
    if (Y.over()) { yield; Y.reset(); }
  }
  // --- where animals gather: one mussel bed, one pavement and one thicket per chunk
  if (poiBed) pois.push({ type: 'seep-bed', x: poiBed[0], y: poiBed[1] + 0.15, s: poiBed[2], r: 2.5, data: { name: NAME.mussel, cd: 8, cast: [
    ['seepCrab', { ring: 1.5, n: 4 + (ctx.s0 / 64 & 3) }], ['seepSpiderCrab', { ring: 2.4, n: 1 }, 0.3], ['seepEelpout', { kind: 'hover', homeY: poiBed[1] + 0.35, n: 3, spread: 2.5 }, 0.6],
  ] } });
  if (poiCarb) pois.push({ type: 'seep-carb', x: poiCarb[0], y: poiCarb[1] + 0.2, s: poiCarb[2], r: 2.5, data: { name: NAME.slab, cd: 8, cast: [
    ['squatLobster', { ring: 1.4, n: 8 }], ['seepSpiderCrab', { ring: 2.3, n: 1 }, 0.35],
  ] } });
  if (poiBush) pois.push({ type: 'seep-bush', x: poiBush[0], y: poiBush[1] + 0.9, s: poiBush[2], r: 2, data: { name: NAME.bush, cd: 8, cast: [
    ['seepRattail', { kind: 'hover', homeY: poiBush[1] + 1.7, n: 3, spread: 2.5 }, 0.85], ['hagfish', { kind: 'hover', n: 5, spread: 1.5 }, 0.35],
  ] } });
  yield; Y.reset();
  const extra = [carpet, streams.length ? bubbleMesh(ctx, streams, rng) : null].filter(Boolean);
  return { batches: [st, sm, sw, fr, frS], extra, labels, pois };
}

export function register(terrain, env) {
  initNB2Materials();
  H.mat.pale = paleMaterial(MAT.static, 'pale', false); H.mat.sway = paleMaterial(MAT.sway, 'sway', true); H.mat.film = filmMaterial(); H.mat.lake = lakeMaterial();
  unit('brinepool', () => initTemplates());
  // (the layouts yield often, and each yield takes a stage: enough stages that the last one, which drains whatever
  // is left, has nothing left to drain on a slow machine)
  addStaged(terrain, 'bpLake', layoutLake, 30);
  addStaged(terrain, 'bpSeep', layoutSeep, 44);
}
