import 'dotenv/config';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { neon } from '@neondatabase/serverless';
import { clerkSmokeToken } from './clerkSmokeToken';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const sql = neon(process.env.DATABASE_URL);
const saved = process.env.CLERK_TEST_BEARER_TOKEN_FREE || '';
const claims = JSON.parse(Buffer.from(saved.split('.')[1] || '', 'base64url').toString()) as { sub?: string };
assert.ok(claims.sub);
const rows = await sql.query('select id, role, tier from users where clerk_user_id=$1', [claims.sub]);
const account = rows[0];
assert.equal(account?.role, 'user');
assert.equal(account?.tier, 'free');
const token = await clerkSmokeToken('CLERK_TEST_BEARER_TOKEN_FREE');
const baseUrl = (process.env.SMOKE_BASE_URL || 'https://cahayatahfidz.brightacademy.sch.id').replace(/\/$/, '');
const api = async (path: string, method = 'GET', body?: unknown) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, body: await response.json().catch(() => ({})) as any };
};
let sessionId: string | null = null;
let objectKey: string | null = null;
let originalRecordingEnabled: boolean | null = null;
let recordingSettingPath: string | null = null;
const upgraded = await sql.query("update users set tier='pro' where id=$1 and role='user' and tier='free' returning id", [account.id]);
assert.equal(upgraded.length, 1);
try {
  const tier = await api('/api/me/entitlements');
  assert.equal(tier.status, 200);
  assert.equal(tier.body.tier, 'pro');
  const children = await api('/api/children');
  const childId = children.body.children?.[0]?.id;
  assert.ok(childId);
  recordingSettingPath = `/api/parent/children/${childId}/tilawah-recording`;
  const originalSetting = await api(recordingSettingPath);
  assert.equal(originalSetting.status, 200);
  originalRecordingEnabled = originalSetting.body.enabled === true;
  const enabled = await api(recordingSettingPath, 'PUT', { enabled: true });
  assert.equal(enabled.status, 200);
  const created = await api('/api/tilawah/sessions', 'POST', { childId, module: 'tilawah', surahNumber: 1, startAyah: 1, source: 'ordinary_pro_smoke' });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  sessionId = created.body.session?.id;
  assert.ok(sessionId);
  const wav = Buffer.alloc(44 + 32000);
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(32000, 40);
  const uploaded = await api(`/api/tilawah/sessions/${sessionId}/chunks`, 'POST', {
    chunkIndex: 0, mimeType: 'audio/wav', byteSize: wav.length,
    audioDataUrl: `data:audio/wav;base64,${wav.toString('base64')}`,
    metadata: { archiveOnly: true, smoke: true, chunkStartMs: 0, chunkEndMs: 1000 },
  });
  assert.equal(uploaded.status, 201, JSON.stringify(uploaded.body));
  objectKey = uploaded.body.chunk?.object_key;
  assert.ok(objectKey?.startsWith('tilawah/'));
  const completed = await api(`/api/tilawah/sessions/${sessionId}`, 'POST', { action: 'complete' });
  assert.equal(completed.status, 200);
  const finalized = await api(`/api/tilawah/sessions/${sessionId}`, 'POST', { action: 'finalize' });
  assert.equal(finalized.status, 200, JSON.stringify(finalized.body));
  assert.equal(finalized.body.session?.review_status, 'observed');
  const review = await api(`/api/tilawah/sessions/${sessionId}/review`, 'POST', { status: 'approved', score: 80, notes: 'Smoke authorization check' });
  assert.equal(review.status, 403, 'Ordinary PRO user must not review their own session');
  const official = (await sql.query("select (select count(*) from learning_events where metadata->>'sessionId'=$1)::int as events,(select count(*) from reward_ledger where metadata->>'sessionId'=$1)::int as rewards", [sessionId]))[0];
  assert.deepEqual([official.events, official.rewards], [0, 0]);
  console.log('Ordinary PRO production smoke passed: parent setting, family observation, teacher 403, no score/reward.');
} finally {
  try {
    if (sessionId) {
      const source = (await sql.query('select source from tilawah_sessions where id=$1', [sessionId]))[0];
      assert.equal(source?.source, 'ordinary_pro_smoke');
      if (objectKey) execFileSync('npx', ['wrangler', 'r2', 'object', 'delete', `bucket-cahayatahfidz/${objectKey}`, '--remote', '--force'], { stdio: 'ignore' });
      await sql.query('delete from tilawah_sessions where id=$1 and source=$2', [sessionId, 'ordinary_pro_smoke']);
    }
  } finally {
    try {
      if (recordingSettingPath && originalRecordingEnabled !== null) {
        const settingRestored = await api(recordingSettingPath, 'PUT', { enabled: originalRecordingEnabled });
        assert.equal(settingRestored.status, 200);
      }
    } finally {
      const restored = await sql.query("update users set tier='free' where id=$1 and role='user' and tier='pro' returning tier", [account.id]);
      assert.equal(restored[0]?.tier, 'free', 'Free smoke account must be restored');
    }
  }
}
