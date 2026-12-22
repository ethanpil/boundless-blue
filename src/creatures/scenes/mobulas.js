// The party in Mobula Party (zones/mobulas.js), one act at a time:
//   mobleaps   (day) four to six rays, one after the other, charge at the surface, shoot out of it and fall back flat on
//              their bellies: a ring, a sheet of bubbles, and the ray glides off
//   tornado    a wheel of rays forms ahead of the craft; the craft drifts in under it, high and low rays all round,
//              and slips out again
//   somersault three rays come in side by side and loop backward in front of the lens, white bellies to the light
//   mobriver   the layered school that streams overhead (events.js)
// A ray in the air is simply out of sight: the surface is an opaque sheet. Debug: ?event=mobleaps | tornado | ...
import { Stage, note, clamp, smooth, wrap } from './stage.js';

const PI = Math.PI;

class Mobulas extends Stage {
  constructor(dir) {
    super(dir, { zone: 'mobulas', kinds: ['mobleaps', 'tornado', 'somersault', 'mobriver'],
      bag: ['mobleaps', 'tornado', 'somersault', 'mobleaps', 'mobriver', 'tornado', 'somersault'], first: [4, 7], gap: [5, 12] });
    this.far = 0;
  }
  // others leap all round, further off: seen from below, a slap on the surface and a puff of bubbles
  ambient(c, el) {
    if (this.dir.sys.U.uNight.value > 0.5) return;
    this.far -= el;
    if (this.far > 0) return;
    this.far = this.rr(0.8, 3.2);
    const f = this.rr(13, 30), r = this.rr(-14, 14);
    this.splash(c.x + c.fx * f - c.fz * r, c.z + c.fz * f + c.fx * r, this.rr(-0.6, 0.6), this.rr(-0.6, 0.6), this.rr(1.2, 1.8), 1.0);
  }

