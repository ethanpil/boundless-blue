// Creatures system: procedural species, instanced encounters, behaviours and the encounter director.
// Contract: new Creatures(world, env); update(dt, time, cam); labels(out); subjects(out); reset() (zone jump);
// pickRay(ox, oy, oz, dx, dy, dz, maxDist) (tap to identify).
// Debug URL params: cr=<speciesKey> forces every spawn to that species; crstats=1 logs a summary every 5 s.
import * as THREE from 'three';
import { makeMaterials } from './shader.js';
import { GeoCache, Encounter } from './encounter.js';
import { heroCount, heroVariant } from './build.js';
import { Models, useOf } from './models.js';
import { Director } from './director.js';
import { commonName, FACTS } from './species.js';
import { FX } from './fx.js';
import { Separation } from './sep.js';
import { Background } from './background.js'; // --- farlife ---
import { FarSchools } from './farschool.js';
import { LOAD } from '../load.js';

const _v = new THREE.Vector3(), h3 = Math.hypot;
const LOOSE = new Set(['shoal', 'hover', 'drift', 'colony', 'bed']);
const TAU = Math.PI * 2;
const qs = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
// coastal waters where plankton light up at night / where shrimp eyes shine in the lamp
const NIGHT_SPARK = new Set(['reef', 'softcoral', 'wall', 'kelp', 'seagrass', 'sandflat', 'mangrove', 'tidepool', 'wreck', 'ruins', 'pelagic', 'cave']);
const SHRIMPY = new Set(['reef', 'softcoral', 'wall', 'seagrass', 'sandflat', 'mangrove', 'tidepool', 'wreck', 'ruins', 'kelp']);
const DEEP = new Set(['deepplain', 'abyss', 'vents']);
const BAY_RGB = [0.22, 0.78, 1.0]; // dinoflagellate blue-green (~475 nm)

export class Creatures {
  constructor(world, env) {
    this.world = world; this.env = env;
    this.shape = env.shape; this.seq = env.seq; this.U = env.U; this.seed = env.seed | 0;
    this.mats = makeMaterials();
    this.models = new Models(this, this.mats.model); this._mdT = 0;
    // (96 before background life, whose coarse levels would push out the prewarmed species; 128 before the hero variants,
    // which add a few level-0 builds per turtle / shark / grouper / ray species in the zone)
    this.cache = new GeoCache(152); this._hvN = 0;
    this.enc = [];
    // per-tier budgets: groups (= draw calls), instances, triangles, high-detail close-up twins (extra draw calls)
    // (low: 170k since level-0 twins and the speck level (Encounter._lodTick) cut its triangles per animal by ~half:
    // the headroom left for new groups is about what 260k left before)
    const T = { low: [0.6, 26, 1800, 170000, 3], medium: [0.85, 30, 2500, 360000, 4], high: [1, 34, 3000, 460000, 5], ultra: [1.15, 40, 3600, 600000, 8] }[env.tier] || [1, 34, 3000, 460000, 5];
    this.tierScale = T[0];
    this.maxEnc = T[1]; this.maxInstances = T[2]; this.maxTris = T[3]; this.maxNear = T[4];
    this._budget = T; this._loadK = 1; // (LOAD: load.js)
    this.instances = 0; this.trisTotal = 0;
    this.nearActive = 0; this.lodQueue = new Map();
    this.forceSpecies = qs.get('cr');
    this.logStats = qs.get('crstats') === '1';
    this.fx = new FX(world, env.U);
    this.director = new Director(this);
    // --- farlife --- background life off the route and behind the camera (background.js): its own list, which the
    // director, separation, camera subjects and audio never walk, and its own animal / triangle totals, so the director
    // budgets exactly as before; the background gives way to keep the sum within the tier's maxTris
    this.bg = []; this.bgLife = new Background(this); this.bgBuild = 0; this.bgInst = 0; this.bgTris = 0;
    // far schools (farschool.js): big distant schools drawn wholly on the GPU; scenery with its own budget, outside
    // every list above (?far=0 turns them off, ?far=torus|ribbon|ball forces a shape)
    this.far = new FarSchools(this, qs.get('far'));
    this.sep = new Separation(this);
    this.frustum = new THREE.Frustum();
    this._pm = new THREE.Matrix4();
    this.lastS = null; this.camSpeed = 3; this.fogD = 130;
    this.ctx = { s: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, speed: 3, Oz: 0, frustum: this.frustum, jumped: false, fx: 0, fz: -1 };
    this.stats = { enc: 0, visible: 0, instances: 0, tris: 0, ms: 0, bg: 0, bgVisible: 0, bgTris: 0 };
    this._logT = 0; this._sparkAcc = 0; this._wakeAcc = 0; this._eyeAcc = 0;
    this._wk = { bow: 0, d: 0, a: 0, hx: 0, hz: -1, turn: 0, n: 0 }; // --- react --- the craft's glowing wake (_craftWake)
    this._idleQueued = false; this._resetPending = false;
    this._idleCb = (deadline) => {
      this._idleQueued = false;
      // not during a zone jump: ctx.s may still be the old position, and looking it up in the restarted
      // sequence (often kilometres ahead of the new start) grew and pruned it away from the camera
      if (this._resetPending) return;
      let k = 0;
      for (const [key, q] of this.lodQueue) { // LOD levels requested by encounters first (close passes)
        if (k >= 3 || !(deadline.timeRemaining() > 6 || (k === 0 && deadline.didTimeout))) break;
        this.lodQueue.delete(key);
        this.cache.prebuild(q.sp, q.lod); k++;
      }
      for (; k < 3 && (deadline.timeRemaining() > 8 || (k === 0 && deadline.didTimeout)); k++) {
        const sp = this.director.nextPrewarm(this.ctx);
        if (!sp) break;
        this.cache.prebuild(sp);
        if (this.models.on && useOf(sp.key)) { this.models.zone([sp.key]); continue; }
        // hero species: one of the other builds too, so the first group already has a choice (heroPick queues the rest)
        const nv = heroCount(sp);
        if (nv > 1) this.wantLod(heroVariant(sp, 1 + this._hvN++ % (nv - 1)), 0);
      }
    };
  }

