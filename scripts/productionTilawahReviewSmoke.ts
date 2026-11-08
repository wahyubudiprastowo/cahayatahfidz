import 'dotenv/config';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { neon } from '@neondatabase/serverless';
import { clerkSmokeToken } from './clerkSmokeToken';

const baseUrl = (process.env.SMOKE_BASE_URL || 'https://cahayatahfidz.brightacademy.sch.id').replace(/\/$/, '');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const freeToken = await clerkSmokeToken('CLERK_TEST_BEARER_TOKEN_FREE');
const proToken = await clerkSmokeToken('CLERK_TEST_BEARER_TOKEN_PRO');
const sql = neon(process.env.DATABASE_URL);
const call = async (path: string, token: string, method = 'GET', body?: unknown) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => ({})) as any;
  return { response, payload };
};
function silenceWav() {
  const samples = 16000;
  const audio = Buffer.alloc(44 + samples * 2);
  audio.write('RIFF', 0); audio.writeUInt32LE(audio.length - 8, 4); audio.write('WAVEfmt ', 8);
  audio.writeUInt32LE(16, 16); audio.writeUInt16LE(1, 20); audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(16000, 24); audio.writeUInt32LE(32000, 28);
  audio.writeUInt16LE(2, 32); audio.writeUInt16LE(16, 34);
  audio.write('data', 36); audio.writeUInt32LE(samples * 2, 40);
  return audio;
}

const pro = await call('/api/me/entitlements', proToken);
assert.equal(pro.response.status, 200);
assert.equal(pro.payload.tier, 'pro');
const free = await call('/api/me/entitlements', freeToken);
assert.equal(free.response.status, 200);
assert.equal(free.payload.tier, 'free');
const children = await call('/api/children', proToken);
assert.equal(children.response.status, 200);
const childId = children.payload.children?.[0]?.id;
assert.ok(childId, 'PRO test account needs a child profile');
const freeDenied = await call('/api/tilawah/sessions', freeToken, 'POST', { childId, module: 'tilawah', surahNumber: 1, startAyah: 1, source: 'production_review_smoke' });
assert.equal(freeDenied.response.status, 403, 'Free account must not create a PRO session');
const teacherDenied = await call('/api/tilawah/sessions/00000000-0000-0000-0000-000000000000/review', freeToken, 'POST', { status: 'approved', score: 80, notes: 'Smoke authorization check' });
assert.equal(teacherDenied.response.status, 403, 'Ordinary user must not submit a teacher review');
const settingPath = `/api/parent/children/${childId}/tilawah-recording`;
const initialSetting = await call(settingPath, proToken);
assert.equal(initialSetting.response.status, 200);
const originalRecordingEnabled = initialSetting.payload.enabled === true;
const freeCannotChangeSetting = await call(settingPath, freeToken, 'PUT', { enabled: true });
assert.equal(freeCannotChangeSetting.response.status, 404);

