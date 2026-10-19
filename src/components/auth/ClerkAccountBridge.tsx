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
    if (!isLoaded || !isSignedIn || !user || lastSyncedUserId.current === user.id) return;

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
          displayName: user.fullName || user.firstName || 'Pengguna Cahaya Tahfiz',
          referralCode: StorageService.getPendingReferralCode(),
        }),
      });

      if (!response.ok || cancelled) return;
      const payload = await response.json();
      const email = user.primaryEmailAddress?.emailAddress || `${user.id}@clerk.user`;
      const account = StorageService.loginWithProvider(email, 'email', user.fullName || undefined);
      if (payload.user?.tier === 'pro' || payload.user?.tier === 'free') {
        StorageService.setAccountTier(payload.user.tier);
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
