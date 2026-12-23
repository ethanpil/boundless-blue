// Shared underwater look: global uniforms, procedural textures, and `applyWater`,
// which patches any MeshStandardMaterial (or Physical) with:
//   - depth-dependent sunlight extinction (reds die first)
//   - projected animated caustics with slight chromatic dispersion (no visible tiling)
//   - per-channel water absorption + in-scattering "fog" toward the water colour
//   - a near-field "video light" fill that brings back true colours close to the lens
//   - camera-mounted ROV lamps in the deep / at night
//
// Floating-origin note: the world group is rebased by multiples of 1024 m, so every
// world-space pattern here uses periods that divide 1024 to stay seamless.
import * as THREE from 'three';
import { noiseTextureData } from './noise.js';
import { detailTexture, DETAIL } from './detailtex.js';
import { SURF_GLSL } from './surfaces.js';

// Shader quality for every water-patched material: 0 low, 1 medium, 2 high, 3 ultra.
// quality.js sets it from the GPU tier before any material compiles; it is baked into the shaders as WQ.
let WQ = 1;
export function setWaterQuality(tier) { WQ = { low: 0, medium: 1, high: 2, ultra: 3 }[tier] ?? 1; }
export const waterQuality = () => WQ;

export const U = {
  uTime: { value: 0 },
  uSigma: { value: new THREE.Vector3(0.12, 0.04, 0.03) },      // view-path extinction per metre
  uLightSigma: { value: new THREE.Vector3(0.06, 0.025, 0.02) }, // sunlight-path extinction per metre
  uWaterDeep: { value: new THREE.Color(0x02304a) },  // colour looking down / horizon
  uWaterUp: { value: new THREE.Color(0x1b8fb5) },    // colour looking up
  uSunDir: { value: new THREE.Vector3(0.25, 0.9, -0.3).normalize() },
  uSunColor: { value: new THREE.Color(1, 0.97, 0.9) },
  uSunScatter: { value: 1 },
  uSurfaceY: { value: 0 },
  uCausticStr: { value: 1 },
  uAmbientScale: { value: 1 },
  uCaustics: { value: null },
  uNoiseTex: { value: null },
  uGlow: { value: 0 },          // 0..1 bioluminescence emphasis (deep / night)
  uLamp: { value: 0 },          // camera-mounted ROV lamps (deep / caves / night)
  uFill: { value: 0 },          // near-field white "video light" (set by post.js each frame)
  uCrGrade: { value: 0 },       // creature colour grade for sunlit water, 0..1 (main.js; 0 under the lamps and at night)
  uNight: { value: 0 },         // 0 = day, 1 = full night (moonlight); creatures/props may react
  uRain: { value: 0 },          // 0..1 rain falling on the surface (rings seen from below)
  uSurge: { value: 0 },         // 0..1 heavy swell (rougher surface, more sway)
  uCloud: { value: 0.3 },       // 0..1 cloud cover seen through Snell's window (set by conditions.js)
  uFloorCol: { value: new THREE.Color(0.3, 0.3, 0.25) }, // lit floor colour, for surface reflections
  uBounce: { value: new THREE.Color(0, 0, 0) }, // daylight the seabed sends back up, at the seabed (main.js), for the skins of animals
  uBedY: { value: -30 },      // height of the seabed under the camera's path (terrain.js)
  uFloorDist: { value: 5 },     // metres from the camera path down to the seabed (terrain.js), for surface reflections
  uCamPos: { value: new THREE.Vector3() },
  // Sky-visibility map (caves / ice): R = how much sunlight reaches this xz column.
  uSkyMap: { value: null },
  uSkyOrigin: { value: new THREE.Vector2(-1e5, -1e5) }, // render-space xz of texel (0,0)
  uSkySize: { value: 256 },
  uSkyActive: { value: 0 },
  uSurf: { value: null },   // scanned surfaces (surfaces.js), every tier
  uSurfH: { value: null },  // and their heights (high and ultra)
  // Close-up detail texture (detailtex.js), high and ultra only: set by applyWater at the first compile that needs it.
  uDetailTex: { value: null },
  uDetailK: { value: new THREE.Vector4(1, 1, 1, 1) },   // slope scale per layer
  // Colour grade of the zone around the camera (written by terrain.js, read by the post composite).
  uGrade: { value: new THREE.Vector4(1, 1, 0, 0) },        // saturation, contrast, white balance, vibrance
  uGradeLift: { value: new THREE.Vector3(0, 0, 0) },      // shadow tint (added, linear)
  uGradeGain: { value: new THREE.Vector3(1, 1, 1) },      // highlight tint (multiplied)
  uGrade2: { value: new THREE.Vector4(0, 0, 0, 0) },       // subject colour restoration, reserved
  // Cenote set pieces (props/x_halocline.js writes them every frame, in render space; all zero = none):
  uGas: { value: new THREE.Vector4(0, 0, 0, 1) },          // sulphide cloud: centre x, top y, centre z, radius
  uGasP: { value: new THREE.Vector3(0, 1, 0) },            // density per metre (0 = none), depth of its soft top, billow height
  uGasCol: { value: new THREE.Color(0.86, 0.85, 0.76) },     // its colour (times the light that reaches it)
  uHalo: { value: new THREE.Vector4(0, 1, 0, 0) },         // halocline: plane normal and offset (read by the post composite)
  uHaloK: { value: 0 },                                    // its strength (0 = none)
};

