// Boundless Blue — entry point: renderer, floating origin, biome blending, conditions, frame loop,
// and the `app` control API shared by the keyboard and the touch/mouse control deck (hud.js).
import * as THREE from 'three';
import { U, Caustics, makeNoiseTexture, waterQuality } from './water.js';
import { SurfaceLibrary } from './surfaces.js';
import { BIOMES, BIOME_KEYS, BiomeSequence, WorldShape, sv, blueHoleOf, lostCityTowerOf } from './biomes.js';
import { Terrain } from './terrain.js';
import { Background, Surface, MarineSnow } from './env.js';
import { Post } from './post.js';
import { registerProps } from './props/index.js';
import { scans } from './props/scans.js';
import { setLazy, unitsDone, need } from './props/units.js';
import { registerNewBiomeProps } from './props/newbiomes.js';
import { registerNewBiomeProps2 } from './props/newbiomes2.js';
import { registerNewBiomeProps3 } from './props/newbiomes3.js';
import { registerNewBiomeProps4 } from './props/newbiomes4.js';
import { registerNewBiomeProps5 } from './props/newbiomes5.js'; // Lost City
import { registerNewBiomeProps6 } from './props/newbiomes6.js'; // coldcoral
import { registerNewBiomeProps7 } from './props/newbiomes7.js'; // whalefall
import { registerNewBiomeProps8 } from './props/newbiomes8.js'; // zone packs (src/zones/): blackwater, brinepool, galapagos, rockyreef
import { ZONES } from './zones/index.js';
import { registerFarField } from './props/farfield.js'; // far-field habitat (runs after every zone's own props)
import { Ambience } from './audio/index.js';
import { Creatures } from './creatures/index.js';
import { Surprises } from './surprises/index.js';
import { noise1, mulberry32, smoothstep, clamp, noiseTextureData } from './noise.js';
import { obstacles } from './obstacles.js';
import { Labels } from './labels.js';
import { Conditions, WEATHER_KEYS, TIME_KEYS } from './conditions.js';
import { CameraDirector, fovFor } from './camera.js';
import { PRESETS, detectTier, gpuName, AdaptiveResolution, forgetMeasured } from './quality.js';
import { Hud } from './hud.js';
import { SoftShadows } from './softshadow.js';
import { zoneList } from './hud/picker.js';
import { tourOf, stopTime } from './hud/tours.js';
import { collection } from './hud/collection.js';
import { speciesOf } from './creatures/species.js';
import { WorkerPool } from './worker/pool.js';

const qs = new URLSearchParams(location.search);
// garbage in the URL (seed=abc, speed=abc, start=abc) fell through as NaN and blanked the world: use the defaults
const num = (k, f = parseFloat) => { const v = qs.has(k) ? f(qs.get(k), 10) : NaN; return Number.isFinite(v) ? v : null; };
const SEED = num('seed', parseInt) ?? (Math.random() * 1e9) | 0;
let speed = Math.min(40, Math.max(0.5, num('speed') ?? 3.2)); // the same range as app.setSpeed (0 could never speed up again)
// A/B switches for the look of animals (updateEnvironment): ?grade= scales their colour grade for sunlit water and
// ?fill= the near video light, 0 = off, 1 = as tuned (the default), up to 2
const GRADE_K = Math.min(2, Math.max(0, num('grade') ?? 1));
const FILL_K = num('fill') === null ? null : Math.min(2, Math.max(0, num('fill')));
const QUALITY = PRESETS[qs.get('quality')] ? qs.get('quality') : 'auto'; // auto | low | medium | high | ultra
const BENCH = qs.get('bench') === '1'; // the speed test: every zone at a fixed place, adaptation off (src/bench.js)
const FPS_URL = qs.has('fps') ? Math.max(0, num('fps') ?? 60) : BENCH ? 0 : 60; // 0 = uncapped
let FPS_CAP = FPS_URL; // (30 with the battery saver: app.setSaver)
// world-building workers (terrain chunks, sky map, noise texture); ?worker=0 builds everything on this thread
const workers = qs.get('worker') === '0' ? null : WorkerPool.create();

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
const tier = detectTier(renderer, QUALITY);
const Q = PRESETS[tier];
let post = null;
const TAA = Q.taa && qs.get('taa') !== '0';
if (Q.taa && !TAA) Q.msaa = 2;
const res = new AdaptiveResolution(renderer, () => post && post.setSize(), Q, FPS_CAP, QUALITY === 'auto');
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
renderer.info.autoReset = false;

const SHADOWS = Q.shadows && qs.get('shadows') !== '0';
renderer.shadowMap.enabled = SHADOWS;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(fovFor(innerWidth / innerHeight), innerWidth / innerHeight, 0.1, 1400);
scene.add(camera);
const world = new THREE.Group();   // everything at global coordinates lives here
scene.add(world);

// the noise texture's pixels come from a worker; boot waits for them before the first frame
const noiseJob = workers && workers.run({ type: 'noise', size: 256 });
U.uNoiseTex.value = makeNoiseTexture(256, noiseJob ? new Uint8Array(256 * 256 * 4) : undefined);
const caustics = new Caustics(Q.caustics);
// scanned surfaces: 1024 px on high and ultra, 512 px below (textures/)
const surfaces = new SurfaceLibrary(renderer, U, waterQuality() >= 2 ? 1024 : 512, [2, 4, 8, 16][waterQuality()]);
surfaces.load();

const sun = new THREE.DirectionalLight(0xffffff, 2.5);
const hemi = new THREE.HemisphereLight(0x88ccff, 0x0a2030, 1.0);
scene.add(sun, sun.target, hemi);
if (SHADOWS) {
  sun.castShadow = true;
  sun.shadow.mapSize.set(Q.shadowMap, Q.shadowMap);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -Q.shadowBox[0]; sc.right = sc.top = Q.shadowBox[0]; sc.near = 1; sc.far = 260;
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  sun.shadow.intensity = 0.8;
}

// Every load starts somewhere new: a seed-derived zone and a point far along the endless path
// (path/terrain noise is a function of distance, so this randomises their shape too).
const startRng = mulberry32(SEED ^ 0x51ed270b);
// (one draw for both: a link with the seed and the zone, app.shareUrl, then starts at the same place as the dive it copies)
const start0 = startRng();
const TOUR = tourOf(qs.get('tour')); // ?tour=<id>: a hands-off tour (hud/tours.js) from its first stop
let START_KEY = TOUR ? TOUR.stops[0].z : BIOMES[qs.get('biome')] ? qs.get('biome') : BIOME_KEYS[Math.floor(start0 * BIOME_KEYS.length)];
const START_S = Math.floor(start0 * 1e6);
const seq = new BiomeSequence(SEED, START_KEY, START_S);
const shape = new WorldShape(seq);
const terrain = new Terrain(world, shape, seq, tier, workers);
terrain.shadows = SHADOWS;
const soft = !Q.shadows && qs.get('shadows') !== '0' ? new SoftShadows(world, shape) : null; // the low tier's shadows
terrain.soft = soft;
const env = {
  shape, seq, world, scene, camera, renderer, U, BIOMES, seed: SEED, shadows: SHADOWS, obstacles, tier,
  // points of interest registered by props (set pieces): query(s0, s1, outArray) -> [{type, x, y, s, r, data}]
  pois: { query: (s0, s1, out = []) => terrain.queryPOIs(s0, s1, out) },
  // post a short narrative note at the bottom of the screen (e.g. a surprise encounter)
  note: (text) => note(text),
  // the viewer leaves the lamps to the dive (creatures/moments.js only dims them then)
  get lampAuto() { return lampMode === 'auto'; },
};
// Props, creatures and surprises are created during the staged boot below (so the title card shows progress).
let creatures = null, surprises = null, ambience = null;
const labels = new Labels();
labels.add((out) => terrain.labels(out));
labels.add((out) => { if (creatures && creatures.labels) creatures.labels(out); });
labels.add((out) => { if (surprises && surprises.labels) surprises.labels(out); });

const conditions = new Conditions(SEED, { time: qs.get('time'), weather: qs.get('weather'), dayMinutes: parseFloat(qs.get('day')) || 60 });
const director = new CameraDirector(camera, shape);
env.camDirector = director; // signature moments steer the camera (creatures/moments.js -> director.moment)

const background = new Background(); scene.add(background.mesh);
const surface = new Surface(); scene.add(surface.mesh);
const snow = new MarineSnow(); scene.add(snow.mesh);
// ?sharpen=0 turns the sharpen-on-upscale off (A/B); 0..1 scales it
post = new Post(renderer, scene, camera, { msaa: Q.msaa, shaftDiv: Q.shaftDiv, shaftSteps: Q.shaftSteps, ao: Q.ao, fxaa: Q.fxaa, sharpen: num('sharpen') ?? 1,
  taa: TAA, sun: SHADOWS && tier !== 'medium' ? sun : null }); // (medium: its shafts do not test the shadow map)
window.__ocean = { scans, scene, camera, terrain, shape, seq, creatures, surprises, post, U, obstacles, labels, conditions, director, renderer, tier, world };

