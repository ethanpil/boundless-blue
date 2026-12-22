// The parade in Parrotfish Parade (zones/parrotreef.js), one act at a time, by day:
//   crunch    a handful of bumpheads come in, each picks a coral head beside the route, and they bite: a nod, a puff of
//             coral dust, crumbs. Then they file off across the bow, trailing white sand behind them
//   headbutt  two big males square up in front of the lens, charge, and ram their foreheads together
//   tangswarm surgeonfish pour across the route in two waves
// Debug: ?event=crunch | headbutt | tangswarm
import { Stage, note, clamp, smooth, wrap } from './stage.js';
import { FXK } from '../fx.js';

const DUST = [0.86, 0.82, 0.72], SAND = [0.95, 0.92, 0.84];

class ParrotReef extends Stage {
  constructor(dir) {
    super(dir, { zone: 'parrotreef', kinds: ['crunch', 'headbutt', 'tangswarm'], bag: ['crunch', 'tangswarm', 'headbutt', 'crunch', 'tangswarm'], first: [4, 7], gap: [6, 14], day: true });
  }
  crumbs(x, y, z, n, big = 1) {
    const f = this.dir.sys.fx;
    if (f) for (let i = 0; i < n; i++) { const s = (0.008 + 0.014 * f.rnd()) * big; f.emit(FXK.SCRAP, x, y, z, (f.rnd() - 0.5) * 0.8, 0.1 + f.rnd() * 0.5, (f.rnd() - 0.5) * 0.8, s, s, 1.2 + f.rnd() * 1.4, 0.8, 0.74, 0.62, 1, 1.6, -0.35); }
  }

