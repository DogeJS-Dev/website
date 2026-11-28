/* Shop 0.1 and 0.2 registered this worker for /shop/. The till moved to /shop/app/ (with its own worker),
   so this one removes itself and its old cache the next time the browser checks for an update. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.delete('dogejs-shop-v1')
      .then(() => self.registration.unregister()),
  );
});
