'use strict';
// The app is online only at the college's request: this worker saves nothing on the device.
// It is here because Chrome may offer "Install app" only when there is one, to show a plain message when
// the app cannot open, and to delete the offline copy that versions before 29 Dec 2026 saved.
const note = (title, text) => new Response(`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Madina College</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:16px;padding:24px;background:#0a6b35;color:#fff;font:18px/1.5 system-ui,sans-serif;text-align:center}h1{margin:0;font-size:26px;line-height:1.2}p{margin:0}a{justify-self:center;padding:14px 28px;border-radius:10px;background:#ffd62e;color:#10201a;font-weight:700;text-decoration:none}</style>
<h1>${title}</h1><p>${text}</p><a href="./">Try again</a></html>`, {status: 503, headers: {'Content-Type': 'text/html; charset=utf-8'}});

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  // Other apps share this web address, so only this app's copies are deleted.
  const old = (await caches.keys()).filter(k => k.startsWith('madina-'));
  for (const k of old) await caches.delete(k);
  await self.clients.claim();
  // Pages that are open from the deleted copy load again from the internet.
  if (old.length) (await self.clients.matchAll({type: 'window'})).forEach(c => c.navigate(c.url).catch(() => {}));
})()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request, {cache: 'no-store'}).then(
    r => r.status === 404 ? note('The app is not available', 'It has been turned off or moved. Please ask the college.') : r,
    () => note('No internet connection', 'This app works online only. Connect to the internet and try again.')));
});
