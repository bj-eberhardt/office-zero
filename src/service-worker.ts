/// <reference lib="webworker" />

import { immutable, assets, prerendered } from '$app/manifest';
import { version } from '$app/env';

const cachePrefix = `office-zero:${self.location.pathname}:`;
const workerCache = cachePrefix + version;
const immutablePaths = immutable.map(({ path }) => path);
const cacheEntries = [
  ...immutablePaths,
  ...assets.map(({ path }) => path),
  ...prerendered.map(({ path }) => path || './')
];

const sw = self as unknown as ServiceWorkerGlobalScope;
const immutableUrls = new Set(immutablePaths.map((path) => new URL(path, sw.location.href).href));

sw.addEventListener('install', (event) => {
  event.waitUntil(caches.open(workerCache).then((cache) => cache.addAll(cacheEntries)));
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith(cachePrefix) && key !== workerCache).map((key) => caches.delete(key)))));
});

sw.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // Module imports can send an Origin header that the install request lacked.
  const ignoreVary = immutableUrls.has(event.request.url);
  event.respondWith(caches.match(event.request, { cacheName: workerCache, ignoreVary }).then((cached) => cached ?? fetch(event.request)));
});
