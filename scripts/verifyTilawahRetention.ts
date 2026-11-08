import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { purgeExpiredStandaloneRecordings, purgeExpiredTilawahAudio } from '../worker';

const branchUrl = process.env.RETENTION_TEST_DATABASE_URL;
if (!branchUrl || !process.env.RETENTION_TEST_SCHEMA_ONLY_BRANCH?.startsWith('codex-retention-schema-test-')) {
  throw new Error('Use a temporary schema-only Neon branch for this test.');
}
if (branchUrl === process.env.DATABASE_URL || branchUrl === process.env.DATABASE_URL_UNPOOLED) {
  throw new Error('Refusing to seed the configured application database.');
}
const sql = neon(branchUrl);
// This branch is dedicated to this test. Clear previous synthetic fixtures so
// the bounded production batch size cannot hide a fixture on repeated runs.
await sql.query("delete from users where clerk_user_id like 'retention-schema-test%'");
const deletedKeys: string[] = [];
const env = {
  DATABASE_URL: branchUrl,
  AUDIO_BUCKET: {
    delete: async (keys: string | string[]) => { deletedKeys.push(...(Array.isArray(keys) ? keys : [keys])); },
  },
} as unknown as Parameters<typeof purgeExpiredTilawahAudio>[0];

const user = (await sql.query('insert into users (clerk_user_id) values ($1) returning id', [`retention-schema-test-${randomUUID()}`]))[0];
const child = (await sql.query("insert into children (user_id, name) values ($1, 'Retention Test') returning id", [user.id]))[0];
async function createSession(age: string, reviewed: boolean) {
  const rows = await sql.query(
    "insert into tilawah_sessions (user_id, child_id, module, surah_number, start_ayah, status, review_status, human_review_status, human_reviewed_at, metadata, created_at, updated_at) values ($1,$2,'tilawah',1,1,'completed',$3,$4,case when $4 = 'approved' then now() - interval '2 days' else null end,'{\"machineReview\":{\"chunkCount\":1,\"averageConfidence\":0.8}}'::jsonb,now() - $5::interval,now() - $5::interval) returning id",
    [user.id, child.id, reviewed ? 'finalized' : 'ready_for_review', reviewed ? 'approved' : 'unreviewed', age],
  );
  const id = rows[0].id as string;
  await sql.query("insert into tilawah_audio_chunks (session_id, chunk_index, object_key, mime_type, byte_size) values ($1,0,$2,'audio/wav',100)", [id, 'tilawah/retention-test/' + id + '/0']);
  return id;
}

const reviewedId = await createSession('2 days', true);
const oldReviewedId = await createSession('4 days', true);
await sql.query("update tilawah_sessions set human_reviewed_at = now() - interval '1 hour' where id = $1", [oldReviewedId]);
const expiredId = await createSession('4 days', false);
const recentId = await createSession('2 days', false);
await sql.query("insert into recordings (user_id, child_id, object_key, mime_type, byte_size, evaluation_status, created_at) values ($1,$2,$3,'audio/wav',100,'observed',now()-interval '4 days'),($1,$2,$4,'audio/wav',100,'observed',now()-interval '2 days')", [user.id, child.id, `recordings/retention-test/${user.id}/old`, `recordings/retention-test/${user.id}/recent`]);
await sql.query("insert into recordings (user_id, child_id, object_key, mime_type, byte_size, evaluation_status, session_id, created_at) values ($1,$2,$3,'audio/wav',100,'observed',$4,now()-interval '4 days')", [user.id, child.id, `recordings/retention-test/${user.id}/linked`, expiredId]);
await sql.query("insert into recordings (user_id, child_id, object_key, mime_type, byte_size, evaluation_status, evaluation_verified_at, created_at) values ($1,$2,$3,'audio/wav',100,'verified',now()-interval '2 days',now()-interval '3 days')", [user.id, child.id, `recordings/retention-test/${user.id}/verified`]);

await purgeExpiredTilawahAudio(env);
await purgeExpiredStandaloneRecordings(env);
const sessions = await sql.query("select id, status, review_status, human_review_status, audio_purged_at from tilawah_sessions where id = any($1::uuid[])", [[reviewedId, oldReviewedId, expiredId, recentId]]);
const byId = new Map(sessions.map((row) => [row.id, row]));
assert.ok(byId.get(reviewedId)?.audio_purged_at);
assert.equal(byId.get(reviewedId)?.human_review_status, 'approved');
assert.equal(byId.get(reviewedId)?.review_status, 'finalized');
assert.ok(byId.get(oldReviewedId)?.audio_purged_at);
assert.equal(byId.get(oldReviewedId)?.human_review_status, 'approved');
assert.equal(byId.get(expiredId)?.status, 'expired');
assert.equal(byId.get(expiredId)?.human_review_status, 'unreviewed');
assert.equal(byId.get(expiredId)?.review_status, 'rejected');
assert.equal(byId.get(recentId)?.audio_purged_at, null);
const chunks = await sql.query("select session_id from tilawah_audio_chunks where session_id = any($1::uuid[])", [[reviewedId, oldReviewedId, expiredId, recentId]]);
assert.deepEqual(chunks.map((row) => row.session_id), [recentId]);
const recordings = await sql.query('select object_key, storage_provider, audio_purged_at from recordings where user_id=$1', [user.id]);
assert.equal(recordings.length, 2);
assert.ok(recordings.find((row) => row.object_key === `recordings/retention-test/${user.id}/verified`)?.audio_purged_at);
assert.equal(recordings.find((row) => row.object_key === `recordings/retention-test/${user.id}/verified`)?.storage_provider, 'metadata_only');
assert.equal(recordings.find((row) => row.object_key === `recordings/retention-test/${user.id}/recent`)?.audio_purged_at, null);
assert.equal(deletedKeys.length, 6);
await purgeExpiredTilawahAudio(env);
await purgeExpiredStandaloneRecordings(env);
assert.equal(deletedKeys.length, 6);
const retryId = await createSession('4 days', false);
const failingEnv = {
  ...env,
  AUDIO_BUCKET: { delete: async () => { throw new Error('simulated R2 outage'); } },
} as unknown as Parameters<typeof purgeExpiredTilawahAudio>[0];
await purgeExpiredTilawahAudio(failingEnv);
const failed = (await sql.query('select audio_retention_state from tilawah_sessions where id = $1', [retryId]))[0];
assert.equal(failed.audio_retention_state, 'deleting');
await sql.query("update tilawah_sessions set audio_retention_claimed_at = now() - interval '11 minutes' where id = $1", [retryId]);
await purgeExpiredTilawahAudio(env);
const retried = (await sql.query('select audio_retention_state from tilawah_sessions where id = $1', [retryId]))[0];
assert.equal(retried.audio_retention_state, 'purged');
assert.equal(deletedKeys.length, 7);
console.log('Retention integration passed on isolated schema-only branch.');
