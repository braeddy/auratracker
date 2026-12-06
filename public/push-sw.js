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

/*
 * Chrome (soprattutto su Android) a volte rinnova l'abbonamento da solo: senza questo il server continuava a
 * mandare al vecchio indirizzo e le notifiche non arrivavano più (dalla 2.12.1). Si riabbona e lo dice al server;
 * se non ci riesce, ci pensa l'app alla prossima apertura (syncPush).
 */
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      let sub = event.newSubscription;
      if (!sub) {
        let key = event.oldSubscription && event.oldSubscription.options && event.oldSubscription.options.applicationServerKey;
        if (!key) {
          const res = await fetch("/api/push/key", { credentials: "same-origin" });
          key = res.ok ? (await res.json()).publicKey : null;
        }
        if (!key) return;
        if (typeof key === "string") key = Uint8Array.from(atob(key.replaceAll("-", "+").replaceAll("_", "/")), (ch) => ch.charCodeAt(0));
        sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      }
      await fetch("/api/push/subscribe", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
    })().catch(() => {}),
  );
});
