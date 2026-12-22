// The acts of Butterflyfish Lagoon (zones/butterflylagoon.js), one at a time, by day:
//   cloud      a great cloud of butterflyfish hangs over the route; the craft drifts right through it and it parts
//   sharkpass  blacktips come down the lane in line ahead and cut through a cloud, which bursts open and closes behind them
//   breath     a turtle swims in, rises to the surface for a breath and glides back down past the lens
// Debug: ?event=cloud | sharkpass | breath
import { Stage, note, clamp } from './stage.js';

class ButterflyLagoon extends Stage {
  constructor(dir) {
    super(dir, { zone: 'butterflylagoon', kinds: ['cloud', 'sharkpass', 'breath'], bag: ['cloud', 'sharkpass', 'breath', 'cloud', 'sharkpass'], first: [4, 7], gap: [6, 14], day: true });
  }
  // a cloud of the zone's schooling butterflyfish round (x, s), held there
  _cloud(c, key, x, y, s, n, over) {
    return this.group(key, c, x, y, s, n, { kind: 'school', formation: 'loose', spacing: 0.46, interest: 1.2, readLat: 60, ...over });
  }

  // ---------------------------------------------------------------- through the cloud
  cloud(c) {
    const sh = this.dir.sys.shape, es = [];
    for (const key of ['blPyramid', 'blGolden']) {
      const n = this.fit(key, this.tierN([90, 130, 180, 240]), 24, 1);
      if (!n) break;
      const k = es.length, s = c.s + 14 + 5.5 * k, x = sh.pathX(s) + (k ? 0.7 : -0.5);
      const e = this._cloud(c, key, x, sh.pathY(s) - 0.45 - 0.2 * k, s, n);
      if (e) es.push({ e, S: s, x: k ? 0.7 : -0.5, y: -0.45 - 0.2 * k });
    }
    if (!es.length) return null;
    this.cam.pmax = 0.6; this.cam.brake = true;
    note(this.dir.sys, 'A cloud of butterflyfish');
    return { es, tick: this._drift.bind(this), end: (A) => this._free(A.es) };
  }
  _free(es) { for (const o of es) { const e = o.e; e.hunted = false; if (!e.done) { e.route = 'hold'; e.vs = 0.2; e.vl = 0; } } }
  // the cloud's centre wanders slowly; the camera eases along and looks into it
  _hold(o, t) {
    const O = o.e.plan.orbit, sh = this.dir.sys.shape, s = o.S + 0.7 * Math.sin(t * 0.21 + o.x);
    O.x = sh.pathX(s) + o.x + 0.8 * Math.sin(t * 0.17); O.s = s; O.y = sh.pathY(s) + o.y + 0.25 * Math.sin(t * 0.3);
    o.e.orbA = 0; o.e.orbR = 0.01;
  }
  _drift(A, c, dt) {
    let x = 0, y = 0, z = 0, w = 0;
    for (const o of A.es) {
      if (o.e.done || o.e.dying) continue;
      this._hold(o, A.t);
      const O = o.e.plan.orbit, f = O.s - c.s;
      if (f < 0.5) continue;
      const k = 1 / (2 + f); x += O.x * k; y += O.y * k; z -= O.s * k; w += k;
    }
    if (!w || A.t > 40) return false;
    if (!A.on) { A.on = true; this.mark(); }
    this.gaze(x / w, y / w, z / w, dt, 0.85, 0.42, 1.2);
    return true;
  }

