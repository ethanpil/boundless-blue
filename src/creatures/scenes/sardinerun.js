// The Sardine Run's bait balls (zones/sardinerun.js; debug: ?event=sardineball | gannets | brydes).
// One episode at a time, every 30-60 s of zone time by day: a ball of sardines held near the surface a little ahead of
// the craft and to one side, travelling with it (as the thresher's ball in animals.js), and around it
//   dolphins   3-6, circling the ball on rings of their own (herding it tight) and taking turns to slash through it
//   sharks     1-3 copper sharks patrolling under the ball and rising through it now and then
//   gannets    3-6 birds plunging in from the air: a splash and a white column of bubbles, a dive of 2-8 m with the
//              wings swept back, a grab, then up on beating wings (each bird is hidden in the air between dives)
//   seal       sometimes a Cape fur seal weaving round the ball and darting through
//   whale      sometimes a Bryde's whale rising almost vertically through the ball, which takes most of what is left
// Every strike takes fish: the eaten ones fade out of the ball (per-instance fade), so the ball shrinks; once it is
// down to a fifth, or a whale has been through it, what is left scatters and the predators leave. The next ball forms
// a little further on. The camera holds the ball from about 7 m, its gaze leaning toward whatever is striking.
// All heroes are single-animal encounters posed through Encounter.HOLD by an Actor (as in animals.js: a small
// kinematic body with spring-eased turn rates); every pose buffer is Float64 (global positions). Nothing here looks up
// a position from before a zone jump (reset() forgets the episode; the animals are removed by creatures.reset()).
import { camRequest, easeCam, camBusy } from './index.js';
import { FXK } from '../fx.js';

const TAU = Math.PI * 2;
const ZONE = 'sardinerun';
const KINDS = ['sardineball', 'gannets', 'brydes'];
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const wrap = (a) => a - TAU * Math.round(a / TAU);
const tierK = (sys) => { const k = sys.tierScale; return k < 0.7 ? 0 : k < 1 ? 1 : k > 1 ? 3 : 2; };
const note = (sys, t) => { if (sys.env && typeof sys.env.note === 'function') sys.env.note(t); };
// per tier (low, medium, high, ultra)
const N_BALL = [150, 220, 300, 360], N_DOL = [3, 4, 5, 6], N_GAN = [3, 4, 5, 6], N_SHARK = [1, 2, 2, 3];
const FIRST = [3, 8];   // seconds of zone time before the first episode
const AGAIN = [3, 7];   // seconds between the end of one and the start of the next
const N_AMB = [2, 3, 3, 4]; // gannets plunging on the run between the episodes
const AHEAD = 6.5, LAT = 3.6; // where the ball holds: metres ahead of the lens along the route, and to one side
const _q = [];

// ---------------------------------------------------------------- a posed animal (as animals.js Actor)
class Actor {
  constructor(e, x, y, z, psi, th, v) {
    this.e = e; this.L = e.SZ[0]; this.H = new Float64Array(15); e.HOLD = this.H;
    this.x = x; this.y = y; this.z = z; this.psi = psi; this.th = th; this.v = v;
    this.yr = 0; this.pr = 0; this.bend = 0; this.tb = 0; this.bank = 0; this.arch = 0; this.amp = 0.8; this.ampT = -1;
    this.fx = 0; this.fy = 0; this.fz = 1;
    this.wn = clamp(4.5 / Math.sqrt(this.L), 0.8, 3.5);
    this.agil = 1; this.mp = 0.6; this.acc = 1.2; this.dec = 2;
    this.st = 0; this.t = 0; this.T = 0; this.R = 4; this.dy = 0; this.dirn = 1; this.side = 1; this.k = 0;
    this.tx = 0; this.ty = 0; this.tz = 0; this.v0 = 0; this.bit = false; this.md = 1e9; this.hid = false;
    this.gj = 0; this.gp = 0; this.bt = 0; // --- gape --- (the whale: jaw, pouch, time since the bite)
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
    this.steer(dt, dh > 0.6 ? Math.atan2(dx, dz) : this.psi, Math.atan2(ty - this.y, Math.max(dh, 0.4)), vT);
  }
  _pose(dt) {
    const e = this.e, L = this.L, v = this.v, sp = Math.max(v, 0.2 + 0.3 * e.speed), fl = e.flex, rb = clamp(5 / Math.sqrt(L), 1, 5);
    const bt = clamp(this.yr / sp * L * Math.min(1, fl / e.kap), -0.75 * fl, 0.75 * fl);
    this.bend += (bt - this.bend) * Math.min(1, dt * rb);
    this.tb += (this.bend - this.tb) * Math.min(1, dt / clamp(0.4 * L / Math.max(v, 0.3), 0.12, 3));
    this.arch += (clamp(this.pr / sp * L, -e.flexV, e.flexV) - this.arch) * Math.min(1, dt * rb * 0.7);
    const bk = e.bankMax * clamp(this.yr * v * L / (e.kap * e.speed * e.speed + 0.01), -1, 1);
    this.bank += (bk - this.bank) * Math.min(1, dt * clamp(4 / Math.sqrt(L), 0.6, 2));
    const at = this.ampT >= 0 ? this.ampT : clamp(0.3 + 0.75 * v / (e.speed + 0.15), 0.3, 1.6);
    this.amp += (at - this.amp) * Math.min(1, dt * (this.ampT >= 0 ? 6 : 3));
  }
  write() {
    const H = this.H, e = this.e, v = this.v;
    H[0] = this.x; H[1] = this.y; H[2] = this.z; H[3] = this.fx; H[4] = this.fy; H[5] = this.fz;
    H[6] = this.fx * v; H[7] = this.fy * v; H[8] = this.fz * v;
    H[9] = this.bend; H[10] = this.tb; H[11] = this.amp; H[12] = this.bank; H[13] = 1; H[14] = this.arch;
    const O = e.plan.orbit;
    if (O) { O.x = this.x - 0.01; O.y = this.y; O.s = -this.z; e.orbA = 0; e.orbR = 0.01; }
    e.unseen = 0; e.visible = true;
  }
  release(sh, side) {
    const e = this.e;
    this.H[13] = 0; e.event = null;
    if (e.done) return;
    const s = -this.z;
    e.ls = s; e.ll = this.x - sh.pathX(s); e.lh = Math.min(this.y, -1.5) - sh.pathY(s);
    e.route = 'cross'; e.vl = side * Math.max(0.8, e.speed); e.vs = e.speed * 0.6; e.latMax = 300;
  }
  get noseX() { return this.x + 0.45 * this.L * this.fx; }
  get noseY() { return this.y + 0.45 * this.L * this.fy; }
  get noseZ() { return this.z + 0.45 * this.L * this.fz; }
}

