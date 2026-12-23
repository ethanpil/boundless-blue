// Creature materials: one opaque + one translucent (jelly) program shared by every species.
// All per-species / per-individual variation comes from instanced attributes:
//   aG     (geometry) part id, normalised height v, lateral/u/index, flex/w/distance
//   aCol   packed sRGB colours: dorsal, belly, pattern1, fin
//   aCol2  packed: pattern2 colour, accent (iris / fin edge / glow), [finEdge, finRays, iris], [csLevel, csSharp, glowMode]
//   aPat   pattern1 type, scale, param, pattern2 type
//   aPat2  pattern2 scale, param, sheen (alpha for jellies), floor(glow*10)+roughness
//   aMot   animation mode + 0.1 x style (mot.style, species.js "limbs"), amplitude, waves per length, envelope base
//   aAnim  (dynamic) phase, amplitude scale, turn bend (head / tail / arch, packed), fade
import * as THREE from 'three';
import { applyWater } from '../water.js';
import { patternTexture } from './patfield.js';
import { GAPE_J, GAPE_M } from './build.js';

const VERT_HEAD = /* glsl */`
uniform float uTime;
attribute vec4 aG;
attribute vec4 aCol;
attribute vec4 aCol2;
attribute vec4 aPat;
attribute vec4 aPat2;
attribute vec4 aMot;
attribute vec4 aAnim;
attribute vec4 aVar;   // individual: seed, [girth, back, belly], [fin/tentacle scale, head, maturity] (3 bytes each), pattern intensity
attribute vec4 aVar2;  // individual: scars & fin nicks, wear/fading, barnacles, fluke-pattern strength
varying vec3 vLoc;
varying vec4 vGv;
flat varying vec4 vCol;
flat varying vec4 vCol2;
flat varying vec4 vPat;
flat varying vec4 vPat2;
flat varying vec4 vMot;
flat varying float vFade;
flat varying float vExc;
flat varying vec4 vVar;
flat varying vec4 vVar2;
flat varying float vSail;
#ifdef CR_MODEL
varying vec2 vUvM;
varying vec4 vSkM;   // coarse levels: the skin's colour (sRGB) in place of uv, w = 1
#endif
// --- bluechase --- aAnim.y carries the tail-beat amplitude, plus 16 x k for animals with an excitement level
// (Encounter.SAIL: k = 1..15 for 0..1; k = 0 for all others)
float crAY() { return aAnim.y - 16.0 * floor(aAnim.y * 0.0625); }

void crRotZ(inout vec3 p, inout vec3 n, float x0, float th) {
#ifdef CR_MODEL
  // a modelled flipper turns about its own root (x0, aG.w), softly within the first bit of it. Its triangles reach into
  // the body: those corners (x0 out at 1.9) stay where they are
  if (abs(x0) > 1.5) return;
  vec2 o = vec2(x0, aG.w), q = p.xy - o;
  th *= smoothstep(0.005, 0.07, length(q));
  float c = cos(th), s = sin(th);
  p.xy = o + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c);
  return;
#endif
  float cs = cos(th), sn = sin(th);
  float rx = p.x - x0;
  p.x = x0 + rx * cs;
  p.y += rx * sn;
  n.xy = vec2(n.x * cs - n.y * sn, n.x * sn + n.y * cs);
}

// A paired fin turned about its root h (x, y): up: the stroke's angle (tip up on both sides for +), row: how far the tip swings
// forward (a share of the fin's reach), w: 0 at the root to 1 at the tip.
// A pectoral fin (h.z = 0) swings about its root line, which runs up the flank: every ray by its distance out from the flank
// alone (turned about one point, a tall fin's upper edge went into the body). A pelvic fin hangs from a point.
void crStroke(inout vec3 p, inout vec3 n, vec3 h, float up, float row, float w) {
  vec2 q = p.xy - h.xy; float y0 = h.z < 0.5 ? q.y : 0.0; q.y -= y0; float e = smoothstep(0.0, 0.2, w), th = up * e * (h.x < 0.0 ? -1.0 : 1.0), c = cos(th), s = sin(th);
  p.xy = h.xy + vec2(q.x * c - q.y * s, q.x * s + q.y * c + y0); float zr = length(q) * row * e; p.z += zr / (1.0 + 8.0 * abs(zr)); // (long fins, a lionfish's, sweep less for their length)
  n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c);
}

// The root of this vertex' paired fin (hinge.js): x, y, and 1 for a pelvic fin, 0 for a pectoral, -1 where there is none.
vec3 crHinge() {
#ifdef CR_MODEL
  float k = aG.z - 11.0;
#else
  float k = aG.y - 11.0;
#endif
  if (k < -0.5) return vec3(0.0, 0.0, -1.0);
  float pel = step(32767.5, k); k -= pel * 32768.0;
  float x = floor((k + 0.5) / 256.0);
  return vec3(x / 252.0 - 0.25, (k - x * 256.0) / 254.0 - 0.5, pel);
}

// One arc of the spine: a cross-section at distance d (body lengths, + toward the tail) from the anchor, on a spine of
// curvature k, is moved onto the arc and turned with its tangent. q = (lateral, offset along +z from its station), nq the
// same components of the normal. Returns (lateral, z relative to the anchor). The ends curl toward +lateral for k > 0.
vec2 crArc(vec2 q, float k, float d, inout vec2 nq) {
  float th = k * d, s = sin(th), c = cos(th);
  bool sm = abs(th) < 1e-3;
  float f = sm ? 1.0 : s / th, g = sm ? 0.5 * th : (1.0 - c) / th;
  nq = vec2(c * nq.x - s * nq.y, s * nq.x + c * nq.y);
  return vec2(d * g + c * q.x - s * q.y, -d * f + s * q.x + c * q.y);
}
// Turn bend (encounter.js packs it): the spine follows the path through a turn instead of the body yawing as a rigid
// rod. kH / kT: lateral curvature x body length of the front / rear (the rear lags, so the bend runs from the head down
// the body and the head looks into the turn first), kV: dorso-ventral arch (otters, seals, dolphins). Anchored at 0.4 of
// the length (about where the body pivots); beyond the tail root (tt > 1) the fins carry on straight.
void crBend(inout vec3 p, inout vec3 n, float tt0, float kH, float kT, float kV) {
  float ts = clamp(tt0, 0.0, 1.0), d = ts - 0.4;
  float zo = p.z - (0.5 - ts);   // offset of the vertex from its spine station (snout tip, fins past the tail root)
  if (kV != 0.0) {
    vec2 nq = n.yz; vec2 r = crArc(vec2(p.y, zo), kV, d, nq);
    p.y = r.x; n.yz = nq; zo = r.y + d;
  }
  vec2 nq = n.xz; vec2 r = crArc(vec2(p.x, zo), d < 0.0 ? kH : kT, d, nq);
  p.x = r.x; p.z = 0.1 + r.y; n.xz = nq;
}

void crDeform(inout vec3 p, inout vec3 n) {
  float mode = aMot.x;
  float part = aG.x;
  float ph = aAnim.x;
  float A = aMot.y * crAY();
  float K = aMot.z * 6.2831853;
  float c0 = aMot.w;
  float tt = clamp(0.5 - p.z, 0.0, 1.4);
  float tt0 = 0.5 - p.z;
  float style = floor(fract(mode) * 10.0 + 0.5); mode = floor(mode);
  // turn bend: head and tail curvature and the arch, 8 bits each (see packBend in encounter.js); the octopus passes
  // its jet factor unpacked
  float bend = aAnim.z, bendT = 0.0, bendV = 0.0;
  if (mode < 5.5 || mode > 6.5) {
    float q = aAnim.z, qh = floor(q / 65536.0), qt = floor((q - qh * 65536.0) / 256.0), qv = q - qh * 65536.0 - qt * 256.0;
    bend = (qh - 127.0) * 0.0247369; bendT = (qt - 127.0) * 0.0247369; bendV = (qv - 127.0) * 0.015748;
  }
  bool isMedian = part > 0.5 && part < 1.5;
  bool isPaired = part > 1.5 && part < 2.5;
  bool isFlipper = part > 6.5 && part < 7.5;
  bool isArm = part > 5.5 && part < 6.5;
  // --- bluechase --- a folding dorsal fin (aG.y = 1.5 + its root height, build.js), turned about the root back along
  // the body as the excitement drops (up: 1 raised .. 0 folded into the groove); the fin's sweep is 0.25 as built
  // (a model's: aG.z = 1.5 + the root's height)
#ifdef CR_MODEL
  float foR = aG.z - 1.5; bool foI = isMedian && aG.z > 1.25;
#else
  float foR = aG.y - 1.5; bool foI = isMedian && aG.y > 1.25;
#endif
  float fz = foI ? 0.5 - p.z : aG.z; // the place along the fin
  if (foI) {
    float k = floor(aAnim.y * 0.0625), fo = k > 0.5 ? 1.0 - (k - 1.0) / 14.0 : 0.0;
    float th = fo * 1.38, cs = cos(th), sn = sin(th), sc = 1.0 - 0.3 * fo;
    float dy = p.y - foR, dz = -0.25 * dy;
    p.y += (dy * cs + dz * sn) * sc - dy; p.z += (dz * cs - dy * sn) * sc - dz;
    n.yz = vec2(n.y * cs + n.z * sn, n.z * cs - n.y * sn);
  }
  if (mode < 0.5) {
    // lateral travelling wave (fish, sharks, eels, phocid seals)
    float env = c0 + (1.0 - c0) * tt * tt;
    float denv = 2.0 * (1.0 - c0) * tt;
    float arg = ph - K * tt;
    float s = sin(arg), c = cos(arg);
    // fish that row or flap their side fins (style 1: wrasses, parrotfish, damsels, tangs, butterflyfish, puffers) or wave their back
    // and belly fins (style 3: triggerfish, filefish) hold the body nearly still, until they are in a hurry
    if (style == 1.0 || style == 3.0) A *= mix(0.4, 1.0, smoothstep(1.05, 1.5, crAY()));
    p.x += A * env * s;
    n.z += A * (denv * s - env * K * c) * n.x;
    if (isPaired && style == 4.0) { // krill, amphipods: the swimming legs beat one after the other, back to front
      float a = ph * 2.0 + aG.z * 5.0; p.z += aG.w * (0.035 + 0.05 * crAY()) * sin(a); p.y += aG.w * 0.03 * crAY() * max(0.0, cos(a));
    } else if (isPaired) {
      vec3 x0 = crHinge(); float pel = x0.z;
      bool hinged = pel > -0.5; // (a fin of build.js or of a model; other parts of a plan only sway)
      float ay = crAY(), sd = x0.x < 0.0 ? -1.0 : 1.0, st = clamp(bend, -0.8, 0.8);
      if (!hinged) p.y += aG.w * 0.035 * sin(ph * 0.7 + 1.3);
      else if (style == 1.0) { // both fins down together, tips trailing, the way back up with the blade feathered
        float fl = mix(0.7, 0.12, pel) * smoothstep(0.35, 0.8, ay) * (1.0 - 0.7 * smoothstep(1.05, 1.5, ay));
        float a = ph - 0.7 * aG.w;
        p.x += sd * aG.w * (1.0 - pel) * fl * (0.05 + 0.05 * cos(a)); // (opened from the flank as it rows)
        crStroke(p, n, x0, fl * (sin(a + 0.35 * cos(a)) + 0.1) - 0.25 * st * sd, 0.45 * fl * cos(a), aG.w);
      } else if (style == 2.0) // sharks, seals, flying fish: planes held stiff that bank and steer, the tips giving a little with the beat
        crStroke(p, n, x0, 0.045 * sin(ph - 0.8) * aG.w - 0.45 * st * sd, 0.0, aG.w);
      else crStroke(p, n, x0, 0.16 * sin(ph * 0.7 + 1.3) - 0.2 * st * sd, 0.0, aG.w);
      // sculling: a hovering fish fans its pectorals (left and right out of phase, ~1.5 Hz), fading out with way on
      // bony fish only (no-gill-cover flag, low byte of aCol2.w >= 8): seals hold their fore flippers to the body and
      // sharks' pectorals are stiff planes
      float rest = (style == 2.0 ? 0.0 : 1.0) * (1.0 - smoothstep(0.45, 1.1, crAY())) * (1.0 - step(7.5, aCol2.w - floor(aCol2.w / 256.0) * 256.0));
      // (9.400234 = 6128 x 2 pi / 4096: whole cycles per uTime wrap, so the fins do not pop once an hour)
      if (hinged) crStroke(p, n, x0, 0.12 * rest * sin(uTime * 9.400234 + sd * 1.7 + aVar.x * 23.0 + 1.4), 0.5 * rest * sin(uTime * 9.400234 + sd * 1.7 + aVar.x * 23.0 - 0.8 * aG.w), aG.w);
      else p.z += aG.w * 0.04 * rest * sin(uTime * 9.400234 + sign(p.x) * 1.7 + aVar.x * 23.0);
    }
    if (isMedian && style == 3.0 && !foI) { // the soft fins behind the middle: a wave runs back along them, both to the same side
      float back = smoothstep(0.42, 0.55, 0.5 - p.z);
      p.x += aG.w * back * 0.055 * (0.5 + 0.5 * min(crAY(), 1.0)) * sin(ph - (0.5 - p.z) * 15.0);
    }
    if (isMedian) p.x += aG.w * 0.012 * sin(ph * 1.7 - fz * 6.0);
    // always-on ripple along the edge of the dorsal and anal fins (3 Hz = whole cycles per uTime wrap), tiny
    if (isMedian) p.x += aG.w * aG.w * 0.006 * sin(uTime * 18.849556 - fz * 14.0);
    if (part < 0.5) {
      // breathing: the gill covers swell and close just behind the eye, ~1 Hz (2 pi rad/s: whole cycles per uTime
      // wrap), strongest at rest. Bony fish only (low byte of aCol2.w >= 8 marks no gill cover: sharks, eels, seals)
      float gb = aCol2.w - floor(aCol2.w / 256.0) * 256.0;
      float br = (1.0 - step(7.5, gb)) * (1.0 - smoothstep(0.45, 1.1, crAY())) * smoothstep(0.1, 0.17, tt0) * (1.0 - smoothstep(0.2, 0.3, tt0));
      p.x *= 1.0 + 0.08 * br * (0.5 + 0.5 * sin(uTime * 6.2831853 + aVar.x * 17.0));
    }
    if (isFlipper) crRotZ(p, n, aG.z, 0.25 * sin(ph * 0.5) * sign(p.x) - 0.3 * clamp(bend, -1.0, 1.0));
  } else if (mode < 1.5) {
    // vertical wave (cetaceans, sirenians)
    float env = c0 + (1.0 - c0) * tt * tt;
    float denv = 2.0 * (1.0 - c0) * tt;
    float arg = ph - K * tt;
    float s = sin(arg), c = cos(arg);
    p.y += A * env * s;
    n.z += A * (denv * s - env * K * c) * n.y;
    // flippers steer: tilted against the turn on top of their slow stroke
    if (isFlipper) crRotZ(p, n, aG.z, (0.12 * sin(ph * 0.5 + 0.7) - 0.05) * sign(p.x) - 0.6 * clamp(bend, -0.8, 0.8));
  } else if (mode < 2.5) {
    // rays: a travelling wave runs front-to-back along each pectoral fin (leading edge leads, trailing
    // edge lags), flex grows smoothly toward the tips; the central disc (half-width c0) stays level.
    float ax = abs(p.x), w = max(ax - c0, 0.0);
    float arg = ph - K * tt - 2.0 * w;
    float s = sin(arg), c = cos(arg);
    float f = pow(w, 1.6), df = w > 0.0 ? 1.6 * pow(w, 0.6) : 0.0;
    p.y += A * f * s + A * 0.012 * sin(ph + 1.6) * (tt - 0.25); // gentle pitch bob of the disc
    n.x -= A * (df * s - 2.0 * f * c) * sign(p.x) * n.y;
    n.z -= A * f * c * K * n.y;
    // gliding: a faint slow wave still runs out along the wing and back (tips trailing the root), fading with the
    // stroke (pi rad/s = whole cycles per uTime wrap)
    p.y += w * w * 0.05 * (1.0 - smoothstep(0.4, 1.0, crAY())) * sin(uTime * 3.1415927 - 1.5 * tt - 4.0 * w + aVar.x * 11.0);
    float tail = smoothstep(0.35, 1.0, tt);
    p.x += tail * 0.02 * sin(ph * 0.5 - tt * 6.0);
  } else if (mode < 3.5) {
    // flipper strokes (turtles, penguins, sea lions); the stroke leans against the turn
    p.y += 0.006 * sin(ph * 2.0 + 1.0);
    float ay = crAY(), st = clamp(bend, -0.8, 0.8);
    if (isFlipper && c0 > 0.5) {
      // birds (c0 = 1 + z of the wing's front root; plans/sardinerun.js gannet): the wings beat above a stroke
      // amplitude of ~0.4 and fold back below it, fully swept at 0 (a plunge dive): each wing turns as a rigid plate
      // about its shoulder (the front of its root), its chord coming in over the back, which it is lifted clear of
      float sd = sign(p.x), fold = 1.0 - smoothstep(0.06, 0.42, aAnim.y), fl = smoothstep(0.3, 0.85, aAnim.y);
      crRotZ(p, n, aG.z, aMot.y * fl * sin(ph) * sd + 0.12 * sd * (1.0 - fold) - 0.3 * clamp(bend, -0.8, 0.8));
      p.z += abs(p.x - aG.z) * 0.25 * fl * cos(ph);
      float fa = fold * 1.5, cf = cos(fa), sf = sin(fa), ox = p.x - aG.z, oz = p.z - (c0 - 1.0);
      float rx = ox * cf + sd * oz * sf;
      p.x = aG.z + rx; p.z = (c0 - 1.0) - sd * ox * sf + oz * cf;
      p.y += max(0.0, -rx * sd) * 0.55 * fold;
      n.xz = vec2(n.x * cf + sd * n.z * sf, -sd * n.x * sf + n.z * cf);
    } else if (isFlipper) {
      float sd = sign(p.x);
      // (sea lions: a quick pull down and back, a slow way up again; gliding, the flippers lie down along the belly)
      float sk = style == 1.0 ? A * sin(ph + 0.55 * cos(ph)) - 0.55 * (1.0 - smoothstep(0.2, 0.7, ay)) - 0.12 : A * sin(ph) - 0.1;
      crRotZ(p, n, aG.z, sk * sd - 0.5 * st);
#ifdef CR_MODEL
      if (abs(aG.z) < 1.5) p.z += max(0.0, length(p.xy - vec2(aG.z, aG.w)) - 0.02) * 0.3 * aMot.y * cos(ph);
#else
      p.z += abs(p.x - aG.z) * 0.3 * aMot.y * cos(ph);
#endif
    }
    // the hind end. hs: the side of a hind flipper, hd: how far out on it (body lengths)
#ifdef CR_MODEL
    bool hind = part > 2.5 && part < 3.5; float hs = hind ? aG.z : 0.0;
#else
    bool hind = (isPaired || part > 2.5 && part < 3.5) && style > 0.5 && style < 2.5; float hs = hind ? clamp(p.x * 25.0, -1.0, 1.0) : 0.0;
#endif
    float hd = aG.w * 0.2;
    if (style == 1.0) {
      // sea lions, fur seals: the pull runs back through the loins as a wave, and the hind flippers, held together as a rudder,
      // follow through; between pulls they open and close, and in a turn they swing over and tilt
      float w = smoothstep(0.35, 1.0, tt), a = ph - 1.2 - 2.2 * (tt - 0.4), g = 0.35 + 0.65 * min(ay, 1.3);
      p.y += 0.06 * g * w * sin(a); n.z += 0.13 * g * w * cos(a) * n.y;
      if (hind) {
        float k = 0.1 + 0.42 * g * sin(ph - 2.9 - 1.1 * aG.w) + hs * (0.2 * sin(ph * 0.5 + 0.8) - 0.5 * st) + 0.35 * clamp(bendV, -1.0, 1.0);
        p.y += hd * k; n.z += k * 0.8 * n.y;
        p.x += hs * hd * (0.12 + 0.2 * sin(ph * 0.5 - 0.6)) + hd * 0.6 * st;
      }
    } else if (style == 2.0) {
      // turtles: the hind flippers trail as rudders, paddle a little by turns and take the turn's lead
      if (hind) {
        float k = 0.3 * sin(ph * 0.5 + 1.5708 * hs - 0.8 * aG.w) + 0.16 * min(ay, 1.2) * sin(ph - 1.7) - 0.5 * hs * st;
        p.y += hd * k; n.z += k * 0.8 * n.y;
        p.x += hs * hd * (0.08 + 0.22 * sin(ph * 0.5 + 1.5708 * hs + 1.2)) + hd * 0.9 * st;
      }
    } else if (style == 3.0) {
      // penguins: the feet and the stub of a tail steer; a slight nod of the hind end with each stroke
      float w = smoothstep(0.55, 1.0, tt); p.y += w * (0.018 * min(ay, 1.3) * sin(ph - 1.1) + 0.03 * clamp(bendV, -1.0, 1.0)); p.x += w * 0.035 * st;
    } else if (style == 4.0) {
      // ghost sharks: they fly on the side fins, the long tail winding slowly after
      float w = smoothstep(0.35, 1.05, tt), a = ph * 0.5 - 5.5 * tt; p.x += 0.055 * w * sin(a); n.z -= 0.3 * w * cos(a) * n.x;
      if (isMedian) p.x += aG.w * 0.02 * sin(ph * 1.5 - (0.5 - p.z) * 12.0);
    }
    if (isPaired && !hind) p.y += aG.w * 0.03 * sin(ph + 1.5);
  } else if (mode < 4.5) {
    // jellyfish: bell pulse + lagging tentacles (local +y is the bell apex)
    float pc = 0.5 + 0.5 * sin(ph);
    float P = A * pc * pc;
    if (isPaired) { float sd = sign(p.x); crRotZ(p, n, sd * 0.1, sd * (0.55 * sin(ph) - 0.1)); } // dumbo ear fins
    if (isArm) {
      float d = aG.w;
      float pl = 0.5 + 0.5 * sin(ph - d * 2.2);
      p.xz *= 1.0 - A * pl * pl * exp(-d * 2.5);
      p.x += sin(ph * 0.31 - d * 2.2 + aG.z) * d * 0.09;
      p.z += cos(ph * 0.27 - d * 1.9 + aG.z * 1.7) * d * 0.09;
    } else {
      // the contraction runs down the bell: the margin lags the apex by ~70 degrees of the pulse
      float lo = 1.0 - clamp(p.y * 2.0, 0.0, 1.0);
      float pcB = 0.5 + 0.5 * sin(ph - 1.2 * lo);
      float k = 1.0 - A * pcB * pcB * lo;
      p.xz *= k;
      p.y *= 1.0 + P * 0.3;
    }
  } else if (mode < 5.5) {
    // cephalopods: mantle pulse, fin ripple, trailing arms
    if (part < 0.5) {
      float pulse = A * 0.06 * (0.5 + 0.5 * sin(ph)) * (1.0 - smoothstep(0.45, 0.65, tt));
      p.xy *= 1.0 - pulse;
    }
    if (isMedian) p.y += aG.w * aG.w * 0.03 * sin(ph * 2.3 - aG.z * 12.0); // gentle travelling ripple along the fin
    if (isArm) {
      float d = aG.w;
      p.x += sin(ph * 0.6 - d * 7.0 + aG.z * 1.3) * d * 0.075;
      p.y += cos(ph * 0.5 - d * 6.0 + aG.z * 2.1) * d * 0.06;
    }
  } else if (mode < 6.5) {
    // octopus (local +y up): curling / crawling arms, breathing mantle; J = jet (arms stream behind)
    // (bend >= 2: a mimic octopus posing: 2 x disguise + how far it is into it; 1 a flatfish, 2 a lionfish, 3 a sea snake)
    float mimP = floor(bend * 0.5), mimW = bend > 1.5 ? smoothstep(0.0, 0.95, bend - 2.0 * mimP) : 0.0;
    float J = bend > 1.5 ? 0.0 : clamp(bend, 0.0, 1.0);
    if (mimW > 0.0 && isArm) {
      float d = aG.w, k = floor(aG.z + 0.5);
      { // out of the resting pose of the branch below (the same terms, easing out as the disguise comes on)
        float rs = 1.0 - mimW, cu = sin(ph * 0.25 + aG.z * 2.3 + aVar.x * 19.0 - d * 4.0) + 0.6 * sin(aG.z * 3.7 + aVar.x * 41.0);
#ifdef CR_MODEL
        cu *= 0.45;
#endif
        vec2 dir = normalize(p.xz + vec2(1e-4));
        p.y += d * d * 0.16 * (0.6 + 0.4 * sin(ph * 0.35 + aG.z * 1.7 - d * 3.0)) * rs;
        p.xz += vec2(-dir.y, dir.x) * cu * (d * 0.05 + d * d * 0.3) * rs;
      }
#ifdef CR_MODEL
      float own = -0.7853982 * k - 1.9635, side = k == 2.0 ? -1.0 : k == 5.0 ? 1.0 : 0.0;
#else
      float own = 0.7853982 * (k + 0.5), side = k == 0.0 ? 1.0 : k == 4.0 ? -1.0 : 0.0;
#endif
      float lat = cos(own), to = mimP < 1.5 ? -1.5707963 + lat * 0.12 : side > 0.0 ? 0.0 : side < 0.0 ? 3.1415927 : own;
      { // (stretched straight first: a curled arm makes a lump, not a fin ray or a snake)
        vec2 o = vec2(cos(own), sin(own)); float u = dot(p.xz, o), v = dot(p.xz, vec2(-o.y, o.x)), st = mimW * smoothstep(0.02, 0.12, d);
        u = mix(u, 0.07 + d * 1.05, st); v *= 1.0 - st * (0.45 + 0.4 * d); p.y = mix(p.y, 0.03 + (p.y - 0.03) * (0.5 - 0.45 * d), st); p.xz = o * u + vec2(-o.y, o.x) * v;
      }
      float turn = to - own; turn = (turn - 6.2831853 * floor(turn / 6.2831853 + 0.5)) * mimW;
      float cs = cos(turn), sn = sin(turn);
      p.xz = vec2(p.x * cs - p.z * sn, p.x * sn + p.z * cs); n.xz = vec2(n.x * cs - n.z * sn, n.x * sn + n.z * cs);
      if (mimP < 1.5) { // a flatfish: the arms drawn together behind into a leaf that ripples over the sand
        p.x += mimW * lat * 0.1 * sin(min(d * 5.5, 3.1)); p.y = mix(p.y, p.y * 0.55 + 0.02 + 0.035 * d * sin(ph * 1.6 - d * 9.0), mimW);
      } else if (mimP < 2.5) { // a lionfish: the arms spread wide and stiff like its fin rays, the ends trailing
        p.y += mimW * (d * (0.62 + 0.3 * sin(k * 2.4)) - d * d * 0.95 + 0.02 * sin(ph * 0.7 + k)); p.xz *= 1.0 - 0.12 * mimW * d;
      } else if (side != 0.0) { // a sea snake: two arms stretched out opposite ways, winding, the rest down a burrow
        p.x *= 1.0 + 0.4 * mimW; p.z += mimW * 0.075 * min(1.0, d * 6.0) * sin(d * 15.0 - ph * 1.3 + side); p.y += mimW * 0.24;
      } else { p.xz *= 1.0 - 0.85 * mimW; p.y -= mimW * d * 0.5; }
    } else if (isArm) {
      float d = aG.w;
      float w = sin(ph * 0.35 + aG.z * 1.7 - d * 3.0);
      p.y += d * d * 0.16 * (0.6 + 0.4 * w) * (1.0 - J);
      vec2 dir = normalize(p.xz + vec2(1e-4));
      // a slow wave travelling out to the tip on top of a resting curl of its own per arm and individual (straight
      // radial arms read as a toy)
      float cu = sin(ph * 0.25 + aG.z * 2.3 + aVar.x * 19.0 - d * 4.0) + 0.6 * sin(aG.z * 3.7 + aVar.x * 41.0);
#ifdef CR_MODEL
      cu *= 0.45; // (a modelled arm has its own resting curl)
#endif
      p.xz += vec2(-dir.y, dir.x) * cu * (d * 0.05 + d * d * 0.3) * (1.0 - J);
      float r = length(p.xz);
      vec2 rd = p.xz / max(r, 1e-4);
      p.xz = rd * mix(r, 0.035 + d * 0.07 + 0.02 * sin(ph * 1.6 - d * 7.0 + aG.z), J);
      p.y = mix(p.y, 0.04 - d * 0.95, J);
    } else {
#ifdef CR_MODEL
      { // the mantle, carried behind the head at rest, swings round to lead in a jet
        float w = smoothstep(0.1, 0.3, length(p.yz - vec2(0.12, 0.1))) * J * 1.15, cs = cos(w), sn = sin(w); vec2 q = p.yz - vec2(0.15, 0.05);
        p.yz = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs) + vec2(0.15, 0.05); n.yz = vec2(n.y * cs - n.z * sn, n.y * sn + n.z * cs);
      }
#endif
      // fixed frequencies, blended amplitudes (scaling ph by J swept the phase wildly whenever J changed); the jet
      // contraction (x2.2) is in step with the thrust pulse in encounter.js _octo
      if (mimW > 0.0 && mimP < 1.5) { p.y *= 1.0 - 0.58 * mimW; p.z += 0.1 * mimW; }
      p *= 1.0 + (0.035 * sin(ph * 0.8) * (1.0 - J) + 0.09 * sin(ph * 2.2) * J) * smoothstep(0.1, 0.45, p.y);
    }
  } else if (mode < 7.5) {
    // mola: stiff body, big sculling dorsal + anal fins
    p.x += 0.012 * sin(ph) * (tt - 0.4);
    if (isMedian) p.x += aG.w * A * sin(ph) * sign(p.y);
    if (isPaired) {
      vec3 h = crHinge();
      if (h.z > -0.5) crStroke(p, n, h, 0.4 * sin(ph * 2.0 - 0.6 * aG.w), 0.25 * cos(ph * 2.0), aG.w); else p.y += aG.w * 0.03 * sin(ph * 2.0);
    }
  } else if (mode < 8.5) {
    // anchored sway: tail fixed (t=1), head free (garden eels, morays in holes)
    float env = (1.0 - min(tt, 1.0));
    env *= env;
    p.x += A * env * sin(ph - K * tt);
    p.y += A * 0.6 * env * cos(ph * 0.71 - K * tt);
  } else if (mode < 9.5) {
    // seahorse: vertical body, gentle rock + fast dorsal flutter
    p.x += 0.02 * sin(ph * 0.4) * (p.y + 0.4);
    if (isMedian) p.x += aG.w * 0.035 * sin(ph * 14.0 - aG.z * 10.0);
    if (isPaired) p.y += aG.w * 0.02 * sin(ph * 12.0);
  } else if (mode > 10.5) {
    // siphonophore: the long stem undulates slowly in 3D (lateral + vertical travelling waves, uniform along the
    // colony); the feeding tentacles trail back, sway out of phase and hook at the tips
    float arg = ph - K * tt, arg2 = ph * 0.73 - K * 0.8 * tt + 1.3;
    p.x += A * sin(arg) + 0.5 * bend * (tt - 0.5) * (tt - 0.5);
    p.y += A * 0.55 * sin(arg2);
    n.z -= n.x * A * K * cos(arg) + n.y * A * 0.44 * K * cos(arg2);
    if (isArm) {
      float d = aG.w, idx = aG.z;
      p.x += d * (0.25 * sin(ph * 2.1 + idx * 1.93 - d * 40.0) + 0.1 * sin(idx * 2.7));
      p.z -= d * (0.3 + 0.18 * sin(ph * 1.3 + idx * 1.1));
      p.y += d * d * 3.0 * (0.5 + 0.5 * sin(ph * 1.7 + idx * 0.77));
    }
  } else {
    // walkers (crabs, lobsters, isopods, sea pigs; local +y up): legs step in a metachronal wave
    // (left / right in antiphase), the body bobs with the stride, antennae and papillae sway
    p.y += A * 0.004 * sin(ph * 2.0);
    if (isArm) {
      float idx = aG.z, d = aG.w;
      if (abs(idx) < 9.5) {
        float lp = ph + abs(idx) * 1.9 + (idx < 0.0 ? 3.14159 : 0.0);
        p.z += A * 0.07 * d * sin(lp);
        p.y += A * 0.045 * d * max(0.0, cos(lp)) * (1.0 - 0.3 * d);
      } else {
        p.x += d * d * 0.05 * sin(ph * 0.21 + idx);
        p.y += d * d * 0.04 * cos(ph * 0.17 + idx * 1.3);
      }
    }
  }
  // swimmers (fish, cetaceans, rays, flipper swimmers, squid, mola): the tail beat rides on the bent spine
  if (mode < 3.5 || (mode > 4.5 && mode < 5.5) || (mode > 6.5 && mode < 7.5)) crBend(p, n, tt0, bend, bendT, bendV);
}
`;

