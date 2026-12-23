// Real corals (and other scanned things): shapes scanned from museum specimens and rocks (models/scans/, CC0, listed in
// docs/SOURCES.md; made by tools/models/scans/), drawn as many copies of a few shared meshes.
//
// The populators know nothing of them. A template may name the scan that stands for it (t.scan), or list the colonies on
// it that have one (t.parts, with t.bare the template without them). Every merge pipeline passes fine.js on its way to
// the meshes, and scanSplit() there takes the placements whose scans are loaded out of the merge: the copy is fitted into
// the box of the template it replaces, so seats, obstacles, labels and audits stay as they were. What is not loaded when a
// chunk is built is drawn as before, for good: nothing pops from one shape into the other.
//
// Copies are drawn by one InstancedMesh per scan and detail level. ScanField.update() deals them out every frame: what is
// out of view or too far to read is left out, the level follows the size on screen, and when the sum gets over the
// tier's triangles the levels move nearer.
// ?scans=0 turns them off.
import * as THREE from 'three';
import { applyWater } from '../water.js';
import { Batch, Template, seatHook } from './core.js';
import { SCAN } from './scanver.js';
import { LOAD } from '../load.js';

const QP = typeof location !== 'undefined' && location.search ? new URLSearchParams(location.search) : null;
const ON = typeof DecompressionStream !== 'undefined' && typeof createImageBitmap !== 'undefined' && !(QP && (QP.get('scans') === '0' || QP.get('models') === '0'));
// most triangles in view; size on screen (share of the picture's height) from which each level is good enough; smallest drawn; big: the levels of ships and skeletons
const TIER = {
  low: { tris: 90000, at: [0.62, 0.2, 0.065], big: [1.6, 0.62, 0.2], min: 0.008, far: 95, px: 512 },
  medium: { tris: 220000, at: [0.4, 0.13, 0.045], big: [1, 0.42, 0.14], min: 0.006, far: 130, px: 512 },
  high: { tris: 600000, at: [0.24, 0.08, 0.028], big: [0.5, 0.2, 0.07], min: 0.0035, far: 200, px: 1024 },
  ultra: { tris: 1100000, at: [0.15, 0.05, 0.018], big: [0.3, 0.12, 0.05], min: 0.0025, far: 260, px: 1024 },
};
const REEFS = ['stag', 'antler', 'digit', 'cory', 'table', 'poci', 'finger', 'knobs', 'cactus', 'cactus2', 'column', 'turb', 'plate', 'ruffle', 'brain', 'dome', 'lumps', 'honey', 'pillar', 'fungia', 'clam', 'tube'];
const COLD = ['madre', 'enallo', 'cup'];
// what a zone may show (loaded ahead of it)
const ZONES = {
  reef: REEFS, parrotreef: REEFS, butterflylagoon: REEFS, grouperpass: REEFS, dolphinbay: REEFS, wall: [...REEFS, 'tuba'], ctpass: [...REEFS, 'tuba'], bluehole: [...REEFS, 'tuba'],
  wreck: ['ship', 'bow', 'stern', 'cannon', 'chest', 'cask', 'anchor', 'tube'], sandflat: ['anchor'],
  softcoral: ['table', 'brain', 'honey', 'dome', 'cory', 'tuba', 'tube'], anemone: ['finger', 'knobs', 'pillar', 'column', 'plate', 'brain', 'honey', 'dome', 'lumps', 'fungia', 'clam', 'tube'],
  champagne: ['finger', 'knobs', 'pillar', 'column', 'brain', 'honey', 'dome', 'lumps'], whaleshark: ['brain', 'honey', 'dome', 'lumps'], whalefall: ['lumps', 'dome', 'honey'], ruins: ['brain', 'honey', 'dome'],
  coldcoral: COLD, seamount: ['tuba', 'tube'],
};

