'use strict';
// Offline copy of the app. build_site.py fills in FILES (path: fingerprint), so any change to a
// file makes a new version. A version is saved completely before it is used.
const FILES = {
  "app.js": "64ff2366d0",
  "brand.css": "648704e416",
  "data/biology.json": "3df85585c6",
  "data/chemistry.json": "b3abde073d",
  "data/physics.json": "a7cdb03edb",
  "data/practice-biology.json": "8bb52d73c1",
  "data/practice-chemistry.json": "fc96e595a9",
  "data/practice-physics.json": "fb28e53ab4",
  "icons/icon-192.png": "8401aba630",
  "index.html": "1f9878af56",
  "jspdf.umd.min.js": "e6551fcdc3",
  "logo.png": "a3dc3a01bf",
  "manifest.webmanifest": "987592f92a",
  "name-ur.svg": "48cd302d3b",
  "paper-bold.ttf": "546d3e4509",
  "paper-regular.ttf": "86e5898a0b",
  "paper.css": "5191c4c056",
  "paper.js": "1b1480e2fd",
  "pwa.css": "7010a5d0b3",
  "pwa.js": "0fb29a02ac",
  "style.css": "8373d483c7"
};
const VERSION = '2e6608f935';
const PREFIX = 'madina-app-', CACHE = PREFIX + VERSION, FONTS = 'madina-fonts';
const SCOPE = new URL('./', self.location.href).href;
const isFont = url => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url);

async function save() {
  const old = (await caches.keys()).filter(k => k.startsWith(PREFIX) && k !== CACHE);
  const cache = await caches.open(CACHE);
  await Promise.all(Object.entries(FILES).map(async ([path, mark]) => {
    // The mark in the address skips stale copies and lets unchanged files be reused.
    const url = `${SCOPE}${path}?v=${mark}`;
    if (await cache.match(url)) return;
    for (const name of old) {
      const hit = await (await caches.open(name)).match(url);
      if (hit) { await cache.put(url, hit); return; }
    }
    const r = await fetch(url, {cache: 'no-cache'});
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    await cache.put(url, r);
  }));
}
async function font(request) {
  const cache = await caches.open(FONTS), hit = await cache.match(request.url, {ignoreVary: true});
  if (hit) return hit;
  const r = await fetch(request.url, {mode: 'cors', credentials: 'omit'});
  if (r.ok) await cache.put(request.url, r.clone()).catch(() => {});
  return r;
}

self.addEventListener('install', e => e.waitUntil(save()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => {
  if (e.data?.type === 'update') self.skipWaiting();
  // The first visit loads the fonts before this worker is running, so the page names them.
  if (e.data?.type === 'fonts') e.waitUntil(Promise.all(e.data.urls.filter(isFont).map(url => font({url}).catch(() => {}))));
});
self.addEventListener('fetch', e => {
  const {request} = e;
  if (request.method !== 'GET') return;
  if (isFont(request.url)) { e.respondWith(font(request).catch(() => fetch(request))); return; }
  if (!request.url.startsWith(SCOPE)) return;
  const path = new URL(request.url).pathname.slice(new URL(SCOPE).pathname.length) || 'index.html';
  if (!Object.hasOwn(FILES, path)) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(`${SCOPE}${path}?v=${FILES[path]}`)).then(hit => hit || fetch(request)));
});
