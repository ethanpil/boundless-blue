// Southern Reef (zones/rockyreef.js): a temperate rocky reef of southern Australia. The terrain is stepped rock
// ledges cut by sand gutters; here the rock disappears under invertebrates. Jewel-anemone carpets cover the ledge
// faces and boulder flanks (low cushions pressed onto the rock; the carpet material here, jewelMaterial, draws their
// polyps and frayed outlines), with sponge gardens (finger, vase and encrusting sponges), sea tulips, lace bryozoans
// and sea fans; low golden kelp stands on the tops; red algae and seagrass grow in the gutters, with urchins and sea
// stars. Each segment has its own community (zones/rockyreef.js rrCommunity) and rock (granite or limestone).
// Ledge banks (rrBankAt: a raised step beside the route, on alternating sides) are faced with boulders and lip slabs.
// The level rock between carries no skin of patches: only the floor's own tint and soft colour stains (decals).
// The cuttlefish grounds (rrGrounds: level benches beside the route) get a rim of crevice rocks and a
// 'cuttle-ground' POI with display spots; 'seadragon' POIs sit in the kelp, 'sponge-garden' POIs in the gardens.
import * as THREE from 'three';
import { applyWater } from '../water.js';
import { Builder, Batch, TAU, presence, budgetK, CHUNK, vn3, fbm3, sat, sstep, lerp, rotY } from './core.js';
import { MAT } from './materials.js';
import { unit } from './units.js';
import { sv } from '../biomes.js';
import { urchin, seastar, tuft, pebblePatch, grassPatch, seaFan, tubeSponges } from './shapes.js';
import { encrust, featherStar, ground } from './nb_shapes.js';
import { pathCache, clearBox, SOFT, seat, put, upTo, mix3, nrm, segFor, recipe, lowK, slice, nbFloor, decalDisc, builderMesh, NBMAT, lab, setBase, statWrap } from './nb_common.js';
import { poolOf, planned, itemSpots, seatOnItem, stagedNB2, NB2, initNB2Materials } from './nb2_common.js';
import { NB3, Space, initNB3Materials } from './nb3_common.js';
import { rockJob, drain, tiered } from './rock_recipes.js';
import { provide } from './rock_gen.js';
import { IBatch, iput, rr, pick, chunkRng, L, once, segSeed, grips, pressOn, gridded, warmTpl, addStaged } from './nb4_common.js';
import { mulberry32 } from '../noise.js';
import { rrGutter, rrGrounds, rrBench, rrCommunity, rrBankAt, BANK0 } from '../zones/rockyreef.js';

const KEY = 'rockyreef';
const Z = {};
// (dark: the sway material adds the glow of thin blades against the sun)
const STIPE = [0.16, 0.1, 0.035], BLADE = [0.27, 0.15, 0.028];
// NOT on screen yet: these facts wait for a source check. No source page for them has been opened and read (the
// build environment could not reach any), and none is recorded yet. Until then every label here passes no fact.
export const PENDING_FACT = {
  kelp: 'Golden kelp is the dominant seaweed of the Great Southern Reef, some 8,000 km of temperate reef around southern Australia.',
  jewel: 'Jewel anemones multiply by splitting in two, so they are found packed together in close groups.',
  tulip: 'A sea tulip is a stalked sea squirt; its bright colour comes from a sponge growing over it.',
  ground: 'Giant Australian cuttlefish gather on rocky reef to breed in winter, and the males far outnumber the females.',
};

