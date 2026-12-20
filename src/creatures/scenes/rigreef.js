// Rig Reef moments (zones/rigreef.js set pieces; see index.js for what a scene module provides):
//   cormorants  the birds wait on the surface beside an outer leg until the craft comes within ~16 s of it, then dive in a
//               tight spiral down round the leg to the lowest brace or the shell mound, hunt there for a few
//               seconds and spiral back up to breathe; the camera glances at the dive when nothing else has it
//   sealions    sea lions looping round the open water between jackets climb and dive as they circle
// Both groups swim the 'circle' route (Encounter._leader), whose height follows plan.orbit.y every frame: this module
// only moves that height (orbit.ph / orbit.t are created by the set piece, so the plan keeps its shape).
// Debug: ?event=cormorants|sealions (the next POI of that kind ahead, spawned at once).
import { camRequest, easeCam, camBusy } from './index.js';

const KINDS = ['cormorants', 'sealions'];
const POI = { cormorants: 'rig-dive', sealions: 'rig-play' };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export default function scene(dir) {
  const sys = dir.sys, cam = camRequest();
  let look = null, lookT = 0, nextLook = 0, found = [];
  const step = (e, O, c, dt) => {
    O.t += dt;
    if (O.rig === 'dive') {
      const ds = O.s - c.s;
      if (O.ph === 0) { // resting on the surface, paddling round
        O.y += (-0.45 - O.y) * Math.min(1, dt);
        e.age = Math.min(e.age, 1); // (the route's time limit counts from the dive)
        // (timed so the craft arrives while it hunts at the bottom)
        if (ds < Math.max(28, (c.speed || 2) * 16) || O.t > 90) { O.ph = 1; O.t = 0; O.T = 1e9; }
      } else if (O.ph === 1) { // the dive: about 1.1 m/s down the spiral
        O.y = Math.max(O.yLo, O.y - dt * (0.7 + Math.min(0.6, O.t * 0.3)));
        if (O.y <= O.yLo + 0.01) { O.ph = 2; O.t = 0; }
      } else if (O.ph === 2) { // hunting along the bottom of the leg
        O.y = O.yLo + 0.4 * Math.sin(O.t * 1.3);
        if (O.t > 7) { O.ph = 3; O.t = 0; }
      } else if (O.ph === 3) { // back up to breathe
        O.y = Math.min(-0.45, O.y + dt * 0.9);
        if (O.y >= -0.46) { O.ph = 4; O.t = 0; O.T = e.age + 2; } // then off across the water
      }
    } else if (O.rig === 'play') { // climbing and diving loops, 12-16 s a cycle
      const mid = (O.yLo + O.yHi) / 2, amp = Math.max(0, (O.yHi - O.yLo) / 2);
      O.y = mid + amp * Math.sin(O.t * 0.45 + (O.y0 || 0)) * clamp(O.t / 4, 0, 1) + (O.y0 - mid) * (1 - clamp(O.t / 4, 0, 1));
    }
  };
  return {
    kinds: KINDS, cam,
    tick(c, dt) {
      easeCam(cam, dt);
      let best = null, bd = 1e9;
      for (const e of sys.enc) {
        const O = e.plan && e.plan.orbit;
        if (!O || !O.rig || e.done) continue;
        if (e.route === 'circle') step(e, O, c, dt);
        if (O.rig === 'dive' && (O.ph === 1 || O.ph === 2) && e.visible) {
          const d = Math.hypot(e.bounds.x - c.x, e.bounds.y - c.y, e.anchorZ + e.bounds.z - c.z);
          if (d > 5 && d < 30 && d < bd) { bd = d; best = e; }
        }
      }
      // a glance at the dive (8 s at most, every 60 s at most), only while nothing else has the camera
      if (look && (look.done || !look.visible || lookT > 8)) { look = null; cam.wT = 0; nextLook = dir.clock + 60; }
      if (!look && best && dir.clock > nextLook && !camBusy(dir, cam, 0.05)) { look = best; lookT = 0; }
      if (look) {
        lookT += dt;
        cam.kind = 'cormorants'; cam.wT = 0.65; cam.gaze = true; cam.speed = 0.8; cam.alt = 0;
        cam.gx = look.bounds.x; cam.gy = look.bounds.y; cam.gz = look.anchorZ + look.bounds.z;
      } else if (cam.wT === 0 && cam.w === 0) { cam.gaze = false; cam.speed = 1; }
      return false;
    },
    trigger(kind) {
      const c = dir._c, env = sys.env;
      if (!c || !env || !env.pois || !POI[kind]) return false;
      found = env.pois.query(c.s + 40, c.s + 140, found);
      found.sort((a, b) => a.s - b.s); // (the nearest first)
      for (const p of found) {
        if (p.type !== POI[kind]) continue;
        // (one the director's POI tick has already played is skipped; the one played here is marked done for it)
        if (!dir.poiDone) dir.poiDone = new Map();
        const key = p.type + ':' + Math.round(p.x) + ':' + Math.round(p.s);
        if (dir.poiDone.has(key)) continue;
        dir.poiDone.set(key, p.s);
        if (dir.setPiece(p, c)) return true;
      }
      return false;
    },
    reset() { look = null; lookT = 0; nextLook = 0; cam.w = 0; cam.wT = 0; cam.gaze = false; cam.speed = 1; },
  };
}
