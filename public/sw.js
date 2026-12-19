// Service Worker for Cahaya Tahfiz Anak (PWA & Android Launcher Background Push)
// Production builds stamp a content-derived revision into this cache name.
const CACHE_NAME = 'tahfiz-anak-v9-build';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icons/cahaya-tahfidz-logo.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch(() => {});
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key.startsWith('tahfiz-anak-') && key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // If local static asset or public data
  if (url.origin === location.origin) {
    // API responses must always come from the live Worker, never from a PWA cache.
    if (url.pathname.startsWith('/api/')) return;

    // Always check for the latest HTML shell so a new deployment cannot leave
    // users stuck on an old JS asset hash.
    const isAppShell = url.pathname === '/' || url.pathname === '/index.html';
    if (event.request.mode === 'navigate' || isAppShell) {
      // A game iframe is also a navigation. Never overwrite the app shell with it.
      const cacheKey = isAppShell ? '/index.html' : event.request;
      event.respondWith(
        fetch(event.request, isAppShell ? { cache: 'no-store' } : undefined)
          .then((response) => {
            if (response.ok) {
              const clone = response.clone();
              event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, clone)));
            }
            return response;
          })
          .catch(async () => (await caches.match(cacheKey)) || Response.error())
      );
      return;
    }

    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request)
          .then((response) => {
            const contentType = response.headers.get('content-type') || '';
            const expectsAsset = url.pathname.startsWith('/assets/') || /\.(?:js|mjs|css|json|png|jpg|jpeg|webp|svg|woff2?|mp3|mp4|wasm)$/i.test(url.pathname);
            const isPoisonedHtml = expectsAsset && contentType.includes('text/html');
            if (response.status === 200 && !isPoisonedHtml) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
            }
            return response;
          })
          .catch(() => cached || Response.error());
      })
    );
  }
});

// =========================================================================
// 🔔 PWA & ANDROID LAUNCHER BACKGROUND PUSH NOTIFICATIONS
// =========================================================================

// Background Push Event (Handles server/web push even when app is closed on Android)
self.addEventListener('push', (event) => {
  let payload = {
    title: '⭐ Semangat Murojaah Hari Ini!',
    body: 'Assalamu\'alaikum! Waktunya mengulang hafalan Al-Qur\'an bersama Lumi ✨',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: 'cahaya-tahfiz-push',
    data: { url: '/', tab: 'tahfiz' },
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon || '/icons/icon-192.png',
    badge: payload.badge || '/icons/icon-192.png',
    image: payload.image,
    vibrate: [200, 100, 200, 100, 200], // Distinctive pleasant vibration
    tag: payload.tag || 'cahaya-tahfiz-push',
    renotify: true,
    requireInteraction: true,
    data: payload.data || { url: '/' },
    actions: [
      { action: 'open_murojaah', title: '📖 Buka Murojaah' },
      { action: 'view_calendar', title: '📅 Cek Agenda Santri' },
    ],
  };

  event.waitUntil(
    self.registration.showNotification(payload.title, options)
  );
});

// Push subscription rotation: browsers may drop or replace the subscription.
// Re-subscribe immediately and tell open pages to sync the new endpoint to the
// authenticated server record (the service worker has no session token).
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    let subscription = event.newSubscription || null;
    try {
      if (!subscription) {
        const applicationServerKey = event.oldSubscription?.options?.applicationServerKey;
        subscription = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        });
      }
    } catch {
      try {
        const response = await fetch('/api/push/public-key', { cache: 'no-store' });
        const payload = await response.json();
        if (payload?.publicKey) {
          const padding = '='.repeat((4 - (payload.publicKey.length % 4)) % 4);
          const base64 = (payload.publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
          const raw = atob(base64);
          const applicationServerKey = Uint8Array.from(raw, (char) => char.charCodeAt(0));
          subscription = await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey,
          });
        }
      } catch {
        subscription = null;
      }
    }
    const serialized = subscription && typeof subscription.toJSON === 'function' ? subscription.toJSON() : subscription;
    const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clientList) {
      client.postMessage({ type: 'PUSH_SUBSCRIPTION_CHANGED', subscription: serialized });
    }
  })());
});

// Notification Click Handler (Works for Android App Launcher & Browser)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const action = event.action;
  const notifData = event.notification.data || {};
  let targetPath = notifData.url || '/';

  if (action === 'view_calendar') {
    targetPath = '/#/calendar';
  } else if (action === 'open_murojaah') {
    targetPath = '/#/tahfiz/murojaah';
  }

  if (targetPath === '/#murojaah' || targetPath === '/#/murojaah') targetPath = '/#/tahfiz/murojaah';
  try {
    const destination = new URL(targetPath, location.origin);
    targetPath = destination.origin === location.origin ? destination.pathname + destination.search + destination.hash : '/#/beranda';
  } catch { targetPath = '/#/beranda'; }

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If app window is already open, focus it and post message
      for (const client of clientList) {
        if ('focus' in client && ['/', '/index.html'].includes(new URL(client.url).pathname)) {
          client.postMessage({
            type: 'NOTIFICATION_CLICKED',
            action,
            data: { ...notifData, url: targetPath },
          });
          return client.focus();
        }
      }
      // Otherwise open new standalone window
      if (clients.openWindow) {
        return clients.openWindow(targetPath);
      }
    })
  );
});

// Message Listener for direct scheduling or service-worker-level triggers
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SCHEDULE_NOTIFICATION') {
    const { title, options } = event.data;
    self.registration.showNotification(title, {
      ...options,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      vibrate: [200, 100, 200],
    });
  }
});
