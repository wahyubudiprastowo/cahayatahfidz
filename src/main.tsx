import { AuthenticateWithRedirectCallback, ClerkProvider } from '@clerk/react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ClerkAccountBridge } from './components/auth/ClerkAccountBridge';
import { ClerkAuthContextBridge } from './components/auth/ClerkAuthContext';

// Register Service Worker for PWA & Android launcher push notifications
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        // Registration successful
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

  // Listen to message from SW notification click
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type === 'NOTIFICATION_CLICKED') {
      const { action, data } = event.data;
      if (action === 'view_calendar' || data?.url?.includes('calendar')) {
        window.location.hash = '#/calendar';
      } else if (action === 'open_murojaah' || data?.url?.includes('murojaah')) {
        window.location.hash = '#/murojaah';
      }
    }
  });
}

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
const isClerkCallback = typeof window !== 'undefined' && window.location.pathname === '/sso-callback';
const app = publishableKey ? (
  <ClerkProvider publishableKey={publishableKey} afterSignOutUrl="/">
    <ClerkAuthContextBridge>
      {isClerkCallback ? <AuthenticateWithRedirectCallback /> : <><ClerkAccountBridge /><App /></>}
    </ClerkAuthContextBridge>
  </ClerkProvider>
) : (
  <App />
);

createRoot(document.getElementById('root')!).render(app);
