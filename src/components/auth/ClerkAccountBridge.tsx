import { useAuth, useUser } from '@clerk/react';
import { useEffect, useRef } from 'react';
import { StorageService } from '../../services/storageService';
import { UserAccount } from '../../types';

interface ClerkAccountBridgeProps {
  onAccountSynced?: (account: UserAccount) => void;
}

/** Syncs the signed-in Clerk identity into the Neon-backed account record. */
export function ClerkAccountBridge({ onAccountSynced }: ClerkAccountBridgeProps) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { user } = useUser();
  const lastSyncedUserId = useRef<string | null>(null);

  useEffect(() => {
    let pendingProfile: { whatsapp?: string; parentName?: string; childName?: string } | null = null;
    try {
      const raw = sessionStorage.getItem('cahaya_pending_registration_profile');
      pendingProfile = raw ? JSON.parse(raw) : null;
    } catch {
      pendingProfile = null;
    }
    if (!isLoaded || !isSignedIn || !user || (lastSyncedUserId.current === user.id && !pendingProfile)) return;

    let cancelled = false;
    void (async () => {
      const token = await getToken();
      if (!token || cancelled) return;

      const response = await fetch('/api/me/sync', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: user.primaryEmailAddress?.emailAddress || '',
          displayName: pendingProfile?.parentName || user.fullName || user.firstName || 'Pengguna Cahaya Tahfiz',
          whatsapp: pendingProfile?.whatsapp || null,
          childName: pendingProfile?.childName || null,
          referralCode: StorageService.getPendingReferralCode(),
        }),
      });

      if (!response.ok || cancelled) return;
      await response.json();
      if (pendingProfile) sessionStorage.removeItem('cahaya_pending_registration_profile');
      const email = user.primaryEmailAddress?.emailAddress || `${user.id}@clerk.user`;
      const provider = user.externalAccounts?.some((account) => {
        const providerId = String(account.provider || account.providerUserId || '').toLowerCase();
        return providerId.includes('google');
      }) ? 'google' : 'email';
      StorageService.loginWithProvider(email, provider, user.fullName || undefined);

      // The API is the authority for the tier. The local account is only a
      // presentation cache so offline UI does not silently grant Pro access.
      const entitlementResponse = await fetch('/api/me/entitlements', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (entitlementResponse.ok) {
        const entitlements = await entitlementResponse.json();
        if (entitlements.tier === 'pro' || entitlements.tier === 'free') {
          StorageService.setAccountTier(entitlements.tier);
        }
      }
      lastSyncedUserId.current = user.id;
      onAccountSynced?.(StorageService.getUserAccount());
    })().catch((error) => {
      console.warn('[Clerk account sync]', error);
    });

    return () => {
      cancelled = true;
    };
  }, [getToken, isLoaded, isSignedIn, onAccountSynced, user]);

  return null;
}
