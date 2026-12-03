/* DogeJS Shop service worker. Scope: /shop/app/ only (the rest of the site is never controlled by it).
   Version a581ff8067cd (a hash of the app's files, written by site.mjs).
   - The app shell is cached at install, so the till opens with no connection after one visit.
   - Pages: network first (4 s), the cached copy when offline. A new version is never stuck behind an old one.
   - Versioned files (?v=): from the cache when present, else the network. Other files: network first.
   - Fonts: kept for offline use. Exchange-rate and payment-service answers are never cached.
   - A new version waits until the till says "Reload" (or every till tab is closed); old caches are deleted. */
const VERSION = 'a581ff8067cd.202612022116';
const PREFIX = 'dogejs-shop-app-';
const CACHE = PREFIX + VERSION;
const FONTS = 'dogejs-shop-fonts';
const SHELL = [ "./", "manifest.webmanifest?v=202612022116", "icons/icon.svg?v=202612022116", "icons/icon-32.png?v=202612022116", "icons/icon-16.png?v=202612022116", "icons/icon-180.png?v=202612022116", "icons/icon-167.png?v=202612022116", "icons/icon-152.png?v=202612022116", "icons/icon-120.png?v=202612022116", "../../ui.css?v=202612022116", "../../apps.css?v=202612022116", "app.css?v=202612022116", "shop.js?v=202612022116", "icons/icon-192.png?v=202612022116", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "../../images/coin.png" ];
const SAME_ORIGIN_PATHS = [/^\/shop\/app\//, /^\/ui\.css$/, /^\/apps\.css$/, /^\/images\//];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (e.data && e.data.type === 'VERSION' && e.ports[0]) e.ports[0].postMessage(VERSION);
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => (k.startsWith(PREFIX) && k !== CACHE) || k === 'dogejs-shop-v1').map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}

async function page(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await Promise.race([fetch(req), timeout(4000)]);
    if (res.ok && res.type === 'basic') cache.put('./', res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match('./')) || (await cache.match(req, { ignoreSearch: true }));
    if (hit) return hit;
    throw err;
  }
}

async function file(req, url) {
  const cache = await caches.open(CACHE);
  const versioned = url.searchParams.has('v');
  if (versioned) {
    const hit = await cache.match(req);
    if (hit) return hit;
  }
  try {
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true }));
    if (hit) return hit;
    throw err;
  }
}

async function font(req) {
  const cache = await caches.open(FONTS);
  const hit = await cache.match(req);
  const fresh = fetch(req).then((res) => {
    if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
    return res;
  }).catch(() => undefined);
  return hit || (await fresh) || Response.error();
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') {
      if (url.pathname.startsWith('/shop/app/')) e.respondWith(page(req));
      return;
    }
    if (SAME_ORIGIN_PATHS.some((r) => r.test(url.pathname))) e.respondWith(file(req, url));
    return;
  }
  if (FONT_HOSTS.includes(url.hostname)) e.respondWith(font(req));
  // Everything else (exchange rates, the free service, your own server) goes straight to the network.
});
