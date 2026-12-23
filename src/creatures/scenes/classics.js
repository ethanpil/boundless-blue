// One staged visit for each of the older zones (jellylake has its own camera arc in moments.js): a few of the zone's own
// animals come in, keep company with the craft a few metres off the lens, and leave again. `VISITS` lists them; every
// visit is one choreography with different numbers:
//   the animals swim round the line of travel (radius R, height RY, w rad/s; w 0: abreast) at D metres ahead, D going
//   from D[0] to D[1] over the T seconds the visit lasts. They come in from behind, from the side (beyond the edge
//   of the picture: in clear water nothing may fade in where it can be seen) or, in lamp-lit water, out of the dark ahead; `spin` turns
//   them about their own length as they circle (seals and sea lions), `loop` makes them loop backward (manta), `trail`
//   leaves bubbles.
// Debug: ?event=<kind>.
import { Stage, note, clamp, smooth, wrap } from './stage.js';

import { Obstacles } from '../../obstacles.js';

const TAU = Math.PI * 2, _q = [];
// side: with w 0, metres off the route line on the side it came up (one big animal beside the lens).
// zoom: lens factor for small ones (1.12).
// n: animals by tier; from: 'behind' | 'side' | 'ahead'; y: height of the circle's middle over the route; v: extra speed at most
const VISITS = {
  polar: { first: [5, 9], gap: [22, 40], day: false, acts: {
    penguinrush: { hemi: 'S', key: 'adeliePenguin', n: [6, 8, 10, 12], from: 'behind', D: [3.2, 7], R: 1.7, RY: 1.0, y: 0.3, w: 0.75, T: 17, trail: 3, v: 3, note: 'Penguins rushing past' },
    emperorflight: { hemi: 'S', key: 'emperorPenguin', n: [3, 4, 5, 5], from: 'behind', D: [3.4, 6], R: 1.8, RY: 1.0, y: 0.2, w: 0.5, T: 17, trail: 3, v: 2.4, note: 'Emperor penguins' },
    belugadance: { hemi: 'N', key: 'beluga', n: [3, 3, 4, 4], from: 'side', D: [7, 8.5], R: 3.0, RY: 1.2, y: -0.3, w: 0.28, T: 24, spin: 0.35, v: 2, note: 'Belugas come over for a look' },
    walrusdive: { hemi: 'N', key: 'walrus', n: [2, 2, 3, 3], from: 'behind', D: [4.2, 6.2], R: 1.9, RY: 0.8, y: -0.1, w: 0.32, T: 22, spin: 0.5, trail: 2, v: 2, note: 'Walruses dive past' },
    whitevisit: { hemi: 'N', key: 'narwhal', n: [2, 3, 3, 3], from: 'side', D: [8, 9.5], R: 3.2, RY: 0.9, y: -0.8, w: 0.18, T: 22, v: 2, note: 'Narwhals' },
  } },
  iceedge: { first: [5, 9], gap: [22, 40], acts: {
    narwhalrise: { key: 'narwhal', n: [3, 3, 4, 4], from: 'side', D: [7.5, 9], R: 3.1, RY: 0.9, y: -0.9, w: 0.2, T: 22, v: 2, note: 'Narwhals rising along the ice' },
    icewalrus: { key: 'walrus', n: [2, 2, 3, 3], from: 'behind', D: [4.2, 6.2], R: 1.9, RY: 0.8, y: -0.1, w: 0.32, T: 22, spin: 0.5, trail: 2, v: 2, note: 'Walruses dive past' },
    harpspin: { key: 'harpSeal', n: [2, 3, 3, 4], from: 'behind', D: [3.6, 5], R: 1.8, RY: 1.1, y: 0, w: 0.7, T: 18, spin: 1, trail: 1, v: 2.4, note: 'Harp seals at play' },
    icebelugas: { key: 'beluga', n: [3, 3, 4, 4], from: 'side', D: [7, 8.5], R: 3.0, RY: 1.2, y: -0.3, w: 0.28, T: 24, spin: 0.35, v: 2, note: 'Belugas come over for a look' },
  } },
  anemone: { first: [6, 10], gap: [22, 40], day: true, acts: {
    raysquadron: { key: 'eagleRay', room: 1, n: [3, 3, 4, 5], from: 'behind', D: [4.6, 8], R: 2.6, RY: 0.5, y: 0.7, w: 0, T: 16, v: 2, note: 'Eagle rays in formation' },
    turtlepair: { key: 'greenTurtle', n: [1, 2, 2, 2], from: 'side', D: [1.9, 2.4], R: 1.4, RY: 0.4, y: 0.1, w: 0, side: 2.3, T: 22, v: 1, note: 'Green turtles over the anemones' },
  } },
  hadal: { first: [6, 10], gap: [16, 30], acts: {
    snailfishgather: { key: 'snailfish', n: [6, 7, 9, 11], from: 'ahead', D: [2.1, 1.9], R: 1.1, RY: 0.55, y: -0.15, w: 0.14, T: 30, v: 0.8, note: 'Snailfish drawn to the lights' },
    cuskglide: { key: 'cuskEel', n: [2, 3, 3, 4], from: 'behind', D: [1.9, 2.8], R: 0.9, RY: 0.4, y: -0.2, w: 0.2, T: 22, v: 0.8, note: 'Cusk-eels gliding through the lamps' },
  } },
  vents: { first: [6, 10], gap: [20, 36], acts: {
    squidjets: { key: 'glowSquid', n: [6, 8, 10, 12], from: 'behind', D: [2.6, 4.6], R: 1.5, RY: 0.9, y: 0.2, w: 0.5, T: 18, v: 2, note: 'Glowing squid stream past' },
    ghostsharks: { key: 'chimaera', n: [2, 3, 3, 4], from: 'ahead', D: [2.8, 3.4], R: 1.4, RY: 0.6, y: -0.1, w: 0.18, T: 22, v: 1.2, note: 'Chimaeras circling in the light' },
  } },
  brinepool: { first: [6, 10], gap: [20, 36], acts: {
    eelribbons: { key: 'seepEel', n: [4, 5, 6, 7], from: 'behind', D: [2.3, 3.6], R: 1.2, RY: 0.6, y: -0.1, w: 0.3, T: 22, v: 1.2, note: 'Eels weaving over the brine' },
  } },
  tidepool: { first: [4, 8], gap: [12, 24], day: true, acts: {
    garibaldis: { key: 'garibaldi', n: [5, 6, 7, 8], from: 'behind', D: [2.2, 2.6], R: 1.1, RY: 0.35, y: 0, w: 0.25, T: 18, v: 0.9, note: 'Garibaldi crowd the lens' },
    sealcall: { key: 'harbourSeal', n: [1, 1, 2, 2], from: 'behind', D: [3.3, 3.8], R: 0.9, RY: 0.3, y: 0.1, w: 0.45, T: 18, spin: 1, trail: 1, v: 1.6, note: 'A harbour seal drops in' },
    opaleyerush: { key: 'opaleye', n: [7, 9, 11, 13], from: 'behind', D: [2.2, 4.2], R: 1.3, RY: 0.35, y: 0.05, w: 0.4, T: 15, v: 1.8, note: 'Opaleye stream through the pools' },
    leopardvisit: { key: 'leopardShark', n: [1, 2, 2, 3], from: 'behind', D: [2, 2.8], R: 1.2, RY: 0.2, y: -0.1, w: 0, side: 1.6, T: 18, v: 1.2, note: 'Leopard sharks in with the tide' },
  } },
  coldcoral: { first: [5, 9], gap: [12, 24], acts: {
    sixgillpass: { key: 'sixgill', n: [1, 1, 1, 1], from: 'behind', D: [2.6, 4.6], R: 1.6, RY: 0.2, y: 0, w: 0, side: 2.6, T: 24, v: 1.2, note: 'A sixgill shark cruises by' },
    redfishcrowd: { key: 'redfish', n: [8, 10, 12, 14], from: 'ahead', D: [2.4, 2.9], R: 1.5, RY: 0.7, y: -0.1, w: 0.16, T: 24, v: 0.9, note: 'Redfish gather in the lamps' },
    coralrabbits: { key: 'rabbitfish', n: [2, 3, 4, 4], from: 'behind', D: [2.6, 3.6], R: 1.4, RY: 0.5, y: -0.1, w: 0.2, T: 20, v: 1.3, note: 'Rabbit fish gliding over the coral' },
    coralgiant: { key: 'greenlandShark', n: [1, 1, 1, 1], from: 'behind', D: [3.4, 5], R: 1.6, RY: 0.2, y: -0.1, w: 0, side: 3.1, T: 24, v: 0.9, note: 'A Greenland shark out of the dark' },
  } },
  deepplain: { first: [5, 9], gap: [12, 24], acts: {
    sixgillvisit: { key: 'sixgill', n: [1, 1, 1, 1], from: 'behind', D: [2.6, 4.6], R: 1.6, RY: 0.2, y: 0, w: 0, side: 2.6, T: 24, v: 1.2, note: 'A sixgill shark cruises by' },
    rattailring: { key: 'rattail', n: [5, 6, 7, 8], from: 'ahead', D: [2.4, 3], R: 1.5, RY: 0.55, y: -0.2, w: 0.2, T: 22, v: 1, note: 'Rattails circle the lamps' },
    plainghosts: { key: 'chimaera', n: [2, 3, 3, 4], from: 'behind', D: [2.4, 3.2], R: 1.3, RY: 0.5, y: -0.1, w: 0.2, T: 20, v: 1.2, note: 'Chimaeras glide through the lamps' },
    plaingiant: { key: 'sleeperShark', n: [1, 1, 1, 1], from: 'behind', D: [3, 4.4], R: 1.6, RY: 0.2, y: -0.2, w: 0, side: 2.8, T: 24, v: 0.9, note: 'A sleeper shark cruises past' },
  } },
  abyss: { first: [6, 10], gap: [14, 28], acts: {
    lanternstream: { key: 'lanternfish', n: [14, 18, 22, 26], from: 'behind', D: [1.2, 2], R: 0.7, RY: 0.45, y: 0.05, w: 0.45, T: 16, v: 1.4, zoom: 1.6, note: 'Lanternfish stream past' },
    squidflight: { key: 'glowSquid', n: [5, 7, 8, 10], from: 'behind', D: [1.9, 3], R: 1.1, RY: 0.65, y: 0.15, w: 0.5, T: 18, v: 1.8, zoom: 1.45, note: 'Glowing squid stream past' },
    gulpervisit: { key: 'gulperEel', n: [1, 1, 2, 2], from: 'ahead', D: [1.7, 2], R: 0.6, RY: 0.35, y: 0, w: 0.22, T: 24, v: 0.8, zoom: 1.4, note: 'A gulper eel in the lights' },
    anglerlights: { key: 'anglerfish', n: [2, 3, 3, 4], from: 'ahead', D: [1.8, 2], R: 0.8, RY: 0.45, y: 0, w: 0.2, T: 22, v: 0.8, zoom: 1.35, note: 'Anglerfish with their lures lit' },
  } },
  cave: { first: [5, 9], gap: [14, 26], acts: {
    silvertarpon: { key: 'tarpon', n: [3, 4, 5, 6], from: 'behind', D: [3.2, 5], R: 1.3, RY: 0.5, y: 0, w: 0.35, T: 18, v: 2, note: 'Tarpon turning in the light' },
    sweeperveil: { key: 'sweeper', n: [14, 18, 22, 26], from: 'ahead', D: [1.8, 2.3], R: 1.0, RY: 0.7, y: 0, w: 0.35, T: 18, v: 1.2, note: 'A veil of sweepers' },
    nursecall: { key: 'nurseShark', n: [1, 1, 1, 2], from: 'behind', D: [2.4, 3.4], R: 1.1, RY: 0.2, y: -0.2, w: 0, side: 1.8, T: 20, v: 1, note: 'A nurse shark leads the way' },
  } },
  champagne: { first: [5, 9], gap: [16, 30], day: true, acts: {
    bubbleturtles: { key: 'hawksbill', n: [1, 2, 2, 2], from: 'side', D: [1.8, 2.3], R: 1.2, RY: 0.4, y: 0.1, w: 0, side: 2.1, T: 22, v: 1, note: 'Hawksbills among the bubbles' },
    trevallyrush: { key: 'bluefinTrevally', n: [6, 7, 9, 10], from: 'behind', D: [3, 6], R: 1.9, RY: 0.8, y: 0.3, w: 0.5, T: 15, v: 3, note: 'Bluefin trevally race through' },
    mimicbubbles: { mimic: true, note: 'A mimic octopus: flatfish, lionfish, sea snake' },
    cuttleparade: { key: 'cuttlefish', n: [3, 4, 5, 5], from: 'ahead', D: [1.8, 2.2], R: 1.0, RY: 0.35, y: 0, w: 0.14, T: 22, v: 0.8, note: 'Cuttlefish on parade' },
  } },
  lostcity: { first: [5, 9], gap: [12, 24], acts: {
    wreckfishguard: { key: 'wreckfish', n: [3, 4, 5, 5], from: 'ahead', D: [3.2, 3.8], R: 1.7, RY: 0.6, y: 0, w: 0.2, T: 22, v: 1.2, note: 'Wreckfish come to the lights' },
    towereels: { key: 'cutthroatEel', n: [4, 5, 6, 7], from: 'behind', D: [1.9, 2.7], R: 1.0, RY: 0.5, y: 0, w: 0.3, T: 20, v: 1.2, zoom: 1.35, note: 'Eels winding between the towers' },
    towersquid: { key: 'glowSquid', n: [5, 6, 8, 9], from: 'behind', D: [2, 3.2], R: 1.2, RY: 0.7, y: 0.2, w: 0.5, T: 17, v: 1.9, zoom: 1.4, note: 'Squid flash past the towers' },
  } },
  sandflat: { first: [5, 9], gap: [20, 36], day: true, acts: {
    mimic: { mimic: true, note: 'A mimic octopus: flatfish, lionfish, sea snake' },
    sandrays: { key: 'eagleRay', room: 1, n: [3, 3, 4, 5], from: 'behind', D: [5, 8.5], R: 3.5, RY: 0.9, y: 0.3, w: 0, T: 16, v: 2, note: 'Eagle rays in formation' },
    sandturtle: { key: 'greenTurtle', n: [1, 1, 2, 2], from: 'side', D: [1.9, 2.4], R: 1.4, RY: 0.4, y: -0.1, w: 0, side: 2.3, T: 22, v: 1, note: 'A green turtle over the sand' },
  } },
  pelagic: { first: [8, 14], gap: [26, 46], day: true, acts: {
    leathervisit: { key: 'leatherback', n: [1, 1, 1, 1], from: 'side', D: [2.6, 3.2], R: 1.5, RY: 0.4, y: 0, w: 0, side: 3, T: 24, v: 1.2, note: 'A leatherback turtle alongside' },
    makopass: { key: 'mako', n: [1, 1, 2, 2], from: 'behind', D: [3.4, 6.5], R: 1.8, RY: 0.3, y: 0, w: 0, side: 2.6, T: 17, v: 3, note: 'Mako sharks fly past' },
  } },
  mangrove: { first: [6, 10], gap: [22, 40], acts: {
    sawvisit: { key: 'sawfish', n: [1, 1, 1, 1], from: 'behind', D: [2.8, 4.4], R: 1.5, RY: 0.15, y: -0.3, w: 0, side: 2.8, T: 22, v: 1.1, note: 'A sawfish glides by' },
    puppack: { key: 'lemonShark', n: [4, 5, 6, 7], from: 'behind', D: [2.4, 3.8], R: 1.6, RY: 0.35, y: 0, w: 0.4, T: 20, v: 1.4, note: 'Lemon shark pups on patrol' },
    tarponflash: { key: 'tarpon', n: [3, 4, 5, 6], from: 'behind', D: [3.6, 6.5], R: 1.8, RY: 0.35, y: 0.1, w: 0.35, T: 16, v: 2.6, note: 'Tarpon flash through' },
  } },
  kelp: { first: [5, 9], gap: [22, 40], day: true, acts: {
    kelpdancers: { key: 'seaLion', n: [3, 3, 4, 5], from: 'behind', D: [3.4, 5], R: 1.8, RY: 1.2, y: 0.2, w: 0.85, T: 19, spin: 1, trail: 2, v: 3, note: 'Sea lions dancing through the kelp' },
    batraypass: { key: 'batRay', room: 2, n: [3, 3, 4, 5], from: 'behind', D: [3.6, 6], R: 2.8, RY: 0.8, y: 0, w: 0.12, T: 17, v: 1.6, note: 'Bat rays gliding by' },
  } },
  seamount: { first: [5, 9], gap: [22, 40], day: true, acts: {
    tunastorm: { key: 'yellowfin', n: [8, 10, 12, 14], from: 'behind', D: [4, 10], R: 2.6, RY: 1.4, y: 0.3, w: 0.45, T: 15, v: 5, note: 'Yellowfin tuna storm through' },
    summitmanta: { key: 'manta', room: 1.3, n: [1, 1, 2, 2], from: 'side', D: [5.2, 5.2], R: 4.6, RY: 0.2, y: -0.9, w: 0, T: 24, loop: true, v: 1.6, note: 'Manta looping' },
  } },
  reef: { first: [6, 10], gap: [22, 40], day: true, acts: {
    reefmantas: { key: 'manta', room: 1.3, n: [1, 1, 2, 2], from: 'side', D: [5.2, 5.2], R: 4.6, RY: 0.2, y: -0.2, w: 0, T: 24, loop: true, v: 1.6, note: 'Manta looping' },
    sharkescort: { key: 'reefShark', n: [3, 3, 4, 5], from: 'behind', D: [4, 6.5], R: 2.3, RY: 0.7, y: 0.4, w: 0.22, T: 18, v: 2, note: 'Reef sharks fall in beside the craft' },
    reefturtles: { key: 'greenTurtle', n: [1, 2, 2, 2], from: 'side', D: [1.9, 2.4], R: 1.4, RY: 0.5, y: 0.2, w: 0, side: 2.3, T: 22, v: 1, note: 'Green turtles alongside' },
  } },
};