// ---------- blended environment parameters ----------
const ONE3 = [1, 1, 1];
const P = { sigma: [0, 0, 0], lightSigma: [0, 0, 0], deep: [0, 0, 0], up: [0, 0, 0], sun: 0, caustic: 0, shafts: 0, ambient: 0, glow: 0, snow: 0, cave: 0, tempC: 0, cruise: 1, zoom: 1 };
function blendParams(s) {
  for (const k of ['sigma', 'lightSigma', 'deep', 'up']) P[k].fill(0);
  P.sun = P.caustic = P.shafts = P.ambient = P.glow = P.snow = P.cave = P.tempC = P.lampMax = P.cruise = P.zoom = P.steady = 0;
  for (const e of seq.weights(s)) {
    const b = BIOMES[e.key];
    // every segment has its own water: clarity and a slight green/blue shift
    const clar = 0.85 + 0.3 * sv(e.g, 10), hue = sv(e.g, 11) - 0.5;
    for (let i = 0; i < 3; i++) {
      P.sigma[i] += b.sigma[i] * clar * e.w;
      P.lightSigma[i] += b.lightSigma[i] * e.w;
      const ht = i === 1 ? 1 + 0.28 * hue : i === 2 ? 1 - 0.14 * hue : 1;
      P.deep[i] += b.deep[i] * ht * e.w;
      P.up[i] += b.up[i] * ht * e.w;
    }
    for (const k of ['sun', 'caustic', 'shafts', 'ambient', 'glow', 'snow']) P[k] += b[k] * e.w;
    P.tempC += (b.tempC ?? 20) * e.w;
    if (e.key === 'cave') P.cave += e.w;
    P.lampMax += (b.lampMax ?? 1) * e.w;
    P.cruise += (b.cruise ?? 1) * e.w; // a zone's own cruise speed (the whale fall is flown very slowly)
    P.zoom += (b.zoom ?? 1) * e.w;     // a zone's own lens (Blackwater Drift is flown with a longer one: camera.js zoneZoom)
    P.steady += (b.steady ?? 0) * e.w; // --- brinepool --- a zone far below daylight: the hour and the weather above change nothing
  }
  // drifting turbidity: patches of clearer and murkier water as we travel
  const turb = 1 + 0.16 * noise1(s / 240, 31);
  for (let i = 0; i < 3; i++) P.sigma[i] *= turb;
  return P;
}

// ---------- floating origin ----------
let Oz = 0; // render z = global z - Oz ; Oz is a multiple of 1024 so tiled patterns stay seamless
function rebase(globalZ) {
  const want = Math.ceil(globalZ / 1024) * 1024; // globalZ is negative; keep render z in (-1024, 0]
  if (want !== Oz) { Oz = want; world.position.z = -Oz; }
  if (post) post.params.originZ = Oz;
}

// ---------- camera ----------
// Metres into its zone's start at which a dive opens, where the first set piece lies further off: it is then 25-40 m
// ahead in the first picture. (The set pieces are placed from camStart, the sequence's own start.)
const OPEN_AT = { whalefall: 46, wreck: 24, bluehole: 45, coldcoral: 25, brinepool: 20, ctpass: 32, rockyreef: 28, rigreef: 12, galapagos: 8, hadal: 12, lostcity: 44, dolphinbay: 8, parrotreef: 10, butterflylagoon: 10, pups: 10, grouperpass: 10 };
const openAt = (key) => (BENCH ? 0 : OPEN_AT[key] || 0);
let s = START_S + (num('start') ?? openAt(START_KEY)), sBegan = s;
let jumpDist = 0;   // travel offset added by in-place zone jumps (s restarts elsewhere), for the trip distance
let lastV = 0; // actual travel speed (m/s) this frame
const camState = { s: 0, x: 0, y: 0, z: 0, forward: new THREE.Vector3(), camera, Oz: 0 };
const subjectsFn = (out) => {
  if (creatures && creatures.subjects) creatures.subjects(out);
  if (surprises && surprises.subjects) surprises.subjects(out);
};
const poisFn = (s0, s1, out) => terrain.queryPOIs(s0, s1, out);
// Per-zone framing: look toward the wall face, down into the blue hole, up at sargassum rafts.
function framingBias() {
  let by = 0, bp = 0;
  for (const e of seq.weights(s)) {
    if (e.key === 'wall') by -= (sv(e.g, 1) < 0.5 ? -1 : 1) * 0.3 * e.w;
    else if (e.key === 'sargassum') bp += 0.12 * e.w;
    else if (e.key === 'bluehole') {
      const H = blueHoleOf(e.g);
      if (H) bp -= 0.28 * e.w * smoothstep(H.R + 20, H.R * 0.4, Math.hypot(shape.pathX(s) - H.x, s - H.s));
    } else if (e.key === 'lostcity') { // Lost City: tilt up the landmark tower while passing it
      const T = lostCityTowerOf(e.g);
      if (T) bp += 0.22 * e.w * smoothstep(45, 8, Math.abs(s + 6 - T.s));
    }
  }
  director.biasYaw = by; director.biasPitch = bp;
}
// lookDt: the frame time for the viewer's drag-to-look, which also turns the view while the dive is paused
function placeCamera(dt, time, C, lookDt = dt) {
  rebase(-s);
  framingBias();
  director.lookTick(lookDt);
  // sun-shaft pauses (camera 'light-shaft' POIs): by day, sun well up, clear sky
  director.lightOK = C.daylight > 0.85 && C.elevAir > 0.35 && C.shaftMul > 0.9 && C.cloud < 0.45;
  director.zoneZoom = P.zoom || 1;
  director.cruise = speed * P.cruise;
  const r = director.update(dt, time, s, Oz, Math.max(0.005, U.uSigma.value.y), C.surge, subjectsFn, poisFn);
  camState.s = s; camState.x = r.x; camState.y = r.y; camState.z = r.gz; camState.Oz = Oz;
  camera.getWorldDirection(camState.forward);
  camState.heading = director.heading; // the way the craft travels (the view may be turned: drag to look)
}

// ---------- captions ----------
const captionEl = document.getElementById('caption');
let showCaptions = qs.get('captions') !== '0', lastSegId = -1, captionTimer = 0;
function updateCaption(dt, C) {
  if (!captionEl) return;
  const g = seq.segs[seq.segAt(s + 40)];
  if (g.id !== lastSegId) {
    savePref('last', g.key); // (the start screen offers to go back there)
    lastSegId = g.id; captionTimer = 0;
    const extra = [C.timeLabel, C.weatherLabel].filter(Boolean).join(' · ');
    captionEl.innerHTML = `${BIOMES[g.key].label}<small>${BIOMES[g.key].subtitle || ''}${extra ? ' · ' + extra : ''}</small>`;
  }
  captionTimer += dt;
  captionEl.style.opacity = showCaptions && captionTimer > 2 && captionTimer < 9 ? '0.85' : '0';
}

// ---------- narrative notes: small moments worth naming ----------
const noteEl = document.getElementById('note');
let noteTimer = 0, lastTime = '', lastWeather = null, lastSpawn = 0;
const noteListeners = [];
const TIME_NOTES = { dawn: 'dawn — light returns to the water', dusk: 'dusk — the light turns gold, then blue',
  night: 'night falls — nocturnal life awakens' };
function note(text) {
  for (const f of noteListeners) { try { f(text); } catch (e) { console.error(e); } }
  if (!showCaptions || !noteEl) return;
  noteEl.textContent = text; noteTimer = 8;
}
function updateNotes(dt, C, spawn) {
  if (C.timeLabel !== lastTime) { if (lastTime && TIME_NOTES[C.timeLabel]) note(TIME_NOTES[C.timeLabel]); lastTime = C.timeLabel; }
  const w = C.weatherLabel;
  if (lastWeather !== null && w !== lastWeather && w) note(w);
  lastWeather = w;
  if (spawn > 0.3 && lastSpawn <= 0.3) note('the corals are spawning — a few nights each year');
  lastSpawn = spawn;
  noteTimer -= dt;
  if (noteEl) noteEl.style.opacity = noteTimer > 0 && noteTimer < 7 && showCaptions ? '0.8' : '0';
}

// ---------- screen wake lock: keep the display awake while the dive is visible ----------
// Some browsers refuse the lock until a user gesture, so a refusal on load is retried on the next tap or key.
// A NotAllowedError on a request made from a gesture means the browser (or a permissions policy) blocks it:
// it is kept in wakeError and requests stop until the user switches the option off and on again.
let wakeWanted = qs.get('wake') !== '0', wakeLock = null, wakeError = '', wakeBusy = false;
async function acquireWake(gesture = false) {
  if (!wakeWanted || wakeLock || wakeBusy || wakeError || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  wakeBusy = true;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; });
  } catch (e) {
    wakeLock = null;
    if (gesture || e.name !== 'NotAllowedError') wakeError = e.name || 'Error';
  }
  wakeBusy = false;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') acquireWake(); });
addEventListener('pointerdown', () => acquireWake(true), { passive: true });
addEventListener('keydown', () => acquireWake(true));
acquireWake();

// ---------- sightings log (species seen on this dive) ----------
const sightings = new Map(); // name -> { count, first, last }
const recent = [];           // newest first: { name, t }
const _names = [];
let sightTimer = 0;
function updateSightings(dt) {
  sightTimer += dt;
  if (sightTimer < 1.5) return;
  sightTimer = 0;
  _names.length = 0;
  if (creatures.labels) creatures.labels(_names);
  if (surprises.labels) surprises.labels(_names);
  const cam = camera.position;
  for (const e of _names) {
    const d = Math.hypot(e.x - cam.x, e.y - cam.y, e.z - Oz - cam.z);
    if (d > 45) continue;
    const r = sightings.get(e.name);
    if (!r) { collect(e.name); sightings.set(e.name, { count: 1, first: simTime, last: simTime }); recent.unshift({ name: e.name, t: simTime, fact: e.fact || '' }); if (recent.length > 30) recent.pop(); }
    else if (simTime - r.last > 20) { r.count++; r.last = simTime; collect(e.name); } // (again: the viewer may have started a new collection)
    else r.last = simTime;
  }
}

