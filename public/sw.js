// Long Loom service worker: shows watch alerts and opens the verdict when tapped.
// No offline caching on purpose: every page comes fresh from the network, so updates show at once.
// A new version of this file takes over immediately instead of waiting for every tab to close.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "Long Loom", body: event.data && event.data.text() }; }
  event.waitUntil(
    self.registration.showNotification(data.title || "Long Loom", {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: data.url || "/watch" },
      tag: data.url || "long-loom",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/watch";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) if (c.url === url && "focus" in c) return c.focus();
      return clients.openWindow(url);
    }),
  );
});