class Visit extends Stage {
  constructor(dir, zone) {
    const V = VISITS[zone], kinds = Object.keys(V.acts);
    super(dir, { zone, kinds, bag: kinds, first: V.first, gap: V.gap, day: V.day });
    for (const k of kinds) this[k] = V.acts[k].mimic ? (c) => this._mimic(c, V.acts[k]) : (c) => this.visit(c, V.acts[k]);
  }

  visit(c, o) {
    const dir = this.dir, sh = dir.sys.shape;
    if (o.hemi && dir.hemi(dir.region(c.s)) !== o.hemi) return null;
    if (!dir.sys.cache.has(dir.species(o.key), 0)) { dir.sys.wantLod(dir.species(o.key), 0); return null; } // (built in idle time, never in this frame)
    const n = this.fit(o.key, this.tierN(o.n), 1);
    if (!n) return null;
    const behind = o.from === 'behind', beside = o.from === 'side', psi0 = Math.atan2(c.fx, c.fz) + (behind ? 0 : Math.PI);
    // beside the picture's edge, whatever the window's shape: all on one side, the nearest one first
    const cam = dir.sys.env.camera, half = Math.tan((cam ? cam.fov : 60) * Math.PI / 360) * Math.max(1, cam ? cam.aspect : 1.8), sd = dir.rng() < 0.5 ? -1 : 1;
    const at = (k) => {
      const L = dir.species(o.key).size[1];
      if (beside) {
        const f = 2 + 0.5 * o.D[0] + 0.5 * (k % 3), s = c.s + f, x = sh.pathX(s) + sd * (f * half * 1.25 + 2.5 + L * 0.7 + (0.8 + 0.6 * L) * k);
        return [x, clamp(sh.pathY(s) + o.y + (dir.rng() - 0.5) * o.RY, sh.floorAt(x, s) + 0.6, dir.sys.U.uSurfaceY.value - 0.5), s, Math.atan2(-sd, -0.35), Math.max(1, c.speed)];
      }
      const f = behind ? -(5 + L * 0.4 + Math.max(1.1, 0.6 * L * (o.room || 0.8)) * k) : o.D[0] + 11 + 1.3 * k, side = k % 2 ? 1 : -1, s = Math.max(1, c.s + f), wide = behind ? Math.max(1.6 + L * 0.5, Math.min(3.4, o.R + 1.4)) : o.R * 0.8;
      const x = sh.pathX(s) + side * wide * (0.75 + 0.25 * dir.rng());
      return [x, clamp(sh.pathY(s) + o.y + (dir.rng() - 0.5) * o.RY, sh.floorAt(x, s) + 0.6, dir.sys.U.uSurfaceY.value - 0.5), s, psi0, c.speed + (behind ? 1.2 : 0)];
    };
    const actors = this.flock(o.key, c, n, at, { interest: 1.4 });
    if (!actors.length) return null;
    for (const a of actors) {
      const L = a.L;
      a.agil = L > 3 ? 1.8 : 2.6; a.acc = 4; a.dec = 4; a.mp = 0.75; a.ph = (a.k / n) * TAU + 0.5; a.ds = 0.45 * L * ((a.k * 0.618) % 1 - 0.5) * (n > 4 ? 3 : 1.5);
      a.o = a.k - (n - 1) / 2; a.side = beside ? sd : a.k % 2 ? 1 : -1; // (the side it starts on, see at())
      a.clear = L > 3 ? 1.4 : clamp(0.55 + L * 0.35, 0.6, 1.1);
    }
    this.cam.pmax = 0.55; note(dir.sys, o.note);
    return { actors, o, dir: dir.rng() < 0.5 ? 1 : -1, in: 0, zoom: o.zoom || 1.12, tick: this._go.bind(this) };
  }

