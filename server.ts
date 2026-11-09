import { alignRecitation } from './src/services/recitationAlignment';
import { transcribeArabicAudio } from './src/services/arabicAsr';
import { audioBase64Payload } from './src/services/audioDataUrl';
import 'dotenv/config';
import { USTADZ_AI_SCORING_ENABLED, USTADZ_AI_NOTICE } from './src/config/recitationAvailability';
import express from 'express';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { DUEL_QUESTIONS_CATALOG } from './src/data/duelQuestionsData.js';
import { assertDatabaseConnection, neonConfigured, query } from './src/server/neonDb.js';
import { verifyToken } from '@clerk/backend';
import { verifyWebhook } from '@clerk/backend/webhooks';
import { createHash, timingSafeEqual } from 'node:crypto';
import { AI_DAILY_QUOTAS, SUBSCRIPTION_PLANS, publishedPlans, type PlanPriceRow } from './src/config/pricing.js';
import worker from './worker.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function scoreArabicTranscript(target: string, transcript: string, _durationSeconds: number) {
  return alignRecitation(target, transcript);
}

async function startServer() {
  const app = express();
  const PORT = process.env.PORT || 3000;
  const server = http.createServer(app);

  // Clerk webhook route must receive the raw body before express.json runs.
  // The signature is verified before any event data is trusted.
  app.post('/api/webhooks/clerk', express.raw({ type: 'application/json', limit: '2mb' }), async (req, res) => {
    try {
      const rawBody = Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : req.body;
      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers)) {
        if (typeof value === 'string') headers.set(name, value);
        else if (Array.isArray(value)) headers.set(name, value.join(', '));
      }

      const event = await verifyWebhook(
        new Request(`${req.protocol}://${req.get('host')}${req.originalUrl}`, {
          method: 'POST',
          headers,
          body: rawBody,
        })
      );
      const eventId = req.header('svix-id') || req.header('webhook-id');
      if (!eventId) return res.status(400).send('Missing webhook id');
      if (!neonConfigured) return res.status(503).json({ error: 'Neon database belum dikonfigurasi' });

      const accepted = await query<{ event_id: string }>(
        `insert into clerk_webhook_events (event_id, event_type)
         values ($1, $2) on conflict (event_id) do nothing returning event_id`,
        [eventId, event.type]
      );
      if (!accepted[0]) return res.status(200).send('Already processed');

      if (event.type === 'user.created' || event.type === 'user.updated') {
        const email = event.data.email_addresses?.[0]?.email_address || null;
        const displayName = `${event.data.first_name || ''} ${event.data.last_name || ''}`.trim() || null;
        await query(
          `insert into users (clerk_user_id, email, display_name, tier)
           values ($1, $2, $3, 'free')
           on conflict (clerk_user_id) do update set
             email = excluded.email,
             display_name = excluded.display_name,
             updated_at = now(), last_seen_at = now()`,
          [event.data.id, email, displayName]
        );
      } else if (event.type === 'user.deleted') {
        await query(
          `update users set is_suspended = true, suspended_reason = 'Clerk user deleted', updated_at = now()
           where clerk_user_id = $1`,
          [event.data.id]
        );
      }

      return res.status(200).send('OK');
    } catch (error: any) {
      console.error('[Clerk Webhook Error]', error);
      return res.status(400).send('Webhook verification or processing failed');
    }
  });

  // JSON Body Parser for Base64 Audio and Tahfiz Metadata
  app.use(express.json({ limit: '15mb' }));

  type UserRow = {
    id: string;
    clerk_user_id: string;
    email: string | null;
    display_name: string | null;
    role: string;
    tier: 'guest' | 'free' | 'pro';
    is_suspended: boolean;
  };

  async function getAuthenticatedClerkUserId(req: express.Request): Promise<string | null> {
    const authorization = req.header('authorization') || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';

    if (token && process.env.CLERK_SECRET_KEY) {
      try {
        const payload = await verifyToken(token, { secretKey: process.env.CLERK_SECRET_KEY });
        return payload.sub || null;
      } catch {
        return null;
      }
    }

    if (process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_IDENTITY === 'true') {
      return req.header('x-dev-user-id')?.trim() || null;
    }

    return null;
  }

  async function requireUser(req: express.Request, res: express.Response): Promise<UserRow | null> {
    if (!neonConfigured) {
      res.status(503).json({ error: 'Neon database belum dikonfigurasi' });
      return null;
    }

    const clerkUserId = await getAuthenticatedClerkUserId(req);
    if (!clerkUserId) {
      res.status(401).json({ error: 'Autentikasi Clerk diperlukan' });
      return null;
    }

    const rows = await query<UserRow>(
      `select id, clerk_user_id, email, display_name, role, tier, is_suspended
       from users where clerk_user_id = $1 limit 1`,
      [clerkUserId]
    );
    if (!rows[0] || rows[0].is_suspended) {
      res.status(403).json({ error: 'Akun tidak ditemukan atau ditangguhkan' });
      return null;
    }
    return rows[0];
  }

  async function requireAdmin(req: express.Request, res: express.Response): Promise<UserRow | null> {
    const user = await requireUser(req, res);
    if (!user) return null;
    if (user.role !== 'admin' && user.role !== 'super_admin') {
      res.status(403).json({ error: 'Akses admin diperlukan' });
      return null;
    }
    return user;
  }

  async function sendTransactionalEmail(input: { to: string; subject: string; html: string; text: string }): Promise<boolean> {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) return false;
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL?.trim() || 'Cahaya Tahfiz <onboarding@resend.dev>',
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

  app.get('/api/health', async (_req, res) => {
    let database = 'not_configured';
    if (neonConfigured) {
      try {
        await assertDatabaseConnection();
        database = 'ok';
      } catch (error) {
        console.error('[Database Health Error]', error);
        database = 'error';
      }
    }
    res.json({ ok: database === 'ok' || database === 'not_configured', database });
  });

  const serverWorld3DPlayers = new Map<string, any>();
  app.all('/api/world3d/presence', (req, res) => {
    const now = Date.now();
    for (const [pid, p] of serverWorld3DPlayers.entries()) {
      if (now - p.lastSeen > 12000) {
        serverWorld3DPlayers.delete(pid);
      }
    }
    if (req.method === 'POST') {
      const body = req.body || {};
      const playerId = String(body.id || '').trim();
      if (playerId) {
        serverWorld3DPlayers.set(playerId, {
          id: playerId,
          name: String(body.name || 'Santri').slice(0, 24),
          avatar: String(body.avatar || '👦').slice(0, 8),
          city: String(body.city || 'Indonesia').slice(0, 24),
          x: Number(body.x) || 0,
          z: Number(body.z) || 0,
          rotY: Number(body.rotY) || 0,
          isJumping: Boolean(body.isJumping),
          salam: body.salam ? String(body.salam).slice(0, 80) : undefined,
          lastSeen: now,
        });
      }
    }
    const peersList: any[] = [];
    for (const p of serverWorld3DPlayers.values()) {
      peersList.push({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        city: p.city,
        x: p.x,
        z: p.z,
        rotY: p.rotY,
        isJumping: p.isJumping,
        salam: p.salam,
      });
      if (peersList.length >= 250) break;
    }
    return res.json({
      ok: true,
      onlineCount: serverWorld3DPlayers.size,
      peers: peersList,
      serverTime: now,
    });
  });

  app.get('/api/pricing/plans', async (_req, res) => {
    try {
      if (!neonConfigured) return res.status(503).json({ error: 'Harga paket belum tersedia' });
      const rows = await query<PlanPriceRow>(`select plan_key, price_idr, original_price_idr from subscription_plan_prices`);
      return res.set('Cache-Control', 'no-store').json({ plans: publishedPlans(rows) });
    } catch {
      return res.status(503).json({ error: 'Harga paket belum dapat dimuat' });
    }
  });

  app.post('/api/affiliate/click', async (req, res) => {
    try {
      if (!neonConfigured) return res.status(503).json({ error: 'Neon database belum dikonfigurasi' });
      const code = String(req.body?.code || '').trim();
      const visitorId = String(req.body?.visitorId || '').trim().slice(0, 160);
      const landingPath = String(req.body?.landingPath || '').trim().slice(0, 500);
      if (!/^[a-z0-9][a-z0-9_-]{2,24}$/i.test(code) || !visitorId) {
        return res.status(400).json({ error: 'Kode referral atau visitorId tidak valid' });
      }

      const rows = await query<{ id: string }>(
        `insert into affiliate_clicks (affiliate_id, visitor_id, landing_path)
         select id, $2, $3 from affiliate_partners where upper(code) = upper($1)
         returning id`,
        [code, visitorId, landingPath || null]
      );
      return res.status(201).json({ recorded: rows.length > 0 });
    } catch (error: any) {
      console.error('[Affiliate Click Error]', error);
      return res.status(500).json({ error: error.message || 'Gagal mencatat referral' });
    }
  });

  const paymentPlans = Object.fromEntries(
    Object.entries(SUBSCRIPTION_PLANS).map(([id, plan]) => [id, {
      name: plan.name,
      months: plan.durationMonths,
      amountIdr: plan.priceIdr,
    }])
  ) as Record<string, { name: string; months: number; amountIdr: number }>;

  app.post('/api/discount-codes/validate', async (req, res) => {
    try {
      const user = await requireUser(req, res);
      if (!user) return;
      const code = String(req.body?.code || '').trim().toUpperCase();
      const planKey = String(req.body?.planKey || '');
      if (!code || !paymentPlans[planKey]) return res.status(400).json({ error: 'Kode diskon atau paket tidak valid' });
      const affiliate = await query<{ code: string }>(`select code from affiliate_partners where upper(code) = upper($1) and enabled = true limit 1`, [code]);
      if (affiliate[0]) return res.json({ valid: true, code: affiliate[0].code, discountPercent: 10, kind: 'affiliate' });
      const discounts = await query<{ code: string; plan_key: string | null; discount_percent: number }>(`select code, plan_key, discount_percent from discount_codes where upper(code) = upper($1) and active = true and starts_at <= now() and (expires_at is null or expires_at > now()) and (plan_key is null or plan_key = $2) and redeemed_count + reserved_count < max_redemptions limit 1`, [code, planKey]);
      if (!discounts[0]) return res.status(404).json({ error: 'Kode diskon tidak tersedia untuk paket ini' });
      return res.json({ valid: true, code: discounts[0].code, discountPercent: Number(discounts[0].discount_percent) });
    } catch (error: any) {
      return res.status(500).json({ error: error.message || 'Gagal memvalidasi kode diskon' });
    }
  });

  app.post('/api/payments/midtrans/create', async (req, res) => {
    try {
      const user = await requireUser(req, res);
      if (!user) return;
      const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();
      if (!serverKey) return res.status(503).json({ error: 'Midtrans belum dikonfigurasi di server' });

      const planKey = String(req.body?.planId || '');
      const configuredPlan = paymentPlans[planKey];
      if (!configuredPlan) return res.status(400).json({ error: 'Paket PRO tidak valid' });
      const priceRows = await query<PlanPriceRow>(`select plan_key, price_idr, original_price_idr from subscription_plan_prices where plan_key = $1`, [planKey]);
      const publicPlan = publishedPlans(priceRows).find(item => item.id === planKey);
      if (!publicPlan || Number(req.body?.expectedPriceIdr) !== publicPlan.priceIdr) return res.status(409).json({ error: 'Harga paket berubah. Muat ulang halaman pembayaran.' });
      const plan = { ...configuredPlan, amountIdr: publicPlan.priceIdr };
      const paymentMethod = String(req.body?.paymentMethod || 'qris');
      const selectedBank = String(req.body?.selectedBank || 'bca');
      const selectedEwallet = String(req.body?.selectedEwallet || 'gopay');
      const enabledPayments: Record<string, string[]> = {
        qris: ['other_qris'],
        bank_va: [selectedBank === 'mandiri' ? 'echannel' : `${selectedBank}_va`],
        ewallet: [selectedEwallet],
        card: ['credit_card'],
      };
      if (!enabledPayments[paymentMethod]) return res.status(400).json({ error: 'Metode pembayaran tidak didukung' });

      const requestedReferral = String(req.body?.referralCode || '').trim().slice(0, 32);
      const affiliate = requestedReferral
        ? await query<{ code: string }>(
            `select code from affiliate_partners where upper(code) = upper($1) and enabled = true limit 1`,
            [requestedReferral]
          )
        : [];
      const discountRows = !affiliate[0] && requestedReferral
        ? await query<{ code: string; discount_percent: number }>(`select code, discount_percent from discount_codes where upper(code) = upper($1) and active = true and starts_at <= now() and (expires_at is null or expires_at > now()) and (plan_key is null or plan_key = $2) and redeemed_count + reserved_count < max_redemptions limit 1`, [requestedReferral, planKey])
        : [];
      const discountPercent = affiliate[0] ? 10 : Number(discountRows[0]?.discount_percent || 0);
      if (Number(req.body?.expectedDiscountPercent) !== discountPercent) return res.status(409).json({ error: 'Diskon checkout berubah. Periksa kembali kode dan total pembayaran.' });
      const discountCode = discountRows[0]?.code || null;
      const baseAmount = plan.amountIdr;
      const discountAmount = Math.round(baseAmount * discountPercent / 100);
      const grossAmount = Math.max(1000, baseAmount - discountAmount);
      const orderId = `CT-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const isProduction = process.env.MIDTRANS_IS_PRODUCTION === 'true';
      const endpoint = isProduction
        ? 'https://app.midtrans.com/snap/v1/transactions'
        : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

      await query(
        `insert into payments
          (user_id, provider, provider_payment_id, invoice_number, plan_key, amount_minor, base_amount_minor, discount_code, discount_percent, discount_amount_minor, currency, status, referral_code)
         values ($1, 'midtrans', $2, $2, $3, $4, $5, $6, $7, $8, 'IDR', 'pending', $9)`,
        [user.id, orderId, planKey, grossAmount, baseAmount, discountCode, discountPercent || null, discountAmount || null, affiliate[0]?.code || null]
      );

      const auth = Buffer.from(`${serverKey}:`).toString('base64');
      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Basic ${auth}` },
        body: JSON.stringify({
          transaction_details: { order_id: orderId, gross_amount: grossAmount },
          customer_details: { first_name: user.display_name || 'Pelanggan', email: user.email || undefined },
          item_details: [{ id: plan.name, price: grossAmount, quantity: 1, name: plan.name }],
          enabled_payments: enabledPayments[paymentMethod],
          custom_field1: affiliate[0]?.code || '',
        }),
      });
      const payload = await upstream.json();
      if (!upstream.ok || !payload.token) {
        await query(`update payments set status = 'failed', raw_event = $2::jsonb, updated_at = now() where invoice_number = $1`, [orderId, JSON.stringify(payload)]);
        return res.status(502).json({ error: 'Midtrans gagal membuat checkout', detail: payload });
      }

      await query(`update payments set raw_event = $2::jsonb, updated_at = now() where invoice_number = $1`, [orderId, JSON.stringify(payload)]);
      return res.status(201).json({ orderId, grossAmount, snapToken: payload.token, redirectUrl: payload.redirect_url, discountPercent, snapClientKey: process.env.MIDTRANS_CLIENT_KEY, midtransIsProduction: isProduction });
    } catch (error: any) {
      console.error('[Midtrans Create Error]', error);
      return res.status(500).json({ error: error.message || 'Gagal membuat pembayaran Midtrans' });
    }
  });

  app.post('/api/webhooks/midtrans', async (req, res) => {
    try {
      const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();
      if (!serverKey) return res.status(503).json({ error: 'Midtrans belum dikonfigurasi di server' });
      const event = req.body || {};
      // Midtrans dashboard's "Test notification URL" may send an empty probe.
      // A probe is acknowledged but can never change payment state.
      if (!event.order_id && !event.signature_key) return res.status(200).json({ ok: true, probe: true });
      const orderId = String(event.order_id || '');
      const statusCode = String(event.status_code || '');
      const grossAmount = String(event.gross_amount || '');
      const signature = String(event.signature_key || '');
      const expected = createHash('sha512').update(`${orderId}${statusCode}${grossAmount}${serverKey}`).digest('hex');
      const valid = signature.length === expected.length && timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
      if (!valid) return res.status(401).json({ error: 'Signature Midtrans tidak valid' });

      const transactionStatus = String(event.transaction_status || '');
      const fraudStatus = String(event.fraud_status || '');
      const paymentStatus = transactionStatus === 'settlement' || (transactionStatus === 'capture' && fraudStatus === 'accept')
        ? 'paid'
        : transactionStatus === 'pending'
        ? 'pending'
        : transactionStatus === 'expire'
        ? 'expired'
        : transactionStatus === 'refund' || transactionStatus === 'partial_refund'
        ? 'refunded'
        : 'failed';

      const updated = await query<{ id: string; user_id: string; plan_key: string }>(
        `update payments set status = $2, paid_at = case when $2 = 'paid' then coalesce(paid_at, now()) else paid_at end,
           raw_event = $3::jsonb, updated_at = now()
         where invoice_number = $1 and status is distinct from $2
         returning id, user_id, plan_key`,
        [orderId, paymentStatus, JSON.stringify(event)]
      );
      if (paymentStatus === 'paid' && updated[0]) {
        const plan = paymentPlans[updated[0].plan_key];
        await query(
          `insert into subscriptions (user_id, provider, provider_subscription_id, plan_key, status, starts_at, ends_at)
           values ($1, 'midtrans', $2, $3, 'active', now(), case when $4 >= 999 then null else now() + ($4::text || ' months')::interval end)
           on conflict (provider_subscription_id) do update set status = 'active', updated_at = now()`,
          [updated[0].user_id, orderId, updated[0].plan_key, plan.months]
        );
        await query(`update users set tier = 'pro', updated_at = now() where id = $1`, [updated[0].user_id]);
      }
      if (updated[0] && process.env.RESEND_API_KEY) {
        const recipients = await query<{ email: string | null; display_name: string | null }>(
          `select email, display_name from users where id = $1 limit 1`,
          [updated[0].user_id]
        );
        const recipient = recipients[0];
        if (recipient?.email) {
          const statusLabel = paymentStatus === 'paid' ? 'berhasil' : paymentStatus === 'pending' ? 'menunggu pembayaran' : paymentStatus;
          await sendTransactionalEmail({
            to: recipient.email,
            subject: paymentStatus === 'paid' ? 'Pembayaran Cahaya Tahfiz berhasil' : `Status pembayaran Cahaya Tahfiz: ${statusLabel}`,
            text: `Assalamu'alaikum ${recipient.display_name || 'Wali Santri'},\n\nStatus pembayaran invoice ${orderId}: ${statusLabel}.\n\nCahaya Tahfiz`,
            html: `<div style="font-family:Arial,sans-serif;line-height:1.6"><h2>Cahaya Tahfiz</h2><p>Assalamu'alaikum ${recipient.display_name || 'Wali Santri'},</p><p>Status pembayaran invoice <strong>${orderId}</strong>: <strong>${statusLabel}</strong>.</p><p>Jazakumullahu khairan.</p></div>`,
          });
        }
      }
      return res.status(200).json({ ok: true });
    } catch (error: any) {
      console.error('[Midtrans Webhook Error]', error);
      return res.status(500).json({ error: 'Webhook Midtrans gagal diproses' });
    }
  });

  app.post('/api/me/sync', async (req, res) => {
    try {
      const clerkUserId = await getAuthenticatedClerkUserId(req);
      if (!clerkUserId) return res.status(401).json({ error: 'Autentikasi Clerk diperlukan' });
      if (!neonConfigured) return res.status(503).json({ error: 'Neon database belum dikonfigurasi' });

      const { email = null, displayName = null, whatsapp = null, childName = null, referralCode = null } = req.body || {};
      const rows = await query<UserRow>(
        `insert into users (clerk_user_id, email, display_name, phone, tier)
         values ($1, $2, $3, $4, 'free')
         on conflict (clerk_user_id) do update set
           email = coalesce(excluded.email, users.email),
           display_name = coalesce(excluded.display_name, users.display_name),
           phone = coalesce(excluded.phone, users.phone),
           updated_at = now(), last_seen_at = now()
         returning id, clerk_user_id, email, display_name, role, tier, is_suspended`,
        [clerkUserId, email, displayName, whatsapp]
      );

      const user = rows[0];
      if (user && String(childName || '').trim()) {
        const existingChildren = await query<{ id: string }>('select id from children where user_id = $1 limit 1', [user.id]);
        if (!existingChildren[0]) {
          await query(`insert into children (user_id, name, learning_level) values ($1, $2, 'pemula')`, [user.id, String(childName).trim().slice(0, 120)]);
        }
      }
      if (referralCode && user) {
        await query(
          `insert into affiliate_leads (affiliate_id, user_id, referral_code, status, registered_at)
           select id, $2, code, 'registered_free', now()
           from affiliate_partners where upper(code) = upper($1)
           on conflict (affiliate_id, user_id) do update set
             status = 'registered_free', registered_at = coalesce(affiliate_leads.registered_at, now()), updated_at = now()`,
          [String(referralCode).trim(), user.id]
        );
      }
      return res.json({ user });
    } catch (error: any) {
      console.error('[User Sync Error]', error);
      return res.status(500).json({ error: error.message || 'Gagal menyinkronkan akun' });
    }
  });

  app.get('/api/me', async (req, res) => {
    try {
      const user = await requireUser(req, res);
      if (!user) return;
      return res.json({ user });
    } catch (error: any) {
      console.error('[Me Error]', error);
      return res.status(500).json({ error: error.message || 'Gagal memuat akun' });
    }
  });

  app.get('/api/me/entitlements', async (req, res) => {
    try {
      const user = await requireUser(req, res);
      if (!user) return;
      const isPro = user.tier === 'pro';
      return res.json({
        tier: user.tier,
        features: {
          allSurahs: isPro,
          allIqra: isPro,
          allGames: isPro,
          savedProgress: user.tier !== 'guest',
          surahLimit: isPro ? 114 : user.tier === 'free' ? 22 : 4,
          gameLimit: isPro ? 8 : user.tier === 'free' ? 3 : 1,
          iqraPageLimit: isPro || user.tier === 'free' ? null : 5,
          aiDailyQuota: isPro ? AI_DAILY_QUOTAS.pro : AI_DAILY_QUOTAS.free,
        },
      });
    } catch (error: any) {
      console.error('[Entitlement Error]', error);
      return res.status(500).json({ error: error.message || 'Gagal memuat hak akses' });
    }
  });

  app.get('/api/progress', async (req, res) => {
    try {
      const user = await requireUser(req, res);
      if (!user) return;
      const childId = String(req.query.childId || '');
      if (!childId) return res.status(400).json({ error: 'childId wajib diisi' });
      const rows = await query(
        `select lp.id, lp.feature_key, lp.resource_key, lp.progress, lp.updated_at
         from learning_progress lp join children c on c.id = lp.child_id
         where c.id = $1 and c.user_id = $2 order by lp.updated_at desc`,
        [childId, user.id]
      );
      return res.json({ progress: rows });
    } catch (error: any) {
      console.error('[Progress Read Error]', error);
      return res.status(500).json({ error: error.message || 'Gagal memuat progres' });
    }
  });

  app.get('/api/children', async (req, res) => {
    try {
      const user = await requireUser(req, res);
      if (!user) return;
      const children = await query(
        `select id, name, birth_year, learning_level, total_stars, total_xp, streak_days, created_at, updated_at
         from children where user_id = $1 order by created_at asc`,
        [user.id]
      );
      return res.json({ children });
    } catch (error: any) {
      console.error('[Children Read Error]', error);
      return res.status(500).json({ error: error.message || 'Gagal memuat profil anak' });
    }
  });

  app.post('/api/children', async (req, res) => {
    try {
      const user = await requireUser(req, res);
      if (!user) return;
      const { name, birthYear = null, learningLevel = 'pemula' } = req.body || {};
      const cleanName = String(name || '').trim();
      if (!cleanName || cleanName.length > 120) return res.status(400).json({ error: 'Nama anak wajib diisi' });
      if (!['pemula', 'menengah', 'mahir'].includes(String(learningLevel))) {
        return res.status(400).json({ error: 'Jenjang belajar tidak valid' });
      }
      const childrenCount = await query<{ count: string }>(`select count(*)::text as count from children where user_id = $1`, [user.id]);
      if (Number(childrenCount[0]?.count || 0) >= 20) return res.status(400).json({ error: 'Batas profil anak tercapai' });
      const rows = await query(
        `insert into children (user_id, name, birth_year, learning_level)
         values ($1, $2, $3, $4)
         returning id, name, birth_year, learning_level, total_stars, total_xp, streak_days, created_at, updated_at`,
        [user.id, cleanName, birthYear, learningLevel]
      );
      return res.status(201).json({ child: rows[0] });
    } catch (error: any) {
      console.error('[Children Create Error]', error);
      return res.status(500).json({ error: error.message || 'Gagal membuat profil anak' });
    }
  });

  app.patch('/api/children/:childId', async (req, res) => {
    try {
      const user = await requireUser(req, res);
      if (!user) return;
      const { name, birthYear, learningLevel, totalStars, totalXp, streakDays } = req.body || {};
      const rows = await query(
        `update children set
           name = coalesce($3, name),
           birth_year = coalesce($4, birth_year),
           learning_level = coalesce($5, learning_level),
           total_stars = coalesce($6, total_stars),
           total_xp = coalesce($7, total_xp),
           streak_days = coalesce($8, streak_days),
           updated_at = now()
         where id = $1 and user_id = $2
         returning id, name, birth_year, learning_level, total_stars, total_xp, streak_days, created_at, updated_at`,
        [req.params.childId, user.id, name == null ? null : String(name).trim(), birthYear ?? null, learningLevel ?? null, totalStars ?? null, totalXp ?? null, streakDays ?? null]
      );
      if (!rows[0]) return res.status(404).json({ error: 'Profil anak tidak ditemukan' });
      return res.json({ child: rows[0] });
    } catch (error: any) {
      console.error('[Children Update Error]', error);
      return res.status(500).json({ error: error.message || 'Gagal memperbarui profil anak' });
    }
  });

  app.put('/api/progress', async (req, res) => {
    try {
      const user = await requireUser(req, res);
      if (!user) return;
      const { childId, featureKey, resourceKey, progress } = req.body || {};
      if (!childId || !featureKey || !resourceKey || typeof progress !== 'object') {
        return res.status(400).json({ error: 'childId, featureKey, resourceKey, dan progress wajib diisi' });
      }
      const rows = await query(
        `insert into learning_progress (child_id, feature_key, resource_key, progress)
         select $1, $2, $3, $4::jsonb from children where id = $1 and user_id = $5
         on conflict (child_id, feature_key, resource_key) do update set progress = excluded.progress, updated_at = now()
         returning id, feature_key, resource_key, progress, updated_at`,
        [childId, featureKey, resourceKey, JSON.stringify(progress), user.id]
      );
      if (!rows[0]) return res.status(404).json({ error: 'Profil anak tidak ditemukan' });
      return res.json({ progress: rows[0] });
    } catch (error: any) {
      console.error('[Progress Write Error]', error);
      return res.status(500).json({ error: error.message || 'Gagal menyimpan progres' });
    }
  });

  app.get('/api/admin/me', async (req, res) => {
    try {
      const user = await requireAdmin(req, res);
      if (!user) return;
      return res.json({ admin: user });
    } catch (error: any) {
      console.error('[Admin Auth Error]', error);
      return res.status(500).json({ error: error.message || 'Gagal memverifikasi admin' });
    }
  });

  app.get('/api/admin/payments', async (req, res) => {
    try {
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      const payments = await query(
        `select p.id, p.invoice_number, p.provider, p.plan_key, p.amount_minor, p.currency,
                p.status, p.referral_code, p.paid_at, p.created_at, p.updated_at,
                u.display_name, u.email, u.phone
         from payments p join users u on u.id = p.user_id
         order by p.created_at desc limit 100`
      );
      return res.json({ payments });
    } catch (error: any) {
      console.error('[Admin Payments Error]', error);
      return res.status(500).json({ error: error.message || 'Gagal memuat pembayaran Midtrans' });
    }
  });

  app.post('/api/admin/email/test', async (req, res) => {
    try {
      const admin = await requireAdmin(req, res);
      if (!admin) return;
      if (!process.env.RESEND_API_KEY) return res.status(503).json({ error: 'RESEND_API_KEY belum dikonfigurasi' });
      const to = String(req.body?.to || admin.email || '').trim().toLowerCase();
      if (!to || !to.includes('@')) return res.status(400).json({ error: 'Alamat email tujuan tidak valid' });
      const sent = await sendTransactionalEmail({
        to,
        subject: 'Tes email Cahaya Tahfiz berhasil',
        text: 'Email Resend Cahaya Tahfiz berhasil dikonfigurasi.',
        html: '<div style="font-family:Arial,sans-serif"><h2>Email Resend aktif</h2><p>Konfigurasi email transaksional Cahaya Tahfiz berhasil.</p></div>',
      });
      return sent
        ? res.json({ ok: true, to })
        : res.status(502).json({ error: 'Resend gagal mengirim email. Periksa sender domain dan API key.' });
    } catch (error: any) {
      console.error('[Resend Test Error]', error);
      return res.status(500).json({ error: error.message || 'Tes email gagal' });
    }
  });

  app.post('/api/admin/audit', async (req, res) => {
    try {
      const actor = await requireAdmin(req, res);
      if (!actor) return;
      const { action, targetUserId = null, metadata = {} } = req.body || {};
      if (!action || typeof action !== 'string' || action.length > 120) {
        return res.status(400).json({ error: 'action wajib diisi' });
      }
      const rows = await query(
        `insert into admin_audit_logs (actor_user_id, action, target_user_id, metadata)
         values ($1, $2, $3, $4::jsonb)
         returning id, action, target_user_id, metadata, created_at`,
        [actor.id, action, targetUserId, JSON.stringify(metadata)]
      );
      return res.status(201).json({ audit: rows[0] });
    } catch (error: any) {
      console.error('[Admin Audit Error]', error);
      return res.status(500).json({ error: error.message || 'Gagal menyimpan audit log' });
    }
  });

  // Initialize server-side Gemini client using the standard @google/genai SDK
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  // In-memory audio buffer cache for high-speed instant playback (<2ms)
  const audioCache = new Map<string, Buffer>();

  // TTS Proxy Route: Streams genuine female Arabic recitation (Google Female TTS)
  // Completely eliminates client-side Referer 404 blocking and CORS issues
  app.get('/api/tts', async (req, res) => {
    try {
      const text = (req.query.text as string) || '';
      const lang = (req.query.lang as string) || 'ar';
      const cleanText = text.trim();

      if (!cleanText) {
        return res.status(400).send('Text parameter is required');
      }

      const cacheKey = `${lang}:${cleanText}`;
      if (audioCache.has(cacheKey)) {
        const cached = audioCache.get(cacheKey)!;
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.send(cached);
      }

      const upstreamUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
        cleanText
      )}&tl=${encodeURIComponent(lang)}&client=tw-ob`;

      const response = await fetch(upstreamUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: 'audio/mpeg, audio/*;q=0.9, */*;q=0.8',
        },
      });

      if (!response.ok) {
        return res.status(response.status).send('Upstream TTS error');
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      if (buffer.length < 500000 && audioCache.size < 5000) {
        audioCache.set(cacheKey, buffer);
      }

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buffer);
    } catch (err: any) {
      console.error('[TTS Proxy Error]', err);
      res.status(500).send(err.message || 'Internal TTS proxy error');
    }
  });

  // In-memory cache for official Kemenag RI Tafsir
  const tafsirCache = new Map<number, any>();

  // Official Kemenag RI Tafsir Proxy & Cache Route (All 114 Surahs)
  app.get('/api/tafsir/:surahNumber', async (req, res) => {
    try {
      const surahNum = parseInt(req.params.surahNumber, 10);
      if (isNaN(surahNum) || surahNum < 1 || surahNum > 114) {
        return res.status(400).json({ error: 'Nomor surah harus antara 1 dan 114' });
      }

      if (tafsirCache.has(surahNum)) {
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.json(tafsirCache.get(surahNum));
      }

      const upstream = await fetch(`https://equran.id/api/v2/tafsir/${surahNum}`);
      if (upstream.ok) {
        const data = await upstream.json();
        tafsirCache.set(surahNum, data);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.json(data);
      }

      return res.status(502).json({ error: 'Gagal memuat tafsir Kemenag RI dari server upstream' });
    } catch (err: any) {
      console.error('[Tafsir Proxy Error]', err);
      res.status(500).json({ error: err.message || 'Internal tafsir proxy error' });
    }
  });

  // Smart AI Recitation Correction Endpoint (Multimodal & Tahfiz Engine)
  app.post('/api/ai-correction', async (req, res) => {
    if (!USTADZ_AI_SCORING_ENABLED) return res.status(503).json({ code: 'AI_SCORING_COMING_SOON', error: USTADZ_AI_NOTICE, scoreStatus: 'not_scored' });
    try {
      const {
        surahNumber = 1,
        surahName = 'Al-Fatihah',
        ayahNumber = 1,
        targetArabicText = '',
        targetTranslation = '',
        audioBase64,
        mimeType = 'audio/webm',
        durationSeconds = 4,
        assistanceUsed = [],
        audioLevel,
        spokenTranscript = '',
        isSimulated = false,
        customApiKey,
        childName = 'Ananda',
        childAge = 8,
        learningLevel = 'pemula',
      } = req.body;

      const userProvidedKey = ((req.headers['x-gemini-api-key'] as string) || customApiKey || '').trim();
      const activeApiKey = userProvidedKey || process.env.GEMINI_API_KEY;
      const activeAi = userProvidedKey ? new GoogleGenAI({ apiKey: userProvidedKey }) : ai;

      const words = targetArabicText ? targetArabicText.trim().split(/\s+/) : [];
      const wordCount = Math.max(1, words.length);
      const referenceDuration = Math.max(3, Math.round(wordCount * 1.3));
      const encodedAudio = typeof audioBase64 === 'string' ? audioBase64Payload(audioBase64) : null;
      const serverAsr = encodedAudio && !isSimulated
        ? await transcribeArabicAudio(process.env.GROQ_API_KEY, new Uint8Array(Buffer.from(encodedAudio, 'base64')), String(req.body.mimeType || 'audio/webm'))
        : null;
      const deterministicTranscriptScore = serverAsr?.status === 'completed' && serverAsr.transcript
        ? scoreArabicTranscript(targetArabicText, serverAsr.transcript, durationSeconds)
        : null;

      // Extract clean raw base64 regardless of data URL format (e.g. data:audio/webm;codecs=opus;base64,...)
      const extractRawBase64 = (rawStr: any): string => {
        if (!rawStr || typeof rawStr !== 'string') return '';
        const commaIndex = rawStr.indexOf(',');
        const cleaned = commaIndex !== -1 ? rawStr.slice(commaIndex + 1) : rawStr;
        return cleaned.replace(/\s+/g, '');
      };

      const cleanAudio = extractRawBase64(audioBase64);
      const cleanAudioLen = cleanAudio.length;

      // 1. Strict Simulation Check (Mic was not active)
      if (isSimulated) {
        return res.json({
          overallScore: 0,
          grade: 'perlu_ulang',
          accuracyScore: 0,
          tajwidScore: null,
          scoringStatus: 'not_scored',
          scoreStatus: 'not_scored',
          fluencyScore: 0,
          encouragementEmoji: '🎙️',
          makhrajTips: [
            'Gunakan mikrofon asli agar transkrip dan kecocokan teks dapat diamati dengan lebih baik.',
            'Lafalkan huruf dengan suara lantang dan jelas agar terdeteksi sempurna.',
          ],
          feedback: `Rekaman terdeteksi sebagai Mode Latihan Mandiri (Simulasi audio). Nilai kelulusan mutqin membutuhkan rekaman suara asli melalui mikrofon santri.`,
          tajwidNotes: [
            'Tajwid dan makhraj belum dinilai otomatis; minta verifikasi guru bila diperlukan.',
          ],
          isPassed: false,
          evaluatedAt: new Date().toISOString(),
          modelUsed: 'simulation-check',
        });
      }

      // 2. Strict Empty Audio Check
      const isCompletelyEmptyAudio = cleanAudioLen < 300 || (audioLevel && audioLevel.peak === 0) || durationSeconds < 1;

      if (isCompletelyEmptyAudio) {
        return res.json({
          overallScore: 0,
          grade: 'perlu_ulang',
          accuracyScore: 0,
          tajwidScore: null,
          scoringStatus: 'not_scored',
          scoreStatus: 'audio_not_observable',
          fluencyScore: 0,
          encouragementEmoji: '🔇',
          makhrajTips: [
            'Pastikan mikrofon tidak dalam posisi mute dan izin mikrofon browser aktif.',
            'Dekatkan perangkat sekitar 15-20 cm agar transkrip bacaan lebih mudah diamati.',
          ],
          feedback: `Rekaman suara tidak tertangkap pada Ayat ${ayahNumber}. Silakan klik Izinkan Mikrofon dan rekam kembali dengan suara yang terdengar jelas ya ananda.`,
          tajwidNotes: [
            'Pastikan mikrofon aktif dan rekaman terdengar jelas.',
            'Lafalkan ayat secara tartil dan jelas.',
          ],
          isPassed: false,
          evaluatedAt: new Date().toISOString(),
          modelUsed: 'empty-audio-check',
        });
      }

      // 3. Strict Low Volume Check (peak < 12 means whispering / silence / ambient noise)
      if (audioLevel && audioLevel.peak < 12) {
        return res.json({
          overallScore: 0,
          grade: 'perlu_ulang',
          accuracyScore: 0,
          tajwidScore: null,
          scoringStatus: 'not_scored',
          scoreStatus: 'audio_not_observable',
          fluencyScore: 0,
          encouragementEmoji: '🗣️',
          makhrajTips: [
            'Ucapkan bacaan dengan volume yang jelas dan stabil.',
            'Volume yang jelas membantu pengenalan transkrip, bukan penilaian tajwid/makhraj.',
          ],
          feedback: `Suara rekaman terlalu pelan atau jauh dari mikrofon (peak: ${audioLevel.peak}%). Mohon dekatkan perangkat dan bacakan Ayat ${ayahNumber} dengan suara lantang dan jelas.`,
          tajwidNotes: [
            'Gunakan volume suara yang cukup agar transkrip dapat diamati.',
          ],
          isPassed: false,
          evaluatedAt: new Date().toISOString(),
          modelUsed: 'volume-check',
        });
      }

      // 4. Strict Too-Short Duration Check (< minRequiredDuration for multi-word ayah)
      const minRequiredDuration = Math.max(1.8, Math.round(wordCount * 0.7));
      if (durationSeconds < minRequiredDuration && wordCount >= 3) {
        return res.json({
          overallScore: 0,
          grade: 'perlu_ulang',
          accuracyScore: 0,
          tajwidScore: null,
          scoringStatus: 'not_scored',
          scoreStatus: 'not_scored',
          fluencyScore: 0,
          encouragementEmoji: '⏱️',
          makhrajTips: [
            'Tenang dan tidak tergesa-gesa saat membaca ayat Al-Qur\'an.',
            'Panjangkan mad thabi\'i sebanyak 2 harakat wajar (ketukan teratur).',
          ],
          feedback: `Durasi rekaman (${durationSeconds} detik) terlalu singkat untuk membaca Ayat ${ayahNumber} (${wordCount} kata) secara tartil. Silakan baca seluruh ayat dengan tenang dan tuntas.`,
          tajwidNotes: [
            'Baca seluruh kata dalam ayat hingga tuntas.',
            'Jaga ketukan tempo dan tidak tergesa-gesa.',
          ],
          isPassed: false,
          evaluatedAt: new Date().toISOString(),
          modelUsed: 'duration-check',
        });
      }

      // 5. Intelligent Speech Recognition Check (support both Arabic script and Latin transliteration)
      const trimmedTranscript = (spokenTranscript || '').trim().toLowerCase();
      // Only flag if transcript clearly contains conversational chit-chat with no Quranic phonetics
      const conversationalKeywords = ['halo', 'ngapain', 'capek', 'main game', 'mama', 'papa', 'tunggu'];
      const isConversationalChitChat = conversationalKeywords.some((w) => trimmedTranscript.includes(w)) && trimmedTranscript.length > 8;

      if (isConversationalChitChat) {
        return res.json({
          overallScore: 0,
          grade: 'perlu_ulang',
          accuracyScore: 0,
          tajwidScore: null,
          scoringStatus: 'not_scored',
          scoreStatus: 'not_scored',
          fluencyScore: 0,
          encouragementEmoji: '📖',
          makhrajTips: [
            'Fokuskan bacaan pada teks ayat yang sedang dihafal.',
            'Dengarkan qari terlebih dahulu sebelum menyetor hafalan.',
          ],
          feedback: `Terdeteksi percakapan santai ("${trimmedTranscript.slice(0, 30)}"). Yuk fokus membaca ayat: "${targetArabicText}".`,
          tajwidNotes: [
            'Pastikan melafalkan ayat Al-Qur\'an secara tartil tanpa bersuara lain.',
          ],
          isPassed: false,
          evaluatedAt: new Date().toISOString(),
          modelUsed: 'transcript-conversational-check',
        });
      }

      // 6. Attempt text/alignment observation with Active Non-Deprecated Models.
      // Audio may help obtain a transcript, but this route is not a phonetic
      // tajwid/makhraj engine and must never produce those scores.
      if (activeApiKey) {
        const candidateModels = [
          'gemini-3.8-flash',
          'gemini-2.5-flash',
          'gemini-flash-latest',
        ];

        let cleanBase64 = cleanAudio;
        let cleanMime = 'audio/webm';
        if (mimeType && typeof mimeType === 'string') {
          const rawMime = mimeType.split(';')[0].trim().toLowerCase();
          cleanMime = rawMime.startsWith('audio/') ? rawMime : 'audio/webm';
        }

        const promptText = `Anda adalah asisten observasi bacaan Cahaya Tahfiz yang amanah dan mendidik anak-anak. Anda hanya boleh menilai kecocokan teks/transkrip, kata yang terlewat, urutan, dan kelancaran umum. Anda TIDAK memiliki engine fonetik tervalidasi untuk menilai tajwid atau makhraj.

PROFIL SANTRI:
- Nama: ${childName}
- Usia: ${childAge} tahun
- Tingkat Belajar: ${learningLevel}
- Kalibrasi Pedagogi Usia: ${
          childAge <= 7 || learningLevel === 'pemula'
            ? 'SANTRI USIA DINI (4-7 TAHUN / PEMULA): Prioritaskan kelengkapan lafal ayat, harakat pokok, dan mad thabi\'i. Maklumi keterbatasan fisiologi pita suara anak balita/usia dini dan pelafalan huruf yang masih dalam masa pertumbuhan lisan. Berikan ulasan hangat bertabur motivasi dan kasih sayang.'
            : childAge <= 11
            ? 'SANTRI USIA SEKOLAH (8-11 TAHUN / MENENGAH): Gunakan bahasa yang singkat, hangat, dan fokus pada kelengkapan kata serta kelancaran.'
            : 'SANTRI USIA REMAJA (12+ TAHUN / MAHIR): Gunakan observasi teks yang ringkas dan arahkan penilaian tajwid/makhraj kepada guru.'
        }

TARGET SETORAN AYAT AL-QUR'AN:
- Surat: ${surahName} (Surat ke-${surahNumber})
- Ayat: ${ayahNumber}
- Teks Ayat Target Wajib: "${targetArabicText}"
- Terjemahan: "${targetTranslation}"
- Durasi Rekaman: ${durationSeconds} detik (durasi wajar membaca tartil: ~${referenceDuration} detik)
- Bantuan yang digunakan: ${assistanceUsed.length > 0 ? assistanceUsed.join(', ') : 'Mandiri tanpa bantuan'}
${spokenTranscript ? `- Deteksi ucapan suara (Speech-to-Text): "${spokenTranscript}"` : ''}

RUBRIK PENILAIAN STANDAR USTADZ AI (WAJIB DIIKUTI):
1. VALIDASI KEASLIAN BACAAN AYAT:
   - Pastikan rekaman suara BENAR-BENAR berisi pelafalan ayat Al-Qur'an yang dimaksud ("${targetArabicText}").
   - JIKA TERJADI KONDISI: rekaman ngasal, obrolan bahasa selain Arab, hening, tiupan angin, gumaman, atau membaca ayat/surat lain:
     * scoreStatus: "not_scored"; audio yang tidak dapat diamati bukan nilai pelafalan.
     * grade: "perlu_ulang"
     * isPassed: false
     * encouragementEmoji: "🤲" atau "💪"
     * feedback: "Afwan ${childName}, rekaman suara belum terdengar melafalkan Ayat ${ayahNumber} (${surahName}) dengan benar. Silakan dengarkan contoh qari dan rekam kembali dengan membaca ayat: ${targetArabicText}."

2. EVALUASI BACAAN SANTRI:
   - Nilai kelengkapan kata & harakat (Accuracy, bobot 40%): tidak boleh ada kata yang hilang atau salah harakat fatal.
   - Jangan menilai tajwid, makhraj, mad, ghunnah, atau kualitas artikulasi dari audio.
   - Nilai hanya kecocokan kata/transkrip dan kelancaran umum berdasarkan durasi.
   - isPassed selalu false karena hasil ini observasi, bukan nilai resmi; pengesahan dilakukan guru/wali.
     * feedback: Ulasan ramah santri yang mendidik, hangat, dan spesifik menyebut nama santri (${childName}).

Kembalikan jawaban HANYA dalam format JSON terstruktur:`;

        for (const modelName of candidateModels) {
          try {
            const parts: any[] = [];
            if (cleanBase64 && cleanBase64.length > 500) {
              parts.push({
                inlineData: {
                  mimeType: cleanMime,
                  data: cleanBase64,
                },
              });
            }
            parts.push({ text: promptText });

            const geminiPromise = activeAi.models.generateContent({
              model: modelName,
              contents: [{ role: 'user', parts }],
              config: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    overallScore: { type: Type.INTEGER, description: 'Skor keseluruhan 0-100' },
                    grade: { type: Type.STRING, description: 'mumtaz | jayyid | perlu_ulang' },
                    accuracyScore: { type: Type.INTEGER, description: 'Skor akurasi kelafalan dan kelengkapan kata 0-100' },
                    fluencyScore: { type: Type.INTEGER, description: 'Skor kelancaran dan tempo 0-100' },
                    feedback: { type: Type.STRING, description: 'Ulasan ramah anak yang mendidik dan objektif' },
                    encouragementEmoji: {
                      type: Type.STRING,
                      description: 'Emoji semangat atau apresiasi santri (misal: 🌟, 🎉, 🏆, 💪, 🤲, 🎯)',
                    },
                    correctedLafal: { type: Type.STRING, description: 'Lafal yang benar jika ada kesalahan' },
                    isPassed: { type: Type.BOOLEAN, description: 'Selalu false sampai review resmi' },
                    scoreStatus: { type: Type.STRING, description: 'observed atau not_scored' },
                  },
                  required: [
                    'overallScore',
                    'grade',
                    'accuracyScore',
                    'fluencyScore',
                    'feedback',
                    'isPassed',
                  ],
                },
              },
            });

            // Timeout 15 detik per candidate model
            const timeoutPromise = new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error(`Timeout with ${modelName}`)), 15000)
            );

            const geminiResponse = (await Promise.race([geminiPromise, timeoutPromise])) as any;

            if (geminiResponse && geminiResponse.text) {
              const parsed = JSON.parse(geminiResponse.text);
              // Safety enforcement: If overallScore < 70, isPassed MUST be false
                // When an Arabic transcript exists, deterministic alignment is
                // authoritative for numeric text coverage. Gemini remains the
                // explanation layer, so a correct transcript cannot randomly
                // become a 20% pronunciation score.
                const accuracyScore = deterministicTranscriptScore?.accuracyScore ?? 0;
                const fluencyScore = deterministicTranscriptScore?.fluencyScore ?? 0;
                const overallScore = deterministicTranscriptScore?.overallScore ?? 0;
              const defaultEmoji = overallScore >= 70 ? '👍' : '💪';
              return res.json({
                ...parsed,
                overallScore,
                accuracyScore,
                fluencyScore,
                ...(deterministicTranscriptScore || {}),
                tajwidScore: null,
                makhrajScore: null,
                scoringStatus: deterministicTranscriptScore ? 'text_alignment_only' : 'not_scored',
                scoreStatus: deterministicTranscriptScore ? 'observed' : 'not_scored',
                feedback: deterministicTranscriptScore
                  ? String(parsed.feedback || 'Observasi kecocokan teks, menunggu review guru.')
                  : 'Belum dapat dinilai: transkrip Arab belum tersedia. Ini bukan berarti bacaan salah. Minta guru meninjau rekaman atau coba rekam ulang.',
                tajwidNotes: ['Tajwid dan makhraj belum dinilai otomatis; hasil ini hanya observasi kecocokan teks.'],
                makhrajTips: [],
                encouragementEmoji: parsed.encouragementEmoji || defaultEmoji,
                isPassed: false,
                evaluatedAt: new Date().toISOString(),
                modelUsed: modelName,
              });
            }
          } catch (modelErr: any) {
            console.warn(`[Gemini model ${modelName} failed, trying next candidate]:`, modelErr?.status || modelErr?.message || modelErr);
          }
        }
      }

      // 7. Strict Fallback When Gemini is Offline / Unavailable
      // NEVER give a passing score or 70+ to unverified audio!
      return res.json({
        overallScore: 0,
        grade: 'perlu_ulang',
        accuracyScore: 0,
        tajwidScore: null,
        scoringStatus: 'not_scored',
        scoreStatus: 'not_scored',
        fluencyScore: 0,
        encouragementEmoji: '🤲',
        makhrajTips: [
          'Dengarkan contoh bacaan qari secara berulang sebelum menyetor hafalan.',
            'Minta guru atau orang tua meninjau makhraj secara langsung.',
        ],
        feedback: `Rekaman tersimpan di perangkat. Layanan AI Tartil sedang dalam antrean atau offline. Rekaman belum lulus otomatis dan perlu diverifikasi langsung oleh orang tua atau guru tahfiz di Dasbor Wali.`,
        tajwidNotes: [
          'Dengarkan kembali rekaman Anda di riwayat hafalan.',
          'Minta ustadz atau orang tua mengevaluasi langsung di Dasbor Wali.',
        ],
        correctedLafal: targetArabicText ? targetArabicText.split(' ').slice(0, 3).join(' ') : '',
        isPassed: false,
        evaluatedAt: new Date().toISOString(),
        modelUsed: 'tahfiz-offline-pending',
      });
    } catch (err: any) {
      console.error('[AI Correction Route Error]', err);
      res.status(500).json({ error: 'Gagal melakukan koreksi hafalan' });
    }
  });

  // Natural User Bot Catalog (Realistic Indonesian Santri Peers)
  const NATURAL_USER_BOTS = [
    { name: 'Zaidan Al-Fatih', avatar: '👦', school: 'TPQ Al-Ikhlas Bandung', badge: 'Pendekar Hafiz', baseSpeed: 3800 },
    { name: 'Maryam Salsabila', avatar: '🧕', school: 'Rumah Tahfiz Ar-Rahman Jogja', badge: 'Jawara Tartil', baseSpeed: 3500 },
    { name: 'Kenzi Hafiz', avatar: '👦', school: 'SDIT Insan Kamil Malang', badge: 'Bintang Qur\'an', baseSpeed: 4200 },
    { name: 'Fatimah Azzahra', avatar: '🧕', school: 'Kuttab Al-Fatih Jakarta', badge: 'Ksatria Mutqin', baseSpeed: 3200 },
    { name: 'Raihan El-Bukhari', avatar: '👳', school: 'Pesantren Cilik Cirebon', badge: 'Muhaffizh Muda', baseSpeed: 3600 },
    { name: 'Nadia Tartila', avatar: '🧕', school: 'MI Pembangunan Surabaya', badge: 'Duta Tilawah', baseSpeed: 4000 },
    { name: 'Ibrahim As-Suyuthi', avatar: '👦', school: 'TPQ Nurul Huda Medan', badge: 'Penjaga Ayat', baseSpeed: 3900 },
    { name: 'Salwa Al-Husna', avatar: '🧕', school: 'Rumah Qur\'an Semarang', badge: 'Bintang Murojaah', baseSpeed: 4100 },
    { name: 'Ahmad Bilal', avatar: '👦', school: 'SDIT Sahabat Qur\'an Solo', badge: 'Hafiz Cilik', baseSpeed: 4300 },
    { name: 'Aisyah Humaira', avatar: '🧕', school: 'TPQ Baitul Mal Tangerang', badge: 'Jawara Tartil', baseSpeed: 3700 },
  ];

  // --- API: Weekly Duel Leaderboard (database-backed; no synthetic peers) ---
  app.get('/api/duel/leaderboard', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const childId = String(req.query.childId || '').trim();
    try {
      const rows = await query<any>(
        `select row_number() over (order by c.total_xp desc, c.total_stars desc, c.updated_at asc) as rank,
                c.id, c.display_name as name, c.avatar, c.total_xp as score,
                coalesce(c.streak_days, 0) as streak
           from children c
          where c.user_id is not null
          order by c.total_xp desc, c.total_stars desc, c.updated_at asc
          limit 100`,
        []
      );
      const leaderboard = rows.map((row) => ({
        rank: Number(row.rank),
        id: row.id,
        name: row.name || 'Santri',
        avatar: row.avatar || '🌟',
        schoolName: 'Cahaya Tahfiz',
        score: Number(row.score || 0),
        isBot: false,
        isCurrentPlayer: row.id === childId,
        streak: Number(row.streak || 0),
        tierBadge: 'Santri Cahaya',
      }));
      const current = leaderboard.find((item) => item.isCurrentPlayer);
      return res.json({ success: true, weekTitle: 'Liga Santri Nasional', resetsInDays: 0, resetsInHours: 0, playerRank: current?.rank || 0, leaderboard });
    } catch (error) {
      console.error('[Duel Leaderboard Error]', error);
      return res.status(500).json({ error: 'Gagal membaca leaderboard' });
    }
  });

  // In-memory live matches feed for real-time duel spectator / activity ticker
  // This Express/WebSocket implementation is a local development fallback.
  // Production leaderboard and match records are written through the Worker API.
  const SERVER_LIVE_MATCHES: any[] = process.env.NODE_ENV === 'production' ? [] : [
    {
      id: 'match-1',
      player1Name: 'Ahmad Fauzan',
      player1Avatar: '👦',
      player1School: 'TPQ Al-Ikhlas Bandung',
      player2Name: 'Zaidan Al-Fatih',
      player2Avatar: '🧒',
      player2School: 'Kuttab Al-Fatih Jakarta',
      winnerName: 'Ahmad Fauzan',
      scoreDisplay: '90 - 70',
      category: 'Sambung Ayat',
      timeAgoText: '10 detik yang lalu',
      timestamp: Date.now() - 10000,
    },
    {
      id: 'match-2',
      player1Name: 'Fatimah Azzahra',
      player1Avatar: '🧕',
      player1School: 'Kuttab Al-Fatih Jakarta',
      player2Name: 'Maryam Salsabila',
      player2Avatar: '👧',
      player2School: 'Rumah Tahfiz Ar-Rahman Jogja',
      winnerName: 'Fatimah Azzahra',
      scoreDisplay: '100 - 80',
      category: 'Hukum Tajwid',
      timeAgoText: '30 detik yang lalu',
      timestamp: Date.now() - 30000,
    },
    {
      id: 'match-3',
      player1Name: 'Kenzi Hafiz',
      player1Avatar: '👦',
      player1School: 'SDIT Insan Kamil Malang',
      player2Name: 'Salwa Al-Husna',
      player2Avatar: '🧕',
      player2School: 'Rumah Qur\'an Semarang',
      winnerName: 'Kenzi Hafiz',
      scoreDisplay: '85 - 65',
      category: 'Tebak Surah',
      timeAgoText: '1 menit yang lalu',
      timestamp: Date.now() - 60000,
    },
    {
      id: 'match-4',
      player1Name: 'Raihan El-Bukhari',
      player1Avatar: '👳',
      player1School: 'Pesantren Cilik Cirebon',
      player2Name: 'Nadia Tartila',
      player2Avatar: '🧕',
      player2School: 'MI Pembangunan Surabaya',
      winnerName: 'Raihan El-Bukhari',
      scoreDisplay: '95 - 75',
      category: 'Arti Kata',
      timeAgoText: '2 menit yang lalu',
      timestamp: Date.now() - 120000,
    },
    {
      id: 'match-5',
      player1Name: 'Aisyah Humaira',
      player1Avatar: '🧕',
      player1School: 'TPQ Baitul Mal Tangerang',
      player2Name: 'Ibrahim As-Suyuthi',
      player2Avatar: '👦',
      player2School: 'TPQ Nurul Huda Medan',
      winnerName: 'Aisyah Humaira',
      scoreDisplay: '100 - 60',
      category: 'Sambung Ayat',
      timeAgoText: '4 menit yang lalu',
      timestamp: Date.now() - 240000,
    },
  ];

  app.get('/api/duel/live-matches', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    try {
      const rows = await query<any>(
        `select id, event_type, description, created_at
           from learning_events
          where created_at >= now() - interval '30 days'
          order by created_at desc
          limit 15`,
        []
      );
      return res.json({
        success: true,
        matches: rows.map((row) => ({
          id: row.id,
          player1Name: 'Aktivitas Santri',
          player1Avatar: '🌟',
          player1School: 'Cahaya Tahfiz',
          player2Name: null,
          player2Avatar: null,
          player2School: null,
          winnerName: null,
          scoreDisplay: row.description || row.event_type,
          category: row.event_type,
          timeAgoText: new Date(row.created_at).toLocaleString('id-ID'),
          timestamp: new Date(row.created_at).getTime(),
        })),
      });
    } catch (error) {
      console.error('[Live Activity Error]', error);
      return res.status(500).json({ error: 'Gagal membaca aktivitas' });
    }
  });

  // Authoritative Forwarding for Tilawah Coach and Recording Endpoints (parity with Cloudflare Worker)
  app.all(['/api/tilawah', '/api/tilawah/*', '/api/parent/children/:childId/tilawah-recording'], async (req, res, next) => {
    try {
      const url = `${req.protocol}://${req.get('host') || 'localhost'}${req.originalUrl}`;
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value) {
          if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
          else headers.set(key, value);
        }
      }
      const hasBody = ['POST', 'PUT', 'PATCH'].includes(req.method.toUpperCase());
      let body: any = undefined;
      if (hasBody) {
        if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
          body = req.body;
        } else if (req.body && typeof req.body === 'object') {
          body = JSON.stringify(req.body);
          if (!headers.has('content-type')) headers.set('content-type', 'application/json');
        }
      }
      const webReq = new Request(url, {
        method: req.method,
        headers,
        body,
      });
      const workerEnv = {
        ALLOW_DEV_IDENTITY: process.env.ALLOW_DEV_IDENTITY || (process.env.NODE_ENV !== 'production' ? 'true' : 'false'),
        DATABASE_URL: process.env.DATABASE_URL,
        CLERK_SECRET_KEY: process.env.CLERK_SECRET_KEY,
        CLERK_WEBHOOK_SIGNING_SECRET: process.env.CLERK_WEBHOOK_SIGNING_SECRET,
        RESEND_API_KEY: process.env.RESEND_API_KEY,
        RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
        APP_URL: process.env.APP_URL,
        MIDTRANS_SERVER_KEY: process.env.MIDTRANS_SERVER_KEY,
        MIDTRANS_CLIENT_KEY: process.env.MIDTRANS_CLIENT_KEY,
        MIDTRANS_MERCHANT_ID: process.env.MIDTRANS_MERCHANT_ID,
        MIDTRANS_IS_PRODUCTION: process.env.MIDTRANS_IS_PRODUCTION,
        GROQ_API_KEY: process.env.GROQ_API_KEY,
        QURAN_ASR_ENGINE_URL: process.env.QURAN_ASR_ENGINE_URL,
        QURAN_ASR_ENGINE_TOKEN: process.env.QURAN_ASR_ENGINE_TOKEN,
        QURAN_ASR_ENGINE_MODEL: process.env.QURAN_ASR_ENGINE_MODEL,
        AUDIO_BUCKET: {
          async put() { return {}; },
          async get() { return null; },
          async head() { return null; },
        },
        ASSETS: {
          async fetch() { return new Response('Not found', { status: 404 }); },
        },
      };
      const webRes = await (worker as any).fetch(webReq, workerEnv);
      res.status(webRes.status);
      webRes.headers.forEach((val: string, key: string) => {
        res.setHeader(key, val);
      });
      const buffer = Buffer.from(await webRes.arrayBuffer());
      res.send(buffer);
    } catch (err) {
      console.error('[Tilawah Forwarding Error]', err);
      next(err);
    }
  });

  function recordMatchToLiveFeed(room: DuelLiveRoom, winner: any) {
    try {
      const p1 = room.host;
      const p2 = room.guest;
      if (!p1) return;
      SERVER_LIVE_MATCHES.unshift({
        id: `match-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        player1Name: p1.name,
        player1Avatar: p1.avatar,
        player1School: p1.schoolName || 'Rumah Tahfiz Al-Qur\'an',
        player2Name: p2 ? p2.name : 'Santri Sahabat',
        player2Avatar: p2 ? p2.avatar : '👦',
        player2School: p2?.schoolName || 'Kuttab Al-Fatih',
        winnerName: winner ? winner.name : 'Seri',
        scoreDisplay: `${p1.score} - ${p2?.score || 0}`,
        category: room.category || 'Sambung Ayat',
        timeAgoText: 'Baru saja',
        timestamp: Date.now(),
      });
      if (SERVER_LIVE_MATCHES.length > 25) {
        SERVER_LIVE_MATCHES.pop();
      }
    } catch (e) {}
  }

  // --- WebSocket Duel Server Implementation ---
  interface DuelPlayerSession {
    ws: WebSocket | null;
    id: string;
    name: string;
    avatar: string;
    schoolName?: string;
    isHost: boolean;
    isReady: boolean;
    hp: number;
    score: number;
    comboStreak: number;
    isBot?: boolean;
    hasAnsweredCurrentRound?: boolean;
  }

  interface DuelLiveRoom {
    roomCode: string;
    category: string;
    status: 'waiting' | 'countdown' | 'in_game' | 'round_result' | 'game_over';
    host: DuelPlayerSession;
    guest?: DuelPlayerSession;
    currentRound: number;
    totalRounds: number;
    questions: any[];
    botTimer?: any;
    createdTime: number;
  }

  const activeRooms = new Map<string, DuelLiveRoom>();
  const clientRoomMap = new Map<WebSocket, string>();

  function broadcastRoom(room: DuelLiveRoom, type: string, payload: any) {
    const msg = JSON.stringify({ type, payload });
    if (room.host.ws && room.host.ws.readyState === WebSocket.OPEN) {
      room.host.ws.send(msg);
    }
    if (room.guest?.ws && room.guest.ws.readyState === WebSocket.OPEN) {
      room.guest.ws.send(msg);
    }
  }

  function getSafeRoomSnapshot(room: DuelLiveRoom) {
    return {
      roomCode: room.roomCode,
      category: room.category,
      status: room.status,
      currentRound: room.currentRound,
      totalRounds: room.totalRounds,
      host: {
        id: room.host.id,
        name: room.host.name,
        avatar: room.host.avatar,
        schoolName: room.host.schoolName,
        isHost: true,
        isReady: room.host.isReady,
        hp: room.host.hp,
        score: room.host.score,
        comboStreak: room.host.comboStreak,
        isBot: !!room.host.isBot,
      },
      guest: room.guest
        ? {
            id: room.guest.id,
            name: room.guest.name,
            avatar: room.guest.avatar,
            schoolName: room.guest.schoolName,
            isHost: false,
            isReady: room.guest.isReady,
            hp: room.guest.hp,
            score: room.guest.score,
            comboStreak: room.guest.comboStreak,
            isBot: !!room.guest.isBot,
          }
        : undefined,
      currentQuestion:
        room.status === 'in_game' || room.status === 'round_result'
          ? room.questions[room.currentRound % room.questions.length]
          : undefined,
    };
  }

  const wss = new WebSocketServer({ server, path: '/ws/duel' });

  wss.on('connection', (ws: WebSocket) => {
    ws.on('message', (raw: string) => {
      try {
        const { type, payload } = JSON.parse(raw.toString());

        // 1. CREATE_ROOM
        if (type === 'CREATE_ROOM') {
          const roomCode = `SANTRI-${Math.floor(100 + Math.random() * 900)}`;
          // Pick 5 random questions from catalog
          const shuffled = [...DUEL_QUESTIONS_CATALOG].sort(() => 0.5 - Math.random()).slice(0, 5);

          const room: DuelLiveRoom = {
            roomCode,
            category: payload.category || 'mix',
            status: 'waiting',
            host: {
              ws,
              id: payload.id || 'host-1',
              name: payload.name || 'Santri Host',
              avatar: payload.avatar || '👦',
              schoolName: payload.schoolName || 'Rumah Tahfiz Al-Qur\'an',
              isHost: true,
              isReady: false,
              hp: 100,
              score: 0,
              comboStreak: 0,
            },
            currentRound: 0,
            totalRounds: 5,
            questions: shuffled,
            createdTime: Date.now(),
          };

          activeRooms.set(roomCode, room);
          clientRoomMap.set(ws, roomCode);

          ws.send(
            JSON.stringify({
              type: 'ROOM_CREATED',
              payload: getSafeRoomSnapshot(room),
            })
          );
        }

        // 2. JOIN_ROOM
        else if (type === 'JOIN_ROOM') {
          const code = (payload.roomCode || '').toUpperCase().trim();
          const room = activeRooms.get(code);

          if (!room) {
            ws.send(JSON.stringify({ type: 'JOIN_ERROR', payload: { message: `Ruangan ${code} tidak ditemukan.` } }));
            return;
          }
          if (room.guest && !room.guest.isBot) {
            ws.send(JSON.stringify({ type: 'JOIN_ERROR', payload: { message: `Ruangan ${code} sudah penuh (2 santri).` } }));
            return;
          }

          room.guest = {
            ws,
            id: payload.id || 'guest-1',
            name: payload.name || 'Santri Tamu',
            avatar: payload.avatar || '🧕',
            schoolName: payload.schoolName || 'TPQ Al-Ikhlas',
            isHost: false,
            isReady: false,
            hp: 100,
            score: 0,
            comboStreak: 0,
          };

          clientRoomMap.set(ws, code);
          broadcastRoom(room, 'ROOM_UPDATED', getSafeRoomSnapshot(room));
        }

        // 3. QUICK_MATCH (Instant matching with real peer or Natural User Bot)
        else if (type === 'QUICK_MATCH') {
          // Look for an open room with 1 human waiting
          let foundRoom: DuelLiveRoom | null = null;
          for (const r of activeRooms.values()) {
            if (r.status === 'waiting' && !r.guest) {
              foundRoom = r;
              break;
            }
          }

          if (foundRoom) {
            // Join as human guest!
            foundRoom.guest = {
              ws,
              id: payload.id || 'quick-guest',
              name: payload.name || 'Santri Kawan',
              avatar: payload.avatar || '👦',
              schoolName: payload.schoolName || 'TPQ Sahabat',
              isHost: false,
              isReady: true,
              hp: 100,
              score: 0,
              comboStreak: 0,
            };
            foundRoom.host.isReady = true;
            clientRoomMap.set(ws, foundRoom.roomCode);
            broadcastRoom(foundRoom, 'ROOM_UPDATED', getSafeRoomSnapshot(foundRoom));

            // Start countdown directly
            foundRoom.status = 'countdown';
            broadcastRoom(foundRoom, 'COUNTDOWN_START', { seconds: 3, room: getSafeRoomSnapshot(foundRoom) });
            setTimeout(() => {
              if (activeRooms.has(foundRoom!.roomCode)) {
                foundRoom!.status = 'in_game';
                broadcastRoom(foundRoom!, 'MATCH_STARTED', getSafeRoomSnapshot(foundRoom!));
              }
            }, 3000);
          } else {
            // Bots are useful for local UX testing only. Never let a production
            // WebSocket session create synthetic opponents or feed production
            // match statistics.
            if (process.env.NODE_ENV === 'production') {
              ws.send(JSON.stringify({ type: 'MATCHMAKING_UNAVAILABLE', message: 'Matchmaking production menunggu lawan santri nyata.' }));
              return;
            }
            // Create a room and spawn a Natural User Bot (development only).
            const roomCode = `SANTRI-${Math.floor(100 + Math.random() * 900)}`;
            const shuffled = [...DUEL_QUESTIONS_CATALOG].sort(() => 0.5 - Math.random()).slice(0, 5);
            const randomBot = NATURAL_USER_BOTS[Math.floor(Math.random() * NATURAL_USER_BOTS.length)];

            const room: DuelLiveRoom = {
              roomCode,
              category: 'mix',
              status: 'waiting',
              host: {
                ws,
                id: payload.id || 'host-quick',
                name: payload.name || 'Santri Penantang',
                avatar: payload.avatar || '👦',
                schoolName: payload.schoolName || 'Rumah Tahfiz Al-Qur\'an',
                isHost: true,
                isReady: true,
                hp: 100,
                score: 0,
                comboStreak: 0,
              },
              guest: {
                ws: null,
                id: `bot-${Date.now()}`,
                name: randomBot.name,
                avatar: randomBot.avatar,
                schoolName: randomBot.school,
                isHost: false,
                isReady: true,
                hp: 100,
                score: 0,
                comboStreak: 0,
                isBot: true,
              },
              currentRound: 0,
              totalRounds: 5,
              questions: shuffled,
              createdTime: Date.now(),
            };

            activeRooms.set(roomCode, room);
            clientRoomMap.set(ws, roomCode);

            // Send notification that friend bot has joined
            ws.send(JSON.stringify({ type: 'ROOM_CREATED', payload: getSafeRoomSnapshot(room) }));

            // Countdown to match
            setTimeout(() => {
              if (activeRooms.has(roomCode)) {
                room.status = 'countdown';
                broadcastRoom(room, 'COUNTDOWN_START', { seconds: 3, room: getSafeRoomSnapshot(room) });

                setTimeout(() => {
                  if (activeRooms.has(roomCode)) {
                    room.status = 'in_game';
                    broadcastRoom(room, 'MATCH_STARTED', getSafeRoomSnapshot(room));
                    triggerBotTurn(room);
                  }
                }, 3000);
              }
            }, 1200);
          }
        }

        // 4. TOGGLE_READY
        else if (type === 'TOGGLE_READY') {
          const roomCode = payload.roomCode || clientRoomMap.get(ws);
          const room = activeRooms.get(roomCode);
          if (!room) return;

          if (room.host.ws === ws) room.host.isReady = payload.isReady;
          if (room.guest?.ws === ws) room.guest.isReady = payload.isReady;

          broadcastRoom(room, 'ROOM_UPDATED', getSafeRoomSnapshot(room));

          // If both players ready, start match countdown
          if (room.host.isReady && room.guest?.isReady) {
            room.status = 'countdown';
            broadcastRoom(room, 'COUNTDOWN_START', { seconds: 3, room: getSafeRoomSnapshot(room) });
            setTimeout(() => {
              if (activeRooms.has(room.roomCode)) {
                room.status = 'in_game';
                broadcastRoom(room, 'MATCH_STARTED', getSafeRoomSnapshot(room));
                if (room.guest?.isBot) {
                  triggerBotTurn(room);
                }
              }
            }, 3000);
          }
        }

        // 5. SUBMIT_ANSWER
        else if (type === 'SUBMIT_ANSWER') {
          const roomCode = payload.roomCode || clientRoomMap.get(ws);
          const room = activeRooms.get(roomCode);
          if (!room || room.status !== 'in_game') return;

          const isHost = room.host.ws === ws;
          const player = isHost ? room.host : room.guest!;
          const opponent = isHost ? room.guest! : room.host;

          if (player.hasAnsweredCurrentRound) return;
          player.hasAnsweredCurrentRound = true;

          const currentQ = room.questions[room.currentRound % room.questions.length];
          const isCorrect = payload.optionIndex === currentQ.correctIndex;

          if (isCorrect) {
            player.comboStreak += 1;
            const damage = 20 + Math.min(10, player.comboStreak * 2);
            opponent.hp = Math.max(0, opponent.hp - damage);
            player.score += 25 + player.comboStreak * 5;
          } else {
            player.comboStreak = 0;
          }

          broadcastRoom(room, 'ROUND_RESULT', {
            room: getSafeRoomSnapshot(room),
            attackerName: player.name,
            isCorrect,
            damageDealt: isCorrect ? 20 : 0,
            feedback: isCorrect ? 'hit' : 'miss',
          });

          // Check if match over (HP = 0 or last round)
          if (room.host.hp <= 0 || (room.guest && room.guest.hp <= 0) || room.currentRound >= room.totalRounds - 1) {
            room.status = 'game_over';
            const winner = room.host.score > (room.guest?.score || 0) ? room.host : room.guest;
            recordMatchToLiveFeed(room, winner);
            broadcastRoom(room, 'GAME_OVER', {
              room: getSafeRoomSnapshot(room),
              winner: winner ? { name: winner.name, avatar: winner.avatar, score: winner.score } : null,
              isDraw: room.host.score === (room.guest?.score || 0),
            });
          } else {
            // Next Round after 2.5s
            setTimeout(() => {
              if (activeRooms.has(room.roomCode) && room.status === 'in_game') {
                room.currentRound += 1;
                room.host.hasAnsweredCurrentRound = false;
                if (room.guest) room.guest.hasAnsweredCurrentRound = false;

                broadcastRoom(room, 'NEXT_ROUND', getSafeRoomSnapshot(room));

                if (room.guest?.isBot) {
                  triggerBotTurn(room);
                }
              }
            }, 2500);
          }
        }

        // 6. SEND_EMOTE
        else if (type === 'SEND_EMOTE') {
          const roomCode = payload.roomCode || clientRoomMap.get(ws);
          const room = activeRooms.get(roomCode);
          if (!room) return;

          const isHost = room.host.ws === ws;
          const sender = isHost ? room.host : room.guest!;
          broadcastRoom(room, 'EMOTE_RECEIVED', {
            senderName: sender.name,
            senderAvatar: sender.avatar,
            emote: payload.emote || '✨',
          });
        }
      } catch (err) {
        console.warn('[WS Handler Error]', err);
      }
    });

    ws.on('close', () => {
      const roomCode = clientRoomMap.get(ws);
      if (roomCode) {
        const room = activeRooms.get(roomCode);
        if (room) {
          broadcastRoom(room, 'OPPONENT_DISCONNECTED', { message: 'Lawan tanding telah meninggalkan arena.' });
          activeRooms.delete(roomCode);
        }
        clientRoomMap.delete(ws);
      }
    });
  });

  // Dynamic Natural User Bot AI logic in match
  function triggerBotTurn(room: DuelLiveRoom) {
    if (!room.guest?.isBot || room.status !== 'in_game') return;

    const currentQ = room.questions[room.currentRound % room.questions.length];
    // Dynamic difficulty calibration:
    // If player HP is low, bot makes mistakes (60% accuracy). If player is doing great, bot has 80% accuracy.
    const playerHp = room.host.hp;
    const botAccuracy = playerHp < 35 ? 0.60 : 0.82;
    const isBotCorrect = Math.random() < botAccuracy;
    const botOption = isBotCorrect
      ? currentQ.correctIndex
      : (currentQ.correctIndex + 1 + Math.floor(Math.random() * 3)) % 4;

    const botDelay = 3200 + Math.random() * 2200; // Realistic delay 3.2s - 5.4s

    room.botTimer = setTimeout(() => {
      if (room.status !== 'in_game' || !activeRooms.has(room.roomCode)) return;

      const bot = room.guest!;
      const player = room.host;
      if (bot.hasAnsweredCurrentRound) return;
      bot.hasAnsweredCurrentRound = true;

      if (isBotCorrect) {
        bot.comboStreak += 1;
        const damage = 20 + Math.min(8, bot.comboStreak * 2);
        player.hp = Math.max(0, player.hp - damage);
        bot.score += 25 + bot.comboStreak * 5;
      } else {
        bot.comboStreak = 0;
      }

      broadcastRoom(room, 'ROUND_RESULT', {
        room: getSafeRoomSnapshot(room),
        attackerName: bot.name,
        isCorrect: isBotCorrect,
        damageDealt: isBotCorrect ? 20 : 0,
        feedback: isBotCorrect ? 'hit' : 'miss',
      });

      // Check if match over
      if (player.hp <= 0 || bot.hp <= 0 || room.currentRound >= room.totalRounds - 1) {
        room.status = 'game_over';
        const winner = player.score > bot.score ? player : bot;
        recordMatchToLiveFeed(room, winner);
        broadcastRoom(room, 'GAME_OVER', {
          room: getSafeRoomSnapshot(room),
          winner: { name: winner.name, avatar: winner.avatar, score: winner.score },
          isDraw: player.score === bot.score,
        });
      } else {
        setTimeout(() => {
          if (activeRooms.has(room.roomCode) && room.status === 'in_game') {
            room.currentRound += 1;
            player.hasAnsweredCurrentRound = false;
            bot.hasAnsweredCurrentRound = false;
            broadcastRoom(room, 'NEXT_ROUND', getSafeRoomSnapshot(room));
            triggerBotTurn(room);
          }
        }, 2500);
      }
    }, botDelay);
  }

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`[Cahaya Tahfiz Full-Stack + WebSocket] listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

