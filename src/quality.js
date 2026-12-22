// Hardware tiers and quality presets, plus the runtime quality controller (resolution + features).
// Tiers: low (phones, old integrated GPUs) | medium (Iris / Iris Xe / Radeon integrated, tablets) |
// high (discrete GPUs, Apple Silicon) | ultra (top discrete GPUs, Apple M Max/Ultra, or ?quality=ultra).
// Props and creatures only distinguish 'low' from everything else (env.tier === 'low').
import { setWaterQuality } from './water.js';
import { LOAD, setLoad } from './load.js';

// shaftSteps: god-ray march steps; aoSamples: SSAO taps (0 = off); bloomStart: 0 = half-res bloom, 1 = quarter;
// taa: jittered frames averaged over time (post.js), which smooths edges and fine detail for less than MSAA costs;
// msaa: samples on top of that (without the temporal pass, ?taa=0, a tier falls back to 2). snow: marine-snow
// particles; shadowBox: half width (m) of the sun's shadow map and how far ahead of the lens its middle is (low has soft
// patches instead, softshadow.js); fast: follow a screen faster than 60 Hz (More has the switch); lod: prop LOD draw distances (m ahead).
export const PRESETS = {
  low: {
    dprMax: 1, resStart: 1, resMin: 0.5, msaa: 0, taa: false, fxaa: true, shaftDiv: 4, shaftSteps: 16, ao: false, aoSamples: 0,
    shadows: false, shadowMap: 0, caustics: 256, causticHalfRate: true, bloomStart: 1, snow: 4000, lod: { near: 45, mid: 100 },
  },
  medium: {
    dprMax: 1.25, resStart: 1, resMin: 0.55, msaa: 0, taa: true, fxaa: false, shaftDiv: 3, shaftSteps: 20, ao: true, aoSamples: 8,
    shadows: true, shadowMap: 1024, shadowBox: [18, 14], caustics: 512, causticHalfRate: false, bloomStart: 0, snow: 6000, lod: { near: 60, mid: 125 },
  },
  high: {
    dprMax: 1.5, resStart: 1, resMin: 0.55, msaa: 0, taa: true, fxaa: false, shaftDiv: 2, shaftSteps: 28, ao: true, aoSamples: 12,
    shadows: true, shadowMap: 2048, shadowBox: [48, 32], caustics: 512, causticHalfRate: false, bloomStart: 0, snow: 8000, lod: { near: 75, mid: 160 },
  },
  ultra: {
    dprMax: 2, resStart: 1, resMin: 0.6, msaa: 2, taa: true, fxaa: false, shaftDiv: 2, shaftSteps: 48, ao: true, aoSamples: 16,
    shadows: true, shadowMap: 4096, shadowBox: [36, 26], fast: true, caustics: 1024, causticHalfRate: false, bloomStart: 0, snow: 10000, lod: { near: 95, mid: 200 },
  },
};

let TIER = 'medium';
export const currentTier = () => TIER;
export const currentPreset = () => PRESETS[TIER];

export function gpuName(renderer) {
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
}

// Top-end discrete GPUs that comfortably run ultra.
const ULTRA = /RTX\s?(30[789]0|40[789]0|50[789]0|A[456]000|[456]000 Ada)|RX\s?(6[89][05]0|7[89]00|90[67]0)|Radeon Pro W7[89]|Apple M\d+ (Max|Ultra)/i;
const PHONE = /Android|iPhone|iPod|Mobile/i;

