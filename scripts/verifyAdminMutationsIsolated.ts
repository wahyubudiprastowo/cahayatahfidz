/** Exercises real Worker admin mutations against a throwaway Neon branch.
 * Clerk CLI mints a token for the owner session; it is never persisted. */
import 'dotenv/config';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { neon } from '@neondatabase/serverless';
import worker from '../worker';

const branchUrl = process.env.TEST_DATABASE_URL;
const productionUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
const email = process.argv[2];
if (!branchUrl || !productionUrl || !email || !process.argv.includes('--isolated-branch')) {
  throw new Error('TEST_DATABASE_URL, email akun admin, dan --isolated-branch wajib diisi.');
}
const host = (url: string) => new URL(url).hostname.replace('-pooler.', '.');
if (host(branchUrl) === host(productionUrl)) throw new Error('Database uji sama dengan production.');
if (!process.env.CLERK_SECRET_KEY) throw new Error('CLERK_SECRET_KEY tidak tersedia.');

const clerk = (args: string[]) => JSON.parse(execFileSync('npx', ['-y', 'clerk@latest', ...args], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 4 * 1024 * 1024,
}));
const users = clerk(['users', 'list', '--email-address', email, '--json']);
const owner = users.data?.find((user: any) => user.email_addresses?.some((address: any) => address.email_address?.toLowerCase() === email.toLowerCase()));
assert.ok(owner, 'Akun admin tidak ditemukan oleh Clerk CLI.');
const sessions = clerk(['api', `/sessions?user_id=${encodeURIComponent(owner.id)}&limit=20`]);
const session = sessions.find((item: any) => item.user_id === owner.id && item.status === 'active');
assert.ok(session, 'Sesi admin Clerk tidak aktif.');
const issued = clerk(['api', `/sessions/${session.id}/tokens`, '-X', 'POST', '-d', '{}', '--yes']);
const token = issued.jwt || issued.token;
assert.equal(typeof token, 'string');

const sql = neon(branchUrl);
await sql.query(`insert into users (clerk_user_id, role, tier) values ($1, 'super_admin', 'pro')
  on conflict (clerk_user_id) do update set role = 'super_admin', tier = 'pro'`, [owner.id]);
const marker = `admin-policy-${randomUUID()}`;
const [target] = await sql.query(`insert into users (clerk_user_id, role, tier) values ($1, 'user', 'pro') returning id`, [marker]);
await sql.query(`insert into subscriptions (user_id, provider, provider_subscription_id, plan_key, status, starts_at)
  values ($1, 'test', $2, '1_month', 'active', now())`, [target.id, marker]);

const env = { DATABASE_URL: branchUrl, CLERK_SECRET_KEY: process.env.CLERK_SECRET_KEY, MIDTRANS_SERVER_KEY: 'isolated-midtrans-test-key',
  ASSETS: { fetch: async () => new Response('missing', { status: 404 }) } };