async function gunzip(buf) {
  const b = new Uint8Array(buf);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
// the levels of a scan file as geometries: position, normal, aSc = uv and shade (negative: no uv here, the shade is all)
function decode(buf) {
  const dv = new DataView(buf), jl = dv.getUint32(4, true);
  if (dv.getUint32(0, true) !== 0x314e4353) throw new Error('not a scan file');
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl)));
  let o = 8 + jl;
  const take = (A, n) => { const a = new A(buf, o, n); o += (n * A.BYTES_PER_ELEMENT + 3) & ~3; return a; };
  const flat = meta.uv ?? 2;
  return meta.lods.map(([nv, nt], q) => {
    const p = take(Int16Array, nv * 3), n = take(Int8Array, nv * 4), uv = take(Uint16Array, nv * 2), idx = take(Uint16Array, nt * 3);
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), sc = new Float32Array(nv * 3);
    for (let v = 0; v < nv; v++) {
      for (let k = 0; k < 3; k++) { pos[v * 3 + k] = p[v * 3 + k] / 32767; nor[v * 3 + k] = n[v * 4 + k] / 127; }
      sc[v * 3] = uv[v * 2] / 65535; sc[v * 3 + 1] = uv[v * 2 + 1] / 65535; sc[v * 3 + 2] = n[v * 4 + 3] / 127 * (q >= flat ? -1 : 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aSc', new THREE.BufferAttribute(sc, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  });
}

// aCA: colour of the body, 1 / height; aCB: colour of the growing tips, how far they take over
const VERT = /* glsl */`
attribute vec3 aSc; attribute vec4 aCA; attribute vec4 aCB;
varying vec3 vSc; varying vec4 vCA; varying vec4 vCB;
`;
const FRAG = /* glsl */`
uniform sampler2D uScan;
#ifdef SC_C
uniform sampler2D uScanC;
#endif
varying vec3 vSc; varying vec4 vCA; varying vec4 vCB;
`;
const COLOR = /* glsl */`
#include <color_fragment>
vec3 scT = texture2D(uScan, vSc.xy).xyz;
#ifdef SC_C
vec3 scC = texture2D(uScanC, vSc.xy).rgb;
#endif
bool scFlat = vSc.z < 0.0; vec2 scD = vec2(0.0);
float scO = scFlat ? -vSc.z : scT.z;
{
  float up = clamp(vCA.w, 0.0, 1.0), open = smoothstep(0.3, 0.9, scO);
  vec4 nA = texture2D(uNoiseTex, (vWPos.xz + vWPos.y * vec2(0.62, 0.37)) * 0.5), nB = texture2D(uNoiseTex, (vWPos.zx - vWPos.y * vec2(0.41, 0.58)) * 0.125);
#ifdef SC_C
  // its own colours, under what has settled and grown on it: silt and turf on what faces up, crusts in patches
  vec3 c = scC * vCA.rgb;
  float gu = smoothstep(-0.3, 0.7, inverseTransformDirection(normalize(vNormal), viewMatrix).y), gn = nA.r * 0.6 + nB.g * 0.4;
  c = mix(c, vec3(0.2, 0.19, 0.1) * (0.6 + 0.8 * nA.b), vCB.w * smoothstep(0.42, 0.62, gn + gu * 0.12) * (0.35 + 0.5 * gu));
  c = mix(c, mix(vec3(0.42, 0.13, 0.2), vec3(0.5, 0.26, 0.05), step(0.5, nB.b)), vCB.w * smoothstep(0.55, 0.62, nB.r * 0.55 + nA.b * 0.45) * 0.75);
  diffuseColor.rgb = c * (0.35 + 0.75 * scO);
#else
  vec3 c = mix(vCA.rgb, vCB.rgb, vCB.w * open * smoothstep(0.35, 1.0, up + (nA.g - 0.5) * 0.5));
#if WQ >= 2
  { // polyps, within a few metres of the lens
    vec3 wx = dFdx(vWPos), wy = dFdy(vWPos), wn = normalize(cross(wx, wy)); // (the face's own direction: the smooth one can lie far off it on so few triangles)
    float dk = (1.0 - smoothstep(4.0, 7.0, length(vWPos - cameraPosition))) * (1.0 - smoothstep(0.6, 1.2, length(max(abs(wx), abs(wy))) / 0.02));
    if (dk > 0.001) { vec4 dt = dtWorld(vWPos, wn, wx, wy, 0.25, 0.0); scD = dt.xy * 0.004 * dk; c *= 1.0 + (dt.w - 0.5) * 0.8 * dk; }
  }
#endif
  // living tissue is blotched (sun, age, what grazed on it), and the shaded depths of a colony are old skeleton under turf
  c *= 0.86 + 0.34 * smoothstep(0.3, 0.7, nB.r) * (0.6 + 0.4 * nA.b);
  float lum = dot(c, vec3(0.3, 0.55, 0.15));
  c = mix(c, vec3(0.66, 0.62, 0.46) * lum, (1.0 - smoothstep(0.05, 0.35, scO)) * 0.5);
  diffuseColor.rgb = c * (0.3 + 0.85 * pow(scO, 1.3));
#endif
}
`;
const NORMAL = /* glsl */`
#include <normal_fragment_maps>
if (!scFlat) {
  vec3 e1 = dFdx(-vViewPosition), e2 = dFdy(-vViewPosition), Nm = normal;
  vec2 s1 = dFdx(vSc.xy), s2 = dFdy(vSc.xy);
  vec3 a = cross(e2, Nm), b = cross(Nm, e1), tg = a * s1.x + b * s2.x, bt = a * s1.y + b * s2.y;
  float dm = max(dot(tg, tg), dot(bt, bt));
  if (dm > 0.0) {
    vec2 sl = (scT.xy - 0.50196) * 2.0; float sc = inversesqrt(dm);
    normal = normalize(tg * (sl.x * sc) - bt * (sl.y * sc) + Nm * sqrt(max(0.1, 1.0 - dot(sl, sl))));
  }
  if (scD != vec2(0.0)) { vec3 r1 = cross(e2, normal), r2 = cross(normal, e1); float det = dot(e1, r1); normal = normalize(abs(det) * normal - sign(det) * (scD.x * r1 + scD.y * r2)); }
}
`;
function material(tex, col = null) {
  const u = { uScan: { value: tex } }; if (col) u.uScanC = { value: col };
  return applyWater(new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0, side: col ? THREE.DoubleSide : THREE.FrontSide }), {
    key: col ? 'props-scan-c' : 'props-scan', uniforms: u, vertexHead: VERT, fragmentHead: (col ? '#define SC_C\n' : '') + FRAG,
    patch(sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvSc = aSc; vCA = vec4(aCA.rgb, position.y * aCA.w); vCB = aCB;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', COLOR).replace('#include <normal_fragment_maps>', NORMAL);
    },
  });
}