  // ---------------------------------------------------------------- biting coral
  crunch(c) {
    const n = this.fit('bumphead', this.tierN([3, 4, 5, 6]), 2, 3), sh = this.dir.sys.shape, r = this.dir.rng, actors = [];
    if (!n) return null;
    const side = r() < 0.5 ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const s = c.s + 16 + 1.7 * k, x = sh.pathX(s) + side * (2.5 + 1.1 * (k % 3));
      const a = this.hero('bumphead', c, x, sh.pathY(s) - 0.4 + 0.35 * (k % 2), s, Math.atan2(-c.fx, -c.fz) - side * 0.3, 1.2, { interest: 1.4 });
      if (!a) break;
      a.k = k; a.agil = 1.7; a.acc = 1.6; a.dec = 2.2; a.mp = 0.8; a.side = -side; a.dx = side * (1.7 + 0.95 * (k % 3)); a.ds = 9.5 + 1.7 * k; a.bites = 0; a.max = 4 + (k % 3);
      actors.push(a);
    }
    if (!actors.length) return null;
    this.cam.brake = true; // (the coral they bite stays where it is: the craft has to stop for it)
    note(this.dir.sys, 'Bumphead parrotfish crunching coral');
    return { actors, side, focus: 0, ft: 0, zoom: 1.25, tick: this._crunch.bind(this) };
  }
  // the best thing to bite near (x, s): the highest coral the mouth can reach, else the bare rock. A.px, py, pz
  _spot(a, c, x0, s0, taken) {
    const sh = this.dir.sys.shape, e = a.e, r = this.dir.rng;
    let best = -1e9;
    for (let k = 0; k < 14; k++) {
      const s = s0 + (r() - 0.5) * 3.4, x = x0 + (r() - 0.5) * 2.4, z = -s, fl = sh.floorAt(x, s);
      const top = e.obs && e.obs.length ? Math.max(fl, e._obsTop(x, c.y + 1, z - e.anchorZ, 0.05, e._obsList(x, z - e.anchorZ))) : fl;
      if (top > c.y + 0.5 || Math.abs(x - sh.pathX(s)) < 1.2) continue;
      let sc = Math.min(top - fl, 1.6) - 0.15 * Math.hypot(x - x0, s - s0);
      for (const b of taken) if (b !== a && b.st > 0 && Math.hypot(b.px - x, b.pz - z) < 1.3) sc -= 3;
      if (sc > best) { best = sc; a.px = x; a.py = top; a.pz = z; }
    }
    return best > -1e8;
  }
  _crunch(A, c, dt) {
    const sh = this.dir.sys.shape, L = A.actors;
    if (A.t > 48) return false;
    let busy = false, near = null, nd = 1e9;
    for (const a of L) {
      if (a.e.done) continue;
      a.t += dt; a.ampK = 1;
      const lo = a.over(sh, dt, 0.1);
      if (a.st === 0) { // comes in over the reef, and picks its coral when it is close
        busy = true;
        const s = c.s + a.ds, x = sh.pathX(s) + a.dx;
        a.seek(dt, x, Math.max(sh.pathY(s) - 0.9, lo), -s, 1.5);
        if ((a.t > 1.2 && a.to(x, a.y, -s) < 3.5) || a.t > 3.5) if (this._spot(a, c, x, s + 1.2, L)) { a.st = 1; a.t = 0; }
      } else if (a.st === 1) { // down to it, slowing, the mouth on the coral
        busy = true;
        const psi = Math.atan2(a.px - a.x, a.pz - a.z), th = -0.5, h = a.L * 0.47, tx = a.px - Math.sin(psi) * Math.cos(th) * h, tz = a.pz - Math.cos(psi) * Math.cos(th) * h, ty = a.py + 0.05 - Math.sin(th) * h;
        const d = a.to(tx, ty, tz);
        a.steer(dt, psi, d > 1.1 ? Math.atan2(Math.max(ty, lo * 0.5 + ty * 0.5) - a.y, d) : th, clamp(d * 1.1, 0.25, 1.7));
        // (the last half metre is eased onto the spot: the turning circle of the body does not reach every knob)
        if (d < 0.9) { const k = Math.min(1, dt * 2.4); a.x += (tx - a.x) * k; a.y += (ty - a.y) * k; a.z += (tz - a.z) * k; }
        if (d < 0.14) { a.st = 2; a.t = 0; a.q = 0.35; a.bx = tx; a.by = ty; a.bz = tz; a.v = 0.2; }
        else if (a.t > 6) { a.st = 3; a.t = 0; }
      } else if (a.st === 2) { // bite, rock back, bite
        busy = true;
        a.q -= dt;
        const u = clamp(1 - a.q / 1.15, 0, 1), jab = smooth(u / 0.35) * (1 - smooth((u - 0.35) / 0.5));
        a.th += (-0.42 - 0.3 * jab - a.th) * Math.min(1, dt * 9); a.pr = 0; a.yr = 0.25 * Math.sin(a.t * 2.1 + a.k); a.v = 0.35; a.ampK = 0.5 + 1.1 * jab; a._f();
        const k = 0.17 * jab - 0.09; a.x = a.bx + a.fx * k; a.y = a.by + 0.04 * (1 - jab); a.z = a.bz + a.fz * k; a.pose(dt);
        if (u > 0.36 && !a.hit) {
          a.hit = true; a.bites++;
          const mx = a.x + a.fx * a.L * 0.47, my = a.y + a.fy * a.L * 0.47, mz = a.z + a.fz * a.L * 0.47;
          this.cloud(mx, my, mz, 0.42, 4, DUST, 3.2, 0.5, 0.1); this.crumbs(mx, my, mz, 9); this.mark();
        }
        if (a.q <= 0) { a.q = 1.15; a.hit = false; if (a.bites >= a.max || -a.z < c.s + 0.4) { a.st = 3; a.t = 0; a.q = 0; } }
      } else { // up and off across the bow, sand streaming from it
        const s = c.s + 9, x = sh.pathX(s) + a.side * 7;
        if (a.t < 5.5) busy = true;
        a.seek(dt, x, Math.max(sh.pathY(s) - 0.2 + 0.3 * a.k, lo), -s - 3, 1.9);
        a.q += dt;
        if (a.t > 0.8 && a.t < 3.6 && a.q > 0.16) {
          a.q = 0;
          const h = a.L * 0.3; this.cloud(a.x - a.fx * h, a.y - 0.12, a.z - a.fz * h, 0.3, 1, SAND, 5, 0.45, -0.12);
        }
      }
      a.write();
      const d = a.to(c.x, c.y, c.z) + (a.st === 2 ? -4 : 0);
      if (d < nd && (a.x - c.x) * c.fx + (a.z - c.z) * c.fz > 1.5) { nd = d; near = a; }
    }
    A.ft -= dt;
    if (near && (A.ft <= 0 || !A.focus || A.focus.e.done || (A.focus.x - c.x) * c.fx + (A.focus.z - c.z) * c.fz < 1.5)) { A.focus = near; A.ft = 4; }
    if (A.focus && near) this.gaze(A.focus.x, A.focus.y, A.focus.z, dt, 0.85, A.focus.st === 3 ? 0.5 : 0.22, 1.6); else this.rest();
    return busy;
  }

  // ---------------------------------------------------------------- head to head
  headbutt(c) {
    if (this.fit('bumphead', 2, 2, 2) < 2) return null;
    const sh = this.dir.sys.shape, actors = [], s = c.s + 9;
    for (const q of [-1, 1]) {
      const a = this.hero('bumphead', c, sh.pathX(s) + q * 5, sh.pathY(s) - 0.5, s, Math.atan2(-q, 0), 1.2, { interest: 1.5 });
      if (!a) break;
      a.side = q; a.agil = 2.4; a.acc = 3.4; a.dec = 3; actors.push(a);
    }
    if (actors.length < 2) { for (const a of actors) a.e.done = true; return null; }
    note(this.dir.sys, 'Bumphead parrotfish ramming heads');
    return { actors, S: c.s + 8, hits: 0, st: 0, w: 0, zoom: 1.35, tick: this._butt.bind(this) };
  }
  _butt(A, c, dt) {
    const sh = this.dir.sys.shape, [a, b] = A.actors;
    if (a.e.done || b.e.done || A.t > 34) return false;
    A.S += (c.speed + clamp((c.s + 5.6 - A.S) * 0.5, -1, 1.2)) * dt; A.w += dt;
    const X = sh.pathX(A.S), Y = Math.max(sh.pathY(A.S) - 0.35, a.over(sh, dt, 0.25), b.over(sh, dt, 0.25)), Z = -A.S, half = (a.L + b.L) * 0.24;
    let ready = 0;
    for (const o of A.actors) {
      const q = o.side; o.ampK = 1;
      if (A.st === 0) { // take their distance, and face each other
        const tx = X + q * 2.35, d = o.to(tx, Y, Z);
        if (!o.st && d > 0.8) o.seek(dt, tx, Y, Z, clamp(d, 0.6, 2.2));
        else { o.st = 1; o.steer(dt, Math.atan2(-q, 0), 0, 0.12); const k = Math.min(1, dt * 1.5); o.x += (tx - o.x) * k; o.y += (Y - o.y) * k; o.z += (Z - o.z) * k; if (Math.abs(wrap(Math.atan2(-q, 0) - o.psi)) < 0.2) ready++; }
      } else if (A.st === 1) { // the charge
        o.ampK = 1.7;
        o.steer(dt, Math.atan2(-q, 0), clamp((Y - o.y) * 0.8, -0.3, 0.3), 4.2);
        const k = Math.min(1, dt * 3); o.y += (Y - o.y) * k; o.z += (Z - o.z) * k; // (dead in line)
      } else if (A.st === 2) { // thrown back, shaken
        const k = Math.exp(-A.w * 2.4);
        o.v = 0.3; o.ampK = 0.6; o.yr = 1.6 * k * Math.sin(A.w * 17) * q; o.th = 0.28 * k * Math.sin(A.w * 11); o._f(); o.pose(dt);
        o.x += q * 1.9 * k * dt; o.z -= c.speed * 0.5 * dt; o.y += (Y - o.y) * Math.min(1, dt);
      } else { // apart and away
        o.steer(dt, Math.atan2(c.fx * 0.7 + q * 0.7, c.fz), 0.12, 1.8);
      }
    }
    if (A.st === 0 && (ready === 2 || A.w > 9)) { A.st = 1; A.w = 0; a.v = b.v = 0.8; }
    else if (A.st === 1 && (Math.abs(a.x - b.x) < half * 2 - 0.02 || A.w > 3)) {
      A.st = 2; A.w = 0; A.hits++; this.mark();
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 + 0.1, mz = (a.z + b.z) / 2, over = half * 2 - Math.abs(a.x - b.x);
      a.x += a.side * over / 2; b.x += b.side * over / 2;
      a.e.event = { type: 'strike', t: 0 };
      this.cloud(mx, my, mz, 0.35, 3, SAND, 1.4, 0.35, 0.1); this.crumbs(mx, my, mz, 12, 0.6); this.trail(mx, my, mz, 0, 0.5, 0, 14, 0.25);
    } else if (A.st === 2 && A.w > 1.5) { a.e.event = null; a.st = b.st = 0; A.st = A.hits < 3 ? 0 : 3; A.w = 0; }
    else if (A.st === 3 && A.w > 3.5) return false;
    a.write(); b.write();
    this.gaze((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, dt, 0.9, 0.5, 3);
    return true;
  }

  // ---------------------------------------------------------------- surgeonfish swarms
  tangswarm(c) {
    const dir = this.dir, sh = dir.sys.shape, r = dir.rng, side = r() < 0.5 ? 1 : -1, es = [];
    for (const key of r() < 0.5 ? ['ppPowder', 'ppConvict'] : ['ppConvict', 'ppPowder']) {
      const n = this.fit(key, this.tierN([44, 60, 80, 110]), 24, 1);
      if (!n) break;
      const k = es.length, s = c.s + 11 + 3 * k, lat = side * (k ? -1 : 1) * (11 + 4 * k), x = sh.pathX(s) + lat, y = sh.pathY(s) - 0.9 + 0.8 * k;
      const e = dir.spawnAt(key, { type: 'act', x, y, s, r: 4 }, { kind: 'school', route: 'cross', formation: 'ribbon', zone: 'mid', n, s0: s, l0: lat, h0: y - sh.pathY(s), vs: c.speed * 0.75, vl: -Math.sign(lat) * 1.15, spacing: 0.8, noSeek: true, fadeIn: true, interest: 1.2 });
      if (e) es.push(e);
    }
    if (!es.length) return null;
    note(dir.sys, 'Surgeonfish swarming over the reef');
    this.mark();
    return { es, tick: this._swarm.bind(this) };
  }
  _swarm(A, c, dt) {
    let x = 0, y = 0, z = 0, w = 0;
    for (const e of A.es) {
      if (e.done || e.dying) continue;
      const b = e.bounds, gz = e.anchorZ + b.z, f = (b.x - c.x) * c.fx + (gz - c.z) * c.fz;
      if (f < 2) continue;
      const k = 1 / (4 + Math.hypot(b.x - c.x, gz - c.z)); x += b.x * k; y += b.y * k; z += gz * k; w += k;
    }
    if (!w || A.t > 20) return false;
    this.gaze(x / w, y / w, z / w, dt, 0.7, 0.6, 1.5);
    return true;
  }
}
export default (dir) => new ParrotReef(dir);
