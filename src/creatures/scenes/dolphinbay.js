// The dolphins' games in the Dolphin Playground (zones/dolphinbay.js), one at a time, day and night alike:
//   spinleap    three to five dolphins cruise ahead; one after the other charges at the surface, spinning faster and
//               faster, leaves the water, and falls back in with a splash and a trail of bubbles
//   helix       two or three swim a spiral round each other, belly to belly, across the bow
//   bubblering  one stops in front of the lens, blows bubble rings and chases them past the camera
//   race        a pod rides ahead of the craft (the escort of scenes/react.js)
// The water surface is an opaque sheet, so an animal in the air is simply out of sight for its second and a bit.
// Debug: ?event=spinleap | helix | bubblering | race
import { Stage, note, clamp, smooth, wrap, TAU } from './stage.js';

class DolphinBay extends Stage {
  constructor(dir) { super(dir, { zone: 'dolphinbay', kinds: ['spinleap', 'helix', 'bubblering', 'race'], bag: ['spinleap', 'spinleap', 'helix', 'bubblering', 'race', 'spinleap'], first: [5, 8], gap: [5, 13] }); }

  // ---------------------------------------------------------------- spinning leaps
  spinleap(c) {
    const n = this.fit('spinner', this.tierN([3, 4, 5, 5]), 2, 3), sh = this.dir.sys.shape, r = this.dir.rng;
    if (!n) return null;
    const side = r() < 0.5 ? 1 : -1, actors = [];
    for (let k = 0; k < n; k++) {
      const s = c.s + 9 + 1.7 * (k % 3), x = sh.pathX(s) + side * ((k % 2 ? 1 : -1) * (2.4 + 0.9 * (k >> 1))), y = sh.pathY(s) - 1.3 + 0.7 * (k % 3);
      const a = this.hero('spinner', c, x, y, s, Math.atan2(c.fx, c.fz) + side * 0.12, c.speed + 0.4, { interest: 1.5 });
      if (!a) break;
      a.k = k; a.dx = side * ((k % 2 ? 1 : -1) * (2.4 + 0.9 * (k >> 1))); a.dy = -1.3 + 0.7 * (k % 3); a.ds = 1.7 * (k % 3); a.agil = 1.6; a.acc = 5; a.dec = 3; a.mp = 1.25; a.side = side;
      actors.push(a);
    }
    if (!actors.length) return null;
    const cam = this.cam; cam.pmax = 0.8; cam.gaze = false; cam.alt = 1.2;
    note(this.dir.sys, 'Spinner dolphins leaping');
    return { actors, S: c.s + 9, vb: c.speed, next: 1.6, leaps: 0, max: actors.length * 2 + 1, spin: 11, pace: [2.4, 3.6], zoom: 1.35, tick: this.leaps.bind(this) };
  }

