import type { SqlExecutor } from '../server/d1Compat';
import { masteryNodeForEvent, type MasteryInput } from './learningApiValidation';
import { localDateKey } from './localDate';

type Result = { status: number; payload: Record<string, any> };
type RewardRule = { xp: number; stars: number; dailyXp: number; dailyStars: number };

/**
 * A zero-value reward_ledger entry is the event receipt. Its existing unique
 * (child_id, reference_type, reference_id) index prevents reuse without schema
 * changes. Keep receipt, state, node reward and balance in one transaction.
 */
export async function applyVerifiedMastery(sql: SqlExecutor & { isD1?: boolean }, userId: string, input: MasteryInput, rule: RewardRule): Promise<Result> {
  const { childId, nodeId, sourceEventId, version } = input;
  const child = await sql.query('select id from children where id = $1 and user_id = $2 limit 1', [childId, userId]);
  if (!child[0]) return { status: 404, payload: { error: 'Profil anak tidak ditemukan' } };
  const readCurrent = async () => {
    const rows = await sql.query('select state, version from mastery_states where child_id = $1 and node_id = $2 limit 1', [childId, nodeId]);
    return rows[0];
  };
  const duplicate = async (): Promise<Result | null> => {
    const receipt = await sql.query("select id from reward_ledger where child_id = $1 and reference_type = 'mastery_event' and reference_id = $2 limit 1", [childId, sourceEventId]);
    if (!receipt[0]) return null;
    const current = await readCurrent();
    return { status: 200, payload: { duplicate: true, state: current?.state || null, version: Number(current?.version || 0), reward: { xp_delta: 0, stars_delta: 0 } } };
  };
  const events = await sql.query(
    `select id, event_type, source, resource_key, metadata, value_numeric from learning_events
      where id = $1 and child_id = $2 and user_id = $3 and status = 'verified' limit 1`,
    [sourceEventId, childId, userId]
  );
  const event = events[0];
  if (!event || masteryNodeForEvent(event as any) !== nodeId) return { status: 409, payload: { error: 'Event server tidak cocok dengan ayat mastery' } };
  const score = event.value_numeric == null ? NaN : Number(event.value_numeric);
  if (!Number.isFinite(score) || score < 0 || score > 100) return { status: 409, payload: { error: 'Event mastery tidak membawa nilai server yang valid' } };
  const replay = await duplicate();
  if (replay) return replay;
  const stored = await readCurrent();
  const current = stored?.state || { nodeId, mastery: 0, status: 'available', timesPracticed: 0, easeFactor: 2.5, srIntervalDays: 1, consecutiveSuccess: 0, highestScore: 0 };
  const currentVersion = Number(stored?.version || 0);
  if (version !== null && version !== currentVersion) return { status: 409, payload: { error: 'Mastery berubah di perangkat lain', state: current, version: currentVersion } };
  // Authoritative review/correction producers may already have applied this
  // event directly. Receipt it without counting the same practice again.
  const alreadyApplied = current.sourceEventId === sourceEventId || current.lastHumanReviewEventId === sourceEventId;
  const previousMastery = Number(current.mastery || 0);
  const weight = Number(current.timesPracticed || 0) === 0 ? 1 : 0.6;
  const mastery = Math.min(100, Math.round(previousMastery * (1 - weight) + score * weight));
  const consecutiveSuccess = score >= 70 ? Number(current.consecutiveSuccess || 0) + 1 : 0;
  const intervalDays = consecutiveSuccess >= 4 ? Math.min(90, Math.round(Number(current.srIntervalDays || 7) * Number(current.easeFactor || 2.5))) : consecutiveSuccess === 3 ? 7 : consecutiveSuccess === 2 ? 3 : 1;
  const state = alreadyApplied ? current : {
    ...current, nodeId, mastery, status: mastery >= 70 ? 'mastered' : 'in_progress',
    timesPracticed: Number(current.timesPracticed || 0) + 1,
    lastPracticedAt: localDateKey(),
    nextReviewDate: localDateKey(new Date(Date.now() + intervalDays * 86400000)),
    srIntervalDays: intervalDays, consecutiveSuccess,
    highestScore: Math.max(Number(current.highestScore || 0), score), sourceEventId,
  };
  if (sql.isD1) {
    const stateJson = JSON.stringify(state);
    const updatedRows = await sql.query<{ state: any; version: number }>(
      `insert into mastery_states (child_id, node_id, state, version)
       select $1, $2, $3, 1
        where coalesce((select version from mastery_states where child_id = $1 and node_id = $2), 0) = $4
          and not exists (select 1 from reward_ledger where child_id = $1 and reference_type = 'mastery_event' and reference_id = $5)
       on conflict (child_id, node_id) do update
         set state = excluded.state, version = mastery_states.version + 1, updated_at = now()
         where mastery_states.version = $4
           and not exists (select 1 from reward_ledger where child_id = $1 and reference_type = 'mastery_event' and reference_id = $5)
       returning state, version`,
      [childId, nodeId, stateJson, currentVersion, sourceEventId]
    );
    const updatedD1 = updatedRows[0];
    if (!updatedD1) {
      const racedReplay = await duplicate();
      if (racedReplay) return racedReplay;
      return { status: 409, payload: { error: 'Mastery atau event berubah di perangkat lain' } };
    }
    await sql.query(
      `insert into reward_ledger (user_id, child_id, event_type, reference_type, reference_id, xp_delta, stars_delta, description)
       values ($1, $2, 'MASTERY_EVENT_APPLIED', 'mastery_event', $3, 0, 0, 'Verified mastery event applied')
       on conflict (child_id, reference_type, reference_id) where reference_type is not null and reference_id is not null do nothing`,
      [userId, childId, sourceEventId]
    );
    let xpDelta = 0;
    let starsDelta = 0;
    if (!alreadyApplied && previousMastery < 70 && mastery >= 70) {
      const dailyRows = await sql.query<{ xp: number; stars: number }>(
        `select coalesce(sum(xp_delta), 0) as xp, coalesce(sum(stars_delta), 0) as stars
           from reward_ledger where child_id = $1 and event_type = 'COMPLETE_SESSION' and created_at >= date('now')`,
        [childId]
      );
      const dailyXp = Number(dailyRows[0]?.xp || 0);
      const dailyStars = Number(dailyRows[0]?.stars || 0);
      const awardXp = Math.min(rule.xp, Math.max(0, rule.dailyXp - dailyXp));
      const awardStars = Math.min(Math.min(5, rule.stars), Math.max(0, rule.dailyStars - dailyStars));
      const rewardRows = await sql.query<{ xp_delta: number; stars_delta: number }>(
        `insert into reward_ledger (user_id, child_id, event_type, reference_type, reference_id, xp_delta, stars_delta, description)
         values ($1, $2, 'COMPLETE_SESSION', 'learning_node', $3, $4, $5, $6)
         on conflict (child_id, reference_type, reference_id) where reference_type is not null and reference_id is not null do nothing
         returning xp_delta, stars_delta`,
        [userId, childId, nodeId, awardXp, awardStars, `Tuntas belajar node: ${nodeId}`]
      );
      if (rewardRows[0]) {
        xpDelta = Number(rewardRows[0].xp_delta || 0);
        starsDelta = Number(rewardRows[0].stars_delta || 0);
        await sql.query(
          `update children set total_xp = total_xp + $2, total_stars = total_stars + $3, updated_at = now() where id = $1`,
          [childId, xpDelta, starsDelta]
        );
      }
    }
    const balRows = await sql.query<{ total_xp: number; total_stars: number }>(
      `select total_xp, total_stars from children where id = $1 limit 1`,
      [childId]
    );
    return {
      status: 200,
      payload: {
        state: updatedD1.state,
        version: Number(updatedD1.version),
        reward: {
          xp_delta: xpDelta,
          stars_delta: starsDelta,
          total_xp: balRows[0]?.total_xp ?? null,
          total_stars: balRows[0]?.total_stars ?? null,
        },
      },
    };
  }
  const results = await sql.transaction!((tx) => [
    // Separate statement: READ COMMITTED takes a fresh snapshot after waiting
    // for this lock. A lock CTE in the application statement would not do that.
    tx.query('select id from children where id = $1 and user_id = $2 for update', [childId, userId]),
    tx.query(
      `with eligible as (
         select le.id from learning_events le join children c on c.id = le.child_id
          where le.id::text = $4 and le.child_id = $2 and le.user_id = $1 and c.user_id = $1
            and le.status = 'verified' and le.value_numeric = $13
            and le.event_type = $14 and le.source = $15
            and le.resource_key is not distinct from $16 and le.metadata = $17::jsonb
            and coalesce((select version from mastery_states where child_id=$2 and node_id=$3),0) = $6
            and not exists (select 1 from reward_ledger where child_id = $2 and reference_type = 'mastery_event' and reference_id = $4)
       ), updated as (
         insert into mastery_states (child_id, node_id, state, version)
         select $2, $3, $5::jsonb, 1 from eligible
         on conflict (child_id, node_id) do update
           set state = excluded.state, version = mastery_states.version + 1, updated_at = now()
           where mastery_states.version = $6
         returning state, version
       ), receipt as (
         insert into reward_ledger (user_id, child_id, event_type, reference_type, reference_id, xp_delta, stars_delta, description)
         select $1, $2, 'MASTERY_EVENT_APPLIED', 'mastery_event', $4, 0, 0, 'Verified mastery event applied' from updated
         returning id
       ), daily as (
         select coalesce(sum(xp_delta), 0)::int as xp, coalesce(sum(stars_delta), 0)::int as stars
           from reward_ledger where child_id = $2 and event_type = 'COMPLETE_SESSION' and created_at >= current_date
       ), reward as (
         insert into reward_ledger (user_id, child_id, event_type, reference_type, reference_id, xp_delta, stars_delta, description)
         select $1, $2, 'COMPLETE_SESSION', 'learning_node', $3,
                least($8, greatest(0, $10 - daily.xp)), least($9, greatest(0, $11 - daily.stars)), $12
           from receipt cross join daily where $7::boolean
         on conflict (child_id, reference_type, reference_id) where reference_type is not null and reference_id is not null do nothing
         returning xp_delta, stars_delta
       ), balance as (
         update children c set total_xp = c.total_xp + reward.xp_delta,
           total_stars = c.total_stars + reward.stars_delta, updated_at = now()
           from reward where c.id = $2 returning c.total_xp, c.total_stars
       ) select updated.state, updated.version,
           coalesce((select xp_delta from reward),0)::int as xp_delta,
           coalesce((select stars_delta from reward),0)::int as stars_delta,
           (select total_xp from balance) as total_xp, (select total_stars from balance) as total_stars
         from updated cross join receipt`,
      [userId, childId, nodeId, sourceEventId, JSON.stringify(state), currentVersion,
        !alreadyApplied && previousMastery < 70 && mastery >= 70, rule.xp, Math.min(5, rule.stars), rule.dailyXp, rule.dailyStars,
        `Tuntas belajar node: ${nodeId}`, score, event.event_type, event.source, event.resource_key, JSON.stringify(event.metadata)]
    ),
  ], { isolationLevel: 'ReadCommitted' });
  const updated = results[1][0];
  if (!updated) {
    const racedReplay = await duplicate();
    if (racedReplay) return racedReplay;
    return { status: 409, payload: { error: 'Mastery atau event berubah di perangkat lain' } };
  }
  return { status: 200, payload: {
    state: updated.state, version: Number(updated.version),
    reward: { xp_delta: updated.xp_delta, stars_delta: updated.stars_delta, total_xp: updated.total_xp, total_stars: updated.total_stars },
  } };
}