// Tier from the GPU renderer string (ANGLE strings look like "ANGLE (Intel, Intel(R) HD Graphics 4600 ...)").
export function tierFor(g, ua = '', touchMac = false, cores = 4) {
  if (PHONE.test(ua)) return 'low';                                                // phones
  if (touchMac || /iPad/i.test(ua)) return 'medium';                               // tablets
  if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(g)) return 'low'; // CPU rasterisers
  if (/Adreno\D*X\d/i.test(g)) return 'medium';                                     // Snapdragon X laptops (Adreno X1-85): Iris Xe class
  if (/Mali|Adreno|PowerVR|Tegra|VideoCore|Immortalis/i.test(g)) return 'low';     // ARM laptops, Chromebooks
  if (!g) return cores >= 8 ? 'medium' : 'low';                                     // renderer hidden: be modest
  if (ULTRA.test(g)) return 'ultra';
  // Apple Silicon ("Apple M2"); Safari reports every Mac as "Apple GPU", and only Apple Silicon has 8+ cores everywhere
  if (/Apple/i.test(g)) return /Apple M\d/i.test(g) || cores >= 8 ? 'high' : 'medium';
  if (/Intel/i.test(g)) {
    if (/Arc\(TM\) [AB]\d{3}|Arc [AB]\d{3}/i.test(g)) return 'high';               // discrete Arc A770, B580
    if (/Iris(\(R\)|\(TM\))?\s*Graphics\s*[56]\d00\b/i.test(g)) return 'low';        // Haswell / Broadwell Iris 5100, 6100 (not Iris Pro): HD 4600 class
    return /Iris|Xe|Arc/i.test(g) ? 'medium' : 'low';                               // Iris / Xe / Arc iGPU vs HD / UHD
  }
  if (/AMD|Radeon|ATI/i.test(g)) {
    if (/RX\s?\d|Pro\s?W?\d{3,4}|R9|Vega\s?(56|64)|Radeon VII/i.test(g)) return 'high'; // discrete
    // old APUs (Kaveri / Carrizo "R7 Graphics", "HD 8610G", Vega 3) and the 2-CU Radeon 610M
    if (/\b(R[2-7]|Vega\s?[23])\s+Graphics|HD\s?\d{4}[GD]\b|\b6[01]0M\b/i.test(g)) return 'low';
    return 'medium';                                                                  // Vega 6-11 / 680M / 780M integrated
  }
  if (/NVIDIA|GeForce|Quadro|RTX|GTX|Tesla/i.test(g)) {
    return /MX\s?\d|GT\s?\d{3}|NVS|GeForce \d{3}M?\b|GTX\s?(6|7)\d0M?\b/i.test(g) ? 'medium' : 'high';
  }
  return 'high'; // unknown desktop GPU: the controller steps down if it cannot keep up
}

// What earlier visits measured on this device: names say little about a phone (every iPhone is "Apple GPU"), so a device
// that ran the low tier at full rate and full density for 45 s starts as medium next time, and one that could not keep
// up with every saving made starts a tier lower. A device that was moved up goes back as soon as medium needs a coarse
// picture for 20 s. Kept for 30 days, or until the viewer picks Auto (forgetMeasured).
// { gpu, tier, up: it was moved up, low: it failed, at: when }
const LEARN = 'boundlessBlue.measured', BELOW = { medium: 'low', high: 'medium', ultra: 'high' };
const learned = (gpu) => { try { const L = JSON.parse(localStorage.getItem(LEARN)); return L && L.gpu === gpu && PRESETS[L.tier] && Date.now() - L.at < 30 * 864e5 ? L : null; } catch (e) { return null; } };
const learn = (o) => { try { localStorage.setItem(LEARN, JSON.stringify({ ...o, at: Date.now() })); } catch (e) { /* storage blocked */ } };
export const forgetMeasured = () => { try { localStorage.removeItem(LEARN); } catch (e) { /* storage blocked */ } };

export function detectTier(renderer, requested = 'auto') {
  let t = requested;
  if (!PRESETS[t]) {
    const ua = navigator.userAgent;
    const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1; // iPadOS reports a Mac UA
    const gpu = gpuName(renderer), L = learned(gpu);
    t = L ? L.tier : tierFor(gpu, ua, touchMac, navigator.hardwareConcurrency || 4);
  }
  TIER = t;
  setWaterQuality(t); // baked into every water-patched shader as WQ
  return t;
}

