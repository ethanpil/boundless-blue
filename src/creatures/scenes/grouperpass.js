// The acts of the Grouper Gathering (zones/grouperpass.js), one at a time, by day:
//   rush       knots of groupers over the channel floor burst upward one after another, each round one female, release a
//              milky cloud at the top and scatter back down; then grey reef sharks sweep through the last bursts
//   sharkfile  a file of grey reef sharks comes down the pass and parts round the craft
//   carpet     a great crowd of groupers over the floor; the craft sinks low and drifts across it
// Debug: ?event=rush | sharkfile | carpet
import { Stage, note, clamp, TAU } from './stage.js';

const MILT = [0.92, 0.95, 0.96];

class GrouperPass extends Stage {
  constructor(dir) {
    super(dir, { zone: 'grouperpass', kinds: ['rush', 'sharkfile', 'carpet'], bag: ['rush', 'sharkfile', 'rush', 'carpet'], first: [4, 7], gap: [6, 13], day: true });
  }

  // ---------------------------------------------------------------- bursting upward
  rush(c) {
    const sh = this.dir.sys.shape, m = this.tierN([10, 13, 16, 20]), K = Math.min(3, Math.floor(this.fit('gpGrouper', 3 * m, m, 3) / m)), knots = [], actors = [], r = () => this.dir.rng();
    for (let q = 0; q < K; q++) {
      const s0 = c.s + 11.5 + 3.4 * q, dx = [-1.3, 1.9, -2.6][q], fl = sh.floorAt(sh.pathX(s0) + dx, s0);
      const ac = this.flock('gpGrouper', c, m, (k) => {
        const an = k * 2.4 + q, d = 0.35 * Math.sqrt(k) + 0.1, s = s0 + Math.sin(an) * d, x = sh.pathX(s0) + dx + Math.cos(an) * d;
        return [x, Math.max(fl, sh.floorAt(x, s)) + 0.5 + 0.12 * (k % 5), s, r() * TAU, 0.5];
      }, { interest: 1.2 });
      if (!ac.length) break;
      for (const a of ac) { a.agil = 2.4; a.acc = 7; a.dec = 3; a.mp = 1.45; a.clear = 1.0; a.an = a.k * 2.4 + q; a.side = a.k % 2 ? 1 : -1; a.lag = a.k ? 0.12 + 0.03 * a.k + 0.1 * r() : 0; actors.push(a); }
      knots.push({ ac, dx, S: s0, n: 0, st: 0, t: 0, next: 1.4 + 2.3 * q, top: 0, lead: 6.2 + 1.6 * q, hx: 0, hz: 0, y: 0 });
    }
    if (!knots.length) return null;
    this.cam.brake = true; this.cam.pmax = 0.7;
    note(this.dir.sys, 'Groupers spawning');
    return { actors, knots, sharks: null, total: knots.length * 2 + 1, done: 0, zoom: 1.05, tick: this._rush.bind(this) };
  }
  // the sharks come in on the pass's far side once the bursts are under way
  _sharks(A, c) {
    A.sharks = [];
    const sh = this.dir.sys.shape, n = this.fit('ctpGreyReef', this.tierN([3, 4, 6, 8]), 2, 1), sd = this.dir.rng() < 0.5 ? 1 : -1;
    if (!n) return;
    const ac = this.flock('ctpGreyReef', c, n, (k) => { const s = c.s + 19 + 1.7 * k; return [sh.pathX(s) + sd * (4 + 0.8 * (k % 3)), sh.pathY(s) - 0.8 + 0.55 * (k % 4), s, Math.atan2(-c.fx - sd * 0.5, -c.fz), 1.8]; }, { interest: 1.5 });
    for (const a of ac) { a.agil = 1.7; a.acc = 3.5; a.dec = 2; a.clear = 1.4; a.side = a.k % 2 ? sd : -sd; A.sharks.push(a); A.actors.push(a); }
  }
  _rush(A, c, dt) {
    const sh = this.dir.sys.shape, sy = this.dir.sys.U.uSurfaceY.value;
    let live = 0, best = null, bw = -1;
    for (const N of A.knots) {
      if (N.ac[0].e.done) continue;
      live++; N.t += dt;
      if (N.S - c.s < N.lead && N.st === 0) N.S += (c.s + N.lead - N.S) * Math.min(1, dt); // (it keeps ahead of the lens between bursts)
      const X = sh.pathX(N.S) + N.dx, Z = -N.S;
      if (N.st === 0 && A.t > N.next && A.done < A.total) { // the female breaks upward, the males after her
        N.st = 1; N.t = 0; N.n++; A.done++; N.hx = X + this.rr(-0.6, 0.6); N.hz = Z + this.rr(-0.6, 0.6); N.y = Math.min(sh.pathY(N.S) + this.rr(0.7, 1.7), sy - 2); N.top = 0;
        for (const a of N.ac) { a.st = 1; a.t = -a.lag; }
      }
      for (const a of N.ac) {
        a.t += dt;
        const lo = a.over(sh, dt, 0.18);
        if (a.st === 0) { // milling low over the bottom, circling the female, all nudging in
          const w = A.t * 0.35 * (a.k % 3 ? 1 : -1) + a.an, d = 0.45 + 0.36 * Math.sqrt(a.k + 1);
          a.seek(dt, X + Math.cos(w) * d, lo + 0.3 + 0.13 * (a.k % 5), Z + Math.sin(w) * d, 0.55 + 0.25 * a.to(X, a.y, Z) * (a.to(X, a.y, Z) > 2.5 ? 1 : 0));
          a.ampK = 0.8;
        } else if (a.st === 1) { // straight up in a tightening column
          if (a.t < 0) a.seek(dt, X, a.y + 0.6, Z, 0.9);
          else {
            const up = clamp((N.y - a.y) / 3, 0, 1), rr = 0.12 + 0.3 * up, w = a.an + A.t * 5;
            a.ampK = 1.7; a.seek(dt, N.hx + Math.cos(w) * rr, N.y + 0.8, N.hz + Math.sin(w) * rr, 4.2);
            if (a.y > N.y - 0.15 * (a.k % 4) || a.t > 2.4) { // at the top: the milt, and away
              a.st = 2; a.t = 0; a.q = a.an + 0.7 * Math.sin(a.k * 5.1);
              if (!N.top) { N.top = 1; this.mark(); }
              if (N.top++ < 9) this.cloud(a.x, a.y, a.z, 1.25, 3, MILT, 8, 0.13, 0.02);
            }
          }
        } else { // the fountain: over the top, outward and down, slowing
          const gx = a.x + Math.cos(a.q) * 3, gz = a.z + Math.sin(a.q) * 3;
          a.ampK = a.t < 0.6 ? 1.6 : 0.7;
          a.seek(dt, gx, a.t < 0.25 ? a.y + 0.6 : lo + 0.2, gz, a.t < 0.7 ? 3.0 : 1.3);
          if (a.t > 1.4 && a.y < lo + 0.7 || a.t > 4) a.st = 0;
        }
        a.write();
      }
      if (N.st === 1 && N.ac.every((a) => a.st !== 1)) { N.st = 0; N.next = A.t + this.rr(3.2, 4.6); }
      const f = -c.s + N.S, w = f > 1 ? (N.st === 1 ? 3 : N.t < 3 && N.n ? 1.5 : 0.6) / (3 + f) : 0;
      if (w > bw) { bw = w; best = N; }
    }
    if (!live || A.t > 42) return false;
    if (!A.sharks && A.done >= Math.min(3, A.total - 2)) this._sharks(A, c);
    let sx = 0, sy2 = 0, sz = 0, sw = 0, near = false;
    if (A.sharks) for (const a of A.sharks) {
      if (a.e.done) continue;
      a.t += dt;
      const lo = a.over(sh, dt, 0.4), N = A.knots[a.k % A.knots.length], f = (a.x - c.x) * c.fx + (a.z - c.z) * c.fz;
      if (a.st === 0) { // in through the knot's cloud, high or low
        a.seek(dt, N.hx || sh.pathX(N.S), Math.max(sh.pathY(N.S) - 0.7 + 0.6 * (a.k % 3), lo), N.hz || -N.S, a.t < 0.3 * a.k ? 1.5 : 3.1);
        const d = Math.hypot(a.x - (N.hx || a.x), a.z - (N.hz || a.z));
        if (d < 3.5 && !a.n) { a.n = 1; a.e.event = { type: 'strike', t: 0 }; this.mark(); }
        if (d < 1 || a.t > 12) { a.st = 1; a.t = 0; }
      } else if (a.st === 1) { // round for a second pass, a wide turn beyond the knots
        const s = c.s + 13 + 1.2 * (a.k % 4); a.seek(dt, sh.pathX(s) + a.side * 4.6, Math.max(sh.pathY(s) - 0.4 + 0.5 * (a.k % 3), lo), -s, 2.2);
        if (a.t > 1) a.e.event = null;
        if (a.t > 6 || a.to(sh.pathX(s) + a.side * 4.6, a.y, -s) < 2) { a.st = 2; a.t = 0; }
      } else { const s = Math.max(c.s - 6, -a.z - 5); a.seek(dt, sh.pathX(s) + a.side * (2.6 + 0.4 * (a.k % 3)), Math.max(sh.pathY(s) - 0.5 + 0.55 * (a.k % 3), lo), -s, 2.0); }
      a.write();
      if (f > 1.5 && f < 14) { const w = 1 / (2 + f); sx += a.x * w; sy2 += a.y * w; sz += a.z * w; sw += w; }
      if (f > -2) near = true;
    }
    const over = A.done >= A.total && A.knots.every((N) => N.st === 0);
    if (over && !near) return false;
    if (best) {
      const X = sh.pathX(best.S) + best.dx, k = sw ? 0.45 : 0;
      let y = 0, n = 0; for (const a of best.ac) { y += a.y; n++; }
      y = 0.6 * y / n + 0.4 * (sh.pathY(best.S) - 0.3);
      this.gaze(X + (sw ? (sx / sw - X) * k : 0), y + (sw ? (sy2 / sw - y) * k : 0), -best.S + (sw ? (sz / sw + best.S) * k : 0), dt, 0.88, 0.22, 2.2);
    }
    return true;
  }

