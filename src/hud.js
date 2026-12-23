// Submarine control deck: tap/click anywhere on the view to show it (M or Tab on a keyboard, Esc closes).
// Two levels: by default a calm essentials bar (zone, what is next, and the everyday actions, all labelled);
// the full instrument cockpit is opt-in ("Instruments" under More, G, or M again while the bar is open) and
// remembered (localStorage ocean.deck.mode). Both share the sheets (zones, time, weather, log, more).
// With tap to identify on (app.identifyOn, the default) a tap that hits an animal or a named object shows its name
// (app.pick) and only a tap on open water opens the deck. (Formerly a separate identify mode, with a
// "controls" handle in the corner opens the deck. Zone jumps rebuild the world in place behind a dark cover.
// Instruments read app.info() at 5 Hz (the slower readouts in 1 Hz slices); the sonar and compass canvases draw
// at <= 20 fps; the essentials bar only writes its status and button states, and the hidden instruments are
// neither updated nor drawn. While the deck is hidden only a 1 Hz check of the sightings log runs (for the
// toasts). Every control works by touch, pen or mouse, and buttons are keyboard-focusable. Styles: index.html
// ("control deck").
// Perf note: each DOM write costs style/layout time on weak GPUs/CPUs, so writes are cached (txt/tf) and the
// gauges have no CSS transitions (restarting ~10 transitions per refresh cost 1-2 ms on an HD 4600 laptop).
import { icon } from './hud/icons.js';
import { deckHTML, depthFrac, DEPTH_ZONES, WEATHER_INFO, esc } from './hud/markup.js';
import { Picker } from './hud/picker.js';
import { tourOf, stopTime, stopSecs } from './hud/tours.js';
import { collection } from './hud/collection.js';
import { Sonar } from './hud/sonar.js';
import { CompassTape } from './hud/compass.js';

const UI_MS = 200;                 // refresh period: fast instruments at 5 Hz, the rest in 1 Hz slices
const IDLE_MS = 8000, IDLE_SHEET_MS = 20000;
// The zone caption beside the open deck: its widest label word (HYDROTHERMAL, with its letter spacing) is ~12.8em,
// so the type is capped at span / CAP_EM; below CAP_MIN_FS the caption and notes are hidden and come up as toasts.
const CAP_EM = 13, CAP_MIN_FS = 14;
const TOAST_MS = 4800;
const PICK_MS = 4500;                          // how long the identify card stays
const TAP_PX = 14, DBL_MS = 300;               // a tap travels at most TAP_PX (beyond: a drag to look); double tap
const QUIET_MS = 25000;                        // no 'new species' cards this soon: the first look at the scene is the viewer's
const LOOK_HINT = 'ocean.look.hinted';         // the drag-to-look hint is shown once
const MARKS = [10, 25, 50, 75, 100, 150, 200, 250]; // sizes of the collection worth a card
const CARD = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const LAMP_NEXT = { auto: 'on', on: 'off', off: 'auto' };
// More-sheet switches (data-tog) and the app getter each one shows (inst and pin are the deck's own)
const TOG_STATE = { labels: 'labelsOn', captions: 'captionsOn', alerts: 'alertsOn', sound: 'soundOn', wake: 'wakeLock', stats: 'statsOn', identify: 'identifyOn', start: 'startOn', saver: 'saver', fast: 'fast' };
const MODE_KEY = 'ocean.deck.mode';   // 'instruments' or 'simple' (the default)

const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked: keep the in-memory value */ } },
};
const pad2 = (n) => (n < 10 ? '0' : '') + n;
const pad3 = (n) => (n < 10 ? '00' : n < 100 ? '0' : '') + n;
function hms(sec) {
  const t = Math.max(0, Math.floor(sec));
  return pad2(Math.floor(t / 3600)) + ':' + pad2(Math.floor(t / 60) % 60) + ':' + pad2(t % 60);
}
// cached DOM writes: only touch the DOM when the value changes
function txt(el, s) { if (el.__v !== s) { el.__v = s; el.textContent = s; } }
function tf(el, s) { if (el.__t !== s) { el.__t = s; el.style.transform = s; } }
function flag(el, cls, on) { if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on); }
const speedAngle = (v) => Math.round(-90 + 180 * Math.sqrt(Math.min(16, Math.max(0, v)) / 16)); // dial: sqrt scale 0..16 m/s
function pressed(el, on) { const v = on ? 'true' : 'false'; if (el.getAttribute('aria-pressed') !== v) el.setAttribute('aria-pressed', v); }
// resolves once two more frames have been drawn (a timer stands in where rAF is throttled, e.g. a hidden tab)
const twoFrames = () => new Promise((r) => { const t = setTimeout(r, 200); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); });

export class Hud {
  constructor(app) {
    this.app = app;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.coarse = matchMedia('(pointer: coarse)').matches;
    this.narrow = matchMedia('(max-width: 599px) and (orientation: portrait)'); // must match index.html
    this.open = false;
    this.pinned = store.get('ocean.deck.pinned') === '1';
    this.inst = store.get(MODE_KEY) === 'instruments';
    this.sheet = null; this.sheetOpener = null;
    this.lastPoke = 0; this.lastMove = 0; this.nextUI = 0; this.forceFull = true; this.nextSight = 0; this.sizeDirty = true;
    this.cost = 0;
    this.head = null;                // newest entry of app.recent already seen
    this.events = [];                // narrative notes for the log: { name, t, ev: true }
    this.rare = new Set();           // names logged as rare encounters
    this.tq = []; this.toastUntil = 0;
    this.logDirty = true; this.armed = null;
    this.dPrev = null; this.tPrev = 0; this.vs = 0; this.slice = 0;
    this.last = null;                // last info() snapshot
    this.mv = {}; this.measureDirty = false; this.capOff = false; this.capOffS = false; this.nudgeT = -1e9;
    this.born = performance.now();
    this.busy = false;               // an in-place zone change is running
    this.tour = null;                // the tour under way: { def, i: stop, left: s, ev: s until its event, shown: when it arrived }
    this.ltab = 'all';
    this._build();
    this._bind();
    this.sonar = new Sonar(this.R.sonar, app, this.reduced);
    this.tape = new CompassTape(this.R.tape, this.reduced);
    this._applyMode();
    if (app.canFullscreen === false) { this.R.full.hidden = true; this.R.efull.hidden = true; } // e.g. iPhone Safari has no element fullscreen
    if (app.onNote) app.onNote((text) => this._onNote(text));
    if (window.__ocean) window.__ocean.hud = this;              // debugging: __ocean.hud.show(), .cost
    // first-load hint, after the loader has faded
    setTimeout(() => {
      if (this.open || this.everOpened) return;
      const snd = app.soundOn && !app.soundActive ? ' and sound' : '';   // browsers start audio on the first tap
      // (the first time, it also says the view can be dragged)
      const look = app.lookMode && app.lookMode !== 'off' && !store.get(LOOK_HINT) ? ` · drag to look around` : '';
      if (look) store.set(LOOK_HINT, '1');
      const id = app.identifyOn ? ` · ${this.coarse ? 'tap' : 'click'} an animal to name it` : '';
      this.hint.innerHTML = `<span>${this.coarse ? `${icon('zones')} opens the controls${snd}${id}${look}` : `${icon('zones')} opens the controls${snd} <kbd>M</kbd>${id}${look}`}</span>`;
      this.hint.classList.add('on');
    }, 3800);
    setTimeout(() => this.hint.classList.remove('on'), 11500);
  }

