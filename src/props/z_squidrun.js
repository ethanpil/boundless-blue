// Squid Run props: the spawning ground on open sand. Egg beds (zones/squidrun.js srBeds / srBedAt) carpeted in mops
// of white finger-like egg capsules, swaying a little in the surge, with spent squid lying among them; between the
// beds purple sand dollars standing on edge in dense patches, orange sea pens, tube anemones with long banded
// tentacles, bat stars and a few low boulders. One 'squid-bed' POI per listed bed (the zone's set piece: squid low over
// the capsules, bat rays, angel and horn sharks). Everything numerous is instanced (IBatch: one draw call per
// template per chunk, a few bytes per item); the far field gets low-poly egg mops as T.srFarEggs.
import { Builder, Batch, TAU, presence, budgetK, CHUNK, T, vn3, lerp } from './core.js';
import { MAT } from './materials.js';
import { unit } from './units.js';
import { anemone, seastar, rock } from './shapes.js';
import { pathCache, clearBox, SOFT, SOLID, seat, put, segFor, lowK, slice, nbFloor, lab, upTo, mix3 } from './nb_common.js';
import { IBatch, iput, rr, pick, chunkRng, addStaged } from './nb4_common.js';
import { mulberry32 } from '../noise.js';
import { srBeds, srBedAt } from '../zones/squidrun.js';

const KEY = 'squidrun';
const G = {};

