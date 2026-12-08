const CACHE_NAME = 'anix-cache-v24';
const ASSETS = [
  './',
  './index.html',
  './assets/style.css',
  './assets/anix.js',
  './assets/app.js',
  './assets/icon.svg'
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  // Стратегия Network First для HTML и JS
  if (e.request.url.includes('.html') || e.request.url.includes('.js')) {
    e.respondWith(
      fetch(e.request).then((res) => {
        const resClone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(e.request, resClone));
        return res;
      }).catch(() => caches.match(e.request))
    );
  } else {
    // Cache First для картинок и стилей
    e.respondWith(
      caches.match(e.request).then((res) => res || fetch(e.request))
    );
  }
});
