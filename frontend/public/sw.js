// Keeps album covers in the browser so they show instantly (and offline) once seen.
// Only covers: the app's own files keep using the server's cache headers.
const CACHE = "covers-v1";
const HOSTS = ["cdn-images.dzcdn.net", "coverartarchive.org"];

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || !HOSTS.includes(url.hostname)) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(url.href);
      if (hit) return hit;
      // ponytail: never evicted, a few KB per cover; trim the oldest entries if storage ever matters.
      // cors (both hosts send Access-Control-Allow-Origin: *) so only real images are kept, not opaque errors.
      try {
        const res = await fetch(url.href, { mode: "cors" });
        if (res.ok) cache.put(url.href, res.clone());
        return res;
      } catch {
        return fetch(e.request); // a mirror without CORS: still show it, just don't keep it
      }
    }),
  );
});
