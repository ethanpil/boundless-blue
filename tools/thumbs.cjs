// Zone picker thumbnails: renders each zone headless (software GL) and writes thumbs/<zone>.webp (320x180).
// Usage: node tools/thumbs.cjs [zone ...]          (no zones: every zone in BIOME_KEYS)
//   env: PORT (dev server, default 8100), JOBS (zones rendered at once, default 2), SEED (default 7),
//        QUALITY (default high), SHOTS (candidate frames per zone, default 3), ONLY_MISSING=1 (skip existing files)
// Needs the dev server (python3 tools/serve.py 8100), Playwright with Chromium, and `npm install` in tools/.
// Each job boots once and then jumps from zone to zone; in each it renders SHOTS candidate frames a few seconds apart and keeps
// the one with the most contrast and colour (an animal or a set piece in view usually wins over open water).
// Zones that only make sense at night are listed in TIME. Re-run it after a zone's look changes.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const PORT = process.env.PORT || 8100, JOBS = +(process.env.JOBS || 2), SEED = process.env.SEED || '7';
const QUALITY = process.env.QUALITY || 'high', SHOTS = +(process.env.SHOTS || 3);
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'thumbs');
const THREE_DIR = [path.join(__dirname, 'node_modules/three'), '/home/user/boundless-blue/tools/node_modules/three'].find((d) => fs.existsSync(d));
const TIME = { biobay: 'night', blackwater: 'night' };   // everything else: day, clear weather
const ACT = { dolphinbay: 'helix', butterflylagoon: 'cloud', pups: 'tumble', pelagic: 'leathervisit', mangrove: 'sawvisit', sandflat: 'sandrays', iceedge: 'icewalrus' }; // an act to start first, so that the zone's own animals are in view
const W = 640, H = 360, TW = 320, TH = 180;

async function open(browser, key) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.__gate = false;
    window.requestAnimationFrame = (cb) => window.__gate ? 0 : raf(cb);
  });
  await page.route('https://cdn.jsdelivr.net/npm/three@0.186.1/**', (route) => {
    const rel = new URL(route.request().url()).pathname.replace('/npm/three@0.186.1/', '');
    const f = path.join(THREE_DIR, rel);
    if (fs.existsSync(f)) route.fulfill({ body: fs.readFileSync(f), contentType: 'text/javascript' }); else route.abort();
  });
  const q = `biome=${key}&seed=${SEED}&quality=${QUALITY}&time=${TIME[key] || 'day'}&weather=clear&wake=0`;
  await page.goto(`http://localhost:${PORT}/?${q}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__ocean && window.__ocean.ready, null, { timeout: 600000 });
  await page.evaluate(async () => { await window.__ocean.ready; window.__gate = true; });
  return { page, errs, key };
}

async function shoot(P, key) {
  const { page, errs } = P, t0 = Date.now();
  errs.length = 0;
  if (key !== P.key) await page.evaluate(async ([key, time, r]) => {
    const a = window.__ocean.app, rnd = Math.random;
    window.__gate = false; a.setTime(time);
    Math.random = () => { Math.random = rnd; return r; };   // (the jump's place: the same on every run)
    await a.jumpTo(key); Math.random = rnd; window.__gate = true;
  }, [key, TIME[key] || 'day', [...key + SEED].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7) / 9973]);
  P.key = key;
  const res = await page.evaluate(async ([SHOTS, TW, TH, act]) => {
    const o = window.__ocean, post = o.post, real = post.render, cv = document.querySelector('canvas');
    const small = document.createElement('canvas'); small.width = 64; small.height = 36;
    const sx = small.getContext('2d', { willReadFrequently: true });
    const keep = document.createElement('canvas'); keep.width = TW; keep.height = TH;
    const kx = keep.getContext('2d'); kx.imageSmoothingQuality = 'high';
    const step = async (sec) => { post.render = () => {}; for (let i = 0; i < sec; i++) { o.advance(1); await new Promise((r) => setTimeout(r, 5)); } post.render = real; };
    let best = -1, url = '', scores = [];
    await step(3);
    if (act) { o.creatures.director.triggerEvent(act); await step(2); }
    for (let k = 0; k < SHOTS; k++) {
      if (k) await step(act ? 2 : 7);
      o.advance(6 / 30);                       // real frames (god rays accumulate); read back in the same task
      sx.drawImage(cv, 0, 0, 64, 36);
      const d = sx.getImageData(0, 0, 64, 36).data;
      let n = 0, m = 0, m2 = 0, sat = 0;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2], l = 0.2126 * r + 0.7152 * g + 0.0722 * b, mx = Math.max(r, g, b);
        m += l; m2 += l * l; sat += mx > 12 ? (mx - Math.min(r, g, b)) / mx * Math.min(1, mx / 90) : 0; n++;
      }
      m /= n; sat /= n;
      const sd = Math.sqrt(Math.max(0, m2 / n - m * m));
      const score = sd / 40 + sat * 0.6 + Math.min(1, m / 60) * 0.3;
      scores.push(+score.toFixed(2));
      if (score > best) { best = score; kx.drawImage(cv, 0, 0, TW, TH); url = keep.toDataURL('image/webp', 0.8); }
    }
    return { url, scores };
  }, [SHOTS, TW, TH, ACT[key]]);
  if (!res.url.startsWith('data:image/webp')) throw new Error('no webp from the canvas');
  const buf = Buffer.from(res.url.split(',')[1], 'base64');
  fs.writeFileSync(path.join(OUT, key + '.webp'), buf);
  return { key, kb: +(buf.length / 1024).toFixed(1), s: Math.round((Date.now() - t0) / 1000), scores: res.scores, errs: errs.slice(0, 3) };
}

(async () => {
  const { BIOME_KEYS } = await import(pathToFileURL(path.join(ROOT, 'src/biomes.js')).href);
  let keys = process.argv.slice(2);
  const bad = keys.filter((k) => !BIOME_KEYS.includes(k));
  if (bad.length) { console.error('unknown zone: ' + bad.join(', ')); process.exit(1); }
  if (!keys.length) keys = BIOME_KEYS.slice();
  fs.mkdirSync(OUT, { recursive: true });
  if (process.env.ONLY_MISSING) keys = keys.filter((k) => !fs.existsSync(path.join(OUT, k + '.webp')));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let next = 0, failed = 0;
  const worker = async () => {
    let P = null;
    while (next < keys.length) {
      const key = keys[next++];
      try { P = P || await open(browser, key); console.log(JSON.stringify(await shoot(P, key))); }
      catch (e) { if (P) await P.page.close().catch(() => {}); P = null; failed++; console.log(JSON.stringify({ key, fail: e.message.slice(0, 200) })); }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(JOBS, keys.length)) }, worker));
  await browser.close();
  // zones with a thumbnail, for a quick look at what is missing
  const have = BIOME_KEYS.filter((k) => fs.existsSync(path.join(OUT, k + '.webp')));
  console.log(`thumbs: ${have.length}/${BIOME_KEYS.length} zones` + (have.length < BIOME_KEYS.length ? ' (missing: ' + BIOME_KEYS.filter((k) => !have.includes(k)).join(', ') + ')' : ''));
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
