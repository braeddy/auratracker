/* Gestione delle notifiche push nel service worker (importato da sw.js generato da Workbox). */
self.addEventListener("push", (event) => {
  let data;
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "AuraTracker", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: data.tag,
      renotify: Boolean(data.tag),
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin) {
          // l'app è già aperta: la porta in primo piano e la sposta sull'indirizzo della notifica.
          // Se non ci riesce (finestra non controllata, capita su iPhone) apre l'indirizzo (dalla 2.8.1).
          try {
            const focused = await client.focus();
            if ("navigate" in focused) {
              const moved = await focused.navigate(url);
              if (moved) return;
            }
          } catch {
            /* sotto si apre l'indirizzo */
          }
          break;
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