  // An encounter wants a geometry level that is not built yet: build it in idle time.
  wantLod(sp, lod) { const k = (sp.gk || sp.key) + '|' + lod; if (!this.lodQueue.has(k) && this.lodQueue.size < 24) this.lodQueue.set(k, { sp, lod }); }

  // Label overlay (`i` key): one entry per visible group, anchored on a visible instance near its centre
  // (two for large schools). GLOBAL coordinates (z = -s). Notable species carry a one-line fun fact.
  labels(out) {
    const camera = this.env.camera, cp = camera.position, maxD = this.fogD * 0.7, v = _v, Oz = this.ctx.Oz;
    for (let li = 0; li < 2; li++) for (const e of li ? this.bg : this.enc) {
      if (!e.visible || e.dist > (li ? Math.min(maxD, 35) : maxD) || e.fade < 0.5) continue; // (far background life: no label clutter)
      const name = e._label || (e._label = commonName(e.sp)), fact = FACTS[e.sp.key];
      const b = e.bounds, step = Math.max(1, Math.floor(e.n / 40));
      let best = -1, bd = 1e9, far = -1, fd = -1;
      for (let i = 0; i < e.n; i += step) {
        v.set(e.P[i * 3], e.P[i * 3 + 1], e.anchorZ + e.P[i * 3 + 2] - Oz);
        if (!this.frustum.containsPoint(v) || v.distanceTo(cp) > maxD) continue;
        const dx = e.P[i * 3] - b.x, dy = e.P[i * 3 + 1] - b.y, dz = e.P[i * 3 + 2] - b.z, dc = dx * dx + dy * dy + dz * dz;
        if (dc < bd) { bd = dc; best = i; }
        if (dc > fd) { fd = dc; far = i; }
      }
      if (best < 0) continue;
      const lift = e.SZ[best] * (e.sp.plan === 'jelly' || e.sp.plan === 'octopus' ? 0.8 : 0.45);
      const l = { name, x: e.P[best * 3], y: e.P[best * 3 + 1] + lift, z: e.anchorZ + e.P[best * 3 + 2] };
      if (fact) l.fact = fact;
      out.push(l);
      if (e.n >= 40 && far >= 0 && fd > 36) out.push({ name, x: e.P[far * 3], y: e.P[far * 3 + 1] + lift, z: e.anchorZ + e.P[far * 3 + 2] });
    }
    return out;
  }

