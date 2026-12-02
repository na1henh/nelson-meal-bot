// Offline support for the installed app. Every request goes to the network first, so a new
// plan shows as soon as it is published; the last copy is kept and shown when offline.
const CACHE = "meal-plan-v2";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icons/icon-v2-192.png", "icons/icon-v2-512.png", "icons/maskable-v2-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const fonts = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (url.origin !== location.origin && !fonts) return;
  // Cache under the address without its query string (the page adds ?t=... to skip caches).
  const key = url.origin + url.pathname;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok || res.type === "opaque") {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(key, copy));
      }
      return res;
    }).catch(() => caches.match(key).then((hit) => hit || caches.match(req, { ignoreSearch: true })))
  );
});
