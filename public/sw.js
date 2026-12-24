// Affiche les notifications du personnel ; aucune page n'est mise en cache.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let n = {};
  try {
    n = e.data.json();
  } catch {}
  e.waitUntil(
    self.registration.showNotification(n.title || "Yami", {
      body: n.body || "Ouvrez Yami pour voir les commandes.",
      tag: n.tag,
      renotify: !!n.tag,
      requireInteraction: true,
      vibrate: [300, 100, 300, 100, 300],
      icon: "/icon-192.png",
      data: n.url || "/pro",
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const path = e.notification.data;
  e.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((tabs) => {
        const open = tabs.find((t) => new URL(t.url).pathname === path);
        return open ? open.focus() : self.clients.openWindow(path);
      }),
  );
});
