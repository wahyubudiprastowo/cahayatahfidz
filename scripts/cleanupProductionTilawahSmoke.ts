import 'dotenv/config';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { neon } from '@neondatabase/serverless';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const sql = neon(process.env.DATABASE_URL);
const sessions = await sql.query(
  `select id, status, human_review_status from tilawah_sessions
    where source = 'production_realtime_smoke' and created_at > now() - interval '7 days'
    order by created_at desc limit 50`,
) as Array<{ id: string; status: string; human_review_status: string }>;
for (const session of sessions) {
  assert.equal(session.status, 'cancelled', 'Refusing to remove a non-cancelled session');
  assert.equal(session.human_review_status, 'unreviewed', 'Refusing to remove a human-reviewed session');
}
const ids = sessions.map((session) => session.id);
if (ids.length) {
  const official = (await sql.query(
    `select (select count(*) from learning_events where metadata->>'sessionId' = any($1::text[]))::int as events,
            (select count(*) from reward_ledger where metadata->>'sessionId' = any($1::text[]))::int as rewards`, [ids],
  ))[0];
  assert.deepEqual([official.events, official.rewards], [0, 0], 'Refusing to remove official records');
  const keys = await sql.query(
    'select distinct object_key from tilawah_audio_chunks where session_id = any($1::uuid[]) and object_key is not null', [ids],
  ) as Array<{ object_key: string }>;
  for (const { object_key } of keys) {
    assert.ok(object_key.startsWith('tilawah/'), 'Unexpected object key prefix');
    execFileSync('npx', ['wrangler', 'r2', 'object', 'delete', `bucket-cahayatahfidz/${object_key}`, '--remote', '--force'], { stdio: 'ignore' });
  }
  await sql.query("delete from tilawah_sequence_observations where metadata->>'sessionId' = any($1::text[])", [ids]);
  await sql.query("delete from tilawah_sessions where id = any($1::uuid[]) and source = 'production_realtime_smoke' and status = 'cancelled' and human_review_status = 'unreviewed'", [ids]);
}
console.log(`Removed ${ids.length} cancelled synthetic realtime smoke session(s).`);