/**
 * Tiling breakup for tileable textures sampled in world space (anti-repetition).
 * Exported for props: every applyWater shader already includes it (WATER_PARS).
 *   float nrIndex(vec2 p)                 low-frequency index field at world xz p (period 128 m)
 *   vec4  nrTexK(sampler2D t, vec2 uv, float k)              uv = worldCoord / tilePeriod
 *   vec4  nrTexG(sampler2D t, vec2 uv, vec2 gx, vec2 gy, float k)   same, explicit uv gradients (use inside branches)
 *   vec4  nrTex(sampler2D t, vec2 p, float P)                world xz p, tile period P (m), own index
 *   vec4  nrTri(vec3 p, vec3 w, float P, float k)            triplanar uNoiseTex with breakup (w = blend weights)
 * Two copies of the texture, each transformed by one of the 8 lattice symmetries plus an offset chosen by
 * the integer part of the index field, are blended by its fractional part (contrast-aware, after Quilez).
 * Lattice symmetries and an index field of period 128 m keep the result seamless under the 1024 m rebase,
 * as long as P divides 1024.
 */
export const TILE_BREAKUP = /* glsl */`
float nrIndex(vec2 p) { return texture2D(uNoiseTex, p * 0.0078125 + vec2(0.37, 0.71)).r * 14.0; }
vec2 nrOff(float i) { return fract(vec2(0.7548777, 0.5698403) * i + 0.31); }
mat2 nrMat(float i) {
  float r = mod(i, 4.0);
  vec2 c = r < 1.0 ? vec2(1.0, 0.0) : r < 2.0 ? vec2(0.0, 1.0) : r < 3.0 ? vec2(-1.0, 0.0) : vec2(0.0, -1.0);
  float f = mod(floor(i * 0.25), 2.0) < 1.0 ? 1.0 : -1.0;
  return mat2(c.x, c.y, -c.y * f, c.x * f);
}
vec4 nrTexG(sampler2D t, vec2 uv, vec2 gx, vec2 gy, float k) {
  float i = floor(k), f = fract(k);
  mat2 A = nrMat(i), B = nrMat(i + 1.0);
  vec4 a = textureGrad(t, A * uv + nrOff(i), A * gx, A * gy);
  vec4 b = textureGrad(t, B * uv + nrOff(i + 1.0), B * gx, B * gy);
  return mix(a, b, smoothstep(0.2, 0.8, f - 0.1 * dot(a - b, vec4(1.0))));
}
vec4 nrTexK(sampler2D t, vec2 uv, float k) { return nrTexG(t, uv, dFdx(uv), dFdy(uv), k); }
vec4 nrTex(sampler2D t, vec2 p, float P) { return nrTexK(t, p / P, nrIndex(p)); }
vec4 nrTri(vec3 p, vec3 w, float P, float k) {
  vec3 dx = dFdx(p) / P, dy = dFdy(p) / P, q = p / P;
  vec4 c = vec4(0.0); float tw = 0.0;
  if (w.x > 0.03) { c += nrTexG(uNoiseTex, q.zy, dx.zy, dy.zy, k) * w.x; tw += w.x; }
  if (w.y > 0.03) { c += nrTexG(uNoiseTex, q.xz, dx.xz, dy.xz, k + 5.0) * w.y; tw += w.y; }
  if (w.z > 0.03) { c += nrTexG(uNoiseTex, q.xy, dx.xy, dy.xy, k + 9.0) * w.z; tw += w.z; }
  return c / max(tw, 1e-4);
}
`;

