// Far schools: big schools of the zone's own silvery fish, well off the route, drawn entirely on the GPU.
// One draw call per school: the card geometry (build.js buildCard, 20 triangles) instanced a few hundred to a few
// thousand times; every fish's place, heading, tail beat and roll come from a per-fish seed and a handful of
// per-school uniforms in the vertex shader. No per-fish CPU work at all (the CPU places a school, fades it and
// retires it). Three shapes: a milling torus, a streaming ribbon and a loose ball.
//
// Scenery only: no labels, picking, camera subjects, audio, separation or obstacles. They stay at least 25 m from
// the route line, so a card is never seen as a card, and they are placed in open water only: above the floor and
// below the surface over their whole footprint, never under a cave or ice roof, clear of registered obstacles, in a
// sunlit zone that weighs >= 0.4 where they swim, by day.
//
// Invariants: meshes are children of `world` at global coordinates (z = -s), all shader maths is in the school's own
// frame, and every rate is a whole number of cycles per 4096 s wrap of uTime, so neither a floating-origin rebase nor
// the time wrap moves a fish. reset() (zone jump) removes every school.
import * as THREE from 'three';
import { applyWater } from '../water.js';
import { BIOMES } from '../biomes.js';
import { Obstacles } from '../obstacles.js';
import { mulberry32 } from '../noise.js';
import { buildCard, hasCard } from './build.js';
import { SPECIES } from './species.js';
import { TABLES } from './director.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const WRAP = 4096;      // seconds: the shader time wrap (main.js)
const MIN_OFF = 25;     // metres between a school's nearest edge and the route line
// per tier: [schools at once, fish per school at most, seconds between spawns (min, max)]
const TIER = { low: [1, 300, 30, 60], medium: [2, 900, 18, 40], high: [3, 1800, 12, 30], ultra: [4, 3000, 10, 24] };
const SHAPES = ['torus', 'ribbon', 'ball'];