// ---------------------------------------------------------------- templates
// A mop of egg capsules: n white fingers rising from one point in the sand, the inner ones upright, the outer ones
// leaning out and drooping; older capsules a little tan. Unit size: about 0.45 m across before scaling.
// aFx.x: sway, none at the base, a little at the tips (they are stiff, but the surge rocks them); mode 0.
function eggMop(seed, { n = 22, radial = 4, seg = 2 } = {}) {
  const b = new Builder(), rng = mulberry32(seed * 131 + 7);
  for (let k = 0; k < n; k++) {
    // (fat, blunt sausages packed close: thinner and more splayed, they read as a tuft of grass)
    const a = rng() * TAU, ring = Math.sqrt((k + 0.5) / n), tilt = 0.12 + 0.8 * ring * (0.75 + 0.35 * rng());
    const L = 0.14 + 0.07 * rng(), r0 = 0.021 + 0.006 * rng(), droop = 0.2 * ring * rng();
    const bx = Math.cos(a) * 0.06 * ring, bz = Math.sin(a) * 0.06 * ring, pts = [], radii = [];
    for (let j = 0; j <= seg; j++) {
      const v = j / seg, th = tilt + droop * v * v, l = L * v;
      pts.push([bx + Math.cos(a) * Math.sin(th) * l, -0.03 + Math.cos(th) * l * 1.02, bz + Math.sin(a) * Math.sin(th) * l]);
      radii.push(r0 * (j === 0 ? 0.75 : j === seg ? 0.9 : 1.08));
    }
    const age = rng() * rng(), cr = 0.95 - 0.1 * age, cg = 0.92 - 0.16 * age, cb = 0.86 - 0.22 * age;
    b.tube(pts, radii, radial, (v, ang, x, y, z, o) => {
      const t = 0.72 + 0.32 * v; o[3] = cr * t; o[4] = cg * t; o[5] = cb * t; o[6] = 0.14 * v * v * (0.6 + ring); o[7] = 0;
    }, { tip: true });
  }
  b.solid = false;
  return b.build();
}
// A spent squid lying on the sand: a pale mantle, the fins limp, arms and tentacles strewn ahead of it. Length ~0.3 m.
function deadSquid(seed) {
  const b = new Builder(), rng = mulberry32(seed * 71 + 3);
  const col = [0.82 + 0.06 * rng(), 0.7 + 0.06 * rng(), 0.66 + 0.05 * rng()], blot = [0.6, 0.28, 0.22];
  const prof = [[0, 0.004], [0.04, 0.014], [0.1, 0.019], [0.17, 0.021], [0.21, 0.02], [0.235, 0.015], [0.25, 0.017], [0.265, 0.012]];
  const bend = (rng() - 0.5) * 0.25, pts = prof.map(([z, r]) => [Math.sin(bend * z * 6) * 0.03, r * 0.8, z]);
  b.tube(pts, prof.map((p) => p[1]), 6, (v, ang, x, y, z, o) => {
    const sp = vn3(x * 60, y * 60, z * 60, seed) > 0.25 ? 1 : 0, k = 0.8 + 0.2 * Math.cos(ang);
    o[3] = lerp(col[0], blot[0], sp * 0.5) * k; o[4] = lerp(col[1], blot[1], sp * 0.5) * k; o[5] = lerp(col[2], blot[2], sp * 0.5) * k; o[6] = 0; o[7] = 0;
  }, { cap: true });
  // the limp fins at the tail
  for (const sd of [-1, 1]) b.tube([[0, 0.008, 0.005], [sd * 0.03, 0.004, 0.03], [sd * 0.012, 0.003, 0.06]], [0.006, 0.01, 0.004], 3, (v, ang, x, y, z, o) => { o[3] = col[0]; o[4] = col[1]; o[5] = col[2]; o[6] = 0; o[7] = 0; });
  // arms and tentacles, spread over the sand ahead of the head
  for (let k = 0; k < 10; k++) {
    const tent = k >= 8, a = (rng() - 0.5) * (tent ? 0.9 : 1.6), L = tent ? 0.16 + 0.06 * rng() : 0.07 + 0.04 * rng(), z0 = 0.262;
    const p1 = [Math.sin(a) * L * 0.5, 0.005, z0 + Math.cos(a) * L * 0.5], p2 = [Math.sin(a + (rng() - 0.5) * 0.6) * L, 0.003, z0 + Math.cos(a) * L];
    b.tube([[0, 0.008, z0], p1, p2], [0.004, 0.003, 0.0015], 3, (v, ang, x, y, z, o) => { o[3] = col[0] * 0.95; o[4] = col[1] * 0.88; o[5] = col[2] * 0.88; o[6] = 0; o[7] = 0; });
  }
  b.solid = false; b.band = 0.006;
  return b.build();
}
// Sand dollar: a flat disc, purplish grey, the petal pattern as a paler star on top
function sandDollar(seed) {
  const b = new Builder(), col = [0.3, 0.22, 0.3];
  b.lathe(10, 2, (v) => [0.05 * Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.5 + 0.0001) + 0.001, 0.006 * (1 - v * v)], null, (v, a, x, y, z, o) => {
    const petal = (1 - v) > 0.35 ? 0.5 + 0.5 * Math.cos(a * 5) : 0, k = 0.85 + 0.35 * petal * (1 - v);
    o[3] = col[0] * k; o[4] = col[1] * k; o[5] = col[2] * k; o[6] = 0; o[7] = 0;
  });
  // underside (seen when they stand on edge)
  const v0 = b.P.length / 3;
  b.lathe(10, 1, (v) => [0.051 * (1 - v) + 0.001, -0.004 * (1 - v)], null, (v, a, x, y, z, o) => { o[3] = col[0] * 0.8; o[4] = col[1] * 0.75; o[5] = col[2] * 0.85; o[6] = 0; o[7] = 0; });
  for (let i = v0 * 3 + 1; i < b.N.length; i += 3) b.N[i] = -Math.abs(b.N[i]);
  b.solid = false;
  return b.build();
}
// Sea pen (an orange Ptilosarcus): a fleshy stalk with paired leaves up its upper two thirds; sways
function seaPen(seed, { leaves = 6 } = {}) {
  const b = new Builder(), rng = mulberry32(seed * 37 + 11), H = 0.32 + 0.08 * rng(), lean = (rng() - 0.5) * 0.06;
  const stalk = [[0, -0.03, 0], [lean * 0.3, H * 0.35, 0], [lean * 0.7, H * 0.75, 0], [lean, H, 0]];
  const sw = (y) => 0.16 * Math.max(0, y / H) ** 1.5;
  b.tube(stalk, [0.016, 0.018, 0.014, 0.008], 4, (v, ang, x, y, z, o) => { o[3] = 0.95; o[4] = 0.55 - 0.15 * v; o[5] = 0.25; o[6] = sw(y); o[7] = 0; }, { tip: true });
  for (let k = 0; k < leaves; k++) {
    const v = 0.32 + 0.62 * (k / (leaves - 1)), y = H * v, w = 0.05 * (1 - 0.6 * Math.abs(v - 0.6) / 0.4);
    for (const sd of [-1, 1]) {
      const yaw = (k * 1.3 + (sd > 0 ? 0 : Math.PI)) + (rng() - 0.5) * 0.4, cx = Math.cos(yaw), cz = Math.sin(yaw);
      b.tube([[lean * v, y, 0], [lean * v + cx * w, y + w * 0.6, cz * w]], [0.01, 0.004], 3, (vv, ang, x, yy, z, o) => { o[3] = 1.0; o[4] = 0.62 + 0.1 * vv; o[5] = 0.3 + 0.1 * vv; o[6] = sw(yy) + 0.04 * vv; o[7] = 0; });
    }
  }
  b.solid = false;
  return b.build();
}