// The lasting collection (hud/collection.js). `found` holds the species this visit added, for the deck's cards.
const found = new Set();
function collect(name) {
  if (!BENCH && collection.add(name, seq.segs[seq.segAt(s)].key) && collection.listed(name)) found.add(name);
}

// ---------- the control API (used by the keyboard handler below and by hud.js) ----------
let paused = false, hover = false, hoverK = 1, statsOn = false, lampMode = 'auto';
// viewer settings kept between visits: tap to identify (on by default: a tap on an animal or a named object shows
// its name and a tap on open water opens the controls; off: every tap opens the controls) and the sighting alerts.
// (Its own key: the old 'identify' pref was a separate mode that was off by default.)
let identifyOn = loadPref('tapid', 'on') !== 'off', alertsOn = loadPref('alerts', 'on') !== 'off';
const statsEl = document.getElementById('stats'), helpEl = document.getElementById('help');
let helpTimer = 0;
const reloadWith = (params) => {
  const u = new URL(location.href);
  u.searchParams.delete('tour'); // (it would place the dive at the tour's first stop again)
  for (const [k, v] of Object.entries(params)) { if (v === null) u.searchParams.delete(k); else u.searchParams.set(k, v); }
  location.href = u.toString();
};
const _info = {}, _cands = [], _pois = [];
let watchName = '', watchTimer = 0, followName = '', mode = loadPref('mode', 'watch') === 'explore' ? 'explore' : 'watch';
// where jumps left from, newest last (app.goBack)
const trail = [];
let entry = (history.state && history.state.dive) || 0; // the number of the browser-history entry we are on
function leave() {
  hover = false; hoverK = 1;
  trail.push({ at: entry, key: seq.segs[seq.segAt(s)].key, label: BIOMES[seq.segs[seq.segAt(s)].key].label, ...seq.save(s) });
  if (trail.length > 20) trail.shift();
  try { history.pushState({ dive: ++entry }, ''); } catch (e) { /* (sandboxed frame) the in-app button still works */ }
}
// The animal asked for has come into view: follow it.
function seekTick() {
  const q = creatures.director.seek;
  if (!q || q.found || director.follow) return;
  if (seq.segs[seq.segAt(s)].key !== q.zone) { creatures.director.seek = null; return; } // (its zone is behind us)
  for (const e of creatures.enc) {
    if (e.sp.key !== q.key || e.done || e.fade < 0.6 || !e.visible || e.dist > 30) continue;
    q.found = true; app.follow(e.uid, q.name); return;
  }
}
const app = {
  // zone catalogue for the picker; colour/deep are the zone's water colours as sRGB hex (for swatches)
  zones: zoneList(),
  weathers: WEATHER_KEYS, times: TIME_KEYS,
  // Instrument depth: the deep zones are rendered ~40-55 m down but depict the deep sea, so the deck's
  // depth gauge adds a nominal offset (blended across zone cross-fades) to read like the real thing.
  depthOffsets: { vents: 2150, abyss: 1150, deepplain: 3950, hadal: 7930, lostcity: 736, coldcoral: 260, // (Lost City: ~800 m; cold-water coral: ~300 m)
    ...Object.fromEntries(ZONES.filter((z) => z.depthOffset).map((z) => [z.key, z.depthOffset])) }, // zone packs
  _cpool: [],
  get paused() { return paused; }, get speed() { return speed; }, get labelsOn() { return labels.on; },
  get captionsOn() { return showCaptions; }, get statsOn() { return statsOn; }, get lampMode() { return lampMode; },
  // wakeLock is the effective setting: false while a refusal is stored, so the deck shows the toggle off (not
  // 'waiting' forever) and tapping it calls setWakeLock(true), which clears the error and retries from that gesture.
  get curiosity() { return director.curiosity; }, get wakeLock() { return wakeWanted && !wakeError; }, get wakeLockActive() { return !!wakeLock; },
  // '' or the DOMException name of a refusal that followed a user gesture (e.g. 'NotAllowedError': blocked by the browser)
  get wakeLockError() { return wakeError; },
  get tier() { return tier; }, get quality() { return QUALITY; }, get seed() { return SEED; },
  get fullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement); },
  get canFullscreen() { const el = document.documentElement; return !!(el.requestFullscreen || el.webkitRequestFullscreen); },
  sightings, recent, found,
  // A picture of the view as it is, without names or controls: a JPEG Blob. It is drawn once more at up to twice the
  // size (long side 1920 on low and medium, 2560 on high, 3840 on ultra, never less than the screen shows), then the canvas is put back.
  photo() {
    if (glLost || jumping) return Promise.resolve(null);
    const el = renderer.domElement, dpr = renderer.getPixelRatio(), W = innerWidth, H = innerHeight;
    const top = Math.min(renderer.capabilities.maxTextureSize, tier === 'low' || tier === 'medium' ? 1920 : tier === 'high' ? 2560 : 3840);
    const pr = Math.max(dpr, Math.min(Math.max(2, dpr), top / Math.max(W, H)));
    const px = snow.uniforms.uPx, px0 = px.value; // (point sizes are in pixels)
    px.value *= pr / dpr;
    const shot = new Promise((done) => {
      try {
        if (pr > dpr) { renderer.setPixelRatio(pr); post.setSize(); }
        // the temporal pass and the shafts settle over a few frames of the same moment
        for (let i = tier === 'low' ? 2 : 8; i > 0; i--) post.render(time);
        el.toBlob(done, 'image/jpeg', 0.93); // (copies the picture before it returns)
      } catch (e) { console.error(e); done(null); }
    });
    px.value = px0;
    if (pr > dpr) { renderer.setPixelRatio(dpr); post.setSize(); }
    post.render(time);
    return shot;
  },
  // something is happening in front of the camera that a tour should not cut short
  get inMoment() { return !!(director.moment && director.moment.w > 0.3); },
  // bring about one of the rare events here, if there is room (creatures/events.js, scenes/)
  stage(kind) { if (creatures && !jumping) creatures.director.triggerEvent(kind); },
  onNote(fn) { noteListeners.push(fn); },
  togglePause() { paused = !paused; }, setPaused(v) { paused = !!v; },
  faster() { speed = Math.min(40, speed * 1.4); }, slower() { speed = Math.max(0.5, speed / 1.4); },
  setSpeed(v) { speed = Math.min(40, Math.max(0.5, v)); },
  // Skip to the end of the current zone. Returns a promise (the deck covers the rebuild); onProgress(0..1).
  nextZone(onProgress) {
    if (jumping) return;
    // land just past the cross-fade (90 m each side of the boundary), so the cover lifts on the new zone
    leave();
    const g = seq.segs[seq.segAt(s)];
    s = g.end + 100;
    jumping = true;
    return terrain.primeAsync(s, onProgress, paint, reach()).then(() => within(precompile(world), 4000)).finally(() => { jumping = false; });
  },
  // Jump to a zone in place (no page reload). Returns a promise; onProgress(0..1) reports the rebuild.
  // at: the travel distance to start from (default: random). seek: { key, name } of an animal to find there: it is
  // brought into view and then followed.
  jumpTo(key, onProgress, at, seek = null, half = '') { if (!jumping && BIOMES[key]) leave(); return jumpInPlace(key, onProgress, at, seek, null, half); },
  // Back to where the last jump left from (the same place: the zones ahead of it are kept too). The browser's own Back
  // button does it as well: every jump adds a history entry (leave), and hud.js answers `popstate`.
  get backTo() { const b = trail[trail.length - 1]; return b ? b.label : ''; },
  // The history moved to entry n (hud.js, popstate): true if the dive that was left at that entry is next on the trail.
  histTo(n) { entry = n; while (trail.length && trail[trail.length - 1].at > n) trail.pop(); return !!trail.length && trail[trail.length - 1].at === n; },
  histKeep() { history.pushState({ dive: entry }, ''); },
  get histBack() { return trail.length ? trail[trail.length - 1].at - entry : 0; },
  goBack(onProgress) { const b = trail.pop(); return b ? jumpInPlace(b.key, onProgress, b.s, null, b) : Promise.resolve(); },
  // The zone after this one (or after the next, if the border is too near to change). Returns { after, metres }.
  setNextZone(key) { return BIOMES[key] ? seq.setNext(key, s) : null; },
  // Stay here (the sea goes on, the craft stops)
  get hovering() { return hover; }, setHover(v) { hover = !!v; },
  // Follow the animal that pick() returned (its uid), or stop (0). following: its name, or '' (it swam off, or none).
  follow(uid, name = '') { followName = uid ? name : ''; director.setFollow(uid); if (!uid && creatures) creatures.director.seek = null; if (uid) hover = false; },
  // follow a screen faster than 60 Hz instead of stopping at 60
  get fast() { return fast; }, setFast(v) { fast = !!v; savePref('fast', fast ? 'on' : 'off'); applySaver(); },
  // battery saver: 30 frames a second, and no density above one pixel per CSS pixel
  get saver() { return saver; }, setSaver(v) { saver = !!v; savePref('saver', saver ? 'on' : 'off'); applySaver(); },
  // the start screen (src/start.js) when the page opens
  get startOn() { return loadPref('start', 'on') !== 'off'; }, setStart(v) { savePref('start', v ? 'on' : 'off'); },
  get following() { return director.follow ? followName : ''; },
  // Watch (the pilot shows you around: nothing on screen) or Explore (names on, the view stays where you turn it).
  get mode() { return mode; },
  setMode(m) {
    mode = m === 'explore' ? 'explore' : 'watch'; savePref('mode', mode);
    const x = mode === 'explore';
    app.setLabels(x); app.setLookMode(x ? 'hold' : 'on'); app.setAlerts(x);
    if (x) app.setIdentify(true);
  },
  // the animal the viewer asked for, until it has been found: its name
  get seeking() { const q = creatures && creatures.director.seek; return q && !q.found ? q.name : ''; },
  get jumping() { return jumping; },
  // ambient sound (see src/audio): starts on the first tap/key press (browsers block autoplay)
  get soundOn() { return soundOn; }, get soundVolume() { return soundVol; },
  get soundActive() { return !!(ambience && ambience.active); },
  setSound(v) { soundOn = !!v; if (ambience) { ambience.setEnabled(soundOn); if (soundOn) ambience.unlock(); } },
  setSoundVolume(v) { soundVol = Math.max(0, Math.min(1, v)); savePref('volume', String(soundVol)); if (ambience) ambience.setVolume(soundVol); },
  // What is under a screen point (CSS px)? Precise per-animal ray picks first, then the nearest named
  // object or set piece on screen. Returns { name, fact, dist } or null.
  // What is under a point of the view, as { name, fact, dist, kind: 'animal' | 'thing' } or null. loose: also the
  // nearest named thing within 70 px (false: within 30 px and 60 m, so a tap on open water or bare sand finds nothing)
  pick(clientX, clientY, loose = true) { return pickAt(clientX, clientY, loose); },
  // tap to identify: the deck shows a name card for a tap that hits something, and opens itself for one that does not
  get identifyOn() { return identifyOn; }, setIdentify(v) { identifyOn = !!v; savePref('tapid', identifyOn ? 'on' : 'off'); },
  // new-species (and rare-encounter) toasts on the deck; the sightings log fills either way
  get alertsOn() { return alertsOn; }, setAlerts(v, temporary) { alertsOn = !!v; if (!temporary) savePref('alerts', alertsOn ? 'on' : 'off'); },
  skipTime(f = 1 / 8) { conditions.skipTime(f); }, setTime(name) { conditions.setPhase(name); },
  nextWeather() { conditions.nextWeather(); }, setWeather(k) { conditions.setWeather(k); },
  toggleLabels() { labels.toggle(); }, setLabels(v) { if (labels.on !== !!v) labels.toggle(); },
  toggleCaptions() { showCaptions = !showCaptions; }, setCaptions(v) { showCaptions = !!v; },
  toggleStats() { statsOn = !statsOn; if (statsEl) statsEl.style.display = statsOn ? 'block' : 'none'; },
  toggleFullscreen() {
    const d = document, el = d.documentElement;
    const r = (d.fullscreenElement || d.webkitFullscreenElement) ? (d.exitFullscreen || d.webkitExitFullscreen)?.call(d)
      : (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
    if (r && r.catch) r.catch(() => {}); // refused (no user gesture, iframe policy): nothing to do
  },
  setLamp(mode) { lampMode = mode; },              // 'auto' | 'on' | 'off'
  setCuriosity(v) { director.curiosity = Math.max(0, Math.min(1, v)); },
  // Drag to look (hud.js sends the drags on the view): 'on' (the view drifts back to the pilot's gaze a few seconds
  // after release), 'hold' (it stays where it was left) or 'off'. A viewer setting: not in the share link.
  get lookMode() { return director.look.mode; },
  setLookMode(m) {
    if (m !== 'on' && m !== 'hold' && m !== 'off') return;
    director.look.mode = m; savePref('look', m);
    if (m === 'off') director.lookRecentre(true);
    else if (m === 'on') director.look.idle = 0; // (from hold: the wait before drifting back starts now)
  },
  // state for tests: offsets from the craft's heading (radians, + = left / up), active while the viewer's look holds
  // the view (until it has returned), dragging, returning
  get look() { const L = director.look; return { yaw: L.yaw, pitch: L.pitch, active: L.w > 0, dragging: L.drag, returning: !!L.back, mode: L.mode }; },
  setLook(yaw, pitch = 0) { director.lookSet(yaw, pitch); },   // debug: set the offset (radians) as if dragged there
  // A drag on the view: start, move by (dx, dy) CSS px to (x, y), end (t: event time stamps in ms, for the release's
  // coast), recentre (double tap). 1:1: the angles are those between the two points through the lens, so the point
  // under the finger stays under it (exactly across the view's width while the view is level).
  lookStart() { return director.lookStart(); },
  lookMove(dx, dy, t, x = innerWidth / 2 + dx, y = innerHeight / 2 + dy) {
    // (the canvas fills the window: index.html)
    const k = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, innerHeight);
    const ux = (x - innerWidth / 2) * k, uy = (y - innerHeight / 2) * k;
    director.lookBy(Math.atan(ux) - Math.atan(ux - dx * k), Math.atan(uy) - Math.atan(uy - dy * k), t);
  },
  lookEnd(t, cancel = false) { director.lookEnd(t, cancel); },
  lookRecentre() { director.lookRecentre(true); },
  setWakeLock(v) { wakeWanted = !!v; wakeError = ''; if (wakeWanted) acquireWake(true); else if (wakeLock) { wakeLock.release(); wakeLock = null; } },
  setQuality(t) { if (t === 'auto') forgetMeasured(); reloadWith({ quality: t === 'auto' ? null : t, seed: SEED, biome: seq.segs[seq.segAt(s)].key, start: null }); },
  // The speed test (src/bench.js): reloads with ?bench=1 and the current quality setting; done, back to the dive.
  speedTest(on = true) {
    const K = 'boundlessBlue.benchFrom';
    if (on) {   // (this dive's own address, to come back to)
      const u = new URL(app.shareUrl());
      for (const [k, v] of qs) if (!u.searchParams.has(k) && k !== 'start' && k !== 'bench' && k !== 'tour') u.searchParams.set(k, v);
      try { sessionStorage.setItem(K, u.toString()); } catch (e) { /* storage blocked: a new dive afterwards */ }
      reloadWith({ bench: '1', seed: '7', biome: 'reef', start: null });
    } else {
      let back = null;
      try { back = sessionStorage.getItem(K); } catch (e) { /* same */ }
      if (back) location.href = back; else reloadWith({ bench: null, seed: null, biome: null });
    }
  },
  // The world only: seed and starting zone (plus start, if set). Quality, wake, fps and the time/weather locks
  // are this viewer's settings and stay out of a shared link.
  shareUrl() {
    const u = new URL(location.origin + location.pathname);
    // after an in-place zone jump, share the zone the viewer is looking at, not the one the dive began in
    u.searchParams.set('seed', SEED); u.searchParams.set('biome', jumpDist ? seq.segs[seq.segAt(s)].key : START_KEY);
    if (!jumpDist && num('start') !== null) u.searchParams.set('start', qs.get('start'));
    return u.toString();
  },
  // Live readings for the control deck. Values are approximate where real instruments would be (compass, current).
  info() {
    const o = _info, g = seq.segs[seq.segAt(s)], b = BIOMES[g.key];
    const ng = seq.segs[seq.segAt(g.end + 1)];
    const depth = Math.max(0, -camera.position.y), floorY = shape.floorAt(camState.x, s);
    const f = director.heading; // the craft's heading, not where the viewer is looking
    o.zoneKey = g.key; o.zone = b.label; o.subtitle = b.subtitle || '';
    o.nextZone = BIOMES[ng.key].label; o.zoneProgress = Math.min(1, Math.max(0, (s - g.start) / (g.end - g.start)));
    o.metresToNext = Math.max(0, g.end - s);
    let off = 0;
    for (const e of seq.weights(s)) off += (app.depthOffsets[e.key] || 0) * e.w;
    o.camDepth = depth; o.depth = depth + off; // depth/seabed are instrument readings (see depthOffsets)
    o.seabed = floorY > -250 ? off - floorY : null; o.altitude = floorY > -250 ? camera.position.y - floorY : null;
    o.speed = lastV; o.speedKnots = lastV * 1.94384; o.speedSetting = speed;
    // faux compass: a slowly wandering base heading plus where the camera actually points
    const base = 180 + 170 * noise1(s / 4000, 501) + 80 * noise1(s / 1300, 502);
    o.heading = (((base + Math.atan2(f.x, -f.z) * 180 / Math.PI) % 360) + 360) % 360;
    o.pitch = Math.asin(Math.max(-1, Math.min(1, camState.forward.y))) * 180 / Math.PI; // (the view's tilt)
    o.currentDir = (((base + 140 * noise1(s / 900 + simTime / 500, 503)) % 360) + 360) % 360;
    o.currentKnots = 0.2 + 0.7 * Math.abs(noise1(simTime / 300, 504)) + C.surge * 1.3;
    const deep = P.tempC <= 6;
    o.tempC = deep ? P.tempC : P.tempC - Math.max(0, depth - 8) * 0.06 - 0.4 * C.night;
    o.visibility = Math.min(80, 3 / Math.max(0.005, U.uSigma.value.y));
    o.light = Math.min(1, U.uSunScatter.value * Math.exp(-U.uLightSigma.value.y * depth) / 1.15);
    o.lamps = U.uLamp.value > 0.05;
    o.timeLabel = C.timeLabel; o.clockHours = conditions.clockHours;
    o.weather = C.weatherLabel || 'clear water'; o.weatherKey = conditions.cur; o.night = C.night;
    o.distanceKm = (s - sBegan + jumpDist) / 1000; o.diveTime = simTime;
    o.seed = SEED; o.tier = tier; o.gpu = app._gpu ??= gpuName(renderer); o.fps = res.fps; o.res = res.scale; // gl query once: it can stall
    o.species = sightings.size;
    o.watching = watchName;
    o.paused = paused;
    return o;
  },
  // True when `name` is one of the surprise encounters currently around (for the deck's "rare" toast).
  isRare(name) {
    _cands.length = 0;
    if (surprises.labels) surprises.labels(_cands);
    for (const e of _cands) if (e.name === name) return true;
    return !!(creatures && creatures.director.eventRare(name)); // rare wildlife events (creatures/events.js)
  },
  // Sonar contacts within 90 m, relative to the craft's heading: dx right, dz ahead (m), dy up.
  // kind: 'rare' (surprise encounter) | 'big' | 'school' | 'animal' | 'poi' (set piece; type, name).
  // The entry objects are pooled and reused between calls.
  contacts(out) {
    const cam = camera.position, f = director.heading, pool = app._cpool;
    const fl = Math.hypot(f.x, f.z) || 1, fx = f.x / fl, fz = f.z / fl;
    let n = 0;
    for (let pass = 0; pass < 3; pass++) {
      _cands.length = 0;
      if (pass === 0) { if (creatures.subjects) creatures.subjects(_cands); }
      else if (pass === 1) { if (surprises.subjects) surprises.subjects(_cands); }
      else terrain.queryPOIs(s - 30, s + 90, _pois);
      for (const e of pass === 2 ? _pois : _cands) {
        const rx = e.x - cam.x, rz = (pass === 2 ? -e.s : e.z) - Oz - cam.z;
        if (rx * rx + rz * rz > 90 * 90) continue;
        const c = pool[n] || (pool[n] = { dx: 0, dz: 0, dy: 0, r: 1, kind: '', type: '', name: '' });
        out[n++] = c;
        c.dx = rx * -fz + rz * fx; c.dz = rx * fx + rz * fz; c.dy = e.y - cam.y;
        c.r = e.r || (pass === 2 ? 3 : 1);
        c.kind = pass === 1 ? 'rare' : pass === 2 ? 'poi' : e.interest >= 0.7 ? 'big' : e.id % 1000 === 999 ? 'school' : 'animal';
        c.type = pass === 2 ? e.type : '';
        c.name = pass === 2 && e.data ? (e.data.name || e.data.kind || '') : '';
      }
    }
    out.length = n;
    return out;
  },
};
window.__ocean.app = app;
let saver = !BENCH && !qs.has('fps') && loadPref('saver', 'off') === 'on';
// a screen faster than 60 Hz: follow it (?fps= and the speed test have their own say)
let fast = loadPref('fast', Q.fast ? 'on' : 'off') === 'on';
function applySaver() { FPS_CAP = saver ? 30 : fast && !BENCH && !qs.has('fps') ? 0 : FPS_URL; res.setSaver(saver, FPS_CAP); }
applySaver();
{ const m = loadPref('look', 'on'); director.look.mode = m === 'hold' || m === 'off' ? m : 'on'; }

