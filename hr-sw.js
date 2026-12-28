const prefix = "vk-hr-preview-";
const key = prefix + "ab7b8853cf488832";
const paths = [
  "hr.html",
  "hr.webmanifest",
  "assets/logo/vinakin-logo.svg",
  "assets/mascot2/bubble/vk-bub-dung.webp",
  "assets/mascot2/bubble/vk-bub-vay.webp",
  "assets/mascot2/gif/brand/vk-brand-16.gif",
  "assets/mascot2/brand/vk-brand-16-m.webp",
  "assets/mascot2/actions/clock.gif",
  "assets/mascot2/actions/clock.webp",
  "assets/logo/hr-192.png",
  "assets/logo/hr-512.png",
  "assets/crm/navigation.css",
  "fonts/arimo/Arimo-wght.ttf",
];
const files = new Set(paths.map((path) => new URL(path, self.location.href).href));
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(key);
      await cache.addAll([...files].map((url) => new Request(url, { cache: "reload" })));
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(prefix) && name !== key) await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  url.hash = "";
  if (event.request.method !== "GET" || !files.has(url.href)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(key);
      if (event.request.mode === "navigate") {
        try {
          const response = await fetch(event.request);
          if (response.ok) return response;
        } catch {}
      }
      return (await cache.match(url.href)) || fetch(event.request);
    })(),
  );
});