function* init(tier) {
  if (G.mop) return G;
  const hi = tier === 'high' || tier === 'ultra', low = tier === 'low';
  // (near mops: low 10 capsules of 3 sides, medium 14 of 4, high 18 of 5; the outer band gets a
  // 9-capsule, 3-sided mop. A bed holds a mop or more per square metre, so they have to be cheap)
  G.mop = [0, 1, 2, 3].map((i) => lab(eggMop(9100 + i, { n: low ? 10 + i : hi ? 18 + i : 14 + i, radial: low ? 3 : hi ? 5 : 4, seg: 1 }), 'Squid egg capsules', null)); yield;
  G.mopLo = [0, 1].map((i) => lab(eggMop(9120 + i, { n: 9 + i * 2, radial: 3, seg: 1 }), 'Squid egg capsules', null)); yield;
  G.dead = [0, 1].map((i) => lab(deadSquid(9130 + i), 'Market squid', null)); yield;
  G.dollar = [lab(sandDollar(9140), 'Sand dollars', null)]; yield;
  G.pen = [0, 1].map((i) => lab(seaPen(9150 + i, { leaves: low ? 4 : 6 }), 'Sea pen', null)); yield;
  // tube anemones: a tall dark tube in the sand, a crown of long banded tentacles (purple, orange, white, brown)
  const AN = [[[0.45, 0.2, 0.6], [0.95, 0.85, 1.0]], [[0.95, 0.45, 0.15], [1.0, 0.85, 0.6]], [[0.85, 0.82, 0.78], [1.0, 1.0, 1.0]], [[0.4, 0.26, 0.16], [0.95, 0.7, 0.4]]];
  G.anem = AN.map(([tc, tip], i) => { const t = lab(anemone(9160 + i, { tentacles: low ? 14 : hi ? 30 : 20, tlen: 0.4, rows: 2, body: [0.16, 0.12, 0.1], tent: tc, tipC: [tip[0] / tc[0], tip[1] / tc[1], tip[2] / tc[2]], disc: 0.07, height: 0.12, thick: 0.009, tseg: low ? 2 : 3 }), 'Tube anemone', null); t.solid = false; return t; }); yield;
  G.star = [0, 1].map((i) => { const t = lab(seastar(9170 + i, { arms: 5, fat: 2.7 + i * 0.3, curl: 0.03, thin: 0.9, detail: 2 }), 'Bat star', null); t.solid = false; return t; }); yield;
  G.rock = [0, 1, 2].map((i) => lab(rock(9180 + i, { detail: 2, sx: 1, sy: 0.5 + 0.12 * i, sz: 0.8 + 0.1 * i, col: [0.5, 0.47, 0.44], growth: 0.7 }), 'Boulder', null)); yield;
  // far field (props/farfield.js reads T.srFarEggs through zones/squidrun.js): a low mat of mops, and its coarse twin
  const far = (sd, n) => { const t = eggMop(sd, { n, radial: 3, seg: 1 }); t.solid = false; t.label = null; return t; };
  T.srFarEggs = [0, 1, 2].map((i) => { const t = far(9190 + i, 10); t.lo = far(9195 + i, 5); return t; }); yield;
  return G;
}

