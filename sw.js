const CACHE = 'arena-online-v2-v6-61296370';
const PREFIX = 'arena-online-v2-';
const LEGACY = ['v4-arena-online-v2'];
function isOwnCache(k) { return (k.startsWith(PREFIX) || LEGACY.indexOf(k) !== -1) && k !== CACHE; }
const CORE = ['./', './index.html', './style.css', './firebase-config.js', './app.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './offline.html'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(isOwnCache).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); return res; }).catch(() => caches.match(r).then(m => m || (r.mode === 'navigate' ? caches.match('./offline.html') : caches.match('./index.html')))));
});