  // ---------------------------------------------------------------- a spiral across the bow
  helix(c) {
    const n = this.fit('spinner', this.tierN([2, 3, 3, 3]), 2, 3), sh = this.dir.sys.shape, r = this.dir.rng;
    if (!n) return null;
    const side = r() < 0.5 ? 1 : -1, A = { actors: [], n, side, S: c.s + 11, ph: r() * TAU, up: 0, W: 1.7, R: 0.95, zoom: 1.25, tick: this._helix.bind(this) };
    this._axis(A, 0, sh);
    A.up = clamp(sh.floorAt(A.ax, A.S) + 2.6 - A.ay, 0, 3); this._axis(A, 0, sh);
    for (let k = 0; k < n; k++) {
      const a = this.hero('spinner', c, A.ax, A.ay, A.S, Math.atan2(-side, -1), 3, { interest: 1.45 });
      if (!a) break;
      a.k = k; a.side = -side; A.actors.push(a);
    }
    if (A.actors.length < 2) { for (const a of A.actors) a.e.done = true; return null; }
    A.v0 = c.speed;
    note(this.dir.sys, 'Spinner dolphins spiralling round each other');
    this.mark();
    return A;
  }
  _axis(A, t, sh) { // from one side, across the bow 5-6 m ahead, up and away on the other
    const u = t / 15;
    A.ax = sh.pathX(A.S) + A.side * (8 - 16 * u); A.ay = sh.pathY(A.S) - 0.9 + 2.2 * smooth((u - 0.35) / 0.65) + (A.up || 0); A.az = -A.S;
  }
  _helix(A, c, dt) {
    const sys = this.dir.sys, sh = sys.shape, u = A.t / 15;
    if (u > 1) return false;
    A.v0 += (c.speed - A.v0) * Math.min(1, dt * 2);
    const x0 = A.ax, y0 = A.ay, z0 = A.az;
    A.S += (A.v0 + clamp((c.s + 4.6 + 4 * Math.abs(u - 0.5) - A.S) * 0.5, -1.4, 1.6)) * dt;
    // the whole spiral rises over coral heads and sand waves (the highest ground under any of them, just ahead)
    let need = -1e9;
    for (const a of A.actors) need = Math.max(need, a.over(sh, dt, 0.25));
    const R0 = A.R * (1 + 0.6 * smooth((u - 0.8) / 0.2) + 1.2 * (1 - smooth(u / 0.15)));
    A.up += clamp(clamp(need + R0 - (A.ay - A.up), 0, 4) - A.up, -0.7 * dt, 2.2 * dt);
    this._axis(A, A.t, sh);
    const vx = (A.ax - x0) / dt, vy = (A.ay - y0) / dt, vz = (A.az - z0) / dt, l = Math.hypot(vx, vy, vz) || 1;
    if (A.t <= dt * 1.5) { A.dx = vx / l; A.dy = vy / l; A.dz = vz / l; }
    const k = Math.min(1, dt * 2); A.dx += (vx / l - A.dx) * k; A.dy += (vy / l - A.dy) * k; A.dz += (vz / l - A.dz) * k;
    const h = Math.hypot(A.dx, A.dz) || 1, rx = -A.dz / h, rz = A.dx / h; // (right of the axis; up is close to vertical)
    A.ph += A.W * dt * (1 + 0.25 * Math.sin(A.t * 0.7));
    const R = R0;
    for (const a of A.actors) {
      if (a.e.done) return false;
      const p = A.ph + a.k * TAU / A.actors.length, cp = Math.cos(p), sp = Math.sin(p);
      const x = A.ax + rx * cp * R, y = Math.min(A.ay + sp * R, -0.9), z = A.az + rz * cp * R;
      const w = A.W * R, hx = A.dx * l - rx * sp * w, hy = A.dy * l + cp * w, hz = A.dz * l - rz * sp * w;
      const psi = Math.atan2(hx, hz), th = Math.atan2(hy, Math.hypot(hx, hz));
      a.yr = A.t < 0.1 ? 0 : clamp(wrap(psi - a.psi) / dt, -2, 2); a.pr = A.t < 0.1 ? 0 : clamp((th - a.th) / dt, -2, 2);
      a.psi = psi; a.th = th; a.x = x; a.y = y; a.z = z; a.v = Math.hypot(hx, hy, hz); a._f(); a.pose(dt);
      a.bank = 0; a.roll = wrap(-(p + Math.PI / 2) * 1 + Math.PI); // bellies turned toward the axis
      a.write();
    }
    this.gaze(A.ax, A.ay, A.az, dt, 0.85 * smooth(A.t / 1.5), 0.5, 3);
    return true;
  }

