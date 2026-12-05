import { useEffect, useRef } from 'react';
import { StorageService } from '../../services/storageService';
import { UserAccount } from '../../types';
import { useAppAuth } from './ClerkAuthContext';
import { getDirectGoogleSession } from '../../services/directGoogleAuth';

interface ClerkAccountBridgeProps {
  onAccountSynced?: (account: UserAccount) => void;
}

/** Syncs the signed-in Google identity into the Neon-backed account record. */
export function ClerkAccountBridge({ onAccountSynced }: ClerkAccountBridgeProps) {
  const { isLoaded, isSignedIn, userId, userEmail, getToken } = useAppAuth();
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
    const directSession = getDirectGoogleSession();
    const activeId = directSession?.user?.id || userId;
    const activeEmail = directSession?.user?.email || userEmail || '';
    const activeName = directSession?.user?.displayName || 'Pengguna Cahaya Tahfiz';
    const syncKey = activeId ? `${activeId}:${activeEmail}:${pendingProfile ? JSON.stringify(pendingProfile) : ''}` : null;
    const cachedAccount = StorageService.getUserAccount();
    if (!isLoaded || !isSignedIn || !activeId || (lastSyncKey.current === syncKey && cachedAccount.isRegistered)) return;

    let cancelled = false;
    void (async () => {
      let token: string | null = null;
      let response: Response | null = null;
      let lastFailure = 'unknown';

      for (const delay of [0, 300, 1000, 2500]) {
        if (delay) await new Promise((resolve) => window.setTimeout(resolve, delay));
        if (cancelled) return;
        token = await getToken();
        if (!token) {
          lastFailure = 'Token sesi Google belum tersedia';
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
        console.warn('[Google account sync] Neon sync belum berhasil:', lastFailure);
        return;
      }
      await response.json();
      if (pendingProfile) sessionStorage.removeItem('cahaya_pending_registration_profile');
      const email = activeEmail || `${activeId}@cahayatahfidz.user`;
      StorageService.loginWithProvider(email, 'google', activeName);

      const entitlementResponse = await fetch('/api/me/entitlements', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (entitlementResponse.ok) {
        const entitlements = await entitlementResponse.json();
        if (entitlements.tier === 'pro' || entitlements.tier === 'free') {
          StorageService.setServerAccountTier(entitlements.tier, activeId);
        }
      }

      lastSyncKey.current = syncKey;
      onAccountSynced?.(StorageService.getUserAccount());
    })().catch((error) => {
      console.warn('[Google account sync] gagal:', error);
    });

    return () => {
      cancelled = true;
    };
  }, [getToken, isLoaded, isSignedIn, onAccountSynced, userEmail, userId]);

  return null;
}
