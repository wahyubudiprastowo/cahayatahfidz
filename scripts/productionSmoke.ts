import 'dotenv/config';
import process from 'node:process';
import { clerkSmokeToken } from './clerkSmokeToken';

const baseUrl = (process.env.SMOKE_BASE_URL || 'https://cahayatahfidz.brightacademy.sch.id').replace(/\/$/, '');
const strictAuth = process.env.SMOKE_STRICT_AUTH === 'true';
type SmokeToken = { name: string; token: string; expectedTier?: 'free' | 'pro' };
const configuredTokenCandidates: Array<{ name: string; token?: string; expectedTier: 'free' | 'pro' }> = [
  { name: 'CLERK_TEST_BEARER_TOKEN_FREE', token: process.env.CLERK_TEST_BEARER_TOKEN_FREE?.trim(), expectedTier: 'free' },
  { name: 'CLERK_TEST_BEARER_TOKEN_PRO', token: process.env.CLERK_TEST_BEARER_TOKEN_PRO?.trim(), expectedTier: 'pro' },
];
const configuredTokens: SmokeToken[] = configuredTokenCandidates.flatMap((entry) => entry.token ? [{ ...entry, token: entry.token }] : []);
if (!configuredTokens.length && process.env.CLERK_TEST_BEARER_TOKEN?.trim()) {
  configuredTokens.push({ name: 'CLERK_TEST_BEARER_TOKEN', token: process.env.CLERK_TEST_BEARER_TOKEN.trim() });
}

function inspectToken(token: string, name: string): { header: Record<string, unknown>; claims: { exp?: number; iss?: string; sub?: string } } {
  const parts = token.split('.');
  if (parts.length < 2) throw new Error(`${name} bukan JWT yang valid`);
  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as Record<string, unknown>;
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { exp?: number; iss?: string; sub?: string };
    if (claims.exp && claims.exp * 1000 <= Date.now()) {
      throw new Error(`${name} sudah expired pada ${new Date(claims.exp * 1000).toISOString()}; buat session token baru sebelum smoke test.`);
    }
    return { header, claims };
  } catch (error) {
    if (error instanceof Error && error.message.includes('sudah expired')) throw error;
    throw new Error(`${name} tidak dapat dibaca`);
  }
}

async function request(path: string, init?: RequestInit) {
  const response = await fetch(`${baseUrl}${path}`, init);
  const body = await response.text();
  let parsed: unknown = body;
  try {
    parsed = JSON.parse(body);
  } catch {
    // Keep non-JSON responses useful in the failure message.
  }
  return { response, body: parsed };
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const health = await request('/api/health');
assert(health.response.status === 200, `health status ${health.response.status}`);
assert((health.body as any)?.ok === true && (health.body as any)?.database === 'ok', 'database health is not ok');

for (const path of ['/api/me', '/api/me/entitlements', '/api/children', '/api/leaderboard', '/api/activity', '/api/game-stats', '/api/duel/matches', '/api/tilawah/sequence-observations']) {
  const result = await request(path);
  assert(result.response.status === 401, `${path} expected 401, got ${result.response.status}`);
}

const clerkWebhook = await request('/api/webhooks/clerk', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: '{}',
});
assert(clerkWebhook.response.status === 400, `Clerk webhook invalid signature expected 400, got ${clerkWebhook.response.status}`);

const midtransWebhook = await request('/api/webhooks/midtrans', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ order_id: 'smoke-test', status_code: '200', gross_amount: '1000', signature_key: 'invalid' }),
});
assert(midtransWebhook.response.status === 401, `Midtrans invalid signature expected 401, got ${midtransWebhook.response.status}`);

