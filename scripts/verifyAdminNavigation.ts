import assert from 'node:assert/strict';
import { canSeeAdminTab, getVisibleAdminTabGroups } from '../src/components/admin/adminNavigation';

const financeTabs = getVisibleAdminTabGroups('finance').flatMap(group => group.tabs.map(tab => tab.value));
assert.deepEqual(financeTabs, ['payments_tracking', 'affiliate_stats', 'audit_logs', 'reports_analytics']);
assert.equal(financeTabs.length, 4);
assert.equal(canSeeAdminTab('finance', 'active_subscriptions'), false);
assert.equal(canSeeAdminTab('finance', 'payments_tracking'), true);
assert.equal(getVisibleAdminTabGroups('admin').flatMap(group => group.tabs).length, 9);
assert.equal(getVisibleAdminTabGroups('super_admin').flatMap(group => group.tabs).length, 9);
assert.deepEqual(getVisibleAdminTabGroups('teacher'), []);
console.log('Admin navigation roles: OK');
