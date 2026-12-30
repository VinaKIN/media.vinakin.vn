// Chỉ lưu giao diện tĩnh. Hồ sơ của bản thử nằm trong kho riêng của trình duyệt.
const entry = new URL("./marketing-pheu.html", self.location.href);
const cacheName = "vk-marketing-b-shell-2";
const shared = [
  "marketing-pheu.webmanifest",
  "assets/logo/vinakin-logo.svg",
  "assets/logo/hr-192.png",
  "assets/logo/hr-512.png",
].map((name) => new URL(name, entry).href);
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((c) =>
        c.addAll(
          [entry, ...shared].map((u) => new Request(u, { cache: "reload" })),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const r = event.request;
  const url = new URL(r.url);
  if (r.method === "GET" && shared.includes(url.href)) {
    event.respondWith(
      caches
        .open(cacheName)
        .then(async (cache) => (await cache.match(r)) || fetch(r)),
    );
    return;
  }
  if (
    r.method !== "GET" ||
    r.mode !== "navigate" ||
    url.origin !== entry.origin ||
    url.pathname !== entry.pathname
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      try {
        const response = await fetch(r);
        if (
          response.ok &&
          !response.redirected &&
          response.headers.get("content-type")?.includes("text/html") &&
          (!url.search || url.search === "?entry=sale")
        ) {
          await cache.put(entry, response.clone()).catch(() => {});
        }
        return response;
      } catch (error) {
        const saved = await cache.match(entry);
        if (saved) return saved;
        throw error;
      }
    })(),
  );
});