addEventListener('keydown', (e) => {
  if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone (Ctrl+F, Ctrl+S, ...)
  // Space/Enter on a focused control-deck button press that button (hud.js), not the pause shortcut
  if ((e.key === ' ' || e.key === 'Enter') && e.target && e.target.closest && e.target.closest('#deck, button')) return;
  helpTimer = 4;
  const k = e.key.toLowerCase();
  if (k === 'h') app.toggleCaptions();
  else if (k === 'f') app.toggleFullscreen();
  else if (k === 's') app.toggleStats();
  else if (e.key === ' ') { e.preventDefault(); app.togglePause(); }
  else if (k === 'i') app.toggleLabels();
  else if (k === 't') app.skipTime();
  else if (k === 'w') app.nextWeather();
  else if (e.key === 'ArrowRight') app.faster();
  else if (e.key === 'ArrowLeft') app.slower();
  else if (k === 'n') { if (hud) hud.nextZone(); }   // not while loading: boot is priming the start
  else if (k === 'p') app.setHover(!hover);
  else if (k === 'b') { if (hud) hud.goBack(); }
  else if (k === 'c') { if (hud) hud.takePhoto(); }
  else if (k === 'l') app.setLamp(lampMode === 'auto' ? 'on' : lampMode === 'on' ? 'off' : 'auto');
  else if (k === 'd') {   // no button shows this setting outside More, so say what the key did (not a narrative note: no listeners)
    app.setIdentify(!identifyOn);
    if (noteEl) { noteEl.textContent = identifyOn ? 'tap to identify: on' : 'tap to identify: off — every tap opens the controls'; noteTimer = 4; }
  }
  else if (k === 'a') app.setSound(!soundOn);
});
addEventListener('mousemove', () => { helpTimer = 3; document.body.style.cursor = 'default'; });
// WebGL context loss (phones drop it in the background): props free their vertex arrays once uploaded
// (core.js releaseAfterUpload), so a restored context cannot be refilled and every frame threw. Pause while
// lost; once restored, reload into the same seed and zone.
let glLost = false;
renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); glLost = true; });
renderer.domElement.addEventListener('webglcontextrestored', () => reloadWith({ seed: SEED, biome: seq.segs[seq.segAt(s)].key, start: null }));
addEventListener('resize', () => {
  director.setAspect(innerWidth / Math.max(1, innerHeight));
  renderer.setSize(innerWidth, innerHeight); post.setSize();
});

