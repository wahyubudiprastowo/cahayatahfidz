import { useAuth, useUser } from '@clerk/react';
import { useEffect, useRef } from 'react';
import { StorageService } from '../../services/storageService';
import { UserAccount } from '../../types';
import { useAppAuth } from './ClerkAuthContext';
import { getDirectGoogleSession } from '../../services/directGoogleAuth';

interface ClerkAccountBridgeProps {
  onAccountSynced?: (account: UserAccount) => void;
}

/** Syncs the signed-in Clerk identity into the Neon-backed account record. */
export function ClerkAccountBridge({ onAccountSynced }: ClerkAccountBridgeProps) {
  const { isLoaded: clerkLoaded, isSignedIn: clerkSignedIn, getToken: clerkGetToken } = useAuth();
  const { user } = useUser();
  const appAuth = useAppAuth();
  const directSession = getDirectGoogleSession();
  const isLoaded = appAuth.isLoaded || clerkLoaded;
  const isSignedIn = appAuth.isSignedIn || clerkSignedIn;
  const getToken = appAuth.isSignedIn ? appAuth.getToken : clerkGetToken;
  const lastSyncKey = useRef<string | null>(null);

  useEffect(() => {
    StorageService.configureCloudTokenProvider(isLoaded && isSignedIn ? getToken : null);
    return () => StorageService.configureCloudTokenProvider(null);
  }, [getToken, isLoaded, isSignedIn]);

  useEffect(() => {
    let pendingProfile: { whatsapp?: string; parentName?: string; childName?: string } | null = null;
    try {
      const raw = sessionStorage.getItem('cahaya_pending_registration_profile');
      pendingProfile = raw ? JSON.parse(raw) : null;
    } catch {
      pendingProfile = null;
    }
    const activeId = user?.id || directSession?.user?.id || appAuth.userId;
    const activeEmail = user?.primaryEmailAddress?.emailAddress || directSession?.user?.email || appAuth.userEmail || '';
    const activeName = user?.fullName || user?.firstName || directSession?.user?.displayName || 'Pengguna Cahaya Tahfiz';
    const syncKey = activeId ? `${activeId}:${activeEmail}:${pendingProfile ? JSON.stringify(pendingProfile) : ''}` : null;
    const cachedAccount = StorageService.getUserAccount();
    if (!isLoaded || !isSignedIn || !activeId || (lastSyncKey.current === syncKey && cachedAccount.isRegistered)) return;

    let cancelled = false;
    void (async () => {
      let token: string | null = null;
      let response: Response | null = null;
      let lastFailure = 'unknown';
      // Clerk can finish hydrating after the first React render and the Worker
      // can briefly be cold. Do not strand a valid session in Guest mode after
      // one transient 401/5xx response.
      for (const delay of [0, 300, 1000, 2500]) {
        if (delay) await new Promise((resolve) => window.setTimeout(resolve, delay));
        if (cancelled) return;
        token = await getToken();
        if (!token) {
          lastFailure = 'Clerk token belum tersedia';
          continue;
        }
        response = await fetch('/api/me/sync', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: activeEmail,
            displayName: pendingProfile?.parentName || activeName,
            whatsapp: pendingProfile?.whatsapp || null,
            childName: pendingProfile?.childName || null,
            referralCode: StorageService.getPendingReferralCode(),
          }),
        });
        if (response.ok) break;
        lastFailure = `${response.status} ${await response.text().catch(() => '')}`.slice(0, 240);
        response = null;
      }

      if (!response?.ok || !token || cancelled) {
        console.warn('[Clerk account sync] Neon sync belum berhasil:', lastFailure);
        return;
      }
      await response.json();
      if (pendingProfile) sessionStorage.removeItem('cahaya_pending_registration_profile');
      const email = activeEmail || `${activeId}@cahayatahfidz.user`;
      const provider = !user || user.externalAccounts?.some((account) => {
        const providerId = String(account.provider || account.providerUserId || '').toLowerCase();
        return providerId.includes('google');
      }) ? 'google' : 'email';
      StorageService.loginWithProvider(email, provider, activeName);

      // The API is the authority for the tier. The local account is only a
      // presentation cache so offline UI does not silently grant Pro access.
      const entitlementResponse = await fetch('/api/me/entitlements', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (entitlementResponse.ok) {
        const entitlements = await entitlementResponse.json();
        if (entitlements.tier === 'pro' || entitlements.tier === 'free') {
          StorageService.setServerAccountTier(entitlements.tier, activeId);
        }
      }
      const meResponse = await fetch('/api/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (meResponse.ok) {
        const mePayload = await meResponse.json();
        const role = String(mePayload.user?.role || 'user');
        if (['user', 'affiliate', 'guru', 'finance', 'admin', 'super_admin'].includes(role)) {
          StorageService.setAccountRole(role as NonNullable<UserAccount['role']>);
        }
      }
      const childrenResponse = await fetch('/api/children', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (childrenResponse.ok) {
        const childrenPayload = await childrenResponse.json();
        StorageService.syncChildrenFromCloud(childrenPayload.children || []);
      }
      const syncedAccount = StorageService.getUserAccount();
      lastSyncKey.current = syncKey;
      // App is mounted beside this bridge, so publish the authoritative
      // account update instead of leaving App's initial guest state stale.
      window.dispatchEvent(new CustomEvent('cahaya-account-synced', { detail: syncedAccount }));
      onAccountSynced?.(syncedAccount);
    })().catch((error) => {
      console.warn('[Clerk account sync]', error);
    });

    return () => {
      cancelled = true;
    };
  }, [getToken, isLoaded, isSignedIn, onAccountSynced, user]);

  return null;
}