  // ---------- DOM ----------
  _build() {
    const deck = this.deck = document.createElement('div');
    deck.id = 'deck';
    deck.setAttribute('role', 'region');
    deck.setAttribute('aria-label', 'Control deck');
    deck.innerHTML = deckHTML(this.app);
    deck.inert = true;
    document.body.appendChild(deck);

    this.hint = document.createElement('div');
    this.hint.id = 'dk-hint';
    this.hint.setAttribute('aria-hidden', 'true');
    document.body.appendChild(this.hint);

    // the way in, always on screen while the deck is closed (dimmed when nothing has happened for a while)
    this.fab = document.createElement('button');
    this.fab.id = 'dk-fab'; this.fab.type = 'button';
    this.fab.title = 'Controls (M)';
    this.fab.setAttribute('aria-label', 'Show the controls');
    this.fab.setAttribute('aria-expanded', 'false');
    this.fab.innerHTML = icon('zones');
    this.fab.addEventListener('click', (e) => { this._dismissTag(); this.show(e.detail === 0); });
    document.body.appendChild(this.fab);

    // what the pilot is doing for the viewer (following or looking for an animal, staying put), with a way to end it
    this.pill = document.createElement('div');
    this.pill.id = 'dk-pill';
    this.pill.setAttribute('role', 'status');
    this.pill.innerHTML = '<span></span><button type="button"></button>';
    [this.pillTxt, this.pillBtn] = this.pill.children;
    this.pillBtn.addEventListener('click', (e) => {
      const a = this.app;
      if (a.following || a.seeking) a.follow(0); else if (a.hovering) a.setHover(false); else this.tour = null;
      if (e.detail) this.pillBtn.blur();
      this.nextUI = 0; this.forceFull = true; this._pill();
    });
    document.body.appendChild(this.pill);

    // identify card, placed at the tap point
    this.tag = document.createElement('div');
    this.tag.id = 'dk-pick';
    this.tag.setAttribute('role', 'status');
    this.tag.setAttribute('aria-live', 'polite');
    this.tag.innerHTML = '<i class="dk-pr"></i><div class="dk-pb"></div>';
    this.tagBox = this.tag.lastChild;
    // a tap on the card dismisses it at once (left alone it fades by itself); the card is not part of the view,
    // so that tap neither names what is behind it nor opens the deck (see inUI in _bind)
    this.tagBox.addEventListener('click', (e) => {
      if (e.target.closest('button')) { this.app.follow(this.tagUid, this.tagName); this._pill(); }
      this._dismissTag();
    });
    document.body.appendChild(this.tag);

    this.toastEl = document.createElement('div');
    this.toastEl.id = 'dk-toast';
    this.toastEl.setAttribute('role', 'status');
    this.toastEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(this.toastEl);

    // the photo just taken, with what can be done with it
    this.photo = document.createElement('div');
    this.photo.id = 'dk-shot';
    this.photo.setAttribute('role', 'status');
    this.photo.innerHTML = `<img alt="The photo"><div><a class="dk-fol" data-save>Save</a><button type="button" class="dk-fol" data-send>Share</button></div><button type="button" class="dk-x" data-shut aria-label="Close the photo">${icon('close')}</button>`;
    this.photo.addEventListener('click', (e) => {
      if (e.target.closest('[data-shut]')) this._shutPhoto();
      else if (e.target.closest('[data-send]')) navigator.share({ files: [this.shot] }).catch(() => {}); // (closed by the viewer: nothing to do)
    });
    document.body.appendChild(this.photo);

    this.fade = document.createElement('div');
    this.fade.id = 'dk-fade';
    this.fade.innerHTML = '<div class="dk-fz" role="status"><b></b><small></small><span class="dk-fbar"><i></i></span></div>';
    [this.fzName, this.fzSub, this.fzBar] = this.fade.querySelectorAll('b, small, i');
    document.body.appendChild(this.fade);

    // A note wrapped beside the open deck lifts the caption above it by its extra lines (CSS --dk-note-x).
    // Fires only when the note's box changes size (new text, resize).
    const note = document.getElementById('note');
    if (note && window.ResizeObserver) {
      new ResizeObserver(() => {
        const x = Math.max(0, Math.round(note.offsetHeight - parseFloat(getComputedStyle(note).lineHeight))) + 'px';
        if (x !== this.noteX) { this.noteX = x; document.documentElement.style.setProperty('--dk-note-x', x); }
      }).observe(note);
    }

    const $ = (id) => deck.querySelector('#dk-' + id);
    const ids = ['zone', 'sub', 'prog', 'next', 'tonext', 'dive', 'dist', 'species', 'tape', 'hor', 'hdg', 'card', 'pitch',
      'watchrow', 'watch', 'hh', 'mh', 'clock', 'todg', 'tod', 'wxg', 'wx', 'smk', 'dmk', 'depth', 'dzone', 'seabed', 'alt', 'vs',
      'sonar', 'rangev', 'ncont', 'temp', 'vis', 'light', 'lightv', 'lamp', 'lampv', 'lampled', 'cura', 'curv', 'curd',
      'pause', 'needle', 'setm', 'spd', 'kn', 'paused', 'lampq', 'snd', 'full', 'logn', 'loglist', 'qnote', 'sharest', 'shareurl',
      'fps', 'res', 'tier', 'cost', 'gpu', 'seed', 'tg-wake', 'tg-sound', 'vol', 'volv', 'volrow',
      'ess', 'ezone', 'enext', 'eto', 'eprog', 'epause', 'esnd', 'efull', 'znow', 'znext', 'back', 'backto', 'estay', 'mlogn', 'mspd'];
    this.R = {};
    for (const id of ids) this.R[id.replace('-', '_')] = $(id);
    this.sheets = {};
    for (const el of deck.querySelectorAll('.dk-sheet')) this.sheets[el.id.slice(6)] = el;
    this.menuBtns = deck.querySelectorAll('[data-sheet][aria-expanded]');   // the bar's and the cockpit menu's
    this.togs = deck.querySelectorAll('[data-tog]');
    this.lampBtns = deck.querySelectorAll('[data-lamp]');
    this.camBtns = deck.querySelectorAll('[data-cam]');
    this.lookBtns = deck.querySelectorAll('[data-look]');
    this.qBtns = deck.querySelectorAll('[data-q]');
    this.timeBtns = deck.querySelectorAll('[data-time]');
    this.wxBtns = deck.querySelectorAll('[data-weather]');
    this.zoneBtns = deck.querySelectorAll('[data-zone]');
    this.modeBtns = deck.querySelectorAll('[data-dmode]');
    this.picker = new Picker($('picker'), this.app.zones, { zone: (k, tile) => this._zone(k, tile), animal: (a) => this._dive(a.zone, a), tour: (id) => this.startTour(id) });
    this.coll = $('coll'); this.diveLog = $('divelog');
    this.ltabBtns = deck.querySelectorAll('[data-ltab]');
    this.coll.addEventListener('toggle', (e) => { if (e.target.open) this._fillZone(e.target); }, true); // (does not bubble)
    this.instTop = deck.querySelectorAll('.dk-nav, .dk-compass, .dk-time');
    this.instBar = deck.querySelectorAll('.dk-helm, .dk-quick, .dk-menu');
    this.leftPanels = deck.querySelectorAll('.dk-depth');
    this.rightPanels = deck.querySelectorAll('.dk-sonar, .dk-env');
    this.instTog = deck.querySelector('[data-tog="inst"]');
    this.pinTog = deck.querySelector('[data-tog="pin"]');
    this.glyph = { tod: '', wx: '', pause: null, lamp: '', snd: null, full: null };
  }

  // Essentials bar or instrument cockpit (remembered). Only the visible level is refreshed and measured.
  setInstruments(on, kb) {
    on = !!on;
    if (on === this.inst) return;
    const hadFocus = this.deck.contains(document.activeElement) && !document.activeElement.closest('.dk-sheet');
    this.inst = on;
    store.set(MODE_KEY, on ? 'instruments' : 'simple');
    this._applyMode();
    // the focused button has just been hidden: carry keyboard focus to the same place in the other level
    if (hadFocus && kb) this._focusFirst();
    else if (hadFocus) document.activeElement.blur();
  }
  _applyMode() {
    const on = this.inst;
    flag(this.deck, 'inst', on);
    flag(document.body, 'dk-inst', on);
    this.topPanels = on ? this.instTop : [];
    this.barPanels = on ? this.instBar : [this.R.ess];
    pressed(this.instTog, on);
    this.sizeDirty = true; this.nextUI = 0; this.forceFull = true; this.zoneKey = null;
    for (const k in this.glyph) this.glyph[k] = k === 'tod' || k === 'wx' || k === 'lamp' ? '' : null;
  }
  _focusFirst() {
    const b = this.deck.querySelector(this.inst ? '#dk-pause' : '#dk-epause');
    if (b) b.focus();
  }

