// Shared prop materials (created once). All are MeshStandard/Basic materials patched with applyWater.
//
// Vertex attribute aFx (vec2) drives per-vertex behaviour:
//   static material  : x = amount (growth / glow / ice translucency), y = mode
//                      mode 0 generic (+encrusting growth), 1 brain-coral meanders, 2 polyp texture,
//                      3 hot mineral glow (vents), 4 rusty steel streaks, 5 ice, 6.x rock/stone (texture key),
//                      7 gold (metallic, glints in caustics), 8 giant clam (x>0: mantle sinks, x<0: valve lips
//                      close inward, as the camera comes within ~4 m), 9.x bushy coral branch tips (no
//                      growth or dust; fract 0..0.24 pales the tips)
//   all hard props get weathering: sediment dusting on up-facing faces, darker wet crevices
//   sway material    : x = sway amplitude in metres at this vertex, y = style
//                      style 0 gentle (corals, fans), 1 kelp surge, 2 grass waves, 3 tentacle wiggle,
//                      4 gorgonian lattice, 5 retracts when the camera is near (x = retract depth),
//                      6 gentle + soft bioluminescence at night (sea pens)
import * as THREE from 'three';
import { applyWater } from '../water.js';

export const MAT = {};

const V_HEAD = /* glsl */`
attribute vec2 aFx;
varying vec2 vFx;
uniform float uTime;
`;

// all spatial frequencies are 2*pi*n/1024 so floating-origin rebases (1024 m) are seamless.
// SURGE is shared with the other sway shaders (nb3_common.js); the including shader declares uTime and uSurge.
export const SURGE = /* glsl */`
uniform float uSurfaceY;
// One swell for the whole scene: water surges back and forth along x (the axis kelp fronds stream along, see
// kelp.js), so kelp, fans, grass and tentacles all lean the same way and swing back together. The phase travels
// (a ~57 m wave, ~11 s period, ~5 m/s), so the push visibly passes through a stand. A slow ~96 m gust envelope
// makes some swells stronger. Weaker with depth (the orbital motion dies away), stronger in surge weather.
vec2 pSurge(vec3 wq) {
  float a = uTime * 0.57 - dot(wq.xz, vec2(0.0981748, 0.0490874));
  float gust = 0.6 + 0.4 * sin(uTime * 0.13 - dot(wq.xz, vec2(0.0490874, 0.0429515)));
  float k = gust * mix(1.0, 0.35, smoothstep(6.0, 60.0, uSurfaceY - wq.y)) * (1.0 + 0.8 * uSurge);
  return vec2(0.95, 0.3) * (sin(a) + 0.22 * sin(2.0 * a + 0.8)) * k;   // quicker push, slower return
}
`;
const SWAY = /* glsl */`
#if WQ >= 2
varying vec3 vDtP;
#endif
uniform float uSurge;
${SURGE}
vec3 pSway(vec3 wq, vec2 fx) {
  float w = fx.x;
  if (w <= 0.0) return vec3(0.0);
  float t = uTime;
  float ph = dot(wq.xz, vec2(0.2454369, 0.1963495));
  if (fx.y > 4.5 && fx.y < 5.5) {
    // --- react --- tube worms / christmas-tree worms snap into their tubes as the craft comes on: each has its own
    // nerve (how far off the craft's line it reacts, 3.6-5.6 m: the reef's heads stand 3-5 m from the route) and its
    // own moment (2.5-5.5 m ahead), so the wave runs ahead of the craft inside the forward view and a few bold ones
    // stay out. They stay in until the craft is 3.5-10.5 m past, then ease out one by one. Stateless: the craft
    // travels toward -z (global z = -s), so d.z > 0 is behind it. The per-worm values vary slowly in space (periods
    // 2.6 m and more, whole cycles per 1024 m), so one crown moves as one piece; fx.y - 5.0 is a per-worm offset
    // where the template gives one (x_worms.js).
    vec3 d = wq - cameraPosition;
    float own = fx.y - 5.0;
    float shy = 3.6 + 2.0 * clamp(0.5 + 0.8 * own + 0.25 * sin(dot(wq.xz, vec2(2.4543693, 1.8407770))), 0.0, 1.0);
    float ahead = 4.0 + 1.5 * sin(own * 40.0 + dot(wq.xz, vec2(1.2271846, 0.9203885)));
    float back = 7.0 + 3.5 * sin(own * 23.0 + dot(wq.xz, vec2(0.9203885, 1.2271846)));
    float c = (1.0 - smoothstep(shy - 0.3, shy, length(d.xy))) * smoothstep(-ahead - 0.45, -ahead, d.z) * (1.0 - smoothstep(back, back + 3.5, d.z));
    return vec3(sin(t * 1.1 + ph) * 0.05 * (1.0 - c), -c, cos(t * 0.9 + ph) * 0.05 * (1.0 - c)) * w;
  }
  // the shared surge carries most of the motion; each plant keeps a smaller flutter of its own
  vec2 S = pSurge(wq);
  vec3 o;
  if (fx.y < 0.5 || (fx.y > 3.5 && fx.y < 4.5) || fx.y > 5.5) {
    o = vec3(sin(t * 0.8 + ph), 0.0, 0.6 * sin(t * 0.63 + ph * 1.3 + 1.0)) * 0.5;
    o.xz += S * 0.75;
  } else if (fx.y < 1.5) {
    o = vec3(0.3 * sin(t * 0.83 + ph), 0.0, 0.45 * sin(t * 0.41 + ph * 0.7 + 2.0));
    o.xz += S * 0.7;
  } else if (fx.y < 2.5) {
    float a = t * 1.25 - dot(wq.xz, vec2(0.2454369, 0.3436117));
    float s1 = sin(a), s2 = sin(a * 0.71 + 1.3 + ph * 0.3);
    o = vec3(0.45 + 0.55 * s1, -0.3 * abs(s1) - 0.12, 0.4 * s2) * 0.7;
    o.xz += S * 0.45;
  } else {
    float p2 = ph * 4.0 + wq.y * 3.0;
    o = vec3(sin(t * 1.9 + p2), 0.45 * sin(t * 1.47 + p2 * 1.3), cos(t * 1.71 + p2 * 0.9));
    o.xz += S * 0.4;
  }
  return o * w;
}
`;

