// The shared stage of the bright zones' scenes (dolphinbay, mobulas, parrotreef, butterflylagoon, pups, grouperpass):
// a scheduler that runs one act at a time in its own zone, animals posed by a small swimmer model, and the splashes,
// sand and milt they raise. A zone's scene extends Stage: each kind has a method of that name,
//   kind(c) => act | null        starts it: spawn, return { tick(A, c, dt) => still running?, end?(A) , ... } or null
// and Stage does the rest (budgets, camera request, release of the posed animals, the next act's time).
// (Blue Chase has the older copy of the swimmer: scenes/bluechase.js.)
import { camRequest, easeCam, camBusy } from './index.js';
import { FXK } from '../fx.js';

export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const wrap = (a) => a - TAU * Math.round(a / TAU);
export const note = (sys, t) => { if (sys.env && typeof sys.env.note === 'function') sys.env.note(t); };
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- a posed animal
// One animal of a one-animal encounter, posed every frame through Encounter.HOLD. steer / seek move it: it only goes
// where its nose points, turns at a rate its body allows, banks and bends into the turn. `roll` is added to the bank
// (spins, belly-up play). The pose buffer holds doubles: a float32 steps by centimetres at route distances.
const LENS = { x: 0, y: 0, z: 0, dt: 0 }; // the camera, for the lens clearance below (Stage.tick)
export class Actor {
  constructor(e, x, y, z, psi, th, v) {
    this.e = e; this.L = e.SZ[0]; this.H = new Float64Array(15); e.HOLD = this.H;
    this.x = x; this.y = y; this.z = z; this.psi = psi; this.th = th; this.v = v;
    this.yr = 0; this.pr = 0; this.bend = 0; this.tb = 0; this.bank = 0; this.arch = 0; this.amp = 0.8; this.roll = 0; this.ampK = 1;
    this.fx = 0; this.fy = 0; this.fz = 1;
    this.wn = clamp(4.5 / Math.sqrt(this.L), 0.8, 3.5);
    this.agil = 1; this.mp = 0.6; this.acc = 1.5; this.dec = 2.5; this.w = 1;
    this.st = 0; this.t = 0; this.k = 0; this.n = 0; this.T = 0; this.side = 1; this.hx = 0; this.hz = 1; this.hy = 0; this.q = 0;
    this.liftT = 0; this.ox = 0; this.oy = 0; this.oz = 0; this.clear = 1.1;
    this._f();
  }
  _f() { const ct = Math.cos(this.th); this.fx = ct * Math.sin(this.psi); this.fy = Math.sin(this.th); this.fz = ct * Math.cos(this.psi); }
  steer(dt, psiT, thT, vT) {
    const e = this.e, L = this.L, wn = this.wn;
    const cap = this.agil * e.kap * Math.max(this.v, 0.3) / L + 0.12 / Math.sqrt(L), pc = cap * 1.2 + 0.05;
    this.yr = clamp((this.yr + wn * wn * wrap(psiT - this.psi) * dt) / (1 + 2 * wn * dt), -cap, cap);
    this.pr = clamp((this.pr + wn * wn * 1.4 * (clamp(thT, -this.mp, this.mp) - this.th) * dt) / (1 + 2 * wn * 1.18 * dt), -pc, pc);
    this.psi = wrap(this.psi + this.yr * dt); this.th = clamp(this.th + this.pr * dt, -1.5, 1.5);
    this.v += clamp(vT - this.v, -this.dec * dt, this.acc * dt);
    this._f();
    this.x += this.fx * this.v * dt; this.y += this.fy * this.v * dt; this.z += this.fz * this.v * dt;
    this.pose(dt);
  }
  seek(dt, tx, ty, tz, vT) {
    const dx = tx - this.x, dz = tz - this.z, dh = Math.hypot(dx, dz);
    this.steer(dt, dh > 0.6 ? Math.atan2(dx, dz) : this.psi, Math.atan2(ty - this.y, Math.max(dh, 0.5)), vT);
  }
  pose(dt) {
    const e = this.e, L = this.L, v = this.v, sp = Math.max(v, 0.2 + 0.3 * e.speed), fl = e.flex, rb = clamp(5 / Math.sqrt(L), 1, 5);
    const bt = clamp(this.yr / sp * L * Math.min(1, fl / e.kap), -0.75 * fl, 0.75 * fl);
    this.bend += (bt - this.bend) * Math.min(1, dt * rb);
    this.tb += (this.bend - this.tb) * Math.min(1, dt / clamp(0.4 * L / Math.max(v, 0.3), 0.12, 3));
    this.arch += (clamp(this.pr / sp * L, -e.flexV, e.flexV) - this.arch) * Math.min(1, dt * rb * 0.7);
    const bk = e.bankMax * clamp(this.yr * v * L / (e.kap * e.speed * e.speed + 0.01), -1, 1);
    this.bank += (bk - this.bank) * Math.min(1, dt * clamp(4 / Math.sqrt(L), 0.6, 2));
    this.amp += (this.ampK * clamp(0.3 + 0.75 * v / (e.speed + 0.15), 0.3, 1.6) - this.amp) * Math.min(1, dt * 3);
  }
  // the lowest height it may swim at here and just ahead: over the ground and whatever stands on it
  // (looked up ten times a second, eased, so it rises over a coral head by swimming, not by a jump)
  over(sh, dt, m = 0.35) {
    this.liftT -= dt;
    if (this.liftT <= 0) {
      this.liftT = 0.1;
      const e = this.e, r = this.L * 0.3;
      let top = -1e9;
      for (let k = 0; k < 3; k++) {
        const d = k * (0.5 * this.L + 0.7 * this.v), x = this.x + this.fx * d, z = this.z + this.fz * d;
        top = Math.max(top, sh.floorAt(x, -z), e.obs && e.obs.length ? e._obsTop(x, this.y + 0.6, z - e.anchorZ, r, e._obsList(x, z - e.anchorZ)) : -1e9);
      }
      this.H0 = top + m + this.L * 0.12;
    }
    return this.H0;
  }
  // d: metres from this animal to a point
  to(x, y, z) { return Math.hypot(this.x - x, this.y - y, this.z - z); }
  // Never through the lens: within `clear` metres of the body's axis it is eased aside (the pose keeps its own path).
  _lens() {
    const h = this.L * 0.5, dx = LENS.x - this.x, dy = LENS.y - this.y, dz = LENS.z - this.z;
    const t = clamp(dx * this.fx + dy * this.fy + dz * this.fz, -h, h), px = this.fx * t - dx, py = this.fy * t - dy, pz = this.fz * t - dz;
    const d = Math.hypot(px, py, pz), w = Math.max(0, this.clear + 0.1 * this.L - d) / (d || 1), k = Math.min(1, LENS.dt * 7);
    this.ox += (px * w - this.ox) * k; this.oy += (py * w - this.oy) * k; this.oz += (pz * w - this.oz) * k;
  }
  write() {
    const H = this.H, e = this.e, v = this.v;
    this._lens();
    H[0] = this.x + this.ox; H[1] = this.y + this.oy; H[2] = this.z + this.oz; H[3] = this.fx; H[4] = this.fy; H[5] = this.fz;
    H[6] = this.fx * v; H[7] = this.fy * v; H[8] = this.fz * v;
    H[9] = this.bend; H[10] = this.tb; H[11] = this.amp; H[12] = this.bank + this.roll; H[13] = this.w; H[14] = this.arch;
    const O = e.plan.orbit;
    if (O) { O.x = this.x - 0.01; O.y = this.y; O.s = -this.z; e.orbA = 0; e.orbR = 0.01; }
    if (e.SPIN) e.SPIN[0] = 0;
    e.unseen = 0; e.visible = true;
  }
  // let go: it swims off on its own from exactly this pose, away to `side` of the route
  release(sh) {
    const e = this.e;
    this.H[13] = 0; e.event = null;
    if (e.done) return;
    e.BANK[0] = wrap(e.BANK[0]); this.x += this.ox; this.y += this.oy; this.z += this.oz;
    const s = -this.z;
    e.ls = s; e.ll = this.x - sh.pathX(s); e.lh = Math.min(this.y, -1) - sh.pathY(s);
    e.route = 'cross'; e.vl = this.side * Math.max(0.6, e.speed); e.vs = e.speed * 0.6; e.latMax = 300;
  }
}

