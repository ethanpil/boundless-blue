// Brine Pool props (zone pack: src/zones/brinepool.js). A cold seep, lit only by the lamps.
// Set piece per segment: the brine lake (zones/brinepool.js cuts its basin and bank into the floor). Here: its
// surface (a level, slowly rolling, mirror-dark sheet with a halocline shimmer where the brine thins at the
// shore), the mussel bank around it, and the seep life beside it: tubeworm bushes, carbonate ledges and chimlets,
// white and orange bacterial mats, clam beds, a mound of methane hydrate with ice worms, strings of gas bubbles.
// The same pieces, smaller, are scattered along the rest of the zone.
// Every chunk the lake reaches builds its own part of the surface and the shore (items are drawn from the lake's
// own random stream and kept by the chunk they stand in), so slices cull well and the far field's footprint grid
// sees the brine in each chunk (nothing of the far field stands in the lake).
import * as THREE from 'three';
import { applyWater } from '../water.js';
import { Builder, Batch, TAU, vn3, fbm3, sstep, rotY, rotZ, mul3, presence, budgetK } from './core.js';
import { MAT } from './materials.js';
import { stoneInto } from './shapes.js';
import { mulberry32 } from '../noise.js';
import { pathXAt } from '../zonekit.js';
import { pathCache, clearBox, SOLID, SOFT, seat, put, setBase, lab, segFor, lowK, upTo, decalDisc, builderMesh, nbFloor, slice } from './nb_common.js';
import { addStaged, chunkRng } from './nb4_common.js';
import { initNB2Materials, bubbleMesh } from './nb2_common.js';
import { brineLakeOf, lakeRad, lakeE, lakePoint, brineLevel } from '../zones/brinepool.js';