const SWAY_PROJECT = /* glsl */`
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
#if WQ >= 2
vDtP = ( modelMatrix * mvPosition ).xyz;   // rest position: the close-up detail stays on the plant as it sways
#endif
mvPosition.xyz += pSway( ( modelMatrix * mvPosition ).xyz, aFx );
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;

const F_HEAD = /* glsl */`
varying vec2 vFx;
float pCaK = 1.0;
vec3 pSfG = vec3(0.0);   // height gradient of the scanned surface (pSurf)
#define UW_CA_K pCaK
vec3 pTriW(vec3 n) { vec3 w = n * n; w *= w; w = max(w - 0.12 * max(w.x, max(w.y, w.z)), 0.0); return w / (w.x + w.y + w.z + 1e-5); }
// Only the planes that carry weight are read (pTriW drops the others), with the gradients taken once per pixel (pGx,
// pGy: set first thing in COLOR_COMMON), so the reads may sit inside branches. fw0..fw1: the pixel footprint over which
// the layer eases to its mean, 0.5; past it nothing is read. With the caustics below this took a quarter off the reef's frame on medium.
vec3 pGx = vec3(0.0), pGy = vec3(0.0);
vec4 pTri(vec3 p, vec3 w, float P) {
  float iP = 1.0 / P; vec4 c = vec4(0.0);
  if (w.x > 0.0) c += textureGrad(uNoiseTex, p.yz * iP, pGx.yz * iP, pGy.yz * iP) * w.x;
  if (w.y > 0.0) c += textureGrad(uNoiseTex, p.xz * iP, pGx.xz * iP, pGy.xz * iP) * w.y;
  if (w.z > 0.0) c += textureGrad(uNoiseTex, p.xy * iP, pGx.xy * iP, pGy.xy * iP) * w.z;
  return c;
}
vec4 pTriF(vec3 p, vec3 w, float P, float fw, float fw0, float fw1) {
  return fw < fw1 ? mix(vec4(0.5), pTri(p, w, P), 1.0 - smoothstep(fw0, fw1, fw)) : vec4(0.5);
}
// The same at an explicit mip level. Magnified, the 256 px noise shows its texels (a contour or a bump built on it
// came out blocky: the brain-coral maze looked printed on with a dot-matrix printer), so relief fields read a
// blurred level instead: lod 3 of a 4 m tile has smooth features from about 12 cm up. The caller passes
// max(wanted level, the level the pixel footprint asks for), so distant surfaces still minify cleanly.
vec4 pTriL(vec3 p, vec3 w, float P, float lod) {
  vec4 c = vec4(0.0);
  if (w.x > 0.0) c += textureLod(uNoiseTex, p.yz / P, lod) * w.x;
  if (w.y > 0.0) c += textureLod(uNoiseTex, p.xz / P, lod) * w.y;
  if (w.z > 0.0) c += textureLod(uNoiseTex, p.xy / P, lod) * w.z;
  return c;
}
// Lobes: rounded knobs packed side by side with creases between them, as massive corals grow (3D cells, the eight
// nearest). x = height 0..1, y = how close to a crease, z = the knob's own random number. n cells per metre (a whole number: cell ids wrap at 64, so
// nothing moves at a floating-origin rebase).
#if WQ > 1
#define P_LOBE_FAR 1.0
#elif WQ == 1
#define P_LOBE_FAR 1.7
#else
#define P_LOBE_FAR 2.2   // the low tier stops them at less than half the distance: eight cells a pixel
#endif
vec3 pLobes(vec3 p, float n) {
  p *= n;
  vec3 b = floor(p - 0.5);
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int i = 0; i < 8; i++) {
    vec3 c = b + vec3(float(i & 1), float((i >> 1) & 1), float(i >> 2));
    vec3 h = fract(mod(c, 64.0) * vec3(0.1031, 0.1030, 0.0973)); h += dot(h, h.yxz + 33.33);
    vec3 r = c + 0.5 + (fract((h.xxy + h.yxx) * h.zyx) - 0.5) * 0.7 - p;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = fract(h.x + h.y * 3.7 + h.z * 7.1); } else if (d < d2) d2 = d;
  }
  d1 = sqrt(d1); d2 = sqrt(d2);
  float e = smoothstep(0.0, 0.32, d2 - d1);
  return vec3(clamp(1.0 - d1 * d1 * 0.9, 0.0, 1.0) * (0.45 + 0.55 * e), 1.0 - e, id);
}
vec3 pBump(vec3 sp, vec3 sn, vec2 dH, float fd) {
  vec3 sx = dFdx(sp), sy = dFdy(sp);
  vec3 r1 = cross(sy, sn), r2 = cross(sn, sx);
  float det = dot(sx, r1) * fd;
  vec3 g = sign(det) * (dH.x * r1 + dH.y * r2);
  return normalize(abs(det) * sn - g);
}
`;

const COLOR_COMMON = /* glsl */`
#include <color_fragment>
vec3 pN = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz);
vec3 pW = pTriW(pN);
pGx = dFdx(vWPos); pGy = dFdy(vWPos);
// Pixel footprint (m): each noise layer eases to its mean before its features (~1/32 of its period) shrink under
// ~2 px, so thresholds (speckle, pores, cracks) and the derivative bump built on them cannot sparkle at range.
float pFw = length(fwidth(vWPos));
vec4 pB = pTriF(vWPos, pW, 1.0, pFw, 0.01, 0.035);
vec4 pA = pTriF(vWPos, pW, 4.0, pFw, 0.04, 0.14);
// relief: lumps of 12-50 cm (stretched, so the light visibly breaks up on them) and 3-12 cm grain on top
float pH = clamp((pA.r - 0.5) * 2.5 + 0.5, 0.0, 1.0) * 1.4 + pB.g * 0.32;
float pIce = 1.0;     // how much light the ice lets through here (mode 5)
float pBumpK = 0.1;   // relief strength (m per unit of pH): strong enough that the light breaks up on it
float pHs = 0.0;          // the smooth part of the relief: the only height bumped by screen derivatives (they are taken
                          // per 2 x 2 pixel block, so anything near pixel size shades in squares)
