import { neon } from '@neondatabase/serverless';
import { verifyToken } from '@clerk/backend';
import { verifyWebhook } from '@clerk/backend/webhooks';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DATABASE_URL?: string;
  CLERK_SECRET_KEY?: string;
  CLERK_WEBHOOK_SIGNING_SECRET?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  MIDTRANS_SERVER_KEY?: string;
  MIDTRANS_CLIENT_KEY?: string;
  MIDTRANS_MERCHANT_ID?: string;
  MIDTRANS_IS_PRODUCTION?: string;
}

type UserRow = {
  id: string;
  clerk_user_id: string;
  email: string | null;
  display_name: string | null;
  role: string;
  tier: 'guest' | 'free' | 'pro';
  is_suspended: boolean;
};

const plans: Record<string, { name: string; months: number; amountIdr: number }> = {
  '1_month': { name: 'Cahaya Tahfiz Premium 1 Bulan', months: 1, amountIdr: 49000 },
  '3_months': { name: 'Cahaya Tahfiz Premium 3 Bulan', months: 3, amountIdr: 99000 },
  '1_year': { name: 'Cahaya Tahfiz Premium 1 Tahun', months: 12, amountIdr: 299000 },
  lifetime: { name: 'Cahaya Tahfiz Premium Seumur Hidup', months: 999, amountIdr: 1199000 },
};

type Entitlements = {
  allSurahs: boolean;
  allIqra: boolean;
  allGames: boolean;
  savedProgress: boolean;
  surahLimit: number;
  gameLimit: number;
  iqraPageLimit: number | null;
  aiDailyQuota: number;
};

function entitlementsForTier(tier: UserRow['tier']): Entitlements {
  if (tier === 'pro') {
    return {
      allSurahs: true,
      allIqra: true,
      allGames: true,
      savedProgress: true,
      surahLimit: 114,
      gameLimit: 8,
      iqraPageLimit: null,
      aiDailyQuota: 20,
    };
  }

  if (tier === 'free') {
    return {
      allSurahs: false,
      allIqra: false,
      allGames: false,
      savedProgress: true,
      surahLimit: 22,
      gameLimit: 3,
      iqraPageLimit: null,
      aiDailyQuota: 1,
    };
  }

  return {
    allSurahs: false,
    allIqra: false,
    allGames: false,
    savedProgress: false,
    surahLimit: 4,
    gameLimit: 1,
    iqraPageLimit: 5,
    aiDailyQuota: 0,
  };
}

const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });

const errorJson = (message: string, status: number) => json({ error: message }, status);

async function sendTransactionalEmail(
  env: Env,
  input: { to: string; subject: string; html: string; text: string }
): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.RESEND_API_KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: env.RESEND_FROM_EMAIL || 'Cahaya Tahfiz <onboarding@resend.dev>',
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
    }),
  });
  if (!response.ok) {
    console.error('[Resend Error]', response.status, await response.text());
    return false;
  }
  return true;
}

function db(env: Env) {
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL belum dikonfigurasi');
  return neon(env.DATABASE_URL);
}

async function readJson(request: Request): Promise<Record<string, any>> {
  try {
    return (await request.json()) as Record<string, any>;
  } catch {
    return {};
  }
}

async function clerkUserId(request: Request, env: Env): Promise<string | null> {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token || !env.CLERK_SECRET_KEY) return null;
  try {
    const payload = await verifyToken(token, { secretKey: env.CLERK_SECRET_KEY });
    return payload.sub || null;
  } catch {
    return null;
  }
}

async function requireUser(request: Request, env: Env): Promise<UserRow | Response> {
  const clerkId = await clerkUserId(request, env);
  if (!clerkId) return errorJson('Autentikasi Clerk diperlukan', 401);
  const sql = db(env);
  const rows = await sql.query(
    `select id, clerk_user_id, email, display_name, role, tier, is_suspended
     from users where clerk_user_id = $1 limit 1`,
    [clerkId]
  ) as UserRow[];
  if (!rows[0] || rows[0].is_suspended) return errorJson('Akun tidak ditemukan atau ditangguhkan', 403);
  return rows[0];
}

async function requireAdmin(request: Request, env: Env): Promise<UserRow | Response> {
  const user = await requireUser(request, env);
  if (user instanceof Response) return user;
  if (!['admin', 'super_admin'].includes(user.role)) return errorJson('Akses admin diperlukan', 403);
  return user;
}

