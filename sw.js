const VERSION = "691274f50a2a9137";
const ASSETS = [
  "index.html",
  "src/styles.css",
  "src/app.js",
  "src/vendor/jszip.min.js",
  "src/vendor/lucide.min.js",
  "assets/profile-avatar.jpg",
  "recovered/assets/context-engineering-diagram.jpg",
  "recovered/assets/mit-genai-pilots.jpg"
];
// VERSION and ASSETS are generated from the published files by build-site.mjs.
const scope = self.registration.scope;
const prefix = `write-then-publish:${scope}:`;
const cacheName = prefix + VERSION;
const entry = new URL("index.html", scope).href;
const urls = new Set(ASSETS.map((path) => new URL(path, scope).href));

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...urls].map((url) => new Request(url, { cache: "reload" })));
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(prefix) && name !== cacheName)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  url.search = "";
  const key = url.href === scope ? entry : url.href;
  if (!urls.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(key)) || fetch(request);
  })());
});