let sessionId: string | null = null;
let objectKey: string | null = null;
try {
  const disabled = await call(settingPath, proToken, 'PUT', { enabled: false });
  assert.equal(disabled.response.status, 200);
  const blocked = await call('/api/tilawah/sessions', proToken, 'POST', { childId, module: 'tilawah', surahNumber: 1, startAyah: 1, source: 'production_review_smoke' });
  assert.equal(blocked.response.status, 403, 'Recording must be off until a parent enables it');
  const enabled = await call(settingPath, proToken, 'PUT', { enabled: true });
  assert.equal(enabled.response.status, 200);
  const created = await call('/api/tilawah/sessions', proToken, 'POST', { childId, module: 'tilawah', surahNumber: 1, startAyah: 1, source: 'production_review_smoke' });
  assert.equal(created.response.status, 201, JSON.stringify(created.payload));
  sessionId = created.payload.session?.id || null;
  assert.ok(sessionId);
  const audio = silenceWav();
  const uploaded = await call(`/api/tilawah/sessions/${sessionId}/chunks`, proToken, 'POST', {
    chunkIndex: 0, mimeType: 'audio/wav', byteSize: audio.length,
    audioDataUrl: `data:audio/wav;base64,${audio.toString('base64')}`,
    metadata: { archiveOnly: true, smoke: true, chunkStartMs: 0, chunkEndMs: 1000 },
  });
  assert.equal(uploaded.response.status, 201, JSON.stringify(uploaded.payload));
  assert.equal(uploaded.payload.storageReady, true);
  objectKey = uploaded.payload.chunk?.object_key || null;
  assert.ok(objectKey?.startsWith('tilawah/'));
  const duplicate = await call(`/api/tilawah/sessions/${sessionId}/chunks`, proToken, 'POST', {
    chunkIndex: 0, mimeType: 'audio/wav', byteSize: audio.length,
    audioDataUrl: `data:audio/wav;base64,${audio.toString('base64')}`,
    metadata: { archiveOnly: true, smoke: true, chunkStartMs: 0, chunkEndMs: 1000 },
  });
  assert.equal(duplicate.response.status, 200, JSON.stringify(duplicate.payload));
  assert.equal(duplicate.payload.idempotent, true);
  assert.equal(duplicate.payload.storageReady, true);
  const freeReplay = await fetch(`${baseUrl}/api/tilawah/sessions/${sessionId}/chunks/0/audio`, { headers: { Authorization: `Bearer ${freeToken}` } });
  assert.equal(freeReplay.status, 404, 'Free account must not read another child audio');
  const replay = await fetch(`${baseUrl}/api/tilawah/sessions/${sessionId}/chunks/0/audio`, { headers: { Authorization: `Bearer ${proToken}` } });
  assert.equal(replay.status, 200);
  assert.equal((await replay.arrayBuffer()).byteLength, audio.length);
  const completed = await call(`/api/tilawah/sessions/${sessionId}`, proToken, 'POST', { action: 'complete' });
  assert.equal(completed.response.status, 200, JSON.stringify(completed.payload));
  const finalized = await call(`/api/tilawah/sessions/${sessionId}`, proToken, 'POST', { action: 'finalize' });
  assert.equal(finalized.response.status, 200, JSON.stringify(finalized.payload));
  assert.equal(finalized.payload.session?.review_status, 'observed');
  assert.equal(Number(finalized.payload.summary?.stored_chunk_count), 1);
  assert.equal(Number(finalized.payload.summary?.asr_chunk_count), 0);
  const detail = await call(`/api/tilawah/sessions/${sessionId}`, proToken);
  assert.equal(detail.response.status, 200);
  assert.equal(detail.payload.session?.human_review_status, 'unreviewed');
  assert.equal(detail.payload.chunks?.[0]?.processing_status, 'observed');
  const parent = await call(`/api/parent/children/${childId}/tilawah-sessions`, proToken);
  assert.equal(parent.response.status, 200);
  const parentSession = parent.payload.sessions?.find((session: any) => session.id === sessionId);
  assert.equal(parentSession?.review_status, 'observed');
  assert.deepEqual(parentSession?.audio_chunk_indices, [0], 'Parent playback must receive ordered audio chunk indices');
  const official = await sql.query("select (select count(*) from learning_events where metadata->>'sessionId'=$1)::int as events, (select count(*) from reward_ledger where metadata->>'sessionId'=$1)::int as rewards", [sessionId]);
  assert.deepEqual([official[0].events, official[0].rewards], [0, 0]);
  // Even an admin cannot turn an ordinary family recording into a teacher
  // review; a separately provisioned private session is required.
  const reviewed = await call(`/api/tilawah/sessions/${sessionId}/review`, proToken, 'POST', { status: 'needs_revision', notes: 'Uji audio hening sintetis; bukan penilaian bacaan manusia.' });
  assert.equal(reviewed.response.status, 404, JSON.stringify(reviewed.payload));
  const officialAfterReview = await sql.query("select (select count(*) from learning_events where metadata->>'sessionId'=$1)::int as events, (select count(*) from reward_ledger where metadata->>'sessionId'=$1)::int as rewards", [sessionId]);
  assert.deepEqual([officialAfterReview[0].events, officialAfterReview[0].rewards], [0, 0]);
  // This throwaway session is removed in finally. Verify the access cutoff
  // independently of the scheduled R2 deletion job.
  await sql.query("update tilawah_sessions set created_at=now()-interval '4 days' where id=$1 and source='production_review_smoke'", [sessionId]);
  const expiredReplay = await fetch(`${baseUrl}/api/tilawah/sessions/${sessionId}/chunks/0/audio`, { headers: { Authorization: `Bearer ${proToken}` } });
  assert.equal(expiredReplay.status, 410, 'Expired family audio must be denied before physical R2 cleanup');
  const expiredHistory = await call(settingPath.replace(/\/tilawah-recording$/, '/tilawah-sessions'), proToken);
  assert.equal(expiredHistory.response.status, 200);
  assert.equal(expiredHistory.payload.sessions.some((session: any) => session.id === sessionId), false, 'Expired family Coach history must be hidden');
  console.log('Production family Coach smoke passed: recording gate, Free/teacher boundaries, R2 replay, observed finalization, parent visibility, three-day cutoff, private review denied; no official score/reward.');
} finally {
  try {
    if (sessionId) {
      const source = await sql.query('select source from tilawah_sessions where id=$1', [sessionId]);
      assert.equal(source[0]?.source, 'production_review_smoke');
      if (objectKey) execFileSync('npx', ['wrangler', 'r2', 'object', 'delete', `bucket-cahayatahfidz/${objectKey}`, '--remote', '--force'], { stdio: 'ignore' });
      await sql.query('delete from tilawah_sessions where id=$1 and source=$2', [sessionId, 'production_review_smoke']);
    }
  } finally {
    const restored = await call(settingPath, proToken, 'PUT', { enabled: originalRecordingEnabled });
    assert.equal(restored.response.status, 200, 'Original recording preference must be restored');
  }
}
