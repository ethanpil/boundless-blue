// Macro moments: the craft settles beside something small and the camera looks close.
// (See index.js for what a scene module provides.)
//
// The subjects are the small stages that props/x_macro.js puts beside the route in reef-like zones ('macro' POIs:
// a pair of nudibranchs on a sponge mound, a mantis shrimp at its burrow, a pygmy seahorse on a sea fan) and, where
// there are any, Christmas tree worms on a coral head ('xmas-worms' POIs, props/x_worms.js). Every few minutes, when
// nothing else has the camera and the craft is not hurrying, the next stage ahead is visited:
//   approach  the craft slows from ~7 m out while the gaze goes to the subject and the lens leaves the route line for
//             the stage's stand point (CameraDirector.mac: position, a longer lens, a smaller aperture)
//   hold      8-13 s at the stand point, 0.5-0.8 m from the subject (timed so a mantis shrimp's strike falls in it)
//   leave     back up to the route; the next visit is 2.5-4.5 min later
// A 'macro' POI carries its own stand point, which x_macro.js has checked against the props around it; for worms the
// stand point is worked out here, 1 m back so they stay out, and checked against the obstacle registry.
// The viewer's own look (drag to look), a zone jump or an overshoot ends the moment at once.
// Debug: ?event=macro (the next stage of any kind), macro-nudi, macro-mantis, macro-seahorse, macro-worms.
import { camRequest, easeCam } from './index.js';
import { Obstacles } from '../../obstacles.js';

const KINDS = { macro: '', 'macro-nudi': 'nudi', 'macro-mantis': 'mantis', 'macro-seahorse': 'seahorse', 'macro-worms': 'worms' };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const IDLE = 0, APPROACH = 1, HOLD = 2, LEAVE = 3;
const REACH = 1.7;      // m: the stand point may be this far from the route line (sideways)
const FOV = 30;         // degrees: the macro lens (the dive's own is 62)