float pMode = vFx.y;
// Dressed stone (ruins): keys 10.05-10.95 are the rock keys 6.05-6.95 with a mason's surface: even faces, a calm
// grain, thin growth. The rock's own contrast hid the blocks and their joints like camouflage.
float pDress = step(9.5, pMode); pMode -= 4.0 * pDress;
float pLod = log2(max(pFw, 1e-4) * 256.0);   // mip level of a 1 m tile whose texel matches the pixel footprint
// Value breakup at two scales (12-50 cm and 3-12 cm). The noise channels cluster near 0.5, so they are stretched
// before use, or the surface stays a smooth flat colour (that read as plastic). Hue drifts only a little: a strong
// low-frequency hue drift (it was +-16 % red) slid each rock through green, violet and gold like an oil film.
float pV = clamp((pA.g * 0.55 + pB.r * 0.45 - 0.5) * 2.3 + 0.5, 0.0, 1.0);
diffuseColor.rgb *= vFx.y > 9.5 ? 0.86 + 0.28 * pV : 0.64 + 0.72 * pV;
pCaK = 0.6 + 0.8 * pV;   // caustics broken up by the same grain (LIGHT_PATCH, UW_CA_K)
diffuseColor.rgb *= 1.0 + (pA.rgb - 0.5) * vec3(0.11, 0.08, 0.1);   // natural hue mottling
// Where it stands: slow fields over the seabed (64 m tile, features of 2-15 m) shift value and hue and, below,
// the encrusting growth, so two copies of one template differ by their place. One tap, medium and up.
#if WQ > 0
vec4 pL = clamp((texture2D(uNoiseTex, vWPos.xz * 0.015625 + vec2(0.13, 0.57)) - 0.5) * 2.4 + 0.5, 0.0, 1.0);
diffuseColor.rgb *= (0.86 + 0.28 * pL.r) * (1.0 + (pL.gbr - 0.5) * vec3(0.16, 0.1, 0.14));
#else
vec4 pL = vec4(0.5);
#endif
{
  float pL = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
  float pD = smoothstep(14.0, 45.0, length(vWPos - cameraPosition));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(pL), pD * 0.2);        // distant colour washes out (the water does the rest)
}
`;

const COLOR_STATIC = COLOR_COMMON + /* glsl */`
{
  // The scanned surface (surfaces.js), by material class: brightness and warmth over the vertex colour, real relief
  // in the normal. sK colour strength, sG relief strength, sN how far the vertex colour is pulled toward the drab
  // tans of real rock and reef (painted hues on big smooth forms read as plastic). Medium and up read it at four
  // times the scale as well: that breaks the repetition and gives big faces their own shape.
  float sL = -1.0, sP = 2.0, sK = 1.5, sG = 1.4, sN = 0.25;
  if (pMode < 0.2) { sL = SF_CORAL; sP = 1.0; sK = 1.1; sG = 1.0; }                      // generic hard props
  else if (pMode < 0.5) { sL = SF_WOOD; sK = 1.7; sG = 1.8; }                            // timber (mode 0.3)
  else if (pMode < 1.5) { sL = SF_STONE; sP = 1.0; sK = 0.8; sG = 0.9; sN = 0.45; }                 // brain coral: grain on the ridges
  else if (pMode < 2.5) { sL = SF_CORAL; sP = 1.0; sK = 1.0; sG = 1.2; sN = 0.25; }      // massive coral, sponge
  else if (pMode < 3.5) { sL = SF_BASALT; sP = 1.0; }                                    // hot mineral
  else if (pMode < 4.5) { sL = SF_RUST; sG = 2.5; sN = 0.0; }                            // rusty steel
  else if (pMode > 5.5 && pMode < 6.97) {                                                // rock and dressed stone
    float rk = fract(pMode);
    sL = rk < 0.2 ? SF_CRAG : rk < 0.3 ? SF_LIME : rk < 0.6 ? SF_STONE : rk < 0.75 ? SF_PIT : rk < 0.88 ? SF_BASALT : SF_CRAG;
    sG = sL == SF_LIME || sL == SF_STONE ? 2.8 : 1.6;
    sK = 1.8; sN = 0.7;
    if (pDress > 0.5) { sL = rk < 0.5 ? SF_LIME : SF_STONE; sG = 1.3; sK = 0.7; sN = 0.35; }
  } else if (pMode > 7.5 && pMode < 8.5) { sL = SF_CORAL; sP = 1.0; sK = 0.8; sG = 0.8; sN = 0.0; }
  else if (pMode > 8.5) { sL = SF_CORAL; sP = 1.0; sK = 0.6; sG = 0.6; }
  if (sL >= 0.0) {
    vec3 sx = dFdx(vWPos), sy = dFdy(vWPos), sp = vWPos;
#if WQ >= 2
    // real depth near the lens: pits sink in and knobs stand out as the camera passes, and hollows are shaded
    if (sL < 7.5 && sL > 0.5) { sp = sfDeep(vWPos, pN, sx, sP, sL, 1.8); diffuseColor.rgb *= 0.6 + 0.4 * sfH; pCaK *= 0.4 + 0.6 * sfH; }
#endif
    vec4 s = sL == SF_WOOD ? sfTri(vWPos.xzy, pN.xzy, sx.xzy, sy.xzy, sP, sL).xzyw   // (grain along the planks)
                           : sfTri(sp, pN, sx, sy, sP, sL);
    float sw = sfWarm;
#if WQ >= 1
    // (medium reads the large scale only from the range where the small one begins to blur)
    float k2 = WQ > 1 ? 1.0 : smoothstep(0.002, 0.005, pFw / sP);
    if (sL != SF_WOOD && k2 > 0.0) { vec4 s2 = sfTri(vWPos + vec3(3.1, 1.7, 5.3), pN, sx, sy, sP * 4.0, sL); s = s * (1.0 - 0.2 * k2) + s2 * 0.7 * k2; sw = mix(sw, (sw + sfWarm) * 0.65, k2); }
#endif
    diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)) * vec3(1.16, 1.0, 0.78), sN);
    diffuseColor.rgb *= sfTint(s.w, sw, sK);
    pSfG = s.xyz * sG;
    pCaK *= clamp(1.0 + s.w * 1.6, 0.4, 1.6);
    // Everything below that reads the 1 m noise tile (speckle, pores, the edges of turf and crusts) follows the scan
    // instead: magnified, the noise showed its 4 mm texels as squares, and growth now settles by the real relief.
    pB = clamp(vec4(0.5) + s.w * vec4(1.0, 0.9, 1.0, 1.1) + (pA.gbra - 0.5) * 0.4, 0.0, 1.0);
    pH = mix(pH, 0.5 + s.w, 0.5);
  }
}
if (pMode > 0.5 && pMode < 1.5) {
  // Brain coral: a maze of ridges and valleys with real relief. The maze is a gyroid (three sine products, no
  // texture): its level lines on a curved surface meander, fork and close like the valleys of a brain coral, and
  // it is smooth at any magnification. Contours of the noise texture were tried first and showed its texels as
  // stair steps (a blurred mip too: the steps only grew). Whole cycles per metre (8-12, by colony key: a ridge
  // every 8-12 cm, several times life size so the maze still reads from 6-8 m, where a true 2 cm one is under a
  // pixel) keep it still across a floating-origin rebase; two slow sine warps (2 and 5 cycles per metre) bend it
  // so it is not a regular weave. Warping it with the noise taps shredded the ridges at the taps' texel
  // size. Crests are pale, valleys darker and greener, and the bump is the same profile.
  float gk = pMode - 1.0;
  float gn = 8.0 + floor(fract(gk * 7.3 + 0.5) * 5.0);
  vec3 gp = vWPos + vec3(gk * 9.0, gk * 5.0, gk * 3.0);
  gp += 0.04 * sin(fract(gp.yzx * 2.0) * 6.2831853) + 0.015 * sin(fract(gp.zxy * 5.0) * 6.2831853);
  vec3 g1 = fract(gp * gn) * 6.2831853;
  float q = dot(sin(g1), cos(g1.yzx));
  float rid = mix(smoothstep(-0.75, 0.75, q), 0.5, smoothstep(0.5, 1.3, fwidth(q)));
  // as the fine maze melts into its mean with distance, one at half its frequency takes over: the head keeps its
  // pattern at 5-20 m, where it used to turn into a smooth coloured pebble
  float kf = smoothstep(0.012, 0.035, pFw * gn * 0.1);
  if (kf > 0.0) {
    vec3 g2 = fract(gp * floor(gn * 0.5)) * 6.2831853;
    float q2 = dot(sin(g2), cos(g2.yzx));
    rid = mix(rid, mix(smoothstep(-0.7, 0.7, q2), 0.5, smoothstep(0.6, 1.5, fwidth(q2))), kf);
  }
  diffuseColor.rgb *= mix(vec3(0.56, 0.63, 0.53), vec3(1.14, 1.1, 1.05), rid);
  pH = rid * 0.85 + pB.g * 0.15;
  pHs = rid * 0.85;
  pBumpK = 0.028;
} else if ((pMode > 1.5 && pMode < 2.5) || (pMode > 7.5 && pMode < 8.5)) {
  // Massive coral / rough sponge / clam mantle: hummocky growth (lumps of 8-20 cm from a smooth tap: this is what
  // turns a plastic dome into a colony under the downwelling light) with the fine polyp speckle on top. Low reads
  // the lumps from the 4 m tap it already has.
#if WQ > 0
  float lump = clamp((pTriL(vWPos, pW, 2.0, max(2.5, pLod - 1.0)).r - 0.5) * 3.2 + 0.5, 0.0, 1.0);
#else
  float lump = clamp((pA.r - 0.5) * 2.0 + 0.5, 0.0, 1.0);
#endif
  float d = smoothstep(0.3, 0.75, pB.a);
  diffuseColor.rgb *= (0.84 + 0.28 * d) * mix(0.8, 1.1, lump);
  pH = lump * 0.7 + d * 0.3;
  pHs = lump * 0.7;
  pBumpK = 0.16;
#ifndef P_NO_LOBES
  if (pMode < 2.5) {
    // Massive colonies grow in lobes: fist-sized on some, head-sized on others (by place), paler on the crowns and
    // dark in the creases. Eased to the mean once a lobe is a few pixels wide.
    float big = step(0.5, pL.g), n = 4.0 + 3.0 * big, kl = 1.0 - smoothstep(0.1, 0.4, pFw * n * P_LOBE_FAR);
    if (kl > 0.0) {
      vec3 lb = pLobes(vWPos + 0.05 * sin(fract(vWPos.yzx) * 6.2831853), n);
      diffuseColor.rgb *= mix(1.0, (0.72 + 0.5 * lb.x) * (1.0 - 0.45 * lb.y), kl);
      pHs = mix(pHs, lump * 0.25 + lb.x * (0.85 - 0.3 * big), kl);
      pH = mix(pH, 0.25 + 0.6 * lb.x + 0.15 * d, kl);
      pCaK *= 1.0 - 0.5 * lb.y * kl;
    }
  }
#endif
} else if (pMode > 3.5 && pMode < 4.5) {
  // rusty steel: vertical rust streaks + scaling
  float st = texture2D(uNoiseTex, vec2((vWPos.x + vWPos.z) * 0.5, vWPos.y / 16.0)).r;
  float st2 = texture2D(uNoiseTex, vec2((vWPos.x - vWPos.z) * 0.25, vWPos.y / 24.0)).g;
  float rust = smoothstep(0.42, 0.7, st * 0.7 + st2 * 0.5 + pA.b * 0.3);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.17, 0.06) * (0.6 + 0.6 * pB.r), rust * 0.85);
  pH = pB.r * 0.7 + rust * 0.3;
} else if (pMode > 4.5 && pMode < 5.5) {
  // ice: tiling-broken noise at two scales (no repeating 'cottage cheese' pattern), melt scallops in the bump
  float ik = nrIndex(vWPos.xz);
  vec4 i1 = nrTri(vWPos, pW, 2.0, ik), i2 = nrTri(vWPos, pW, 8.0, ik + 2.0);
  // stress cracks (thin, pale), old clear ice that lets the deep blue through, a frosted rind
  // (each crack layer goes before its lines are thinner than a pixel or two: averaged noise is 0.5, the crack value)
  float icP = length(fwidth(vWPos)), icC = (1.0 - smoothstep(0.0, 0.03, abs(i2.b - 0.5))) * (1.0 - smoothstep(0.03, 0.1, icP)) + 0.7 * (1.0 - smoothstep(0.0, 0.022, abs(i1.g - 0.5))) * (1.0 - smoothstep(0.008, 0.028, icP)), icO = smoothstep(0.4, 0.62, i2.r);
  diffuseColor.rgb *= (0.8 + 0.4 * i2.g) * mix(vec3(1.0), vec3(0.42, 0.72, 0.9), icO * 0.75);
  diffuseColor.rgb += 0.3 * icC;
  pIce = (1.0 - 0.6 * icO) * (0.6 + 0.8 * i1.b) + 0.9 * icC;
  pH = (1.0 - abs(2.0 * i1.r - 1.0)) * 0.55 + i2.b * 0.45;
  pHs = pH;
  pBumpK = 0.055;
} else if (pMode > 6.97 && pMode < 7.5) {
  // gold: smooth metal
  diffuseColor.rgb *= 0.92 + 0.16 * pB.g;
  pH = pHs = pB.r * 0.3;
  pBumpK = 0.006;
} else if (pMode > 8.5 && pMode < 9.5) {
  // bushy coral (corymbose Acropora, Pocillopora): a mass of rounded branch tips, raised and pale, with
  // shadowed gaps between. Once the ~6 cm tips shrink to a few pixels the pattern eases to its mean (no
  // shimmer); fract(mode) pales the tips toward white-blue.
  vec4 pC = pTriF(vWPos, pW, 0.5, pFw, 0.005, 0.018);
  float tip = smoothstep(0.46, 0.6, pC.g * 0.75 + pB.b * 0.25);
  tip = mix(tip, 0.45, smoothstep(0.02, 0.07, length(fwidth(vWPos))));
  diffuseColor.rgb *= 0.52 + 0.75 * tip;
  diffuseColor.rgb += vec3(0.02, 0.03, 0.05) * tip * fract(pMode) * 4.0;
  pH = tip * 0.9 + pB.g * 0.1;
  pHs = tip * 0.9;
  pBumpK = 0.05;
  {
    // The mounds and pavement that wear this mode are patchworks of colonies a hand to two hands across, each with
    // its own shade, and gaps between: without them a 5 m mound reads as one smooth brown slab.
    float kl = 1.0 - smoothstep(0.15, 0.5, pFw * 3.0 * P_LOBE_FAR);
    if (kl > 0.0) {
      vec3 lb = pLobes(vWPos + 0.1 * sin(fract(vWPos.yzx * 2.0) * 6.2831853), 3.0);
      vec3 cc = lb.z < 0.3 ? vec3(1.2, 1.02, 0.78) : lb.z < 0.55 ? vec3(0.78, 0.86, 0.72) : lb.z < 0.8 ? vec3(1.02, 0.95, 0.95) : vec3(1.3, 1.24, 1.16);
      diffuseColor.rgb *= mix(vec3(1.0), cc * (0.85 + 0.27 * lb.x) * (1.0 - 0.38 * lb.y), kl);
      pHs = mix(pHs, tip * 0.35 + lb.x * 1.5, kl);
      pH = mix(pH, tip * 0.4 + lb.x * 0.6, kl);
    }
  }
} else if (pMode > 5.5 && pMode < 6.97) {
  // rock / dressed stone: per-template texture key picks scale, offset and channel mix
  float rk = fract(pMode);
  float P = rk < 0.33 ? 2.0 : (rk < 0.66 ? 4.0 : 8.0);
  vec4 r1 = pTri(vWPos + vec3(rk * 13.0, rk * 5.0, rk * 7.0), pW, P);
  vec3 mw = vec3(fract(rk * 3.1), fract(rk * 5.7), fract(rk * 7.3)) + 0.1;
  float n = dot(r1.rgb, mw) / (mw.x + mw.y + mw.z);
  n = clamp((n - 0.5) * 2.2 + 0.5, 0.0, 1.0); // noise clusters near 0.5: stretch it so rock texture reads
  diffuseColor.rgb *= mix(0.62 + 0.76 * n, 1.25 + 0.3 * n, pDress);
  float sp = step(0.7, pB.b) * step(fract(rk * 11.0), 0.45);           // granite speckle
  diffuseColor.rgb *= 1.0 + (sp * 0.35 - step(pB.a, 0.18) * 0.2) * (1.0 - 0.7 * pDress);
  // strata: bedding that steps in and out (softer beds weather back), on about half the rock types; the bands
  // ease out once they are a few pixels apart
  float bandF = 5.0 + rk * 12.0;
  float strata = (1.0 - pDress) * step(0.55, fract(rk * 2.3)) * (1.0 - smoothstep(0.3, 0.9, pFw * bandF));
  float band = sin(vWPos.y * bandF + r1.r * 5.0);
  diffuseColor.rgb *= 1.0 - strata * 0.16 * band;
  float crack = pFw < 0.07 ? smoothstep(0.9, 0.975, pTri(vWPos + vec3(rk * 3.0), pW, 2.0).a) * (1.0 - smoothstep(0.02, 0.07, pFw)) : 0.0;
  diffuseColor.rgb *= 1.0 - crack * 0.6;
  float pit = 1.0 - smoothstep(0.1, 0.24, pB.a);                       // pitting (the dark specks above, as hollows)
  pH = n * 0.8 - crack * 0.7 + pB.g * 0.2 - strata * 0.3 * smoothstep(-0.2, 0.6, band) - pit * 0.35;
}
if (pMode < 2.5 || (pMode > 3.5 && pMode < 4.5) || (pMode > 5.5 && pMode < 6.97)) {
  // encrusting growth (algae, coralline, sponges) on up-facing surfaces
  // (how much, and which growth leads, also follows the place: heavier in some stretches, bare in others; green
  // turf here, coralline pink or ochre sponge there)
  float g = vFx.x * (0.55 + 0.9 * pL.g) * smoothstep(-0.15, 0.6, pN.y + (pA.b - 0.5) * 0.9) * smoothstep(0.4, 0.62, pA.a * 0.75 + pB.b * 0.45);
  g = clamp(g, 0.0, 1.0) * (1.0 - 0.45 * pDress);
  vec3 gc = mix(vec3(0.17, 0.25, 0.08), vec3(0.6, 0.3, 0.42), smoothstep(0.5, 0.72, pB.a + (pL.b - 0.5) * 0.3));
  gc = mix(gc, vec3(0.78, 0.55, 0.2), smoothstep(0.66, 0.82, pA.b + (pL.a - 0.5) * 0.24) * 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, gc * (0.6 + 0.7 * pB.r), g);
  pH += g * pB.a;
  // crustose patches on stone and dead skeleton (coralline algae, encrusting sponge, bryozoan film): rounded blots of
  // 10-60 cm with crisp, slightly darker rims, their colour from the place and the template key. Living coral
  // tissue (1, 2) carries none. They fade out with pA, which eases to its mean by pixel footprint.
  if (!(pMode > 0.5 && pMode < 2.5)) {
    float cz = (pA.a - 0.65) * 1.6 + (pB.b - 0.49) * 0.7 + (pL.r - 0.5) * 0.25 + 0.5;
    float crust = smoothstep(0.635, 0.66, cz) * (0.35 + 0.65 * clamp(vFx.x * 1.6, 0.0, 1.0));
    float ck = fract(pL.g * 1.7 + fract(pMode) * 3.0 + pA.g * 0.6);
    vec3 cc = ck < 0.3 ? vec3(0.56, 0.3, 0.42) : ck < 0.55 ? vec3(0.6, 0.6, 0.54) : ck < 0.8 ? vec3(0.62, 0.4, 0.15) : vec3(0.36, 0.1, 0.08);
    crust *= 1.0 - 0.6 * pDress;
    diffuseColor.rgb = mix(diffuseColor.rgb, cc * (0.78 + 0.44 * pB.g), crust * 0.85);
    diffuseColor.rgb *= 1.0 - 0.22 * (1.0 - 0.7 * pDress) * (smoothstep(0.62, 0.64, cz) - smoothstep(0.645, 0.675, cz));
    pH += crust * 0.25;
  }
  // weathering shared by every hard prop: settled sediment on up-facing faces, darker wet crevices.
  // Living coral tissue (brain 1, polyps 2) sheds sediment with mucus: only a trace settles there.
  // (patchy and a dull sand colour: a smooth pale cap on every top read from a distance as a glossy highlight)
  float dust = smoothstep(0.55, 0.95, pN.y) * smoothstep(0.5, 0.75, pA.b * 0.7 + pB.r * 0.5) * (0.38 - 0.25 * g) * (pMode > 0.5 && pMode < 2.5 ? 0.3 : 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.47, 0.4) * (0.8 + 0.4 * pB.g), dust);
  diffuseColor.rgb *= mix(0.68, 1.0, smoothstep(0.08, 0.5, pH));
}
`;

// Close-up detail (high and ultra): one fetch of the shared detail texture (detailtex.js, water.js dtWorld) by
// material class: corallites on massive and bushy coral, soft corals, fans and sea pens; grain and pits on rock and
// generic hard props; barnacles in patches on rusty steel and Rig Reef's growth (tiny anemones between them); a
// blistered kelp blade. It fades in within 5-8 m of the lens and out once its features shrink under ~2 px, and adds
// a bump (pDtH, NORMAL_BUMP), albedo and cavity detail, and breaks the caustic net a little more. Swaying props read
// it at their rest position (vDtP), so it does not slide over the plant. Tiles divide 1024 m.
function detailBlock(sway) {
  const pick = sway ? `
  if (pMode < 0.5 || (pMode > 5.5 && pMode < 6.5)) { dL = 0.0; dT = 0.5; dR = 0.003; dC = 0.3; }   // soft corals, fans, sea pens
  else if (pMode < 1.5) { dL = 0.0; dT = 1.0; dR = -0.004; dC = 0.05; }                            // kelp: a blistered blade
  else if (pMode > 3.5 && pMode < 4.5) { dL = 0.0; dT = 0.25; dR = 0.002; dC = 0.3; }              // gorgonian net: polyps` : `
  float dPatch = pA.a * 0.7 + pB.b * 0.3;   // barnacle patches (where it is over 0.5)
  if (pMode < 0.5) { dL = 1.0; dT = 1.0; dR = 0.009; dC = 0.2; }                       // generic hard props: grain
  else if (pMode < 1.5) { dL = 1.0; dT = 0.5; dR = 0.002; dC = 0.1; }                 // brain coral: fine grain on the ridges
  else if (pMode < 2.5) { dL = 0.0; dT = 0.5; dR = 0.006; dC = 0.4; }                  // massive coral, sponge: corallites, pores
  else if (pMode > 3.5 && pMode < 4.5) {                                                // rusty steel
    if (dPatch > 0.5) { dL = 3.0; dT = 0.5; dR = 0.02; dC = 0.45; } else { dL = 1.0; dT = 0.5; dR = 0.003; dC = 0.2; }
  } else if (pMode > 5.5 && pMode < 6.97) { dL = 1.0; dT = 1.0; dR = 0.018; dC = 0.3; }   // rock and dressed stone
  else if (pMode > 7.5 && pMode < 8.5) {
    if (vFx.x != 0.0) { dL = 1.0; dT = 0.5; dR = 0.002; dC = 0.1; }                   // clam mantle
    else if (dPatch > 0.52) { dL = 3.0; dT = 0.5; dR = 0.02; dC = 0.4; }                 // Rig Reef growth: barnacles ...
    else { dL = 0.0; dT = 0.5; dR = 0.005; dC = 0.35; }                                // ... and tiny anemones / polyps
  } else if (pMode > 8.5 && pMode < 9.5) { dL = 0.0; dT = 0.25; dR = 0.003; dC = 0.3; }   // bushy coral tips: corallites`;
  return `
#if WQ >= 2
vec2 pDtH = vec2(0.0);
{
  vec3 dP = ${sway ? 'vDtP' : 'vWPos'};
  vec3 dPx = dFdx(dP), dPy = dFdy(dP);
  float dL = -1.0, dT = 0.5, dR = 0.0, dC = 0.0;   // layer, tile (m), relief (m), albedo strength
${pick}
  // feature size per layer (m): corallite, pit and grain cluster, scale, barnacle (the mips already flatten what is finer)
  float dF = dT * (dL < 0.5 ? 0.0625 : dL < 1.5 ? 0.05 : dL < 2.5 ? 0.125 : 0.1);
  float dk = (1.0 - smoothstep(5.0, 8.0, length(vWPos - cameraPosition))) * (1.0 - smoothstep(0.6, 1.2, pFw / dF));
  if (dL >= 0.0 && dk > 0.001) {
    vec4 dt = dtWorld(dP, pN, dPx, dPy, dT, dL);
    pDtH = dt.xy * dR * dk;
    diffuseColor.rgb *= 1.0 + (dt.w - 0.5) * 2.0 * dC * dk;
    pCaK *= 1.0 + (dt.z - 0.5) * 0.5 * dk;
  }
}
#endif
`;
}