for (const configuredToken of configuredTokens) {
  let inspected: ReturnType<typeof inspectToken>;
  let testToken: string;
  try {
    testToken = configuredToken.name === 'CLERK_TEST_BEARER_TOKEN_FREE' || configuredToken.name === 'CLERK_TEST_BEARER_TOKEN_PRO'
      ? await clerkSmokeToken(configuredToken.name)
      : configuredToken.token;
    inspected = inspectToken(testToken, configuredToken.name);
  } catch (error) {
    // Keep health/unauthenticated smoke useful when one optional test token is
    // malformed or expired; report the exact local remediation instead of
    // hiding the production result behind a generic stack trace.
    console.warn(`Authenticated Clerk smoke skipped for ${configuredToken.name}: ${error instanceof Error ? error.message : 'token tidak dapat dibaca'}`);
    if (strictAuth) throw error;
    continue;
  }
  const headers = { Authorization: `Bearer ${testToken}` };
  const me = await request('/api/me', { headers });
  if (me.response.status === 401) {
    throw new Error(`${configuredToken.name} ditolak production (401). Token masih valid secara waktu, tetapi kid=${String(inspected.header.kid || 'unknown')} iss=${String(inspected.claims.iss || 'unknown')} tidak cocok dengan Clerk production instance yang dipakai Worker.`);
  }
  assert(me.response.status === 200, `/api/me with ${configuredToken.name} expected 200, got ${me.response.status}`);
  const entitlements = await request('/api/me/entitlements', { headers });
  assert(entitlements.response.status === 200, `entitlements with ${configuredToken.name} expected 200, got ${entitlements.response.status}`);
  const actualTier = String((entitlements.body as any)?.tier);
  assert(['free', 'pro'].includes(actualTier), 'unexpected entitlement tier');
  const subscription = (entitlements.body as any)?.subscription;
  if (subscription) {
    assert(typeof subscription.is_current === 'boolean', 'subscription current status is missing');
    if (subscription.is_current) assert(actualTier === 'pro', 'current paid subscription must grant PRO');
  }
  if (configuredToken.expectedTier) {
    assert(actualTier === configuredToken.expectedTier, `${configuredToken.name} expected tier ${configuredToken.expectedTier}, got ${actualTier}`);
  }
  const children = await request('/api/children', { headers });
  assert(children.response.status === 200, `/api/children with ${configuredToken.name} expected 200, got ${children.response.status}`);
  const childRows = Array.isArray((children.body as any)?.children) ? (children.body as any).children : [];
  const childId = childRows[0]?.id;
  if (childId) {
    const calendar = await request(`/api/calendar?childId=${encodeURIComponent(childId)}`, { headers });
    assert(calendar.response.status === 200, `calendar for ${configuredToken.name} expected 200, got ${calendar.response.status}`);
    const coachHistory = await request(`/api/parent/children/${encodeURIComponent(childId)}/tilawah-sessions`, { headers });
    if (actualTier === 'pro') {
      assert(coachHistory.response.status === 200, 'PRO parent Coach history is unavailable');
      const sessions = (coachHistory.body as any)?.sessions;
      assert(Array.isArray(sessions), 'PRO parent Coach history is not an array');
      const cutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
      assert(sessions.every((session: any) => session.review_mode === 'private_coaching' || session.review_mode === 'legacy_review' || new Date(session.created_at).getTime() >= cutoff - 60_000), 'ordinary Coach history exceeds three days');
    } else {
      assert(coachHistory.response.status === 403, 'Free account unexpectedly accessed PRO Coach history');
    }
  }

  const leaderboard = await request(`/api/leaderboard${childId ? `?childId=${encodeURIComponent(childId)}` : ''}`, { headers });
  assert(leaderboard.response.status === 200, `/api/leaderboard with ${configuredToken.name} expected 200, got ${leaderboard.response.status}`);
  assert(Array.isArray((leaderboard.body as any)?.leaderboard), 'leaderboard payload is invalid');

  const activity = await request('/api/activity', { headers });
  assert(activity.response.status === 200, `/api/activity with ${configuredToken.name} expected 200, got ${activity.response.status}`);
  assert(Array.isArray((activity.body as any)?.activities), 'activity payload is invalid');

  const gameStats = await request(`/api/game-stats${childId ? `?childId=${encodeURIComponent(childId)}` : ''}`, { headers });
  assert(gameStats.response.status === 200, `/api/game-stats with ${configuredToken.name} expected 200, got ${gameStats.response.status}`);
  assert((gameStats.body as any)?.stats, 'game stats payload is invalid');

  const matches = await request(`/api/duel/matches${childId ? `?childId=${encodeURIComponent(childId)}` : ''}`, { headers });
  assert(matches.response.status === 200, `/api/duel/matches with ${configuredToken.name} expected 200, got ${matches.response.status}`);
  assert(Array.isArray((matches.body as any)?.matches), 'duel matches payload is invalid');

  const sequence = await request(`/api/tilawah/sequence-observations${childId ? `?childId=${encodeURIComponent(childId)}` : ''}`, { headers });
  assert(sequence.response.status === 200, `/api/tilawah/sequence-observations with ${configuredToken.name} expected 200, got ${sequence.response.status}`);
  assert(Array.isArray((sequence.body as any)?.observations), 'sequence observations payload is invalid');

  if (childId) {
    const mastery = await request(`/api/mastery?childId=${encodeURIComponent(childId)}`, { headers });
    assert(mastery.response.status === 200, `/api/mastery with ${configuredToken.name} expected 200, got ${mastery.response.status}`);
    assert(Array.isArray((mastery.body as any)?.states), 'mastery payload is invalid');
  }

  const rewardValidation = await request('/api/rewards/claim', {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert(rewardValidation.response.status === 400, `/api/rewards/claim validation for ${configuredToken.name} expected 400, got ${rewardValidation.response.status}`);
  console.log(`Authenticated Clerk smoke passed for ${configuredToken.name}, tier ${actualTier}.`);
}
if (!configuredTokens.length) {
  console.log('Authenticated Clerk smoke skipped: set CLERK_TEST_BEARER_TOKEN_FREE and CLERK_TEST_BEARER_TOKEN_PRO to run Free/PRO tests.');
  if (strictAuth) throw new Error('SMOKE_STRICT_AUTH aktif tetapi token Clerk Free/PRO belum dikonfigurasi.');
}

console.log(`Production smoke passed for ${baseUrl}.`);
