const CACHE_NAME = 'vibe-shell-v6';
const APP_SHELL = [
  './', './index.html', './style.css', './vibe-design.css', './vibe-glass.css',
  './script.js', './ui-helpers.js', './api-client.js', './feed-client.js',
  './video-ui.js', './auth-form.js', './demo-data.js', './comments-drag.js',
  './emoji-picker/init.js', './emoji-picker/vendor/index.js',
  './emoji-picker/vendor/picker.js', './emoji-picker/vendor/database.js',
  './emoji-picker/i18n/pt_BR.js', './emoji-picker/pt-emojibase-data.json',
  './manifest.webmanifest', './img/icon-192.png', './img/icon-512.png',
  './img/vibe-mark.png', './img/favicon.png'
];

self.addEventListener('install', event => {
  // Tolerante a falha: um arquivo faltando não derruba a instalação inteira.
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.allSettled(APP_SHELL.map(url => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  event.respondWith(fetch(request).then(response => {
    if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
    return response;
  }).catch(() => caches.match(request, { ignoreSearch: true }).then(cached => cached || new Response('Offline', { status: 503, statusText: 'Offline' }))));
});