const NORMAL_BUMP = /* glsl */`
#include <normal_fragment_maps>
// (the relief eases off as its finer features approach the pixel: derivatives are taken per 2 x 2 pixel quad, so
// near-pixel relief shades in blocks)
normal = pBump(-vViewPosition, normal, vec2(dFdx(pHs), dFdy(pHs)) * pBumpK * (1.0 - 0.55 * smoothstep(0.008, 0.04, pFw))
#if WQ >= 2
  + pDtH
#endif
  , faceDirection);
if (pSfG != vec3(0.0)) normal = sfBump(normal, pSfG, 1.0);
`;

const EMISSIVE_STATIC = /* glsl */`
#include <emissivemap_fragment>
if (pMode > 6.97 && pMode < 7.5) {
  // gold glints where caustics dance across it
  float dB = max(0.0, uSurfaceY - vWPos.y);
  vec3 ca = causticRGB(vWPos);
  float spark = pow(clamp(ca.g * 1.25 - 0.3, 0.0, 1.0), 2.0) * (0.55 + 0.45 * sin(uTime * 6.0 + pB.r * 40.0));
  totalEmissiveRadiance += diffuseColor.rgb * (0.1 + 2.6 * spark * uCausticStr) * uSunScatter * exp(-uLightSigma * dB * 0.6);
} else if (pMode > 2.5 && pMode < 3.5) {
  float fl = 0.78 + 0.22 * sin(uTime * 2.1 + vWPos.y * 2.7 + pA.r * 9.0);
  totalEmissiveRadiance += vec3(1.0, 0.22, 0.03) * vFx.x * fl * (0.35 + 1.2 * pB.r * pB.r) * 1.6;
} else if (pMode > 4.5 && pMode < 5.5) {
  float dB = max(0.0, uSurfaceY - vWPos.y);
  totalEmissiveRadiance += vec3(0.22, 0.52, 0.66) * uSunColor * uSunScatter * exp(-uLightSigma * dB * 0.5) * (0.75 + 1.4 * pB.r + 1.2 * smoothstep(-4.0, -0.8, vWPos.y)) * pIce * vFx.x;
}
`;