// ---------------------------------------------------------------- templates
// corrugated, twisted strap from p along d (unit), drooping by `droop` per segment (sway amplitude sw0 .. sw1)
function strap(b, rng, p, d, Lb, W, sw0, sw1, droop, col, segs) {
  let side = [-d[2], 0, d[0]];
  const sl = Math.hypot(side[0], side[2]);
  side = sl > 1e-3 ? [side[0] / sl, 0, side[2] / sl] : [1, 0, 0];
  const tw0 = (rng() < 0.5 ? -1 : 1) * (0.2 + rng() * 0.7), twist = (rng() - 0.5) * 1.0, ruf = W * (0.2 + 0.35 * rng()), k = rng() * 10;
  let q = p.slice(), dir = d.slice();
  const v0 = b.vc;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, w = i === segs ? W * 0.3 : W * Math.pow(Math.sin(Math.min(1, t * 0.85 + 0.15) * Math.PI), 0.6);
    const ux = side[1] * dir[2] - side[2] * dir[1], uy = side[2] * dir[0] - side[0] * dir[2], uz = side[0] * dir[1] - side[1] * dir[0];
    const ul = Math.hypot(ux, uy, uz) || 1, tw = tw0 + twist * t, ct = Math.cos(tw), st = Math.sin(tw);
    const wx = side[0] * ct + ux / ul * st, wy = uy / ul * st, wz = side[2] * ct + uz / ul * st;
    const nx = wy * dir[2] - wz * dir[1], ny = wz * dir[0] - wx * dir[2], nz = wx * dir[1] - wy * dir[0];
    const rf = ruf * Math.sin(t * 9 + k) * (i ? 1 : 0), c = 0.74 + 0.45 * t, f = lerp(sw0, sw1, t);
    b.v(q[0] - wx * w + nx * rf, q[1] - wy * w + ny * rf, q[2] - wz * w + nz * rf, 0, 1, 0, col[0] * c, col[1] * c, col[2] * c, f, 1);
    b.v(q[0] + wx * w + nx * rf, q[1] + wy * w + ny * rf, q[2] + wz * w + nz * rf, 0, 1, 0, col[0] * c, col[1] * c, col[2] * c, f, 1);
    dir = nrm([dir[0], dir[1] - droop * (0.6 + 0.8 * rng()), dir[2]]);
    const stp = Lb / segs;
    q = [q[0] + dir[0] * stp, q[1] + dir[1] * stp, q[2] + dir[2] * stp];
  }
  const i0 = b.I.length;
  for (let i = 0; i < segs; i++) { const a = v0 + i * 2; b.t(a, a + 2, a + 1); b.t(a + 1, a + 2, a + 3); }
  b.smooth(v0, i0);
}
// Golden kelp (Ecklonia radiata): a small holdfast, a stiff stipe a third to half of the plant's height and a mop of
// strap-like laterals either side of a central blade. About a metre tall; sways as kelp does (sway style 1).
// far: the coarse plant for stands more than ~12 m from the route (5-6 broad laterals, about 40 triangles).
export function* goldenKelp(seed, { tier = 'high', H = 0.9, far = false } = {}) {
  const b = new Builder(), rng = mulberry32(seed * 6151 + 5), lo = tier === 'low' || far, med = tier === 'medium';
  const hue = [0.9 + rng() * 0.25, 0.88 + rng() * 0.22, 0.7 + rng() * 0.5], amp = 0.26 * H + 0.06, swAt = (y) => amp * Math.pow(sat(y / H), 1.4);
  const hs = H * (0.3 + rng() * 0.22), la = rng() * TAU, lean = 0.08 + rng() * 0.22;
  if (!lo && !med) b.lathe(6, 2, (v) => [0.05 * (1 - v * 0.75) + 0.008, v * 0.05], (a, v) => 1 + 0.3 * vn3(Math.cos(a) * 3, v * 3, Math.sin(a) * 3, seed),
    (v, a, x, y, z, o) => { o[3] = STIPE[0] * 0.8; o[4] = STIPE[1] * 0.8; o[5] = STIPE[2] * 0.8; o[6] = 0; o[7] = 1; });
  const top = [Math.cos(la) * lean * hs, hs, Math.sin(la) * lean * hs], rs = (lo ? 0.02 : 0.014) * (0.85 + 0.4 * rng());
  b.tube([[0, 0.0, 0], [top[0] * 0.4, hs * 0.5, top[2] * 0.4], top], [rs * 1.2, rs, rs * 0.9], lo ? 3 : 4,
    (v, a, x, y, z, o) => { const c = 0.75 + 0.4 * v; o[3] = STIPE[0] * c * hue[0]; o[4] = STIPE[1] * c * hue[1]; o[5] = STIPE[2] * c * hue[2]; o[6] = swAt(y); o[7] = 1; });
  yield;
  // the central blade carries on from the stipe; laterals leave it alternately left and right and droop into a mop
  const Lc = H - hs, dir = nrm([Math.cos(la) * (lean + 0.2), 1, Math.sin(la) * (lean + 0.2)]), sd = nrm([-dir[2], 0, dir[0]]);
  const colOf = () => { const hb = 0.82 + rng() * 0.36, gb = rng() * 0.18; return [BLADE[0] * hue[0] * hb * (1 - gb * 0.5), BLADE[1] * hue[1] * hb, BLADE[2] * hue[2] * hb * (1 + gb)]; };
  strap(b, rng, top, dir, Lc * 1.05, (far ? 0.13 : lo ? 0.1 : 0.07) * (0.8 + 0.4 * rng()), swAt(hs), swAt(H) + 0.06, 0.1 + rng() * 0.15, colOf(), lo ? 2 : med ? 3 : 4);
  const nLat = far ? 5 + ((rng() * 2) | 0) : lo || med ? 8 + ((rng() * 3) | 0) : 12 + ((rng() * 6) | 0);
  for (let k = 0; k < nLat; k++) {
    // (most of them from the lower half of the blade, the longest lowest: they hang round the stipe as a mop)
    const t = 0.03 + 0.62 * Math.pow((k + rng() * 0.8) / nLat, 1.3), q = [top[0] + dir[0] * Lc * t, top[1] + dir[1] * Lc * t, top[2] + dir[2] * Lc * t];
    const s = k % 2 ? 1 : -1, tw = (rng() - 0.5) * 2.2, up = 0.25 + rng() * 0.45;
    const d = nrm([sd[0] * s * Math.cos(tw) + dir[0] * 0.2 + Math.sin(tw) * sd[2], up, sd[2] * s * Math.cos(tw) + dir[2] * 0.2 - Math.sin(tw) * sd[0]]);
    const sw = swAt(Math.min(H, q[1]));
    strap(b, rng, q, d, (0.55 + rng() * 0.35) * H * (1 - 0.4 * t), (far ? 0.125 : lo ? 0.085 : 0.06) * (0.75 + 0.5 * rng()), sw, sw + 0.1 + rng() * 0.08, 0.3 + rng() * 0.22, colOf(), far ? 2 : 3);
    if (k % 5 === 4) yield;
  }
  b.band = 0.03;
  const t = b.build();
  lab(t, 'Golden kelp', null);
  t.solid = false; t.nbH = H; t.nbR = 0.3 * H;
  return t;
}
// Sea tulips (Pyura): knobbly heads on thin stalks, leaning the same way, in a cluster. Neutral colour: the
// instance tint is the sponge that covers the cluster.
function seaTulips(seed, { n = 5, H = 0.4, lo = false } = {}) {
  const b = new Builder(), rng = mulberry32(seed * 7331 + 11), la = rng() * TAU;
  for (let k = 0; k < n; k++) {
    const h = H * (0.55 + 0.6 * rng()), a = la + (rng() - 0.5) * 1.2, lean = 0.12 + rng() * 0.3, sp = 0.05 * Math.sqrt(n);
    const x0 = (rng() - 0.5) * 2 * sp, z0 = (rng() - 0.5) * 2 * sp, pts = [], amp = 0.32 * h;
    for (let i = 0; i <= 3; i++) { const t = i / 3; pts.push([x0 + Math.cos(a) * lean * h * t * t, h * t * (1 - 0.08 * t), z0 + Math.sin(a) * lean * h * t * t]); }
    b.tube(pts, [0.008, 0.0065, 0.006, 0.0075], 3, (v, an, x, y, z, o) => { const c = 0.5 + 0.2 * v; o[3] = c; o[4] = c * 0.8; o[5] = c * 0.7; o[6] = amp * v * v; o[7] = 0; });
    const e = pts[3], hr = 0.03 + rng() * 0.022, el = 1.35 + rng() * 0.5, sd = seed + k * 7;
    b.blob(lo ? 0 : 1, (x, y, z, o) => {
      const d = hr * (1 + 0.28 * vn3(x * 3 + sd, y * 3, z * 3, sd));
      o[0] = e[0] + x * d + Math.cos(a) * lean * hr * (y + 1) * 0.6; o[1] = e[1] + hr * el * 0.85 + y * d * el; o[2] = e[2] + z * d + Math.sin(a) * lean * hr * (y + 1) * 0.6;
      const c = 0.8 + 0.35 * vn3(x * 5, y * 5, z * 5, sd + 3); o[3] = o[4] = o[5] = c; o[6] = amp; o[7] = 0;
    });
  }
  const t = b.build();
  t.solid = false; t.nbR = 0.12 * Math.sqrt(n);
  return lab(t, 'Sea tulips', null);
}
// Finger sponge: a clump of upright, blunt fingers, some forked (pore texture; the tint gives the colour)
function fingerSponge(seed, { n = 5, H = 0.32, lo = false } = {}) {
  const b = new Builder(), rng = mulberry32(seed * 4093 + 3);
  const finger = (p0, a, lean, Lf, r0, fork) => {
    const pts = [p0], rad = [r0 * 1.1], ns = lo ? 2 : 3, wig = rng() * 6;
    for (let i = 1; i <= ns; i++) {
      const t = i / ns, w = 0.05 * Lf * Math.sin(t * 5 + wig);
      pts.push([p0[0] + Math.cos(a) * (lean * Lf * t + w), p0[1] + Lf * t, p0[2] + Math.sin(a) * (lean * Lf * t + w)]); rad.push(r0 * (1 - 0.12 * t + (i === ns ? 0.08 : 0)));
    }
    b.tube(pts, rad, lo ? 4 : 6, (v, an, x, y, z, o) => { const c = 0.72 + 0.36 * v + 0.1 * vn3(x * 30, y * 30, z * 30, seed); o[3] = o[4] = o[5] = c; o[6] = 0; o[7] = 2; }, { tip: true });
    if (fork && !lo) { const m = pts[Math.max(1, ns - 1)]; finger(m, a + 1.6 + rng(), lean + 0.35, Lf * 0.45, r0 * 0.85, false); }
  };
  for (let k = 0; k < n; k++) {
    const a = rng() * TAU, d = k ? 0.025 + rng() * 0.05 : 0;
    finger([Math.cos(a) * d, -0.005, Math.sin(a) * d], a, 0.1 + rng() * 0.45, H * (0.5 + 0.6 * rng()), 0.016 + rng() * 0.012, rng() < 0.4);
  }
  const t = b.build();
  t.solid = false; t.nbR = 0.12;
  return lab(t, 'Finger sponge', null);
}
// Lace bryozoan: a rosette of thin, ruffled, netted sheets (drawn as lattice by the sway material's style 4)
function laceBryo(seed, { R = 0.11, lo = false } = {}) {
  const b = new Builder(), rng = mulberry32(seed * 2311 + 9), n = lo ? 2 : 3 + ((rng() * 2) | 0);
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * TAU + rng() * 0.8, f1 = 5 + rng() * 5, f2 = 11 + rng() * 6, tilt = 0.25 + rng() * 0.5;
    b.grid(lo ? 4 : 7, lo ? 2 : 3, (u, v, i, j, o) => {
      const a = a0 + (u - 0.5) * 2.4, r = R * (0.2 + 0.8 * v * (1 + 0.2 * Math.sin(u * f1 + k))), ruf = 0.22 * R * v * Math.sin(u * f2 + k * 2);
      o[0] = Math.cos(a) * r + Math.cos(a + 1.57) * ruf; o[1] = R * (0.05 + v * (0.85 - tilt * 0.4) * (0.85 + 0.15 * Math.sin(u * 7 + k))); o[2] = Math.sin(a) * r + Math.sin(a + 1.57) * ruf;
      const c = 0.7 + 0.4 * v; o[3] = o[4] = o[5] = c; o[6] = 0.006 * v; o[7] = 4;
    });
  }
  const t = ground(b).build();
  t.solid = false; t.nbR = R;
  return lab(t, 'Lace bryozoan', null);
}
// The jewel-anemone carpet's own material (Corynactis australis: finger-nail polyps packed side by side, each a
// coloured disc under a crown of pale, knobbed tentacle tips). The geometry is only a low cushion (jewelDome); the
// polyps are drawn here in world space, so they run on from one cushion to the next and the carpet reads as one
// sheet whose colour changes where two clones meet.
//  - aFx.y = radius fraction (0 centre .. 1 rim). The outline is cut away along a noise contour, so a cushion has a
//    frayed, irregular edge with polyps standing out of it, never the outline of its polygon.
//  - Polyps sit on a staggered grid of 32 cells a metre (three times life size, so the carpet still reads as polyps
//    from 6-8 m; 32 x 1024 is whole, so nothing jumps at a rebase; the noise reads use 2 and 0.5 a metre), each
//    cell with its own centre, size and shade; a bump map raises them (medium and up). Both fade to the mean
//    colour once a cell is under about two pixels.
//  - The pattern plane follows the face (floor plane on tops, a vertical plane on walls).
const JW_F = /* glsl */`
varying vec2 vFx;
vec3 rrBump(vec3 sp, vec3 sn, vec2 dH, float fd) {
  vec3 sx = dFdx(sp), sy = dFdy(sp);
  vec3 r1 = cross(sy, sn), r2 = cross(sn, sx);
  float det = dot(sx, r1) * fd;
  vec3 g = sign(det) * (dH.x * r1 + dH.y * r2);
  return normalize(abs(det) * sn - g);
}
`;
function jewelMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 });
  return applyWater(m, {
    key: 'rr-jewel', vertexHead: 'attribute vec2 aFx;\nvarying vec2 vFx;\n', fragmentHead: JW_F,
    patch(sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvFx = aFx;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <color_fragment>', /* glsl */`
          #include <color_fragment>
          float jwH = 0.0;
          {
            vec3 jg = abs(cross(dFdx(vWPos), dFdy(vWPos)));
            vec2 jp = jg.y >= max(jg.x, jg.z) ? vWPos.xz : jg.x > jg.z ? vWPos.zy : vWPos.xy;
            vec4 jn = texture2D(uNoiseTex, jp * 2.0);
            float jv = vFx.y + (jn.r - 0.5) * 1.1 + (jn.a - 0.5) * 0.35;
            if (jv > 0.68) discard;
            vec4 j2 = texture2D(uNoiseTex, jp * 0.5 + 0.37);
            vec3 base = diffuseColor.rgb * mix(0.76, 1.1, smoothstep(0.25, 0.75, j2.b)) * (0.78 + 0.44 * jn.g);
            base *= vec3(1.0 + 0.24 * (j2.r - 0.5), 1.0, 1.0 - 0.24 * (j2.r - 0.5));
            vec3 tipc = mix(base * 1.25, vec3(0.86, 0.82, 0.78), 0.55);
            vec2 q0 = jp * 32.0;
            float fade = 1.0 - smoothstep(0.3, 0.85, length(fwidth(q0)));
            vec3 c = base * 0.8 + tipc * 0.1;
            if (fade > 0.0) {
              vec2 q = q0; q.x += 0.5 * floor(q.y);
              vec4 h = textureLod(uNoiseTex, (floor(q) + 0.5) / 256.0, 0.0);
              vec2 f = fract(q) - 0.5 + (h.xy - 0.5) * 0.36;
              float rr = length(f) / (0.82 + 0.36 * h.a);
              float disc = 1.0 - smoothstep(0.36, 0.47, rr);
              float crown = smoothstep(0.17, 0.27, rr) * (1.0 - smoothstep(0.33, 0.44, rr));
          #if WQ > 0
              crown *= 0.5 + 0.5 * cos(atan(f.y, f.x) * 9.0 + h.b * 6.2832);
          #else
              crown *= 0.7;
          #endif
              float mouth = 1.0 - smoothstep(0.04, 0.13, rr);
              vec3 pc = mix(base * 0.3, base * (0.78 + 0.44 * h.b), disc);
              pc = mix(pc, tipc, crown * 0.85);
              pc = mix(pc, base * 0.5, mouth * 0.7);
              c = mix(c, pc, fade);
              jwH = disc * (1.0 - 0.6 * mouth) * fade;
            }
            // the thin, shaded margin of the sheet
            diffuseColor.rgb = c * (1.0 - 0.3 * smoothstep(0.5, 0.68, jv));
          }`)
        .replace('#include <normal_fragment_maps>', /* glsl */`
          #include <normal_fragment_maps>
          #if WQ > 0
          if (jwH > 0.0) normal = rrBump(-vViewPosition, normal, vec2(dFdx(jwH), dFdy(jwH)) * 0.012, faceDirection);
          #endif`)
        .replace('#include <emissivemap_fragment>', /* glsl */`
          #include <emissivemap_fragment>
          {
            // a little of the downwelling light passes through the soft bodies, and they fluoresce under the lamps
            vec3 Tl = exp(-uLightSigma * max(0.0, uSurfaceY - vWPos.y)) * skyVis(vWPos);
            totalEmissiveRadiance += diffuseColor.rgb * (uSunColor * uSunScatter * Tl * 0.07 + uLamp * 0.03);
          }`);
    },
  });
}
// A clone patch of jewel anemones for a rock face: a low, lobed cushion (21-27 triangles) whose polyps and frayed
// outline the carpet material draws (aFx.y = radius fraction). The tint is the clone's colour; the lobes differ a
// little in shade.
function jewelDome(seed, { r = 0.14, h = 0.02, segs = 7 } = {}) {
  const b = new Builder(), rng = mulberry32(seed * 1777 + 3), ph = rng() * TAU, base = [];
  b.v(0, h, 0, 0, 1, 0, 1.05, 1.05, 1.05, 0, 0);
  for (let j = 1; j <= 2; j++) for (let i = 0; i < segs; i++) {
    const a = (i / segs) * TAU, lobe = 0.84 + 0.14 * Math.sin(a * 2 + ph) + 0.1 * Math.sin(a * 3 + ph * 2.3), rad = r * lobe * (j === 1 ? 0.55 : 1);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad, ny = j === 1 ? 0.94 : 0.75, nh = Math.sqrt(1 - ny * ny), c = 0.92 + 0.14 * Math.sin(a * 5 + ph * 3.1);
    b.v(x, j === 1 ? h * 0.75 : -0.014, z, Math.cos(a) * nh, ny, Math.sin(a) * nh, c, c, c, 0, j === 1 ? 0.55 : 1);
    if (j === 2) base.push(x * 0.7, -0.002, z * 0.7); // (the sheet is cut away beyond about 0.7 r)
  }
  for (let i = 0; i < segs; i++) {
    const i1 = (i + 1) % segs, r0 = 1, r1 = 1 + segs;
    b.t(0, r0 + i1, r0 + i);
    b.t(r0 + i, r1 + i1, r1 + i); b.t(r0 + i, r0 + i1, r1 + i1);
  }
  const t = b.build();
  setBase(t, base);
  t.solid = false; t.nbR = r;
  return lab(t, 'Jewel anemones', null);
}
// A cheap urchin for the lowest tier: a 20-triangle test and 12 spines (56 triangles; the size of shapes.urchin)
function urchinLo(seed, body = [0.2, 0.05, 0.24]) {
  const b = new Builder(), rng = mulberry32(seed * 313 + 1);
  b.blob(0, (x, y, z, o) => { o[0] = x * 0.95; o[1] = 0.55 + y * (y < 0 ? 0.45 : 0.75); o[2] = z * 0.95; o[3] = body[0]; o[4] = body[1]; o[5] = body[2]; });
  for (let i = 0; i < 12; i++) {
    const yy = 0.95 - (i / 11) * 1.25, r = Math.sqrt(Math.max(0, 1 - yy * yy)), th = 2.4 * i + rng() * 0.4;
    const d = [Math.cos(th) * r, yy, Math.sin(th) * r], Ls = 0.8 + 0.5 * rng(), c = [d[0] * 0.75, 0.55 + d[1] * 0.5, d[2] * 0.75];
    const u = nrm(Math.abs(d[1]) < 0.9 ? [-d[2], 0, d[0]] : [1, 0, 0]), v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    const v0 = b.vc, i0 = b.I.length, w = 0.13;
    for (let q = 0; q < 3; q++) { const a = (q / 3) * TAU, ca = Math.cos(a) * w, sa = Math.sin(a) * w; b.v(c[0] + u[0] * ca + v[0] * sa, c[1] + u[1] * ca + v[1] * sa, c[2] + u[2] * ca + v[2] * sa, 0, 1, 0, body[0] * 0.8, body[1] * 0.8, body[2] * 0.8, 0, 0); }
    b.v(c[0] + d[0] * Ls, c[1] + d[1] * Ls, c[2] + d[2] * Ls, 0, 1, 0, body[0] * 1.7, body[1] * 2.4, body[2] * 1.6, 0, 0);
    // (u, v, d) is right-handed, so the base runs counter-clockwise seen from the tip: these faces look outward
    for (let q = 0; q < 3; q++) b.t(v0 + q, v0 + (q + 1) % 3, v0 + 3);
    b.smooth(v0, i0);
  }
  return b.build();
}

