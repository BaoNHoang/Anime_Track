/// <reference lib="webworker" />
import { clientsClaim } from "workbox-core";
import { ExpirationPlugin } from "workbox-expiration";
import { createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { CacheFirst, NetworkFirst } from "workbox-strategies";
import { RELEASE_PUSH_NOTICE } from "../supabase/functions/_shared/pushNotice";
import { rewrites } from "../vercel.json";

declare let self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<unknown> };

self.skipWaiting();
clientsClaim();
precacheAndRoute(self.__WB_MANIFEST);

const appRoutes = new Set(rewrites.map(({ source }) => source));
registerRoute(
  ({ request, sameOrigin, url }) => sameOrigin && request.mode === "navigate" && appRoutes.has(url.pathname),
  createHandlerBoundToURL("/index.html")
);

registerRoute(
  ({ request, sameOrigin, url }) => sameOrigin && request.destination === "script"
    && /^\/assets\/[^/]+-[\w-]+\.js$/.test(url.pathname),
  new CacheFirst({
    cacheName: "banime-visited-scripts-v1",
    plugins: [
      {
        cacheWillUpdate: async ({ response }) => response.status === 200 &&
          /(?:java|ecma)script/i.test(response.headers.get("content-type") ?? "") ? response : null
      },
      new ExpirationPlugin({ maxEntries: 96, maxAgeSeconds: 30 * 24 * 60 * 60 })
    ]
  })
);

registerRoute(
  ({ request, sameOrigin, url }) => sameOrigin && request.destination === "image"
    && /^\/(?:avatars|banners|themes)\/.+\.webp$/.test(url.pathname),
  new CacheFirst({
    cacheName: "banime-appearance-v1",
    plugins: [new ExpirationPlugin({ maxEntries: 48, maxAgeSeconds: 30 * 24 * 60 * 60 })]
  })
);

registerRoute(
  ({ url }) => url.origin === "https://api.tenrai.org" && url.pathname.startsWith("/v1/"),
  new NetworkFirst({
    cacheName: "banime-catalog-v1",
    networkTimeoutSeconds: 3,
    plugins: [new ExpirationPlugin({ maxEntries: 120, maxAgeSeconds: 7 * 24 * 60 * 60 })]
  })
);

self.addEventListener("push", (event) => {
  event.waitUntil(Promise.all([
    self.registration.showNotification(RELEASE_PUSH_NOTICE.title, {
      body: RELEASE_PUSH_NOTICE.body,
      icon: "/icon.svg",
      badge: "/icon.svg",
      tag: RELEASE_PUSH_NOTICE.tag
    }),
    self.clients.matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => clients.forEach((client) => client.postMessage({ type: "banime:release-push" })))
  ]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = RELEASE_PUSH_NOTICE.url;
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = clients.find((client) => "focus" in client) as WindowClient | undefined;
    if (existing) {
      await existing.focus();
      existing.navigate(url);
      return;
    }
    await self.clients.openWindow(url);
  })());
});