// palettes (linear): capsule whites, bat stars, sand dollars
const MOPC = [[1, 1, 1], [1.04, 1.0, 0.96], [0.94, 0.94, 0.96], [1.05, 0.98, 0.9]];
const STAR = [[0.9, 0.22, 0.06], [1.0, 0.45, 0.08], [0.5, 0.16, 0.5], [0.85, 0.12, 0.18], [0.95, 0.65, 0.2]];
const DOLL = [[1, 1, 1], [1.1, 0.95, 1.05], [0.9, 0.95, 0.9]];
const ROCKC = [[0.9, 0.86, 0.82], [0.8, 0.8, 0.82], [0.95, 0.85, 0.75]];

function* layout(ctx) {
  const Y = slice(2);
  if (presence(ctx, KEY) <= 0) return null;
  const bk = budgetK(ctx, KEY), lk = lowK(ctx), pc = pathCache(ctx), fs = nbFloor(ctx), rng = chunkRng(ctx, 0x5a1d);
  const tk = ctx.tier === 'low' ? 0.55 : ctx.tier === 'medium' ? 0.8 : 1;
  const mops = G.mop.map((t) => new IBatch(t, MAT.sway, Math.ceil(200 * tk), 'near')); // (at most 800 a chunk on high)
  const mopsLo = G.mopLo.map((t) => new IBatch(t, MAT.static, Math.ceil(420 * tk), 'mid'));
  const dead = G.dead.map((t) => new IBatch(t, MAT.static, 40, 'near'));
  const doll = new IBatch(G.dollar[0], MAT.static, Math.ceil(700 * tk), 'near');
  const pens = G.pen.map((t) => new IBatch(t, MAT.sway, Math.ceil(90 * tk), 'near'));
  const anem = G.anem.map((t) => new IBatch(t, MAT.sway, Math.ceil(24 * tk), 'near'));
  const stars = G.star.map((t) => new IBatch(t, MAT.static, 40, 'near'));
  const st = new Batch(MAT.static, 20000);
  const labels = [], pois = [];
  const segs = [];
  for (let k = 0; k <= 4; k++) { const g = segFor(ctx, ctx.s0 + k * 16, KEY); if (g && !segs.includes(g)) segs.push(g); }
  if (!segs.length) return null;
  const gAt = (s) => segFor(ctx, s, KEY);
  const flat = (x, s) => { const y = fs.at(x, s); return [fs.nx, fs.ny, fs.nz, y]; };
  // one egg mop at (x, s): near the route the full mop (instanced, swaying), out in the beds the cheap one
  const mopAt = (x, s, scale, lo) => {
    const n = flat(x, s), y0 = n[3], ib = lo ? pick(rng, mopsLo) : pick(rng, mops), t = ib.tpl;
    const sc = scale * (0.85 + 0.4 * rng()), R = upTo(mix3([0, 1, 0], [n[0], n[1], n[2]], 0.8), rng() * TAU), P = [x, y0, s];
    seat(fs, t, R, sc, sc * (0.8 + 0.4 * rng()), sc, P, null, 0.03);
    if (!clearBox(pc, P[0], P[2], P[1], P[1] + t.maxY * sc, t.r * sc, SOFT)) return false;
    return iput(ctx, ib, P[0], P[1], P[2], R, sc, sc, sc, pick(rng, MOPC));
  };
  const deadAt = (x, s) => {
    const n = flat(x, s), ib = pick(rng, dead), t = ib.tpl, sc = 0.9 + 0.35 * rng(), R = upTo([n[0], n[1], n[2]], rng() * TAU), P = [x, n[3], s];
    seat(fs, t, R, sc, sc, sc, P, null, 0.004);
    return iput(ctx, ib, P[0], P[1], P[2], R, sc, sc, sc, [1, 1, 1]);
  };

  // ---- the listed beds: dense mops, spent squid among them, a POI each
  for (const g of segs) {
    for (const B of srBeds(g)) {
      if (B.s < ctx.s0 - B.r || B.s > ctx.s0 + CHUNK + B.r) continue;
      if (B.s >= ctx.s0 && B.s < ctx.s0 + CHUNK) {
        pois.push({ type: 'squid-bed', x: B.x, y: fs.at(B.x, B.s), s: B.s, r: B.r, data: { name: 'Squid egg bed' } });
        labels.push(['Squid egg bed', B.x, fs.at(B.x, B.s) + 0.6, B.s]);
      }
      const area = Math.PI * B.r * B.r, nM = Math.round(area * 1.2 * tk * bk);
      for (let k = 0; k < nM; k++) {
        if (Y.over()) { yield; Y.reset(); }
        const a = rng() * TAU, d = B.r * 1.25 * Math.sqrt(rng()), x = B.x + Math.cos(a) * d, s = B.s + Math.sin(a) * d;
        if (s < ctx.s0 || s >= ctx.s0 + CHUNK || gAt(s) !== g) continue;
        const w = srBedAt(g, x, s);
        if (rng() > w) continue;
        // (clumps: a mop often has one or two neighbours leaning against it)
        if (mopAt(x, s, 1.5 + 0.6 * w, false) && rng() < 0.45) mopAt(x + (rng() - 0.5) * 0.6, s + (rng() - 0.5) * 0.6, 1.3, false);
      }
      for (let k = 0, nd = Math.round((2 + 3 * rng()) * bk); k < nd; k++) {
        if (Y.over()) { yield; Y.reset(); }
        const a = rng() * TAU, d = B.r * Math.sqrt(rng()), x = B.x + Math.cos(a) * d, s = B.s + Math.sin(a) * d;
        if (s >= ctx.s0 && s < ctx.s0 + CHUNK) deadAt(x, s);
      }
    }
  }
  yield;
  // ---- the spawning ground beyond: mops wherever the bed field says, thinning out with distance
  const nOut = Math.round(900 * tk * bk);
  for (let k = 0; k < nOut; k++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + rng() * CHUNK, g = gAt(s);
    if (!g) continue;
    const off = (rng() < 0.5 ? -1 : 1) * (6 + Math.pow(rng(), 1.4) * 34), x = pc.x(s) + off, w = srBedAt(g, x, s);
    if (rng() > w * ctx.weightOf(s, KEY)) continue;
    mopAt(x, s, 1.4 + 0.5 * w, Math.abs(off) > 14);
    if (rng() < 0.015) deadAt(x + 0.5, s);
  }
  yield;
  // ---- between the beds: sand dollar patches (standing on edge, half buried), sea pens, tube anemones, bat stars, boulders
  const nP = Math.round(14 * bk);
  for (let p = 0; p < nP; p++) {
    if (Y.over()) { yield; Y.reset(); }
    const s = ctx.s0 + 4 + rng() * (CHUNK - 8), g = gAt(s);
    if (!g) continue;
    const cx = pc.x(s) + (rng() - 0.5) * 2 * (2 + 26 * rng()), u = rng();
    if (srBedAt(g, cx, s) > 0.3) continue;
    if (u < 0.35) { // a sand-dollar bed: dozens on edge, all leaning the same way (into the current)
      const yaw = (g.seed & 255) / 255 * TAU, n = Math.round((40 + 50 * rng()) * tk), R0 = 1.5 + 2 * rng();
      for (let k = 0; k < n; k++) {
        if (Y.over()) { yield; Y.reset(); }
        const a = rng() * TAU, d = R0 * Math.sqrt(rng()), x = cx + Math.cos(a) * d, ss = s + Math.sin(a) * d;
        if (ss < ctx.s0 || ss >= ctx.s0 + CHUNK) continue;
        const nn = flat(x, ss), edge = rng() < 0.7, tl = edge ? 1.0 + 0.35 * rng() : 0.1 * rng();
        const R = upTo(mix3([0, 1, 0], [Math.sin(yaw) * Math.sin(tl), Math.cos(tl), Math.cos(yaw) * Math.sin(tl)], 1), rng() * 0.6), sc = 0.9 + 0.3 * rng(), P = [x, nn[3], ss];
        seat(fs, doll.tpl, R, sc, sc, sc, P, null, edge ? 0.02 : 0.003);
        iput(ctx, doll, P[0], P[1], P[2], R, sc, sc, sc, pick(rng, DOLL));
      }
    } else if (u < 0.6) { // a stand of sea pens
      for (let k = 0, n = Math.round((5 + 8 * rng()) * tk); k < n; k++) {
        if (Y.over()) { yield; Y.reset(); }
        const x = cx + (rng() - 0.5) * 3, ss = s + (rng() - 0.5) * 3;
        if (ss < ctx.s0 || ss >= ctx.s0 + CHUNK) continue;
        const ib = pick(rng, pens), sc = 0.8 + 0.5 * rng(), R = upTo([0, 1, 0], rng() * TAU), P = [x, fs.at(x, ss), ss];
        seat(fs, ib.tpl, R, sc, sc, sc, P, null, 0.03);
        if (clearBox(pc, P[0], P[2], P[1], P[1] + ib.tpl.maxY * sc, 0.1, SOFT)) iput(ctx, ib, P[0], P[1], P[2], R, sc, sc, sc, [1, 1, 1]);
      }
    } else if (u < 0.8) { // tube anemones, a few metres apart
      for (let k = 0, n = 2 + ((rng() * 4) | 0); k < n; k++) {
        if (Y.over()) { yield; Y.reset(); }
        const x = cx + (rng() - 0.5) * 5, ss = s + (rng() - 0.5) * 5;
        if (ss < ctx.s0 || ss >= ctx.s0 + CHUNK) continue;
        const ib = pick(rng, anem), sc = 1.0 + 0.6 * rng(), R = upTo([0, 1, 0], rng() * TAU), P = [x, fs.at(x, ss), ss];
        seat(fs, ib.tpl, R, sc, sc * (1 + 0.5 * rng()), sc, P, null, 0.03);
        if (clearBox(pc, P[0], P[2], P[1], P[1] + ib.tpl.maxY * sc * 1.5, ib.tpl.r * sc, SOFT)) iput(ctx, ib, P[0], P[1], P[2], R, sc, sc, sc, [1, 1, 1]);
      }
    } else if (u < 0.9) { // bat stars
      for (let k = 0, n = 2 + ((rng() * 5) | 0); k < n; k++) {
        if (Y.over()) { yield; Y.reset(); }
        const x = cx + (rng() - 0.5) * 4, ss = s + (rng() - 0.5) * 4;
        if (ss < ctx.s0 || ss >= ctx.s0 + CHUNK) continue;
        const nn = flat(x, ss), ib = pick(rng, stars), sc = 0.12 + 0.06 * rng(), R = upTo([nn[0], nn[1], nn[2]], rng() * TAU), P = [x, nn[3], ss];
        seat(fs, ib.tpl, R, sc, sc, sc, P, null, 0.012);
        iput(ctx, ib, P[0], P[1], P[2], R, sc, sc, sc, pick(rng, STAR));
      }
    } else { // a low boulder or two breaking the sand
      for (let k = 0, n = 1 + ((rng() * 2) | 0); k < n; k++) {
        if (Y.over()) { yield; Y.reset(); }
        const x = cx + (rng() - 0.5) * 3, ss = s + (rng() - 0.5) * 3;
        if (ss < ctx.s0 || ss >= ctx.s0 + CHUNK) continue;
        const nn = flat(x, ss), t = pick(rng, G.rock), sc = 0.35 + 0.5 * rng(), sy = sc * (0.7 + 0.4 * rng()), R = upTo(mix3([0, 1, 0], [nn[0], nn[1], nn[2]], 0.6), rng() * TAU), P = [x, nn[3], ss];
        seat(fs, t, R, sc, sy, sc, P, null, 0.06);
        if (clearBox(pc, P[0], P[2], P[1], P[1] + t.maxY * sy, t.r * sc, SOLID)) put(ctx, st, t, P[0], P[1], P[2], R, sc, sy, sc, pick(rng, ROCKC), 0.6);
      }
    }
  }
  return { batches: [st, ...mops, ...mopsLo, ...dead, doll, ...pens, ...anem, ...stars], labels, pois };
}

export function register(terrain, env) {
  unit('squidrun', () => init(env.tier));
  addStaged(terrain, 'srA', layout, 24);
}
