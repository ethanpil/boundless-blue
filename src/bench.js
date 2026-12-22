// The speed test (?bench=1, or More > Performance details > Run the speed test): six zones from light to heavy, each at
// a fixed place, hour and weather, at the device's own quality tier with the adaptation off, so two runs compare.
// Per zone: the frame rate as the screen shows it (average and the slowest 5% of frames) and how long a frame takes
// flat out (the drawing alone, with a readback that waits for the GPU), which a fast screen's refresh rate would hide.
// Results go on screen, to the clipboard on request, and to window.__bench (tests). Nothing is sent anywhere.
import { BIOMES } from './biomes.js';
import { gpuName, qualityController } from './quality.js';

const ZONES = [['pelagic', 40000], ['abyss', 41000], ['cave', 42000], ['wreck', 43000], ['kelp', 44000], ['reef', 45000]];
const LIVE_S = 5, SETTLE_S = 2, FLAT_N = 12;
const raf = () => new Promise((r) => requestAnimationFrame(r));
const pct = (a, q) => a[Math.min(a.length - 1, Math.floor(a.length * q))];

function flatOut(o) {
  const gl = o.renderer.getContext(), px = new Uint8Array(4), t = o.U.uTime.value;
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  o.post.render(t); sync();
  const t0 = performance.now();
  let n = 0;
  // (at least 3 frames; stop after 1.5 s on a slow device)
  while (n < FLAT_N && (n < 3 || performance.now() - t0 < 1500)) { o.renderer.info.reset(); o.shadowFrame(n); o.post.render(t); n++; }
  sync();
  return (performance.now() - t0) / n;
}

function panel() {
  const el = document.createElement('div');
  el.id = 'bench'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Speed test');
  el.style.cssText = 'position:fixed;z-index:7;left:50%;top:50%;transform:translate(-50%,-50%);box-sizing:border-box;width:min(560px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto;'
    + 'padding:18px 20px;border-radius:14px;background:rgba(2,18,26,.94);color:#ddf8f4;font:14px/1.45 system-ui,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.5)';
  document.body.appendChild(el);
  return el;
}

export async function runBench(o, { fps: cap, bootMs }) {
  const { app } = o, ctl = qualityController(), el = panel();
  if (ctl) ctl.enabled = false;
  app.setTime('day'); app.setWeather('clear'); app.setSound(false); app.setCaptions(false); app.setAlerts(false, true);
  const rows = [];
  for (const [key, at] of ZONES) {
    el.textContent = `Speed test: ${BIOMES[key].label} (${rows.length + 1} of ${ZONES.length}). Leave this page in front.`;
    await app.jumpTo(key, null, at);
    let t = performance.now();
    const settle = t + SETTLE_S * 1000;
    while (performance.now() < settle) await raf();
    const dts = []; t = await raf();
    let away = document.hidden;     // (no frames run in a hidden tab: the interval that spans the absence does not count)
    const onVis = () => { away = true; };
    document.addEventListener('visibilitychange', onVis);
    for (let left = LIVE_S * 1000; left > 0;) { const n = await raf(); if (!away) { dts.push(n - t); left -= n - t; } away = document.hidden; t = n; }
    document.removeEventListener('visibilitychange', onVis);
    dts.sort((a, b) => a - b);
    const mean = dts.reduce((a, b) => a + b, 0) / Math.max(1, dts.length);
    const ms = flatOut(o), i = o.renderer.info.render;
    rows.push({ key, label: BIOMES[key].label, fps: 1000 / mean, slow: 1000 / pct(dts, 0.95), ms, tris: i.triangles, calls: i.calls });
  }
  const r = { tier: o.tier, gpu: gpuName(o.renderer), size: [o.renderer.domElement.width, o.renderer.domElement.height], dpr: devicePixelRatio, cap, bootMs: Math.round(bootMs), rows };
  window.__bench = r;
  const text = [`Boundless Blue speed test`, `GPU: ${r.gpu || 'hidden by the browser'}`, `Quality: ${r.tier}, ${r.size.join(' x ')} pixels, started in ${(r.bootMs / 1000).toFixed(1)} s`,
    ...rows.map((x) => `${x.label}: ${x.fps.toFixed(0)} fps, slowest 5% ${x.slow.toFixed(0)} fps, ${x.ms.toFixed(1)} ms per frame, ${(x.tris / 1000).toFixed(0)}k triangles, ${x.calls} draw calls`)].join('\n');
  const worst = Math.max(...rows.map((x) => x.ms));
  const verdict = worst < 9 ? 'This device has room to spare: a higher graphics quality may run well too.'
    : worst < 16 ? 'This quality suits this device.' : worst < 33 ? 'The heaviest zones will drop below 60 fps. In normal use the picture resolution adapts to keep it smooth.'
      : 'This quality is too heavy for this device. In normal use the picture resolution adapts, or choose a lower quality.';
  el.textContent = '';
  const add = (tag, txt, css = '') => { const e = document.createElement(tag); e.textContent = txt; e.style.cssText = css; el.appendChild(e); return e; };
  add('h2', 'Speed test', 'margin:0 0 6px;font:400 22px/1.2 Georgia,serif');
  add('p', `${r.gpu || 'Graphics chip hidden by the browser'} · ${r.tier} quality · started in ${(r.bootMs / 1000).toFixed(1)} s`, 'margin:0 0 10px;opacity:.8');
  const tb = document.createElement('table'); tb.style.cssText = 'width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums';
  const tr = (cells, h) => { const row = tb.insertRow(); cells.forEach((c, i) => { const td = document.createElement(h ? 'th' : 'td'); td.textContent = c; td.style.cssText = `padding:4px 6px;text-align:${i ? 'right' : 'left'};border-bottom:1px solid rgba(98,240,220,.18);font-weight:${h ? 600 : 400}`; row.appendChild(td); }); };
  tr(['Zone', 'fps', 'slowest 5%', 'ms/frame'], true);
  for (const x of rows) tr([x.label, x.fps.toFixed(0), x.slow.toFixed(0), x.ms.toFixed(1)]);
  el.appendChild(tb);
  add('p', verdict, 'margin:12px 0');
  const btn = (txt, fn) => { const b = add('button', txt, 'min-height:44px;margin:0 8px 0 0;padding:0 16px;border-radius:10px;border:1px solid rgba(98,240,220,.5);background:rgba(98,240,220,.1);color:#62f0dc;font:600 14px/1 system-ui,sans-serif;cursor:pointer'); b.type = 'button'; b.onclick = fn; return b; };
  const copy = btn('Copy results', async () => { try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; } catch (e) { const ta = add('textarea', text, 'display:block;width:100%;height:9em;margin-top:10px'); ta.select(); } });
  btn('Back to the dive', () => app.speedTest(false));
  return r;
}
