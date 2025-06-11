/* Axya's push messages on this device. A message is { id, title, body, url, tag, kind }, sent by the server encrypted to this browser (backend/src/notifications/web-push.ts). It is shown at once; a newer one about the same thing (the same tag: a chat's messages, a comment thread) replaces the older. Pressing it brings an open Axya tab to the place it is about, or opens one. This worker does nothing else: no caching, no fetch handling. */

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = {};
  }
  const title = typeof message.title === "string" && message.title ? message.title : "Axya";
  const url = typeof message.url === "string" && message.url.startsWith("/") ? message.url : "/notifications";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof message.body === "string" ? message.body : "",
      /* renotify is only allowed with a tag. */
      ...(typeof message.tag === "string" && message.tag ? { tag: message.tag, renotify: true } : {}),
      icon: "/branding/DarkFavicon/android-chrome-192x192.png",
      data: { url, id: message.id },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data && event.notification.data.url ? event.notification.data.url : "/notifications", self.location.origin);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === url.origin);
      if (open) {
        await open.focus();
        if ("navigate" in open) await open.navigate(url.href).catch(() => undefined);
        return;
      }
      await self.clients.openWindow(url.href);
    })(),
  );
});
