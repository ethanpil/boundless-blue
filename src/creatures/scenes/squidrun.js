// Squid Run: the squid react, and something hunts them every 30-60 s.
//   flee     squid of the swarms round the camera (Encounter._recycle) jet away in a burst from a sea lion or blue
//            shark that comes within 3.5 m, and from the lens within 1.2 m (STL is the burst, F its heading: see the
//            squidrun block in Encounter._drift). The bait balls and schools have the engine's own startle.
//   charge   when no hunter has been in view for 30-60 s, a sea lion (or a blue shark) is brought in to cross the bow
//            close ahead, straight through the swarm, and the camera's gaze follows it for a few seconds.
// (See index.js for what a scene module provides.) Debug: ?event=squidcharge.
import { camRequest, easeCam, camBusy } from './index.js';

const KEY = 'squidrun';
const PRED = new Set(['srSeaLion', 'srBlueShark']);
const MAXT = 24; // threat points (global x, y, z, radius)

export default function scene(dir) {
  const sys = dir.sys, cam = camRequest(), rnd = () => dir.rng();
  const TH = new Float64Array(MAXT * 4); // (doubles: global positions at route distances of 1e5-1e6 m)
  const C = { e: null, t: 0, next: 40, tick: 0, seen: 0 };
  const inZone = (c) => sys.seq.weightOf(c.s + 10, KEY) > 0.4;

  // gather the threats near the camera: hunters' heads (up to four members a group) and the lens itself
  function threats(c) {
    let n = 0;
    TH[0] = c.x; TH[1] = c.y; TH[2] = c.z; TH[3] = 1.2; n = 1;
    let seen = false;
    for (const e of sys.enc) {
      if (e.done || e.fade < 0.3 || !PRED.has(e.sp.key)) continue;
      if (e.visible && e.dist < 25) seen = true;
      if (e.dist > 30) continue;
      const P = e.P, az = e.anchorZ;
      for (let i = 0; i < e.n && i < 4 && n < MAXT; i++, n++) { const o = n * 4; TH[o] = P[i * 3]; TH[o + 1] = P[i * 3 + 1]; TH[o + 2] = P[i * 3 + 2] + az; TH[o + 3] = 3.5; }
    }
    if (seen) C.seen = dir.clock;
    return n;
  }
  // members of the swarms within a threat's radius jet away from it (up a little); one already bursting keeps going
  function flee(nT) {
    for (const e of sys.enc) {
      if (e.done || !e.IFD || e.plan.recycle !== KEY) continue;
      const P = e.P, F = e.F, STL = e.STL, az = e.anchorZ;
      for (let i = 0; i < e.n; i++) {
        if (STL[i] > 0.3) continue;
        const i3 = i * 3, x = P[i3], y = P[i3 + 1], z = P[i3 + 2] + az;
        for (let k = 0; k < nT; k++) {
          const o = k * 4, dx = x - TH[o], dy = y - TH[o + 1], dz = z - TH[o + 2], R = TH[o + 3];
          if (Math.abs(dx) > R || Math.abs(dz) > R || Math.abs(dy) > R) continue;
          const d = Math.hypot(dx, dy, dz);
          if (d > R || d < 1e-4) continue;
          let fx = dx / d, fy = dy / d * 0.5 + 0.25, fz = dz / d;
          const l = Math.hypot(fx, fy, fz); fx /= l; fy /= l; fz /= l;
          F[i3] = fx; F[i3 + 1] = fy; F[i3 + 2] = fz;
          STL[i] = 0.6 + 0.4 * (1 - d / R);
          break;
        }
      }
    }
  }
  // bring a hunter across the bow, 8-12 m ahead, at the camera's height
  function chargeTry(c, force) {
    if (!force && (camBusy(dir, cam, 0.05) || dir.clock - C.seen < 12)) return false;
    const key = rnd() < 0.7 ? 'srSeaLion' : 'srBlueShark', sp = dir.species(key);
    if (!sp) return false;
    const side = rnd() < 0.5 ? -1 : 1, vl = key === 'srSeaLion' ? 2.6 : 1.7, L = 9 + rnd() * 3, T = L / vl;
    const s0 = c.s + c.speed * T + 8 + rnd() * 4, sh = sys.shape;
    const e = dir.spawnAt(key, { x: sh.pathX(s0) - side * L, y: sh.pathY(s0), s: s0 }, {
      route: 'crossNear', kind: 'pod', zone: 'mid', n: key === 'srSeaLion' && rnd() < 0.35 ? 2 : 1, spacing: 0.6,
      s0, l0: -side * L, vl: side * vl, vs: c.speed * 0.15, h0: -0.8 + rnd() * 1.2, fadeIn: true, interest: 1.05,
    });
    if (!e) return false;
    C.e = e; C.t = 0;
    return true;
  }
  function follow(c, dt) {
    const e = C.e;
    C.t += dt;
    if (e.done || C.t > 14 || camBusy(dir, cam, 0.05)) { C.e = null; C.next = dir.clock + (30 + rnd() * 30) * dir.pace.cdMul; return; }
    const P = e.P;
    cam.kind = 'squidcharge'; cam.wT = e.visible ? 0.6 : 0.3; cam.gaze = true;
    cam.gx = P[0]; cam.gy = P[1]; cam.gz = P[2] + e.anchorZ; cam.speed = 0.85;
  }

  return {
    kinds: ['squidcharge'],
    cam,
    tick(c, dt) {
      cam.wT = 0;
      let spawned = false;
      if (inZone(c)) {
        flee(threats(c));
        if (C.e) follow(c, dt);
        else {
          C.tick -= dt;
          if (C.tick <= 0) {
            C.tick = 1;
            if (dir.clock - C.seen < 8) C.next = Math.max(C.next, dir.clock + 20); // a hunter is about already
            if (dir.clock > C.next) { spawned = chargeTry(c, false); if (!spawned) C.next = dir.clock + 6; }
          }
        }
      } else if (C.e) C.e = null;
      if (cam.wT === 0) { cam.gaze = false; cam.speed = 1; }
      easeCam(cam, dt);
      return spawned;
    },
    trigger(kind) {
      const c = dir._c;
      if (!c || C.e) return false;
      return chargeTry(c, true);
    },
    reset() {
      C.e = null; C.t = 0; C.seen = 0; C.next = dir.clock + 40;
      cam.w = 0; cam.wT = 0;
    },
  };
}
