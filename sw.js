/**
 * Magic Art Studio — Service Worker
 * Enables offline support and PWA installation.
 *
 * Strategy:
 *  - Navigations (HTML): network-first, so deploys reach users promptly;
 *    falls back to the cached shell when offline.
 *  - Same-origin assets (JS/CSS/icons): stale-while-revalidate, matched with
 *    ignoreSearch so the ?v= cache-busting query strings in index.html still
 *    hit the cache while updates refresh in the background.
 *  - Google Fonts: cache-first runtime cache (font files are immutable).
 */

const VERSION = 'v21';
const PRECACHE = `magic-art-studio-${VERSION}`;
const FONT_CACHE = 'magic-art-fonts-v1';

// App shell — everything needed to boot offline (precached without query
// strings; fetch matching uses ignoreSearch).
const ASSETS = [
  './',
  './index.html',
  './privacy.html',
  './styles.css',
  './studio.css',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/app.js',
  './js/audio.js',
  './js/canvas-manager.js',
  './js/gallery.js',
  './js/layers.js',
  './js/stickers.js',
  './js/templates.js',
  './js/zoom.js',
  './js/tools/paintbrush.js',
  './js/tools/pencil.js',
  './js/tools/marker.js',
  './js/tools/highlighter.js',
  './js/tools/crayon.js',
  './js/tools/calligraphy.js',
  './js/tools/watercolor.js',
  './js/tools/rainbow-brush.js',
  './js/tools/sparkle-brush.js',
  './js/tools/kaleido-brush.js',
  './js/tools/eraser.js',
  './js/tools/fill.js',
  './js/tools/eyedropper.js',
  './js/tools/shape.js',
  './js/tools/spray.js',
  './js/tools/glow-brush.js',
  './js/tools/text.js',
  './js/tools/stamp.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(PRECACHE).then((cache) =>
      // cache:'reload' bypasses the HTTP cache — without it a VERSION bump
      // can "precache" the very same stale bytes the HTTP cache holds
      cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== PRECACHE && key !== FONT_CACHE)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Google Fonts: cache-first (CSS + font files rarely change). Re-request
  // the stylesheet in CORS mode so its status is visible — otherwise an
  // opaque error response could get pinned in the cache forever.
  if (url.hostname === 'fonts.googleapis.com') {
    event.respondWith(cacheFirst(new Request(request.url, { mode: 'cors' }), FONT_CACHE));
    return;
  }
  if (url.hostname === 'fonts.gstatic.com') {
    event.respondWith(cacheFirst(request, FONT_CACHE));
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Navigations: network-first so new deploys are picked up
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }

  // Static assets: stale-while-revalidate
  event.respondWith(staleWhileRevalidate(event));
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  // Cache only successful, readable responses — never an opaque/error
  // response, which would be pinned forever under cache-first
  if (response && response.ok) {
    cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request) {
  const cache = await caches.open(PRECACHE);
  // Only the app shell may refresh the './index.html' cache slot — other
  // pages (privacy.html) cache under their own URL, or offline boot would
  // serve the wrong page as the app.
  const url = new URL(request.url);
  const isShell = url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  try {
    const response = await fetch(request);
    if (response && response.status === 200) {
      cache.put(isShell ? './index.html' : request, response.clone());
    }
    return response;
  } catch (err) {
    const cached = await cache.match(isShell ? './index.html' : request, { ignoreSearch: true });
    if (cached) return cached;
    // Unknown page while offline: fall back to the app shell
    const shell = await cache.match('./index.html');
    if (shell) return shell;
    throw err;
  }
}

function staleWhileRevalidate(event) {
  const request = event.request;
  return caches.open(PRECACHE).then(async (cache) => {
    // ignoreSearch: requests like js/app.js?v=9 must hit the cached js/app.js
    const cached = await cache.match(request, { ignoreSearch: true });

    const refresh = fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          // Store without the query string so future ?v= bumps still match
          const key = new URL(request.url);
          key.search = '';
          cache.put(key.href, response.clone());
        }
        return response;
      })
      .catch(() => null);

    if (cached) {
      event.waitUntil(refresh);
      return cached;
    }
    return refresh.then((response) => response || Response.error());
  });
}
