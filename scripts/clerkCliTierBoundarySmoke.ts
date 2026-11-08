/** Authenticated Free/PRO boundary smoke using short-lived tokens minted by
 * Clerk CLI from active production sessions. It never reads or stores a JWT
 * from .env and does not create a Tilawah session. */
import { execFileSync } from 'node:child_process';

const baseUrl = (process.argv.find((argument) => /^https?:\/\//.test(argument)) || 'https://cahayatahfidz.brightacademy.sch.id').replace(/\/$/, '');

function clerkJson(args: string[]): any {
  return JSON.parse(execFileSync('npx', ['-y', 'clerk@latest', ...args], {
    encoding: 'utf8', maxBuffer: 4 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
  }));
}

const doctor = clerkJson(['doctor', '--json']);
if (doctor.some((check: any) => check.status === 'fail')) throw new Error('Clerk CLI doctor gagal.');
if (doctor.find((check: any) => check.name === 'Project linked')?.status !== 'pass') throw new Error('Repo belum di-link ke Clerk.');

const listed = clerkJson(['users', 'list', '--instance', 'prod', '--limit', '100', '--json']);
const users = Array.isArray(listed) ? listed : listed.data || [];
const identities = new Map<'free' | 'pro', { token: string; userSuffix: string }>();

for (const user of users) {
  if (identities.size === 2) break;
  const sessions = clerkJson(['api', `/sessions?user_id=${encodeURIComponent(user.id)}&limit=10`, '--instance', 'prod']);
  const active = sessions.find((session: any) => session.status === 'active' && session.user_id === user.id);
  if (!active) continue;
  const issued = clerkJson(['api', `/sessions/${active.id}/tokens`, '--instance', 'prod', '-X', 'POST', '-d', '{}', '--yes']);
  const token = issued.jwt || issued.token;
  if (typeof token !== 'string' || !token) continue;
  const response = await fetch(`${baseUrl}/api/me/entitlements`, { headers: { Authorization: `Bearer ${token}` } });
  const payload = await response.json().catch(() => ({}));
  if (response.ok && (payload.tier === 'free' || payload.tier === 'pro') && !identities.has(payload.tier)) {
    identities.set(payload.tier, { token, userSuffix: String(user.id).slice(-6) });
  }
}

for (const tier of ['free', 'pro'] as const) {
  const identity = identities.get(tier);
  if (!identity) throw new Error(`Tidak ada akun ${tier.toUpperCase()} dengan sesi Clerk production aktif.`);
  const response = await fetch(`${baseUrl}/api/tilawah/sessions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${identity.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      childId: '00000000-0000-4000-8000-000000000001',
      module: 'tilawah', surahNumber: 1, startAyah: 1, endAyah: 1,
      source: 'clerk_cli_boundary_probe',
    }),
  });
  const expected = tier === 'free' ? 403 : 404;
  if (response.status !== expected) throw new Error(`${tier.toUpperCase()} boundary tidak sesuai: HTTP ${response.status}, diharapkan ${expected}.`);
  console.log(`${tier.toUpperCase()} PASS: Clerk aktif, entitlement cocok, Tilawah boundary HTTP ${response.status} (user …${identity.userSuffix}).`);
}