// Swell focusing: in the shallows the whole sunlit field brightens and dims (direct sun up to +-15% near the
// surface, about 1-2% of the frame on a reef floor at 10 m) as each swell passes over: a 68 m swell at ~9 s and a
// 28 m one, both wave vectors whole cycles per 1024 m, so the rebase cannot jump them. Gone below ~20 m and under
// a grey sky, where the light is diffuse. Needs uTime, uCloud, uSurge; xz in render space, dB = depth.
export const SWELL_GLSL = /* glsl */`
float swellFocus(vec2 xz, float dB) {
  float kS = (1.0 - smoothstep(4.0, 22.0, dB)) * (1.0 - 0.8 * uCloud) * (1.0 + 0.6 * uSurge);
  return 1.0 + kS * (0.1 * sin(dot(xz, vec2(0.0736311, 0.0552233)) - uTime * 0.7)
                   + 0.05 * sin(dot(xz, vec2(-0.1227185, 0.1902136)) - uTime * 1.3));
}
// Cloud shadows: under broken cloud (uCloud ~0.35-0.8; none in clear weather at 0.3, and full overcast is already
// a uniform dimming) large soft patches of shade sweep the shallows with the wind (5 m/s). Three waves of
// 120 / 99 / 75 m, whole cycles per 1024 m like the swell; the shade thins out with depth as diffuse light takes over.
float cloudShade(vec2 xz, float dB) {
  float k = smoothstep(0.32, 0.5, uCloud) * (1.0 - smoothstep(0.75, 0.95, uCloud)) * (1.0 - smoothstep(10.0, 45.0, dB));
  if (k < 0.001) return 1.0;
  vec2 q = xz - vec2(4.0, 3.0) * uTime;
  float f = (sin(dot(q, vec2(0.0490874, 0.0184078))) + sin(dot(q, vec2(-0.0306796, 0.0552233)) + 1.7)
           + 0.6 * sin(dot(q, vec2(0.0797670, -0.0245437)) + 4.1)) / 2.6;
  // 0.7 of the direct sun: the caustics fade inside a patch and the sand dims ~5-8% (direct sun is a minor part of
  // a reef frame at 8 m); at 0.4 the patch changed the frame by under 4%, too little to see as it crossed
  return 1.0 - 0.7 * k * smoothstep(-0.05, 0.4, f);
}
`;

// Close-up surface detail (high and ultra: WQ >= 2; nothing is declared below that). One fetch of the detail
// texture array (detailtex.js): layer 0 coral corallites, 1 rock grain and pits, 2 scales, 3 barnacles.
//   vec4 dtRead(vec2 uv, vec2 gx, vec2 gy, float layer)
//        uv in tiles, gx / gy its screen derivatives (explicit, so it can be read inside branches). Returns the
//        screen derivatives of the height (0..1 over the layer's relief) in xy, the height in z and the albedo
//        detail in w (mean 0.5). Multiply xy by the relief (in the units of the surface's bump) for a bump.
//   vec4 dtWorld(vec3 p, vec3 n, vec3 dpx, vec3 dpy, float P, float layer)
//        the same for a render-space surface point p with world normal n, projected on its dominant axis (one
//        fetch; the plane switch is dithered over about +-10 degrees). dpx / dpy are dFdx / dFdy of p, taken by the
//        caller in uniform control flow; P is the tile in metres and must divide 1024 (floating origin).
// Callers fade the result in near the camera and out by pixel footprint (mips flatten it too).
export const DETAIL_GLSL = /* glsl */`
#if WQ >= 2
uniform sampler2DArray uDetailTex;
uniform vec4 uDetailK;
vec4 dtRead(vec2 uv, vec2 gx, vec2 gy, float layer) {
  vec4 t = textureGrad(uDetailTex, vec3(uv, layer), gx, gy);
  vec2 s = (t.rg * 2.0 - 1.0) * uDetailK[int(layer + 0.5)];
  return vec4(dot(s, gx), dot(s, gy), t.b, t.a);
}
vec4 dtWorld(vec3 p, vec3 n, vec3 dpx, vec3 dpy, float P, float layer) {
  vec3 w = abs(n); w *= w; w *= w; w *= w;
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * (w.x + w.y + w.z);
  vec2 uv, gx, gy;
  if (ign < w.x) { uv = p.zy; gx = dpx.zy; gy = dpy.zy; }
  else if (ign < w.x + w.y) { uv = p.xz; gx = dpx.xz; gy = dpy.xz; }
  else { uv = p.xy; gx = dpx.xy; gy = dpy.xy; }
  float iP = 1.0 / P;
  return dtRead(uv * iP, gx * iP, gy * iP, layer);
}
#endif
`;