  // The mimic octopus on the sand just ahead of the lens: it glides off as a flatfish, lifts off as a lionfish, and lies
  // in a burrow as a sea snake, with a moment as itself between them. The craft slows to a crawl for it.
  _mimic(c, o) {
    const dir = this.dir, sys = dir.sys, sh = sys.shape;
    if (!sys.cache.has(dir.species('mimicOctopus'), 0)) { sys.wantLod(dir.species('mimicOctopus'), 0); return null; }
    if (!this.fit('mimicOctopus', 1, 1)) return null;
    const reg = sys.env && sys.env.obstacles; let at = null;
    for (let k = 0; k < 14 && !at; k++) { // smooth ground, clear of rock along the whole way it will take
      const s = c.s + 15 + 0.6 * k, x = sh.pathX(s) + (k % 2 ? 1 : -1) * (0.9 + 0.1 * k);
      let ok = sh.pathY(s) - sh.floorAt(x, s) < 6;
      for (let j = 0; j < 9 && ok; j++) {
        const y = sh.floorAt(x, s + j) + 0.25;
        ok = sh.floorNormal(x, s + j).y > 0.93;
        if (ok && reg) { reg.query(x, s + j, 1.6, _q); for (const q of _q) if (Obstacles.dist(q, x, y, s + j) < (j > 1 ? 1.3 : 0.5)) ok = false; } // (it weaves as a flatfish)
      }
      if (ok) at = [x, s];
    }
    if (!at) return null;
    const [x, s] = at, e = this.group('mimicOctopus', c, x, sh.floorAt(x, s) + 0.1, s, 1, { kind: 'octo', route: 'hold', zone: 'floor', orbit: null, spread: 0.2, interest: 1.4 });
    if (!e) return null;
    e.MIM = new Float64Array([0, x, 0, -s, Math.atan2(c.fx, c.fz) + 0.9]);
    let low = 1; // down to the sand with it, but not through what stands under the route on the way there
    for (let d = 1; d < s - c.s + 6 && low > 0; d += 0.8) {
      const q = c.s + d, X = sh.pathX(q), Y = sh.pathY(q);
      reg && reg.query(X, q, 1.2, _q);
      for (let j = 0; reg && j < _q.length; j++) { // (its own height within a metre of the line)
        const b = _q[j]; let y = Y - 3;
        while (y < Y - 0.6 && Obstacles.dist(b, X, y + 0.8, q) < 0.9) y += 0.2;
        if (y > Y - 3) low = Math.min(low, clamp((Y - 0.6 - y - 0.2) / 1.4, 0, 1));
      }
    }
    this.cam.pmax = 0.8; this.cam.brake = true; this.cam.alt = -0.6 - 1.4 * low; this.cam.low = low; this.cam.pmin = -0.85; note(sys, o.note);
    return { e, q: 0, run: 0, sd: x > sh.pathX(s) ? -1 : 1, yaw: e.MIM[4], zoom: 1.9, tick: this._mimicGo.bind(this), end: () => { e.MIM = null; } };
  }
  _mimicGo(A, c, dt) {
    const e = A.e, M = e.MIM, sh = this.dir.sys.shape, far = (M[1] - c.x) * c.fx + (M[3] - c.z) * c.fz;
    if (e.done || A.q > 34 || far < -0.3) return false;
    if (far < 6) A.q += dt; // (its act begins when the craft is near)
    const t = A.q;
    e.unseen = 0;
    // [disguise, from, to]: about a second and a half in and out of each
    const part = (a, b) => Math.min(smooth((t - a) / 1.6), smooth((b - t) / 1.4));
    const flat = part(4, 14), lion = part(15, 22.5), snake = part(24.5, 32.5), w = Math.max(flat, lion, snake);
    M[0] = w > 0.004 ? 2 * (flat === w ? 1 : lion === w ? 2 : 3) + 0.998 * w : 0;
    // (it keeps ahead of a craft that has not stopped yet, but only over the ground it chose: 8 m)
    const v = A.run < 8 ? Math.max(0.3 * flat + 0.2 * lion, far < 3.3 ? Math.min(1.2, c.speed) * (1 - snake) : 0) : 0, s = -M[3] + v * dt, along = Math.atan2(sh.pathX(s + 1) - sh.pathX(s - 1), -2);
    A.run += v * dt;
    const w1 = flat * 0.62 * A.sd * Math.cos((t - 4) * 0.7), dx = sh.pathX(s) - sh.pathX(s - v * dt) + w1 * dt; // it glides to and fro across the view
    M[1] += dx; M[3] = -s;
    A.yaw += wrap((flat > 0.05 ? Math.atan2(dx, -v * dt) : lion > 0 ? along + 2.2 : along + 0.5) - A.yaw) * Math.min(1, dt * 1.6); M[4] = A.yaw;
    M[2] = e.SZ[0] * (0.06 * flat * (1 + Math.sin(t * 2.2)) + 0.75 * lion - 0.2 * snake);
    if (t > 4 && !A.marked) { A.marked = true; this.mark(); }
    this.gaze(M[1], sh.floorAt(M[1], s) + M[2] - 0.05, M[3], dt, 0.95 * smooth(A.t / 2) * smooth((34 - t) / 2.5), clamp((far - 3.8) / 5, 0.02, 0.85), 2);
    return true;
  }