const VERT_HEAD = /* glsl */`
attribute vec4 aG;      // part, section v (+1 dorsal .. -1 belly), x / width, -
attribute vec4 aSeed;   // four randoms per fish
uniform float uTime;
uniform vec4 uFsA;      // ring radius | half length | ball radius, width, height, fish length (m)
uniform vec4 uFsB;      // laps (passes) per time wrap, tail beats per wrap, fade 0..1, shape (0 torus, 1 ribbon, 2 ball)
uniform vec4 uFsC;      // direction (+1 / -1), meander amplitude (m), meander waves, flash sweeps per wrap
varying vec3 vFsG;      // section v, roll (0..1), part
#define FS_TAU 6.2831853
`;
// replaces <beginnormal_vertex>: the fish's place in the school, then its own vertex
const VERT_MAIN = /* glsl */`
float fsTw = uTime / ${WRAP}.0; // the time wrap as 0..1: every rate below is a whole number of cycles of it
vec4 fsS = aSeed, fsS2 = fract(aSeed.wzyx * 7.137 + aSeed.yxwz * 3.731);
float fsR = uFsA.x, fsDir = uFsC.x, fsSize = 1.0, fsFlash;
vec3 fsC, fsF;
if (uFsB.w < 0.5) {
  // milling torus: every fish laps the ring at its own radius and height; the inner laps are shorter and quicker
  float rr = fsR + (fsS.y - 0.5) * uFsA.y;
  float n = floor(uFsB.x * fsR / rr * (0.9 + 0.2 * fsS2.x) + 0.5);
  float lap = fsS.x + n * fsTw, a = FS_TAU * lap * fsDir, wa = a * 2.0 + fsS2.y * FS_TAU;
  float c = cos(a), s = sin(a);
  fsC = vec3(c * rr, (fsS.z - 0.5) * uFsA.z + sin(wa) * 0.14 * uFsA.z, s * rr);
  fsF = vec3(-s, cos(wa) * 0.28 * uFsA.z / rr, c) * fsDir;
  fsFlash = FS_TAU * (uFsC.w * fsTw - 2.0 * lap * fsDir);
} else if (uFsB.w < 1.5) {
  // streaming ribbon along x: fish run its length along a slow meander, thin at both ends
  float n = floor(uFsB.x * (0.92 + 0.16 * fsS2.x) + 0.5);
  float u = fract(fsS.x + n * fsTw * fsDir), tp = sqrt(max(sin(3.14159265 * u), 0.0));
  float ph = FS_TAU * (uFsC.z * u + 3.0 * fsTw), pv = FS_TAU * (uFsC.z * 0.5 * u + 2.0 * fsTw) + 1.3;
  fsC = vec3((u - 0.5) * 2.0 * fsR, 0.3 * uFsC.y * sin(pv) + (fsS.z - 0.5) * uFsA.z * tp, uFsC.y * sin(ph) + (fsS.y - 0.5) * uFsA.y * tp);
  fsF = vec3(2.0 * fsR, 0.15 * uFsC.y * cos(pv) * FS_TAU * uFsC.z, uFsC.y * cos(ph) * FS_TAU * uFsC.z) * fsDir;
  fsSize = smoothstep(0.0, 0.06, u) * smoothstep(1.0, 0.94, u);
  fsFlash = FS_TAU * (uFsC.w * fsTw - 3.0 * u);
} else {
  // loose ball: every fish laps its own tilted ring about the centre, quicker near the middle; the ball breathes
  vec3 ax = normalize(vec3(fsS2.x - 0.5, 1.1, fsS2.y - 0.5));
  vec3 e1 = normalize(cross(ax, vec3(0.0, 0.0, 1.0))), e2 = cross(ax, e1);
  float br = 1.0 + 0.07 * sin(FS_TAU * 2.0 * uFsC.w * fsTw);
  float rr = fsR * br * sqrt(0.06 + 0.94 * fsS.y);
  float hh = (fsS.z - 0.5) * 2.0 * sqrt(max(fsR * fsR - rr * rr * 0.9, 0.0));
  float n = floor(uFsB.x * clamp(fsR / (rr + 0.35 * fsR), 0.6, 2.2) * (0.85 + 0.3 * fsS2.z) + 0.5);
  float lap = fsS.x + n * fsTw, a = FS_TAU * lap * fsDir;
  fsC = (e1 * cos(a) + e2 * sin(a)) * rr + ax * hh;
  fsF = (e2 * cos(a) - e1 * sin(a)) * fsDir;
  fsFlash = FS_TAU * (uFsC.w * fsTw - lap * fsDir);
}
fsF = normalize(fsF);
vec3 fsRt = normalize(cross(vec3(0.0, 1.0, 0.0), fsF)), fsUp = cross(fsF, fsRt);
// (a fish is there once the school's fade passes its own threshold: a school gathers and thins out fish by fish)
float fsL = uFsA.w * (0.86 + 0.28 * fsS2.w) * fsSize * smoothstep(0.0, 0.12, uFsB.z - fsS2.z * 0.88);
// the flash that runs through a school: a band of fish rolls a few degrees and their flanks catch the light
float fsFl = pow(max(sin(fsFlash + fsS2.y * 0.8), 0.0), 6.0);
float fsRo = 0.55 * fsFl * (fsS2.x > 0.5 ? 1.0 : -1.0), fsCr = cos(fsRo), fsSr = sin(fsRo);
float fsT = 0.5 - position.z; // 0 nose .. 1 tail tip
float fsBeat = sin(FS_TAU * (floor(uFsB.y * (0.85 + 0.3 * fsS2.x) + 0.5) * fsTw + fsS.w) - fsT * 3.6) * fsT * fsT * 0.085;
vec3 fsP = vec3(position.x + fsBeat, position.y, position.z);
fsP.xy = vec2(fsP.x * fsCr - fsP.y * fsSr, fsP.x * fsSr + fsP.y * fsCr);
vec3 fsN = vec3(normal.x * fsCr - normal.y * fsSr, normal.x * fsSr + normal.y * fsCr, normal.z);
fsP = fsC + (fsRt * fsP.x + fsUp * fsP.y + fsF * fsP.z) * fsL;
vec3 objectNormal = fsRt * fsN.x + fsUp * fsN.y + fsF * fsN.z;
vFsG = vec3(aG.y, fsFl, aG.x);
`;
const FRAG_HEAD = /* glsl */`
uniform vec4 uFsD;      // dorsal colour (linear), sheen
uniform vec4 uFsE;      // flank and belly colour
uniform vec4 uFsF;      // fin colour
varying vec3 vFsG;
`;
const FRAG_COLOR = /* glsl */`
diffuseColor.rgb = vFsG.z > 2.5 ? uFsF.rgb : mix(uFsE.rgb, uFsD.rgb, smoothstep(-0.3, 0.55, vFsG.x));
`;
// before the fog: the silvery skin (as FRAG_SHEEN in shader.js, cut down). A flank is a vertical mirror: side-on it
// reflects the dim water beside it; the roll above swings the reflection into the bright window overhead and the
// flank blinks, a band of fish at a time.
const FRAG_SHEEN = /* glsl */`
{
  vec3 fsWn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  vec3 fsRd = reflect(normalize(vWPos - cameraPosition), fsWn);
  float fsDb = max(0.0, uSurfaceY - vWPos.y), fsUp = clamp(fsRd.y, 0.0, 1.0);
  float fsFlank = 1.0 - smoothstep(0.4, 0.95, abs(vFsG.x));
  vec3 fsEnv = waterColor(fsRd) * exp(-uLightSigma * fsDb * 0.6) * (0.35 + 0.65 * uAmbientScale) * 0.4;
  fsEnv += uSunColor * uSunScatter * exp(-uLightSigma * fsDb) * (0.3 * fsUp * fsUp * fsUp + 0.5 * smoothstep(0.6, 0.78, fsRd.y) * fsFlank * uFsD.w);
  outgoingLight += fsEnv * (uFsD.w * (1.0 - 0.6 * uNight) * skyVis(vWPos));
}
`;
const FOG_LINE = 'outgoingLight = waterFog(outgoingLight, vWPos);';
function patch(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <beginnormal_vertex>', VERT_MAIN)
    .replace('#include <begin_vertex>', 'vec3 transformed = fsP;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <color_fragment>', FRAG_COLOR)
    .replace(FOG_LINE, FRAG_SHEEN + FOG_LINE);
}
// One material per school: its own uniform objects, one shared program (the same cache key).
function makeMat(uniforms) {
  const m = new THREE.MeshLambertMaterial();
  applyWater(m, { key: 'farschool', uniforms, vertexHead: VERT_HEAD, fragmentHead: FRAG_HEAD, patch });
  return m;
}
const newUniforms = () => ({
  uFsA: { value: new THREE.Vector4(1, 1, 1, 0.2) }, uFsB: { value: new THREE.Vector4(1, 1, 0, 0) }, uFsC: { value: new THREE.Vector4(1, 0, 1, 1) },
  uFsD: { value: new THREE.Vector4(0.1, 0.1, 0.1, 0) }, uFsE: { value: new THREE.Vector4(0.8, 0.8, 0.8, 0) }, uFsF: { value: new THREE.Vector4(0.3, 0.3, 0.3, 0) },
});

