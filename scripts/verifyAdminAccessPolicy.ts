import assert from 'node:assert/strict';
import { roleChangeError, revokeProError, suspendUserError, resetPasswordError } from '../src/services/adminAccessPolicy';
import { publishedPlans } from '../src/config/pricing';

assert.equal(roleChangeError('admin', 'a', 'user', 'b', 'guru'), null);
assert.equal(roleChangeError('admin', 'a', 'user', 'b', 'finance'), null);
assert.match(roleChangeError('admin', 'a', 'user', 'b', 'admin') || '', /super admin/);
assert.match(roleChangeError('admin', 'a', 'admin', 'b', 'user') || '', /super admin/);
assert.match(roleChangeError('admin', 'a', 'user', 'a', 'guru') || '', /sendiri/);
assert.equal(roleChangeError('super_admin', 'a', 'admin', 'b', 'super_admin'), null);
assert.equal(revokeProError('admin', 'a', 'user', 'b'), null);
assert.match(revokeProError('admin', 'a', 'admin', 'b') || '', /super admin/);
assert.match(revokeProError('admin', 'a', 'user', 'a') || '', /sendiri/);
assert.equal(revokeProError('super_admin', 'a', 'super_admin', 'a'), null);
assert.equal(suspendUserError('admin', 'a', 'user', 'b'), null);
assert.match(suspendUserError('admin', 'a', 'super_admin', 'b') || '', /super admin/);
assert.match(suspendUserError('super_admin', 'a', 'user', 'a') || '', /sendiri/);
assert.match(resetPasswordError('admin', 'a', 'super_admin', 'b') || '', /super admin/);
assert.equal(resetPasswordError('admin', 'a', 'user', 'b'), null);

const yearly = publishedPlans([{ plan_key: '1_year', price_idr: 249000, original_price_idr: 299000 }]).find(plan => plan.id === '1_year');
assert.equal(yearly?.priceIdr, 249000);
assert.equal(yearly?.originalPriceIdr, 299000);
assert.equal(yearly?.discountPercent, 17);
assert.equal(yearly?.monthlyEquivalentIdr, 'Rp 20.750');
assert.equal(publishedPlans([]).find(plan => plan.id === '1_year')?.priceIdr, 299000);
assert.equal(publishedPlans([]).find(plan => plan.id === '1_year')?.discountPercent, 49);
assert.equal(publishedPlans([{ plan_key: '1_year', price_idr: 249000, original_price_idr: null }]).find(plan => plan.id === '1_year')?.discountPercent, undefined);
console.log('Admin role, PRO revocation, and public pricing policy: OK');