const ROUGH_STATIC = /* glsl */`
#include <roughnessmap_fragment>
if (pMode > 4.5 && pMode < 5.5) roughnessFactor = 0.3;
else if (pMode > 3.5 && pMode < 4.5) roughnessFactor = 0.88;   // rust scale, not bare steel
else if (pMode > 6.97 && pMode < 7.5) roughnessFactor = 0.26;
#if WQ >= 1
// living coral tissue (brain 1, polyps 2, bushy tips 9) is coated in mucus: up-facing surfaces in the sunlit
// shallows catch a faint wet sheen
if ((pMode > 0.5 && pMode < 2.5) || (pMode > 8.5 && pMode < 9.5))
  roughnessFactor = mix(roughnessFactor, 0.66, smoothstep(0.55, 0.95, pN.y) * (1.0 - smoothstep(5.0, 18.0, uSurfaceY - vWPos.y)) * 0.7);
#endif
`;

// style 4: gorgonian fan sheet cut into a net, on one projection (the sheet's dominant axis).
const LATTICE = /* glsl */`
pHs = pH;
pBumpK = 0.03;
if (pMode > 3.5 && pMode < 4.5) {
  vec3 an = abs(pN);
  vec2 lp = an.x > an.y && an.x > an.z ? vWPos.yz : (an.y > an.z ? vWPos.xz : vWPos.xy);
  // cell walls of a jittered 1/32 m lattice (cell ids wrapped at 1024 m: floating origin). It is computed, so the mesh
  // stays clean at any magnification; with distance the cells double (to 1/8 m) so a far fan is still a net, not a sheet.
  float nlv = clamp(ceil(log2(max(length(fwidth(lp)), 1e-5) * 64.0)), 0.0, 2.0), nF = 32.0 / exp2(nlv);
  vec2 nq = lp * nF, ni = floor(nq), nf = nq - ni;
  float n1 = 9.0, n2 = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(float(i), float(j));
    vec3 h = fract(mod(ni + o, 1024.0 * nF).xyx * vec3(0.1031, 0.103, 0.0973));
    h += dot(h, h.yzx + 33.33);
    vec2 r = o + 0.12 + 0.76 * fract((h.xx + h.yz) * h.zy) - nf;
    float d = dot(r, r);
    if (d < n1) { n2 = n1; n1 = d; } else if (d < n2) n2 = d;
  }
  float nfw = length(fwidth(lp)) * nF, wall = sqrt(n2) - sqrt(n1), thr = 0.2 + nfw * 0.35;
  if (wall > thr && nfw < 1.1) discard;
  diffuseColor.rgb *= 0.6 + 0.5 * (1.0 - smoothstep(0.0, thr, wall)); // darker cut edges: axes and branchlets
} else if (pMode > 0.5 && pMode < 2.5) {
  // kelp (1) and seagrass (2) blades carry epiphytes: pale bryozoan crusts and a fine dusting of diatoms, in patches
  float ep = smoothstep(0.64, 0.69, pA.b * 0.6 + pB.a * 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.46, 0.38) * (0.8 + 0.4 * pB.r), ep * 0.5);
  diffuseColor.rgb *= 0.9 + 0.2 * smoothstep(0.3, 0.7, pB.g);
}
`;

