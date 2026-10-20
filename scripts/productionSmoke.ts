import process from 'node:process';

const baseUrl = (process.env.SMOKE_BASE_URL || 'https://cahayatahfidz.brightacademy.sch.id').replace(/\/$/, '');
const testToken = process.env.CLERK_TEST_BEARER_TOKEN?.trim();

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

for (const path of ['/api/me', '/api/me/entitlements', '/api/children']) {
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

if (testToken) {
  const headers = { Authorization: `Bearer ${testToken}` };
  const me = await request('/api/me', { headers });
  assert(me.response.status === 200, `/api/me with test token expected 200, got ${me.response.status}`);
  const entitlements = await request('/api/me/entitlements', { headers });
  assert(entitlements.response.status === 200, `entitlements with test token expected 200, got ${entitlements.response.status}`);
  assert(['free', 'pro'].includes(String((entitlements.body as any)?.tier)), 'unexpected entitlement tier');
  console.log(`Authenticated Clerk smoke passed for tier ${(entitlements.body as any).tier}.`);
} else {
  console.log('Authenticated Clerk smoke skipped: set CLERK_TEST_BEARER_TOKEN to run it with a test user.');
}

console.log(`Production smoke passed for ${baseUrl}.`);