// ---------------------------------------------------------------- rock sets, recipe, templates, providers
const GRANITE = {
  rocks: [{ r: 'boulder', litho: 'granite', growth: 1 }, { r: 'boulder', litho: 'pinkGranite', kind: 'tafoni', growth: 1 }, { r: 'boulder', litho: 'granite', kind: 'block', growth: 1 }, { r: 'boulder', litho: 'gneiss', kind: 'angular', growth: 1 },
    { r: 'boulder', litho: 'granite', kind: 'split', growth: 1 }, { r: 'boulder', litho: 'granite', kind: 'facet', growth: 1 }, { r: 'boulder', litho: 'pinkGranite', kind: 'wedge', growth: 1 }],
  big: [{ r: 'pile', lithos: ['granite', 'pinkGranite'], big: true, growth: 1 }, { r: 'boulder', litho: 'granite', kind: 'tafoni', big: true, growth: 1 }],
  slab: [{ r: 'boulder', litho: 'granite', kind: 'block', growth: 0.25 }, { r: 'cracked', litho: 'gneiss', growth: 0.25 }],
  cobble: [{ r: 'boulder', litho: 'granite', detail: 2, growth: 1 }, { r: 'boulder', litho: 'pinkGranite', kind: 'angular', detail: 2, growth: 1 }],
};
const LIME = {
  rocks: [{ r: 'cracked', litho: 'limestone', growth: 1 }, { r: 'boulder', litho: 'limestone', kind: 'block', growth: 1 }, { r: 'boulder', litho: 'sandstone', kind: 'tafoni', growth: 1 }, { r: 'boulder', litho: 'limestone', kind: 'angular', growth: 1 },
    { r: 'ledge', litho: 'limestone', growth: 1 }, { r: 'boulder', litho: 'limestone', kind: 'shelf', growth: 1 }, { r: 'ledge', litho: 'sandstone', growth: 1 }],
  big: [{ r: 'pile', lithos: ['limestone', 'sandstone'], big: true, growth: 1 }, { r: 'eroded', litho: 'limestone', big: true, growth: 1 }, { r: 'ledge', litho: 'limestone', big: true, growth: 1 }],
  slab: [{ r: 'cracked', litho: 'limestone', growth: 0.25 }, { r: 'cracked', litho: 'sandstone', growth: 0.25 }],
  cobble: [{ r: 'boulder', litho: 'limestone', kind: 'angular', detail: 2, growth: 1 }, { r: 'boulder', litho: 'sandstone', detail: 2, growth: 1 }],
};
const SLAB_QY = [-3, -2, -1]; // slabs are squashed: their obstacle capsule fits
const lithOf = (g) => (sv(g, 44) < 0.5 ? GRANITE : LIME);
// (written brighter than the animals are in air: at 12 m the water has taken most of the red)
const bright = (hex, k) => L(hex).map((v) => v * k);
const JEWEL = [bright(0xff6ab0, 1.5), bright(0xff8a30, 1.5), bright(0xc8f040, 1.15), bright(0xb060f0, 1.5), bright(0xff4850, 1.6), bright(0xe850a0, 1.4), bright(0xffb838, 1.3), bright(0xff90c8, 1.4)];
const SPONGE = [bright(0xf5801e, 1.4), bright(0xf5c828, 1.2), bright(0x9a58d0, 1.4), bright(0xe04030, 1.5), bright(0xf5a040, 1.3)];
const TULIP = [bright(0xe0452e, 1.5), bright(0xf59030, 1.4), bright(0xf0d040, 1.15), bright(0xa868d8, 1.4), L(0xe8e0d8), bright(0xe86098, 1.4)];
const FAN = [bright(0xe84030, 1.5), bright(0xf58030, 1.4), bright(0xf5c838, 1.2), L(0xf0e8e0), bright(0xb060d0, 1.4)];
// colony colours of the skin on the terrain (nb2_crust.js; linear, written bright for this water)
const SKIN = {
  jewel: [[0.85, 0.2, 0.42], [0.9, 0.32, 0.06], [0.45, 0.72, 0.1], [0.42, 0.17, 0.8], [0.88, 0.09, 0.11], [0.8, 0.52, 0.66], [0.9, 0.52, 0.08], [0.9, 0.34, 0.55]],
  sponge: [[0.95, 0.38, 0.05], [0.95, 0.66, 0.07], [0.45, 0.2, 0.66], [0.8, 0.11, 0.08], [0.95, 0.5, 0.12]],
  coral: [[0.62, 0.24, 0.34], [0.55, 0.27, 0.46], [0.7, 0.34, 0.36], [0.5, 0.2, 0.38]],
  turf: [[0.42, 0.15, 0.13], [0.34, 0.12, 0.16], [0.3, 0.27, 0.12], [0.46, 0.22, 0.14]],
};
export const recipeOf = (g) => recipe(g, 'rr', (g) => {
  const u = (k) => sv(g, 420 + k), cm = rrCommunity(g), sub = (list, k0) => { const l = list.filter((_, i) => u(k0 + i) > 0.35); return l.length > 1 ? l : list; };
  return {
    cm, rocks: 0.7 + 0.7 * u(0), urchins: 0.4 + 1.1 * u(1), stars: 0.5 + 0.9 * u(2), hue: [0.94 + 0.14 * u(3), 0.92 + 0.14 * u(4), 0.86 + 0.26 * u(5)],
    jewel: sub(JEWEL, 10), sponge: sub(SPONGE, 20), tulip: sub(TULIP, 26), fan: sub(FAN, 32), skinJewel: sub(SKIN.jewel, 40), skinSponge: sub(SKIN.sponge, 50),
    // (the rock templates are as pale as dry stone: under this water they read mint green beside the floor's warm
    // brown, the more so under an encrusting film, so they are tinted toward the floor's colour and keep little film)
    // (dark, as the floor's rock is: paler boulders stood out of the reef as sage-green pads)
    rockTint: sv(g, 44) < 0.5 ? [[0.25, 0.17, 0.165], [0.27, 0.18, 0.17], [0.23, 0.165, 0.18], [0.26, 0.19, 0.16]] : [[0.3, 0.22, 0.17], [0.31, 0.22, 0.185], [0.275, 0.205, 0.175], [0.3, 0.225, 0.165]],
  };
});
function* init(tier) {
  const lo = tier === 'low' || tier === 'medium'; // (the small growth's coarse templates on medium too: it is a third of the triangles)
  Z.kelp = [0.65, 0.9, 1.15].map((H, i) => drain(goldenKelp(5100 + i * 7, { tier, H }))); yield;
  Z.kelpFar = [0.6, 0.8, 1.0, 1.2].map((H, i) => drain(goldenKelp(5140 + i * 7, { tier, H, far: true }))); yield;
  Z.rock = [0, 1].map((i) => drain(rockJob(tiered(GRANITE.rocks[i], tier), 5200 + i * 11))); yield;
  Z.big = [drain(rockJob(tiered(GRANITE.big[0], tier), 5250))]; yield;
  Z.slab = [drain(rockJob(tiered(LIME.slab[0], tier), 5260))]; yield;
  Z.cobble = [0, 1].map((i) => drain(rockJob({ ...GRANITE.cobble[i], detail: lo ? 1 : 2 }, 5265 + i))); yield;
  for (const t of [...Z.rock, ...Z.big]) warmTpl(t); yield;
  for (const t of Z.slab) warmTpl(t, SLAB_QY); yield;
  Z.tulip = [0, 1, 2].map((i) => seaTulips(5300 + i, { n: lo ? 2 + i : 3 + i * 2, H: 0.36 + i * 0.1, lo })); yield;
  Z.finger = [0, 1, 2].map((i) => fingerSponge(5310 + i, { n: 3 + i * 2, H: 0.32 + i * 0.1, lo })); yield;
  Z.vase = [0, 1, 2].map((i) => { const t = tubeSponges(5320 + i, { n: 2 + (i % 2), h: 0.24 + i * 0.05, r: 0.06 + i * 0.012, rings: lo ? 3 : 5 }); t.solid = false; t.nbR = 0.2; return lab(t, 'Vase sponge', null); }); yield;
  Z.crust = [0, 1, 2, 3].map((i) => { const t = encrust(5330 + i, { r: 0.16 + i * 0.06, h: 0.025 + (i % 2) * 0.02, lobes: 0.6, detail: lo ? 1 : 2, elong: 1 + (i % 3) * 0.3 }); t.solid = false; return lab(t, 'Encrusting sponge', null); }); yield;
  Z.bryo = [0, 1, 2].map((i) => laceBryo(5340 + i, { R: 0.09 + i * 0.03, lo })); yield;
  Z.fan = [0, 1, 2].map((i) => { const t = seaFan(5350 + i, { h: 0.45 + i * 0.16 }); t.solid = false; t.nbR = 0.3; return lab(t, 'Sea fan', null); }); yield;
  Z.jewelMat = jewelMaterial(); yield;
  Z.jewel = [0, 1, 2, 3].map((i) => jewelDome(5370 + i, { r: 0.12 + i * 0.035, h: 0.016 + (i % 2) * 0.008, segs: lo ? 7 : 9 })); yield;
  Z.urchin = [0, 1].map((i) => lab(lo ? urchinLo(5380 + i) : urchin(5380 + i, { spines: 44 + i * 8, len: 0.8 + i * 0.25, body: [0.2, 0.05, 0.24] }), 'Purple sea urchin', null)); yield;
  Z.star = [0, 1, 2].map((i) => lab(seastar(5390 + i, { arms: 5, fat: 2.4 + i * 0.5, curl: 0.03, thin: 1, detail: lo ? 1 : 2 }), 'Biscuit star', null)); yield;
  Z.star11 = [lab(seastar(5395, { arms: 11, fat: 1.3, curl: 0.06, thin: 1.2, detail: lo ? 1 : 2 }), 'Eleven-armed sea star', null)]; yield;
  Z.feather = [0, 1].map((i) => { const t = featherStar(5400 + i, { arms: lo ? 5 : 10 + i * 2, L: 0.16 + i * 0.04 }); t.solid = false; return lab(t, 'Feather star', null); }); yield;
  Z.alga = [0, 1, 2].map((i) => { const t = tuft(5410 + i, { h: 0.12 + i * 0.05, depth: lo ? 1 : 3 }); t.solid = false; return lab(t, 'Red algae', null); }); yield;
  Z.grass = [0, 1].map((i) => { const t = grassPatch(5420 + i, { n: lo ? 9 : 16, r: 0.5 + i * 0.2, h: 0.38 + i * 0.12, w: 0.02, segs: lo ? 2 : 3, sway: 0.16 }); t.solid = false; return lab(t, 'Seagrass', null); }); yield;
  Z.hash = [0, 1].map((i) => { const t = pebblePatch(5430 + i, { n: lo ? 8 : 18, r: 0.45, size: lo ? 0.045 : 0.035, flat: 0.25, col: [0.92, 0.88, 0.82], growth: 0, mode: 2 }); t.solid = false; return lab(t, 'Shell hash', null); }); yield;
  return Z;
}
function providers() {
  const pickSpec = (list, seg, k, sh) => list[(k + (seg.seed >>> sh)) % list.length];
  provide(KEY, 'rrKelp', 8, (seg, k, tier) => goldenKelp(segSeed(seg, k, 0x2545f491), { tier, H: 0.55 + k * 0.1 }), 2);
  provide(KEY, 'rrRock', 8, (seg, k, tier) => gridded(rockJob(tiered(pickSpec(lithOf(seg).rocks, seg, k, 5), tier), segSeed(seg, k, 0x7feb352d))), 2);
  provide(KEY, 'rrBig', 3, (seg, k, tier) => gridded(rockJob(tiered(pickSpec(lithOf(seg).big, seg, k, 7), tier), segSeed(seg, k, 0x165667b1))), 2);
  provide(KEY, 'rrSlab', 3, (seg, k, tier) => gridded(rockJob(tiered(pickSpec(lithOf(seg).slab, seg, k, 9), tier), segSeed(seg, k, 0x61c88647)), SLAB_QY), 2);
  provide(KEY, 'rrCobble', 5, (seg, k, tier) => rockJob({ ...pickSpec(lithOf(seg).cobble, seg, k, 11), detail: tier === 'low' ? 1 : 2 }, segSeed(seg, k, 0x5bd1e995)), 2);
  provide(KEY, 'rrTulip', 4, (seg, k, tier) => once(() => seaTulips(segSeed(seg, k, 0x9e3779b1) % 100000, { n: tier === 'low' || tier === 'medium' ? 2 + k : 2 + k * 2, H: 0.34 + k * 0.08, lo: tier === 'low' || tier === 'medium' }))(), 3);
  provide(KEY, 'rrFinger', 4, (seg, k, tier) => once(() => fingerSponge(segSeed(seg, k, 0x27d4eb2f) % 100000, { n: 3 + k * 2, H: 0.3 + k * 0.08, lo: tier === 'low' || tier === 'medium' }))(), 3);
}