// thin vegetation glows when backlit by the sun
const EMISSIVE_SWAY = /* glsl */`
#include <emissivemap_fragment>
{
  vec3 vd = normalize(vWPos - cameraPosition);
  float tr = pow(max(dot(vd, uSunDir), 0.0), 3.0);
  float dB = max(0.0, uSurfaceY - vWPos.y);
  // kelp (style 1): sunlight through a blade glows warm amber-gold (the brown pigment passes red and yellow)
  vec3 trC = (pMode > 0.5 && pMode < 1.5) ? (0.1 + vec3(1.0, 0.8, 0.38) * pow(max(dot(vd, uSunDir), 0.0), 2.0) * 0.95) * 2.6 : vec3(0.1 + 0.6 * tr);
  totalEmissiveRadiance += diffuseColor.rgb * uSunColor * uSunScatter * exp(-uLightSigma * dB * 0.8) * skyVis(vWPos) * trC;
  // sea pens: soft green bioluminescent pulses at night
  if (pMode > 5.5 && pMode < 6.5) totalEmissiveRadiance += vec3(0.22, 0.95, 0.72) * uNight * (0.4 + 0.35 * sin(uTime * 1.3 + dot(vWPos.xz, vec2(0.6135923, 0.4908739))));
}
`;

// giant clams close as the camera approaches: mantle sinks, valve lips move in (merged meshes are in
// world-aligned chunk space, so the horizontal normal points out of the valve)
const CLAM_VERTEX = /* glsl */`
#include <begin_vertex>
if (aFx.y > 7.5 && aFx.y < 8.5 && aFx.x != 0.0) {
  vec3 wq = (modelMatrix * vec4(transformed, 1.0)).xyz;
  float c = 1.0 - smoothstep(2.6, 5.5, distance(wq, cameraPosition));
  if (aFx.x > 0.0) transformed.y -= c * aFx.x;
  else { vec2 hn = objectNormal.xz; float l = length(hn); if (l > 1e-3) transformed.xz -= hn / l * c * (-aFx.x); }
}
`;