// Feature ladder: entry 0 is the preset at full quality; each following entry is a little cheaper, ordered so the
// least visible savings come first. A 'high' tier gets an extra entry in front (ultra-like extras) that is only
// used when GPU timing shows plenty of headroom.
function featureLadder(P, bonus) {
  let f = {
    msaa: P.msaa, shaftSteps: P.shaftSteps, aoSamples: P.ao ? P.aoSamples : 0, bloomStart: P.bloomStart,
    shadowMap: P.shadows ? P.shadowMap : 0, causticHalfRate: P.causticHalfRate,
  };
  const L = [f];
  const push = (ch) => { f = Object.assign({}, f, ch); L.push(f); };
  if (f.shaftSteps > 20) push({ shaftSteps: Math.round(f.shaftSteps * 0.7) });
  if (f.bloomStart === 0) push({ bloomStart: 1 });
  if (f.aoSamples > 8) push({ aoSamples: 8 });
  if (f.shadowMap > 2048) push({ shadowMap: 2048 });
  if (f.msaa > 2) push({ msaa: 2 });
  if (f.shadowMap > 1024) push({ shadowMap: 1024 });
  else if (f.shadowMap) push({ shadowMap: 0 }); // (medium: before the AO; 0 fades the shadows out and stops drawing them, main.js sunShadow)
  if (f.aoSamples > 0) push({ aoSamples: 0 });
  if (f.msaa > 0) push({ msaa: 0 });
  if (f.shaftSteps > 12) push({ shaftSteps: 12 });
  if (!f.causticHalfRate) push({ causticHalfRate: true });
  if (f.shadowMap) push({ shadowMap: 0 });
  if (bonus) L.unshift(Object.assign({}, L[0], { shaftSteps: 40, aoSamples: 16, shadowMap: P.shadows ? 4096 : 0 }));
  return L;
}

let ACTIVE = null;
// Post registers itself here when it is created, so feature changes reach it.
export function registerPost(post) { if (ACTIVE) ACTIVE.attach(post); }
// The running controller (for stats / the control deck): .scale, .level, .ladder.length, .features, .gpuMs, .fps
export const qualityController = () => ACTIVE;