const FRAG_HEAD = /* glsl */`
varying vec3 vLoc;
varying vec4 vGv;
flat varying vec4 vCol;
flat varying vec4 vCol2;
flat varying vec4 vPat;
flat varying vec4 vPat2;
flat varying vec4 vMot;
flat varying float vFade;
flat varying float vExc;
flat varying vec4 vVar;
flat varying vec4 vVar2;
flat varying float vSail;
uniform sampler2DArray uPatTex;   // baked pattern fields (patfield.js)
uniform float uCrGrade;           // colour grade for sunlit water (main.js)
#ifdef CR_MODEL
varying vec2 vUvM;
varying vec4 vSkM;   // coarse levels: the skin's colour (sRGB) in place of uv, w = 1
uniform sampler2D uCrMap, uCrNrm;  // a model's painted skin; its relief (slope in xy) and roughness (z)
#endif
float crPH = 0.0;                 // relief height written by a pattern (turtle scutes), in body lengths
float crFp = 0.0;                 // pixel footprint on the skin, in body lengths (set at the top of FRAG_COLOR)

vec3 crUnpack(float f) {
  float r = floor(f / 65536.0);
  float g = floor((f - r * 65536.0) / 256.0);
  float b = f - r * 65536.0 - g * 256.0;
  return vec3(r, g, b) / 255.0;
}
vec3 crLin(vec3 c) { return c * c * (0.3 + 0.7 * c); }  // cheap sRGB -> linear
float crHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 crHash2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float crNoise(vec2 p) { return texture2D(uNoiseTex, p * 0.125).r; }
float crFbm(vec2 p) { return texture2D(uNoiseTex, p * 0.125).g * 0.65 + texture2D(uNoiseTex, p * 0.31).b * 0.35; }
// Voronoi (F1, F2, cell id) at p, one cell per unit: one fetch of the baked field (patfield.js, layer 0; the tile
// repeats every 16 cells). It replaces a 9-tap hash loop per call; mip filtering eases spots out at range instead of
// letting them sparkle. Cell borders (F2 - F1) are only good to about a 16th of a cell here: crCellX is the exact one.
vec3 crCell(vec2 p) { vec4 v = texture(uPatTex, vec3(p * 0.0625, 0.0), -0.5); return vec3(v.r, v.r + v.g, v.b / 1.5) * 1.5; }
// The baked Turing fields (patfield.js, layer 1) at p in tiles: r labyrinth, g spots, b stripes flowing along x,
// a big blotches. 0.5 is the edge of a marking, so the threshold sets how bold it is.
vec4 crField(vec2 p) { return texture(uPatTex, vec3(p, 1.0), -0.5); }
// Threshold a baked field: an edge about a pixel wide up close, widening with the pixel footprint fp (in tiles; g is
// the field's slope per tile), so at range the marking eases to its coverage instead of popping in and out.
float crEdge(float f, float th, float fp, float g) { float w = clamp(fp * g, 0.035, 0.5); return smoothstep(th - w, th + w, f); }
vec2 crCellR = vec2(0.0);          // crCellX: from the pixel to the nearest cell's centre
vec3 crCellX(vec2 p) {
  vec2 ip = floor(p), fp = fract(p);
  float f1 = 8.0, f2 = 8.0, id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 o = crHash2(ip + g);
    vec2 r = g + o - fp;
    float d = dot(r, r);
    if (d < f1) { f2 = f1; f1 = d; id = crHash(ip + g + 17.0); crCellR = r; } else if (d < f2) { f2 = d; }
  }
  return vec3(sqrt(f1), sqrt(f2), id);
}

// Pattern masks: returns (colour mix amount, darkening (negative = lightening)). ty is the pattern id (the comment on
// each branch is its documentation; 29 is the spawning squid's pulse, 31-37 read the baked fields of patfield.js), sc its scale and pr its
// parameter (species.js: pat / pat2 = [id, sc, pr]).
vec2 crPat(float ty, vec2 q, float t, float vN, float sc, float pr, float sd, float part) {
  int T = int(ty + 0.5);
  float m = 0.0, e = 0.0;
  if (T == 0) return vec2(0.0);
  if (T == 1) {            // vertical bars
    float x = q.x * sc + 0.12 * sin(q.y * sc * 3.0 + sd);
    float b = 0.5 + 0.5 * cos(x * 6.2831853);
    m = smoothstep(1.0 - pr - 0.1, 1.0 - pr + 0.1, b) * smoothstep(-0.9, -0.35, vN);
  } else if (T == 2) {     // horizontal stripes following the body contour
    float b = 0.5 + 0.5 * cos(vN * sc * 3.14159 + sd);
    m = smoothstep(1.0 - pr - 0.1, 1.0 - pr + 0.1, b);
  } else if (T == 3) {     // spots
    vec3 c = crCell(q * sc + sd);
    float r = pr * (0.55 + 0.6 * c.z);
    m = 1.0 - smoothstep(r - 0.08, r + 0.02, c.x);
  } else if (T == 4) {     // reticulation (network of lines)
    if (part > 9.5) return vec2(0.0); // not on a turtle shell: scale netting there read as cracked mud (head and flippers keep it)
    vec3 c = crCell(q * sc + sd);
    m = 1.0 - smoothstep(pr * 0.5, pr * 0.5 + 0.12, c.y - c.x);
  } else if (T == 5) {     // ocellus near the tail
    float d = length(vec2((t - 0.7) * 2.4, vN - 0.2));
    m = 1.0 - smoothstep(pr, pr + 0.04, d);
    e = -0.7 * smoothstep(pr + 0.01, pr + 0.05, d) * (1.0 - smoothstep(pr + 0.09, pr + 0.14, d));
  } else if (T == 6) {     // mottled blotches
    float n = crFbm(q * sc + sd);
    m = smoothstep(pr - 0.07, pr + 0.07, n);
  } else if (T == 7) {     // diagonal wavy lines
    float x = (q.x + q.y * pr) * sc + 0.2 * sin(q.y * sc * 4.0 + sd);
    m = smoothstep(0.55, 0.85, 0.5 + 0.5 * cos(x * 6.2831853));
  } else if (T == 8) {     // vertical band through the eye (sc = centre t, pr = half width)
    m = 1.0 - smoothstep(pr, pr + 0.015, abs(t - sc + 0.03 * vN));
  } else if (T == 9) {     // anemonefish bands with dark margins
    float tc = t + 0.035 * vN * vN;
    float d = min(abs(tc - 0.2), min(abs(tc - 0.47) * 0.85, abs(tc - 0.78) * 1.4));
    m = 1.0 - smoothstep(pr, pr + 0.008, d);
    e = smoothstep(pr + 0.002, pr + 0.008, d) * (1.0 - smoothstep(pr + 0.016, pr + 0.024, d));
  } else if (T == 10) {    // fine dense spots + lines grid (whale shark)
    vec3 c = crCell(q * sc + sd);
    m = 1.0 - smoothstep(pr * 0.45, pr * 0.45 + 0.07, c.x);
    float lx = abs(fract(q.x * sc * 0.5 + 0.1 * sin(q.y * 9.0)) - 0.5);
    m = max(m, (1.0 - smoothstep(0.02, 0.05, lx)) * 0.7) * smoothstep(-0.3, 0.1, vN);
  } else if (T == 11) {    // orca
    float rise = smoothstep(0.5, 0.62, t) * smoothstep(0.84, 0.72, t);
    float thr = -0.28 + 0.5 * rise;
    float b = smoothstep(thr + 0.05, thr - 0.05, vN) * smoothstep(0.02, 0.06, t) * smoothstep(0.86, 0.8, t);
    float ep = length(vec2((t - 0.2) / 0.06, (vN - 0.3) / 0.16));
    m = max(b, 1.0 - smoothstep(0.85, 1.1, ep));
    e = -0.55 * smoothstep(0.6, 0.85, vN) * smoothstep(0.38, 0.46, t) * smoothstep(0.62, 0.53, t);
  } else if (T == 12) {    // single lateral stripe at vN = sc, half-width pr
    m = 1.0 - smoothstep(pr, pr + 0.06, abs(vN - sc));
  } else if (T == 13) {    // photophore rows on the belly
    float x = fract(t * sc) - 0.5;
    float dA = length(vec2(x / sc, (vN + 0.45) * 0.09));
    float dB = length(vec2((fract(t * sc + 0.5) - 0.5) / sc, (vN + 0.78) * 0.09));
    m = 1.0 - smoothstep(pr * 0.6, pr, min(dA, dB));
    m *= smoothstep(0.1, 0.16, t) * smoothstep(0.85, 0.75, t);
  } else if (T == 14) {    // passing clouds (cuttlefish)
    float x = q.x * sc - uTime * pr + 0.6 * crNoise(q * 6.0 + sd);
    m = smoothstep(0.45, 0.85, 0.5 + 0.5 * cos(x * 6.2831853)) * 0.9;
  } else if (T == 15) {    // irregular tiger bars
    float x = q.x * sc + 0.9 * crNoise(q * vec2(2.0, 8.0) + sd);
    m = smoothstep(1.0 - pr - 0.08, 1.0 - pr + 0.08, 0.5 + 0.5 * cos(x * 6.2831853)) * smoothstep(-0.4, 0.2, vN);
  } else if (T == 16) {    // throat grooves (rorquals)
    float b = 0.5 + 0.5 * cos(vN * sc * 3.14159);
    m = smoothstep(0.7, 0.95, b) * smoothstep(-0.15, -0.4, vN) * smoothstep(0.6, 0.48, t) * smoothstep(0.02, 0.1, t);
  } else if (T == 17) {    // radial bands (jelly bell, top view)
    float a = atan(q.y, q.x);
    m = smoothstep(1.0 - pr - 0.1, 1.0 - pr + 0.1, 0.5 + 0.5 * cos(a * sc)) * smoothstep(0.03, 0.15, length(q));
  } else if (T == 18) {    // rim band (jelly)
    m = 1.0 - smoothstep(pr * 0.6, pr, vN);
  } else if (T == 19) {    // moon jelly gonads (four horseshoes)
    float a = atan(q.y, q.x);
    float r = length(q);
    float ang = mod(a + 0.7854, 1.5708) - 0.7854;
    vec2 pp = r * vec2(cos(ang), sin(ang)) - vec2(0.13, 0.0);
    m = 1.0 - smoothstep(0.012, 0.028, abs(length(pp) - 0.055));
  } else if (T == 20) {    // turtle scutes (shell only)
    if (part > 9.5) {
      vec3 c = crCellX(q * sc + sd);   // (the exact cells: the seams between plates are thin lines)
      m = 0.25 + 0.75 * smoothstep(0.05, 0.75, c.x);
      // streaks radiating from each scute's growth centre (the tortoiseshell look), a fan of its own per plate:
      // hash and arithmetic only; they fade into the centre, and to their mean once they are a few pixels wide
      float ra = atan(crCellR.y, crCellR.x);
      float ray = 0.5 + 0.5 * sin(ra * 9.0 + 2.5 * sin(ra * 4.0 + c.z * 30.0) + c.z * 50.0);
      ray = mix(0.5, ray, smoothstep(0.06, 0.3, c.x) * (1.0 - smoothstep(0.004, 0.012, crFp * sc * 0.2)));
      m *= 0.5 + 0.75 * ray;
      e = 0.7 * (1.0 - smoothstep(0.03, 0.09, c.y - c.x));
      // relief (FRAG_BUMP): the seams are grooves and every plate domes a little toward its middle
      crPH = (smoothstep(0.0, 0.22, c.y - c.x) * 0.035 + (1.0 - smoothstep(0.1, 0.8, c.x)) * 0.03) / sc;
    }
  } else if (T == 21) {    // dorsal saddles
    float n = crNoise(vec2(q.x * sc, 0.37) + sd);
    m = smoothstep(pr - 0.05, pr + 0.05, n) * smoothstep(-0.1, 0.5, vN);
  } else if (T == 22) {    // front of body different (head / face), boundary at t = sc
    m = 1.0 - smoothstep(sc - 0.02, sc + 0.02, t + 0.06 * vN * pr);
  } else if (T == 23) {    // rear of body different, boundary at t = sc
    m = smoothstep(sc - 0.03, sc + 0.03, t - 0.05 * vN * pr);
  } else if (T == 24) {    // gill slits (sharks)
    float k = (t - sc) / 0.013;
    float fk = abs(fract(k) - 0.5);
    e = (k > 0.0 && k < 5.0) ? (1.0 - smoothstep(0.05, 0.14, fk)) * (1.0 - smoothstep(0.25, 0.5, abs(vN - 0.05))) * 0.55 : 0.0;
  } else if (T == 25) {    // fine speckle (small round dots)
    vec3 c = crCell(q * sc + sd);
    m = (1.0 - smoothstep(0.18, 0.3, c.x)) * step(pr, c.z);
  } else if (T == 26) {    // rosettes / ringed spots
    vec3 c = crCell(q * sc + sd);
    float r = pr * (0.6 + 0.5 * c.z);
    m = smoothstep(r - 0.14, r - 0.06, c.x) * (1.0 - smoothstep(r, r + 0.06, c.x));
  } else if (T == 40) {    // a penguin's head: black to the throat (sc: where it ends), with a gold patch behind the ear that
    // narrows and fades down toward the chest (pr: its strength, 0 none)
    float y = clamp((0.55 - vN) / 1.3, 0.0, 1.0), c0 = sc + 0.004 + 0.035 * y * y, w = mix(0.02, 0.011, y);
    float d = abs(t - c0) / w;
    m = pr * (1.0 - smoothstep(0.6, 1.0, d)) * smoothstep(0.72, 0.5, vN) * smoothstep(-1.0, -0.2, vN);
    e = (1.0 - smoothstep(-0.004, 0.006, t - (c0 - w * 0.6 * step(0.01, pr)))) * (1.0 - m) * 1.15;
  } else if (T == 27) {    // dorsal-only spots (eagle rays, top view)
    vec3 c = crCell(q * sc + sd);
    float r = pr * (0.6 + 0.5 * c.z);
    m = (1.0 - smoothstep(r - 0.08, r, c.x)) * smoothstep(0.0, 0.3, vN);
  } else if (T == 29) {    // --- squidrun --- pulsing chromatophores (spawning squid): the skin flushes red-brown and
    // blanches white again, each animal on its own beat (sd), the flush running back along the mantle; the pigment
    // cells stay dark points while it blanches. pr: the beat in rad/s (rounded to whole cycles per uTime wrap), sc: cells
    float w = floor(pr * 651.8986 + 0.5) * 0.0015339808;
    float ph = uTime * w + sd * 1.7 - t * 4.0;
    float fl = smoothstep(-0.35, 0.75, 0.75 * sin(ph) + 0.45 * sin(ph * 0.43 + sd));
    vec3 c = crCell(q * sc + sd);
    float spot = 1.0 - smoothstep(0.12 + 0.3 * fl, 0.32 + 0.35 * fl, c.x);
    m = clamp(0.8 * fl + spot * (0.35 + 0.5 * fl), 0.0, 1.0);
  } else if (T == 30) {    // animated chromatophores (octopus): drifting, flickering mottle
    vec2 drift = vec2(uTime * 0.05, -uTime * 0.035) * pr;
    float n = crFbm(q * sc + sd + drift);
    float th = 0.5 + 0.1 * sin(uTime * 0.37 + sd);
    m = smoothstep(th - 0.07, th + 0.07, n);
  } else if (T == 28) {    // belly patch / chest blaze (vN < sc)
    m = smoothstep(sc + 0.06, sc - 0.06, vN + 0.15 * sin(t * 9.0 + sd) * pr);
  } else if (T > 30) {     // ---- baked pattern fields (patfield.js): one fetch each ----
    //   31 labyrinth (Turing): mazes, scrawls, vermiculation   32 spots that merge into short worms (Turing)
    //   33 stripes flowing along the body (Turing)             34 the same field turned: wavy bars across the body
    //   35 big irregular blotches (Turing, coarse)             36 rosettes: broken rings
    //   37 polygon plates between pale seams (a giraffe net), every plate its own shade
    // sc: 10 = one tile per body length, which is about 10 labyrinth lines or spots, 5 blotches, 16 rosettes or plates;
    //     a negative sc fades the marking out toward the belly.
    // pr: boldness. 31-36: 0.5 is the field's own balance, more is bolder. 37: the half-width of the seams, in cells.
    // Every individual reads its own part of the tile (sd), so no two animals carry the same marks.
    float fade = sc < 0.0 ? smoothstep(-0.5, 0.1, vN) : 1.0;
    vec2 uv = q * (abs(sc) * 0.1) + vec2(sd * 0.37, sd * 0.61);
    if (T == 34) uv = vec2(uv.y, -uv.x);
    float fp = crFp * abs(sc) * 0.1;   // the footprint in tiles (no derivatives in here: this is a varying branch)
    if (T < 36) {
      vec4 f = crField(uv);
      float v = T == 31 ? f.r : (T == 32 ? f.g : (T == 35 ? f.a : f.b));
      m = crEdge(v, 1.0 - pr, fp, T == 35 ? 9.0 : 18.0);
    } else {
      vec4 c = texture(uPatTex, vec3(uv, 0.0), -0.5);
      if (T == 36) {
        m = crEdge(c.a, 1.0 - pr, fp, 60.0);
      } else {
        m = crEdge(c.g * 1.5, pr, fp * 16.0, 1.0);   // c.g: the distance to the plate's seam
        e = (c.b - 0.5) * 0.5 * m;
      }
    }
    m *= fade; e *= fade;
  }
  return vec2(m, e);
}
`;