  // ---------------------------------------------------------------- sharks through the cloud
  sharkpass(c) {
    const sh = this.dir.sys.shape, r = this.dir.rng, n = this.fit('blGolden', this.tierN([90, 120, 160, 220]), 24, 5);
    if (!n) return null;
    const s = c.s + 9.5, side = r() < 0.5 ? 1 : -1, ox = side * 0.9, e = this._cloud(c, r() < 0.5 ? 'blGolden' : 'blPyramid', sh.pathX(s) + ox, sh.pathY(s) - 0.4, s, n);
    if (!e) return null;
    const actors = [], m = this.tierN([3, 4, 5, 5]);
    if (this.fit('blBlacktip', m, 2, m)) for (let k = 0; k < m; k++) {
      const s1 = s + 11 + 3.2 * k, a = this.hero('blBlacktip', c, sh.pathX(s1) + ox + 1.2 * side, sh.pathY(s1) - 0.5, s1, Math.atan2(-c.fx, -c.fz), 1.6, { interest: 1.5 });
      if (!a) break;
      a.k = k; a.side = k % 2 ? -side : side; a.agil = 1.6; a.acc = 2.2; a.clear = 1.4; a.dy = -0.25 + 0.3 * (k % 3) - 0.3; a.dx = 0.5 * Math.sin(k * 2.4); actors.push(a);
    }
    if (!actors.length) { e.done = true; return null; }
    this.cam.brake = true;
    note(this.dir.sys, 'Blacktip reef sharks cutting through the cloud');
    return { es: [{ e, S: s, x: ox, y: -0.4 }], actors, S: s, side, tick: this._pass.bind(this), end: (A) => this._free(A.es) };
  }
  _pass(A, c, dt) {
    const sh = this.dir.sys.shape, o = A.es[0], O = o.e.plan.orbit;
    if (A.t > 40 || o.e.done) return false;
    // (the cloud waits a few metres ahead of the lens until the sharks have been through it)
    if (A.S - c.s < 5.2) A.S = c.s + 5.2;
    o.S += (A.S - o.S) * Math.min(1, dt * 1.2);
    this._hold(o, A.t);
    let busy = false, gx = 0, gz = 0, gy = 0, gw = 0;
    for (const a of A.actors) {
      if (a.e.done) continue;
      a.t += dt; busy = true;
      const f = (a.x - c.x) * c.fx + (a.z - c.z) * c.fz, lo = a.over(sh, dt, 0.3);
      if (a.st === 0) { // in line ahead, straight at the middle of the cloud
        const lead = a.k * 0.55; // (each a little after the one in front)
        a.seek(dt, O.x + a.dx, Math.max(O.y + a.dy, lo), -O.s, a.t < lead ? 1.0 : 1.9);
        const d = Math.hypot(a.x - O.x, a.z + O.s);
        if (d < 4.5 && !a.n) { a.n = 1; a.e.event = { type: 'strike', t: 0 }; if (!a.k) this.mark(); }
        if (d < 1.4 || f < O.s - c.s - 0.8 || a.t > 16) { a.st = 1; a.t = 0; }
      } else { // on past the lens, on one side or the other
        const s = Math.max(c.s - 6, -a.z - 5), x = sh.pathX(s) + a.side * (2.6 + 0.5 * (a.k % 2));
        a.seek(dt, x, Math.max(sh.pathY(s) + a.dy, lo), -s, 2.0);
        if (a.t > 0.8) a.e.event = null;
        if (f < -4) busy = busy && A.actors.some((q) => q !== a && !q.e.done && (q.x - c.x) * c.fx + (q.z - c.z) * c.fz > -3);
      }
      a.write();
      // (a group takes 8 threat points at a time: only the sharks at the cloud give theirs, snout and tail stock)
      if (Math.hypot(a.x - O.x, a.z + O.s) < 5) for (const k of [0.4, -0.2]) this.threat(o.e, a.x + a.fx * a.L * k, a.y + a.fy * a.L * k, a.z + a.fz * a.L * k);
      if (f > 1.5 && Math.hypot(a.x - O.x, a.z + O.s) < 9) { const w = 1 / (1 + f); gx += a.x * w; gy += a.y * w; gz += a.z * w; gw += w; }
    }
    const k = gw ? 0.5 : 0;
    this.gaze(O.x + (gw ? (gx / gw - O.x) * k : 0), O.y + (gw ? (gy / gw - O.y) * k : 0), -O.s + (gw ? (gz / gw + O.s) * k : 0), dt, 0.85, 0.3, 2);
    return busy;
  }