function propMaterial(key, sway) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: sway ? 0.84 : 0.94, metalness: 0,
    side: sway ? THREE.DoubleSide : THREE.FrontSide,
  });
  return applyWater(m, {
    key,
    vertexHead: V_HEAD + (sway ? SWAY : ''),
    fragmentHead: F_HEAD + (sway ? '#if WQ >= 2\nvarying vec3 vDtP;\n#endif\n' : ''),
    patch(sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvFx = aFx;');
      if (sway) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', SWAY_PROJECT);
      else sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', CLAM_VERTEX);
      if (!sway) sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (vFx.y > 6.97 && vFx.y < 7.5) metalnessFactor = 0.85;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <color_fragment>', sway ? COLOR_COMMON + LATTICE + detailBlock(true) : COLOR_STATIC + detailBlock(false))
        .replace('#include <normal_fragment_maps>', sway ? NORMAL_BUMP + 'if (pMode > 1.5 && pMode < 2.5) normal = normalize(vNormal);' : NORMAL_BUMP)
        .replace('#include <emissivemap_fragment>', sway ? EMISSIVE_SWAY : EMISSIVE_STATIC);
      if (!sway) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', ROUGH_STATIC);
      // thin ribbons (kelp 1, grass 2) are translucent: the camera lamps light both faces. Grass keeps its
      // up-biased normal with no face flip, so a plain max(N.L, 0) left every blade leaning away black at night.
      if (sway) sh.fragmentShader = sh.fragmentShader.replace('float ndl = max(dot(normal, L), 0.0);',
        'float ndl = (pMode > 0.5 && pMode < 2.5) ? abs(dot(normal, L)) * 0.7 + 0.3 : max(dot(normal, L), 0.0);');
    },
  });
}

