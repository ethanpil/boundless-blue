// Service worker: a visited dive opens at once and works offline. FILES is written by tools/build.mjs.
// The page itself comes from the network when that answers within 4 s, so an update shows on the next visit; scripts
// carry their version in the address, so a stored one is never out of date; pictures are shown from the store and
// refreshed behind it.
const FILES = ["dist/start.js?v=57bd913e64","dist/main.js?v=9a4ecc0e95","dist/worker.js?v=a3069fbda5"];
const CODE = 'bb-code', MEDIA = 'bb-media', PAGE = './';

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CODE).then((c) => c.addAll([new Request(PAGE, { cache: 'reload' }), ...FILES])));
});
self.addEventListener('activate', (e) => {
  const keep = new Set([PAGE, ...FILES].map((f) => new URL(f, self.registration.scope).href));
  e.waitUntil(caches.open(CODE).then((c) => c.keys().then((ks) => Promise.all(ks.filter((r) => !keep.has(r.url)).map((r) => c.delete(r))))).then(() => self.clients.claim()));
});

const store = (cache, key, res) => { if (res.ok) { const copy = res.clone(); caches.open(cache).then((c) => c.put(key, copy)).catch(() => {}); } return res; };

async function page(req) {
  const net = fetch(req).then((r) => store(CODE, PAGE, r));
  const saved = await caches.match(PAGE);
  if (!saved) return net;
  return Promise.race([net.catch(() => saved), new Promise((r) => setTimeout(r, 4000, saved))]);
}
// (cache 'reload': the load guard in index.html repairs a bad copy)
async function code(req) { return req.cache !== 'reload' && (await caches.match(req)) || fetch(req).then((r) => store(CODE, req, r)); }
async function media(req, e) {
  const saved = await caches.match(req), net = fetch(req).then((r) => store(MEDIA, req, r));
  if (!saved) return net;
  e.waitUntil(net.catch(() => {}));
  return saved;
}

// models carry their version in the address as well: never fetched twice, and an older version goes when a newer one comes
async function model(req) {
  const c = await caches.open(MEDIA), saved = await c.match(req);
  if (saved) return saved;
  const r = await fetch(req);
  if (r.ok) { const copy = r.clone(); c.delete(req, { ignoreSearch: true }).then(() => c.put(req, copy)).catch(() => {}); }
  return r;
}

self.addEventListener('fetch', (e) => {
  const req = e.request, u = new URL(req.url), root = new URL(self.registration.scope);
  if (req.method !== 'GET' || u.origin !== root.origin || !u.pathname.startsWith(root.pathname)) return;
  const f = u.pathname.slice(root.pathname.length);
  if (req.mode === 'navigate') { if (f === '' || f === 'index.html') e.respondWith(page(req)); }
  else if (f.startsWith('dist/') && u.search) e.respondWith(code(req));
  else if (f.startsWith('models/') && u.search) { if (req.cache !== 'reload') e.respondWith(model(req)); }
  else if (/^(textures|thumbs|icons)\//.test(f) || f === 'manifest.webmanifest') { if (req.cache !== 'reload') e.respondWith(media(req, e)); }
});