export const WATER_PARS = /* glsl */`
#ifndef WQ
#define WQ 1
#endif
uniform float uTime;
uniform vec3 uSigma;
uniform vec3 uLightSigma;
uniform vec3 uWaterDeep;
uniform vec3 uWaterUp;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunScatter;
uniform float uSurfaceY;
uniform float uCausticStr;
uniform float uAmbientScale;
uniform float uGlow;
uniform float uLamp;
uniform float uFill;
uniform float uNight;
uniform float uRain;
uniform float uSurge;
uniform float uCloud;
uniform vec3 uFloorCol;
uniform vec3 uBounce;
uniform float uBedY;
uniform float uFloorDist;
uniform sampler2D uCaustics;
uniform sampler2D uNoiseTex;
uniform sampler2D uSkyMap;
uniform vec2 uSkyOrigin;
uniform float uSkySize;
uniform float uSkyActive;
${TILE_BREAKUP}
${SWELL_GLSL}
${DETAIL_GLSL}
${SURF_GLSL}
float skyVis(vec3 wp) {
  if (uSkyActive < 0.5) return 1.0;
  vec2 p = wp.xz - uSunDir.xz / max(uSunDir.y, 0.35) * (wp.y - uSurfaceY) * 0.5;
  vec2 uv = (p - uSkyOrigin) / uSkySize;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
  return texture2D(uSkyMap, uv).r;
}

vec3 waterColor(vec3 dir) {
  float y = dir.y;
  vec3 c = uWaterDeep * (0.45 + 0.55 * smoothstep(-0.9, 0.05, y));
  c = mix(c, uWaterUp, pow(smoothstep(-0.05, 1.0, y), 1.6));
  float s = max(dot(dir, uSunDir), 0.0);
  c += uSunColor * uSunScatter * (0.05 * pow(s, 5.0) + 0.22 * pow(s, 36.0));
  return c;
}

// Caustic network projected along the sun direction. Two layers (8 m, and 10.24 m rotated by atan(3/4) so
// that both still tile over 1024 m) are domain-warped and blended by a low-frequency field, so the pattern
// never visibly repeats. The texture holds a fine, fast network (R) and a coarse, slower one (G): the fine
// filaments rule the shallows and hand over to the coarse network with depth, which also blurs (mip bias).
// A third tap of the broad bands (B, 21.3 m) adds the large-scale swell focusing on top.
vec3 causticRGB(vec3 wp) {
  vec2 p = wp.xz - uSunDir.xz / max(uSunDir.y, 0.35) * (wp.y - uSurfaceY);
  float dB = max(0.0, uSurfaceY - wp.y);
  float lb = clamp(dB * 0.045 - 0.25, 0.0, 1.6);                // mip bias: deeper caustics are softer
  float kD = smoothstep(6.0, 28.0, dB);
  vec2 sel = vec2(3.8 - 3.8 * kD, 2.6 * kD);                      // fine -> coarse, at about the same mean
#if WQ == 1
  vec2 gpx = dFdx(p), gpy = dFdy(p);
  vec4 lf = textureGrad(uNoiseTex, p * 0.0078125, gpx * 0.0078125, gpy * 0.0078125);
#else
  vec4 lf = texture2D(uNoiseTex, p * 0.0078125);
#endif
  vec2 w = (lf.rg - 0.5) * 1.8;
  vec2 uv = p * 0.125 + w;
  vec2 d = vec2(0.0012, 0.0);  // dispersion: about 1 cm between the red and blue images, a hint of colour on the lines
#if WQ == 0
  vec3 c = vec3(dot(texture2D(uCaustics, uv).rg, sel));   // low: one tap, no dispersion (invisible at low res)
#elif WQ == 1
  // medium: the two crossed nets without the 1 cm of dispersion, two taps instead of six
  float blur = exp2(lb), kB = smoothstep(0.38, 0.62, lf.b);
  vec2 uv2 = mat2(0.8, 0.6, -0.6, 0.8) * p * 0.09765625 - w.yx;
  vec2 gx = dFdx(uv) * blur, gy = dFdy(uv) * blur, hx = dFdx(uv2) * blur, hy = dFdy(uv2) * blur;
  float c1 = 0.0;
  if (kB < 0.999) c1 += dot(textureGrad(uCaustics, uv, gx, gy).rg, sel) * (1.0 - kB);
  if (kB > 0.001) c1 += dot(textureGrad(uCaustics, uv2, hx, hy).rg, sel) * kB;
  vec3 c = vec3(c1);
#else
  float blur = exp2(lb);
  vec2 gx = dFdx(uv) * blur, gy = dFdy(uv) * blur;
  vec3 c = vec3(dot(textureGrad(uCaustics, uv + d, gx, gy).rg, sel), dot(textureGrad(uCaustics, uv, gx, gy).rg, sel),
                dot(textureGrad(uCaustics, uv - d, gx, gy).rg, sel));
  vec2 uv2 = mat2(0.8, 0.6, -0.6, 0.8) * p * 0.09765625 - w.yx;
  vec2 hx = dFdx(uv2) * blur, hy = dFdy(uv2) * blur;
  float kB = smoothstep(0.38, 0.62, lf.b);
  if (kB > 0.001) {
    vec3 c2 = vec3(dot(textureGrad(uCaustics, uv2 + d, hx, hy).rg, sel), dot(textureGrad(uCaustics, uv2, hx, hy).rg, sel),
                   dot(textureGrad(uCaustics, uv2 - d, hx, hy).rg, sel));
    c = mix(c, c2, kB);
  }
#endif
  c *= 0.4 + 0.5 * c;   // crisper filaments: bright cores, darker cells
  // A shoulder on the cores: at midday in the shallows the brightest ran to many times the lit level, so every
  // near surface was crossed by white-hot lines with red and blue fringes that hid its shape and colour. Ordinary
  // lines keep about their level (c = 1 -> 0.93), bright ones lose a quarter, the rare peaks about half; the
  // fringes keep 45 % of their colour (at 60 % a surface a metre from the lens still showed rainbow bars).
  c = c * 1.08 / (1.0 + 0.16 * c);
  c = mix(vec3(dot(c, vec3(0.3333))), c, 0.45);
  // under cloud the sky light is diffuse and the network washes out; in crystal water it is at its sharpest
  c = mix(vec3(0.5), c, clamp(1.2 - 0.85 * uCloud, 0.3, 1.15));
  float m = texture2D(uCaustics, p / 21.333333 + vec2(0.37, 0.61), 2.0).b;
  return c * (0.25 + 0.75 * m) * (0.8 + 0.4 * lf.a);
}

// Phone GPUs (mediump maths, half-float targets) can turn a lighting term into NaN or Inf; one such pixel showed
// as a black block with a bloom halo. Drop it (the water colour shows through the fog) and stay far inside
// half-float range (65504). Comparisons are false for NaN, so the test also catches it.
vec3 finiteCol(vec3 c) {
  bool ok = c.r < 1e4 && c.g < 1e4 && c.b < 1e4 && c.r > -1e4 && c.g > -1e4 && c.b > -1e4;
  return ok ? clamp(c, 0.0, 256.0) : vec3(0.0);
}

// A gas cloud lying on a chamber floor (the cenote's hydrogen sulphide, props/x_halocline.js): everything below
// uGas.y within uGas.w of (uGas.x, uGas.z). The part of the view ray inside it is found analytically, so the cloud
// has no surface: it thins out where rock, branches or animals come up through it and at its billowing top
// (uNoiseTex over 32 m and 16 m, drifting; both divide 1024). Lit by the water's glow, the skylight (sky map) and
// the lamps. Costs nothing while uGasP.x is 0.
uniform vec4 uGas;
uniform vec3 uGasP;
uniform vec3 uGasCol;
uniform vec4 uHalo;    // the cenote's halocline (plane, render space), read by the post composite
uniform float uHaloK;
vec3 gasCloud(vec3 col, vec3 wp, vec3 toP, float d) {
  float yc = cameraPosition.y, yp = wp.y, top = uGas.y;
  if (min(yc, yp) > top + uGasP.z) return col;
  vec3 E = cameraPosition + toP * (yc > top ? clamp((yc - top) / max(yc - yp, 1e-4), 0.0, 1.0) : 0.0);
  float tt = uTime * 0.0078125;
  float n1 = texture2D(uNoiseTex, E.xz * 0.03125 + vec2(tt, tt * 0.5)).r, n2 = texture2D(uNoiseTex, E.xz * 0.0625 - vec2(tt * 2.0, tt)).g;
  top += uGasP.z * (n1 * 1.5 + n2 * 0.7 - 1.1);
  float lo = min(yc, yp);
  if (lo > top) return col;
  float ta = yc > top ? clamp((yc - top) / max(yc - yp, 1e-4), 0.0, 1.0) : 0.0;
  float tb = yp > top ? clamp((top - yc) / max(yp - yc, 1e-4), 0.0, 1.0) : 1.0;
  vec3 M = cameraPosition + toP * (0.5 * (ta + tb));
  float rad = 1.0 - smoothstep(uGas.w * 0.7, uGas.w, length(M.xz - uGas.xz));
  float od = uGasP.x * max(0.0, tb - ta) * d * rad * clamp((top - lo) / (2.0 * uGasP.y), 0.0, 1.0) * (0.5 + 1.0 * n2);
  float a = 1.0 - exp(-od);
  if (a < 0.003) return col;
  vec3 En = cameraPosition + toP * ta;
  vec3 lit = mix(uWaterUp, vec3(dot(uWaterUp, vec3(0.3, 0.5, 0.2))), 0.7) * 0.5 + uSunColor * (skyVis(En) * 0.5) * exp(-uLightSigma * max(0.0, uSurfaceY - En.y));
  // billows: puffs and hollows on its top (the same two reads), finer ones on medium and up
  float puff = n1 * 0.62 + n2 * 0.38;
#if WQ > 0
  puff = puff * 0.8 + 0.2 * texture2D(uNoiseTex, En.xz * 0.25 + vec2(-tt, tt * 1.5) * 2.0).b;
#endif
  lit *= 0.5 + 1.0 * smoothstep(0.2, 0.8, puff);
  if (uLamp > 0.001) {
    float de = max(0.3, ta * d);
    float cone = smoothstep(0.55, 0.95, dot(toP / max(d, 1e-4), -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])));
    lit += vec3(1.0, 0.94, 0.85) * (uLamp * 0.8 * cone / (1.0 + 0.02 * de * de) * (de * de / (de * de + 5.0))) * exp(-uSigma * de);
  }
  return mix(col, uGasCol * lit, a);
}

vec3 waterFog(vec3 col, vec3 wp) {
  col = finiteCol(col);
  vec3 toP = wp - cameraPosition;
  float d = length(toP);
  if (uGasP.x > 0.0) col = gasCloud(col, wp, toP, d);
  vec3 T = exp(-uSigma * d);
  return col * T + waterColor(toP / max(d, 1e-4)) * (1.0 - T);
}
`;

