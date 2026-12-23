// Animals with a real 3D model: modelled bodies with painted skins (models/, CC0, listed in docs/SOURCES.md; made by
// tools/models/convert.mjs), drawn by the creature material with the same swimming motion as the bodies of build.js.
//
//   Models.pick(sp)      the species as a group should use it now: a copy with its model once that is loaded, else `sp`
//                        itself (the body of build.js), and the load starts. So nothing ever waits for a download, and a
//                        file that cannot be had costs only the looks.
//   Models.zone(keys)    load what these species need (boot, zone jumps, the zone ahead)
//   Models.tick()        once a frame: hands one finished picture to the GPU, drops what has not been used for longest
//
// A model file (.bin, gzip) holds the detail levels LOD 0 .. -4, and -hi.bin LOD +1 (high and ultra only). Vertices carry the same parts as build.js (aG: part,
// uv packed in one number, hinge or place along the fin, height on the body or reach of the fin), see decode().
import { scaleHinge } from './hinge.js';
import * as THREE from 'three';
import { USE } from './modellist.js';
import { VER } from './modelver.js';

const DIR = 'models/';
const CAP = { low: 24, medium: 32, high: 44, ultra: 60 };
const _use = new Map(); // species key -> its row of USE, or null
export function useOf(key) {
  let u = _use.get(key);
  if (u === undefined) { u = USE[key] || null; if (typeof u === 'string') u = { m: u }; _use.set(key, u); }
  return u;
}

async function gunzip(buf) {
  const b = new Uint8Array(buf);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf; // (a server may have unpacked it already)
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

// -> { meta, lods: [{ pos, nor, g, idx, tris }] } as build.js makes them, finest first
export function decode(buf) {
  const dv = new DataView(buf), jl = dv.getUint32(4, true);
  if (dv.getUint32(0, true) !== 0x314d4242) throw new Error('not a model file');
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl)));
  let o = 8 + jl;
  const take = (T, n) => { const a = new T(buf, o, n); o += (n * T.BYTES_PER_ELEMENT + 3) & ~3; return a; };
  const lods = meta.lods.map(([nv, nt, col]) => { // (col: no uv, the skin's colour at every vertex: a negative number)
    const p = take(Int16Array, nv * 3), q = take(Int8Array, nv * 4), uv = take(Uint16Array, nv * 2), e = take(Int16Array, nv * 2), idx = take(Uint16Array, nt * 3);
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), g = new Float32Array(nv * 4);
    for (let v = 0; v < nv; v++) {
      for (let k = 0; k < 3; k++) { pos[v * 3 + k] = p[v * 3 + k] / 32767 * 2; nor[v * 3 + k] = q[v * 4 + k] / 127; }
      g[v * 4] = q[v * 4 + 3]; g[v * 4 + 1] = (uv[v * 2] * 4096 + uv[v * 2 + 1]) * (col ? -1 : 1) - (col ? 1 : 0); g[v * 4 + 2] = e[v * 2] / 32767 * (q[v * 4 + 3] === 6 ? 16 : 2); if (q[v * 4 + 3] === 2 && e[v * 2]) g[v * 4 + 2] = 10 + e[v * 2] + 32768; g[v * 4 + 3] = e[v * 2 + 1] / 32767 * 2;
    }
    return { pos, nor, g, idx, tris: nt };
  });
  return { meta, lods };
}