// ---------- per-frame environment ----------
let envSpawn = 0;
function updateEnvironment(C) {
  const p = blendParams(s + 10);
  const depth = Math.max(0, -camera.position.y);
  U.uSigma.value.set(p.sigma[0] * C.sigmaMul[0], p.sigma[1] * C.sigmaMul[1], p.sigma[2] * C.sigmaMul[2]);
  U.uLightSigma.value.set(p.lightSigma[0] * C.sigmaMul[0], p.lightSigma[1] * C.sigmaMul[1], p.lightSigma[2] * C.sigmaMul[2]);
  // the water's own colour follows the light that reaches it (time of day, weather, plankton)
  // --- brinepool --- `steady` zones keep their daytime, clear-weather look (water colour, ambient, glow, exposure)
  const steady = p.steady || 0, ambMul = C.ambientMul + (1 - C.ambientMul) * steady;
  const lightLevel = 0.06 + 0.94 * Math.min(1, C.sunMul + 0.25 * C.ambientMul) * (1 - steady) + 0.94 * steady;
  U.uWaterDeep.value.setRGB(p.deep[0] * C.tint[0] * lightLevel, p.deep[1] * C.tint[1] * lightLevel, p.deep[2] * C.tint[2] * lightLevel);
  U.uWaterUp.value.setRGB(p.up[0] * C.tint[0] * lightLevel, p.up[1] * C.tint[1] * lightLevel, p.up[2] * C.tint[2] * lightLevel);
  // sun (or moon) direction underwater: refraction keeps it within ~48 degrees of vertical
  const elevAir = C.night > 0.5 ? 0.9 : Math.max(0.06, C.elevAir);
  const sinW = Math.cos(elevAir) / 1.333, elevW = Math.PI / 2 - Math.asin(sinW);
  U.uSunDir.value.set(Math.cos(C.azimuth) * Math.cos(elevW), Math.sin(elevW), Math.sin(C.azimuth) * Math.cos(elevW)).normalize();
  U.uSunColor.value.setRGB(C.sunColor[0], C.sunColor[1], C.sunColor[2]);
  U.uSunScatter.value = p.sun * C.sunMul;
  U.uCausticStr.value = p.caustic * C.causticMul;
  U.uAmbientScale.value = p.ambient * ambMul;
  U.uGlow.value = Math.min(1, p.glow + C.glowAdd * (1 - steady));
  U.uNight.value = C.night;
  U.uRain.value = C.rain;
  U.uSurge.value = C.surge;
  const deepDark = Math.min(1, Math.max(0, (0.45 - p.sun) / 0.37));
  // Light reaching the scene (sun or moon plus sky light, through the water above the camera). Turbid water
  // turns it into a dim haze that hides everything beyond a few metres, so murky zones (mangrove, kelp,
  // blooms) need the lamps sooner: at dusk there, long before night brings C.lampAdd.
  const sceneLight = (U.uSunScatter.value + 0.25 * U.uAmbientScale.value) * Math.exp(-U.uLightSigma.value.y * depth);
  const murk = clamp((U.uSigma.value.y - 0.035) / 0.05, 0, 1), dimAt = 0.26 + 0.24 * murk;
  const dimLamp = smoothstep(dimAt, dimAt - 0.2, sceneLight);
  const autoLamp = Math.max(deepDark, p.cave * 0.55, C.lampAdd, dimLamp);
  // auto lamps respect a zone's cap (the bioluminescent bay needs the dark); 'on' is the viewer's override
  // (lampDim: the deep zones' lamps-off moment, auto only)
  U.uLamp.value = lampMode === 'on' ? Math.max(0.85, autoLamp) : lampMode === 'off' ? 0 : Math.min(P.lampMax, autoLamp) * (creatures ? creatures.lampDim : 1);
  // Animal colours are graded for sunlit water, as the reef palettes are (shader.js, FRAG_COLOR): in daylight only,
  // not under the lamps (white light at short range shows true colours) and not in the top few metres, where the
  // red is still there. ?grade= scales it (0 = off), ?fill= scales the near video light of post.js the same way.
  const daylit = (1 - C.night) * (1 - Math.min(1, U.uLamp.value * 1.6));
  U.uCrGrade.value = GRADE_K * Math.min(1, U.uSunScatter.value) * daylit * smoothstep(1.5, 6, depth);
  if (FILL_K !== null) post.params.fill = FILL_K * 0.9 * Math.min(1.2, U.uSunScatter.value) * daylit;
  sun.color.setRGB(C.sunColor[0], C.sunColor[1], C.sunColor[2]);
  sun.intensity = 3.0 * p.sun * C.sunMul;
  placeSun();
  hemi.color.setRGB(p.up[0] * C.tint[0], p.up[1] * C.tint[1], p.up[2] * C.tint[2]).multiplyScalar(1.6);
  hemi.groundColor.setRGB(...p.deep).multiplyScalar(0.5);
  hemi.intensity = 0.7 * p.ambient * ambMul;
  U.uCamPos.value.copy(camera.position);
  { // approximate lit seabed colour for the surface's mirror reflection
    let r = 0, g = 0, b = 0;
    for (const e of seq.weights(s)) { const c = BIOMES[e.key].sand, m = BIOMES[e.key].mirror || ONE3; r += c[0] * m[0] * e.w; g += c[1] * m[1] * e.w; b += c[2] * m[2] * e.w; } // (mirror: a zone's own tint of it; bright sand mirrored grey)
    const l = p.sun * C.sunMul * 0.9, ls = U.uLightSigma.value;
    // what that floor sends back up to an animal over it: sunlight at the seabed (not the way back as well), and the
    // sky's share of it
    const fd = Math.max(0, -U.uBedY.value), b1 = 0.42 * (l * 1.1 + 0.25 * p.ambient * ambMul);
    U.uBounce.value.setRGB(r * b1 * C.sunColor[0] * Math.exp(-ls.x * fd), g * b1 * C.sunColor[1] * Math.exp(-ls.y * fd), b * b1 * C.sunColor[2] * Math.exp(-ls.z * fd));
    U.uFloorCol.value.setRGB(r * l * Math.exp(-ls.x * depth * 2), g * l * Math.exp(-ls.y * depth * 2), b * l * Math.exp(-ls.z * depth * 2));
  }
  const sg = U.uSigma.value.y;
  post.params.shafts = p.shafts * p.sun * C.sunMul * C.shaftMul;
  post.params.softStart = 0.9 / sg;
  post.params.softEnd = 2.8 / sg;
  post.params.depth = depth;
  post.params.exposure = 1 + 1.4 * p.glow + 0.4 * (1 - Math.min(1, p.sun)) + C.exposureAdd * (1 - steady);
  post.params.focus = director.focus.x;
  post.params.night = C.night;
  // some nights on the reef the corals spawn: bundles of eggs drift up toward the moon
  const dayIndex = Math.floor(conditions.t / conditions.cycle);
  const spawnNight = ((dayIndex * 2654435761) >>> 0) % 100 < 40 ? 1 : 0;
  const reefy = seq.weightOf(s + 10, 'reef') + seq.weightOf(s + 10, 'softcoral');
  const spawn = spawnNight * reefy * C.night * (conditions.phase < 0.9 ? 1 : 0);
  snow.setDensity(Math.min(2.5, p.snow * C.snowMul), U.uGlow.value, spawn, speed * P.cruise * director.speedMul.x);
  envSpawn = spawn;
  post.params.aperture = (1.6 + 0.8 * C.night) * director.aperK * (0.1 + 0.9 * director.closeK); // (wide views stay sharp; aperK: stopped down for a macro moment, camera.js)
}