const VERT_MAIN = /* glsl */`
vec3 objectNormal = vec3(normal);
vec3 crPos = position;
// aVar.y / aVar.z hold three bytes each (encounter.js packVarY / packVarZ): there is no free vertex attribute
float crGy = floor(aVar.y / 65536.0), crGz = floor(aVar.z / 65536.0);
vec2 crGb = vec2(aVar.y - crGy * 65536.0, aVar.z - crGz * 65536.0), crGc = floor(crGb / 256.0);
float crGi = 1.0 + (crGy - 128.0) / 500.0, crFs = 1.0 + (crGz - 128.0) / 250.0; // girth, fin / tentacle scale
// shape genes: back / hump, belly, head and snout (around zero), maturity (0 juvenile .. 1 adult)
vec4 crGe = vec4((crGc.x - 128.0) / 500.0, (crGb.x - crGc.x * 256.0 - 128.0) / 500.0, (crGc.y - 128.0) / 500.0, (crGb.y - crGc.y * 256.0) / 255.0);
#ifdef CR_MODEL
crPos.xy *= mix(1.0, crGi, 0.7);   // (one skin over body and fins: all of it swells together)
#else
{ // individual proportions: girth, fin size, tentacle length
  float gi = crGi, fs = crFs, pt = aG.x, md = aMot.x;
  if (md > 3.5 && md < 4.5) { if (pt > 5.5 && pt < 6.5) crPos.y *= fs; else crPos.xz *= gi; }
  else if (md < 5.5 || md > 6.5 && md < 8.5) {
    if (pt < 0.5 || pt > 9.5 || (pt > 3.5 && pt < 4.5) || (pt > 7.5 && aG.w > 1.5)) crPos.xy *= gi; // (aG.w > 1.5: inside a gape mouth, beaks, whiskers)
    else if (pt > 0.5 && pt < 1.5) crPos.xy *= vec2(gi, gi * fs);
    else if (pt > 1.5 && pt < 2.5 || pt > 6.5 && pt < 7.5) crPos.xy *= gi * mix(1.0, fs, 0.6);
    else if (pt > 2.5 && pt < 3.5) { crPos.xy *= fs; crPos.z -= (fs - 1.0) * 0.12 * aG.w; } // tail fin: taller and longer
  } else if (md < 6.5) crPos.xz *= pt > 5.5 && pt < 6.5 ? mix(1.0, fs, 0.6) : gi; // octopus: arm span, mantle girth
}
#endif
if (aAnim.y > 255.5) { // --- gape --- a rorqual's lunge (build.js loftGape; Encounter.GAPE: aAnim.y = amplitude + 16 x (16 + g),
  // g = jaw x 64 + pouch, 6 bits each). The throat pleats open into a pouch under the head and chest, then the lower
  // jaw, the mouth's floor and the back of the mouth turn down about the jaw joint (height in aG.w, at tt GAPE_J)
  float g = floor(aAnim.y * 0.0625) - 16.0, gj = floor(g / 64.0), gp = (g - gj * 64.0) / 63.0;
  float tt = 0.5 - crPos.z, hp = gp * smoothstep(0.0, 0.12, tt) * (1.0 - smoothstep(0.3, 0.55, tt));
  if (aG.x < 0.5 && aG.y < ${GAPE_M.toFixed(3)}) { // (the lower body: a bag that fills down and out)
    float wv = smoothstep(${GAPE_M.toFixed(3)}, -1.0, aG.y);
    crPos.y -= 0.085 * hp * wv; crPos.x *= 1.0 + 0.4 * hp * smoothstep(${GAPE_M.toFixed(3)}, -0.6, aG.y);
    objectNormal.y -= 0.6 * hp * wv; // (the bag's flanks face further down)
  }
  float F = floor(aG.w) - 2.0;
  if (aG.w > 1.5 && (aG.x < 0.5 || aG.x > 7.5 && aG.x < 9.5) && F < 1.5) {
    if (F > 0.5) crPos.y -= 0.07 * hp; // (the floor's centre line sinks into the filling pouch)
    float th = gj / 63.0 * 1.0, cs = cos(th), sn = sin(th), yh = (fract(aG.w) - 0.5) * crGi, zh = ${(0.5 - GAPE_J).toFixed(3)};
    vec2 dq = vec2(crPos.y - yh, crPos.z - zh);
    crPos.y = yh + dq.x * cs - dq.y * sn; crPos.z = zh + dq.y * cs + dq.x * sn;
    objectNormal.yz = vec2(objectNormal.y * cs - objectNormal.z * sn, objectNormal.z * cs + objectNormal.y * sn);
  }
}
{ // shape genes: smooth warps of the rest pose along the body, so fins, eyes and teeth ride with the body. The nose
  // and the tail tip stay where they are (the unit length holds). Plans the warps do not suit get zeros (encounter.js).
  vec4 ge = crGe;
  if (aMot.x > 3.5 && aMot.x < 4.5) { // bells: taller or flatter (arms and tentacles keep their own scale)
    if (crPos.y > 0.0 && (aG.x < 5.5 || aG.x > 6.5)) crPos.y *= 1.0 + ge.x;
  } else {
    float gt = clamp(0.5 - crPos.z, 0.0, 1.0);
    // head: larger and longer in juveniles and in big-headed individuals; the body behind it gives up the length
    float hd = ge.z + 0.17 * (1.0 - ge.w);
    crPos.z -= hd * 0.9 * gt * (1.0 - gt) * (1.0 - gt);
    float hs = 1.0 + hd * (1.0 - smoothstep(0.1, 0.36, gt));
    // back (hump, shell dome) above the axis, belly below it; a full belly is also a wider body (rays: wingspan)
    float mid = smoothstep(0.06, 0.32, gt) * (1.0 - smoothstep(0.46, 0.84, gt));
    vec2 gs = hs * vec2(1.0 + 0.45 * ge.y * mid, 1.0 + (crPos.y > 0.0 ? ge.x : ge.y) * mid);
    crPos.xy *= gs; objectNormal.xy /= gs;
  }
}
crDeform(crPos, objectNormal);
objectNormal = normalize(objectNormal);
vLoc = position; vGv = aG; vCol = aCol; vCol2 = aCol2; vPat = aPat; vPat2 = aPat2; vMot = aMot; vFade = aAnim.w; vExc = crAY(); vSail = aAnim.y > 31.5 && aAnim.y < 255.5 ? (floor(aAnim.y * 0.0625) - 1.0) / 14.0 : 0.0; vVar = vec4(aVar.x, crGe.w, crFs, aVar.w); vVar2 = aVar2;
#ifdef CR_MODEL
{ // models carry uv where the height on the body is otherwise, and that height where a fin has its reach
  if (aG.y < -0.5) { float c = -aG.y - 1.0, r = floor(c / 65536.0), g = floor((c - r * 65536.0) / 256.0); vSkM = vec4(vec3(r, g, c - r * 65536.0 - g * 256.0) / 255.0, 1.0); vUvM = vec2(0.0); }
  else { float ub = floor(aG.y / 4096.0); vUvM = vec2(ub, aG.y - ub * 4096.0) / 4095.0; vSkM = vec4(0.0); }
  vGv = aG.x < 0.5 ? vec4(aG.x, aG.w, aG.z, 0.0) : aG.x > 1.5 && aG.x < 2.5 ? vec4(aG.x, 0.0, 0.0, aG.w) : vec4(aG.x, abs(aG.x - 4.0) < 0.5 ? vSkM.z : 0.0, aG.zw); // (an eye: its colour carries the place on the ball)
}
#else
if (aG.y > 5.0) vGv.y = -0.2; // (a side fin of build.js: 10 + its root's place, crDeform)
#endif
`;