const KEY = 'brinepool';
const H = { mat: {}, mussel: [], musselLo: [], bush: [], bushLo: [], slab: [], chim: [], clam: [], mound: [] };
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
            vec3 c = mix(vec3(0.03, 0.024, 0.018), diffuseColor.rgb * (0.55 + 0.9 * m2.b), shell) * (0.7 + 0.6 * m1.r);
            c = mix(c, vec3(0.6, 0.58, 0.52), smoothstep(0.58, 0.74, n.b) * 0.7);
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
// The brine surface. Mirror-dark: it reflects the black water above and, near its horizon, the lamp-lit far bank;
// under the lamps the brine itself shows as a very dark sheet (it is denser and a little turbid), with a crisp
// sheen from the two lamps rolling on slow waves (wave vectors divide 1024 m; noise periods 8, 2 and 1 m). Where
// the brine thins at the shore (aDepth = brine depth, 0 at the waterline) it turns clear and the halocline shows:
// milky streaks wavering over the bottom and a thin bright waterline, which keep a little light at range so the
// outline of the lake carries. Deeper than ~0.3 m the bottom is hidden.
function lakeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0, 0, 0), roughness: 0.9, metalness: 0, transparent: true });
  return applyWater(m, {
    key: 'z-bp-lake', noLight: true, vertexHead: 'attribute float aDepth; varying float vDepth;', fragmentHead: 'varying float vDepth;\nvec3 bpN;',
    patch(sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvDepth = aDepth;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <normal_fragment_maps>', /* glsl */`
          #include <normal_fragment_maps>
          {
            vec2 q = vWPos.xz;
            float p1 = dot(q, vec2(0.9817477, 0.3926991)) - uTime * 0.32;
            float p2 = dot(q, vec2(-0.4908739, 1.1780972)) - uTime * 0.25;
            vec3 g = vec3(0.9817477, 0.0, 0.3926991) * cos(p1) * 0.024 + vec3(-0.4908739, 0.0, 1.1780972) * cos(p2) * 0.018;
            #if WQ > 0
            vec2 o1 = vec2(uTime * 0.006, uTime * 0.004);
            float e = 0.1, h0 = texture2D(uNoiseTex, q / 8.0 + o1).r;
            g += vec3(texture2D(uNoiseTex, (q + vec2(e, 0.0)) / 8.0 + o1).r - h0, 0.0, texture2D(uNoiseTex, (q + vec2(0.0, e)) / 8.0 + o1).r - h0) / e * 0.018;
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
            float F = 0.03 + 0.97 * pow(1.0 - max(dot(-vd, bpN), 0.0), 4.0);
            float farK = smoothstep(7.0, 28.0, dist);
            // the mirror: black water, and near its horizon the pale far bank under the lamps
            float band = 1.0 - smoothstep(0.02, 0.36, Rr.y);
            vec3 col = (waterColor(Rr) * 1.5 + vec3(0.05, 0.06, 0.062) * uLamp * band * (0.5 + 0.5 * farK)) * F * vec3(0.75, 0.95, 1.05);
            // the lamps on the sheet: a faint body and a crisp sheen
            vec3 Vv = normalize(vViewPosition);
            vec3 lit = vec3(0.0);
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
              col += irr * (pow(nh, 260.0) * 1.2 + pow(nh, 70.0) * 0.05) * (0.3 + F);
            }
            col += vec3(0.007, 0.011, 0.012) * lit;
            col += vec3(0.003, 0.006, 0.007) * uLamp * farK;   // (beyond the lamps the sheet keeps a trace of light)
            // halocline at the shore
            float sh = 1.0 - smoothstep(0.0, 0.5, vDepth);
            float rim = 1.0 - smoothstep(0.0, 0.06, vDepth);
            vec2 q2 = vWPos.xz;
            float w1 = texture2D(uNoiseTex, q2 / 2.0 + vec2(uTime * 0.013, -uTime * 0.009)).r;
            float w2 = texture2D(uNoiseTex, q2 / 1.0 - vec2(uTime * 0.011, uTime * 0.017)).g;
            float wav = smoothstep(0.38, 0.7, w1 * 0.6 + w2 * 0.4);
            float glowK = 0.012 + 0.02 * dot(lit, vec3(0.333)) + uLamp * (0.03 + 0.22 * farK);
            col += vec3(0.5, 0.56, 0.56) * (sh * (0.18 + 0.5 * wav) + rim * 0.7) * glowK;
            totalEmissiveRadiance += col;
            diffuseColor.a = clamp(smoothstep(0.0, 0.3, vDepth) * 0.985 + sh * (0.1 + 0.3 * wav) * step(0.0, vDepth), 0.0, 1.0);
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
      o[3] = (CARB[0] + 0.16 * w) * k; o[4] = (CARB[1] + 0.17 * w) * k; o[5] = (CARB[2] + 0.18 * w) * k; o[6] = 0.1; o[7] = key;
    });
  for (let i = 0; i < b.vc; i++) { const y = b.P[i * 3 + 1]; b.P[i * 3] += lean * y * y; }
  b.band = 0.04;
  const t = b.build();
  t.gasTop = [lean * Hh * Hh, Hh - 0.05, 0];
  return lab(t, NAME.chim);
}
// Seep clams: white shells standing half buried in the mud along a crack, a few dead ones lying open.
function clamBed(seed, { n = 12, L = 1.5 } = {}) {
  const b = new Builder(), rng = mulberry32(seed), a0 = rng() * TAU, bend = (rng() - 0.5) * 0.7, base = [];
  for (let k = 0; k < n; k++) {
    const t = (k / Math.max(1, n - 1) - 0.5) * L, off = (rng() - 0.5) * 0.22 + bend * t * t, s = 0.13 + 0.09 * rng();
    const cx = Math.cos(a0) * t - Math.sin(a0) * off, cz = Math.sin(a0) * t + Math.cos(a0) * off;
    const yaw = a0 + (rng() - 0.5) * 1.0, cy = Math.cos(yaw), sy = Math.sin(yaw), dead = rng() < 0.2, kc = 0.85 + 0.25 * rng();
    b.blob(1, (x, y, z, o) => {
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

function initTemplates() {
  if (H.mussel.length) return;
  for (let k = 0; k < 4; k++) H.mussel.push(musselClump(9100 + k * 17, { n: 34 + k * 3, r: 0.55 }));
  for (let k = 0; k < 2; k++) H.musselLo.push(musselClump(9300 + k * 13, { n: 13, r: 0.55, L: 0.22, dead: 0.25 }));
  for (let k = 0; k < 4; k++) H.bush.push(wormBush(9400 + k * 31, { n: 32 + k * 5, r: 0.5 + 0.08 * k, h: 1.3 + 0.3 * k }));
  for (let k = 0; k < 3; k++) H.bushLo.push(wormBush(9500 + k * 29, { n: 17 + k * 2, r: 0.6, h: 1.5 + 0.3 * k, lo: true }));
  for (let k = 0; k < 5; k++) H.slab.push(carbSlab(9600 + k * 23));
  for (let k = 0; k < 4; k++) H.chim.push(chimlet(9700 + k * 19));
  for (let k = 0; k < 3; k++) H.clam.push(clamBed(9800 + k * 11, { n: 9 + k * 3, L: 1.2 + 0.4 * k }));
  for (let k = 0; k < 2; k++) H.mound.push(hydrateMound(9900 + k * 37));
}

// ---------------------------------------------------------------- the lake's own dressing
// Everything that belongs to one lake, drawn once from its seed (no floor needed): [kind, x, s, a, b, c] rows.
// Kinds: m mussel clump (a yaw, b scale, c 1 = far side), u tubeworm bush, s slab, h chimlet, c clam bed,
// y hydrate mound, w white mat, o orange mat, d dark mud, g gas stream (c 1 = out of the brine), p shore POI.
function dressing(L) {
  if (L._dress) return L._dress;
  const rng = mulberry32((L.seed ^ 0x5eeb1a) >>> 0), D = [], side = L.side;
  const add = (k, x, s, a = 0, b = 1, c = 0) => D.push([k, x, s, a, b, c]);
  const off = (x, s) => Math.abs(x - pathXAt(s));
  const at = (s, d) => [pathXAt(s) + side * d, s]; // d metres off the route, on the lake's side (negative: the other)
  // mussels all round the shore: a dense bank on the side the route passes, clumps elsewhere
  for (let th = -Math.PI; th < Math.PI;) {
    const rad = lakeRad(L, th), p1 = lakePoint(L, th, rad + 1), near = off(p1[0], p1[1]) < 19, n = near ? 3 : rng() < 0.6 ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const e = -0.2 + (near ? 3.0 : 2.2) * Math.pow(rng(), 1.6), p = lakePoint(L, th + (rng() - 0.5) * 0.9 / rad, rad + e);
      add('m', p[0], p[1], rng() * TAU, 0.8 + 0.5 * rng(), near ? 0 : 1);
    }
    th += 0.8 / rad;
  }
  // tubeworm bushes behind the far bank (a hedge the lamps pick out) and round both ends
  for (let th = 0.2; th < Math.PI - 0.2;) {
    const rad = lakeRad(L, th), p = lakePoint(L, th, rad + 3 + 3.5 * rng());
    add('u', p[0], p[1], rng() * TAU, 0.95 + 0.6 * rng(), 1);
    if (rng() < 0.3) { const q = lakePoint(L, th + 1.5 / rad, rad + 2.5 + 3 * rng()); add('s', q[0], q[1], rng() * TAU, 0.8 + 0.5 * rng()); }
    th += (3 + 2.4 * rng()) / rad;
  }
  for (const end of [-Math.PI, 0]) for (let i = 0, n = 2 + Math.floor(rng() * 2); i < n; i++) {
    const th = end ? -Math.PI + 0.1 + 0.5 * rng() : -(0.1 + 0.5 * rng()), rad = lakeRad(L, th), p = lakePoint(L, th, rad + 2.6 + 2.6 * rng()); // (the route's side of each end)
    add('u', p[0], p[1], rng() * TAU, 0.9 + 0.5 * rng(), off(p[0], p[1]) > 12 ? 1 : 0);
  }
  // along the route, on the lake's side: the hydrate mound before the lake, clams and mats, carbonate after it
  const s0 = L.sr - L.a - 17 - 5 * rng(), m = at(s0, 4.7 + 1.1 * rng());
  if (lakeE(L, m[0], m[1]) > 3.5) {
    add('y', m[0], m[1], rng() * TAU, 0.9 + 0.25 * rng());
    add('o', m[0] + (rng() - 0.5) * 2, m[1] + (rng() - 0.5) * 2, rng() * TAU, 2.2 + rng());
    add('g', m[0], m[1], 0, 1, 2); // (c 2: from the mound's top)
  }
  const c0 = at(L.sr - L.a - 6 - 4 * rng(), 3.6 + 1.4 * rng());
  if (lakeE(L, c0[0], c0[1]) > 2.5) {
    add('d', c0[0], c0[1], rng() * TAU, 1.9 + 0.6 * rng());
    for (let i = 0; i < 3; i++) add('c', c0[0] + (rng() - 0.5) * 2.2, c0[1] + (rng() - 0.5) * 2.2, rng() * TAU, 0.9 + 0.4 * rng());
    add('w', c0[0] + 1.2, c0[1] - 0.8, rng() * TAU, 1.4 + 0.8 * rng());
  }
  const k0 = at(L.sr + L.a + 5 + 5 * rng(), 4.6 + 1.6 * rng());
  if (lakeE(L, k0[0], k0[1]) > 3) {
    for (let i = 0, n = 3 + Math.floor(rng() * 2); i < n; i++) { const a = rng() * TAU, d = 0.6 + 1.6 * rng(); add('s', k0[0] + Math.cos(a) * d, k0[1] + Math.sin(a) * d, rng() * TAU, 0.85 + 0.5 * rng()); }
    for (let i = 0; i < 2; i++) { const a = rng() * TAU, d = 1 + 1.4 * rng(); add('h', k0[0] + Math.cos(a) * d, k0[1] + Math.sin(a) * d, rng() * TAU, 0.9 + 0.5 * rng(), rng() < 0.6 ? 1 : 0); }
    add('o', k0[0], k0[1], rng() * TAU, 2 + rng());
    for (let i = 0; i < 3; i++) { const p = at(k0[1] + 1 + 3 * rng(), 7.5 + 3 * rng()); if (lakeE(L, p[0], p[1]) > 1.5) add('u', p[0], p[1], rng() * TAU, 0.9 + 0.5 * rng()); }
  }
  // a little on the other side of the route, so the frame is not empty when the view turns
  for (let i = 0, n = 4 + Math.floor(rng() * 2); i < n; i++) {
    const p = at(L.sr - L.a - 6 + (i + rng()) * ((2 * L.a + 12) / n), -(4.4 + 5 * rng())), k = rng() < 0.6 ? 'u' : 's';
    for (let q = 0, m = 2 + Math.floor(rng() * 2); q < m; q++) { const a = rng() * TAU, d = q ? 0.8 + 1.3 * rng() : 0; add(k, p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d, rng() * TAU, 0.85 + 0.5 * rng()); }
    if (k === 's' && rng() < 0.6) add('h', p[0] + 1.2, p[1] - 0.9, rng() * TAU, 0.9 + 0.5 * rng(), rng() < 0.5 ? 1 : 0);
    if (rng() < 0.6) add(rng() < 0.6 ? 'w' : 'o', p[0] + 1, p[1] + 0.6, rng() * TAU, 1.2 + rng());
  }
  // white and orange mats on the bank, gas rising through the brine and out of the bank
  for (let i = 0; i < 7; i++) {
    const th = -Math.PI / 2 + (rng() - 0.5) * 2.4, rad = lakeRad(L, th), p = lakePoint(L, th, rad + 2.6 + 2 * rng());
    add(rng() < 0.65 ? 'w' : 'o', p[0], p[1], rng() * TAU, 0.9 + 1.1 * rng());
  }
  for (let i = 0; i < 3; i++) { const th = -Math.PI / 2 + (i - 1) * 0.55 + (rng() - 0.5) * 0.3, rad = lakeRad(L, th), p = lakePoint(L, th, rad - 2 - 3.5 * rng()); add('g', p[0], p[1], 0, 1, 1); }
  for (let i = 0; i < 2; i++) { const th = -Math.PI / 2 + (rng() - 0.5) * 1.6, rad = lakeRad(L, th), p = lakePoint(L, th, rad + 1.2 + 1.5 * rng()); add('g', p[0], p[1], 0, 1, 0); }
  // where animals gather on the near shore
  for (const dth of [-0.42, 0.46]) { const th = -Math.PI / 2 + dth, rad = lakeRad(L, th), p = lakePoint(L, th, rad + 1.7); add('p', p[0], p[1]); }
  return (L._dress = D);
}
const lakesOf = (ctx) => { const out = []; for (const g of ctx.segments) { const L = brineLakeOf(g); if (L) out.push(L); } return out; };

// ---------------------------------------------------------------- chain A: the lake, its bank and its mussels
function* layoutLake(ctx) {
  const Y = slice(2);
  if (presence(ctx, KEY) <= 0) return null;
  const lakes = lakesOf(ctx).filter((L) => L.s + L.R + 6 > ctx.s0 && L.s - L.R - 6 < ctx.s1);
  if (!lakes.length) return null;
  const fs = nbFloor(ctx), lk = lowK(ctx), inChunk = (s) => s >= ctx.s0 && s < ctx.s1;
  const near = new Batch(H.mat.pale, 60000 * lk); near.lod = 'mid'; near.soft = true;
  const farB = new Batch(H.mat.pale, 16000); farB.soft = true;
  const labels = [], pois = [], extra = [];
  for (const L of lakes) {
    const level = brineLevel(L, ctx.pathY(L.sr));
    // ---- the surface: a 1 m lattice (global, so the parts of neighbouring chunks meet), brine depth per vertex
    const b = new Builder(), depth = [], x0 = Math.floor(L.x - L.R - 2), x1 = Math.ceil(L.x + L.R + 2);
    const j0 = Math.max(Math.floor(L.s - L.R - 2), ctx.s0), j1 = Math.min(Math.ceil(L.s + L.R + 2), ctx.s1), W = x1 - x0 + 1, nJ = Math.max(0, j1 - j0 + 1);
    const E = new Float32Array(W * nJ), id = new Int32Array(W * nJ).fill(-1);
    for (let j = 0; j < nJ; j++) for (let i = 0; i < W; i++) E[j * W + i] = lakeE(L, x0 + i, j0 + j);
    const vert = (i, j) => {
      const k = j * W + i;
      if (id[k] < 0) { id[k] = b.v(x0 + i, level, -(j0 + j - ctx.s0), 0, 1, 0, 1, 1, 1); depth.push(Math.max(-1, level - fs.at(x0 + i, j0 + j))); }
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
    yield;
    const lm = builderMesh(b, H.mat.lake, { aDepth: [depth, 1] });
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
    // ---- the bank: a carpet of mussels and pale film all round the shore (a decal that follows the floor)
    const film = new Builder(), ES = [-0.8, -0.15, 0.9, 2.3, 3.7], AL = [0, 0.85, 1, 0.7, 0];
    for (let th = -Math.PI; th < Math.PI;) {
      const rad = lakeRad(L, th), dth = 1.15 / rad, th1 = Math.min(Math.PI, th + dth), mid = lakePoint(L, th + dth / 2, rad);
      if (inChunk(mid[1])) {
        const v0 = film.vc;
        for (const t of [th, th1]) {
          const r = lakeRad(L, t);
          for (let k = 0; k < 5; k++) { const p = lakePoint(L, t, r + ES[k]), y = fs.at(p[0], p[1]); film.v(p[0], y, -(p[1] - ctx.s0), fs.nx, fs.ny, fs.nz, TAN2[0], TAN2[1], TAN2[2], AL[k], 0); }
        }
        for (let k = 0; k < 4; k++) { // (th runs counter-clockwise in (x, s) when the lake lies on the -x side)
          const a = v0 + k, c = v0 + 5 + k;
          if (L.side < 0) { film.t(a, a + 1, c + 1); film.t(a, c + 1, c); } else { film.t(a, c + 1, a + 1); film.t(a, c, c + 1); }
        }
      }
      th = th1;
      if (Y.over()) { yield; Y.reset(); }
    }
    yield;
    const fm = builderMesh(film, H.mat.film);
    if (fm) extra.push(fm);
    // ---- mussel clumps, shore POIs, the lake's own POI and label
    for (const it of dressing(L)) {
      const x = it[1], s = it[2];
      if (it[0] === 'p') {
        if (!inChunk(s)) continue;
        const y = fs.at(x, s);
        pois.push({ type: 'brine-shore', x, y: y + 0.15, s, r: 2.5, data: { name: NAME.mussel, cast: [
          ['squatLobster', { ring: 1.3, n: 4 + ((x * 7) & 3) }], ['seepSpiderCrab', { ring: 2, n: 1 }, 0.75], ['seepShrimp', { ring: 0.9 }, 0.8],
          ['seepEelpout', { kind: 'hover', homeY: y + 0.35, n: 3, spread: 2.5 }, 0.6],
        ] } });
        continue;
      }
      if (it[0] !== 'm' || !inChunk(s)) continue;
      const far = it[5] > 0.5;
      if (!far && lk < 1 && ((x * 13.7 + s * 7.3) % 1 + 1) % 1 > 0.72) continue; // (low tier: a thinner bank)
      const tpl = (far ? H.musselLo : H.mussel)[Math.floor((((x * 3.1 + s * 5.7) % 1 + 1) % 1) * (far ? H.musselLo.length : H.mussel.length))];
      const P = [x, fs.at(x, s), s], R = upTo([fs.nx, fs.ny, fs.nz], it[3]), sc = it[4] * (far ? 1.25 : 1);
      seat(fs, tpl, R, sc, sc, sc, P, null, 0.012);
      const k = 0.85 + 0.3 * (((x * 5.3 + s * 2.9) % 1 + 1) % 1);
      put(ctx, far ? farB : near, tpl, P[0], P[1], P[2], R, sc, sc, sc, [k, k * 0.97, k * 0.92]);
      if (Y.over()) { yield; Y.reset(); }
    }
    // the camera's subject: a point on the brine between the near shore and the middle; the label at the waterline
    const th = -Math.PI / 2, rad = lakeRad(L, th), c = lakePoint(L, th, rad * 0.45), w = lakePoint(L, th, rad - 0.6);
    if (inChunk(c[1])) pois.push({ type: 'brine-lake', x: c[0], y: level - 0.3, s: c[1], r: 3, data: { name: NAME.lake, level } });
    if (inChunk(w[1])) labels.push([NAME.lake, w[0], level + 0.25, w[1]]);
  }
  return { batches: [near, farB], extra, labels, pois };
}

// ---------------------------------------------------------------- chain B: seep life beside the lake and along the zone
const WHITE = [0.42, 0.42, 0.39], ORANGE = [0.46, 0.31, 0.14], MUD = [0.03, 0.03, 0.028];
function* layoutSeep(ctx) {
  const Y = slice(2);
  if (presence(ctx, KEY) <= 0) return null;
  if (!segFor(ctx, ctx.s0 + 32, KEY)) return null;
  const fs = nbFloor(ctx), pc = pathCache(ctx), bk = budgetK(ctx, KEY), lk = lowK(ctx), rng = chunkRng(ctx, 0xb51e), low = ctx.tier === 'low';
  const st = new Batch(H.mat.pale, 60000 * bk); st.lod = 'mid';
  const sw = new Batch(H.mat.sway, 70000 * bk * lk); sw.lod = 'mid'; sw.soft = true;
  const dec = new Builder(), labels = [], pois = [], streams = [], occ = [];
  const lakes = lakesOf(ctx), inChunk = (s) => s >= ctx.s0 && s < ctx.s1;
  const dry = (x, s, pad) => { for (const L of lakes) if (lakeE(L, x, s) < pad) return false; return true; };
  const free = (x, s, r) => { for (const o of occ) if (Math.hypot(x - o[0], s - o[1]) < r + o[2]) return false; return true; };
  const off = (x, s) => Math.abs(x - pc.x(s));
  const u01 = (x, s, k) => (((x * (3.1 + k) + s * (5.7 - k * 0.7)) % 1) + 1) % 1; // a steady random per place
  // --- placement of one piece each (all return true when placed)
  const bush = (x, s, yaw, sc, far) => {
    if (!inChunk(s) || !dry(x, s, 1.0) || off(x, s) < 2.3 + 0.4 * sc) return false;
    const L = far || low ? H.bushLo : H.bush, tpl = L[Math.floor(u01(x, s, 1) * L.length)], R = rotY(yaw), P = [x, fs.at(x, s), s];
    seat(fs, tpl, R, sc, sc, sc, P, null, 0.03);
    if (!clearBox(pc, P[0], P[2], P[1], P[1] + tpl.maxY * sc, tpl.r * sc * 0.6, SOFT)) return false;
    const k = 0.85 + 0.3 * u01(x, s, 2);
    return put(ctx, sw, tpl, P[0], P[1], P[2], R, sc, sc, sc, [k, k, k]);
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
  const clams = (x, s, yaw, sc) => {
    if (!inChunk(s) || !dry(x, s, 1.2)) return false;
    const tpl = H.clam[Math.floor(u01(x, s, 5) * H.clam.length)], R = rotY(yaw), P = [x, fs.at(x, s), s];
    seat(fs, tpl, R, sc, sc, sc, P, null, 0.0);
    return put(ctx, st, tpl, P[0], P[1], P[2], R, sc, sc, sc, [1, 1, 1]);
  };
  const film = (x, s, yaw, r, col, mode) => {
    if (!inChunk(s) || !dry(x, s, 0.3)) return false;
    decalDisc(dec, fs, ctx, x, s, r, r * (0.6 + 0.35 * u01(x, s, 6)), yaw, col, mode, 0.95, 4, 14);
    return true;
  };
  const gas = (x, y, s, k = 1) => {
    const n = Math.round((12 + 12 * u01(x, s, 7)) * k * (low ? 0.6 : 1)) + 4;
    streams.push({ x, y, s, n, rise: 9 + 5 * u01(x, s, 8), speed: 0.26 + 0.14 * u01(x, s, 9), size: 0.012 + 0.008 * u01(x, s, 10), wob: 0.02 + 0.02 * u01(x, s, 11),
      drift: 0.25 * (u01(x, s, 12) - 0.5), spread: 0.05, ph: u01(x, s, 13), mea: 0.06 + 0.06 * u01(x, s, 14) });
  };
  const mussels = (x, s, yaw, sc) => {
    if (!inChunk(s) || !dry(x, s, 0.2)) return false;
    const tpl = H.mussel[Math.floor(u01(x, s, 15) * H.mussel.length)], P = [x, fs.at(x, s), s], R = upTo([fs.nx, fs.ny, fs.nz], yaw);
    seat(fs, tpl, R, sc, sc, sc, P, null, 0.012);
    return put(ctx, st, tpl, P[0], P[1], P[2], R, sc, sc, sc, [1, 0.97, 0.92]);
  };
  const mound = (x, s, yaw, sc) => {
    const m = solid(H.mound, x, s, yaw, sc, 0.1);
    if (!m) return false;
    const tp = m.tpl.top, w = m.tpl.worms[0];
    const g = (p) => { const lx = p[0] * sc, lz = p[2] * sc; return [m.P[0] + m.R[0] * lx + m.R[2] * lz, m.P[1] + p[1] * sc, m.P[2] - (m.R[6] * lx + m.R[8] * lz)]; };
    const top = g(tp);
    gas(top[0] + 0.3, top[1] - 0.05, top[2], 1.3); gas(top[0] - 0.5, top[1] - 0.2, top[2] + 0.4, 0.8);
    if (w) { const q = g(w); labels.push([NAME.worm, q[0], q[1] + 0.1, q[2]]); }
    pois.push({ type: 'seep-mound', x: m.P[0], y: m.P[1] + 0.5 * sc, s: m.P[2], r: 2, data: { name: NAME.mound, cast: [['seepShrimp', { ring: 1.9 * sc }], ['squatLobster', { ring: 2.3 * sc, n: 3 }, 0.6]] } });
    return true;
  };
  // --- the lakes' own pieces
  for (const L of lakes) {
    const level = brineLevel(L, ctx.pathY(L.sr));
    for (const it of dressing(L)) {
      const k = it[0], x = it[1], s = it[2];
      if (k === 'm' || k === 'p' || !inChunk(s)) continue;
      if (k === 'u') bush(x, s, it[3], it[4], it[5] > 0.5);
      else if (k === 's') solid(H.slab, x, s, it[3], it[4], 0.05);
      else if (k === 'h') { const c = solid(H.chim, x, s, it[3], it[4], 0.06); if (c && it[5] > 0.5) { const t = c.tpl.gasTop; gas(c.P[0], c.P[1] + t[1] * c.sc, c.P[2], 0.9); labels.push([NAME.gas, c.P[0], c.P[1] + t[1] * c.sc + 0.3, c.P[2]]); } }
      else if (k === 'c') clams(x, s, it[3], it[4]);
      else if (k === 'y') mound(x, s, it[3], it[4]);
      else if (k === 'w') film(x, s, it[3], it[4], WHITE, 1);
      else if (k === 'o') film(x, s, it[3], it[4], ORANGE, 2);
      else if (k === 'd') film(x, s, it[3], it[4], MUD, 3);
      else if (k === 'g' && it[5] === 1) gas(x, level + 0.02, s, 1.1);
      else if (k === 'g' && it[5] === 0) gas(x, fs.at(x, s) + 0.03, s, 0.8);
      if (Y.over()) { yield; Y.reset(); }
    }
  }
  yield;
  // --- seep patches along the rest of the zone: 3.6-13 m off the route, alternating sides
  const own = (s) => { for (const L of lakes) if (s > L.sr - L.a - 27 && s < L.sr + L.a + 16) return true; return false; };
  const nP = Math.round((5.5 + 2.5 * rng()) * bk);
  let bushPoi = false;
  for (let i = 0; i < nP; i++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + 3 + (i + rng()) * (58 / nP), side = (i + (rng() < 0.3 ? 1 : 0)) % 2 ? 1 : -1, d = 0.6 + 11.5 * Math.pow(rng(), 1.35), x = pc.x(s) + side * d, kind = rng();
    if (own(s) || ctx.weightOf(s, KEY) < 0.5 || !dry(x, s, 6)) continue;
    if (kind < 0.4) { // tubeworm bushes, a mat at their feet
      const n = 3 + Math.floor(rng() * 4), bx = pc.x(s) + side * Math.max(d, 3.4), bd = Math.max(d, 3.4);
      let any = false;
      for (let q = 0; q < n; q++) { const a = rng() * TAU, r = q ? 0.7 + 1.8 * rng() : 0; any = bush(bx + Math.cos(a) * r, s + Math.sin(a) * r, rng() * TAU, (q ? 0.8 : 1.15) + 0.5 * rng(), bd > 10) || any; }
      film(x + 0.8, s + 0.5, rng() * TAU, 1.3 + rng(), WHITE, 1);
      if (rng() < 0.5) for (let q = 0; q < 3; q++) mussels(x + (rng() - 0.5) * 1.6, s + (rng() - 0.5) * 1.6, rng() * TAU, 0.8 + 0.4 * rng());
      if (any && !bushPoi && bd < 9 && inChunk(s)) { bushPoi = true; pois.push({ type: 'seep-bush', x: bx, y: fs.at(bx, s) + 0.7, s, r: 2, data: { name: NAME.bush, cast: [['seepEelpout', { kind: 'hover', n: 3, spread: 2 }, 0.7], ['hagfish', { kind: 'hover', n: 5, spread: 1.5 }, 0.35]] } }); }
    } else if (kind < 0.66) { // carbonate: a ledge (big slabs) or loose slabs, a chimlet or two, an orange mat
      const big = d > 4.5 && rng() < 0.55;
      for (let q = 0, n = 2 + Math.floor(rng() * 3); q < n; q++) { const a = rng() * TAU, r = q ? (big ? 1.6 : 0.8) + 1.5 * rng() : 0; solid(H.slab, x + Math.cos(a) * r, s + Math.sin(a) * r, rng() * TAU, (big && q < 2 ? 1.7 : 0.8) + 0.6 * rng(), 0.05); }
      for (let q = 0, n = Math.floor(rng() * 2.6); q < n; q++) {
        const a = rng() * TAU, r = 1 + 1.5 * rng(), c = solid(H.chim, x + Math.cos(a) * r, s + Math.sin(a) * r, rng() * TAU, 0.85 + 0.5 * rng(), 0.06);
        if (c && rng() < 0.45) { const t = c.tpl.gasTop; gas(c.P[0], c.P[1] + t[1] * c.sc, c.P[2], 0.9); }
      }
      film(x, s, rng() * TAU, 1.6 + rng(), ORANGE, 2);
    } else if (kind < 0.8) { // clams in dark mud, a white mat beside them
      film(x, s, rng() * TAU, 1.7 + 0.7 * rng(), MUD, 3);
      for (let q = 0, n = 1 + Math.floor(rng() * 2.4); q < n; q++) clams(x + (rng() - 0.5) * 1.8, s + (rng() - 0.5) * 1.8, rng() * TAU, 0.9 + 0.4 * rng());
      film(x + 1.3, s - 0.7, rng() * TAU, 1.1 + 0.8 * rng(), WHITE, 1);
    } else if (kind < 0.92) { // a mussel patch round a slab
      solid(H.slab, x, s, rng() * TAU, 0.8 + 0.4 * rng(), 0.05);
      film(x, s, rng() * TAU, 1.9, TAN2, 0);
      for (let q = 0, n = Math.round((7 + 6 * rng()) * lk); q < n; q++) { const a = rng() * TAU, r = 0.5 + 1.2 * Math.sqrt(rng()); mussels(x + Math.cos(a) * r, s + Math.sin(a) * r, rng() * TAU, 0.8 + 0.4 * rng()); }
    } else { // mats and a gas stream
      film(x, s, rng() * TAU, 1.8 + 1.4 * rng(), rng() < 0.5 ? WHITE : ORANGE, rng() < 0.5 ? 1 : 2);
      film(x - 1.5, s + 1, rng() * TAU, 1 + rng(), WHITE, 1);
      if (inChunk(s)) { const y = fs.at(x, s); gas(x, y + 0.03, s, 1); labels.push([NAME.gas, x, y + 0.5, s]); }
    }
  }
  yield;
  const decals = builderMesh(dec, H.mat.film, null, 'mid');
  yield;
  const extra = [decals, streams.length ? bubbleMesh(ctx, streams, rng) : null].filter(Boolean);
  return { batches: [st, sw], extra, labels, pois };
}

export function register(terrain, env) {
  initNB2Materials();
  H.mat.pale = paleMaterial(MAT.static, 'pale', false); H.mat.sway = paleMaterial(MAT.sway, 'sway', true); H.mat.film = filmMaterial(); H.mat.lake = lakeMaterial();
  initTemplates();
  // (the layouts yield often, and each yield takes a stage: enough stages that the last one, which drains whatever
  // is left, has nothing left to drain on a slow machine)
  addStaged(terrain, 'bpLake', layoutLake, 28);
  addStaged(terrain, 'bpSeep', layoutSeep, 26);
}