  // Things worth filming within ~70 m, for the documentary camera (called a few times per second).
  // GLOBAL coords (z = -s), velocity in m/s, r = body radius (m). Big animals and small groups are listed
  // one by one; schools and shoals as one subject at their centre.
  subjects(out) {
    const cp = this.env.camera.position, Oz = this.ctx.Oz;
    for (const e of this.enc) {
      if (e.done || e.fade < 0.3 || e.dist > 70) continue;
      // an animal in the middle of a moment (play, a hunt, somersaults, a curious pass) is what the camera should be
      // on, and it slows down for interest >= 0.7
      const et = e.event && e.event.type;
      const P = e.P, V = e.V, az = e.anchorZ, it = !et ? e.interest : et !== 'curious' ? Math.max(e.interest, 0.9) : e.baseSize >= 0.5 ? Math.max(e.interest, 0.75) : e.interest;
      if (e.n <= 4 || (it >= 0.65 && e.n <= 8)) {
        for (let i = 0; i < e.n; i++) {
          const x = P[i * 3], y = P[i * 3 + 1], z = az + P[i * 3 + 2];
          const dx = x - cp.x, dy = y - cp.y, dz = z - Oz - cp.z;
          if (dx * dx + dy * dy + dz * dz > 4900) continue;
          out.push({ id: e.uid * 1000 + i, key: e.sp.key, x, y, z, vx: V[i * 3], vy: V[i * 3 + 1], vz: V[i * 3 + 2], r: e.SZ[i] * 0.5, interest: it });
        }
      } else {
        const b = e.bounds, z = az + b.z, dx = b.x - cp.x, dy = b.y - cp.y, dz = z - Oz - cp.z;
        if (dx * dx + dy * dy + dz * dz > 4900) continue;
        const interest = e.n >= 40 ? Math.max(0.6, it) : Math.max(it, e.n >= 15 ? 0.3 : 0.2);
        if (e.inspect >= 0 && e.inspect < e.n) { // the one that comes over to look at the camera is worth a look back
          const i = e.inspect, i3 = i * 3;
          if (h3(P[i3] - cp.x, P[i3 + 1] - cp.y, az + P[i3 + 2] - Oz - cp.z) < Math.max(3.5, e.SZ[i] * 14)) { out.push({ id: e.uid * 1000 + Math.min(i, 998), key: e.sp.key, x: P[i3], y: P[i3 + 1], z: az + P[i3 + 2],
            vx: V[i3], vy: V[i3 + 1], vz: V[i3 + 2], r: e.SZ[i] * 0.5, interest: 0.8, grp: b, grpZ: z }); continue; }
        }
        if (e.n <= 16 || (LOOSE.has(e.kind) && b.r > 3 && e.dist < b.r + 6)) { // a small or scattered group: one of its members (the middle of the group is often empty water)
          let i = e.watchI | 0, i3 = i * 3;
          const f = this.env.camDirector ? this.env.camDirector.heading : null;
          const q = (j) => { // distance, more for what lies off the craft's heading; animals already passed are out
            const x = P[j * 3] - cp.x, y = P[j * 3 + 1] - cp.y, zz = az + P[j * 3 + 2] - Oz - cp.z, d = h3(x, y, zz), a = f ? (x * f.x + y * f.y + zz * f.z) / Math.max(d, 0.1) : 1;
            return a < 0.35 ? 1e3 : Math.abs(d - 2.5) + (1 - a) * 12;
          };
          let bq = i < e.n ? q(i) * 0.6 - 1 : 1e3; // (it stays with one)
          const st = Math.max(1, e.n >> 5);
          for (let j = 0; j < e.n; j += st) { const v = q(j); if (v < bq) { bq = v; i = j; } }
          if (bq < 900) {
            e.watchI = i; i3 = i * 3;
            out.push({ id: e.uid * 1000 + Math.min(i, 998), key: e.sp.key, x: P[i3], y: P[i3 + 1], z: az + P[i3 + 2], vx: V[i3], vy: V[i3 + 1], vz: V[i3 + 2], r: e.SZ[i] * 0.5, interest: Math.max(it, 0.35), grp: b, grpZ: z }); // (grp: the whole group's sphere, for taps)
            continue;
          }
        }
        out.push({ id: e.uid * 1000 + 999, key: e.sp.key, x: b.x, y: b.y, z, vx: e.Cvx || 0, vy: e.Cvy || 0, vz: e.Cvz || 0, r: Math.min(b.r * 0.6, 12), interest });
      }
    }
    return out;
  }

  // Zone jump (app.jumpTo): every encounter goes (meshes removed, geometry handed back to the cache, which frees the GPU
  // buffers of species nobody uses any more), particles and queued work are dropped, and the director starts over: the
  // next update with time running primes a new cast around the camera's new position.
  reset() {
    for (const e of this.enc) e.dispose();
    for (const e of this.bg) e.dispose();
    this.far.reset();
    this.enc.length = 0; this.bg.length = 0; this.bgLife.reset(); this.instances = 0; this.trisTotal = 0; this.bgInst = 0; this.bgTris = 0; this.nearActive = 0;
    this.lodQueue.clear();
    this.fx.clear();
    if (this.sep._act) this.sep._act.length = 0;
    if (this.sep._again) this.sep._again.length = 0;
    this.director.reset();
    this.lastS = null; this.camSpeed = 3; this._sparkAcc = 0; this._wakeAcc = 0; this._eyeAcc = 0;
    this._resetPending = true; // (no priming while the new terrain is still being built: the jump runs the update at dt 0)
  }

