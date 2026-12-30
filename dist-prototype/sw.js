/*
 * The service worker: push notifications, and nothing else
 * (specs/14-notifications.md). It deliberately has no "fetch" handler and no
 * cache, so nobody is ever stuck on an old version of the app.
 */

/** A path in this app. Anything else becomes the home page. */
function safePath(url) {
  if (typeof url !== "string" || !url.startsWith("/")) return "/";
  try {
    const target = new URL(url, self.location.origin);
    if (target.origin !== self.location.origin) return "/";
    return target.pathname + target.search + target.hash;
  } catch {
    return "/";
  }
}

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data?.json() ?? {};
  } catch {
    // Shown with the default text. A browser expects every push to be shown.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || "טוקבק", {
      body: message.body || "",
      icon: message.icon || "/icons/icon-192.png?v=3",
      badge: message.badge || "/icons/badge-72.png?v=3",
      tag: message.tag,
      dir: "rtl",
      lang: "he",
      data: { url: safePath(message.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(openPage(safePath(event.notification.data?.url)));
});

async function openPage(url) {
  const windows = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  for (const client of windows) {
    try {
      await client.focus();
      // Refused for a page that was open before this worker was installed.
      if (await client.navigate(url)) return;
    } catch {
      // Try the next window, and then a new one.
    }
  }
  await self.clients.openWindow(url);
}