  // ---------------------------------------------------------------- bubble rings
  bubblering(c) {
    if (!this.fit('spinner', 1, 1, 1)) return null;
    const sh = this.dir.sys.shape, side = this.dir.rng() < 0.5 ? 1 : -1, s = c.s + 13, x = sh.pathX(s) + side * 6;
    const a = this.hero('spinner', c, x, sh.pathY(s) - 0.6, s, Math.atan2(-side, 0.6), 2.4, { interest: 1.5 });
    if (!a) return null;
    a.side = -side; a.agil = 2; a.acc = 3; a.dec = 3;
    note(this.dir.sys, 'A dolphin blowing bubble rings');
    return { actors: [a], S: c.s + 7, rings: 0, rt: 0, side, zoom: 1.3, tick: this._rings.bind(this) };
  }
  _rings(A, c, dt) {
    const a = A.actors[0], sys = this.dir.sys, sh = sys.shape;
    if (a.e.done || A.t > 26) return false;
    a.t += dt;
    if (a.st < 2) A.S += (c.speed + clamp((c.s + 4 - A.S) * 0.6, -1, 1.5)) * dt;
    const x = sh.pathX(A.S) + A.side * 0.9, y = sh.pathY(A.S) - 0.15, z = -A.S;
    if (a.st === 0) { // comes in and turns to face the lens
      a.seek(dt, x, y, z, clamp(a.to(x, y, z) * 0.9, 0.7, 3.4));
      if (a.to(x, y, z) < 1.1 || a.t > 9) { a.st = 1; a.t = 0; A.rt = 1.0; }
    } else if (a.st === 1) { // hanging almost still, nose toward the lens, sculling; a ring every second and a half
      const psi = Math.atan2(c.x - a.x, c.z - a.z);
      a.yr = clamp(wrap(psi - a.psi) * 1.6, -1.3, 1.3); a.psi = wrap(a.psi + a.yr * dt);
      a.pr = clamp((0.12 + 0.05 * Math.sin(A.t * 1.3) - a.th) * 2, -0.6, 0.6); a.th += a.pr * dt;
      const k = Math.min(1, dt * 1.6); // (it keeps the craft's way on, backing off ahead of it as they do at a bow)
      a.x += (x - a.x) * k; a.y += (y - a.y) * k; a.z += (z - a.z) * k; a.v = 0.5; a.ampK = 0.7; a._f(); a.pose(dt);
      A.rt -= dt;
      if (A.rt <= 0 && Math.abs(wrap(psi - a.psi)) < 0.7) {
        A.rt = 1.5; A.rings++;
        const L = a.L * 0.55, f = sys.fx;
        if (f) f.ring(a.x + a.fx * L, a.y + a.fy * L + 0.12, a.z + a.fz * L, a.fx * 0.4, 0.8, a.fz * 0.4);
        this.trail(a.x + a.fx * L, a.y + 0.1, a.z + a.fz * L, 0, 0.6, 0, 3, 0.1);
        a.e.event = { type: 'splash', t: 0 }; this.mark();
        A.rx = a.x + a.fx * (L + 0.4); A.ry = a.y + 0.7; A.rz = a.z + a.fz * (L + 0.4);
      }
      if (A.rings >= 4 && A.rt < 0.7) { a.st = 2; a.t = 0; a.ampK = 1; a.e.event = null; a.v = 1; a.agil = 3; }
    } else { // up through its own rings, over the lens and away
      a.roll += dt * 3.2 * smooth(a.t / 0.7) * (1 - smooth((a.t - 1.9) / 0.8));
      a.seek(dt, c.x + a.side * 2.2, Math.min(c.y + 1.9, -1), c.z + 6, 4);
      if (a.t > 3.4 || a.z > c.z + 3) return false;
    }
    a.write();
    this.gaze(a.x, a.y + 0.2, a.z, dt, 0.85, a.st === 1 ? 0.55 : 0.6, 3);
    return true;
  }

  // ---------------------------------------------------------------- a pod at the bow
  race() {
    if (this.dir.sys.U.uNight.value > 0.3 || this.dir.sys.U.uLamp.value > 0.2) return null; // (never in the lamps)
    const sc = (this.dir.scenes || []).find((x) => x.kinds.includes('escort'));
    return sc && sc.trigger('escort') ? { tick: (A) => A.t < 24 } : null;
  }
}
export default (dir) => new DolphinBay(dir);