// ---------------------------------------------------------------- the stage
export class Stage {
  // o: { zone, kinds, bag (the order acts are drawn from), first: [lo, hi] s into the zone, gap: [lo, hi] s between acts,
  //      day: true = by day only }
  constructor(dir, o) {
    this.dir = dir; this.o = o; this.kinds = o.kinds; this.cam = camRequest(); this.cam.pmax = 0.45;
    this.act = null; this.acc = 0; this.zt = 0; this.next = 0; this.bag = []; this.count = {};
  }
  reset() {
    this.act = null; this.acc = 0; this.zt = 0; this.next = 0; this.bag.length = 0;
    const cam = this.cam; cam.w = 0; cam.wT = 0; cam.gaze = false; cam.yaw = 0; cam.pitch = 0; cam.speed = 1; cam.alt = 0; cam.pmax = 0.45; cam.zoom = 1;
  }
  trigger(kind) {
    const c = this.dir._c;
    if (!c || this.act || !this.kinds.includes(kind)) return false;
    return this._start(kind, c);
  }
  rr(a, b) { return a + (b - a) * this.dir.rng(); }
  tierN(a) { const k = this.dir.sys.tierScale; return a[k < 0.7 ? 0 : k < 1 ? 1 : k > 1 ? 3 : 2]; }
  ambient() {} // every update while the zone lasts, act or no act: (c, dt, night)
  tick(c, dt) {
    easeCam(this.cam, dt);
    LENS.x = c.x; LENS.y = c.y; LENS.z = c.z; LENS.dt = dt;
    const A = this.act, sys = this.dir.sys, o = this.o;
    if (A) {
      A.t += dt;
      if (A.t > 90 || !A.tick(A, c, dt)) this._end(A);
    }
    this.acc += dt;
    if (this.acc < 0.5) return false; // (the schedule is looked at twice a second)
    const el = this.acc; this.acc = 0;
    const z = sys.seq.weights(c.s)[0];
    if (z.key !== o.zone || z.w < 0.7) return false;
    if (o.day && sys.U && sys.U.uNight.value > 0.35) return false;
    this.zt += el;
    this.ambient(c, el);
    if (A || this.act) return false;
    if (!this.next) this.next = this.zt + this.rr(o.first[0], o.first[1]);
    if (this.zt < this.next || camBusy(this.dir, this.cam, 0.05)) return false;
    if (!this.bag.length) { const B = this.bag; B.push(...o.bag); for (let i = B.length - 1; i > 0; i--) { const j = Math.floor(this.dir.rng() * (i + 1)), t = B[i]; B[i] = B[j]; B[j] = t; } }
    if (this._start(this.bag.pop(), c)) return true;
    this.next = this.zt + 4; // no room just now: try again shortly
    return false;
  }
  _start(kind, c) {
    const A = this[kind](c);
    if (!A) return false;
    A.kind = kind; A.t = 0; A.actors = A.actors || [];
    this.act = A; this.cam.zoom = A.zoom || 1; this.count[kind] = (this.count[kind] || 0) + 1;
    this.cam.kind = kind;
    this.dir.lastSpawn = this.dir.clock;
    return true;
  }
  _end(A) {
    const sh = this.dir.sys.shape;
    if (A.end) A.end(A);
    for (const a of A.actors) a.release(sh);
    this.cam.wT = 0; this.cam.pmax = 0.45; this.act = null;
    this.next = this.zt + this.rr(this.o.gap[0], this.o.gap[1]);
  }
  mark() { this.dir.pace.mark(); }