// ---- pieces of the colour stage that painted skins (FRAG_COLOR_TEX) and drawn ones (FRAG_COLOR) share ----
const FRAG_FADE = /* glsl */`
#ifndef CR_JELLY
// Coming and going: the animal emerges from the haze (CR_HAZE below: its colour turns to the water's), and only the last
// third, when it already is the colour of the water, thins out in dots. The dots over full colour read as a mesh.
if (vFade < 0.33) {
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (ign > vFade * 3.0) discard;
}
#endif
// Pixel footprint on the skin, in body lengths: fine markings, skin detail and relief ease out before they are
// smaller than a few pixels (they sparkle otherwise).
`;
const FRAG_SCAR = /* glsl */`
if (crScar > 0.01 && (crPart == 0.0 || crPart == 10.0)) { // healed scratches and scars
  // thin wiggly scratches along a noise contour, sparse and individual
  float cn = crNoise(qw * vec2(5.0, 9.0) + vVar.x * 40.0);
  float sc2 = (1.0 - smoothstep(0.0, 0.012, abs(cn - 0.5))) * smoothstep(0.62, 0.7, crNoise(qw * 1.7 + vVar.x * 23.0));
  crCol = mix(crCol, crCol * 1.35 + 0.03, sc2 * crScar * 0.32);
}
if (crScar > 0.05 && crPart == 0.0 && (crMode == 1.0 || (crMode == 0.0 && crNoGill > 0.5 && vPat2.z < 0.5))) {
  // rake marks (cetaceans, sharks): sets of 3-5 parallel pale tooth lines a few centimetres apart, left by a
  // companion's teeth in play, fights or courtship; up to two sets per animal, each at its own place and angle.
  // Hash and arithmetic only (no taps); the lines ease to a faint wash once they are under ~3 pixels apart.
  for (int k = 0; k < 2; k++) {
    float hk = fract(vVar.x * (41.3 + 17.1 * float(k)) + 0.29 * float(k));
    if (float(k) > crScar * 2.2) break;
    vec2 c = vec2(-0.3 + 0.55 * fract(hk * 7.31), 0.02 + 0.11 * fract(hk * 13.7));
    float an = (fract(hk * 3.97) - 0.5) * 1.8;
    vec2 dir = vec2(cos(an), sin(an)), d = qw - c;
    vec2 r = vec2(dot(d, dir), dot(d, vec2(-dir.y, dir.x)));
    float sp = 0.006 + 0.006 * fract(hk * 5.3), nl = 3.0 + floor(fract(hk * 9.1) * 2.99), len = 0.05 + 0.09 * fract(hk * 2.3);
    float u = r.y / sp + 0.25 * sin(r.x * 90.0 + hk * 20.0);
    float env = (1.0 - smoothstep(len * 0.55, len, abs(r.x))) * (1.0 - smoothstep(nl * 0.5 - 0.3, nl * 0.5 + 0.2, abs(u)));
    float ln = mix(0.3, 1.0 - smoothstep(0.08, 0.22, abs(fract(u) - 0.5)), 1.0 - smoothstep(sp * 0.25, sp * 0.6, crFp));
    crCol = mix(crCol, crCol * 1.5 + 0.035, env * ln * min(crScar * 1.4, 0.75));
  }
}
`;
const FRAG_GRADE = /* glsl */`
if (uCrGrade > 0.001 && crPart != 4.0) {
  // Colour that survives the water, as RL() in props/reef.js does for the corals: red is absorbed about four times
  // faster than blue on the way down, so a saturated skin arrives grey-green beside a graded reef. Coloured skin gets
  // its saturation widened and its red lifted; neutral skin (grey sharks, white bellies, silver) is left alone and
  // keeps the water's cast. uCrGrade (main.js) is zero under the lamps, at night and in the top few metres. Within
  // reach of the white video light (uFill, LIGHT_PATCH in water.js) the true colour is back already, so the grade
  // eases off there: a turtle at arm's length went orange with both.
  float gl = dot(crCol, vec3(0.3, 0.55, 0.15));
  float gx = max(crCol.r, max(crCol.g, crCol.b)), gn = min(crCol.r, min(crCol.g, crCol.b));
  // (wet brown fur is dull: lifted like a reef fish, sea lions came out brick red)
#ifdef CR_MODEL
  float gk = 0.38 * uCrGrade *   // (painted skins are full colour already)
#else
  float gk = 0.6 * uCrGrade *
#endif
  (crMode == 3.0 && vPat2.z > 0.15 && crPart != 9.0 ? 0.55 : 1.0) * smoothstep(0.18, 0.55, (gx - gn) / max(gx, 1e-4))
    * (1.0 - 0.6 * min(uFill, 1.0) / (1.0 + 0.25 * dot(vViewPosition, vViewPosition)));
  vec3 gc = max(vec3(0.0), gl + (crCol - gl) * 1.15);
  gc.r *= 1.35;
  crCol = max(mix(crCol, gc, gk), vec3(0.0));   // (?grade= above 1 extrapolates)
}
`;

