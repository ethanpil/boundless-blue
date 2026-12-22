// The zone picker: pictures of every zone, with search (zones and animals), moods and favourites. Used by the start
// screen (src/start.js) and by the deck's Zones sheet (hud/markup.js, hud.js). Worker-safe data only: no 'three' import,
// so the start screen shows before the engine has loaded.
import { icon } from './icons.js';
import { ZONES } from '../zones/index.js';
import { BIOMES, BIOME_KEYS } from '../biomes.js';
import { ANIMALS } from './animals.js';
import { TOURS, tourMinutes } from './tours.js';
import { collection } from './collection.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Zone picker groups, in picker order. A zone whose key is not listed (a zone added later) is placed by its
// water temperature (below 0 °C: polar; up to 6 °C: the deep), else under "More zones" at the end.
export const ZONE_GROUPS = [
  { id: 'shallows', label: 'Shallows & shores', keys: ['seagrass', 'mangrove', 'tidepool', 'sandflat', 'otterkelp', 'biobay', 'jellylake'] },
  { id: 'reefs', label: 'Reefs & forests', keys: ['reef', 'softcoral', 'anemone', 'champagne', 'wall', 'kelp', 'sunkenforest'] },
  { id: 'open', label: 'Open water', keys: ['pelagic', 'sargassum', 'whaleshark', 'seamount', 'whalefall'] },
  { id: 'caves', label: 'Caves, wrecks & ruins', keys: ['cave', 'bluehole', 'wreck', 'ruins'] },
  { id: 'ice', label: 'Polar seas', keys: ['polar', 'iceedge'] },
  { id: 'deep', label: 'The deep', keys: ['coldcoral', 'vents', 'lostcity', 'abyss', 'deepplain', 'hadal'] },
  { id: 'more', label: 'More zones', keys: [] },
];
for (const z of ZONES) { const g = z.hud && ZONE_GROUPS.find((x) => x.id === z.hud); if (g) g.keys.push(z.key); } // zone packs (src/zones/)
export function zoneGroup(z) {
  for (const g of ZONE_GROUPS) if (g.keys.includes(z.key)) return g.id;
  return z.tempC < 0 ? 'ice' : z.tempC <= 6 ? 'deep' : 'more';
}

// What a viewer is in the mood for. A zone may be in several; a new zone needs a place in at least one.
export const MOODS = [
  { id: 'calm', label: 'Calm', keys: ['seagrass', 'sandflat', 'jellylake', 'softcoral', 'pelagic', 'sargassum', 'sunkenforest', 'mangrove', 'kelp', 'champagne', 'dolphinbay', 'butterflylagoon', 'pups'] },
  { id: 'big', label: 'Big animals', keys: ['whaleshark', 'pelagic', 'seamount', 'bluehole', 'whalefall', 'polar', 'iceedge', 'galapagos', 'otterkelp', 'bluechase', 'sardinerun', 'dolphinbay', 'mobulas'] },
  { id: 'colour', label: 'Colourful', keys: ['reef', 'softcoral', 'wall', 'anemone', 'champagne', 'ctpass', 'parrotreef', 'butterflylagoon', 'rockyreef', 'tidepool'] },
  { id: 'action', label: 'Action', keys: ['sardinerun', 'bluechase', 'whalefall', 'ctpass', 'squidrun', 'galapagos', 'dolphinbay', 'mobulas', 'parrotreef', 'pups', 'grouperpass'] },
  { id: 'dark', label: 'Dark & glowing', keys: ['biobay', 'blackwater', 'squidrun', 'abyss', 'vents', 'deepplain', 'hadal', 'brinepool', 'lostcity', 'coldcoral'] },
  { id: 'made', label: 'Wrecks & ruins', keys: ['wreck', 'ruins', 'rigreef', 'cave', 'lostcity'] },
  { id: 'ice', label: 'Ice', keys: ['polar', 'iceedge'] },
];

// the zones' water colours as sRGB hex (BIOMES holds them linear)
const hex = (c) => '#' + c.map((v) => {
  const x = Math.min(1, Math.max(0, v)), s = x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
  return Math.round(s * 255).toString(16).padStart(2, '0');
}).join('');
export const zoneList = () => BIOME_KEYS.map((k) => {
  const b = BIOMES[k];
  return { key: k, label: b.label, subtitle: b.subtitle, tempC: b.tempC, color: hex(b.up), deep: hex(b.deep) };
});

