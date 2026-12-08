/* Banana Gym: rest-end push, imported into the Workbox service worker (vite.config.ts importScripts). */
/* global self, clients, caches */

const PUSH_ID_CACHE = 'banana-push';
const PUSH_ID_KEY = 'push-id';

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // iPhone rule: every push must show a notification, so fall through to the default text
  }
  const title = data.title || 'Koniec przerwy';
  // Android: vibrate and stay until tapped, so the end of rest is noticed on a locked phone (0.9.36).
  // iPhone ignores both. The monthly summary stays a plain, dismissable notification.
  const isRest = !data.tag || data.tag === 'rest';
  // Diagnostics (0.9.37): tell the server when the push really reached the phone.
  const ack = data.sentAt
    ? caches
        .open(PUSH_ID_CACHE)
        .then((c) => c.match('meta'))
        .then((r) => (r ? r.json() : null))
        .then((meta) =>
          meta && meta.url
            ? fetch(meta.url + '/push-ack', {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify({ sentAt: data.sentAt, receivedAt: Date.now(), ua: (self.navigator && self.navigator.userAgent) || '' }),
              })
            : null,
        )
        .catch(() => null)
    : Promise.resolve();
  event.waitUntil(Promise.all([ack, self.registration.showNotification(title, {
      body: data.body || 'Czas na kolejną serię',
      icon: 'pwa-192x192.png',
      // Android draws the badge from its alpha channel only: white banana on transparent (0.9.38).
      badge: 'badge-96.png',
      // 'month' = the 1st-of-month summary (0.9.34); it must not replace a rest notification.
      tag: data.tag || 'rest',
      renotify: true,
      silent: false,
      vibrate: isRest ? [300, 150, 300, 150, 300] : undefined,
      requireInteraction: isRest,
      data: { url: data.url || '#/trening' },
    })]),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '#/trening', self.registration.scope).href;
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.startsWith(self.registration.scope) && 'focus' in c) {
          return c.focus().then((w) => (w && 'navigate' in w ? w.navigate(target).catch(() => w) : w));
        }
      }
      return clients.openWindow(target);
    }),
  );
});

// The browser rotated the subscription: re-subscribe and tell the server under the same device id.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PUSH_ID_CACHE);
      const hit = await cache.match(PUSH_ID_KEY);
      if (!hit) return;
      const meta = await (await cache.match('meta'))?.json().catch(() => null);
      if (!meta) return;
      const id = await hit.text();
      const options = event.oldSubscription?.options ?? { userVisibleOnly: true, applicationServerKey: meta.vapid };
      const sub = event.newSubscription ?? (await self.registration.pushManager.subscribe(options));
      await fetch(meta.url + '/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ id, subscription: sub.toJSON() }),
      });
    })(),
  );
});
