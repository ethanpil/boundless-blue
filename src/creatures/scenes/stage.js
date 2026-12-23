// The shared stage of the bright zones' scenes (dolphinbay, mobulas, parrotreef, butterflylagoon, pups, grouperpass):
// a scheduler that runs one act at a time in its own zone, animals posed by a small swimmer model, and the splashes,
// sand and milt they raise. A zone's scene extends Stage: each kind has a method of that name,
//   kind(c) => act | null        starts it: spawn, return { tick(A, c, dt) => still running?, end?(A) , ... } or null
// and Stage does the rest (budgets, camera request, release of the posed animals, the next act's time).
// (Blue Chase has the older copy of the swimmer: scenes/bluechase.js.)
import { camRequest, easeCam, camBusy } from './index.js';
import { FXK } from '../fx.js';

export const TAU = Math.PI * 2;
const G = 9.81;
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
  constructor(e, x, y, z, psi, th, v, i = 0) { // (i: which member of a flock)
    if (i === 0) e.HOLD = new Float64Array(15 * e.n);
    this.e = e; this.i = i; this.L = e.SZ[i]; this.H = i || e.n > 1 ? e.HOLD.subarray(i * 15, i * 15 + 15) : e.HOLD;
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
    if (O && this.i === 0) { O.x = this.x - 0.01; O.y = this.y; O.s = -this.z; e.orbA = 0; e.orbR = 0.01; }
    if (e.SPIN) e.SPIN[this.i] = 0;
    e.unseen = 0; e.visible = true;
  }
  // let go: it swims off on its own from exactly this pose, away to `side` of the route
  release(sh) {
    const e = this.e;
    this.H[13] = 0; e.event = null;
    if (e.done) return;
    e.BANK[this.i] = wrap(e.BANK[this.i]); this.x += this.ox; this.y += this.oy; this.z += this.oz;
    if (this.i > 0) return; // (a flock's course is its first member's)
    const s = -this.z;
    e.ls = s; e.ll = this.x - sh.pathX(s); e.lh = Math.min(this.y, -1) - sh.pathY(s);
    e.route = 'cross'; e.vl = this.side * Math.max(0.6, e.speed); e.vs = e.speed * 0.6; e.latMax = 300;
  }
}

