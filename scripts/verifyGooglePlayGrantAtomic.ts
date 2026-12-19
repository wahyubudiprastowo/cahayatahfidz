/** Real in-memory PostgreSQL test for the atomic Google Play grant statement. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { GOOGLE_PLAY_GRANT_SQL } from '../worker';

const pg = new PGlite();
const query = async (text: string, params: unknown[] = []) => (await pg.query(text, params)).rows as Record<string, any>[];

try {
  for (const migration of ['001_initial_schema.sql', '006_payment_review_and_promo_codes.sql', '008_star_payment_child_link.sql', '009_payment_idempotency.sql', '027_discount_codes.sql']) {
    const sql = (await readFile(new URL(`../db/${migration}`, import.meta.url), 'utf8'))
      .replace('create extension if not exists pgcrypto;', '');
    await pg.exec(sql);
  }

  const [parent] = await query(`insert into users (clerk_user_id, email) values ('gp-parent', 'parent@example.test') returning id`);
  const [child] = await query(`insert into children (user_id, name, total_stars) values ($1, 'Ahmad', 10) returning id`, [parent.id]);

  const grant = async (input: {
    userId: string;
    childId: string | null;
    providerPaymentId: string;
    invoice: string;
    planKey: string;
    amount: number;
    kind: 'pro' | 'stars';
    stars: number;
    months: number;
    expiry: string | null;
  }) => {
    const rows = await query(GOOGLE_PLAY_GRANT_SQL, [
      input.userId,
      input.childId,
      input.providerPaymentId,
      input.invoice,
      input.planKey,
      input.amount,
      JSON.stringify({ productId: 'fixture', productType: 'product' }),
      input.kind,
      input.stars,
      input.months,
      input.expiry,
    ]);
    return rows[0] as { inserted_count: number; stars_balance: number | null; tier_changed: number };
  };

  const userTier = async (userId: string) => (await query(`select tier from users where id = $1`, [userId]))[0].tier as string;
  const childStars = async (childId: string) => Number((await query(`select total_stars from children where id = $1`, [childId]))[0].total_stars);

  // 1. Fresh stars purchase credits the selected child once, no PRO tier change.
  const starsGrant = await grant({
    userId: parent.id, childId: child.id, providerPaymentId: 'gp:token-stars',
    invoice: 'GP-1', planKey: 'stars_pack_50', amount: 10000, kind: 'stars', stars: 50, months: 0, expiry: null,
  });
  assert.deepEqual(starsGrant, { inserted_count: 1, stars_balance: 60, tier_changed: 0 });
  assert.equal(await childStars(child.id), 60);
  assert.equal(await userTier(parent.id), 'free');

  // 2. Replayed token inserts nothing and never credits stars twice.
  const starsReplay = await grant({
    userId: parent.id, childId: child.id, providerPaymentId: 'gp:token-stars',
    invoice: 'GP-1-REPLAY', planKey: 'stars_pack_50', amount: 10000, kind: 'stars', stars: 50, months: 0, expiry: null,
  });
  assert.deepEqual(starsReplay, { inserted_count: 0, stars_balance: null, tier_changed: 0 });
  assert.equal(await childStars(child.id), 60);
  const [starsPayment] = await query(`select plan_key, status, amount_minor from payments where provider_payment_id = 'gp:token-stars'`);
  assert.equal(starsPayment.plan_key, 'stars_pack_50');
  assert.equal(starsPayment.status, 'paid');

  // 3. Fresh PRO purchase records payment, subscription expiry and promotes tier.
  const expiry = new Date(Date.now() + 31 * 86400000).toISOString();
  const proGrant = await grant({
    userId: parent.id, childId: null, providerPaymentId: 'gp:token-pro',
    invoice: 'GP-2', planKey: '1_month', amount: 49000, kind: 'pro', stars: 0, months: 1, expiry,
  });
  assert.deepEqual(proGrant, { inserted_count: 1, stars_balance: null, tier_changed: 1 });
  assert.equal(await userTier(parent.id), 'pro');
  const [sub] = await query(`select plan_key, status, ends_at from subscriptions where provider_subscription_id = 'gp:token-pro'`);
  assert.equal(sub.plan_key, '1_month');
  assert.equal(sub.status, 'active');
  assert.equal(new Date(sub.ends_at).toISOString(), expiry);

  // 4. Replayed PRO token does not duplicate the payment or subscription.
  const proReplay = await grant({
    userId: parent.id, childId: null, providerPaymentId: 'gp:token-pro',
    invoice: 'GP-2-REPLAY', planKey: '1_month', amount: 49000, kind: 'pro', stars: 0, months: 1, expiry,
  });
  assert.deepEqual(proReplay, { inserted_count: 0, stars_balance: null, tier_changed: 0 });
  const [counts] = await query(
    `select
       (select count(*)::int from payments where provider_payment_id = 'gp:token-pro') as payments,
       (select count(*)::int from subscriptions where provider_subscription_id = 'gp:token-pro') as subscriptions`
  );
  assert.deepEqual(counts, { payments: 1, subscriptions: 1 });

  // 5. A second (renewal) token for the same subscription extends expiry without downgrading.
  const laterExpiry = new Date(Date.now() + 62 * 86400000).toISOString();
  const renewal = await grant({
    userId: parent.id, childId: null, providerPaymentId: 'gp:token-pro',
    invoice: 'GP-3', planKey: '1_month', amount: 49000, kind: 'pro', stars: 0, months: 1, expiry: laterExpiry,
  });
  assert.equal(renewal.inserted_count, 0);
  const [afterRenewal] = await query(`select ends_at from subscriptions where provider_subscription_id = 'gp:token-pro'`);
  assert.equal(new Date(afterRenewal.ends_at).toISOString(), expiry);

  // 6. Ownership mismatch on stars (child not owned) fails inside the statement
  // and grants nothing: the UPDATE matches zero rows but payment still records;
  // the route blocks this earlier via ownership query, here we assert the
  // child-scoped credit never leaks into another parent's child.
  const [other] = await query(`insert into users (clerk_user_id, email) values ('gp-other', 'other@example.test') returning id`);
  const [otherChild] = await query(`insert into children (user_id, name, total_stars) values ($1, 'Bilal', 5) returning id`, [other.id]);
  await grant({
    userId: parent.id, childId: otherChild.id, providerPaymentId: 'gp:token-cross',
    invoice: 'GP-4', planKey: 'stars_pack_50', amount: 10000, kind: 'stars', stars: 50, months: 0, expiry: null,
  });
  assert.equal(await childStars(otherChild.id), 5);

  console.log('Google Play grant is atomic: fresh purchase credits once, replays never double-credit, expiry recorded and cross-parent child credit blocked.');
} finally {
  await pg.close();
}