  // Tap to identify: the nearest animal hit by the ray (origin in GLOBAL coordinates, z = -s; d normalised) within
  // maxDist, as { name, fact, key, dist }, or null. Bodies are capsules along their axis (sep.js shape), widened for
  // small or distant animals (at least ~1.2 degrees of arc, so a fingertip can hit a 5 cm fish). Called on tap only.
  pickRay(ox, oy, oz, dx, dy, dz, maxDist = 120) {
    let best = null, bd = maxDist;
    for (let li = 0; li < 2; li++) for (const e of li ? this.bg : this.enc) {
      if (e.done || e.fade < 0.3) continue;
      const b = e.bounds, bx = b.x - ox, by = b.y - oy, bz = e.anchorZ + b.z - oz, tb = bx * dx + by * dy + bz * dz;
      const slack = Math.max(0.02 * Math.max(tb, 0), 0.1);
      if (tb < -b.r - slack || tb - b.r > bd) continue;
      const qx = bx - dx * tb, qy = by - dy * tb, qz = bz - dz * tb;
      if (qx * qx + qy * qy + qz * qz > (b.r + slack) * (b.r + slack)) continue;
      const sh = e.entry.shape, P = e.P, F = e.F, az = e.anchorZ, pl = e.sp.plan, up = e.kind === 'colony' || (sh.ya && (pl === 'seahorse' || pl === 'cassiopea' || pl === 'octopus'));
      for (let i = 0; i < e.n; i++) {
        const i3 = i * 3, s = e.SZ[i], ax = up ? 0 : F[i3], ay = up ? 1 : F[i3 + 1], azz = up ? 0 : F[i3 + 2];
        const cx = P[i3] + ax * sh.c * s - ox, cy = P[i3 + 1] + ay * sh.c * s - oy, cz = az + P[i3 + 2] + azz * sh.c * s - oz, h = sh.h * s;
        // closest approach of the ray to the body segment (2D minimisation over ray t and segment u in [-h, h])
        const ad = ax * dx + ay * dy + azz * dz, cd = cx * dx + cy * dy + cz * dz, ca = cx * ax + cy * ay + cz * azz, den = 1 - ad * ad;
        let u = den > 1e-6 ? (ad * cd - ca) / den : 0; u = u < -h ? -h : u > h ? h : u;
        const px = cx + ax * u, py = cy + ay * u, pz = cz + azz * u, t = px * dx + py * dy + pz * dz;
        if (t < 0 || t > bd) continue;
        const rx = px - dx * t, ry = py - dy * t, rz = pz - dz * t, rad = Math.max(sh.r * s * 1.25, 0.021 * t, 0.06);
        // an ellipsoid as tall as the body: a manta's tap target is its disc, not a 3.6 m ball around it
        const rv = up ? rad : Math.max(sh.ty * s * 1.25, 0.021 * t, 0.06);
        if ((rx * rx + rz * rz) / (rad * rad) + (ry * ry) / (rv * rv) > 1) continue;
        bd = t; best = e;
      }
    }
    if (!best) return null;
    const host = best.kind === 'attach' ? best.host : null;
    const name = best._label || (best._label = commonName(best.sp));
    return { name, uid: best.bg ? 0 : best.uid, fact: FACTS[best.sp.key] || (host ? FACTS[host.sp.key] : '') || '', key: best.sp.key, dist: bd };
  }

  spawn(sp, plan) {
    if (this.enc.length >= this.maxEnc) return null;
    const e = new Encounter(this, sp, plan);
    if (plan.host) { // hitchhikers update right after their host (the list is walked from the end)
      const k = this.enc.indexOf(plan.host);
      this.enc.splice(k < 0 ? this.enc.length : k, 0, e);
    } else this.enc.push(e);
    this.instances += e.n; this.trisTotal += e.tris;
    return e;
  }

  // --- farlife --- remoras riding a host that went to the background follow it there (updated after it: just before it)
  _riders() {
    for (let i = this.enc.length - 1; i >= 0; i--) {
      const r = this.enc[i];
      if (r.kind !== 'attach' || !r.host || !r.host.bg) continue;
      this.enc.splice(i, 1); r.bg = 2;
      this.instances -= r.n; this.trisTotal -= r.tris; this.bgInst += r.n; this.bgTris += r.tris;
      const k = this.bg.indexOf(r.host);
      this.bg.splice(k < 0 ? this.bg.length : k, 0, r);
    }
  }