const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _s = new THREE.Sphere();
class ScanField {
  constructor() { this.recs = new Map(); this.pics = new Map(); this.on = false; this.k = 1; this.stats = { n: 0, drawn: 0, tris: 0, ms: 0 }; }
  start(world, tier, renderer) {
    this.tier = TIER[tier] || TIER.high; this.world = world; this.renderer = renderer; this.shadow = tier === 'low' ? 0 : tier === 'medium' ? 1 : 2; this.on = ON; // (1: the near levels cast)
    if (!this.on) return;
    seatHook.of = seatOf;
    // (their programs are compiled behind the title card with the rest of the scene: meshes that are never drawn carry them)
    const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); t.needsUpdate = true;
    for (const mat of [material(t), material(t, t)]) this._mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)).setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3)).setAttribute('aSc', new THREE.BufferAttribute(new Float32Array(9), 3)), mat, 1).visible = false;
  }
  rec(name) {
    let r = this.recs.get(name);
    if (!r) { const b = SCAN[name]; r = { name, state: 0, box: b && b.slice(1, 7), color: !!(b && b[7]), used: 0, items: [], lods: null, mat: null, mesh: [], cap: [], fill: [0, 0, 0, 0], again: 0, tries: 0 }; this.recs.set(name, r); }
    return r;
  }
  want(name) {
    const r = this.rec(name); r.used = performance.now();
    if (!this.on || r.state || !r.box || performance.now() < r.again) return r;
    r.state = 1;
    const px = SCAN[name][8] || name, get = async (u, of = name) => { const a = await fetch(`models/scans/${u}?v=${SCAN[of][0]}`); if (!a.ok) throw new Error(u + ' ' + a.status); return a; };
    const pic = (n, srgb) => { // (the ship's halves share the ship's)
      let q = this.pics.get(n);
      if (!q) { this.pics.set(n, (q = { n: 0, p: load(n, srgb) })); q.p.catch(() => this.pics.delete(n)); }
      return q.p;
    };
    const load = (n, srgb) => get(`${this.tier.px}/${n}.webp`, px).then((a) => a.blob()).then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).then((im) => {
      const t = new THREE.Texture(im);
      t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = this.tier === TIER.low ? 1 : 4; t.needsUpdate = true;
      t.onUpdate = () => { im.close(); t.onUpdate = null; };
      return t;
    });
    r.done = Promise.all([get(name + '.bin').then((a) => a.arrayBuffer()).then(gunzip), pic(px), r.color ? pic(px + '_c', true) : null]).then(([bin, t, c]) => {
      r.lods = decode(bin); r.mat = material(t, c); r.tex = [px, c && px + '_c'].filter(Boolean); for (const n of r.tex) this.pics.get(n).n++;
      try { for (const x of [t, c]) if (x) this.renderer.initTexture(x); } catch (e) { /* drawn later, then */ }
      r.state = 2;
    }).catch(() => { r.state = 0; r.again = performance.now() + Math.min(300, 5 * 3 ** r.tries++) * 1000; });
    return r;
  }
  // the scans of a zone: resolves when all are here or have failed
  zone(key) { return Promise.all((this.on && ZONES[key] ? ZONES[key] : []).map((n) => { const r = this.want(n); return r.state === 1 ? r.done : null; })); }
  // what no zone near has used for a minute gives its memory back
  sweep() {
    const t = performance.now();
    for (const r of this.recs.values()) if (r.state === 2 && !r.items.length && t - r.used > 60000) {
      for (const m of r.mesh) if (m) { this.world.remove(m); m.geometry.dispose(); m.dispose(); }
      for (const g of r.lods) g.dispose(); for (const n of r.tex) { const q = this.pics.get(n); if (q && !--q.n) { this.pics.delete(n); q.p.then((x) => x.dispose()); } }
      r.mat.dispose(); r.mesh = []; r.cap = []; r.lods = r.mat = r.tex = null; r.state = 0;
    }
  }
  ready(name) { const r = this.recs.get(name); return r && r.state === 2 ? r : null; }

  _mesh(g, mat, cap, old = null) {
    const G = old ? old.geometry : new THREE.InstancedBufferGeometry();
    if (!old) { G.index = g.index; for (const k in g.attributes) G.setAttribute(k, g.attributes[k]); }
    const m = old || new THREE.InstancedMesh(G, mat, cap);
    if (old) { G.dispose(); m.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16); }
    for (const k of ['aCA', 'aCB']) G.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (!old) { m.frustumCulled = false; m.count = 0; m.matrixAutoUpdate = false; m.receiveShadow = m.castShadow = this.shadow > 0; m.name = 'scan'; this.world.add(m); }
    return m;
  }
  _need(r, q, n) {
    if (r.cap[q] >= n) return r.mesh[q];
    const cap = r.cap[q] = Math.max(16, Math.ceil(n * 1.5));
    r.mesh[q] = this._mesh(r.lods[q], r.mat, cap, r.mesh[q]);
    if (q === 3 || (this.shadow === 1 && q === 2)) r.mesh[q].castShadow = false;
    return r.mesh[q];
  }

  // Once a frame, after the camera has moved. oz: the world group's offset (render z = global z + oz)
  update(cam, oz, seen) {
    if (!this.on || !this.recs.size) return;
    // the choice holds for some way and some turning (the margins below): it is made anew after 0.5 m or 3 degrees, or when
    // a chunk came or went
    cam.updateMatrixWorld();
    const E = cam.matrixWorld.elements, q = this.last ||= new Float64Array(8), gz = E[14] - oz;
    if (!this.dirty && Math.abs(E[12] - q[0]) + Math.abs(E[13] - q[1]) + Math.abs(gz - q[2]) < 0.5 && E[8] * q[3] + E[9] * q[4] + E[10] * q[5] > 0.9986 && Math.abs(cam.projectionMatrix.elements[5] - q[6]) < 0.03 * q[6] && Math.abs(cam.projectionMatrix.elements[0] - q[7]) < 0.03 * q[7]) return;
    q[0] = E[12]; q[1] = E[13]; q[2] = gz; q[3] = E[8]; q[4] = E[9]; q[5] = E[10]; q[6] = cam.projectionMatrix.elements[5]; q[7] = cam.projectionMatrix.elements[0]; this.dirty = false;
    const t0 = performance.now(), T = this.tier, far = Math.min(T.far * LOAD.lod, seen);
    _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const cx = cam.matrixWorld.elements[12], cy = cam.matrixWorld.elements[13], cz = cam.matrixWorld.elements[14] - oz, anchor = Math.round(cz / 64) * 64;
    const inv = 0.5 * cam.projectionMatrix.elements[5] * this.k; // share of the picture's height that 1 m takes at 1 m
    let tris = 0, drawn = 0, all = 0;
    for (const r of this.recs.values()) {
      if (r.state !== 2) continue;
      const L = r.items, F = r.fill, ok = this.shadow ? 14 : 2, big = r.lods[0].index.count > 20000, A = big ? T.big : T.at; all += L.length;
      F[0] = F[1] = F[2] = F[3] = 0;
      for (let i = 0; i < L.length; i++) {
        const e = L[i], dx = e.x - cx, dy = e.y - cy, dz = e.z - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz) - e.r;
        e.q = -1;
        if (d > (big ? seen : far) || d > e.far) continue;
        if (d > ok) { _s.center.set(e.x, e.y, e.z + oz); _s.radius = e.r + 0.6 + d * 0.06; if (!_f.intersectsSphere(_s)) continue; }
        const px = e.r * 2 * inv / Math.max(0.3, d);
        if (px < T.min) continue;
        const h = e.h; // (a little slack where the level is, or a colony on the edge would flicker between two)
        const q = px > A[0] * (h === 0 ? 0.9 : 1) ? 0 : px > A[1] * (h <= 1 ? 0.9 : 1) ? 1 : px > A[2] * (h <= 2 ? 0.9 : 1) ? 2 : 3;
        e.q = e.h = q; F[q]++;
      }
      for (let q = 0; q < 4; q++) {
        const n = F[q], m = n ? this._need(r, q, n) : r.mesh[q];
        if (!m) continue;
        m.count = n; m.visible = n > 0;
        if (!n) continue;
        if (m.position.z !== anchor) { m.position.z = anchor; m.updateMatrix(); }
        tris += n * r.lods[q].index.count / 3; drawn += n;
        const M = m.instanceMatrix.array, a = m.geometry.attributes.aCA.array, b = m.geometry.attributes.aCB.array;
        let o = 0;
        for (let i = 0; i < L.length; i++) {
          const e = L[i];
          if (e.q !== q) continue;
          const B = e.M, o4 = o * 4; let w = o * 16;
          M[w] = B[0]; M[w + 1] = B[1]; M[w + 2] = B[2]; M[w + 4] = B[3]; M[w + 5] = B[4]; M[w + 6] = B[5]; M[w + 8] = B[6]; M[w + 9] = B[7]; M[w + 10] = B[8];
          M[w + 12] = B[9]; M[w + 13] = B[10]; M[w + 14] = e.oz + B[11] - anchor; M[w + 15] = 1;
          for (let c = 0; c < 4; c++) { a[o4 + c] = e.C[c]; b[o4 + c] = e.C[4 + c]; }
          o++;
        }
        for (const t of [m.instanceMatrix, m.geometry.attributes.aCA, m.geometry.attributes.aCB]) { t.clearUpdateRanges(); t.addUpdateRange(0, n * t.itemSize); t.needsUpdate = true; }
      }
    }
    // over the budget: coarser levels sooner; under it: back, slowly
    this.k = tris > T.tris ? Math.max(0.35, this.k * 0.93) : tris < T.tris * 0.8 ? Math.min(1, this.k * 1.02) : this.k;
    if (tris > T.tris && this.k > 0.35) this.dirty = true; // (standing still too)
    const s = this.stats; s.n = all; s.drawn = drawn; s.tris = tris; s.ms = s.ms * 0.95 + (performance.now() - t0) * 0.05;
  }
  // -> handle: drop() takes the copies out again (the chunk is gone)
  add(list) { this.dirty = true; for (const e of list) e.rc.items.push(e); return { drop: () => { this.dirty = true; const S = new Set(list); for (const r of new Set(list.map((e) => e.rc))) r.items = r.items.filter((e) => !S.has(e)); } }; }
}
export const scans = new ScanField();

