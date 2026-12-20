// Animal events: four rare, choreographed scenes in existing zones (debug: ?event=bubblenet|sharkwall|mantaloop|thresher).
//   bubblenet  humpbacks circle under a ball of herring blowing a rising curtain of bubbles, then lunge up through it
//              and break the surface (open ocean, the ice edge and polar leads; by day, about every 10-17 min of
//              fitting zone time)
//   sharkwall  40 / 90 / 160 grey reef sharks holding in ranks, all heading up-current, beside the route (wall, reef,
//              seamount; by day); the craft slides along them; a few peel out of rank and rejoin
//   mantaloop  reef mantas loop one after another through the plankton in the lamp beams, bellies to the lens (night,
//              lamps on auto and lit)
//   thresher   a pelagic thresher circles a ball of sardines, rushes it, brakes and whips its tail over its head, then
//              turns back for the stunned fish (seamount, wall, pelagic; mostly dawn and morning)
// The heroes (whales, mantas, the thresher) are single-animal encounters posed every frame through Encounter.HOLD by a
// small kinematic body (Actor): position, yaw and pitch with capped, spring-eased rates, so the heading always runs
// along the path and nothing pivots; bend, bank, arch and tail beat follow the rates as in Encounter._orientV. A held
// animal is skipped by separation and by the camera bubble, so each scene keeps its own distance from the lens.
// The crowds (herring, sardines, the sharks of the wall) are ordinary groups whose slots the scene arranges.
// One event at a time; each has its own zone-time counter and cooldown; nothing here looks up a position from before
// a zone jump (reset() forgets the running event; the animals are removed by creatures.reset()).
import { camRequest, easeCam, camBusy } from './index.js';
import { FXK } from '../fx.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrap = (a) => a - TAU * Math.round(a / TAU);
const tierK = (sys) => { const k = sys.tierScale; return k < 0.7 ? 0 : k < 1 ? 1 : k > 1 ? 3 : 2; };
const note = (sys, t) => { if (sys.env && typeof sys.env.note === 'function') sys.env.note(t); };
const _q = [], _p = [0, 0, 0, 0, 0, 0, 0];

const KINDS = ['bubblenet', 'sharkwall', 'mantaloop', 'thresher'];
const ZONES = {
  bubblenet: ['pelagic', 'polar', 'iceedge'], // (kelp and otter-kelp water is 7-15 m deep along the route: no room under the craft for 13 m whales)
  sharkwall: ['wall', 'reef', 'seamount', 'ctpass'],
  mantaloop: ['reef', 'sandflat', 'softcoral', 'wall', 'seamount', 'bluehole', 'whaleshark', 'wreck', 'ruins', 'pelagic', 'ctpass'],
  thresher: ['seamount', 'wall', 'pelagic'],
};
// per tier (low, medium, high, ultra). Three whales on every tier: with four or five, 13 m bodies crossed each other
// while falling back from the lunge (measured axis to axis: 0.3-1.8 m; with three, 6.6 m and more).
const N_WHALE = [3, 3, 3, 3], N_HERRING = [140, 200, 260, 300], N_WALL = [40, 90, 160, 160], N_MANTA = [2, 3, 3, 4], N_SARDINE = [130, 190, 240, 280];
// seconds of fitting zone time before the first one, and between two
const FIRST = { bubblenet: [600, 960], sharkwall: [150, 330], mantaloop: [140, 300], thresher: [240, 420] };
const AGAIN = { bubblenet: [660, 1000], sharkwall: [420, 700], mantaloop: [360, 600], thresher: [480, 800] };

// ---------------------------------------------------------------- a posed animal
class Actor {
  constructor(e, x, y, z, psi, th, v) {
    this.e = e; this.L = e.SZ[0]; this.H = new Float64Array(15); e.HOLD = this.H; // (doubles: at a global z of 3e5 m a float32 steps by 3 cm)
    this.x = x; this.y = y; this.z = z; this.psi = psi; this.th = th; this.v = v;
    this.yr = 0; this.pr = 0; this.bend = 0; this.tb = 0; this.bank = 0; this.arch = 0; this.amp = 0.8;
    this.fx = 0; this.fy = 0; this.fz = 1; this.vyx = 0;       // heading; an extra vertical drift (falling back)
    this.wn = clamp(4.5 / Math.sqrt(this.L), 0.8, 3.5);        // heading spring
    this.agil = 1; this.mp = 0.6; this.acc = 1.2; this.dec = 2; // turn-rate factor, max pitch, speeding up / slowing
    this.st = 0; this.t = 0; this.k = 0; this.q = 0; this.q0 = 0; this.dy = 0; this.side = 1; this.w = 1; this.lat = 0;
    this._f();
  }
  _f() { const ct = Math.cos(this.th); this.fx = ct * Math.sin(this.psi); this.fy = Math.sin(this.th); this.fz = ct * Math.cos(this.psi); }
  // turn toward a heading (yaw psiT, pitch thT) and a speed, then move along the new heading
  steer(dt, psiT, thT, vT) {
    const e = this.e, L = this.L, wn = this.wn;
    const cap = this.agil * e.kap * Math.max(this.v, 0.3) / L + 0.12 / Math.sqrt(L), pc = cap * 1.2 + 0.05;
    this.yr = clamp((this.yr + wn * wn * wrap(psiT - this.psi) * dt) / (1 + 2 * wn * dt), -cap, cap);
    this.pr = clamp((this.pr + wn * wn * 1.4 * (clamp(thT, -this.mp, this.mp) - this.th) * dt) / (1 + 2 * wn * 1.18 * dt), -pc, pc);
    this.psi = wrap(this.psi + this.yr * dt); this.th = clamp(this.th + this.pr * dt, -1.5, 1.5);
    this.v += clamp(vT - this.v, -this.dec * dt, this.acc * dt);
    this._f();
    this.x += this.fx * this.v * dt; this.y += (this.fy * this.v + this.vyx) * dt; this.z += this.fz * this.v * dt;
    this._pose(dt);
  }
  seek(dt, tx, ty, tz, vT) {
    const dx = tx - this.x, dz = tz - this.z, dh = Math.hypot(dx, dz);
    this.steer(dt, dh > 1.2 ? Math.atan2(dx, dz) : this.psi, Math.atan2(ty - this.y, Math.max(dh, 0.5)), vT);
  }
  // round (cx, cs) at radius R (dirn +1 / -1), holding the height yT
  orbit(dt, cx, cs, R, dirn, yT, vT) {
    const dx = this.x - cx, ds = -this.z - cs, d = Math.hypot(dx, ds) || 1, ux = dx / d, us = ds / d;
    const k = clamp((R - d) / (2 + R * 0.25), -0.9, 0.9), tx = -us * dirn + ux * k, ts = ux * dirn + us * k;
    const lead = dirn * (this.v / R) * 2 / this.wn; // (the spring lags a steady turn by 2 w / wn)
    this.steer(dt, Math.atan2(tx, -ts) + lead, Math.atan2(yT - this.y, 6 + this.L * 0.5), vT);
  }
  // bend, bank, arch and tail beat from the turn rates (as Encounter._orientV)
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
  // hand the pose to the encounter (applied in its _writeAll this frame) and keep its leader on the animal
  write() {
    const H = this.H, e = this.e, v = this.v;
    H[0] = this.x; H[1] = this.y; H[2] = this.z; H[3] = this.fx; H[4] = this.fy; H[5] = this.fz;
    H[6] = this.fx * v; H[7] = this.fy * v + this.vyx; H[8] = this.fz * v;
    H[9] = this.bend; H[10] = this.tb; H[11] = this.amp; H[12] = this.bank; H[13] = this.w; H[14] = this.arch;
    const O = e.plan.orbit;
    if (O) { O.x = this.x - 0.01; O.y = this.y; O.s = -this.z; e.orbA = 0; e.orbR = 0.01; }
    e.unseen = 0; e.visible = true; // (out of frame for a while: the scene retires it, not the passing rule or a
    // director making room, which both spare what is in view; _lodTick sets the real value again this frame)
  }
  // let go: the animal swims off on its own (away to `side` of the route), from exactly this pose
  release(sh, side) {
    const e = this.e;
    this.H[13] = 0; e.event = null;
    if (e.done) return;
    if (e.FLIP) e.FLIP[0] = 0;
    const s = -this.z;
    e.ls = s; e.ll = this.x - sh.pathX(s); e.lh = this.y - sh.pathY(s);
    e.route = 'cross'; e.vl = side * Math.max(0.8, e.speed); e.vs = e.speed * 0.6; e.latMax = 300;
  }
  get noseY() { return this.y + 0.45 * this.L * this.fy; }
}