// ---------------------------------------------------------------- the stage
const RARE = new Set(['spermWhaleRest', 'devilRay', 'hammerheadPinnacle']);
export class Stage {
  // o: { zone, kinds, bag (the order acts are drawn from), first: [lo, hi] s into the zone, gap: [lo, hi] s between acts,
  //      day: true = by day only }
  constructor(dir, o) {
    this.dir = dir; this.o = o; this.kinds = o.kinds; this.cam = camRequest(); this.cam.pmax = 0.45;
    this.act = null; this.acc = 0; this.zt = 0; this.next = 0; this.bag = []; this.count = {};
  }
  reset() {
    this.act = null; this.acc = 0; this.zt = 0; this.next = 0; this.bag.length = 0;
    const cam = this.cam; cam.w = 0; cam.wT = 0; cam.gaze = false; cam.yaw = 0; cam.pitch = 0; cam.speed = 1; cam.alt = 0; cam.pmax = 0.45; cam.zoom = 1; cam.brake = false; cam.low = 0; cam.pmin = -0.5;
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
    if (this.zt < this.next || camBusy(this.dir, this.cam, 0.05) || this._rare(c)) return false;
    if (!this.bag.length) { const B = this.bag; B.push(...o.bag); for (let i = B.length - 1; i > 0; i--) { const j = Math.floor(this.dir.rng() * (i + 1)), t = B[i]; B[i] = B[j]; B[j] = t; } }
    if (this._start(this.bag.pop(), c)) return true;
    this.next = this.zt + 4; // no room just now: try again shortly
    return false;
  }
  // resting sperm whales, a devil-ray school (events.js) nearby: no act takes the camera from those
  _rare(c) {
    for (const e of this.dir.sys.enc) if (RARE.has(e.sp.key) && !e.done && !e.dying && !e.HOLD && Math.abs(e.anchorZ - c.z) < 170 && e.dist < 160) return true;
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
    this.cam.wT = 0; this.cam.pmax = 0.45; this.cam.alt = 0; this.cam.brake = false; this.cam.low = 0; this.cam.pmin = -0.5; this.act = null;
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
  // n posed animals in ONE encounter (a spawning rush, a file of sharks): place(k) => [x, y, s, psi, v]; an Actor for each
  flock(key, c, n, place, over) {
    const p0 = place(0), e = this.group(key, c, p0[0], p0[1], p0[2], n, { kind: 'school', formation: 'loose', spacing: 0.8, ...over }), out = [];
    if (e) for (let k = 0; k < e.n; k++) { const p = k ? place(k) : p0, a = new Actor(e, p[0], p[1], -p[2], p[3], 0, p[4], k); a.k = k; out.push(a); }
    return out;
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

  // the fish of group e flee this point during the next update (a predator's snout, flank, tail: call it for each, every tick)
  threat(e, x, y, z) {
    if (!e.threatsNext) { e.threatsNext = new Float32Array(24); e.threats = new Float32Array(24); e.nThreatNext = 0; }
    if (e.nThreatNext < 8) { const k = e.nThreatNext++ * 3; e.threatsNext[k] = x; e.threatsNext[k + 1] = y; e.threatsNext[k + 2] = z - e.anchorZ; }
  }

  // ---- leaping
  // An act's tick: the actors cruise abreast ahead of the lens (lanes a.dx, a.dy, a.ds round A.S); one after the other
  // they turn in, charge at the surface, leave it, and fall back in where the camera is looking. A takes: S, vb, next,
  // leaps: 0, max; spin (rad/s about the body's length; 0 none); flop: true = lands flat on its belly, and glides off;
  // pace [lo, hi] s between leaps; fd / gy: how far ahead of the lens and under the surface the leaps cross the view.
  leaps(A, c, dt) {
    const sys = this.dir.sys, sh = sys.shape, sy = sys.U.uSurfaceY.value;
    A.vb += (Math.max(0.3, c.speed - clamp((A.S - c.s - (A.lead || 4.6)) * 0.3, -1.2, 1.2)) - A.vb) * Math.min(1, dt * 1.5);
    A.S += A.vb * dt;
    { // the frame the leaps cross: ahead of the lens and a little under the surface; the camera holds on it
      const k = Math.min(1, dt * 2), fd = A.fd || 7.2, fx = c.x + c.fx * fd, fz = c.z + c.fz * fd;
      if (A.fx === undefined) { A.fx = fx; A.fz = fz; A.rx = -c.fz; A.rz = c.fx; }
      A.fx += (fx - A.fx) * k + c.vx * dt * (1 - k); A.fz += (fz - A.fz) * k + c.vz * dt * (1 - k); A.rx += (-c.fz - A.rx) * k; A.rz += (c.fx - A.rz) * k;
    }
    const done = A.leaps >= A.max || A.t > 46;
    A.next -= dt;
    if (!done && A.next <= 0) {
      let b = null;
      for (const a of A.actors) if (a.st === 0 && !a.e.done && a.t > 1.5 && (!b || a.n < b.n || (a.n === b.n && a.t > b.t))) b = a;
      if (b) { b.st = 1; b.t = 0; b.n++; b.q = 0; b.tx = this.rr(-1.3, 1.3); b.pull = false; // (where its leap crosses the frame, metres from its middle)
         A.leaps++; }
      A.next = A.leaps % 3 === 2 ? 0.6 * A.pace[0] : this.rr(A.pace[0], A.pace[1]);
    }
    let live = 0, busy = false;
    for (const a of A.actors) {
      if (a.e.done) continue;
      live++; a.t += dt;
      const s = A.S + a.ds, x = sh.pathX(s) + a.dx, y = clamp(sh.pathY(s) + a.dy, a.over(sh, dt, 0.5), sy - 1.1);
      if (a.st === 0) { // cruising abreast, each in its own lane
        a.seek(dt, x, y, -s - 5, clamp(A.vb + (s + a.z) * 0.5, 0.8, 5));
        a.roll *= 1 - Math.min(1, dt * 2);
      } else if (a.st === 1) { // down a little for the run-up, then up at full power, the spin starting under water
        busy = true;
        const ex = A.fx + A.rx * a.tx, ez = A.fz + A.rz * a.tx, d = Math.hypot(ex - a.x, ez - a.z);
        if (!a.pull && (d < 2.1 || (a.t > 1 && (ex - a.x) * a.fx + (ez - a.z) * a.fz < 0))) a.pull = true;
        const up = a.pull;
        a.agil = up ? 3.2 : 2.6;
        a.steer(dt, up ? a.psi : Math.atan2(ex - a.x, ez - a.z), up ? 1.15 : clamp((Math.max(sy - (A.run || 5.2), a.over(sh, dt, 0.5)) - a.y) * 0.5, -0.5, 0.3), up ? 6.6 : 4.4);
        if (up) { a.q = Math.min(a.q + dt * 9, A.spin); a.roll += a.q * dt * Math.sin(clamp(a.th, 0, 1)); if (a.y > sy - 3) this.trail(a.x - a.fx * 0.5, a.y - a.fy * 0.5, a.z - a.fz * 0.5, a.fx * a.v, a.fy * a.v, a.fz * a.v, 2, 0.3); }
        if (a.y > sy - 0.15 * a.L) {
          a.st = 2; a.t = 0; a.vx = a.fx * a.v * 0.8; a.vz = a.fz * a.v * 0.8; a.vy = Math.max(5.2, a.fy * a.v); a.th0 = a.th; a.T = 2 * a.vy / G; a.q = A.spin * (1.1 + 0.27 * this.dir.rng());
          this.splash(a.x, a.z, a.vx, a.vz, 1.1, 0.8); this.mark();
        } else if (a.t > 4) { a.st = 0; a.t = 0; }
      } else if (a.st === 2) { // in the air: a ballistic arc, turning about its own length
        busy = true;
        a.vy -= G * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt; a.roll += a.q * dt;
        a.th = a.th0 + ((A.flop ? -0.08 : -0.95) - a.th0) * smooth(a.t / a.T); a.yr = 0; a.pr = 0; a._f(); a.pose(dt);
        if (a.y < sy - 0.1 && a.vy < 0) {
          a.st = 3; a.t = 0; a.v = A.flop ? 1.2 : 5.2;
          if (A.flop) { a.roll = 0; a.q = 0; }
          a.e.event = { type: 'splash', t: 0 }; // (heard as a splash)
          this.splash(a.x, a.z, a.vx, a.vz, A.flop ? 1.9 : 1.7, A.flop ? 1.1 : 2.6); this.mark();
        }
      } else { // back under in a sheath of bubbles, the spin running out, then level
        busy = busy || a.t < 1.2;
        a.q *= 1 - Math.min(1, dt * 2.6); a.roll += a.q * dt;
        a.agil = 1.8; a.dec = 3.2;
        a.steer(dt, a.psi, a.t < 0.45 ? (A.flop ? -0.05 : -0.95) : clamp((y - a.y) * 0.4, -0.5, 0.5), 2.6);
        if (a.t < 0.9) this.trail(a.x - a.fx * 0.7, a.y - a.fy * 0.7, a.z - a.fz * 0.7, a.fx * a.v * 0.6, a.fy * a.v, a.fz * a.v * 0.6, 4, 0.4);
        if (a.t > 1.6) { a.dx = clamp((a.x - sh.pathX(-a.z)), -4.5, 4.5); if (Math.abs(a.dx) < 2) a.dx = a.dx < 0 ? -2 : 2; // (its new lane is where it came down)
          a.st = 0; a.t = 0; a.e.event = null; a.roll = wrap(a.roll); a.agil = 1.6; }
      }
      a.write();
    }
    this.gaze(A.fx, sy - (A.gy || 2.3), A.fz, dt, 0.9, 0.45, 2);
    return live > 0 && (!done || busy);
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
