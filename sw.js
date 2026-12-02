// JM Admin — service worker (jm-admin site).
// Minimal: caches the admin shell (index + manifest) so the app is
// installable and loads offline. The JS/CSS/data all load from the main
// Jewish Music site (absolute URLs in index.html) and pass through to
// the network — this worker only controls the /jm-admin/ scope.
'use strict';

var CACHE = 'jm-admin-v1';

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(['index.html', 'manifest.json']).catch(function () { /* optional */ });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE) return caches.delete(key);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  // Same-origin admin shell: network-first, cache fallback.
  event.respondWith(
    fetch(req, { cache: 'no-cache' }).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        if (hit) return hit;
        return caches.match('index.html');
      });
    })
  );
});