// A model's skin is a picture: one fetch for the colour, one for relief and roughness (FRAG_BUMP_M), and what tells one
// individual from the next on top: tint, wear, scars, rake marks, a juvenile's brighter colour.
const FRAG_COLOR_TEX = /* glsl */`
${FRAG_FADE}
crFp = length(fwidth(vLoc));
float crPart = floor(vGv.x + 0.5);
float crMode = floor(vMot.x + 0.5);
vec3 cA = crLin(crUnpack(vCol2.y));
float crNoGill = step(7.5, floor(crUnpack(vCol2.w).z * 255.0 + 0.5));
float crT = 0.5 - vLoc.z, vN = vGv.y;
vec2 qw = vec2(-vLoc.z, vLoc.y + abs(vLoc.x));
if (crMode == 2.0 || crMode == 6.0) qw = vec2(vLoc.x, -vLoc.z);
float crH2 = fract(vVar.x * 311.77 + 0.37), crMat = vVar.y;
vec2 m1 = vec2(0.0), m2 = vec2(0.0);
bool crFin = (crPart > 0.5 && crPart < 3.5 && vGv.w > 0.15) || (crPart > 6.5 && crPart < 7.5 && vMot.x < 0.5);
vec4 crNr = mix(texture2D(uCrNrm, vUvM), vec4(0.50196, 0.50196, 0.7, 1.0), vSkM.w);
vec3 crCol = mix(texture2D(uCrMap, vUvM).rgb, crLin(vSkM.rgb), vSkM.w) * crLin(crUnpack(vCol.x)) * 1.584;
float crRough = clamp(mix(fract(vPat2.w), crNr.z, 0.6), 0.04, 1.0);
float crSheen = vPat2.z;
vec3 crGlow = vec3(0.0);
float crBump = 0.0, crTip = 0.0, crRel = 0.0;
if (crPart == 6.0) crGlow += cA * floor(vPat2.w) * 0.1 * (0.25 + 3.5 * uGlow) * smoothstep(0.86, 0.97, vGv.w) * (0.85 + 0.15 * sin(uTime * 2.3 + vVar.x * 40.0)); // (light organs at the arm tips)
#if WQ > 0
{ // the skin of one animal is not the next one's: broad soft patches, its own seed
  float bm = crNoise(qw * 2.3 + vVar.x * 57.0);
  crCol *= 0.9 + 0.2 * bm;
}
#endif
#if WQ >= 2
vec2 crDtH = vec2(0.0);
float crDtK = 0.0;
{ // close-up skin (detailtex.js), as on the drawn animals: within 4-7 m of the lens
  float dL = crMode == 1.0 ? 1.0 : 2.0, dR = 0.0, dC = 0.05; vec2 dS = vec2(24.0);
  if (crMode == 0.0 && crNoGill < 0.5) { dS = vec2(4.0); dR = 0.002; dC = 0.08; }
  else if (crMode == 0.0 || crMode == 2.0) dR = 0.0004;
  else if (crMode == 1.0) { dS = vec2(3.0, 8.0); dR = 0.0004; }
  if (dR > 0.0 && crPart == 0.0) {
    vec2 dx = dFdx(qw) * dS, dy = dFdy(qw) * dS;
    crDtK = (1.0 - smoothstep(4.0, 7.0, length(vViewPosition))) * (1.0 - smoothstep(0.6, 1.2, crFp * dS.x / (dL < 1.5 ? 0.05 : 0.125)));
    if (crDtK > 0.001) { vec4 dt = dtRead(qw * dS, dx, dy, dL); crDtH = dt.xy * dR * crDtK; crCol *= 1.0 + (dt.w - 0.5) * 2.0 * dC * crDtK; }
  }
}
#endif
float crJuv = 1.0 - smoothstep(0.25, 0.75, crMat);
float crScar = vVar2.x * (1.0 - crJuv);
${FRAG_SCAR}
if (vVar2.y > 0.01) crCol = mix(crCol, vec3(dot(crCol, vec3(0.3, 0.5, 0.2))) * 1.05, vVar2.y * 0.5);
${FRAG_GRADE}
diffuseColor.rgb = crCol;
`;
// The model's relief: its slopes turn the normal in the frame of the uv (no tangents in the vertices), and the height
// field of the drawn details (FRAG_BUMP) goes on top.
const FRAG_BUMP_M = /* glsl */`
{
  vec3 e1 = dFdx(-vViewPosition), e2 = dFdy(-vViewPosition), Nm = normal;
  vec2 s1 = dFdx(vUvM), s2 = dFdy(vUvM);
  vec3 a = cross(e2, Nm), b = cross(Nm, e1);
  vec3 tg = a * s1.x + b * s2.x, bt = a * s1.y + b * s2.y;
  float dm = max(dot(tg, tg), dot(bt, bt));
  if (dm > 0.0 && vSkM.w < 0.5) {
    vec2 sl = (texture2D(uCrNrm, vUvM).xy - 0.50196) * 2.0;
    float sc = inversesqrt(dm) * faceDirection;
    normal = normalize(tg * (sl.x * sc) - bt * (sl.y * sc) + Nm * sqrt(max(0.1, 1.0 - dot(sl, sl))));
  }
}
`;
// A relative drawn on this model's shape: its own colours and markings (FRAG_COLOR), shaded by the model's painted detail
const FRAG_OWN = /* glsl */`
{
  vec3 mt = texture2D(uCrMap, vUvM).rgb, mb = textureLod(uCrMap, vUvM, 5.0).rgb;
  float lt = dot(mt, vec3(0.3, 0.55, 0.15)), lb = dot(mb, vec3(0.3, 0.55, 0.15));
  float fin = crPart > 0.5 && crPart < 7.5 ? 1.0 : 0.0; // (the donor's fin tips are its own markings)
  if (vSkM.w < 0.5) diffuseColor.rgb *= clamp(pow((lt + 0.012) / (lb + 0.012), 0.8), mix(0.12, 0.72, fin), mix(1.6, 1.2, fin));
}
`;