  mobleaps(c) {
    if (this.dir.sys.U.uNight.value > 0.5) return null;
    const n = this.fit('mobulaLeap', this.tierN([4, 5, 6, 6]), 2, 3), sh = this.dir.sys.shape, actors = [];
    if (!n) return null;
    const side = this.dir.rng() < 0.5 ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const dx = side * (k % 2 ? 1 : -1) * (1.8 + 0.8 * (k >> 1)), dy = -1.2 + 0.6 * (k % 3), ds = 1.3 * (k % 3), s = c.s + 8 + ds;
      const a = this.hero('mobulaLeap', c, sh.pathX(s) + dx, sh.pathY(s) + dy, s, Math.atan2(c.fx, c.fz) + side * 0.1, c.speed + 0.3, { interest: 1.5 });
      if (!a) break;
      a.k = k; a.dx = dx; a.dy = dy; a.ds = ds; a.agil = 1.6; a.acc = 6; a.dec = 3; a.mp = 1.3; a.side = Math.sign(dx);
      actors.push(a);
    }
    if (!actors.length) return null;
    this.cam.pmax = 0.8; this.cam.gaze = false; this.cam.alt = 2.4; // (the craft comes up toward them)
    note(this.dir.sys, 'Devil rays leaping');
    return { actors, S: c.s + 8, vb: c.speed, next: 1.2, leaps: 0, max: actors.length * 3 + 2, spin: 0, flop: true, pace: [0.8, 1.5], fd: 5.6, gy: 3.3, run: 3.6, lead: 3.8, zoom: 1.4, tick: this.leaps.bind(this) };
  }

  // ---------------------------------------------------------------- the wheel
  tornado(c) {
    const T = this.tierN([64, 80, 100, 130]), n = this.fit('mobulaMill', T, 20, 2), sh = this.dir.sys.shape;
    if (!n) return null;
    const s = c.s + 19, x = sh.pathX(s), y = Math.max(c.y - 0.3, -7);
    const e = this.group('mobulaMill', c, x, y, s, n, { kind: 'mill', ringMin: 1.9, spacing: 0.95, interest: 1.4, readLat: 80 });
    if (!e) return null;
    const SL = e.SL; // a tall, open wheel: from a little below the craft up to just under the surface
    for (let i = 0; i < e.n; i++) SL[i * 4 + 2] = clamp(SL[i * 4 + 2] * 0.45, -2.6, 3.4);
    this.cam.pmax = 0.85;
    note(this.dir.sys, 'Devil rays wheeling');
    return { e, S: s, v: 0.4, hold: 0, zoom: 1, tick: this._wheel.bind(this), end: () => { e.hunted = false; } };
  }
  _wheel(A, c, dt) {
    const e = A.e, sh = this.dir.sys.shape, O = e.plan.orbit;
    if (e.done || e.dying || A.t > 48) return false;
    const ahead = A.S - c.s;
    if (!A.hold && ahead < 7.5) { A.hold = 1; A.h0 = A.t; this.mark(); }
    // it waits for the craft, travels with it for a while with the craft in its eye, then falls behind
    const h = A.hold ? A.t - A.h0 : 0, vT = !A.hold ? 0.5 : h < 15 ? c.speed + clamp(((h < 9 ? 5.6 : 3.6) - ahead) * 0.5, -0.8, 0.8) : 0.25;
    A.v += (vT - A.v) * Math.min(1, dt * 0.9); A.S += A.v * dt;
    O.x = sh.pathX(A.S); O.s = A.S; O.y = Math.max(sh.pathY(A.S) + 0.9, -6);
    if (A.hold && ahead < -7) return false;
    // the camera looks into the wheel, tilts up as it comes in under it, and swings gently round with it
    const f = Math.max(4, ahead), sw = Math.sin(h * 0.32) * 1.8;
    this.gaze(c.x + c.fx * f - c.fz * sw, O.y + 0.4 + 1.6 * smooth((h - 6) / 6), c.z + c.fz * f + c.fx * sw, dt, 0.8 * smooth(A.t / 2), 0.55, 1.5);
    return true;
  }

  // ---------------------------------------------------------------- somersaults
  somersault(c) {
    const n = this.fit('mobulaLeap', this.tierN([3, 3, 4, 4]), 2, 3), sh = this.dir.sys.shape, actors = [];
    if (!n) return null;
    for (let k = 0; k < n; k++) {
      const o = k - (n - 1) / 2, s = c.s + 17 + Math.abs(o) * 1.4;
      const a = this.hero('mobulaLeap', c, sh.pathX(s) + o * 2.2, sh.pathY(s) - 0.7, s, Math.atan2(-c.fx, -c.fz), 1.6, { interest: 1.45 });
      if (!a) break;
      a.o = o; a.k = k; a.agil = 1.6; a.acc = 2; a.side = o < 0 ? -1 : 1; a.ph = 0;
      actors.push(a);
    }
    if (actors.length < 2) { for (const a of actors) a.e.done = true; return null; }
    note(this.dir.sys, 'Devil rays somersaulting');
    this.cam.pmax = 0.7;
    return { actors, S: c.s + 17, zoom: 1.3, tick: this._loops.bind(this) };
  }
  _loops(A, c, dt) {
    const sh = this.dir.sys.shape;
    if (A.t > 45) return false;
    let busy = false, mx = 0, my = 0, mz = 0, m = 0;
    for (const a of A.actors) {
      if (a.e.done) continue;
      a.t += dt;
      // the spot it loops at travels ahead of the lens
      const sp = c.s + 4.2 + Math.abs(a.o) * 0.5, tx = sh.pathX(sp) + a.o * 1.6, ty = sh.pathY(sp) - 0.95, tz = -sp;
      if (a.st < 2) busy = true; // (the act lasts until every ray is out of its loops)
      if (a.st === 0) {
        const d = a.to(tx, ty, tz);
        a.seek(dt, tx, ty, tz, clamp(d * 0.6, 1.0, 2.2));
        if (d < 1.4 || a.t > 9) { a.st = 1; a.t = 0; a.ph = a.th; a.w = 1; this.mark(); }
      } else if (a.st === 1) { // backward loops: the pitch runs on through the vertical, the way it swims bends into a circle
        const w = 1.75, v = 1.35, th = a.ph + w * a.t * smooth(a.t / 0.6);
        a.th = th; a.v = v; a.yr = 0; a.pr = 0; a._f(); a.pose(dt); a.bank = 0; a.roll = Math.cos(th) < 0 ? PI : 0;
        const k = Math.min(1, dt * 0.7); // (carried along ahead of the lens, and drawn back to its spot)
        a.x += a.fx * v * dt + (tx - a.x) * k * 0.6; a.y += a.fy * v * dt + (ty + 0.75 - a.y) * k * 0.5; a.z += a.fz * v * dt - c.speed * dt * 1.0 + (tz - a.z) * k * 0.6;
        if (th > PI * 2 * 4 - 0.05 + 0.4 * a.k) { a.st = 2; a.t = 0; a.th = wrap(th); a.roll = 0; a.hx = Math.atan2(c.fx, c.fz) + a.side * 0.9; }
      } else { // up and away to its own side
        a.steer(dt, a.hx, 0.45 * (1 - smooth(a.t / 3)), 2.4);
        if (a.t < 4.5) busy = true;
      }
      a.write();
      mx += a.x; my += a.y; mz += a.z; m++;
    }
    if (!m || !busy) return false;
    this.gaze(mx / m, my / m + 0.1, mz / m, dt, 0.8, 0.5, 2.5);
    return true;
  }

  // (never the opening act: the school starts far ahead)
  mobriver() { return (this.zt > 35 || !this.zt || this.dir.ev && this.dir.ev.force) && this.dir.sys.U.uNight.value < 0.5 && this.dir.triggerEvent('devilrays') ? { tick: (A) => A.t < 26 } : null; }
}
export default (dir) => new Mobulas(dir);
