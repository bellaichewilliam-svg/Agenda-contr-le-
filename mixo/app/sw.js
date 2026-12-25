// Mixo : garde l'appli disponible même avec une connexion faible (la musique, elle, vient toujours de YouTube).
const V = 'mixo-143';
const SHELL = ['./', 'index.html', 'app.css?v=143', 'chords.js?v=143', 'band.js?v=143', 'listen.js?v=143', 'studio.js?v=143', 'work.js?v=143', 'app.js?v=143', 'i18n.js?v=143', 'manifest.webmanifest', 'icons/icon-192.png', 'img/logo.webp'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'mixo-snd-1').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  // les sons d'instruments ne changent pas : téléchargés une seule fois
  if (u.pathname.startsWith('/snd/')) return e.respondWith(caches.open('mixo-snd-1').then(c => c.match(u.pathname).then(r => r || fetch(u.pathname).then(x => { if (x.ok) c.put(u.pathname, x.clone()); return x; }))));
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