const FRAG_COLOR = /* glsl */`
${FRAG_FADE}crFp = length(fwidth(vLoc));
float crPart = floor(vGv.x + 0.5);
float crMode = floor(vMot.x + 0.5);
vec3 cD = crLin(crUnpack(vCol.x)), cB = crLin(crUnpack(vCol.y)), cP = crLin(crUnpack(vCol.z)), cF = crLin(crUnpack(vCol.w));
vec3 cP2 = crLin(crUnpack(vCol2.x)), cA = crLin(crUnpack(vCol2.y));
vec3 pk = crUnpack(vCol2.z);
vec3 pk2 = crUnpack(vCol2.w);
float crGm = floor(pk2.z * 255.0 + 0.5);
float crNoGill = step(7.5, crGm);          // +8: no bony gill cover (sharks, rays, seals, eels...)
float glowMode = crGm - 8.0 * crNoGill;
float crT = 0.5 - vLoc.z;
float vN = vGv.y;
vec2 q = vec2(-vLoc.z, vLoc.y);
if (crMode == 2.0 || crMode == 4.0 || crMode == 6.0) q = vec2(vLoc.x, -vLoc.z);
if (crMode == 9.0) q = vec2(vLoc.y, vLoc.z);
if (crMode == 1.0 || crMode == 3.0) q = vec2(-vLoc.z, vLoc.y + abs(vLoc.x)); // wrap over the back (no lateral streaking from above)
if (crPart == 10.0 && crMode == 3.0) q = vec2(-vLoc.z, abs(vLoc.x) * 1.1);      // a turtle's shell is flat: plates laid from above, mirrored
if (crMode == 10.0) q = vec2(-vLoc.z + vLoc.y * 0.5, vLoc.x + vLoc.y * 0.5);   // walkers: mostly seen from above
vec2 qw = vec2(-vLoc.z, vLoc.y + abs(vLoc.x));                                 // wrapped coords for marks on top surfaces
float sd = fract(vPat.y * 7.31 + vPat2.x * 3.17) * 50.0 + vVar.x * 97.0;  // per-individual pattern seed / phase
q.x += (vVar.x - 0.5) * 0.06;  // pattern offset along the body
// Individual skin streams (hashes of the seed: no attribute, no tap) and maturity (vVar.y, 0 juvenile .. 1 adult)
float crH1 = fract(vVar.x * 157.31 + 0.13), crH2 = fract(vVar.x * 311.77 + 0.37), crH3 = fract(vVar.x * 73.13 + 0.71);
float crMat = vVar.y;
// countershading: where the dark back gives way to the pale belly, and how softly, differs a little per animal
float csL = pk2.x * 2.0 - 1.0 + (crH1 - 0.5) * 0.14;
float csS = (1.0 + pk2.y * 40.0) * (0.7 + 0.6 * crH2);
if (crMode < 1.5 && crPart == 0.0) csS = min(csS, 5.0 + 7.0 * smoothstep(0.35, 0.8, vPat2.z));   // (a ruled line between back and belly reads as paint: sharks and dolphins grade over a hand's breadth)
float dors = clamp((vN - csL) * csS * 0.5 + 0.5, 0.0, 1.0);
dors = dors * dors * (3.0 - 2.0 * dors);
vec3 crCol = mix(cB, cD, dors);
// the back darkens toward the keel and the belly is palest along its midline (sunlit from above: a flat two-tone
// split read as painted); not on rays, jellies, octopus or walkers, whose vN means something else
if (crPart == 0.0 && (crMode < 1.5 || crMode == 3.0 || crMode == 5.0 || crMode == 7.0)) {
  crCol *= 1.0 - 0.14 * smoothstep(0.45, 1.0, vN) * dors;
  crCol = mix(crCol, crCol * 1.08 + 0.004, (1.0 - smoothstep(-0.95, -0.55, vN)) * (1.0 - dors));
  // dolphins and whales: under the dark cape the flank is a tone lighter, rising behind the fin (all-dark and all-white
  // species keep their one tone, because the two colours it is mixed from are the same)
  if (crMode == 1.0) crCol = mix(crCol, mix(cD, cB, 0.4), 0.7 * min(1.0, dors * 2.5) * (1.0 - smoothstep(0.12, 0.5, vN - csL - 0.3 * smoothstep(0.4, 0.75, crT))));
}
// The baked-field markings (ids from 31) wrap round a swimmer with its skin: a side projection streaks them across
// the back. Height minus half-width runs over the back and down the flank without standing still anywhere but the
// keel (y + |x|, as in qw, stands still on the shoulder of a round body such as a puffer, and the marks smear
// there); the lateral term fades out toward the belly, where it would turn back. A blunt face is mapped from the
// front instead (qf), or the marks run across it in chevrons.
float qf = clamp(1.0 - crT * 2.5, 0.0, 1.0);
vec2 qb = vec2(-vLoc.z + abs(vLoc.x) * qf, vLoc.y - abs(vLoc.x) * clamp(0.5 + 0.5 * vN, 0.0, 1.0) * (1.0 - qf));
bool crWr = crMode == 0.0 || crMode == 1.0 || crMode == 3.0;
vec2 m1 = crPat(vPat.x, (crWr && vPat.x > 30.5) ? qb : q, crT, vN, vPat.y, vPat.z, sd, crPart);
vec2 m2 = crPat(vPat.w, (crWr && vPat.w > 30.5) ? qb : q, crT, vN, vPat2.x, vPat2.y, sd + 3.1, crPart);
#ifdef CR_MODEL
if (crMode == 6.0 && crPart == 6.0 && vPat.x == 1.0) m1.x = smoothstep(0.35, 0.65, 0.5 + 0.5 * cos(vGv.w * vPat.y * 12.0)); // (a mimic octopus: rings round each arm)
#endif
m1 *= vPat.x == 40.0 ? 1.0 : vVar.w; m2 *= mix(1.0, vVar.w, 0.6); // individual pattern intensity
bool crFin = (crPart > 0.5 && crPart < 3.5) || (crPart > 6.5 && crPart < 7.5);
float crRough = fract(vPat2.w);
float crGlowAmt = floor(vPat2.w) * 0.1;
float crSheen = vPat2.z;
vec3 crGlow = vec3(0.0);
if (crFin) {
#ifdef CR_MODEL
  float fu = vGv.z > 1.25 ? 0.5 - vLoc.z : vGv.z, fw = vGv.w; // (a folding fin keeps its root's height in z)
#else
  float fu = vGv.z, fw = vGv.w;
#endif
  if (vVar2.x > 0.25 && (crPart == 1.0 || crPart == 3.0) && fw > 0.55) {
    float nk = crNoise(vec2(fu * 7.0 + vVar.x * 31.0, vVar.x * 9.0));
    if (nk > 0.8 - 0.12 * vVar2.x && fw > 1.0 - (nk - 0.68) * 2.2) discard;
  }
  vec3 fc = cF;
  fc = mix(fc, cP, m1.x * 0.55);
  fc = mix(fc, cP2, m2.x * 0.85);
  fc *= 1.0 - pk.y * 0.35 * (0.5 + 0.5 * cos(fu * 34.0)) * fw;
  fc = mix(fc, cA, pk.x * smoothstep(0.72, 0.93, fw));
  fc = mix(fc, fc * 1.3 + 0.025, smoothstep(0.7, 1.0, fw) * 0.55 * (1.0 - pk.x)); // thin membrane edge
  crCol = mix(mix(crCol, cP, m1.x), fc, smoothstep(0.02, 0.3, fw));
  crCol *= 0.8 + 0.2 * smoothstep(0.0, 0.2, fw); // the body shades the fin root: fins look set into it, not pasted on
  crSheen *= 0.35;
  crRough = max(crRough, 0.55);
} else {
  crCol = mix(crCol, cP, m1.x);
  crCol *= 1.0 - m1.y * 0.85;
  crCol = mix(crCol, cP2, m2.x);
  crCol *= 1.0 - m2.y * 0.85;
  crSheen *= 1.0 - 0.6 * max(m1.x, m2.x);
}
if (vSail > 0.0) { // --- bluechase --- a hunting billfish or dorado lights up: the back darkens, the bars / flecks flare
  // in the pattern colour and the fins turn electric (no texture taps)
  float ex = vSail * vSail;
  crCol = mix(crCol, crCol * 0.5, ex * dors * 0.55);
  crCol = mix(crCol, cP * 1.25 + 0.01, ex * m1.x * 0.85);
  if (crFin) crCol = mix(crCol, cA * 0.9, ex * 0.6 * smoothstep(0.05, 0.5, vGv.w));
  crGlow += cP * ex * m1.x * 0.06;
}
if (crPart == 4.0) {            // eye: glossy black pupil, iris ring
  float c = vGv.y;
  vec3 iris = cA * (0.15 + 0.85 * pk.z);
  crCol = mix(iris, vec3(0.004), smoothstep(0.76, 0.82, c));
  crCol = mix(cD * 0.35, crCol, smoothstep(0.42, 0.52, c));
  // (a cornea mirrors about 3% of the water straight on: at a sheen of 0.5 the upper half of every eye was white)
  crRough = mix(0.05, 0.8, min(1.0, vGv.z * 1.3)); crSheen = vGv.z > 0.05 ? 0.03 : 0.12;
} else if (crPart == 5.0) {     // light organ
  crCol = cA * 0.4;
  float fl = 0.85 + 0.15 * sin(uTime * 2.3 + vPat.y * 3.0) * sin(uTime * 0.71);
  crGlow += cA * (0.25 + 3.5 * uGlow) * fl * max(crGlowAmt, 0.3);
  crRough = 0.2;
} else if (crPart == 8.0) {     // teeth / tusk / bill
  crCol = mix(vec3(0.75, 0.72, 0.64), cF, 0.25);
  crRough = 0.3; crSheen = 0.2;
} else if (crPart == 9.0) {     // beak / feet / claws
  crCol = cA;
  crRough = 0.4; crSheen = 0.1;
} else if (crPart == 6.0) {     // tentacles / arms
  crCol = mix(cF, cP, vGv.y);
  crCol = mix(crCol, cP, m1.x * 0.5);
}
// faint skin micro-variation: its grain and strength are the individual's own (one tap, as before). It also roughens
// the skin unevenly, so a highlight breaks up instead of sliding over a flawless surface.
float crMn = crNoise(q * (17.0 + 14.0 * crH3) + sd);
float crMa = 0.08 + 0.14 * crH2;
crCol *= 1.0 - 0.5 * crMa + crMa * crMn;
if (crPart != 4.0) crRough = clamp(crRough + (crMn - 0.5) * 0.18, 0.04, 1.0);
// juveniles: brighter, more saturated colour (adults dull with age), no healed scars yet
float crJuv = 1.0 - smoothstep(0.25, 0.75, crMat);
if (crJuv > 0.0 && crPart != 4.0) {
  float l0 = dot(crCol, vec3(0.3, 0.55, 0.15));
  crCol = max(vec3(0.0), mix(vec3(l0), crCol, 1.0 + 0.22 * crJuv) * (1.0 + 0.06 * crJuv));
}
float crScar = vVar2.x * (1.0 - crJuv);
#if WQ > 0
// Skin relief in body lengths, for FRAG_BUMP (medium and up): scale rows, shell plates, creases, barnacles.
float crRel = crPH * (1.0 - smoothstep(0.008, 0.025, crFp));
if (crPart == 0.0 && (crMode == 1.0 || crMode == 3.0 || (crMode == 0.0 && crNoGill > 0.5))) {
  // (mode 3: the wet fur of sea lions, the feathers of penguins) big smooth skins (cetaceans, sharks) read as plastic up close: broad blotches break up the flat flanks, and fine
  // creases run along the body (wrinkles, healed scuffs). Not on low: three more noise taps
  float bm = crFbm(qw * vec2(3.0, 5.0) + sd * 0.7);
  float wr = crNoise(qw * vec2(40.0, 170.0) + sd);
  crCol *= (0.9 + 0.2 * bm) * (0.95 + 0.1 * wr);
  // the same two fields as relief: the creases are shallow folds (only in a close pass: they are ~0.006 lengths
  // wide), the blotches a slow swell of the surface under them
  crRel += (wr - 0.5) * 0.0006 * (1.0 - smoothstep(0.0015, 0.004, crFp)) + (bm - 0.5) * 0.006 * (1.0 - smoothstep(0.01, 0.03, crFp));
#if WQ >= 2
  // muscle under the skin: the long back muscle and the belly muscle meet in a shallow groove along the flank, and the
  // tail stock carries a keel; light from above picks both out as the body rolls
  float ms = smoothstep(0.24, 0.36, crT) * (1.0 - smoothstep(0.8, 0.92, crT)), gv = vN - 0.05;
  crRel += (0.0055 * ms * (1.0 - exp(-gv * gv * 45.0)) + 0.004 * smoothstep(0.62, 0.78, crT) * exp(-vN * vN * 60.0)) * (1.0 - smoothstep(0.02, 0.05, crFp));
#endif
}
#endif
#if WQ >= 2
// Close-up skin (detailtex.js, one fetch, within 4-7 m of the lens, eased out by footprint): imbricate scales on bony
// fish (~32 a body length, free edges toward the tail), fine denticle rows on sharks, eels and rays, a faint grain on
// cetaceans, grain and pits on turtle shells. crDtH is the screen derivative of that relief in body lengths
// (FRAG_BUMP turns it into metres); the albedo and, on scaled skin, the sheen follow the scale edges.
vec2 crDtH = vec2(0.0);
float crDtK = 0.0;
{
  vec2 dq = crMode == 2.0 ? q : qw;
  vec2 dqx = dFdx(dq), dqy = dFdy(dq);
  float dL = -1.0, dR = 0.0, dC = 0.0; vec2 dS = vec2(1.0);
  if (crPart == 0.0 && crMode == 0.0) {
    if (crNoGill < 0.5) { dL = 2.0; dS = vec2(4.0); dR = 0.003; dC = 0.12; }       // bony fish: scales
    else { dL = 2.0; dS = vec2(24.0); dR = 0.0004; dC = 0.05; }                      // sharks, eels: denticle rows
  } else if (crPart == 0.0 && crMode == 2.0) { dL = 2.0; dS = vec2(24.0); dR = 0.0004; dC = 0.05; }   // rays
  else if (crPart == 0.0 && crMode == 1.0) { dL = 1.0; dS = vec2(3.0, 8.0); dR = 0.0005; dC = 0.06; } // cetaceans
  else if (crPart == 10.0) { dL = 1.0; dS = vec2(4.0); dR = 0.0008; dC = 0.12; }                    // turtle shell: horn grain, pits
  float dF = (dL < 0.5 ? 0.0625 : dL < 1.5 ? 0.05 : 0.125) / dS.x;   // feature size, body lengths
  crDtK = dL < 0.0 ? 0.0 : (1.0 - smoothstep(4.0, 7.0, length(vViewPosition))) * (1.0 - smoothstep(0.6, 1.2, crFp / dF));
  if (crDtK > 0.001) {
    vec4 dt = dtRead(dq * dS, dqx * dS, dqy * dS, dL);
    crDtH = dt.xy * dR * crDtK;
    crCol *= 1.0 + (dt.w - 0.5) * 2.0 * dC * crDtK;
    crSheen *= 1.0 + (dt.w - 0.5) * 0.6 * crDtK * step(1.5, dL);
  }
}
#endif
if (crMode == 0.0 && crPart == 0.0 && vPat2.z > 0.12) {
  vec2 sq = qw * vec2(68.0, 92.0);
  float scl = abs(sin(sq.x + sq.y * 0.5)) * abs(sin(sq.x - sq.y * 0.5));
  // (a scale is ~0.046 lengths across: below about four pixels the rows ease to their mean, 0.405)
  float sclK = 1.0 - smoothstep(0.005, 0.014, crFp);
  scl = mix(0.405, scl, sclK);
#if WQ > 0
  // every scale a low dome, so a flank catches the light scale by scale (bony fish: a shark's skin is smooth)
#if WQ >= 2
  crRel += scl * 0.002 * sclK * (1.0 - crNoGill) * (1.0 - crDtK);   // (the detail texture's scales take over up close)
#else
  crRel += scl * 0.002 * sclK * (1.0 - crNoGill);
#endif
#endif
  crCol *= 0.95 + 0.07 * scl;
  // (on a silver flank the rows modulate the mirror: a strong modulation drew a regular diamond net)
  crSheen *= 0.84 + 0.32 * scl;
  crRough += (0.405 - scl) * 0.12;   // scale edges a little rougher than the scale faces
  float lline = (1.0 - smoothstep(0.0, 0.022, abs(vN - (0.32 - 0.16 * crT)))) * smoothstep(0.12, 0.2, crT) * smoothstep(0.86, 0.76, crT);
  crCol = mix(crCol, crCol * 1.3 + 0.015, lline * 0.35);
}
if (crMode == 0.0 && crPart == 0.0 && crNoGill < 0.5) { // gill cover: a fine curved edge behind the eye, the cheek a touch lighter
  float tg = 0.205 + 0.04 * vN * vN;
  float gEdge = (1.0 - smoothstep(0.0025, 0.008, abs(crT - tg))) * (1.0 - smoothstep(0.55, 0.85, abs(vN)));
  crCol *= 1.0 - 0.3 * gEdge;
  crCol = mix(crCol, crCol * 1.1 + 0.006, (1.0 - smoothstep(tg - 0.07, tg - 0.01, crT)) * smoothstep(0.03, 0.08, crT) * 0.35 * (1.0 - smoothstep(0.5, 0.8, abs(vN))));
}
float crBump = 0.0, crTip = 0.0; // octopus: skin relief (m, normal_fragment_maps below), translucent arm tips
if (crMode == 6.0 && crPart != 4.0) {
  // octopus skin. Three planar lookups give a 3D-ish field (one planar map streaked down the mantle sides): a coarse
  // mottle that darkens and clears slowly in place, papillae (lighter tips, darker creases)
  vec3 lp = vLoc * 7.0 + sd;
  float mo = clamp(((crFbm(lp.xz) + crFbm(lp.xy + 3.7) + crFbm(lp.zy + 7.1)) * 0.3333 - 0.5) * 3.0 + 0.5, 0.0, 1.0); // (the average is flat: stretched)
  float th = 0.5 + 0.15 * sin(uTime * 0.13 + crNoise(lp.xz * 0.35) * 6.28);
  crCol *= mix(1.12, 0.58, smoothstep(th - 0.1, th + 0.1, mo));
  vec3 lq = vLoc * 30.0 + sd;
  float pap = clamp(((crNoise(lq.xz) + crNoise(lq.xy + 5.3) + crNoise(lq.zy + 9.1)) * 0.3333 - 0.5) * 3.5, -1.0, 1.0);
  crCol *= 0.9 + 0.2 * pap;
  crBump = (pap * 0.0035 + mo * 0.004) * (crPart == 6.0 ? 0.5 : 1.0);
  if (crPart == 6.0) {
    // arm cross-section from the rest pose (buildOctopus): the underside is paler, with two staggered rows of rimmed suckers
    float d = vGv.w, f = clamp(d / 0.55, 0.0, 1.0);
#ifndef CR_MODEL // (a modelled arm has its suckers in its relief)
    float k = vGv.z, c = max(f - 0.75, 0.0) * 4.0;
    float a = (k + 0.5) * 0.7853982 + 0.5 * sin(k * 1.7 + 1.0) * f;
    vec2 dir = vec2(cos(a), sin(a));
    float rad = max(0.045 * (1.0 - 0.9 * pow(f, 0.8)), 0.003);
    float lat = dot(vLoc.xz, vec2(-dir.y, dir.x));
    float und = smoothstep(0.1, -0.6, (vLoc.y - 0.07 * exp(-f * 6.0) - 0.018 - c * c * 0.06) / rad);
    crCol = mix(crCol, cB * 0.9, und * 0.65);
    float u = d * 83.0 + step(0.0, lat) * 0.5;
    float sk = length(vec2((fract(u) - 0.5) / 83.0, abs(lat) - rad * 0.4)) / min(rad * 0.4, 0.0055);
    float suck = (1.0 - smoothstep(0.75, 1.0, sk)) * und;
    crCol = mix(crCol, mix(cB * 0.55, cB * 1.08, smoothstep(0.35, 0.6, sk)), suck * 0.8);
    crBump += suck * smoothstep(0.25, 0.7, sk) * 0.0015;
#endif
    crTip = smoothstep(0.55, 1.0, f);
    crCol = mix(crCol, cB, crTip * 0.25);
  }
  crBump *= 1.0 - smoothstep(2.5, 7.0, length(vViewPosition)); // relief only up close (it shimmers when minified)
}
if (crMode == 6.0) { // blanching when alarmed; a dark flush of the chromatophores at the moment of the startle
  crCol = mix(crCol, cB * 1.15, clamp(vExc - 1.0, 0.0, 1.0) * 0.55);
  crCol = mix(crCol, cP * 0.45, clamp(vExc - 2.4, 0.0, 1.0) * 0.85);
}
${FRAG_SCAR}if (crPart == 10.0) {
  // turtle shell: horn is dry-looking and matte under water, and about half of the adults carry a film of algae and
  // silt in patches over the plates (thickest on the rear half), a few nearly covered. Medium and up read one noise
  // tap for the patches; low reuses the skin micro-variation.
  crRough = max(crRough, 0.6);
  float al = smoothstep(0.45, 0.95, crH3) * (1.0 - crJuv);
#if WQ > 0
  float an = crNoise(qw * 7.0 + vVar.x * 29.0);
#else
  float an = crMn;
#endif
  float film = al * (1.0 - smoothstep(0.38, 0.62, an - 0.25 * crT + 0.12));
  crCol = mix(crCol, vec3(0.034, 0.05, 0.02) + crCol * 0.35, film * 0.7);
  crRough = mix(crRough, 0.9, film);
}
if (vVar2.z > 0.01 && (crPart == 10.0 || (crMode == 1.0 && crPart == 0.0 && vN > -0.3 && crT < 0.35))) { // barnacles
  vec3 bc = crCell((crPart == 10.0 ? q : qw) * 42.0 + vVar.x * 13.0);
  float bb = (1.0 - smoothstep(0.12, 0.24, bc.x)) * step(1.0 - vVar2.z, bc.z);
  crCol = mix(crCol, vec3(0.62, 0.6, 0.53), bb * 0.85); crRough = mix(crRough, 0.9, bb);
#if WQ > 0
  crRel += bb * 0.0025 * (1.0 - smoothstep(0.002, 0.005, crFp));   // they stand proud of the skin
#endif
}
if (vVar2.w > 0.01 && crPart == 3.0) { // fluke pattern unique to the individual (photo-ID)
  float fp = crFbm(q * 3.2 + vVar.x * 61.0) + 0.25 * crNoise(q * 11.0 + vVar.x * 7.0);
  crCol = mix(crCol, mix(cD * 0.5, vec3(0.82, 0.83, 0.82), smoothstep(0.55, 0.62, fp)), vVar2.w);
}
if (vVar2.y > 0.01) { // faded / worn individuals
  float l = dot(crCol, vec3(0.3, 0.5, 0.2));
  crCol = mix(crCol, vec3(l) * 1.05, vVar2.y * 0.5);
}
if (glowMode == 1.0) crGlow += cA * m1.x * (0.05 + 3.0 * uGlow) * max(crGlowAmt, 0.2);
if (glowMode == 2.0) crGlow += cA * (0.03 + 1.6 * uGlow) * crGlowAmt * (crPart == 6.0 ? 0.6 : 1.0);
if (glowMode == 3.0) crGlow += cA * (0.02 + 2.5 * uGlow) * crGlowAmt * max(m1.x, m2.x);
if (glowMode == 4.0) {          // ctenophore comb rows: travelling rainbow
  float a = atan(vLoc.z, vLoc.x) * 1.2732395;
  float row = 1.0 - smoothstep(0.04, 0.12, abs(fract(a) - 0.5));
  vec3 rb = 0.5 + 0.5 * cos(6.2831853 * (vLoc.y * 5.0 - uTime * 1.7 + vec3(0.0, 0.33, 0.67)));
  crGlow += rb * row * (0.35 + 1.4 * uGlow) * crGlowAmt;
  crCol = mix(crCol, rb, row * 0.5);
}
${FRAG_GRADE}diffuseColor.rgb = crCol;
`;