  _bind() {
    const deck = this.deck;
    const inUI = (t) => !!(t && t.closest && t.closest('.dk-p, .dk-sheet, #dk-toast, #dk-fade, #dk-fab, #dk-pill, #dk-shot, #dk-pick .dk-pb'));
    // A tap on the view (not on the deck) names the animal or object under it, or, on open water, toggles the deck.
    // An open sheet is closed first either way. Pointer events cover mouse, touch and pen.
    // Drag to look: a press on the view that travels beyond the tap threshold turns the view instead (one finger or the
    // primary mouse button; app.lookMode 'off' leaves it doing nothing), and is never a tap. A second finger cancels
    // it (pinches are the browser's: the canvas has touch-action: pinch-zoom, index.html). While the view is turned
    // away, a double tap brings it back, so a tap's own action waits DBL_MS for a second tap then.
    let down = null, lastTap = null;
    const tapAct = (x, y) => {
      if (this.open && this.sheet) { this.closeSheet(false); this.poke(); return; }
      if (this.app.identifyOn && this._identify(x, y)) { this.poke(); return; }
      this._dismissTag();
      this.toggle(false);
    };
    addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button > 0) {
        if (down && down.drag) this.app.lookEnd(e.timeStamp, true);
        down = null; return;
      }
      if (inUI(e.target)) { down = null; this.poke(); return; }
      down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, drag: false, moved: false, lx: 0, ly: 0 };
    }, { passive: true });
    addEventListener('pointermove', (e) => {
      const d = down;
      if (!d || e.pointerId !== d.id || d.moved && !d.drag) return;
      if (!d.drag) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) <= TAP_PX) return;
        d.moved = true;                       // no longer a tap, whatever happens next
        if (!this.app.lookStart || !this.app.lookStart()) return;
        d.drag = true; d.lx = d.x; d.ly = d.y; // (the travel so far counts: the view catches up under the finger)
        if (this.hint.classList.contains('on')) this.hint.classList.remove('on');
      }
      this.app.lookMove(e.clientX - d.lx, e.clientY - d.ly, e.timeStamp, e.clientX, e.clientY);
      d.lx = e.clientX; d.ly = e.clientY;
    }, { passive: true });
    addEventListener('pointerup', (e) => {
      const d = down; down = null;
      if (!d || e.pointerId !== d.id) return;
      if (d.drag) { this.app.lookEnd(e.timeStamp); return; }
      if (d.moved || inUI(e.target)) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_PX || performance.now() - d.t > 800) return;
      const now = performance.now(), x = e.clientX, y = e.clientY, look = this.app.look;
      if (lastTap && now - lastTap.t < DBL_MS && Math.hypot(x - lastTap.x, y - lastTap.y) < 40) {
        // a double tap: with the view turned away it looks ahead again (the first tap's action is dropped)
        if (lastTap.timer) { clearTimeout(lastTap.timer); lastTap = null; this.app.lookRecentre(); return; }
        lastTap = null;
      }
      if (look && look.active) {
        lastTap = { t: now, x, y, timer: setTimeout(() => { lastTap = null; tapAct(x, y); }, DBL_MS) };
        return;
      }
      lastTap = { t: now, x, y, timer: 0 };
      tapAct(x, y);
    }, { passive: true });
    addEventListener('pointercancel', (e) => {
      if (down && down.drag && e.pointerId === down.id) this.app.lookEnd(e.timeStamp, true);
      down = null;
    }, { passive: true });
    // Wheel or trackpad scrolling, pointer movement and scrolling inside the deck (e.g. reading a sheet) are use
    // too, so the deck does not auto-hide under the reader. Throttled: pointermove fires at the display rate.
    const nudge = (e) => { if (e.timeStamp - this.nudgeT > 250) { this.nudgeT = e.timeStamp; this.poke(); } };
    deck.addEventListener('wheel', nudge, { passive: true });
    deck.addEventListener('pointermove', nudge, { passive: true });
    deck.addEventListener('scroll', nudge, { passive: true, capture: true });   // scroll does not bubble

    deck.addEventListener('click', (e) => this._onClick(e));
    this.toastEl.addEventListener('click', () => { this.show(false); this.openSheet('log', null, false); });
    this.R.vol.addEventListener('input', () => {
      const v = +this.R.vol.value;
      this.app.setSoundVolume(v / 100);
      txt(this.R.volv, v + '%');
      this.poke();
    });

    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (this.sheet) this.closeSheet(true);
        else if (this.open) this.hide();
        return;
      }
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      // M opens the deck; pressed again on the essentials bar it brings up the instruments, and on those it closes
      if (e.key === 'm' || e.key === 'M') {
        if (this.open && !this.inst) { this.setInstruments(true, true); this.poke(); } else this.toggle(true);
        return;
      }
      if (e.key === 'g' || e.key === 'G') {
        if (!this.open) { this.setInstruments(true, true); this.show(true); } else { this.setInstruments(!this.inst, true); this.poke(); }
        return;
      }
      if (e.key === 'Tab' && !this.open) { e.preventDefault(); this.show(true); return; }
      // shortcuts (main.js, which runs first) may have changed a setting: show it at the next update
      if (this.open) { this.poke(); this.nextUI = 0; this.forceFull = true; }
    });
    addEventListener('mousemove', () => { this.lastMove = performance.now(); }, { passive: true }); // (the cursor is back: so is the button)
    addEventListener('popstate', () => this._popped());
    addEventListener('resize', () => { this.sizeDirty = true; });
    document.addEventListener('fullscreenchange', () => { this.nextUI = 0; this.forceFull = true; });
  }

  // Reads layout (on open, resize and depth-zone label changes only): the top row and bottom bar heights
  // position the sheets, the toast and the lifted caption (CSS --dk-top-m / --dk-bar-m). The caption and note
  // also get the free span left by the side panels that reach down to them, and a type size cap for it:
  // without a sheet --dk-cap-x / -w / -fs (centred on the view while that leaves the widest word room, else
  // centred in the span), with one open --dk-cap-xs / -ws / -fss (between the depth gauge and the sheet).
  _measure() {
    const H = this.deck.clientHeight || innerHeight, W = this.deck.clientWidth || innerWidth;
    let top = 0, bar = H;
    for (const el of this.topPanels) top = Math.max(top, el.offsetTop + el.offsetHeight);
    for (const el of this.barPanels) bar = Math.min(bar, el.offsetTop);
    if (!this.topPanels.length) {    // essentials: nothing on top, so sheets may reach the deck's top padding
      const cs = getComputedStyle(this.deck);
      top = Math.max(0, parseFloat(cs.paddingTop) - (parseFloat(cs.rowGap) || 0));
    }
    const rs = document.documentElement.style;
    const put = (k, v) => { const s = Math.round(v) + 'px'; if (this.mv[k] !== s) { this.mv[k] = s; rs.setProperty(k, s); } };
    put('--dk-top-m', top); put('--dk-bar-m', H - bar);
    // caption band (index.html): bottom at 9vh lifted to clear the bar, up to ~3 lines of clamp(18px, 2.6vw, 34px)
    const fs = Math.min(34, Math.max(18, 0.026 * W));
    const band = H - 0.09 * H - Math.max(0, H - bar + 6 - 0.045 * H) - 3.2 * fs, M = 10;
    const reach = (el) => el.offsetHeight > 0 && el.offsetTop + el.offsetHeight > band;
    let L = M, R = W - M;
    for (const el of this.leftPanels) if (reach(el)) L = Math.max(L, el.offsetLeft + el.offsetWidth + M);
    for (const el of this.rightPanels) if (reach(el)) R = Math.min(R, el.offsetLeft - M);
    const Rs = Math.min(R, this.sheets.log.offsetLeft - M);    // sheets share one position (fixed: viewport x)
    let x = W / 2, w = 2 * Math.min(W / 2 - L, R - W / 2);
    if (w < CAP_EM * fs) { x = (L + R) / 2; w = R - L; }
    const ws = Rs - L;
    put('--dk-cap-x', x); put('--dk-cap-w', Math.max(0, w)); put('--dk-cap-fs', Math.max(0, w) / CAP_EM);
    put('--dk-cap-xs', (L + Rs) / 2); put('--dk-cap-ws', Math.max(0, ws)); put('--dk-cap-fss', Math.max(0, ws) / CAP_EM);
    this.capOff = w < CAP_EM * CAP_MIN_FS; this.capOffS = ws < CAP_EM * CAP_MIN_FS;
    flag(document.body, 'dk-cap-off', this.capOff);
    flag(document.body, 'dk-cap-off-s', this.capOffS);
  }
  // True while the open deck hides the zone caption and notes (no room for them): they come up as toasts.
  _capHidden() { return (this.inst && this.narrow.matches) || (this.sheet ? this.capOffS : this.capOff); }

  // ---------- open / close ----------
  poke() { this.lastPoke = performance.now(); }
  toggle(kb) { if (this.open) this.hide(); else this.show(kb); }
  show(kb) {
    if (this.open) return;
    this.open = true; this.everOpened = true;
    this.deck.inert = false;
    this.deck.classList.add('open');
    document.body.classList.add('deck-open');
    this.fab.setAttribute('aria-expanded', 'true');
    this.hint.classList.remove('on');
    this.sizeDirty = true; this.nextUI = 0; this.forceFull = true; this.zoneKey = null;
    this.poke();
    if (kb) this._focusFirst();
  }
  hide() {
    if (!this.open) return;
    this.closeSheet(false);
    this.open = false;
    if (this.deck.contains(document.activeElement)) document.activeElement.blur();
    this.deck.classList.remove('open');
    document.body.classList.remove('deck-open');
    this.fab.setAttribute('aria-expanded', 'false');
    this.deck.inert = true;
  }
  openSheet(name, opener, kb) {
    const el = this.sheets[name];
    if (!el) return;
    if (this.sheet === name) { this.closeSheet(kb); return; }
    this.closeSheet(false);
    this.sheet = name; this.sheetOpener = opener;
    el.classList.add('on');
    this.toastEl.classList.remove('on');
    this.deck.classList.add('sheet-open');
    document.body.classList.add('dk-sheet-open');
    for (const b of this.menuBtns) b.setAttribute('aria-expanded', b.dataset.sheet === name ? 'true' : 'false');
    if (name === 'log') { this.logDirty = true; this._renderLog(); }
    if (name === 'zones') {
      this._arm(null);
      this.picker.loadThumbs();   // first opening: fetch the zone pictures (a tile without one keeps its gradient)
      this.picker.counts();
      this.picker.input.value = ''; this.picker.mood = ''; this.picker.filter();
      this._refreshSheet(this._info());               // mark the current zone now
      el.querySelector('.dk-sh-b').scrollTop = 0;         // (search and moods come first)
    }
    this.nextUI = 0; this.forceFull = true;
    this.poke();
    if (kb) { const f = el.querySelector('.dk-sh-b button'); if (f) f.focus(); }
  }
  closeSheet(restoreFocus) {
    if (!this.sheet) return;
    const el = this.sheets[this.sheet];
    el.classList.remove('on');
    this.deck.classList.remove('sheet-open');
    document.body.classList.remove('dk-sheet-open');
    for (const b of this.menuBtns) b.setAttribute('aria-expanded', 'false');
    if (el.contains(document.activeElement)) {
      if (restoreFocus && this.sheetOpener) this.sheetOpener.focus(); else document.activeElement.blur();
    }
    this.sheet = null; this.sheetOpener = null;
  }

  // ---------- controls ----------
  _onClick(e) {
    const b = e.target.closest('button');
    if (!b || !this.deck.contains(b)) return;
    const a = this.app, kb = e.detail === 0, ds = b.dataset;
    this.poke();
    if (!kb) b.blur();               // pointer use: keep Space for pause, not for re-pressing this button
    if (ds.sheet) this.openSheet(ds.sheet, b, kb);
    else if ('close' in ds) this.closeSheet(true);
    else if (ds.go) this._dive(ds.go);
    else if (ds.then) this._then(ds.then);
    else if (ds.dmode) a.setMode(ds.dmode);
    else if (ds.ltab) { this.ltab = ds.ltab; this.logDirty = true; this._renderLog(); this.coll.parentNode.scrollTop = 0; }
    else if (ds.find) { const z = b.closest('details').dataset.cz; this._dive(z, { zone: z, key: ds.find, name: ds.name, night: ds.night === '1' }); }
    else if ('clear' in ds) {
      if (b.dataset.clear === 'sure') { collection.clear(); a.found.clear(); this.logDirty = true; this._renderLog(); }
      else { b.dataset.clear = 'sure'; b.textContent = 'Tap again to forget every species'; }
    }
    else if (ds.time) a.setTime(ds.time);
    else if (ds.weather) a.setWeather(ds.weather);
    else if (ds.lamp) a.setLamp(ds.lamp);
    else if (ds.cam) a.setCuriosity(ds.cam === '1' ? 1 : 0);
    else if (ds.look) a.setLookMode(ds.look);
    else if (ds.q) { if (ds.q !== a.quality) this._reload(() => a.setQuality(ds.q)); }
    else if (ds.tog) this._toggle(ds.tog, kb);
    else if (ds.act) {
      switch (ds.act) {     // shared by the essentials bar, the cockpit and the sheets
        case 'next': this.nextZone(); this.closeSheet(false); break;
        case 'back': this.goBack(); break;
        case 'photo': this.takePhoto(); break;
        case 'stay': a.setHover(!a.hovering); this._pill(); break;
        case 'skiptime': a.skipTime(); break;
        case 'nextwx': a.nextWeather(); break;
        case 'pause': a.togglePause(); break;
        case 'slower': a.slower(); break;
        case 'faster': a.faster(); break;
        case 'sound': a.setSound(!a.soundOn); break;
        case 'full': a.toggleFullscreen(); break;
        case 'simple': this.setInstruments(false, kb); break;
        case 'speedtest': this._reload(() => a.speedTest()); break;
        case 'hide': this.hide(); return;
        default: break;
      }
    } else {
      switch (b.id) {
        case 'dk-lamp': case 'dk-lampq': a.setLamp(LAMP_NEXT[a.lampMode] || 'auto'); break;
        case 'dk-range': txt(this.R.rangev, this.sonar.cycleRange() + ' m'); break;
        case 'dk-share': this._share(); break;
        default: break;
      }
    }
    this.nextUI = 0; this.forceFull = true;                 // reflect the change at the next update
  }
  _toggle(k, kb) {
    const a = this.app;
    if (k === 'inst') this.setInstruments(!this.inst, kb);
    else if (k === 'pin') { this.pinned = !this.pinned; store.set('ocean.deck.pinned', this.pinned ? '1' : '0'); }
    else if (k === 'labels') a.toggleLabels();
    else if (k === 'captions') a.toggleCaptions();
    else if (k === 'stats') a.toggleStats();
    else if (k === 'wake') a.setWakeLock(!a.wakeLock);
    else if (k === 'sound') a.setSound(!a.soundOn);
    else if (k === 'saver') a.setSaver(!a.saver);
    else if (k === 'fast') a.setFast(!a.fast);
    else if (k === 'start') a.setStart(!a.startOn);
    else if (k === 'identify') { a.setIdentify(!a.identifyOn); if (!a.identifyOn) this._dismissTag(); }
    else if (k === 'alerts') {
      a.setAlerts(!a.alertsOn);
      if (!a.alertsOn) this.tq = this.tq.filter((q) => q.kind !== 'new' && q.kind !== 'rare');
    }
  }
  _arm(key) {
    this.armed = key;
    for (const z of this.zoneBtns) flag(z, 'armed', z.dataset.zone === key);
  }
  // The first tap on a zone offers "Dive now" and "Next stop"; a second tap dives.
  _zone(key) { if (this.armed !== key) this._arm(key); else this._dive(key); }
  // Dive into a zone, now. seek: an animal to find there ({ key, name, night }, hud/picker.js).
  _dive(key, seek = null) {
    const z = this.app.zones.find((q) => q.key === key);
    if (!z || this.busy || this.app.jumping) return;     // double tap while a jump runs
    this.tour = null;
    this._progress(0);
    this._rebuild(z.label, seek ? 'looking for: ' + seek.name : z.subtitle || '', (p) => this.app.jumpTo(key, p, undefined, seek)).then(() => this._arm(null));
  }
  // Make a zone the next stop: the dive glides into it when this stretch ends.
  _then(key) {
    const z = this.app.zones.find((q) => q.key === key), r = z && this.app.setNextZone(key);
    this._arm(null);
    if (!r) return;
    this.tour = null;
    const here = r.after === this.app.info().zoneKey, d = Math.round(r.metres / 50) * 50;
    this.closeSheet(false);
    this.tq.unshift({ kind: 'plan', name: z.label, fact: here ? `in about ${d} m` : `after ${this.app.zones.find((q) => q.key === r.after).label}` });
    this.toastUntil = 0;
  }
  // Back to where the last jump left from. Through the browser's history (each jump added an entry), so its own Back
  // button and this one stay in step: `popstate` does the work.
  goBack() { if (!this.busy && !this.app.jumping && this.app.histBack < 0) history.go(this.app.histBack); }
  _popped() {
    const a = this.app;
    if (this.busy || a.jumping) { a.histKeep(); return; }   // (mid-jump: not now; stay on the entry)
    if (!a.histTo((history.state && history.state.dive) || 0)) return;   // (Forward, or a place from before a reload)
    this.tour = null;
    const name = a.backTo;
    const z = a.zones.find((q) => q.label === name);
    this._progress(0);
    this._rebuild(name, z ? z.subtitle || '' : '', (p) => a.goBack(p));
  }
  // ---------- tours (hud/tours.js) ----------
  // app.info(), but on a tour what comes next is the tour's next stop
  _info() {
    const a = this.app, o = a.info();
    if (this.tour) {
      const T = this.tour, q = T.def.stops[T.i + 1], left = Math.max(0, Math.min(T.left, stopSecs(T.def, T.i)));
      if (q) o.nextZone = a.zones.find((z) => z.key === q.z).label;
      if (q) { o.nextIn = left; o.zoneProgress = 1 - left / stopSecs(T.def, T.i); }
    }
    return o;
  }
  // here: the dive has just begun at the first stop (the start screen, ?tour=)
  startTour(id, here = false) {
    const def = tourOf(id);
    if (!def || this.busy || this.app.jumping) return;
    this.app.follow(0); this.app.setHover(false);
    this.tour = { def, i: 0, left: 0, ev: 0, shown: 0 };
    if (here) this._arrive(); else this._stop(0);
  }
  _arrive() {
    const T = this.tour, st = T.def.stops[T.i];
    T.left = stopSecs(T.def, T.i); T.ev = st.event ? 30 : 0; T.shown = performance.now();
  }
  _stop(i) {
    const T = this.tour, a = this.app, key = T.def.stops[i].z, z = a.zones.find((q) => q.key === key);
    T.i = i; T.left = 1e9;
    this._progress(0);
    this._rebuild(z.label, `${T.def.label} · stop ${i + 1} of ${T.def.stops.length}`, (p) => {
      if (stopTime(T.def, i)) a.setTime(stopTime(T.def, i));   // (under the cover)
      return a.jumpTo(key, p, undefined, null, T.def.stops[i].half);
    }).then(() => { if (this.tour === T) this._arrive(); });
  }
  _tourTick(dt) {
    const T = this.tour, a = this.app;
    if (!T || this.busy || a.jumping || a.paused || a.hovering || a.following || a.seeking) return;
    if (T.ev > 0 && (T.ev -= dt) <= 0) { if (a.inMoment) T.ev = 1; else a.stage(T.def.stops[T.i].event); } // (a scene is running: right after it)
    if ((T.left -= dt) > 0 || this.sheet || (a.inMoment && T.left > -30)) return; // (30 s of grace for a scene to end)
    if (T.i + 1 < T.def.stops.length) { this._stop(T.i + 1); return; }
    this.tour = null;
    this.tq.unshift({ kind: 'tour', name: T.def.label, fact: 'The dive goes on from here.' });
  }

  // ---------- photo ----------
  async takePhoto() {
    if (this.shooting || this.busy || !this.app.photo) return;
    this.shooting = true;
    this._shutPhoto();
    const zone = this.app.info().zoneKey;
    let blob = null;
    try { blob = await this.app.photo(); } catch (e) { console.error(e); }
    this.shooting = false;
    if (!blob) return;
    const d = new Date(), name = `boundless-blue-${zone}-${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}.jpg`;
    this.shot = new File([blob], name, { type: 'image/jpeg' });
    this.shotUrl = URL.createObjectURL(blob);
    const P = this.photo, save = P.querySelector('[data-save]');
    P.querySelector('img').src = this.shotUrl;
    save.href = this.shotUrl; save.download = name;
    let can = false;
    try { can = !!(navigator.canShare && navigator.canShare({ files: [this.shot] })); } catch (e) { can = false; }
    P.querySelector('[data-send]').hidden = !can;
    P.classList.add('on');
    this.photoT = setTimeout(() => this._shutPhoto(), 15000);
  }
  _shutPhoto() {
    clearTimeout(this.photoT);
    this.photo.classList.remove('on');
    if (this.photo.contains(document.activeElement)) document.activeElement.blur();
    const u = this.shotUrl; this.shotUrl = '';
    if (u) setTimeout(() => URL.revokeObjectURL(u), 60000); // (a download may still be reading it)
  }

  _pill() {
    const a = this.app, f = a.following, q = a.seeking, T = this.tour;
    const tour = T && !this.sheet && (this.open || performance.now() - T.shown < 9000) ? `${T.def.label} tour · stop ${T.i + 1} of ${T.def.stops.length}` : '';
    const t = f ? 'Following: ' + f : q ? 'Looking for: ' + q : a.hovering ? 'Staying here' : tour;
    if (t) { txt(this.pillTxt, t); txt(this.pillBtn, a.hovering && !f && !q ? 'Move on' : t === tour ? 'End tour' : 'Stop'); }
    flag(this.pill, 'on', !!t && !this.busy && !(this.sheet && this.narrow.matches)); // (a phone's sheet covers its place)
  }
  // Next zone (button and N key): skips ahead under the same cover as a zone jump, so the half-built
  // zone is never on screen.
  nextZone() {
    const a = this.app;
    if (this.busy || a.jumping) return;
    if (this.tour) { if (this.tour.i + 1 < this.tour.def.stops.length) { this._stop(this.tour.i + 1); return; } this.tour = null; }
    const name = a.info().nextZone, z = a.zones.find((q) => q.label === name);
    this._progress(0);
    this._rebuild(name, z ? z.subtitle || '' : '', (p) => a.nextZone(p));
  }
  // In-place zone change: fade to dark with the zone's name and a thin progress bar, let start(onProgress)
  // rebuild the world (it returns a promise), then fade back in. The deck closes under the cover unless pinned.
  async _rebuild(name, sub, start) {
    this.busy = true;
    txt(this.fzName, name); txt(this.fzSub, sub);
    this.fade.classList.add('on', 'jump');
    await new Promise((r) => setTimeout(r, this.reduced.matches ? 60 : 650));
    if (this.pinned) this.closeSheet(false); else this.hide();
    try { await start((f) => this._progress(f)); } catch (e) { console.error(e); }
    this._progress(1);
    await twoFrames();             // the new cast of animals spawns (and its shaders compile) under the cover
    this.busy = false;
    this.fade.classList.remove('on');
    setTimeout(() => { if (!this.busy) this.fade.classList.remove('jump'); }, 700);
  }
  _progress(f) { tf(this.fzBar, `scaleX(${Math.max(0, Math.min(1, f)).toFixed(3)})`); }

  // Tap to identify: name the animal or object under a tap in a small card there; it fades after a few seconds.
  // Returns false when the tap hit nothing (open water, bare seabed): the caller opens the deck instead.
  _identify(x, y) {
    let r = null;
    try { r = this.app.pick(x, y, false); } catch (e) { console.error(e); }
    if (!r) return false;
    const el = this.tag, box = this.tagBox, can = r.kind === 'animal' && r.uid;
    this.tagUid = r.uid; this.tagName = r.name;
    box.innerHTML = `<b>${esc(r.name)}</b>${r.fact ? `<small>${esc(r.fact)}</small>` : ''}<span class="dk-k">${Math.round(r.dist)} m away</span>`
      + (can ? `<button type="button" class="dk-fol">${icon('follow')}Follow</button>` : '');
    // above the tap point (below it near the top edge), kept inside the view
    const W = innerWidth, H = innerHeight, m = 10, w = box.offsetWidth, h = box.offsetHeight;
    const bx = Math.max(m, Math.min(x - w / 2, W - m - w));
    let by = y - h - 18;
    if (by < m) by = Math.max(m, Math.min(y + 18, H - m - h));
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    box.style.transform = `translate(${Math.round(bx - x)}px, ${Math.round(by - y)}px)`;
    el.classList.remove('cut');
    el.classList.add('on');
    clearTimeout(this.tagT);
    this.tagT = setTimeout(() => el.classList.remove('on'), PICK_MS + (can ? 2000 : 0));
    return true;
  }
  // the viewer tapped the identify card: hide it now, without the fade
  _dismissTag() {
    clearTimeout(this.tagT);
    this.tag.classList.add('cut');
    this.tag.classList.remove('on');
  }
  // fade to the loader colour, then let the app reload the page
  _reload(fn) {
    this.fade.classList.add('on');
    setTimeout(fn, this.reduced.matches ? 60 : 650);
  }
  async _share() {
    const url = this.app.shareUrl();
    let ok = false;
    try { await navigator.clipboard.writeText(url); ok = true; } catch (e) { ok = false; }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = url; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:0;top:0;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
    }
    txt(this.R.sharest, ok ? 'copied: paste it anywhere to share this dive' : 'copy it from the box below');
    flag(this.R.sharest, 'ok', ok);
    const box = this.R.shareurl;            // clipboard refused: show the link selected, ready to copy
    box.hidden = ok;
    if (!ok) { box.value = url; box.focus(); box.select(); }
    clearTimeout(this.shareT);
    this.shareT = setTimeout(() => { txt(this.R.sharest, 'same seed and starting zone'); flag(this.R.sharest, 'ok', false); }, ok ? 6000 : 20000);
  }

  // ---------- sightings, notes, toasts ----------
  // Toast queue entries: { kind: 'new' | 'rare' | 'note' | 'zone', name, fact }. New species may be merged
  // into one toast; the others show one at a time. Nothing shows while a sheet is open (they wait).
  _onNote(text) {
    if (!text) return;
    const t = this.app.info().diveTime;
    this.events.unshift({ name: text, t, ev: true });
    if (this.events.length > 24) this.events.pop();
    this.logDirty = true;
    // no room for the note beside the open deck (e.g. narrow portrait): it comes up as a toast instead
    if (this.open && this._capHidden() && this.app.captionsOn) this.tq.push({ kind: 'note', name: text, fact: '' });
  }
  _checkSightings() {
    const r = this.app.recent;
    if (!r || !r.length || r[0] === this.head) return;
    let i = 0;
    while (i < r.length && r[i] !== this.head) i++;
    const quiet = performance.now() - this.born < QUIET_MS;
    const alerts = this.app.alertsOn !== false;   // "New species alerts" off: logged, but no toast (rare ones too)
    for (let j = i - 1; j >= 0; j--) {      // oldest first
      const e = r[j], rare = !!(this.app.isRare && this.app.isRare(e.name));
      if (rare) this.rare.add(e.name);
      const fresh = this.app.found.has(e.name);  // (new to the collection; an old acquaintance only goes in the log)
      if (alerts && (rare || fresh && !quiet)) this.tq.push({ kind: rare ? 'rare' : 'new', name: e.name, fact: e.fact || '' });
      if (alerts && fresh) for (const k of collection.completes(e.name)) this.tq.push({ kind: 'mark', name: this.app.zones.find((z) => z.key === k).label, fact: 'Every species of this zone is in your collection.' });
    }
    if (this.tq.length > 10) this.tq.splice(0, this.tq.length - 10);
    this.head = r[0];
    this.logDirty = true;
    // round numbers of the collection (not the one it already stood at when the dive began)
    const n = collection.size, was = n - this.app.found.size, m = MARKS.filter((k) => k <= n && k > was).pop() || 0;
    if (alerts && m > (this.mark || 0)) { this.mark = m; this.tq.push({ kind: 'mark', name: `${m} species`, fact: `Your collection holds ${n} of the ${collection.total} species of this sea.` }); }
  }
  _toastTick(now) {
    if (now < this.toastUntil) return;
    if (this.toastEl.classList.contains('on')) { this.toastEl.classList.remove('on'); this.toastUntil = now + 700; return; }
    if (!this.tq.length || this.sheet) return;
    if (!this.open && !this.app.captionsOn) { this.tq.length = 0; return; }
    let i = 0;
    while (i < this.tq.length && this.tq[i].kind === 'new') i++;
    let html;
    if (i < this.tq.length) {
      const q = this.tq.splice(i, 1)[0];
      html = this._toastHTML(q.kind, q.kind === 'rare' ? 'Rare encounter' : q.kind === 'zone' ? 'Entering' : q.kind === 'plan' ? 'Next stop' : q.kind === 'tour' ? 'Tour complete' : q.kind === 'mark' ? 'Collection' : 'Dive log', q.name, q.fact);
    } else if (this.tq.length > 2) {
      let names = '';
      for (let k = 0; k < Math.min(3, this.tq.length); k++) names += (k ? ' · ' : '') + this.tq[k].name;
      html = this._toastHTML('new', `${this.tq.length} new species`, names + (this.tq.length > 3 ? ' …' : ''), '', true);
      this.tq.length = 0;
    } else {
      const q = this.tq.shift();
      html = this._toastHTML('new', 'New in your collection', q.name, q.fact);
    }
    this.toastEl.innerHTML = html;
    this.toastEl.classList.add('on');
    this.toastUntil = now + TOAST_MS;
  }
  _toastHTML(kind, title, name, fact, multi = false) {
    const f = fact.length > 120 ? fact.slice(0, 117).replace(/\s+\S*$/, '') + '…' : fact;
    const ic = { rare: 'star', new: 'fish', note: 'log', zone: 'zones', plan: 'nextzone', tour: 'route', mark: 'book' }[kind] || 'fish';
    const head = kind === 'new' || kind === 'rare' ? `${title} · ${collection.size} of ${collection.total}` : title;
    return `<span class="dk-tic ${kind}">${icon(ic)}</span><span class="dk-tb${multi ? ' multi' : ''}"><span class="dk-k">${esc(head)}</span>`
      + `<b>${esc(name)}</b>${f ? `<small>${esc(f)}</small>` : ''}</span>`;
  }
  _renderLog() {
    if (!this.logDirty) return;
    this.logDirty = false;
    const coll = this.ltab === 'all';
    this.coll.hidden = !coll; this.diveLog.hidden = coll;
    for (const b of this.ltabBtns) pressed(b, b.dataset.ltab === this.ltab);
    if (coll) { this._renderColl(); return; }
    const a = this.app, items = [];
    for (const e of a.recent || []) items.push(e);
    for (const e of this.events) items.push(e);
    items.sort((p, q) => q.t - p.t);
    txt(this.R.logn, String(a.sightings ? a.sightings.size : 0));
    if (!items.length) { this.R.loglist.innerHTML = '<li class="dk-empty">Nothing logged yet. Species are logged when they swim within about 45 m.</li>'; return; }
    let h = '';
    for (const e of items) {
      if (e.ev) { h += `<li class="dk-li ev"><span class="dk-lt">${hms(e.t)}</span><i>${esc(e.name)}</i></li>`; continue; }
      const s = a.sightings && a.sightings.get(e.name), c = s && s.count > 1 ? `<small class="dk-lc">×${s.count}</small>` : '';
      h += `<li class="dk-li${this.rare.has(e.name) ? ' rare' : ''}"><span class="dk-lt">${hms(e.t)}</span><b>${esc(e.name)}</b>${c}`
        + `${e.fact ? `<p>${esc(e.fact)}</p>` : ''}</li>`;
    }
    this.R.loglist.innerHTML = h;
  }

  // The collection: one row per zone with how much of its life has been seen; open, it lists the animals, the unseen
  // ones with a button that goes to look for them. Redrawn only when a species was added; open rows stay open.
  _renderColl() {
    const n = collection.size, sig = n + '/' + collection.extras().length;
    if (this.collSig === sig && this.coll.firstChild) return;
    this.collSig = sig;
    const open = new Set([...this.coll.querySelectorAll('details[open]')].map((d) => d.dataset.cz));
    let h = `<div class="dk-logsum"><b>${n}</b><span> of ${collection.total} species, on all your dives</span></div><span class="dk-prog dk-cprog" aria-hidden="true"><i style="transform:scaleX(${(n / collection.total).toFixed(3)})"></i></span>`;
    for (const z of this.app.zones) {
      const [a, b] = collection.zone(z.key);
      if (b) h += `<details class="dk-cz${a === b ? ' all' : ''}" data-cz="${z.key}"><summary><span>${esc(z.label)}</span><small>${a} of ${b}</small><i style="transform:scaleX(${(a / b).toFixed(3)})"></i></summary><ul></ul></details>`;
    }
    const x = collection.extras();
    if (x.length) h += `<p class="dk-note">Also met: ${x.map(esc).join(', ')}.</p>`;
    if (n) h += '<button type="button" class="dk-clear" data-clear>Start a new collection</button>';
    this.coll.innerHTML = h;
    for (const d of this.coll.querySelectorAll('details')) if (open.has(d.dataset.cz)) { d.open = true; this._fillZone(d); }
  }
  _fillZone(d) {
    const L = collection.animals(d.dataset.cz).sort((p, q) => q.seen - p.seen || p.name.localeCompare(q.name));
    d.querySelector('ul').innerHTML = L.map((e) => e.seen ? `<li class="got">${icon('fish')}<b>${esc(e.name)}</b></li>`
      : `<li>${icon('fish')}<b>${esc(e.name)}</b><button type="button" data-find="${esc(e.key)}" data-name="${esc(e.name)}" data-night="${e.night ? 1 : 0}" aria-label="Find: ${esc(e.name)}">Find</button></li>`).join('');
  }

  // ---------- per frame ----------
  update(dt) {
    const now = performance.now();
    if (now >= this.nextSight) { this.nextSight = now + 1000; this._checkSightings(); if (this.sheet === 'log') this._renderLog(); }
    this._toastTick(now);
    this._tourTick(dt);
    if (now >= (this.nextPill || 0)) { this.nextPill = now + 300; this._pill(); }
    if (!this.open) { flag(this.fab, 'dim', now - Math.max(this.lastPoke, this.lastMove, this.born + 8000) > 12000); return; }
    const idle = this.sheet ? IDLE_SHEET_MS : IDLE_MS;
    if (!this.pinned && now - this.lastPoke > idle && !this.deck.contains(document.activeElement)) { this.hide(); return; }
    if (now >= this.nextUI) {
      this.nextUI = now + UI_MS;
      this._refresh(this.forceFull);
      this.forceFull = false;
    }
    // layout reads after the refresh's writes: the panels' widths follow their readouts
    if (this.sizeDirty || this.measureDirty) {
      this.measureDirty = false; this._measure();
      if (this.sizeDirty) { this.sizeDirty = false; if (this.inst) { this.sonar.resize(); this.tape.resize(); } }
    }
    if (this.inst) {                 // the canvases neither draw nor fetch sonar contacts while hidden
      this.sonar.draw(now);
      this.tape.draw(now);
    }
    this.cost = this.cost * 0.97 + (performance.now() - now) * 0.03;
  }

  // The heading refreshes every 200 ms (the compass tape canvas eases between readings). Everything else is
  // split into five slices, one per refresh, so each reading updates once a second (like a dive computer)
  // and no frame pays for all of them: each DOM write costs style/layout time. A control action forces a
  // full refresh at once.
  _refresh(full) {
    const a = this.app, R = this.R;
    const sl = full ? -1 : (this.slice = (this.slice + 1) % 5);
    this._buttons(!!a.paused);
    // essentials bar: the button states at 5 Hz, but the readings (app.info) only once a second, for the status
    // line and the open sheet
    if (!this.inst && sl > 0) return;
    const o = this.last = this._info();
    if (o.zoneKey !== this.zoneKey) {   // the open deck may leave no room for the zone caption: say it here
      if (this.zoneKey && this._capHidden() && a.captionsOn) this.tq.push({ kind: 'zone', name: o.zone, fact: o.subtitle });
      this.zoneKey = o.zoneKey;
    }
    if (!this.inst) {
      txt(R.ezone, o.zone);
      txt(R.enext, o.nextZone);
      txt(R.eto, this._toNext(o, false));
      tf(R.eprog, `scaleX(${o.zoneProgress.toFixed(3)})`);
      if (this.sheet) this._refreshSheet(o);
      return;
    }
    const h = o.heading, d = o.depth;
    this.tape.set(h);                // the tape eases toward this on its own canvas
    txt(R.hdg, pad3(Math.round(h) % 360) + '°');
    txt(R.card, CARD[Math.round(h / 22.5) % 16]);

    if (sl <= 0) { // navigation
      txt(R.zone, o.zone); txt(R.sub, o.subtitle);
      tf(R.prog, `scaleX(${o.zoneProgress.toFixed(3)})`);
      txt(R.next, o.nextZone);
      txt(R.tonext, this._toNext(o, true));
      txt(R.dive, hms(o.diveTime));
      txt(R.dist, o.distanceKm.toFixed(2) + ' km');
      txt(R.species, String(o.species));
    }
    if (sl < 0 || sl === 1) { // watching, time and weather
      flag(R.watchrow, 'on', !!o.watching);
      if (o.watching) txt(R.watch, o.watching);
      const ch = o.clockHours, hh = Math.floor(ch), mm = Math.floor((ch - hh) * 60);
      txt(R.clock, pad2(hh) + ':' + pad2(mm));
      tf(R.hh, `rotate(${Math.round((ch % 12) * 30)}deg)`);
      tf(R.mh, `rotate(${mm * 6}deg)`);
      const tg = o.night >= 0.5 ? 'moon' : (o.timeLabel === 'dawn' ? 'dawn' : o.timeLabel === 'dusk' ? 'dusk' : 'sun');
      if (tg !== this.glyph.tod) { this.glyph.tod = tg; R.todg.innerHTML = icon(tg); }
      txt(R.tod, o.timeLabel);
      const wk = o.weatherKey || 'clear';
      if (wk !== this.glyph.wx) { this.glyph.wx = wk; R.wxg.innerHTML = icon(wk); }
      txt(R.wx, WEATHER_INFO[wk] || o.weather);
    }
    if (sl < 0 || sl === 2) { // depth, seabed, altitude, vertical speed
      tf(R.dmk, `translateY(${(depthFrac(d) * 100).toFixed(1)}%)`);
      txt(R.depth, (d >= 100 ? Math.round(d) : d.toFixed(1)) + ' m');
      let zi = 0; while (d >= DEPTH_ZONES[zi].to) zi++;
      if (R.dzone.__v !== DEPTH_ZONES[zi].name) { R.dzone.className = 'dk-dzone ' + DEPTH_ZONES[zi].cls; this.measureDirty = true; }
      txt(R.dzone, DEPTH_ZONES[zi].name);
      if (o.seabed != null) { tf(R.smk, `translateY(${(depthFrac(o.seabed) * 100).toFixed(1)}%)`); flag(R.smk, 'on', true); } else flag(R.smk, 'on', false);
      txt(R.seabed, o.seabed != null ? (o.seabed >= 100 ? Math.round(o.seabed) : o.seabed.toFixed(1)) + ' m' : 'open water');
      txt(R.alt, o.altitude != null ? o.altitude.toFixed(1) + ' m' : '—');
      // V/S from the camera's physical depth: the instrument depth d also carries the deep zones' nominal
      // offset (app.depthOffsets), which blends in over a zone cross-fade and would read as ~100 m/s.
      const cd = o.camDepth;
      if (this.dPrev !== null && o.diveTime > this.tPrev + 0.05) {
        const vz = (cd - this.dPrev) / (o.diveTime - this.tPrev);
        this.vs += (vz - this.vs) * 0.6;
      } else if (o.paused) this.vs = 0;
      if (o.diveTime !== this.tPrev) { this.dPrev = cd; this.tPrev = o.diveTime; }
      const vs = this.vs, av = Math.abs(vs);
      txt(R.vs, av < 0.05 ? 'level' : (vs > 0 ? '▼ ' : '▲ ') + (av >= 10 ? Math.round(av) : av.toFixed(1)) + ' m/s');
    }
    if (sl < 0 || sl === 3) { // environment
      txt(R.temp, o.tempC.toFixed(1) + '°C');
      txt(R.vis, o.visibility >= 79.5 ? '80+ m' : Math.round(o.visibility) + ' m');
      tf(R.light, `scaleX(${Math.max(0.02, Math.min(1, o.light)).toFixed(2)})`);
      txt(R.lightv, Math.round(o.light * 100) + '%');
      const lm = a.lampMode;
      txt(R.lampv, lm === 'auto' ? (o.lamps ? 'AUTO · ON' : 'AUTO · OFF') : lm.toUpperCase());
      flag(R.lampled, 'on', !!o.lamps);
      tf(R.cura, `rotate(${Math.round(o.currentDir - h)}deg)`);
      txt(R.curv, o.currentKnots.toFixed(1) + ' kn');
      txt(R.curd, 'set ' + pad3(Math.round(o.currentDir) % 360) + '°');
    }
    if (sl < 0 || sl === 4) { // helm: speed, pause state, pitch; and the open sheet
      const v = o.speed;
      tf(R.needle, `rotate(${speedAngle(v)}deg)`);
      tf(R.setm, `rotate(${speedAngle(o.speedSetting)}deg)`);
      txt(R.spd, v.toFixed(1));
      txt(R.kn, o.speedKnots.toFixed(1) + ' kn · set ' + (o.speedSetting * 1.94384).toFixed(1));   // both in knots
      flag(R.paused, 'on', o.paused);
      const p = Math.round(o.pitch);
      txt(R.pitch, (p > 0 ? '+' : p < 0 ? '−' : '±') + Math.abs(p) + '°');
      tf(R.hor, `translateY(${Math.max(-13, Math.min(13, o.pitch * 0.55)).toFixed(0)}px)`);
      txt(R.ncont, String(this.sonar.count));
      if (this.sheet) this._refreshSheet(o);
    }
  }
  // "760 m · 4 min" (cockpit) or "in 760 m" (essentials bar)
  _toNext(o, eta) {
    if (this.tour && this.tour.i + 1 < this.tour.def.stops.length) { const t = o.nextIn; return `${eta ? '' : 'in '}${t >= 90 ? Math.round(t / 60) + ' min' : Math.round(t / 5) * 5 + ' s'}`; }
    const m = o.metresToNext, d = m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m / 10) * 10 + ' m';
    if (!eta) return 'in ' + d;
    const t = o.speed > 0.2 ? m / o.speed : 0;
    return d + (t ? ` · ${t >= 90 ? Math.round(t / 60) + ' min' : Math.round(t) + ' s'}` : '');
  }
  // Button states in the visible level: the state shows in the icon and label (paused: Play; muted: dimmed;
  // fullscreen pressed; lamps on: amber). Cached, so a refresh without changes writes nothing.
  _buttons(paused) {
    const a = this.app, R = this.R, g = this.glyph, inst = this.inst;
    const pz = inst ? R.pause : R.epause, sn = inst ? R.snd : R.esnd, fu = inst ? R.full : R.efull;
    if (g.pause !== paused) {
      g.pause = paused;
      pz.innerHTML = icon(paused ? 'play' : 'pause') + `<span>${paused ? 'Play' : 'Pause'}</span>`;
      pz.setAttribute('aria-label', paused ? 'Play' : 'Pause');
    }
    const snd = !!a.soundOn;
    if (g.snd !== snd) {
      g.snd = snd;
      sn.innerHTML = icon(snd ? 'sound' : 'mute') + `<span>${snd ? 'Sound' : 'Muted'}</span>`;
      flag(sn, 'off', !snd);
      sn.setAttribute('aria-label', snd ? 'Sound on. Tap to mute' : 'Muted. Tap to turn sound on');
    }
    const fs = !!a.fullscreen;
    if (g.full !== fs) {
      g.full = fs;
      fu.innerHTML = icon(fs ? 'exitfull' : 'full') + '<span>Fullscreen</span>';
      pressed(fu, fs);
    }
    if (!inst) pressed(R.estay, a.hovering);
    if (inst) {
      const lm = a.lampMode;
      if (g.lamp !== lm) {
        g.lamp = lm;
        R.lampq.innerHTML = icon(lm === 'on' ? 'lamp' : lm === 'off' ? 'lampoff' : 'lampauto') + `<span>Lamps ${lm}</span>`;
        R.lampq.className = 'dk-btn dk-mb ' + lm;
        R.lampq.setAttribute('aria-label', `Lamps: ${lm}. Tap to cycle auto, on and off`);
      }
    }
  }
  _refreshSheet(o) {
    const a = this.app, R = this.R;
    switch (this.sheet) {
      case 'zones':
        for (const z of this.zoneBtns) {
          const c = z.dataset.zone === o.zoneKey;
          flag(z, 'cur', c);
          if (c !== (z.getAttribute('aria-current') === 'true')) { if (c) z.setAttribute('aria-current', 'true'); else z.removeAttribute('aria-current'); }
        }
        txt(R.znow, o.zone);
        txt(R.znext, 'to ' + o.nextZone);
        R.back.hidden = !a.backTo; txt(R.backto, a.backTo ? 'to ' + a.backTo : '');
        break;
      case 'time': {
        const cur = o.timeLabel === 'midday' ? 'day' : o.timeLabel;
        for (const b of this.timeBtns) pressed(b, b.dataset.time === cur);
        break;
      }
      case 'weather': for (const b of this.wxBtns) pressed(b, b.dataset.weather === o.weatherKey); break;
      case 'log': break;
      case 'systems': {
        for (const b of this.togs) { const t = b.dataset.tog; pressed(b, t === 'inst' ? this.inst : t === 'pin' ? this.pinned : !!a[TOG_STATE[t]]); }
        txt(R.mlogn, String(o.species));
        txt(R.mspd, o.paused ? 'paused' : o.speedSetting.toFixed(1) + ' m/s');
        txt(R.tg_sound, !a.soundOn ? 'off' : a.soundActive ? 'on: ambient sea sounds' : 'waiting: browsers start sound on a tap or key');
        flag(R.tg_sound, 'ok', a.soundOn && a.soundActive);
        const vol = Math.round(a.soundVolume * 100);
        if (document.activeElement !== R.vol && +R.vol.value !== vol) R.vol.value = vol;
        txt(R.volv, vol + '%');
        flag(R.volrow, 'off', !a.soundOn);
        const supported = 'wakeLock' in navigator;
        // a stored refusal reads as off (app.wakeLock), but says why; tapping the switch retries
        txt(R.tg_wake, !supported ? 'not supported by this browser'
          : a.wakeLockError ? 'refused by the browser (low battery or settings): tap to retry'
          : !a.wakeLock ? 'off: the screen may dim'
          : a.wakeLockActive ? 'active: the screen stays on' : 'waiting: tap the view to activate');
        flag(R.tg_wake, 'ok', supported && a.wakeLock && a.wakeLockActive);
        for (const b of this.modeBtns) pressed(b, b.dataset.dmode === a.mode);
        for (const b of this.lampBtns) pressed(b, b.dataset.lamp === a.lampMode);
        for (const b of this.camBtns) pressed(b, (b.dataset.cam === '1') === (a.curiosity >= 0.5));
        for (const b of this.lookBtns) pressed(b, b.dataset.look === a.lookMode);
        for (const b of this.qBtns) pressed(b, b.dataset.q === a.quality);
        txt(R.qnote, `Running at ${o.tier} quality${a.quality === 'auto' ? ' (chosen for this device)' : ''}. Changing it reloads the dive.`);
        txt(R.fps, o.fps.toFixed(0));
        txt(R.res, Math.round(o.res * 100) + '%');
        txt(R.tier, o.tier);
        txt(R.cost, this.cost.toFixed(2) + ' ms');
        txt(R.gpu, o.gpu || 'unknown');
        txt(R.seed, String(o.seed));
        break;
      }
      default: break;
    }
  }
}