  // Dev metric (enable with window.__crMetric = {}): fraction of frames with something worth watching
  // in frame: an instance inside the frustum within 0.6 x fog distance that projects to >= 25 px at
  // 1280x720, or a school (>= 12 in view) whose extent projects to >= 60 px.
  _measure(cam, M) {
    const camera = cam.camera, cp = camera.position;
    const K = 360 / Math.tan((camera.fov * Math.PI) / 360);
    const maxD = this.fogD * 0.6, fr = this.frustum, v = _v;
    let hit = false;
    for (const e of this.enc) {
      if (!e.visible) continue;
      // readable size: thin / translucent bodies count for less than their length
      const pl = e.sp.plan, eb = e.sp.body || {};
      const vis = pl === 'siphon' ? 0.12 : pl === 'jelly' ? 0.6 : (eb.depth ?? 0.2) < 0.08 ? 0.5 : 1;
      const step = Math.max(1, Math.floor(e.n / 48));
      let small = 0;
      for (let i = 0; i < e.n; i += step) {
        v.set(e.P[i * 3], e.P[i * 3 + 1], e.anchorZ + e.P[i * 3 + 2] - cam.Oz);
        const d = v.distanceTo(cp);
        if (d > maxD || !fr.containsPoint(v)) continue;
        const px = (e.SZ[i] * vis * K) / Math.max(d, 0.5);
        if (px >= 25) { hit = true; break; }
        if (px >= 8) small += step;
      }
      if (small >= 20) hit = true; // a school of clearly visible fish
      if (hit) break;
    }
    const key = this.seq.weights(cam.s)[0].key;
    const r = M[key] || (M[key] = { f: 0, hit: 0, ray: 0, ceph: 0, peng: 0 });
    r.f++; if (hit) r.hit++;
    // how often a ray / a cephalopod is readable in frame (>= 20 px)
    let ray = false, ceph = false, peng = false;
    for (const e of this.enc) {
      if (!e.visible) continue;
      const isRay = e.sp.mot.mode === 2, isCeph = e.sp.plan === 'squid' || e.sp.plan === 'octopus', isPeng = e.sp.key.endsWith('Penguin');
      if (!(isRay && !ray) && !(isCeph && !ceph) && !(isPeng && !peng)) continue;
      for (let i = 0; i < e.n; i++) {
        v.set(e.P[i * 3], e.P[i * 3 + 1], e.anchorZ + e.P[i * 3 + 2] - cam.Oz);
        const d = v.distanceTo(cp);
        if (d > maxD || !fr.containsPoint(v) || (e.SZ[i] * K) / Math.max(d, 0.5) < 20) continue;
        if (isRay) ray = true; else if (isCeph) ceph = true; else peng = true; break;
      }
    }
    if (ray) r.ray++; if (ceph) r.ceph++; if (peng) r.peng++;
  }

  // Bioluminescence: plankton flashing as the camera stirs the water (night on the coast, always in the
  // deep), faint glowing wakes behind fish swimming close by, and shrimp eyes shining in the lamps.
  _ambientFx(dt, c) {
    if (dt <= 0) return;
    const U = this.U, fx = this.fx, night = U.uNight.value, key = this.seq.weights(c.s)[0].key;
    const glow = U.uGlow ? U.uGlow.value : 0, lamp = U.uLamp ? U.uLamp.value : 0, tier = this.tierScale;
    const bay = this.seq.weightOf(c.s, 'biobay');
    const spark = Math.max(night > 0.35 && NIGHT_SPARK.has(key) ? (night - 0.35) / 0.65 : 0, DEEP.has(key) ? Math.min(1, glow) * 0.6 : 0, bay);
    if (spark <= 0.01) return;
    if (bay > 0.02) this._bayGlow(dt, bay);
    const fxd = c.fx, fzd = c.fz, rx = -fzd, rz = fxd; // forward / right (horizontal)
    this._sparkAcc += dt * spark * tier * (5 + c.speed * 9);
    while (this._sparkAcc >= 1) {
      this._sparkAcc -= 1;
      const a = fx.rnd() * TAU, r = 1.2 + fx.rnd() * 5, ahead = 0.5 + fx.rnd() * 9, lat = Math.cos(a) * r;
      fx.glow(c.x + fxd * ahead + rx * lat, c.y + Math.sin(a) * r * 0.7, c.z + fzd * ahead + rz * lat, 0.025 + fx.rnd() * 0.03, 0.35 + fx.rnd() * 0.6, 0.3, 0.85, 1, 1.6);
    }
    // --- react --- the craft's own wake (night on the coast, the glowing bay; not the lamp-lit deep)
    const wk = Math.max(night > 0.35 && NIGHT_SPARK.has(key) ? (night - 0.35) / 0.65 : 0, bay);
    if (wk > 0.02) this._craftWake(dt, c, wk);
    // wakes: a few sparks shed behind fish moving near the camera
    this._wakeAcc += dt * spark * tier * 40;
    let tries = 0;
    while (this._wakeAcc >= 1 && tries++ < 8) {
      const e = this.enc[Math.floor(fx.rnd() * this.enc.length)];
      if (!e || !e.visible || e.dist > 14 || e.kind === 'colony' || e.kind === 'peek' || e.kind === 'bed') continue;
      this._wakeAcc -= 1;
      const i = Math.floor(fx.rnd() * e.n), i3 = i * 3, V = e.V, sp = Math.hypot(V[i3], V[i3 + 1], V[i3 + 2]);
      if (sp < 0.25) continue;
      const s = e.SZ[i] * 0.55;
      fx.glow(e.P[i3] - e.F[i3] * s, e.P[i3 + 1] - e.F[i3 + 1] * s, e.anchorZ + e.P[i3 + 2] - e.F[i3 + 2] * s, 0.03 + e.SZ[i] * 0.05, 1.1 + fx.rnd() * 0.6, 0.25, 0.75, 1, 0.8 * spark);
    }
    if (this._wakeAcc > 3) this._wakeAcc = 3;
    // shrimp eyes on the sea floor ahead, lit by the lamps
    if (lamp > 0.3 && night > 0.5 && SHRIMPY.has(key)) {
      this._eyeAcc += dt * 3 * tier * lamp;
      while (this._eyeAcc >= 1) {
        this._eyeAcc -= 1;
        const ahead = 5 + fx.rnd() * 10, lat = (fx.rnd() - 0.5) * 10;
        const x = c.x + fxd * ahead + rx * lat, z = c.z + fzd * ahead + rz * lat, y = this.shape.floorAt(x, -z) + 0.03;
        if (y > c.y - 0.5) continue;
        const warm = fx.rnd() < 0.6;
        fx.glint(x, y, z, 0.012 + fx.rnd() * 0.01, 8 + fx.rnd() * 6, warm ? 1 : 0.55, warm ? 0.55 : 1, warm ? 0.25 : 0.45);
      }
    }
  }

