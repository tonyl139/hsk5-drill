// Offline: cache the app shell and the cards. Bump VERSION on every release.
const VERSION = "hsk5-v26";
const FILES = ["./", "index.html", "style.css", "engine.js", "celebrate.js", "theme.js", "app.js", "data/cards.json", "manifest.webmanifest", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png"];
// Also store every recorded audio file, so the voice works offline (about 4 MB).
const audioFiles = () => fetch("data/cards.json").then(r => r.json()).then(d => d.cards.filter(c => c.a).map(c => "audio/" + c.a)).catch(() => []);
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(async c => {
  await c.addAll(FILES);
  for (const f of await audioFiles()) { const old = await caches.match(f); if (old) await c.put(f, old); else await c.add(f).catch(() => {}); }
}).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// Network first, so updates arrive; the cache answers when offline.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("index.html"))));
});