// ---------------------------------------------------------------- templates and placements
// How a scan sits in its template: the matrix from its unit box into the template's (rows), and the template's own colours
// (its low and its high parts). t.scan = name, [names] or { m: either, lo, hi: the least and most it is stretched in height,
// A, o: a matrix of its own (a ship's), grow: how far encrusting life covers a textured one }
function fitOf(t, r) {
  const M = t._scan ||= new Map(), got = M.get(r); if (got) return got;
  const f = fit(t, r); M.set(r, f); return f;
}
function fit(t, r) {
  const q = t.scan.m ? t.scan : {}, S = r.box;
  if (q.A) return { A: q.A, o: q.o, tone: [1, 1, 1], tip: [1, 1, 1], grow: q.grow ?? 0.55 };
  const B = t.box, bx = B[3] - B[0], bz = B[5] - B[2], a = S[3] - S[0], c = S[5] - S[2], y0 = t.minY > 0.2 ? t.minY : Math.max(t.minY, -0.05), turn = (bx / bz - 1.2) * (a / c - 1.2) < 0 && (bx > bz * 1.2 ? c > a * 1.2 : bz > bx * 1.2 && a > c * 1.2);
  let k = Math.max(bx, bz) / Math.max(a, c), h = Math.max(k * (q.lo ?? 0.7), Math.min(k * (q.hi ?? 1.45), (t.maxY - y0) / (S[4] - S[1])));
  // no taller than the shape that was checked against the route and the animals: what is too tall is made smaller
  const top = (t.maxY - y0) * 1.12 / (h * (S[4] - S[1]));
  if (top < 1) { h *= top; k *= Math.sqrt(top); }
  const A = turn ? [0, 0, k, 0, h, 0, -k, 0, 0] : [k, 0, 0, 0, h, 0, 0, 0, k], mx = (S[0] + S[3]) / 2, mz = (S[2] + S[5]) / 2;
  const o = [(B[0] + B[3]) / 2 - A[0] * mx - A[2] * mz, y0 - S[1] * h, (B[2] + B[5]) / 2 - A[6] * mx - A[8] * mz];
  const C = t.col, P = t.pos, tone = [0, 0, 0, 0], tip = [0, 0, 0, 0], yh = 1 / Math.max(1e-3, t.maxY - t.minY);
  for (let i = 0; i < t.vc; i++) { // the lit part of the colours: the template's own shading is not wanted twice
    const l = C[i * 3] * 0.3 + C[i * 3 + 1] * 0.55 + C[i * 3 + 2] * 0.15, w = l * l, y = (P[i * 3 + 1] - t.minY) * yh, d = y > 0.72 ? tip : tone;
    for (let c = 0; c < 3; c++) d[c] += C[i * 3 + c] * w; d[3] += w;
  }
  for (const d of [tone, tip]) for (let c = 0; c < 3; c++) d[c] /= d[3] || 1;
  if (!tone[3]) for (let c = 0; c < 3; c++) tone[c] = tip[c]; if (!tip[3]) for (let c = 0; c < 3; c++) tip[c] = tone[c];
  return { A, o, tone, tip, grow: q.grow ?? 0.55 };
}
const SMALL = { brain: 1.8, lumps: 1.2, honey: 1.2, knobs: 1.2, fungia: 1 }; // (lumpy ones: over 2.4 m across they turn into smooth hills)
const nameOf = (t, it) => { let s = t.scan && (t.scan.m || t.scan); if (!Array.isArray(s)) return s; const w = t.r * it.sx; if (w > 1) s = s.filter((n) => !(w > SMALL[n])); return s[(Math.imul(Math.floor(it.x * 41) ^ Math.floor(it.z * 29), 0x9e3779b1) >>> 16) % s.length]; };
// tarred and painted things, bleached and rusted by the sea
const ONE = [1, 1, 1], WOOD = [2.1, 2.5, 3], GAIN = { ship: WOOD, bow: WOOD, stern: WOOD, cask: [1.4, 1.6, 1.8], anchor: [8, 3.6, 1.7] };
function record(it, t, r, z0, lod) {
  const f = fitOf(t, r), R = it.R, D = it.df, a = f.A, o = f.o, lx = D ? D[0] + D[2] * 0.5 : 0, lz = D ? D[1] + D[3] * 0.5 : 0, M = new Float32Array(12); // (lx, lz: a placement's lean)
  for (let c = 0; c < 3; c++) {
    const p = R[c * 3] * it.sx, q = R[c * 3 + 1] * it.sy + (R[c * 3] * lx * it.sx + R[c * 3 + 2] * lz * it.sz), d = R[c * 3 + 2] * it.sz;
    for (let k = 0; k < 3; k++) M[k * 3 + c] = p * a[k] + q * a[3 + k] + d * a[6 + k];
    M[9 + c] = p * o[0] + q * o[1] + d * o[2] + (c === 0 ? it.x : c === 1 ? it.y : it.z);
  }
  let h = (Math.imul(Math.floor(it.x * 37), 0x9e3779b1) ^ Math.imul(Math.floor(it.z * 37), 0x85ebca6b) ^ Math.floor(o[0] * 977)) >>> 0;
  const rnd = () => { h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296 - 0.5; };
  const v = 1.12 * (1 + 0.32 * rnd()), k = [it.cr * v * (1 + 0.16 * rnd()), it.cg * v * (1 + 0.16 * rnd()), it.cb * v * (1 + 0.16 * rnd())], C = new Float32Array(8);
  for (let c = 0; c < 3; c++) { C[c] = f.tone[c] * k[c]; C[4 + c] = f.tip[c] * k[c]; }
  // (pale tints were made for shaded shapes: on these they glare)
  if (!r.color) for (const b of [0, 4]) { const l = C[b] * 0.3 + C[b + 1] * 0.55 + C[b + 2] * 0.15, m = b ? 0.62 : 0.5; if (l > m * 0.6) { const g = (m * 0.6 + (m * 0.4) * (1 - Math.exp(-(l - m * 0.6) / (m * 0.4)))) / l; for (let c = 0; c < 3; c++) C[b + c] *= g; } }
  if (r.color) { const w = 1.15 + 0.2 * rnd(), G = GAIN[r.name] || ONE; C[0] = it.cr * w * 1.15 * G[0]; C[1] = it.cg * w * G[1]; C[2] = it.cb * w * G[2]; }
  if (it.dead) { const g = 0.14 + 0.06 * rnd(); C[0] = C[4] = g * 1.05; C[1] = C[5] = g; C[2] = C[6] = g * 0.62; }
  const S = r.box, cx = (S[0] + S[3]) / 2, cy = (S[1] + S[4]) / 2, cz = (S[2] + S[5]) / 2, hx = (S[3] - S[0]) / 2, hy = (S[4] - S[1]) / 2, hz = (S[5] - S[2]) / 2;
  C[3] = 1 / (S[4] - S[1]); C[7] = r.color ? f.grow : 0.85;
  const at = (c) => M[c] * cx + M[3 + c] * cy + M[6 + c] * cz + M[9 + c], x = at(0), y = at(1), z = at(2);
  const rad = Math.sqrt((M[0] ** 2 + M[1] ** 2 + M[2] ** 2) * hx * hx + (M[3] ** 2 + M[4] ** 2 + M[5] ** 2) * hy * hy + (M[6] ** 2 + M[7] ** 2 + M[8] ** 2) * hz * hz);
  return { rc: r, x, y, z: z0 + z, oz: z0, r: rad, M, C, q: -1, h: 9, far: lod };
}
// What rests on a scan rests on its own surface. The choice is made here, then (it.scn); without it the built shape stays
const seatOf = (it) => {
  const t = it.tpl;
  if (!scans.on || it.raw || it.drape || !(t.scan || t.parts)) return null;
  const P = t.scan ? [t] : t.parts, R = P.map((p) => scans.ready(nameOf(p, it)));
  if (!R.every(Boolean)) { it.raw = true; return null; }
  it.scn = t.scan ? R[0] : R;
  const M = t._seats ||= new Map(), key = R.map((r) => r.name).join();
  let q = M.get(key);
  if (!q) M.set(key, (q = seat(P.map((p, i) => [R[i], fitOf(p, R[i])]), t.bare)));
  return q;
};
function seat(L, bare) { // the second level of each, in the template's space
  const b = { P: [], N: [], C: [], F: [], I: [] };
  const add = (p, n, I, A, o) => {
    const v0 = b.P.length / 3, w = [0, 1, 2].map((c) => 1 / (A[c] ** 2 + A[3 + c] ** 2 + A[6 + c] ** 2));
    for (let i = 0; i < p.length; i += 3) {
      const u = [0, 1, 2].map((r) => A[r * 3] * w[0] * n[i] + A[r * 3 + 1] * w[1] * n[i + 1] + A[r * 3 + 2] * w[2] * n[i + 2]), l = 1 / (Math.hypot(...u) || 1);
      for (let r = 0; r < 3; r++) { b.P.push(A[r * 3] * p[i] + A[r * 3 + 1] * p[i + 1] + A[r * 3 + 2] * p[i + 2] + o[r]); b.N.push(u[r] * l); }
    }
    for (let i = 0; i < I.length; i++) b.I.push(I[i] + v0);
  };
  for (const [r, f] of L) { const g = r.lods[1]; add(g.attributes.position.array, g.attributes.normal.array, g.index.array, f.A, f.o); }
  if (bare) add(bare.pos, bare.nor, bare.idx, [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0]);
  return new Template(b);
}
const HIDE = { low: { near: 45, mid: 100 }, medium: { near: 58, mid: 120 }, high: { near: 70, mid: 150 } };