  // ---------------------------------------------------------------- a wall of sharks
  sharkfile(c) {
    const sh = this.dir.sys.shape, n = this.fit('ctpGreyReef', this.tierN([9, 12, 18, 26]), 4, 1);
    if (!n) return null;
    const ac = this.flock('ctpGreyReef', c, n, (k) => {
      const s = c.s + 18 + 1.7 * k, dx = ((k * 0.618) % 1 - 0.5) * 7; return [sh.pathX(s) + dx, sh.pathY(s) - 1.6 + 3.4 * ((k * 0.382) % 1), s, Math.atan2(-c.fx, -c.fz), 1.1];
    }, { interest: 1.5 });
    if (!ac.length) return null;
    for (const a of ac) { a.agil = 1.4; a.acc = 1.2; a.clear = 1.5; a.dx = ((a.k * 0.618) % 1 - 0.5) * 7; a.dy = -1.6 + 3.4 * ((a.k * 0.382) % 1); a.side = Math.sign(a.dx) || 1; }
    this.cam.brake = true;
    note(this.dir.sys, 'Grey reef sharks in the pass');
    return { actors: ac, tick: this._wall.bind(this) };
  }
  _wall(A, c, dt) {
    const sh = this.dir.sys.shape, sy = this.dir.sys.U.uSurfaceY.value;
    let gx = 0, gy = 0, gz = 0, w = 0, ahead = 0;
    for (const a of A.actors) {
      if (a.e.done) continue;
      a.t += dt;
      const lo = a.over(sh, dt, 0.4), f = (a.x - c.x) * c.fx + (a.z - c.z) * c.fz, s = -a.z - 5;
      // each keeps its own lane and height; within some metres of the craft the lanes open to either side
      const near = clamp(1 - Math.abs(f - 2) / 8, 0, 1), dx = a.dx + a.side * near * Math.max(0, 2.3 - Math.abs(a.dx)) + 0.5 * Math.sin(A.t * 0.4 + a.k);
      a.seek(dt, sh.pathX(s) + dx, clamp(sh.pathY(s) + a.dy + 0.25 * Math.sin(A.t * 0.5 + a.k * 2), lo, sy - 1.2), -s, 1.05 + 0.2 * Math.sin(a.k * 3.3));
      a.write();
      if (f > 1) ahead++;
      if (f > 2) { const q = 1 / (2 + f); gx += a.x * q; gy += a.y * q; gz += a.z * q; w += q; }
    }
    if (!A.on && ahead < A.actors.length) { A.on = true; this.mark(); }
    if (!w || A.t > 40) return false;
    this.gaze(gx / w, gy / w, gz / w, dt, 0.8, 0.4, 1.4);
    return true;
  }