// The shadow map is drawn every frame, on medium every second one (its box moves only when it is drawn). The controller can
// take the shadows away (quality.js, shadowMap 0): they fade out, and then the map is no longer drawn. The same
// where there is no sun to speak of (the deep zones: under 0.2 of about 3; a moonlit reef has 0.3).
let shadowTick = 0, shadowOz = 0;
let scanT = 0;
function scanTick(dt) {
  if ((scanT -= dt) < 0) { scanT = 3; for (const g of seq.segs) if (g.end > s && g.start < s + 1000) scans.zone(g.key); scans.sweep(); } // the zones ahead, well before their first chunk
  scans.update(camera, world.position.z, reach());
}
function sunShadow(dt) {
  const sh = sun.shadow, on = res.features.shadowMap > 0 && sun.intensity > 0.2, k = sh.intensity;
  sh.intensity = on ? Math.min(0.8, k + dt) : Math.max(0, k - dt);
  sh.autoUpdate = false;
  if ((on || k > 0) && (tier !== 'medium' || (shadowTick++ & 1) === 0 || shadowOz !== Oz || !sh.map)) { sh.needsUpdate = true; shadowOz = Oz; }
}
// For timing loops that draw without a tick (bench.js, __ocean.bench): frame i draws the shadow map as the dive would.
window.__ocean.shadowFrame = (i) => { if (SHADOWS && sun.shadow.intensity > 0 && (tier !== 'medium' || (i & 1) === 0)) sun.shadow.needsUpdate = true; };

// Shadow frustum follows the camera (centred Q.shadowBox[1] m ahead), snapped to shadow texels to avoid shimmer.
const sunU = new THREE.Vector3(), sunV = new THREE.Vector3(), sunC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function placeSun() {
  const L = U.uSunDir.value;
  sunC.copy(camera.position).addScaledVector(camState.forward, SHADOWS ? Q.shadowBox[1] : 32);
  if (SHADOWS) {
    const texel = 2 * Q.shadowBox[0] / Q.shadowMap;
    sunU.crossVectors(L, UP).normalize(); sunV.crossVectors(sunU, L);
    const cu = Math.round(sunC.dot(sunU) / texel) * texel, cv = Math.round(sunC.dot(sunV) / texel) * texel, cl = sunC.dot(L);
    sunC.copy(sunU).multiplyScalar(cu).addScaledVector(sunV, cv).addScaledVector(L, cl);
  }
  sun.target.position.copy(sunC);
  sun.position.copy(sunC).addScaledVector(L, 130);
  sun.target.updateMatrixWorld();
}

// ---------- preferences ----------
function loadPref(k, d) { try { const v = localStorage.getItem('boundlessBlue.' + k); return v === null ? d : v; } catch (e) { return d; } }
function savePref(k, v) { try { localStorage.setItem('boundlessBlue.' + k, v); } catch (e) { /* private mode */ } }
// Sound always starts off (the viewer's choice); the volume is remembered.
let soundOn = false, soundVol = parseFloat(loadPref('volume', '0.6')) || 0.6;
addEventListener('pointerdown', () => { if (ambience && soundOn) ambience.unlock(); }, { passive: true });
addEventListener('keydown', () => { if (ambience && soundOn) ambience.unlock(); });

// Yield so the page can paint (rAF), with a timer fallback for hidden/throttled tabs.
const paint = () => new Promise((r) => {
  let done = false; const f = () => { if (!done) { done = true; r(); } };
  requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 80);
});

// ---------- picking (tap to identify) ----------
const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2(), _pv = new THREE.Vector3(), _pickNames = [], _pickSubj = [];
function pickAt(cx, cy, loose = true) {
  const rect = renderer.domElement.getBoundingClientRect();
  _ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
  _ray.setFromCamera(_ndc, camera);
  const o = _ray.ray.origin, d = _ray.ray.direction;
  let best = null;
  for (const m of [creatures, surprises]) {
    if (!m || !m.pickRay) continue;
    const r = m.pickRay(o.x, o.y, o.z + Oz, d.x, d.y, d.z, 120); // origin in GLOBAL coordinates
    if (r && (!best || r.dist < best.dist)) best = r;
  }
  if (best) { best.kind = 'animal'; return best; }
  // A tap between the fish of a school (a milling ring of jacks can be empty in the middle) names the school:
  // the nearest group sphere the ray crosses, named by its label (creatures put it on the member nearest the
  // centre), i.e. the closest label that no other animal or group is nearer to.
  _pickSubj.length = 0;
  if (creatures && creatures.subjects) creatures.subjects(_pickSubj);
  // (A strict pick only takes the middle of the sphere, at most 7 degrees across its radius: the open water around
  // a loose group, and all of the view when the camera is inside a school's sphere, opens the controls.)
  let gt = 120, g = null;
  for (const e of _pickSubj) {
    if (e.grp) { e.x = e.grp.x; e.y = e.grp.y; e.z = e.grpZ; e.r = Math.min(e.grp.r * 0.6, 12); } // (one member stands for its group)
    else if (e.id % 1000 !== 999) continue;   // groups only: single animals were ray-tested above
    const px = e.x - o.x, py = e.y - o.y, pz = e.z - Oz - o.z, t = px * d.x + py * d.y + pz * d.z;
    const gr = loose ? e.r : Math.min(e.r * 0.6, t * 0.12);
    if (t > 0 && t < gt && px * px + py * py + pz * pz - t * t < gr * gr) { gt = t; g = e; }
  }
  if (g) {
    _pickNames.length = 0;
    creatures.labels(_pickNames);
    const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
    let bd = (g.r + 4) ** 2, bn = null;
    for (const e of _pickNames) {
      const dg = d2(e, g);
      if (dg < bd && !_pickSubj.some((q) => q !== g && d2(e, q) < dg)) { bd = dg; bn = e; }
    }
    if (bn) return { name: bn.name, fact: bn.fact || '', dist: gt, kind: 'animal' };
  }
  // fall back to the nearest named thing whose anchor projects near the tap (props, set pieces, groups)
  _pickNames.length = 0;
  for (const p of labels.providers) { try { p(_pickNames); } catch (e) { /* ignore */ } }
  let bestPx = loose ? 70 : 30, bestE = null;
  const far = loose ? 90 : 60;
  for (const e of _pickNames) {
    const dist = Math.hypot(e.x - camera.position.x, e.y - camera.position.y, e.z - Oz - camera.position.z);
    if (dist > far) continue;
    _pv.set(e.x, e.y, e.z - Oz).project(camera);
    if (_pv.z > 1) continue;
    const sx = (_pv.x * 0.5 + 0.5) * rect.width + rect.left, sy = (-_pv.y * 0.5 + 0.5) * rect.height + rect.top;
    const px = Math.hypot(sx - cx, sy - cy) + dist * 0.15; // prefer nearer things when close on screen
    if (px < bestPx) { bestPx = px; bestE = e; }
  }
  return bestE ? { name: bestE.name, fact: bestE.fact || '', kind: 'thing', dist: Math.hypot(bestE.x - camera.position.x, bestE.y - camera.position.y, bestE.z - Oz - camera.position.z) } : null;
}