class SardineRun {
  constructor(dir) {
    this.dir = dir; this.kinds = KINDS; this.cam = camRequest();
    this.act = null; this.acc = 0; this.zt = 0; this.due = -1; this.count = 0; this.why = ""; this.amb = []; this.ambT = 0; this.ambOn = false; this.ambN = 0;
    this._ctx = { A: null, c: null, dt: 0, X: 0, Y: 0, Z: 0, mx: 0, my: 0, mz: 0, lx: 0, ly: 0, lz: 0, dBall: 0, ending: false };
    this._p = [0, 0, 0];
  }
  reset() {
    this.act = null; this.acc = 0; this.zt = 0; this.due = -1; this.amb.length = 0; this.ambT = 0; this.ambOn = false;
    const cam = this.cam; cam.w = 0; cam.wT = 0; cam.gaze = false; cam.yaw = 0; cam.pitch = 0; cam.speed = 1; cam.alt = 0;
  }
  trigger(kind) {
    const c = this.dir._c;
    if (!c || this.act || !KINDS.includes(kind)) return false;
    return this._start(c, kind, true);
  }
  tick(c, dt) {
    easeCam(this.cam, dt);
    if (dt > 0) this._ambient(c, dt, this.ambOn);
    if (this.act) {
      this.act.t += dt;
      if (!this._run(this.act, c, dt)) this._end(this.act);
      return false;
    }
    this.acc += dt;
    if (this.acc < 1) return false;
    const el = this.acc, dir = this.dir, sys = dir.sys, r = dir.rng; this.acc = 0;
    const z = sys.seq.weights(c.s)[0], night = sys.U ? sys.U.uNight.value : 0;
    this.ambOn = z.key === ZONE && z.w >= 0.7 && night <= 0.45;
    if (!this.ambOn) return false; // (the birds and most of the hunting are by day)
    this.zt += el;
    if (this.due < 0) this.due = this.zt + FIRST[0] + (FIRST[1] - FIRST[0]) * r();
    if (this.zt < this.due || camBusy(dir, this.cam, 0.05)) return false;
    if (this._start(c, r() < 0.22 ? 'brydes' : 'sardineball', false)) return true;
    this.due = this.zt + (this.why === 'fit' ? 2 : 6 + 6 * r()); // no budget yet (groups are fading out for it), or no room here: a little further on
    return false;
  }