const VERT_HEAD = /* glsl */`
varying vec3 vWPos;
`;
const FRAG_HEAD = /* glsl */`
varying vec3 vWPos;
${WATER_PARS}
`;

const LIGHT_PATCH = /* glsl */`
#include <lights_fragment_end>
{
  vec3 wN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  float dB = max(0.0, uSurfaceY - vWPos.y);
  float sky = skyVis(vWPos);
  vec3 Tl = exp(-uLightSigma * dB) * sky;
  Tl *= swellFocus(vWPos.xz, dB) * cloudShade(vWPos.xz, dB);   // the swell focusing and defocusing the sun (SWELL_GLSL)
  vec3 ca = vec3(0.0);
  float caK = uCausticStr * smoothstep(-0.1, 0.8, wN.y) * exp(-dB * 0.035);
  if (uCausticStr > 0.001) {
#if WQ == 1
    if (caK > 0.004)   // (faces turned away from the light: medium's reads carry their own gradients)
#endif
    ca = causticRGB(vWPos) * caK;
  }
#ifdef UW_CA_K
  ca *= UW_CA_K;   // the material's own micro-relief breaks the caustic net up (pits and grain shade it)
#endif
  reflectedLight.directDiffuse *= Tl * (0.6 + 1.25 * ca);   // (0.45 + 2.0 ca: the net outshone the surface it fell on)
#ifdef UW_MATTE
  // Under water a wet stone, sand grain or coral reflects far less than the same surface in air: against water
  // (n 1.33) rock and tissue (n ~1.5) have a Fresnel F0 of about 0.005, not the 0.04 three assumes for air, so the
  // broad sheen that made scenery look like plastic is mostly gone (metals keep theirs). Caustics are focused
  // sunlight landing on the surface: they brighten the diffuse term, and the sheen only a little.
  // (sunlit scenery was lit too dimly against the water behind it: a reef at noon read as dusk)
  reflectedLight.directDiffuse *= 1.25; reflectedLight.indirectDiffuse *= 1.45;
  float uwF = mix(0.22, 1.0, metalnessFactor);
  reflectedLight.directSpecular *= Tl * (0.6 + 0.4 * ca) * uwF;
#else
  reflectedLight.directSpecular *= Tl * (0.6 + 1.5 * ca);
#endif
#ifdef UW_SKIN
  // An animal hangs in glowing water, so its ambient light is the water's own radiance averaged over the hemisphere
  // its skin faces (the hemisphere light gave about a third of that: a white beluga came out at half the brightness of
  // the water beside it, and every belly was near black). From below comes the daylight that pale sand and coral
  // send back up, tinted by them and fading with the height over the seabed.
  {
    float up = max(wN.y, 0.0), dn = max(-wN.y, 0.0);
    vec3 amb = uWaterDeep * (0.5 - 0.14 * up - 0.16 * dn) + uWaterUp * (0.13 + 0.36 * up - 0.11 * dn);
    vec3 bn = uBounce * exp(-uLightSigma * (1.4 * max(vWPos.y - uBedY, 0.0))) * (0.3 - 0.45 * wN.y + 0.15 * wN.y * wN.y) * sky;
    reflectedLight.indirectDiffuse = material.diffuseColor * (amb * mix(0.35, 1.0, sky) + bn);
  }
  reflectedLight.directDiffuse *= 1.15;
#else
  reflectedLight.indirectDiffuse *= mix(Tl, vec3(1.0), 0.45) * uAmbientScale * mix(0.4, 1.0, sky);
#endif
  reflectedLight.indirectSpecular *= Tl * 0.5;
  vec3 wV = normalize(vViewPosition);
  if (uLamp > 0.001) {
    // two lamps either side of the camera, aimed forward (view space): a bright core and a soft skirt
    for (int k = 0; k < 2; k++) {
      vec3 lp = vec3(k == 0 ? -0.8 : 0.8, -0.3, 0.0);
      vec3 toL = lp + vViewPosition;
      float d = length(toL);
      vec3 L = toL / d;
      float ca2 = dot(-L, normalize(vec3(-lp.x * 0.04, 0.02, -1.0)));
      float cone = smoothstep(0.6, 0.92, ca2) * 0.75 + smoothstep(0.88, 0.99, ca2) * 0.5;
      float ndl = max(dot(normal, L), 0.0);
      vec3 irr = vec3(1.0, 0.94, 0.85) * uLamp * 14.0 * cone * ndl * exp(-uSigma * d) / (1.0 + 0.02 * d * d)   // (0.04: nothing past 8 m showed)
        * (d * d / (d * d + 5.0)); // near-field shoulder: close surfaces don't blow out to white
      reflectedLight.directDiffuse += irr * BRDF_Lambert(material.diffuseColor);
#ifdef UW_MATTE
      // lamp highlight from the surface's own roughness (Blinn-Phong with the GGX-equivalent exponent and its
      // normalisation), at the underwater Fresnel: rough rock and sand stay matte under the lamps, metal still glints
      float r4 = material.roughness * material.roughness; r4 *= r4;
      float shn = max(2.0 / max(r4, 0.002) - 2.0, 1.0);
      reflectedLight.directSpecular += irr * mix(0.012, 0.35, metalnessFactor) * (shn + 8.0) * 0.0397887
        * pow(max(dot(normal, normalize(L + wV)), 0.0), shn);
#else
      reflectedLight.directSpecular += irr * 0.08 * pow(max(dot(normal, normalize(L + wV)), 0.0), 40.0);
#endif
    }
  }
  if (uFill > 0.001) {
    // wide, soft white fill from just above the lens (a diver's video light): true colours return up close
    float fd = length(vViewPosition);
    vec3 fL = normalize(vec3(0.0, 0.4, 0.0) + vViewPosition);
    float fn = max(dot(normal, fL), 0.0) * 0.75 + 0.25;
    vec3 fI = vec3(1.0, 0.95, 0.88) * uFill * fn * exp(-uSigma * fd * 1.6) / (1.0 + 0.06 * fd * fd);
    reflectedLight.directDiffuse += fI * BRDF_Lambert(material.diffuseColor);
  }
}
`;