// ---------- shader warm-up ----------
// Programs are compiled as the scene pass draws them: into post's render target, which selects other variants
// (linear output) than the canvas (with no target bound, the boot warm-up compiled programs nothing used). With
// KHR_parallel_shader_compile this runs off the main thread, so a zone's new materials no longer stall the frame
// that first draws them (1-2 s per program on an HD 4600). Every chunk is warmed as soon as it is built.
function precompile(obj) {
  if (!renderer.compileAsync) return Promise.resolve();
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(post.sceneRT);
  try { return renderer.compileAsync(obj, camera, scene).catch(() => {}); } catch (e) { return Promise.resolve(); } finally { renderer.setRenderTarget(prev); }
}
// How far ahead scenery shows through the water (m), from its absorption; and how far it has to be built before a dive
// opens (a margin for clearer weather, and for the metres travelled while the frame loop builds the rest).
const seen = (y, z) => Math.min(330, Math.max(90, 4.5 / Math.min(y, z)));
const reach = () => { const g = BIOMES[seq.segs[seq.segAt(s)].key].sigma; return seen(g[1], g[2]) * 1.25 + 40; };
const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
// ---------- overdraw ----------
// Opaque draw order (?osort=). three's default groups by material to save state changes, which draws the seabed
// (created first, so the lowest material id, and the most expensive shader) before the props that stand on it.
//   0  three's order            1  front to back            2  front to back, the seabed after the props (default)
// groupOrder and renderOrder always come first (backdrop, creatures). `__ocean.osort(mode)` switches at run time.
// Measured in software GL only (SwiftShader, low tier, 1280x720, same frames): mode 2 against mode 0 is 7% faster
// on the reef and 4-11% in kelp; the picture is the same (every opaque material writes depth).
const OSORTS = [
  null,
  (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id,
  (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder
    || (a.material === terrain.floorMat) - (b.material === terrain.floorMat) || a.z - b.z || a.id - b.id,
];
const osort = (mode) => { const k = OSORTS[mode] ? mode : 0; renderer.setOpaqueSort(OSORTS[k]); return k; };
osort(num('osort', parseInt) ?? 2);
// ?zpre=1: a depth-only copy of each chunk's seabed, drawn before everything else, so the seabed's own shader and
// the props behind a rise are rejected by the depth test. Off by default: on top of mode 2 it gained another 6%
// on the reef and nothing in kelp (software GL), for 18k more triangles per chunk; not measured on a real GPU.
const ZPRE = num('zpre', parseInt) === 1;
const zpreMat = ZPRE ? new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }) : null;
function zpreAdd(group) {
  const floor = group.children.find((m) => m.material === terrain.floorMat);
  if (!floor || group.userData.zpre) return;
  const m = new THREE.Mesh(floor.geometry, zpreMat); // shares the geometry: the chunk disposes it
  m.renderOrder = -500; m.position.copy(floor.position); m.name = 'zpre';
  group.userData.zpre = m; group.add(m);
}
terrain.onBuilt = (group) => { if (ZPRE) zpreAdd(group); precompile(group); };

// ---------- zone jump without reloading ----------
let jumping = false;
// Start the sequence in a zone. A sought polar animal lives in one hemisphere, and a tour's stop may ask for one ('N' or
// 'S'): draw again until the stretch is in it.
function seatIn(key, at, seek, half = '') {
  const cd = creatures && creatures.director, hemi = half || seek && (speciesOf(seek.key) || {}).hemi;
  for (let k = 0; k < 24; k++) { seq.restart(key, at); if (!hemi || !cd || cd.hemi(cd.region(at)) === hemi) break; }
  if (cd) cd.seek = seek ? { ...seek, zone: key } : null;
  if (seek && seek.night) conditions.setPhase('night');
}
async function jumpInPlace(key, onProgress, at, seek = null, back = null, half = '') {
  if (jumping || !BIOMES[key]) return;
  jumping = true;
  try {
    const start = at ?? Math.floor(Math.random() * 1e6), newS = at === undefined || at === null ? start + openAt(key) : at;
    terrain.reset();
    if (creatures && creatures.reset) creatures.reset();
    if (surprises && surprises.reset) surprises.reset();
    director.reset();
    if (back) { seq.restore(back); if (creatures) creatures.director.seek = null; } else seatIn(key, start, seek, half);
    jumpDist += s - newS;            // the deck's trip distance carries on from where the jump left
    s = newS; lastSegId = -1; captionTimer = 0;
    placeCamera(0, simTime, C);
    const models = creatures.zoneModels(seq.segs[seq.segAt(s)].key, 6000);
    await within(scans.zone(seq.segs[seq.segAt(s)].key), 5000); // (what is not here when a chunk is built is drawn the old way)
    await terrain.primeAsync(s, onProgress, paint, reach());
    await within(models, 3500);
    await within(precompile(world), 4000); // the cover stays up until the new zone's shaders are ready
  } finally { jumping = false; }
}