// ---------------------------------------------------------------- plan: the rocks
// every cuttlefish bench that reaches into this chunk (with its segment)
function groundsNear(ctx, pad) {
  const out = [];
  for (const g of ctx.segments) if (g.key === KEY) for (const G of rrGrounds(g)) if (G.s > ctx.s0 - G.R - pad && G.s < ctx.s0 + CHUNK + G.R + pad) out.push({ G, g });
  return out;
}
const PL = planned(function* (ctx) {
  const Y = slice(1.8), out = { rocks: [], sp: new Space(), grounds: [], near: [] };
  const g0 = segFor(ctx, ctx.s0 + 32, KEY);
  if (!g0) return out;
  const rng = chunkRng(ctx, 0x52e1), fs = nbFloor(ctx), pc = pathCache(ctx), bk = budgetK(ctx, KEY), lk = lowK(ctx), rc0 = recipeOf(g0);
  out.near = groundsNear(ctx, 6);
  out.grounds = out.near.filter(({ G }) => G.s >= ctx.s0 && G.s < ctx.s0 + CHUNK);
  const onBench = (x, s, r) => { for (const { G } of out.near) if (Math.hypot(x - G.x, s - G.s) < G.R + r + 0.4) return true; return false; };
  const rock = (tpl, x, s, sc, sy, tilt, embedK, extra) => {
    const R = upTo(mix3([0, 1, 0], [fs.nx, fs.ny, fs.nz], tilt), rng() * TAU), P = [x, fs.at(x, s), s], hgt = (tpl.maxY - tpl.minY) * sy;
    seat(fs, tpl, R, sc, sy, sc, P, null, 0.05 + hgt * embedK);
    if (P[1] + tpl.maxY * sy > ctx.surfaceY - 1.2 || !clearBox(pc, P[0], P[2], P[1], P[1] + hgt, tpl.r * sc)) return false;
    out.sp.add(P[0], P[2], tpl.r * sc * 0.85);
    out.rocks.push({ tpl, x: P[0], y: P[1], s: P[2], R, sc, sy, ...extra });
    return true;
  };
  // crevice rocks round the far rim of each bench: the ledges the cuttlefish lay their eggs under
  for (const { G, g } of out.grounds) {
    for (let k = 0, n = 0; k < 24 && n < 7; k++) {
      if (Y.over()) { yield; Y.reset(); }
      const a = (rng() - 0.5) * 3.0, d = G.R + 0.5 + rng() * 1.6, x = G.x + G.side * Math.cos(a) * d, s = G.s + Math.sin(a) * d;
      const slab = rng() < 0.45, tpl = pick(rng, slab ? poolOf(g, 'rrSlab', Z.slab, 1) : poolOf(g, 'rrRock', Z.rock, 2)), sc = slab ? 0.8 + rng() * 0.7 : 0.5 + rng() * 0.7;
      if (!out.sp.free(x, s, tpl.r * sc * 0.7, 0.05)) continue;
      fs.at(x, s);
      if (rock(tpl, x, s, sc, sc * (slab ? 0.6 + rng() * 0.3 : 0.75 + rng() * 0.4), 0.7, 0.14, { g, slab, rim: true })) n++;
    }
  }
  // the ledge banks beside the route (zones/rockyreef.js rrBankAt): blocks and boulders up the riser and slabs along
  // its lip, standing out over the face, so the bank is broken, stepped rock with ledges and gaps and not a ramp
  for (let s = ctx.s0 + 0.6 + rng() * 1.2; s < ctx.s0 + CHUNK - 0.6; s += 0.9 + rng() * 1.2) {
    if (Y.over()) { yield; Y.reset(); }
    const g = segFor(ctx, s, KEY);
    if (!g || ctx.weightOf(s, KEY) < 0.5) continue;
    const bank = rrBankAt(s), side = bank[0], Hb = bank[1];
    if (Hb < 1.0) continue;
    const lip = rng() < 0.32, f = lip ? 0.92 + rng() * 0.3 : 0.1 + rng() * 0.72, x = pc.x(s) + side * (BANK0 + f * 1.5 * Hb);
    if (rrGutter(x, s) > 0.5 || onBench(x, s, 0.6)) continue;
    const tpl = pick(rng, lip ? poolOf(g, 'rrSlab', Z.slab, 1) : poolOf(g, 'rrRock', Z.rock, 2)), sc = lip ? 1.0 + rng() * 1.0 : 0.85 + rng() * 1.0;
    if (!out.sp.free(x, s, tpl.r * sc * 0.5, 0.02)) continue;
    fs.at(x, s);
    rock(tpl, x, s, sc, sc * (lip ? 0.4 + rng() * 0.25 : 0.8 + rng() * 0.55), lip ? 0.1 : 0.3, lip ? 0.08 : 0.2, { g, slab: lip, bank: true });
  }
  // outcrops: piles of big boulders (and limestone stacks), off the route: they stand dead ahead on bends
  const nBig = Math.floor((1.4 + rng() * 2.8) * rc0.rocks * bk);
  for (let k = 0, n = 0; k < nBig * 5 && n < nBig; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + 4 + rng() * (CHUNK - 8), g = segFor(ctx, s, KEY);
    if (!g || ctx.weightOf(s, KEY) < 0.5) continue;
    const x = pc.x(s) + (rng() < 0.5 ? -1 : 1) * (6.5 + Math.pow(rng(), 1.5) * 24), tpl = pick(rng, poolOf(g, 'rrBig', Z.big, 1));
    const tall = tpl.maxY - tpl.minY > 2.5, sc = tall ? 0.7 + rng() * 0.45 : 1.0 + rng() * 0.9, r = tpl.r * sc * 0.9;
    if (rrGutter(x, s) > 0.4 || onBench(x, s, r) || !out.sp.free(x, s, r, 0.5)) continue;
    fs.at(x, s);
    if (rock(tpl, x, s, sc, sc * (0.75 + rng() * 0.45), 0.35, 0.12, { g, big: true })) n++;
  }
  // ledges: low flat slabs of bedrock on the terraces (they may lie under the route: their tops stay well below it)
  const nSl = Math.round((3 + rng() * 3) * rc0.rocks * bk);
  for (let k = 0, n = 0; k < nSl * 4 && n < nSl; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + 3 + rng() * (CHUNK - 6), g = segFor(ctx, s, KEY);
    if (!g || ctx.weightOf(s, KEY) < 0.5) continue;
    const x = pc.x(s) + (rng() < 0.5 ? -1 : 1) * Math.pow(rng(), 1.3) * 26, tpl = pick(rng, poolOf(g, 'rrSlab', Z.slab, 1)), sc = 1.3 + rng() * 1.5, r = tpl.r * sc * 0.8;
    if (rrGutter(x, s) > 0.55 || onBench(x, s, r) || !out.sp.free(x, s, r, 0.3)) continue;
    fs.at(x, s);
    // (thick enough to be a step with a face: thinner, they lay on the rock like lily pads)
    if (rock(tpl, x, s, sc, sc * (0.55 + rng() * 0.35), 0.85, 0.3, { g, slab: true })) n++;
  }
  // boulders in clusters, mostly on the rock and at the ledges' feet, few out on the gutter sand, more beside the route
  // (within 22 m: beyond it the far field's own rock stands in)
  const nR = Math.round((30 + rng() * 18) * rc0.rocks * bk * (0.5 + 0.5 * lk)) + out.rocks.length;
  let cx = 0, cs = 0, left = 0;
  for (let k = 0; k < nR * 4 && out.rocks.length < nR; k++) {
    if (Y.over()) { yield; Y.reset(); }
    if (left <= 0) { cs = ctx.s0 + rng() * CHUNK; cx = pc.x(cs) + (rng() < 0.5 ? -1 : 1) * (1 + Math.pow(rng(), 1.7) * 21); left = 3 + ((rng() * 7) | 0); }
    left--;
    const s = cs + (rng() - 0.5) * 8, x = cx + (rng() - 0.5) * 8, g = segFor(ctx, s, KEY);
    if (!g || rng() > ctx.weightOf(s, KEY) * (1 - 0.75 * rrGutter(x, s))) continue;
    const tpl = pick(rng, poolOf(g, 'rrRock', Z.rock, 2)), sc = 0.4 + Math.pow(rng(), 1.4) * 1.15, r = tpl.r * sc * 0.85;
    if (onBench(x, s, r) || !out.sp.free(x, s, r, 0.1) || fs.at(x, s) > ctx.surfaceY - 1.0) continue;
    rock(tpl, x, s, sc, sc * (0.65 + rng() * 0.5), 0.6, 0.1, { g });
  }
  // cobbles: most along the gutters' margins, where the ledges shed them
  // the cuttlefish benches are low, weedy, stony rock (not a bare shelf): a scatter of cobbles over each one
  for (const { G, g } of out.near) {
    for (let k = 0, n = 0; k < 40 && n < 14; k++) {
      if (Y.over()) { yield; Y.reset(); }
      const a = rng() * TAU, d = Math.sqrt(rng()) * (G.R + 1), x = G.x + Math.cos(a) * d, s = G.s + Math.sin(a) * d;
      if (s < ctx.s0 || s >= ctx.s0 + CHUNK) continue;
      const tpl = pick(rng, poolOf(g, 'rrCobble', Z.cobble, 2)), sc = 0.16 + rng() * 0.3, r = tpl.r * sc * 0.85;
      if (!out.sp.free(x, s, r, 0.05)) continue;
      fs.at(x, s);
      if (rock(tpl, x, s, sc, sc * (0.5 + rng() * 0.4), 0.7, 0.15, { g, cob: true })) n++;
    }
  }
  const nCb = Math.round((50 + rng() * 30) * rc0.rocks * bk * lk) + out.rocks.length;
  for (let k = 0; k < nCb * 3 && out.rocks.length < nCb; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + rng() * CHUNK, g = segFor(ctx, s, KEY);
    if (!g) continue;
    const x = pc.x(s) + (rng() < 0.5 ? -1 : 1) * (0.5 + Math.pow(rng(), 1.6) * 24), gut = rrGutter(x, s);
    if (rng() > ctx.weightOf(s, KEY) * (0.2 + 0.8 * sstep(0.05, 0.35, gut) * sstep(0.95, 0.6, gut) + 0.3 * sstep(-0.2, 0.3, vn3(x / 9, 1.5, s / 9, 91)))) continue;
    const tpl = pick(rng, poolOf(g, 'rrCobble', Z.cobble, 2)), sc = 0.14 + Math.pow(rng(), 1.6) * 0.34, r = tpl.r * sc * 0.85;
    if (onBench(x, s, r + 0.3) || !out.sp.free(x, s, r, 0.05) || fs.at(x, s) > ctx.surfaceY - 0.8) continue;
    rock(tpl, x, s, sc, sc * (0.5 + rng() * 0.4), 0.7, 0.15, { g, cob: true });
  }
  return out;
});
const plan = (ctx) => PL.get(ctx);
function layoutP(ctx) { return presence(ctx, KEY) > 0 ? PL.stage(ctx) : null; }

