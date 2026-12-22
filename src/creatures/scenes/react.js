// The sea reacts to the craft: animals that notice it.
//   worms    the camera leans in on a worm bommie (props/x_worms.js, POI 'worm-bommie') so the wave of Christmas tree
//            worms pulling into their tubes happens in the middle of the frame
//   sealion  one sea lion leaves its group, comes to the lens, hangs there turning upside down, blows a burst of
//            bubbles and darts off in a loop
//   escort   a dolphin pod comes up from behind, rides beside and just ahead of the craft at its speed, trading
//            places (one right in front of the lens), then peels away together
// (See index.js for what a scene module provides.) Debug: ?event=worms|sealion|escort.
//
// The sea lion is posed through Encounter.HOLD (member 0 only, as the whale fall's feeding sharks are): its own
// steering keeps way on and the camera bubble pushes it off the lens, so it could not hang 1.5 m from the glass.
// Its path is steered here in the craft's frame (right, up, ahead), so the station holds while the craft moves and
// turns. The dolphins swim themselves: the scene only writes their stations into the 'bow' event every frame
// (Encounter._slotTarget) and the 'bow' route keeps the group's leader on the craft. While they escort, the pod's lens
// bubble (hardR) and camera-avoidance range (alertR) are made small, and put back when it ends.
import { camRequest, easeCam, camBusy } from './index.js';
import { TABLES, dielW } from '../director.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const DOLPHINS = ['commonDolphin', 'bottlenose', 'spinner'];
// escort stations in the craft's frame [right, up, ahead], in the order the dolphins move through them: wide left,
// left shoulder, the bow rider right in front of the lens, right shoulder, wide right (and across the bow, further out)
const SLOTS = [[-4.6, 0.5, 7.5], [-2.5, 0.15, 3.4], [0, -0.5, 3.7], [2.5, -0.1, 3.1], [4.6, -0.35, 7.1]];
const BOW = 2, ESC_R = 1.9; // the lens bubble (Encounter.hardR) while they escort: a body's centre stays about 2.3 m off the lens
// the sea lion's way out, in the same frame (x mirrored by its side; ahead is measured from its station)
const DART = [[2.2, 1.0, 1.5], [0.8, 1.5, 5.5], [-2.6, 0.3, 11]]; // (inside the flight tube's clear 3.5 m all the way)

