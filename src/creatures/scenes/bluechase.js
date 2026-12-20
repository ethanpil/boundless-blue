// Blue Chase set pieces (zones/bluechase.js): something happens every 30-60 s by day, one act at a time.
//   sailhunt    a pod of sailfish with their sails up circle a sardine ball and take turns to dash in and slash
//               through it with their bills; lit up while they hunt, sails folding away as they leave
//   flyingfish  dorado chase flying fish just under the surface; the fish burst out (a splash ring from below),
//               glide over the craft and plunge back in a few metres on; the camera tilts up to the surface
//   marlin      a blue marlin comes in from the blue, circles a small ball and strikes it two or three times
//   tunaboil    yellowfin tuna rush round and through a ball of sardines driven up under the surface: white water
// Debug: ?event=sailhunt|flyingfish|marlin|tunaboil (or __ocean.creatures.director.triggerEvent(kind)).
// The heroes are single-animal encounters posed every frame through Encounter.HOLD by a small kinematic body (Actor,
// as in scenes/animals.js, copied here so the two files can change independently; the pose buffer is Float64);
// balls and the tuna are ordinary groups whose orbit centre the scene moves. Each ball is marked `hunted`, so the
// director's own strike tick leaves it to the scene. Nothing here looks up a position from before a zone jump.
import { camRequest, easeCam, camBusy } from './index.js';
import { FXK } from '../fx.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const wrap = (a) => a - TAU * Math.round(a / TAU);
const tierK = (sys) => { const k = sys.tierScale; return k < 0.7 ? 0 : k < 1 ? 1 : k > 1 ? 3 : 2; };
const note = (sys, t) => { if (sys.env && typeof sys.env.note === 'function') sys.env.note(t); };

const ZONE = 'bluechase';
const KINDS = ['sailhunt', 'flyingfish', 'marlin', 'tunaboil'];
// the order acts come in: a shuffled bag, sailfish twice as often
const BAG = ['sailhunt', 'flyingfish', 'tunaboil', 'sailhunt', 'marlin', 'flyingfish'];
// per tier (low, medium, high, ultra)
const N_SARD = [110, 160, 210, 250], N_SAIL = [3, 4, 5, 6], N_FLY = [4, 5, 6, 6], N_MAHI = [2, 2, 3, 3], N_TUNA = [10, 14, 18, 22];

// ---------------------------------------------------------------- a posed animal
class Actor {
  constructor(e, x, y, z, psi, th, v) {
    this.e = e; this.L = e.SZ[0]; this.H = new Float64Array(15); e.HOLD = this.H; // (doubles: a float32 steps by cm at route distances)
    this.x = x; this.y = y; this.z = z; this.psi = psi; this.th = th; this.v = v;
    this.yr = 0; this.pr = 0; this.bend = 0; this.tb = 0; this.bank = 0; this.arch = 0; this.amp = 0.8;
    this.fx = 0; this.fy = 0; this.fz = 1;
    this.wn = clamp(4.5 / Math.sqrt(this.L), 0.8, 3.5);
    this.agil = 1; this.mp = 0.6; this.acc = 1.5; this.dec = 2.5;
    this.st = 0; this.t = 0; this.k = 0; this.q = 0; this.dy = 0; this.side = 1; this.w = 1;
    this.wig = 0; this.hx = 0; this.hz = 0; this.hv = 0; this.T = 0; this.H0 = 0; this.n = 0; this.tgt = null;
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
    this._pose(dt);
  }
  seek(dt, tx, ty, tz, vT) {
    const dx = tx - this.x, dz = tz - this.z, dh = Math.hypot(dx, dz);
    this.steer(dt, dh > 0.6 ? Math.atan2(dx, dz) : this.psi, Math.atan2(ty - this.y, Math.max(dh, 0.5)), vT);
  }
  // round (cx, cz) at radius R (dirn +1 / -1) through water that itself moves at (fvx, fvz), holding the height yT
  orbit(dt, cx, cz, R, dirn, yT, vT, fvx, fvz) {
    const dx = this.x - cx, dz = this.z - cz, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    const k = clamp((R - d) / (1.5 + R * 0.25), -0.9, 0.9), tx = uz * dirn + ux * k, tz = -ux * dirn + uz * k;
    const wx = tx * vT + fvx, wz = tz * vT + fvz;
    this.steer(dt, Math.atan2(wx, wz) + dirn * (vT / R) * 2 / this.wn, Math.atan2(yT - this.y, 4 + this.L), Math.max(0.8, Math.hypot(wx, wz)));
  }
  _pose(dt) {
    const e = this.e, L = this.L, v = this.v, sp = Math.max(v, 0.2 + 0.3 * e.speed), fl = e.flex, rb = clamp(5 / Math.sqrt(L), 1, 5);
    const bt = clamp(this.yr / sp * L * Math.min(1, fl / e.kap), -0.75 * fl, 0.75 * fl);
    this.bend += (bt - this.bend) * Math.min(1, dt * rb);
    this.tb += (this.bend - this.tb) * Math.min(1, dt / clamp(0.4 * L / Math.max(v, 0.3), 0.12, 3));
    this.arch += (clamp(this.pr / sp * L, -e.flexV, e.flexV) - this.arch) * Math.min(1, dt * rb * 0.7);
    const bk = e.bankMax * clamp(this.yr * v * L / (e.kap * e.speed * e.speed + 0.01), -1, 1);
    this.bank += (bk - this.bank) * Math.min(1, dt * clamp(4 / Math.sqrt(L), 0.6, 2));
    this.amp += (clamp(0.3 + 0.75 * v / (e.speed + 0.15), 0.3, 1.6) - this.amp) * Math.min(1, dt * 3);
  }
  // excitement target (Encounter.SAIL: sail up and markings lit at 1)
  sail(x) { const S = this.e.SAIL; if (S) S[1] = x; }
  write() {
    const H = this.H, e = this.e, v = this.v, wg = this.wig;
    H[0] = this.x; H[1] = this.y; H[2] = this.z; H[3] = this.fx; H[4] = this.fy; H[5] = this.fz;
    H[6] = this.fx * v; H[7] = this.fy * v; H[8] = this.fz * v;
    H[9] = this.bend + wg; H[10] = this.tb - 0.4 * wg; H[11] = this.amp; H[12] = this.bank; H[13] = this.w; H[14] = this.arch;
    const O = e.plan.orbit;
    if (O) { O.x = this.x - 0.01; O.y = this.y; O.s = -this.z; e.orbA = 0; e.orbR = 0.01; }
    e.unseen = 0; e.visible = true;
  }
  // let go: it swims off on its own from exactly this pose, away to `side` of the route
  release(sh, side) {
    const e = this.e;
    this.H[13] = 0; e.event = null;
    if (e.SAIL) e.SAIL[1] = e.sp.sail ? e.sp.sail.cruise ?? 0 : 0;
    if (e.done) return;
    const s = -this.z;
    e.ls = s; e.ll = this.x - sh.pathX(s); e.lh = Math.min(this.y, -1) - sh.pathY(s);
    e.route = 'cross'; e.vl = side * Math.max(0.8, e.speed); e.vs = e.speed * 0.6; e.latMax = 300;
  }
}