async function sha512(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-512', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let index = 0; index < a.length; index += 1) result |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return result === 0;
}

async function api(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  if (!path.startsWith('/api/')) return null;

  if (method === 'OPTIONS') return new Response(null, { status: 204 });

  try {
    if (path === '/api/health' && method === 'GET') {
      if (!env.DATABASE_URL) return json({ ok: false, database: 'not_configured' }, 503);
      await db(env).query('select 1');
      return json({ ok: true, database: 'ok' });
    }

    if (path === '/api/me/sync' && method === 'POST') {
      const clerkId = await clerkUserId(request, env);
      if (!clerkId) return errorJson('Autentikasi Clerk diperlukan', 401);
      const body = await readJson(request);
      const sql = db(env);
      const rows = await sql.query(
        `insert into users (clerk_user_id, email, display_name, phone, tier)
         values ($1, $2, $3, $4, 'free')
         on conflict (clerk_user_id) do update set
           email = coalesce(excluded.email, users.email),
           display_name = coalesce(excluded.display_name, users.display_name),
           phone = coalesce(excluded.phone, users.phone),
           updated_at = now(), last_seen_at = now()
         returning id, clerk_user_id, email, display_name, role, tier, is_suspended`,
        [clerkId, body.email || null, body.displayName || null, body.whatsapp || null]
      ) as UserRow[];
      if (rows[0] && String(body.childName || '').trim()) {
        const childName = String(body.childName).trim().slice(0, 120);
        const existingChildren = await sql.query('select id from children where user_id = $1 limit 1', [rows[0].id]);
        if (!existingChildren[0]) {
          await sql.query(
            `insert into children (user_id, name, learning_level) values ($1, $2, 'pemula')`,
            [rows[0].id, childName]
          );
        }
      }
      if (body.referralCode && rows[0]) {
        await sql.query(
          `insert into affiliate_leads (affiliate_id, user_id, referral_code, status, registered_at)
           select id, $2, code, 'registered_free', now() from affiliate_partners
           where upper(code) = upper($1)
           on conflict (affiliate_id, user_id) do update set status = 'registered_free', updated_at = now()`,
          [String(body.referralCode).trim(), rows[0].id]
        );
      }
      return json({ user: rows[0] });
    }

    if (path === '/api/me' && method === 'GET') {
      const user = await requireUser(request, env);
      return user instanceof Response ? user : json({ user });
    }

    if (path === '/api/me/entitlements' && method === 'GET') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      return json({ tier: user.tier, source: 'neon.users.tier', features: entitlementsForTier(user.tier) });
    }

    if (path === '/api/children' && method === 'GET') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const children = await db(env).query(
        `select id, name, birth_year, learning_level, total_stars, total_xp, streak_days, created_at, updated_at
         from children where user_id = $1 order by created_at asc`,
        [user.id]
      );
      return json({ children });
    }

    if (path === '/api/children' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      const name = String(body.name || '').trim();
      const level = String(body.learningLevel || 'pemula');
      if (!name || name.length > 120 || !['pemula', 'menengah', 'mahir'].includes(level)) return errorJson('Profil anak tidak valid', 400);
      const sql = db(env);
      const count = await sql.query('select count(*)::text as count from children where user_id = $1', [user.id]) as { count: string }[];
      if (Number(count[0]?.count || 0) >= 20) return errorJson('Batas profil anak tercapai', 400);
      const rows = await sql.query(
        `insert into children (user_id, name, birth_year, learning_level) values ($1, $2, $3, $4)
         returning id, name, birth_year, learning_level, total_stars, total_xp, streak_days, created_at, updated_at`,
        [user.id, name, body.birthYear ?? null, level]
      );
      return json({ child: rows[0] }, 201);
    }

    const childMatch = path.match(/^\/api\/children\/([^/]+)$/);
    if (childMatch && method === 'PATCH') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      const rows = await db(env).query(
        `update children set name = coalesce($3, name), birth_year = coalesce($4, birth_year),
         learning_level = coalesce($5, learning_level), total_stars = coalesce($6, total_stars),
         total_xp = coalesce($7, total_xp), streak_days = coalesce($8, streak_days), updated_at = now()
         where id = $1 and user_id = $2
         returning id, name, birth_year, learning_level, total_stars, total_xp, streak_days, created_at, updated_at`,
        [decodeURIComponent(childMatch[1]), user.id, body.name == null ? null : String(body.name).trim(), body.birthYear ?? null, body.learningLevel ?? null, body.totalStars ?? null, body.totalXp ?? null, body.streakDays ?? null]
      );
      return rows[0] ? json({ child: rows[0] }) : errorJson('Profil anak tidak ditemukan', 404);
    }

    if (path === '/api/progress' && method === 'GET') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const childId = url.searchParams.get('childId');
      if (!childId) return errorJson('childId wajib diisi', 400);
      const progress = await db(env).query(
        `select lp.id, lp.feature_key, lp.resource_key, lp.progress, lp.updated_at
         from learning_progress lp join children c on c.id = lp.child_id
         where c.id = $1 and c.user_id = $2 order by lp.updated_at desc`,
        [childId, user.id]
      );
      return json({ progress });
    }

    if (path === '/api/progress' && method === 'PUT') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      if (!body.childId || !body.featureKey || !body.resourceKey || typeof body.progress !== 'object') return errorJson('Data progres tidak valid', 400);
      const rows = await db(env).query(
        `insert into learning_progress (child_id, feature_key, resource_key, progress)
         select $1, $2, $3, $4::jsonb from children where id = $1 and user_id = $5
         on conflict (child_id, feature_key, resource_key) do update set progress = excluded.progress, updated_at = now()
         returning id, feature_key, resource_key, progress, updated_at`,
        [body.childId, body.featureKey, body.resourceKey, JSON.stringify(body.progress), user.id]
      );
      return rows[0] ? json({ progress: rows[0] }) : errorJson('Profil anak tidak ditemukan', 404);
    }

    if (path === '/api/affiliate/click' && method === 'POST') {
      const body = await readJson(request);
      const code = String(body.code || '').trim();
      const visitorId = String(body.visitorId || '').trim().slice(0, 160);
      if (!/^[a-z0-9][a-z0-9_-]{2,24}$/i.test(code) || !visitorId) return errorJson('Referral tidak valid', 400);
      const rows = await db(env).query(
        `insert into affiliate_clicks (affiliate_id, visitor_id, landing_path)
         select id, $2, $3 from affiliate_partners where upper(code) = upper($1) and enabled = true returning id`,
        [code, visitorId, String(body.landingPath || '').slice(0, 500) || null]
      );
      return json({ recorded: rows.length > 0 }, 201);
    }

    if (path === '/api/webhooks/clerk' && method === 'POST') {
      if (!env.CLERK_WEBHOOK_SIGNING_SECRET) return errorJson('CLERK_WEBHOOK_SIGNING_SECRET belum dikonfigurasi', 503);
      let event: Awaited<ReturnType<typeof verifyWebhook>>;
      try {
        event = await verifyWebhook(request.clone(), { signingSecret: env.CLERK_WEBHOOK_SIGNING_SECRET });
      } catch {
        return errorJson('Signature Clerk webhook tidak valid', 400);
      }
      const eventId = request.headers.get('svix-id') || request.headers.get('webhook-id');
      if (!eventId) return errorJson('Missing webhook id', 400);
      const sql = db(env);
      const accepted = await sql.query(
        `insert into clerk_webhook_events (event_id, event_type) values ($1, $2) on conflict (event_id) do nothing returning event_id`,
        [eventId, event.type]
      ) as { event_id: string }[];
      if (!accepted[0]) return new Response('Already processed', { status: 200 });
      if (event.type === 'user.created' || event.type === 'user.updated') {
        const data = event.data as any;
        await sql.query(
          `insert into users (clerk_user_id, email, display_name, tier) values ($1, $2, $3, 'free')
           on conflict (clerk_user_id) do update set email = excluded.email, display_name = excluded.display_name, updated_at = now(), last_seen_at = now()`,
          [data.id, data.email_addresses?.[0]?.email_address || null, `${data.first_name || ''} ${data.last_name || ''}`.trim() || null]
        );
      } else if (event.type === 'user.deleted') {
        await sql.query(`update users set is_suspended = true, suspended_reason = 'Clerk user deleted', updated_at = now() where clerk_user_id = $1`, [event.data.id]);
      }
      return new Response('OK', { status: 200 });
    }

    if (path === '/api/webhooks/midtrans' && method === 'POST') {
      if (!env.MIDTRANS_SERVER_KEY) return errorJson('MIDTRANS_SERVER_KEY belum dikonfigurasi', 503);
      const event = await readJson(request);
      // Midtrans dashboard's "Test notification URL" may send an empty probe.
      // A probe is acknowledged but can never change payment state.
      if (!event.order_id && !event.signature_key) return json({ ok: true, probe: true });
      const expected = await sha512(`${event.order_id || ''}${event.status_code || ''}${event.gross_amount || ''}${env.MIDTRANS_SERVER_KEY}`);
      if (!constantTimeEqual(String(event.signature_key || ''), expected)) return errorJson('Signature Midtrans tidak valid', 401);
      const status = String(event.transaction_status || '');
      const paymentStatus = status === 'settlement' || (status === 'capture' && event.fraud_status === 'accept') ? 'paid' : status === 'pending' ? 'pending' : status === 'expire' ? 'expired' : status.includes('refund') ? 'refunded' : 'failed';
      const sql = db(env);
      const updated = await sql.query(
        `update payments set status = $2, paid_at = case when $2 = 'paid' then coalesce(paid_at, now()) else paid_at end, raw_event = $3::jsonb, updated_at = now() where invoice_number = $1 and status is distinct from $2 returning id, user_id, plan_key`,
        [String(event.order_id), paymentStatus, JSON.stringify(event)]
      ) as { id: string; user_id: string; plan_key: string }[];
      if (paymentStatus === 'paid' && updated[0]) {
        const plan = plans[updated[0].plan_key];
        await sql.query(
          `insert into subscriptions (user_id, provider, provider_subscription_id, plan_key, status, starts_at, ends_at)
           values ($1, 'midtrans', $2, $3, 'active', now(), case when $4 >= 999 then null else now() + ($4::text || ' months')::interval end)
           on conflict (provider_subscription_id) do update set status = 'active', updated_at = now()`,
          [updated[0].user_id, String(event.order_id), updated[0].plan_key, plan?.months || 1]
        );
        await sql.query(`update users set tier = 'pro', updated_at = now() where id = $1`, [updated[0].user_id]);
      }

      if (updated[0] && env.RESEND_API_KEY) {
        const recipients = await sql.query(
          `select email, display_name from users where id = $1 limit 1`,
          [updated[0].user_id]
        ) as { email: string | null; display_name: string | null }[];
        const recipient = recipients[0];
        if (recipient?.email) {
          const statusLabel = paymentStatus === 'paid' ? 'berhasil' : paymentStatus === 'pending' ? 'menunggu pembayaran' : paymentStatus;
          const subject = paymentStatus === 'paid'
            ? 'Pembayaran Cahaya Tahfiz berhasil'
            : `Status pembayaran Cahaya Tahfiz: ${statusLabel}`;
          await sendTransactionalEmail(env, {
            to: recipient.email,
            subject,
            text: `Assalamu'alaikum ${recipient.display_name || 'Wali Santri'},\n\nStatus pembayaran untuk invoice ${event.order_id}: ${statusLabel}.\n\nCahaya Tahfiz`,
            html: `<div style="font-family:Arial,sans-serif;line-height:1.6"><h2>Cahaya Tahfiz</h2><p>Assalamu'alaikum ${recipient.display_name || 'Wali Santri'},</p><p>Status pembayaran invoice <strong>${event.order_id}</strong>: <strong>${statusLabel}</strong>.</p><p>Jazakumullahu khairan.</p></div>`,
          });
        }
      }
      return json({ ok: true });
    }

    if (path === '/api/payments/midtrans/create' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      if (!env.MIDTRANS_SERVER_KEY) return errorJson('MIDTRANS_SERVER_KEY belum dikonfigurasi', 503);
      const body = await readJson(request);
      const planKey = String(body.planId || '');
      const plan = plans[planKey];
      if (!plan) return errorJson('Paket PRO tidak valid', 400);
      const paymentMethod = String(body.paymentMethod || 'qris');
      const selectedBank = String(body.selectedBank || 'bca');
      const selectedEwallet = String(body.selectedEwallet || 'gopay');
      const enabledPayments: Record<string, string[]> = {
        qris: ['other_qris'],
        bank_va: [selectedBank === 'mandiri' ? 'echannel' : `${selectedBank}_va`],
        ewallet: [selectedEwallet],
        card: ['credit_card'],
      };
      if (!enabledPayments[paymentMethod]) return errorJson('Metode pembayaran tidak didukung', 400);
      const referral = String(body.referralCode || '').trim().slice(0, 32);
      const sql = db(env);
      const affiliate = referral ? await sql.query(`select code from affiliate_partners where upper(code) = upper($1) and enabled = true limit 1`, [referral]) as { code: string }[] : [];
      const discount = affiliate[0] ? 10 : 0;
      const grossAmount = Math.max(1000, Math.round(plan.amountIdr * (1 - discount / 100)));
      const orderId = `CT-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
      await sql.query(`insert into payments (user_id, provider, provider_payment_id, invoice_number, plan_key, amount_minor, currency, status, referral_code) values ($1, 'midtrans', $2, $2, $3, $4, 'IDR', 'pending', $5)`, [user.id, orderId, planKey, grossAmount, affiliate[0]?.code || null]);
      const endpoint = env.MIDTRANS_IS_PRODUCTION === 'true' ? 'https://app.midtrans.com/snap/v1/transactions' : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
      const auth = btoa(`${env.MIDTRANS_SERVER_KEY}:`);
      const upstream = await fetch(endpoint, { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Basic ${auth}` }, body: JSON.stringify({ transaction_details: { order_id: orderId, gross_amount: grossAmount }, customer_details: { first_name: user.display_name || 'Pelanggan', email: user.email || undefined }, item_details: [{ id: planKey, price: grossAmount, quantity: 1, name: plan.name }], enabled_payments: enabledPayments[paymentMethod] }) });
      const payload = await upstream.json() as any;
      if (!upstream.ok || !payload.token) return errorJson('Midtrans gagal membuat checkout', 502);
      await sql.query(`update payments set raw_event = $2::jsonb, updated_at = now() where invoice_number = $1`, [orderId, JSON.stringify(payload)]);
      return json({ orderId, grossAmount, snapToken: payload.token, redirectUrl: payload.redirect_url, discountPercent: discount }, 201);
    }

    if (path === '/api/admin/me' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      return admin instanceof Response ? admin : json({ admin });
    }

    if (path === '/api/admin/users' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const users = await db(env).query(
        `select u.id, u.clerk_user_id, u.email, u.display_name, u.phone, u.role, u.tier,
                u.is_suspended, u.suspended_reason, u.created_at, u.updated_at,
                c.id as child_id, c.name as child_name, c.total_stars, c.total_xp,
                c.streak_days, c.learning_level
         from users u
         left join lateral (select * from children where children.user_id = u.id order by created_at asc limit 1) c on true
         order by u.created_at desc limit 500`
      );
      return json({ users });
    }

    if (path === '/api/admin/subscriptions' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const subscriptions = await db(env).query(
        `select s.id, s.user_id, s.provider, s.provider_subscription_id, s.plan_key, s.status,
                s.starts_at, s.ends_at, s.created_at, u.display_name, u.email, u.phone
         from subscriptions s join users u on u.id = s.user_id
         order by s.created_at desc limit 500`
      );
      return json({ subscriptions });
    }

    if (path === '/api/admin/reports' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const sql = db(env);
      const [users, payments, subscriptions, children] = await Promise.all([
        sql.query(`select count(*)::int as total, count(*) filter (where tier = 'pro')::int as pro, count(*) filter (where is_suspended)::int as suspended from users`),
        sql.query(`select count(*)::int as total, count(*) filter (where status = 'paid')::int as paid, coalesce(sum(amount_minor) filter (where status = 'paid'), 0)::bigint as revenue from payments`),
        sql.query(`select count(*)::int as active from subscriptions where status = 'active' and (ends_at is null or ends_at > now())`),
        sql.query(`select count(*)::int as total, coalesce(sum(total_stars), 0)::int as stars, coalesce(sum(total_xp), 0)::int as xp from children`),
      ]);
      return json({ report: { users: users[0] || {}, payments: payments[0] || {}, subscriptions: subscriptions[0] || {}, children: children[0] || {} } });
    }

    if (path === '/api/admin/audit' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const logs = await db(env).query(
        `select l.id, l.action, l.target_user_id, l.metadata, l.created_at,
                a.display_name as actor_name, t.display_name as target_name, t.email as target_email
         from admin_audit_logs l
         left join users a on a.id = l.actor_user_id
         left join users t on t.id = l.target_user_id
         order by l.created_at desc limit 500`
      );
      return json({ logs });
    }

    if (path === '/api/admin/payments' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const payments = await db(env).query(
        `select p.id, p.invoice_number, p.provider, p.plan_key, p.amount_minor, p.currency,
                p.status, p.referral_code, p.paid_at, p.created_at, p.updated_at,
                u.display_name, u.email, u.phone
         from payments p join users u on u.id = p.user_id
         order by p.created_at desc limit 100`
      );
      return json({ payments });
    }

    const suspendMatch = path.match(/^\/api\/admin\/users\/([^/]+)\/suspend$/);
    if (suspendMatch && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const body = await readJson(request);
      const suspended = Boolean(body.suspended);
      const reason = String(body.reason || '').trim().slice(0, 500) || null;
      const sql = db(env);
      const rows = await sql.query(
        `update users set is_suspended = $2, suspended_reason = $3, updated_at = now()
         where id::text = $1 or lower(email) = lower($1)
         returning id, clerk_user_id, is_suspended, suspended_reason`,
        [decodeURIComponent(suspendMatch[1]), suspended, suspended ? reason : null]
      ) as any[];
      if (!rows[0]) return errorJson('Pengguna tidak ditemukan', 404);
      await sql.query(`insert into admin_audit_logs (actor_user_id, action, target_user_id, metadata) values ($1, $2, $3, $4::jsonb)`, [admin.id, suspended ? 'user_suspend' : 'user_reactivate', rows[0].id, JSON.stringify({ reason })]);
      return json({ user: rows[0] });
    }

    const resetMatch = path.match(/^\/api\/admin\/users\/([^/]+)\/reset-password$/);
    if (resetMatch && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      if (!env.CLERK_SECRET_KEY) return errorJson('CLERK_SECRET_KEY belum dikonfigurasi', 503);
      const body = await readJson(request);
      const password = String(body.password || '');
      if (password.length < 8) return errorJson('Password minimal 8 karakter', 400);
      const sql = db(env);
      const users = await sql.query(`select id, clerk_user_id from users where id::text = $1 or lower(email) = lower($1) limit 1`, [decodeURIComponent(resetMatch[1])]) as any[];
      if (!users[0]) return errorJson('Pengguna tidak ditemukan', 404);
      const clerkResponse = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(users[0].clerk_user_id)}`, {
        method: 'PATCH',
        headers: { authorization: `Bearer ${env.CLERK_SECRET_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!clerkResponse.ok) return errorJson('Clerk gagal mereset password pengguna', 502);
      await sql.query(`insert into admin_audit_logs (actor_user_id, action, target_user_id, metadata) values ($1, 'user_reset_password', $2, $3::jsonb)`, [admin.id, users[0].id, JSON.stringify({ source: 'clerk_backend' })]);
      return json({ ok: true });
    }

    if (path === '/api/admin/subscriptions/assign' && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const body = await readJson(request);
      const userId = String(body.userId || body.email || '');
      const planKey = String(body.planKey || '1_year');
      const plan = plans[planKey];
      if (!userId || !plan) return errorJson('Pengguna atau paket PRO tidak valid', 400);
      const amount = Math.max(0, Math.round(Number(body.amountIdr || plan.amountIdr)));
      const invoice = String(body.transferRefNumber || `ADMIN-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`).slice(0, 120);
      const sql = db(env);
      const userRows = await sql.query(`select id from users where id::text = $1 or lower(email) = lower($1) limit 1`, [userId]) as any[];
      if (!userRows[0]) return errorJson('Pengguna tidak ditemukan', 404);
      const subscriptions = await sql.query(`insert into subscriptions (user_id, provider, provider_subscription_id, plan_key, status, starts_at, ends_at) values ($1, 'admin_manual', $2, $3, 'active', now(), case when $4 >= 999 then null else now() + ($4::text || ' months')::interval end) returning id`, [userId, `admin-${invoice}`, planKey, plan.months]) as any[];
      await sql.query(`insert into payments (user_id, subscription_id, provider, provider_payment_id, invoice_number, plan_key, amount_minor, currency, status, paid_at, raw_event) values ($1, $2, 'admin_manual', $3, $4, $5, $6, 'IDR', 'paid', now(), $7::jsonb)`, [userId, subscriptions[0]?.id || null, invoice, invoice, planKey, amount, JSON.stringify({ source: 'admin_manual', note: body.notes || null })]);
      await sql.query(`update users set tier = 'pro', updated_at = now() where id = $1`, [userId]);
      await sql.query(`insert into admin_audit_logs (actor_user_id, action, target_user_id, metadata) values ($1, 'assign_pro', $2, $3::jsonb)`, [admin.id, userId, JSON.stringify({ planKey, amount, invoice })]);
      return json({ ok: true, invoice, subscriptionId: subscriptions[0]?.id || null }, 201);
    }

    const verifyPaymentMatch = path.match(/^\/api\/admin\/payments\/([^/]+)\/verify$/);
    if (verifyPaymentMatch && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const body = await readJson(request);
      const status = String(body.status || 'paid');
      if (!['paid', 'failed'].includes(status)) return errorJson('Status verifikasi tidak valid', 400);
      const sql = db(env);
      const rows = await sql.query(`update payments set status = $2, paid_at = case when $2 = 'paid' then coalesce(paid_at, now()) else null end, updated_at = now() where id = $1 returning id, user_id, plan_key, invoice_number`, [decodeURIComponent(verifyPaymentMatch[1]), status]) as any[];
      if (!rows[0]) return errorJson('Pembayaran tidak ditemukan', 404);
      if (status === 'paid') {
        const plan = plans[rows[0].plan_key] || plans['1_month'];
        await sql.query(`insert into subscriptions (user_id, provider, provider_subscription_id, plan_key, status, starts_at, ends_at) values ($1, 'admin_verified', $2, $3, 'active', now(), case when $4 >= 999 then null else now() + ($4::text || ' months')::interval end) on conflict (provider_subscription_id) do update set status = 'active', updated_at = now()`, [rows[0].user_id, `verified-${rows[0].invoice_number}`, rows[0].plan_key, plan.months]);
        await sql.query(`update users set tier = 'pro', updated_at = now() where id = $1`, [rows[0].user_id]);
      }
      await sql.query(`insert into admin_audit_logs (actor_user_id, action, target_user_id, metadata) values ($1, 'payment_verify', $2, $3::jsonb)`, [admin.id, rows[0].user_id, JSON.stringify({ paymentId: rows[0].id, status, notes: body.notes || null })]);
      return json({ ok: true, status });
    }

    if (path === '/api/admin/email/test' && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      if (!env.RESEND_API_KEY) return errorJson('RESEND_API_KEY belum dikonfigurasi', 503);
      const body = await readJson(request);
      const to = String(body.to || admin.email || '').trim().toLowerCase();
      if (!to || !to.includes('@')) return errorJson('Alamat email tujuan tidak valid', 400);
      const sent = await sendTransactionalEmail(env, {
        to,
        subject: 'Tes email Cahaya Tahfiz berhasil',
        text: 'Email Resend Cahaya Tahfiz berhasil dikonfigurasi.',
        html: '<div style="font-family:Arial,sans-serif"><h2>Email Resend aktif</h2><p>Konfigurasi email transaksional Cahaya Tahfiz berhasil.</p></div>',
      });
      return sent ? json({ ok: true, to }) : errorJson('Resend gagal mengirim email. Periksa sender domain dan API key.', 502);
    }

    return errorJson('API route tidak ditemukan', 404);
  } catch (error: any) {
    console.error('[Worker API Error]', error);
    return errorJson(error?.message || 'Internal server error', 500);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const result = await api(request, env);
    if (result) return result;
    const assetResponse = await env.ASSETS.fetch(request);
    // OAuth callback and hash-based SPA routes do not have physical files in
    // the Assets bundle. Return the app shell so Clerk can finish the flow.
    if (assetResponse.status === 404 && request.method === 'GET') {
      const indexUrl = new URL('/', request.url);
      return env.ASSETS.fetch(new Request(indexUrl, request));
    }
    return assetResponse;
  },
};