// A species of a zone's own table that reads as a far school: silvery, schooling, a fish-like plan with a card,
// not a glowing deep-water fish, and not so small that it is under two pixels at 25 m.
const SCHOOLING = new Set(['school', 'bait', 'mill']);
function farSpecies(key) {
  const T = TABLES[key], out = [];
  if (!T || !T.list) return out;
  for (const row of T.list) {
    const sp = SPECIES[row[0]];
    if (!sp || !sp.beh || !SCHOOLING.has(sp.beh.kind) || !hasCard(sp) || !sp.col) continue;
    const L = (sp.size[0] + sp.size[1]) * 0.5;
    if ((sp.sheen ?? 0) < 0.7 || (sp.glow ?? 0) > 0 || sp.beh.n[1] < 30 || L < 0.12 || L > 1.5) continue;
    // (bigger fish read as fish from further off: a sardine at 30 m is a glint, a jack is a jack)
    out.push([sp, row[1] * clamp(L / 0.4, 0.5, 2)]);
  }
  return out;
}

const _col = new THREE.Color(), _sph = new THREE.Sphere();
export class FarSchools {
  // mode: null / '' = on, '0' = off, a shape name forces that shape (debug: ?far=torus|ribbon|ball)
  constructor(sys, mode = null) {
    this.sys = sys;
    const T = TIER[sys.env.tier] || TIER.high;
    this.max = T[0]; this.maxFish = T[1]; this.gap0 = T[2]; this.gap1 = T[3];
    this.enabled = mode !== '0';
    this.force = SHAPES.includes(mode) ? mode : null;
    this.rng = mulberry32((sys.seed ^ 0x5fa7c3d1) >>> 0);
    this.list = []; this.cool = 3; this.t = 0; this.fish = 0; this.tris = 0; this.vis = 0;
    this._q = []; this._cand = new Map();
    // the program is compiled at boot with everything else (main.js precompile): a school of one fish, fade 0 (every
    // vertex collapses to a point), which leaves the scene on the first frame; its material stays alive, so the
    // program is never released and a new school costs no compile
    this.warm = null; this.warmMat = null;
    if (this.enabled) {
      const sp = SPECIES.sardine || Object.values(SPECIES).find((s) => s && hasCard(s));
      if (sp) { this.warm = this._mesh(sp, 1, newUniforms(), 1); this.warmMat = this.warm.material; sys.world.add(this.warm); }
    }
  }