export class Models {
  constructor(sys, make) {
    this.sys = sys; this.make = make; this.recs = new Map(); this.list = []; this.up = []; this.running = 0; this.queue = [];
    this.on = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('models') === '0') && typeof DecompressionStream !== 'undefined' && typeof createImageBitmap !== 'undefined';
    const t = sys.env.tier;
    this.cap = CAP[t] || 40; this.px = t === 'low' ? [512, 512] : t === 'medium' ? [1024, 512] : [1024, 1024];
    this.clock = 0;
    // the two programs are compiled with the scene behind the title card (main.js precompile), not in the frame that
    // first shows a model: an instanced mesh that is never drawn carries their materials
    const flat = [0, 1].map(() => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); t.needsUpdate = true; return t; });
    this.warm = this.on ? [false, true].map((own) => {
      const g = new THREE.BufferGeometry(), m = new THREE.InstancedMesh(g, make(flat, own), 1);
      for (const [k, n] of [['position', 3], ['normal', 3], ['aG', 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(3 * n), n));
      m.visible = false; m.frustumCulled = false; sys.world.add(m);
      return m;
    }) : [];
  }
  rec(name) {
    let r = this.recs.get(name);
    if (!r) { r = { name, state: 0, lods: null, meta: null, tex: null, mats: {}, refs: 0, used: 0, done: null, tries: 0, again: 0 }; this.recs.set(name, r); this.list.push(r); }
    return r;
  }
  // state: 0 not here (asked for again after `again`, when a load has failed), 1 on its way, 2 ready
  want(name, first = false) {
    const r = this.rec(name);
    if (r.state !== 0 || !this.on || performance.now() < r.again) return r;
    r.state = 1; r.done = new Promise((ok) => { r.ok = ok; });
    if (first) this.queue.unshift(r); else this.queue.push(r);
    this._pump();
    return r;
  }
  _pump() {
    while (this.running < 4 && this.queue.length) {
      const r = this.queue.shift(); this.running++;
      this._load(r).catch(() => { r.state = 0; r.again = performance.now() + Math.min(300, 5 * 3 ** r.tries++) * 1000; r.ok(false); }).finally(() => { this.running--; this._pump(); });
    }
  }
  async _load(r) {
    const get = async (u) => { const a = await fetch(DIR + u + '?v=' + (VER[r.name] || 0)); if (!a.ok) throw new Error(u + ' ' + a.status); return a; };
    const pic = async (px, s) => createImageBitmap(await (await get(`${px}/${r.name}-${s}.webp`)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const mesh = (s) => (r.lods ? null : get(r.name + s + '.bin').then((a) => a.arrayBuffer()).then(gunzip)), fine = /high|ultra/.test(this.sys.env.tier);
    const [bin, hi, c, n] = await Promise.all([mesh(''), fine ? Promise.resolve(mesh('-hi')).catch(() => null) : null, pic(this.px[0], 'c'), pic(this.px[1], 'n')]);
    r.tries = 0;
    if (bin) { const d = decode(bin); r.lods = [hi ? decode(hi).lods[0] : d.lods[0], ...d.lods]; r.meta = d.meta; }
    r.tex = [c, n].map((im, i) => {
      const t = new THREE.Texture(im);
      t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = i ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = this.sys.env.tier === 'low' ? 1 : 4; t.needsUpdate = true;
      t.onUpdate = () => { im.close(); t.onUpdate = null; };
      return t;
    });
    this.up.push(r);
  }
  // hand pictures to the GPU: all that are waiting (flush: behind the title card), else one a call
  tick(flush = false) {
    this.clock++;
    while (this.up.length) {
      const r = this.up[0], k = r.k || 0;
      try { this.sys.env.renderer.initTexture(r.tex[k]); } catch (e) { /* drawn later, then */ }
      if (k) { this.up.shift(); r.k = 0; r.used = this.clock; r.state = 2; r.ok(true); } else r.k = 1;
      if (!flush) break;
    }
    if ((this.clock & 127) === 0) this._evict();
  }
  _evict() {
    let n = 0; for (const r of this.list) if (r.state === 2) n++;
    while (n > this.cap) {
      let o = null; for (const r of this.list) if (r.state === 2 && r.refs === 0 && (!o || r.used < o.used)) o = r;
      if (!o || this.clock - o.used < 1800) return;
      for (const t of o.tex) t.dispose();
      for (const k in o.mats) o.mats[k].dispose();
      o.tex = null; o.mats = {}; o.state = 0; n--; // (the vertices stay: 1 MB at most, and GeoCache may still hold them)
    }
  }
  mat(r, own) { const k = own ? 'own' : 'tex'; return r.mats[k] || (r.mats[k] = this.make(r.tex, own)); }

  pick(sp) {
    if (!this.on || sp.model) return sp;
    const u = useOf(sp.key);
    if (!u) return sp;
    const r = this.want(u.m, true);
    if (r.state !== 2) return sp;
    r.used = this.clock;
    return this.dress(sp, u, r);
  }
  // the species with its model: same key, same behaviour, its own geometry key
  dress(sp, u, r) {
    let d = u.dressed;
    if (!d || d.model !== r) {
      d = u.dressed = { ...sp, gk: sp.key + '@' + r.name, model: r, modelOwn: !!u.own, modelStep: u.step ?? Math.max(0, r.meta.det - (sp.det ?? 1)) };
      if (!u.own) d.col = { ...sp.col, d: u.tint ?? 0xd0d0d0, a: sp.col.a || 0 };
      if (u.own) { // (24: the drawn body's faint muscle bands; the model has real relief)
        for (const k of ['pat', 'pat2']) if (u[k]) d[k] = u[k]; else if (sp[k]?.[0] === 24) d[k] = [0, 1, 0];
        if (u.col) d.col = { ...sp.col, ...u.col };
      }
      if (u.scale || u.sail || (u.own && r.meta.eye)) d.modelLods = r.lods.map((l, i) => { const e = u.own && r.meta.eye && i < 5 ? eyes(l, r.meta.eye, i) : l; return u.scale || u.sail ? scaled(e, u.scale || [1, 1, 1], u.sail) : e; });
      if (!u.own) d.modelMorphs = u.morphs;
      if (u.sheen !== undefined) d.sheen = u.sheen;
      if (u.rough !== undefined) d.rough = u.rough;
    }
    return d;
  }
  // load the models of these species; resolves when all have arrived or failed
  zone(keys, first = false) {
    const all = [];
    if (this.on) for (const k of keys) { const u = useOf(k); if (u) { const r = this.want(u.m, first); if (r.state === 1) all.push(r.done); else if (r.state === 2) r.used = this.clock; } }
    return Promise.all(all);
  }
}
// The geometry of a dressed species at one level (build.js buildSpecies). modelStep: so many levels coarser, for species built
// lighter than the model (schools; meta.det is the `det` the model's LOD 0 was made for)
// A painted skin has its eyes in the picture; on a relative's own colours they are balls of glass, as on the drawn bodies.
// eye: place, outward normal, radius (one side; the other is its mirror image)
function eyes(l, [x, y, z, nx, ny, nz, r], lod) {
  const n = [10, 8, 6, 5, 4][lod], C = lod < 3 ? [0.79, 0.45, 0] : [0.79, 0], P = [], N = [], G = [], I = [], base = l.pos.length / 3;
  const u = [nz, 0, -nx], ul = Math.hypot(...u) || 1; u[0] /= ul; u[2] /= ul;
  const w = [ny * u[2] - nz * u[1], nz * u[0] - nx * u[2], nx * u[1] - ny * u[0]];
  for (const s of [1, -1]) {
    const b = base + P.length / 3, put = (c, a) => {
      const h = Math.sqrt(1 - c * c), ca = Math.cos(a) * h, sa = Math.sin(a) * h, m = [0, 1, 2].map((k) => [nx, ny, nz][k] * c + u[k] * ca + w[k] * sa);
      P.push(s * (x + r * (m[0] - nx * c * 0.45)), y + r * (m[1] - ny * c * 0.45), z + r * (m[2] - nz * c * 0.45)); N.push(s * m[0], m[1], m[2]); G.push(4, -Math.round(c * 255) - 1, 0, 2);
    };
    put(1, 0); for (const c of C) for (let i = 0; i < n; i++) put(c, i / n * Math.PI * 2);
    const tri = (i, j, k) => (s > 0 ? I.push(i, j, k) : I.push(i, k, j));
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(b, b + 1 + i, b + 1 + j); for (let q = 1; q < C.length; q++) { const o = b + 1 + (q - 1) * n; tri(o + i, o + n + i, o + n + j); tri(o + i, o + n + j, o + j); } }
  }
  const cat = (T, a, c) => { const o = new T(a.length + c.length); o.set(a); o.set(c, a.length); return o; };
  return { ...l, pos: cat(Float32Array, l.pos, P), nor: cat(Float32Array, l.nor, N), g: cat(Float32Array, l.g, G), idx: cat(Uint32Array, l.idx, I), tris: l.tris + I.length / 3 };
}
// (scale: a relative with other proportions, x y z)
// sail: a lower dorsal fin, high only in front (marlin on a sailfish's body)
function scaled(l, [x, y, z], sail) {
  const pos = l.pos.slice(), nor = l.nor.slice(), g = l.g.slice();
  if (sail) for (let v = 0; v < pos.length / 3; v++) if (g[v * 4] === 1 && g[v * 4 + 2] > 1.25) { const r = g[v * 4 + 2] - 1.5, k = Math.min(1, Math.max(0, (pos[v * 3 + 2] - 0.02) / 0.2)); pos[v * 3 + 1] = r + (pos[v * 3 + 1] - r) * sail * (0.3 + 0.7 * k * k); }
  for (let v = 0; v < pos.length; v += 3) {
    pos[v] *= x; pos[v + 1] *= y; pos[v + 2] *= z;
    const a = nor[v] / x, b = nor[v + 1] / y, c = nor[v + 2] / z, k = 1 / (Math.hypot(a, b, c) || 1); nor[v] = a * k; nor[v + 1] = b * k; nor[v + 2] = c * k;
  }
  for (let v = 0; v < g.length; v += 4) if (g[v] === 7) { if (Math.abs(g[v + 2]) < 1.5) g[v + 2] *= x; g[v + 3] *= y; } else if (g[v] === 2 && g[v + 2] > 5) g[v + 2] = 10 + scaleHinge(g[v + 2] - 10, x, y); else if (g[v] === 1 && g[v + 2] > 1.25) g[v + 2] = 1.5 + (g[v + 2] - 1.5) * y; // (a flipper's hinge)
  return { ...l, pos, nor, g };
}
export const modelGeo = (sp, lod) => (sp.modelLods || sp.model.lods)[Math.min(5, Math.max(0, 1 - lod + sp.modelStep))];