  // ---- spawning
  // Largest group of `want` (at least `min`) that fits the budgets, retiring groups out of view (as events.js does).
  fit(key, want, min, groups = 1) {
    const dir = this.dir, sys = dir.sys, c = dir._c, sp = dir.species(key);
    if (!sp) return 0;
    const tris = sys.cache.map.get(sp.key)?.tris ?? (sp.det < 0 ? 300 : sp.det === 0 ? 700 : 2400);
    while (sys.enc.length > sys.maxEnc - 1 - groups && dir.retireOne(c));
    for (let k = 0; k < 6 && (want > sys.maxInstances - sys.instances || want * tris > sys.maxTris - sys.trisTotal); k++) if (!dir.retireOne(c)) break;
    const n = Math.min(want, sys.maxInstances - sys.instances, Math.floor((sys.maxTris - sys.trisTotal) / tris));
    return n >= min && sys.enc.length <= sys.maxEnc - groups ? n : 0;
  }
  plan(sp, c, s) {
    const sys = this.dir.sys;
    return this.dir.plan(sp, c, true, sys.seq.weights(s), sys.maxInstances - sys.instances, sys.maxTris - sys.trisTotal, false, false);
  }
  // one posed animal at (x, y, s), heading psi
  hero(key, c, x, y, s, psi, v, over) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, sp = dir.species(key);
    const plan = sp && this.plan(sp, c, s);
    if (!plan) return null;
    Object.assign(plan, { n: 1, kind: 'solo', route: 'circle', zone: 'mid', s0: s, l0: x - sh.pathX(s), h0: y - sh.pathY(s), vs: -Math.cos(psi), vl: Math.sin(psi),
      noSeek: true, fadeIn: true, latMax: 300, sleepy: false, altMul: 1, calf: false, spacing: 1, ringMin: 0.01, readLat: 80,
      orbit: { x: x - 0.01, s, y, r: 0.01, w: 0, a0: 0, T: 1e9 } }, over);
    const e = sys.spawn(sp, plan);
    if (!e) return null;
    e.visible = true; e.hunted = true;
    dir.seen.set(sp.key, dir.clock);
    return new Actor(e, x, y, -s, psi, 0, v);
  }
  // an ordinary group whose centre the scene moves (plan.orbit): kind 'bait', 'mill', 'pod', ...
  group(key, c, x, y, s, n, over) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, sp = dir.species(key);
    const plan = sp && this.plan(sp, c, s);
    if (!plan) return null;
    Object.assign(plan, { n, route: 'circle', zone: 'mid', s0: s, l0: x - sh.pathX(s), h0: y - sh.pathY(s), vs: 0, vl: 0, noSeek: true, fadeIn: true,
      latMax: 300, sleepy: false, altMul: 1, orbit: { x, s, y, r: 0.01, w: 0, a0: 0, T: 1e9 } }, over);
    const e = sys.spawn(sp, plan);
    if (e) { e.visible = true; e.hunted = true; dir.seen.set(sp.key, dir.clock); }
    return e;
  }

  // ---- camera
  gaze(x, y, z, dt, w = 0.85, speed = 0.4, k0 = 3) {
    const cam = this.cam, k = cam.gaze && cam.w > 0.05 ? Math.min(1, dt * k0) : 1;
    cam.gx += (x - cam.gx) * k; cam.gy += (y - cam.gy) * k; cam.gz += (z - cam.gz) * k;
    cam.gaze = true; cam.wT = w; cam.speed = speed;
  }
  rest() { this.cam.wT = 0; }

  // ---- effects
  // an animal leaving or entering the water, seen from below: a ring on the surface, white water, bubbles driven down
  splash(x, z, vx, vz, big, down = 1.2) {
    const f = this.dir.sys.fx, sy = this.dir.sys.U.uSurfaceY.value;
    if (!f) return;
    f.emit(FXK.RING, x, sy - 0.08, z, 0, 0, 0, 0.15 * big, 1.8 * big, 2.2, 1, 1, 1, 1, 0, 0, 0, 1, 0);
    f.emit(FXK.RING, x, sy - 0.1, z, 0, 0, 0, 0.1 * big, 1.1 * big, 1.5, 1, 1, 1, 1, 0, 0, 0, 1, 0);
    for (let i = 0, n = Math.round(22 * Math.min(big, 2.2)); i < n; i++) {
      const a = f.rnd() * TAU, sp = (0.3 + f.rnd() * 1.1) * Math.sqrt(big), sz = 0.02 + f.rnd() * 0.06, r = 0.2 * big * f.rnd();
      f.emit(FXK.BUBBLE, x + Math.cos(a) * r, sy - 0.12 - f.rnd() * 0.35 * big, z + Math.sin(a) * r, Math.cos(a) * sp + vx * 0.2, -(0.3 + f.rnd() * down) * Math.sqrt(big), Math.sin(a) * sp + vz * 0.2,
        sz, sz * 1.6, 1.4 + f.rnd() * 2, 1, 1, 1, 0.9, 1.4, 0.6);
    }
  }
  // a trail of small bubbles off a body
  trail(x, y, z, vx, vy, vz, n = 1, spread = 0.15) {
    const f = this.dir.sys.fx;
    if (f) for (let i = 0; i < n; i++) { const sz = 0.012 + f.rnd() * 0.03; f.emit(FXK.BUBBLE, x + (f.rnd() - 0.5) * spread, y + (f.rnd() - 0.5) * spread, z + (f.rnd() - 0.5) * spread, vx * 0.15, vy * 0.15 + 0.3, vz * 0.15, sz, sz * 1.4, 1.5 + f.rnd() * 2, 1, 1, 1, 0.9, 0.8, 0.3); }
  }
  // a soft cloud of pale stuff (sand raised off the bottom, coral dust, milt): n puffs that swell and thin out
  cloud(x, y, z, size, n, col, life = 4, alpha = 0.4, rise = 0.12) {
    const f = this.dir.sys.fx;
    if (f) for (let i = 0; i < n; i++) {
      const a = f.rnd() * TAU, sp = 0.05 + f.rnd() * 0.3 * size, k = 0.85 + 0.3 * f.rnd();
      f.emit(FXK.INK, x + (f.rnd() - 0.5) * size * 0.5, y + (f.rnd() - 0.3) * size * 0.3, z + (f.rnd() - 0.5) * size * 0.5, Math.cos(a) * sp, rise * (0.3 + f.rnd()), Math.sin(a) * sp,
        size * (0.12 + 0.12 * f.rnd()), size * (0.45 + 0.5 * f.rnd()), life * (0.6 + 0.7 * f.rnd()), col[0] * k, col[1] * k, col[2] * k, alpha, 1.1, 0);
    }
  }
}