export default function scene(dir) {
  const sys = dir.sys, cam = camRequest(), rnd = () => dir.rng();
  // the craft: position (global), velocity (differenced, smoothed), heading f and right r (horizontal)
  const K = { ok: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  const W = { on: false, x: 0, y: 0, s: 0, t: 0, scan: 0, next: 25, q: [] };
  const L = { e: null, st: 0, t: 0, H: new Float64Array(14), side: 1, // (doubles: the pose is global, and at a route distance of 6e5 m a float32 steps by 6 cm)
    wp: 0, Dc: 2.5, burst: 0, next: 70, tick: 0,
    px: 0, py: 0, pf: 0, vx: 0, vy: 0, vf: 0, hx: 0, hy: 0, hf: -1, bank: 0 };
  const D = { e: null, t: 0, on: 0, dur: 20, shift: 0, shiftT: 0, marked: false, next: 90, tick: 0, bow: -1, alert: 0, hard: 0, r: null, q: new Float32Array(36) };

  const zone = (c) => sys.seq.weights(c.s)[0];
  const tableW = (z, key) => { const T = TABLES[z]; if (T && T.list) for (const e of T.list) if (e[0] === key) return e[1]; return 0; };
  const others = () => camBusy(dir, cam, 0.05); // a signature moment or another scene module has the camera
  const idle = () => !W.on && !L.e && !D.e;
  const lamps = () => sys.U && sys.U.uLamp ? sys.U.uLamp.value : 0;
  // craft frame <-> global (z global; an encounter's own z is relative to its anchorZ)
  const relX = (c, x, z) => (x - c.x) * -c.fz + (z - c.z) * c.fx;
  const relF = (c, x, z) => (x - c.x) * c.fx + (z - c.z) * c.fz;
  const gx = (c, rx, rf) => c.x - c.fz * rx + c.fx * rf;
  const gz = (c, rx, rf) => c.z + c.fx * rx + c.fz * rf;

  // ------------------------------------------------------------------ worms: lean in on a worm bommie
  function worms(c, dt) {
    if (W.on) {
      const ahead = W.s - c.s;
      W.t += dt;
      if (ahead < 2.2 || ahead > 44 || W.t > 40 || others()) { W.on = false; W.next = dir.clock + (90 + rnd() * 80) * dir.pace.cdMul; return; }
      // (down to the bottom of the craft's own height range and slow: the head pitches at 6 deg/s at most, so it has to
      // start early to hold the summit in the middle of the frame while the worms go, 5.5 to 2.5 m ahead)
      // The gaze leads: the pilot's head follows a target some 4-5 s behind (camera.js: an eased spring, then a rate
      // limit), and the summit sinks through the frame faster the nearer it comes. So the point it is given lies nearer
      // than the summit by as much as the view is still short of it (measured on the camera itself).
      const cd = sys.env && sys.env.camDirector, m = cd && cd.camera ? cd.camera.matrixWorld.elements : null;
      const dh = Math.max(0.3, relF(c, W.x, -W.s)), dy = Math.max(0.2, c.y - W.y), need = Math.atan2(dy, dh);
      const des = clamp(need + (m ? 2.4 * (need - Math.asin(clamp(m[9], -1, 1))) : 0), 0.03, 0.62);
      const lead = Math.min(dh - 0.5, dh - dy / Math.tan(des));
      cam.kind = 'worms'; cam.wT = 0.95; cam.gaze = true; cam.gx = W.x - c.fx * lead; cam.gy = W.y; cam.gz = -W.s - c.fz * lead; cam.speed = 0.55; cam.alt = -0.5;
      return;
    }
    W.scan -= dt;
    if (W.scan > 0 || !idle()) return;
    W.scan = 0.6;
    const cd = sys.env && sys.env.camDirector, pois = sys.env && sys.env.pois;
    if (!pois || dir.clock < W.next || others() || (cd && cd.subject && cd.subject.interest >= 0.85)) return;
    for (const p of pois.query(c.s + 15, c.s + 34, W.q)) {
      if (p.type !== 'worm-bommie') continue;
      W.on = true; W.t = 0; W.x = p.x; W.y = p.y + 0.4; W.s = p.s;
      return;
    }
  }

  // ------------------------------------------------------------------ a sea lion at the lens
  // straight water between two points (global): above the floor and clear of rock for member 0's body
  function clearWay(e, x0, y0, z0, x1, y1, z1) {
    const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 1.2)), sh = sys.shape;
    for (let k = 1; k <= n; k++) {
      const t = k / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t;
      if (y < sh.floorAt(x, -z) + 0.7 || y > Math.min(sh.ceilingAt(x, -z), sys.U.uSurfaceY.value) - 0.5) return false;
      if (e._clear(0, x, y, z - e.anchorZ) < 0.25) return false;
    }
    return true;
  }
  function lionFit(e, c, force) {
    if (e.done || e.dying || e.sp.key !== 'seaLion' || e.event || e.fade < 0.9 || (e.HOLD !== null && e.HOLD[13] > 0)) return false;
    if (e.kind !== 'pod' && e.kind !== 'solo') return false;
    const x = e.P[0], y = e.P[1], z = e.anchorZ + e.P[2], f = relF(c, x, z), d = Math.hypot(x - c.x, y - c.y, z - c.z);
    if (f < 3.5 || d > (force ? 60 : 34) || (!force && !e.visible)) return false;
    const Dc = 1.35 + 0.35 * e.SZ[0];
    return clearWay(e, x, y, z, gx(c, 0, Dc + 3), c.y + 0.1, gz(c, 0, Dc + 3));
  }
  function lionStart(e, c) {
    L.e = e; L.st = 1; L.t = 0; L.wp = 0; L.burst = 0; L.bank = 0; L.Dc = 1.35 + 0.35 * e.SZ[0];
    const x = e.P[0], z = e.anchorZ + e.P[2];
    L.px = relX(c, x, z); L.py = e.P[1] - c.y; L.pf = relF(c, x, z); L.side = L.px >= 0 ? 1 : -1;
    // its velocity relative to the craft, in the craft's frame
    const wx = e.V[0] - K.vx, wy = e.V[1] - K.vy, wz = e.V[2] - K.vz;
    L.vx = wx * -c.fz + wz * c.fx; L.vy = wy; L.vf = wx * c.fx + wz * c.fz;
    L.hx = e.F[0] * -c.fz + e.F[2] * c.fx; L.hy = e.F[1]; L.hf = e.F[0] * c.fx + e.F[2] * c.fz;
    e.event = { type: 'lens', t: 0 }; // (keeps the director's own delights off the pod; the camera follows event animals)
    L.H.fill(0); e.HOLD = L.H;
    (dir.dcool || (dir.dcool = {})).play = dir.clock;
  }
  function lionEnd(release) {
    const e = L.e;
    if (e) {
      if (release && !e.done) { // its own steering carries on from the pose
        e.V[0] = L.H[6]; e.V[1] = L.H[7]; e.V[2] = L.H[8];
        e.BANK[0] -= TAU * Math.round(e.BANK[0] / TAU);
        if (e.SPIN) e.SPIN[0] = 0;
      }
      if (e.event && e.event.type === 'lens') e.event = null;
      if (e.HOLD === L.H) e.HOLD = null;
    }
    L.e = null; L.st = 0; L.next = dir.clock + (240 + rnd() * 150) * dir.pace.cdMul;
  }
  // steer the relative velocity toward a point of the craft's frame: turn rate w (rad/s), speed toward vd, accel a
  function steer(tx, ty, tf, vd, w, a, dt) {
    let dx = tx - L.px, dy = ty - L.py, df = tf - L.pf;
    const d = Math.hypot(dx, dy, df) || 1e-6;
    dx /= d; dy /= d; df /= d;
    let sp = Math.hypot(L.vx, L.vy, L.vf), ux, uy, uf;
    if (sp < 0.05) { ux = dx; uy = dy; uf = df; }
    else {
      ux = L.vx / sp; uy = L.vy / sp; uf = L.vf / sp;
      const cs = clamp(ux * dx + uy * dy + uf * df, -1, 1), ang = Math.acos(cs), k = ang > 1e-4 ? Math.min(1, w * dt / ang) : 1;
      if (cs < -0.95) { ux += 0.3 * L.side; uy += 0.2; }      // straight behind: turn out to its own side, not through itself
      ux += (dx - ux) * k; uy += (dy - uy) * k; uf += (df - uf) * k;
      const l = Math.hypot(ux, uy, uf) || 1; ux /= l; uy /= l; uf /= l;
    }
    sp += clamp(vd - sp, -a * 1.5 * dt, a * dt);
    L.vx = ux * sp; L.vy = uy * sp; L.vf = uf * sp;
    L.px += L.vx * dt; L.py += L.vy * dt; L.pf += L.vf * dt;
    return d;
  }
  // turn the body's heading (craft frame) toward a direction at up to w rad/s
  function face(dx, dy, df, w, dt) {
    const l = Math.hypot(dx, dy, df) || 1; dx /= l; dy /= l; df /= l;
    const cs = clamp(L.hx * dx + L.hy * dy + L.hf * df, -1, 1), ang = Math.acos(cs), k = ang > 1e-4 ? Math.min(1, w * dt / ang) : 1;
    let hx = L.hx + (dx - L.hx) * k, hy = L.hy + (dy - L.hy) * k, hf = L.hf + (df - L.hf) * k;
    if (cs < -0.95) hx += 0.3 * L.side;
    const m = Math.hypot(hx, hy, hf) || 1;
    L.hx = hx / m; L.hy = hy / m; L.hf = hf / m;
  }
  function lion(c, dt) {
    const e = L.e, H = L.H;
    if (e.done || e.dying || !e.event || e.event.type !== 'lens' || e.HOLD !== H) { lionEnd(false); return; }
    e.unseen = 0; e.event.t += dt; L.t += dt;
    const Dc = L.Dc, sz = e.SZ[0], ohx = L.hx, ohf = L.hf;
    let amp = 1, bend = 0, look = 0, w = 1, speed = 0.6, bankT = 0;
    if (L.st === 1) { // come: out ahead of the station first, then back down the craft's line, so it arrives facing the lens
      const far = L.wp === 0;
      const d = far ? steer(0.5 * L.side, 0.15, Dc + 3.2, 4.6, 3.0, 4, dt) : steer(0, -0.12, Dc, Math.min(3.2, 0.3 + Math.hypot(L.px, L.py + 0.12, L.pf - Dc) * 1.5), 3.2, 5, dt);
      if (far && (d < 1.5 || (L.pf < Dc + 1.2 && Math.abs(L.px) < 1.2))) L.wp = 1;
      face(L.vx, L.vy, L.vf, 5, dt);
      w = Math.min(1, L.t * 1.5);                                   // the pose takes over in two thirds of a second
      amp = 0.6 + 0.25 * Math.hypot(L.vx, L.vy, L.vf);
      if (!far && d < 0.14) { L.st = 2; L.t = 0; dir.pace.mark(); }
      else if (L.t > 14) { lionEnd(true); return; }                 // never got there (the craft turned away)
      // (its turns can carry it off the line that was checked at the start: into rock, it goes back to its own steering)
      else if (Math.hypot(L.px, L.py) > 3 && e._clear(0, gx(c, L.px, L.pf), c.y + L.py, gz(c, L.px, L.pf) - e.anchorZ) < 0.1) { lionEnd(true); return; }
    } else if (L.st === 2) { // hang: face the lens, sway, roll belly up, blow bubbles
      const t = L.t, tx = 0.18 * Math.sin(t * 0.7), ty = -0.12 + 0.08 * Math.sin(t * 1.1 + 1), tf = Dc + 0.1 * Math.sin(t * 0.9), k = Math.min(1, dt * 3);
      L.vx = (tx - L.px) * 3; L.vy = (ty - L.py) * 3; L.vf = (tf - L.pf) * 3;
      L.px += (tx - L.px) * k; L.py += (ty - L.py) * k; L.pf += (tf - L.pf) * k;
      // three-quarter on to the lens (head-on it is a ball with two flippers), the head curled round to look into it
      const ll = Math.hypot(L.px, L.pf) || 1, lx = -L.px / ll, lf = -L.pf / ll;
      const ph = L.side * (0.78 + 0.2 * Math.sin(t * 0.8)), cq = Math.cos(ph), sq = Math.sin(ph);
      face(lx * cq - lf * sq, 0.16 + 0.08 * Math.sin(t * 0.6), lx * sq + lf * cq, 2.5, dt);
      bankT = Math.PI * smooth((t - 0.6) / 1.6);
      look = clamp(-(lx * L.hf - lf * L.hx) * 1.9, -1.5, 1.5) * Math.cos(L.bank) * Math.min(1, t * 2); // (the bend is in the body's frame: it flips with the roll)
      amp = 0.35; speed = 0.3;
      if (t > 2.5 && t < 3.3 && sys.fx) { // a burst of bubbles from the nose, straight up past the lens
        L.burst -= dt;
        if (L.burst <= 0) {
          L.burst = 0.11;
          const nx = L.px + L.hx * sz * 0.48, ny = L.py + L.hy * sz * 0.48, nf = L.pf + L.hf * sz * 0.48;
          sys.fx.bubbles(gx(c, nx, nf), c.y + ny, gz(c, nx, nf), 3, 0.09, 1.0);
        }
      }
      if (t > 4.4) { L.st = 3; L.t = 0; L.wp = 0; L.vx = 0.5 * L.side; L.vy = 0.35; L.vf = -0.1; }
    } else { // dart off in a loop: up and round to its side, across the bow, away ahead, finishing the roll
      const q = DART[L.wp], d = steer(q[0] * L.side, q[1], Dc + q[2], 6.2, 3.4, 7, dt);
      face(L.vx, L.vy, L.vf, 5.5, dt);
      bankT = Math.PI * (1 + smooth(L.t / 1.6));
      amp = 1.5; speed = 0.5;
      if (d < 1.4 && L.wp < DART.length - 1) L.wp++;
      else if ((d < 1.6 && L.wp === DART.length - 1) || L.t > 4.5) { w = 0; }
    }
    // the pose, in global coordinates
    const yaw = dt > 0 ? -((L.hx - ohx) * L.hf - (L.hf - ohf) * L.hx) / dt : 0; // (the encounter's sign; the craft frame is mirrored)
    const sp = Math.hypot(L.vx, L.vy, L.vf);
    bend = clamp(yaw / Math.max(sp, 0.8) * sz * 0.8, -0.9, 0.9);
    L.bank += (bankT + clamp(yaw * 0.3, -0.7, 0.7) - L.bank) * Math.min(1, dt * 6);
    H[0] = gx(c, L.px, L.pf); H[1] = c.y + L.py; H[2] = gz(c, L.px, L.pf);
    H[3] = -c.fz * L.hx + c.fx * L.hf; H[4] = L.hy; H[5] = c.fx * L.hx + c.fz * L.hf;
    H[6] = K.vx - c.fz * L.vx + c.fx * L.vf; H[7] = K.vy + L.vy; H[8] = K.vz + c.fx * L.vx + c.fz * L.vf;
    H[9] = bend + look; H[10] = bend * 0.6 + look * 0.3; H[11] = amp; H[12] = L.bank; H[13] = w;
    if (e.SPIN) e.SPIN[0] = 0;
    if (w === 0 && L.st === 3) { lionEnd(true); return; }
    cam.kind = 'sealion'; cam.wT = 0.9; cam.gaze = true; cam.gx = H[0]; cam.gy = H[1]; cam.gz = H[2]; cam.speed = speed; cam.alt = 0;
  }
  // bring a small group in when the zone's table has sea lions and none is about: circling beside the route ahead
  function lionSpawn(c) {
    const sh = sys.shape, side = rnd() < 0.5 ? -1 : 1, s = c.s + 20 + rnd() * 5, x = sh.pathX(s) + side * (7 + rnd() * 2.5);
    const fl = sh.floorAt(x, s), top = Math.min(sh.ceilingAt(x, s), sys.U.uSurfaceY.value), y = clamp(sh.pathY(s) + 0.3, fl + 2.5, top - 2);
    if (top - fl < 5.5) return null;
    return dir.spawnAt('seaLion', { type: 'react', x, y, s, r: 5 }, { kind: 'pod', route: 'circle', zone: 'mid', n: 2 + Math.floor(rnd() * 2), spacing: 0.5,
      orbit: { x, s, y, r: 4 + rnd() * 1.5, w: 0.35 + rnd() * 0.15, a0: rnd() * TAU, T: 40 + rnd() * 20 } });
  }
  function lionTry(c, force) {
    let best = null, bd = 1e9, any = false, fading = false;
    for (const e of sys.enc) {
      if (e.sp.key !== 'seaLion' || e.done) continue;
      if (e.dist < 45) any = true;
      if (e.fade < 0.9 && !e.dying) fading = true;
      if (e.dist < bd && lionFit(e, c, force)) { best = e; bd = e.dist; }
    }
    if (best) { lionStart(best, c); return true; }
    if (fading || any) return false;                        // one is on its way in, or about but not placed for it yet
    if (!force) {
      const z = zone(c), tw = tableW(z.key, 'seaLion');
      if (z.w < 0.8 || tw <= 0 || dielW('seaLion', sys.U.uNight.value) < 0.5 || rnd() > 0.006 * Math.min(1.5, tw)) return false;
    }
    if (lionSpawn(c)) L.next = Math.min(L.next, dir.clock); // taken up as soon as it has faded in
    return false;
  }

  // ------------------------------------------------------------------ dolphins escorting the craft
  function podFit(e, c, force) {
    if (e.done || e.dying || e.event || e.fade < 0.9 || e.kind !== 'pod' || e.n < 2 || e.n > 12 || DOLPHINS.indexOf(e.sp.key) < 0) return false;
    return e.dist < (force ? 90 : 55) && -(e.anchorZ + e.bounds.z) - c.s > -12;
  }
  function podStart(e, c) {
    D.e = e; D.t = 0; D.on = 0; D.dur = 15 + rnd() * 10; D.shift = Math.floor(rnd() * 5); D.shiftT = 5 + rnd() * 2; D.marked = false; D.bow = -1;
    e.route = 'bow'; e.zone = 'mid';
    // escorts come inside the usual camera-avoidance range (which reaches 4-5 m ahead of the lens): only the hard
    // bubble (about 3 m) keeps them off it
    if (D.r === e) D.r = null; else D.hard = e.hardR;
    D.alert = e.alertR; e.hardR = Math.min(e.hardR, ESC_R); e.alertR = 0.3 - (e.hardR + 1.6 + e.baseSize * 0.6);
    e.event = { type: 'bow', t: 0, st: new Float64Array(e.n * 3), vx: K.vx, vz: K.vz }; // (global stations: doubles, as the pose above)
    D.q.fill(-1e9);
    stations(e, c, 0);
    (dir.dcool || (dir.dcool = {})).play = dir.clock + 60;
  }
  function podEnd(peel) {
    const e = D.e;
    if (e && peel && !e.done && e.event && e.event.type === 'bow') { // together, up and away to one side (the 'bow' route turns into an overtake)
      e.event = null; e.ll += e.side * 2; e.age = Math.min(e.age, 20);
    }
    if (e) { e.alertR = D.alert; D.r = e; } // (the usual avoidance range is back at once: they give way as they leave; the bubble grows back in tick)
    D.e = null; D.next = dir.clock + (300 + rnd() * 180) * dir.pace.cdMul;
  }
  // every member's station for this frame (global), from the craft's frame; the first five trade the close places
  function stations(e, c, dt) {
    const ev = e.event, S = ev.st, n = e.n, m = Math.min(n, SLOTS.length), t = D.t, P = e.P, az = e.anchorZ;
    D.bow = -1;
    for (let i = 0; i < n; i++) {
      let rx, ry, rf;
      if (i < m) { const k = (i + D.shift) % m, q = SLOTS[k]; rx = q[0]; ry = q[1]; rf = q[2]; if (k === BOW) D.bow = i; }
      else { const row = (i - m) >> 1, sd = (i - m) & 1 ? -1 : 1; rx = sd * (6.2 + 1.4 * row); ry = ((i * 7) % 5 - 2) * 0.45; rf = 9.5 + 2.6 * row; }
      // a place is handed over at a swimming pace, not at once: chasing a station that jumped 3-9 m sideways while the
      // craft does under 2 m/s, the dolphins turned side-on to the route
      const Q = D.q, i3 = i * 3;
      if (dt > 0 && i3 + 2 < Q.length && Q[i3 + 2] > -1e8) {
        const ex = rx - Q[i3], ef = rf - Q[i3 + 2], el = Math.hypot(ex, ef), st = clamp(el * 0.6, 0.9, 2) * dt;
        if (el > st) { rx = Q[i3] + ex / el * st; rf = Q[i3 + 2] + ef / el * st; }
        ry = Q[i3 + 1] + clamp(ry - Q[i3 + 1], -0.5 * dt, 0.5 * dt);
      }
      if (i3 + 2 < Q.length) { Q[i3] = rx; Q[i3 + 1] = ry; Q[i3 + 2] = rf; }
      rx += 0.25 * Math.sin(t * 0.5 + i * 2.1); ry += 0.25 * Math.sin(t * 0.9 + i * 1.3); rf += 0.3 * Math.sin(t * 0.6 + i * 2.7);
      // round the lens, not through it: a dolphin drives itself along its heading, so one coming up from behind with
      // its place straight ahead would stall against the bubble. Its target moves out to the bubble's side instead
      const mx = relX(c, P[i * 3], az + P[i * 3 + 2]), mf = relF(c, P[i * 3], az + P[i * 3 + 2]), dx = rx - mx, df = rf - mf, l2 = dx * dx + df * df;
      if (l2 > 1) {
        const R = e.hardR + e.SZ[i] * 0.2 + 0.6, tq = clamp((-mx * dx + (0.45 - mf) * df) / l2, 0, 1);
        const qx = mx + dx * tq, qf = mf + df * tq - 0.45, q = Math.hypot(qx, qf);
        if (q < R && tq < 0.97) {
          const ux = q > 0.05 ? qx / q : mx >= 0 ? 1 : -1, uf = q > 0.05 ? qf / q : 0;
          rx = ux * (R + 0.8); rf = 0.45 + uf * (R + 0.8);
        }
      }
      S[i * 3] = gx(c, rx, rf); S[i * 3 + 1] = c.y + ry; S[i * 3 + 2] = gz(c, rx, rf);
    }
    ev.vx = K.vx; ev.vz = K.vz;
  }
  function pod(c, dt) {
    const e = D.e, ev = e.event;
    if (e.done || e.dying || !ev || ev.type !== 'bow' || e.route !== 'bow') { podEnd(false); return; }
    e.unseen = 0; D.t += dt;
    stations(e, c, dt);
    let near = 0;
    const S = ev.st, az = e.anchorZ, P = e.P;
    for (let i = 0; i < e.n; i++) if (Math.hypot(P[i * 3] - S[i * 3], P[i * 3 + 1] - S[i * 3 + 1], az + P[i * 3 + 2] - S[i * 3 + 2]) < 2.6) near++;
    if (near * 2 >= Math.min(e.n, SLOTS.length) || D.on > 0) {
      D.on += dt;
      if (!D.marked) { D.marked = true; dir.pace.mark(); }
      D.shiftT -= dt;
      if (D.shiftT <= 0) { D.shiftT = 5.5 + rnd() * 2.5; D.shift++; }   // trade places: the bow rider drops back to a shoulder
    }
    if (D.on > D.dur || D.t > 50 || (D.on === 0 && D.t > 22)) { podEnd(true); return; }
    // the camera rides with whoever is on the bow, once it is ahead of the lens
    const b = D.bow;
    if (b >= 0 && D.on > 0 && relF(c, P[b * 3], az + P[b * 3 + 2]) > 2) {
      cam.kind = 'escort'; cam.wT = 0.6; cam.gaze = true; cam.gx = P[b * 3]; cam.gy = P[b * 3 + 1] + 0.3; cam.gz = az + P[b * 3 + 2]; cam.speed = 1; cam.alt = 0;
    }
  }
  // a pod from behind and to one side, at the craft's depth (it fades in out of view and overtakes into the frame)
  function podSpawn(c, key) {
    const sh = sys.shape, side = rnd() < 0.5 ? -1 : 1, rf = -(8 + rnd() * 3), rx = side * (5 + rnd() * 2);
    const x = gx(c, rx, rf), z = gz(c, rx, rf), s = -z, fl = sh.floorAt(x, s), top = Math.min(sh.ceilingAt(x, s), sys.U.uSurfaceY.value);
    if (top - fl < 6 || c.y < fl + 2.2 || c.y > top - 1.2) return null;
    const sp = dir.species(key);
    if (!sp) return null;
    const n = key !== 'bottlenose' ? 5 + Math.floor(rnd() * 4) : 3 + Math.floor(rnd() * 3);
    return dir.spawnAt(key, { type: 'react', x, y: c.y - 0.4, s, r: 5 }, { kind: 'pod', route: 'bow', zone: 'mid', n, h0: c.y - 0.4 - sh.pathY(s), vs: c.speed + 2 });
  }
  function podTry(c, force) {
    let best = null, bd = 1e9;
    for (const e of sys.enc) if (e.dist < bd && podFit(e, c, force)) { best = e; bd = e.dist; }
    if (best) { podStart(best, c); return true; }
    const z = zone(c);
    let key = '', tw = 0;
    for (const k of DOLPHINS) { const w = tableW(z.key, k); if (w > tw) { tw = w; key = k; } }
    if (!key && force) key = 'bottlenose';
    if (!key || (!force && (z.w < 0.8 || rnd() > 0.005 * Math.min(1.5, tw)))) return false;
    const e = podSpawn(c, key);
    if (!e) return false;
    podStart(e, c);
    return true;
  }

  return {
    kinds: ['sealion', 'escort', 'worms'],
    cam,
    tick(c, dt) {
      if (K.ok && dt > 0) { const k = Math.min(1, dt * 4); K.vx += ((c.x - K.x) / dt - K.vx) * k; K.vy += ((c.y - K.y) / dt - K.vy) * k; K.vz += ((c.z - K.z) / dt - K.vz) * k; }
      else { K.vx = c.fx * c.speed; K.vy = 0; K.vz = c.fz * c.speed; }
      K.x = c.x; K.y = c.y; K.z = c.z; K.ok = true;
      cam.wT = 0;
      if (D.r) { // the escort's lens bubble grows back slowly (set at once, it popped the nearest dolphin 0.7 m sideways)
        const e = D.r;
        if (e.done || e.hardR >= D.hard) { if (!e.done) e.hardR = D.hard; D.r = null; } else e.hardR = Math.min(D.hard, e.hardR + dt * 0.45);
      }
      let spawned = false;
      if (L.e) lion(c, dt);
      else if (D.e) pod(c, dt);
      else {
        // (once a second) a sea lion that is about, or one brought in; dolphins only where the lamps are off
        L.tick -= dt;
        if (L.tick <= 0) {
          L.tick = 1;
          if (!W.on && !others()) {
            const n0 = sys.enc.length;
            if (!(dir.clock > L.next && lionTry(c, false)) && dir.clock > D.next && lamps() < 0.25) podTry(c, false);
            spawned = sys.enc.length > n0;
          }
        }
      }
      worms(c, dt);
      if (cam.wT === 0) { cam.gaze = false; cam.yaw = 0; cam.pitch = 0; cam.speed = 1; }
      easeCam(cam, dt);
      return spawned;
    },
    trigger(kind) {
      const c = dir._c;
      if (!c) return false;
      if (kind === 'worms') { W.next = 0; return true; }
      if (L.e || D.e) return false;
      if (kind === 'sealion') return lionTry(c, true);
      if (kind === 'escort') return podTry(c, true);
      return false;
    },
    reset() {
      if (L.e) { if (L.e.HOLD === L.H) L.e.HOLD = null; L.e = null; }
      D.e = null; D.r = null; W.on = false; K.ok = false; L.st = 0;
      cam.w = 0; cam.wT = 0;
      W.next = dir.clock + 20; L.next = dir.clock + 60; D.next = dir.clock + 80;
    },
  };
}