async function call(path: string, method = 'GET', body?: Record<string, unknown>) {
  const response = await worker.fetch(new Request(`https://isolated.test${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }), env);
  return { response, payload: await response.json().catch(() => ({})) as any };
}

assert.equal((await call('/api/admin/me')).payload.admin.role, 'super_admin');
assert.equal((await call(`/api/admin/users/${target.id}/role`, 'POST', { role: 'guru' })).response.status, 200);
assert.equal((await sql.query(`select role from users where id = $1`, [target.id]))[0].role, 'guru');
assert.equal((await call('/api/admin/pricing/plans', 'PUT', { planKey: '1_month', priceIdr: 45000, originalPriceIdr: 40000 })).response.status, 400);
assert.equal((await call('/api/admin/pricing/plans', 'PUT', { planKey: '1_month', priceIdr: 45000, originalPriceIdr: 49000 })).response.status, 200);
const catalog = await call('/api/pricing/plans');
assert.equal(catalog.payload.plans.find((plan: any) => plan.id === '1_month')?.priceIdr, 45000);
assert.equal(catalog.payload.plans.find((plan: any) => plan.id === '1_month')?.originalPriceIdr, 49000);
assert.equal((await call(`/api/admin/users/${target.id}/pro/revoke`, 'POST', { reason: 'Pencabutan akses uji terisolasi' })).response.status, 200);
const [state] = await sql.query(`select tier, is_suspended, pro_revoked_at is not null as revoked,
  (select count(*)::int from subscriptions where user_id = $1 and status = 'active') as active_subscriptions
  from users where id = $1`, [target.id]);
assert.deepEqual([state.tier, state.is_suspended, state.revoked, state.active_subscriptions], ['free', false, true, 0]);
const [audit] = await sql.query(`select count(*)::int as count from admin_audit_logs
  where target_user_id = $1 and action in ('user_role_change', 'revoke_pro')`, [target.id]);
assert.equal(audit.count, 2);
const orderId = `isolated-${randomUUID()}`;
await sql.query(`insert into payments (user_id, provider, provider_payment_id, invoice_number, plan_key, amount_minor, currency, status, created_at)
  values ($1, 'midtrans', $2, $2, '1_month', 45000, 'IDR', 'pending', now() - interval '1 hour')`, [target.id, orderId]);
const grossAmount = '45000.00';
const statusCode = '200';
const signature = createHash('sha512').update(`${orderId}${statusCode}${grossAmount}${env.MIDTRANS_SERVER_KEY}`).digest('hex');
assert.equal((await call('/api/webhooks/midtrans', 'POST', {
  order_id: orderId, status_code: statusCode, gross_amount: grossAmount,
  signature_key: signature, transaction_status: 'settlement',
})).response.status, 200);
const [afterWebhook] = await sql.query(`select tier, (select count(*)::int from subscriptions where user_id=$1 and status='active') as active_subscriptions,
  (select count(*)::int from admin_audit_logs where target_user_id=$1 and action='payment_after_pro_revocation') as late_payment_audits
  from users where id=$1`, [target.id]);
assert.deepEqual([afterWebhook.tier, afterWebhook.active_subscriptions, afterWebhook.late_payment_audits], ['free', 0, 1]);
const [grantTarget] = await sql.query(`insert into users (clerk_user_id, role, tier) values ($1, 'user', 'free') returning id`, [`grant-${marker}`]);
const pendingInvoice = `pending-${randomUUID()}`;
const [pendingPayment] = await sql.query(`insert into payments (user_id, provider, provider_payment_id, invoice_number, plan_key, amount_minor, currency, status)
  values ($1, 'midtrans', $2, $2, '1_month', 45000, 'IDR', 'pending') returning id`, [grantTarget.id, pendingInvoice]);
assert.equal((await call(`/api/admin/payments/${pendingPayment.id}/verify`, 'POST', { status: 'paid' })).response.status, 409);
assert.equal((await sql.query(`select status from payments where id=$1`, [pendingPayment.id]))[0].status, 'pending');
const grant = await call('/api/admin/subscriptions/assign', 'POST', { userId: grantTarget.id, planKey: '1_month', notes: 'Beasiswa uji terisolasi' });
assert.equal(grant.response.status, 201);
const [grantedState] = await sql.query(`select u.tier,
  (select count(*)::int from subscriptions where user_id=u.id and provider='admin_manual' and status='active') as grants,
  (select count(*)::int from payments where user_id=u.id and provider='admin_manual') as fake_payments
  from users u where u.id=$1`, [grantTarget.id]);
assert.deepEqual([grantedState.tier, grantedState.grants, grantedState.fake_payments], ['pro', 1, 0]);
assert.equal((await call('/api/admin/alerts')).response.status, 200);
const report = await call('/api/admin/reports');
assert.equal(report.response.status, 200);
const broadcast = await call('/api/admin/broadcasts', 'POST', { title: 'Pengumuman uji', content: 'Hanya di cabang uji', category: 'feature_update', audience: 'all', isPushNotification: true });
assert.equal(broadcast.response.status, 201);
assert.equal(broadcast.payload.broadcast.is_push_notification, false);
const [ownerRow] = await sql.query(`select id from users where clerk_user_id = $1`, [owner.id]);
await sql.query(`insert into subscriptions (user_id, provider, provider_subscription_id, plan_key, status, starts_at)
  values ($1, 'test', $2, '1_month', 'active', now())`, [ownerRow.id, `self-${marker}`]);
assert.equal((await call(`/api/admin/users/${ownerRow.id}/pro/revoke`, 'POST', { reason: 'Pencabutan PRO akun super admin sendiri' })).response.status, 200);
const [selfState] = await sql.query(`select role, tier, is_suspended from users where id = $1`, [ownerRow.id]);
assert.deepEqual([selfState.role, selfState.tier, selfState.is_suspended], ['super_admin', 'free', false]);
assert.equal((await call('/api/admin/me')).response.status, 200);
console.log('Isolated Worker + Clerk CLI: role, pricing, revoke, webhook, payment guard, grant, alerts, broadcast passed');