class BlueChase {
  constructor(dir) {
    this.dir = dir; this.kinds = KINDS; this.cam = camRequest();
    this.act = null; this.acc = 0; this.zt = 0; this.next = 0; this.bag = []; this.count = { sailhunt: 0, flyingfish: 0, marlin: 0, tunaboil: 0 };
    this.cam.pmax = 0.45; // (how far up the gaze may tilt: the camera's own limit, raised for the leaps)
  }
  reset() {
    this.act = null; this.acc = 0; this.zt = 0; this.next = 0; this.bag.length = 0;
    const cam = this.cam; cam.w = 0; cam.wT = 0; cam.gaze = false; cam.yaw = 0; cam.pitch = 0; cam.speed = 1; cam.alt = 0; cam.pmax = 0.45;
  }
  trigger(kind) {
    const c = this.dir._c;
    if (!c || this.act || !KINDS.includes(kind)) return false;
    return this._start(kind, c);
  }
  tick(c, dt) {
    easeCam(this.cam, dt);
    const A = this.act;
    if (A) {
      A.t += dt;
      const live = A.kind === 'flyingfish' ? this._fly(A, c, dt) : A.kind === 'tunaboil' ? this._boil(A, c, dt) : this._bill(A, c, dt);
      if (!live) this._end(A);
      return false;
    }
    this.acc += dt;
    if (this.acc < 1) return false; // the schedule is checked once a second
    const el = this.acc, sys = this.dir.sys; this.acc = 0;
    const z = sys.seq.weights(c.s)[0];
    if (z.key !== ZONE || z.w < 0.7) return false;
    if (sys.U && sys.U.uNight.value > 0.35) return false; // the hunters work by day
    if (!this.next) this.next = this.zt + 9 + 7 * this.dir.rng(); // the first one soon after the zone begins
    this.zt += el;
    if (this.zt < this.next || camBusy(this.dir, this.cam, 0.05)) return false;
    if (!this.bag.length) { this.bag.push(...BAG); for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.dir.rng() * (i + 1)); const t = this.bag[i]; this.bag[i] = this.bag[j]; this.bag[j] = t; } }
    const kind = this.bag.pop();
    if (this._start(kind, c)) return true;
    this.next = this.zt + 4; // no budget just now: try again shortly
    return false;
  }
  _start(kind, c) {
    const ok = kind === 'flyingfish' ? this._startFly(c) : kind === 'tunaboil' ? this._startBoil(c) : this._startBill(c, kind === 'marlin');
    if (!ok) return false;
    this.count[kind]++;
    this.dir.lastSpawn = this.dir.clock;
    return true;
  }
  _end(A) {
    const sh = this.dir.sys.shape;
    for (const a of A.actors || []) a.release(sh, a.side);
    if (A.tuna && !A.tuna.done) { const O = A.tuna.plan.orbit; if (O) O.T = A.tuna.age; }
    this.cam.wT = 0; this.cam.pmax = 0.45;
    this.act = null;
    this.next = this.zt + 8 + 14 * this.dir.rng(); // the next act 8-22 s after this one ends
  }

  // ---------------------------------------------------------------- helpers
  // Largest group of `want` (at least `min`) that fits the budgets, retiring groups out of view (as events.js fit).
  _fit(sp, want, min, groups = 1) {
    const dir = this.dir, sys = dir.sys, c = dir._c, tris = sys.cache.map.get(sp.key)?.tris ?? (sp.det < 0 ? 300 : sp.det === 0 ? 700 : 2400);
    while (sys.enc.length > sys.maxEnc - 1 - groups && dir.retireOne(c));
    for (let k = 0; k < 6 && (want > sys.maxInstances - sys.instances || want * tris > sys.maxTris - sys.trisTotal); k++) if (!dir.retireOne(c)) break;
    const n = Math.min(want, sys.maxInstances - sys.instances, Math.floor((sys.maxTris - sys.trisTotal) / tris));
    return n >= min && sys.enc.length <= sys.maxEnc - groups ? n : 0;
  }
  _plan(sp, c, s) {
    const sys = this.dir.sys;
    return this.dir.plan(sp, c, true, sys.seq.weights(s), sys.maxInstances - sys.instances, sys.maxTris - sys.trisTotal, false, false);
  }
  _hero(key, c, x, y, s, psi, th, v, over) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, sp = dir.species(key);
    if (!sp) return null;
    const plan = this._plan(sp, c, s);
    if (!plan) return null;
    Object.assign(plan, { n: 1, kind: 'solo', route: 'circle', zone: 'mid', s0: s, l0: x - sh.pathX(s), h0: y - sh.pathY(s), vs: -Math.cos(psi), vl: Math.sin(psi),
      noSeek: true, fadeIn: true, latMax: 300, sleepy: false, altMul: 1, calf: false, spacing: 1, ringMin: 0.01,
      orbit: { x: x - 0.01, s, y, r: 0.01, w: 0, a0: 0, T: 1e9 } }, over);
    const e = sys.spawn(sp, plan);
    if (!e) return null;
    e.visible = true;
    dir.seen.set(sp.key, dir.clock);
    return new Actor(e, x, y, -s, psi, th, v);
  }
  _ball(key, c, x, y, s, n, spacing) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, sp = dir.species(key);
    const plan = sp && this._plan(sp, c, s);
    if (!plan) return null;
    Object.assign(plan, { n, kind: 'bait', route: 'circle', zone: 'mid', s0: s, l0: x - sh.pathX(s), h0: y - sh.pathY(s), vs: 0, vl: 0, noSeek: true, fadeIn: true,
      latMax: 300, sleepy: false, altMul: 1, spacing, interest: 0.6, orbit: { x: x - 0.01, s, y, r: 0.01, w: 0, a0: 0, T: 1e9 } });
    const e = sys.spawn(sp, plan);
    if (e) { e.visible = true; e.hunted = true; e.event = { type: 'ball', t: 0 }; dir.seen.set(sp.key, dir.clock); }
    return e;
  }
  _squeeze(e, f) {
    const SL = e.SL, n = e.n;
    for (let i = 0; i < n; i++) { const o = i * 4, rr = Math.max(0.3, SL[o] * f); SL[o] = rr; SL[o + 2] *= f; SL[o + 3] = Math.sign(SL[o + 3] || 1) * e.speed / rr; }
    e.R *= f;
  }
  _threat(e, x, y, z) {
    if (!e.threatsNext) { e.threatsNext = new Float32Array(24); e.threats = new Float32Array(24); e.nThreatNext = 0; }
    if (e.nThreatNext < 8) { const k = e.nThreatNext++ * 3; e.threatsNext[k] = x; e.threatsNext[k + 1] = y; e.threatsNext[k + 2] = z - e.anchorZ; }
  }
  // the ball's frame: along the route, `side` metres off it, closing on the craft and then holding `hold` m ahead
  _frame(A, c, dt) {
    const sh = this.dir.sys.shape, ahead = A.S - c.s;
    const want = A.leave ? c.speed * 0.3 : Math.max(0, c.speed - clamp((ahead - A.hold) * 0.3, -0.6, 1.5));
    A.vb += (want - A.vb) * Math.min(1, dt * 1.5);
    const S0 = A.S, X0 = A.X, Y0 = A.Y;
    A.S += A.vb * dt; A.X = sh.pathX(A.S) + A.side * A.lat; A.Y += (Math.min(sh.pathY(A.S) + A.dyP, A.yMax) - A.Y) * Math.min(1, dt * A.yK);
    A.mx = A.X - X0; A.my = A.Y - Y0; A.mz = S0 - A.S;
    if (dt > 1e-4) { A.fvx = A.mx / dt; A.fvz = A.mz / dt; }
    const b = A.ball;
    if (b && !b.done) { const O = b.plan.orbit; O.x = A.X - 0.01; O.y = A.Y; O.s = A.S; b.orbA = 0; b.orbR = 0.01; b.unseen = 0; b.visible = true; }
  }
  _gaze(x, y, z, dt, k0 = 3) {
    const cam = this.cam, k = Math.min(1, dt * k0);
    cam.gx += (x - cam.gx) * k; cam.gy += (y - cam.gy) * k; cam.gz += (z - cam.gz) * k;
  }
  // a fish leaving or entering the water, seen from below: a ring spreading on the surface, white water and bubbles
  _splash(x, z, vx, vz, big) {
    const fxs = this.dir.sys.fx;
    if (!fxs) return;
    fxs.emit(FXK.RING, x, -0.08, z, 0, 0, 0, 0.15 * big, 1.8 * big, 2.2, 1, 1, 1, 1, 0, 0, 0, 1, 0);
    fxs.emit(FXK.RING, x, -0.1, z, 0, 0, 0, 0.1 * big, 1.1 * big, 1.5, 1, 1, 1, 1, 0, 0, 0, 1, 0);
    const n = Math.round(18 * big);
    for (let i = 0; i < n; i++) {
      const a = fxs.rnd() * TAU, sp = 0.3 + fxs.rnd() * 1.1, sz = 0.025 + fxs.rnd() * 0.06;
      fxs.emit(FXK.BUBBLE, x + Math.cos(a) * 0.15, -0.12 - fxs.rnd() * 0.35, z + Math.sin(a) * 0.15, Math.cos(a) * sp + vx * 0.2, -(0.3 + fxs.rnd() * 1.2), Math.sin(a) * sp + vz * 0.2,
        sz, sz * 1.6, 1.5 + fxs.rnd() * 2, 1, 1, 1, 0.9, 1.4, 0.6);
    }
  }
  // a bill slash through the ball: scattered and stunned fish, glints and bubbles at the spot
  _slashFx(x, y, z, A) {
    const fxs = this.dir.sys.fx;
    if (!fxs) return;
    for (let i = 0; i < 10; i++) { const sz = 0.025 + fxs.rnd() * 0.04; fxs.emit(FXK.BUBBLE, x + (fxs.rnd() - 0.5) * 0.9, y + (fxs.rnd() - 0.5) * 0.6, z + (fxs.rnd() - 0.5) * 0.9, A.fvx + (fxs.rnd() - 0.5), 0.3 + fxs.rnd() * 0.6, A.fvz + (fxs.rnd() - 0.5), sz, sz * 1.5, 2.5 + fxs.rnd() * 2, 1, 1, 1, 0.85, 1.2, 0.2); }
    const nS = 3 + ((fxs.rnd() * 4) | 0);
    for (let i = 0; i < nS; i++) {
      const g = 0.75 + 0.25 * fxs.rnd(), sz = 0.07 + 0.03 * fxs.rnd();
      fxs.emit(FXK.SCRAP, x + (fxs.rnd() - 0.5) * 1.2, y - 0.2 + (fxs.rnd() - 0.5) * 0.8, z + (fxs.rnd() - 0.5) * 1.2, A.fvx + (fxs.rnd() - 0.5) * 0.15, -0.05 - 0.1 * fxs.rnd(), A.fvz + (fxs.rnd() - 0.5) * 0.15,
        sz, sz * 0.9, 5 + 3 * fxs.rnd(), 0.62 * g, 0.7 * g, 0.78 * g, 0.92, 0, -0.01);
    }
    for (let i = 0; i < 7; i++) fxs.emit(FXK.GLINT, x + (fxs.rnd() - 0.5) * 1.4, y + (fxs.rnd() - 0.5) * 1, z + (fxs.rnd() - 0.5) * 1.4, A.fvx, 0, A.fvz, 0.06, 0.06, 0.3 + 0.5 * fxs.rnd(), 0.8, 0.9, 1, 1);
  }

  // ================================================================ billfish hunts (sailfish pod, or one blue marlin)
  _startBill(c, marlin) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, r = dir.rng, tk = tierK(sys);
    const key = marlin ? 'bcMarlin' : 'bcSailfish', spH = dir.species(key), spS = dir.species('sardine');
    if (!spH || !spS) return false;
    const nWant = marlin ? 1 : N_SAIL[tk];
    const nH = this._fit(spH, nWant, marlin ? 1 : 2, nWant + 1);
    if (!nH) return false;
    const nS = this._fit(spS, Math.round(N_SARD[tk] * (marlin ? 0.75 : 1)), 50, 1);
    if (!nS) return false;
    const side = r() < 0.5 ? 1 : -1, s = c.s + 22, lat = marlin ? 5.5 : 5, X = sh.pathX(s) + side * lat, Y = Math.min(sh.pathY(s) + 0.8, -3.2);
    const ball = this._ball('sardine', c, X, Y, s, nS, 1.15);
    if (!ball) return false;
    const dirn = r() < 0.5 ? 1 : -1, R = marlin ? 6 : 4.6, actors = [];
    for (let k = 0; k < nH; k++) {
      // (they come in from the blue beyond the ball; a marlin from further off and deeper)
      const a0 = Math.atan2(1, side * 0.4) + (k - (nH - 1) / 2) * 0.75 + (r() - 0.5) * 0.3, d0 = marlin ? 17 : R + 2 + 2.5 * r();
      const x0 = X + side * Math.abs(Math.cos(a0)) * d0, s0 = s + Math.sin(a0) * d0, y0 = Y + (marlin ? -2.5 : [-1.1, 0.5, 1.1, -0.3, 0.9, -1.4][k % 6]);
      const A = this._hero(key, c, x0, y0, s0, Math.atan2(-Math.sin(a0) * dirn, -Math.cos(a0) * dirn), 0, 2.2, { interest: marlin ? 1.6 : 1.4, readLat: 80 });
      if (!A) break;
      A.k = k; A.q = R + (marlin ? 0 : 0.55 * (k % 3)); A.dy = marlin ? -0.4 : [-1.1, 0.5, 1.1, -0.3, 0.9, -1.4][k % 6]; A.side = side;
      A.agil = marlin ? 1.3 : 1.7; A.acc = 3; A.dec = 4; A.sail(marlin ? 0.3 : 0.85);
      actors.push(A);
    }
    if (!actors.length) { ball.done = true; return false; }
    this.act = { kind: marlin ? 'marlin' : 'sailhunt', t: 0, S: s, X, Y, side, lat, hold: marlin ? 10 : 9.5, dyP: 0.8, yMax: -3.2, yK: 2, leave: false,
      vb: Math.max(0, c.speed - 1), mx: 0, my: 0, mz: 0, fvx: 0, fvz: 0, ball, actors, dirn, gapT: marlin ? 6 : 3.5, slashes: 0,
      maxSl: marlin ? 2 + (r() < 0.5 ? 1 : 0) : 7 + nH * 2, dur: marlin ? 40 : 42 + 6 * r(), r0: ball.R, lt: 0, focus: null };
    const cam = this.cam; cam.kind = this.act.kind; cam.gaze = true; cam.gx = X; cam.gy = Y; cam.gz = -s; cam.speed = 0.38; cam.alt = 0; cam.wT = 0.85;
    note(sys, marlin ? 'A blue marlin hunting sardines' : 'Sailfish herding a sardine ball');
    return true;
  }
  _bill(A, c, dt) {
    const dir = this.dir, sys = dir.sys, r = dir.rng, ball = A.ball, ac = A.actors, marlin = A.kind === 'marlin';
    if (ball.done) return false;
    this._frame(A, c, dt);
    const X = A.X, Y = A.Y, Z = -A.S;
    if (!A.leave && (A.t > A.dur || A.slashes >= A.maxSl || A.S - c.s < -2)) { A.leave = true; A.lt = 0; }
    let live = 0, focus = null;
    if (!A.leave) {
      A.gapT -= dt;
      if (A.gapT <= 0) { // the next one goes in, from where the dash will cross the view
        let best = null, bs = -1e9;
        for (const a of ac) {
          if (a.st !== 0 || a.e.done || a.t < 1.5) continue;
          const lx = c.x - X, lz = c.z - Z, ll = Math.hypot(lx, lz) || 1, dx = a.x - X, dz = a.z - Z, dl = Math.hypot(dx, dz) || 1;
          const sc = -Math.abs((dx * lx + dz * lz) / (dl * ll)) + r() * 0.6; // across the line of sight
          if (sc > bs) { bs = sc; best = a; }
        }
        if (best) { best.st = 1; best.t = 0; best.hx = (X - best.x); best.hz = (Z - best.z); const l = Math.hypot(best.hx, best.hz) || 1; best.hx /= l; best.hz /= l; best.sail(1); }
        A.gapT = (marlin ? 4.5 : 2.2) + r() * (marlin ? 2.5 : 1.8);
      }
      if (ball.R > A.r0 * 0.72) this._squeeze(ball, Math.exp(-0.05 * dt)); // herded tighter
    }
    for (const a of ac) {
      if (a.e.done) continue;
      live++; a.t += dt; a.wig *= 1 - Math.min(1, dt * 8);
      const vC = marlin ? 2.3 : 2.1;
      if (A.leave) {
        a.sail(a.e.sp.sail.cruise ?? 0.2);
        a.seek(dt, a.x + A.side * 30, a.y - 4, a.z - 20, 2.6);
      } else if ((a.st === 0 || a.st === 3) && Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z) < 4 + a.L * 0.5) { // (too near the lens: out and down)
        a.seek(dt, a.x + (a.x - c.x) * 3, Math.min(a.y, c.y) - 2, a.z + (a.z - c.z) * 3, 2.6);
        if (a.st === 3 && a.t > 2.2) { a.st = 0; a.t = 0; }
      } else if (a.st === 0) { // circling with the ball's way on, each at its own height
        a.orbit(dt, X, Z, a.q, A.dirn, Y + a.dy, vC, A.fvx, A.fvz);
        if (!marlin && a.t > 1) a.sail(0.7 + 0.3 * Math.max(0, Math.sin(A.t * 0.9 + a.k * 1.7)));
      } else if (a.st === 1) { // the dash, straight at the ball
        a.seek(dt, X + a.hx * 0.6, Y + a.dy * 0.2, Z + a.hz * 0.6, marlin ? 6 : 5.5); a.acc = 5;
        focus = a;
        const d = Math.hypot(X - a.x, Y - a.y, Z - a.z);
        if (d < 1.6 + a.L * 0.25 || a.t > 3.5) { a.st = 2; a.t = 0; a.acc = 3; }
      } else if (a.st === 2) { // the slash: the bill swipes from side to side through the fish
        a.steer(dt, a.psi, 0, marlin ? 3 : 2.6);
        a.wig = 1.05 * Math.sin(a.t * 19) * Math.min(1, a.t * 6);
        focus = a;
        const bx = a.x + a.fx * a.L * 0.6, by = a.y + a.fy * a.L * 0.6, bz = a.z + a.fz * a.L * 0.6;
        this._threat(ball, bx, by, bz); this._threat(ball, a.x, a.y, a.z);
        if (a.n === 0 && a.t > 0.12) {
          a.n = 1; A.slashes++;
          a.e.event = { type: 'strike', t: 0, dur: 1e9, prey: null, a: 0, w: 0 }; // (a new event object: the audio plays the scatter)
          this._slashFx(bx, by, bz, A);
          if (ball.R < A.r0 * 1.4) this._squeeze(ball, 1.12);
          dir.pace.mark();
        }
        if (a.t > 0.75) { a.st = 3; a.t = 0; a.n = 0; a.wig = 0; a.e.event = null; } // (a held animal's event is never cleared for it: it would hold the sail up)
      } else { // through and out, turning back to the ring
        a.steer(dt, a.psi + A.dirn * 1.1, clamp((Y + a.dy - a.y) * 0.3, -0.4, 0.4), 2.4);
        if (a.t > 2.2) { a.st = 0; a.t = 0; a.sail(marlin ? 0.35 : 0.85); }
      }
      a.write();
    }
    if (!live) return false;
    // the gaze holds the ball, drawn toward the one that dashes
    const cam = this.cam;
    if (focus) this._gaze(X + (focus.x - X) * 0.45, Y + (focus.y - Y) * 0.45, Z + (focus.z - Z) * 0.45, dt);
    else this._gaze(X, Y, Z, dt, 2);
    cam.speed = 0.38;
    if (A.leave) { A.lt += dt; cam.wT = 0; return A.lt < 5; }
    cam.wT = 0.85;
    return A.t < 90;
  }

  // ================================================================ dorado chasing flying fish
  // The frame is a point ahead of the craft (it travels with it); the fish run across and ahead under the surface and
  // leap from about 4-7 m ahead, so the flight passes through the window of sky overhead.
  _startFly(c) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, r = dir.rng, tk = tierK(sys);
    const spF = dir.species('bcFlying'), spM = dir.species('bcMahi');
    if (!spF || !spM) return false;
    const nF = this._fit(spF, N_FLY[tk], 3, N_FLY[tk] + N_MAHI[tk]);
    if (!nF) return false;
    const side = r() < 0.5 ? 1 : -1, s = c.s + 16, X = sh.pathX(s), actors = [], fish = [], mahi = [];
    for (let k = 0; k < nF; k++) {
      const x0 = X + side * (5 + 1.2 * k + r() * 2), s0 = s + (r() - 0.3) * 6, y0 = -1.2 - r() * 0.6;
      const a = this._hero('bcFlying', c, x0, y0, s0, Math.atan2(-side, 0.5), 0, 3, { interest: 1.2, readLat: 60 });
      if (!a) break;
      a.k = k; a.side = side; a.agil = 2.5; a.acc = 6; a.dec = 3; a.mp = 0.9;
      a.T = 6 + k * (0.8 + r() * 0.9) + r() * 0.6; // when it leaps (once the view has tilted up to the surface)
      a.n = r() < 0.45 ? 2 : 1;                       // how many times
      fish.push(a); actors.push(a);
    }
    if (fish.length < 2) { for (const a of fish) a.e.done = true; return false; }
    const nM = Math.min(N_MAHI[tk], this._fit(spM, N_MAHI[tk], 1, N_MAHI[tk]) || 0);
    for (let k = 0; k < nM; k++) {
      const a = this._hero('bcMahi', c, X + side * (8 + 2 * k), -2.6 - k * 0.8, s - 2 + k * 3, Math.atan2(-side, 0.4), 0, 3, { interest: 1.3, readLat: 60 });
      if (!a) break;
      a.k = k; a.side = side; a.agil = 2; a.acc = 4; a.dec = 3; a.mp = 0.7; a.sail(0.9);
      mahi.push(a); actors.push(a);
    }
    this.act = { kind: 'flyingfish', t: 0, S: s, side, actors, fish, mahi, leap: null, leapT: 0, end: 0, mx: 0, mz: 0, fvx: 0, fvz: 0 };
    const cam = this.cam; cam.kind = 'flyingfish'; cam.pmax = 1.05; cam.gaze = true; cam.gx = X + side * 2; cam.gy = -0.5; cam.gz = -s; cam.speed = 0.3; cam.alt = 0; cam.wT = 0.85;
    note(sys, 'Dorado chasing flying fish');
    return true;
  }
  _fly(A, c, dt) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, r = dir.rng;
    // the frame stays 6 m ahead of the craft (a little further while it is still closing)
    const S0 = A.S; A.S += (c.s + 5 - A.S) * Math.min(1, dt * 0.5) + c.speed * dt;
    const FX = sh.pathX(A.S), FZ = -A.S; A.mz = S0 - A.S;
    let air = null, live = 0, pend = 0;
    for (const a of A.fish) {
      if (a.e.done) continue;
      live++; a.t += dt;
      if (a.st === 0) { // running under the surface, zigzagging across the route a little ahead of the craft
        const tx = FX - a.side * 3.5 + Math.sin(A.t * 0.7 + a.k) * 1.5, tz = FZ - 0.5 - a.k * 0.6 + Math.sin(A.t * 1.3 + a.k * 2) * 1.0;
        a.seek(dt, tx, -1.2 - 0.25 * Math.sin(A.t * 2 + a.k), tz, 3.2 + 0.6 * Math.sin(A.t * 3 + a.k));
        if (a.n > 0) pend++;
        if (a.n > 0 && A.t > a.T) { // the take-off run: up at a steep angle, very fast
          a.st = 1; a.t = 0;
          const ex = FX - a.side * 4 - a.x, ez = FZ - 2 - a.z; // (across the route, to the far side)
          a.hx = ex; a.hz = ez; const l = Math.hypot(ex, ez) || 1; a.hx /= l; a.hz /= l;
        }
      } else if (a.st === 1) {
        a.mp = 1.0; a.acc = 10;
        a.steer(dt, Math.atan2(a.hx, a.hz), 0.7, 9);
        if (a.y > -0.05) { // out: a splash ring from below, then the glide
          a.st = 2; a.t = 0; a.hv = 7.5 + r() * 2.5; a.H0 = 0.7 + r() * 0.6; a.T = 1.6 + r() * 1.2; a.y = 0;
          this._splash(a.x, a.z, a.fx * a.hv, a.fz * a.hv, 1);
          a.e.event = { type: 'splash', t: 0 };
          if (!A.leap) dir.pace.mark();
          A.leap = a; A.leapT = 0;
        }
      } else if (a.st === 2) { // gliding: wings spread, the tail still; a low arc over the waves
        const f = Math.min(1, a.t / a.T), yy = a.H0 * Math.sin(Math.PI * f), dy = a.H0 * Math.PI / a.T * Math.cos(Math.PI * f);
        a.x += a.fx / Math.max(Math.cos(a.th), 0.2) * a.hv * dt; a.z += a.fz / Math.max(Math.cos(a.th), 0.2) * a.hv * dt;
        // (drawn as its silhouette just under the surface: the water surface is an opaque plane, so a fish above it
        // would be hidden; from below, a fish in the air shows as a shape gliding in the bright surface anyway)
        a.th = Math.atan2(dy, a.hv) * 0.15; a.y = -0.07 - 0.05 * (1 - yy / a.H0); a.v = a.hv; a.yr = 0; a.pr = 0; a._f();
        a.amp += (0.12 - a.amp) * Math.min(1, dt * 6); a.bend *= 0.9; a.tb *= 0.9;
        air = a;
        if (f >= 1) { // back in: a splash where it plunges, and it dives
          a.st = 3; a.t = 0; a.n--; a.y = -0.15; a.th = -0.45; a.v = 4.5;
          this._splash(a.x, a.z, a.fx * a.hv, a.fz * a.hv, 0.8);
          a.e.event = { type: 'splash', t: 0 };
          a.T = A.t + 3 + r() * 3; a.side = -a.side; // (the next run goes back across)
        }
      } else { // the dive, then back to the run
        a.mp = 0.9; a.acc = 6;
        a.steer(dt, a.psi, a.t < 0.5 ? -0.5 : 0.1, 3.2);
        if (a.t > 1.2) { a.st = 0; a.t = 0; }
      }
      if (a.st !== 2 && a.st !== 1 && a.y > -0.25) { a.y = -0.25; if (a.th > 0 && a.st !== 1) a.th *= 0.5; }
      a.write();
    }
    if (air) A.leapT = 0; else A.leapT += dt;
    // the dorado: each goes for a fish, under the one in the air to where it will come down
    for (const m of A.mahi) {
      if (m.e.done) continue;
      live++; m.t += dt;
      let best = null, bd = 1e9;
      for (const a of A.fish) {
        if (a.e.done) continue;
        const d = Math.hypot(a.x - m.x, a.z - m.z) + (a.st === 2 ? -3 : 0) + (a.k % A.mahi.length === m.k ? -2 : 0);
        if (d < bd) { bd = d; best = a; }
      }
      if (best) {
        let tx = best.x, tz = best.z, ty = best.y - 0.9;
        if (best.st === 2) { const rem = Math.max(0, best.T - best.t) * best.hv; tx += best.fx * rem; tz += best.fz * rem; ty = -2; }
        const d = Math.hypot(tx - m.x, tz - m.z);
        m.seek(dt, tx, Math.min(ty, -1.0), tz, d > 3 ? 5.5 : 3.6);
      } else m.seek(dt, m.x + m.side * 20, -3, m.z - 10, 3);
      if (m.y > -0.9) m.y = -0.9;
      m.sail(0.55 + 0.45 * Math.abs(Math.sin(A.t * 2.3 + m.k * 1.3))); // flashing
      m.write();
    }
    // the gaze: up at the surface over the chase the whole time (the head takes about 6 s to tilt that far), the
    // chase low in the frame, and drawn toward a fish in the air
    if (air) this._gaze(air.x * 0.5 + FX * 0.5, -0.4, air.z * 0.5 + FZ * 0.5, dt, 1.2);
    else {
      let gx = 0, gz = 0, n = 0;
      for (const a of A.fish) if (!a.e.done) { gx += a.x; gz += a.z; n++; }
      if (n) this._gaze(gx / n * 0.5 + FX * 0.5, -0.5, gz / n * 0.5 + FZ * 0.5, dt, 1.2);
    }
    const cam = this.cam;
    cam.speed = 0.3;
    if (!pend && !air) A.end += dt;
    if (!live || A.end > 4 || A.t > 45) { cam.wT = 0; return false; }
    cam.wT = 0.85;
    return true;
  }

  // ================================================================ a tuna boil
  _startBoil(c) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, r = dir.rng, tk = tierK(sys);
    const spT = dir.species('yellowfin'), spS = dir.species('sardine');
    if (!spT || !spS) return false;
    const nT = this._fit(spT, N_TUNA[tk], 6, 2);
    if (!nT) return false;
    const nS = this._fit(spS, Math.round(N_SARD[tk] * 0.8), 50, 1);
    if (!nS) return false;
    const side = r() < 0.5 ? 1 : -1, s = c.s + 24, lat = 5.5, X = sh.pathX(s) + side * lat, Y = -3.2;
    const ball = this._ball('sardine', c, X, Y, s, nS, 1.05);
    if (!ball) return false;
    const plan = this._plan(spT, c, s);
    if (!plan) { ball.done = true; return false; }
    const dirn = r() < 0.5 ? 1 : -1, R = 3.4;
    Object.assign(plan, { n: nT, kind: 'pod', route: 'circle', zone: 'mid', fadeIn: true, latMax: 300, sleepy: false, spacing: 0.55, interest: 1.3,
      orbit: { x: X, s: s, y: Y - 0.6, r: R, w: dirn * 0.95, a0: r() * TAU, T: 1e9 } });
    const tuna = sys.spawn(spT, plan);
    if (!tuna) { ball.done = true; return false; }
    tuna.visible = true; tuna.hunted = true; dir.seen.set(spT.key, dir.clock);
    this.act = { kind: 'tunaboil', t: 0, S: s, X, Y, side, lat, hold: 9, dyP: 0, yMax: -3.2, yK: 0.5, leave: false,
      vb: Math.max(0, c.speed - 1), mx: 0, my: 0, mz: 0, fvx: 0, fvz: 0, ball, tuna, actors: [], R, dur: 26 + 6 * r(), wh: 0, th: 0, lt: 0, r0: ball.R, hit: false };
    const cam = this.cam; cam.kind = 'tunaboil'; cam.gaze = true; cam.gx = X; cam.gy = Y; cam.gz = -s; cam.speed = 0.38; cam.alt = 0; cam.wT = 0.85;
    note(sys, 'Yellowfin tuna driving sardines to the surface');
    return true;
  }
  _boil(A, c, dt) {
    const sys = this.dir.sys, fxs = sys.fx, ball = A.ball, tu = A.tuna;
    if (ball.done || tu.done) return false;
    if (!A.leave && (A.t > A.dur || A.S - c.s < -2)) { A.leave = true; A.lt = 0; const O = tu.plan.orbit; if (O) O.T = tu.age; }
    // the ball is driven up under the surface over the first ten seconds
    A.yMax = -3.2 + 1.7 * Math.min(1, A.t / 10); A.yK = 0.6;
    this._frame(A, c, dt);
    const X = A.X, Y = A.Y, Z = -A.S;
    if (!A.leave) {
      const O = tu.plan.orbit;
      O.x = X; O.s = A.S; O.y = Y - 0.4 - 0.6 * Math.sin(A.t * 0.8);
      tu.orbR = A.R * (0.55 + 0.45 * Math.abs(Math.sin(A.t * 0.6))); // rushes in through the ball and out again
      tu.unseen = 0;
      A.th -= dt;
      if (A.th <= 0 && tu.P) { // the tuna near the ball are threats
        A.th = 0.12;
        for (let k = 0; k < 3; k++) { const i = Math.floor(Math.random() * tu.n) * 3; this._threat(ball, tu.P[i], tu.P[i + 1], tu.P[i + 2] + tu.anchorZ); }
      }
      if (!A.hit && A.t > 4) { A.hit = true; this.dir.pace.mark(); tu.event = null; }
      // white water over the ball once it is near the top
      if (fxs && Y > -2.2) {
        A.wh += dt * 22;
        while (A.wh >= 1) {
          A.wh -= 1;
          const a = fxs.rnd() * TAU, rr = fxs.rnd() * 2.2, sz = 0.04 + fxs.rnd() * 0.1;
          fxs.emit(FXK.BUBBLE, X + Math.cos(a) * rr, -0.1 - fxs.rnd() * 0.5, Z + Math.sin(a) * rr, Math.cos(a) * 0.6 + A.fvx, -(0.4 + fxs.rnd() * 1.4), Math.sin(a) * 0.6 + A.fvz, sz, sz * 1.5, 1.5 + fxs.rnd() * 2.5, 1, 1, 1, 0.85, 1.3, 0.5);
        }
        if (fxs.rnd() < dt * 1.6) this._splash(X + (fxs.rnd() - 0.5) * 3, Z + (fxs.rnd() - 0.5) * 3, 0, 0, 0.7);
      }
      if (ball.R < A.r0 * 1.3 && fxs && fxs.rnd() < dt * 0.8) this._squeeze(ball, 1.08);
      else if (ball.R > A.r0 * 0.8) this._squeeze(ball, Math.exp(-0.06 * dt));
    }
    const cam = this.cam;
    this._gaze(X, Math.min(Y + 0.6, -1), Z, dt, 2);
    cam.speed = 0.38;
    if (A.leave) { A.lt += dt; cam.wT = 0; return A.lt < 4; }
    cam.wT = 0.85;
    return A.t < 80;
  }
}

export default function scene(dir) { return new BlueChase(dir); }