  // --- react --- The craft's glowing wake: the plankton it pushes through lights up. Sparks appear just ahead of the
  // lens, a little off its line, and stream back past it (they stand still in the water; the craft moves), more with
  // speed and in turns; behind the craft two loose counter-rotating lines of glow, about a metre apart, fade over
  // 3-5 s (seen when the viewer drags the view round to look back). About 15 + 200 particles at cruise speed, inside
  // the shared FX buffer; nothing on a slow drift.
  _craftWake(dt, c, wk) {
    const W = this._wk, fx = this.fx, v = c.speed, tier = Math.min(1.5, Math.max(0.6, this.tierScale));
    const hx = c.fx, hz = c.fz, rx = -hz, rz = hx; // heading / right (horizontal)
    // how hard the craft is turning (rad/s, smoothed)
    const tr = Math.min(0.5, Math.abs(W.hx * hz - W.hz * hx) / dt);
    W.turn += (tr - W.turn) * Math.min(1, dt * 2); W.hx = hx; W.hz = hz;
    if (c.jumped || v < 0.2) { W.d = 0; return; }
    const k = wk * Math.min(1, (v - 0.2) / 1.2); // subtle on a slow drift, clear at speed
    // bow sparks
    W.bow += dt * k * tier * v * 10 * (1 + 8 * W.turn);
    if (W.bow > 6) W.bow = 6;
    while (W.bow >= 1) {
      W.bow -= 1;
      const a = fx.rnd() * TAU, r = 0.4 + fx.rnd() * 0.95, ahead = 0.9 + fx.rnd() * 2.6, lat = Math.cos(a) * r, up = Math.sin(a) * r * 0.8;
      const out = 0.25 + fx.rnd() * 0.3, w = 0.8 + 0.4 * fx.rnd();
      fx.glow(c.x + hx * ahead + rx * lat, c.y + up, c.z + hz * ahead + rz * lat, 0.007 + fx.rnd() * 0.012, Math.min(1.7, ahead / v + 0.35),
        BAY_RGB[0] * w, BAY_RGB[1] * w, BAY_RGB[2], (0.5 + 0.45 * fx.rnd()) * k, rx * Math.cos(a) * out, Math.sin(a) * out, rz * Math.cos(a) * out);
    }
    // the trail: one spark per line every ~0.13 m of travel, swirling as it goes
    W.d += v * dt;
    const step = 0.13 / tier;
    let guard = 0;
    while (W.d >= step && guard++ < 12) {
      W.d -= step; W.a += step * 2.6; W.n++;
      for (let side = -1; side <= 1; side += 2) {
        const a = W.a * side + side, sw = 0.11 + 0.07 * fx.rnd(), lat = side * 0.55 + Math.cos(a) * sw + (fx.rnd() - 0.5) * 0.05;
        const up = -0.18 + Math.sin(a) * sw + (fx.rnd() - 0.5) * 0.05, back = 0.35 + fx.rnd() * 0.25, w = 0.8 + 0.4 * fx.rnd();
        const x = c.x - hx * back + rx * lat, y = c.y + up, z = c.z - hz * back + rz * lat;
        // dragged along a little with the craft, turning about the line's axis
        const tv = 0.16 * side, vx = hx * v * 0.2 - Math.sin(a) * tv * rx, vy = Math.cos(a) * tv, vz = hz * v * 0.2 - Math.sin(a) * tv * rz;
        fx.glow(x, y, z, 0.016 + fx.rnd() * 0.02, 3 + fx.rnd() * 2, BAY_RGB[0] * w, BAY_RGB[1] * w, BAY_RGB[2], (0.45 + 0.35 * fx.rnd()) * k, vx, vy, vz);
        // a faint wider glow now and then gives the line a body
        if ((W.n + (side > 0 ? 1 : 0)) % 2 === 0) fx.glow(x, y, z, 0.1 + fx.rnd() * 0.06, 2.6 + fx.rnd() * 1.6, BAY_RGB[0], BAY_RGB[1], BAY_RGB[2], 0.12 * k, vx, vy, vz);
      }
    }
    if (W.d > step * 12) W.d = 0;
  }

