/** Local PostgreSQL regression tests. No .env, network, or production database.
 * npm ci
 * npx tsx scripts/verifyMasterySecurity.ts
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { applyVerifiedMastery } from '../src/services/masteryApplication';
import { LearningRequestError, masteryNodeForEvent, readLearningBody, validateDuelInput, validateMasteryInput } from '../src/services/learningApiValidation';

const modulePath = process.env.PGLITE_MODULE_PATH || '@electric-sql/pglite';
const { PGlite } = await import(modulePath);
const pg = new PGlite();
try {
  // Exercise the shipped schema and unique constraints, rather than copies.
  for (const migration of ['001_initial_schema.sql', '014_observability_events.sql', '017_server_authoritative_learning.sql', '022_learning_event_integrity.sql']) {
    const text = await readFile(new URL(`../db/${migration}`, import.meta.url), 'utf8');
    await pg.exec(text.replace('create extension if not exists pgcrypto;', ''));
  }
  let beforeTransaction: (() => Promise<void>) | undefined;
  const adapter = {
    query: async (text: string, params: unknown[] = []) => (await pg.query(text, params)).rows,
    transaction: async (build: any) => {
      const hook = beforeTransaction;
      beforeTransaction = undefined;
      if (hook) await hook();
      return pg.transaction(async (tx: any) => {
        await tx.exec('set transaction isolation level read committed');
        const commands = build({ query: (text: string, params: unknown[]) => ({ text, params }) });
        const results = [];
        for (const command of commands) results.push((await tx.query(command.text, command.params)).rows);
        return results;
      });
    },
  };
  const sql = adapter as any;
  const query = adapter.query;
  const rule = { xp: 50, stars: 10, dailyXp: 150, dailyStars: 25 };
  const [owner] = await query("insert into users(clerk_user_id) values ('local-owner') returning id");
  const [other] = await query("insert into users(clerk_user_id) values ('local-other') returning id");
  const newChild = async () => (await query("insert into children(user_id,name) values ($1,'Test') returning id", [owner.id]))[0].id;
  const event = async (childId: string, resource = '1:1', extras: Record<string, unknown> = {}) => {
    const e = { type: 'tilawah_review', source: 'human_review', status: 'verified', score: 90, user: owner.id, metadata: {}, ...extras };
    return (await query(`insert into learning_events(user_id,child_id,event_type,source,status,resource_key,value_numeric,metadata)
      values($1,$2,$3,$4,$5,$6,$7,$8::jsonb) returning id`, [e.user, childId, e.type, e.source, e.status, resource, e.score, JSON.stringify(e.metadata)]))[0].id;
  };
  const apply = (childId: string, sourceEventId: string, nodeId = 'ayah:1:1', version: number | null = null, user = owner.id) =>
    applyVerifiedMastery(sql, user, { childId, sourceEventId, nodeId, version }, rule);
  const count = async (table: string, childId: string) => Number((await query(`select count(*) as n from ${table} where child_id=$1`, [childId]))[0].n);

  const child = await newChild();
  const firstEvent = await event(child);
  const first = await apply(child, firstEvent);
  assert.equal(first.status, 200);
  assert.equal(first.payload.state.mastery, 90);
  assert.equal(first.payload.state.timesPracticed, 1);
  assert.equal(first.payload.reward.xp_delta, 50);
  assert.equal(first.payload.reward.stars_delta, 5);
  const replay = await apply(child, firstEvent, 'ayah:1:1', 0);
  assert.equal(replay.payload.duplicate, true, 'retry with stale original version is idempotent');
  assert.equal(replay.payload.version, 1);
  assert.equal(replay.payload.state.timesPracticed, 1);
  assert.equal(replay.payload.reward.xp_delta, 0);
  assert.equal(await count('reward_ledger', child), 2, 'one event receipt plus one node reward');
  assert.equal((await apply(child, firstEvent, 'ayah:1:2')).status, 409, 'cannot reuse a score for another canonical node');
  assert.equal((await apply(child, firstEvent, 'ayah:1:1', null, other.id)).status, 404);
  assert.equal((await apply(await newChild(), firstEvent)).status, 409, 'event belongs to a different child');
  for (const extras of [{ status: 'observed' }, { source: 'client' }, { type: 'practice_session' }, { score: 101 }, { score: null }, { user: other.id }]) {
    assert.equal((await apply(child, await event(child, '1:1', extras))).status, 409);
  }
  assert.equal(await count('mastery_states', child), 1);

  const staleEvent = await event(child);
  assert.equal((await apply(child, staleEvent, 'ayah:1:1', 0)).status, 409);
  assert.equal(await count('reward_ledger', child), 2, 'stale version does not consume receipt');
  assert.equal((await apply(child, staleEvent, 'ayah:1:1', 1)).status, 200);
  assert.equal((await apply(child, firstEvent)).payload.state.timesPracticed, 2, 'old replay after a newer event never reapplies');

  const reviewedChild = await newChild();
  const reviewedEvent = await event(reviewedChild);
  await query(`insert into mastery_states(child_id,node_id,state) values($1,'ayah:1:1',$2::jsonb)`, [reviewedChild, JSON.stringify({ nodeId: 'ayah:1:1', mastery: 90, timesPracticed: 1, lastHumanReviewEventId: reviewedEvent })]);
  const reviewed = await apply(reviewedChild, reviewedEvent);
  assert.equal(reviewed.payload.state.timesPracticed, 1, 'teacher-applied event is not practiced twice');
  assert.equal(reviewed.payload.reward.xp_delta, 0);
  assert.equal(await count('reward_ledger', reviewedChild), 1);

  const cappedChild = await newChild();
  for (let ayah = 1; ayah <= 5; ayah++) assert.equal((await apply(cappedChild, await event(cappedChild, `1:${ayah}`), `ayah:1:${ayah}`)).status, 200);
  const [balance] = await query('select total_xp,total_stars from children where id=$1', [cappedChild]);
  assert.deepEqual(balance, { total_xp: 150, total_stars: 25 }, 'independent XP and stars daily caps');
  const partialChild = await newChild();
  await query(`insert into reward_ledger(user_id,child_id,event_type,xp_delta,stars_delta) values($1,$2,'COMPLETE_SESSION',140,24)`, [owner.id, partialChild]);
  const partial = await apply(partialChild, await event(partialChild));
  assert.equal(partial.payload.reward.xp_delta, 10);
  assert.equal(partial.payload.reward.stars_delta, 1);

  // Deliberately force state/event changes between the optimistic read and tx.
  const racedChild = await newChild();
  const racedEvent = await event(racedChild);
  beforeTransaction = async () => {
    await query(`insert into mastery_states(child_id,node_id,state,version) values($1,'ayah:1:1','{"mastery":20}',1)`, [racedChild]);
  };
  assert.equal((await apply(racedChild, racedEvent)).status, 409);
  assert.equal(await count('reward_ledger', racedChild), 0, 'lost CAS never consumes the event');
  assert.equal((await apply(racedChild, racedEvent)).status, 200, 'lost CAS can retry');
  const changedChild = await newChild();
  const changedEvent = await event(changedChild);
  beforeTransaction = async () => { await query("update learning_events set status='rejected' where id=$1", [changedEvent]); };
  assert.equal((await apply(changedChild, changedEvent)).status, 409);
  assert.equal(await count('mastery_states', changedChild), 0);
  assert.equal(await count('reward_ledger', changedChild), 0);

  // The child lock serializes the tx; force a second request's reads to precede
  // the first commit to exercise the post-lock receipt check on real SQL.
  const parallelChild = await newChild();
  const parallelEvent = await event(parallelChild);
  beforeTransaction = async () => { assert.equal((await apply(parallelChild, parallelEvent)).status, 200); };
  const parallelReplay = await apply(parallelChild, parallelEvent);
  assert.equal(parallelReplay.payload.duplicate, true);
  assert.equal(parallelReplay.payload.state.timesPracticed, 1);
  assert.equal(await count('reward_ledger', parallelChild), 2);

  await pg.exec(`create function fail_test_reward() returns trigger language plpgsql as $$ begin
    if NEW.reference_type = 'learning_node' then raise exception 'test reward failure'; end if; return NEW; end $$;
    create trigger fail_reward before insert on reward_ledger for each row execute function fail_test_reward();`);
  const rollbackChild = await newChild();
  const rollbackEvent = await event(rollbackChild);
  await assert.rejects(apply(rollbackChild, rollbackEvent), /test reward failure/);
  assert.equal(await count('mastery_states', rollbackChild), 0, 'state rolls back with reward failure');
  assert.equal(await count('reward_ledger', rollbackChild), 0, 'receipt rolls back with reward failure');
  assert.equal((await query('select total_xp from children where id=$1', [rollbackChild]))[0].total_xp, 0);
  await pg.exec('drop trigger fail_reward on reward_ledger; drop function fail_test_reward();');
  assert.equal((await apply(rollbackChild, rollbackEvent)).status, 200, 'retry after rollback remains possible');

  const valid = { childId: child, sourceEventId: firstEvent, nodeId: 'ayah:1:1' };
  for (const patch of [{ childId: 'bad' }, { nodeId: 'invented' }, { nodeId: 'ayah:1:8' }, { nodeId: 'ayah:115:1' }, { nodeId: 'hafalan-block-1-1' }, { sourceEventId: 'bad' }, { version: -1 }, { version: 1.5 }, { score: Infinity }]) {
    assert.throws(() => validateMasteryInput({ ...valid, ...patch }), LearningRequestError);
  }
  assert.equal(validateMasteryInput(valid).nodeId, 'ayah:1:1');
  assert.equal(masteryNodeForEvent({ event_type: 'ai_correction', source: 'server_groq_alignment', resource_key: randomUUID(), metadata: { surahNumber: 114, ayahNumber: 6 } }), 'ayah:114:6');
  const duel = { childId: child, clientEventKey: 'one', outcome: 'win', selfScore: 100, opponentScore: 80, pointsAwarded: 20 };
  assert.equal(validateDuelInput(duel).selfScore, 100);
  for (const patch of [{ childId: 'bad' }, { clientEventKey: 'x'.repeat(181) }, { selfScore: null, opponentScore: 'bad' }, { finishedAt: 'bad' }, { startedAt: '2026-01-02', finishedAt: '2026-01-01' }, { metadata: [] }, { metadata: { data: '😀'.repeat(1100) } }]) {
    assert.throws(() => validateDuelInput({ ...duel, ...patch }), LearningRequestError);
  }
  const request = (text: string) => new Request('https://local.test', { method: 'POST', body: text });
  for (const text of ['null', '[]', 'false', '{']) await assert.rejects(readLearningBody(request(text)), LearningRequestError);
  await assert.rejects(readLearningBody(request(' '.repeat(17000))), (error: any) => error.status === 413);
  const stream = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode(' '.repeat(9000))); controller.enqueue(new TextEncoder().encode(' '.repeat(9000))); controller.close(); } });
  await assert.rejects(readLearningBody(new Request('https://local.test', { method: 'POST', body: stream, duplex: 'half' } as any)), (error: any) => error.status === 413);
  assert.deepEqual(await readLearningBody(request('{}')), {});
  console.log('PASS mastery security: real PostgreSQL receipts, caps, ownership, replay, stale writes, event revalidation, rollback; bounded learning API validation.');
} finally { await pg.close(); }
