import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';

interface SWNotificationAction {
  action: string;
  title: string;
}

interface SWGlobal {
  __WB_MANIFEST: Array<{ url: string; revision: string | null } | string>;
  skipWaiting: () => Promise<void>;
  registration: {
    showNotification: (
      title: string,
      options?: NotificationOptions & { vibrate?: number[]; actions?: SWNotificationAction[]; data?: unknown },
    ) => Promise<void>;
  };
  clients: {
    matchAll: (options?: { type?: string; includeUncontrolled?: boolean }) => Promise<
      Array<{ url: string; focus: () => Promise<void>; navigate?: (url: string) => Promise<void> }>
    >;
    openWindow: (url: string) => Promise<void>;
  };
  addEventListener: (type: string, listener: (event: unknown) => void) => void;
}

const sw = self as unknown as SWGlobal;

cleanupOutdatedCaches();
const wbManifest = (self as unknown as SWGlobal).__WB_MANIFEST || [];
precacheAndRoute(wbManifest);

sw.addEventListener('install', () => {
  void sw.skipWaiting();
});

sw.addEventListener('activate', (event: unknown) => {
  const extendable = event as { waitUntil?: (p: Promise<unknown>) => void };
  if (extendable.waitUntil) {
    extendable.waitUntil(Promise.resolve(clientsClaim()));
  } else {
    clientsClaim();
  }
});

sw.addEventListener('push', (event: unknown) => {
  const pushEvent = event as {
    data?: { json: () => unknown; text: () => string };
    waitUntil: (p: Promise<unknown>) => void;
  };

  let title = '💙 Cris Control Medicamentos';
  let body = 'Tienes un recordatorio pendiente para el cuidado de Cristopher.';
  let tag = 'cris-control';
  let url = '/';

  if (pushEvent.data) {
    try {
      const parsed = pushEvent.data.json() as {
        title?: string;
        body?: string;
        tag?: string;
        url?: string;
      };
      if (parsed.title) title = parsed.title;
      if (parsed.body) body = parsed.body;
      if (parsed.tag) tag = parsed.tag;
      if (parsed.url) url = parsed.url;
    } catch {
      body = pushEvent.data.text() || body;
    }
  }

  pushEvent.waitUntil(
    sw.registration.showNotification(title, {
      body,
      tag,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      vibrate: [200, 100, 200],
      requireInteraction: true,
      data: { url },
    }),
  );
});

sw.addEventListener('notificationclick', (event: unknown) => {
  const notifEvent = event as {
    notification: { close: () => void; data?: { url?: string } };
    waitUntil: (p: Promise<unknown>) => void;
  };

  notifEvent.notification.close();
  const targetUrl = notifEvent.notification.data?.url || '/';

  notifEvent.waitUntil(
    sw.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            return client.focus();
          }
        }
        return sw.clients.openWindow(targetUrl);
      }),
  );
});