// ---------- favourites (kept on this device) ----------
const FAV = 'boundlessBlue.favs';
export const favs = {
  get() { try { return (localStorage.getItem(FAV) || '').split(',').filter((k) => BIOMES[k]); } catch (e) { return favs.mem || []; } },
  toggle(k) {
    const L = favs.get(), i = L.indexOf(k);
    if (i < 0) L.push(k); else L.splice(i, 1);
    favs.mem = L;
    try { localStorage.setItem(FAV, L.join(',')); } catch (e) { /* storage blocked: this visit only */ }
    return i < 0;
  },
};

// deck: tiles arm on the first tap and offer "Dive now" and "Next stop"; the start screen's tiles dive at once.
export function pickerHTML(zones, deck) {
  // Each tile carries a picture of its zone (thumbs/<key>.webp, made by tools/thumbs.cjs), requested when the picker
  // first shows (loadThumbs); the zone's water gradient shows until it loads and stays if there is no picture.
  const tile = (z) => `<div class="dk-zt" data-zone="${esc(z.key)}" style="--zc:${z.color};--zd:${z.deep}">`
    + `<img class="dk-zi" alt="" decoding="async" draggable="false" data-src="thumbs/${esc(z.key)}.webp">`
    + `<button type="button" class="dk-zb" data-zb="${esc(z.key)}"><b>${esc(z.label)}</b><small>${esc(z.subtitle || '')}</small><i class="dk-zn" hidden></i></button>`
    + `<button type="button" class="dk-fav" data-fav="${esc(z.key)}" aria-pressed="false" aria-label="Favourite: ${esc(z.label)}">${icon('heart')}</button>`
    + (deck ? `<div class="dk-zgo"><button type="button" data-go="${esc(z.key)}">Dive now</button><button type="button" data-then="${esc(z.key)}">Next stop</button></div>` : '')
    + '</div>';
  let h = `<div class="dk-find"><label class="dk-search">${icon('search')}<input type="search" placeholder="Find a zone or an animal" aria-label="Find a zone or an animal" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label>`
    + `<div class="dk-moods" role="group" aria-label="What are you in the mood for?"><button type="button" data-mood="" aria-pressed="true">All</button>`
    + `<button type="button" data-mood="fav" aria-pressed="false" hidden>${icon('heart')}Favourites</button>`
    + MOODS.map((m) => `<button type="button" data-mood="${m.id}" aria-pressed="false">${esc(m.label)}</button>`).join('') + '</div></div>'
    + '<div class="dk-animals" hidden></div><p class="dk-note dk-none" hidden>Nothing by that name. Try “turtle”, “shark” or “ice”.</p>';
  h += `<section class="dk-tours" aria-label="Tours"><h3 class="dk-grp dk-zh">Tours <small>sit back and be taken along</small></h3><div class="dk-tgrid">`
    + TOURS.map((t) => `<button type="button" class="dk-tr" data-tour="${t.id}"><img class="dk-zi" alt="" decoding="async" draggable="false" data-src="thumbs/${t.stops[0].z}.webp"><b>${esc(t.label)}</b><small>${esc(t.sub)}</small><i>${t.stops.length} stops · ${tourMinutes(t)} min</i></button>`).join('') + '</div></section>';
  for (const g of ZONE_GROUPS) {
    const zs = zones.filter((z) => zoneGroup(z) === g.id);
    if (zs.length) h += `<section class="dk-zsec" aria-label="${esc(g.label)}"><h3 class="dk-grp dk-zh">${esc(g.label)}</h3><div class="dk-zgrid">${zs.map(tile).join('')}</div></section>`;
  }
  return h;
}

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export class Picker {
  // root holds pickerHTML. on: { zone(key, tile), animal({ zone, key, name, night }), tour(id) }; tapping a favourite's heart,
  // a mood or typing is handled here.
  constructor(root, zones, on) {
    this.root = root; this.zones = zones; this.on = on; this.mood = ''; this.thumbs = false;
    this.tiles = [...root.querySelectorAll('.dk-zt')];
    this.secs = [...root.querySelectorAll('.dk-zsec')];
    this.moods = [...root.querySelectorAll('[data-mood]')];
    this.input = root.querySelector('.dk-search input');
    this.animals = root.querySelector('.dk-animals');
    this.none = root.querySelector('.dk-none');
    this.tours = root.querySelector('.dk-tours');
    this.label = Object.fromEntries(zones.map((z) => [z.key, z.label]));
    const mood = (k) => MOODS.filter((m) => m.keys.includes(k)).map((m) => m.label).join(' ');
    this.text = Object.fromEntries(zones.map((z) => [z.key, plain(`${z.label} ${z.subtitle || ''} ${mood(z.key)}`)]));
    this.input.addEventListener('input', () => this.filter());
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const d = b.dataset;
      if (d.fav) { favs.toggle(d.fav); this.filter(); }
      else if (d.mood !== undefined) { this.mood = this.mood === d.mood ? '' : d.mood; this.filter(); }
      else if (d.tour) this.on.tour(d.tour);
      else if (d.zb) this.on.zone(d.zb, b.parentNode);
      else if (d.az) this.on.animal({ zone: d.az, key: d.ak, name: d.an, night: d.nt === '1' });
    });
    this.filter(); this.counts();
  }
  loadThumbs() {
    if (this.thumbs) return;
    this.thumbs = true;
    for (const im of this.root.querySelectorAll('img.dk-zi')) {
      im.addEventListener('load', () => im.classList.add('ok'), { once: true });
      im.addEventListener('error', () => im.remove(), { once: true });
      im.src = im.dataset.src;
    }
  }
  // how much of each zone's life is in the collection (nothing before the first find there)
  counts() {
    for (const t of this.tiles) {
      const el = t.querySelector('.dk-zn'), [a, b] = collection.zone(t.dataset.zone);
      el.hidden = !a; el.textContent = `${a} of ${b} species seen`;
      el.classList.toggle('all', a === b);
    }
  }
  filter() {
    const F = favs.get(), words = plain(this.input.value.trim()).split(/\s+/).filter(Boolean);
    if (this.mood === 'fav' && !F.length) this.mood = '';
    const M = MOODS.find((m) => m.id === this.mood);
    let shown = 0;
    for (const t of this.tiles) {
      const k = t.dataset.zone, fav = F.includes(k);
      t.hidden = !((!M || M.keys.includes(k)) && (this.mood !== 'fav' || fav) && words.every((w) => this.text[k].includes(w)));
      shown += !t.hidden;
      t.querySelector('.dk-fav').setAttribute('aria-pressed', fav);
    }
    this.root.classList.toggle('dk-flat', !!(this.mood || words.length)); // (a filtered list is short: one grid, no groups)
    this.tours.hidden = !!(this.mood || words.length);
    for (const s of this.secs) s.hidden = !s.querySelector('.dk-zt:not([hidden])');
    for (const b of this.moods) {
      b.setAttribute('aria-pressed', b.dataset.mood === this.mood);
      if (b.dataset.mood === 'fav') b.hidden = !F.length;
    }
    // animals by name: each with the zones it lives in (of the chosen mood, if there is one)
    let h = '', n = 0;
    if (words.length && words.join('').length > 1) for (const [name, homes] of ANIMALS) {
      const p = plain(name);
      if (!words.every((w) => p.includes(w))) continue;
      const hs = homes.filter(([z]) => this.label[z] && (!M || M.keys.includes(z)));
      if (!hs.length) continue;
      h += `<div class="dk-an"><b>${icon('fish')}${esc(name)}</b><span>${hs.slice(0, 6).map(([z, key, nt]) =>
        `<button type="button" data-az="${z}" data-ak="${esc(key)}" data-an="${esc(name)}" data-nt="${nt ? 1 : 0}">${esc(this.label[z])}</button>`).join('')}</span></div>`;
      if (++n >= 12) break;
    }
    this.animals.innerHTML = h; this.animals.hidden = !h;
    this.none.hidden = !!(shown || h);
  }
}
