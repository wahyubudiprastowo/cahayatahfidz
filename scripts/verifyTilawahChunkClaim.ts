import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { neon } from '@neondatabase/serverless';

const branchUrl = process.env.RETENTION_TEST_DATABASE_URL;
if (!branchUrl || !process.env.RETENTION_TEST_SCHEMA_ONLY_BRANCH?.startsWith('codex-retention-schema-test-')) {
  throw new Error('Use a temporary schema-only Neon branch for this test.');
}
if (branchUrl === process.env.DATABASE_URL || branchUrl === process.env.DATABASE_URL_UNPOOLED) {
  throw new Error('Refusing to seed the configured application database.');
}
const sql = neon(branchUrl);
const user = (await sql.query('insert into users (clerk_user_id) values ($1) returning id', [`claim-schema-test-${randomUUID()}`]))[0];
const child = (await sql.query("insert into children (user_id, name) values ($1, 'Claim Test') returning id", [user.id]))[0];
const session = (await sql.query("insert into tilawah_sessions (user_id, child_id, module, surah_number, start_ayah) values ($1,$2,'tilawah',1,1) returning id", [user.id, child.id]))[0];
const chunk = (await sql.query("insert into tilawah_audio_chunks (session_id, chunk_index, mime_type, byte_size, content_sha256, processing_status) values ($1,0,'audio/wav',100,'claim-test-hash','uploaded') returning id", [session.id]))[0];
const claimed = await sql.query(
  `with claimed_chunk as (
     update tilawah_audio_chunks c set processing_status='processing', processing_started_at=now(),
       processing_attempts=processing_attempts+1, last_processing_error=null, updated_at=now()
      where c.id=$1 and c.content_sha256=$3
        and (c.processing_status in ('uploaded','queued','failed')
          or (c.processing_status='processing' and c.processing_started_at < now()-interval '3 minutes'))
      returning c.id
   )
   insert into tilawah_audio_jobs (chunk_id, session_id, status, attempts, locked_at)
   select c.id,$2,'processing',1,now() from claimed_chunk c
   on conflict (chunk_id) do update set status='processing', attempts=tilawah_audio_jobs.attempts+1,
      locked_at=now(), updated_at=now()
   returning chunk_id as id`,
  [chunk.id, session.id, 'claim-test-hash'],
);
assert.equal(claimed.length, 1);
const state = (await sql.query('select c.processing_status, j.status as job_status, j.attempts from tilawah_audio_chunks c join tilawah_audio_jobs j on j.chunk_id=c.id where c.id=$1', [chunk.id]))[0];
assert.deepEqual([state.processing_status, state.job_status, state.attempts], ['processing', 'processing', 1]);
console.log('Chunk and job claimed together on isolated Neon branch.');