export default function scene(dir) {
  const sys = dir.sys;
  // the camera request: the usual fields plus the macro ones (camera.js: stand point, its share k, the lens angle)
  const cam = Object.assign(camRequest(), { macro: true, k: 0, sx: 0, sy: 0, sz: 0, fov: FOV, kind: 'macro' });
  const S = { state: IDLE, t: 0, hold: 0, id: '', ss: 0, v0: 2, acc: 0, force: null, next: 70 + dir.rng() * 60, held: 0 };
  const done = new Map(), q = [], oq = [];
  const cdOf = () => sys.env && sys.env.camDirector;

  const end = () => { S.state = IDLE; cam.wT = 0; cam.k = 0; };
  // is anything else steering the camera? (the signature moments and the other scene modules)
  const busy = () => {
    if (dir.moments && dir.moments.cam.w > 0.01) return true;
    for (const sc of dir.scenes || []) if (sc.cam && sc.cam !== cam && sc.cam.w > 0.01) return true;
    return false;
  };
  // Every point between the route line and the stand point is free of registered obstacles (lens radius 0.3 m) and
  // above the seabed: the lens moves inside this fan while the craft creeps past.
  const fanClear = (sx, sy, ss) => {
    const sh = sys.shape, reg = sys.env && sys.env.obstacles;
    for (let u = -5; u <= 2.5; u += 0.5) {
      const rs = ss + u, rx = sh.pathX(rs), ry = sh.pathY(rs) - 0.6;
      for (let v = 0.25; v <= 1; v += 0.25) {
        const x = rx + (sx - rx) * v, y = ry + (sy - ry) * v, s = rs + (ss - rs) * v;
        if (y < sh.floorAt(x, s) + 0.22) return false; // (the camera itself keeps the lens 0.25 m off the floor)
        if (reg) { reg.query(x, s, 1.5, oq); for (let i = 0; i < oq.length; i++) if (Obstacles.dist(oq[i], x, y, s, null) < 0.3) return false; }
      }
    }
    return true;
  };
  // a stand point for a subject that brings none of its own (Christmas tree worms): `back` m from it, toward the route
  // and behind it along the route, a little above
  const standFor = (p, back) => {
    const sh = sys.shape, rs = p.s - 0.75 * back, rx = sh.pathX(rs), ry = sh.pathY(rs) - 0.6;
    let dx = rx - p.x, dy = Math.max(0.3 * back, Math.min(ry - p.y, 0.6 * back)), ds = rs - p.s;
    const hl = Math.hypot(dx, ds) || 1, hk = Math.sqrt(Math.max(0.01, back * back - dy * dy)) / hl;
    dx *= hk; ds *= hk;
    return { sx: p.x + dx, sy: p.y + dy, ss: p.s + ds };
  };

  // the next visitable stage ahead, or null
  const find = (c, want) => {
    const sh = sys.shape, cd = cdOf(), v = cd ? Math.max(0.5, cd.craft.v) : 2, lead = Math.max(6, v * 3);
    // (a stage is taken up once it is 8-18 m ahead: from further off the craft would crawl and stare for half a minute)
    sys.env.pois.query(c.s + lead, c.s + lead + 10, q);
    let best = null;
    for (const p of q) {
      const worms = p.type === 'xmas-worms';
      if (!worms && p.type !== 'macro') continue;
      const kind = worms ? 'worms' : p.data && p.data.kind;
      if (want && kind !== want) continue;
      const id = p.type + ':' + Math.round(p.x * 2) + ':' + Math.round(p.s * 2);
      if (done.has(id) || (best && p.s >= best.p.s)) continue;
      let st;
      if (worms) {
        if (Math.abs(p.x - sh.pathX(p.s)) > REACH + 0.9 || p.y > sh.pathY(p.s) - 1.2) continue;
        st = standFor(p, 1.0);
        st.tx = p.x; st.ty = p.y; st.ts = p.s; st.fov = FOV; st.period = 0;
      } else {
        const d = p.data;
        st = { sx: d.sx, sy: d.sy, ss: d.ss, tx: d.tx, ty: d.ty, ts: d.ts, fov: d.fov || FOV, period: d.period || 0, at: d.at || 0, ph: d.ph || 0, orb: d.orb || null };
      }
      if (Math.abs(st.sx - sh.pathX(st.ss)) > REACH || st.ss < c.s + lead - 1) continue;
      if (!fanClear(st.sx, st.sy, st.ss)) { done.set(id, dir.clock); continue; }
      best = { p, id, st };
    }
    return best;
  };

  const start = (c, f) => {
    const st = f.st, cd = cdOf();
    S.state = APPROACH; S.t = 0; S.id = f.id; S.ss = st.ss; S.held = 0; S.st = st;
    S.v0 = cd ? Math.max(0.8, cd.craft.v) : 2;
    cam.sx = st.sx; cam.sy = st.sy; cam.sz = -st.ss; cam.fov = st.fov;
    cam.gaze = true; cam.gx = st.tx; cam.gy = st.ty; cam.gz = -st.ts;
    cam.alt = -0.6; cam.speed = 1; cam.k = 0; cam.wT = 1;
    done.set(f.id, dir.clock);
    if (done.size > 200) done.delete(done.keys().next().value);
  };

  function tick(c, dt) {
    easeCam(cam, dt);
    const cd = cdOf();
    if (!cd) return false;
    if (S.state === IDLE) {
      S.acc += dt;
      if (S.acc < 0.5) return false;
      S.acc = 0;
      if (S.force === null && dir.clock < S.next) return false;
      // not at speed, not while the viewer looks around, not while something else has the camera or a highlight is
      // being watched, not with the documentary camera switched off
      if (cd.craft.v > 4.2 || cd.look.w > 0.05 || cd.curiosity < 0.5 || cam.w > 0.02 || busy()) return false;
      if (S.force === null && cd.subject && cd.subject.interest >= 0.9) return false;
      const f = find(c, S.force || '');
      if (!f) return false;
      start(c, f);
      S.force = null;
      return false;
    }
    S.t += dt;
    const st = S.st, d = S.ss - c.s;
    // a subject that goes round its stage (the nudibranchs on their mound: the same turn as the shader's)
    if (st.orb && sys.U && sys.U.uTime) {
      const o = st.orb, a = sys.U.uTime.value * o.w, ca = Math.cos(a), sa = Math.sin(a);
      cam.gx = o.x + ca * o.ux + sa * o.vx; cam.gy = o.y + ca * o.uy + sa * o.vy; cam.gz = -(o.s + ca * o.us + sa * o.vs);
    }
    // the viewer looks around, the craft has run past, or the zone changed under us: let go
    if (cd.look.w > 0.3 || d < -2.6 || d > 80 || cd.curiosity < 0.5) { if (S.state !== LEAVE) { S.state = LEAVE; S.t = 0; cam.wT = 0; } }
    if (S.state === APPROACH) {
      // slow to a crawl at the stand point; the lens leaves the route line over the last 7 m (it has 2-5 m to sink)
      // (the craft's throttle is a slow spring: it runs on v x 2.5 s after the throttle closes, so brake by where
      // it would stop, not by where it is)
      cam.speed = clamp((d - 0.2 - Math.max(0.05, cd.craft.v) * 2.6) / 2.5, 0.02, 1);
      cam.k = smooth(1 - (d - 0.25) / 7);
      if (d < 0.6 && (cam.k > 0.9 || S.t > 14)) {
        S.state = HOLD; S.t = 0;
        // long enough to see what it does: a strike (st.period, st.at, st.ph: a share of its cycle) 3 s in at the least
        let hold = 9 + dir.rng() * 2.5;
        if (st.period > 0 && sys.U && sys.U.uTime) {
          const ph = ((sys.U.uTime.value / st.period + st.ph) % 1 + 1) % 1;
          let tn = ((st.at - ph + 1) % 1) * st.period;
          if (tn < 3) tn += st.period;
          hold = Math.min(14.5, Math.max(hold, tn + 2.6));
        }
        S.hold = hold;
        if (dir.pace && dir.pace.mark) dir.pace.mark();
      } else if (S.t > 30) { S.state = LEAVE; S.t = 0; cam.wT = 0; }
    } else if (S.state === HOLD) {
      cam.speed = 0.02; cam.k = 1; S.held += dt;
      if (S.t > S.hold) { S.state = LEAVE; S.t = 0; cam.wT = 0; }
    } else if (S.state === LEAVE) {
      cam.wT = 0;
      if (cam.w < 0.02) { end(); S.next = dir.clock + 150 + dir.rng() * 120; }
    }
    return false;
  }

  return {
    kinds: Object.keys(KINDS), cam, tick,
    // debug: armed until a fitting stage comes up ahead ('' = any kind)
    trigger(kind) { if (!(kind in KINDS)) return false; S.force = KINDS[kind]; return true; },
    reset() { end(); cam.w = 0; S.force = null; S.acc = 0; done.clear(); S.next = dir.clock + 60 + dir.rng() * 60; },
    state: S, // (devfly and the audits read it)
  };
}