  _go(A, c, dt) {
    const o = A.o, sh = this.dir.sys.shape, sy = this.dir.sys.U.uSurfaceY.value;
    let live = 0, mx = 0, my = 0, mz = 0, ahead = 0;
    if (A.t > o.T + 12) return false;
    this._apart(A, dt);
    for (const a of A.actors) {
      if (a.e.done || a.e.dying) return false;
      live++; a.t += dt;
      const out = A.t - o.T - a.k * 0.12;
      const D = o.D[0] + (o.D[1] - o.D[0]) * smooth(A.t / o.T) + a.ds + (o.w ? 0 : Math.abs(a.o) * 0.8);
      const th = a.ph + A.dir * o.w * A.t, w = o.w ? 1 : 0;
      let sT = c.s + D, dx = w ? Math.cos(th) * o.R : o.side ? a.side * o.side + a.o * o.R * 0.8 : a.o * o.R * 0.8, dy = w ? Math.sin(th) * o.RY : 0.35 * o.RY * Math.sin(A.t * 0.6 + a.k * 2);
      if (a.st === 9) { this._loop(a, c, dt, sh.pathX(sT) + dx, sh.pathY(sT) + o.y, -sT); }
      else {
        if (out > 0 && !a.off) { a.off = true; a.side = dx < 0 ? -1 : 1; }
        if (out > 0) dx += a.side * Math.min(9, out * out * 0.9 + out); // (they peel off to their own side)
        // coming up from behind it keeps to its own side of the lens until its whole body is past
        const fwd = (a.x - c.x) * c.fx + (a.z - c.z) * c.fz;
        if (fwd < 0.8 + a.L * 0.7) dx = a.side * Math.max(1.3 + a.L * 0.4, dx * a.side);
        // under a roof (caves) or between walls: in toward the line of travel until there is room for the body
        for (let k = 0; k < 3 && sh.ceilingAt(sh.pathX(sT) + dx, sT) - sh.floorAt(sh.pathX(sT) + dx, sT) < 1 + a.L * 0.5; k++) dx *= 0.6;
        const x = sh.pathX(sT) + dx, z = -sT;
        // where it should be, and a point ahead of that along the way to steer by: it swims, it is not dragged
        const gap = (x - a.x) * c.fx + (z - a.z) * c.fz, off = Math.hypot(x - a.x, z - a.z), turned = a.fx * c.fx + a.fz * c.fz;
        const y = clamp(sh.pathY(sT) + o.y + dy, a.over(sh, dt, 0.3), Math.min(sy - 0.25, sh.ceilingAt(x, sT) - 0.35) - 0.12 * a.L);
        const meet = gap > off * 0.5 && turned < 0 ? 0 : 1; // still coming the other way: on toward the lens, then round
        const lead = 1.8 + a.L * 0.9 + 0.35 * a.v;
        if (o.from === 'ahead' && !a.met && a.t < 9) {
          // from ahead: straight at the craft until close, then the turn that brings it round into its place
          const d = a.to(c.x, c.y, c.z);
          if (d < o.D[0] + 1.5 + a.L * 0.8) a.met = true;
          a.seek(dt, sh.pathX(c.s + 2) + a.side * (1.6 + a.L * 0.5), y, c.z, clamp(1 + d * 0.06, 0.6, 1.8));
        } else a.seek(dt, x + c.fx * lead * meet, y + (y - a.y) * 0.6, z + c.fz * lead * meet, clamp(c.speed + clamp(gap * 0.7, -Math.max(1.2, c.speed), o.v), 0.35, c.speed + o.v));
        if (o.spin && A.t < o.T) { // it lies into the circle, belly to its middle: over one circle, one turn about its length
          a.roll += ((th - a.ph) * o.spin - a.roll) * Math.min(1, dt * 2);
        } else if (a.roll) { const r = Math.round(a.roll / TAU) * TAU; a.roll += (r - a.roll) * Math.min(1, dt * 1.2); }
        if (o.trail && a.to(c.x, c.y, c.z) > 2.4 + a.L * 0.4) { a.q += dt * o.trail * (0.5 + 0.5 * Math.sin(a.t * 2.3 + a.k * 2) > 0.45 ? 5 : 0.4); while (a.q > 1) { a.q -= 1; this.trail(a.x - a.fx * a.L * 0.3, a.y + 0.05, a.z - a.fz * a.L * 0.3, a.fx * a.v, 0, a.fz * a.v, 1, 0.3 * a.L); } }
        if (o.loop && out < -7 && a.st === 0 && a.t > 3 && off < 1.8 && turned > 0.8) { a.st = 9; a.t = 0; a.ph0 = a.th; }
        if (a.st === 0 && off < 3) A.in = 1;
      }
      a.write();
      mx += a.x; my += a.y; mz += a.z;
      ahead += (a.x - c.x) * c.fx + (a.z - c.z) * c.fz;
    }
    if (!live) return false;
    mx /= live; my /= live; mz /= live; ahead /= live;
    if (A.in && !A.marked) { A.marked = true; this.mark(); }
    if (ahead > 1.2) this.gaze(mx, my, mz, dt, 0.8 * smooth(A.t / 2) * smooth((o.T + 5 - A.t) / 3), 0.75, 1.6); else this.cam.wT = 0;
    return A.t < o.T + 6;
  }