// Placements of a chunk's batches that have a scan: null, or { far: batch -> what is left of it to merge, jobs }
export function scanSplit(ctx, batches) {
  if (!scans.on || !batches) return null;
  const list = [], far = new Map(), D = HIDE[ctx.tier] || HIDE.high;
  for (const b of batches) {
    if (b && b.inst && b.items && b.items.length && b.tpl.scan) { // instanced copies (nb4 IBatch): all or none
      const D1 = (b.lod && D[b.lod]) || 1e9, rs = b.items.map((it) => (it.raw ? null : scans.ready(nameOf(it.tpl, it))));
      if (rs.every(Boolean)) { b.items.forEach((it, i) => list.push(record(it, it.tpl, rs[i], -ctx.s0, D1))); far.set(b, null); }
      continue;
    }
    if (!(b instanceof Batch)) continue;
    let v = null;
    const its = b.items, hide = (b.lod && D[b.lod]) || 1e9;
    for (let i = 0; i < its.length; i++) {
      const it = its[i], t = it.tpl;
      let put = it;
      if (t && t.scan && !it.drape && !it.raw) {
        const r = it.scn || scans.ready(nameOf(t, it)); if (r) { list.push(record(it, t, r, -ctx.s0, hide)); put = null; }
      } else if (t && t.parts && !it.raw) {
        let ok = true; const rs = it.scn || t.parts.map((p) => scans.ready(nameOf(p, it)) || (ok = false));
        if (ok) { t.parts.forEach((p, k) => list.push(record(it, p, rs[k], -ctx.s0, hide))); put = t.bare ? { ...it, tpl: t.bare } : null; }
      }
      if (put !== it && !v) { v = Object.create(b); v.items = its.slice(0, i); }
      if (v && put) v.items.push(put);
    }
    if (v) { v.vc = 0; v.ic = 0; for (const it of v.items) { v.vc += it.tpl.vc; v.ic += it.tpl.idx.length; } far.set(b, v); }
  }
  if (!list.length) return null;
  return { far, jobs: [{ build() {
    const h = scans.add(list), o = new THREE.Object3D(); o.matrixAutoUpdate = false;
    o.geometry = { boundingSphere: null, dispose: h.drop }; // (the pipelines dispose part.geometry with the chunk)
    o.userData.scans = list;
    return o;
  } }] };
}