  // Bioluminescent bay: everything that moves stirs the dinoflagellates. Sparks are shed around the body and fins of
  // swimming animals within ~30 m, mostly toward the tail where the water is churned, and fade over 1-2 s, leaving a
  // glowing trail along each path. A random member is picked per spark, kept with a chance rising with its speed, so the
  // cost does not grow with group size; one shared particle buffer (FX), capped per frame.
  _bayGlow(dt, bay) {
    const fx = this.fx, cap = Math.max(6, Math.round(18 * this.tierScale));
    let budget = cap;
    for (let k = 0; k < this.enc.length && budget > 0; k++) {
      const e = this.enc[k];
      if (e.done || e.dist > 30 || e.fade < 0.3 || e.kind === 'colony' || e.kind === 'peek' || e.kind === 'bed' || e.kind === 'attach') continue;
      e.glowAcc = Math.min(e.glowAcc + dt * bay * 16 * Math.min(e.n, 24) * Math.sqrt(e.baseSize) * (1 - e.dist / 30), 4);
      const P = e.P, V = e.V, F = e.F, az = e.anchorZ, rb = e.rbU;
      while (e.glowAcc >= 1 && budget > 0) {
        e.glowAcc -= 1;
        const i = Math.floor(fx.rnd() * e.n), i3 = i * 3, sp = Math.hypot(V[i3], V[i3 + 1], V[i3 + 2]);
        if (fx.rnd() > Math.min(1, sp / 0.7)) continue; // slow movers barely glow
        budget--;
        const L = e.SZ[i], t = (0.45 - Math.pow(fx.rnd(), 0.7) * 0.95) * L, a = fx.rnd() * 6.2832, r = rb * L * (0.6 + 0.7 * fx.rnd());
        // a random direction across the body axis
        let ux = -F[i3 + 2], uz = F[i3]; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
        const ca = Math.cos(a) * r, sa = Math.sin(a) * r;
        const x = P[i3] + F[i3] * t + ux * ca, y = P[i3 + 1] + F[i3 + 1] * t + sa, z = az + P[i3 + 2] + F[i3 + 2] * t + uz * ca;
        const w = 0.85 + 0.3 * fx.rnd();
        fx.glow(x, y, z, 0.012 + 0.02 * fx.rnd() + 0.012 * Math.min(L, 2), 1.0 + fx.rnd() * 0.9, BAY_RGB[0] * w, BAY_RGB[1] * w, BAY_RGB[2], 0.9 * bay,
          -V[i3] * 0.05, -V[i3 + 1] * 0.05, -V[i3 + 2] * 0.05);
      }
    }
  }