  stats() { return { schools: this.list.length, fish: this.fish, tris: this.tris, visible: this.vis }; }

  reset() {
    for (const f of this.list) this._drop(f);
    this.list.length = 0; this.fish = 0; this.tris = 0; this.vis = 0; this.cool = 3; this.t = 0;
  }

  _mesh(sp, n, uniforms, rad) {
    const g = buildCard(sp), geo = new THREE.InstancedBufferGeometry(), seeds = new Float32Array(n * 4), rng = this.rng;
    for (let i = 0; i < seeds.length; i++) seeds[i] = rng();
    geo.setIndex(new THREE.BufferAttribute(g.idx, 1));
    geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(g.nor, 3));
    geo.setAttribute('aG', new THREE.BufferAttribute(g.g, 4));
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    geo.instanceCount = n;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), rad); // (positions come from the shader: the school's reach)
    const mesh = new THREE.Mesh(geo, makeMat(uniforms));
    mesh.name = 'farschool:' + sp.key; mesh.userData.tris = g.tris;
    mesh.matrixAutoUpdate = false; mesh.raycast = () => {};
    return mesh;
  }
  _drop(f) {
    this.sys.world.remove(f.mesh);
    f.mesh.geometry.dispose(); f.mesh.material.dispose();
  }

  update(dt, time, c) {
    if (!this.enabled) return;
    const sys = this.sys;
    if (this.warm && dt > 0) { sys.world.remove(this.warm); this.warm.geometry.dispose(); this.warm = null; } // (material kept: see the constructor)
    const fogD = sys.fogD, night = sys.U.uNight ? sys.U.uNight.value : 0, list = this.list;
    let vis = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const f = list[i];
      const dx = f.x - c.x, dy = f.y - c.y, ds = f.s - c.s, d = Math.hypot(dx, dy, ds);
      // gone once it is past the haze, well behind the craft (its slot is worth more ahead), or (never by placement) too near
      const ok = !f.dying && night < 0.75 && d < fogD * 1.05 + f.ext && d - f.ext > MIN_OFF - 7 && ds > -(f.ext + Math.max(40, fogD * 0.3));
      f.fade = clamp(f.fade + dt * (ok ? 0.28 : -0.45), 0, 1);
      if (!ok && (f.fade <= 0 || d > fogD * 1.3 + f.ext)) { this._drop(f); list.splice(i, 1); this.fish -= f.n; this.tris -= f.n * f.mesh.userData.tris; continue; }
      f.uni.uFsB.value.z = f.fade;
      _sph.center.set(f.x, f.y, -f.s - c.Oz); _sph.radius = f.ext;
      if (c.frustum.intersectsSphere(_sph)) vis++;
    }
    this.vis = vis;
    if (dt <= 0) return;
    this.cool -= dt; this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.5;
    if (list.length >= this.max || this.cool > 0 || night > 0.55 || sys._resetPending) return;
    for (let k = 0; k < 3; k++) {
      if (this._spawn(c, null)) { this.cool = this.gap0 + (this.gap1 - this.gap0) * this.rng(); break; }
    }
  }

  // Debug (and tests): one school now, close ahead, if a spot is found. shape: 'torus' | 'ribbon' | 'ball' | null;
  // key: a species key, or null for one of the zone's own.
  spawn(shape = null, tries = 40, key = null) {
    for (let k = 0; k < tries; k++) { const f = this._spawn(this.sys.ctx, shape, true, key); if (f) { f.fade = 1; return f; } }
    return null;
  }

  _spawn(c, shape, near = false, spKey = null) {
    const sys = this.sys, sh = sys.shape, rng = this.rng, fogD = sys.fogD;
    // where: ahead in the haze on either flank, where a fish is still a speck: the school gathers there unseen and the
    // craft's travel brings it past the side
    const u = fogD * (near ? 0.12 + 0.2 * rng() : 0.4 + 0.35 * rng()), s0 = c.s + u;
    // the zone it swims in, and that zone's own schooling fish
    const ws = sys.seq.weights(s0);
    let key = null, w = 0;
    for (const e of ws) if (e.w > w) { w = e.w; key = e.key; }
    const B = BIOMES[key];
    if (!B || w < 0.4 || !(B.sun >= 0.5)) return null; // (lamp-lit and night zones: nothing reads beyond the lamps)
    let cand = this._cand.get(key);
    if (!cand) { cand = farSpecies(key); this._cand.set(key, cand); }
    if (!cand.length) return null;
    let tot = 0; for (const e of cand) tot += e[1];
    let r = rng() * tot, sp = cand[0][0];
    for (const e of cand) { r -= e[1]; if (r <= 0) { sp = e[0]; break; } }
    if (spKey && SPECIES[spKey] && hasCard(SPECIES[spKey])) sp = SPECIES[spKey];
    const L = (sp.size[0] + sp.size[1]) * 0.5, kind = sp.beh.kind;
    if (!shape) shape = this.force;
    if (!shape) {
      const q = rng();
      shape = kind === 'mill' ? (q < 0.6 ? 'torus' : q < 0.85 ? 'ribbon' : 'ball') : kind === 'bait' ? (q < 0.45 ? 'ball' : q < 0.75 ? 'torus' : 'ribbon')
        : L > 0.85 ? (q < 0.6 ? 'ribbon' : 'torus') : (q < 0.45 ? 'ribbon' : q < 0.8 ? 'torus' : 'ball');
    }
    // how many, and from that the school's size: bait fish pack tight (1.5 body lengths between neighbours: a far bait
    // school reads as one glittering mass), bigger fish keep 1.4-2.2 lengths
    let n = Math.round(Math.min(this.maxFish * (0.55 + 0.45 * rng()), sp.beh.n[1] * (L > 0.8 ? 4 : 8)));
    const cell = ((L < 0.3 ? 1.5 : clamp(2.6 - L, 1.4, 2.2)) * L) ** 3, ampK = 0.4 + 0.4 * rng(), waves = 1 + Math.round(rng() * 1.4);
    let R, W, H, amp, ext, half, pad, vert;
    const size = () => {
      const V = n * cell;
      amp = 0; half = 0;
      if (shape === 'torus') { R = Math.cbrt(V / 1.234); W = 0.5 * R; H = 0.5 * R; pad = R + W * 0.5; ext = pad + L; }
      else if (shape === 'ball') { R = Math.cbrt(V / 4.19); W = H = 2 * R; pad = R * 1.08; ext = pad + L; }
      else { const k = Math.cbrt(V / 3.05); R = 4.2 * k; W = 1.1 * k; H = 0.7 * k; amp = ampK * k; half = R; pad = amp + W * 0.5; ext = Math.hypot(R, pad) + L; }
      vert = H + 0.6 * amp;
    };
    size();
    // off the route: beyond the flight tube and the near animals, within the distance at which this fish still reads
    // as a fish (about 150 body lengths: sardines stay just beyond the tube, tuna and barracuda range further out)
    const lMin = MIN_OFF + pad + 1, lMax = Math.max(lMin + 4, Math.min(L * 150, fogD * 0.5));
    const l = (rng() < 0.5 ? -1 : 1) * (lMin + (lMax - lMin) * rng() * rng());
    if (Math.hypot(u, l) > fogD * 0.97) return null;
    const x0 = sh.pathX(s0) + l, top = sys.U.uSurfaceY.value - 1.8;
    // the ribbon runs along the route's direction here (the lie of the reef), a little askew
    const slope = (sh.pathX(s0 + 8) - sh.pathX(s0 - 8)) / 16, th = Math.atan2(1, slope) + (shape === 'ribbon' ? (rng() - 0.5) * 0.5 : 0);
    const ux = Math.cos(th), us = Math.sin(th); // the school's local +x in (x, s)
    // open water over its footprint: the highest floor under it, no roof over it. Shallow water gets a smaller school
    // that fits between the floor and the surface (none under 60 fish).
    let fmax;
    const NP = shape === 'ribbon' ? 21 : 9, reg = sys.env && sys.env.obstacles, q = this._q;
    const P = this._p || (this._p = new Float64Array(42));
    for (let pass = 0; ; pass++) {
      fmax = -1e9;
      for (let i = 0; i < NP; i++) {
        let ax, al; // offsets along the school's x axis and across it
        if (shape === 'ribbon') { ax = ((i / 3 | 0) / 6 - 0.5) * 2 * R; al = ((i % 3) - 1) * pad; } else if (i === 8) ax = al = 0;
        else { const a = (i / 8) * TAU, rr = shape === 'torus' ? R : R * 0.9; ax = Math.cos(a) * rr; al = Math.sin(a) * rr; }
        const x = x0 + ax * ux - al * us, s = s0 + ax * us + al * ux;
        if (sh.ceilingAt(x, s) < 2) return null; // a cave or ice roof below the surface
        const fl = sh.floorAt(x, s);
        if (fl > fmax) fmax = fl;
        P[i * 2] = x; P[i * 2 + 1] = s;
      }
      const room = top - (fmax + 2);
      if (vert <= room) break;
      if (pass) return null;
      n = Math.floor(n * ((room * 0.92) / vert) ** 3);
      if (!(n >= 60)) return null;
      size();
    }
    // clear of the route over its whole length
    for (let s = s0 - half - 30; s <= s0 + half + 30; s += 6) {
      const px = sh.pathX(s) - x0, ps = s - s0, t = clamp(px * ux + ps * us, -half, half);
      if (Math.hypot(px - t * ux, ps - t * us) < pad + MIN_OFF) return null;
    }
    if (shape === 'ribbon' && (sys.seq.weightOf(s0 - R * us, key) < 0.4 || sys.seq.weightOf(s0 + R * us, key) < 0.4)) return null;
    const lo = fmax + 2 + vert * 0.5, hi = top - vert * 0.5;
    const y = clamp(sh.pathY(s0) + (rng() * 9 - 5), lo, hi);
    if (reg && reg.count) { // registered rock, hulls and big props
      const rad = (shape === 'torus' ? W * 0.5 : shape === 'ball' ? R * 0.5 : W * 0.5) + Math.max(1.5, vert * 0.5);
      for (let i = 0; i < NP; i++) {
        reg.query(P[i * 2], P[i * 2 + 1], rad + 2, q);
        for (let j = 0; j < q.length; j++) if (Obstacles.dist(q[j], P[i * 2], y, P[i * 2 + 1], null) < rad) return null;
      }
    }
    // swimming: a cruise speed by size, as whole laps (or passes) and whole tail beats per time wrap
    const v = clamp(2.2 * L ** 0.6, 0.7, 2.6);
    const laps = Math.max(1, Math.round((v * WRAP) / (shape === 'ribbon' ? 2 * R : TAU * R)));
    const beats = Math.round(clamp(2.2 / Math.sqrt(L), 1.6, 5.5) * WRAP);
    const uni = newUniforms();
    uni.uFsA.value.set(R, W, H, L);
    uni.uFsB.value.set(laps, beats, 0, shape === 'torus' ? 0 : shape === 'ribbon' ? 1 : 2);
    uni.uFsC.value.set(rng() < 0.5 ? -1 : 1, amp, waves, Math.round(WRAP / (5 + 5 * rng())));
    const C = sp.col;
    _col.setHex(C.d); uni.uFsD.value.set(_col.r, _col.g, _col.b, sp.sheen ?? 0.8);
    _col.setHex(C.b); uni.uFsE.value.set(_col.r, _col.g, _col.b, 0);
    _col.setHex(C.f ?? C.d); uni.uFsF.value.set(_col.r, _col.g, _col.b, 0);
    const mesh = this._mesh(sp, n, uni, ext);
    mesh.position.set(x0, y, -s0);
    // local +x -> (ux, 0, -us) in world (x, y, z = -s)
    mesh.rotation.y = Math.atan2(us, ux);
    mesh.updateMatrix();
    sys.world.add(mesh);
    const f = { mesh, uni, sp, shape, n, x: x0, y, s: s0, ext, fade: 0, dying: false };
    this.list.push(f); this.fish += n; this.tris += n * mesh.userData.tris;
    return f;
  }
}