// kelp density at (x, s): groves and thin stretches in world space, by the segment's community
const kelpField = (x, s) => 0.3 + 0.7 * sstep(-0.25, 0.35, vn3(x / 15, 0.5, s / 15, 913));
const shuffle = (rng, a) => { for (let i = a.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; };

// ---------------------------------------------------------------- chain A: rocks, golden kelp, POIs
function* layoutA(ctx) {
  const Y = slice(1.6);
  if (presence(ctx, KEY) <= 0) return null;
  const P = plan(ctx), bk = budgetK(ctx, KEY), lk = lowK(ctx), pc = pathCache(ctx), fs = nbFloor(ctx), low = ctx.tier === 'low';
  const rng = chunkRng(ctx, 0x52e2), g0 = segFor(ctx, ctx.s0 + 32, KEY), rc0 = recipeOf(g0);
  const st = new Batch(MAT.static, 64000 * bk);
  const kb = new Batch(MAT.sway, (low ? 30000 : 60000) * bk); kb.soft = true; kb.lod = 'mid';
  const labels = [], pois = [];
  for (const R0 of P.rocks) {
    if (Y.over()) { yield; Y.reset(); }
    // (flat tops catch the sun whole: the slabs, tinted like the boulders, lay cream-white on the dark reef)
    const g = R0.g || g0, rc = recipeOf(g), t = pick(rng, rc.rockTint), k = (0.92 + rng() * 0.14) * (R0.slab ? 0.6 : 0.82);
    if (put(ctx, st, R0.tpl, R0.x, R0.y, R0.s, R0.R, R0.sc, R0.sy, R0.sc, [t[0] * k, t[1] * k, t[2] * k], R0.slab ? 0.08 : 0.12, 'floor')) R0.item = st.last;
  }
  yield;
  // golden kelp on the tops: on the terrain's own rock (not the gutters, not the ledge faces, not the benches) ...
  const sp = new Space(), spots = [];
  for (const R0 of P.rocks) if (!R0.cob) sp.add(R0.x, R0.s, R0.tpl.r * R0.sc * 0.6);
  const kelpCol = (rc) => { const c = 0.85 + rng() * 0.3; return [c * rc.hue[0], c * rc.hue[1], c * rc.hue[2]]; };
  const kd = (rc) => Math.max(0.75, Math.min(1.6, rc.cm.kelp)), nK = Math.round((ctx.tier === 'medium' ? 300 : 400) * kd(rc0) * bk * lk);
  const farAt = low ? 10 : 13; // beyond this distance from the route the coarse plant stands in (a third of the triangles)
  // not on a cuttlefish bench, nor between it and the route (the lens looks across that side at the gathering)
  const offBench = (x, s) => { for (const { G } of P.near) { const d = Math.hypot(x - G.x, s - G.s); if (d < G.R + 0.7 || (d < G.R + 4.5 && (x - G.x) * G.side < 0.2 * G.R)) return false; } return true; };
  const plant = (g, rc, x, s) => {
    if (rrGutter(x, s) > 0.3 || !offBench(x, s) || !sp.free(x, s, 0.13)) return false;
    const y0 = fs.at(x, s);
    if (fs.ny < 0.8 || y0 > ctx.surfaceY - 2.5) return false;
    // (beside the route the plants are the big old ones, to 1.8 m)
    const dR = Math.abs(x - pc.x(s)), tpl = pick(rng, dR > farAt ? Z.kelpFar : poolOf(g, 'rrKelp', Z.kelp, 3)), sx = (dR < 9 ? 1.2 : 0.95) + rng() * 0.55, sy = sx * (0.85 + rng() * 0.3), R = rotY(rng() * TAU), Pp = [x, y0, s];
    seat(fs, tpl, R, sx, sy, sx, Pp, null, 0.02);
    if (!clearBox(pc, Pp[0], Pp[2], Pp[1], Pp[1] + tpl.nbH * sy, tpl.nbR * sx, SOFT)) return false;
    if (!put(ctx, kb, tpl, Pp[0], Pp[1], Pp[2], R, sx, sy, sx, kelpCol(rc), 1, 'floor')) return false;
    sp.add(x, s, 0.16);
    return true;
  };
  for (let k = 0, n = 0; k < nK * 4 && n < nK; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + rng() * CHUNK, g = segFor(ctx, s, KEY);
    if (!g) continue;
    // (two thirds of the stands within 14 m of the route; beyond 30 m the far field's kelp-topped rock takes over)
    const rc = recipeOf(g), x = pc.x(s) + (rng() < 0.5 ? -1 : 1) * Math.pow(rng(), 2.0) * 32, kf = kelpField(x, s);
    if (rng() > ctx.weightOf(s, KEY) * kf * Math.min(1, kd(rc)) || !plant(g, rc, x, s)) continue;
    n++;
    // plants stand in clumps: neighbours an arm's length away
    for (let q = 0, m = (rng() * 3.2 * kf) | 0; q < m; q++) { const a = rng() * TAU, d = 0.35 + rng() * 0.5; if (plant(g, rc, x + Math.cos(a) * d, s + Math.sin(a) * d)) n++; }
    // (a sea dragon's station: kelp 4-6.5 m from the route line)
    if (kf > 0.5 && Math.abs(x - pc.x(s)) > 4 && Math.abs(x - pc.x(s)) < 6.5) spots.push([x, fs.at(x, s), s]);
  }
  // a stand round the far rim of each cuttlefish bench: the gathering's backdrop as seen from the route
  for (const { G, g } of P.near) {
    const rc = recipeOf(g);
    for (let q = 0, n = 0; q < 44 && n < (low ? 8 : 14); q++) {
      if (Y.over()) { yield; Y.reset(); }
      const a = (rng() - 0.5) * 2.6, d = G.R + 0.8 + rng() * 2.6, x = G.x + G.side * Math.cos(a) * d, s = G.s + Math.sin(a) * d;
      if (s >= ctx.s0 && s < ctx.s0 + CHUNK && plant(g, rc, x, s)) n++;
    }
  }
  // ... and gripping the tops of boulders and ledges
  for (const R0 of P.rocks) {
    if (!R0.item || R0.rim || R0.cob || rng() > 0.7 * Math.min(1.3, kd(rc0))) continue;
    if (Y.over()) { yield; Y.reset(); }
    const g = R0.g || g0, rc = recipeOf(g), up = itemSpots(R0.item, ctx, 16, 0.86);
    for (let q = 0, n = 0; q < up.length && n < (R0.big ? 5 : R0.slab ? 3 : 1 + (R0.sc > 0.9 ? 1 : 0)); q++) {
      if (Y.over()) { yield; Y.reset(); }
      const p = up[(q * 7 + 3) % up.length];
      if (p.y > ctx.surfaceY - 2.5) continue;
      const tpl = pick(rng, Math.abs(p.x - pc.x(p.s)) > farAt ? Z.kelpFar : poolOf(g, 'rrKelp', Z.kelp, 3)), Rr = rotY(rng() * TAU), sx = 0.8 + rng() * 0.35, Pp = [p.x, p.y, p.s];
      if (!seatOnItem(R0.item, ctx.s0, tpl, Rr, sx, Pp, 0.03) || !grips(R0.item, ctx.s0, tpl, Rr, sx, sx, sx, Pp)) continue;
      if (!clearBox(pc, Pp[0], Pp[2], Pp[1], Pp[1] + tpl.nbH * sx, tpl.nbR * sx, SOFT)) continue;
      if (put(ctx, kb, tpl, Pp[0], Pp[1], Pp[2], Rr, sx, sx, sx, kelpCol(rc), 1, { item: R0.item })) n++;
    }
  }
  // a sea dragon's station in the kelp close beside the route (at most one per chunk): the highest of the spots, so
  // on a ledge top where there is one, nearer the lens' own level
  if (spots.length) {
    let p = spots[0];
    for (const q of spots) if (q[1] + rng() * 0.6 > p[1]) p = q;
    pois.push({ type: 'seadragon', x: p[0], y: p[1] + 1.05, s: p[2], r: 1.5, data: { name: 'Seadragon in the kelp', kind: rng() < 0.42 ? 'leafy' : 'weedy' } });
  }
  // Port Jackson sharks rest on the sand of a gutter 3-7 m beside the route (at most one such spot per chunk)
  for (let k = 0; k < 14; k++) {
    const s = ctx.s0 + 6 + rng() * (CHUNK - 12), x = pc.x(s) + (rng() < 0.5 ? -1 : 1) * (3 + rng() * 4);
    if (!segFor(ctx, s, KEY) || ctx.weightOf(s, KEY) < 0.6 || rrGutter(x, s) < 0.8 || rrGutter(x + 0.8, s) < 0.6 || rrGutter(x - 0.8, s) < 0.6 || !sp.free(x, s, 1.2)) continue;
    const y = fs.at(x, s);
    if (fs.ny < 0.96) continue;
    pois.push({ type: 'pj-gutter', x, y: y + 0.2, s, r: 2, data: { name: 'Port Jackson sharks resting in a gutter' } });
    break;
  }
  // the cuttlefish grounds: the bench, the spots where the big males display, a label. The POI is the gathering's
  // middle, on the route's side of the bench (5-8 m from the route line); data.cx is the bench's own centre.
  for (const { G } of P.grounds) {
    const gx = G.x - G.side * G.R * 0.3, y = fs.at(gx, G.s), sp2 = [];
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU + rng() * 0.5, d = G.R * (0.25 + 0.5 * rng()), x = G.x + Math.cos(a) * d, s = G.s + Math.sin(a) * d * 1.2;
      sp2.push([x, fs.at(x, s), s]);
    }
    // nearest to the route first: the low tier shows only two or three pairs
    sp2.sort((a, b) => Math.abs(a[0] - pc.x(a[2])) - Math.abs(b[0] - pc.x(b[2])));
    pois.push({ type: 'cuttle-ground', x: gx, y: y + 0.3, s: G.s, r: 2.5, data: { name: 'Cuttlefish ground', spots: sp2.slice(0, 7), side: G.side, R: G.R, cx: G.x } });
    labels.push(['Cuttlefish ground', gx, y + 0.8, G.s, null]);
  }
  return { batches: [st, kb], labels, pois };
}

