/** Read-only production smoke. Clerk CLI discovers an active session and mints
 * a short-lived token for this invocation; no JWT is read from or saved to .env. */
import 'dotenv/config';
import { execFileSync } from 'node:child_process';

const email = process.argv[2]?.trim();
const baseUrl = (process.argv.find((argument, index) => index > 2 && /^https?:\/\//.test(argument)) || 'https://cahayatahfidz.brightacademy.sch.id').replace(/\/$/, '');
const releaseChecks = process.argv.includes('--admin-release');
const allAdminChecks = process.argv.includes('--all-admin');
const safeWriteChecks = process.argv.includes('--safe-write-checks');
if (!email) throw new Error('Gunakan: npx tsx scripts/clerkCliProductionSmoke.ts <email-akun-uji>');

function clerkJson(args: string[]): any {
  return JSON.parse(execFileSync('npx', ['-y', 'clerk@latest', ...args], {
    encoding: 'utf8', maxBuffer: 4 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
  }));
}

const checks = clerkJson(['doctor', '--json']);
if (checks.some((check: any) => check.status === 'fail')) throw new Error('Clerk CLI doctor gagal.');
const project = checks.find((check: any) => check.name === 'Project linked');
if (project?.status !== 'pass') throw new Error('Repo belum di-link ke aplikasi Clerk. Jalankan clerk link terlebih dahulu.');
const users = clerkJson(['users', 'list', '--instance', 'prod', '--email-address', email, '--json']);
const user = users.data?.find((item: any) => item.email_addresses?.some((address: any) => address.email_address?.toLowerCase() === email.toLowerCase()));
if (!user) throw new Error('Akun uji tidak ditemukan di Clerk production.');
const sessions = clerkJson(['api', `/sessions?user_id=${encodeURIComponent(user.id)}&limit=20`, '--instance', 'prod']);
const session = sessions.find((item: any) => item.status === 'active' && item.user_id === user.id);
if (!session) throw new Error('Tidak ada sesi Clerk aktif untuk akun uji.');
const issued = clerkJson(['api', `/sessions/${session.id}/tokens`, '--instance', 'prod', '-X', 'POST', '-d', '{}', '--yes']);
const token = issued.jwt || issued.token;
if (typeof token !== 'string' || !token) throw new Error('Clerk CLI tidak mengembalikan token sesi sementara.');

const adminPaths = ['/api/admin/users', '/api/admin/payments', '/api/admin/subscriptions', '/api/admin/reports', '/api/admin/audit', '/api/admin/affiliate/payouts', '/api/admin/affiliate/stats', '/api/admin/promo-codes', '/api/admin/discount-codes', '/api/admin/alerts', '/api/admin/children', '/api/admin/broadcasts', '/api/admin/daily-encouragements', '/api/admin/teacher-assignments'];
let adminId = '';
for (const path of ['/api/me/entitlements', '/api/admin/me', ...(allAdminChecks ? [...adminPaths, '/api/pricing/plans'] : releaseChecks ? ['/api/admin/users', '/api/admin/subscriptions', '/api/pricing/plans'] : [])]) {
  const response = await fetch(`${baseUrl}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const payload = await response.json().catch(() => ({}));
  if (path === '/api/admin/me' && response.ok) adminId = String(payload.admin?.id || '');
  const status = path.endsWith('/entitlements') ? `tier=${payload.tier || 'unknown'}` : path.endsWith('/admin/me') ? `role=${payload.admin?.role || 'none'}` : `ok=${response.ok}`;
  console.log(`${path}: HTTP ${response.status} ${status}`);
  if (path.endsWith('/entitlements') && !response.ok) throw new Error('Entitlement smoke gagal.');
  if ((releaseChecks || allAdminChecks) && !response.ok) throw new Error(`Release smoke gagal: ${path}`);
  if (releaseChecks && path.endsWith('/pricing/plans') && (!Array.isArray(payload.plans) || payload.plans.length !== 4)) throw new Error('Daftar harga paket tidak lengkap.');
}
if (safeWriteChecks) {
  if (!adminId) throw new Error('ID admin tidak tersedia untuk uji validasi aman.');
  const cases = [
    { path: `/api/admin/users/${encodeURIComponent(adminId)}/role`, method: 'POST', body: { role: 'user' }, expectedStatus: 400 },
    { path: '/api/admin/pricing/plans', method: 'PUT', body: { planKey: '1_month', priceIdr: 49000, originalPriceIdr: 1000 }, expectedStatus: 400 },
    { path: `/api/admin/users/${encodeURIComponent(adminId)}/pro/revoke`, method: 'POST', body: { reason: 'uji' }, expectedStatus: 400 },
    { path: '/api/admin/payments/00000000-0000-0000-0000-000000000000/verify', method: 'POST', body: { status: 'paid' }, expectedStatus: 409 },
  ];
  for (const item of cases) {
    const response = await fetch(`${baseUrl}${item.path}`, {
      method: item.method, headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(item.body),
    });
    console.log(`${item.method} ${item.path}: HTTP ${response.status} (penolakan validasi yang diharapkan)`);
    if (response.status !== item.expectedStatus) throw new Error(`Validasi aksi admin tidak sesuai: ${item.path}`);
  }
  const after = await fetch(`${baseUrl}/api/me/entitlements`, { headers: { Authorization: `Bearer ${token}` } });
  const entitlement = await after.json();
  if (!after.ok || entitlement.tier !== 'pro') throw new Error('Akses PRO berubah saat uji validasi aman.');
  console.log('Akun PRO tetap aktif setelah semua uji validasi.');
}
