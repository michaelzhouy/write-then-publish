const VERSION = "65eeccebeb567f47";
const ASSETS = [
  "index.html",
  "home.html",
  "site.webmanifest",
  "favicon.svg",
  "favicon.ico",
  "assets/profile-avatar.jpg",
  "recovered/assets/context-engineering-diagram.jpg",
  "recovered/assets/mit-genai-pilots.jpg",
  "brand/apple-touch-icon.png",
  "brand/icon-192.png",
  "brand/icon-96.png",
  "brand/mark.svg",
  "brand/og-image.png",
  "home-assets/article-mode-user-1485.png",
  "home-assets/channels.png",
  "home-assets/creator-avatar.webp",
  "home-assets/douyin.svg",
  "home-assets/example-comic-mint-bunny-v1.png",
  "home-assets/github.svg",
  "home-assets/live-original.webp",
  "home-assets/live-settings.webp",
  "home-assets/logo.svg",
  "home-assets/verified.svg",
  "home-assets/wechat-public-logo-source.png",
  "home-assets/wechat-public-qr.jpg",
  "home-assets/x.svg",
  "ui-assets/obsidian-entry-framed-v2.png",
  "docs/guide-assets/guide-live-demo.mp4",
  "docs/guide-assets/guide-live-poster.jpg",
  "docs/guide-assets/guide-static-image.jpg",
  "src/app.js",
  "src/avatar-upload.js",
  "src/card-writing.css",
  "src/card-writing.js",
  "src/home.css",
  "src/home.js",
  "src/live-photo-browser.js",
  "src/personal-history.js",
  "src/site-shell.css",
  "src/site-shell.js",
  "src/styles.css",
  "src/toolbar-layout.css",
  "src/toolbar-layout.js",
  "src/workspace-layout.css",
  "src/workspace-layout.js",
  "src/vendor/html2canvas.min.js",
  "src/vendor/jszip.min.js",
  "src/vendor/lucide.min.js",
  "src/vendor/mp4box.all.min.js",
  "src/vendor/mp4muxer.js"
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
    await self.skipWaiting();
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
