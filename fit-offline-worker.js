'use strict';

const cachePrefix = 'fiT-offline:' + new URL(self.registration.scope).pathname + ':';
const cacheName = cachePrefix + '1.11.0';
const resources = [
  "arbeitsvorlagen.html",
  "index.html",
  "kapitel/klassenarbeit.html",
  "kapitel/lernkarten.html",
  "kapitel/motivation.html",
  "kapitel/ordnen.html",
  "kapitel/portfolio.html",
  "kapitel/start.html",
  "kapitel/wochenplan.html",
  "lernen.html",
  "selbstcheck.html",
  "assets/atkinson-next.ttf",
  "assets/fit-favicon.ico",
  "assets/fit-hero-dranbleiben.webp",
  "assets/fit-karten.webp",
  "assets/fit-klassenarbeit.webp",
  "assets/fit-logo.webp",
  "assets/fit-marker.js?v=1.6.0",
  "assets/fit-motivation.webp",
  "assets/fit-notebook.js?v=1.9.1",
  "assets/fit-offline.js?v=1.8.0",
  "assets/fit-ordnen.webp",
  "assets/fit-plan.webp",
  "assets/fit-portfolio.webp",
  "assets/fit-start.webp",
  "assets/fit-theme.js?v=1.4.0",
  "assets/fit-ui.js?v=1.10.2",
  "assets/fit-version.js?v=1.11.0",
  "assets/fit.css?v=1.11.0",
  "assets/fortschritt.js?v=1.7.4",
  "assets/kurztest.js",
  "assets/lernblock.js?v=1.8.2",
  "assets/lernen.css",
  "assets/lernplan.js",
  "assets/site.css",
  "assets/skizze.js?v=1.9.1"
];
const scope = new URL(self.registration.scope);
const allowed = new Set(resources.map(path => new URL(path, scope).href));

function prepare() {
  const requests = resources.map(path => new Request(new URL(path, scope), {
    cache: 'reload', mode: 'same-origin', credentials: 'omit', redirect: 'error'
  }));
  return caches.open(cacheName).then(cache => cache.addAll(requests));
}

self.addEventListener('install', event => {
  event.waitUntil(prepare());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const port = event.ports[0];
  if (event.data !== 'prepare-fit-offline' || !port) return;
  event.waitUntil(prepare().then(() => port.postMessage(true), () => port.postMessage(false)));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (request.mode === 'navigate') {
    url.search = '';
    if (url.href === scope.href) url.pathname += 'index.html';
  }
  if (!allowed.has(url.href)) return;

  event.respondWith((async () => {
    let response;
    try {
      response = await fetch(request);
      if (response.status < 500) return response;
    } catch { /* Offline requests use the prepared package. */ }
    return await caches.match(url.href, { cacheName }) ?? response ?? Response.error();
  })());
});
