// The start screen: every zone as a picture, with search, moods and favourites. It loads ahead of the engine, which
// starts up behind it and waits for the choice only where the zone begins to matter (main.js boot).
// Not shown when the address already says where to go (a shared link, a debug or test address), when the page comes back
// from a reload of its own, or when the viewer switched it off (More > Advanced: pref 'start').
// Left alone for AUTO seconds it dives to a random zone by itself; anything the viewer does starts the count again.
import { zoneList, pickerHTML, Picker, esc } from './hud/picker.js';
import { icon } from './hud/icons.js';
import { tourOf } from './hud/tours.js';

const AUTO = 20;
const pref = (k, d) => { try { return localStorage.getItem('boundlessBlue.' + k) ?? d; } catch (e) { return d; } };
const set = (k, v) => { try { localStorage.setItem('boundlessBlue.' + k, v); } catch (e) { /* storage blocked */ } };
const qs = new URLSearchParams(location.search);
const placed = ['biome', 'seed', 'start', 'bench', 'event', 'cr', 'tour'].some((k) => qs.has(k));

if (!placed && pref('start', 'on') !== 'off') show();

function show() {
  let done;
  window.__start = { choice: new Promise((r) => { done = r; }) };
  const zones = zoneList(), label = Object.fromEntries(zones.map((z) => [z.key, z.label])), last = pref('last', '');
  let mode = pref('mode', 'watch') === 'explore' ? 'explore' : 'watch';
  const el = document.createElement('div');
  el.id = 'start';
  el.innerHTML = `<header><h1>Boundless Blue</h1><p>Where would you like to dive?</p></header>
    <div class="st-list">${pickerHTML(zones, false)}</div>
    <div class="st-auto" role="group" aria-label="Automatic dive">
      <button type="button" class="st-now" data-now><span></span></button>
      <button type="button" class="st-stay" data-stay>Stop</button>
      <i></i>
    </div>
    <footer>
      <div class="st-mode" role="group" aria-label="How">
        <button type="button" data-mode="watch"><b>${icon('eye')}Watch</b><small>sit back: the pilot shows you around</small></button>
        <button type="button" data-mode="explore"><b>${icon('search')}Explore</b><small>names on, look around freely</small></button>
      </div>
      <div class="st-go">
        ${label[last] ? `<button type="button" class="st-last" data-last="${esc(last)}">Back to ${esc(label[last])}</button>` : ''}
        <button type="button" class="st-dive" data-dive>Surprise me</button>
      </div>
    </footer>`;
  const go = (key, seek, tour) => {
    if (el.classList.contains('gone')) return;
    stop();
    const changed = mode !== pref('mode', 'watch');
    set('mode', mode);
    el.classList.add('gone'); el.inert = true;
    setTimeout(() => el.remove(), 700);
    const ld = document.getElementById('loader'), h = ld && ld.querySelector('h1');
    if (h && key) {   // the title card now shows where the dive is going
      h.textContent = tour ? tourOf(tour).label : label[key];
      ld.style.setProperty('--zone', `url("thumbs/${key}.webp")`); ld.classList.add('zone');
    }
    done({ key, mode, changed, seek, tour });
  };
  // the countdown: the bar's own animation is the clock, so the two always agree. It rests while the page is hidden.
  const auto = zones[Math.floor(Math.random() * zones.length)], bar = el.querySelector('.st-auto'), text = bar.querySelector('span');
  let clock = null, tick = 0;
  const tell = () => {
    const n = Math.max(1, Math.ceil(AUTO - (clock.currentTime || 0) / 1000)), t = `Auto diving to ${auto.label} in ${n} second${n === 1 ? '' : 's'}\u2026`;
    if (text.textContent !== t) text.textContent = t;
  };
  const again = () => { if (clock) { clock.currentTime = 0; tell(); } };
  const rest = () => { if (clock) { if (document.hidden) clock.pause(); else clock.play(); } };
  const stop = () => {
    if (!clock) return;
    clock.onfinish = null; clock.cancel(); clock = null; clearInterval(tick);
    document.removeEventListener('visibilitychange', rest);
    bar.hidden = true;
  };
  const marks = () => { for (const b of el.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === mode); };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.mode) { mode = b.dataset.mode; marks(); }
    else if ('now' in b.dataset) go(auto.key);
    else if ('stay' in b.dataset) stop();
    else if (b.dataset.last) go(b.dataset.last);
    else if ('dive' in b.dataset) go(zones[Math.floor(Math.random() * zones.length)].key);
  });
  marks();
  document.body.appendChild(el);
  const p = new Picker(el.querySelector('.st-list'), zones, { zone: (k) => go(k), animal: (a) => go(a.zone, a), tour: (id) => go(tourOf(id).stops[0].z, null, id) });
  p.loadThumbs();
  if (bar.animate) {
    clock = bar.querySelector('i').animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: AUTO * 1000, fill: 'forwards' });
    clock.onfinish = () => go(auto.key);
    tick = setInterval(tell, 200); tell(); rest();
    document.addEventListener('visibilitychange', rest);
    for (const t of ['pointerdown', 'keydown', 'input', 'wheel', 'scroll', 'touchmove']) el.addEventListener(t, again, { capture: true, passive: true });
  } else bar.hidden = true;
}
