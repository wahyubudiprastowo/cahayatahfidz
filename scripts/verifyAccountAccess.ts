import assert from 'node:assert/strict';
import { getVerifiedAccountTier } from '../src/services/accountAccess';

const proCache = { serverTier: 'pro' as const, serverEntitlementUserId: 'user-pro' };
assert.equal(getVerifiedAccountTier(false, null, proCache), 'guest', 'A stale local PRO cache cannot unlock Coach.');
assert.equal(getVerifiedAccountTier(true, 'other-user', proCache), 'free', 'Entitlements cannot leak across Clerk users.');
assert.equal(getVerifiedAccountTier(true, 'user-pro', proCache), 'pro');
assert.equal(getVerifiedAccountTier(true, 'user-pro', { serverTier: 'free', serverEntitlementUserId: 'user-pro' }), 'free');
assert.equal(getVerifiedAccountTier(true, 'user-pro', { serverTier: 'pro' }), 'free', 'Legacy unbound cache cannot unlock Coach.');
console.log('Verified account-tier routing passed.');
