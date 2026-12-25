// Mixo : garde l'appli disponible même avec une connexion faible (la musique, elle, vient toujours de YouTube).
const V = 'mixo-142';
const SHELL = ['./', 'index.html', 'app.css?v=142', 'work.js?v=142', 'app.js?v=142', 'i18n.js?v=142', 'manifest.webmanifest', 'icons/icon-192.png', 'img/logo.webp'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