class Animals {
  constructor(dir) {
    this.dir = dir; this.kinds = KINDS; this.cam = camRequest();
    this.act = null; this.acc = 0; this.gap = 20; this.due = null;
    this.t = { bubblenet: 0, sharkwall: 0, mantaloop: 0, thresher: 0 };
    this.count = { bubblenet: 0, sharkwall: 0, mantaloop: 0, thresher: 0 };
  }
  reset() {
    this.act = null; this.acc = 0; this.gap = 30;
    const cam = this.cam; cam.w = 0; cam.wT = 0; cam.gaze = false; cam.yaw = 0; cam.pitch = 0; cam.speed = 1; cam.alt = 0;
  }
  trigger(kind) {
    const c = this.dir._c;
    if (!c || this.act || !KINDS.includes(kind)) return false;
    return this._start(kind, c, true);
  }
  tick(c, dt) {
    easeCam(this.cam, dt);
    const A = this.act;
    if (A) {
      A.t += dt;
      const live = A.kind === 'bubblenet' ? this._net(A, c, dt) : A.kind === 'sharkwall' ? this._wall(A, c, dt)
        : A.kind === 'mantaloop' ? this._mantas(A, c, dt) : this._thresh(A, c, dt);
      if (!live) this._end(A);
      return false;
    }
    this.acc += dt;
    if (this.acc < 1) return false; // the schedule is checked once a second
    const el = this.acc, dir = this.dir, sys = dir.sys, r = dir.rng; this.acc = 0;
    if (!this.due) { this.due = {}; for (const k of KINDS) this.due[k] = FIRST[k][0] + (FIRST[k][1] - FIRST[k][0]) * r(); }
    this.gap -= el;
    const z = sys.seq.weights(c.s)[0];
    if (z.w < 0.7) return false;
    const night = sys.U ? sys.U.uNight.value : 0;
    for (const k of KINDS) {
      if (!ZONES[k].includes(z.key)) continue;
      const rate = k === 'mantaloop' ? (night > 0.6 ? 1 : 0) : night > 0.3 ? 0 : k === 'thresher' ? (this._morning() ? 1 : 0.25) : 1;
      this.t[k] += el * rate;
      if (rate > 0 && this.t[k] >= this.due[k] && this.gap <= 0 && !this._busy()) {
        if (this._start(k, c, false)) return true;
        this.due[k] = this.t[k] + 20 + 30 * r(); // no room here (or no budget): try again a little further on
      }
    }
    return false;
  }
  // the sun is in the morning half of its arc (conditions.js: azimuth runs 0.2 pi -> 1.2 pi from dawn to dusk)
  _morning() {
    const U = this.dir.sys.U;
    if (!U || !U.uSunDir) return true;
    let az = Math.atan2(U.uSunDir.value.z, U.uSunDir.value.x); if (az < 0) az += TAU;
    return (az - 0.2 * Math.PI) / Math.PI < 0.45;
  }
  // another moment has the camera
  _busy() { return camBusy(this.dir, this.cam, 0.05); }
  _start(kind, c, force) {
    const ok = kind === 'bubblenet' ? this._startNet(c, force) : kind === 'sharkwall' ? this._startWall(c, force)
      : kind === 'mantaloop' ? this._startMantas(c, force) : this._startThresh(c, force);
    if (!ok) return false;
    const r = this.dir.rng;
    if (this.due) this.due[kind] = this.t[kind] + AGAIN[kind][0] + (AGAIN[kind][1] - AGAIN[kind][0]) * r();
    this.gap = 150; this.count[kind]++;
    this.dir.lastSpawn = this.dir.clock;
    return true;
  }
  _end(A) {
    const sh = this.dir.sys.shape;
    for (const a of A.actors || []) a.release(sh, a.side);
    this.cam.wT = 0;
    this.act = null;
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
  // a single animal that the scene poses (its leader stays on it: route 'circle' round a point the Actor moves)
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
    e.visible = true; // (retireOne spares it while the scene is still spawning the rest)
    dir.seen.set(sp.key, dir.clock);
    return new Actor(e, x, y, -s, psi, th, v);
  }
  // a ball of small fish that stays where it is put
  _ball(key, c, x, y, s, n, spacing) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, sp = dir.species(key);
    const plan = sp && this._plan(sp, c, s);
    if (!plan) return null;
    Object.assign(plan, { n, kind: 'bait', route: 'circle', zone: 'mid', s0: s, l0: x - sh.pathX(s), h0: y - sh.pathY(s), vs: 0, vl: 0, noSeek: true, fadeIn: true,
      latMax: 300, sleepy: false, altMul: 1, spacing, interest: 0.6, orbit: { x: x - 0.01, s, y, r: 0.01, w: 0, a0: 0, T: 1e9 } });
    const e = sys.spawn(sp, plan);
    // (hunted: the ball belongs to the scene, so the director's delight tick must not send its own hunters at it)
    if (e) { e.visible = true; e.hunted = true; dir.seen.set(sp.key, dir.clock); }
    return e;
  }
  // scale a bait ball's rings (tightening inside the net, bursting apart when struck)
  _squeeze(e, f) {
    const SL = e.SL, n = e.n;
    for (let i = 0; i < n; i++) { const o = i * 4, rr = Math.max(0.3, SL[o] * f); SL[o] = rr; SL[o + 2] *= f; SL[o + 3] = Math.sign(SL[o + 3] || 1) * e.speed / rr; }
    e.R *= f;
  }
  // tell a ball where a hunter is (global point): the fish within ~2.7 m dart away (Encounter threats)
  _threat(e, x, y, z) {
    if (!e.threatsNext) { e.threatsNext = new Float32Array(24); e.threats = new Float32Array(24); e.nThreatNext = 0; }
    if (e.nThreatNext < 8) { const k = e.nThreatNext++ * 3; e.threatsNext[k] = x; e.threatsNext[k + 1] = y; e.threatsNext[k + 2] = z - e.anchorZ; }
  }
  // Room for a scene round (x, y, s): the floor at least `below` under y, the ceiling (ice, rock; the surface when
  // `above` reaches past it is fine unless sky is asked for) at least `above` over it, nothing solid in between.
  _room(x, y, s, R, below, above, sky = false) {
    const sys = this.dir.sys, sh = sys.shape;
    for (let k = 0; k < 9; k++) {
      const a = k * TAU / 8, rr = k === 8 ? 0 : R, px = x + Math.cos(a) * rr, ps = s + Math.sin(a) * rr, ce = sh.ceilingAt(px, ps);
      if (sh.floorAt(px, ps) > y - below) return false;
      if (sky ? ce < -0.4 : Math.min(ce, 0) < y + above && ce < 0) return false;
    }
    const reg = sys.env && sys.env.obstacles;
    if (reg) {
      reg.query(x, s, R + 2, _q);
      for (let j = 0; j < _q.length; j++) { const o = _q[j]; if (Math.max(o.ay, o.by) + o.r > y - below && Math.min(o.ay, o.by) - o.r < y + above) return false; }
    }
    return true;
  }

  // ================================================================ bubble-net feeding
  _startNet(c, force) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, r = dir.rng, z = sys.seq.weights(c.s)[0];
    const night = sys.U ? sys.U.uNight.value : 0;
    if (!force && night > 0.3) return false;
    // (herring are northern fish: in southern ice the whales net krill, too small to stage, so there is no ball)
    const krill = (z.key === 'polar' || z.key === 'iceedge') && dir.hemi(dir.region(c.s)) !== 'N';
    const sd0 = r() < 0.5 ? 1 : -1;
    let X = 0, S = 0, sd = 0;
    for (const D of [58, 66, 50]) {
      for (const k of [sd0, -sd0]) {
        const s = c.s + D, x = sh.pathX(s) + k * 12.5, w = sys.seq.weights(s)[0];
        if (!force && (w.key !== z.key || w.w < 0.7)) continue;
        if (this._room(x, -13, s, 12.5, 13, 12.6, true)) { X = x; S = s; sd = k; break; }
      }
      if (sd) break;
    }
    if (!sd) return false;
    const spW = dir.species('humpback'), spH = dir.species('herring'), tk = tierK(sys);
    if (!spW || !spH) return false;
    const nW = this._fit(spW, N_WHALE[tk], 2, N_WHALE[tk] + 1);
    if (!nW) return false;
    const fl = Math.max(sh.floorAt(X, S), sh.floorAt(X + 9, S), sh.floorAt(X - 9, S)), yDeep = Math.max(fl + 7, -23), dirn = r() < 0.5 ? 1 : -1, a0 = r() * TAU;
    const actors = [];
    for (let k = 0; k < nW; k++) {
      // two rings, the outer one deeper (five whales: a third level over the inner ring), so 13 m whales never share
      // a stretch of a circle
      const ring = nW === 5 ? k % 3 : k & 1, R = ring === 1 ? 12.5 : 9, dy = ring === 1 ? -3 : ring === 2 ? 3.4 : 0, y = yDeep + dy, a = a0 + dirn * k * TAU / nW;
      const x = X + Math.cos(a) * R, s = S + Math.sin(a) * R, psi = Math.atan2(-Math.sin(a) * dirn, -Math.cos(a) * dirn);
      const A = this._hero('humpback', c, x, y, s, psi, 0, 2.2, { interest: 1.4, readLat: 200 });
      if (!A) break;
      A.k = k; A.q = R; A.dy = dy; A.agil = 2.1; A.side = sd; A.e.event = { type: 'net', t: 0 };
      actors.push(A);
    }
    if (actors.length < 2) { for (const A of actors) A.e.done = true; return false; }
    const nH = krill ? 0 : this._fit(spH, N_HERRING[tk], 50);
    const ball = nH ? this._ball('herring', c, X, -6, S, nH, 2.1) : null;
    // the net creeps along the route (the craft cannot be held back for a minute: it closes at about 1 m/s instead)
    let vd = 0.6;
    for (const D of [16, 32]) if (!this._room(sh.pathX(S + D) + sd * 12.5, -13, S + D, 12.5, 13, 12.6, true) || sys.seq.weights(S + D)[0].key !== sys.seq.weights(S)[0].key) vd = 0;
    const fxs = sys.fx;
    if (fxs) { // the curtain already stands as the craft arrives: the whales have been at it for a while
      const n0 = [260, 340, 420, 460][tk], ddx = (sh.pathX(S + 2) - sh.pathX(S - 2)) / 4;
      for (let i = 0; i < n0; i++) {
        const a = fxs.rnd() * TAU, R = 9 * (0.9 + 0.2 * fxs.rnd()), sz = 0.045 + fxs.rnd() * 0.11, h = fxs.rnd() * (-yDeep - 2);
        fxs.emit(FXK.BUBBLE, X + Math.cos(a) * R, yDeep + 1 + h, -(S + Math.sin(a) * R), ddx * vd, 1.4 + fxs.rnd() * 0.4, -vd, sz, sz * 1.5, Math.max(2, (-yDeep - 1 - h) / 1.8), 1, 1, 1, 0.85);
      }
    }
    (dir.dcool || (dir.dcool = {})).net = dir.clock; // (the older, simpler lunge delight waits its turn)
    this.act = { kind: 'bubblenet', t: 0, ph: 0, pt: 0, X, S, sd, yDeep, dirn, th: a0, om: 0.23, actors, ball, bub: 0, up: 0, rate: [80, 96, 110, 120][tk], hit: false, lead: 0, vd };
    const cam = this.cam; cam.kind = 'bubblenet'; cam.gaze = true; cam.gx = X; cam.gy = yDeep + 4; cam.gz = -S; cam.speed = 0.45; cam.alt = -0.5; cam.wT = 0.9;
    note(sys, 'Humpback whales feeding with a net of bubbles');
    return true;
  }
  // its place on the carousel: every whale goes round at the same angular rate, so the spacing it started with holds
  _ring(A, a, dt, yT) {
    const n = A.actors.length, ang = Math.atan2(-a.z - A.S, a.x - A.X), err = wrap(A.th + A.dirn * a.k * TAU / n - ang) * A.dirn;
    a.orbit(dt, A.X, A.S, a.q, A.dirn, yT, A.om * a.q + clamp(err * a.q * 0.5, -0.7, 0.9));
  }
  // the curtain: bubbles from the blowholes, and those blown half a turn back, still rising. A steady rise with no
  // drag, carrying the net's own creep, so the curtain stands over the whales' circle.
  _blow(A, dt, ddx) {
    const fxs = this.dir.sys.fx, ac = A.actors;
    if (!fxs) return;
    A.bub += A.rate * dt;
    while (A.bub >= 1) {
      A.bub -= 1;
      const a = ac[(fxs.rnd() * ac.length) | 0], sz = 0.045 + fxs.rnd() * 0.11, y0 = a.y + a.L * 0.07 + fxs.rnd() * 0.6;
      let hx = a.x + a.fx * a.L * 0.3 - A.X, hz = a.z + a.fz * a.L * 0.3 + A.S;
      if (fxs.rnd() < 0.4) { const ca = Math.cos(Math.PI / ac.length), sa = Math.sin(Math.PI / ac.length), t = hx; hx = t * ca - hz * sa; hz = t * sa + hz * ca; }
      fxs.emit(FXK.BUBBLE, A.X + hx + (fxs.rnd() - 0.5) * 1.8, y0, hz - A.S + (fxs.rnd() - 0.5) * 1.8, ddx * A.vd, 1.4 + fxs.rnd() * 0.4, -A.vd, sz, sz * 1.5, Math.min(15, -y0 / 1.45), 1, 1, 1, 0.85);
    }
  }
  _net(A, c, dt) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, fxs = sys.fx, cam = this.cam, ac = A.actors, n = ac.length;
    let X = A.X, S = A.S;
    for (const a of ac) if (a.e.done) return false; // a whale was retired under us: let the rest go
    const ball = A.ball && !A.ball.done ? A.ball : null;
    if (ball) { ball.unseen = 0; ball.visible = true; }
    A.pt += dt;
    let ddx = 0;
    if (A.vd > 0 && !A.hit) { // the whole net (whales, curtain, fish) creeps along the route
      const S1 = S + A.vd * dt, X1 = sh.pathX(S1) + A.sd * 12.5; ddx = (X1 - X) / (A.vd * dt || 1);
      A.S = S = S1; A.X = X = X1;
      if (ball) { const O = ball.plan.orbit; O.x = X1 - 0.01; O.s = S1; ball.orbA = 0; ball.orbR = 0.01; }
    }
    const dCam = S - c.s;
    A.th += A.dirn * A.om * dt;
    if (A.ph === 0) { // circling under the school, rising a little, blowing the curtain
      const rise = Math.min(5, A.pt * 0.18);
      for (const a of ac) { this._ring(A, a, dt, A.yDeep + a.dy + rise); a.write(); }
      this._blow(A, dt, ddx);
      if (ball && ball.R > 2.6) this._squeeze(ball, Math.exp(-0.045 * dt)); // the ring of bubbles closes the school into a ball
      cam.gx = X; cam.gy = A.yDeep + 3 + rise; cam.gz = -S; cam.speed = 0.45; cam.wT = 0.9;
      if ((A.pt > 14 && dCam < 27) || A.pt > 36) {
        A.ph = 1; A.pt = 0; A.up = 0;
        for (const a of ac) { a.st = 0; a.t = 0; a.q0 = a.q; a.mp = 1.3; a.acc = 1.6; a.e.event = { type: 'lunge', t: 0 }; }
        dir.pace.mark();
      }
      return dCam > 8;
    }
    // The lunge: they pitch up together and corkscrew to the surface the same way round, closing on the ball, each in
    // its own sector (the carousel kept the spacing), 9 m apart at the top. Falling back, each sinks tail first to a
    // depth of its own before it levels out along the ring, so 13 m bodies never share a stretch of it.
    const Rin = n <= 3 ? 5.4 : n === 4 ? 6.4 : 7.4, awayX = A.sd;
    let allOut = true, lead = ac[0];
    A.up += dt;
    for (const a of ac) {
      a.t += dt;
      const dx = a.x - X, ds = -a.z - S, d = Math.hypot(dx, ds) || 1;
      if (a.st === 0) {
        allOut = false;
        const Rt = Rin + (a.q0 - Rin) * Math.exp(-A.up / 1.3), ux = dx / d, us = ds / d;
        const k = clamp((Rt - d) / (1.5 + Rt * 0.15), -0.9, 0.9), tx = -us * A.dirn + ux * k, ts = ux * A.dirn + us * k;
        const vh = Math.max(0.5, a.v * Math.cos(a.th));
        a.steer(dt, Math.atan2(tx, -ts) + A.dirn * (vh / Math.max(d, 3)) * 2 / a.wn, A.up > 0.3 * a.k ? 1.3 : 0.15, 5);
        if (ball && a.y > -11) { this._threat(ball, a.x + a.fx * a.L * 0.42, a.noseY, a.z + a.fz * a.L * 0.42); this._threat(ball, a.x, a.y + a.L * 0.3 * a.fy, a.z); }
        if (fxs && fxs.rnd() < dt * 14) { const sz = 0.06 + fxs.rnd() * 0.1; fxs.emit(FXK.BUBBLE, a.x + a.fx * a.L * 0.4, a.noseY, a.z + a.fz * a.L * 0.4, 0, 0.6, 0, sz, sz * 1.6, 9, 1, 1, 1, 0.8, 0.3, 0.03); }
        if (a.noseY > 1.4) { // the jaws are through the surface: white water, and the whale hangs before falling back
          a.st = 1; a.t = 0; a.dec = 6;
          if (fxs) for (let i = 0; i < 26; i++) {
            const sz = 0.1 + fxs.rnd() * 0.22, an2 = fxs.rnd() * TAU, rr = 0.5 + fxs.rnd() * 3;
            fxs.emit(FXK.BUBBLE, a.x + Math.cos(an2) * rr, -0.3 - fxs.rnd() * 0.8, a.z + Math.sin(an2) * rr, Math.cos(an2) * 0.8, -(0.6 + fxs.rnd() * 2.2), Math.sin(an2) * 0.8, sz, sz * 1.5, 4 + fxs.rnd() * 4, 1, 1, 1, 0.9, 1.1, 0.5);
          }
          if (!A.hit) { A.hit = true; dir.pace.mark(); }
        }
      } else if (a.st === 1) { // falling back: way off, sinking tail first to its own depth, then the nose comes over
        allOut = false;
        const yk = -6 - 3.2 * (n - 1 - a.k), low = a.y < yk + 2.5; // (the first one up goes deepest: nobody sinks through a levelled whale)
        a.vyx += ((a.y > yk ? -2 : 0) - a.vyx) * Math.min(1, dt * 1.6);
        a.th += clamp((low ? -0.15 : 0.95) - a.th, -0.45 * dt, 0.45 * dt); a.pr = 0; // (a fall, not a swum turn)
        a.steer(dt, a.psi, a.th, low ? 1.2 : 0.3);
        if ((low && a.th < 0.2) || a.t > 10) { a.st = 2; a.t = 0; a.mp = 0.6; a.dec = 2; a.acc = 0.8; }
      } else { // away, outward from the ring and leaning away from the route, each at its own depth
        a.vyx *= 1 - Math.min(1, dt * 1.2);
        a.seek(dt, a.x + (dx / d * 0.6 + awayX * 0.9) * 30, -9 - 3.2 * (n - 1 - a.k), a.z - (ds / d * 0.6 + 0.2) * 30, 2.1);
        if (a.t < 7) allOut = false;
      }
      a.write();
      if (a.noseY > lead.noseY || lead.st === 2) lead = a;
    }
    if (ball && A.hit && !ball.dying) { // what is left of the school bursts apart and is gone
      if (ball.R < 9) this._squeeze(ball, Math.exp(1.1 * dt));
      if (A.pt > 14 || ball.R >= 9) ball.dying = true;
    }
    // the gaze climbs with the leading whale, then rests on the white water
    if (!A.hit) { const k = Math.min(1, dt * 3); cam.gx += (lead.x + lead.fx * lead.L * 0.3 - cam.gx) * k; cam.gy += (Math.min(-1, lead.noseY) - cam.gy) * k; cam.gz += (lead.z + lead.fz * lead.L * 0.3 - cam.gz) * k; }
    else { cam.gx += (X - cam.gx) * Math.min(1, dt); cam.gy += (-2.5 - cam.gy) * Math.min(1, dt); cam.gz += (-S - cam.gz) * Math.min(1, dt); }
    cam.speed = 0.3; cam.wT = allOut ? 0 : 0.9;
    return !allOut && A.pt < 46 && dCam > 4;
  }

  // ================================================================ the shark wall
  _startWall(c, force) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, r = dir.rng, z = sys.seq.weights(c.s)[0];
    if (!force && sys.U && sys.U.uNight.value > 0.3) return false;
    const sp = dir.species('reefSharkWall');
    if (!sp) return false;
    const tk = tierK(sys), want = N_WALL[tk], G0 = want <= 54 ? 1 : want <= 108 ? 2 : 3;
    const n = this._fit(sp, want, 24, G0);
    if (!n) return false;
    const G = n <= 54 ? 1 : n <= 108 ? 2 : 3, len = clamp(n * 0.5, 24, 66), s1 = c.s + 34;
    // the open side: the deeper water beside the route; a band of 4-10 m off the route with at least three ranks of room
    let side = 0, yLo = 0, yHi = 0;
    for (const k of sh.floorAt(sh.pathX(s1 + len / 2) + 10, s1 + len / 2) < sh.floorAt(sh.pathX(s1 + len / 2) - 10, s1 + len / 2) ? [1, -1] : [-1, 1]) {
      let lo = -1e9, hi = 1e9, ok = true;
      for (let q = 0; q <= 6 && ok; q++) {
        const s = s1 + len * q / 6, px = sh.pathX(s), py = sh.pathY(s), w = sys.seq.weights(s)[0];
        if (!force && (w.key !== z.key || w.w < 0.6)) ok = false;
        for (const l of [4, 7, 10.5]) { lo = Math.max(lo, sh.floorAt(px + k * l, s) + 2.6 - py); hi = Math.min(hi, Math.min(sh.ceilingAt(px + k * l, s), 0) - 3 - py); }
      }
      lo = Math.max(lo, -7); hi = Math.min(hi, 4.5);
      if (ok && hi - lo >= 4.2) { side = k; yLo = lo; yHi = hi; break; }
    }
    if (!side) return false;
    const groups = [], per = Math.ceil(n / G), lenG = len / G, nL = clamp(Math.floor((yHi - yLo) / 1.6), 3, 6);
    let left = n;
    for (let g = 0; g < G && left > 0; g++) {
      const ng = Math.min(per, left), sc = s1 + lenG * (g + 0.5), plan = this._plan(sp, c, sc);
      if (!plan) break;
      // (they head up-current the way the craft travels: head-on, with the craft closing at 2 m/s, the wall was past in 10 s)
      Object.assign(plan, { n: ng, kind: 'school', route: 'along', formation: 'wall', mood: 'calm', zone: 'mid', spacing: 1, s0: sc, l0: side * 7, h0: (yLo + yHi) / 2,
        vs: 0.35, vl: 0, noSeek: true, fadeIn: true, latMax: 200, interest: 1.1, wobble: 0.12, sleepy: false, altMul: 1 });
      const e = sys.spawn(sp, plan);
      if (!e) break;
      e.visible = true; left -= ng;
      // ranks: sheets 4.5 / 7 / 9.5 m off the route, nL layers, the columns spread along the current and staggered
      const SL = e.SL, P = e.P, cols = Math.ceil(ng / (3 * nL)), dz = lenG / cols;
      for (let i = 0; i < ng; i++) {
        const o = i * 4, sheet = i % 3, lay = ((i / 3) | 0) % nL, col = (i / (3 * nL)) | 0;
        SL[o] = side * (sheet - 1) * 2.5 + (r() - 0.5) * 1.2;
        SL[o + 1] = yLo + (yHi - yLo) * (lay + 0.5) / nL - (yLo + yHi) / 2 + (r() - 0.5) * 0.6;
        SL[o + 2] = -lenG / 2 + dz * (col + 0.5 + (lay & 1 ? 0.25 : -0.25) + (sheet - 1) * 0.17) + (r() - 0.5) * dz * 0.5;
      }
      e.R = 5; // (the slow wander of a slot: about 0.6 m, they hang nearly still)
      for (let i = 0; i < ng; i++) { const t = e._slotTarget(i, 0), i3 = i * 3; P[i3] = t[0]; P[i3 + 1] = t[1]; P[i3 + 2] = t[2]; }
      e.event = { type: 'wall', t: 0 }; // (part of the scene: full update rate)
      dir.seen.set(sp.key, dir.clock);
      groups.push(e);
    }
    if (!groups.length) return false;
    this.act = { kind: 'sharkwall', t: 0, groups, side, s1, len, yMid: (yLo + yHi) / 2, peel: [], pNext: 3 + r() * 3, seen: false, ov: clamp(len / 30, 0.8, 1.8) };
    const cam = this.cam; cam.kind = 'sharkwall'; cam.gaze = true; cam.speed = 0.5; cam.alt = 0; cam.wT = 0;
    note(sys, 'A wall of grey reef sharks holding in the current');
    return true;
  }
  _wall(A, c, dt) {
    const dir = this.dir, sh = dir.sys.shape, r = dir.rng, cam = this.cam;
    let live = 0, s0 = 1e9, s1 = -1e9;
    for (const e of A.groups) if (!e.done) {
      live++; const sc = -(e.anchorZ + e.bounds.z); s0 = Math.min(s0, sc - e.bounds.r); s1 = Math.max(s1, sc + e.bounds.r);
      if (sc + e.bounds.r > c.s) { e.unseen = 0; e.visible = true; } // (not retired to make room before the craft has passed it)
    }
    if (!live) return false;
    // a few peel out of rank in a lazy loop toward the route and slide back into their place
    A.pNext -= dt;
    if (A.pNext < 0 && A.peel.length < 3) {
      A.pNext = 3.5 + r() * 4;
      const e = A.groups[(r() * A.groups.length) | 0];
      if (!e.done && e.dist < 60) {
        const i = (r() * e.n) | 0, o = i * 4;
        if (!A.peel.some((p) => p.e === e && p.i === i)) A.peel.push({ e, i, t: 0, T: 15 + r() * 6, x: e.SL[o], y: e.SL[o + 1], z: e.SL[o + 2], rx: -A.side * (1.8 + r() * 1.2), rz: 2 + r() * 1.5, ry: (r() - 0.5) * 1.6 });
      }
    }
    for (let k = A.peel.length - 1; k >= 0; k--) {
      const p = A.peel[k], o = p.i * 4, SL = p.e.SL; p.t += dt;
      const u = Math.min(1, p.t / p.T), a = TAU * u, en = sm(u * 4) * sm((1 - u) * 4);
      SL[o] = p.x + p.rx * (1 - Math.cos(a)) * en; SL[o + 1] = p.y + p.ry * Math.sin(a * 0.5) * en; SL[o + 2] = p.z + p.rz * Math.sin(a) * en;
      if (u >= 1 || p.e.done) { if (!p.e.done) { SL[o] = p.x; SL[o + 1] = p.y; SL[o + 2] = p.z; } A.peel.splice(k, 1); }
    }
    // They hang nearly still until the craft is close, then swim up-current just slower than it, so it slides along the
    // ranks at 0.8-1.8 m/s (the whole wall in 30-40 s).
    const vT = s0 - c.s > 12 ? 0.35 : Math.max(0.35, c.speed - A.ov);
    for (const e of A.groups) if (!e.done) e.vs += (vT - e.vs) * Math.min(1, dt * 0.6);
    // the gaze rests on the ranks about 11 m ahead while the craft slides along the wall
    const near = c.s > s0 - 30 && c.s < s1 - 3;
    if (near) {
      const sg = clamp(c.s + 11, s0 + 2, s1 - 1);
      cam.gx = sh.pathX(sg) + A.side * 6.5; cam.gy = sh.pathY(sg) + A.yMid; cam.gz = -sg;
      if (!A.seen) { A.seen = true; dir.pace.mark(); }
    }
    cam.speed = 0.5; cam.wT = near ? 0.7 : 0;
    return c.s < s1 + 2 && A.t < 150;
  }

  // ================================================================ mantas in the lamps
  // Everything stays inside the flight tube (reefs leave no room beside it). The track in the craft's frame (u ahead,
  // y up from the lens), by arc length q: in from behind, 2.4 m over the lens, belly to it (q < 0); down to the bottom
  // of the loop 5.8 m ahead; K backward somersaults in the vertical plane of the heading (up the far side, over the
  // top upside down, down the near side 3.7 m from the lens, belly to it); then on ahead into the dark. Fills
  // _p = [u, y, du, dy, kind] (kind 1: looping).
  _track(q, T) {
    const o = _p, D = T.D, r = T.r, yb = T.yb, yt = T.yt;
    o[4] = 0;
    if (q < 0) {
      const u = D + q; o[0] = u; o[2] = 1; o[3] = 0;
      if (u <= -2) o[1] = yt;
      else { const w = D + 2, t = (u + 2) / w, k = t * t * (3 - 2 * t); o[1] = yt - (yt - yb) * k; o[3] = -(yt - yb) * 6 * t * (1 - t) / w; }
      const l = Math.hypot(1, o[3]); o[2] /= l; o[3] /= l;
      return o;
    }
    if (q < T.loop) { const ph = q / r; o[0] = D + r * Math.sin(ph); o[1] = yb + r * (1 - Math.cos(ph)); o[2] = Math.cos(ph); o[3] = Math.sin(ph); o[4] = 1; return o; }
    q -= T.loop;
    const up = Math.min(1.6, q * 0.22); o[0] = D + q; o[1] = yb + up; o[2] = 1; o[3] = up < 1.6 ? 0.22 : 0;
    return o;
  }
  // the lamps are lit and it is the dive's own choice (the viewer's on / off setting is left alone)
  _lampsOn(force) {
    const sys = this.dir.sys, env = sys.env;
    if (env && env.lampAuto === false) return false;
    return !!sys.U && sys.U.uLamp.value > (force ? 0.12 : 0.3);
  }
  // the tube is free from s0 to s1: 5 m of water over the lens line, nothing reaching up to within 0.8 m under it
  _tube(s0, s1) {
    const sys = this.dir.sys, sh = sys.shape, reg = sys.env && sys.env.obstacles;
    for (let s = s0; s <= s1; s += 4) {
      const px = sh.pathX(s), py = sh.pathY(s);
      if (py > -5.4) return false;
      for (const l of [0, -2.2, 2.2]) {
        if (sh.floorAt(px + l, s) > py - 1.3) return false;
        if (Math.min(sh.ceilingAt(px + l, s), 0) < py + 5) return false;
      }
      if (reg) {
        reg.query(px, s, 3.2, _q);
        for (let j = 0; j < _q.length; j++) {
          const o = _q[j], lx = Math.min(Math.abs(o.ax - px), Math.abs(o.bx - px));
          if (Math.max(o.ay, o.by) + o.r > py - 0.8 && lx < 2 + o.r) return false; // (a wing reaches 2 m; capsules are fat)
        }
      }
    }
    return true;
  }
  _startMantas(c, force) {
    const dir = this.dir, sys = dir.sys, r = dir.rng;
    if (!force && sys.U && sys.U.uNight.value < 0.6) return false;
    if (!this._lampsOn(force)) return false;
    const sp = dir.species('mantaLamp');
    if (!sp || !this._tube(c.s - 8, c.s + 60)) return false;
    if (!force) for (const D of [20, 60]) { const w = sys.seq.weights(c.s + D)[0]; if (!ZONES.mantaloop.includes(w.key)) return false; }
    const tk = tierK(sys), n = this._fit(sp, N_MANTA[tk], 2, 2);
    if (!n) return false;
    const T = { D: 5.8, r: 2.05, yb: -0.3, yt: 2.4, K: n >= 4 ? 1 : n === 3 ? 2 : 3, loop: 0, lin: 12.8, v: 1.7 }; // (about a minute in all)
    T.loop = TAU * T.r * T.K;
    this.act = { kind: 'mantaloop', t: 0, T, n, actors: [], made: 0, out: false, chk: 0,
      ox: c.x, oy: c.y, oz: c.z, vx: c.fx * c.speed, vy: 0, vz: c.fz * c.speed, pl: 0, rate: [70, 100, 130, 150][tk], first: false, sd: r() < 0.5 ? 1 : -1 };
    const cam = this.cam; cam.kind = 'mantaloop'; cam.gaze = false; cam.yaw = 0; cam.pitch = 0.2; cam.speed = 0.36; cam.alt = 0; cam.wT = 0.9;
    note(sys, 'Manta rays feeding on plankton in the lamps');
    return true;
  }
  _mantas(A, c, dt) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, fxs = sys.fx, cam = this.cam, T = A.T;
    // the craft's frame: origin at the lens, eased velocity
    if (dt > 1e-4) {
      const k = Math.min(1, dt * 3);
      A.vx += ((c.x - A.ox) / dt - A.vx) * k; A.vy += ((c.y - A.oy) / dt - A.vy) * k; A.vz += ((c.z - A.oz) / dt - A.vz) * k;
    }
    A.ox = c.x; A.oy = c.y; A.oz = c.z;
    const fx = c.fx, fz = c.fz, rx = -fz, rz = fx;
    const lit = this._lampsOn(true);
    A.chk -= dt;
    if (A.chk < 0) { A.chk = 1; if (!A.out && (!lit || !this._tube(c.s, c.s + 14))) A.out = true; } // lamps off, or the tube closes in ahead
    // one after another: the next comes in over the lens as the one ahead starts its last somersault
    const last = A.actors[A.actors.length - 1];
    if (!A.out && A.made < A.n && (!last || last.q > T.loop + 5 - T.lin || last.e.done)) { // (it reaches the bottom 5 m behind the one leaving)
      const q0 = -T.lin, l = A.sd * (A.made & 1 ? -0.2 : 0.2), p = this._track(q0, T);
      const x = c.x + fx * p[0] + rx * l, y = c.y + p[1], z = c.z + fz * p[0] + rz * l;
      const a = this._hero('mantaLamp', c, x, y, -z, Math.atan2(fx, fz), 0, 1.7 + c.speed, { interest: 1.3, readLat: 60 });
      if (a) { a.q = q0; a.side = l > 0 ? 1 : -1; a.k = A.made; a.lat = l; a.e.event = { type: 'loop', t: 0 }; A.actors.push(a); }
      A.made++;
    }
    let live = 0;
    for (const a of A.actors) {
      const e = a.e;
      if (e.done || a.st === 2) continue;
      live++;
      // leaving: an early end sends it on ahead from the bottom of its somersault
      if (A.out && a.st === 0 && a.q >= 0 && a.q < T.loop) { const lapQ = a.q % (TAU * T.r); if (lapQ + T.v * dt >= TAU * T.r) a.q = T.loop - (TAU * T.r - lapQ); }
      a.q += (a.q >= T.loop ? T.v + 0.4 : T.v) * dt;
      const p = this._track(a.q, T), kind = p[4];
      a.x = c.x + fx * p[0] + rx * a.lat; a.y = c.y + p[1]; a.z = c.z + fz * p[0] + rz * a.lat;
      // its heading runs along the track as the viewer sees it, leaning on the craft's own way (the plankton it
      // feeds on drifts along with the craft, so that is the water it swims through)
      let vx = fx * p[2] * T.v + A.vx * 0.5, vy = p[3] * T.v + A.vy * 0.5, vz = fz * p[2] * T.v + A.vz * 0.5;
      if (kind === 1) { const al = vx * fx + vz * fz; vx = fx * al; vz = fz * al; } // (a somersault stays in the plane of the heading)
      const v = Math.hypot(vx, vy, vz) || 1;
      a.fx = vx / v; a.fy = vy / v; a.fz = vz / v; a.v = v;
      if (Math.hypot(a.fx, a.fz) > 0.2) a.psi = Math.atan2(a.fx, a.fz);
      a.th = Math.asin(clamp(a.fy, -1, 1));
      a.bank *= 1 - Math.min(1, dt * 3); a.bend *= 1 - Math.min(1, dt * 3); a.tb = a.bend; a.amp = 1.05;
      a.arch += ((kind === 1 ? e.flexV : 0) - a.arch) * Math.min(1, dt * 3);
      if (kind === 1) { // somersaulting: the wings stay level across the loop (Encounter's loop frame)
        if (!e.FLIP) { e.FLIP = new Float32Array(e.n); e.FLB = new Float32Array(e.n * 10); }
        e.FLIP[0] = 1; e.FLB[3] = fx; e.FLB[4] = fz; a.bank = 0;
        if (!A.first) { A.first = true; dir.pace.mark(); }
      } else if (e.FLIP) e.FLIP[0] = 0;
      a.write();
      if (a.q > T.loop + 9) { a.st = 2; a.release(sh, a.side); }
    }
    // plankton drawn to the light: motes in the beams, drifting along with the craft
    if (fxs && lit && !A.out) {
      A.pl += A.rate * dt;
      const lamp = Math.min(1, sys.U.uLamp.value);
      while (A.pl >= 1) {
        A.pl -= 1;
        const u = 1.3 + 8 * fxs.rnd(), ro = u * 0.42 * Math.sqrt(fxs.rnd()), an = fxs.rnd() * TAU, l = ro * Math.cos(an), h = ro * Math.sin(an) * 0.8 + u * 0.16;
        const b = lamp * (0.3 + 0.7 * fxs.rnd()) / (1 + 0.035 * u * u), sz = 0.02 + 0.035 * fxs.rnd();
        fxs.emit(FXK.GLOW, c.x + fx * u + rx * l, c.y + h, c.z + fz * u + rz * l, A.vx * 0.9 + (fxs.rnd() - 0.5) * 0.12, (fxs.rnd() - 0.5) * 0.1, A.vz * 0.9 + (fxs.rnd() - 0.5) * 0.12,
          sz, sz * 1.2, 1.6 + 1.4 * fxs.rnd(), 1.0 * b, 0.9 * b, 0.68 * b, 1);
      }
    }
    const done = live === 0 && (A.out || A.made >= A.n);
    cam.gaze = false; cam.yaw = 0; cam.pitch = 0.2; cam.speed = 0.36; cam.wT = done || (A.out && A.t > 4) ? 0 : 0.9;
    return !done && A.t < 130;
  }

  // ================================================================ the thresher's tail-whip
  // The ball of sardines travels along the route ahead of the craft (5 m to one side, a little above the lens line) and
  // lets it close to about 8 m, where the hunt is held in view; the shark circles it, so both move in the ball's frame.
  _startThresh(c, force) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, r = dir.rng, z = sys.seq.weights(c.s)[0];
    if (!force && sys.U && sys.U.uNight.value > 0.3) return false;
    const spT = dir.species('thresher'), spS = dir.species('sardine');
    if (!spT || !spS) return false;
    const s = c.s + 21, px = sh.pathX(s);
    let side = 0;
    for (const k of sh.floorAt(px + 9, s) < sh.floorAt(px - 9, s) ? [1, -1] : [-1, 1]) {
      let ok = true;
      for (let q = 0; q <= 4 && ok; q++) { // room along the way the ball will travel (40 m; it ends early if that closes)
        const sq = s + q * 10, w = sys.seq.weights(sq)[0];
        if (!force && (w.key !== z.key || w.w < 0.7)) ok = false;
        else if (!this._room(sh.pathX(sq) + k * 5, Math.min(sh.pathY(sq) + 1, -6.5), sq, 6, 6, 4.5)) ok = false;
      }
      if (ok) { side = k; break; }
    }
    if (!side) return false;
    const tk = tierK(sys), nS = this._fit(spS, N_SARDINE[tk], 60, 2);
    if (!nS) return false;
    const X = px + side * 5, Y = Math.min(sh.pathY(s) + 1, -6.5);
    const ball = this._ball('sardine', c, X, Y, s, nS, 1.25);
    if (!ball) return false;
    ball.event = { type: 'ball', t: 0 }; // (part of the scene: full update rate, not retired while out of frame)
    const dirn = r() < 0.5 ? 1 : -1, a0 = Math.atan2(1, side * 0.6) + (r() - 0.5), R = 4.4; // (it starts on the far side, ahead)
    const x0 = X + Math.cos(a0) * R, s0 = s + Math.sin(a0) * R;
    const a = this._hero('thresher', c, x0, Y - 0.5, s0, Math.atan2(-Math.sin(a0) * dirn, -Math.cos(a0) * dirn), 0, 1.8, { interest: 1.5, readLat: 80 });
    if (!a) { ball.done = true; return false; }
    a.agil = 0.85; a.side = side; a.e.event = { type: 'whip', t: 0 };
    this.act = { kind: 'thresher', t: 0, ph: 0, pt: 0, X, Y, S: s, R, dirn, side, actors: [a], ball, whips: r() < 0.6 ? 2 : 1, done: 0, T0: 4, r0: ball.R,
      vb: Math.max(0, c.speed - 1), fvx: 0, fvy: 0, fvz: 0, chk: 0, sx: 0, sy: 0, sz: 0, hx: 0, hz: 0, struck: false, v0: 0 };
    const cam = this.cam; cam.kind = 'thresher'; cam.gaze = true; cam.gx = X; cam.gy = Y; cam.gz = -s; cam.speed = 0.36; cam.alt = 0; cam.wT = 0.85;
    note(sys, 'A pelagic thresher hunting sardines');
    return true;
  }
  _thresh(A, c, dt) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape, fxs = sys.fx, cam = this.cam, a = A.actors[0], e = a.e, ball = A.ball;
    if (e.done || ball.done) return false;
    A.pt += dt; ball.unseen = 0; ball.visible = true;
    // the ball's frame: along the route, closing on the craft at up to 1 m/s and then holding about 7 m ahead of it
    const ahead = A.S - c.s, L = a.L;
    const want = A.ph === 5 ? c.speed * 0.3 : Math.max(0, c.speed - clamp((ahead - 7) * 0.3, -0.6, 1.5));
    A.vb += (want - A.vb) * Math.min(1, dt * 1.5);
    const S0 = A.S, X0 = A.X, Y0 = A.Y;
    A.S += A.vb * dt; A.X = sh.pathX(A.S) + A.side * 5; A.Y += (Math.min(sh.pathY(A.S) + 1, -6.5) - A.Y) * Math.min(1, dt * 2);
    const X = A.X, Y = A.Y, S = A.S, Z = -S, mx = X - X0, my = Y - Y0, mz = S0 - S; // the frame's step
    if (dt > 1e-4) { A.fvx = mx / dt; A.fvy = my / dt; A.fvz = mz / dt; }
    const O = ball.plan.orbit; O.x = X - 0.01; O.y = Y; O.s = S; ball.orbA = 0; ball.orbR = 0.01;
    A.chk -= dt;
    if (A.chk < 0 && A.ph < 5) { // no room ahead (a pinnacle, the zone's end): it breaks off
      A.chk = 1;
      const w = sys.seq.weights(S + 8)[0];
      if (!this._room(sh.pathX(S + 8) + A.side * 5, Math.min(sh.pathY(S + 8) + 1, -6.5), S + 8, 6, 5, 4) || !ZONES.thresher.includes(w.key)) { A.ph = 5; A.pt = 0; }
    }
    const dLens = Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z), dCam = Math.hypot(X - c.x, Z - c.z);
    if (A.ph < 5 && A.ph !== 2 && (dLens < 3.4 || ahead < -1)) { A.ph = 5; A.pt = 0; } // too near the lens, or the craft has passed: away
    if (A.ph === 0) { // circling the ball, sizing it up
      const dx = a.x - X, dz = a.z - Z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
      // through the water: round the ball at 2 m/s plus the ball's own way
      const k = clamp((A.R - d) / 2.5, -0.9, 0.9), tx = uz * A.dirn + ux * k, tz = -ux * A.dirn + uz * k;
      const wx = tx * 2 + A.fvx, wz = tz * 2 + A.fvz, vT = Math.max(0.9, Math.hypot(wx, wz));
      a.steer(dt, Math.atan2(wx, wz) + A.dirn * (2 / A.R) * 2 / a.wn, Math.atan2(Y - 0.5 - a.y, 5), vT);
      // it rushes across the view, so the whip is seen in profile against open water
      const hx = -ux, hz = -uz, lx = c.x - X, lz = c.z - Z, ll = Math.hypot(lx, lz) || 1, prof = Math.abs(hx * lx + hz * lz) / ll;
      const go = A.done ? A.pt > A.T0 : A.pt > A.T0 && dCam < 11;
      if ((go && (prof < 0.5 || (!A.done && dCam < 8.8))) || A.pt > (A.done ? A.T0 + 8 : 30)) { A.ph = 1; A.pt = 0; A.hx = hx; A.hz = hz; a.acc = 4.5; a.dec = 9; }
    } else if (A.ph === 1) { // the rush: straight at the ball, a little under it
      const tx = X - A.hx * 0.9, ty = Y - 1.25, tz = Z - A.hz * 0.9;
      a.seek(dt, tx, ty, tz, 5.2);
      const d = Math.hypot(tx - a.x, ty - a.y, tz - a.z);
      if (d < 2.1 || A.pt > 4) { A.ph = 2; A.pt = 0; A.struck = false; A.v0 = a.v; a.yr = 0; a.pr = 0; }
    } else if (A.ph === 2) { // brake, nose down, and the tail comes over the head through the fish; then it straightens
      const t = A.pt, k0 = sm(t / 0.3), k1 = sm((t - 0.48) / 0.6), up = k0 * (1 - k1);
      a.th = -1.3 * up + -0.15 * k1; a.arch = 2.0 * (sm(t / 0.26) * (1 - sm((t - 0.42) / 0.5)));
      a.v = A.v0 + (0.7 - A.v0) * sm(t / 0.4) + 0.7 * k1;
      a.yr = 0; a.pr = 0; a.bend *= 1 - Math.min(1, dt * 6); a.tb = a.bend; a.bank *= 1 - Math.min(1, dt * 6); a.amp = 0.4 + 0.8 * k1;
      a._f();
      a.x += A.hx * a.v * dt + mx; a.z += A.hz * a.v * dt + mz; a.y += -0.5 * up * dt + my;
      if (!A.struck && t > 0.3) { // the slap lands: the tail tip is over and ahead of the head
        A.struck = true; A.done++;
        A.sx = a.x + A.hx * 0.3 * L; A.sy = a.y + 0.5 * L; A.sz = a.z + A.hz * 0.3 * L;
        dir.pace.mark();
        e.event = { type: 'strike', t: 0, dur: 1e9, prey: null, a: 0, w: 0 }; // (a new event object: the audio plays the scatter)
        if (fxs) {
          for (let i = 0; i < 16; i++) { const sz = 0.03 + fxs.rnd() * 0.05; fxs.emit(FXK.BUBBLE, A.sx + (fxs.rnd() - 0.5) * 1.2, A.sy + (fxs.rnd() - 0.5) * 0.9, A.sz + (fxs.rnd() - 0.5) * 1.2, A.fvx + (fxs.rnd() - 0.5) * 1.4, 0.3 + fxs.rnd(), A.fvz + (fxs.rnd() - 0.5) * 1.4, sz, sz * 1.5, 3 + fxs.rnd() * 3, 1, 1, 1, 0.9, 1.2, 0.2); }
          const nStun = 6 + ((fxs.rnd() * 5) | 0);
          for (let i = 0; i < nStun; i++) { // stunned fish: silver flecks sinking slowly (they keep the ball's way on)
            const g = 0.75 + 0.25 * fxs.rnd(), sz = 0.075 + 0.03 * fxs.rnd();
            fxs.emit(FXK.SCRAP, A.sx + (fxs.rnd() - 0.5) * 1.5, A.sy - 0.3 + (fxs.rnd() - 0.5) * 0.9, A.sz + (fxs.rnd() - 0.5) * 1.5, A.fvx + (fxs.rnd() - 0.5) * 0.12, -0.04 - 0.1 * fxs.rnd(), A.fvz + (fxs.rnd() - 0.5) * 0.12,
              sz, sz * 0.9, 6 + 3 * fxs.rnd(), 0.62 * g, 0.7 * g, 0.78 * g, 0.92, 0, -0.01);
          }
          for (let i = 0; i < 8; i++) fxs.emit(FXK.GLINT, A.sx + (fxs.rnd() - 0.5) * 1.6, A.sy + (fxs.rnd() - 0.5) * 1.2, A.sz + (fxs.rnd() - 0.5) * 1.6, A.fvx, 0, A.fvz, 0.06, 0.06, 0.3 + 0.5 * fxs.rnd(), 0.8, 0.9, 1, 1);
        }
      }
      if (A.struck) { A.sx += mx; A.sy += my; A.sz += mz; }
      if (A.struck && t < 1.1) { this._threat(ball, A.sx, A.sy, A.sz); this._threat(ball, a.x, a.y + 0.4, a.z); if (ball.R < A.r0 * 1.7) this._squeeze(ball, Math.exp(1.6 * dt)); }
      if (t > 1.15) { A.ph = 3; A.pt = 0; a.acc = 1.5; a.dec = 2.5; a.arch = 0; }
    } else if (A.ph === 3) { // round in a tight arc and back through the stunned fish, slowly, taking them one by one
      A.sx += mx; A.sy += my - 0.1 * dt; A.sz += mz;
      const d = Math.hypot(A.sx - a.x, A.sz - a.z);
      if (A.pt < 2) a.steer(dt, a.psi + A.dirn * 1.2, clamp((A.sy - a.y) * 0.3, -0.4, 0.4), 1.7 + A.vb * 0.5); // on past the ball, starting the turn
      else a.seek(dt, A.sx, A.sy, A.sz, (d < 2 ? 0.9 : 1.6) + A.vb);
      if (ball.R > A.r0) this._squeeze(ball, Math.exp(-0.25 * dt));
      if (A.pt > 8) {
        if (A.done < A.whips && ahead > 4.5) { A.ph = 0; A.pt = 0; A.T0 = 3 + dir.rng() * 2.5; a.acc = 1.2; a.dec = 2; e.event = { type: 'whip', t: 0 }; }
        else { A.ph = 5; A.pt = 0; }
      }
    } else { // leaving: out to the open side and down
      a.seek(dt, a.x + A.side * 30, a.y - 6, a.z - 26, 2.4);
      cam.wT = 0;
      a.write();
      return A.pt < 5.5;
    }
    a.write();
    // the gaze holds the ball with the shark in frame; the slap takes it
    const gk = A.ph === 2 || A.ph === 3 ? 0.35 : 0.5, k = Math.min(1, dt * 3);
    cam.gx += (X + (a.x - X) * gk - cam.gx) * k; cam.gy += (Y + (a.y - Y) * gk - cam.gy) * k; cam.gz += (Z + (a.z - Z) * gk - cam.gz) * k;
    cam.speed = 0.36; cam.wT = 0.85;
    return A.t < 110;
  }
}

export default function scene(dir) { return new Animals(dir); }
