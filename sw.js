/**
 * Magic Art Studio — Service Worker
 * Enables offline support and PWA installation.
 *
 * Strategy:
 *  - Navigations (HTML): network-first, so deploys reach users promptly;
 *    falls back to the cached shell when offline.
 *  - Same-origin assets: stale-while-revalidate, except that versioned
 *    requests prefer the requested ?v= online. Both use the queryless
 *    precache offline.
 *  - Google Fonts: cache-first runtime cache (font files are immutable).
 */

const VERSION = 'v30';
const PRECACHE = `magic-art-studio-${VERSION}`;
const FONT_CACHE = 'magic-art-fonts-v1';
const MAX_FONT_ENTRIES = 30;
const FIREBASE_API_HOSTS = new Set([
  'firestore.googleapis.com',
  'firebasestorage.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
]);

// App shell — everything needed to boot offline (precached without query
// strings; fetch matching uses ignoreSearch).
const ASSETS = [
  './',
  './privacy.html',
  './styles.css',
  './studio.css',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './js/native.js',
  './js/app.js',
  './js/pwa.js',
  './js/audio.js',
  './js/canvas-manager.js',
  './js/cloud.js',
  './js/art-files.js',
  './js/gallery.js',
  './js/layers.js',
  './js/stickers.js',
  './js/templates.js',
  './js/starter-cards.js',
  './js/paint-mixer.js',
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
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  } else if (event.data?.type === 'GET_VERSION') {
    const target = event.ports[0] || event.source;
    target?.postMessage({ version: VERSION, cache: PRECACHE });
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((key) => {
        // Older versions shared this cache without an entry limit.
        if (key === FONT_CACHE) return caches.open(key).then(trimFontCache);
        if (key !== PRECACHE && key.startsWith('magic-art-studio-')) return caches.delete(key);
      }))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (FIREBASE_API_HOSTS.has(url.hostname)) return;

  // Google Fonts: cache-first (CSS + font files rarely change). Re-request
  // the stylesheet in CORS mode so its status is visible — otherwise an
  // opaque error response could get pinned in the cache forever.
  if (url.hostname === 'fonts.googleapis.com') {
    event.respondWith(fontCacheFirst(event, new Request(request.url, { mode: 'cors' })));
    return;
  }
  if (url.hostname === 'fonts.gstatic.com') {
    event.respondWith(fontCacheFirst(event, request));
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Navigations: network-first so new deploys are picked up
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(event));
    return;
  }

  // Static assets: stale-while-revalidate
  event.respondWith(staleWhileRevalidate(event));
});

async function trimFontCache(cache) {
  const keys = await cache.keys();
  // Cache.keys() returns requests in insertion order.
  await Promise.all(keys.slice(0, -MAX_FONT_ENTRIES).map((key) => cache.delete(key)));
}

async function fontCacheFirst(event, request) {
  const cache = await caches.open(FONT_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  // Cache only successful, readable responses — never an opaque/error
  // response, which would be pinned forever under cache-first
  if (response && response.ok) {
    event.waitUntil(
      cache.put(request, response.clone()).then(() => trimFontCache(cache)).catch(() => {})
    );
  }
  return response;
}

async function networkFirst(event) {
  const request = event.request;
  const cache = await caches.open(PRECACHE);
  // Firebase redirects /index.html to /. A redirected response cannot
  // satisfy an offline navigation, so use the direct root response throughout.
  const path = new URL(request.url).pathname;
  const root = new URL(self.registration.scope).pathname;
  const key = path === root || path === root + 'index.html' ? './'
    : path === root + 'privacy' || path === root + 'privacy.html' ? './privacy.html'
    : request;
  try {
    const response = await fetch(request);
    if (response.status === 200 && !response.redirected &&
        response.headers.get('content-type')?.startsWith('text/html')) {
      event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
    }
    return response;
  } catch (err) {
    const cached = await cache.match(key, { ignoreSearch: true }) || await cache.match('./');
    if (!cached) throw err;
    // The privacy page can also be precached through a clean-URL redirect.
    if (cached.redirected) {
      return new Response(cached.body, { status: cached.status, headers: cached.headers });
    }
    return cached;
  }
}

async function staleWhileRevalidate(event) {
  const request = event.request;
  const cache = await caches.open(PRECACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  const key = new URL(request.url);
  const versioned = key.searchParams.has('v');
  key.search = '';

  const refresh = fetch(request);
  // Track the whole refresh, including the write, even on a cache hit.
  event.waitUntil(refresh.then((response) => {
    // Only networkFirst may replace the precached HTML documents.
    const root = new URL(self.registration.scope).pathname;
    if (key.pathname === root || key.pathname === root + 'privacy.html') return;
    if (response.status === 200 && response.type === 'basic' && !response.redirected) {
      return cache.put(key.href, response.clone());
    }
  }).catch(() => {}));

  // A new HTML shell may request a newer script or stylesheet than the
  // current worker precached. Only fall back to that copy when offline.
  if (cached && !versioned) return cached;
  return refresh.catch(() => cached || Response.error());
}