// ---------- boot (staged so the title card shows real progress) ----------
const ldBar = document.getElementById('ld-bar'), ldTxt = document.getElementById('ld-txt'), ldPct = document.getElementById('ld-pct');
// ms: how long the bar takes to ease there (default .35 s, index.html)
let bootAt = 0; // (the bar never runs backwards)
function bootProgress(f, label, ms) {
  f = bootAt = Math.max(bootAt, f);
  if (ldBar) {
    if (ms) ldBar.style.transitionDuration = ms + 'ms'; else ldBar.style.removeProperty('transition-duration');
    ldBar.style.transform = `scaleX(${Math.max(0, Math.min(1, f)).toFixed(3)})`;
    ldBar.parentNode.setAttribute('aria-valuenow', String(Math.round(f * 100)));
  }
  if (ldPct) ldPct.textContent = Math.round(f * 100) + '%';
  if (label && ldTxt) ldTxt.textContent = label;
}
// A boot step that holds the main thread: the bar starts easing toward the step's end first, and a transform
// transition runs on the compositor, so the bar keeps moving while the step blocks. ms ~ 1.5x the step's cost on a
// fast laptop; the fractions follow costs.
async function bootStep(to, ms, fn) { bootProgress(to, null, ms); await paint(); fn(); }
// A boot task in steps (a generator yielding its fraction done), mapped onto the bar from a to b: the page paints
// whenever ~100 ms of work has piled up (the bar itself eases on the compositor in between); each paint costs a
// frame or more, which adds up on a busy CPU.
async function bootSteps(it, a, b) {
  let t = performance.now();
  for (let r = it.next(); !r.done; r = it.next()) {
    if (performance.now() - t < 100) continue;
    bootProgress(a + (b - a) * (r.value || 0), null, 150); await paint(); t = performance.now();
  }
  bootProgress(b, null, 150);
}
let C = conditions.update(0), hud = null, startSeek = null, newMode = false, startTour = TOUR;
const timer = new THREE.Timer();
let time = 0, simTime = 0, lastFrame = 0, causticFrame = 0;
async function boot() {
  bootProgress(0.1, 'filling the ocean'); await paint();   // the scripts have loaded (index.html creeps to 8% meanwhile)
  // every zone's populators, in this order (the far field last); their templates are made when a zone needs them
  setLazy(true);
  for (const register of [registerProps, registerNewBiomeProps, registerNewBiomeProps2, registerNewBiomeProps3, registerNewBiomeProps4, registerNewBiomeProps5,
    registerNewBiomeProps6, registerNewBiomeProps7, registerNewBiomeProps8, registerFarField]) register(terrain, env);
  unitsDone();
  // The start screen (src/start.js) is up: the dive begins where the viewer says. Meanwhile the templates of every zone
  // are made, a step at a time, so that whatever is chosen is more likely to be ready.
  if (window.__start) {
    let go = null;
    window.__start.choice.then((c) => { go = c; });
    let t = performance.now();
    for (const it = need(BIOME_KEYS); !go && !it.next().done;) if (performance.now() - t > 12) { await paint(); t = performance.now(); }
    go = await window.__start.choice;
    if (BIOMES[go.key]) { START_KEY = go.key; seq.begin(SEED, START_KEY, START_S); s = sBegan = START_S + openAt(START_KEY); }
    mode = go.mode; newMode = go.changed; startTour = tourOf(go.tour);
    startSeek = go.seek || null;
  }
  if (startTour && stopTime(startTour, 0)) { conditions.setPhase(stopTime(startTour, 0)); C = conditions.update(0); }
  scans.start(world, tier, renderer);
  const zoneScans = scans.zone(START_KEY);
  bootProgress(0.2, 'raising the scenery'); await paint();
  await bootSteps(need([START_KEY]), 0.2, 0.5);
  bootProgress(0.5, 'waking the sea life');
  await bootStep(0.62, 300, () => {
    creatures = new Creatures(world, env);
    surprises = new Surprises(world, env);
    window.__ocean.creatures = creatures; window.__ocean.surprises = surprises;
    if (startSeek) seatIn(START_KEY, START_S, startSeek);
    ambience = new Ambience(env, app);
    ambience.setVolume(soundVol); ambience.setEnabled(soundOn);
    window.__ocean.ambience = ambience;
    blendParams(s);
    placeCamera(0, 0, C);
  });
  const zoneModels = creatures.zoneModels(seq.segs[seq.segAt(s)].key, 12000);
  bootProgress(0.62, 'descending'); await paint();
  await within(zoneScans, 6000);
  await terrain.primeAsync(s, (f) => bootProgress(0.62 + 0.26 * f), paint, reach());
  // shader compiles report no progress: the bar eases most of the way meanwhile
  bootProgress(0.98, 'warming up the lights', 2500); await paint();
  if (noiseJob) {
    // workers that never answer held the title card here forever: fall back after the same 2 s as chunk builds
    while (!noiseJob.done && !workers.stalled(2000)) await within(noiseJob.promise, 250);
    workers.cancel(noiseJob);
    U.uNoiseTex.value.image.data.set(noiseJob.result || noiseTextureData(256));
    U.uNoiseTex.value.needsUpdate = true;
  }
  updateEnvironment(C);
  await precompile(scene);
  // the surfaces every zone uses, or whatever has arrived after 3 s: later ones change in view
  await Promise.all([within(surfaces.promise, 3000), within(zoneModels, 5000)]);
  surfaces.flush();
  bootProgress(1, 'diving in');
  const bootMs = performance.now();
  // (a mode just chosen sets all it stands for; otherwise the viewer's own later changes to alerts and look are kept)
  if (newMode) app.setMode(mode); else if (mode === 'explore') app.setLabels(true);
  hud = new Hud(app);
  if (startTour) hud.startTour(startTour.id, true);
  const l = document.getElementById('loader');
  if (l) { l.style.opacity = 0; setTimeout(() => l.remove(), 2600); }
  requestAnimationFrame(frame);
  // the built site (tools/build.mjs) keeps a copy of itself: it opens at once next time, and offline
  if (typeof WORKER_URL === 'string' && 'serviceWorker' in navigator && !BENCH) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (BENCH) import('./bench.js').then((m) => m.runBench(window.__ocean, { fps: FPS_CAP, bootMs })).catch((e) => console.error(e));
}

function frame(now) {
  requestAnimationFrame(frame);
  if (glLost) return;
  // frame cap: a calm 60 fps is plenty for a slow glide and halves the work on 120/144 Hz screens
  if (FPS_CAP > 0 && now - lastFrame < 1000 / FPS_CAP - 1.5) return;
  // A paused dive is a still picture: redraw it twice a second once nobody has touched anything for a while, and only
  // keep the deck alive in between (it was drawn at the full rate, which kept a phone warm for a frozen view).
  if (paused && !jumping && now - lastInput > STILL_MS && !looking()) {
    if (now - lastFrame < 500) { if (hud) hud.update(0); return; }
    still = true;
  } else still = false;
  lastFrame = now;
  timer.update(now);
  tick(Math.min(timer.getDelta(), 0.1), true);
}
const STILL_MS = 1500;
// the viewer's look is moving (a view left turned in 'hold' mode is still)
const looking = () => { const L = director.look; return L.drag || !!L.back || (L.w > 0 && L.mode !== 'hold'); };
let lastInput = 0, still = false;
for (const t of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'resize']) addEventListener(t, () => { lastInput = performance.now(); }, { passive: true });
document.addEventListener('visibilitychange', () => { lastInput = performance.now(); });
// Debug: advance the simulation without rAF (hidden tabs throttle it).
window.__ocean.advance = (seconds, step = 1 / 30) => {
  for (let t = 0; t < seconds; t += step) tick(step, t + step * 12 >= seconds);
};
// Debug: GPU benchmark at a fixed size (ms per rendered frame, synchronous).
window.__ocean.osort = osort;
window.__ocean.bench = (w = 1280, h = 720, n = 20) => {
  res.enabled = false; renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  director.setAspect(w / h); post.setSize();
  const gl = renderer.getContext(), px = new Uint8Array(4);
  const run = (k) => { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t0 = performance.now();
    for (let i = 0; i < k; i++) { renderer.info.reset(); window.__ocean.shadowFrame(i); post.render(time); }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t0) / k; };
  run(3);
  return { ms: +run(n).toFixed(2), calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
};
function tick(dt, draw) {
  const t0 = performance.now();
  renderer.info.reset();
  C = conditions.update(paused ? 0 : dt);
  lastV = 0;
  if (!paused) {
    simTime += dt;
    // Stay here: the craft drifts to a stop and the sea goes on around it (a pause freezes everything)
    hoverK += ((hover ? 0 : 1) - hoverK) * (1 - Math.exp(-0.7 * dt));
    if (hover && hoverK < 0.004) hoverK = 0;
    lastV = hoverK * speed * P.cruise * (1 + 0.12 * noise1(simTime / 40, 77)) * director.speedMul.x;
    s += lastV * dt;
  }
  time = simTime % 4096; // shader time wraps to keep float precision
  U.uTime.value = time;
  placeCamera(paused ? 0 : dt, simTime, C, dt);
  // (building time per frame is for 60 a second: a faster screen gets a smaller share each time)
  terrain.update(s, (tier === 'low' ? 2.5 : 4) * (FPS_CAP ? 1 : clamp(res.frameAvg / 16.6, 0.35, 1)), seen(U.uSigma.value.y, U.uSigma.value.z));
  terrain.sky.syncUniforms(Oz);
  updateEnvironment(C);
  // the caustic pattern moves slowly: weak GPUs refresh it at half rate
  surfaces.update();
  if (!Q.causticHalfRate || (causticFrame++ & 1) === 0) caustics.update(renderer, time);
  background.update(camera);
  surface.update(camera, paused ? 0 : dt, camera.position.y > -16 && !shape.hasCeiling(s + 30) && C.night < 0.6, Oz);
  snow.update(camera, dt, renderer);
  creatures.update(paused || jumping ? 0 : dt, time, camState);
  surprises.update(paused || jumping ? 0 : dt, time, camState);
  if (!jumping) scanTick(dt);
  if (soft) soft.update(creatures, camera.position, Oz);
  if (SHADOWS) sunShadow(dt);
  if (ambience) ambience.update(dt);
  updateCaption(dt, C);
  updateNotes(dt, C, envSpawn);
  updateSightings(dt);
  if (!jumping) seekTick();
  // name of what the camera is watching (for the control deck), refreshed twice a second
  watchTimer -= dt;
  if (watchTimer <= 0) {
    watchTimer = 0.5; watchName = '';
    if (director.hasSubject) {
      const fp = director.focusPos; let bd = 49;
      _names.length = 0; labels.providers.forEach((p) => p(_names));
      for (const e of _names) { const d2 = (e.x - fp.x) ** 2 + (e.y - fp.y) ** 2 + (e.z - fp.z) ** 2; if (d2 < bd) { bd = d2; watchName = e.name; } }
    }
  }
  labels.focus = director.hasSubject ? director.focusPos : null;
  labels.update(dt, camera, Oz);
  if (hud) hud.update(dt);
  helpTimer -= dt;
  if (helpEl) helpEl.style.opacity = helpTimer > 0 ? '0.7' : '0';
  if (helpTimer < 0) document.body.style.cursor = 'none';
  if (!draw) return;
  post.render(time);
  if (!still) res.update(dt, performance.now() - t0); // (the slow redraws of a paused view say nothing about the GPU)
  if (statsOn && statsEl) {
    const i = renderer.info;
    statsEl.textContent = `fps ${res.fps.toFixed(0)}  res ${res.scale.toFixed(2)}  cap ${FPS_CAP || 'off'}\n` +
      `calls ${i.render.calls}  tris ${(i.render.triangles / 1000).toFixed(0)}k\n` +
      `s ${s.toFixed(0)} m  depth ${(-camera.position.y).toFixed(1)} m  ${C.timeLabel} ${C.weatherLabel}\n` +
      seq.weights(s).map((e) => `${e.key} ${e.w.toFixed(2)}`).join('  ') +
      `\ngeo ${i.memory.geometries} tex ${i.memory.textures}  seed ${SEED}  ${tier}`;
  }
}
window.__ocean.ready = boot();
// a failed boot left the title card at its last step forever: say so (the load guard only sees load errors)
window.__ocean.ready.catch((e) => { console.error(e); if (ldTxt) ldTxt.textContent = 'could not start: ' + ((e && e.message) || e) + ' — please reload'; });
