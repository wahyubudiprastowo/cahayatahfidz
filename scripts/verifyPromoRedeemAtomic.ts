/** Real in-memory PostgreSQL test for the atomic promo-code redemption CTE. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { PROMO_REDEEM_SQL } from '../worker';

const pg = new PGlite();
const query = async (text: string, params: unknown[] = []) => (await pg.query(text, params)).rows as Record<string, any>[];

try {
  for (const migration of ['001_initial_schema.sql', '006_payment_review_and_promo_codes.sql']) {
    const sql = (await readFile(new URL(`../db/${migration}`, import.meta.url), 'utf8'))
      .replace('create extension if not exists pgcrypto;', '');
    await pg.exec(sql);
  }

  const [alice] = await query(`insert into users (clerk_user_id, email) values ('promo-alice', 'alice@example.test') returning id`);
  const [bob] = await query(`insert into users (clerk_user_id, email) values ('promo-bob', 'bob@example.test') returning id`);
  const [carol] = await query(`insert into users (clerk_user_id, email) values ('promo-carol', 'carol@example.test') returning id`);
  const [shared] = await query(`insert into promo_codes (code, kind, duration_days, max_redemptions) values ('SHARED-CODE', 'trial', 7, 5) returning id`);
  const [lastSlot] = await query(`insert into promo_codes (code, kind, duration_days, max_redemptions) values ('LAST-SLOT', 'trial', 3, 1) returning id`);
  await query(`insert into promo_codes (code, kind, duration_days, max_redemptions, active) values ('OFF-CODE', 'trial', 7, 5, false)`);
  await query(`insert into promo_codes (code, kind, duration_days, max_redemptions, expires_at) values ('OLD-CODE', 'trial', 7, 5, now() - interval '1 day')`);

  const redeem = async (userId: string, code: string) => {
    const rows = await query(PROMO_REDEEM_SQL, [userId, code]);
    return rows[0] as { code_found: boolean; redeemed_now: boolean; duration_days: number | null };
  };
  const state = async (userId: string, codeId: string) => {
    const [code] = await query(`select redeemed_count from promo_codes where id = $1`, [codeId]);
    const [user] = await query(`select tier from users where id = $1`, [userId]);
    const [counts] = await query(
      `select
         (select count(*)::int from promo_code_redemptions where promo_code_id = $2 and user_id = $1) as redemptions,
         (select count(*)::int from subscriptions where user_id = $1 and provider = 'promo_code') as subscriptions,
         (select count(*)::int from admin_audit_logs where actor_user_id = $1 and action = 'promo_code_redeemed') as audits`,
      [userId, codeId],
    );
    return { redeemedCount: Number(code.redeemed_count), tier: user.tier, ...counts };
  };

  const first = await redeem(alice.id, 'SHARED-CODE');
  assert.equal(first.code_found, true);
  assert.equal(first.redeemed_now, true);
  assert.equal(first.duration_days, 7);
  assert.deepEqual(await state(alice.id, shared.id), { redeemedCount: 1, tier: 'pro', redemptions: 1, subscriptions: 1, audits: 1 });
  const [subscription] = await query(`select plan_key, status, ends_at from subscriptions where user_id = $1 and provider = 'promo_code'`, [alice.id]);
  assert.equal(subscription.plan_key, 'trial');
  assert.equal(subscription.status, 'active');
  assert.ok(new Date(subscription.ends_at).getTime() > Date.now() + 6 * 86400000);

  // A second redemption by the same account must fail atomically: the unique
  // constraint aborts the whole statement, including the redeemed_count bump.
  await assert.rejects(() => redeem(alice.id, 'SHARED-CODE'), (error: any) => error?.code === '23505');
  assert.deepEqual(await state(alice.id, shared.id), { redeemedCount: 1, tier: 'pro', redemptions: 1, subscriptions: 1, audits: 1 });

  // The last available slot goes to Bob; Carol gets a clean "exhausted" answer
  // without any redemption, subscription, tier or audit side effect.
  assert.equal((await redeem(bob.id, 'LAST-SLOT')).redeemed_now, true);
  const exhausted = await redeem(carol.id, 'LAST-SLOT');
  assert.deepEqual(exhausted, { code_found: true, redeemed_now: false, duration_days: 3 });
  assert.deepEqual(await state(carol.id, lastSlot.id), { redeemedCount: 1, tier: 'free', redemptions: 0, subscriptions: 0, audits: 0 });

  for (const code of ['UNKNOWN-CODE', 'OFF-CODE', 'OLD-CODE']) {
    assert.deepEqual(await redeem(carol.id, code), { code_found: false, redeemed_now: false, duration_days: null }, code);
  }

  console.log('Promo redemption is atomic: duplicate retries roll back, exhausted slots do not leak, inactive/expired codes grant nothing.');
} finally {
  await pg.close();
}