  // ---------------------------------------------------------------- a turtle comes up for air
  breath(c) {
    if (!this.fit('greenTurtle', 1, 1, 1)) return null;
    const sh = this.dir.sys.shape, side = this.dir.rng() < 0.5 ? 1 : -1, s = c.s + 15;
    const a = this.hero('greenTurtle', c, sh.pathX(s) + side * 4.5, sh.pathY(s) - 1.4, s, Math.atan2(-side, 0.3), 0.8, { interest: 1.5 });
    if (!a) return null;
    a.side = -side; a.agil = 1.5; a.clear = 1.5; a.mp = 0.95;
    this.cam.pmax = 0.95; this.cam.brake = true; this.cam.alt = 2.2; // (the craft comes up with it)
    note(this.dir.sys, 'A green turtle coming up for a breath');
    return { actors: [a], S: c.s + 12, side, zoom: 1.3, tick: this._breath.bind(this) };
  }
  _breath(A, c, dt) {
    const sys = this.dir.sys, sh = sys.shape, sy = sys.U.uSurfaceY.value, a = A.actors[0];
    if (a.e.done || A.t > 60) return false;
    A.S = Math.max(A.S + c.speed * 0.6 * dt, c.s + 6.5); a.t += dt;
    const X = sh.pathX(A.S), top = sy - 0.17 * a.L, lo = a.over(sh, dt, 0.3);
    if (a.st === 0) { // in over the coral, then up on a slant, stroking hard
      const x = X + A.side * 0.4, far = a.to(x, a.y, -A.S);
      a.seek(dt, x, far > 4 ? Math.max(sh.pathY(A.S) - 0.9, lo) : top, -A.S, clamp(0.9 + c.speed * 0.5, 0.9, 1.4));
      if (a.y > top - 0.25 || a.t > 16) { a.st = 1; a.t = 0; this.splash(a.x + a.fx * a.L * 0.4, a.z + a.fz * a.L * 0.4, 0, 0, 0.6, 0.3); this.mark(); }
    } else if (a.st === 1) { // level at the top: two breaths, a few bubbles
      a.steer(dt, Math.atan2(-c.fx + c.fz * A.side * 0.9, -c.fz - c.fx * A.side * 0.9), clamp((top - a.y) * 1.2, -0.2, 0.25), 0.4);
      a.z -= c.speed * 0.7 * dt; // (it drifts along with the craft)
      a.ampK = 0.5;
      if (a.t > 1.6 && !a.n) { a.n = 1; this.splash(a.x + a.fx * a.L * 0.4, a.z + a.fz * a.L * 0.4, 0, 0, 0.45, 0.3); }
      if (a.t > 0.8 && a.t < 1.6) this.trail(a.x + a.fx * a.L * 0.42, a.y - 0.05, a.z + a.fz * a.L * 0.42, 0, 0, 0, 1, 0.1);
      if (a.t > 5) { a.st = 2; a.t = 0; }
    } else { // down in a long glide past the lens
      // (first to a place in front of the craft, then on past it)
      if (!A.by && (a.t > 6 || Math.hypot(a.x - A.gx, a.z - A.gz) < 1.5)) A.by = true;
      const s = A.by ? c.s - 6 : c.s + 4.6, x = sh.pathX(s) + A.side * (A.by ? 2.4 : 0.6); A.gx = x; A.gz = -s;
      a.ampK = a.t < 1.5 ? 1.2 : 0.25;
      a.seek(dt, x, Math.max(c.y - 0.5, lo), -s, A.by ? 1.3 : 1.7);
      const f = (a.x - c.x) * c.fx + (a.z - c.z) * c.fz;
      if (f < 0.5 || a.t > 18) { this.rest(); a.write(); return f > -3 && a.t < 18; }
    }
    a.write();
    this.gaze(a.x, a.y, a.z, dt, 0.9, 0.3, 2);
    return true;
  }
}
export default (dir) => new ButterflyLagoon(dir);
