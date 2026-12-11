/* Earthlight Radio service worker: makes the site installable and keeps an offline shell.
   - Pages and Earthlight's own files: network first, saved copy when offline.
   - Footage, live data and anything from other sites: never touched (always straight from the network).
   - The 5-minute update check (?check=...) and no-store requests always go to the network.
   Bump VERSION to drop old saved copies. */
const VERSION = "el-1";
const SHELL = ["/", "/offline.html", "/site.webmanifest", "/favicon-48.png",
  "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;                       // footage, feeds, CDNs: untouched
  if (url.searchParams.has("check") || req.cache === "no-store") return;
  if (req.headers.has("range")) return;                             // media byte ranges: untouched
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok && res.type === "basic") { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    } catch (err) {
      const hit = await caches.match(req) || await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === "navigate") return caches.match("/offline.html");
      throw err;
    }
  })());
});