// ---------------------------------------------------------------- chain B: the invertebrate cover
function* layoutB(ctx) {
  const Y = slice(1.6);
  if (presence(ctx, KEY) <= 0) return null;
  const P = plan(ctx), bk = budgetK(ctx, KEY), lk = lowK(ctx), pc = pathCache(ctx), fs = nbFloor(ctx), low = ctx.tier === 'low', med = ctx.tier === 'medium', high = !low && !med;
  const rng = chunkRng(ctx, 0x52e3), g0 = segFor(ctx, ctx.s0 + 32, KEY), rc0 = recipeOf(g0);
  // (all of it small: nothing here reads beyond the near LOD distance in this water)
  const st = new Batch(MAT.static, 60000 * bk * lk); st.lod = 'near';                    // sponges, crusts, stars (and the urchins on the lowest tier)
  const an = new Batch(Z.jewelMat, (med ? 18000 : 40000) * bk * lk); an.lod = 'near'; an.soft = true; // jewel anemones on the rocks
  const sw = new Batch(MAT.sway, 46000 * bk * lk); sw.lod = 'near'; sw.soft = true;      // tulips, fans, bryozoans, algae, seagrass
  const ub = low ? null : new IBatch(Z.urchin[Math.abs((ctx.s0 / 64) | 0) % Z.urchin.length], MAT.static, ctx.tier === 'medium' ? 120 : 260, 'near');
  const URCH = [[0.95, 0.75, 1.05], [0.8, 0.55, 1.0], [1.05, 0.65, 0.95], [0.6, 0.5, 0.75]], STAR = [bright(0xf5802e, 1.4), bright(0xe85030, 1.5), bright(0xf5b848, 1.2), bright(0xd04060, 1.4)], STAR11 = [L(0x8a9ab0), L(0xa08a9a), L(0xb0a080)];
  const ALGA = [[0.9, 0.32, 0.36], [0.75, 0.25, 0.42], [0.95, 0.45, 0.4], [0.6, 0.2, 0.3]], BRYO = [bright(0xf5b8a8, 1.2), bright(0xf0a078, 1.3), bright(0xd8a8d8, 1.2), L(0xf0e0d0)], FEATHER = [bright(0xf5c838, 1.2), bright(0xd84030, 1.5), L(0x2a2a2a), bright(0xf59030, 1.4)];
  const pois = [];
  const near = (x, s) => Math.abs(x - pc.x(s));
  const urchinAt = (x, y, s, n, sup) => {
    const t = ub ? ub.tpl : pick(rng, Z.urchin), sc = 0.027 + rng() * 0.013, R = upTo(mix3([0, 1, 0], n, 0.85), rng() * TAU), Pp = [x, y, s];
    if (sup === 'floor') seat(fs, t, R, sc, sc, sc, Pp, null, 0.012);
    else if (!seatOnItem(sup.item, ctx.s0, t, R, sc, Pp, 0.012) || !grips(sup.item, ctx.s0, t, R, sc, sc, sc, Pp)) return false;
    return ub ? iput(ctx, ub, Pp[0], Pp[1], Pp[2], R, sc, sc * (0.9 + rng() * 0.2), sc, pick(rng, URCH), sup) : put(ctx, st, t, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, pick(rng, URCH), 1, sup);
  };
  // pressed onto a rock's flank (p: a spot of itemSpots), or seated on its top
  // (deep: every base point must still be inside the rock 2.5 cm further in. Over a crack between a slab's blocks, or
  // past its edge, the nearest face can pass a point that hangs in the open: one cushion in several thousand floated)
  // (tested at 2.5 and 6 cm: a crack that passes one depth rarely passes both)
  const onFlank = (R0, p, tpl, sc, batch, col, fa, embed, soft, deep) => {
    const R = upTo(p.n, rng() * TAU), at = [p.x, p.y, p.s];
    if (!pressOn(R0.item, ctx.s0, tpl, R, sc, at, p.n, embed) || !grips(R0.item, ctx.s0, tpl, R, sc, sc, sc, at)) return false;
    if (deep) for (let q = 0; q < 2; q++) { const dd = q ? 0.06 : 0.025; if (!grips(R0.item, ctx.s0, tpl, R, sc, sc, sc, [at[0] - p.n[0] * dd, at[1] - p.n[1] * dd, at[2] + p.n[2] * dd], 0)) return false; }
    if (soft && !clearBox(pc, at[0], at[2], at[1] - 0.4, at[1] + 0.4, (tpl.nbR || tpl.r) * sc, SOFT)) return false;
    return put(ctx, batch, tpl, at[0], at[1], at[2], R, sc, sc, sc, col, fa, { item: R0.item });
  };
  const onTop = (R0, p, tpl, sc, batch, col, fa, embed) => {
    const R = upTo(mix3([0, 1, 0], p.n, 0.9), rng() * TAU), Pp = [p.x, p.y, p.s];
    if (!seatOnItem(R0.item, ctx.s0, tpl, R, sc, Pp, embed) || !grips(R0.item, ctx.s0, tpl, R, sc, sc, sc, Pp)) return false;
    if (!clearBox(pc, Pp[0], Pp[2], Pp[1], Pp[1] + (tpl.maxY - tpl.minY) * sc, (tpl.nbR || tpl.r) * sc, SOFT)) return false;
    return put(ctx, batch, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, col, fa, { item: R0.item });
  };
  // the clone at a place: colour patches a metre or two across, their borders where two clones meet
  const cloneAt = (rc, x, y, s) => rc.jewel[Math.floor((vn3(x * 0.6, y * 0.6, s * 0.6, 77) + 1) * rc.jewel.length * 1.4) % rc.jewel.length];
  // a group of cushions round a flank spot: the first on the spot, the others a hand's breadth away along the face
  // (each pressed onto the rock on its own, so the group follows the curve), all of one clone, each its own shade
  const cushions = (R0, p, rc, n, sc0) => {
    const c0 = cloneAt(rc, p.x, p.y, p.s), nn = p.n, t1 = nrm(Math.abs(nn[1]) < 0.9 ? [-nn[2], 0, nn[0]] : [1, 0, 0]);
    const t2 = [nn[1] * t1[2] - nn[2] * t1[1], nn[2] * t1[0] - nn[0] * t1[2], nn[0] * t1[1] - nn[1] * t1[0]];
    let ok = 0;
    for (let q = 0; q < n; q++) {
      const a = rng() * TAU, d = q ? 0.13 + rng() * 0.3 : 0, ca = Math.cos(a) * d, sa = Math.sin(a) * d, kc = 0.84 + rng() * 0.32;
      const pq = q ? { x: p.x + t1[0] * ca + t2[0] * sa, y: p.y + t1[1] * ca + t2[1] * sa, s: p.s - (t1[2] * ca + t2[2] * sa), n: nn } : p;
      if (q && pq.y < fs.at(pq.x, pq.s) + 0.03) continue; // (the buried part of the rock)
      if (onFlank(R0, pq, pick(rng, Z.jewel), sc0 * (0.8 + rng() * 0.5), an, [c0[0] * kc, c0[1] * kc, c0[2] * kc], 0, 0.006, false, true)) ok++;
    }
    return ok;
  };
  // ---- every boulder and ledge: clone patches of jewel anemones over the flanks; sponges, tulips, fans, bryozoans,
  // urchins and stars
  for (const R0 of P.rocks) {
    if (!R0.item || R0.cob) continue;
    if (Y.over()) { yield; Y.reset(); }
    const g = R0.g || g0, rc = recipeOf(g), cm = rc.cm, d = near(R0.x, R0.s), close = d < 8, far = d > (low ? 16 : 22);
    const up = shuffle(rng, itemSpots(R0.item, ctx, far ? 16 : 40, 0.6));
    if (Y.over()) { yield; Y.reset(); }
    const side = shuffle(rng, itemSpots(R0.item, ctx, far ? 24 : 48, -0.25, (q) => q.n[1] < 0.75));
    const big = R0.big ? 2.6 : R0.slab ? 1.2 : Math.min(1.8, 0.4 + R0.sc);
    let iu = 0, is = 0;
    // jewel-anemone carpets on the flanks: cushions side by side, most of all on the rocks beside the route (there
    // they cover much of the face); each takes the colour of the clone at that place, a little lighter or darker
    const nJ = Math.round((far ? (low ? 0 : 2 + rng() * 3) : d < 12 ? (low ? 14 : 20) + rng() * 12 : 4 + rng() * 5) * big * cm.anem * (high ? 1.3 : 1));
    for (let k = 0; k < nJ && is < side.length;) {
      if (Y.over()) { yield; Y.reset(); }
      const p = side[is++];
      if (p.y < fs.at(p.x, p.s) + 0.03) continue; // (a spot on the buried part of the rock)
      k += cushions(R0, p, rc, d < 12 ? 4 + ((rng() * 3) | 0) : 2, 1.1 + rng() * 0.6);
    }
    for (let k = 0, nOn = Math.round((2 + rng() * 4) * big * lk * (far ? 0.5 : d < 10 ? 1.5 : 1)); k < nOn; k++) {
      if (Y.over()) { yield; Y.reset(); }
      const u = rng();
      if (u < 0.24) { // encrusting sponge on a flank (on a flat top a sheet of it sat like a red lid)
        const p = is < side.length ? side[is++] : null;
        if (p && rng() < 0.6) onFlank(R0, p, pick(rng, Z.crust), 0.45 + rng() * 0.45, st, pick(rng, rc.sponge), 0, 0.012, false); // (small: a big one is a flat coloured polygon from 5 m)
      } else if (u < 0.24 + 0.2 * cm.sponge) { // finger or vase sponge standing on the top
        if (iu >= up.length) continue;
        const vase = rng() < 0.3;
        onTop(R0, up[iu++], vase ? pick(rng, Z.vase) : pick(rng, poolOf(g, 'rrFinger', Z.finger, 2)), 0.8 + rng() * 0.6, st, vase ? SPONGE[1] : pick(rng, rc.sponge), 0, 0.02);
      } else if (u < 0.66) { // sea tulips on the top, or leaning out from a flank
        if (cm.tulips < rng() * 1.2) continue;
        const p = rng() < 0.5 && is < side.length ? side[is++] : iu < up.length ? up[iu++] : null;
        if (!p) continue;
        const tpl = pick(rng, poolOf(g, 'rrTulip', Z.tulip, 2)), sc = 0.8 + rng() * 0.5;
        if (p.n[1] < 0.6) onFlank(R0, p, tpl, sc, sw, pick(rng, rc.tulip), sc, 0.015, true); else onTop(R0, p, tpl, sc, sw, pick(rng, rc.tulip), sc, 0.015);
      } else if (u < 0.76) { // a sea fan standing out from a flank
        if (cm.fans > rng() * 1.3 && is < side.length && !far) onFlank(R0, side[is++], pick(rng, Z.fan), 0.6 + rng() * 0.7, sw, pick(rng, rc.fan), 1, 0.02, true);
      } else if (u < 0.82) { // lace bryozoan
        if (close && is < side.length) onFlank(R0, side[is++], pick(rng, Z.bryo), 0.8 + rng() * 0.8, sw, pick(rng, BRYO), 1, 0.012, true);
      } else if (u < 0.92) { // urchins on the top, singly or in pairs
        if (iu >= up.length || rng() > rc.urchins * 0.6) continue;
        const p = up[iu++];
        for (let q = 0, m = 1 + ((rng() * 2) | 0); q < m; q++) urchinAt(p.x + (rng() - 0.5) * 0.25, p.y, p.s + (rng() - 0.5) * 0.25, p.n, { item: R0.item });
      } else { // a sea star, or a feather star perched on top
        const p = rng() < 0.5 && is < side.length ? side[is++] : iu < up.length ? up[iu++] : null;
        if (!p || rng() > rc.stars) continue;
        if (p.n[1] > 0.7 && close && rng() < (low ? 0.1 : med ? 0.15 : 0.3)) onTop(R0, p, pick(rng, Z.feather), 0.8 + rng() * 0.5, sw, pick(rng, FEATHER), 1, 0.01);
        else { const e11 = rng() < 0.25; onFlank(R0, p, e11 ? Z.star11[0] : pick(rng, Z.star), e11 ? 0.14 + rng() * 0.08 : 0.08 + rng() * 0.05, st, pick(rng, e11 ? STAR11 : STAR), 1, 0.012, false); }
      }
    }
  }
  yield;
  // ---- the terrain's own rock. Its faces (the risers of the ledge banks and other steep rock within reach of the
  // lens) carry jewel-anemone carpets: cushions packed side by side in clusters, each the colour of the clone at
  // that place. Never on the level tops or the sand: flat sheets of colour there read as spilled paint.
  const sp = new Space(), labels = [];
  for (const R0 of P.rocks) sp.add(R0.x, R0.s, R0.tpl.r * R0.sc * 0.85);
  const nCar = Math.round((low ? 26 : med ? 40 : 64) * bk * Math.min(1.3, rc0.cm.anem));
  for (let k = 0, n = 0; k < nCar * 14 && n < nCar; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + 2 + rng() * (CHUNK - 4), g = segFor(ctx, s, KEY);
    if (!g || rng() > ctx.weightOf(s, KEY)) continue;
    // (the riser of a ledge bank, or any other steep rock within 14 m of the route: a gully's side, a ledge's face)
    const bank = rrBankAt(s), side = bank[0], Hb = bank[1], onBank = Hb >= 1 && rng() < 0.65;
    const x = onBank ? pc.x(s) + side * (BANK0 + (0.12 + rng() * 0.76) * 1.5 * Hb) : pc.x(s) + (rng() < 0.5 ? -1 : 1) * (2.5 + rng() * 11.5);
    if (rrGutter(x, s) > 0.6) continue;
    fs.at(x, s);
    if (fs.ny > (onBank ? 0.86 : 0.85)) continue; // (a face of 30 degrees and more; on gentler rock a carpet is a stain)
    const rc = recipeOf(g);
    n++;
    for (let q = 0, m = 9 + ((rng() * 9) | 0); q < m; q++) {
      // (clusters run along the face: the bank's face runs along the route)
      const a = rng() * TAU, dd = q ? 0.18 + rng() * 0.6 : 0, px = x + Math.cos(a) * dd * 0.8, ps = s + Math.sin(a) * dd * 1.5, y0 = fs.at(px, ps);
      if (fs.ny > 0.89 || rrGutter(px, ps) > 0.6 || !sp.free(px, ps, 0.05)) continue;
      // (cushions under half a metre across: a bigger one spans a fold of the 1.5 m floor grid and lifts off it)
      const pn = [fs.nx, fs.ny, fs.nz], tpl = pick(rng, Z.jewel), sc = 1.2 + rng() * 1.1, R2 = upTo(pn, rng() * TAU), Pp = [px, y0, ps];
      seat(fs, tpl, R2, sc, sc, sc, Pp, pn, 0.018);
      const c0 = cloneAt(rc, Pp[0], Pp[1], Pp[2]), kc = 0.84 + rng() * 0.32;
      put(ctx, an, tpl, Pp[0], Pp[1], Pp[2], R2, sc, sc, sc, [c0[0] * kc, c0[1] * kc, c0[2] * kc], 0);
    }
  }
  yield;
  // (no skin of flat patches on the level rock: sheets of sponge and polyps there were the "spilled paint", and
  // even muted coralline discs lay on the floor like lily pads. The floor's own tint and the soft stains below
  // carry the colour of the level rock.)
  // ---- sponge gardens on the ledges: clumps of sponges, tulips, fans and bryozoans standing on the terrain's rock,
  // half of them on the ledge banks' faces and lips; within 9 m of the route they are the big old colonies
  let garden = null;
  const nG = Math.round(64 * Math.max(0.8, rc0.cm.sponge) * bk * lk);
  for (let k = 0, n = 0; k < nG * 4 && n < nG; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + rng() * CHUNK, g = segFor(ctx, s, KEY);
    if (!g) continue;
    const bank = rrBankAt(s), bSide = bank[0], Hb = bank[1], onBank = Hb > 1 && rng() < 0.5;
    const rc = recipeOf(g), cm = rc.cm, x = onBank ? pc.x(s) + bSide * (BANK0 + rng() * 2.1 * Hb) : pc.x(s) + (rng() < 0.5 ? -1 : 1) * (0.5 + Math.pow(rng(), 1.9) * 24);
    const gf = sstep(-0.1, 0.4, vn3(x / 11, 2.5, s / 11, 927));
    if (rrGutter(x, s) > 0.2 || rrBench(g, x, s) > 0.5 || rng() > ctx.weightOf(s, KEY) * (0.25 + 0.75 * gf)) continue;
    n++;
    let cnt = 0;
    for (let q = 0, m = 2 + ((rng() * (3 + 4 * gf)) | 0); q < m; q++) {
      const a = rng() * TAU, dd = q ? 0.25 + rng() * 1.1 : 0, px = x + Math.cos(a) * dd, ps = s + Math.sin(a) * dd;
      if (rrGutter(px, ps) > 0.2) continue;
      const y0 = fs.at(px, ps), nn = [fs.nx, fs.ny, fs.nz], u = rng();
      const e = u < 0.34 ? { t: poolOf(g, 'rrFinger', Z.finger, 2), sc: [0.8, 1.5], b: st, col: rc.sponge, fa: 0, grow: 1.7 } : u < 0.46 ? { t: Z.vase, sc: [0.8, 1.4], b: st, col: [SPONGE[1], bright(0xf5dc68, 1.1), bright(0xf0a828, 1.3)], fa: 0, grow: 1.6 }
        : u < 0.46 + 0.22 * cm.tulips ? { t: poolOf(g, 'rrTulip', Z.tulip, 2), sc: [0.8, 1.4], b: sw, col: rc.tulip, fa: 1, sway: true, grow: 1.5 }
          : u < 0.72 ? { t: Z.alga, sc: [1.2, 2.4], b: sw, col: ALGA, fa: 0.6, sway: true, grow: 1.3 } : u < 0.72 + 0.2 * cm.fans ? { t: Z.fan, sc: [0.6, 1.2], b: sw, col: rc.fan, fa: 1, sway: true, grow: 1.4 }
            : { t: Z.bryo, sc: [0.8, 1.6], b: sw, col: BRYO, fa: 1, sway: true, grow: 1.3 };
      const tpl = pick(rng, e.t), sc = rr(rng, e.sc[0], e.sc[1]) * (near(px, ps) < 9 ? e.grow : 1), r = (tpl.nbR || tpl.r) * sc;
      if (!sp.free(px, ps, r * 0.6, 0.02)) continue;
      const R = upTo(mix3([0, 1, 0], nn, 0.85), rng() * TAU), Pp = [px, y0, ps];
      seat(fs, tpl, R, sc, sc, sc, Pp, null, 0.015);
      if (!clearBox(pc, Pp[0], Pp[2], Pp[1], Pp[1] + (tpl.maxY - tpl.minY) * sc, r, SOFT)) continue;
      if (put(ctx, e.b, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, pick(rng, e.col), e.sway ? e.fa * sc : e.fa)) { sp.add(px, ps, r * 0.6); cnt++; }
    }
    const dd = near(x, s);
    if (cnt >= 4 && dd > 3 && dd < 12 && (!garden || cnt > garden.cnt)) garden = { x, s, y: fs.at(x, s), cnt };
  }
  if (garden) pois.push({ type: 'sponge-garden', x: garden.x, y: garden.y + 0.35, s: garden.s, r: 1.6, data: { name: 'Sponge garden' } });
  yield;
  // ---- the cuttlefish benches: low weedy rock, as a breeding reef is. Red algae, urchins and stars over the shelf
  // (nothing tall where the animals hover), small sponges and sea tulips round its rim
  for (const { G, g } of P.near) {
    const rc = recipeOf(g);
    for (let q = 0, n = 0, m = low ? 22 : 40; q < m * 3 && n < m; q++) {
      if (Y.over()) { yield; Y.reset(); }
      const a = rng() * TAU, d = Math.sqrt(rng()) * (G.R + 1.5), x = G.x + Math.cos(a) * d, s = G.s + Math.sin(a) * d;
      if (s < ctx.s0 || s >= ctx.s0 + CHUNK) continue;
      const y0 = fs.at(x, s), nrm3 = [fs.nx, fs.ny, fs.nz], u = rng(), rim = d > G.R * 0.8;
      if (fs.ny < 0.8) continue;
      if (u < 0.12) {
        if (sp.free(x, s, 0.3)) { for (let j = 0, mj = 1 + ((rng() * 3) | 0); j < mj; j++) { const ux = x + (rng() - 0.5) * 0.5, us = s + (rng() - 0.5) * 0.5; urchinAt(ux, fs.at(ux, us), us, nrm3, 'floor'); } sp.add(x, s, 0.3); n++; }
        continue;
      }
      const e = u < 0.62 ? { t: Z.alga, sc: [1.0, 2.0], b: sw, col: ALGA, fa: 0.6, sway: true } : u < 0.76 ? { t: rng() < 0.3 ? Z.star11 : Z.star, sc: [0.1, 0.17], b: st, col: STAR, fa: 1 }
        : !rim ? null : u < 0.88 ? { t: poolOf(g, 'rrFinger', Z.finger, 2), sc: [0.9, 1.5], b: st, col: rc.sponge, fa: 0 } : { t: poolOf(g, 'rrTulip', Z.tulip, 2), sc: [0.9, 1.4], b: sw, col: rc.tulip, fa: 1, sway: true };
      if (!e) continue;
      const tpl = pick(rng, e.t), sc = rr(rng, e.sc[0], e.sc[1]), r = (tpl.nbR || tpl.r) * sc;
      if (!sp.free(x, s, r * 0.7, 0.03)) continue;
      const R = upTo(mix3([0, 1, 0], nrm3, 0.9), rng() * TAU), Pp = [x, y0, s];
      seat(fs, tpl, R, sc, sc, sc, Pp, null, 0.01);
      if (!clearBox(pc, Pp[0], Pp[2], Pp[1], Pp[1] + (tpl.maxY - tpl.minY) * sc, r, SOFT)) continue;
      if (put(ctx, e.b, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, pick(rng, e.col), e.sway ? e.fa * sc : e.fa)) { sp.add(x, s, r * 0.7); n++; }
    }
  }
  yield;
  // ---- the floor between: red algae on the rock, seagrass and shell hash in the gutters, stars and urchins
  const nF = Math.round(205 * bk * lk);
  for (let k = 0, n = 0; k < nF * 3 && n < nF; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + rng() * CHUNK, g = segFor(ctx, s, KEY);
    if (!g || rng() > ctx.weightOf(s, KEY)) continue;
    const rc = recipeOf(g), x = pc.x(s) + (rng() < 0.5 ? -1 : 1) * Math.pow(rng(), 1.5) * 28, gut = rrGutter(x, s), y0 = fs.at(x, s);
    if (y0 > ctx.surfaceY - 0.6 || fs.ny < 0.7) continue;
    const nrm3 = [fs.nx, fs.ny, fs.nz], u = rng(), sand = gut > 0.6, bench = rrBench(g, x, s) > 0.5;
    if (u < 0.12 * rc.urchins && !sand) { // urchins in loose groups on the rock
      if (!sp.free(x, s, 0.4)) continue;
      for (let q = 0, m = 1 + ((rng() * 4) | 0); q < m; q++) { const a = rng() * TAU, d = rng() * 0.4, ux = x + Math.cos(a) * d, us = s + Math.sin(a) * d; urchinAt(ux, fs.at(ux, us), us, nrm3, 'floor'); }
      sp.add(x, s, 0.4); n++;
      continue;
    }
    const e = sand ? (u < 0.62 ? { t: Z.grass, sc: [0.8, 1.6], b: sw, col: [[0.75, 1.0, 0.7], [0.9, 1.05, 0.6], [0.65, 0.9, 0.75]], fa: 1, sway: true } : u < 0.78 ? { t: Z.hash, sc: [0.8, 1.6], b: st, col: [[1, 1, 1], [0.95, 0.92, 0.85]], fa: 1 }
      : u < 0.9 ? { t: rng() < 0.3 ? Z.star11 : Z.star, sc: [0.1, 0.17], b: st, col: STAR, fa: 1 } : null)
      : bench ? (u < 0.5 ? { t: Z.alga, sc: [0.9, 1.6], b: sw, col: ALGA, fa: 0.6, sway: true } : null)
        // (no flat sponge crusts on the open floor: at this height they read as coloured tiles)
        : u < 0.76 ? { t: Z.alga, sc: low ? [1.5, 3.0] : [1.2, 2.8], b: sw, col: ALGA, fa: 0.6, sway: true }
          : u < 0.92 ? { t: rng() < 0.3 ? Z.star11 : Z.star, sc: [0.09, 0.16], b: st, col: STAR, fa: 1 } : low || med ? null : { t: Z.feather, sc: [0.8, 1.3], b: sw, col: FEATHER, fa: 1, sway: true };
    if (!e) continue;
    const tpl = pick(rng, e.t), sc = rr(rng, e.sc[0], e.sc[1]), r = (tpl.nbR || tpl.r) * sc;
    if (!sp.free(x, s, r * 0.7, 0.03)) continue;
    const R = upTo(mix3([0, 1, 0], nrm3, 0.9), rng() * TAU), Pp = [x, y0, s];
    seat(fs, tpl, R, sc, sc, sc, Pp, null, 0.01);
    if (!clearBox(pc, Pp[0], Pp[2], Pp[1], Pp[1] + (tpl.maxY - tpl.minY) * sc, r, SOFT)) continue;
    if (put(ctx, e.b, tpl, Pp[0], Pp[1], Pp[2], R, sc, sc, sc, pick(rng, e.col), e.sway ? e.fa * sc : e.fa)) { sp.add(x, s, r * 0.7); n++; }
  }
  // ---- colour on the terrain's rock: coralline pink, sponge orange and purple stains (not on the lowest tier)
  const dec = new Builder();
  if (!low) for (let k = 0; k < 30 * bk; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + rng() * CHUNK, x = pc.x(s) + (rng() - 0.5) * 2 * Math.pow(rng(), 1.2) * 32, r = 1.2 + rng() * 3;
    if (rrGutter(x, s) > 0.3) continue;
    decalDisc(dec, fs, ctx, x, s, r, r * (0.5 + rng() * 0.5), rng() * TAU, pick(rng, [[0.46, 0.2, 0.28], [0.4, 0.15, 0.25], [0.5, 0.24, 0.1], [0.3, 0.16, 0.36], [0.48, 0.3, 0.12]]), 3, 0.55, 5, 16);
  }
  const extra = [];
  const dm = dec.vc ? builderMesh(dec, NBMAT.decal, null, 'near') : null;
  if (dm) extra.push(dm);
  return { batches: ub ? [st, an, sw, ub] : [st, an, sw], extra, labels, pois };
}

export function register(terrain, env) {
  initNB2Materials(); initNB3Materials();
  unit('rockyreef', () => init(env.tier));
  providers();
  stagedNB2(layoutP, 8).forEach((p, i) => terrain.populators.push(statWrap('rrP' + i, p)));
  addStaged(terrain, 'rrA', layoutA, 48);
  addStaged(terrain, 'rrB', layoutB, 96); // (48-80 layout steps a chunk on medium; spare stages cost nothing)
}