  // ---------------------------------------------------------------- helpers
  _tris(sp) { return this.dir.sys.cache.map.get(sp.key)?.tris ?? (sp.det < 0 ? 300 : sp.det === 0 ? 700 : 2400); }
  // how many of sp fit (at least min, at most want), retiring unseen groups to make room; `keep` tris stay free
  _fit(sp, want, min, groups = 1, keep = 0) {
    const dir = this.dir, sys = dir.sys, c = dir._c, tris = this._tris(sp), room = () => sys.maxTris - sys.trisTotal - keep;
    while (sys.enc.length > sys.maxEnc - 1 - groups && dir.retireOne(c));
    for (let k = 0; k < 6 && (want > sys.maxInstances - sys.instances || want * tris > room()); k++) if (!dir.retireOne(c)) break;
    if (min * tris > room()) this._shed(c, min * tris - room());
    const n = Math.min(want, sys.maxInstances - sys.instances, Math.floor(room() / tris));
    return n >= min && sys.enc.length <= sys.maxEnc - groups ? n : 0;
  }
  // a visible table group gives way to the set piece (it fades out): the biggest that is not part of the scene
  _shed(c, need) {
    const sys = this.dir.sys, A = this.act;
    let freed = 0;
    for (const e of sys.enc) if (e.dying && !e.done) freed += e.tris ?? 0; // (already on their way out)
    for (let k = 0; k < 3 && freed < need; k++) {
      let best = null, bt = 0;
      for (const e of sys.enc) {
        if (e.done || e.dying || e.HOLD || (A && e === A.ball)) continue;
        const t = (e.tris ?? 0) * (e.sp.key === 'srSardineRun' ? 0.15 : 1); // (the streaming run goes last: it is the zone's look)
        if (t > bt) { bt = t; best = e; }
      }
      if (!best || !bt) break;
      best.dying = true; freed += best.tris;
    }
    return freed >= need;
  }
  _plan(sp, c, s) {
    const sys = this.dir.sys;
    return this.dir.plan(sp, c, true, sys.seq.weights(s), sys.maxInstances - sys.instances, sys.maxTris - sys.trisTotal, false, false);
  }
  _hero(key, c, x, y, s, psi, th, v, over) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, sp = dir.species(key);
    if (!sp || sys.enc.length >= sys.maxEnc) return null;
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
  _ballAt(c, x, y, s, n) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, sp = dir.species('srSardine');
    const plan = sp && this._plan(sp, c, s);
    if (!plan) return null;
    Object.assign(plan, { n, kind: 'bait', route: 'circle', zone: 'mid', s0: s, l0: x - sh.pathX(s), h0: y - sh.pathY(s), vs: 0, vl: 0, noSeek: true, fadeIn: true,
      latMax: 300, sleepy: false, altMul: 1, spacing: 1.15, interest: 0.7, orbit: { x: x - 0.01, s, y, r: 0.01, w: 0, a0: 0, T: 1e9 } });
    const e = sys.spawn(sp, plan);
    if (!e) return null;
    e.visible = true; e.hunted = true; // (the scene's: the director's delight tick sends no hunters of its own)
    e.IFD = new Float32Array(e.n).fill(1); // per-instance fade: eaten fish fade out (bait balls never run _recycle)
    e.event = { type: 'ball', t: 0 }; // (part of the scene: full update rate)
    dir.seen.set(sp.key, dir.clock);
    return e;
  }
  _squeeze(e, f) {
    const SL = e.SL, n = e.n;
    for (let i = 0; i < n; i++) { const o = i * 4, rr = Math.max(0.25, SL[o] * f); SL[o] = rr; SL[o + 2] *= f; SL[o + 3] = Math.sign(SL[o + 3] || 1) * e.speed / rr; }
    e.R *= f;
  }
  _threat(e, x, y, z) {
    if (!e.threatsNext) { e.threatsNext = new Float32Array(24); e.threats = new Float32Array(24); e.nThreatNext = 0; }
    if (e.nThreatNext < 8) { const k = e.nThreatNext++ * 3; e.threatsNext[k] = x; e.threatsNext[k + 1] = y; e.threatsNext[k + 2] = z - e.anchorZ; }
  }
  // room for the episode round (x, y, s): nothing solid within R, the floor at least `below` under y
  _room(x, y, s, R, below) {
    const sys = this.dir.sys, sh = sys.shape;
    for (let k = 0; k < 9; k++) {
      const a = k * TAU / 8, rr = k === 8 ? 0 : R, px = x + Math.cos(a) * rr, ps = s + Math.sin(a) * rr;
      if (sh.floorAt(px, ps) > y - below) return false;
      if (sh.ceilingAt(px, ps) < -0.4) return false;
    }
    const reg = sys.env && sys.env.obstacles;
    if (reg) {
      reg.query(x, s, R + 2, _q);
      for (let j = 0; j < _q.length; j++) { const o = _q[j]; if (Math.max(o.ay, o.by) + o.r > y - below) return false; }
    }
    return true;
  }
  // Fish taken at (x, y, z) (global): the k uneaten members nearest to it start to fade; returns how many.
  _eat(A, x, y, z, k) {
    const e = A.ball, P = e.P, az = e.anchorZ, n = e.n, E = A.eaten, bi = A.bi, bd = A.bd;
    let m = 0;
    for (let i = 0; i < n; i++) {
      if (E[i]) continue;
      const i3 = i * 3, dx = P[i3] - x, dy = P[i3 + 1] - y, dz = P[i3 + 2] + az - z, d = dx * dx + dy * dy + dz * dz;
      if (d > 9) continue;
      let j;
      if (m < k) j = m++;
      else if (d < bd[k - 1]) j = k - 1;
      else continue;
      while (j > 0 && bd[j - 1] > d) { bd[j] = bd[j - 1]; bi[j] = bi[j - 1]; j--; }
      bd[j] = d; bi[j] = i;
    }
    for (let j = 0; j < m; j++) E[bi[j]] = 1;
    A.alive -= m;
    return m;
  }
  // the scatter of a strike: silver scraps of fish sinking, glints, a puff of bubbles; the fish dart from the hunter
  _strikeFx(A, x, y, z, big) {
    const fxs = this.dir.sys.fx, ball = A.ball;
    this._threat(ball, x, y, z);
    if (!fxs) return;
    for (let i = 0; i < (big ? 26 : 10); i++) { const sz = 0.03 + fxs.rnd() * 0.06; fxs.emit(FXK.BUBBLE, x + (fxs.rnd() - 0.5) * 1.2, y + (fxs.rnd() - 0.5) * 0.9, z + (fxs.rnd() - 0.5) * 1.2, A.fvx + (fxs.rnd() - 0.5) * 1.4, 0.4 + fxs.rnd(), A.fvz + (fxs.rnd() - 0.5) * 1.4, sz, sz * 1.5, 3 + fxs.rnd() * 3, 1, 1, 1, 0.9, 1.2, 0.2); }
    const ns = big ? 14 : 5 + ((fxs.rnd() * 4) | 0);
    for (let i = 0; i < ns; i++) {
      const g = 0.75 + 0.25 * fxs.rnd(), sz = 0.06 + 0.04 * fxs.rnd();
      fxs.emit(FXK.SCRAP, x + (fxs.rnd() - 0.5) * 1.4, y + (fxs.rnd() - 0.5) * 0.8, z + (fxs.rnd() - 0.5) * 1.4, A.fvx + (fxs.rnd() - 0.5) * 0.3, -0.05 - 0.12 * fxs.rnd(), A.fvz + (fxs.rnd() - 0.5) * 0.3,
        sz, sz * 0.8, 3 + 3 * fxs.rnd(), 0.62 * g, 0.7 * g, 0.78 * g, 0.92, 0, -0.01);
    }
    for (let i = 0; i < 7; i++) fxs.emit(FXK.GLINT, x + (fxs.rnd() - 0.5) * 1.6, y + (fxs.rnd() - 0.5) * 1.2, z + (fxs.rnd() - 0.5) * 1.6, A.fvx, 0, A.fvz, 0.06, 0.06, 0.3 + 0.5 * fxs.rnd(), 0.85, 0.92, 1, 1);
  }
  _hit(A, a, k, big = false) {
    if (A.ball.done) return;
    const m = this._eat(A, a.noseX, a.noseY, a.noseZ, k);
    A.hits++;
    this._strikeFx(A, a.noseX, a.noseY, a.noseZ, big);
    a.e.event = { type: 'strike', t: 0, dur: 1e9, prey: null, a: 0, w: 0 }; // (a new event object: the audio plays the scatter)
    A.focus = a; A.focusT = 1.6;
    if (m && !A.seen) { A.seen = true; this.dir.pace.mark(); }
    A.puff = Math.min(1.6, A.puff + (big ? 0.9 : 0.35)); // the ball bursts open a little and closes again
  }

  // ---------------------------------------------------------------- start / end
  _start(c, kind, force) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, r = dir.rng, tk = tierK(sys);
    if (!force && sys.seq.weights(c.s + 30)[0].key !== ZONE) return false;
    const s = c.s + 19, px = sh.pathX(s);
    let side = 0;
    for (const k of r() < 0.5 ? [1, -1] : [-1, 1]) {
      let ok = true;
      for (let q = 0; q <= 4 && ok; q++) {
        const sq = s + q * 10, w = sys.seq.weights(sq)[0];
        if (!force && (w.key !== ZONE || w.w < 0.6)) ok = false;
        else if (!this._room(sh.pathX(sq) + k * LAT, this._ballY(sq), sq, 6, kind === 'brydes' || !force ? 17 : 8)) ok = false;
      }
      if (ok) { side = k; break; }
    }
    if (!side) { this.why = 'room'; return false; }
    const spB = dir.species('srSardine');
    if (!spB) return false;
    const nD = N_DOL[tk], nG = N_GAN[tk], nS = N_SHARK[tk];
    // (the hunters' triangles are kept free: a ball that took the whole budget left no room for the dolphins)
    const tr = (k) => { const q = dir.species(k); return q ? this._tris(q) : 0; };
    const keep = nD * tr('srDolphin') + nG * tr('srGannet') + nS * tr('srCopper') + tr('srFurSeal') + (kind === 'brydes' ? Math.max(9000, tr('srBrydes')) : 0);
    const nB = this._fit(spB, N_BALL[tk], 60, nD + nG + nS + 3, keep);
    if (!nB) { this.why = 'fit'; return false; }
    const X = px + side * LAT, Y = this._ballY(s);
    const ball = this._ballAt(c, X, Y, s, nB);
    if (!ball) { this.why = 'ball'; return false; }
    const A = this.act = {
      kind, t: 0, X, Y, S: s, side, vb: Math.max(0, c.speed - 1), fvx: 0, fvy: 0, fvz: 0, ball, n0: nB, alive: nB, eaten: new Uint8Array(nB),
      bi: new Int32Array(8), bd: new Float64Array(8), R0: 0, puff: 0, dols: [], sharks: [], gans: [], seal: null, whale: null,
      next: 3, gNext: kind === 'gannets' ? 1 : 7 + 3 * r(), sNext: 11 + 4 * r(), whaleT: kind === 'brydes' ? 11 : r() < 0.25 ? 18 + 8 * r() : 1e9,
      hits: 0, wNo: '', ox: 0, oy: 0, os: 0, gulp: 0, sealOn: r() < 0.45, focus: null, focusT: 0, seen: false, endT: -1, chk: 0, close: false, gx: X, gy: Y, gz: -s,
    };
    this._squeeze(ball, 0.75); A.R0 = ball.R;
    // the dolphins have been at it already: they circle the ball on rings of their own as the craft arrives
    const sp0 = dir.species('srDolphin'), dirn = r() < 0.5 ? 1 : -1;
    for (let k = 0; k < nD && sp0; k++) {
      const a = r() * 0.4 + k * TAU / nD, R = 3.4 + 1.4 * (k % 3) / 2, dy = -1.4 + 2.2 * ((k * 0.618) % 1);
      const x = X + Math.cos(a) * R, ss = s + Math.sin(a) * R, psi = Math.atan2(-Math.sin(a) * dirn, -Math.cos(a) * dirn);
      const d = this._hero('srDolphin', c, x, Y + dy, ss, psi, 0, 2.6, { interest: 1.2, readLat: 60 });
      if (!d) break;
      d.R = R; d.dy = dy; d.dirn = dirn; d.agil = 1.6; d.side = side; d.k = k; d.T = 2 + 3 * r();
      A.dols.push(d);
    }
    if (!A.dols.length) { this.why = 'dols'; ball.done = true; this.act = null; return false; }
    const cam = this.cam; cam.kind = 'sardineball'; cam.gaze = true; cam.gx = X; cam.gy = Y; cam.gz = -s; cam.speed = 0.5; cam.alt = -0.4; cam.wT = 0.85;
    note(sys, kind === 'brydes' ? "A Bryde's whale on a sardine bait ball" : 'Dolphins herding sardines into a bait ball');
    this.count++;
    dir.lastSpawn = dir.clock;
    return true;
  }
  _ballY(s) { const sh = this.dir.sys.shape; return Math.min(sh.pathY(s) + 2.2, -3.4); }
  _end(A) {
    const sh = this.dir.sys.shape, r = this.dir.rng;
    for (const a of [...A.dols, ...A.sharks, A.seal, A.whale]) if (a) a.release(sh, a.side * (r() < 0.7 ? 1 : -1));
    for (const g of A.gans) { g.H[13] = 0; g.e.done = true; }
    if (!A.ball.done) A.ball.dying = true;
    this.cam.wT = 0;
    this.act = null;
    this.due = this.zt + AGAIN[0] + (AGAIN[1] - AGAIN[0]) * r();
  }

  // ---------------------------------------------------------------- the episode
  _run(A, c, dt) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, r = dir.rng, cam = this.cam, ball = A.ball;
    if (ball.done) return false;
    ball.unseen = 0; ball.visible = true;
    // the ball's frame: along the route, closing on the craft and then holding AHEAD m in front of it
    const ahead = A.S - c.s, ending = A.endT >= 0;
    const want = ending ? c.speed * 0.4 : Math.max(0, c.speed - clamp((ahead - AHEAD) * 0.35, -0.8, 1.6));
    A.vb += (want - A.vb) * Math.min(1, dt * 1.5);
    const S0 = A.S + A.os, X0 = A.X + A.ox, Y0 = A.Y + A.oy;
    A.S += A.vb * dt; A.X = sh.pathX(A.S) + A.side * LAT; A.Y += (this._ballY(A.S) - A.Y) * Math.min(1, dt * 1.5);
    // the whale's lunge drags what is left of the ball into its mouth (the frame is pulled to the rising snout)
    let tox = 0, toy = 0, tos = 0;
    const wh = A.whale;
    if (wh && wh.st === 0 && A.gulp < 1.6) {
      const dx = wh.noseX - A.X, dy = wh.noseY - A.Y, ds = -wh.noseZ - A.S;
      if (Math.hypot(dx, dy, ds) < 6) { tox = dx * 0.85; toy = dy * 0.85; tos = ds * 0.85; }
    }
    if (wh && wh.bit) A.gulp += dt;
    const ok = Math.min(1, dt * (tox || toy || tos ? 5 : 1.2));
    A.ox += (tox - A.ox) * ok; A.oy += (toy - A.oy) * ok; A.os += (tos - A.os) * ok;
    const X = A.X + A.ox, Y = A.Y + A.oy, S = A.S + A.os, Z = -S, mx = X - X0, my = Y - Y0, mz = S0 - S;
    if (dt > 1e-4) { A.fvx = mx / dt; A.fvy = my / dt; A.fvz = mz / dt; }
    const O = ball.plan.orbit; O.x = X - 0.01; O.y = Y; O.s = S; ball.orbA = 0; ball.orbR = 0.01;
    if (!A.close && ahead < AHEAD + 5) A.close = true;
    // eaten fish fade out; the ball keeps tight, smaller as it is eaten, bursting open after each strike
    const IFD = ball.IFD, E = A.eaten;
    const fk = A.gulp > 0 ? 1.1 : 3; // (the whale's mouthful goes over about a second: the ball is seen to vanish into it)
    for (let i = 0; i < ball.n; i++) if (E[i] && IFD[i] > 0) IFD[i] = Math.max(0, IFD[i] - dt * fk);
    A.puff = Math.max(0, A.puff - dt * 0.8);
    const frac = A.alive / A.n0, Rt = A.R0 * (0.5 + 0.5 * Math.sqrt(frac)) * (1 + 0.6 * A.puff) * (A.gulp > 0 && A.gulp < 1.6 ? 0.45 : 1);
    if (ball.R > 0.05) this._squeeze(ball, Math.exp(clamp(Math.log(Rt / ball.R), -1, 1) * Math.min(1, dt * 1.2)));
    A.chk -= dt;
    if (A.chk < 0 && !ending) { // the zone ends, or rock ahead: it breaks up
      A.chk = 1;
      const w = sys.seq.weights(S + 10)[0];
      if (w.key !== ZONE || !this._room(sh.pathX(S + 10) + A.side * LAT, this._ballY(S + 10), S + 10, 5, 6)) A.endT = A.t;
    }
    const wPend = A.whaleT < 1e9 || (A.whale && A.whale.st === 0); // (a whale on its way: the ball lasts until it has been through)
    if (!ending && ((frac < 0.2 && !wPend) || frac < 0.06 || A.t > 62 || ahead < -2)) A.endT = A.t;
    // the lens: nothing passes within ~2.4 m of it
    const lx = c.x, ly = c.y, lz = c.z, dBall = Math.hypot(X - lx, Y - ly, Z - lz);
    const ctx = this._ctx; // (one object, refilled every frame)
    ctx.A = A; ctx.c = c; ctx.dt = dt; ctx.X = X; ctx.Y = Y; ctx.Z = Z; ctx.mx = mx; ctx.my = my; ctx.mz = mz; ctx.lx = lx; ctx.ly = ly; ctx.lz = lz; ctx.dBall = dBall; ctx.ending = ending;
    // dolphins: circling and slashing (one rush every ~1.5-3.5 s, by whichever crosses the view best)
    A.next -= dt;
    if (A.close && !ending && A.next < 0) {
      let best = null, bs = 0.25;
      for (const d of A.dols) {
        if (d.st !== 0 || d.e.done || d.t < 1.2) continue;
        const ux = d.x - X, uz = d.z - Z, ul = Math.hypot(ux, uz) || 1, vx = X - lx, vz = Z - lz, vl = Math.hypot(vx, vz) || 1;
        const cross = 1 - Math.abs((ux * vx + uz * vz) / (ul * vl)); // its rush runs across the view
        if (cross > bs) { bs = cross; best = d; }
      }
      if (best) { this._rush(best, X, Y, Z, 5.4 + r(), lx, ly, lz); A.next = 1.5 + 2 * r(); } else A.next = 0.4;
    }
    // (a rush aims at a point in the ball's frame: it travels with the ball)
    for (const d of A.dols) if (d.st === 1) { d.tx += mx; d.ty += my; d.tz += mz; }
    for (const k of A.sharks) if (k.st === 1) { k.tx += mx; k.ty += my; k.tz += mz; }
    if (A.seal && A.seal.st === 1) { A.seal.tx += mx; A.seal.ty += my; A.seal.tz += mz; }
    for (const d of A.dols) this._dolphin(ctx, d);
    // sharks: from below, once the craft is close
    A.sNext -= dt;
    if (A.close && !ending && A.sharks.length < N_SHARK[tierK(sys)] && A.sNext < 0) {
      A.sNext = 5 + 4 * r();
      const a = r() * TAU, x = X + Math.cos(a) * 7, s = S + Math.sin(a) * 7, y = Math.max(Y - 5, sh.floorAt(x, s) + 2.5);
      const k = this._hero('srCopper', c, x, y, s, a + Math.PI * 0.5, 0, 1.4, { interest: 1.1, readLat: 60 });
      if (k) { k.side = A.side; k.T = 3 + 3 * r(); k.R = 5 + r(); k.dirn = r() < 0.5 ? 1 : -1; k.agil = 1.1; A.sharks.push(k); }
    }
    for (const k of A.sharks) this._shark(ctx, k);
    // gannets: plunging from the air
    A.gNext -= dt;
    if (A.close && !ending && A.gans.length < N_GAN[tierK(sys)] && A.gNext < 0) {
      A.gNext = A.gans.length < 2 ? 0.8 : 1.6;
      const g = this._hero('srGannet', c, X, -0.3, S, 0, -1.2, 0, { interest: 1.0, readLat: 40, fadeIn: false, zone: 'surface' });
      if (g) { g.st = 3; g.t = 0; g.T = 0.3 + 1.2 * r(); g.hid = true; g.e.IFD = new Float32Array(1); A.gans.push(g); }
    }
    for (const g of A.gans) this._gannet(ctx, g);
    // a fur seal, sometimes
    if (A.sealOn && !A.seal && A.close && !ending && A.t > 14) {
      A.sealOn = false;
      const a = r() * TAU, x = X + Math.cos(a) * 6, s = S + Math.sin(a) * 6;
      const k = this._hero('srFurSeal', c, x, Y - 1, s, a + Math.PI * 0.5, 0, 2, { interest: 1.1, readLat: 50 });
      if (k) { k.side = A.side; k.R = 2.6; k.dirn = r() < 0.5 ? 1 : -1; k.T = 2 + 2 * r(); k.agil = 1.8; A.seal = k; }
    }
    if (A.seal) this._seal(ctx, A.seal);
    // the whale, sometimes
    if (!A.whale && A.close && !ending && A.t > A.whaleT) this._startWhale(ctx);
    if (A.whale) this._whale(ctx, A.whale);
    // the gaze: the ball, leaning toward the latest strike; the whale's lunge takes it
    A.focusT -= dt;
    let fx = X, fy = Y, fz = Z;
    const fo = A.whale && A.whale.st <= 1 ? A.whale : A.focusT > 0 && A.focus && !A.focus.e.done ? A.focus : null;
    if (fo) { const k = fo === A.whale ? 0.75 : 0.3; fx += (fo.noseX - X) * k; fy += (fo.noseY - Y) * k; fz += (fo.noseZ - Z) * k; }
    const gk = Math.min(1, dt * 2);
    A.gx += (fx - A.gx) * gk; A.gy += (fy - A.gy) * gk; A.gz += (fz - A.gz) * gk;
    cam.gx = A.gx; cam.gy = A.gy; cam.gz = A.gz; cam.speed = A.whale ? 0.15 : A.close ? 0.34 : 0.7;
    const hold = A.whale && (!ending || A.t - A.endT < 5); // (the camera stays on the whale's lunge and its sinking away)
    cam.wT = hold ? 1 : ending ? 0 : 0.88;
    if (ending) {
      if (!ball.dying && !(A.whale && A.t - A.endT < 4.5)) { ball.dying = true; this._squeeze(ball, 1.6); } // (with a whale: what it left scatters, then goes)
      return A.t - A.endT < (A.whale ? 7 : 4);
    }
    return true;
  }

  // a rush straight through the ball's middle to a point beyond it (never past the lens)
  _rush(a, X, Y, Z, v, lx, ly, lz) {
    let ux = X - a.x, uy = Y - a.y, uz = Z - a.z; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    let tx = X + ux * 5, ty = Y + uy * 3, tz = Z + uz * 5;
    // (the segment from the ball to the end point keeps 2.6 m off the lens)
    const qx = lx - X, qy = ly - Y, qz = lz - Z, t = clamp((qx * (tx - X) + qy * (ty - Y) + qz * (tz - Z)) / 25, 0, 1);
    const cx = X + (tx - X) * t - lx, cy = Y + (ty - Y) * t - ly, cz = Z + (tz - Z) * t - lz, cd = Math.hypot(cx, cy, cz);
    if (cd < 2.6) { const k = (2.6 - cd) / (cd || 1); tx += cx * k; ty += cy * k + 0.8; tz += cz * k; }
    ty = Math.min(ty, -1.2);
    a.st = 1; a.t = 0; a.tx = tx; a.ty = ty; a.tz = tz; a.bit = false; a.md = 1e9; a.v0 = v; a.acc = 5; a.dec = 4;
  }
  // a rush bites once: inside reach, or at its closest pass if that came within reach + 1.4 m (a slash along the edge)
  _bites(a, dc, reach) {
    if (a.bit) return false;
    if (dc < reach || (dc > a.md + 0.15 && a.md < reach + 1.4)) { a.bit = true; return true; }
    if (dc < a.md) a.md = dc;
    return false;
  }
  _set(x, y, z) { const p = this._p; p[0] = x; p[1] = y; p[2] = z; return p; }
  // keep a target point 2.6 m or more off the lens (pushed out)
  _clearLens(ctx, p) {
    const dx = p[0] - ctx.lx, dy = p[1] - ctx.ly, dz = p[2] - ctx.lz, d = Math.hypot(dx, dy, dz);
    if (d < 2.6) { const k = (2.6 - d) / (d || 1); p[0] += dx * k; p[1] += dy * k; p[2] += dz * k; }
    return p;
  }
  // round the ball on its own ring (radius R, height dy) in the ball's frame
  _orbit(ctx, a, R, dy, v) {
    const { X, Y, Z, dt, A } = ctx, dx = a.x - X, dz = a.z - Z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    const Rr = Math.min(R, ctx.dBall - 2.9), k = clamp((Math.max(Rr, 1.6) - d) / 2.2, -0.9, 0.9);
    const tx = uz * a.dirn + ux * k, tz = -ux * a.dirn + uz * k;
    const wx = tx * v + A.fvx, wz = tz * v + A.fvz, vT = Math.max(0.9, Math.hypot(wx, wz));
    a.steer(dt, Math.atan2(wx, wz) + a.dirn * (v / Math.max(R, 1)) * 2 / a.wn, Math.atan2(Y + dy - a.y, 4), vT);
  }
  _dolphin(ctx, a) {
    const { A, X, Y, Z, dt } = ctx;
    if (a.e.done) return;
    a.t += dt;
    if (ctx.ending) { a.seek(dt, a.x + (a.x - X) * 4 + A.side * 10, Math.min(a.y, -2), a.z + (a.z - Z) * 4 - 12, 3.4); a.write(); return; }
    if (a.st === 0) this._orbit(ctx, a, a.R, a.dy, 2.6);
    else if (a.st === 1) { // the rush
      a.seek(dt, a.tx, a.ty, a.tz, a.v0);
      const dc = Math.hypot(a.noseX - X, a.noseY - Y, a.noseZ - Z);
      if (this._bites(a, dc, A.ball.R + 0.7)) this._hit(A, a, 6 + ((this.dir.rng() * 7) | 0));
      if (Math.hypot(a.tx - a.x, a.ty - a.y, a.tz - a.z) < 1.2 || a.t > 3.2) { a.st = 2; a.t = 0; a.acc = 1.5; a.dec = 2; }
    } else { // back round onto its ring
      const ang = Math.atan2(a.z - Z, a.x - X) + a.dirn * 0.8, p = this._clearLens(ctx, this._set(X + Math.cos(ang) * a.R, Y + a.dy, Z + Math.sin(ang) * a.R));
      a.seek(dt, p[0], p[1], p[2], 3.2);
      if (Math.abs(Math.hypot(a.x - X, a.z - Z) - a.R) < 1.2 || a.t > 4) { a.st = 0; a.t = 0; }
    }
    if (a.y > -0.9) a.y = -0.9;
    a.write();
  }
  _shark(ctx, a) {
    const { A, X, Y, Z, dt } = ctx, r = this.dir.rng;
    if (a.e.done) return;
    a.t += dt;
    if (ctx.ending) { a.seek(dt, a.x + A.side * 20, a.y - 4, a.z - 15, 1.8); a.write(); return; }
    if (a.st === 0) { // patrolling under the ball
      this._orbit(ctx, a, a.R, -4.2, 1.4);
      if (a.t > a.T && Math.hypot(a.x - X, a.z - Z) > 3) {
        this._rush(a, X, Y - 0.3, Z, 4.2 + r(), ctx.lx, ctx.ly, ctx.lz); a.ty = Math.min(a.ty + 1.5, -1.4); a.mp = 1.0; a.agil = 1.4;
      }
    } else if (a.st === 1) {
      a.seek(dt, a.tx, a.ty, a.tz, a.v0);
      const dc = Math.hypot(a.noseX - X, a.noseY - Y, a.noseZ - Z);
      if (this._bites(a, dc, A.ball.R + 0.6)) this._hit(A, a, 10 + ((r() * 8) | 0), true);
      if (Math.hypot(a.tx - a.x, a.ty - a.y, a.tz - a.z) < 1.4 || a.t > 4) { a.st = 2; a.t = 0; a.acc = 1; a.dec = 1.5; a.mp = 0.6; }
    } else { // down and round again
      const ang = Math.atan2(a.z - Z, a.x - X) + a.dirn * 0.6;
      a.seek(dt, X + Math.cos(ang) * a.R, Y - 4.2, Z + Math.sin(ang) * a.R, 1.7);
      if (a.y < Y - 3 || a.t > 6) { a.st = 0; a.t = 0; a.T = 4 + 4 * r(); a.agil = 1.1; }
    }
    if (a.y > -1.2) a.y = -1.2;
    a.write();
  }
  _seal(ctx, a) {
    const { A, X, Y, Z, dt } = ctx, r = this.dir.rng;
    if (a.e.done) return;
    a.t += dt;
    if (ctx.ending) { a.seek(dt, a.x + A.side * 14, Math.min(a.y + 1, -1.5), a.z - 12, 2.8); a.write(); return; }
    if (a.st === 0) {
      this._orbit(ctx, a, a.R, 1.0 * Math.sin(a.t * 1.3), 2.9);
      if (a.t > a.T) { this._rush(a, X, Y, Z, 4 + r(), ctx.lx, ctx.ly, ctx.lz); a.mp = 1.1; }
    } else if (a.st === 1) {
      a.seek(dt, a.tx, a.ty, a.tz, a.v0);
      if (this._bites(a, Math.hypot(a.noseX - X, a.noseY - Y, a.noseZ - Z), A.ball.R * 0.9 + 0.4)) this._hit(A, a, 4 + ((r() * 4) | 0));
      if (Math.hypot(a.tx - a.x, a.ty - a.y, a.tz - a.z) < 1.1 || a.t > 3) { a.st = 2; a.t = 0; a.mp = 0.6; }
    } else {
      const ang = Math.atan2(a.z - Z, a.x - X) + a.dirn * 0.9, p = this._clearLens(ctx, this._set(X + Math.cos(ang) * a.R, Y, Z + Math.sin(ang) * a.R));
      a.seek(dt, p[0], p[1], p[2], 3);
      if (a.t > 2.2) { a.st = 0; a.t = 0; a.T = 2.5 + 3 * r(); }
    }
    if (a.y > -0.8) a.y = -0.8;
    a.write();
  }

  // ---------------------------------------------------------------- gannets
  // st 3: in the air (hidden) until its timer runs out; 0: the plunge (wings swept back, a white trail behind);
  // 1: the grab; 2: back up on beating wings to the surface, where it leaves
  // gannet pieces shared by the scene's birds and the ambient ones: the entry splash, the plunge (true once it is
  // over) and the climb back to the surface (true once it is out, with a small splash)
  _gEntry(a, fxs) {
    if (!fxs) return; // a burst of white water and big bubbles at the surface
    for (let i = 0; i < 22; i++) { const sz = 0.06 + fxs.rnd() * 0.16, an2 = fxs.rnd() * TAU, rr2 = fxs.rnd() * 0.5; fxs.emit(FXK.BUBBLE, a.x + Math.cos(an2) * rr2, -0.15 - fxs.rnd() * 0.5, a.z + Math.sin(an2) * rr2, Math.cos(an2) * 0.6, -(0.5 + fxs.rnd() * 1.5), Math.sin(an2) * 0.6, sz, sz * 1.4, 1.5 + fxs.rnd() * 2, 1, 1, 1, 0.95, 1.5, 0.6); }
    for (let i = 0; i < 8; i++) fxs.emit(FXK.INK, a.x + (fxs.rnd() - 0.5) * 0.5, -0.3 - fxs.rnd() * 0.4, a.z + (fxs.rnd() - 0.5) * 0.5, (fxs.rnd() - 0.5) * 0.3, -0.3 * fxs.rnd(), (fxs.rnd() - 0.5) * 0.3, 0.2, 0.55 + 0.3 * fxs.rnd(), 1.6 + fxs.rnd(), 0.55, 0.62, 0.66, 0.5, 1.2, 0.15);
  }
  _gDive(a, dt, fxs) { // straight on, slowing fast, wings back; the trail: a column of fine white bubbles, dense near the entry
    a.ampT = 0; a.v += (1.1 - a.v) * Math.min(1, dt * 1.5);
    a._f(); a.x += a.fx * a.v * dt; a.y += a.fy * a.v * dt; a.z += a.fz * a.v * dt; a._pose(dt);
    if (fxs) {
      const n = Math.min(6, Math.round((a.v * 9 + 4) * dt * 10) / 10 * 3 + (fxs.rnd() < 0.5 ? 1 : 0));
      for (let i = 0; i < n; i++) {
        const b = fxs.rnd() * 0.5 * a.L, sz = 0.025 + fxs.rnd() * 0.06;
        fxs.emit(FXK.BUBBLE, a.x - a.fx * b + (fxs.rnd() - 0.5) * 0.12, a.y - a.fy * b + (fxs.rnd() - 0.5) * 0.12, a.z - a.fz * b + (fxs.rnd() - 0.5) * 0.12,
          (fxs.rnd() - 0.5) * 0.15, 0.2 + fxs.rnd() * 0.4, (fxs.rnd() - 0.5) * 0.15, sz, sz * 1.6, 3 + fxs.rnd() * 3, 1, 1, 1, 0.95, 0.6, 0.25);
      }
      if (a.t < 0.9 && fxs.rnd() < dt * 22) fxs.emit(FXK.INK, a.x - a.fx * 0.4, a.y - a.fy * 0.4, a.z - a.fz * 0.4, 0, 0.15, 0, 0.1, 0.32, 1.4 + fxs.rnd(), 0.5, 0.58, 0.62, 0.42, 1.0, 0.1);
    }
    return a.y < a.ty || a.v < 1.35 || a.t > 3;
  }
  _gRise(a, dt, fxs) { // back up on beating wings
    a.ampT = 1.0;
    a.steer(dt, a.psi, 1.15, 1.7);
    if (fxs && fxs.rnd() < dt * 8) { const sz = 0.02 + fxs.rnd() * 0.03; fxs.emit(FXK.BUBBLE, a.x - a.fx * 0.3, a.y, a.z - a.fz * 0.3, 0, 0.4, 0, sz, sz * 1.4, 3, 1, 1, 1, 0.9, 0.5, 0.2); }
    if (!(a.y > -0.35 || a.t > 9)) return false;
    if (fxs) for (let i = 0; i < 8; i++) { const sz = 0.04 + fxs.rnd() * 0.08; fxs.emit(FXK.BUBBLE, a.x + (fxs.rnd() - 0.5) * 0.5, -0.2 - fxs.rnd() * 0.3, a.z + (fxs.rnd() - 0.5) * 0.5, 0, 0.3, 0, sz, sz * 1.4, 1.5, 1, 1, 1, 0.9, 1, 0.3); }
    return true;
  }
  // All along the run (between the episodes and around them): gannets plunging here and there, 8-19 m ahead and
  // 2.5-8.5 m to the side; a dive takes a glint of sardine. They stop outside the zone or after dark (each finishes its
  // dive first), and the far schools of the run come round sooner in this zone.
  _ambient(c, dt, on) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, r = dir.rng, fxs = sys.fx, L = this.amb;
    if (on && sys.far && sys.far.cool > 4) sys.far.cool = 4;
    for (let i = L.length - 1; i >= 0; i--) {
      const a = L[i], e = a.e;
      if (e.done || (a.st === 3 && !on) || -a.z - c.s < -30) { e.done = true; L.splice(i, 1); continue; }
      a.t += dt;
      if (a.st === 3) { // in the air (hidden): in again ahead of the craft
        e.IFD[0] = 0; a.ampT = 0; a.x = c.x + (i - 1.5) * 4; a.y = -0.25; a.z = c.z - 20; // (parked out of sight ahead: behind the craft it would be retired as passed)
        if (a.t > a.T) {
          const s = c.s + 8 + 11 * r(), sd = r() < 0.5 ? -1 : 1, x = sh.pathX(s) + sd * (2.5 + 6 * r()), fl = sh.floorAt(x, s);
          const depth = clamp(2 + 4 * r(), 1.5, -fl - 2);
          if (depth >= 1.5 && sh.ceilingAt(x, s) > -0.2) {
            a.x = x; a.z = -s; a.y = -0.25; a.psi = r() * TAU; a.th = -(1.05 + 0.4 * r());
            a.v = 5.5 + 2 * r(); a.yr = 0; a.pr = 0; a.amp = 0; a.ampT = 0; a.bend = 0; a.tb = 0; a.bank = 0; a.arch = 0; a._f();
            a.ty = -depth; a.st = 0; a.t = 0; e.IFD[0] = 1;
            e.event = { type: 'plunge', t: 0 };
            this._gEntry(a, fxs);
          } else a.T = a.t + 0.5;
        }
      } else if (a.st === 0) { if (this._gDive(a, dt, fxs)) { a.st = 1; a.t = 0; } }
      else if (a.st === 1) { // the grab
        a.ampT = 0.55; a.steer(dt, a.psi + 0.8 * Math.sin(a.t * 6), 0.2, 0.9);
        if (!a.bit && a.t > 0.25) { a.bit = true; if (fxs) for (let k = 0; k < 3; k++) fxs.emit(FXK.GLINT, a.noseX + (fxs.rnd() - 0.5) * 0.3, a.noseY, a.noseZ + (fxs.rnd() - 0.5) * 0.3, 0, 0, 0, 0.07, 0.07, 0.4, 0.9, 0.95, 1, 1); }
        if (a.t > 0.6) { a.st = 2; a.t = 0; a.mp = 1.3; a.agil = 2.5; a.acc = 2.5; }
      } else if (this._gRise(a, dt, fxs)) { a.st = 3; a.t = 0; a.T = 1 + 3 * r(); e.IFD[0] = 0; a.bit = false; }
      if (a.y > -0.2) a.y = -0.2;
      a.write();
    }
    if (!on) return;
    this.ambT -= dt;
    if (this.ambT > 0 || L.length >= N_AMB[tierK(sys)]) return;
    this.ambT = 1.5 + 2 * r();
    const sp = dir.species('srGannet');
    if (!sp || sys.enc.length >= sys.maxEnc - 2) return;
    if (this._tris(sp) > sys.maxTris - sys.trisTotal) { this._shed(c, this._tris(sp)); return; } // (a table group fades out for it)
    const g = this._hero('srGannet', c, c.x, -0.25, c.s + 20, 0, -1.2, 0, { interest: 0.9, readLat: 40, fadeIn: false, zone: 'surface' });
    if (!g) return;
    g.st = 3; g.t = 0; g.T = 0.2 + 2 * r(); g.e.IFD = new Float32Array(1); L.push(g); this.ambN++;
  }
  _gannet(ctx, a) {
    const { A, X, Y, Z, dt, lx, lz } = ctx, dir = this.dir, r = dir.rng, fxs = dir.sys.fx, e = a.e;
    if (e.done) return;
    a.t += dt;
    if (a.st === 3) {
      e.IFD[0] = 0; a.ampT = 0;
      a.x += ctx.mx; a.z += ctx.mz; // (parked over the ball: out of sight)
      if (!ctx.ending && a.t > a.T) { // in from the air: a point over the ball, on its far side from the lens more often
        const vx = X - lx, vz = Z - lz, vl = Math.hypot(vx, vz) || 1, an = Math.atan2(vz, vx) + (r() - 0.5) * 2.6, rr = 0.6 + 2.6 * r();
        a.x = X + Math.cos(an) * rr * (0.6 + 0.4 * Math.abs(Math.cos(an - Math.atan2(vz, vx)))) + vx / vl * 0.8; a.z = Z + Math.sin(an) * rr + vz / vl * 0.8; a.y = -0.25;
        const tx = X + (r() - 0.5) * 1.2 - a.x, tz = Z + (r() - 0.5) * 1.2 - a.z, depth = clamp(-Y + (r() - 0.4) * 3, 2.2, 8);
        a.psi = Math.atan2(tx, tz); a.th = -Math.atan2(depth, Math.max(0.3, Math.hypot(tx, tz))); a.th = Math.max(a.th, -1.45);
        a.v = 5.5 + 2 * r(); a.yr = 0; a.pr = 0; a.amp = 0; a.ampT = 0; a.bend = 0; a.tb = 0; a.bank = 0; a.arch = 0; a._f();
        a.ty = -depth; a.st = 0; a.t = 0; a.bit = false; e.IFD[0] = 1;
        e.event = { type: 'plunge', t: 0 }; // (the audio plays a splash from above)
        this._gEntry(a, fxs);
      }
      a.write();
      return;
    }
    a.x += ctx.mx; a.z += ctx.mz;
    if (a.st === 0) { // the plunge: straight on, slowing fast, wings back
      if (this._gDive(a, dt, fxs)) { a.st = 1; a.t = 0; }
    } else if (a.st === 1) { // the grab: a quick jab at the nearest fish, wings opening
      a.ampT = 0.55;
      a.steer(dt, a.psi + 0.8 * Math.sin(a.t * 6), 0.2, 0.9);
      if (!a.bit && a.t > 0.25) {
        a.bit = true;
        if (Math.hypot(a.noseX - X, a.noseY - Y, a.noseZ - Z) < A.ball.R + 1.4) {
          const m = this._eat(A, a.noseX, a.noseY, a.noseZ, 1 + (r() < 0.4 ? 1 : 0));
          if (m && fxs) fxs.emit(FXK.GLINT, a.noseX, a.noseY, a.noseZ, 0, 0, 0, 0.07, 0.07, 0.4, 0.9, 0.95, 1, 1);
          this._threat(A.ball, a.noseX, a.noseY, a.noseZ);
          if (!A.focusT || A.focusT < 0) { A.focus = a; A.focusT = 0.9; }
        }
      }
      if (a.t > 0.6) { a.st = 2; a.t = 0; a.mp = 1.3; a.agil = 2.5; a.acc = 2.5; }
    } else { // back up on beating wings
      if (this._gRise(a, dt, fxs)) { a.st = 3; a.t = 0; a.T = 1.2 + 3.5 * r(); e.IFD[0] = 0; }
    }
    if (a.y > -0.2) a.y = -0.2;
    a.write();
  }

  // ---------------------------------------------------------------- the whale
  _startWhale(ctx) {
    const { A, c, X, Y, Z, lx, lz } = ctx, sys = this.dir.sys, sh = sys.shape;
    A.whaleT = A.t < 40 ? A.t + 1 : 1e9; // (no room yet: a table group is fading out for it; again in a second)
    const sp = this.dir.species('srBrydes');
    if (!sp || !this._fit(sp, 1, 1, 1)) { A.wNo = 'fit'; return; }
    A.whaleT = 1e9;
    // from deep under the ball, a little beyond it and well off to one side, steeply up through it: the lens sees the
    // lunge side-on (the jaw dropping, the throat pouch swelling: --- gape ---), and the path keeps clear of the lens.
    // (It came from straight behind the ball, heading for the lens: the open mouth was seen end-on, two dark blobs.)
    const vx = X - lx, vz = Z - lz, vl = Math.hypot(vx, vz) || 1, ux = vx / vl, uz = vz / vl, sd = this.dir.rng() < 0.5 ? -1 : 1;
    let y0 = Y - 16;
    const x0 = X + ux * 1.5 - uz * sd * 5.5, z0 = Z + uz * 1.5 + ux * sd * 5.5, fl = sh.floorAt(x0, -z0);
    y0 = Math.max(y0, fl + 4);
    if (Y - y0 < 9) { A.wNo = 'depth ' + (Y - y0).toFixed(1); return; } // (no depth under the ball)
    const hx = X - x0, hz = Z - z0, psi = Math.atan2(hx, hz), th = Math.atan2(Y - y0, Math.hypot(hx, hz)) - 0.05;
    const w = this._hero('srBrydes', c, x0, y0, -z0, psi, th, 2.4, { interest: 1.5, readLat: 120 });
    if (!w) { A.wNo = 'hero'; return; }
    w.agil = 1.6; w.mp = 1.4; w.acc = 1.8; w.dec = 3; w.side = A.side; w.st = 0;
    w.e.event = { type: 'lunge', t: 0 };
    A.whale = w;
  }
  _whale(ctx, a) {
    const { A, X, Y, Z, dt } = ctx, sys = this.dir.sys, fxs = sys.fx;
    if (a.e.done) { A.whale = null; return; }
    a.t += dt;
    if (a.st === 0) { // the rise: at the ball's middle, then on to just under the surface
      const tx = X + (X - a.x) * 0.05, tz = Z + (Z - a.z) * 0.05;
      a.seek(dt, tx, -0.6, tz, 4.6);
      if (fxs && fxs.rnd() < dt * 10) { const sz = 0.06 + fxs.rnd() * 0.1; fxs.emit(FXK.BUBBLE, a.noseX, a.noseY, a.noseZ, 0, 0.6, 0, sz, sz * 1.6, 6, 1, 1, 1, 0.8, 0.3, 0.03); }
      if (!a.bit && a.noseY > Y - 0.5) { // through the ball: most of what is left goes in
        a.bit = true;
        this._eat(A, a.noseX, Y, a.noseZ, 8);
        const k = Math.floor(A.alive * 0.7), E = A.eaten;
        for (let i = 0, m = 0; i < A.ball.n && m < k; i++) if (!E[i]) { E[i] = 1; m++; A.alive--; }
        this._strikeFx(A, a.noseX, a.noseY, a.noseZ, true);
        A.puff = 1.6; A.focus = a; A.focusT = 3; this.dir.pace.mark();
        a.e.event = { type: 'lunge', t: 0 };
      }
      if (a.noseY > -0.9 || a.t > 12) {
        a.st = 1; a.t = 0; a.dec = 2.5;
        if (fxs) for (let i = 0; i < 30; i++) { const sz = 0.08 + fxs.rnd() * 0.2, an = fxs.rnd() * TAU, rr = 0.5 + fxs.rnd() * 3; fxs.emit(FXK.BUBBLE, a.noseX + Math.cos(an) * rr, -0.3 - fxs.rnd() * 1.2, a.noseZ + Math.sin(an) * rr, Math.cos(an) * 0.6, -(0.4 + fxs.rnd() * 1.8), Math.sin(an) * 0.6, sz, sz * 1.5, 4 + fxs.rnd() * 3, 1, 1, 1, 0.9, 1.1, 0.5); }
        if (A.endT < 0) A.endT = A.t;
      }
    } else if (a.st === 1) { // slowing, levelling off and sinking back
      a.steer(dt, a.psi, -0.25, 0.8);
      if (a.t > 4) { a.st = 2; a.t = 0; a.mp = 0.6; }
    } else a.seek(dt, a.x + A.side * 30, -14, a.z - 25, 2);
    if (a.noseY > -0.3) a.y -= a.noseY + 0.3;
    // --- gape --- the jaw drops open about 6 m under the ball and shuts a second after the bite; the throat pouch starts
    // to fill as the mouth opens, swells with the ball and stays full for a few seconds, then slowly empties
    // (Encounter.GAPE, build.js loftGape)
    if (a.bit) a.bt += dt;
    const jT = a.st === 0 && (a.bit ? a.bt < 1.0 : Y - a.noseY < 6.5) ? 1 : 0;
    a.gj += clamp(jT - a.gj, -0.9 * dt, 2.2 * dt);
    const pT = a.bit ? (a.bt < 5 ? 1 : 0) : a.gj > 0.35 ? 0.45 : 0;
    a.gp += clamp(pT - a.gp, -0.11 * dt, (a.bit ? 1.6 : 0.6) * dt);
    if (a.e.GAPE) { a.e.GAPE[0] = a.gj; a.e.GAPE[1] = a.gp; }
    a.write();
  }
}

export default function scene(dir) { return new SardineRun(dir); }