// Soft volumetric light shafts (additive). aFx.x = 0 at top .. 1 at bottom, aFx.y = phase.
function shaftMaterial() {
  const m = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
  });
  return applyWater(m, {
    key: 'props-shaft', additive: true, noLight: true,
    uniforms: { uShaftColor: { value: new THREE.Color(0.5, 0.78, 0.82) } },
    vertexHead: 'attribute vec2 aFx; varying vec2 vFx; varying vec3 vSN;',
    fragmentHead: 'varying vec2 vFx; varying vec3 vSN; uniform vec3 uShaftColor;',
    patch(sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\nvFx = aFx; vSN = normalize(mat3(modelMatrix) * normal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', /* glsl */`
        {
          vec3 vd = normalize(vWPos - cameraPosition);
          float edge = pow(abs(dot(vd, normalize(vSN))), 1.7);
          float al = vFx.x;
          float ends = smoothstep(0.0, 0.1, al) * (1.0 - smoothstep(0.45, 1.0, al));
          float st = texture2D(uNoiseTex, vec2((vWPos.x + vWPos.z) * 0.125 + vFx.y, al * 0.35 - uTime * 0.012)).r;
          float fl = 0.6 + 0.4 * sin(uTime * (0.35 + 0.2 * vFx.y) + vFx.y * 6.2831);
          float camF = smoothstep(2.5, 10.0, length(vWPos - cameraPosition));
          diffuseColor.rgb = uShaftColor * uSunColor * uSunScatter * edge * ends * fl * (0.25 + 1.4 * st * st) * camF * 0.55;
        }`);
    },
  });
}

// Billboard particles: rising vent smoke (alpha) or glow halos (additive).
// attributes: position = emitter, aCorner (vec2), aP = (phase, rate, rise height, size)
function billboardMaterial(halo, white = false) {
  const m = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, depthWrite: false,
    blending: halo ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide,
  });
  if (halo) m.defines = { HALO: 1 };
  else if (white) m.defines = { WHITE: 1 };
  return applyWater(m, {
    key: halo ? 'props-halo' : white ? 'props-plume-white' : 'props-plume', additive: halo, noLight: true,
    vertexHead: 'attribute vec2 aCorner; attribute vec4 aP; varying vec2 vC; varying float vT; varying float vPh; uniform float uTime;',
    fragmentHead: 'varying vec2 vC; varying float vT; varying float vPh;',
    patch(sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', /* glsl */`
        #ifdef HALO
          float t = 0.5;
          vec3 c = position;
          float sz = aP.w * (0.85 + 0.15 * sin(uTime * 1.3 + aP.x * 40.0));
        #else
          float t = fract(uTime * aP.y + aP.x);
          float hgt = t * aP.z;
          vec3 c = position;
          c.y += hgt;
          float sw = 0.25 + hgt * 0.1;
          c.x += sin(aP.x * 37.0 + hgt * 0.31 + uTime * 0.21) * sw + hgt * hgt * 0.006;
          c.z += cos(aP.x * 23.0 + hgt * 0.27 + uTime * 0.17) * sw;
          float sz = aP.w * (0.55 + 2.3 * sqrt(t));
        #endif
        vec4 mvPosition = modelViewMatrix * vec4(c, 1.0);
        float ang = aP.x * 50.0 + uTime * 0.25 * (fract(aP.x * 13.0) - 0.5);
        float cs = cos(ang), sn = sin(ang);
        mvPosition.xy += vec2(cs * aCorner.x - sn * aCorner.y, sn * aCorner.x + cs * aCorner.y) * sz;
        gl_Position = projectionMatrix * mvPosition;
        vC = aCorner; vT = t; vPh = aP.x;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', /* glsl */`
        {
          float r = length(vC);
          vec4 n = texture2D(uNoiseTex, vC * 0.3 + vec2(vPh * 7.0, vT * 0.5 + vPh));
          #ifdef HALO
            float a = pow(max(0.0, 1.0 - r), 2.4);
            diffuseColor.rgb = vec3(1.0, 0.3, 0.06) * a * (0.55 + 0.6 * n.r) * 0.45;
          #else
            float puff = 1.0 - smoothstep(0.2, 1.0, r + (n.r - 0.5) * 0.8);
            float life = smoothstep(0.0, 0.06, vT) * (1.0 - smoothstep(0.5, 1.0, vT));
            float camF = smoothstep(1.5, 6.0, length(vWPos - cameraPosition));
            diffuseColor.a = puff * life * camF * (0.4 + 0.35 * n.g);
            #ifdef WHITE
              // white smoker: cooler fluid, milky barite / anhydrite / silica particles, no hot glow
              diffuseColor.a *= 0.75;
              vec3 smoke = mix(vec3(0.17, 0.18, 0.18), vec3(0.36, 0.37, 0.35), n.b);
            #else
              vec3 smoke = mix(vec3(0.012, 0.011, 0.01), vec3(0.05, 0.045, 0.04), n.b);
              smoke += vec3(1.0, 0.4, 0.1) * (1.0 - smoothstep(0.0, 0.1, vT)) * 0.5;
            #endif
            diffuseColor.rgb = smoke;
          #endif
        }`);
    },
  });
}

export function initMaterials() {
  if (MAT.static) return MAT;
  MAT.static = propMaterial('props-static', false);
  MAT.sway = propMaterial('props-sway', true);
  MAT.shaft = shaftMaterial();
  MAT.plume = billboardMaterial(false);
  MAT.plumeWhite = billboardMaterial(false, true);
  MAT.halo = billboardMaterial(true);
  return MAT;
}

// Build a billboard particle mesh from emitters [{x,y,z, n, rise, size, speed}] (chunk-local coords)
export function billboardMesh(emitters, material, rng) {
  let total = 0;
  for (const e of emitters) total += e.n;
  if (!total) return null;
  const pos = new Float32Array(total * 12), cor = new Float32Array(total * 8), ap = new Float32Array(total * 16);
  const idx = new Uint16Array(total * 6);
  const C = [-1, -1, 1, -1, 1, 1, -1, 1];
  let q = 0;
  for (const e of emitters) for (let k = 0; k < e.n; k++, q++) {
    const ph = (k + rng()) / e.n;
    const rate = e.speed / Math.max(1, e.rise);
    for (let c = 0; c < 4; c++) {
      const v = q * 4 + c;
      pos[v * 3] = e.x + (rng() - 0.5) * 0.0; pos[v * 3 + 1] = e.y; pos[v * 3 + 2] = e.z;
      cor[v * 2] = C[c * 2]; cor[v * 2 + 1] = C[c * 2 + 1];
      ap[v * 4] = ph + e.phase; ap[v * 4 + 1] = rate * (0.85 + 0.3 * ((k * 7919) % 13) / 13); ap[v * 4 + 2] = e.rise; ap[v * 4 + 3] = e.size;
    }
    const b = q * 4, o = q * 6;
    idx[o] = b; idx[o + 1] = b + 1; idx[o + 2] = b + 2; idx[o + 3] = b; idx[o + 4] = b + 2; idx[o + 5] = b + 3;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aCorner', new THREE.BufferAttribute(cor, 2));
  g.setAttribute('aP', new THREE.BufferAttribute(ap, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.boundingSphere.radius += 40;
  const m = new THREE.Mesh(g, material);
  m.matrixAutoUpdate = false;
  m.renderOrder = 2;
  return m;
}
