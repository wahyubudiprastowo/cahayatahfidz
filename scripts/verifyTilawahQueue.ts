import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import worker from '../worker';

const branchUrl = process.env.RETENTION_TEST_DATABASE_URL;
if (!branchUrl || !process.env.RETENTION_TEST_SCHEMA_ONLY_BRANCH?.startsWith('codex-retention-schema-test-')) {
  throw new Error('Use a temporary schema-only Neon branch for this test.');
}
if (branchUrl === process.env.DATABASE_URL || branchUrl === process.env.DATABASE_URL_UNPOOLED) {
  throw new Error('Refusing to seed the configured application database.');
}
const sql = neon(branchUrl);
const user = (await sql.query('insert into users (clerk_user_id) values ($1) returning id', [`queue-schema-test-${randomUUID()}`]))[0];
const child = (await sql.query("insert into children (user_id, name) values ($1, 'Queue Test') returning id", [user.id]))[0];
const session = (await sql.query("insert into tilawah_sessions (user_id, child_id, module, surah_number, start_ayah, status) values ($1,$2,'tilawah',1,1,'completed') returning id", [user.id, child.id]))[0];
const chunk = (await sql.query("insert into tilawah_audio_chunks (session_id, chunk_index, object_key, mime_type, byte_size, processing_status) values ($1,0,$2,'audio/wav',100,'failed') returning id", [session.id, `tilawah/queue-schema-test/${session.id}/0`]))[0];
const job = (await sql.query("insert into tilawah_audio_jobs (chunk_id, session_id, status) values ($1,$2,'queued') returning id", [chunk.id, session.id]))[0];
const env = {
  DATABASE_URL: branchUrl,
  GROQ_API_KEY: 'test-only',
  AUDIO_BUCKET: { get: async () => null },
} as unknown as Parameters<typeof worker.scheduled>[1];
await worker.scheduled({ cron: '* * * * *' }, env);
const result = (await sql.query('select status, attempts, last_error from tilawah_audio_jobs where id = $1', [job.id]))[0];
assert.equal(result.status, 'failed');
assert.equal(result.attempts, 1);
assert.match(String(result.last_error), /R2 object tidak tersedia/);
console.log('Queued job was claimed by the minute scheduler and failed safely on missing R2 audio.');
