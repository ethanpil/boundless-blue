// The collection: every species this viewer has ever seen, kept on this device (localStorage), whatever the zone or the
// dive. The list it is measured against is ANIMALS (hud/animals.js): seen anywhere, an animal counts in every zone it
// lives in. Names that are not on that list (divers, the rare surprises) are kept as extras and not counted.
// No 'three' import: the start screen shows the progress of each zone before the engine has loaded.
import { ANIMALS } from './animals.js';

const KEY = 'boundlessBlue.seen';
const LISTED = new Map(ANIMALS.map(([n, homes]) => [n, homes]));
let seen = null; // name -> [day (since 1970), zone]

function read() {
  const m = new Map();
  try {
    const o = JSON.parse(localStorage.getItem(KEY));
    if (o && typeof o === 'object') for (const n of Object.keys(o)) if (Array.isArray(o[n])) m.set(n, o[n]);
  } catch (e) { /* storage blocked or damaged: start empty */ }
  return m;
}
const all = () => seen || (seen = read());

export const collection = {
  total: LISTED.size,
  has(name) { return all().has(name); },
  get size() { let n = 0; for (const k of all().keys()) if (LISTED.has(k)) n++; return n; },
  // Adds a species; true if it is new. Another tab may have added some since: the stored ones are merged first.
  add(name, zone) {
    if (all().has(name)) return false;
    for (const [k, v] of read()) if (!seen.has(k)) seen.set(k, v);
    const fresh = !seen.has(name);
    if (fresh) seen.set(name, [Math.floor(Date.now() / 864e5), zone]);
    try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(seen))); } catch (e) { /* this visit only */ }
    return fresh;
  },
  listed(name) { return LISTED.has(name); },
  // [seen, all] of a zone, and its animals: { name, key, night, seen }
  zone(key) { const L = byZone().get(key) || []; let n = 0; for (const a of L) if (all().has(a.name)) n++; return [n, L.length]; },
  animals(key) { return (byZone().get(key) || []).map((a) => ({ ...a, seen: all().has(a.name) })); },
  // zones that `name` has just completed
  completes(name) { return (LISTED.get(name) || []).map((h) => h[0]).filter((z) => { const [a, b] = collection.zone(z); return a === b; }); },
  extras() { return [...all().keys()].filter((n) => !LISTED.has(n)); },
  clear() { seen = new Map(); try { localStorage.removeItem(KEY); } catch (e) { /* same */ } },
};
let zones = null;
function byZone() {
  if (zones) return zones;
  zones = new Map();
  for (const [name, homes] of ANIMALS) for (const [z, key, night] of homes) {
    if (!zones.has(z)) zones.set(z, []);
    zones.get(z).push({ name, key, night: !!night });
  }
  return zones;
}
