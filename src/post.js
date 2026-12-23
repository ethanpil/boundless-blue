// Post pipeline: HDR scene -> low-res volumetric light shafts -> SSAO (medium+) -> dual-filter bloom -> composite
// (high and ultra: contact shadows with the AO, and a temporal pass that averages jittered frames, see taaMat; AO, focus pull + turbidity softening, white balance against the water cast, contrast, tone mapping, per-zone and
// time-of-day grade, mesopic night vision, vignette, chromatic aberration or FXAA, grain).
// Features (MSAA, shaft steps, AO samples, bloom resolution) can change at runtime (quality.js) without recompiling.
import * as THREE from 'three';
import { U, WATER_PARS, waterQuality } from './water.js';
import { registerPost } from './quality.js';

const QUAD_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const MAX_SHAFT_STEPS = 48, MAX_AO = 16;
// Sub-pixel offsets of the temporal pass, in pixels (Halton 2, 3)
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const JITTER = Array.from({ length: 8 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

// v = luminance-normalised gains that partly neutralise a colour cast (r, g, b relative to its luminance)
const wbF = (x, e) => Math.min(4, Math.max(0.08, x)) ** -e;
function wbGain(v, r, g, b, e) {
  v.set(wbF(r, e), wbF(g, e), wbF(b, e));
  v.multiplyScalar(1 / (0.2126 * v.x + 0.7152 * v.y + 0.0722 * v.z));
}

function rt(w, h, opts = {}) {
  return new THREE.WebGLRenderTarget(w, h, Object.assign({
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, generateMipmaps: false,
  }, opts));
}

export class Post {
  constructor(renderer, scene, camera, opts = {}) {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    this.opts = Object.assign({ msaa: 4, shaftDiv: 2, shaftSteps: 24, ao: false, fxaa: false, aoSamples: 12, bloomStart: 0, sharpen: 1, taa: false }, opts);
    this.params = { shafts: 1, depth: 10, exposure: 1, softStart: 12, softEnd: 70, focus: 12, aperture: 1.8, night: 0, originZ: 0 };
    this.sun = opts.sun || null; // the shadow-casting light: the shafts stop where it is blocked
    this.bloomStart = this.opts.bloomStart;
    this.aoTarget = this.opts.ao ? 1 : 0; this.aoAmt = this.aoTarget;
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    const WQ = { WQ: waterQuality() };

    this.shaftMat = new THREE.ShaderMaterial({
      uniforms: Object.assign({}, U, {
        tDepth: { value: null }, tHist: { value: null }, uHist: { value: 0 }, uReproj: { value: new THREE.Matrix4() }, tSunMap: { value: null }, uSunK: { value: 0 }, uSunMat: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
        uCamR: { value: new THREE.Vector3() }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uStrength: { value: 1 }, uFrame: { value: 0 },
        uSteps: { value: this.opts.shaftSteps },
      }),
      defines: Object.assign({ MAX_STEPS: MAX_SHAFT_STEPS }, WQ, this.sun ? { SUN_MAP: 1 } : {}),
      vertexShader: QUAD_VERT,
      fragmentShader: /* glsl */`
        varying vec2 vUv;
        uniform sampler2D tDepth, tHist;
        uniform float uHist;
        uniform mat4 uProjInv, uCamWorld, uReproj;
#ifdef SUN_MAP
        uniform highp sampler2DShadow tSunMap;
        uniform float uSunK; // 1, or less while the controller fades the shadows (at 0 the map is no longer drawn)
        uniform mat4 uSunMat;
#endif
        uniform vec3 uCamR;
        uniform float uStrength, uFrame;
        uniform int uSteps;
        ${WATER_PARS}
        float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        void main() {
          float z = texture2D(tDepth, vUv).x;
          vec4 vp = uProjInv * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
          vp.xyz /= vp.w;
          vec3 dir = normalize((uCamWorld * vec4(vp.xyz, 0.0)).xyz);
          float dist = z >= 0.99999 ? 75.0 : min(length(vp.xyz), 110.0);
          // march only the near 40 m, where single beams can still be told apart (finer steps: 2.5 m on low),
          // and add the farther stretch as an even glow (the beams' mean)
          float far = max(dist - 40.0, 0.0);
          dist -= far;
          float stepL = dist / float(uSteps);
          float j = hash(vec3(gl_FragCoord.xy, uFrame));
          vec3 acc = vec3(0.0);
          float cosT = dot(dir, uSunDir);
          float g = 0.55;
          float phase = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosT, 1.5) * 0.3 + 0.04;
          // beam contrast: crisp under a clear sky, gone under overcast (diffuse light casts no beams), and
          // stronger when a low sun (dawn, dusk) slants them across the view
          float beamK = 6.0 * clamp(1.2 - 0.95 * uCloud, 0.15, 1.15) * (1.0 + 1.2 * (1.0 - uSunDir.y));
          for (int i = 0; i < MAX_STEPS; i++) {
            if (i >= uSteps) break;
            float t = (float(i) + j) * stepL;
            vec3 p = uCamR + dir * t;
            float dB = uSurfaceY - p.y;
            if (dB < 0.0) break;
            vec2 q = p.xz - uSunDir.xz / max(uSunDir.y, 0.35) * (p.y - uSurfaceY);
            // beams: the caustics' broad focusing bands (B, 16 m tile), distinct just under the surface and
            // spreading into an even glow with depth (0.27 is the mean of B cubed)
            // explicit LOD: the jittered march makes screen derivatives meaningless (they picked the 1x1 mip)
            float b = textureLod(uCaustics, q / 16.0, 1.5).b;
#if WQ > 0
            b *= 0.55 + 0.9 * textureLod(uCaustics, q / 42.666667 + vec2(0.37, 0.61), 3.0).b;
#endif
#if WQ >= 3
            // ultra: finer rays within the broad ones close to the lens and near the surface (another tile, the same mean)
            float b2 = textureLod(uCaustics, q / 5.3333333 + vec2(0.13, 0.47), 0.5).b;
            b = mix(b, b2, 0.45 * exp(-t * 0.09 - dB * 0.05));
#endif
            // A ray crossing many beams averages them out, so their contrast is weighted toward the near
            // metres, where single beams are large on screen; the far water keeps the mean (in-scatter glow).
            float sh = max(1.0 + (b * b * b * 3.7 - 1.0) * exp(-dB * 0.045) * beamK * exp(-t * 0.1), 0.0) * 0.03 + 0.005;
#ifdef SUN_MAP
            // a beam stops at whatever stands in it: rays fan out round hulls, rigs, whales and coral heads
            vec3 sc = (uSunMat * vec4(p, 1.0)).xyz;
            if (sc.x > 0.0 && sc.y > 0.0 && sc.x < 1.0 && sc.y < 1.0 && sc.z < 1.0) sh *= 1.0 - 0.8 * uSunK * (1.0 - texture(tSunMap, vec3(sc.xy, sc.z - 0.0008)));
#endif
            vec3 Tl = exp(-uLightSigma * dB);
            acc += sh * Tl * exp(-uSigma * t) * skyVis(p) * stepL;
          }
          if (far > 0.0) {
            vec3 p = uCamR + dir * (dist + 0.5 * far);
            float dB = uSurfaceY - p.y;
            if (dB > 0.0) acc += 0.035 * exp(-uLightSigma * dB) * skyVis(p)
              * (exp(-uSigma * dist) - exp(-uSigma * (dist + far))) / max(uSigma, vec3(1e-4));
          }
          // clear water carries distinct beams; in murk they melt into the haze (and the in-scatter already glows)
          vec3 cur = acc * uSunColor * phase * uStrength * (0.17 + 0.12 * (1.0 - smoothstep(0.03, 0.08, uSigma.y)));
          cur *= cloudShade(uCamR.xz, uSurfaceY - uCamR.y);   // the beams go out under a cloud shadow overhead
          if (uLamp > 0.001) {
            // Lamp backscatter, as in ROV footage: the particles in each of the two beams (the same lamps,
            // cones and falloff as the surface lighting in water.js) light up, so two soft wedges of glow rise
            // from the lower corners and meet ahead. Brighter in murkier water (more particles to scatter);
            // samples crowd toward the lens, where the beams are widest on screen.
            vec3 dV = normalize(vp.xyz);
            float sg = dot(uSigma, vec3(0.33));
            float L = 0.0;
            float ld = min(dist, 40.0);
#if WQ == 0
            const int LN = 4;   // low: 2 beams x 4 samples, the cost of the old single-cone march (jitter + history fill in)
#else
            const int LN = 8;
#endif
            for (int i = 0; i < LN; i++) {
              float u = (float(i) + j) / float(LN);
              float t = ld * u * u + 0.2, st = ld * 2.0 * u / float(LN) + 0.01;
              for (int k = 0; k < 2; k++) {
                vec3 lp = vec3(k == 0 ? -0.8 : 0.8, -0.3, 0.0);
                vec3 toS = dV * t - lp;
                float dl = length(toS);
                float ca2 = dot(toS / dl, normalize(vec3(-lp.x * 0.04, 0.02, -1.0)));
                float cone = smoothstep(0.6, 0.92, ca2) * 0.75 + smoothstep(0.88, 0.99, ca2) * 0.5;
                L += cone * exp(-sg * (dl + t)) / (1.0 + 0.04 * dl * dl) * (dl * dl / (dl * dl + 1.0)) * st;
              }
            }
            cur += vec3(0.0009, 0.0016, 0.0018) * L * uLamp * clamp(0.5 * (uSigma.g + uSigma.b) / 0.035, 0.7, 1.5);
          }
          // the last frames' shafts, looked up where this piece of water was on screen then (at 12 m, or at the
          // surface behind it if nearer), so they do not smear when the view turns
          vec4 hp = uReproj * vec4(uCamR + dir * min(dist + far, 12.0), 1.0);
          vec2 hu = hp.xy / hp.w * 0.5 + 0.5;
          bool in_ = hp.w > 0.0 && hu.x > 0.0 && hu.y > 0.0 && hu.x < 1.0 && hu.y < 1.0;
          gl_FragColor = vec4(in_ ? mix(cur, texture2D(tHist, hu).rgb, uHist) : cur, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });

    this.brightMat = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } },
      vertexShader: QUAD_VERT,
      fragmentShader: /* glsl */`
        varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel;
        // a NaN/Inf scene pixel (phone GPUs) must not bloom into a glowing block: comparisons are false for NaN
        vec3 fin(vec3 c) { return c.r < 1e4 && c.g < 1e4 && c.b < 1e4 && c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0 ? c : vec3(0.0); }
        void main() {
          vec3 c = vec3(0.0);
          c += fin(texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb);
          c += fin(texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb);
          c += fin(texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb);
          c += fin(texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb);
          c *= 0.25;
          float l = max(c.r, max(c.g, c.b));
          float k = smoothstep(0.75, 2.0, l);
          gl_FragColor = vec4(min(c * k, vec3(30.0)), 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.downMat = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } },
      vertexShader: QUAD_VERT,
      fragmentShader: /* glsl */`
        varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel;
        void main() {
          vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
          c += texture2D(tSrc, vUv - uTexel).rgb;
          c += texture2D(tSrc, vUv + uTexel).rgb;
          c += texture2D(tSrc, vUv + vec2(uTexel.x, -uTexel.y)).rgb;
          c += texture2D(tSrc, vUv - vec2(uTexel.x, -uTexel.y)).rgb;
          gl_FragColor = vec4(c / 8.0, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.upMat = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } },
      vertexShader: QUAD_VERT,
      fragmentShader: /* glsl */`
        varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel;
        void main() {
          vec2 o = uTexel;
          vec3 c = texture2D(tSrc, vUv + vec2(-o.x * 2.0, 0.0)).rgb;
          c += texture2D(tSrc, vUv + vec2(-o.x, o.y)).rgb * 2.0;
          c += texture2D(tSrc, vUv + vec2(0.0, o.y * 2.0)).rgb;
          c += texture2D(tSrc, vUv + vec2(o.x, o.y)).rgb * 2.0;
          c += texture2D(tSrc, vUv + vec2(o.x * 2.0, 0.0)).rgb;
          c += texture2D(tSrc, vUv + vec2(o.x, -o.y)).rgb * 2.0;
          c += texture2D(tSrc, vUv + vec2(0.0, -o.y * 2.0)).rgb;
          c += texture2D(tSrc, vUv + vec2(-o.x, -o.y)).rgb * 2.0;
          gl_FragColor = vec4(c / 12.0, 1.0);
        }`,
      depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, transparent: true,
    });
    // Screen-space ambient occlusion (medium+): half-res, up to 16 hemisphere samples, view-space radius.
    // Output: R = occlusion, G = view depth (for the bilateral blur in the composite).
    const kernel = [];
    for (let i = 0; i < MAX_AO; i++) {
      const a = i * 2.399963, z = 0.12 + 0.86 * (((i * 7) % MAX_AO) + 0.5) / MAX_AO, r = Math.sqrt(1 - z * z);
      const sc = 0.2 + 0.8 * ((i + 0.5) / MAX_AO) ** 2;
      kernel.push(new THREE.Vector3(Math.cos(a) * r * sc, Math.sin(a) * r * sc, z * sc));
    }
    this.aoMat = new THREE.ShaderMaterial({
      uniforms: {
        tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() },
        uKernel: { value: kernel }, uRadius: { value: 0.9 }, uFrame: { value: 0 }, uSamples: { value: this.opts.aoSamples },
        uSunV: { value: new THREE.Vector3(0, 1, 0) }, uContact: { value: 0 },
      },
      defines: Object.assign({ MAX_AO }, this.opts.taa ? { CONTACT: 1 } : {}),
      vertexShader: QUAD_VERT,
      fragmentShader: /* glsl */`
        varying vec2 vUv;
        uniform sampler2D tDepth;
        uniform mat4 uProj, uProjInv;
        uniform vec3 uKernel[MAX_AO];
        uniform float uRadius, uFrame, uContact;
        uniform vec3 uSunV;   // toward the sun, in view space
        uniform int uSamples;
        vec3 viewPos(vec2 uv) {
          float z = texture2D(tDepth, uv).x;
          vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
          return p.xyz / p.w;
        }
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uFrame * 0.618) * 43758.5453); }
        void main() {
          float z0 = texture2D(tDepth, vUv).x;
          if (z0 >= 0.99999) { gl_FragColor = vec4(1.0, 1e4, 0.0, 1.0); return; }
          vec3 P = viewPos(vUv);
          if (-P.z > 45.0) { gl_FragColor = vec4(1.0, -P.z, 0.0, 1.0); return; }
          vec3 N = normalize(cross(dFdx(P), dFdy(P)));
          if (dot(N, P) > 0.0) N = -N;
          float a = hash(gl_FragCoord.xy) * 6.2831853;
          vec3 rv = vec3(cos(a), sin(a), 0.0);
          vec3 T = normalize(rv - N * dot(rv, N)), B = cross(N, T);
          float occ = 0.0;
          float R = uRadius * (1.0 + 0.012 * -P.z);   // a little wider far away: big forms still read
          for (int i = 0; i < MAX_AO; i++) {
            if (i >= uSamples) break;
            vec3 k = uKernel[i];
            vec3 sp = P + (T * k.x + B * k.y + N * k.z) * R;
            vec4 q = uProj * vec4(sp, 1.0);
            vec2 suv = q.xy / q.w * 0.5 + 0.5;
            float sz = viewPos(suv).z;
            float range = smoothstep(0.0, 1.0, R / max(1e-3, abs(P.z - sz)));
            occ += (sz >= sp.z + 0.03 ? 1.0 : 0.0) * range;
          }
          float ao = 1.0 - occ / float(uSamples);
          float oc = pow(clamp(ao, 0.0, 1.0), 1.4);
#ifdef CONTACT
          // contact shadow: a short march toward the sun, for what the shadow map's 5 cm texels and its bias miss
          // (a branch on its own stem, a pebble on sand, a fish just over the bottom)
          if (uContact > 0.01 && -P.z < 25.0) {
            float nl = smoothstep(0.02, 0.25, dot(N, uSunV));
            float len = 0.35 + 0.03 * -P.z, hit = 0.0, j = hash(gl_FragCoord.yx + 7.0);
            for (int i = 0; i < 10; i++) {
              float t = (float(i) + 0.3 + 0.7 * j) / 10.0;
              vec3 sp = P + N * (0.008 + 0.0015 * -P.z) + uSunV * (len * t);
              vec4 q = uProj * vec4(sp, 1.0);
              float dz = viewPos(q.xy / q.w * 0.5 + 0.5).z - sp.z;   // > 0: something nearer the lens hides the ray
              if (dz > 0.012 && dz < 0.25 + 0.01 * -P.z) { hit = 1.0 - 0.6 * t; break; }
            }
            oc *= 1.0 - uContact * nl * hit * (1.0 - smoothstep(15.0, 25.0, -P.z));
          }
#endif
          gl_FragColor = vec4(oc, -P.z, 0.0, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });

    // Temporal pass (high and ultra). Every frame is drawn a fraction of a pixel off (JITTER) and blended into the
    // picture so far, which is looked up where each surface was on screen in the last frame (depth plus the two
    // cameras). Moving animals, plants and particles have no motion vectors: their history is clipped to the colours
    // around the pixel now, and what moves on its own marks the scene's
    // alpha (animals 0, the surface 0.6) and keeps little of it, so it stays sharp. Snow and
    // motes (alpha over 8) keep none, and leave none behind: the sign of a carries that to the next frame. Edges, thin branches, scanned relief and caustic
    // glints stop crawling. The occlusion goes in here too, so its noise averages out.
    // Output: rgb = scene, |a| = 1 / view depth (the composite's depth, steady at silhouettes).
    this.taaMat = this.opts.taa ? new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null }, tHist: { value: null }, tDepth: { value: null }, tAO: { value: null }, uAOAmt: { value: 0 },
        uHist: { value: 0 }, uTexel: { value: new THREE.Vector2() }, uAOTexel: { value: new THREE.Vector2() }, uJit: { value: new THREE.Vector2() },
        uReproj: { value: new THREE.Matrix4() }, uNear: { value: 0.1 }, uFar: { value: 1400 }, uSigma: U.uSigma,
      },
      defines: this.opts.ao ? { AO: 1 } : {},
      vertexShader: QUAD_VERT,
      fragmentShader: /* glsl */`
        varying vec2 vUv;
        uniform sampler2D tScene, tHist, tDepth, tAO;
        uniform float uHist, uAOAmt, uNear, uFar;
        uniform vec2 uTexel, uAOTexel, uJit;
        uniform vec3 uSigma;
        uniform mat4 uReproj;   // jittered clip space now -> clip space of the last frame (no jitter)
        // colours are weighted by their brightness, so a single hot sample cannot flicker through
        vec3 tIn(vec3 c) { c = clamp(c, 0.0, 256.0); return c / (1.0 + max(c.r, max(c.g, c.b))); }
        vec3 tOut(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3); }
        vec3 toY(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
        vec3 toC(vec3 y) { float t = y.x - y.z; return vec3(t + y.y, y.x + y.z, t - y.y); }
        bool ok(vec3 c) { return c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0 && c.r < 1e4 && c.g < 1e4 && c.b < 1e4; }
        float lin(float z) { return 2.0 * uNear * uFar / (uFar + uNear - (z * 2.0 - 1.0) * (uFar - uNear)); }
        // the history through a Catmull-Rom filter (five taps): bilinear alone blurs a little more with every frame
        vec4 hist(vec2 uv) {
          vec2 sz = 1.0 / uTexel, p = uv * sz, c = floor(p - 0.5) + 0.5, f = p - c;
          vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
          vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
          vec2 a = (c - 1.0) * uTexel, b = (c + w2 / w12) * uTexel, d = (c + 2.0) * uTexel;
          vec4 s = texture2D(tHist, vec2(b.x, a.y)) * (w12.x * w0.y) + texture2D(tHist, vec2(a.x, b.y)) * (w0.x * w12.y)
            + texture2D(tHist, b) * (w12.x * w12.y) + texture2D(tHist, vec2(d.x, b.y)) * (w3.x * w12.y) + texture2D(tHist, vec2(b.x, d.y)) * (w12.x * w3.y);
          return s / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y);
        }
        void main() {
          vec4 t0 = texture2D(tScene, vUv);
          vec3 c0 = t0.rgb;
          if (!ok(c0)) c0 = vec3(0.0);
          vec3 m = vec3(0.0), m2 = vec3(0.0), y0 = toY(tIn(c0));
          float am = t0.a, lN = y0.x, lS = y0.x, lE = y0.x, lW = y0.x;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec4 st = texture2D(tScene, vUv + vec2(float(i), float(j)) * uTexel);
            vec3 s = ok(st.rgb) ? toY(tIn(st.rgb)) : y0;
            m += s; m2 += s * s; am = min(am, st.a);
            if (i == 0) { if (j < 0) lS = s.x; if (j > 0) lN = s.x; } else if (j == 0) { if (i < 0) lW = s.x; else lE = s.x; }
          }
          // Animals keep next to no history, so nothing averages their edges: they are smoothed along the edge in this
          // frame alone (as in FXAA), and so are the pixels beside them.
          if (am < 0.5) {
            float hi_ = max(y0.x, max(max(lN, lS), max(lE, lW))), lo_ = min(y0.x, min(min(lN, lS), min(lE, lW)));
            if (hi_ - lo_ > max(0.02, hi_ * 0.1)) {
              vec2 dir = vec2(lS - lN, lE - lW);
              dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((lN + lS + lE + lW) * 0.03125, 1.0 / 128.0)), -4.0, 4.0) * uTexel;
              vec3 a0 = texture2D(tScene, vUv - dir / 6.0).rgb, a1 = texture2D(tScene, vUv + dir / 6.0).rgb;
              vec3 b0 = texture2D(tScene, vUv - dir * 0.5).rgb, b1 = texture2D(tScene, vUv + dir * 0.5).rgb;
              if (ok(a0) && ok(a1)) {
                vec3 A = (tIn(a0) + tIn(a1)) * 0.5;
                if (ok(b0) && ok(b1)) {
                  vec3 B = A * 0.5 + 0.25 * (tIn(b0) + tIn(b1)); float lB = toY(B).x;
                  if (lB >= lo_ && lB <= hi_) A = B;
                }
                c0 = tOut(A);
              }
            }
          }
          m /= 9.0;
          vec3 sd = sqrt(max(m2 / 9.0 - m * m, 0.0));
          float z = texture2D(tDepth, vUv).x, vz = lin(z), k = 1.0;
#ifdef AO
          if (uAOAmt > 0.001) {
            // depth-aware (bilateral) blur of the half-res occlusion: no dark halos around silhouettes
            float tol = 0.06 * vz + 0.05, ao = 0.0, ws = 0.0;
            for (int i = 0; i < 5; i++) {
              vec2 o = i == 0 ? vec2(0.0) : i == 1 ? vec2(1.0, 0.5) : i == 2 ? vec2(-1.0, -0.5) : i == 3 ? vec2(-0.5, 1.0) : vec2(0.5, -1.0);
              vec2 s = texture2D(tAO, vUv + uAOTexel * o).rg;
              float w = (i == 0 ? 0.4 : 0.15) * exp(-abs(s.g - vz) / tol);
              ao += s.r * w; ws += w;
            }
            // occlusion darkens surfaces, not the water haze in front of them
            k = mix(1.0, ws > 1e-3 ? ao / ws : 1.0, 0.85 * exp(-dot(uSigma, vec3(0.3333)) * min(vz, 400.0)) * uAOAmt);
          }
#endif
          c0 *= k;
          vec3 cur = tIn(c0);
          // the nearest surface around the pixel says how it moved (an edge moves with the thing in front)
          vec2 zo = vec2(0.0); float zn = z, zx = z;
          for (int i = 0; i < 4; i++) {
            vec2 o = i == 0 ? vec2(-1.0, -1.0) : i == 1 ? vec2(1.0, -1.0) : i == 2 ? vec2(-1.0, 1.0) : vec2(1.0, 1.0);
            float q = texture2D(tDepth, vUv + o * uTexel).x;
            if (q < zn) { zn = q; zo = o; }
            zx = max(zx, q);
          }
          vec2 at = (vUv + zo * uTexel) * 2.0 - 1.0;
          vec4 pc = uReproj * vec4(at, zn * 2.0 - 1.0, 1.0);
          vec2 hu = vUv + (pc.xy / pc.w - (at - uJit)) * 0.5;
          float a = 1.0 / vz;
          float fly = t0.a > 8.0 ? -1.0 : 1.0;
          gl_FragColor = vec4(c0, a * fly);
          if (fly < 0.0) return;
          if (uHist < 0.5 || pc.w <= 0.0 || hu.x <= 0.0 || hu.y <= 0.0 || hu.x >= 1.0 || hu.y >= 1.0) return;
          ivec2 hi = ivec2(floor(hu / uTexel - 0.5)), hm = textureSize(tHist, 0) - 1;
          #define HA(o) texelFetch(tHist, clamp(hi + o, ivec2(0), hm), 0).a
          vec4 ha = vec4(HA(ivec2(0, 0)), HA(ivec2(1, 0)), HA(ivec2(0, 1)), HA(ivec2(1, 1)));
          if (min(min(ha.x, ha.y), min(ha.z, ha.w)) < 0.0) return;   // a particle was here
          vec4 h = hist(hu);
          if (!(h.r > -1.0 && h.g > -1.0 && h.b > -1.0 && h.r < 1e4 && h.g < 1e4 && h.b < 1e4)) return;
          vec3 hy = toY(tIn(h.rgb));
          // (the occlusion's own noise widens the box a little)
          m = toY(toC(m) * k); sd = sd * 1.15 + vec3(0.03 * m.x + 0.001);
          vec3 q = (hy - m) / sd;
          float over = max(abs(q.x), max(abs(q.y), abs(q.z)));
          if (over > 1.0) hy = m + (hy - m) / over;
          // steady water keeps 93 % of its history; where the history had to be clipped hard, more of the new frame
          float w = mix(0.07, 0.2, clamp((over - 1.0) * 0.5, 0.0, 1.0));
          w = max(w, clamp(1.0 - t0.a, 0.0, 1.0) * 0.6);
          gl_FragColor = vec4(tOut(mix(max(toC(hy), 0.0), cur, w)), mix(clamp(h.a, 1.0 / lin(zx), 1.0 / lin(zn)), a, 0.15));   // (depth history clipped like the colour)
        }`,
      depthTest: false, depthWrite: false,
    }) : null;

    this.compMat = new THREE.ShaderMaterial({
      defines: Object.assign({}, WQ, this.opts.taa ? { TAA: 1 } : this.opts.ao ? { AO: 1 } : {}),
      // shared water uniforms (U) plus the composite's own; uNight / uTime here are post-local copies
      uniforms: Object.assign({}, U, {
        tScene: { value: null }, tShafts: { value: null }, tBloom: { value: null }, tSoft: { value: null }, tDepth: { value: null },
        uNear: { value: 0.1 }, uFar: { value: 1400 }, uSoft: { value: new THREE.Vector2(12, 70) },
        tSoftA: { value: null }, tAO: { value: null }, uFocus: { value: 12 }, uAperture: { value: 1.8 }, uNight: { value: 0 },
        uTexel: { value: new THREE.Vector2() }, uAOTexel: { value: new THREE.Vector2() },
        uShaftTexel: { value: new THREE.Vector2() }, uExposure: { value: 1 }, uTime: { value: 0 }, uAspect: { value: 1 },
        uFxaa: { value: this.opts.fxaa ? 1 : 0 }, uAOAmt: { value: 0 }, uSharp: { value: 0 },
        uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
        uWbNear: { value: new THREE.Vector3(1, 1, 1) }, uWbFar: { value: new THREE.Vector3(1, 1, 1) },
      }),
      // vRay: world-space view ray per metre of view depth (pixel offset from the lens = vRay * depth)
      vertexShader: /* glsl */`
        varying vec2 vUv; varying vec3 vRay;
        uniform mat4 uProjInv, uCamWorld;
        void main() {
          vUv = uv;
          vec4 v = uProjInv * vec4(position.xy, 1.0, 1.0);
          vRay = mat3(uCamWorld) * (v.xyz / -v.z);
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vUv; varying vec3 vRay;
        uniform sampler2D tScene, tShafts, tBloom, tSoft, tDepth, tSoftA, tAO;
        uniform float uNear, uFar, uFocus, uAperture, uFxaa, uAOAmt;
        uniform vec2 uSoft, uTexel, uAOTexel, uShaftTexel;
        uniform float uExposure, uAspect;
        uniform mat4 uProjInv, uCamWorld;
        uniform vec4 uGrade;          // saturation, contrast, white balance, vibrance
        uniform vec4 uGrade2;         // subject colour restoration, -, -, -
        uniform vec3 uGradeLift, uGradeGain, uWbNear, uWbFar;
        ${WATER_PARS}
        // the water's veil colour along a view direction (a cheaper twin of waterColor)
        vec3 veil(vec3 dir) {
          vec3 c = uWaterDeep * (0.45 + 0.55 * smoothstep(-0.9, 0.05, dir.y));
          float u = smoothstep(-0.05, 1.0, dir.y);
          c = mix(c, uWaterUp, u * sqrt(u));
          float s = max(dot(dir, uSunDir), 0.0), s2 = s * s;
          return c + uSunColor * uSunScatter * 0.05 * s2 * s2 * s;
        }
        float luma(vec3 c) { float l = dot(c, vec3(0.299, 0.587, 0.114)); return l / (1.0 + l); }
        // Sharpen on upscale (uSharp > 0 only while the canvas has fewer pixels than the screen shows, see setSize):
        // robust contrast-adaptive sharpening as in FidelityFX FSR 1 (RCAS), five taps: the pixel and its four
        // neighbours. The lobe is limited so nothing overshoots, which also keeps it weak on hard edges and noise-free
        // in flat water. The HDR scene is compressed by its brightest channel for the filter and expanded after.
        uniform float uSharp;
        vec3 shIn(vec3 c) { c = max(c, 0.0); return c / (1.0 + max(c.r, max(c.g, c.b))); }
        vec3 rcas(vec3 e, vec3 b, vec3 d, vec3 f, vec3 h) {
          e = shIn(e); b = shIn(b); d = shIn(d); f = shIn(f); h = shIn(h);
          vec3 mn4 = min(min(b, d), min(f, h)), mx4 = max(max(b, d), max(f, h));
          vec3 lo = max(-min(mn4, e) / (4.0 * mx4 + 1e-4), (1.0 - max(mx4, e)) / (4.0 * mn4 - 4.0));
          float lobe = max(-0.1875, min(max(lo.r, max(lo.g, lo.b)), 0.0)) * uSharp;
          // (RCAS's noise guard: a pixel that stands alone against all four neighbours, a snow flake or a glint, gets half)
          vec3 kL = vec3(0.5, 1.0, 0.5);
          float bL = dot(b, kL), dL = dot(d, kL), eL = dot(e, kL), fL = dot(f, kL), hL = dot(h, kL);
          float nz = 0.25 * (bL + dL + fL + hL) - eL;
          nz = clamp(abs(nz) / (max(max(max(bL, dL), eL), max(fL, hL)) - min(min(min(bL, dL), eL), min(fL, hL)) + 1e-5), 0.0, 1.0);
          lobe *= 1.0 - 0.5 * nz;
          vec3 o = (lobe * (b + d + f + h) + e) / (4.0 * lobe + 1.0);
          return o / max(1.0 - max(o.r, max(o.g, o.b)), 1e-3);
        }
        float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
        // Film curve (it replaced an ACES fit, 2026-12-21): mid grey lands where it did (0.18 -> 0.27, so the zones
        // keep the exposure they were tuned at), the toe is lifted a little (slope 0.3 at black against ACES's 0.21:
        // deep shadows keep some detail instead of crushing, the abyss stays black) and the shoulder is longer, so
        // caustics, shafts and lamp-lit sand roll into white instead of clipping. Rational fit, asymptote 1.
        vec3 fcurve(vec3 x) { return x * (x + 0.0169) / (x * (x + 0.2592) + 0.0557); }
        // On the brightest channel it keeps hues and colour purity; a share of the per-channel curve lets very bright
        // light (sun, lamps, bloom) roll off toward white.
        vec3 filmTone(vec3 x) {
          float m = max(x.r, max(x.g, x.b));
          vec3 hp = x * (fcurve(vec3(m)).r / max(m, 1e-5));
          vec3 t = mix(hp, fcurve(x), 0.35 + 0.55 * smoothstep(0.3, 2.5, m));
          // over the shoulder colour thins toward a faintly warm white, as on film: a bright caustic is light, not cyan
          float lt = lum(t);
          return mix(t, vec3(lt) * vec3(1.03, 1.0, 0.95), 0.6 * smoothstep(0.7, 3.5, m));
        }
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
        void main() {
          vec2 uv = vUv;
          vec2 cc = uv - 0.5;
          float r2 = dot(cc * vec2(uAspect, 1.0), cc * vec2(uAspect, 1.0));
          vec3 col;
          if (uFxaa > 0.5) {
            // FXAA-lite on the HDR scene (no MSAA): blend along the local edge direction
            vec3 rgbM = texture2D(tScene, uv).rgb;
            float lM = luma(rgbM);
            vec3 rgbN = texture2D(tScene, uv + vec2(0.0, uTexel.y)).rgb, rgbS = texture2D(tScene, uv - vec2(0.0, uTexel.y)).rgb;
            vec3 rgbE = texture2D(tScene, uv + vec2(uTexel.x, 0.0)).rgb, rgbW = texture2D(tScene, uv - vec2(uTexel.x, 0.0)).rgb;
            float lN = luma(rgbN), lS = luma(rgbS), lE = luma(rgbE), lW = luma(rgbW);
            float lMin = min(lM, min(min(lN, lS), min(lE, lW))), lMax = max(lM, max(max(lN, lS), max(lE, lW)));
            col = rgbM;
            if (lMax - lMin > max(0.03, lMax * 0.12)) {
              vec2 dir = vec2(-(lN - lS), lE - lW);
              float red = max((lN + lS + lE + lW) * 0.03125, 1.0 / 128.0);
              dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -6.0, 6.0) * uTexel;
              vec3 A = 0.5 * (texture2D(tScene, uv - dir / 6.0).rgb + texture2D(tScene, uv + dir / 6.0).rgb);
              vec3 Bc = A * 0.5 + 0.25 * (texture2D(tScene, uv - dir * 0.5).rgb + texture2D(tScene, uv + dir * 0.5).rgb);
              float lB = luma(Bc);
              col = (lB < lMin || lB > lMax) ? A : Bc;
            }
            if (uSharp > 0.001) col = rcas(col, rgbN, rgbW, rgbE, rgbS); // (the same four taps: no extra reads)
          } else {
            // subtle radial chromatic aberration (housing port)
            vec2 ca = cc * r2 * 0.0045; // (0.012 read as a cheap lens: colour fringes on every edge near the corners)
            vec3 mid = texture2D(tScene, uv).rgb;
            col.r = texture2D(tScene, uv - ca).r;
            col.g = mid.g;
            col.b = texture2D(tScene, uv + ca).b;
            if (uSharp > 0.001) {
              // (the filter runs on the unshifted taps; its change is added to the aberrated colour)
              vec3 sN = texture2D(tScene, uv + vec2(0.0, uTexel.y)).rgb, sS = texture2D(tScene, uv - vec2(0.0, uTexel.y)).rgb;
              vec3 sE = texture2D(tScene, uv + vec2(uTexel.x, 0.0)).rgb, sW = texture2D(tScene, uv - vec2(uTexel.x, 0.0)).rgb;
              col = max(col + rcas(mid, sN, sW, sE, sS) - mid, 0.0);
            }
          }
          // a NaN/Inf scene pixel (phone GPUs) would show as a black block: use the blurred surroundings instead
          if (!(col.r < 1e4 && col.g < 1e4 && col.b < 1e4 && col.r >= 0.0 && col.g >= 0.0 && col.b >= 0.0)) {
            col = texture2D(tSoft, uv).rgb;
            if (!(col.r < 1e4 && col.g < 1e4 && col.b < 1e4 && col.r >= 0.0 && col.g >= 0.0 && col.b >= 0.0)) col = vec3(0.0);
          }
          // Halocline (props/x_halocline.js; uHalo = the layer's plane in render space, uHaloK its strength): whatever
          // is seen through the layer shimmers and softens, more the nearer the lens is to it; with the lens in the
          // mixing layer itself the whole frame swims. A faint line shows where the layer meets rock.
          if (uHaloK > 0.001) {
            float zh = texture2D(tDepth, uv).x * 2.0 - 1.0;
            float vh = min(60.0, 2.0 * uNear * uFar / (uFar + uNear - zh * (uFar - uNear)));
            float dc = dot(uCamWorld[3].xyz, uHalo.xyz) - uHalo.w;   // the lens above (+) or below (-) the layer
            float dp = dc + dot(vRay, uHalo.xyz) * vh;               // and what this pixel shows
            float k = uHaloK * max(1.0 - smoothstep(0.08, 0.5, abs(dc)), dc * dp < 0.0 ? 0.3 + 0.7 / (1.0 + 2.0 * abs(dc)) : 0.0);
            if (k > 0.003) {
              vec2 w = vec2(sin(uv.y * 46.0 + uTime * 2.3) + sin(uv.x * 31.0 + uv.y * 17.0 - uTime * 1.7), cos(uv.x * 39.0 + uTime * 1.9) + sin(uv.y * 67.0 + uTime * 3.1));
#if WQ > 0
              w += (texture2D(uNoiseTex, uv * vec2(uAspect, 1.0) * 1.7 + uTime * vec2(0.03125, 0.046875)).rg - 0.5) * 2.5;
#endif
              uv += w * (0.0058 * k);
              vec3 c2 = texture2D(tScene, uv).rgb;
              if (c2.r < 1e4 && c2.g < 1e4 && c2.b < 1e4 && c2.r >= 0.0 && c2.g >= 0.0 && c2.b >= 0.0) col = mix(c2, texture2D(tSoftA, uv).rgb, 0.8 * k);
            }
            col += uWaterUp * (0.1 * uHaloK * (1.0 - smoothstep(0.0, 0.05 + 0.02 * vh, abs(dp + 0.04 * sin(uv.x * 23.0 + uTime * 1.3)))) * (1.0 - smoothstep(3.0, 14.0, vh)));
          }
#ifdef TAA
          float vz = 1.0 / max(abs(texture2D(tScene, uv).a), 1.0 / uFar);   // (the temporal pass's depth)
#else
          float zd = texture2D(tDepth, uv).x * 2.0 - 1.0;
          float vz = 2.0 * uNear * uFar / (uFar + uNear - zd * (uFar - uNear));
#endif
          float Tv = exp(-dot(uSigma, vec3(0.3333)) * min(vz, 400.0));   // how much of the subject survives the haze
#ifdef AO
          if (uAOAmt > 0.001) {
            // depth-aware (bilateral) blur of the half-res occlusion: no dark halos around silhouettes
            float tol = 0.06 * vz + 0.05, ao = 0.0, ws = 0.0;
            vec2 s0 = texture2D(tAO, uv).rg;
            float w0 = 0.4 * exp(-abs(s0.g - vz) / tol); ao += s0.r * w0; ws += w0;
            vec2 s1 = texture2D(tAO, uv + uAOTexel * vec2(1.0, 0.5)).rg; float w1 = 0.15 * exp(-abs(s1.g - vz) / tol); ao += s1.r * w1; ws += w1;
            vec2 s2 = texture2D(tAO, uv - uAOTexel * vec2(1.0, 0.5)).rg; float w2 = 0.15 * exp(-abs(s2.g - vz) / tol); ao += s2.r * w2; ws += w2;
            vec2 s3 = texture2D(tAO, uv + uAOTexel * vec2(-0.5, 1.0)).rg; float w3 = 0.15 * exp(-abs(s3.g - vz) / tol); ao += s3.r * w3; ws += w3;
            vec2 s4 = texture2D(tAO, uv - uAOTexel * vec2(-0.5, 1.0)).rg; float w4 = 0.15 * exp(-abs(s4.g - vz) / tol); ao += s4.r * w4; ws += w4;
            ao = ws > 1e-3 ? ao / ws : 1.0;
            // occlusion darkens surfaces, not the water haze in front of them
            col *= mix(1.0, ao, 0.85 * Tv * uAOAmt);
          }
#endif
          // focus pull (thin-lens circle of confusion) + turbidity softening of distant detail
          {
            float iz = 1.0 / max(vz, 0.05);
#ifdef TAA
            // (the nearest surface around the pixel: on the outline of something close the averaged depth passes through
            // the focus distance, which left a sharp dark line round a soft body)
            iz = max(iz, max(max(abs(texture2D(tScene, uv + vec2(uTexel.x, 0.0)).a), abs(texture2D(tScene, uv - vec2(uTexel.x, 0.0)).a)),
              max(abs(texture2D(tScene, uv + vec2(0.0, uTexel.y)).a), abs(texture2D(tScene, uv - vec2(0.0, uTexel.y)).a))));
#endif
            float dq = 1.0 / uFocus - iz;
            // (a wide lens behind a dome keeps nearly everything in focus: what is nearer than the subject softens late)
            float coc = clamp(abs(dq) * uAperture * (dq < 0.0 ? 0.45 : 1.0), 0.0, 1.0);
            float kd = smoothstep(0.1, 0.55, coc);
            float kt = smoothstep(uSoft.x, uSoft.y, vz) * 0.25;
            vec3 blurA = texture2D(tSoftA, uv).rgb, blurB = texture2D(tSoft, uv).rgb;
            vec3 blur = mix(blurA, blurB, smoothstep(0.45, 1.0, max(coc, kt)));
            col = mix(col, blur, max(kd, kt));
          }
          // subject colour restoration (after Sea-thru): undo part of the veil and the per-channel absorption
          // between the lens and subjects a few metres to a few tens of metres away, so they show truer colours
          if (uGrade2.x > 0.001) {
            vec3 vv = vRay * vz;
            float dist = length(vv);
            vec3 vdir = vv / max(dist, 1e-4);
            vec3 Tc = exp(-uSigma * dist);
            vec3 Tl = Tc * mix(vec3(1.0), Tc, uLamp);       // lamp-lit subjects lose colour both ways
            // veil removed, then the per-channel loss undone at the same luminance (colour, not brightness)
            vec3 Tk = max(Tl, vec3(0.28));
            vec3 J = max(col - veil(vdir) * (1.0 - Tc), vec3(0.0)) * (lum(Tk) / Tk);
            float kr = uGrade2.x * smoothstep(0.8, 3.0, vz) * (1.0 - smoothstep(0.12, 0.02, Tv)) * (1.0 + 0.4 * uLamp);
            kr *= smoothstep(uSurfaceY - 0.15, uSurfaceY - 1.2, uCamWorld[3].y + vv.y);   // not the surface seen from below
            col = mix(col, J, kr);
          }
#if WQ == 0
          vec3 sh = texture2D(tShafts, uv).rgb * 0.2;
          sh += texture2D(tShafts, uv + uShaftTexel * vec2(1.8, 0.8)).rgb * 0.2;
          sh += texture2D(tShafts, uv - uShaftTexel * vec2(1.8, 0.8)).rgb * 0.2;
          sh += texture2D(tShafts, uv + uShaftTexel * vec2(-0.8, 1.8)).rgb * 0.2;
          sh += texture2D(tShafts, uv - uShaftTexel * vec2(-0.8, 1.8)).rgb * 0.2;
#else
          vec3 sh = texture2D(tShafts, uv).rgb * 0.2;
          sh += texture2D(tShafts, uv + uShaftTexel * vec2(2.5, 1.0)).rgb * 0.1;
          sh += texture2D(tShafts, uv - uShaftTexel * vec2(2.5, 1.0)).rgb * 0.1;
          sh += texture2D(tShafts, uv + uShaftTexel * vec2(-1.0, 2.5)).rgb * 0.1;
          sh += texture2D(tShafts, uv - uShaftTexel * vec2(-1.0, 2.5)).rgb * 0.1;
          sh += texture2D(tShafts, uv + uShaftTexel * vec2(1.2, 1.2)).rgb * 0.1;
          sh += texture2D(tShafts, uv - uShaftTexel * vec2(1.2, 1.2)).rgb * 0.1;
          sh += texture2D(tShafts, uv + uShaftTexel * vec2(1.2, -1.2)).rgb * 0.1;
          sh += texture2D(tShafts, uv - uShaftTexel * vec2(1.2, -1.2)).rgb * 0.1;
#endif
          col += sh;
          col += texture2D(tBloom, uv).rgb * 0.55;
          col *= uExposure;

          // ---- grade (scene-referred) ----
          // white balance against the water's colour cast, like a camera set on the water: strongest on
          // subjects, gentler on the open water so it stays blue
          col *= mix(uWbFar, uWbNear, Tv);
          // contrast around mid grey (luminance only, so hues are kept)
          float L = max(lum(col), 1e-6);
          // a low sun (dawn, dusk) lights from the side through a long, clearer slant: a touch more contrast than at
          // noon (the refracted sun's height runs from 0.96 at noon to 0.66 at the horizon; none at night)
          float lowSun = smoothstep(0.93, 0.7, uSunDir.y) * (1.0 - uNight);
          // (the zone grades were tuned with a harder curve: the composite takes 70% of their contrast, 75% of their
          // saturation and 85% of their vibrance, so each zone keeps its character with gentler contrast and colour)
          float Lc = 0.18 * pow(L / 0.18, (0.3 + 0.7 * uGrade.y) * (1.0 + 0.07 * lowSun));
          col *= Lc / L;
          // night: mesopic vision, dim parts lose colour and shift blue; lamp-lit subjects keep theirs
          col = mix(col, vec3(Lc) * vec3(0.7, 0.92, 1.28), uNight * (1.0 - smoothstep(0.012, 0.16, Lc)) * 0.65);
          // vignette (a soft port vignette, a touch stronger at night). The edges keep half the light: a 30% floor
          // reached at a tenth of the width from the sides closed murky zones into a black tunnel.
          col *= 1.0 - (0.5 + 0.12 * uNight) * smoothstep(0.2, 1.2, r2 * 1.6);
          col = filmTone(col * 1.05);
          // ---- grade (display-referred) ----
          float Ld = lum(col);
          float mx = max(col.r, max(col.g, col.b)), mn = min(col.r, min(col.g, col.b));
          float s0 = (mx - mn) / max(mx, 1e-4);
          float sk = 0.25 + 0.75 * uGrade.x + 0.85 * uGrade.w * (1.0 - s0) * (1.0 - s0);
          // the purest colours are held back a little (a camera's gamut, not a screen's): saturation above 0.8 is
          // compressed, so neon cyan reads as deep water, not as paint
          float sg = s0 * sk;
          if (sg > 0.8) sk *= (0.8 + (sg - 0.8) / (1.0 + 2.0 * (sg - 0.8))) / sg;
          col = max(vec3(Ld) + (col - Ld) * sk, vec3(0.0));
          // split toning: shadows toward the zone's tint, highlights warmed by the sun (golden at dawn and dusk)
          col += uGradeLift * (1.0 - Ld) * (1.0 - Ld);
          vec3 sunT = uSunColor / max(lum(uSunColor), 1e-3);
          vec3 hl = uGradeGain * mix(vec3(1.0), sunT, 0.3 * (1.0 - uNight));
          col *= mix(vec3(1.0), hl, smoothstep(0.2, 0.85, Ld));
          col = toSRGB(clamp(col, 0.0, 1.0));
          float n = hash(uv * 1000.0 + fract(uTime * 13.37) * 100.0) - 0.5;
          col += n * (0.01 + 0.012 * (1.0 - dot(col, vec3(0.333)))) * (1.0 + 0.8 * uNight);
          gl_FragColor = vec4(col, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.frame = 0;
    this.prevVP = new THREE.Matrix4(); this.prevCam = new THREE.Vector3(1e9, 0, 0); this.prevOz = 0;
    this._m = new THREE.Matrix4(); this._proj = new THREE.Matrix4(); this._projInv = new THREE.Matrix4();
    this._initTimer();
    this.setSize();
    registerPost(this);
  }

  // Runtime feature changes from the quality controller (quality.js).
  setFeatures(f) {
    const msaa = f.msaa | 0, resize = msaa !== this.opts.msaa;
    this.opts.msaa = msaa;
    this.shaftMat.uniforms.uSteps.value = Math.max(4, Math.min(MAX_SHAFT_STEPS, f.shaftSteps | 0));
    this.aoTarget = this.opts.ao && f.aoSamples > 0 ? 1 : 0;
    if (f.aoSamples > 0) this.aoMat.uniforms.uSamples.value = Math.min(MAX_AO, f.aoSamples | 0);
    this.bloomStart = f.bloomStart ? 1 : 0;
    this.compMat.uniforms.uFxaa.value = !this.taaMat && (this.opts.fxaa || msaa === 0) ? 1 : 0;
    if (resize && this.sceneRT) this.setSize();
  }

  // GPU time per frame from timer queries (EXT_disjoint_timer_query_webgl2) where available: post.gpuMs.
  _initTimer() {
    const gl = this.renderer.getContext();
    this.tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.gpuMs = 0; this.gpuValid = false;
    this._q = []; this._qHead = 0; this._qCount = 0;
    if (this.tq) for (let i = 0; i < 4; i++) this._q.push(gl.createQuery());
  }
  _pollTimer(gl) {
    while (this._qCount > 0) {
      const q = this._q[this._qHead];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
      this._qHead = (this._qHead + 1) % this._q.length; this._qCount--;
      if (gl.getParameter(this.tq.GPU_DISJOINT_EXT)) continue;
      const ms = ns / 1e6;
      this.gpuMs = this.gpuValid ? this.gpuMs * 0.9 + ms * 0.1 : ms; this.gpuValid = true;
    }
  }

  setSize() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(2, size.x | 0), h = Math.max(2, size.y | 0);
    if (this.sceneRT) {
      this.sceneRT.depthTexture.dispose();
      this.sceneRT.dispose(); this.shaftRT.dispose(); this.shaftRT2.dispose(); this.softA.dispose(); this.softB.dispose();
      if (this.aoRT) this.aoRT.dispose();
      if (this.taaRT) { this.taaRT.dispose(); this.taaRT2.dispose(); }
      for (const t of this.mips) t.dispose();
    }
    this.sceneRT = rt(w, h, { depthBuffer: true, samples: this.opts.msaa });
    this.sceneRT.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const d = this.opts.shaftDiv;
    this.shaftRT = rt(Math.ceil(w / d), Math.ceil(h / d));
    this.shaftRT2 = rt(Math.ceil(w / d), Math.ceil(h / d));
    this.histValid = false; this.taaValid = false;
    this.taaRT = this.taaMat ? rt(w, h) : null; this.taaRT2 = this.taaMat ? rt(w, h) : null;
    this.softA = rt(Math.ceil(w / 2), Math.ceil(h / 2));
    this.softB = rt(Math.ceil(w / 4), Math.ceil(h / 4));
    this.aoRT = this.opts.ao ? rt(Math.ceil(w / 2), Math.ceil(h / 2)) : null;
    this.mips = [];
    let mw = w, mh = h;
    for (let i = 0; i < 6; i++) { mw = Math.max(1, Math.ceil(mw / 2)); mh = Math.max(1, Math.ceil(mh / 2)); this.mips.push(rt(mw, mh)); }
    this.w = w; this.h = h;
    this.compMat.uniforms.uAspect.value = w / h;
    // Sharpen on upscale: the canvas is stretched to the screen by the browser (bilinear) whenever its pixel ratio is
    // below the screen's (a tier's DPR cap, or the adaptive resolution stepping down). The composite then sharpens
    // (rcas above): off at 1:1, growing with the deficit, at its most from half the screen's linear resolution down.
    // opts.sharpen (0..1, ?sharpen=0 turns it off) scales it.
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const deficit = 1 - this.renderer.getPixelRatio() / dpr;
    // (averaged frames are a touch softer than one: the temporal pass gets a little of it at any size)
    this.sharp = Math.max(this.taaMat ? 0.7 : 0, Math.min(0.9, (deficit - 0.02) * 1.9)) * Math.max(0, Math.min(1, this.opts.sharpen ?? 1));
    this.compMat.uniforms.uSharp.value = this.sharp;
  }

  // White-balance gains against the water's colour cast (luminance kept), for near subjects and for the open water.
  // Lamp light is already white, so at night and in the deep the correction backs off.
  _whiteBalance(near, far) {
    const up = U.uWaterUp.value, dp = U.uWaterDeep.value;
    const r = Math.max(1e-4, up.r + dp.r), g = Math.max(1e-4, up.g + dp.g), b = Math.max(1e-4, up.b + dp.b);
    const L = Math.max(1e-4, 0.2126 * r + 0.7152 * g + 0.0722 * b);
    const k = U.uGrade.value.z * (1 - 0.8 * Math.max(U.uNight.value, U.uLamp.value));
    wbGain(near, r / L, g / L, b / L, k);
    wbGain(far, r / L, g / L, b / L, k * 0.4);
  }

  _pass(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCam);
  }

  render(time) {
    const r = this.renderer, cam = this.camera, gl = r.getContext();
    this.frame++;
    // the near-field fill light: a soft white video light in daylight; off when the ROV lamps take over
    const day = Math.min(1.2, U.uSunScatter.value) * (1 - U.uNight.value);
    U.uFill.value = this.params.fill ?? 1.3 * day * (1 - Math.min(1, U.uLamp.value * 1.6));
    if (this.tq) this._pollTimer(gl);
    const timing = this.tq && this._qCount < this._q.length;
    if (timing) gl.beginQuery(this.tq.TIME_ELAPSED_EXT, this._q[(this._qHead + this._qCount) % this._q.length]);

    // The last frame's view of a point given in this frame's render space (the origin may have moved in between).
    // After a jump the old frames mean nothing.
    const oz = this.params.originZ, dOz = oz - this.prevOz;
    if (Math.hypot(cam.position.x - this.prevCam.x, cam.position.y - this.prevCam.y, cam.position.z + dOz - this.prevCam.z) > 15) this.histValid = this.taaValid = false;
    const back = this._m.makeTranslation(0, 0, dOz).premultiply(this.prevVP);
    this._proj.copy(cam.projectionMatrix); this._projInv.copy(cam.projectionMatrixInverse);
    let jx = 0, jy = 0;
    if (this.taaMat) {
      const j = JITTER[this.frame % JITTER.length];
      jx = 2 * j[0] / this.w; jy = 2 * j[1] / this.h;
      const e = cam.projectionMatrix.elements;
      e[8] -= jx; e[9] -= jy;   // (clip w is -z: what is drawn moves by +j pixels)
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    }

    r.setRenderTarget(this.sceneRT);
    r.render(this.scene, cam);

    // light shafts
    const su = this.shaftMat.uniforms;
    if (this.params.shafts > 0.01 || U.uLamp.value > 0.001) {
      su.tDepth.value = this.sceneRT.depthTexture;
      su.uProjInv.value.copy(cam.projectionMatrixInverse);
      su.uCamWorld.value.copy(cam.matrixWorld);
      su.uCamR.value.copy(cam.position);
      su.uStrength.value = this.params.shafts;
      su.uFrame.value = this.frame % 1024;
      su.uReproj.value.copy(back);
      if (this.sun && this.sun.shadow.map) { su.tSunMap.value = this.sun.shadow.map.depthTexture; su.uSunMat.value.copy(this.sun.shadow.matrix); su.uSunK.value = this.sun.shadow.intensity / 0.8; }
      const tmp = this.shaftRT; this.shaftRT = this.shaftRT2; this.shaftRT2 = tmp;
      su.tHist.value = this.shaftRT2.texture;
      su.uHist.value = this.histValid ? 0.82 : 0;
      this._pass(this.shaftMat, this.shaftRT);
      this.histValid = true;
    } else {
      r.setRenderTarget(this.shaftRT); r.setClearColor(0x000000, 1); r.clear();
      this.histValid = false;
    }

    // ambient occlusion fades in and out over ~1.5 s when the quality controller switches it
    this.aoAmt += Math.sign(this.aoTarget - this.aoAmt) * Math.min(Math.abs(this.aoTarget - this.aoAmt), 0.011);
    if (this.aoRT && this.aoAmt > 0.001) {
      const au = this.aoMat.uniforms;
      au.tDepth.value = this.sceneRT.depthTexture;
      au.uProj.value.copy(cam.projectionMatrix);
      au.uProjInv.value.copy(cam.projectionMatrixInverse);
      au.uFrame.value = this.frame % 64;
      au.uSunV.value.copy(U.uSunDir.value).transformDirection(cam.matrixWorldInverse);
      // (as strong as the direct sun is against the light from all round)
      au.uContact.value = 0.55 * Math.min(1, U.uSunScatter.value) * (1 - U.uNight.value) * Math.max(0, 1.1 - U.uCloud.value) * (1 - Math.min(1, U.uLamp.value));
      this._pass(this.aoMat, this.aoRT);
    }

    let scene = this.sceneRT.texture;
    if (this.taaMat) {
      const tu = this.taaMat.uniforms, t = this.taaRT; this.taaRT = this.taaRT2; this.taaRT2 = t;
      tu.tScene.value = scene; tu.tHist.value = this.taaRT2.texture; tu.tDepth.value = this.sceneRT.depthTexture;
      tu.uHist.value = this.taaValid ? 1 : 0;
      tu.uTexel.value.set(1 / this.w, 1 / this.h); tu.uJit.value.set(jx, jy);
      tu.uReproj.value.copy(back).multiply(cam.matrixWorld).multiply(cam.projectionMatrixInverse);
      tu.uNear.value = cam.near; tu.uFar.value = cam.far;
      tu.tAO.value = this.aoRT ? this.aoRT.texture : null; tu.uAOAmt.value = this.aoRT ? this.aoAmt : 0;
      if (this.aoRT) tu.uAOTexel.value.set(1 / this.aoRT.width, 1 / this.aoRT.height);
      this._pass(this.taaMat, this.taaRT);
      this.taaValid = true;
      scene = this.taaRT.texture;
      cam.projectionMatrix.copy(this._proj); cam.projectionMatrixInverse.copy(this._projInv);
    }
    this.prevVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.prevCam.copy(cam.position); this.prevOz = oz;

    // bloom: bright-pass into the first level (half or quarter res), downsample chain, additive upsample back
    const m = this.mips, b0 = this.bloomStart;
    this.brightMat.uniforms.tSrc.value = scene;
    this.brightMat.uniforms.uTexel.value.set((b0 ? 1.5 : 0.5) / this.w, (b0 ? 1.5 : 0.5) / this.h);
    this._pass(this.brightMat, m[b0]);
    for (let i = b0 + 1; i < m.length; i++) {
      this.downMat.uniforms.tSrc.value = m[i - 1].texture;
      this.downMat.uniforms.uTexel.value.set(1 / m[i - 1].width, 1 / m[i - 1].height);
      this._pass(this.downMat, m[i]);
    }
    for (let i = m.length - 1; i > b0; i--) {
      this.upMat.uniforms.tSrc.value = m[i].texture;
      this.upMat.uniforms.uTexel.value.set(0.5 / m[i].width, 0.5 / m[i].height);
      this.quad.material = this.upMat;
      r.setRenderTarget(m[i - 1]);
      r.autoClear = false;
      r.render(this.quadScene, this.quadCam);
      r.autoClear = true;
    }

    // quarter-res blurred copy of the scene for distance softening
    this.downMat.uniforms.tSrc.value = scene;
    this.downMat.uniforms.uTexel.value.set(1 / this.w, 1 / this.h);
    this._pass(this.downMat, this.softA);
    this.downMat.uniforms.tSrc.value = this.softA.texture;
    this.downMat.uniforms.uTexel.value.set(1 / this.softA.width, 1 / this.softA.height);
    this._pass(this.downMat, this.softB);

    const cu = this.compMat.uniforms;
    cu.tSoft.value = this.softB.texture;
    cu.tSoftA.value = this.softA.texture;
    cu.tAO.value = this.aoRT ? this.aoRT.texture : null;
    cu.uAOAmt.value = this.aoRT ? this.aoAmt : 0;
    cu.uFocus.value = Math.max(0.5, this.params.focus);
    cu.uAperture.value = this.params.aperture;
    cu.uNight.value = this.params.night;
    cu.uTexel.value.set(1 / this.w, 1 / this.h);
    if (this.aoRT) cu.uAOTexel.value.set(1 / this.aoRT.width, 1 / this.aoRT.height);
    cu.tDepth.value = this.sceneRT.depthTexture;
    cu.uNear.value = cam.near; cu.uFar.value = cam.far;
    cu.uSoft.value.set(this.params.softStart, this.params.softEnd);
    cu.tScene.value = scene;
    cu.tShafts.value = this.shaftRT.texture;
    cu.tBloom.value = m[b0].texture;
    cu.uShaftTexel.value.set(1 / this.shaftRT.width, 1 / this.shaftRT.height);
    cu.uExposure.value = this.params.exposure;
    cu.uTime.value = time;
    cu.uProjInv.value.copy(cam.projectionMatrixInverse);
    cu.uCamWorld.value.copy(cam.matrixWorld);
    this._whiteBalance(cu.uWbNear.value, cu.uWbFar.value);
    this._pass(this.compMat, null);
    if (timing) { gl.endQuery(this.tq.TIME_ELAPSED_EXT); this._qCount++; }
  }
}