// Skin relief: surface-gradient bump mapping (Mikkelsen 2010) from two height fields of FRAG_COLOR. crBump is the
// octopus skin, in view-space metres (every tier). crRel is everything else, in body lengths, on medium and up: scale
// rows, shell plates, the creases of big smooth skins, barnacles; each fades out by pixel footprint in FRAG_COLOR.
// The derivatives are taken in uniform control flow.
const FRAG_BUMP = /* glsl */`
{
  vec3 crDpx = dFdx(-vViewPosition), crDpy = dFdy(-vViewPosition);
  float crBx = dFdx(crBump), crBy = dFdy(crBump);
#if WQ > 0
  // metres per body length, from the same two position fields; the slope is capped, so a step in the height field
  // (the rim of a barnacle, a plate seam under magnification) cannot throw the normal over
  vec3 crLx = dFdx(vLoc), crLy = dFdy(vLoc);
  float crRs = sqrt((dot(crDpx, crDpx) + dot(crDpy, crDpy)) / max(dot(crLx, crLx) + dot(crLy, crLy), 1e-14));
  crBx += clamp(dFdx(crRel) * crRs, -0.6 * length(crDpx), 0.6 * length(crDpx));
  crBy += clamp(dFdy(crRel) * crRs, -0.6 * length(crDpy), 0.6 * length(crDpy));
#if WQ >= 2
  crBx += clamp(crDtH.x * crRs, -0.6 * length(crDpx), 0.6 * length(crDpx));
  crBy += clamp(crDtH.y * crRs, -0.6 * length(crDpy), 0.6 * length(crDpy));
  if (crMode == 6.0 || crRel != 0.0 || crDtK > 0.001) {
#else
  if (crMode == 6.0 || crRel != 0.0) {
#endif
#else
  if (crMode == 6.0) {
#endif
    vec3 r1 = cross(crDpy, normal), r2 = cross(normal, crDpx);
    float det = dot(crDpx, r1);
    if (abs(det) > 1e-12) normal = normalize(abs(det) * normal - sign(det) * (crBx * r1 + crBy * r2));
  }
}
`;

