// JM Admin — service worker (jm-admin site).
// jm-admin-v3: the shell paints instantly from inline CSS in
// index.html; this worker's job is to make repeat opens fast.
// The old worker forced network-first with cache:'no-cache' on
// EVERY same-origin request, including the ~500 KB of main-site
// JS/CSS the admin loads — so every open re-downloaded everything
// and the phone sat on the splash logo for 15+ seconds.
// Now: index/manifest network-first (fresh shell), versioned
// main-site JS/CSS and icons cache-first with background
// revalidation (stale-while-revalidate). Asset URLs carry ?v=
// version queries, so a version bump fetches fresh code.
'use strict';

var CACHE = 'jm-admin-v3';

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

  var isShell = /\/jm-admin\/($|index\.html$|manifest\.json$)/.test(url.pathname);
  if (isShell) {
    // Shell: network-first so fixes land, cache fallback offline.
    event.respondWith(
      // jm-admin-v3: no-cache revalidation — plain fetch could serve
      // the shell from HTTP cache (Pages max-age=600), pointing at
      // old ?v= code after a fix deployed.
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
    return;
  }

  // Versioned JS/CSS/icons: cache-first, revalidate in background.
  event.respondWith(
    caches.match(req).then(function (hit) {
      var network = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || network;
    })
  );
});
