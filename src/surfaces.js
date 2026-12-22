// Scanned surfaces: real sand, rubble, rock, rust, wood and bark as image files (textures/, CC0, listed in
// docs/SOURCES.md), read by every prop, floor and ceiling shader through SURF_GLSL (water.js includes it).
//
// The scans give brightness, warmth and relief; the colour itself stays with the vertex colours, so palettes, zones
// and depth keep working as before. Everything a surface needs is in one RGBA8 texel, so a lookup is one fetch:
//   R, G  slope of the height along u and v (0.5 = flat), divided by SURF_SLOPE
//   B     brightness (mean 0.5)      A  warmth, red against blue (mean 0.5)
// Files: textures/<size>/<name>.webp, greyscale, 2N x 2N, the four planes side by side (tools/textures.py makes them).
// The planes are packed into the array on the GPU, one layer per frame at most, so no canvas readback is needed
// (browsers that resist fingerprinting return noise from one).
import * as THREE from 'three';

// Layer order: the numbers are used in the shaders (SF_* below).
export const SURFACES = ['sand', 'rubble', 'limestone', 'crag', 'pitted', 'basalt', 'stone', 'coralstone', 'rust', 'wood', 'bark'];
const FIRST = ['sand', 'crag', 'rubble', 'limestone'];   // in every zone: these load first

/**
 * GLSL. uSurf is flat grey (brightness 0.5, no slope) until a layer has loaded.
 *   vec4 sfRead(vec2 uv, vec2 gx, vec2 gy, float layer)     raw texel: slope (signed) in xy, brightness and warmth
 *        around 0 (-0.5..0.5) in zw
 *   vec4 sfTri(vec3 p, vec3 n, vec3 dpx, vec3 dpy, float P, float layer)   triplanar, tile of P metres (P divides
 *        1024). Returns the world-space gradient of the height in xyz and packs brightness in w; the warmth is left
 *        in the global sfWarm. v runs down the image, so streaks and wood grain stand upright on walls.
 *   vec3 sfBump(vec3 viewNormal, vec3 g, float k)           tilt a view-space normal by k times the gradient g
 */
export const SURF_GLSL = /* glsl */`
#define SF_SAND 0.0
#define SF_RUBBLE 1.0
#define SF_LIME 2.0
#define SF_CRAG 3.0
#define SF_PIT 4.0
#define SF_BASALT 5.0
#define SF_STONE 6.0
#define SF_CORAL 7.0
#define SF_RUST 8.0
#define SF_WOOD 9.0
#define SF_BARK 10.0
uniform sampler2DArray uSurf;
float sfWarm = 0.0;
vec4 sfRead(vec2 uv, vec2 gx, vec2 gy, float layer) {
  vec4 t = textureGrad(uSurf, vec3(uv, layer), gx, gy) - vec4(0.50196, 0.50196, 0.5, 0.5);
  return vec4(t.xy * 3.2, t.zw);
}
vec4 sfTri(vec3 p, vec3 n, vec3 dpx, vec3 dpy, float P, float layer) {
  vec3 w = abs(n); w *= w; w *= w; w = max(w - 0.02, 0.0); w /= (w.x + w.y + w.z + 1e-5);
  float iP = 1.0 / P;
  vec3 g = vec3(0.0); vec2 c = vec2(0.0);
  if (w.x > 0.0) { vec4 t = sfRead(vec2(p.z, -p.y) * iP, vec2(dpx.z, -dpx.y) * iP, vec2(dpy.z, -dpy.y) * iP, layer) * w.x; g += vec3(0.0, -t.y, t.x); c += t.zw; }
  if (w.y > 0.0) { vec4 t = sfRead(p.xz * iP, dpx.xz * iP, dpy.xz * iP, layer) * w.y; g += vec3(t.x, 0.0, t.y); c += t.zw; }
  if (w.z > 0.0) { vec4 t = sfRead(vec2(p.x, -p.y) * iP + 0.37, vec2(dpx.x, -dpx.y) * iP, vec2(dpy.x, -dpy.y) * iP, layer) * w.z; g += vec3(t.x, -t.y, 0.0); c += t.zw; }
  sfWarm = c.y;
  return vec4(g, c.x);
}
vec3 sfBump(vec3 vn, vec3 g, float k) {
  vec3 gv = mat3(viewMatrix) * g;
  return normalize(vn - (gv - vn * dot(gv, vn)) * k);
}
vec3 sfTint(float lum, float warm, float k) {
  return max(1.0 + lum * 2.0 * k, 0.12) * (1.0 + warm * k * vec3(0.5, 0.0, -0.5));
}
`;

export class SurfaceLibrary {
  /** size: 512 (phones, low, medium) or 1024. `U` receives uSurf. */
  constructor(renderer, U, size, anisotropy = 1) {
    this.r = renderer; this.size = size; this.loaded = 0; this.failed = 0; this.ready = [];
    const rt = this.rt = new THREE.WebGLArrayRenderTarget(size, size, SURFACES.length, {
      depthBuffer: false, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, colorSpace: THREE.NoColorSpace,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
      magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy,
    });
    U.uSurf.value = rt.texture;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, n: { value: size }, on: { value: 0 } },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D t; uniform int n; uniform float on;
        void main() {
          if (on < 0.5) { gl_FragColor = vec4(0.50196, 0.50196, 0.5, 0.5); return; }
          ivec2 p = ivec2(gl_FragCoord.xy);
          gl_FragColor = vec4(texelFetch(t, p, 0).r, texelFetch(t, p + ivec2(n, 0), 0).r,
                              texelFetch(t, p + ivec2(0, n), 0).r, texelFetch(t, p + ivec2(n, n), 0).r);
        }`,
      depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); q.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(q);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    for (let k = 0; k < SURFACES.length; k++) this._draw(k, null);
  }
  _draw(layer, tex) {
    const prev = this.r.getRenderTarget(), u = this.mat.uniforms;
    u.t.value = tex; u.on.value = tex ? 1 : 0;
    this.r.setRenderTarget(this.rt, layer);
    this.r.render(this.scene, this.cam);
    this.r.setRenderTarget(prev);
  }
  /** Fetch every surface, the ones `first` names ahead of the rest. A missing file leaves its layer flat. */
  load(base = 'textures/', first = FIRST) {
    const names = [...first, ...SURFACES.filter((n) => !first.includes(n))];
    const one = async (name) => {
      try {
        const res = await fetch(`${base}${this.size}/${name}.webp`);
        if (!res.ok) throw new Error(res.status);
        const img = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
        this.ready.push({ layer: SURFACES.indexOf(name), img });
      } catch (e) { this.failed++; console.warn('surface', name, 'not loaded:', e.message || e); }
    };
    const run = async (list) => { await Promise.all(list.map(one)); };
    return (this.promise = run(names.slice(0, first.length)).then(() => { this.rest = run(names.slice(first.length)); }));
  }
  /** Move everything downloaded so far to the GPU (boot, before the first frame). */
  flush() { while (this.ready.length) this.update(); }
  /** Once a frame: move at most one downloaded surface to the GPU. */
  update() {
    const a = this.ready.shift();
    if (!a) return;
    const t = new THREE.Texture(a.img);
    t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = false;
    t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
    this._draw(a.layer, t);
    t.dispose(); a.img.close(); this.loaded++;
  }
}
