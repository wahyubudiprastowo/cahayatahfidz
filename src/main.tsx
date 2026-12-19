import { Component, type ReactNode } from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ClerkAuthContextBridge } from './components/auth/ClerkAuthContext';
import { consumePendingAdminSignIn, getAdminHash, isAdminRoute } from './services/adminAccess';
import { consumeDirectGoogleHashCallback } from './services/directGoogleAuth';

class AppLoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <main role="alert" className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#EEF8FF] p-6 text-center text-[#164C68]">
          <h1 className="text-xl font-black">Halaman belum dapat dimuat</h1>
          <p className="max-w-sm text-sm">Koneksi mungkin terputus atau aplikasi baru diperbarui. Muat ulang untuk mencoba lagi.</p>
          <button type="button" className="min-h-11 rounded-xl bg-[#164C68] px-5 py-2 text-sm font-bold text-white" onClick={() => window.location.reload()}>
            Muat ulang halaman
          </button>
        </main>
      );
    }
    return this.props.children;
  }
}

// Recover automatically once per session if Vite encounters a stale hashed chunk after deploy.
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    try {
      const key = 'cahaya:vite-preload-reload';
      if (!window.sessionStorage.getItem(key)) {
        window.sessionStorage.setItem(key, '1');
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  });
}

// Register Service Worker for PWA & Android launcher push notifications
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        // Registration successful & actively check for newest version
        reg.update();
        if (reg.installing) {
          console.log('Tahfiz Service Worker installing');
        } else if (reg.active) {
          console.log('Tahfiz Service Worker active & ready for Android push');
        }
      })
      .catch((err) => {
        console.log('SW registration note:', err);
      });
  });

  // Automatically refresh when a new service worker version activates so user gets fresh assets
  let refreshing = false;
  let wasControlled = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // First installation already has the current shell; avoid a second cold load.
    if (!wasControlled) { wasControlled = true; return; }
    if (!refreshing) {
      refreshing = true;
      window.location.reload();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !navigator.onLine) return;
    void navigator.serviceWorker.getRegistration().then(reg => reg?.update()).catch(() => {});
  });

  // Listen to message from SW notification click
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type === 'NOTIFICATION_CLICKED') {
      const { action, data } = event.data;
      if (action === 'view_calendar' || data?.url?.includes('calendar')) {
        window.location.hash = '#/calendar';
      } else if (action === 'open_murojaah' || data?.url?.includes('murojaah')) {
        window.location.hash = '#/tahfiz/murojaah';
      } else if (typeof data?.url === 'string') {
        try {
          const target = new URL(data.url, window.location.origin);
          if (target.origin === window.location.origin) {
            if (target.pathname === window.location.pathname) window.location.hash = target.hash || '#/beranda';
            else window.location.assign(target.href);
          }
        } catch { /* Invalid notification targets must not interrupt the application. */ }
      }
    }
  });
}

if (
  typeof window !== 'undefined' &&
  (window.location.hash.includes('id_token=') ||
    window.location.search.includes('code=') ||
    window.location.hash.includes('code='))
) {
  void consumeDirectGoogleHashCallback();
}
if (typeof window !== 'undefined' && consumePendingAdminSignIn() && !isAdminRoute()) {
  window.location.hash = getAdminHash();
}
const app = (
  <ClerkAuthContextBridge>
    <App />
  </ClerkAuthContextBridge>
);

createRoot(document.getElementById('root')!).render(<AppLoadBoundary>{app}</AppLoadBoundary>);

// Allow one automatic stale-chunk reload per boot. Clearing the guard after the
// app has mounted means a later deploy during the same session can still
// recover instead of showing a permanently broken route.
if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    try {
      window.sessionStorage.removeItem('cahaya:vite-preload-reload');
    } catch {
      // Private-mode storage failures must not break boot.
    }
  }, 5000);
}
