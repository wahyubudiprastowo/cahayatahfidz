import type { UserAccount } from '../types';

type EntitlementCache = Pick<UserAccount, 'serverTier' | 'serverEntitlementUserId'>;

/** Local account data is a presentation cache; Clerk identity and server tier must agree. */
export function getVerifiedAccountTier(
  isSignedIn: boolean,
  clerkUserId: string | null,
  account: EntitlementCache,
): 'guest' | 'free' | 'pro' {
  if (!isSignedIn || !clerkUserId) return 'guest';
  return account.serverTier === 'pro' && account.serverEntitlementUserId === clerkUserId ? 'pro' : 'free';
}
