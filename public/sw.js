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
      requireInteraction: !!n.urgent,
      vibrate: [300, 100, 300, 100, 300],
      icon: "/icon-192.png",
      data: n.url || "/pro",
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = new URL(e.notification.data, self.location.origin);
  e.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((tabs) => {
        const open = tabs.find(
          (t) => new URL(t.url).pathname === target.pathname,
        );
        if (!open) return self.clients.openWindow(target.href);
        return open
          .focus()
          .then((t) => (target.hash ? t.navigate(target.href) : t));
      }),
  );
});