  // ---------------------------------------------------------------- the crowd on the floor
  carpet(c) {
    const sh = this.dir.sys.shape, es = [];
    for (let k = 0; k < 3; k++) {
      const n = this.fit('gpGrouper', this.tierN([44, 70, 100, 140]), 20, 1);
      if (!n) break;
      const s = c.s + 13 + 8 * k, x = [-0.8, 1.4, -1.6][k], y = sh.floorAt(sh.pathX(s) + x, s) + 1.0;
      const e = this.group('gpGrouper', c, sh.pathX(s) + x, y, s, n, { kind: 'school', formation: 'loose', spacing: 0.62, interest: 1.2, readLat: 60 });
      if (!e) break;
      const SL = e.SL; for (let i = 0; i < e.n; i++) { SL[i * 4] *= 1.25; SL[i * 4 + 1] *= 0.28; } // (a flat crowd: wide, not high)
      es.push({ e, S: s, x });
    }
    if (!es.length) return null;
    this.cam.brake = true; this.cam.alt = -0.9; this.cam.pmax = 0.6;
    note(this.dir.sys, 'A gathering of groupers');
    return { es, tick: this._carpet.bind(this), end: (A) => { for (const o of A.es) { const e = o.e; e.hunted = false; if (!e.done) { e.route = 'hold'; e.vs = 0.1; e.vl = 0; } } } };
  }
  _carpet(A, c, dt) {
    const sh = this.dir.sys.shape;
    let x = 0, y = 0, z = 0, w = 0;
    for (const o of A.es) {
      if (o.e.done || o.e.dying) continue;
      const O = o.e.plan.orbit, s = o.S + 0.5 * Math.sin(A.t * 0.2 + o.x);
      O.x = sh.pathX(s) + o.x; O.s = s; O.y = sh.floorAt(O.x, s) + 1.0; o.e.orbA = 0; o.e.orbR = 0.01;
      const f = s - c.s;
      if (f < 1) continue;
      const k = 1 / (2 + f); x += O.x * k; y += (O.y + 0.6) * k; z -= s * k; w += k;
    }
    if (!w || A.t > 45) return false;
    if (!A.on && A.t > 3) { A.on = true; this.mark(); }
    this.gaze(x / w, y / w, z / w, dt, 0.8, 0.5, 1.2);
    return true;
  }
}
export default (dir) => new GrouperPass(dir);