const FRAG_SHEEN = /* glsl */`
#include <aomap_fragment>
{
  vec3 wN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  vec3 vd = normalize(vWPos - cameraPosition);
  vec3 rd = reflect(vd, wN);
  float nv = clamp(dot(-vd, wN), 0.0, 1.0);
  float fr = pow(1.0 - nv, 4.0);
  float dB = max(0.0, uSurfaceY - vWPos.y);
  float sk = skyVis(vWPos);
  // Skin is not plastic: only silvery guanine (sheen above ~0.5, crSilver) is a mirror that shows the sun and the
  // window sharply. A rough skin (sharks' and rays' denticles, turtle horn, scaled flanks, fur) reflects the same
  // surroundings blurred: the lookup direction leans from the mirror direction toward the normal (crBlur), which
  // spreads the sun and the window into a soft sheen instead of a hotspot, and its grazing Fresnel rim is weaker.
  float crSilver = smoothstep(0.45, 0.85, crSheen);
  float crBlur = smoothstep(0.3, 0.85, crRough) * (1.0 - crSilver);
  vec3 rdB = normalize(mix(rd, wN, crBlur * 0.8));
  vec3 env = waterColor(rdB) * exp(-uLightSigma * dB * 0.6) * (0.35 + 0.65 * uAmbientScale) * sk;
  // the bright surface / Snell's window above: silvery flanks flash as they tilt toward it
  float up = clamp(rdB.y, 0.0, 1.0);
  env += uSunColor * uSunScatter * (0.6 * up * up * up + 0.45 * mix(0.2, 1.0, crSilver) * pow(max(dot(rdB, uSunDir), 0.0), 8.0)) * exp(-uLightSigma * dB) * sk;
  // thin-film colour belongs to silvery guanine skin only (it drew a rainbow arc along sharks' backs)
  vec3 irid = 1.0 - 0.12 * smoothstep(0.5, 0.8, crSheen) + 0.12 * smoothstep(0.5, 0.8, crSheen) * cos(6.2831853 * (nv * 1.4 + vec3(0.0, 0.33, 0.67)));
  reflectedLight.indirectSpecular += env * irid * crSheen * (0.3 + 0.7 * fr * (1.0 - 0.55 * crBlur)) * 1.5;
  // Matte skins also take less of the direct highlight: three's GGX lobe widens with roughness but keeps its energy,
  // the caustics boost it (LIGHT_PATCH) and the lamps' specular there is a fixed narrow lobe. Eyes (0.05) and wet
  // skins keep it all.
  reflectedLight.directSpecular *= 1.0 - 0.65 * smoothstep(0.42, 0.88, crRough);
  // the flash of a school: a silver flank is a vertical mirror. Seen side-on it reflects the dim blue water; a roll or
  // turn of a few tens of degrees swings the reflection into Snell's window (rd.y above ~0.66) or onto the sun, and the
  // flank blinks white for an instant. The roll and the spine bend already turn the normals, so this ripples through a
  // school by itself. Squared sheen: strong on silvery fish (sheen ~1), all but absent on matte skin and fins. Flanks
  // only: the mirror guanine is on the sides, and the back would otherwise catch the window all the time.
  float crWin = (smoothstep(0.6, 0.78, rd.y) + 1.6 * pow(max(dot(rd, uSunDir), 0.0), 40.0)) * smoothstep(0.85, 0.55, abs(wN.y));
  // (moonlight keeps a faint glint: the window is dim at night)
  reflectedLight.indirectSpecular += uSunColor * (uSunScatter * crWin * crSheen * crSheen * 0.6 * (1.0 - 0.6 * uNight)) * exp(-uLightSigma * dB) * sk;
  if (crPart == 4.0) {
    // catchlight: the wet cornea mirrors a small bright point of Snell's window (or the lamps beside the lens), so a
    // near eye reads as alive rather than a painted disc
    // (a small round spot between the sun and the zenith; none on the matt black of a nose or a mouth line)
    float cl = smoothstep(0.965, 0.985, dot(rd, normalize(uSunDir + vec3(0.0, 0.8, 0.0)))) * step(vGv.z, 0.05) * uSunScatter * sk * (1.0 - 0.6 * uNight);
    reflectedLight.indirectSpecular += uSunColor * cl * 1.1 * exp(-uLightSigma * dB) + vec3(1.0, 0.94, 0.85) * (uLamp * pow(nv, 60.0) * exp(-uSigma * length(vViewPosition)) * 1.2
      * smoothstep(0.6, 0.9, -normalize(vViewPosition).z)); // only inside the beams (an eye beside the lens stays dark)
  }
  if (uLamp > 0.001) {
    // ROV lamps: white bellies and silver flanks (albedo ~0.85, several times the reef's) facing the lamps clipped to
    // glowing white blobs. Under the lamps an animal's direct light gets a soft knee on bright albedo only (darker and
    // colourful skin keeps its response), less wet-skin glare, and a soft shoulder on the sum (hue kept; the
    // emissive glow of photophores is untouched)
    float crA = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    if (crA > 0.3) reflectedLight.directDiffuse *= mix(1.0, (0.3 + (crA - 0.3) / (1.0 + (crA - 0.3) * 8.0)) / crA, uLamp);
    reflectedLight.directSpecular *= 1.0 / (1.0 + 1.5 * uLamp);
    // the lamps sit beside the lens: silvery flanks turned toward the camera mirror them back (hatchetfish, lanternfish,
    // jacks in the night beams) - bodies read as more than their photophore dots
    float crD = length(vViewPosition);
    reflectedLight.directSpecular += vec3(1.0, 0.94, 0.85) * uLamp * 14.0 * exp(-uSigma * crD) / (1.0 + 0.04 * crD * crD)
      * (crD * crD / (crD * crD + 5.0)) * crSheen * pow(nv, 12.0) * 0.12;
    // the shoulder tops out a little below white on screen: its ceiling follows the post exposure (main.js:
    // 1 + 1.4 glow + 0.4 (1 - sun)), which runs high in the dark zones where nothing else is lit
    float crL = dot(reflectedLight.directDiffuse + reflectedLight.directSpecular, vec3(0.2126, 0.7152, 0.0722));
    float crMax = 0.55 / (1.0 + 1.4 * uGlow + 0.4 * (1.0 - min(uSunScatter, 1.0))), crKnee = crMax * 0.4;
    if (crL > crKnee) {
      float crK = mix(1.0, (crKnee + (crL - crKnee) / (1.0 + (crL - crKnee) / (crMax - crKnee))) / crL, uLamp);
      reflectedLight.directDiffuse *= crK; reflectedLight.directSpecular *= crK;
    }
  }
}
`;

const FOG_LINE = 'outgoingLight = waterFog(outgoingLight, vWPos);';
const CR_HAZE = FOG_LINE + `
if (vFade < 0.995) outgoingLight = mix(waterColor(normalize(vWPos - cameraPosition)), outgoingLight, smoothstep(0.25, 1.0, vFade));`;

function patchShader(shader, jelly, model = 0) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <beginnormal_vertex>', VERT_MAIN)
    .replace('#include <begin_vertex>', 'vec3 transformed = crPos;');
  let fs = shader.fragmentShader
    .replace('#include <color_fragment>', model === 1 ? FRAG_COLOR_TEX : model ? FRAG_COLOR + FRAG_OWN : FRAG_COLOR)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = crRough;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (model ? FRAG_BUMP_M : '') + FRAG_BUMP)
    .replace('#include <aomap_fragment>', FRAG_SHEEN);
  if (!fs.includes(FOG_LINE)) throw new Error('creature shader: fog line not found');
  fs = fs.replace(FOG_LINE, CR_HAZE);
  if (jelly) fs = '#define CR_JELLY\n' + fs;
  if (model) { fs = '#define CR_MODEL ' + model + '\n' + fs; shader.vertexShader = '#define CR_MODEL ' + model + '\n' + shader.vertexShader; }
  const finT = `if (crFin || crTip > 0.0) { // thin fins and octopus arm tips let light through
      vec3 vdir = normalize(vWPos - cameraPosition);
      // toward the sun, and (seen from below) against the bright surface: fins glow as the downwelling light comes through
      float bl = pow(max(dot(vdir, uSunDir), 0.0), 3.0) + 0.35 * smoothstep(0.45, 0.9, vdir.y);
      float dB = max(0.0, uSurfaceY - vWPos.y);
      crGlow += diffuseColor.rgb * (uSunColor * uSunScatter * bl * 0.55 * exp(-uLightSigma * dB) * skyVis(vWPos) + (0.3 * uWaterDeep + 0.1 * uWaterUp) * mix(0.35, 1.0, skyVis(vWPos))) * (crFin ? 1.0 : crTip * 0.6);
    }
  `;
  const emis = finT + (jelly
    ? `{ // daylight scattered through the thin bell: rims glow against the water (keeps translucent bells readable in murk)
         float fr0 = 1.0 - abs(dot(normalize(vViewPosition), normal));
         float dBj = max(0.0, uSurfaceY - vWPos.y);
         crGlow += diffuseColor.rgb * uSunColor * uSunScatter * exp(-uLightSigma * dBj) * skyVis(vWPos) * (0.1 + 0.55 * fr0 * fr0);
         // under the lamps the same: the beam scatters in the bell's tissue and the rim glows softly
         float dL = length(vViewPosition);
         crGlow += diffuseColor.rgb * vec3(1.0, 0.94, 0.85) * uLamp * (0.03 + 0.3 * fr0 * fr0) * exp(-uSigma * dL) / (1.0 + 0.02 * dL * dL);
       }
       totalEmissiveRadiance += crGlow;
       {
         float fres = 1.0 - abs(dot(normalize(vViewPosition), normal));
         float baseA = vPat2.z;
         float a = (crPart == 6.0) ? baseA * 1.3 : baseA * (0.3 + 0.9 * fres * fres);
         a = max(a, max(m1.x, m2.x) * baseA * 1.4);
         diffuseColor.a = clamp(a + dot(crGlow, vec3(0.3)) * 0.5, 0.0, 0.95) * vFade;
       }`
    : 'totalEmissiveRadiance += crGlow;');
  fs = fs.replace('#include <emissivemap_fragment>', emis);
  if (jelly) {
    fs = fs.replace('float crSheen = vPat2.z;', 'float crSheen = 0.35;');
    // a bell is a soft gel, not a mirror: no flank flash
    fs = fs.replace('crWin * crSheen * crSheen', '0.0');
  }
  shader.fragmentShader = fs;
}

export function makeMaterials() {
  // the baked pattern fields are built here, on first use, so every entry point (the app, the gallery) has them
  const uniforms = { uPatTex: { value: patternTexture() } };
  const opaque = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0 });
  applyWater(opaque, {
    key: 'creature-v1',
    uniforms,
    vertexHead: VERT_HEAD,
    fragmentHead: FRAG_HEAD,
    patch: (sh) => patchShader(sh, false),
  });
  const jelly = new THREE.MeshStandardMaterial({
    roughness: 0.3, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    // colour blends as usual; alpha falls by what the jelly covers, which marks it as moving for the temporal pass (post.js)
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  applyWater(jelly, {
    key: 'creature-jelly-v1',
    uniforms,
    vertexHead: VERT_HEAD,
    fragmentHead: FRAG_HEAD,
    patch: (sh) => patchShader(sh, true),
  });
  // the material of one model (models.js): tex = its two pictures; own: the species' own colours on the model's shape
  const model = (tex, own) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0 });
    applyWater(m, {
      key: own ? 'creature-own-v1' : 'creature-tex-v1',
      uniforms: { ...uniforms, uCrMap: { value: tex[0] }, uCrNrm: { value: tex[1] } },
      vertexHead: VERT_HEAD, fragmentHead: FRAG_HEAD,
      patch: (sh) => patchShader(sh, false, own ? 2 : 1),
    });
    return m;
  };
  return { opaque, jelly, model };
}
