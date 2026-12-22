// The acts of the Sea Lion Nursery (zones/pups.js), one at a time, by day:
//   tumble    a knot of pups ahead of the craft: they chase each other's tails, roll and wheel through one another
//   starfish  a pup carries a sea star up, lets it go, and a playmate (or the same pup) catches it as it sinks
//   nosey     pups swim up to the lens, hang upside down in front of it, blow bubbles and dash off
//   parade    follow-the-leader: a file of pups winds through the water ahead, rolling as each crosses the crest
// Debug: ?event=tumble | starfish | nosey | parade
import { Stage, note, clamp, smooth, wrap } from './stage.js';

const HIST = 240; // (the leader's track in the parade: 4 s at 60 updates a second)

class Pups extends Stage {
  constructor(dir) {
    super(dir, { zone: 'pups', kinds: ['tumble', 'starfish', 'nosey', 'parade'], bag: ['tumble', 'starfish', 'nosey', 'parade', 'nosey', 'starfish'], first: [4, 7], gap: [5, 11], day: true });
  }
  // m pups in a loose bunch d metres ahead, swimming the craft's way or towards it (back)
  _pups(c, m, d, back = false) {
    const sh = this.dir.sys.shape, out = [], n = this.fit('puPup', m, Math.min(2, m), m), side = this.dir.rng() < 0.5 ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const s = c.s + d + this.rr(-1, 1.5) + 0.8 * k, x = sh.pathX(s) + side * (2.6 + 0.7 * k), y = sh.pathY(s) + this.rr(-0.9, 0.9), q = back ? -1 : 1;
      const a = this.hero('puPup', c, x, y, s, Math.atan2(q * c.fx - side * 0.7, q * c.fz), 1.4, { interest: 1.5 });
      if (!a) break;
      a.k = k; a.side = side; a.agil = 1.9; a.acc = 3; a.mp = 1.2; a.clear = 0.9; a.q = this.rr(2, 5); a.ph = this.dir.rng() * 6.28; out.push(a);
    }
    return out;
  }
  // bodies that crowd each other ease apart (posed animals are not in the separation pass)
  _apart(ac, dt) {
    for (let i = 0; i < ac.length; i++) for (let j = i + 1; j < ac.length; j++) {
      const a = ac[i], b = ac[j], dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z, d = Math.hypot(dx, dy, dz) || 1e-3, w = 0.42 * (a.L + b.L) * 0.9 - d;
      if (w <= 0) continue;
      const k = Math.min(w, 1.3 * dt) * 0.5 / d;
      a.x += dx * k; a.y += dy * k; a.z += dz * k; b.x -= dx * k; b.y -= dy * k; b.z -= dz * k;
    }
  }
  // a barrel roll now and then: a.q counts down to the next, a.rt is the time into this one
  _roll(a, dt, gap = 4) {
    if (a.rt === undefined) a.rt = 9;
    a.q -= dt; a.rt += dt;
    if (a.q <= 0) { a.q = gap * (0.6 + 0.8 * this.dir.rng()); a.rt = 0; a.rd = this.dir.rng() < 0.5 ? 1 : -1; }
    a.roll = a.rt < 1.1 ? a.rd * 6.2832 * smooth(a.rt / 1.1) : 0;
    if (a.rt < 0.8) this.trail(a.x + a.fx * a.L * 0.35, a.y, a.z + a.fz * a.L * 0.35, 0, 0, 0, 1, 0.12);
  }

  // ---------------------------------------------------------------- a knot of pups
  tumble(c) {
    const ac = this._pups(c, this.tierN([4, 5, 6, 7]), 8);
    if (ac.length < 2) { for (const a of ac) a.e.done = true; return null; }
    note(this.dir.sys, 'Sea lion pups at play');
    return { actors: ac, S: c.s + 6, D: this.rr(20, 26), tick: this._tumble.bind(this) };
  }
  _tumble(A, c, dt) {
    const sh = this.dir.sys.shape, sy = this.dir.sys.U.uSurfaceY.value;
    A.S += clamp(c.s + 6.2 - A.S, 0, 3) * Math.min(1, dt * 1.5) + c.speed * 0.5 * dt;
    if (A.S - c.s > 8) A.S = c.s + 8;
    const X = sh.pathX(A.S), Y = sh.pathY(A.S), out = A.t > A.D;
    let live = 0, gx = 0, gy = 0, gz = 0;
    for (const a of A.actors) {
      if (a.e.done) continue;
      live++; a.t += dt;
      const lo = a.over(sh, dt, 0.25), p = a.k % 3 ? A.actors[a.k - 1] : null; // (each third pup leads; the others are after the one in front)
      if (out) a.seek(dt, a.x + a.side * 8, Math.max(a.y, lo), a.z + c.fz * 4, 2.6);
      else if (p && !p.e.done && Math.sin(a.t * 0.35 + a.ph) > -0.55) a.seek(dt, p.x - p.fx * p.L * 0.45, clamp(p.y - p.fy * p.L * 0.45, lo, sy - 0.5), p.z - p.fz * p.L * 0.45, clamp(1.2 + 0.7 * a.to(p.x, p.y, p.z), 1.2, 3.2));
      else { // round and through the middle on a wandering figure of eight
        const w = a.t * (0.85 + 0.08 * a.k) + a.ph, u = 2.5 * Math.sin(w), f = 1.7 * Math.sin(2 * w + a.k), v = 1.15 * Math.sin(1.37 * w + 2 * a.k);
        a.seek(dt, X - c.fz * u + c.fx * f, clamp(Y + 0.1 + v, lo, sy - 0.5), -A.S + c.fx * u + c.fz * f, 2.1);
      }
      this._roll(a, dt, 5);
      gx += a.x; gy += a.y; gz += a.z;
    }
    this._apart(A.actors, dt);
    for (const a of A.actors) if (!a.e.done) a.write();
    if (!live) return false;
    if (!A.on) { A.on = true; this.mark(); }
    if (out) { this.rest(); return A.t < A.D + 3; }
    this.gaze(0.5 * X + 0.5 * gx / live, 0.5 * Y + 0.5 * gy / live, -0.5 * A.S + 0.5 * gz / live, dt, 0.85, 0.35, 1.8);
    return true;
  }

  // ---------------------------------------------------------------- catch with a sea star
  starfish(c) {
    const ac = this._pups(c, 2, 9.5);
    if (!ac.length) return null;
    const a = ac[0], star = this.hero('puStar', c, a.x, a.y, -a.z, 0, 0, { interest: 0.2 });
    if (!star) { for (const q of ac) q.e.done = true; return null; }
    star.clear = 0.3; star.amp = 0; star.ampK = 0;
    for (const q of ac) { q.agil = 2.4; }
    this.cam.brake = true;
    note(this.dir.sys, 'A sea lion pup with a sea star');
    return { actors: ac, star, by: a, S: c.s + 9, n: 0, st: 0, u: 0, zoom: 1.35, tick: this._catch.bind(this), end: (A) => { A.star.e.dying = true; } }; // (it keeps its pose and fades: let go as an animal, a sea star would swim off)
  }
  _catch(A, c, dt) {
    const sh = this.dir.sys.shape, sy = this.dir.sys.U.uSurfaceY.value, S = A.star, a = A.by;
    if (a.e.done || S.e.done || A.t > 48) return false;
    A.S = Math.max(A.S, c.s + 5.4); A.u += dt;
    const X = sh.pathX(A.S), Y = sh.pathY(A.S), rx = -c.fz, rz = c.fx;
    const o = A.actors.length > 1 && !A.actors[A.actors[0] === a ? 1 : 0].e.done ? A.actors[A.actors[0] === a ? 1 : 0] : null;
    for (const q of A.actors) { q.t += dt; q.lo = q.over(sh, dt, 0.18); }
    const mx = a.x + a.fx * a.L * 0.55, my = a.y + a.fy * a.L * 0.55 - 0.02, mz = a.z + a.fz * a.L * 0.55;
    if (A.st === 0) { // carrying it up past the lens, the playmate at its flank
      a.seek(dt, X + rx * 0.7 * (a.k ? 1 : -1), clamp(Y + 0.75, a.lo, sy - 0.6), -A.S + rz * 0.7 * (a.k ? 1 : -1), 1.7);
      if ((a.to(X, a.y, -A.S) < 1.5 && a.y > Y + 0.3 && A.u > 1) || A.u > 9) { A.st = 1; A.u = 0; A.sw = 0; A.vx = a.fx * 0.5 + c.vx * 0.5; A.vz = a.fz * 0.5 + c.vz * 0.5; A.vy = 0.15; if (!A.n) this.mark(); if (A.n >= 4) A.last = true; }
    } else { // it sinks, spinning and side-slipping; the catcher turns under it
      A.sw += dt;
      const k = Math.exp(-0.5 * dt); A.vx *= k; A.vz *= k; A.vy += (-0.3 - A.vy) * Math.min(1, dt * 2);
      const fl = sh.floorAt(S.x, -S.z) + 0.05;
      S.x += (A.vx + 0.12 * Math.sin(A.sw * 2.4) * rx) * dt; S.z += (A.vz + 0.12 * Math.sin(A.sw * 2.4) * rz) * dt; S.y = Math.max(fl, S.y + A.vy * dt);
    }
    // the star in its mouth, or tumbling free
    if (A.st === 0) {
      const e = Math.min(1, dt * 14);
      S.x += (mx - S.x) * e; S.y += (my - S.y) * e; S.z += (mz - S.z) * e; S.psi = a.psi; S.th += (0.35 - S.th) * e; S.roll += wrap(-S.roll) * e;
    } else { S.psi += dt * 1.6; S.th = 0.5 * Math.sin(A.sw * 2.4); S.roll = 0.45 * Math.sin(A.sw * 1.9 + 1); }
    S.v = 0; S._f(); S.write();
    if (A.st === 1) {
      const g = o || a, hold = A.sw < (o ? 0.5 : 0.9); // (who goes for it; a moment's start for the star)
      if (hold) g.seek(dt, S.x + g.fx * 2, clamp(S.y + (o ? 0.2 : 0.8), g.lo, sy - 0.5), S.z + g.fz * 2, 1.5);
      else {
        const nx = S.x - (g.x + g.fx * g.L * 0.55), ny = S.y - (g.y + g.fy * g.L * 0.55), nz = S.z - (g.z + g.fz * g.L * 0.55), d = Math.hypot(nx, ny, nz), dc = g.to(S.x, S.y, S.z);
        // (too close to turn onto it: swim on and come round)
        const bad = dc < 1.4 && (S.x - g.x) * g.fx + (S.z - g.z) * g.fz < 0.3 * dc;
        if (bad) g.seek(dt, g.x + g.fx * 2 + rx * 0.5, clamp(S.y + 0.3, g.lo, sy - 0.5), g.z + g.fz * 2 + rz * 0.5, 1.6);
        else {
          g.seek(dt, S.x, Math.max(S.y, g.lo - 0.1), S.z, clamp(0.5 + dc, 0.7, 2.6));
          // (the last of the way is a stretch of the neck and a twist of the body: sideways to the star at up to 0.9 m/s)
          if (d < 1.1) { const m = Math.min(1, 0.9 * dt / Math.max(d, 1e-3)); g.x += nx * m; g.y += ny * m; g.z += nz * m; }
        }
        if (d < 0.3 && !A.last) { A.by = g; A.st = 0; A.u = 0; A.n++; this.trail(S.x, S.y, S.z, 0, 0.2, 0, 8, 0.2); this.mark(); }
      }
      if (o) { a.seek(dt, X - rx * 1.6 * (a.k ? 1 : -1), clamp(Y + 0.2, a.lo, sy - 0.5), -A.S - rz * 1.6 * (a.k ? 1 : -1), 1.5); this._roll(a, dt, 3); }
    } else if (o) { o.seek(dt, a.x - a.fx * 0.7 + rx * 0.5, clamp(a.y - 0.35, o.lo, sy - 0.5), a.z - a.fz * 0.7 + rz * 0.5, clamp(1.1 + 0.6 * o.to(a.x, a.y, a.z), 1.1, 3)); this._roll(o, dt, 4); }
    if (A.st === 0) a.roll *= 1 - Math.min(1, dt * 4);
    this._apart(A.actors, dt);
    for (const q of A.actors) if (!q.e.done) q.write();
    // (dropped for good, or the craft has come up to it)
    if (A.last && A.sw > 2) S.e.dying = true; // (sinking on as it fades from view)
    if (A.last && A.sw > 6 || A.st === 1 && A.sw > 1 && (S.x - c.x) * c.fx + (S.z - c.z) * c.fz < 1) return false;
    this.gaze(S.x + (a.x - S.x) * 0.35, S.y + (a.y - S.y) * 0.35, S.z + (a.z - S.z) * 0.35, dt, 0.9, 0.12, 2.5);
    return true;
  }

  // ---------------------------------------------------------------- noses at the lens
  nosey(c) {
    const ac = this._pups(c, this.tierN([2, 3, 3, 4]), 8, true);
    if (!ac.length) return null;
    note(this.dir.sys, 'A curious sea lion pup');
    ac.forEach((a, k) => { a.t = -1.6 * k; a.wait = 6 + this.rr(0, 1.5); });
    return { actors: ac, zoom: 1.1, tick: this._nosey.bind(this) };
  }
  _nosey(A, c, dt) {
    const sh = this.dir.sys.shape, sy = this.dir.sys.U.uSurfaceY.value, rx = -c.fz, rz = c.fx;
    let busy = false, gx = 0, gy = 0, gz = 0, gw = 0;
    const cvy = A.cy === undefined ? 0 : clamp((c.y - A.cy) / Math.max(dt, 1e-3), -1, 1); A.cy = c.y; // (the craft's own rise and fall)
    for (const a of A.actors) {
      if (a.e.done) continue;
      a.t += dt;
      const lo = a.over(sh, dt, 0.2), sd = a.k % 2 ? 1 : -1, off = A.actors.length > 1 ? sd * (0.55 + 0.35 * (a.k >> 1)) : 0, D = 1.75 + 0.5 * a.L + 0.25 * a.k;
      const px = c.x + c.fx * D + rx * off, pz = c.z + c.fz * D + rz * off, py = clamp(c.y + 0.1 - 0.12 * a.k, lo, sy - 0.5);
      if (a.st === 0) { // in from ahead, slowing as it comes
        busy = true;
        if (a.t < 0) a.seek(dt, px + c.fx * 4 + rx * 2.5 * sd * Math.cos(a.t * 2), py + 0.5, pz + c.fz * 4 + rz * 2.5 * sd * Math.cos(a.t * 2), 1.6);
        else {
          const d = a.to(px, py, pz); a.seek(dt, px + c.fx * 0.8, py, pz + c.fz * 0.8, clamp(d * 1.1, 0.6, 2.8) + c.speed * 0.6);
          if (d < 0.75 || a.t > 9) { a.st = 1; a.t = 0; a.vx = a.fx * a.v; a.vy = a.fy * a.v; a.vz = a.fz * a.v; a.r1 = this.dir.rng() < 0.75 ? Math.PI * sd : 0; if (!A.on) { A.on = true; this.mark(); } }
        }
      } else if (a.st === 1) { // hanging in front of the lens, sculling, head cocked, then belly up
        busy = true;
        const t = a.t, k = 6, qx = px + rx * 0.14 * Math.sin(t * 1.1 + a.k), qy = py + 0.09 * Math.sin(t * 1.4 + a.k), qz = pz + rz * 0.14 * Math.sin(t * 1.1 + a.k);
        // (a critically damped spring to a place that travels with the craft)
        a.vx += ((qx - a.x) * k - (a.vx - c.vx) * 2 * Math.sqrt(k)) * dt; a.vy += ((qy - a.y) * k - (a.vy - cvy) * 2 * Math.sqrt(k)) * dt; a.vz += ((qz - a.z) * k - (a.vz - c.vz) * 2 * Math.sqrt(k)) * dt;
        a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
        const want = Math.atan2(c.x - a.x, c.z - a.z) + sd * (0.35 + 0.25 * Math.sin(t * 0.9 + a.k)), dp = clamp(wrap(want - a.psi) * 3, -2.6, 2.6);
        a.psi = wrap(a.psi + dp * dt); a.yr = dp * 0.5; a.pr = 0; a.th += (0.12 + 0.1 * Math.sin(t * 0.8) - a.th) * Math.min(1, dt * 3); a.v = 0.4; a.ampK = 0.6; a._f(); a.pose(dt);
        a.roll = a.r1 * smooth((t - 0.9) / 1.3);
        if (t > 2 && t < 3.1 && this.dir.sys.fx) { a.bu = (a.bu || 0) - dt; if (a.bu <= 0) { a.bu = 0.13; this.dir.sys.fx.bubbles(a.x + a.fx * a.L * 0.48, a.y + a.fy * a.L * 0.48, a.z + a.fz * a.L * 0.48, 3, 0.09, 1.0); } }
        if (t > a.wait) { a.st = 2; a.t = 0; a.r0 = a.roll; a.v = 1.2; a.agil = 3; a.acc = 6; a.ampK = 1.4; }
      } else { // off with a flick, unrolling, up and round to its side
        const w = Math.atan2(rx * sd + c.fx * 0.8, rz * sd + c.fz * 0.8);
        a.steer(dt, w, a.t < 1 ? (a.y < sy - 1.2 ? 0.35 : 0) : a.y < lo ? 0.3 : 0, 3.4);
        a.roll = a.r0 + (Math.sign(a.r0 || 1) * (a.r0 ? 6.2832 : 0) - a.r0) * smooth(a.t / 1.1);
        busy = busy || a.t < 2.2;
      }
      if (a.st < 2 || a.t < 0.8) { const f = (a.x - c.x) * c.fx + (a.z - c.z) * c.fz, w = f > 0.5 ? (a.st === 1 ? 3 : 1) / (1 + f) : 0; gx += a.x * w; gy += a.y * w; gz += a.z * w; gw += w; }
    }
    this._apart(A.actors, dt);
    for (const a of A.actors) if (!a.e.done) a.write();
    if (gw) this.gaze(gx / gw, gy / gw, gz / gw, dt, 0.9, 0.4, 2.2); else this.rest();
    return busy && A.t < 40;
  }

  // ---------------------------------------------------------------- follow-the-leader
  parade(c) {
    const ac = this._pups(c, this.tierN([5, 6, 7, 8]), 9);
    if (ac.length < 3) { for (const a of ac) a.e.done = true; return null; }
    note(this.dir.sys, 'Sea lion pups playing follow-the-leader');
    ac[0].agil = 2.2;
    return { actors: ac, S: c.s + 6, H: new Float64Array(HIST * 4), h: 0, nh: 0, tick: this._parade.bind(this) };
  }
  _parade(A, c, dt) {
    const sh = this.dir.sys.shape, sy = this.dir.sys.U.uSurfaceY.value, L = A.actors[0];
    if (L.e.done) return false;
    A.S += c.speed * 0.8 * dt + clamp(c.s + 6 - A.S, 0, 3) * Math.min(1, dt * 1.5);
    if (A.S - c.s > 8) A.S = c.s + 8;
    const out = A.t > 24, w = A.t * 0.95, u = 3.4 * Math.sin(w), f = 1.6 * Math.sin(2 * w + 0.6), X = sh.pathX(A.S), Y = sh.pathY(A.S);
    let gx = 0, gy = 0, gz = 0, n = 0;
    for (const a of A.actors) {
      if (a.e.done) continue;
      a.t += dt; n++;
      const lo = a.over(sh, dt, 0.25);
      if (a === L) {
        if (out) a.seek(dt, a.x + a.side * 9, Math.max(Y, lo), a.z + c.fz * 9, 2.8);
        else a.seek(dt, X - c.fz * u + c.fx * f, clamp(Y + 0.1 + 1.25 * Math.cos(w * 2), lo, sy - 0.45), -A.S + c.fx * u + c.fz * f, 2.7);
        const i = (A.h = (A.h + 1) % HIST) * 4; A.H[i] = a.x; A.H[i + 1] = a.y; A.H[i + 2] = a.z; A.H[i + 3] = A.t; A.nh = Math.min(A.nh + 1, HIST);
      } else { // on the leader's own track, a body's length behind the pup in front
        const T = A.t - 0.52 * a.k; let j = A.h, m = 0;
        while (m < A.nh - 1 && A.H[j * 4 + 3] > T) { j = (j + HIST - 1) % HIST; m++; }
        const i = j * 4, d = a.to(A.H[i], A.H[i + 1], A.H[i + 2]);
        a.seek(dt, A.H[i] + a.fx * 0.5, clamp(A.H[i + 1], lo, sy - 0.45), A.H[i + 2] + a.fz * 0.5, clamp(2.0 + 0.9 * d, 1.6, 4));
      }
      // each rolls as it goes over the crest
      const hi = a.y > Y + 0.75; if (a.rt === undefined) a.rt = 9;
      a.rt += dt; if (hi && a.rt > 2.6) { a.rt = 0; if (a === L) this.mark(); }
      a.roll = a.rt < 1 ? a.side * 6.2832 * smooth(a.rt) : 0;
      if (a.rt < 0.7) this.trail(a.x, a.y, a.z, 0, 0, 0, 1, 0.15);
      gx += a.x; gy += a.y; gz += a.z;
    }
    this._apart(A.actors, dt);
    for (const a of A.actors) if (!a.e.done) a.write();
    if (out) { this.rest(); return A.t < 27.5; }
    this.gaze(0.5 * X + 0.5 * gx / n, 0.5 * Y + 0.5 * gy / n, -0.5 * A.S + 0.5 * gz / n, dt, 0.85, 0.4, 1.8);
    return true;
  }
}
export default (dir) => new Pups(dir);