  // They keep a body's room from each other: the closer they get, the faster they ease apart (posed animals are left out
  // of the general separation). o.room: metres per body length between two middles (rays are wider than long).
  _apart(A, dt) {
    const L = A.actors, room = A.o.room || 0.8;
    for (let i = 1; i < L.length; i++) for (let j = 0; j < i; j++) {
      const a = L[i], b = L[j], need = 0.25 + room * 0.5 * (a.L + b.L), dx = a.x - b.x, dy = (a.y - b.y) * 1.5, dz = a.z - b.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= need * need || a.st === 9 || b.st === 9) continue;
      const d = Math.sqrt(d2) || 1e-3, p = Math.min(1.1, (need - d) / need * 2.6) * dt / d;
      a.x += dx * p; a.y += dy * p * 0.6; a.z += dz * p; b.x -= dx * p; b.y -= dy * p * 0.6; b.z -= dz * p;
    }
  }

  // two or three slow backward loops at a spot that travels ahead of the lens
  _loop(a, c, dt, tx, ty, tz) {
    const w = 1.5, v = 1.5, th = a.ph0 + w * a.t * smooth(a.t / 0.7), k = Math.min(1, dt * 0.45);
    a.th = th; a.v = v; a.yr = 0; a.pr = 0; a._f(); a.pose(dt); a.bank = 0; a.roll = Math.cos(th) < 0 ? Math.PI : 0;
    a.x += a.fx * v * dt + (tx - a.x) * k; a.y += a.fy * v * dt + (ty + 0.9 - a.y) * k; a.z += a.fz * v * dt - c.speed * dt + (tz - a.z) * k;
    if (th - a.ph0 > TAU * 2 - 0.1) { a.st = 1; a.t = 0; a.th = th - Math.round(th / TAU) * TAU; a.roll = 0; this.mark(); }
  }
}

export default Object.keys(VISITS).map((zone) => (dir) => new Visit(dir, zone));