  // The models of a zone's animals (boot, zone jumps): resolves when they are ready to draw, or failed
  // (or `ms` have gone by: what is still missing then arrives while diving, one picture a frame)
  zoneModels(zone, ms) {
    const p = this.models.zone(this.director.zoneKeys(zone), true);
    let on = true;
    const go = () => { if (on) { this.models.tick(true); setTimeout(go, 30); } }; // (no frames are drawn meanwhile)
    go();
    return Promise.race([p, new Promise((r) => setTimeout(r, ms))]).finally(() => { on = false; });
  }
  update(dt, time, cam) {
    this.models.tick();
    if ((this._mdT -= dt) < 0 && this.models.on) { // the zones coming up
      this._mdT = 4;
      for (const g of this.seq.weights(cam.s + 260)) this.models.zone(this.director.zoneKeys(g.key));
    }
    const t0 = performance.now();
    const c = this.ctx;
    if (LOAD.cr !== this._loadK) { // the quality controller asks for fewer animals (or allows them back): new groups follow
      const T = this._budget, k = this._loadK = LOAD.cr;
      this.maxEnc = Math.round(T[1] * (0.4 + 0.6 * k)); this.maxInstances = Math.round(T[2] * k); this.maxTris = T[3] * k; this.maxNear = Math.max(1, Math.round(T[4] * k));
    }
    // camera kinematics (global coordinates)
    let jumped = false;
    if (this.lastS !== null) {
      const ds = cam.s - this.lastS;
      if (Math.abs(ds) > 40) jumped = true;
      else if (dt > 0) this.camSpeed += (ds / dt - this.camSpeed) * Math.min(1, dt * 1.5);
    }
    this.lastS = cam.s;
    const f = cam.heading || cam.forward; // the craft's heading: the view itself can be turned sideways or back (drag to look)
    c.s = cam.s; c.x = cam.x; c.y = cam.y; c.z = cam.z; c.Oz = cam.Oz; c.jumped = jumped;
    c.speed = Math.max(0, this.camSpeed);
    // camera velocity ~ along the forward direction projected on the path
    const fl = Math.hypot(f.x, f.z) || 1;
    c.vx = (f.x / fl) * c.speed * 0.3; c.vz = -c.speed;
    c.fx = f.x / fl; c.fz = f.z / fl;
    // view frustum in render space
    const camera = cam.camera;
    camera.updateMatrixWorld();
    this._pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this._pm);
    // fog visibility distance from the current water extinction
    const sg = this.U.uSigma.value;
    const sMin = Math.max(1e-3, Math.min(sg.x, sg.y, sg.z));
    this.fogD = Math.max(70, Math.min(190, 3.0 / sMin));

    if (this._resetPending && dt > 0) this._resetPending = false;
    if (!this._resetPending && (dt > 0 || jumped || !this.director.primed)) this.director.update(dt, c);
    this.bgBuild = 1; // (background groups: one coarse geometry level built on the spot per frame, Encounter._bgLod)
    if (!this._resetPending && dt > 0 && this.director.primed) this.bgLife.tick(dt, c); // --- farlife ---
    let vis = 0, visTris = 0, adopted = 0;
    for (let i = this.enc.length - 1; i >= 0; i--) {
      const e = this.enc[i];
      e.update(dt, c);
      if (e.done) {
        // passed behind / beside the camera: carry on in the background if it may (its animals move to the background totals)
        if (e.passed && this.bgLife.adopt(e, c)) { this.enc.splice(i, 1); adopted++; continue; }
        e.dispose();
        this.enc.splice(i, 1);
        this.instances -= e.n; this.trisTotal -= e.tris;
        continue;
      }
      if (e.visible) { vis++; visTris += e.tris + (e.nearCount ? e.nearEntry.tris * e.nearCount : 0); }
    }
    if (adopted) this._riders();
    this.bgLife.trim(); // (near and background triangles together within maxTris, this frame)
    let bgVis = 0, bgTris = 0;
    for (let i = this.bg.length - 1; i >= 0; i--) {
      const e = this.bg[i];
      e.update(dt, c);
      if (e.done) {
        e.dispose();
        this.bg.splice(i, 1);
        this.bgInst -= e.n; this.bgTris -= e.tris;
        continue;
      }
      if (e.visible) { bgVis++; bgTris += e.tris; }
    }
    if (!this._resetPending) this.far.update(dt, time, c);
    if (dt > 0) this.sep.run(c, dt); // personal space: no two animals inside each other
    this._ambientFx(dt, c);
    this.fx.update(dt, c.s);
    if (!this._idleQueued && typeof requestIdleCallback === 'function') { this._idleQueued = true; requestIdleCallback(this._idleCb, { timeout: 1500 }); }
    if (window.__crMetric) this._measure(cam, window.__crMetric);
    const st = this.stats;
    st.enc = this.enc.length; st.visible = vis + bgVis; st.instances = this.instances; st.tris = visTris + bgTris;
    st.bg = this.bg.length; st.bgVisible = bgVis; st.bgTris = bgTris;
    st.ms = st.ms * 0.95 + (performance.now() - t0) * 0.05;
    if (this.logStats) {
      this._logT += dt;
      if (this._logT > 5) {
        this._logT = 0;
        console.log(`[creatures] enc ${st.enc} bg ${st.bg} vis ${st.visible} inst ${st.instances} visTris ${(st.tris / 1000).toFixed(0)}k cpu ${st.ms.toFixed(2)}ms fog ${this.fogD.toFixed(0)}m fx ${this.fx.n} :: ` +
          this.enc.map((e) => `${e.sp.key}x${e.n}${e.visible ? '*' : ''}@${Math.round(e.dist)}`).join(' '));
      }
    }
  }
}
