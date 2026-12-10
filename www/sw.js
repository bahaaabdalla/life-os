// Service worker: يخلي النسخة الويب تشتغل من غير إنترنت.
const CACHE = 'lifeos-v2.1.0';
const ASSETS = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './js/app.js', './js/store.js', './js/parser.js', './js/prayer.js', './js/schedule.js', './js/notify.js', './js/voice.js',
  './js/icons.js', './js/rig.js', './js/media.js', './js/data/photos.js', './fonts/plex-arabic-400.woff2', './fonts/plex-arabic-500.woff2', './fonts/plex-arabic-700.woff2',
  './js/data/azkar.js', './js/data/workout.js', './js/data/questions.js',
  './vendor/adhan.esm.js', './vendor/capacitor.js', './vendor/local-notifications.js', './vendor/app.js', './vendor/share.js',
  './icons/icon-192.png', './icons/icon-512.png',
];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network-first: أي تحديث يظهر على طول، ومن غير نت بيشتغل من الكاش.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow('./index.html'))));
});
