/* سايبر أكاديمي — Service Worker for offline app-shell support. */
const VERSION = 'v15';
const CORE_CACHE = `cyber-academy-core-${VERSION}`;
const RUNTIME_CACHE = `cyber-academy-runtime-${VERSION}`;
const CACHE_PREFIX = 'cyber-academy-';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './assets/icon.svg',
  './assets/icon-180.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/og-cover.png',
  './js/analysis.js',
  './js/app.js',
  './js/assistant.js',
  './js/data.js',
  './js/file-tools.js',
  './js/files.js',
  './js/gemini.js',
  './js/github.js',
  './js/home.js',
  './js/i18n.js',
  './js/library.js',
  './js/memories.js',
  './js/nav.js',
  './js/password-gate.js',
  './js/pdf-runtime.js',
  './js/pdf-viewer.js',
  './js/pwa.js',
  './js/settings.js',
  './js/store.js',
  './js/theme.js',
  './js/ui.js',
  './js/utils.js',
  './js/videos.js',
  './vendor/pdf.min.js',
  './vendor/pdf.worker.min.js',
  './vendor/marked.min.js',
  './vendor/purify.min.js',
  './vendor/jszip.min.js',
  './vendor/standard_fonts/FoxitDingbats.pfb',
  './vendor/standard_fonts/FoxitFixed.pfb',
  './vendor/standard_fonts/FoxitFixedBold.pfb',
  './vendor/standard_fonts/FoxitFixedBoldItalic.pfb',
  './vendor/standard_fonts/FoxitFixedItalic.pfb',
  './vendor/standard_fonts/FoxitSerif.pfb',
  './vendor/standard_fonts/FoxitSerifBold.pfb',
  './vendor/standard_fonts/FoxitSerifBoldItalic.pfb',
  './vendor/standard_fonts/FoxitSerifItalic.pfb',
  './vendor/standard_fonts/FoxitSymbol.pfb',
  './vendor/standard_fonts/LiberationSans-Bold.ttf',
  './vendor/standard_fonts/LiberationSans-BoldItalic.ttf',
  './vendor/standard_fonts/LiberationSans-Italic.ttf',
  './vendor/standard_fonts/LiberationSans-Regular.ttf'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CORE_CACHE)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CORE_CACHE && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

function isCacheable(response) {
  return response && (response.ok || response.type === 'opaque');
}

async function networkFirst(request) {
  const cache = await caches.open(CORE_CACHE);
  const fallbackUrl = new URL('./index.html', self.registration.scope);
  try {
    const response = await fetch(request);
    const contentType = response.headers.get('content-type') || '';
    if (isCacheable(response) && contentType.includes('text/html')) {
      cache.put(fallbackUrl, response.clone());
    }
    return response;
  } catch {
    return (await caches.match(request, { ignoreSearch: true }))
      || (await caches.match(fallbackUrl))
      || Response.error();
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreSearch: false });
  if (cached) return cached;
  const response = await fetch(request);
  if (isCacheable(response)) cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (isCacheable(response)) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);
  if (cached) return cached;
  const response = await network;
  return response || Response.error();
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  if (url.origin !== self.location.origin) {
    if (
      request.destination === 'image'
      && (/(^|\.)ytimg\.com$/.test(url.hostname) || /(^|\.)githubusercontent\.com$/.test(url.hostname))
    ) {
      event.respondWith(staleWhileRevalidate(request));
    }
    return;
  }

  // Never store the local-only AI configuration in the service-worker cache.
  if (url.pathname.endsWith('/js/local-config.js')) {
    event.respondWith(fetch(request));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }

  event.respondWith(cacheFirst(request, CORE_CACHE));
});
