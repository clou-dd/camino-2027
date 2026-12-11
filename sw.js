/* Offline copy of the guidebook.
   Pages: network first, so an update shows up whenever there is signal; the saved copy otherwise.
   Files and fonts: saved copy first, refreshed in the background.
   The Google Sheet checklist (script.google.com) always goes to the network.
   When you change a file's ?v= number in index.html, also bump VERSION and the list below. */
var VERSION = 'camino-2027-v21';
var CORE = [
  './',
  './index.html',
  './assets/guide.css?v=27',
  './assets/theme-forest.css?v=2',
  './assets/theme-credencial.css?v=2',
  './assets/theme.js?v=1',
  './assets/appbar.css?v=1',
  './assets/appbar.js?v=1',
  './assets/guide.js?v=10',
  './assets/sheet-sync.js?v=12',
  './assets/notes.js?v=6',
  './manifest.webmanifest',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(CORE); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function saveCopy(req, res) {
  if (res && (res.ok || res.type === 'opaque')) {
    var copy = res.clone();
    caches.open(VERSION).then(function (c) { c.put(req, copy); });
  }
  return res;
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var own = url.origin === self.location.origin;
  var font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!own && !font) return;

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (res) { return saveCopy(req, res); }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || caches.match('./'); });
    }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    var fresh = fetch(req).then(function (res) { return saveCopy(req, res); });
    if (hit) { fresh.catch(function () {}); return hit; }
    return fresh;
  }));
});