/**
 * Patch a MeshStandardMaterial / MeshPhysicalMaterial / MeshLambertMaterial-like
 * material with the underwater look.
 * opts.key       REQUIRED unique string per distinct shader variant (program cache key)
 * opts.uniforms  extra uniforms merged in
 * opts.vertexHead / opts.fragmentHead  GLSL injected after <common>
 * opts.patch(shader)  further string replacements (runs after the water patch)
 * opts.additive  true for additive/glow materials (fog only attenuates, no in-scatter)
 * opts.noLight   true to skip the lighting/caustic patch (e.g. MeshBasicMaterial)
 * opts.matte     underwater Fresnel and roughness-true lamp highlights (UW_MATTE); default: every standard
 *                material except the creature skins (keys 'creature...' / 'farschool')
 * The shader quality level is available to patches as the macro WQ (0 low .. 3 ultra).
 */
export function applyWater(material, opts = {}) {
  if (!opts.key) throw new Error('applyWater: opts.key required');
  material.onBeforeCompile = (shader) => {
    if (WQ >= 2 && !U.uDetailTex.value) { U.uDetailTex.value = detailTexture(); U.uDetailK.value.fromArray(DETAIL.K); }
    Object.assign(shader.uniforms, U, opts.uniforms || {});
    const def = '#define WQ ' + WQ + '\n';
    // scenery is matte under water (see UW_MATTE in LIGHT_PATCH); creatures keep their own skin sheen
    const skin = /^(creature|farschool)/.test(opts.key);
    const matte = material.isMeshStandardMaterial && (opts.matte ?? !skin);
    shader.vertexShader = def + shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_HEAD + (opts.vertexHead || ''))
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (mvPosition.xyz - viewMatrix[3].xyz) * mat3(viewMatrix);');
    let fs = def + (matte ? '#define UW_MATTE\n' : '') + (skin ? '#define UW_SKIN\n' : '') + shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_HEAD + (opts.fragmentHead || ''));
    if (!opts.noLight) fs = fs.replace('#include <lights_fragment_end>', LIGHT_PATCH);
    const fog = opts.additive
      ? `{ float d_ = length(vWPos - cameraPosition); outgoingLight = finiteCol(outgoingLight) * exp(-uSigma * d_); }`
      : `outgoingLight = waterFog(outgoingLight, vWPos);`;
    // (animals mark themselves in the scene's alpha: the temporal pass of post.js keeps little history where they swim)
    const mark = /^(creature|farschool|sur)/.test(opts.key) && !material.transparent ? '\n#if WQ >= 1\ngl_FragColor.a = 0.0;\n#endif' : '';
    fs = fs.replace('#include <opaque_fragment>', fog + '\n#include <opaque_fragment>' + mark);
    shader.fragmentShader = fs;
    if (opts.patch) opts.patch(shader);
    material.userData.shader = shader;
  };
  material.customProgramCacheKey = () => 'water:' + opts.key;
  return material;
}