// Runtime quality: lowers features and render resolution when frames run long and raises them back when there is
// headroom. GPU time comes from timer queries (post.gpuMs) when the browser offers them; otherwise from the frame
// interval. Decisions need a sustained condition, and a step up that soon proves too costly doubles the wait before
// the next try (hysteresis). Features change without popping: AO fades, shafts and bloom keep their brightness.
// Phones keep the low feature set but start at 1 CSS px per pixel, and with headroom the scale climbs past 1 toward
// the screen's own density (at most DPR 2); above 1 it is the first thing given back when frames run long.
// Neither helps a device held up by its processor or by the number of shapes. The load level (load.js) does: fewer
// animals and shorter distances for small scenery. It rises when frames run long and our own work takes more than
// half of the frame, or once everything else is spent, and falls again after a long smooth spell. (Long frames alone
// say nothing: a 50 Hz screen or a browser's own power saving gives them too.)
export class AdaptiveResolution {
  constructor(renderer, onResize, preset, fpsCap, enabled) {
    this.renderer = renderer; this.onResize = onResize; this.preset = preset;
    const phone = this.phone = PHONE.test(navigator.userAgent) && (preset === PRESETS.low || preset === PRESETS.medium);
    this.enabled = enabled;
    this._dpr();
    this.scale = phone ? 1 : preset.resStart;
    this.resMin = preset.resMin ?? 0.5;
    this.fpsCap = fpsCap;
    this.frameAvg = 16; this.timer = 0; this.age = 0;
    this.bonus = preset === PRESETS.high && enabled;
    this.ladder = featureLadder(preset, this.bonus);
    this.minLevel = this.bonus ? 1 : 0;            // the bonus entry unlocks once GPU timing is known to work
    this.level = this.minLevel;
    this.features = this.ladder[this.level];
    this.post = null; this.sun = null;
    this.topFor = 0; this.floorFor = 0; this.saver = false; // seconds at full quality with room to spare / at the lowest and still slow
    this.slowFor = 0; this.roomFor = 0; this.sinceUp = 1e9; this.stableFor = 0; this.backoff = 0;
    this.loadFor = 0; this.easyFor = 0; this.loadBack = 0; this.sinceLoad = 1e9; this.cpuAvg = 0; setLoad(0);
    this.lastDown = 'res'; this.lastUp = 'feat'; this.undo = null; // undo: state before the last step up
    renderer.setPixelRatio(this.baseDPR * this.scale);
    this._watchDPR();
    ACTIVE = this;
  }
  // Pixel ratio at scale 1 (capped by the preset) and how far a phone may climb past it, from the screen's density.
  _dpr() {
    const dpr = window.devicePixelRatio || 1;
    this.baseDPR = Math.min(dpr, this.phone && this.enabled ? 1 : this.preset.dprMax);
    this.scaleMax = this.phone && this.enabled && !this.saver ? Math.max(1, Math.min(dpr, 2) / this.baseDPR) : 1;
  }
  // Follow the window to a screen of another density (or a browser zoom): otherwise a window moved from a 1x to a
  // 2x monitor stays blurry, or the reverse keeps paying for 2x. The scale (and the feature level) are kept.
  _watchDPR() {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    const on = () => { if (mq.removeEventListener) mq.removeEventListener('change', on); this.dprChanged(); this._watchDPR(); };
    if (mq.addEventListener) mq.addEventListener('change', on);
  }
  dprChanged() {
    this._dpr();
    this._setScale(Math.min(this.scale, this.scaleMax));
  }
  // Battery saver (main.js: 30 frames a second): no density above 1 either.
  setSaver(on, cap) { this.saver = on; this.fpsCap = cap; this.slowFor = this.roomFor = 0; this.frameAvg = cap > 0 ? 1000 / cap : 16; this.dprChanged(); }
  // Remember what this device can do (detectTier, next visit).
  _measure(slow, room, win) {
    if (this.saver || (this.fpsCap > 0 && this.fpsCap < 50)) return;
    this.topFor = room && this.level === 0 && this.scale >= this.scaleMax - 1e-3 ? this.topFor + win : slow ? 0 : this.topFor;
    const gpu = gpuName(this.renderer), L = learned(gpu), up = !!(L && L.up && L.tier === TIER);
    const floor = up ? this.scale < 0.8 : slow && this.level === this.ladder.length - 1 && this.scale <= this.resMin + 1e-3;
    this.floorFor = floor ? this.floorFor + win : 0;
    if (this.floorFor > (up ? 20 : 15) && BELOW[TIER]) { this.floorFor = 0; learn({ gpu, tier: BELOW[TIER], low: true }); }
    else if (this.topFor > 45 && TIER === 'low' && !(L && L.low)) { this.topFor = 0; learn({ gpu, tier: 'medium', up: true }); }
  }
  get fps() { return 1000 / this.frameAvg; }
  get gpuMs() { return this.post && this.post.gpuValid ? this.post.gpuMs : 0; }
  attach(post) {
    this.post = post;
    post.scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) this.sun = o; });
    this._apply();
  }
  _apply() {
    const f = this.features;
    if (this.post) this.post.setFeatures(f);
    this.preset.causticHalfRate = f.causticHalfRate;            // read by main.js every frame
    if (this.sun && f.shadowMap && this.sun.shadow.mapSize.x !== f.shadowMap) {
      const sh = this.sun.shadow;
      sh.mapSize.set(f.shadowMap, f.shadowMap);
      if (sh.map) { sh.map.dispose(); sh.map = null; }            // re-created at the new size on the next render
      sh.radius = 4 * f.shadowMap / (this.map0 ||= this.preset.shadowMap); // same softness in metres
      this.preset.shadowMap = f.shadowMap;                       // main.js snaps the shadow frustum to these texels
    }
  }
  _setScale(s) {
    this.scale = s;
    this.renderer.setPixelRatio(this.baseDPR * s);
    this.onResize();
  }
  _down() {
    // the last step up was too optimistic: undo exactly that step. A regular step down (0.08) after a 0.04 step
    // up overshot below where it started, and the next probe climbed back: a resize every few minutes.
    if (this.sinceUp < 12 && this.undo) {
      const u = this.undo; this.undo = null;
      if (u.scale !== this.scale) this._setScale(u.scale);
      if (u.level !== this.level) { this.level = u.level; this.features = this.ladder[u.level]; this._apply(); }
      this.backoff = Math.min(5, this.backoff + 1);
      this.stableFor = 0;
      return;
    }
    this.undo = null;
    const canF = this.level < this.ladder.length - 1, canR = this.scale > this.resMin + 1e-3, hi = this.scale > 1 + 1e-3;
    // density above scale 1 goes first; then mild resolution drops (down to 0.76) alternate with feature drops,
    // and deeper drops come only once features are gone
    const res = canR && (hi || !canF || (this.scale > 0.77 && this.lastDown === 'feat'));
    if (res) { this._setScale(Math.max(this.resMin, +(this.scale - (hi ? 0.1 : 0.08)).toFixed(2))); this.lastDown = 'res'; }
    else if (canF) { this.features = this.ladder[++this.level]; this._apply(); this.lastDown = 'feat'; }
    else if (LOAD.level < LOAD.max) this._load(1); // (everything else is spent)
    if (this.sinceUp < 12) this.backoff = Math.min(5, this.backoff + 1); // the last step up was too optimistic
    this.stableFor = 0;
  }
  // Fewer shapes and animals (dir 1) or more again (-1).
  _load(dir) {
    if (dir > 0 && this.sinceLoad < 40) this.loadBack = Math.min(4, this.loadBack + 1); // (given back too early: wait longer next time)
    setLoad(LOAD.level + dir); this.sinceLoad = dir < 0 ? 0 : 1e9; this.loadFor = this.easyFor = 0;
  }
  _up() {
    const canF = this.level > this.minLevel, canR = this.scale < this.scaleMax - 1e-3, hi = this.scale > 1 - 1e-3;
    // past scale 1 (phones) only once every feature is back
    const res = canR && (this.scale < 0.76 || !canF || (this.lastUp === 'feat' && !hi));
    const prev = { scale: this.scale, level: this.level };
    if (res) { this._setScale(Math.min(hi ? this.scaleMax : 1, +(this.scale + (hi ? 0.1 : 0.04)).toFixed(2))); this.lastUp = 'res'; }
    else if (canF) { this.features = this.ladder[--this.level]; this._apply(); this.lastUp = 'feat'; }
    else return;
    this.undo = prev;
    this.sinceUp = 0;
  }
  // dt: seconds since the last frame; cpuMs: how much of it our own code took
  update(dt, cpuMs = 0) {
    this.cpuAvg += (cpuMs - this.cpuAvg) * 0.05;
    this.frameAvg = this.frameAvg * 0.95 + dt * 1000 * 0.05;
    if (!this.enabled || document.hidden) { this.slowFor = this.roomFor = 0; return; }
    this.age += dt; this.sinceUp += dt; this.stableFor += dt; this.sinceLoad += dt;
    this.timer += dt;
    if (this.timer < 0.5) return;
    const win = this.timer; this.timer = 0;
    if (this.age < 5) return; // shader compiles and the first chunk builds
    if (this.stableFor > 90 && this.backoff > 0) { this.backoff--; this.stableFor = 0; }
    const target = this.fpsCap > 0 ? Math.max(1000 / this.fpsCap, 16.6) : 16.6;
    const gpu = this.gpuMs;
    if (gpu && this.bonus && this.minLevel > 0) this.minLevel = 0;
    // slow: frames miss the cap (and, when GPU time is known, the GPU is the reason); room: clear headroom
    const slow = gpu ? gpu > target * 0.92 && this.frameAvg > target * 1.05 : this.frameAvg > target * 1.1;
    let room = gpu ? gpu < target * 0.62 && this.frameAvg < target * 1.08 : this.frameAvg < target * 1.03;
    if (this.level === 1 && this.minLevel === 0 && this.scale >= 1) room = room && gpu < target * 0.4; // bonus extras
    this._measure(slow, room, win);
    // (a driver with a full queue blocks inside the draw calls, which looks like our own work: the GPU goes first)
    const gpuFirst = gpu ? slow : this.level < Math.min(2, this.ladder.length - 1) && this.scale > this.resMin + 1e-3;
    this.loadFor = !gpuFirst && this.frameAvg > target * 1.1 && this.cpuAvg > target * 0.55 ? this.loadFor + win : 0;
    if (this.loadFor >= 2.5 && LOAD.level < LOAD.max) this._load(1);
    this.easyFor = this.frameAvg < target * 1.03 ? this.easyFor + win : 0;
    if (LOAD.level > 0 && this.easyFor > 30 * 2 ** this.loadBack) this._load(-1);
    this.slowFor = slow ? this.slowFor + win : 0;
    this.roomFor = room ? this.roomFor + win : 0;
    const resStep = this.scale < 0.76 || this.level <= this.minLevel || this.lastUp === 'feat';
    const wait = (resStep ? 2 : 4) * 2 ** this.backoff;
    if (this.slowFor >= 2) { this._down(); this.slowFor = this.roomFor = 0; }
    else if (this.roomFor >= wait) { this._up(); this.roomFor = 0; }
  }
}