// ---------- Procedural tileable noise texture (RGBA: 3 fbm + ridged) ----------
// The pixels come from noiseTextureData (noise.js); pass `data` when they are made elsewhere (the world worker).
export function makeNoiseTexture(size = 256, data = noiseTextureData(size)) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  // sharper seabed detail at grazing angles on GPUs that can afford it (three clamps to the device maximum)
  tex.anisotropy = [1, 2, 8, 16][WQ] || 1;
  tex.needsUpdate = true;
  return tex;
}

// ---------- Animated tileable caustics rendered to a small target each frame ----------
export class Caustics {
  constructor(size = 512) {
    this.rt = new THREE.WebGLRenderTarget(size, size, {
      type: THREE.UnsignedByteType, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false,
    });
    this.mat = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        varying vec2 vUv; uniform float t;
        vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
        float edge(vec2 uv, float N, float tt, float jit){
          vec2 p = uv * N, ip = floor(p), fp = fract(p);
          float f1 = 8.0, f2 = 8.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = h2(mod(ip + g, N) + N * 13.0);
            o = 0.5 + jit * sin(tt * (0.5 + o.yx * 0.6) + 6.2831 * o);
            vec2 r = g + o - fp; float d = dot(r, r);
            if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
          }
          return sqrt(f2) - sqrt(f1);
        }
        // R: fine, fast filaments (9 cells per tile) brightened along the coarse network: shallow caustics.
        // G: the coarse network alone (4 cells, slower): deeper water, where the focus spreads out.
        // B: the coarse network blurred into broad bands: the light-shaft mask.
        // Lines fall off as 1/distance (a caustic fold): crisp cores with a soft skirt.
        void main(){
          vec2 uv = vUv;
          vec2 w = vec2(sin(6.2831853 * 2.0 * uv.y + t * 0.5), sin(6.2831853 * 2.0 * uv.x + t * 0.43)) * 0.06
            + vec2(sin(6.2831853 * 5.0 * uv.y - t * 0.7), sin(6.2831853 * 4.0 * uv.x + t * 0.6)) * 0.015;
          float e2 = edge(uv - w * 0.8 + 0.5, 4.0, t * 0.6, 0.34);
          float e1 = edge(uv + w * 0.7, 9.0, t * 1.5, 0.4);
          float f = 0.07 / (e1 + 0.07); f *= f;
          float b = 0.05 / (e2 + 0.05);
          float R = f * (0.25 + 0.12 / (e2 + 0.12)) + 0.25 * b * b;
          float G = pow(0.06 / (e2 + 0.06), 1.6);
          float B = 1.0 - smoothstep(0.0, 0.55, e2); B *= B;
          gl_FragColor = vec4(R, G, B, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.scene = new THREE.Scene();
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    q.frustumCulled = false;
    this.scene.add(q);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    U.uCaustics.value = this.rt.texture;
  }
  update(renderer, time) {
    this.mat.uniforms.t.value = time;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.rt);
    renderer.render(this.scene, this.cam);
    renderer.setRenderTarget(prev);
  }
}
