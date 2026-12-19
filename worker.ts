import { IMPORTED_CARD_GAMES, cardGamePath } from './src/data/importedCardGames';
import { applyVerifiedMastery } from './src/services/masteryApplication';
import { LearningRequestError, readLearningBody, validateMasteryInput, validateDuelInput } from './src/services/learningApiValidation';
import { enforceApiRateLimit, handleWorldPresence, type PresenceNamespace } from './src/server/worldPresence';
export { World3DPresence, ApiRateLimiter } from './src/server/worldPresence';
import { alignRecitation } from './src/services/recitationAlignment';
import { alignTilawah, expectedPositionFromCursor } from './src/services/tilawahAlignment';
import { scopeTilawahWords } from './src/services/tilawahWordScope';
import { PHONETIC_SCORING_VALIDATED } from './src/config/recitationAvailability';
import { buildAdaptiveRecitationReview } from './src/services/adaptiveRecitationReview';
import { transcribeArabicAudio } from './src/services/arabicAsr';
import { transcribeWithQuranAsr } from './src/services/quranAsr';
import { neon } from '@neondatabase/serverless';
import { createD1SqlAdapter, type D1LikeDatabase, type SqlExecutor } from './src/server/d1Compat';
import { AI_DAILY_QUOTAS, SUBSCRIPTION_PLANS, publishedPlans, type PlanPriceRow } from './src/config/pricing';
import { SURAHS_METADATA } from './src/data/surahsMetadata';
import { audioBase64Payload } from './src/services/audioDataUrl';
import { roleChangeError, revokeProError, suspendUserError, resetPasswordError } from './src/services/adminAccessPolicy';
import { isNearSilentPcmWav } from './src/services/audioQualityGate';
import { shouldAdvanceTilawahPosition } from './src/services/tilawahPositionGate';
import { deliverWebPush, isAllowedPushEndpoint } from './src/services/webPushDelivery';
import { mergePcmWav, selectIncrementalWords } from './src/services/audioWindow';
import { USTADZ_AI_SCORING_ENABLED, USTADZ_AI_NOTICE } from './src/config/recitationAvailability';
import { isUuid } from './src/services/requestValidation';

interface Env {
  DB?: D1LikeDatabase;
  WORLD_PRESENCE?: PresenceNamespace;
  API_RATE_LIMITER?: PresenceNamespace;
  ASSETS: { fetch(request: Request): Promise<Response> };
  ALLOW_DEV_IDENTITY?: string;
  DATABASE_URL?: string;
  CLERK_SECRET_KEY?: string;
  CLERK_WEBHOOK_SIGNING_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_SESSION_SECRET?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  APP_URL?: string;
  MIDTRANS_SERVER_KEY?: string;
  MIDTRANS_CLIENT_KEY?: string;
  MIDTRANS_MERCHANT_ID?: string;
  MIDTRANS_IS_PRODUCTION?: string;
  MIDTRANS_IRIS_API_KEY?: string;
  MIDTRANS_IRIS_BASE_URL?: string;
  GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?: string;
  GOOGLE_PLAY_PACKAGE_NAME?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_SUBJECT?: string;
  VAPID_PRIVATE_KEY?: string;
  GROQ_API_KEY?: string;
  QURAN_ASR_ENGINE_URL?: string;
  QURAN_ASR_ENGINE_TOKEN?: string;
  QURAN_ASR_ENGINE_MODEL?: string;
  QURAN_ASR_ENGINE_MODE?: string;
  QURAN_ASR_ENGINE_TIMEOUT_MS?: string;
  PHONETIC_ENGINE_URL?: string;
  PHONETIC_ENGINE_TOKEN?: string;
  AUDIO_BUCKET?: {
    put(key: string, value: ArrayBuffer | ArrayBufferView | ReadableStream | string, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
    get(key: string): Promise<{ body: ReadableStream | null } | null>;
    head(key: string): Promise<{ size: number } | null>;
    delete(keys: string | string[]): Promise<void>;
  };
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

// The public coach workflow has five user-facing modes, while the alignment
// engine intentionally has only two safe search strategies. Detection uses
// indexed recovery; correction stays anchored to the current cursor so that
// it diagnoses the selected passage instead of jumping unpredictably.
function alignmentModeForCoachMode(mode: unknown): 'tracking' | 'search' | undefined {
  if (mode === 'search' || mode === 'detection') return 'search';
  if (mode === 'follow_along' || mode === 'correction' || mode === 'test') return 'tracking';
  return undefined;
}

// A development database can temporarily lag behind the Worker bundle while a
// migration is being rolled out. The adaptive plan is an optional observation
// aid: it must never prevent a recording from being finalized, reviewed, or
// deleted. Keep the guard narrow so that other database faults still surface.
function isMissingAdaptiveReviewSchedule(error: unknown) {
  const candidate = error as { code?: unknown; message?: unknown } | null;
  return candidate?.code === '42P01'
    && /tilawah_adaptive_review_schedule/i.test(String(candidate?.message || ''));
}

const plans: Record<string, { name: string; months: number; amountIdr: number; kind?: 'pro' | 'stars'; stars?: number }> = {
  ...Object.fromEntries(Object.values(SUBSCRIPTION_PLANS).map((plan) => [plan.id, {
    name: plan.name,
    months: plan.durationMonths,
    amountIdr: plan.priceIdr,
  }])),
  stars_pack_50: { name: 'Paket Bintang Pemula', months: 0, amountIdr: 10000, kind: 'stars', stars: 50 },
  stars_pack_175: { name: 'Paket Bintang Populer Berkah', months: 0, amountIdr: 25000, kind: 'stars', stars: 175 },
  stars_pack_600: { name: 'Paket Bintang Juara Tahfiz', months: 0, amountIdr: 50000, kind: 'stars', stars: 600 },
  stars_pack_1500: { name: 'Paket Bintang Sultan Santri', months: 0, amountIdr: 100000, kind: 'stars', stars: 1500 },
};

/**
 * Google Play product catalog. The plan is derived ONLY from the productId that
 * Google verified, never from client-supplied planKey/starPackId. Keep this in
 * sync with src/services/playBilling.ts.
 */
const googlePlayProducts: Record<string, { planKey: string; productType: 'subs' | 'inapp' }> = {
  cahaya_pro_1_month: { planKey: '1_month', productType: 'subs' },
  cahaya_pro_3_months: { planKey: '3_months', productType: 'subs' },
  cahaya_pro_1_year: { planKey: '1_year', productType: 'subs' },
  cahaya_pro_lifetime: { planKey: 'lifetime', productType: 'inapp' },
  cahaya_stars_pack_50: { planKey: 'stars_pack_50', productType: 'inapp' },
  cahaya_stars_pack_175: { planKey: 'stars_pack_175', productType: 'inapp' },
  cahaya_stars_pack_600: { planKey: 'stars_pack_600', productType: 'inapp' },
  cahaya_stars_pack_1500: { planKey: 'stars_pack_1500', productType: 'inapp' },
};

// Published Midtrans regular-merchant rates. A merchant contract can differ,
// so the fee is stored and shown explicitly as “biaya transaksi”.
function midtransTransactionFee(paymentMethod: string, ewallet: string, amount: number): number {
  if (paymentMethod === 'qris') return Math.round(amount * 0.007);
  if (paymentMethod === 'bank_va') return 4000;
  if (paymentMethod === 'card') return Math.round(amount * 0.029) + 2000;
  if (paymentMethod === 'ewallet') return Math.round(amount * ((ewallet === 'dana' || ewallet === 'ovo') ? 0.015 : 0.02));
  return 0;
}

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

const SERVER_REWARD_RULES: Record<string, { xp: number; stars: number; dailyXp: number; dailyStars: number }> = {
  GAME: { xp: 20, stars: 3, dailyXp: 100, dailyStars: 15 },
  COMPLETE_SESSION: { xp: 50, stars: 10, dailyXp: 150, dailyStars: 25 },
  IQRA_LESSON: { xp: 10, stars: 2, dailyXp: 120, dailyStars: 20 },
  TAJWID_LESSON: { xp: 15, stars: 3, dailyXp: 120, dailyStars: 20 },
  VOCABULARY: { xp: 5, stars: 1, dailyXp: 100, dailyStars: 15 },
  ADAB_TASK: { xp: 5, stars: 1, dailyXp: 50, dailyStars: 10 },
  MUROJAAH: { xp: 20, stars: 3, dailyXp: 150, dailyStars: 25 },
  PRACTICE_AYAH: { xp: 10, stars: 2, dailyXp: 150, dailyStars: 25 },
};

async function transcribeArabicChunk(env: Env, audio: Uint8Array, mimeType: string) {
  if (mimeType.split(';')[0].trim().toLowerCase() === 'audio/wav' && isNearSilentPcmWav(audio)) {
    return { transcript: null, provider: 'audio_gate', status: 'unavailable' as const, reason: 'silent_audio', asrConfidence: null, asrQuality: null, wordTimestamps: [] as Array<{ word: string; start: number; end: number }>, routing: { requestedMode: 'disabled', quranAsrConfigured: false, quranAsrAttempted: false, selectedProvider: 'audio_gate', fallback: false, fallbackReason: 'silent_audio' } };
  }
  const mode = env.QURAN_ASR_ENGINE_MODE === 'only' || env.QURAN_ASR_ENGINE_MODE === 'prefer' ? env.QURAN_ASR_ENGINE_MODE : 'disabled';
  const quranAsrConfigured = Boolean(env.QURAN_ASR_ENGINE_URL && env.QURAN_ASR_ENGINE_TOKEN && env.QURAN_ASR_ENGINE_MODEL);
  const quranAsrAttempted = mode !== 'disabled' && quranAsrConfigured;
  // `only` must fail closed. Never silently route to general-purpose Groq when
  // the Quran-specific endpoint is missing or unavailable.
  if (mode === 'only' && !quranAsrConfigured) {
    return {
      ...(await transcribeWithQuranAsr({ mode: 'only' }, audio, mimeType)),
      routing: { requestedMode: mode, quranAsrConfigured, quranAsrAttempted: false, selectedProvider: 'quran_asr', fallback: false, fallbackReason: 'provider_not_configured' },
    };
  }
  if (mode !== 'disabled' && quranAsrConfigured) {
    const quranAsr = await transcribeWithQuranAsr({
      url: env.QURAN_ASR_ENGINE_URL,
      token: env.QURAN_ASR_ENGINE_TOKEN,
      model: env.QURAN_ASR_ENGINE_MODEL,
      timeoutMs: Math.max(1000, Math.min(30000, Number(env.QURAN_ASR_ENGINE_TIMEOUT_MS || 2500))),
      mode,
    }, audio, mimeType);
    if (quranAsr.status === 'completed' || mode === 'only') {
      return {
        ...quranAsr,
        routing: { requestedMode: mode, quranAsrConfigured, quranAsrAttempted: true, selectedProvider: quranAsr.provider, fallback: false, fallbackReason: null },
      };
    }
    const groq = await transcribeArabicAudio(env.GROQ_API_KEY, audio, mimeType);
    return {
      ...groq,
      routing: { requestedMode: mode, quranAsrConfigured, quranAsrAttempted, selectedProvider: groq.provider, fallback: true, fallbackReason: quranAsr.reason || 'quran_asr_unavailable' },
    };
  }
  const groq = await transcribeArabicAudio(env.GROQ_API_KEY, audio, mimeType);
  return {
    ...groq,
    routing: { requestedMode: mode, quranAsrConfigured, quranAsrAttempted: false, selectedProvider: groq.provider, fallback: false, fallbackReason: null },
  };
}

type PhoneticEngineResult = {
  status: 'not_available' | 'ready' | 'failed';
  provider: string;
  tajwidScore: number | null;
  makhrajScore: number | null;
  wordDiagnostics: unknown[];
  modelVersion?: string;
  reason?: string;
};

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let index = 0; index < bytes.length; index += step) {
    binary += String.fromCharCode(...bytes.subarray(index, Math.min(index + step, bytes.length)));
  }
  return btoa(binary);
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes).buffer as ArrayBuffer);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function assessPhoneticChunk(
  env: Env,
  audio: Uint8Array | null,
  mimeType: string,
  referenceArabic: string,
  context: { surahNumber: number; ayahNumber: number; childId: string },
): Promise<PhoneticEngineResult> {
  if (!PHONETIC_SCORING_VALIDATED || !env.PHONETIC_ENGINE_URL || !audio || !referenceArabic) {
    return { status: 'not_available', provider: 'none', tajwidScore: null, makhrajScore: null, wordDiagnostics: [], reason: !PHONETIC_SCORING_VALIDATED ? 'Engine fonetik belum tervalidasi; skor tidak diterbitkan.' : 'Engine atau bukti audio belum tersedia.' };
  }
  try {
    const response = await fetch(env.PHONETIC_ENGINE_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(env.PHONETIC_ENGINE_TOKEN ? { authorization: `Bearer ${env.PHONETIC_ENGINE_TOKEN}` } : {}) },
      body: JSON.stringify({ audioBase64: bytesToBase64(audio), mimeType, referenceArabic, ...context, protocolVersion: 'quran-phonetic-v1' }),
    });
    if (!response.ok) return { status: 'failed', provider: 'phonetic_audio_model', tajwidScore: null, makhrajScore: null, wordDiagnostics: [], reason: `Engine HTTP ${response.status}` };
    const payload = await response.json() as Partial<PhoneticEngineResult>;
    const validScores = [payload.tajwidScore, payload.makhrajScore].every((value) => value == null || (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100));
    if (payload.status !== 'ready' || !validScores || typeof payload.provider !== 'string') return { status: 'failed', provider: 'phonetic_audio_model', tajwidScore: null, makhrajScore: null, wordDiagnostics: [], reason: 'Respons engine tidak memenuhi kontrak quran-phonetic-v1.' };
    return { status: 'ready', provider: payload.provider, tajwidScore: payload.tajwidScore == null ? null : Number(payload.tajwidScore), makhrajScore: payload.makhrajScore == null ? null : Number(payload.makhrajScore), wordDiagnostics: Array.isArray(payload.wordDiagnostics) ? payload.wordDiagnostics.slice(0, 300) : [], modelVersion: payload.modelVersion, reason: payload.reason };
  } catch (error) {
    console.warn('[Tilawah phonetic engine] unavailable', error);
    return { status: 'failed', provider: 'phonetic_audio_model', tajwidScore: null, makhrajScore: null, wordDiagnostics: [], reason: 'Engine tidak dapat dihubungi.' };
  }
}

function serverRecitationEvaluation(target: string, transcript: string, _durationSeconds: number) {
  return alignRecitation(target, transcript);
}

type ServerQuranAyah = {
  ayahNumber?: number;
  arabicText?: string;
  page?: number;
  words?: Array<{ arabic?: string }>;
};

type ServerQuranWord = { text: string; surah: number; ayah: number; page: number; globalIndex: number };
let serverQuranPromise: Promise<ServerQuranWord[]> | null = null;

function normalizeArabicForAlignment(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[ۖۗۘۙۚۛۜ۞۩ࣖە]/g, '')
    .replace(/[إأٱآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ـ/g, '')
    .replace(/[^\u0621-\u063A\u0641-\u064A\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function alignmentSimilarity(a: string, b: string): number {
  const left = normalizeArabicForAlignment(a);
  const right = normalizeArabicForAlignment(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i++) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= right.length; j++) {
      const above = previous[j];
      previous[j] = left[i - 1] === right[j - 1]
        ? diagonal
        : 1 + Math.min(diagonal, previous[j], previous[j - 1]);
      diagonal = above;
    }
  }
  return 1 - previous[right.length] / Math.max(left.length, right.length);
}

async function loadServerQuranWords(env: Env, request: Request, surahNumber: number): Promise<ServerQuranWord[]> {
  if (!serverQuranPromise) {
    serverQuranPromise = env.ASSETS.fetch(new Request(new URL('/data/quran.json', request.url)))
      .then(async (response) => {
        if (!response.ok) throw new Error(`Canonical Quran asset returned HTTP ${response.status}`);
        const dataset = await response.json() as Record<string, ServerQuranAyah[]>;
        const words: ServerQuranWord[] = [];
        let globalIndex = 0;
        Object.entries(dataset).forEach(([surah, ayahs]) => {
          ayahs.forEach((ayah) => {
          const tokens = (ayah.words?.map((word) => word.arabic || '').filter(Boolean) || normalizeArabicForAlignment(ayah.arabicText || '').split(' '));
            tokens.forEach((text) => {
              const normalizedText = normalizeArabicForAlignment(text);
              if (!normalizedText) return;
              words.push({ text: normalizedText, surah: Number(surah), ayah: Number(ayah.ayahNumber || 0), page: Number(ayah.page || 0), globalIndex: globalIndex++ });
            });
          });
          void surah;
        });
        return words;
      });
  }
  const allWords = await serverQuranPromise;
  return allWords.filter((word) => word.surah === surahNumber && word.ayah > 0);
}

function alignTranscriptToAyahs(
  words: ServerQuranWord[],
  transcript: string,
  previous: number | null,
  expectedAyah: number | null = null,
  options: { consecutiveLowConfidence?: number; expectedPage?: number | null; mode?: 'tracking' | 'search' } = {},
) {
  return alignTilawah(words, transcript, previous, expectedAyah, options);
}

function tilawahConfidenceProfile(_birthYear: number | null, learningLevel: string | null, _voiceBias = 0, voiceProfileStatus = 'collecting', voiceSampleCount = 0) {
  // Age and previous AI outputs cannot calibrate recognition without labelled data.
  return { age: null, learningLevel: learningLevel || 'unknown', threshold: 0.8, voiceProfileStatus, voiceSampleCount, voiceBias: 0, calibrated: false };
}

const SERVER_REWARD_EVENT_TYPES: Record<string, string> = {
  GAME: 'game_session',
  COMPLETE_SESSION: 'practice_session',
  IQRA_LESSON: 'practice_session',
  TAJWID_LESSON: 'practice_session',
  VOCABULARY: 'practice_session',
  ADAB_TASK: 'practice_session',
  MUROJAAH: 'practice_session',
  PRACTICE_AYAH: 'ayah_completed',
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
      aiDailyQuota: AI_DAILY_QUOTAS.pro,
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
      // Free login includes the complete 32-page Iqra Jilid 1. Keep this
      // explicit in the server entitlement response so clients cannot
      // interpret the limit as unlimited or unavailable.
      iqraPageLimit: 32,
      aiDailyQuota: AI_DAILY_QUOTAS.free,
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

function uuidParamOrError(value: string): string | Response {
  return isUuid(value) ? value : errorJson('ID tidak valid', 400);
}

export const PROMO_REDEEM_SQL = `with target as (
  select id, duration_days, redeemed_count, max_redemptions
    from promo_codes
   where code = $2 and active = true
     and (expires_at is null or expires_at > now())
   for update
), redeemed as (
  update promo_codes pc
     set redeemed_count = pc.redeemed_count + 1
    from target t
   where pc.id = t.id and pc.redeemed_count < pc.max_redemptions
  returning pc.id, pc.duration_days
), redemption as (
  insert into promo_code_redemptions (promo_code_id, user_id)
  select r.id, $1 from redeemed r
  returning promo_code_id
), subscription as (
  insert into subscriptions (user_id, provider, provider_subscription_id, plan_key, status, starts_at, ends_at)
  select $1, 'promo_code', 'promo-' || rd.promo_code_id || '-' || $1, 'trial', 'active', now(), now() + (r.duration_days::text || ' days')::interval
    from redemption rd join redeemed r on r.id = rd.promo_code_id
  on conflict (provider_subscription_id) do update
    set status = 'active', ends_at = excluded.ends_at, updated_at = now()
  returning id
), changed as (
  update users set tier = 'pro', updated_at = now()
   where id = $1 and exists (select 1 from subscription)
  returning id
), audit as (
  insert into admin_audit_logs (actor_user_id, target_user_id, action, metadata)
  select $1, $1, 'promo_code_redeemed', jsonb_build_object('code', $2::text, 'durationDays', r.duration_days)
    from changed cross join redeemed r
  returning id
)
select
  exists(select 1 from target) as code_found,
  exists(select 1 from redeemed) as redeemed_now,
  (select duration_days from target) as duration_days`;

// Params: $1 user, $2 child, $3 provider payment id, $4 invoice, $5 plan key,
// $6 amount idr, $7 raw event json, $8 plan kind, $9 stars, $10 months, $11 google expiry.
export const GOOGLE_PLAY_GRANT_SQL = `with inserted as (
  insert into payments (user_id, child_id, provider, provider_payment_id, invoice_number, plan_key, payment_method, amount_minor, base_amount_minor, currency, status, paid_at, raw_event)
  values ($1, $2, 'google_play', $3, $4, $5, 'google_play_billing', $6::bigint, $6::integer, 'IDR', 'paid', now(), $7::jsonb)
  on conflict do nothing
  returning id, user_id, child_id, plan_key
), stars_credit as (
  update children c
     set total_stars = c.total_stars + $9, updated_at = now()
    from inserted i
   where $8 = 'stars' and i.child_id = c.id and i.user_id = c.user_id
  returning c.total_stars
), subscription as (
  insert into subscriptions (user_id, provider, provider_subscription_id, plan_key, status, starts_at, ends_at)
  select i.user_id, 'google_play', $3, i.plan_key, 'active', now(),
         coalesce($11::timestamptz, case when $10 >= 999 then null else now() + ($10::text || ' months')::interval end)
    from inserted i
   where $8 <> 'stars'
  on conflict (provider_subscription_id) do update set
    status = 'active',
    ends_at = coalesce(excluded.ends_at, subscriptions.ends_at),
    updated_at = now()
  returning id
), changed as (
  update users set tier = 'pro', updated_at = now()
   where id = $1 and exists (select 1 from subscription)
  returning id
)
select
  (select count(*)::int from inserted) as inserted_count,
  (select total_stars from stars_credit limit 1) as stars_balance,
  (select count(*)::int from changed) as tier_changed`;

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

async function expirePendingPaymentsWithRelease(
  sql: ReturnType<typeof db>,
  whereSql: string,
  params: any[],
): Promise<number> {
  const expired = await sql.query(
    `update payments
        set status = 'expired', archived_at = coalesce(archived_at, now()), updated_at = now()
      where ${whereSql}
      returning id`,
    params,
  ) as Array<{ id: string }>;
  if (!expired.length) return 0;
  const expiredIds = expired.map((r) => r.id);
  const released = await sql.query(
    `update discount_code_redemptions
        set status = 'released'
      where payment_id = any($1) and status = 'reserved'
      returning discount_code_id`,
    [expiredIds],
  ) as Array<{ discount_code_id: string }>;
  const counts = new Map<string, number>();
  for (const row of released) counts.set(row.discount_code_id, (counts.get(row.discount_code_id) || 0) + 1);
  for (const [codeId, releasedCount] of counts.entries()) {
    await sql.query(
      `update discount_codes set reserved_count = max(0, reserved_count - $2), updated_at = now() where id = $1`,
      [codeId, releasedCount],
    );
  }
  return expired.length;
}

async function archiveExpiredPayments(env: Env): Promise<void> {
  if (!hasDb(env)) return;
  const sql = db(env);
  // Midtrans Snap invoices expire after 24 hours. If the expiry webhook is
  // missed, stale pending rows must still be expired and their discount
  // reservations released so they never block redemptions or PRO revocation.
  await expirePendingPaymentsWithRelease(
    sql,
    `provider = 'midtrans' and status = 'pending' and created_at < now() - interval '24 hours'`,
    [],
  );
  await sql.query(`
    update payments
    set archived_at = coalesce(archived_at, now()), updated_at = now()
    where status = 'expired' and archived_at is null
  `);
}

async function reconcileTilawahJobs(env: Env): Promise<void> {
  if (!hasDb(env)) return;
  // The request path is the synchronous processor for now. The durable Neon
  // queue still needs a lease reconciler so a crashed isolate cannot leave a
  // chunk permanently locked and so the next client retry can safely reclaim it.
  await db(env).query(
    `update tilawah_audio_jobs
        set status = 'failed', locked_at = null,
            last_error = coalesce(last_error, 'processing lease expired'),
            available_at = now(), updated_at = now()
      where status = 'processing' and locked_at < now() - interval '3 minutes'`
  );
  await db(env).query(
    `update tilawah_audio_chunks
        set processing_status = 'failed', processing_started_at = null,
            last_processing_error = coalesce(last_processing_error, 'processing lease expired'), updated_at = now()
      where processing_status = 'processing'
        and processing_started_at < now() - interval '3 minutes'`
  );
}

async function retryFailedTilawahJobs(env: Env): Promise<boolean> {
  if (!hasDb(env) || !env.AUDIO_BUCKET || (!env.GROQ_API_KEY && !env.QURAN_ASR_ENGINE_URL)) return false;
  const jobs = await db(env).query(
    `select j.id as job_id, j.chunk_id, j.session_id, j.attempts,
            c.chunk_index, c.object_key, c.mime_type, c.metadata, s.user_id, s.child_id,
            s.surah_number, s.start_ayah, s.end_ayah, s.last_global_word, s.last_observed_ayah, s.consecutive_low_confidence, s.metadata as session_metadata
       from tilawah_audio_jobs j
       join tilawah_audio_chunks c on c.id = j.chunk_id
       join tilawah_sessions s on s.id = j.session_id
      where j.status in ('queued', 'failed')
        and c.processing_status in ('uploaded', 'queued', 'failed')
        and s.audio_retention_state = 'active'
        and s.status in ('active', 'completed')
        and s.created_at >= now() - interval '3 days'
        and j.available_at <= now()
        and j.attempts < 3
        and c.object_key is not null
      order by j.available_at asc, j.created_at asc
      limit 1`
  ) as Array<{ job_id: string; chunk_id: string; session_id: string; attempts: number; chunk_index: number; object_key: string; mime_type: string; metadata: Record<string, any>; user_id: string; child_id: string; surah_number: number; start_ayah: number; end_ayah: number | null; last_global_word: number | null; last_observed_ayah: number | null; consecutive_low_confidence: number; session_metadata: Record<string, any> }>;
  const job = jobs[0];
  if (!job) return false;
  const claimed = await db(env).query(
    `update tilawah_audio_jobs
        set status='processing', attempts=attempts + 1, locked_at=now(), updated_at=now()
      where id=$1 and status in ('queued', 'failed') and available_at <= now() and attempts < 3
      returning id`,
    [job.job_id]
  );
  if (!claimed[0]) return false;
  await db(env).query(
    `update tilawah_audio_chunks
        set processing_status='processing', processing_started_at=now(), updated_at=now()
      where id=$1 and processing_status in ('uploaded', 'queued', 'failed')`,
    [job.chunk_id]
  );
  try {
    const object = await env.AUDIO_BUCKET.get(job.object_key);
    if (!object?.body) throw new Error('R2 object tidak tersedia untuk retry');
    const audio = new Uint8Array(await new Response(object.body).arrayBuffer());
    const audioWindow = await buildTilawahAudioWindow(env, job.session_id, Number(job.chunk_index), audio, job.mime_type, job.metadata || {});
    const previousLastProcessedAudioMs = Number(job.session_metadata?.tilawahAudioContext?.lastProcessedAudioMs || 0);
    const rawAsr = await transcribeArabicChunk(env, audioWindow.audio, job.mime_type);
    const incremental = selectIncrementalWords(rawAsr.wordTimestamps, audioWindow.windowStartMs, previousLastProcessedAudioMs, job.metadata?.liveMarker === true ? null : rawAsr.transcript);
    const asr = { ...rawAsr, ...incremental };
    if (asr.status !== 'completed' || !asr.transcript) throw new Error(asr.reason || 'ASR retry tidak menghasilkan transkrip baru');
    const request = new Request('https://cahayatahfidz.brightacademy.sch.id/');
    const words = scopeTilawahWords(await loadServerQuranWords(env, request, Number(job.surah_number)), Number(job.start_ayah), job.end_ayah == null ? null : Number(job.end_ayah));
    const expectedPosition = expectedPositionFromCursor(words, job.last_global_word == null ? null : Number(job.last_global_word), Number(job.metadata?.ayahNumber || job.start_ayah), Number(job.metadata?.pageNumber || 0) || null);
    const coachAlignmentMode = alignmentModeForCoachMode(job.metadata?.coachMode);
    let alignment = alignTranscriptToAyahs(
      words,
      asr.transcript,
      job.last_global_word == null ? null : Number(job.last_global_word),
      expectedPosition.ayah,
      // Search is deliberately surah-wide. A stale page from the last opened
      // ayah must not reject a valid start elsewhere in the selected surah.
      { consecutiveLowConfidence: Number(job.consecutive_low_confidence || 0), expectedPage: coachAlignmentMode === 'search' ? null : expectedPosition.page, mode: coachAlignmentMode },
    );
    const requestedPage = expectedPosition.page || 0;
    const matchedPage = alignment.start == null ? 0 : words.find((word) => word.globalIndex === alignment.start)?.page || 0;
    if (coachAlignmentMode !== 'search' && requestedPage > 0 && matchedPage > 0 && Math.abs(requestedPage - matchedPage) > 1) {
      alignment = { ...alignment, eventType: 'page_mismatch' as const };
    }
    const positionCommitted = shouldAdvanceTilawahPosition({
      eventType: alignment.eventType, confidence: alignment.confidence, threshold: 0.8,
      matchedCount: alignment.wordDiagnostics.filter((word) => word.status === 'matched').length,
      previousGlobalWord: job.last_global_word == null ? null : Number(job.last_global_word),
      endGlobalWord: alignment.end,
    });
    const chunkStartMs = Math.max(0, Math.min(2 * 60 * 60 * 1000, Number(job.metadata?.chunkStartMs || 0)));
    const chunkEndMs = Math.max(chunkStartMs, Math.min(2 * 60 * 60 * 1000, Number(job.metadata?.chunkEndMs || chunkStartMs)));
    const metadata = {
      ...job.metadata,
      asrProvider: asr.provider,
      asrStatus: asr.status,
      asrConfidence: asr.asrConfidence ?? null,
      asrQuality: asr.asrQuality ?? null,
      retryAttempt: Number(job.attempts) + 1,
      alignmentEvent: alignment.eventType,
      alignmentSource: 'server_asr_retry',
      asrDiagnostics: { ...(job.metadata?.asrDiagnostics || {}), chunkStartMs, chunkEndMs, audioWindowStartMs: audioWindow.windowStartMs, audioWindowEndMs: audioWindow.windowEndMs, lastProcessedAudioMs: audioWindow.windowEndMs, contextChunkCount: audioWindow.contextChunkCount, contextDurationMs: audioWindow.contextDurationMs, incremental: asr.hasTimestamps === true, asrConfidence: asr.asrConfidence ?? null, asrQuality: asr.asrQuality ?? null },
      tilawahAudioContext: { audioWindowStartMs: audioWindow.windowStartMs, audioWindowEndMs: audioWindow.windowEndMs, lastProcessedAudioMs: audioWindow.windowEndMs, contextChunkCount: audioWindow.contextChunkCount, contextDurationMs: audioWindow.contextDurationMs, incremental: asr.hasTimestamps === true },
    };
    const alignmentState = JSON.stringify({ source: 'server_asr_retry', positionCommitted, wordTimestamps: asr.wordTimestamps, matchedWords: alignment.matchedWords, unmatchedWords: alignment.unmatchedWords, wordDiagnostics: alignment.wordDiagnostics, matchedAyah: alignment.matchedAyah, skippedAyahs: alignment.skippedAyahs, skippedAyahCount: alignment.skippedAyahCount, wrongAyahs: alignment.wrongAyahs, start: alignment.start, end: alignment.end, confidence: alignment.confidence, eventType: alignment.eventType, searchStrategy: alignment.searchStrategy, scoringStatus: alignment.scoringStatus, asrConfidence: asr.asrConfidence ?? null, asrQuality: asr.asrQuality ?? null, chunkStartMs, chunkEndMs, audioWindowStartMs: audioWindow.windowStartMs, audioWindowEndMs: audioWindow.windowEndMs, lastProcessedAudioMs: audioWindow.windowEndMs, contextChunkCount: audioWindow.contextChunkCount, contextDurationMs: audioWindow.contextDurationMs, incremental: asr.hasTimestamps === true });
    await db(env).query(
      `update tilawah_audio_chunks
          set transcript=$2, confidence=$3, sequence_status=$4, metadata=$5::jsonb,
              matched_ayah=$6, global_start_word=$7, global_end_word=$8,
              alignment_confidence=$9, alignment_state=$10::jsonb,
              processing_status='observed', processing_started_at=null,
              last_processing_error=null, updated_at=now()
        where id=$1`,
      [job.chunk_id, asr.transcript, alignment.confidence, alignment.eventType, JSON.stringify(metadata), alignment.matchedAyah, alignment.start, alignment.end, alignment.confidence, alignmentState]
    );
    await db(env).query(
      `update tilawah_audio_jobs
          set status='observed', locked_at=null, completed_at=now(), last_error=null, updated_at=now()
        where id=$1`,
      [job.job_id]
    );
    if (positionCommitted || (asr.status === 'completed' && job.metadata?.liveMarker === true)) {
      await db(env).query(
        `update tilawah_sessions
            set last_global_word=case when $1::integer is not null and (last_global_word is null or $1::integer > last_global_word) then $1::integer else last_global_word end,
                last_observed_ayah=case when $1::integer is not null and (last_global_word is null or $1::integer > last_global_word) then coalesce($2::integer,last_observed_ayah) else last_observed_ayah end,
                consecutive_low_confidence = case when $1 is null or $5 = 'low_confidence' then consecutive_low_confidence + 1 else 0 end,
                metadata = json_patch(coalesce(metadata, '{}'), $4), updated_at=now()
          where id=$3`,
        [positionCommitted ? alignment.end : null, positionCommitted ? alignment.matchedAyah : null, job.session_id, JSON.stringify({ tilawahAudioContext: metadata.tilawahAudioContext }), alignment.eventType]
      );
    }
    if (alignment.eventType === 'low_confidence' || (positionCommitted && ['skip_ayah', 'word_mismatch'].includes(alignment.eventType))) {
      await db(env).query(
        `insert into tilawah_sequence_observations (user_id, child_id, surah_number, page_number, expected_ayah, observed_ayah, event_type, confidence, skipped_ayah_count, source, metadata)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'server_alignment_retry',$10::jsonb)`,
        [job.user_id, job.child_id, job.surah_number, requestedPage || null, expectedPosition.ayah, alignment.matchedAyah, alignment.eventType, alignment.confidence, alignment.skippedAyahCount, JSON.stringify({ ...metadata, sessionId: job.session_id })]
      );
    }
  } catch (error: any) {
    const message = String(error?.message || 'tilawah_retry_failed').slice(0, 500);
    await db(env).query(
      `update tilawah_audio_chunks
          set processing_status='failed', processing_started_at=null, last_processing_error=$2, updated_at=now()
        where id=$1`,
      [job.chunk_id, message]
    );
    await db(env).query(
      `update tilawah_audio_jobs
          set status='failed', locked_at=null, last_error=$2,
              available_at=now() + interval '15 minutes', updated_at=now()
        where id=$1`,
      [job.job_id, message]
    );
    console.warn('[Tilawah retry failed]', message);
  }
  return true;
}

/** Retain teacher-reviewed audio for 24h and unreviewed audio for at most 3d.
 * R2 deletion precedes database compaction. An interrupted run can retry the
 * same keys safely; a short lease prevents two cron invocations from racing.
 */
export async function purgeExpiredTilawahAudio(env: Env): Promise<void> {
  if (!hasDb(env) || !env.AUDIO_BUCKET) return;
  const sql = db(env);
  const sessions = await sql.query(
    `update tilawah_sessions
        set audio_retention_state = 'deleting', audio_retention_claimed_at = now()
      where id in (
        select id from tilawah_sessions
         where (audio_retention_state = 'active'
                or (audio_retention_state = 'deleting' and audio_retention_claimed_at < now() - interval '10 minutes'))
           and audio_purged_at is null
           and (created_at < now() - interval '3 days'
             or (human_review_status in ('approved','needs_revision') and human_reviewed_at < now() - interval '24 hours')
             or (status = 'cancelled' and updated_at < now() - interval '24 hours')
             )
         order by created_at asc
         limit 3
      )
     returning id`,
  ) as Array<{ id: string }>;
  for (const session of sessions) {
    try {
      const audio = await sql.query(
        `select id, object_key, 'chunk' as kind from tilawah_audio_chunks
           where session_id = $1 and object_key is not null
         union all
         select id, object_key, 'recording' as kind from recordings
           where session_id = $1 and object_key is not null
         limit 200`,
        [session.id],
      ) as Array<{ id: string; object_key: string; kind: 'chunk' | 'recording' }>;
      if (audio.length) {
        await env.AUDIO_BUCKET.delete([...new Set(audio.map((item) => item.object_key))]);
        const chunkIds = audio.filter((item) => item.kind === 'chunk').map((item) => item.id);
        const recordingIds = audio.filter((item) => item.kind === 'recording').map((item) => item.id);
        if (chunkIds.length) await sql.query(
          `update tilawah_audio_chunks set object_key = null, storage_provider = 'metadata_only', byte_size = 0
             where session_id = $1 and id = any($2::uuid[])`,
          [session.id, chunkIds],
        );
        if (recordingIds.length) await sql.query(
          `delete from recordings where session_id = $1 and id = any($2::uuid[])`,
          [session.id, recordingIds],
        );
      }
      const remaining = await sql.query(
        `select exists(select 1 from tilawah_audio_chunks where session_id = $1 and object_key is not null)
                or exists(select 1 from recordings where session_id = $1 and object_key is not null) as has_audio`,
        [session.id],
      ) as Array<{ has_audio: boolean }>;
      if (remaining[0]?.has_audio) continue;
      // The session summary/review survives. Chunk text and timestamp data no
      // longer grow forever, and cascading jobs leave no stale retry payload.
      await sql.query(`delete from recordings where session_id = $1`, [session.id]);
      await sql.query(`delete from tilawah_audio_chunks where session_id = $1`, [session.id]);
      await sql.query(
        `update tilawah_sessions
            set audio_retention_state = 'purged', audio_retention_claimed_at = null,
                audio_purged_at = now(),
                status = case when human_review_status = 'unreviewed' then 'expired' else status end,
                review_status = case when human_review_status = 'unreviewed' then 'rejected' else review_status end,
                metadata = json_patch(coalesce(metadata, '{}'), json_object('audioRetention', json_object(
                  'policy', 'reviewed_24h_pending_3d', 'purgedAt', now(),
                  'reviewExpired', case when human_review_status = 'unreviewed' then json('true') else json('false') end))),
                updated_at = now()
          where id = $1 and audio_retention_state = 'deleting'`,
        [session.id],
      );
      // Family practice is ephemeral. Keep the separate, completed private
      // coaching record, but remove ordinary session history with its audio.
      await sql.query(
        `delete from tilawah_sequence_observations
          where metadata->>'sessionId' = $1
            and exists (select 1 from tilawah_sessions s where s.id::text = $1
              and s.review_mode = 'family_observation' and s.audio_retention_state = 'purged')`,
        [session.id],
      );
      await sql.query(
        `delete from tilawah_sessions
          where id = $1 and review_mode = 'family_observation'
            and audio_retention_state = 'purged' and created_at < now() - interval '3 days'`,
        [session.id],
      );
      console.log('[Tilawah retention] audio purged for session');
    } catch (error) {
      // Preserve the claim until its lease expires; the next cron can retry.
      console.warn('[Tilawah retention] retry after failure', error);
    }
  }
  // Sweep family summaries already purged by an older release as well.
  const staleSessions = await sql.query(
    `select id from tilawah_sessions
      where review_mode = 'family_observation' and audio_retention_state = 'purged'
        and created_at < now() - interval '3 days'
      order by created_at asc limit 20`
  ) as Array<{ id: string }>;
  if (staleSessions.length) {
    const staleIds = staleSessions.map((s) => s.id);
    await sql.query(
      `delete from tilawah_sequence_observations where json_extract(metadata, '$.sessionId') = any($1)`,
      [staleIds]
    );
    await sql.query(`delete from tilawah_sessions where id = any($1)`, [staleIds]);
  }
}

export async function purgeExpiredStandaloneRecordings(env: Env): Promise<void> {
  if (!hasDb(env) || !env.AUDIO_BUCKET) return;
  const sql = db(env);
  // No standalone verified recordings exist in the current review flow. If a
  // future review path marks one verified without a timestamp, start its 24h
  // window when this cron first sees it rather than deleting it immediately.
  await sql.query(
    `update recordings set evaluation_verified_at = now()
       where id in (select id from recordings where session_id is null
          and evaluation_status = 'verified' and evaluation_verified_at is null
          order by created_at asc limit 50)`,
  );
  const rows = await sql.query(
    `update recordings
        set audio_retention_state = 'deleting', audio_retention_claimed_at = now()
      where id in (
        select id from recordings
         where session_id is null and audio_purged_at is null
           and (audio_retention_state = 'active'
                or (audio_retention_state = 'deleting' and audio_retention_claimed_at < now() - interval '10 minutes'))
           and (created_at < now() - interval '3 days'
             or (evaluation_status = 'verified' and evaluation_verified_at < now() - interval '24 hours')
             or (evaluation_status <> 'verified' and created_at < now() - interval '3 days'))
         order by created_at asc limit 50
      )
     returning id, object_key, evaluation_status`,
  ) as Array<{ id: string; object_key: string; evaluation_status: string }>;
  if (!rows.length) return;
  try {
    await env.AUDIO_BUCKET.delete([...new Set(rows.map((row) => row.object_key))]);
    const unreviewedIds = rows.filter((row) => row.evaluation_status !== 'verified').map((row) => row.id);
    const verifiedIds = rows.filter((row) => row.evaluation_status === 'verified').map((row) => row.id);
    if (unreviewedIds.length) await sql.query(
      `delete from recordings where session_id is null and id = any($1::uuid[])
         and audio_retention_state = 'deleting' and evaluation_status <> 'verified'`,
      [unreviewedIds],
    );
    if (verifiedIds.length) await sql.query(
      `update recordings set storage_provider = 'metadata_only', byte_size = 0,
          audio_retention_state = 'purged', audio_retention_claimed_at = null, audio_purged_at = now()
         where session_id is null and id = any($1::uuid[])
           and audio_retention_state = 'deleting' and evaluation_status = 'verified'`,
      [verifiedIds],
    );
    console.log(`[Recording retention] processed ${rows.length} expired recording(s)`);
  } catch (error) {
    console.warn('[Recording retention] retry after failure', error);
  }
}

async function purgeArchivedPayments(env: Env): Promise<void> {
  if (!hasDb(env)) return;
  const sql = db(env);
  const retentionWhere = `
    p.archived_at < now() - interval '2 months'
    and not exists (
      select 1 from affiliate_commissions ac where ac.payment_id = p.id
    )
  `;

  // Keep a minimal, non-sensitive audit trail before deleting the full row.
  // This is deliberately bounded so the 15-minute cron cannot create a long
  // blocking transaction when an old dataset is first cleaned up.
  await sql.query(`
    insert into payment_retention_log
      (original_payment_id, invoice_number, user_id, amount_minor, status, archived_at)
    select p.id, p.invoice_number, p.user_id, p.amount_minor, p.status::text, p.archived_at
    from payments p
    where ${retentionWhere}
      and not exists (
        select 1 from payment_retention_log l
        where l.original_payment_id = p.id
      )
    order by p.archived_at asc
    limit 500
    on conflict (original_payment_id) do nothing
  `);

  const deleted = await sql.query(`
    delete from payments
    where id in (
      select p.id
      from payments p
      where ${retentionWhere}
      order by p.archived_at asc
      limit 500
    )
    returning id
  `) as any[];

  if (deleted.length) console.log(`[Payment retention] deleted ${deleted.length} archived payment(s)`);
}

function hasDb(env: Env): boolean {
  return Boolean(env.DB || env.DATABASE_URL);
}

function db(env: Env): SqlExecutor {
  if (env.DB) return createD1SqlAdapter(env.DB);
  if (env.DATABASE_URL) return neon(env.DATABASE_URL) as unknown as SqlExecutor;
  throw new Error('Database belum dikonfigurasi');
}

function adminPage(url: URL, defaultLimit = 100) {
  const limit = Math.max(1, Math.min(100, Number.parseInt(url.searchParams.get('limit') || String(defaultLimit), 10) || defaultLimit));
  const offset = Math.max(0, Math.min(100000, Number.parseInt(url.searchParams.get('offset') || '0', 10) || 0));
  return { limit, offset };
}

function paged<T>(rows: T[], limit: number, offset: number) {
  const hasMore = rows.length > limit;
  return { rows: rows.slice(0, limit), page: { limit, offset, hasMore, nextOffset: hasMore ? offset + limit : null } };
}

async function updateAffiliateLink(env: Env, userId: string, rawSlug: string, prefix: string): Promise<Response> {
  const slug = rawSlug.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{2,24}$/.test(slug) || !['reff', 'aff', 'ref'].includes(prefix)) return errorJson('Slug atau format tautan tidak valid', 400);
  const existing = await db(env).query(`select id from affiliate_partners where (lower(code)=lower($1) or lower(custom_slug)=lower($1)) and user_id<>$2 limit 1`, [slug, userId]);
  if (existing.length) return errorJson('Slug sudah digunakan mitra lain', 409);
  try {
    const rows = await db(env).query(`update affiliate_partners set custom_slug=$2, link_prefix=$3, updated_at=now() where user_id=$1 and enabled=true returning id, code, custom_slug, link_prefix`, [userId, slug, prefix]);
    return rows[0] ? json({ affiliate: rows[0] }) : errorJson('Mitra afiliasi belum aktif', 404);
  } catch (caught) {
    if (String(caught).includes('unique')) return errorJson('Slug sudah digunakan mitra lain', 409);
    throw caught;
  }
}

async function queueBroadcastPush(env: Env, broadcastId: string, audience: string): Promise<number> {
  const rows = await db(env).query(
    `insert into push_delivery_jobs (broadcast_id, subscription_id)
     select $1, ps.id from push_subscriptions ps join users u on u.id = ps.user_id
     where u.is_suspended = false and (
       $2 = 'all' or
       ($2 = 'pro_users' and u.tier = 'pro') or
       ($2 = 'free_users' and u.tier = 'free') or
       ($2 in ('wali_santri', 'santri_aktif') and exists (select 1 from children c where c.user_id = u.id))
     ) on conflict (broadcast_id, subscription_id) do nothing returning id`,
    [broadcastId, audience],
  ) as { id: string }[];
  return rows.length;
}

async function getGoogleAccessToken(serviceAccountJson: string, scope: string): Promise<{ accessToken: string; projectId?: string }> {
  const sa = JSON.parse(serviceAccountJson) as { client_email?: string; private_key?: string; project_id?: string };
  if (!sa.client_email || !sa.private_key) throw new Error('Service Account JSON tidak lengkap.');
  const pemBody = sa.private_key
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const keyBytes = Uint8Array.from(atob(pemBody), (c) => c.charCodeAt(0));
  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    keyBytes.buffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const nowSec = Math.floor(Date.now() / 1000);
  const b64u = (obj: unknown) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  const unsignedJwt = `${b64u({ alg: 'RS256', typ: 'JWT' })}.${b64u({
    iss: sa.client_email,
    scope,
    aud: 'https://oauth2.googleapis.com/token',
    iat: nowSec,
    exp: nowSec + 3600,
  })}`;
  const sigBuf = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    new TextEncoder().encode(unsignedJwt)
  );
  const sigB64u = btoa(String.fromCharCode(...new Uint8Array(sigBuf)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  const oauthRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsignedJwt}.${sigB64u}`,
    }),
  });
  const oauthJson = await oauthRes.json().catch(() => ({})) as { access_token?: string; error_description?: string };
  if (!oauthRes.ok || !oauthJson.access_token) {
    throw new Error(oauthJson.error_description || 'Gagal otorisasi Google OAuth2.');
  }
  return { accessToken: oauthJson.access_token, projectId: sa.project_id };
}

async function deliverFcmPush(
  serviceAccountJson: string,
  fcmToken: string,
  message: { title: string; body: string; url: string; tag: string },
): Promise<number> {
  const { accessToken, projectId } = await getGoogleAccessToken(
    serviceAccountJson,
    'https://www.googleapis.com/auth/firebase.messaging',
  );
  const pid = projectId || 'gen-lang-client-0439513328';
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(pid)}/messages:send`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      message: {
        token: fcmToken,
        notification: { title: message.title, body: message.body },
        data: { url: message.url, tag: message.tag, title: message.title, body: message.body },
        android: {
          priority: 'HIGH',
          notification: { channel_id: 'cahaya_tahfiz_reminders', tag: message.tag },
        },
      },
    }),
  });
  return res.status;
}

async function processPushJobs(env: Env): Promise<void> {
  const canWebPush = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT);
  const canFcmPush = Boolean(env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON);
  if (!canWebPush && !canFcmPush) return;
  const jobs = await db(env).query(
    `update push_delivery_jobs
        set status='processing', claimed_at=now(), attempts=attempts+1
      where id in (
        select j.id from push_delivery_jobs j
        where (j.status = 'queued' and j.available_at <= now())
           or (j.status = 'processing' and j.claimed_at < now() - interval '5 minutes')
        order by j.available_at, j.created_at limit 25
      )
     returning id, broadcast_id, subscription_id, attempts`,
  ) as { id: string; broadcast_id: string; subscription_id: string; attempts: number }[];
  for (const job of jobs) {
    const rows = await db(env).query(
      `select ps.endpoint, ps.p256dh, ps.auth, b.title, b.content, b.action_target
       from push_subscriptions ps join users u on u.id=ps.user_id join admin_broadcasts b on b.id=$2
       where ps.id=$1 and u.is_suspended=false and b.status='published' and b.is_push_notification=true limit 1`,
      [job.subscription_id, job.broadcast_id],
    ) as { endpoint: string; p256dh: string; auth: string; title: string; content: string; action_target: string | null }[];
    if (!rows[0]) {
      await db(env).query(`update push_delivery_jobs set status='failed', last_error='Subscription atau broadcast tidak aktif' where id=$1`, [job.id]);
      continue;
    }
    let status = 0;
    let error = '';
    try {
      const target = String(rows[0].action_target || '').trim();
      const url = target.startsWith('/') && !target.startsWith('//') ? target : '/';
      if (rows[0].endpoint.startsWith('fcm://')) {
        if (!env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON) throw new Error('FCM service account belum dikonfigurasi');
        status = await deliverFcmPush(env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON, rows[0].endpoint.slice(6),
          { title: rows[0].title, body: rows[0].content.slice(0, 250), url, tag: `broadcast-${job.broadcast_id}` });
      } else {
        status = await deliverWebPush(rows[0], { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT },
          { title: rows[0].title, body: rows[0].content.slice(0, 250), url, tag: `broadcast-${job.broadcast_id}` });
      }
    } catch (caught) { error = caught instanceof Error ? caught.message.slice(0, 200) : 'Gagal mengirim push'; }
    const delivered = status >= 200 && status < 300;
    const terminal = status === 404 || status === 410 || job.attempts >= 5 || error === 'Endpoint push tidak diizinkan';
    const retryMinutes = Math.pow(2, Math.min(Number(job.attempts || 0), 5));
    const retryAvailableAt = new Date(Date.now() + retryMinutes * 60_000).toISOString();
    await db(env).query(
      `update push_delivery_jobs set status=$2, response_status=$3, last_error=$4, delivered_at=case when $5 then now() else null end,
        available_at=case when $5 or $6 then available_at else $7 end
       where id=$1`,
      [job.id, delivered || terminal ? (delivered ? 'delivered' : 'failed') : 'queued', status || null, error || (delivered ? null : `HTTP ${status}`), delivered, terminal, retryAvailableAt],
    );
    if (status === 404 || status === 410) await db(env).query(`delete from push_subscriptions where id=$1`, [job.subscription_id]);
  }
}

async function currentProPlan(env: Env, planKey: string) {
  const base = SUBSCRIPTION_PLANS[planKey as keyof typeof SUBSCRIPTION_PLANS];
  if (!base) return null;
  const rows = await db(env).query(
    `select plan_key, price_idr, original_price_idr from subscription_plan_prices where plan_key = $1`,
    [planKey],
  ) as PlanPriceRow[];
  return publishedPlans(rows).find(plan => plan.id === planKey) || base;
}

async function hasPlayableTilawahAudio(env: Env, sessionId: string): Promise<boolean> {
  if (!env.AUDIO_BUCKET) return false;
  const rows = await db(env).query(
    `select object_key from tilawah_audio_chunks
      where session_id = $1 and object_key is not null and storage_provider = 'cloudflare_r2'
      order by chunk_index asc limit 32`,
    [sessionId],
  ) as Array<{ object_key: string }>;
  for (const row of rows) {
    if (await env.AUDIO_BUCKET.head(row.object_key)) return true;
  }
  return false;
}

type TilawahAudioWindow = {
  audio: Uint8Array;
  windowStartMs: number;
  windowEndMs: number;
  contextChunkCount: number;
  contextDurationMs: number;
};

/** Rebuild the last 6–8 seconds from durable R2 PCM chunks. */
async function buildTilawahAudioWindow(
  env: Env,
  sessionId: string,
  chunkIndex: number,
  currentAudio: Uint8Array,
  mimeType: string,
  metadata: Record<string, any>,
): Promise<TilawahAudioWindow> {
  const chunkStartMs = Math.max(0, Math.min(2 * 60 * 60 * 1000, Number(metadata.chunkStartMs || 0)));
  const chunkEndMs = Math.max(chunkStartMs, Math.min(2 * 60 * 60 * 1000, Number(metadata.chunkEndMs || chunkStartMs)));
  const liveMarker = metadata.liveMarker === true && mimeType.split(';')[0].trim().toLowerCase() === 'audio/wav';
  const fallback = { audio: currentAudio, windowStartMs: chunkStartMs, windowEndMs: chunkEndMs, contextChunkCount: 1, contextDurationMs: Math.max(0, chunkEndMs - chunkStartMs) };
  if (!liveMarker || !env.AUDIO_BUCKET) return fallback;

  const priorChunks = await db(env).query(
    `select chunk_index, object_key, metadata
       from tilawah_audio_chunks
      where session_id = $1 and chunk_index < $2 and object_key is not null
        and metadata->>'liveMarker' = 'true'
      order by chunk_index desc limit 3`,
    [sessionId, chunkIndex]
  ) as Array<{ chunk_index: number; object_key: string; metadata: Record<string, any> }>;
  const contextParts: Array<{ audio: Uint8Array; startMs: number }> = [];
  for (const prior of priorChunks.reverse()) {
    const object = await env.AUDIO_BUCKET.get(prior.object_key);
    if (!object?.body) continue;
    const audio = new Uint8Array(await new Response(object.body).arrayBuffer());
    contextParts.push({ audio, startMs: Math.max(0, Number(prior.metadata?.chunkStartMs || 0)) });
  }
  contextParts.push({ audio: currentAudio, startMs: chunkStartMs });
  const merged = mergePcmWav(contextParts.map((part) => part.audio));
  if (!merged) return fallback;
  const windowStartMs = Math.max(0, chunkEndMs - merged.durationMs);
  return {
    audio: merged.audio,
    windowStartMs,
    windowEndMs: chunkEndMs,
    contextChunkCount: contextParts.length,
    contextDurationMs: merged.durationMs,
  };
}

async function readJson(request: Request): Promise<Record<string, any>> {
  try {
    return (await request.json()) as Record<string, any>;
  } catch {
    return {};
  }
}

const DEFAULT_GOOGLE_CLIENT_ID =
  '264188871735-5tos4u0ooj6g8kvdvkmki7a7vkqb6kr3.apps.googleusercontent.com';

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function getDirectSessionKey(env: Env): Promise<CryptoKey | null> {
  const secret = env.GOOGLE_SESSION_SECRET || env.CLERK_SECRET_KEY;
  if (!secret) return null;
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function signDirectSessionToken(
  payload: { sub: string; email: string; name?: string },
  env: Env
): Promise<string | null> {
  const key = await getDirectSessionKey(env);
  if (!key) return null;
  const fullPayload = { ...payload, exp: Date.now() + 30 * 24 * 60 * 60 * 1000 };
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(fullPayload)));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
  return `cg1.${body}.${toBase64Url(sig)}`;
}

async function verifyDirectSessionToken(token: string, env: Env): Promise<{ sub: string; email?: string; name?: string } | null> {
  if (!token.startsWith('cg1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const key = await getDirectSessionKey(env);
  if (!key) return null;
  try {
    const sigBytes = fromBase64Url(parts[2]);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      new TextEncoder().encode(parts[1])
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[1])));
    if (!payload?.sub || !payload?.exp || Number(payload.exp) < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

async function clerkIdentity(request: Request, env: Env): Promise<{ sub: string; email?: string; name?: string } | null> {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (token?.startsWith('cg1.')) {
    const direct = await verifyDirectSessionToken(token, env);
    if (direct?.sub) return direct;
  }
  if (env.ALLOW_DEV_IDENTITY === 'true') {
    const devSub = request.headers.get('x-dev-user-id')?.trim();
    if (devSub) return { sub: devSub };
  }
  return null;
}

async function clerkUserId(request: Request, env: Env): Promise<string | null> {
  return (await clerkIdentity(request, env))?.sub || null;
}

async function requireUser(request: Request, env: Env, options: { recordLogin?: boolean } = {}): Promise<UserRow | Response> {
  const identity = await clerkIdentity(request, env);
  const clerkId = identity?.sub || null;
  if (!clerkId) return errorJson('Autentikasi Clerk diperlukan', 401);
  const pathname = new URL(request.url).pathname;
  const category = pathname === '/api/world3d/presence' ? 'presence' : request.method === 'GET' ? 'read' : /^\/api\/(tilawah|recitation)(?:\/|$)/.test(pathname) ? 'stream' : 'write';
  const limited = await enforceApiRateLimit(env.API_RATE_LIMITER, 'user:' + clerkId, category);
  if (limited) return limited;
  const sql = db(env);
  let rows = await sql.query(
    `select u.id, u.clerk_user_id, u.email, u.display_name, u.role,
            case when u.tier = 'pro'
              and exists (select 1 from subscriptions s where s.user_id = u.id)
              and not exists (select 1 from subscriptions s where s.user_id = u.id
                and s.status = 'active' and (s.ends_at is null or s.ends_at > now()))
              then 'free' else u.tier end as tier,
            u.is_suspended
     from users u where u.clerk_user_id = $1 limit 1`,
    [clerkId]
  ) as UserRow[];
  if (!rows[0] && identity?.email) {
    const lowerEmail = identity.email.toLowerCase();
    const initialRole = lowerEmail === 'wahyubudiprastowo@gmail.com' ? 'super_admin' : lowerEmail === 'brightacademyindonesia@gmail.com' ? 'admin' : 'user';
    const initialTier = lowerEmail === 'wahyubudiprastowo@gmail.com' ? 'pro' : 'free';
    const displayName = identity.name || identity.email.split('@')[0] || 'Pengguna';
    rows = await sql.query(
      `insert into users (clerk_user_id, email, display_name, role, tier)
       values ($1, $2, $3, $4, $5)
       on conflict (clerk_user_id) do update set
         email = coalesce(excluded.email, users.email),
         display_name = coalesce(nullif(users.display_name, ''), excluded.display_name),
         updated_at = now()
       returning id, clerk_user_id, email, display_name, role, tier, is_suspended`,
      [clerkId, identity.email, displayName, initialRole, initialTier]
    ) as UserRow[];
  }
  if (!rows[0] || rows[0].is_suspended) return errorJson('Akun tidak ditemukan atau ditangguhkan', 403);
  if (options.recordLogin === true) {
    // Login recording is opt-in on /api/me; caller-supplied session headers are not trusted.
    const sessionId = null;
    const ipAddress = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() || null;
    const userAgent = request.headers.get('User-Agent')?.slice(0, 500) || null;
    await sql.query(
      `insert into user_login_events (user_id, session_id, ip_address, user_agent)
       select $1, $2, $3, $4
       where not exists (
         select 1 from user_login_events
         where user_id = $1 and coalesce(session_id, '') = coalesce($2, '')
           and created_at > now() - interval '15 minutes'
       )`,
      [rows[0].id, sessionId, ipAddress, userAgent]
    );
  }
  return rows[0];
}

async function requireAdmin(request: Request, env: Env): Promise<UserRow | Response> {
  const user = await requireUser(request, env);
  if (user instanceof Response) return user;
  if (!['finance', 'admin', 'super_admin'].includes(user.role)) return errorJson('Akses admin diperlukan', 403);
  return user;
}

function requireRole(user: UserRow, roles: string[]): Response | null {
  return roles.includes(user.role) ? null : errorJson('Role Anda tidak memiliki izin untuk aksi ini', 403);
}

async function requireTeacher(request: Request, env: Env): Promise<UserRow | Response> {
  const user = await requireUser(request, env);
  if (user instanceof Response) return user;
  if (!['guru', 'admin', 'super_admin'].includes(user.role)) return errorJson('Akses guru diperlukan', 403);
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

  // Per-request marker used to release a chunk lease when an unexpected
  // provider/database error occurs. It is deliberately local to this request;
  // worker isolates may handle many requests concurrently.
  let processingChunkId: string | null = null;

  try {
    if (/^\/api\/(world3d|mastery|duel|leaderboard|game-stats|activity|learning-events|rewards)(?:\/|$)/.test(path)) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (env.API_RATE_LIMITER) {
        const limited = await enforceApiRateLimit(env.API_RATE_LIMITER, 'ip:' + ip, 'ip');
        if (limited) return limited;
      }
    }

    if (path === '/api/health' && method === 'GET') {
      if (!env.DATABASE_URL) return json({ ok: false, database: 'not_configured' }, 503);
      await db(env).query('select 1');
      const quranAsrMode = env.QURAN_ASR_ENGINE_MODE === 'only' || env.QURAN_ASR_ENGINE_MODE === 'prefer' ? env.QURAN_ASR_ENGINE_MODE : 'disabled';
      const quranAsrConfigured = Boolean(env.QURAN_ASR_ENGINE_URL && env.QURAN_ASR_ENGINE_TOKEN && env.QURAN_ASR_ENGINE_MODEL);
      return json({
        ok: true,
        database: 'ok',
        storage: env.AUDIO_BUCKET ? 'cloudflare_r2' : 'not_configured',
        recitation: {
          generalAsr: env.GROQ_API_KEY ? 'configured' : 'not_configured',
          quranAsr: quranAsrConfigured ? 'configured' : 'not_configured',
          quranAsrMode,
          quranAsrActivation: quranAsrConfigured && quranAsrMode !== 'disabled' ? 'runtime_candidate_requires_benchmark' : 'disabled_until_configured',
          phoneticScoring: PHONETIC_SCORING_VALIDATED && env.PHONETIC_ENGINE_URL && env.PHONETIC_ENGINE_TOKEN ? 'configured' : 'not_scored',
          tashkeelScoring: 'not_scored',
        },
      });
    }

    if (path === '/api/world3d/presence') {
      const user = await requireUser(request, env, { recordLogin: false });
      if (user instanceof Response) return user;
      return handleWorldPresence(request, user, env.WORLD_PRESENCE, (sql, params) => db(env).query(sql, params));
    }

    if (path === '/api/pricing/plans' && method === 'GET') {
      const rows = await db(env).query(`select plan_key, price_idr, original_price_idr from subscription_plan_prices`) as PlanPriceRow[];
      return json({ plans: publishedPlans(rows) }, 200, { 'cache-control': 'no-store' });
    }

    if (path === '/api/auth/google/token' && method === 'POST') {
      const body = await readJson(request);
      const expectedClientId = env.GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID;
      let idToken = String(body.idToken || '').trim();
      const code = String(body.code || '').trim();
      const redirectUri = String(body.redirectUri || '').trim();

      if (!idToken && code) {
        if (!env.GOOGLE_CLIENT_SECRET) {
          return errorJson('GOOGLE_CLIENT_SECRET belum dikonfigurasi di Worker', 500);
        }
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: expectedClientId,
            client_secret: env.GOOGLE_CLIENT_SECRET,
            redirect_uri: redirectUri || `${new URL(request.url).origin}/`,
            grant_type: 'authorization_code',
          }).toString(),
        });
        const tokenPayload = (await tokenRes.json().catch(() => ({}))) as Record<string, any>;
        if (!tokenRes.ok || !tokenPayload.id_token) {
          return errorJson(
            `Penukaran kode Google gagal: ${tokenPayload.error_description || tokenPayload.error || tokenRes.status}`,
            401
          );
        }
        idToken = String(tokenPayload.id_token).trim();
      }

      if (!idToken) return errorJson('Token atau kode Google diperlukan', 400);

      const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
      if (!verifyRes.ok) return errorJson('Token Google tidak valid atau kedaluwarsa', 401);
      const info = (await verifyRes.json()) as Record<string, any>;
      if (info.aud !== expectedClientId) return errorJson('Client ID Google tidak cocok', 401);
      if (info.email_verified !== true && info.email_verified !== 'true') {
        return errorJson('Email Google belum terverifikasi', 401);
      }
      if (!info.email || !info.sub || Number(info.exp || 0) * 1000 <= Date.now()) {
        return errorJson('Sesi Google tidak valid', 401);
      }

      const email = String(info.email).trim().toLowerCase();
      const displayName = String(info.name || info.given_name || 'Pengguna Cahaya Tahfiz').trim().slice(0, 120);
      const requestIp = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() || null;
      const sql = db(env);

      const existing = (await sql.query(
        `select id, clerk_user_id, email, display_name, role, tier, is_suspended
         from users where lower(email) = lower($1) order by created_at asc limit 1`,
        [email]
      )) as UserRow[];

      let userRow: UserRow | undefined = existing[0];
      if (userRow) {
        if (userRow.is_suspended) return errorJson('Akun ditangguhkan', 403);
        const updated = (await sql.query(
          `update users set
             display_name = coalesce(nullif(display_name, ''), $2),
             last_seen_ip = coalesce($3, last_seen_ip),
             updated_at = now(), last_seen_at = now()
           where id = $1
           returning id, clerk_user_id, email, display_name, role, tier, is_suspended`,
          [userRow.id, displayName, requestIp]
        )) as UserRow[];
        userRow = updated[0] || userRow;
      } else {
        const googleKey = `google:${String(info.sub)}`;
        const inserted = (await sql.query(
          `insert into users (clerk_user_id, email, display_name, tier, last_seen_ip)
           values ($1, $2, $3, 'free', $4)
           on conflict (clerk_user_id) do update set
             email = coalesce(excluded.email, users.email),
             display_name = coalesce(nullif(users.display_name, ''), excluded.display_name),
             last_seen_ip = coalesce(excluded.last_seen_ip, users.last_seen_ip),
             updated_at = now(), last_seen_at = now()
           returning id, clerk_user_id, email, display_name, role, tier, is_suspended`,
          [googleKey, email, displayName, requestIp]
        )) as UserRow[];
        userRow = inserted[0];
      }

      if (!userRow) return errorJson('Gagal menyimpan akun Google', 500);
      const lowerEmail = String(userRow.email || email || '').toLowerCase();
      if (lowerEmail === 'wahyubudiprastowo@gmail.com' && (userRow.role !== 'super_admin' || userRow.tier !== 'pro')) {
        const promoted = (await sql.query(
          `update users set role = 'super_admin', tier = 'pro', updated_at = now()
            where id = $1 and is_suspended = false
            returning id, clerk_user_id, email, display_name, role, tier, is_suspended`,
          [userRow.id]
        )) as UserRow[];
        if (promoted[0]) userRow = promoted[0];
      } else if (lowerEmail === 'brightacademyindonesia@gmail.com' && !['admin', 'super_admin'].includes(userRow.role)) {
        const promoted = (await sql.query(
          `update users set role = 'admin', updated_at = now()
            where id = $1 and is_suspended = false
            returning id, clerk_user_id, email, display_name, role, tier, is_suspended`,
          [userRow.id]
        )) as UserRow[];
        if (promoted[0]) userRow = promoted[0];
      }
      const sessionToken = await signDirectSessionToken(
        { sub: userRow.clerk_user_id, email, name: userRow.display_name || displayName },
        env
      );
      if (!sessionToken) return errorJson('Konfigurasi sesi belum lengkap di server', 500);

      return json({
        sessionToken,
        user: {
          id: userRow.clerk_user_id,
          email: userRow.email || email,
          displayName: userRow.display_name || displayName,
          role: userRow.role,
          tier: userRow.tier,
        },
      });
    }

    if (path === '/api/me/sync' && method === 'POST') {
      const clerkId = await clerkUserId(request, env);
      if (!clerkId) return errorJson('Autentikasi Clerk diperlukan', 401);
      const body = await readJson(request);
      const sql = db(env);
      const requestIp = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() || null;
      const rows = await sql.query(
        `insert into users (clerk_user_id, email, display_name, phone, tier, last_seen_ip)
         values ($1, $2, $3, $4, 'free', $5)
         on conflict (clerk_user_id) do update set
           email = coalesce(excluded.email, users.email),
           display_name = coalesce(excluded.display_name, users.display_name),
           phone = coalesce(excluded.phone, users.phone),
           last_seen_ip = coalesce(excluded.last_seen_ip, users.last_seen_ip),
           updated_at = now(), last_seen_at = now()
         returning id, clerk_user_id, email, display_name, role, tier, is_suspended`,
        [clerkId, body.email || null, body.displayName || null, body.whatsapp || null, requestIp]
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
           where upper(code) = upper($1) or lower(custom_slug) = lower($1)
           on conflict (affiliate_id, user_id) where user_id is not null do update set status = 'registered_free', updated_at = now()`,
          [String(body.referralCode).trim(), rows[0].id]
        );
      }
      if (rows[0]?.email && env.RESEND_API_KEY) {
        await sql.query(
          `insert into transactional_email_log (user_id, email_type, recipient)
           values ($1, 'welcome', $2)
           on conflict (user_id, email_type) do update set recipient = excluded.recipient
           where transactional_email_log.sent_at is null`,
          [rows[0].id, rows[0].email]
        );
        const pendingWelcome = await sql.query(
          `select user_id, recipient from transactional_email_log
           where user_id = $1 and email_type = 'welcome' and sent_at is null limit 1`,
          [rows[0].id]
        ) as { user_id: string; recipient: string }[];
        const welcome = pendingWelcome[0];
        if (welcome?.recipient) {
          const appUrl = env.APP_URL || 'https://cahayatahfidz.brightacademy.sch.id';
          const displayName = rows[0].display_name || 'Wali Santri';
          const sent = await sendTransactionalEmail(env, {
            to: welcome.recipient,
            subject: 'Selamat datang di Cahaya Tahfiz — akun Free Anda aktif',
            text: `Assalamu'alaikum ${displayName},\n\nPendaftaran akun Cahaya Tahfiz berhasil. Akun Free Anda sudah aktif dan progres belajar dapat tersimpan di cloud.\n\nDengan PRO, keluarga mendapatkan akses 30 juz, semua Iqra, seluruh game edukatif, koreksi AI, dan laporan progres. Lihat manfaatnya: ${appUrl}\n\nJazakumullahu khairan.`,
            html: `<div style="font-family:Arial,sans-serif;line-height:1.65;color:#164c68;max-width:640px;margin:auto"><div style="padding:28px;border-radius:20px;background:linear-gradient(135deg,#e8f8ff,#fff8df)"><h1 style="margin:0 0 8px;color:#164c68">Selamat datang di Cahaya Tahfiz ✨</h1><p>Assalamu'alaikum <strong>${displayName}</strong>,</p><p>Pendaftaran akun Anda berhasil. Paket <strong>Free</strong> sudah aktif dan progres belajar dapat tersimpan di cloud.</p><div style="padding:16px;border-radius:14px;background:#fff;border:1px solid #c9e1ed"><strong>Dengan Cahaya Tahfiz PRO, keluarga mendapatkan:</strong><ul><li>Akses 30 juz dan seluruh Iqra</li><li>Semua game edukatif dan pet companion</li><li>Koreksi AI dan laporan progres santri</li><li>Dukungan multi-profil anak</li></ul></div><p style="margin:24px 0"><a href="${appUrl}" style="display:inline-block;padding:13px 20px;border-radius:12px;background:#f59e0b;color:#fff;text-decoration:none;font-weight:bold">Lihat manfaat PRO</a></p><p>Jazakumullahu khairan,<br/>Tim Cahaya Tahfiz</p></div></div>`,
          });
          if (sent) await sql.query(`update transactional_email_log set sent_at = now() where user_id = $1 and email_type = 'welcome'`, [rows[0].id]);
        }
      }
      return json({ user: rows[0] });
    }

    if (path === '/api/me' && method === 'GET') {
      const user = await requireUser(request, env, { recordLogin: true });
      return user instanceof Response ? user : json({ user });
    }

    if (path === '/api/me/entitlements' && method === 'GET') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const subscriptions = await db(env).query(
        `select plan_key, provider, starts_at, ends_at, status,
                (status = 'active' and (ends_at is null or ends_at > now())) as is_current
           from subscriptions
          where user_id = $1
          order by (status = 'active' and (ends_at is null or ends_at > now())) desc,
                   (ends_at is null) desc, ends_at desc nulls last, created_at desc
          limit 1`,
        [user.id]
      );
      return json({ tier: user.tier, source: 'neon.subscription_entitlement', features: entitlementsForTier(user.tier), subscription: subscriptions[0] || null });
    }

    if (path === '/api/push/public-key' && method === 'GET') {
      return env.VAPID_PUBLIC_KEY ? json({ publicKey: env.VAPID_PUBLIC_KEY }) : errorJson('Web Push belum dikonfigurasi', 503);
    }

    if (path === '/api/push/subscribe' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      const subscription = body.subscription || body;
      const endpoint = String(subscription.endpoint || '').trim();
      const p256dh = String(subscription.keys?.p256dh || '').trim();
      const auth = String(subscription.keys?.auth || '').trim();
      if (!isAllowedPushEndpoint(endpoint) || !p256dh || !auth || endpoint.length > 2000 || p256dh.length > 200 || auth.length > 200) return errorJson('Subscription Web Push tidak valid', 400);
      await db(env).query(`insert into push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, updated_at) values ($1,$2,$3,$4,$5,now()) on conflict (endpoint) do update set user_id=excluded.user_id, p256dh=excluded.p256dh, auth=excluded.auth, user_agent=excluded.user_agent, updated_at=now()`, [user.id, endpoint, p256dh, auth, request.headers.get('User-Agent')?.slice(0, 500) || null]);
      return json({ ok: true });
    }

    if (path === '/api/push/fcm-register' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      const token = String(body.token || '').trim();
      if (!token || token.length < 20 || token.length > 4096 || /\s/.test(token)) {
        return errorJson('Token FCM Android tidak valid', 400);
      }
      const endpoint = `fcm://${token}`;
      await db(env).query(
        `insert into push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, updated_at)
         values ($1, $2, 'fcm', 'android', $3, now())
         on conflict (endpoint) do update set user_id = excluded.user_id, user_agent = excluded.user_agent, updated_at = now()`,
        [user.id, endpoint, request.headers.get('User-Agent')?.slice(0, 500) || 'AndroidAPK']
      );
      return json({ ok: true });
    }

    if (path === '/api/push/unsubscribe' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      const endpoint = String(body.endpoint || '').trim();
      if (!endpoint) return errorJson('Endpoint subscription wajib diisi', 400);
      await db(env).query(`delete from push_subscriptions where user_id = $1 and endpoint = $2`, [user.id, endpoint]);
      return json({ ok: true });
    }

    if (path === '/api/children' && method === 'GET') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const children = await db(env).query(
        `select c.id, c.name, c.birth_year, c.learning_level,
                greatest(c.total_stars, coalesce((select sum(rl.stars_delta) from reward_ledger rl where rl.child_id = c.id), 0))::int as total_stars,
                greatest(c.total_xp, coalesce((select sum(rl.xp_delta) from reward_ledger rl where rl.child_id = c.id), 0))::int as total_xp,
                c.streak_days, c.created_at, c.updated_at
         from children c where c.user_id = $1 order by c.created_at asc`,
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
      const birthYear = body.birthYear == null || body.birthYear === '' ? null : Number(body.birthYear);
      if (!name || name.length > 120 || !['pemula', 'menengah', 'mahir'].includes(level)) return errorJson('Profil anak tidak valid', 400);
      if (birthYear !== null && (!Number.isInteger(birthYear) || birthYear < 1900 || birthYear > new Date().getFullYear() + 1)) return errorJson('Tahun lahir tidak valid', 400);
      const sql = db(env);
      const count = await sql.query('select count(*)::text as count from children where user_id = $1', [user.id]) as { count: string }[];
      const childCount = Number(count[0]?.count || 0);
      if (user.tier !== 'pro' && childCount >= 1) return errorJson('Akun Free hanya dapat memiliki 1 profil anak. Upgrade ke PRO untuk menambah profil.', 403);
      if (user.tier === 'pro' && childCount >= 5) return errorJson('Paket PRO mendukung maksimal 5 profil anak', 400);
      const rows = await sql.query(
        `insert into children (user_id, name, birth_year, learning_level) values ($1, $2, $3, $4)
         returning id, name, birth_year, learning_level, total_stars, total_xp, streak_days, created_at, updated_at`,
        [user.id, name, birthYear, level]
      );
      return json({ child: rows[0] }, 201);
    }

    const childMatch = path.match(/^\/api\/children\/([^/]+)$/);
    if (childMatch && method === 'PATCH') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const childId = uuidParamOrError(decodeURIComponent(childMatch[1]));
      if (childId instanceof Response) return childId;
      const body = await readJson(request);
      const name = body.name == null ? null : String(body.name).trim();
      if (name !== null && (!name || name.length > 120)) return errorJson('Nama profil anak tidak valid', 400);
      const learningLevel = body.learningLevel == null ? null : String(body.learningLevel).trim();
      if (learningLevel !== null && !['pemula', 'menengah', 'mahir'].includes(learningLevel)) return errorJson('Tingkat belajar tidak valid', 400);
      const birthYear = body.birthYear == null || body.birthYear === '' ? null : Number(body.birthYear);
      if (birthYear !== null && (!Number.isInteger(birthYear) || birthYear < 1900 || birthYear > new Date().getFullYear() + 1)) return errorJson('Tahun lahir tidak valid', 400);
      const rows = await db(env).query(
        `update children set name = coalesce($3, name), birth_year = coalesce($4, birth_year),
         learning_level = coalesce($5, learning_level), updated_at = now()
         where id = $1 and user_id = $2
         returning id, name, birth_year, learning_level, total_stars, total_xp, streak_days, created_at, updated_at`,
        [childId, user.id, name, birthYear, learningLevel]
      );
      return rows[0] ? json({ child: rows[0] }) : errorJson('Profil anak tidak ditemukan', 404);
    }

    if (path === '/api/progress' && method === 'GET') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const childId = String(url.searchParams.get('childId') || '').trim();
      if (!childId) return errorJson('childId wajib diisi', 400);
      const invalidChildId = uuidParamOrError(childId);
      if (invalidChildId instanceof Response) return invalidChildId;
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
      const childId = String(body.childId || '').trim();
      const featureKey = typeof body.featureKey === 'string' ? body.featureKey.trim() : '';
      const resourceKey = typeof body.resourceKey === 'string' ? body.resourceKey.trim() : '';
      if (!isUuid(childId) || !featureKey || featureKey.length > 120 || !resourceKey || resourceKey.length > 160 || !body.progress || typeof body.progress !== 'object' || Array.isArray(body.progress)) {
        return errorJson('Data progres tidak valid', 400);
      }
      const encodedProgress = JSON.stringify(body.progress);
      if (encodedProgress.length > 512 * 1024) return errorJson('Data progres terlalu besar', 413);
      const rows = await db(env).query(
        `insert into learning_progress (child_id, feature_key, resource_key, progress)
         select $1, $2, $3, $4::jsonb from children where id = $1 and user_id = $5
         on conflict (child_id, feature_key, resource_key) do update set progress = excluded.progress, updated_at = now()
         returning id, feature_key, resource_key, progress, updated_at`,
        [childId, featureKey, resourceKey, encodedProgress, user.id]
      );
      if (!rows[0]) return errorJson('Profil anak tidak ditemukan', 404);
      await db(env).query(
        `insert into learning_events (user_id, child_id, event_type, feature_key, resource_key, metadata)
         values ($1, $2, 'progress_update', $3, $4, $5::jsonb)`,
        [user.id, childId, featureKey, resourceKey, encodedProgress]
      );
      return json({ progress: rows[0] });
    }

    if (path === '/api/calendar' && method === 'GET') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const childId = String(url.searchParams.get('childId') || '').trim();
      if (!childId) return errorJson('childId wajib diisi', 400);
      const invalidChildId = uuidParamOrError(childId);
      if (invalidChildId instanceof Response) return invalidChildId;
      const rows = await db(env).query(
        `select cs.state, cs.version, cs.updated_at
         from calendar_states cs
         join children c on c.id = cs.child_id
         where cs.child_id = $1 and c.user_id = $2 limit 1`,
        [childId, user.id]
      ) as { state: Record<string, unknown>; version: number; updated_at: string }[];
      return json({ state: rows[0]?.state || null, version: Number(rows[0]?.version || 0), updatedAt: rows[0]?.updated_at || null });
    }

    if (path === '/api/calendar' && method === 'PUT') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      const childId = String(body.childId || '').trim();
      const version = Number(body.version ?? 0);
      const state = body.state;
      if (!isUuid(childId) || !Number.isInteger(version) || version < 0 || !state || typeof state !== 'object' || Array.isArray(state)) {
        return errorJson('Dokumen kalender tidak valid', 400);
      }
      const encodedState = JSON.stringify(state);
      if (encodedState.length > 1024 * 1024) return errorJson('Dokumen kalender terlalu besar', 413);
      const sql = db(env);
      const child = await sql.query('select id from children where id = $1 and user_id = $2 limit 1', [childId, user.id]);
      if (!child[0]) return errorJson('Profil anak tidak ditemukan', 404);
      const existing = await sql.query(
        `select state, version from calendar_states where child_id = $1 and user_id = $2 limit 1`,
        [childId, user.id]
      ) as { state: Record<string, unknown>; version: number }[];
      if (!existing[0]) {
        if (version !== 0) return errorJson('Versi kalender tidak cocok', 409);
        const inserted = await sql.query(
          `insert into calendar_states (user_id, child_id, state, version)
           values ($1, $2, $3::jsonb, 1)
           returning state, version, updated_at`,
          [user.id, childId, encodedState]
        );
        return json({ state: inserted[0].state, version: Number(inserted[0].version), updatedAt: inserted[0].updated_at }, 201);
      }
      if (Number(existing[0].version) !== version) {
        return json({ error: 'Kalender berubah di perangkat lain', state: existing[0].state, version: Number(existing[0].version) }, 409);
      }
      const updated = await sql.query(
        `update calendar_states set state = $3::jsonb, version = version + 1, updated_at = now()
         where child_id = $1 and user_id = $2 and version = $4
         returning state, version, updated_at`,
        [childId, user.id, encodedState, version]
      );
      if (!updated[0]) return errorJson('Kalender berubah di perangkat lain', 409);
      return json({ state: updated[0].state, version: Number(updated[0].version), updatedAt: updated[0].updated_at });
    }

    if (path === '/api/learning-events' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      const eventType = String(body.eventType || '').trim();
      const childId = String(body.childId || '').trim();
      const allowed = ['game_session', 'audio_recording', 'ai_correction', 'ayah_completed', 'practice_session'];
      if (!allowed.includes(eventType) || !isUuid(childId)) return errorJson('Event belajar tidak valid', 400);
      const valueNumeric = body.valueNumeric == null ? null : Number(body.valueNumeric);
      if (valueNumeric !== null && (!Number.isFinite(valueNumeric) || valueNumeric < 0 || valueNumeric > 100)) return errorJson('Nilai event belajar tidak valid', 400);
      const rows = await db(env).query(
        `insert into learning_events (user_id, child_id, event_type, feature_key, resource_key, value_numeric, metadata, event_key, source, status)
         select $1, $2, $3, $4, $5, $6, $7::jsonb, $8, 'client', 'observed' from children where id = $2 and user_id = $1
         on conflict (user_id, event_key) where event_key is not null
         do update set event_key = excluded.event_key
         returning id, event_type, created_at`,
        [user.id, childId, eventType, String(body.featureKey || '').slice(0, 120) || null, String(body.resourceKey || '').slice(0, 120) || null, valueNumeric, JSON.stringify(body.metadata || {}), String(body.eventKey || '').slice(0, 180) || null]
      );
      return rows[0] ? json({ event: rows[0] }, 201) : errorJson('Event belajar tidak dapat dicatat', 409);
    }

    if (path === '/api/rewards/claim' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      const childId = String(body.childId || '').trim();
      const eventType = String(body.eventType || '').trim();
      const referenceType = String(body.referenceType || '').trim().slice(0, 80) || null;
      const referenceId = String(body.referenceId || '').trim().slice(0, 180) || null;
      const rule = SERVER_REWARD_RULES[eventType];
      if (!isUuid(childId) || !rule || referenceType !== 'learning_event' || !referenceId) return errorJson('Klaim reward harus berasal dari event belajar server', 400);
      const description = String(body.description || '').slice(0, 240);
      const metadata = JSON.stringify(body.metadata || {});
      const sql = db(env);
      const child = await sql.query('select id from children where id = $1 and user_id = $2 limit 1', [childId, user.id]);
      if (!child[0]) return errorJson('Profil anak tidak ditemukan', 404);
      const sourceEvent = await sql.query(
        `select id, event_type, value_numeric, metadata
           from learning_events
          where id::text = $1 and child_id = $2 and user_id = $3
            and event_type = $4 and status = 'verified' limit 1`,
        [referenceId, childId, user.id, SERVER_REWARD_EVENT_TYPES[eventType]]
      );
      if (!sourceEvent[0]) return errorJson('Event belajar server tidak ditemukan atau tidak cocok', 409);
      const insertedRewards = await sql.query(
        `with daily as (
           select coalesce(sum(xp_delta), 0) as xp, coalesce(sum(stars_delta), 0) as stars
           from reward_ledger
           where child_id = $1 and event_type = $2 and created_at >= current_date
         )
         insert into reward_ledger
           (user_id, child_id, event_type, reference_type, reference_id, xp_delta, stars_delta, description, metadata)
         select $3, $1, $2, $4, $5,
           min($6, max(0, $7 - daily.xp)),
           min($8, max(0, $9 - daily.stars)),
           $10, $11
         from daily
         where not exists (
           select 1 from reward_ledger
           where child_id = $1 and reference_type = $4 and reference_id = $5
         )
         on conflict (child_id, reference_type, reference_id)
           where reference_type is not null and reference_id is not null
         do nothing
         returning id, xp_delta, stars_delta, event_type, created_at`,
        [childId, eventType, user.id, referenceType, referenceId, rule.xp, rule.dailyXp, rule.stars, rule.dailyStars, description, metadata]
      ) as any[];
      let rows: any[] = [];
      if (insertedRewards[0]) {
        const updatedChild = await sql.query(
          `update children set total_xp = total_xp + $2, total_stars = total_stars + $3, updated_at = now()
            where id = $1 returning total_xp, total_stars`,
          [childId, insertedRewards[0].xp_delta, insertedRewards[0].stars_delta]
        ) as any[];
        rows = [{ ...insertedRewards[0], total_xp: updatedChild[0]?.total_xp ?? 0, total_stars: updatedChild[0]?.total_stars ?? 0 }];
      }
      if (!rows[0]) {
        const existing = await sql.query(
          `select id, xp_delta, stars_delta, event_type, created_at from reward_ledger
           where child_id = $1 and reference_type = $2 and reference_id = $3 limit 1`,
          [childId, referenceType, referenceId]
        ) as any[];
        if (existing[0]) return json({ duplicate: true, reward: existing[0] });
        return json({ capped: true, reward: { xpDelta: 0, starsDelta: 0 } });
      }
      return json({ reward: { ...rows[0], xpDelta: rows[0].xp_delta, starsDelta: rows[0].stars_delta, totalXp: rows[0].total_xp, totalStars: rows[0].total_stars } }, 201);
    }

    if (path === '/api/ai-correction' && method === 'POST') {
      if (!USTADZ_AI_SCORING_ENABLED) return json({ code: 'AI_SCORING_COMING_SOON', error: USTADZ_AI_NOTICE, scoreStatus: 'not_scored' }, 503);
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      const childId = String(body.childId || '').trim();
      const recordingId = String(body.recordingId || '').trim();
      const targetArabicText = String(body.targetArabicText || '').trim();
      const surahNumber = Number(body.surahNumber);
      const ayahNumber = Number(body.ayahNumber);
      const durationSeconds = Math.max(0, Number(body.durationSeconds || 0));
      if (!isUuid(childId) || !targetArabicText || !Number.isInteger(surahNumber) || !Number.isInteger(ayahNumber)) {
        return errorJson('Data evaluasi tilawah tidak lengkap', 400);
      }
      if (user.tier !== 'pro') return errorJson('Evaluasi audio server tersedia untuk akun PRO.', 403);
      const sql = db(env);
      const child = await sql.query('select id from children where id = $1 and user_id = $2 limit 1', [childId, user.id]);
      if (!child[0]) return errorJson('Profil anak tidak ditemukan', 404);

      // Server AI is metered independently from local live markers. An ASR
      // observation is still billable even when it later needs teacher review.
      const quotaRows = await sql.query(
        `select (
            (select count(*) from learning_events
              where user_id = $1
                and event_type = 'ai_correction'
                and source = 'server_groq_alignment'
                and created_at >= current_date)
            +
            (select count(*) from tilawah_sessions
              where user_id = $1
                and created_at >= current_date)
          )::int as used_today`,
        [user.id]
      ) as Array<{ used_today: number }>;
      const usedToday = Number(quotaRows[0]?.used_today || 0);
      if (usedToday >= AI_DAILY_QUOTAS.pro) {
        return errorJson('Kuota observasi AI server PRO hari ini sudah habis. Coba lagi besok atau gunakan observasi lokal.', 429);
      }

      const clientTranscript = String(body.spokenTranscript || '').trim().slice(0, 10000);
      let transcript = '';
      let asr: { transcript: string | null; provider: string; status: 'completed' | 'unavailable' | 'failed' } = { transcript: null, provider: 'none', status: 'unavailable' };
      const audioBase64 = String(body.audioBase64 || '');
      if (!transcript && audioBase64 && env.GROQ_API_KEY) {
        const payload = audioBase64Payload(audioBase64);
        if (payload) {
          const binary = Uint8Array.from(atob(payload), (char) => char.charCodeAt(0));
          if (binary.byteLength > 12 * 1024 * 1024) return errorJson('Audio terlalu besar', 413);
          asr = await transcribeArabicChunk(env, binary, String(body.mimeType || 'audio/webm'));
          transcript = asr.transcript || '';
        }
      }
      // Browser transcript is a live guide, never a replacement for failed server ASR.
      const observedTranscript = transcript;
      const evaluated = observedTranscript
        ? serverRecitationEvaluation(targetArabicText, observedTranscript, durationSeconds)
        : { overallScore: 0, accuracyScore: 0, tajwidScore: null, makhrajScore: null, scoringStatus: 'not_scored', scoreStatus: 'not_scored', fluencyScore: 0, isPassed: false, grade: 'perlu_ulang', missingWords: [], extraWords: [], wordCoverageScore: 0, timingScore: 0, referenceDurationSeconds: 0 };
      const asrCompleted = Boolean(transcript && asr.status === 'completed');
      // ASR completion proves only that a transcript was obtained. It is not
      // an official recitation pass and must not create mastery or rewards.
      const verified = false;
      if (!asrCompleted) {
        evaluated.isPassed = false;
        evaluated.grade = 'perlu_ulang';
      }
      const numericObservationScore = evaluated.scoreStatus === 'observed' && evaluated.scoringStatus !== 'not_scored'
        ? evaluated.overallScore
        : null;
      const eventKey = `server:ai:${recordingId || `${childId}:${surahNumber}:${ayahNumber}`}`;
      const eventRows = await sql.query(
        `insert into learning_events
          (user_id, child_id, event_type, feature_key, resource_key, value_numeric, metadata, event_key, source, status, verified_at, verified_by)
         values ($1,$2,'ai_correction','hafalan',$3,$4,$5::jsonb,$6,'server_groq_alignment',$7,case when $7 = 'verified' then now() else null end,'worker')
         on conflict (user_id, event_key) where event_key is not null
         do update set value_numeric = excluded.value_numeric, metadata = excluded.metadata, source = excluded.source, status = excluded.status, verified_at = excluded.verified_at, verified_by = excluded.verified_by
         returning id`,
        [user.id, childId, recordingId || `${surahNumber}:${ayahNumber}`, numericObservationScore, JSON.stringify({ surahNumber, ayahNumber, transcript: observedTranscript || null, asrTranscript: transcript || null, asrProvider: asr.provider, wordCoverageScore: evaluated.wordCoverageScore, missingWords: evaluated.missingWords, extraWords: evaluated.extraWords, scoringStatus: evaluated.scoringStatus, scoreStatus: evaluated.scoreStatus, requiresHumanReview: true }), eventKey, 'observed']
      ) as { id: string }[];
      const eventId = eventRows[0]?.id;
      if (recordingId) {
        await sql.query(
          `update recordings set score = $2, transcript = $3, evaluation_status = $4, evaluation_metadata = $5::jsonb
           where (id::text = $1 or object_key = $7) and child_id = $6 and user_id = $8`,
          [recordingId, numericObservationScore, observedTranscript || null, 'observed', JSON.stringify({ eventId, asrProvider: asr.provider, wordCoverageScore: evaluated.wordCoverageScore, timingScore: evaluated.timingScore, scoringStatus: evaluated.scoringStatus, scoreStatus: evaluated.scoreStatus, serverVerified: false, asrCompleted, requiresHumanReview: true }), childId, `recordings/${user.id}/${recordingId}`, user.id]
        );
      }
      if (verified) {
        const completedEvent = evaluated.isPassed ? await sql.query(
          `insert into learning_events (user_id, child_id, event_type, feature_key, resource_key, value_numeric, metadata, event_key, source, status, verified_at, verified_by)
           values ($1,$2,'ayah_completed','hafalan',$3,$4,$5::jsonb,$6,'server_groq_alignment','verified',now(),'worker')
           on conflict (user_id, event_key) where event_key is not null do update set value_numeric = excluded.value_numeric
           returning id`,
          [user.id, childId, `${surahNumber}:${ayahNumber}`, evaluated.overallScore, JSON.stringify({ sourceEventId: eventId, surahNumber, ayahNumber }), `server:ayah:${childId}:${surahNumber}:${ayahNumber}`]
        ) as { id: string }[] : [];
        const sourceId = completedEvent[0]?.id || eventId;
        if (sourceId) {
          await sql.query(
            `insert into mastery_states (child_id, node_id, state, version)
             values ($1,$2,$3,1)
             on conflict (child_id,node_id) do update set
               state = json_set(
                 json_set(
                   coalesce(mastery_states.state, '{}'),
                   '$.mastery', max(coalesce(cast(nullif(json_extract(mastery_states.state, '$.mastery'), '') as real), 0), $4)
                 ),
                 '$.highestScore', max(coalesce(cast(nullif(json_extract(mastery_states.state, '$.highestScore'), '') as real), 0), $4)
               ),
               version = mastery_states.version + 1, updated_at = now()`,
            [childId, `ayah:${surahNumber}:${ayahNumber}`, JSON.stringify({ nodeId: `ayah:${surahNumber}:${ayahNumber}`, mastery: evaluated.overallScore, highestScore: evaluated.overallScore, status: evaluated.isPassed ? 'mastered' : 'in_progress', timesPracticed: 1, lastPracticedAt: new Date().toISOString().slice(0, 10), sourceEventId: sourceId }), evaluated.overallScore]
          );
          await sql.query(
            `with daily as (
               select coalesce(sum(xp_delta), 0)::int as xp, coalesce(sum(stars_delta), 0)::int as stars
               from reward_ledger where child_id = $1 and event_type = 'PRACTICE_AYAH' and created_at >= current_date
             )
             insert into reward_ledger (user_id, child_id, event_type, reference_type, reference_id, xp_delta, stars_delta, description, metadata)
             select $2, $1, 'PRACTICE_AYAH', 'learning_event', $3,
                    least(10, greatest(0, 150 - daily.xp)), least(2, greatest(0, 25 - daily.stars)),
                    $4, $5::jsonb
             from daily
             where not exists (select 1 from reward_ledger where child_id = $1 and reference_type = 'learning_event' and reference_id = $3)
             on conflict (child_id, reference_type, reference_id) where reference_type is not null and reference_id is not null do nothing`,
            [childId, user.id, sourceId, `Evaluasi hafalan terverifikasi: ${surahNumber}:${ayahNumber}`, JSON.stringify({ sourceEventId: sourceId, source: 'server_groq_alignment' })]
          );
        }
      }
      // A missing ASR result is a completed, non-passing evaluation state. Do
      // not return 4xx here: the client must not fall back to a synthetic
      // evaluator and accidentally mark an unverified recitation as passed.
      const feedback = !observedTranscript
        ? 'Belum dapat dinilai karena transkrip bacaan belum tersedia. Ini bukan berarti bacaan salah. Coba rekam ulang atau minta guru meninjau rekaman.'
        : `Kecocokan teks teramati ${evaluated.wordCoverageScore}%. Sumber transkrip: ${asrCompleted ? 'ASR server' : 'browser'}. Ini bukan nilai pelafalan atau kelulusan. Tajwid dan makhraj belum dinilai; perlu review guru.`;
      return json({ ...evaluated, feedback, tajwidNotes: [], isPassed: false, transcript: observedTranscript || null, modelUsed: asrCompleted ? 'groq-whisper-server-observation' : 'server-verification-required', evaluatedAt: new Date().toISOString(), eventId, asr, requiresHumanReview: true }, 200);
    }

    if (path === '/api/mastery' && method === 'GET') {
      const user = await requireUser(request, env, { recordLogin: false });
      if (user instanceof Response) return user;
      const childId = String(url.searchParams.get('childId') || '').trim();
      if (childId && !isUuid(childId)) return errorJson('ID profil anak tidak valid', 400);
      if (!childId) return errorJson('childId wajib diisi', 400);
      const states = await db(env).query(
        `select ms.node_id, ms.state, ms.version, ms.updated_at
         from mastery_states ms join children c on c.id = ms.child_id
         where ms.child_id = $1 and c.user_id = $2 order by ms.updated_at desc`,
        [childId, user.id]
      );
      return json({ states });
    }

    if (path === '/api/mastery' && method === 'PUT') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const input = validateMasteryInput(await readLearningBody(request));
      const result = await applyVerifiedMastery(db(env), user.id, input, SERVER_REWARD_RULES.COMPLETE_SESSION);
      return json(result.payload, result.status);
    }

    if (path === '/api/leaderboard' && method === 'GET') {
      const user = await requireUser(request, env, { recordLogin: false });
      if (user instanceof Response) return user;
      const childId = String(url.searchParams.get('childId') || '').trim();
      if (childId && !isUuid(childId)) return errorJson('ID profil anak tidak valid', 400);
      const rows = await db(env).query(
        `with balances as (
           select c.id, c.name, c.streak_days, coalesce(sum(rl.xp_delta),0)::int as total_xp, coalesce(sum(rl.stars_delta),0)::int as total_stars
           from children c left join reward_ledger rl on rl.child_id = c.id
           where c.user_id is not null group by c.id, c.name, c.streak_days
         ), ranked as (
           select balances.*, row_number() over (order by total_xp desc, total_stars desc, id asc) as rank
           from balances
         ) select id, name, total_xp, total_stars, streak_days, rank,
           (id = $1::uuid) as is_current_player from ranked order by rank limit 100`,
        [childId || null]
      );
      return json({ leaderboard: rows });
    }

    if (path === '/api/activity' && method === 'GET') {
      const user = await requireUser(request, env, { recordLogin: false });
      if (user instanceof Response) return user;
      const rows = await db(env).query(
        `select le.id, le.child_id, c.name as child_name, le.event_type, le.feature_key, le.resource_key,
           le.value_numeric, le.created_at
         from learning_events le join children c on c.id = le.child_id
         where le.user_id = $1 and c.user_id = $1 and le.status = 'verified'
           and le.created_at >= now() - interval '30 days'
         order by le.created_at desc limit 100`, [user.id]
      );
      return json({ activities: rows });
    }

    if (path === '/api/duel/matches' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = validateDuelInput(await readLearningBody(request));
      const { childId, clientEventKey, outcome, category, opponentName, roomCode, selfScore, opponentScore, pointsAwarded } = body;
      const sql = db(env);
      const child = await sql.query('select id from children where id = $1 and user_id = $2 limit 1', [childId, user.id]);
      if (!child[0]) return errorJson('Profil anak tidak ditemukan', 404);
      const rows = await sql.query(
        `insert into duel_matches
          (user_id, child_id, opponent_name, room_code, category, outcome, self_score, opponent_score, points_awarded, source, client_event_key, metadata, started_at, finished_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14)
         on conflict (user_id, client_event_key) do nothing
         returning id, child_id, outcome, self_score, opponent_score, points_awarded, category, finished_at`,
        [user.id, childId, opponentName, roomCode, category, outcome, selfScore, opponentScore, pointsAwarded, body.source, clientEventKey, body.metadata, body.startedAt, body.finishedAt]
      );
      if (!rows[0]) {
        const existing = await sql.query('select id, child_id, outcome, self_score, opponent_score, points_awarded, category, finished_at from duel_matches where user_id = $1 and client_event_key = $2 limit 1', [user.id, clientEventKey]);
        return json({ duplicate: true, match: existing[0] || null });
      }
      return json({ match: rows[0] }, 201);
    }

    if (path === '/api/duel/matches' && method === 'GET') {
      const user = await requireUser(request, env, { recordLogin: false });
      if (user instanceof Response) return user;
      const childId = String(url.searchParams.get('childId') || '').trim();
      if (childId && !isUuid(childId)) return errorJson('ID profil anak tidak valid', 400);
      const sql = db(env);
      const rows = await sql.query(
        `select dm.id, dm.child_id, dm.opponent_name, dm.category, dm.outcome, dm.self_score, dm.opponent_score, dm.points_awarded, dm.finished_at
           from duel_matches dm join children c on c.id = dm.child_id
          where c.user_id = $1 and ($2 = '' or dm.child_id::text = $2)
          order by dm.finished_at desc limit 100`,
        [user.id, childId]
      );
      return json({ matches: rows });
    }

    if (path === '/api/game-stats' && method === 'GET') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const childId = String(url.searchParams.get('childId') || '').trim();
      if (childId && !isUuid(childId)) return errorJson('ID profil anak tidak valid', 400);
      const sql = db(env);
      const rows = await sql.query(
        `select count(*) filter (where dm.validation_status = 'verified')::int as matches_total,
                count(*) filter (where outcome = 'win' and dm.validation_status = 'verified')::int as matches_won,
                count(*) filter (where outcome = 'loss' and dm.validation_status = 'verified')::int as matches_lost,
                count(*) filter (where outcome = 'draw' and dm.validation_status = 'verified')::int as matches_draw,
                coalesce(sum(points_awarded) filter (where dm.validation_status = 'verified'), 0)::int as duel_score,
                coalesce(sum(case when outcome = 'win' and dm.validation_status = 'verified' then 1 else 0 end), 0)::int as win_count
           from duel_matches dm join children c on c.id = dm.child_id
          where c.user_id = $1 and ($2 = '' or dm.child_id::text = $2)`,
        [user.id, childId]
      );
      return json({ stats: rows[0] || { matches_total: 0, matches_won: 0, matches_lost: 0, matches_draw: 0, duel_score: 0, win_count: 0 } });
    }

    if (path === '/api/tilawah/sequence-observations' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      const childId = String(body.childId || '').trim();
      const eventType = String(body.eventType || '').trim();
      const surahNumber = Number(body.surahNumber);
      const pageNumber = body.pageNumber == null ? null : Number(body.pageNumber);
      const expectedAyah = body.expectedAyah == null ? null : Number(body.expectedAyah);
      const observedAyah = body.observedAyah == null ? null : Number(body.observedAyah);
      const confidence = body.confidence == null ? null : Number(body.confidence);
      const skippedAyahCount = body.skippedAyahCount == null ? 0 : Number(body.skippedAyahCount);
      const allowed = ['skip_ayah', 'wrong_ayah', 'word_mismatch', 'page_mismatch', 'backward_reading', 'low_confidence', 'out_of_order_word'];
      if (!isUuid(childId) || !allowed.includes(eventType) || !Number.isInteger(surahNumber) || !Number.isFinite(skippedAyahCount) || skippedAyahCount < 0 || (confidence !== null && (!Number.isFinite(confidence) || confidence < 0 || confidence > 1))) return errorJson('Observasi sequence tidak valid', 400);
      const child = await db(env).query('select id from children where id = $1 and user_id = $2 limit 1', [childId, user.id]);
      if (!child[0]) return errorJson('Profil anak tidak ditemukan', 404);
      const rows = await db(env).query(
        `insert into tilawah_sequence_observations (user_id, child_id, surah_number, page_number, expected_ayah, observed_ayah, event_type, confidence, skipped_ayah_count, source, metadata)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb) returning id, event_type, created_at`,
        [user.id, childId, surahNumber, pageNumber, expectedAyah, observedAyah, eventType, confidence, Math.floor(skippedAyahCount), String(body.source || 'observation').slice(0, 40), JSON.stringify(body.metadata || {})]
      );
      return json({ observation: rows[0] }, 201);
    }

    if (path === '/api/tilawah/sequence-observations' && method === 'GET') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const childId = String(url.searchParams.get('childId') || '').trim();
      if (childId && !isUuid(childId)) return errorJson('ID profil anak tidak valid', 400);
      const rows = await db(env).query(
        `select o.id, o.child_id, o.surah_number, o.page_number, o.expected_ayah, o.observed_ayah, o.event_type, o.confidence, o.skipped_ayah_count, o.metadata, o.created_at
           from tilawah_sequence_observations o join children c on c.id = o.child_id
          where c.user_id = $1 and ($2 = '' or o.child_id::text = $2)
          order by o.created_at desc limit 100`,
        [user.id, childId]
      );
      return json({ observations: rows });
    }

    if (path === '/api/tilawah/sessions' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      if (user.tier !== 'pro') return errorJson('Sesi audio Tilawah dan Setor Hafalan tersedia untuk akun PRO.', 403);
      const body = await readJson(request);
      const childId = String(body.childId || '').trim();
      const module = String(body.module || '').trim();
      const surahNumber = Number(body.surahNumber);
      const startAyah = Number(body.startAyah || body.ayahNumber);
      const endAyah = body.endAyah == null ? null : Number(body.endAyah);
      const surahAyahCount = SURAHS_METADATA.find((surah) => surah.number === surahNumber)?.ayahCount || 0;
      if (!isUuid(childId) || !['tilawah', 'hafalan'].includes(module) || !surahAyahCount || !Number.isInteger(startAyah) || startAyah < 1 || startAyah > surahAyahCount || (endAyah !== null && (!Number.isInteger(endAyah) || endAyah < startAyah || endAyah > surahAyahCount))) {
        return errorJson('Parameter sesi tilawah tidak valid', 400);
      }
      const child = await db(env).query(`select id, tilawah_recording_enabled from children where id = $1 and user_id = $2 limit 1`, [childId, user.id]);
      if (!child[0]) return errorJson('Profil anak tidak ditemukan', 404);
      if (module === 'tilawah' && child[0].tilawah_recording_enabled !== true) return errorJson('Rekaman Coach Tilawah belum diaktifkan orang tua untuk profil ini.', 403);
      const sessionQuotaRows = await db(env).query(
        `select (
            (select count(*) from learning_events
              where user_id = $1
                and event_type = 'ai_correction'
                and source = 'server_groq_alignment'
                and created_at >= current_date)
            +
            (select count(*) from tilawah_sessions
              where user_id = $1
                and created_at >= current_date)
          )::int as used_today`,
        [user.id]
      ) as Array<{ used_today: number }>;
      const sessionsUsedToday = Number(sessionQuotaRows[0]?.used_today || 0);
      if (sessionsUsedToday >= AI_DAILY_QUOTAS.pro) {
        return errorJson('Kuota AI server PRO hari ini sudah habis. Coba lagi besok.', 429);
      }
      const rows = await db(env).query(
        `insert into tilawah_sessions (user_id, child_id, module, surah_number, start_ayah, end_ayah, source, metadata, review_mode)
         values ($1,$2,$3,$4,$5,$6,$7,$8,'family_observation')
         returning id, child_id, module, surah_number, start_ayah, end_ayah, status, created_at`,
        [user.id, childId, module, surahNumber, startAyah, endAyah, String(body.source || 'browser_recorder').slice(0, 40), JSON.stringify(body.metadata || {})]
      );
      return json({ session: rows[0] }, 201);
    }

    const parentRecordingMatch = path.match(/^\/api\/parent\/children\/([^/]+)\/tilawah-recording$/);
    if (parentRecordingMatch && (method === 'GET' || method === 'PUT')) {
      const parent = await requireUser(request, env);
      if (parent instanceof Response) return parent;
      const childId = decodeURIComponent(parentRecordingMatch[1]);
      if (!isUuid(childId)) return errorJson('ID profil anak tidak valid', 400);
      if (method === 'GET') {
        const rows = await db(env).query(`select id, tilawah_recording_enabled from children where id=$1 and user_id=$2 limit 1`, [childId, parent.id]);
        if (!rows[0]) return errorJson('Profil anak tidak ditemukan', 404);
        return json({ childId, enabled: rows[0].tilawah_recording_enabled === true });
      }
      const body = await readJson(request);
      if (typeof body.enabled !== 'boolean') return errorJson('Nilai enabled harus boolean.', 400);
      const rows = await db(env).query(
        `update children set tilawah_recording_enabled=$3, updated_at=now() where id=$1 and user_id=$2 returning id, tilawah_recording_enabled`,
        [childId, parent.id, body.enabled]
      );
      if (!rows[0]) return errorJson('Profil anak tidak ditemukan', 404);
      return json({ childId, enabled: rows[0].tilawah_recording_enabled === true });
    }

    const tilawahSessionMatch = path.match(/^\/api\/tilawah\/sessions\/([^/]+)$/);
    if (tilawahSessionMatch && method === 'GET') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const sessionId = decodeURIComponent(tilawahSessionMatch[1]);
      if (!isUuid(sessionId)) return errorJson('ID sesi tilawah tidak valid', 400);
      const sessions = await db(env).query(
        `select s.id, s.child_id, s.module, s.surah_number, s.start_ayah, s.end_ayah, s.status,
                s.review_status, s.human_review_status, s.audio_retention_state, s.audio_purged_at,
                s.human_reviewer_user_id, s.human_score, s.human_notes,
                s.human_reviewed_at, s.last_global_word, s.last_observed_ayah, s.metadata, s.created_at, s.updated_at, s.completed_at
           from tilawah_sessions s
          where s.id = $1 and (s.user_id = $2 or (s.review_mode in ('private_coaching','legacy_review') and exists (select 1 from teacher_child_assignments a where a.teacher_user_id = $2 and a.child_id = s.child_id)) or $3 in ('admin','super_admin')) limit 1`,
        [sessionId, user.id, user.role]
      );
      if (!sessions[0]) return errorJson('Sesi tilawah tidak ditemukan', 404);
      const [chunks, observations] = await Promise.all([
        db(env).query(
          `select id, chunk_index, object_key, mime_type, byte_size, storage_provider, transcript, confidence,
                  sequence_status, state, alignment_state, matched_ayah, global_start_word, global_end_word,
                  alignment_confidence, processing_status, processing_attempts, last_processing_error, updated_at, created_at
             from tilawah_audio_chunks where session_id = $1 order by chunk_index asc`,
          [sessionId]
        ),
        db(env).query(
          `select id, page_number, expected_ayah, observed_ayah, event_type, confidence, skipped_ayah_count, metadata, created_at
             from tilawah_sequence_observations where user_id = $1 and metadata->>'sessionId' = $2 order by created_at asc`,
          [user.id, sessionId]
        ),
      ]);
      return json({ session: sessions[0], chunks, observations, source: 'neon_server_alignment' });
    }

    const tilawahAudioMatch = path.match(/^\/api\/tilawah\/sessions\/([^/]+)\/chunks\/(\d+)\/audio$/);
    if (tilawahAudioMatch && method === 'GET') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      if (!env.AUDIO_BUCKET) return errorJson('Penyimpanan audio server belum dikonfigurasi', 503);
      const sessionId = decodeURIComponent(tilawahAudioMatch[1]);
      if (!isUuid(sessionId)) return errorJson('ID sesi tilawah tidak valid', 400);
      const chunkIndex = Number(tilawahAudioMatch[2]);
      const rows = await db(env).query(
        `select c.object_key, c.mime_type, s.audio_retention_state,
                (s.created_at < now() - interval '3 days'
                  or (s.human_review_status in ('approved','needs_revision')
                    and s.human_reviewed_at < now() - interval '24 hours')) as access_expired
           from tilawah_audio_chunks c join tilawah_sessions s on s.id = c.session_id
          where c.session_id = $1 and c.chunk_index = $2 and (s.user_id = $3 or (s.review_mode in ('private_coaching','legacy_review') and exists (select 1 from teacher_child_assignments a where a.teacher_user_id = $3 and a.child_id = s.child_id)) or $4 in ('admin','super_admin')) limit 1`,
        [sessionId, chunkIndex, user.id, user.role]
      );
      if (rows[0] && (rows[0].audio_retention_state !== 'active' || rows[0].access_expired)) return errorJson('Masa simpan audio sesi sudah berakhir.', 410);
      if (!rows[0]?.object_key) return errorJson('Chunk audio tidak ditemukan', 404);
      const object = await env.AUDIO_BUCKET.get(rows[0].object_key);
      if (!object?.body) return errorJson('Berkas audio belum tersedia', 404);
      return new Response(object.body, { headers: { 'content-type': rows[0].mime_type, 'cache-control': 'private, no-store' } });
    }

    const tilawahReviewMatch = path.match(/^\/api\/tilawah\/sessions\/([^/]+)\/review$/);
    if (tilawahReviewMatch && method === 'POST') {
      const user = await requireTeacher(request, env);
      if (user instanceof Response) return user;
      const sessionId = decodeURIComponent(tilawahReviewMatch[1]);
      if (!isUuid(sessionId)) return errorJson('ID sesi tilawah tidak valid', 400);
      const body = await readJson(request);
      const status = String(body.status || 'needs_revision');
      const score = body.score == null || body.score === '' ? null : Number(body.score);
      const notes = String(body.notes || '').trim().slice(0, 3000);
      if (!['approved', 'needs_revision'].includes(status) || (score !== null && (!Number.isInteger(score) || score < 0 || score > 100)) || (status === 'approved' && score === null) || !notes) return errorJson('Status, nilai, dan catatan review tidak valid', 400);
      if (!(await hasPlayableTilawahAudio(env, sessionId))) return errorJson('Audio sesi tidak tersedia di R2; review belum bisa disahkan.', 409);
      const rows = await db(env).query(
        `update tilawah_sessions set human_review_status = $3, human_reviewer_user_id = $2, human_score = $4, human_notes = $5, human_reviewed_at = now(), updated_at = now()
          where id = $1 and status = 'completed' and review_mode = 'private_coaching' and review_status in ('ready_for_review','rejected')
            and audio_retention_state = 'active' and created_at >= now() - interval '3 days'
            and (exists (select 1 from teacher_child_assignments a where a.teacher_user_id = $2 and a.child_id = tilawah_sessions.child_id) or $6 in ('admin','super_admin'))
            and exists (select 1 from tilawah_audio_chunks c where c.session_id = tilawah_sessions.id and c.object_key is not null)
          returning id, child_id, user_id, module, surah_number, start_ayah, human_review_status, human_reviewer_user_id, human_score, human_notes, human_reviewed_at`,
        [sessionId, user.id, status, score, notes, user.role]
      );
      if (!rows[0]) return errorJson('Sesi tidak ditemukan atau Anda tidak ditugaskan sebagai reviewer', 404);
      await db(env).query(
        `update tilawah_sessions set review_status = case when $2 = 'approved' then 'finalized' else 'rejected' end, updated_at = now() where id = $1`,
        [sessionId, status]
      );
      try {
        const nextDays = status === 'needs_revision' ? 1 : (score ?? 0) >= 85 ? 14 : (score ?? 0) >= 70 ? 7 : 3;
        const nextDueAt = new Date(Date.now() + nextDays * 86400000).toISOString();
        await db(env).query(
          `update tilawah_adaptive_review_schedule
            set interval_days = $5,
                due_at = $6,
                review_status = $2, last_reviewed_at = now(),
                metadata = json_patch(coalesce(metadata, '{}'), json_object('reviewerUserId', $4, 'reviewScore', $3, 'reviewAdjustedAt', now())),
                version = version + 1, updated_at = now()
            where source_session_id = $1`,
          [sessionId, status, score == null ? 0 : score, user.id, nextDays, nextDueAt],
        );
      } catch (error) {
        if (!isMissingAdaptiveReviewSchedule(error)) throw error;
        console.warn('[Tilawah adaptive schedule unavailable during review]', error);
      }
      await db(env).query(
        `update tilawah_audio_chunks
            set state = case when $2 = 'approved' and alignment_confidence is not null then 'finalized' else 'rejected' end,
                processing_status = case when $2 = 'approved' and alignment_confidence is not null then 'finalized' else 'reviewed' end,
                updated_at = now()
          where session_id = $1 and processing_status = 'observed'`,
        [sessionId, status]
      );
      let learningEvent = null;
      let reward = null;
      if (status === 'approved' && score !== null) {
        const eventRows = await db(env).query(
          `insert into learning_events
             (user_id, child_id, event_type, feature_key, resource_key, value_numeric, metadata, event_key, source, status, verified_at, verified_by)
           values ($1,$2,'tilawah_review','tilawah',$3,$4,$5::jsonb,$6,'human_review','verified',now(),$7)
           on conflict (user_id, event_key) where event_key is not null
           do update set value_numeric = excluded.value_numeric, metadata = excluded.metadata, status = 'verified', verified_at = now(), verified_by = excluded.verified_by
           returning id, value_numeric`,
          [rows[0].user_id, rows[0].child_id, `${rows[0].surah_number}:${rows[0].start_ayah}`, score, JSON.stringify({ sessionId, module: rows[0].module, reviewerUserId: user.id, notes }), `server:tilawah-review:${sessionId}`, user.id]
        ) as { id: string; value_numeric: number }[];
        learningEvent = eventRows[0] || null;
        if (learningEvent) {
          // Build a child voice profile only from human-approved sessions.
          // The profile adjusts acceptance thresholds slightly; it never
          // changes raw ASR confidence or creates learning rewards itself.
          await db(env).query(
            `with reviewed as (
               select count(distinct s.id)::int as sample_count,
                      avg(c.alignment_confidence) filter (where c.alignment_confidence is not null)::numeric as avg_confidence,
                      avg((c.metadata->'audioQuality'->>'signalLevel')::numeric) filter (where c.metadata->'audioQuality'->>'signalLevel' is not null)::numeric as avg_signal_level,
                      avg((c.metadata->'audioQuality'->>'silenceRatio')::numeric) filter (where c.metadata->'audioQuality'->>'silenceRatio' is not null)::numeric as avg_silence_ratio,
                      avg((c.metadata->'audioQuality'->>'clippingRatio')::numeric) filter (where c.metadata->'audioQuality'->>'clippingRatio' is not null)::numeric as avg_clipping_ratio,
                      max(s.human_reviewed_at) as last_reviewed_at
                 from tilawah_sessions s
                 left join tilawah_audio_chunks c on c.session_id = s.id
                where s.child_id = $1 and s.human_review_status = 'approved'
             ), profile_values as (
               select *, greatest(-0.08, least(0.08, (($2::numeric / 100) - coalesce(avg_confidence, $2::numeric / 100)) * 0.25)) as new_bias
                 from reviewed
             )
             insert into tilawah_voice_profiles (child_id, status, sample_count, confidence_bias, avg_signal_level, avg_silence_ratio, avg_clipping_ratio, last_reviewed_at, updated_at)
             select $1, case when sample_count >= 3 then 'active' else 'collecting' end, sample_count, new_bias, avg_signal_level, avg_silence_ratio, avg_clipping_ratio, last_reviewed_at, now()
               from profile_values where 1=1
             on conflict (child_id) do update set status=excluded.status, sample_count=excluded.sample_count, confidence_bias=excluded.confidence_bias,
               avg_signal_level=excluded.avg_signal_level, avg_silence_ratio=excluded.avg_silence_ratio, avg_clipping_ratio=excluded.avg_clipping_ratio,
               last_reviewed_at=excluded.last_reviewed_at, updated_at=now(), calibration_version=tilawah_voice_profiles.calibration_version + 1`,
            [rows[0].child_id, score]
          );
          await db(env).query(
            `insert into mastery_states (child_id, node_id, state, version)
             values ($1,$2,$3,1)
             on conflict (child_id,node_id) do update set
               state = json_set(
                 json_set(
                   json_set(
                     coalesce(mastery_states.state, '{}'),
                     '$.mastery', max(coalesce(cast(nullif(json_extract(mastery_states.state, '$.mastery'), '') as real), 0), $4)
                   ),
                   '$.highestScore', max(coalesce(cast(nullif(json_extract(mastery_states.state, '$.highestScore'), '') as real), 0), $4)
                 ),
                 '$.lastHumanReviewEventId', $5
               ),
               version = mastery_states.version + 1, updated_at = now()`,
            [rows[0].child_id, `ayah:${rows[0].surah_number}:${rows[0].start_ayah}`, JSON.stringify({ nodeId: `ayah:${rows[0].surah_number}:${rows[0].start_ayah}`, mastery: score, highestScore: score, status: score >= 70 ? 'mastered' : 'in_progress', timesPracticed: 1, lastPracticedAt: new Date().toISOString().slice(0, 10), sourceEventId: learningEvent.id, source: 'human_review' }), score, learningEvent.id]
          );
          if (score >= 70) {
            const rewardRows = await db(env).query(
              `insert into reward_ledger (user_id, child_id, event_type, reference_type, reference_id, xp_delta, stars_delta, description, metadata)
               values ($1,$2,'TILAWAH_REVIEW','learning_event',$3,10,2,$4,$5::jsonb)
               on conflict (child_id, reference_type, reference_id) where reference_type is not null and reference_id is not null do nothing
               returning xp_delta, stars_delta`,
              [rows[0].user_id, rows[0].child_id, learningEvent.id, `Review guru disetujui: Surah ${rows[0].surah_number} ayat ${rows[0].start_ayah}`, JSON.stringify({ source: 'human_review', sessionId, score })]
            ) as { xp_delta: number; stars_delta: number }[];
            reward = rewardRows[0] || { xp_delta: 0, stars_delta: 0 };
          }
        }
      }
      return json({ review: rows[0], learningEvent, reward });
    }
    if (tilawahSessionMatch && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      if (user.tier !== 'pro') return errorJson('Sesi audio tersedia untuk akun PRO.', 403);
      const sessionId = decodeURIComponent(tilawahSessionMatch[1]);
      if (!isUuid(sessionId)) return errorJson('ID sesi tilawah tidak valid', 400);
      const body = await readJson(request);
      const action = String(body.action || 'complete');
      if (action === 'discard_audio') {
        // Live Coach needs temporary R2 windows for ASR and finalisation, but
        // a family replay is optional. Keep the non-audio observation on the
        // session and remove all replayable audio immediately and idempotently.
        const sessions = await db(env).query(
          `select id, review_mode from tilawah_sessions where id = $1 and user_id = $2 limit 1`,
          [sessionId, user.id],
        ) as Array<{ id: string; review_mode: string }>;
        if (!sessions[0]) return errorJson('Sesi tilawah tidak ditemukan', 404);
        if (sessions[0].review_mode !== 'family_observation') {
          return errorJson('Audio untuk sesi review privat tidak dapat dihapus dari alur latihan.', 409);
        }
        const audioRows = await db(env).query(
          `select object_key from tilawah_audio_chunks where session_id = $1 and object_key is not null
           union all
           select object_key from recordings where session_id = $1 and object_key is not null`,
          [sessionId],
        ) as Array<{ object_key: string }>;
        const objectKeys = [...new Set(audioRows.map((row) => row.object_key).filter(Boolean))];
        if (env.AUDIO_BUCKET && objectKeys.length > 0) {
          await env.AUDIO_BUCKET.delete(objectKeys);
        }
        // Jobs are removed before chunks to satisfy foreign-key relationships.
        await db(env).query(`delete from tilawah_audio_jobs where session_id = $1`, [sessionId]);
        await db(env).query(`delete from recordings where session_id = $1`, [sessionId]);
        await db(env).query(`delete from tilawah_audio_chunks where session_id = $1`, [sessionId]);
        const updated = await db(env).query(
          `update tilawah_sessions
              set metadata = json_patch(coalesce(metadata, '{}'), json_object(
                    'audioUnavailable', json('true'),
                    'savedByUser', json('false'),
                    'ephemeralAudioDiscardedAt', now()
                  )),
                  updated_at = now()
            where id = $1 and user_id = $2
            returning id, status, review_status, metadata, updated_at`,
          [sessionId, user.id],
        );
        return json({ session: updated[0], discardedAudioObjects: objectKeys.length });
      }
      if (action === 'finalize') {
        const requestedCoachPractice = body.coachPractice && typeof body.coachPractice === 'object' ? body.coachPractice : {};
        const allowedCoachMode = ['follow_along', 'search', 'detection', 'correction', 'test'].includes(String(requestedCoachPractice.mode))
          ? String(requestedCoachPractice.mode) : null;
        const allowedRecallMode = ['visible', '20%', '30%', '0%', 'timbul', 'menghilang', 'hide_on_recite', 'awalan', 'sebagian', 'tertutup'].includes(String(requestedCoachPractice.recallMode))
          ? String(requestedCoachPractice.recallMode) : null;
        const coachPractice = {
          mode: allowedCoachMode,
          recallMode: allowedRecallMode,
          revealCount: Math.max(0, Math.min(200, Number(requestedCoachPractice.revealCount || 0))),
          revealedWords: Array.isArray(requestedCoachPractice.revealedWords)
            ? requestedCoachPractice.revealedWords.slice(0, 200).map((item: any) => ({
              ayah: Math.max(1, Math.min(286, Number(item?.ayah || 1))),
              wordIndex: Math.max(0, Math.min(300, Number(item?.wordIndex || 0))),
              revealedAt: typeof item?.revealedAt === 'string' ? item.revealedAt.slice(0, 40) : null,
            }))
            : [],
        };
        const summaryRows = await db(env).query(
          `select s.id, s.child_id, s.module, s.surah_number, s.start_ayah, s.status, s.review_status, s.audio_retention_state,
                  count(c.id)::int as chunk_count,
                  count(c.id) filter (where c.object_key is not null and c.storage_provider = 'cloudflare_r2')::int as stored_chunk_count,
                  count(c.id) filter (where c.processing_status in ('uploaded','queued','processing'))::int as pending_chunk_count,
                  count(c.id) filter (where c.processing_status = 'failed')::int as failed_chunk_count,
                  count(c.id) filter (where c.metadata->>'asrStatus' = 'completed')::int as asr_chunk_count,
                  count(c.id) filter (where c.metadata->>'positionCommitted' = 'true')::int as aligned_chunk_count,
                  count(c.id) filter (where c.metadata->>'positionCommitted' = 'true' and c.sequence_status in ('skip_ayah','wrong_ayah','word_mismatch','backward_reading'))::int as sequence_alert_count,
                  count(c.id) filter (where c.sequence_status = 'low_confidence')::int as low_confidence_count,
                  coalesce(avg(c.alignment_confidence) filter (where c.metadata->>'positionCommitted' = 'true'), 0)::numeric as average_confidence
             from tilawah_sessions s left join tilawah_audio_chunks c on c.session_id = s.id
            where s.id = $1 and s.user_id = $2
            group by s.id, s.child_id, s.module, s.surah_number, s.start_ayah, s.status, s.review_status, s.audio_retention_state` ,
          [sessionId, user.id]
        );
        const summary = summaryRows[0];
        if (!summary) return errorJson('Sesi tilawah tidak ditemukan', 404);
        // All five Coach modes are valid for Setor Hafalan. Search and
        // detection are observation workflows; they still never create an
        // official score, reward, or mastery update.
        if (summary.audio_retention_state !== 'active' || summary.status === 'expired') return errorJson('Masa simpan audio sesi ini sudah berakhir.', 410);
        if (Number(summary.chunk_count || 0) < 1) return errorJson('Sesi belum memiliki chunk audio yang dapat direview.', 409);
        if (Number(summary.stored_chunk_count || 0) < 1) return errorJson('Audio sesi belum tersimpan di R2. Coba unggah kembali.', 409);
        if (!(await hasPlayableTilawahAudio(env, sessionId))) return errorJson('Audio sesi tidak ditemukan di R2. Rekam ulang.', 409);
        const findingRows = await db(env).query(
          `select chunk_index, alignment_state, sequence_status, matched_ayah
             from tilawah_audio_chunks
            where session_id = $1
            order by chunk_index asc`,
          [sessionId]
        ) as Array<{ chunk_index: number; alignment_state?: unknown; sequence_status?: string | null; matched_ayah?: number | null }>;
        const sessionMistakes: Array<Record<string, unknown>> = [];
        const sessionMistakeKeys = new Set<string>();
        const ayahFindings = new Map<number, {
          ayah: number;
          chunks: number;
          matched: number;
          missing: number;
          extra: number;
          repeated: number;
          substitution: number;
          alerts: string[];
          lastConfidence: number | null;
        }>();
        for (const row of findingRows) {
          const state = typeof row.alignment_state === 'string'
            ? (() => { try { return JSON.parse(row.alignment_state) as Record<string, any>; } catch { return {}; } })()
            : (row.alignment_state && typeof row.alignment_state === 'object' ? row.alignment_state as Record<string, any> : {});
          // Never turn an uncommitted ASR hypothesis into an ayah mistake or
          // adaptive-review task. A transcript may be useful for the learner
          // to replay, but it is not evidence until the position gate accepts
          // it against the canonical Quran words.
          if (state.positionCommitted !== true) continue;
          const ayahs = new Set<number>();
          const matchedAyah = Number(state.matchedAyah || row.matched_ayah || 0);
          if (Number.isInteger(matchedAyah) && matchedAyah > 0) ayahs.add(matchedAyah);
          for (const value of Array.isArray(state.skippedAyahs) ? state.skippedAyahs : []) {
            const ayah = Number(value);
            if (Number.isInteger(ayah) && ayah > 0) ayahs.add(ayah);
          }
          for (const value of Array.isArray(state.wrongAyahs) ? state.wrongAyahs : []) {
            const ayah = Number(value);
            if (Number.isInteger(ayah) && ayah > 0) ayahs.add(ayah);
          }
          const diagnostics = Array.isArray(state.wordDiagnostics) ? state.wordDiagnostics : [];
          for (const diagnostic of diagnostics) {
            const status = String(diagnostic?.status || diagnostic?.operation || '');
            if (!['missing', 'extra', 'repeated', 'substitution'].includes(status) || sessionMistakes.length >= 200) continue;
            const ayah = Number(diagnostic?.ayah || matchedAyah || 0);
            const ayahWordIndex = diagnostic?.ayahWordIndex == null ? Number.NaN : Number(diagnostic.ayahWordIndex);
            const expectedGlobalIndex = diagnostic?.expectedGlobalIndex == null ? Number.NaN : Number(diagnostic.expectedGlobalIndex);
            const expectedTranscript = diagnostic?.expectedWord == null ? null : String(diagnostic.expectedWord).slice(0, 80);
            const receivedTranscript = diagnostic?.heardWord == null ? null : String(diagnostic.heardWord).slice(0, 80);
            const mistakeType = status === 'missing' ? 'missed_words' : status === 'extra' ? 'extra_words' : status === 'substitution' ? 'incorrect_words' : 'repeated_words';
            const key = [mistakeType, ayah, Number.isInteger(ayahWordIndex) ? ayahWordIndex : '', Number.isInteger(expectedGlobalIndex) ? expectedGlobalIndex : '', expectedTranscript || '', receivedTranscript || ''].join(':');
            if (sessionMistakeKeys.has(key)) continue;
            sessionMistakeKeys.add(key);
            sessionMistakes.push({
              mistakeType,
              ayah: Number.isInteger(ayah) && ayah > 0 ? ayah : null,
              ayahWordIndex: Number.isInteger(ayahWordIndex) && ayahWordIndex >= 0 ? ayahWordIndex : null,
              expectedGlobalIndex: Number.isInteger(expectedGlobalIndex) && expectedGlobalIndex >= 0 ? expectedGlobalIndex : null,
              expectedTranscript,
              receivedTranscript,
              similarity: diagnostic?.similarity != null && Number.isFinite(Number(diagnostic.similarity)) ? Math.max(0, Math.min(1, Number(diagnostic.similarity))) : null,
              evidenceStartMs: state.audioWindowStartMs != null && Number.isFinite(Number(state.audioWindowStartMs)) ? Math.max(0, Number(state.audioWindowStartMs)) : null,
              evidenceEndMs: state.audioWindowEndMs != null && Number.isFinite(Number(state.audioWindowEndMs)) ? Math.max(0, Number(state.audioWindowEndMs)) : null,
              stateIndex: Number(row.chunk_index),
              correctedUpToWordNumber: null,
              reviewStatus: 'observed',
              removed: false,
            });
          }
          if (ayahs.size === 0) continue;
          for (const ayah of ayahs) {
            const current = ayahFindings.get(ayah) || { ayah, chunks: 0, matched: 0, missing: 0, extra: 0, repeated: 0, substitution: 0, alerts: [], lastConfidence: null };
            current.chunks += 1;
            for (const diagnostic of diagnostics) {
              if (Number(diagnostic?.ayah) !== ayah) continue;
              const status = String(diagnostic?.status || diagnostic?.operation || '');
              if (status === 'matched') current.matched += 1;
              else if (status === 'missing') current.missing += 1;
              else if (status === 'extra') current.extra += 1;
              else if (status === 'repeated') current.repeated += 1;
              else if (status === 'substitution') current.substitution += 1;
            }
            const alert = String(row.sequence_status || state.eventType || '');
            if (['skip_ayah', 'wrong_ayah', 'backward_reading', 'word_mismatch'].includes(alert) && !current.alerts.includes(alert)) current.alerts.push(alert);
            const confidence = Number(state.confidence);
            if (Number.isFinite(confidence)) current.lastConfidence = Math.max(0, Math.min(1, confidence));
            ayahFindings.set(ayah, current);
          }
        }
        const ayahFindingsPayload = [...ayahFindings.values()].sort((left, right) => left.ayah - right.ayah).slice(0, 300);
        const peeksByAyah = new Map<number, number>();
        for (const item of Array.isArray(coachPractice.revealedWords) ? coachPractice.revealedWords : []) {
          const ayah = Number((item as any)?.ayah);
          if (Number.isInteger(ayah) && ayah > 0) {
            peeksByAyah.set(ayah, (peeksByAyah.get(ayah) || 0) + 1);
            if (sessionMistakes.length < 200) sessionMistakes.push({
              mistakeType: 'peeked_words',
              ayah,
              ayahWordIndex: Number.isInteger(Number((item as any)?.wordIndex)) ? Number((item as any).wordIndex) : null,
              expectedGlobalIndex: null,
              expectedTranscript: null,
              receivedTranscript: null,
              similarity: null,
              evidenceStartMs: null,
              evidenceEndMs: null,
              stateIndex: null,
              occurredAt: typeof (item as any)?.revealedAt === 'string' ? String((item as any).revealedAt).slice(0, 40) : null,
              correctedUpToWordNumber: null,
              reviewStatus: 'observed',
              removed: false,
            });
          }
        }
        const ayahReviews = ayahFindingsPayload.map((finding) => ({
          ayah: finding.ayah,
          mistakes: finding.missing + finding.extra + finding.repeated + finding.substitution + finding.alerts.length,
          mistakeWords: finding.missing + finding.extra + finding.repeated + finding.substitution,
          peeks: peeksByAyah.get(finding.ayah) || 0,
          peekedWords: peeksByAyah.get(finding.ayah) || 0,
          timestamp: new Date().toISOString(),
        }));
        const adaptiveReviewPlan = buildAdaptiveRecitationReview(ayahFindingsPayload.map((finding) => ({
          ...finding,
          peeks: peeksByAyah.get(finding.ayah) || 0,
        })));
        const priorityAyahs = ayahFindingsPayload
          .filter((finding) => finding.missing + finding.extra + finding.repeated + finding.substitution > 0 || finding.alerts.length > 0)
          .sort((left, right) => {
            const leftIssues = left.missing + left.extra + left.repeated + left.substitution + left.alerts.length;
            const rightIssues = right.missing + right.extra + right.repeated + right.substitution + right.alerts.length;
            return rightIssues - leftIssues || left.ayah - right.ayah;
          })
          .slice(0, 3)
          .map((finding) => finding.ayah);
        const nextPracticeMode = coachPractice.mode === 'correction' ? 'correction' : coachPractice.mode === 'detection' ? 'detection' : 'test';
        const nextPractice = priorityAyahs.length > 0
          ? { mode: nextPracticeMode, ayahs: priorityAyahs, reason: nextPracticeMode === 'correction' ? 'Ulangi bagian yang memiliki kata atau urutan bacaan perlu diperiksa.' : 'Ulangi ayat yang memiliki kata atau urutan bacaan perlu diperiksa.', source: 'server_observation' }
          : ayahFindingsPayload.length > 0
            ? { mode: 'follow_along', ayahs: ayahFindingsPayload.slice(0, 1).map((finding) => finding.ayah), reason: 'Ulangi sekali lagi dengan mengikuti mushaf dan tempo nyaman.', source: 'server_observation' }
            : { mode: 'follow_along', ayahs: [], reason: 'Belum cukup bukti untuk memberi rekomendasi ayat tertentu.', source: 'server_observation' };
        if (summary.status === 'active') {
          await db(env).query(`update tilawah_sessions set status = 'completed', completed_at = now(), updated_at = now() where id = $1 and user_id = $2`, [sessionId, user.id]);
        }
        const finalized = await db(env).query(
          `update tilawah_sessions
              set review_status = case when review_mode = 'private_coaching' then 'ready_for_review' else 'observed' end,
                  metadata = json_patch(coalesce(metadata, '{}'), json_object('machineReview', json($3))), updated_at = now()
            where id = $1 and user_id = $2 and audio_retention_state = 'active'
            returning id, status, review_status, metadata, updated_at, completed_at`,
          [sessionId, user.id, JSON.stringify({
            finalizedAt: new Date().toISOString(),
            chunkCount: Number(summary.chunk_count || 0),
            storedChunkCount: Number(summary.stored_chunk_count || 0),
            asrChunkCount: Number(summary.asr_chunk_count || 0),
            pendingChunkCount: Number(summary.pending_chunk_count || 0),
            failedChunkCount: Number(summary.failed_chunk_count || 0),
            alignedChunkCount: Number(summary.aligned_chunk_count || 0),
            sequenceAlertCount: Number(summary.sequence_alert_count || 0),
            lowConfidenceCount: Number(summary.low_confidence_count || 0),
            averageConfidence: Number(summary.average_confidence || 0),
            source: 'server_alignment',
            coachPractice,
            sessionMistakes,
            ayahFindings: ayahFindingsPayload,
            ayahReviews,
            adaptiveReviewPlan,
            nextPractice,
          })]
        );
        let adaptiveScheduleAvailability: 'stored' | 'not_needed' | 'schema_unavailable' = adaptiveReviewPlan.length > 0 ? 'stored' : 'not_needed';
        if (finalized[0] && adaptiveReviewPlan.length > 0) {
          try {
            for (const item of adaptiveReviewPlan) {
              const existingSched = await db(env).query(
                `select repetition_count from tilawah_adaptive_review_schedule where child_id = $1 and surah_number = $2 and ayah_number = $3 limit 1`,
                [summary.child_id, summary.surah_number, item.ayah]
              ) as Array<{ repetition_count: number }>;
              const repCount = Number(existingSched[0]?.repetition_count || 0) + 1;
              await db(env).query(
                `insert into tilawah_adaptive_review_schedule
                   (child_id, surah_number, ayah_number, priority, issue_count, confidence, interval_days, due_at, last_observed_at, review_status, repetition_count, source_session_id, reason, metadata)
                 values ($1, $2, $3, $4, $5, $6, $7, $8, now(), 'observed', $9, $10, $11, $12)
                 on conflict (child_id, surah_number, ayah_number) do update set
                   priority = excluded.priority, issue_count = excluded.issue_count, confidence = excluded.confidence,
                   interval_days = excluded.interval_days, due_at = excluded.due_at, last_observed_at = now(),
                   review_status = 'observed', repetition_count = tilawah_adaptive_review_schedule.repetition_count + 1,
                   source_session_id = excluded.source_session_id, reason = excluded.reason, metadata = excluded.metadata,
                   version = tilawah_adaptive_review_schedule.version + 1, updated_at = now()`,
                [summary.child_id, summary.surah_number, item.ayah, item.priority, item.issueCount, item.confidence ?? null, item.intervalDays, item.dueAt, repCount, sessionId, item.reason, JSON.stringify({ source: 'session_observation' })]
              );
            }
          } catch (error) {
            if (!isMissingAdaptiveReviewSchedule(error)) throw error;
            adaptiveScheduleAvailability = 'schema_unavailable';
            console.warn('[Tilawah adaptive schedule unavailable during finalization]', error);
          }
        }
        return json({ session: finalized[0], summary, adaptiveScheduleAvailability });
      }
      const status = action === 'cancel' ? 'cancelled' : 'completed';
      const rows = await db(env).query(
        `update tilawah_sessions set status = $1, updated_at = now(), completed_at = case when $1 = 'completed' then now() else completed_at end
          where id = $2 and user_id = $3 and status = 'active'
          returning id, status, updated_at, completed_at`,
        [status, sessionId, user.id]
      );
      if (!rows[0]) return errorJson('Sesi tilawah tidak ditemukan atau sudah ditutup', 404);
      return json({ session: rows[0] });
    }

    const tilawahChunkMatch = path.match(/^\/api\/tilawah\/sessions\/([^/]+)\/chunks$/);
    if (tilawahChunkMatch && method === 'POST') {
      // This endpoint is called once per live audio window. Session creation
      // already records login telemetry; repeating that query here can exhaust
      // Cloudflare's subrequest budget after only a few realtime windows.
      const user = await requireUser(request, env, { recordLogin: false });
      if (user instanceof Response) return user;
      if (user.tier !== 'pro') return errorJson('Chunk audio tersedia untuk akun PRO.', 403);
      const sessionId = decodeURIComponent(tilawahChunkMatch[1]);
      if (!isUuid(sessionId)) return errorJson('ID sesi tilawah tidak valid', 400);
      const body = await readJson(request);
      const chunkIndex = Number(body.chunkIndex);
      const mimeType = String(body.mimeType || 'audio/webm').slice(0, 120);
      const archiveOnly = chunkIndex === 0 && body.metadata?.archiveOnly === true;
      if (!Number.isInteger(chunkIndex) || chunkIndex < 0) return errorJson('Nomor chunk tidak valid', 400);
      if (archiveOnly && !env.AUDIO_BUCKET) return errorJson('Penyimpanan rekaman utuh belum tersedia.', 503);
      const sessionRows = await db(env).query(
        `select s.id, s.child_id, s.module, s.surah_number, s.start_ayah, s.end_ayah, s.last_global_word, s.last_observed_ayah, s.consecutive_low_confidence, s.review_status, s.metadata,
                c.birth_year, c.learning_level,
                coalesce(vp.confidence_bias, 0)::numeric as voice_confidence_bias,
                coalesce(vp.status, 'collecting') as voice_profile_status,
                coalesce(vp.sample_count, 0)::int as voice_sample_count
           from tilawah_sessions s join children c on c.id = s.child_id
           left join tilawah_voice_profiles vp on vp.child_id = s.child_id
          where s.id = $1 and s.user_id = $2 and s.status = 'active'
            and s.audio_retention_state = 'active' and s.created_at >= now() - interval '3 days'
            and (s.module <> 'tilawah' or c.tilawah_recording_enabled = true) limit 1`,
        [sessionId, user.id]
      );
      if (!sessionRows[0]) return errorJson('Sesi tilawah tidak aktif', 404);
      const requestedModule = String(body.metadata?.module || '').trim();
      if (requestedModule && requestedModule !== String(sessionRows[0].module)) {
        return errorJson('Modul audio tidak cocok dengan sesi yang dibuat.', 409);
      }
      const audioDataUrl = String(body.audioDataUrl || '');
      let storageProvider = 'metadata_only';
      let objectKey: string | null = null;
      let byteSize = Number(body.byteSize || 0);
      let audioBinary: Uint8Array | null = null;
      if (audioDataUrl && env.AUDIO_BUCKET) {
        const payload = audioBase64Payload(audioDataUrl);
        if (!payload) return errorJson('Format chunk audio tidak valid', 400);
        audioBinary = Uint8Array.from(atob(payload), (char) => char.charCodeAt(0));
        if (audioBinary.byteLength > 8 * 1024 * 1024) return errorJson('Chunk audio terlalu besar (maksimal 8 MB)', 413);
        objectKey = `tilawah/${user.id}/${sessionId}/${chunkIndex}`;
        storageProvider = 'cloudflare_r2';
        byteSize = audioBinary.byteLength;
      } else if (audioDataUrl) {
        const payload = audioBase64Payload(audioDataUrl);
        if (!payload) return errorJson('Format chunk audio tidak valid', 400);
        audioBinary = Uint8Array.from(atob(payload), (char) => char.charCodeAt(0));
        if (audioBinary.byteLength > 8 * 1024 * 1024) return errorJson('Chunk audio terlalu besar (maksimal 8 MB)', 413);
        byteSize = audioBinary.byteLength;
      }

      // Claim the chunk before calling Groq. The unique session/index key and
      // content hash make a timeout-safe retry idempotent, while a short lease
      // lets a later request recover a worker that died mid-analysis.
      const contentSha256 = audioBinary ? await sha256Hex(audioBinary) : `no-audio:${mimeType}:${byteSize}`;
      const chunkSeed = await db(env).query(
        `insert into tilawah_audio_chunks
           (session_id, chunk_index, object_key, mime_type, byte_size, storage_provider, sequence_status, state, processing_status, content_sha256, updated_at)
         values ($1,$2,null,$3,$4,'metadata_only','pending','observed','uploaded',$5,now())
         on conflict (session_id, chunk_index) do nothing
         returning id, processing_status, content_sha256`,
        [sessionId, chunkIndex, mimeType, byteSize, contentSha256]
      ) as Array<{ id: string; processing_status: string; content_sha256: string | null }>;
      const existingChunk: any = chunkSeed[0] || (await db(env).query(
        `select id, processing_status, content_sha256, object_key, mime_type, byte_size, storage_provider, transcript,
                confidence, sequence_status, state, alignment_state, matched_ayah, global_start_word, global_end_word,
                alignment_confidence, metadata, created_at
           from tilawah_audio_chunks where session_id = $1 and chunk_index = $2 limit 1`,
        [sessionId, chunkIndex]
      ) as Array<{ id: string; processing_status: string; content_sha256: string | null; object_key: string | null; mime_type: string; byte_size: number; storage_provider: string; transcript: string | null; confidence: number | null; sequence_status: string; state: string; alignment_state: unknown; matched_ayah: number | null; global_start_word: number | null; global_end_word: number | null; alignment_confidence: number | null; metadata: Record<string, unknown>; created_at: string }>)[0];
      if (!existingChunk) return errorJson('Chunk audio tidak dapat dibuat', 500);
      if (existingChunk.content_sha256 && existingChunk.content_sha256 !== contentSha256) {
        return errorJson('Chunk dengan nomor ini sudah berisi audio berbeda', 409);
      }
      const chunkId = existingChunk.id;
      const existingStatus = existingChunk.processing_status;
      if (['observed', 'reviewed', 'finalized'].includes(existingStatus)) {
        return json({
          chunk: existingChunk,
          storageReady: Boolean(existingChunk.object_key && existingChunk.storage_provider === 'cloudflare_r2'),
          asr: { status: existingChunk.transcript ? 'completed' : 'unavailable', provider: existingChunk.metadata?.asrProvider || 'none', wordTimestamps: (existingChunk.alignment_state as any)?.wordTimestamps || [] },
          alignment: existingChunk.alignment_state || {},
          state: existingStatus,
          idempotent: true,
        });
      }
      // Confirm the object exists before the database claims it is playable.
      // The previous order left phantom R2 keys when a Worker invocation hit
      // its subrequest limit after creating the row but before the PUT.
      if (audioBinary && env.AUDIO_BUCKET && objectKey) {
        await env.AUDIO_BUCKET.put(objectKey, audioBinary, { httpMetadata: { contentType: mimeType } });
        await db(env).query(
          `update tilawah_audio_chunks set object_key = $2, storage_provider = 'cloudflare_r2',
                  byte_size = $3, updated_at = now()
            where id = $1 and content_sha256 = $4`,
          [chunkId, objectKey, audioBinary.byteLength, contentSha256],
        );
      }
      if (archiveOnly) {
        const rows = await db(env).query(
          `update tilawah_audio_chunks
              set processing_status = 'observed', state = 'observed',
                  metadata = jsonb_build_object('archiveOnly', true, 'audioVerifiedAt', now()), updated_at = now()
            where id = $1 and object_key is not null and storage_provider = 'cloudflare_r2'
            returning id, chunk_index, object_key, storage_provider, processing_status`,
          [chunkId],
        );
        if (!rows[0]) return errorJson('Rekaman utuh belum berhasil disimpan di R2.', 503);
        return json({ chunk: rows[0], storageReady: true, asr: { status: 'unavailable', provider: 'archive_only' }, alignment: {}, state: 'observed', archiveOnly: true }, 201);
      }
      const claimedChunk = await db(env).query(
        `update tilawah_audio_chunks
            set processing_status = 'processing', processing_started_at = now(),
                processing_attempts = processing_attempts + 1, last_processing_error = null, updated_at = now()
          where id = $1 and content_sha256 = $2
            and (processing_status in ('uploaded','queued','failed')
              or (processing_status = 'processing' and processing_started_at < now() - interval '3 minutes'))
          returning id`,
        [chunkId, contentSha256]
      ) as Array<{ id: string }>;
      const claimed = claimedChunk[0]
        ? await db(env).query(
            `insert into tilawah_audio_jobs (chunk_id, session_id, status, attempts, locked_at)
             values ($1, $2, 'processing', 1, now())
             on conflict (chunk_id) do update
               set status = 'processing', attempts = tilawah_audio_jobs.attempts + 1,
                   locked_at = now(), updated_at = now()
             returning chunk_id as id`,
            [chunkId, sessionId]
          ) as Array<{ id: string }>
        : [];
      if (!claimed[0]) {
        return json({ chunk: existingChunk, state: existingStatus, queued: true, idempotent: true }, 202);
      }
      processingChunkId = chunkId;
      const chunkStartMs = Math.max(0, Math.min(2 * 60 * 60 * 1000, Number(body.metadata?.chunkStartMs || 0)));
      const chunkEndMs = Math.max(chunkStartMs, Math.min(2 * 60 * 60 * 1000, Number(body.metadata?.chunkEndMs || chunkStartMs)));
      const liveMarker = body.metadata?.liveMarker === true && mimeType.split(';')[0].trim().toLowerCase() === 'audio/wav';
      const persistedMetadata = { ...(body.metadata || {}) } as Record<string, any>;
      // The realtime gateway may provide a merged in-memory context to avoid
      // three R2 reads per window. Never persist that base64 payload in Neon.
      delete persistedMetadata.serverContextAudioDataUrl;
      delete persistedMetadata.serverContextWindowStartMs;
      delete persistedMetadata.serverContextDurationMs;
      delete persistedMetadata.serverContextChunkCount;
      const priorLastProcessedAudioMs = Number((sessionRows[0].metadata as Record<string, any> | null)?.tilawahAudioContext?.lastProcessedAudioMs || 0);
      let audioForAsr = audioBinary;
      let audioWindowStartMs = chunkStartMs;
      let audioWindowEndMs = chunkEndMs;
      let contextChunkCount = audioBinary ? 1 : 0;
      let contextDurationMs = Math.max(0, chunkEndMs - chunkStartMs);
      const internalContextDataUrl = request.headers.get('x-tilawah-realtime-context') === '1' ? String(body.metadata?.serverContextAudioDataUrl || '') : '';
      if (liveMarker && audioBinary && internalContextDataUrl) {
        const contextPayload = audioBase64Payload(internalContextDataUrl);
        if (contextPayload && contextPayload.length <= 8 * 1024 * 1024) {
          const contextBytes = Uint8Array.from(atob(contextPayload), (char) => char.charCodeAt(0));
          if (contextBytes.byteLength <= 8 * 1024 * 1024) {
            audioForAsr = contextBytes;
            audioWindowStartMs = Math.max(0, Number(body.metadata?.serverContextWindowStartMs || chunkStartMs));
            audioWindowEndMs = chunkEndMs;
            contextChunkCount = Math.max(1, Number(body.metadata?.serverContextChunkCount || 1));
            contextDurationMs = Math.max(0, Number(body.metadata?.serverContextDurationMs || (chunkEndMs - audioWindowStartMs)));
          }
        }
      } else if (liveMarker && audioBinary && env.AUDIO_BUCKET && objectKey) {
        const priorChunks = await db(env).query(
          `select chunk_index, object_key, metadata
             from tilawah_audio_chunks
            where session_id = $1 and chunk_index < $2 and object_key is not null
              and metadata->>'liveMarker' = 'true'
            order by chunk_index desc limit 3`,
          [sessionId, chunkIndex]
        ) as Array<{ chunk_index: number; object_key: string; metadata: Record<string, any> }>;
        const contextParts: Array<{ chunkIndex: number; audio: Uint8Array; startMs: number; endMs: number }> = [];
        for (const prior of priorChunks.reverse()) {
          const object = await env.AUDIO_BUCKET.get(prior.object_key);
          if (!object?.body) continue;
          const priorAudio = new Uint8Array(await new Response(object.body).arrayBuffer());
          const priorStartMs = Math.max(0, Number(prior.metadata?.chunkStartMs || 0));
          const priorEndMs = Math.max(priorStartMs, Number(prior.metadata?.chunkEndMs || priorStartMs));
          contextParts.push({ chunkIndex: Number(prior.chunk_index), audio: priorAudio, startMs: priorStartMs, endMs: priorEndMs });
        }
        contextParts.push({ chunkIndex, audio: audioBinary, startMs: chunkStartMs, endMs: chunkEndMs });
        const merged = mergePcmWav(contextParts.map((part) => part.audio));
        if (merged) {
          audioForAsr = merged.audio;
          audioWindowStartMs = Math.max(0, chunkEndMs - merged.durationMs);
          audioWindowEndMs = chunkEndMs;
          contextChunkCount = contextParts.length;
          contextDurationMs = merged.durationMs;
        }
      }
      const asrStartedAt = Date.now();
      const rawAsr = audioForAsr ? await transcribeArabicChunk(env, audioForAsr, mimeType) : { transcript: null, provider: 'none', status: 'unavailable' as const, reason: 'no_audio', asrConfidence: null, asrQuality: null, wordTimestamps: [], routing: { requestedMode: 'disabled', quranAsrConfigured: false, quranAsrAttempted: false, selectedProvider: 'none', fallback: false, fallbackReason: null } };
      const asrLatencyMs = Date.now() - asrStartedAt;
      const asr = {
        ...rawAsr,
        ...selectIncrementalWords(rawAsr.wordTimestamps, audioWindowStartMs, liveMarker ? priorLastProcessedAudioMs : 0, liveMarker ? null : rawAsr.transcript),
      };
      // Client speech recognition is only an observation. It must never drive
      // alignment, sequence state, score, reward, or a finalized review.
      const clientTranscript = body.transcript == null ? '' : String(body.transcript).slice(0, 10000);
      const transcript = asr.transcript || '';
      let expectedObservationPosition = { ayah: Number(body.metadata?.ayahNumber || sessionRows[0].start_ayah), page: Number(body.metadata?.pageNumber || 0) || null as number | null };
      let alignment: { matchedAyah: number | null; start: number | null; end: number | null; matchedWords: string[]; unmatchedWords: string[]; wordDiagnostics: unknown[]; confidence: number; calibratedConfidence: number; confidenceThreshold: number; skippedAyahCount: number; skippedAyahs: number[]; wrongAyahs: number[]; searchStrategy: string; eventType: string; tajwidScore: number | null; makhrajScore: number | null; scoringStatus: string } = {
        matchedAyah: null, start: null, end: null, matchedWords: [], unmatchedWords: [], wordDiagnostics: [], confidence: 0, calibratedConfidence: 0, confidenceThreshold: 0.45, skippedAyahCount: 0, skippedAyahs: [], wrongAyahs: [], searchStrategy: 'tracking_local', eventType: 'low_confidence', tajwidScore: null, makhrajScore: null, scoringStatus: 'not_scored',
      };
      let phoneticReference = '';
      const alignmentStartedAt = Date.now();
      const confidenceProfile = tilawahConfidenceProfile(
        sessionRows[0].birth_year == null ? null : Number(sessionRows[0].birth_year),
        String(sessionRows[0].learning_level || ''),
        Number(sessionRows[0].voice_confidence_bias || 0),
        String(sessionRows[0].voice_profile_status || 'collecting'),
        Number(sessionRows[0].voice_sample_count || 0),
      );
      if (transcript) {
        try {
          const words = scopeTilawahWords(await loadServerQuranWords(env, request, Number(sessionRows[0].surah_number)), Number(sessionRows[0].start_ayah), sessionRows[0].end_ayah == null ? null : Number(sessionRows[0].end_ayah));
          const expectedPosition = expectedPositionFromCursor(words, sessionRows[0].last_global_word == null ? null : Number(sessionRows[0].last_global_word), Number(body.metadata?.ayahNumber || sessionRows[0].start_ayah), Number(body.metadata?.pageNumber || 0) || null);
          expectedObservationPosition = expectedPosition;
          const coachAlignmentMode = alignmentModeForCoachMode(body.metadata?.coachMode);
          alignment = alignTranscriptToAyahs(
            words,
            transcript,
            sessionRows[0].last_global_word == null ? null : Number(sessionRows[0].last_global_word),
            expectedPosition.ayah,
            // Search/detection are intentionally not tied to the page of the
            // old selected ayah; their job is to locate a fresh position.
            { consecutiveLowConfidence: Number(sessionRows[0].consecutive_low_confidence || 0), expectedPage: coachAlignmentMode === 'search' ? null : expectedPosition.page, mode: coachAlignmentMode },
          );
          const referenceAyah = alignment.matchedAyah || expectedPosition.ayah;
          phoneticReference = words.filter((word) => word.ayah === referenceAyah).map((word) => word.text).join(' ');
          const requestedPage = expectedPosition.page || 0;
          const matchedPage = alignment.start == null ? 0 : words.find((word) => word.globalIndex === alignment.start)?.page || 0;
          if (coachAlignmentMode !== 'search' && requestedPage > 0 && matchedPage > 0 && Math.abs(requestedPage - matchedPage) > 1) {
            alignment = { ...alignment, eventType: 'page_mismatch' as const };
          }
          alignment = {
            ...alignment,
            calibratedConfidence: alignment.confidence,
            confidenceThreshold: confidenceProfile.threshold,
            eventType: alignment.confidence < confidenceProfile.threshold && alignment.eventType === 'in_order' ? 'low_confidence' : alignment.eventType,
          };
        } catch (error) {
          console.warn('[Tilawah alignment] canonical Quran unavailable', error);
        }
      }
      const alignmentLatencyMs = Date.now() - alignmentStartedAt;
      // Provider confidence/quality metadata is optional. A valid completed
      // transcript must still be eligible for Quran-position tracking when
      // deterministic alignment meets the safety threshold. ASR confidence
      // remains separate metadata and must not block a correct transcript.
      const positionCommitted = rawAsr.status === 'completed' && Boolean(transcript) && shouldAdvanceTilawahPosition({
        eventType: alignment.eventType, confidence: alignment.confidence, threshold: alignment.confidenceThreshold,
        matchedCount: alignment.wordDiagnostics.filter((word: any) => word?.status === 'matched').length,
        previousGlobalWord: sessionRows[0].last_global_word == null ? null : Number(sessionRows[0].last_global_word),
        endGlobalWord: alignment.end,
      });
      const phoneticAssessment = await assessPhoneticChunk(env, audioBinary, mimeType, phoneticReference, {
        surahNumber: Number(sessionRows[0].surah_number),
        ayahNumber: alignment.matchedAyah || Number(body.metadata?.ayahNumber || sessionRows[0].start_ayah),
        childId: String(sessionRows[0].child_id || ''),
      });
      if (PHONETIC_SCORING_VALIDATED && phoneticAssessment.status === 'ready') {
        alignment = { ...alignment, tajwidScore: phoneticAssessment.tajwidScore, makhrajScore: phoneticAssessment.makhrajScore, scoringStatus: 'phonetic_audio_model' };
      }
      const metadata = {
        ...persistedMetadata,
        asrProvider: asr.provider,
        asrStatus: asr.status,
        asrConfidence: asr.asrConfidence ?? null,
        asrQuality: asr.asrQuality ?? null,
        asrRouting: rawAsr.routing,
        latency: { asrMs: asrLatencyMs, alignmentMs: alignmentLatencyMs },
        asrDiagnostics: {
          transcriptWordCount: normalizeArabicForAlignment(transcript).split(' ').filter(Boolean).length,
          timestampWordCount: asr.wordTimestamps.length,
          timestampCoverage: transcript ? Number((asr.wordTimestamps.length / Math.max(1, normalizeArabicForAlignment(transcript).split(' ').filter(Boolean).length)).toFixed(3)) : 0,
          chunkStartMs,
          chunkEndMs,
          audioWindowStartMs,
          audioWindowEndMs,
          lastProcessedAudioMs: liveMarker && rawAsr.status === 'completed' ? audioWindowEndMs : priorLastProcessedAudioMs,
          contextChunkCount,
          contextDurationMs,
          incremental: liveMarker && asr.hasTimestamps === true,
          asrConfidence: asr.asrConfidence ?? null,
          asrQuality: asr.asrQuality ?? null,
          asrRouting: rawAsr.routing,
          asrLatencyMs,
          alignmentLatencyMs,
        },
        audioQuality: persistedMetadata.audioQuality && typeof persistedMetadata.audioQuality === 'object' ? {
          signalLevel: Number(persistedMetadata.audioQuality.signalLevel || 0),
          silenceRatio: Number(persistedMetadata.audioQuality.silenceRatio || 0),
          clippingRatio: Number(persistedMetadata.audioQuality.clippingRatio || 0),
          sampleCount: Number(persistedMetadata.audioQuality.sampleCount || 0),
        } : undefined,
        clientTranscript: clientTranscript || undefined,
        alignmentEvent: alignment.eventType,
        positionCommitted,
        alignmentSource: transcript ? 'server_asr' : 'none',
        tilawahAudioContext: liveMarker ? {
          audioWindowStartMs,
          audioWindowEndMs,
          lastProcessedAudioMs: rawAsr.status === 'completed' ? audioWindowEndMs : priorLastProcessedAudioMs,
          contextChunkCount,
          contextDurationMs,
          incremental: asr.hasTimestamps === true,
        } : undefined,
        phoneticAssessment,
      };
      const alignmentState = JSON.stringify({
          source: transcript ? 'server_asr' : 'none',
          positionCommitted,
          wordTimestamps: asr.wordTimestamps,
          matchedWords: alignment.matchedWords,
          unmatchedWords: alignment.unmatchedWords,
          wordDiagnostics: alignment.wordDiagnostics,
          skippedAyahs: alignment.skippedAyahs,
          skippedAyahCount: alignment.skippedAyahCount,
          wrongAyahs: alignment.wrongAyahs,
          matchedAyah: alignment.matchedAyah,
          start: alignment.start,
          end: alignment.end,
          confidence: alignment.confidence,
          eventType: alignment.eventType,
          searchStrategy: alignment.searchStrategy,
          tajwidScore: alignment.tajwidScore,
          makhrajScore: alignment.makhrajScore,
          scoringStatus: alignment.scoringStatus,
          chunkStartMs,
          chunkEndMs,
          audioWindowStartMs,
          audioWindowEndMs,
          lastProcessedAudioMs: liveMarker && rawAsr.status === 'completed' ? audioWindowEndMs : priorLastProcessedAudioMs,
          contextChunkCount,
          contextDurationMs,
          incremental: liveMarker && asr.hasTimestamps === true,
          confidenceProfile,
          calibratedConfidence: alignment.calibratedConfidence,
          confidenceThreshold: alignment.confidenceThreshold,
          asrConfidence: asr.asrConfidence ?? null,
          asrQuality: asr.asrQuality ?? null,
          asrRouting: rawAsr.routing,
          phoneticAssessment,
        });
      const processingStatus = asr.status === 'failed' ? 'failed' : 'observed';
      const persistStartedAt = Date.now();
      const rows = await db(env).query(
        `update tilawah_audio_chunks
            set object_key=$2, mime_type=$3, byte_size=$4, storage_provider=$5, transcript=$6,
                confidence=$7, sequence_status=$8, metadata=$9, matched_ayah=$10,
                global_start_word=$11, global_end_word=$12, alignment_confidence=$13,
                state='observed', processing_status=$14, processing_started_at=null,
                alignment_state=$15, updated_at=now(), last_processing_error=case when $14 = 'failed' then 'ASR provider failed' else null end
          where id = $1
          returning id, session_id, chunk_index, object_key, storage_provider, byte_size, transcript,
                    sequence_status, state, processing_status, alignment_state, matched_ayah,
                    global_start_word, global_end_word, alignment_confidence, created_at`,
        [chunkId, objectKey, mimeType, byteSize, storageProvider, transcript || null, alignment.confidence, alignment.eventType, JSON.stringify(metadata), alignment.matchedAyah, alignment.start, alignment.end, transcript ? alignment.confidence : null, processingStatus, alignmentState]
      );
      await db(env).query(
        `update tilawah_audio_jobs
            set status=$2, locked_at=null, completed_at=case when $2 = 'observed' then now() else null end,
                available_at=case when $2 = 'failed' then now() + interval '2 minutes' else available_at end,
                updated_at=now(), last_error=case when $2 = 'failed' then coalesce(last_error, 'ASR provider failed') else null end
          where chunk_id = $1`,
        [chunkId, processingStatus]
      );
      const persistLatencyMs = Date.now() - persistStartedAt;
      processingChunkId = null;
      const shouldUpdateSession = positionCommitted || alignment.eventType === 'low_confidence' || (liveMarker && rawAsr.status === 'completed');
      const isSequenceAlert = alignment.eventType === 'low_confidence' || (positionCommitted && ['skip_ayah', 'word_mismatch'].includes(alignment.eventType));
      if (shouldUpdateSession) {
        const audioCtxJson = liveMarker ? JSON.stringify({ tilawahAudioContext: {
          audioWindowStartMs,
          audioWindowEndMs,
          lastProcessedAudioMs: rawAsr.status === 'completed' ? audioWindowEndMs : priorLastProcessedAudioMs,
          contextChunkCount,
          contextDurationMs,
          incremental: asr.hasTimestamps === true,
        } }) : null;
        await db(env).query(
          `update tilawah_sessions
              set last_global_word = case when $1 is not null and (last_global_word is null or $1 > last_global_word) then $1 else last_global_word end,
                  last_observed_ayah = case when $1 is not null and (last_global_word is null or $1 > last_global_word) then coalesce($2,last_observed_ayah) else last_observed_ayah end,
                  consecutive_low_confidence = case when $1 is null or $6 = 'low_confidence' then consecutive_low_confidence + 1 else 0 end,
                  metadata = case when $5 is null then metadata else json_patch(coalesce(metadata, '{}'), $5) end,
                  updated_at = now()
            where id = $3 and user_id = $4`,
          [positionCommitted ? alignment.end : null, positionCommitted ? alignment.matchedAyah : null, sessionId, user.id, audioCtxJson, alignment.eventType]
        );
      }
      if (isSequenceAlert) {
        await db(env).query(
          `insert into tilawah_sequence_observations (user_id, child_id, surah_number, page_number, expected_ayah, observed_ayah, event_type, confidence, skipped_ayah_count, source, metadata)
           select $1, s.child_id, s.surah_number, $3, $4, $5, $6, $7, $8, 'server_alignment', $9
             from tilawah_sessions s
            where s.id = $2 and s.user_id = $1`,
          [user.id, sessionId, expectedObservationPosition.page, expectedObservationPosition.ayah, alignment.matchedAyah, alignment.eventType, alignment.confidence, alignment.skippedAyahCount, JSON.stringify({ ...metadata, sessionId })]
        );
      }
      return json({
        chunk: rows[0],
        storageReady: storageProvider === 'cloudflare_r2',
        asr: { ...asr, transcript: undefined },
        audioWindow: {
          audioWindowStartMs,
          audioWindowEndMs,
          lastProcessedAudioMs: liveMarker && rawAsr.status === 'completed' ? audioWindowEndMs : priorLastProcessedAudioMs,
          contextChunkCount,
          contextDurationMs,
          incremental: liveMarker && asr.hasTimestamps === true,
        },
        alignment: { ...alignment, positionCommitted },
        latency: { asrMs: asrLatencyMs, alignmentMs: alignmentLatencyMs, persistMs: persistLatencyMs, totalMs: asrLatencyMs + alignmentLatencyMs + persistLatencyMs },
        audioQuality: metadata.audioQuality,
        state: 'observed',
      }, 201);
    }

    if (path === '/api/recordings/register' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      if (user.tier !== 'pro') return errorJson('Penyimpanan dan evaluasi audio rekaman tersedia untuk akun PRO.', 403);
      const body = await readJson(request);
      const childId = String(body.childId || '').trim();
      if (!isUuid(childId)) return errorJson('ID profil anak tidak valid', 400);
      const recordingId = String(body.recordingId || crypto.randomUUID()).slice(0, 120);
      const mimeType = String(body.mimeType || 'audio/webm').slice(0, 120);
      const objectKey = `recordings/${user.id}/${recordingId}`;
      const sessionId = body.sessionId ? String(body.sessionId).trim() : null;
      if (sessionId && !isUuid(sessionId)) return errorJson('ID sesi tilawah tidak valid', 400);
      const module = body.module == null ? null : String(body.module).trim();
      const surahNumber = body.surahNumber == null ? null : Number(body.surahNumber);
      const ayahNumber = body.ayahNumber == null ? null : Number(body.ayahNumber);
      if (module !== null && !['tilawah', 'hafalan'].includes(module)) return errorJson('Modul rekaman tidak valid', 400);
      const child = await db(env).query(`select id, tilawah_recording_enabled from children where id = $1 and user_id = $2 limit 1`, [childId, user.id]);
      if (!child[0]) return errorJson('Profil anak tidak ditemukan', 404);
      if (module === 'tilawah' && child[0].tilawah_recording_enabled !== true) return errorJson('Rekaman Coach Tilawah belum diaktifkan orang tua.', 403);
      const existing = await db(env).query(
        `select id, user_id, child_id, object_key, session_id, module, surah_number, ayah_number,
                storage_provider, byte_size, created_at, audio_retention_state,
                evaluation_status
           from recordings where object_key = $1 limit 1`,
        [objectKey],
      );
      if (existing[0]) {
        if (existing[0].user_id !== user.id || existing[0].child_id !== childId) return errorJson('Rekaman tidak ditemukan', 404);
        if (existing[0].audio_retention_state !== 'active') return errorJson('Masa simpan audio rekaman ini sudah berakhir.', 410);
        const { audio_retention_state: _retentionState, evaluation_status: _evaluationStatus, user_id: _userId, child_id: _childId, ...recording } = existing[0];
        return json({ recording, storageReady: recording.storage_provider === 'cloudflare_r2' }, 200);
      }
      if (sessionId) {
        const session = await db(env).query(
          `select id from tilawah_sessions where id = $1 and user_id = $2 and child_id = $3
             and audio_retention_state = 'active' and human_review_status = 'unreviewed'
             and created_at >= now() - interval '3 days' limit 1`,
          [sessionId, user.id, childId],
        );
        if (!session[0]) return errorJson('Sesi tilawah tidak ditemukan', 404);
      }
      let storageProvider = 'metadata_only';
      const audioDataUrl = String(body.audioDataUrl || '');
      if (audioDataUrl && env.AUDIO_BUCKET) {
        const payload = audioBase64Payload(audioDataUrl);
        if (!payload) return errorJson('Format audio tidak valid', 400);
        const binary = Uint8Array.from(atob(payload), (char) => char.charCodeAt(0));
        if (binary.byteLength > 12 * 1024 * 1024) return errorJson('Audio terlalu besar (maksimal 12 MB)', 413);
        await env.AUDIO_BUCKET.put(objectKey, binary, { httpMetadata: { contentType: mimeType } });
        storageProvider = 'cloudflare_r2';
      }
      const rows = await db(env).query(
        `insert into recordings (user_id, child_id, session_id, module, surah_number, ayah_number, object_key, mime_type, byte_size, storage_provider, duration_seconds, score, evaluation_status)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,null,'observed')
         on conflict (object_key) do nothing
         returning id, object_key, session_id, module, surah_number, ayah_number, storage_provider, byte_size, created_at`,
        [user.id, childId, sessionId, module, surahNumber, ayahNumber, objectKey, mimeType, Number(body.byteSize || 0), storageProvider, body.durationSeconds == null ? null : Number(body.durationSeconds)]
      );
      if (!rows[0]) return errorJson('Rekaman dengan ID ini sudah terdaftar; muat ulang riwayat rekaman.', 409);
      return json({ recording: rows[0], storageReady: storageProvider === 'cloudflare_r2' }, 201);
    }

    const recordingMatch = path.match(/^\/api\/recordings\/([^/]+)$/);
    if (recordingMatch && method === 'GET') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      if (user.tier !== 'pro' && !['guru', 'admin', 'super_admin'].includes(user.role)) return errorJson('Akses rekaman santri tersedia untuk akun PRO atau guru yang ditugaskan.', 403);
      const recordingId = decodeURIComponent(recordingMatch[1]);
      if (!isUuid(recordingId)) return errorJson('ID rekaman tidak valid', 400);
      const rows = await db(env).query(
        `select r.object_key, r.mime_type, r.audio_retention_state, r.audio_purged_at, r.storage_provider,
                (r.created_at < now() - interval '3 days'
                  or (r.evaluation_status = 'verified' and r.evaluation_verified_at < now() - interval '24 hours')) as access_expired
           from recordings r
          where r.id = $1 and (
            r.user_id = $2 or
            exists (select 1 from teacher_child_assignments a where a.teacher_user_id = $2 and a.child_id = r.child_id
              and (r.session_id is null or exists (select 1 from tilawah_sessions s where s.id = r.session_id and s.review_mode in ('private_coaching','legacy_review')))) or
            exists (select 1 from users u where u.id = $2 and u.role in ('admin', 'super_admin'))
          ) limit 1`,
        [recordingId, user.id]
      ) as any[];
      if (!rows[0]) return errorJson('Rekaman tidak ditemukan', 404);
      if (rows[0].audio_retention_state !== 'active' || rows[0].audio_purged_at || rows[0].access_expired || rows[0].storage_provider !== 'cloudflare_r2') {
        return errorJson('Audio rekaman sudah dihapus sesuai masa simpan.', 410);
      }
      if (!env.AUDIO_BUCKET) return errorJson('Penyimpanan audio server belum dikonfigurasi', 503);
      const object = await env.AUDIO_BUCKET.get(rows[0].object_key);
      if (!object) return errorJson('Berkas audio belum tersedia', 404);
      return new Response(object.body, { headers: { 'content-type': rows[0].mime_type, 'cache-control': 'private, no-store' } });
    }

    const parentTilawahMatch = path.match(/^\/api\/parent\/children\/([^/]+)\/tilawah-sessions$/);
    const parentTilawahDeleteMatch = path.match(/^\/api\/parent\/children\/([^/]+)\/tilawah-sessions\/([^/]+)$/);
    if (parentTilawahDeleteMatch && method === 'DELETE') {
      const parent = await requireUser(request, env);
      if (parent instanceof Response) return parent;
      if (parent.tier !== 'pro') return errorJson('Riwayat Coach tersedia untuk akun PRO.', 403);
      const childId = decodeURIComponent(parentTilawahDeleteMatch[1]);
      const sessionId = decodeURIComponent(parentTilawahDeleteMatch[2]);
      if (!isUuid(childId) || !isUuid(sessionId)) return errorJson('ID tidak valid', 400);
      const childRows = await db(env).query(
        `select id from children where id = $1 and user_id = $2 limit 1`,
        [childId, parent.id],
      );
      if (!childRows[0]) return errorJson('Profil anak tidak ditemukan', 404);
      const sessionRows = await db(env).query(
        `select id, review_mode from tilawah_sessions where id = $1 and child_id = $2 and user_id = $3 limit 1`,
        [sessionId, childId, parent.id],
      ) as Array<{ id: string; review_mode: string }>;
      if (!sessionRows[0]) return errorJson('Sesi Coach tidak ditemukan', 404);
      if (sessionRows[0].review_mode !== 'family_observation') {
        return errorJson('Sesi review privat tidak dapat dihapus dari menu wali.', 409);
      }
      const audioRows = await db(env).query(
        `select object_key from tilawah_audio_chunks where session_id = $1 and object_key is not null
         union all
         select object_key from recordings where session_id = $1 and object_key is not null`,
        [sessionId],
      ) as Array<{ object_key: string }>;
      if (env.AUDIO_BUCKET && audioRows.length > 0) {
        await env.AUDIO_BUCKET.delete([...new Set(audioRows.map((row) => row.object_key).filter(Boolean))]);
      }
      try {
        await db(env).query(`delete from tilawah_adaptive_review_schedule where source_session_id = $1`, [sessionId]);
      } catch (error) {
        if (!isMissingAdaptiveReviewSchedule(error)) throw error;
        console.warn('[Tilawah adaptive schedule unavailable during deletion]', error);
      }
      await db(env).query(`delete from tilawah_sequence_observations where metadata->>'sessionId' = $1`, [sessionId]);
      await db(env).query(`delete from tilawah_audio_jobs where session_id = $1`, [sessionId]);
      await db(env).query(`delete from recordings where session_id = $1`, [sessionId]);
      await db(env).query(`delete from tilawah_sessions where id = $1 and child_id = $2 and user_id = $3`, [sessionId, childId, parent.id]);
      return json({ deleted: true, sessionId, removedAudioObjects: audioRows.length });
    }
    if (parentTilawahMatch && method === 'GET') {
      const parent = await requireUser(request, env);
      if (parent instanceof Response) return parent;
      if (parent.tier !== 'pro') return errorJson('Riwayat Coach Tilawah tersedia untuk akun PRO.', 403);
      const childId = decodeURIComponent(parentTilawahMatch[1]);
      if (!isUuid(childId)) return errorJson('ID profil anak tidak valid', 400);
      const childRows = await db(env).query(
        `select id, name from children where id = $1 and user_id = $2 limit 1`,
        [childId, parent.id]
      );
      if (!childRows[0]) return errorJson('Profil anak tidak ditemukan', 404);
      const sessions = await db(env).query(
        `select s.id, s.module, s.review_mode, s.surah_number, s.start_ayah, s.end_ayah, s.status,
                s.review_status, s.human_review_status, s.human_score, s.human_notes,
                s.human_reviewed_at, s.created_at, s.completed_at, s.audio_purged_at,
                coalesce(json_extract(s.metadata, '$.audioUnavailable') = 1 or json_extract(s.metadata, '$.audioUnavailable') = 'true', 0) as audio_missing,
                json_extract(s.metadata, '$.machineReview.coachPractice.mode') as coach_mode,
                json_extract(s.metadata, '$.machineReview.coachPractice.recallMode') as recall_mode,
                json_extract(s.metadata, '$.machineReview.nextPractice') as next_practice,
                json_extract(s.metadata, '$.machineReview.adaptiveReviewPlan') as adaptive_review_plan,
                json_extract(s.metadata, '$.machineReview.ayahReviews') as ayah_reviews,
                json_extract(s.metadata, '$.machineReview.sessionMistakes') as session_mistakes,
                coalesce(nullif(count(c.id), 0), json_extract(s.metadata, '$.machineReview.chunkCount'), 0) as chunk_count,
                min(c.chunk_index) filter (where c.object_key is not null) as audio_chunk_index,
                json_group_array(c.chunk_index) filter (where c.object_key is not null) as audio_chunk_indices,
                json_extract(s.metadata, '$.machineReview.ayahFindings') as ayah_findings,
                coalesce(avg(c.alignment_confidence) filter (where c.metadata->>'positionCommitted' = 'true' or json_extract(c.metadata, '$.positionCommitted') = 1), 0) as average_confidence,
                count(c.id) filter (where (c.metadata->>'positionCommitted' = 'true' or json_extract(c.metadata, '$.positionCommitted') = 1) and c.sequence_status in ('skip_ayah','word_mismatch')) as alert_count,
                coalesce(nullif(count(c.id) filter (where c.metadata->>'asrStatus' = 'completed'), 0), json_extract(s.metadata, '$.machineReview.asrChunkCount'), 0) as asr_chunk_count
           from tilawah_sessions s
           left join tilawah_audio_chunks c on c.session_id = s.id
          where s.child_id = $1 and s.user_id = $2
            and (s.created_at >= now() - interval '3 days' or s.review_mode in ('private_coaching','legacy_review'))
            and coalesce(json_extract(s.metadata, '$.audioUnavailable') = 1 or json_extract(s.metadata, '$.audioUnavailable') = 'true', 0) = 0
          group by s.id
          order by s.created_at desc
          limit 30`,
        [childId, parent.id]
      );
      const normalizedSessions = (sessions as any[]).map((row) => {
        let indices: number[] = [];
        try {
          const parsed = typeof row.audio_chunk_indices === 'string' ? JSON.parse(row.audio_chunk_indices) : row.audio_chunk_indices;
          if (Array.isArray(parsed)) indices = parsed.filter((v) => v != null).map(Number).sort((a, b) => a - b);
        } catch {}
        const parseJsonField = (v: unknown) => {
          if (typeof v === 'string' && (v.startsWith('{') || v.startsWith('['))) {
            try { return JSON.parse(v); } catch { return v; }
          }
          return v;
        };
        return {
          ...row,
          audio_missing: Boolean(row.audio_missing),
          audio_chunk_indices: indices,
          next_practice: parseJsonField(row.next_practice),
          adaptive_review_plan: parseJsonField(row.adaptive_review_plan),
          ayah_reviews: parseJsonField(row.ayah_reviews),
          session_mistakes: parseJsonField(row.session_mistakes),
          ayah_findings: parseJsonField(row.ayah_findings),
        };
      });
      return json({ child: childRows[0], sessions: normalizedSessions, source: 'd1_server_alignment' });
    }

    const parentReviewScheduleMatch = path.match(/^\/api\/parent\/children\/([^/]+)\/tilawah-review-schedule$/);
    if (parentReviewScheduleMatch && method === 'GET') {
      const parent = await requireUser(request, env);
      if (parent instanceof Response) return parent;
      if (parent.tier !== 'pro') return errorJson('Jadwal murajaah Coach tersedia untuk akun PRO.', 403);
      const childId = decodeURIComponent(parentReviewScheduleMatch[1]);
      if (!isUuid(childId)) return errorJson('ID profil anak tidak valid', 400);
      const childRows = await db(env).query(`select id, name from children where id = $1 and user_id = $2 limit 1`, [childId, parent.id]);
      if (!childRows[0]) return errorJson('Profil anak tidak ditemukan', 404);
      try {
        const schedule = await db(env).query(
          `select id, surah_number, ayah_number, priority, issue_count, confidence, interval_days, due_at,
                  last_observed_at, last_reviewed_at, review_status, repetition_count, reason, metadata, version
             from tilawah_adaptive_review_schedule
            where child_id = $1
            order by due_at asc, issue_count desc, surah_number asc, ayah_number asc
            limit 100`,
          [childId],
        );
        return json({ child: childRows[0], schedule, source: 'neon_adaptive_review_schedule', availability: 'ready' });
      } catch (error) {
        if (!isMissingAdaptiveReviewSchedule(error)) throw error;
        console.warn('[Tilawah adaptive schedule schema has not been migrated]', error);
        return json({ child: childRows[0], schedule: [], source: 'neon_adaptive_review_schedule', availability: 'schema_unavailable' });
      }
    }

    if (path === '/api/teacher/students' && method === 'GET') {
      const teacher = await requireTeacher(request, env);
      if (teacher instanceof Response) return teacher;
      const students = await db(env).query(
        `select c.id, c.name, c.learning_level,
                coalesce((select sum(rl.stars_delta) from reward_ledger rl where rl.child_id = c.id), 0)::int as total_stars,
                coalesce((select sum(rl.xp_delta) from reward_ledger rl where rl.child_id = c.id), 0)::int as total_xp,
                c.streak_days,
                c.user_id, u.display_name as parent_name, u.email as parent_email,
                max(lp.updated_at) as last_progress_at
         from children c
         join users u on u.id = c.user_id
         left join learning_progress lp on lp.child_id = c.id
         where ($1 in ('admin', 'super_admin') or exists (
           select 1 from teacher_child_assignments a
           where a.teacher_user_id = $2 and a.child_id = c.id
         ))
         group by c.id, u.display_name, u.email
         order by c.created_at desc limit 500`,
        [teacher.role, teacher.id]
      );
      return json({ students });
    }

    const teacherStudentMatch = path.match(/^\/api\/teacher\/students\/([^/]+)$/);
    if (teacherStudentMatch && method === 'GET') {
      const teacher = await requireTeacher(request, env);
      if (teacher instanceof Response) return teacher;
      const childId = decodeURIComponent(teacherStudentMatch[1]);
      if (!isUuid(childId)) return errorJson('ID profil anak tidak valid', 400);
      const sql = db(env);
      const childRows = await sql.query(
        `select c.id, c.name, c.learning_level,
                coalesce((select sum(rl.stars_delta) from reward_ledger rl where rl.child_id = c.id), 0)::int as total_stars,
                coalesce((select sum(rl.xp_delta) from reward_ledger rl where rl.child_id = c.id), 0)::int as total_xp,
                c.streak_days,
                u.display_name as parent_name, u.email as parent_email
         from children c join users u on u.id = c.user_id
         where c.id = $1 and ($2 in ('admin', 'super_admin') or exists (
           select 1 from teacher_child_assignments a where a.teacher_user_id = $3 and a.child_id = c.id
         )) limit 1`,
        [childId, teacher.role, teacher.id]
      ) as any[];
      if (!childRows[0]) return errorJson('Santri tidak ditemukan atau belum ditugaskan kepada Anda', 404);
      const [progress, reviews, recordings, tilawahSessions] = await Promise.all([
        sql.query(`select id, feature_key, resource_key, progress, updated_at from learning_progress where child_id = $1 order by updated_at desc limit 200`, [childId]),
        sql.query(`select r.id, r.feature_key, r.resource_key, r.score, r.grade, r.notes, r.created_at, u.display_name as teacher_name
                   from teacher_reviews r join users u on u.id = r.teacher_user_id
                   where r.child_id = $1 order by r.created_at desc limit 100`, [childId]),
        sql.query(`select r.id, r.mime_type, r.byte_size, r.duration_seconds, r.score, r.storage_provider, r.created_at
                   from recordings r where r.child_id = $1 and (r.session_id is null
                     or exists (select 1 from tilawah_sessions s where s.id = r.session_id and s.review_mode in ('private_coaching','legacy_review')))
                   order by r.created_at desc limit 50`, [childId]),
        sql.query(`select s.id, s.surah_number, s.start_ayah, s.status, s.review_status, s.human_review_status, s.audio_purged_at,
                          coalesce(json_extract(s.metadata, '$.audioUnavailable') = 1 or json_extract(s.metadata, '$.audioUnavailable') = 'true', 0) as audio_missing,
                          s.human_score, s.human_notes, s.human_reviewed_at, s.created_at,
                          coalesce(nullif(count(c.id), 0), json_extract(s.metadata, '$.machineReview.chunkCount'), 0) as chunk_count,
                          coalesce(avg(c.alignment_confidence) filter (where c.metadata->>'positionCommitted' = 'true' or json_extract(c.metadata, '$.positionCommitted') = 1), 0) as average_confidence,
                          count(c.id) filter (where (c.metadata->>'positionCommitted' = 'true' or json_extract(c.metadata, '$.positionCommitted') = 1) and c.sequence_status in ('skip_ayah','word_mismatch')) as alert_count
                     from tilawah_sessions s left join tilawah_audio_chunks c on c.session_id = s.id
                    where s.child_id = $1 and s.review_mode in ('private_coaching','legacy_review') group by s.id order by s.created_at desc limit 50`, [childId]),
      ]);
      return json({ student: childRows[0], progress, reviews, recordings, tilawahSessions });
    }

    if (path === '/api/teacher/reviews' && method === 'POST') {
      const teacher = await requireTeacher(request, env);
      if (teacher instanceof Response) return teacher;
      const body = await readJson(request);
      const childId = String(body.childId || '').trim();
      const featureKey = String(body.featureKey || '').trim().slice(0, 120);
      const resourceKey = String(body.resourceKey || '').trim().slice(0, 160);
      const notes = String(body.notes || '').trim().slice(0, 2000);
      const score = body.score == null || body.score === '' ? null : Number(body.score);
      const grade = body.grade == null ? null : String(body.grade).trim().slice(0, 40) || null;
      if (!isUuid(childId) || !featureKey || !resourceKey || !notes || (score !== null && (!Number.isInteger(score) || score < 0 || score > 100))) {
        return errorJson('Data evaluasi guru tidak valid', 400);
      }
      const sql = db(env);
      const allowed = await sql.query(
        `select c.id from children c where c.id = $1 and ($2 in ('admin', 'super_admin') or exists (
          select 1 from teacher_child_assignments a where a.teacher_user_id = $3 and a.child_id = c.id
        )) limit 1`,
        [childId, teacher.role, teacher.id]
      ) as any[];
      if (!allowed[0]) return errorJson('Santri tidak ditemukan atau belum ditugaskan kepada Anda', 404);
      const rows = await sql.query(
        `insert into teacher_reviews (teacher_user_id, child_id, feature_key, resource_key, score, grade, notes)
         values ($1, $2, $3, $4, $5, $6, $7)
         returning id, feature_key, resource_key, score, grade, notes, created_at`,
        [teacher.id, childId, featureKey, resourceKey, score, grade, notes]
      );
      await sql.query(
        `insert into admin_audit_logs (actor_user_id, target_user_id, action, metadata)
         select $1, c.user_id, 'teacher_review_created', $2::jsonb from children c where c.id = $3`,
        [teacher.id, JSON.stringify({ childId, featureKey, resourceKey, score, grade }), childId]
      );
      return json({ review: rows[0] }, 201);
    }

    if (path === '/api/affiliate/click' && method === 'POST') {
      const body = await readJson(request);
      const code = String(body.code || '').trim();
      const visitorId = String(body.visitorId || '').trim().slice(0, 160);
      if (!/^[a-z0-9][a-z0-9_-]{2,24}$/i.test(code) || !visitorId) return errorJson('Referral tidak valid', 400);
      const rows = await db(env).query(
        `insert into affiliate_clicks (affiliate_id, visitor_id, landing_path)
         select id, $2, $3 from affiliate_partners where (upper(code) = upper($1) or lower(custom_slug) = lower($1)) and enabled = true returning id`,
        [code, visitorId, String(body.landingPath || '').slice(0, 500) || null]
      );
      return json({ recorded: rows.length > 0 }, 201);
    }

    if (path === '/api/affiliate/enroll' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      const code = String(body.code || '').trim().toUpperCase();
      if (!/^[A-Z0-9][A-Z0-9_-]{2,24}$/.test(code)) return errorJson('Kode affiliate tidak valid', 400);
      const collision = await db(env).query(`select id from affiliate_partners where lower(custom_slug)=lower($1) and user_id<>$2 limit 1`, [code, user.id]);
      if (collision.length) return errorJson('Kode referral sudah digunakan', 409);
      const rows = await db(env).query(
        `insert into affiliate_partners (user_id, code) values ($1, $2)
         on conflict (user_id) do update set enabled = true, updated_at = now()
         returning id, code, custom_slug, link_prefix, commission_percent, enabled`,
        [user.id, code]
      );
      return json({ affiliate: rows[0] }, 201);
    }

    if (path === '/api/affiliate/link' && method === 'PUT') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      return updateAffiliateLink(env, user.id, String(body.slug || ''), String(body.prefix || 'reff'));
    }

    if (path === '/api/affiliate/me' && method === 'GET') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const sql = db(env);
      const partners = await sql.query(`select id, code, custom_slug, link_prefix, commission_percent, enabled from affiliate_partners where user_id = $1 limit 1`, [user.id]) as any[];
      if (!partners[0]) return json({ affiliate: null, leads: [], commissions: [], availableMinor: 0 });
      const leads = await sql.query(
        `select al.id, al.referral_code, al.status, al.registered_at, al.converted_at,
                u.display_name, u.email
         from affiliate_leads al left join users u on u.id = al.user_id
         where al.affiliate_id = $1 order by al.updated_at desc limit 500`,
        [partners[0].id]
      );
      const commissions = await sql.query(
        `select ac.id, ac.payment_id, ac.amount_minor, ac.commission_percent, ac.status, ac.paid_at, ac.created_at
         from affiliate_commissions ac where ac.affiliate_id = $1 order by ac.created_at desc limit 500`,
        [partners[0].id]
      );
      const available = await sql.query(`select coalesce(sum(amount_minor), 0)::bigint as total from affiliate_commissions where affiliate_id = $1 and status = 'approved'`, [partners[0].id]) as any[];
      return json({ affiliate: partners[0], leads, commissions, availableMinor: Number(available[0]?.total || 0) });
    }

    if (path === '/api/affiliate/payouts' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      const bankName = String(body.bankName || '').trim().slice(0, 100);
      const accountNumber = String(body.accountNumber || '').trim().slice(0, 80);
      const accountHolder = String(body.accountHolder || '').trim().slice(0, 120);
      if (!bankName || !accountNumber || !accountHolder) return errorJson('Data rekening pencairan belum lengkap', 400);
      const sql = db(env);
      const partners = await sql.query(`select id from affiliate_partners where user_id = $1 and enabled = true limit 1`, [user.id]) as any[];
      if (!partners[0]) return errorJson('Program affiliate belum aktif di server', 403);
      const available = await sql.query(`select coalesce(sum(amount_minor), 0)::bigint as total from affiliate_commissions where affiliate_id = $1 and status = 'approved'`, [partners[0].id]) as any[];
      const amount = Number(available[0]?.total || 0);
      if (amount < 20000) return errorJson('Minimum pencairan affiliate adalah Rp20.000', 400);
      const payout = await sql.query(
        `insert into affiliate_payouts (affiliate_id, amount_minor, bank_name, account_number, account_holder)
         values ($1, $2, $3, $4, $5) returning id, amount_minor, status, requested_at`,
        [partners[0].id, amount, bankName, accountNumber, accountHolder]
      );
      await sql.query(`update affiliate_commissions set status = 'pending', payout_id = $2 where affiliate_id = $1 and status = 'approved' and payout_id is null`, [partners[0].id, payout[0].id]);
      return json({ payout: payout[0] }, 201);
    }

    if (path === '/api/webhooks/clerk' && method === 'POST') {
      return errorJson('Clerk webhook sudah dinonaktifkan; autentikasi memakai Google OAuth langsung.', 410);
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
        `update payments set status = $2, paid_at = case when $2 = 'paid' then coalesce(paid_at, now()) else paid_at end,
         archived_at = case when $2 = 'paid' then null when $2 = 'expired' then coalesce(archived_at, now()) else archived_at end,
         receipt_reviewed_at = case when $2 in ('paid', 'failed', 'expired', 'refunded') then coalesce(receipt_reviewed_at, now()) else receipt_reviewed_at end,
         raw_event = $3::jsonb, updated_at = now() where invoice_number = $1 and status is distinct from $2 returning id, user_id, child_id, plan_key, referral_code, discount_code, amount_minor, created_at`,
        [String(event.order_id), paymentStatus, JSON.stringify(event)]
      ) as { id: string; user_id: string; child_id: string | null; plan_key: string; referral_code: string | null; discount_code: string | null; amount_minor: number; created_at: string }[];
      if (updated[0]?.discount_code) {
        if (paymentStatus === 'paid') {
          const targets = await sql.query(
            `select id, discount_code_id, status
               from discount_code_redemptions
              where payment_id = $1 and status in ('reserved', 'released')`,
            [updated[0].id],
          ) as Array<{ id: string; discount_code_id: string; status: string }>;
          if (targets.length) {
            await sql.query(
              `update discount_code_redemptions
                  set status = 'settled', settled_at = coalesce(settled_at, now())
                where id = any($1)`,
              [targets.map((t) => t.id)],
            );
            const adj = new Map<string, { reserved: number; redeemed: number }>();
            for (const t of targets) {
              const cur = adj.get(t.discount_code_id) || { reserved: 0, redeemed: 0 };
              if (t.status === 'reserved') cur.reserved += 1;
              cur.redeemed += 1;
              adj.set(t.discount_code_id, cur);
            }
            for (const [codeId, delta] of adj.entries()) {
              await sql.query(
                `update discount_codes
                    set reserved_count = max(0, reserved_count - $2),
                        redeemed_count = redeemed_count + $3,
                        updated_at = now()
                  where id = $1`,
                [codeId, delta.reserved, delta.redeemed],
              );
            }
          }
        } else if (['failed', 'expired', 'refunded'].includes(paymentStatus)) {
          const released = await sql.query(
            `update discount_code_redemptions
                set status = 'released'
              where payment_id = $1 and status = 'reserved'
              returning discount_code_id`,
            [updated[0].id],
          ) as Array<{ discount_code_id: string }>;
          const relCounts = new Map<string, number>();
          for (const r of released) relCounts.set(r.discount_code_id, (relCounts.get(r.discount_code_id) || 0) + 1);
          for (const [codeId, delta] of relCounts.entries()) {
            await sql.query(
              `update discount_codes set reserved_count = max(0, reserved_count - $2), updated_at = now() where id = $1`,
              [codeId, delta],
            );
          }
        }
      }
      if (paymentStatus === 'paid' && updated[0]) {
        const plan = plans[updated[0].plan_key];
        let proEntitlementGranted = false;
        if (plan?.kind === 'stars') {
          const childId = String(updated[0].child_id || event.custom_field1 || event.child_id || '').trim();
          if (childId && plan.stars) {
            await sql.query(`update children set total_stars = total_stars + $1, updated_at = now() where id = $2 and user_id = $3`, [plan.stars, childId, updated[0].user_id]);
          }
        } else {
          const revocation = await sql.query(`select pro_revoked_at from users where id = $1`, [updated[0].user_id]) as Array<{ pro_revoked_at: string | null }>;
          if (revocation[0]?.pro_revoked_at && new Date(updated[0].created_at).getTime() <= new Date(revocation[0].pro_revoked_at).getTime()) {
            await sql.query(`insert into admin_audit_logs (action, target_user_id, metadata) values ('payment_after_pro_revocation', $1, $2::jsonb)`, [updated[0].user_id, JSON.stringify({ invoice: String(event.order_id), paymentId: updated[0].id })]);
          } else {
            const subMonths = Number(plan?.months || 1);
            const midtransEndsAt = subMonths >= 999 ? null : new Date(Date.now() + subMonths * 30 * 86400000).toISOString();
            await sql.query(
              `insert into subscriptions (user_id, provider, provider_subscription_id, plan_key, status, starts_at, ends_at)
               values ($1, 'midtrans', $2, $3, 'active', now(), $4)
               on conflict (provider_subscription_id) do update set status = 'active', updated_at = now()`,
              [updated[0].user_id, String(event.order_id), updated[0].plan_key, midtransEndsAt]
            );
            await sql.query(`update users set tier = 'pro', updated_at = now() where id = $1`, [updated[0].user_id]);
            proEntitlementGranted = true;
          }
        }
        if (updated[0].referral_code && plan?.kind !== 'stars' && proEntitlementGranted) {
          await sql.query(
            `insert into affiliate_commissions (affiliate_id, payment_id, amount_minor, commission_percent, status)
             select ap.id, $1, round(($2::numeric * ap.commission_percent) / 100), ap.commission_percent, 'approved'
             from affiliate_partners ap where (upper(ap.code) = upper($3) or lower(ap.custom_slug) = lower($3)) and ap.enabled = true
             on conflict (payment_id) do nothing`,
            [updated[0].id, updated[0].amount_minor, updated[0].referral_code]
          );
          await sql.query(
            `update affiliate_leads set status = 'pro_active', converted_at = coalesce(converted_at, now()), updated_at = now()
             where user_id = $1 and upper(referral_code) = upper($2)`,
            [updated[0].user_id, updated[0].referral_code]
          );
        }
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
      const planKey = body.starPackId ? `stars_${String(body.starPackId)}` : String(body.planId || '');
      const configuredPlan = plans[planKey];
      const currentPrice = configuredPlan?.kind === 'stars' ? null : await currentProPlan(env, planKey);
      const plan = configuredPlan && currentPrice ? { ...configuredPlan, amountIdr: currentPrice.priceIdr } : configuredPlan;
      if (!plan) return errorJson('Paket PRO tidak valid', 400);
      if (plan.kind !== 'stars' && Number(body.expectedPriceIdr) !== plan.amountIdr) {
        return errorJson('Harga paket berubah. Tutup lalu buka ulang halaman pembayaran untuk melihat harga terbaru.', 409);
      }
      const paymentMethod = String(body.paymentMethod || 'qris');
      const selectedBank = String(body.selectedBank || 'mandiri');
      const selectedEwallet = String(body.selectedEwallet || 'gopay');
      const bankVaMap: Record<string, string> = {
        mandiri: 'echannel',
        bri: 'bri_va',
        bni: 'bni_va',
        permata: 'permata_va',
        cimb: 'cimb_va',
        bca: 'bca_va',
      };
      const enabledPayments: Record<string, string[]> = {
        qris: ['gopay', 'other_qris'],
        bank_va: [bankVaMap[selectedBank] || `${selectedBank}_va`],
        ewallet: [selectedEwallet],
        card: ['credit_card'],
      };
      if (!enabledPayments[paymentMethod]) return errorJson('Metode pembayaran tidak didukung', 400);
      const sql = db(env);
      const childId = plan.kind === 'stars' ? String(body.childId || '').trim() : '';
      if (plan.kind === 'stars') {
        if (!isUuid(childId)) return errorJson('Profil santri untuk pembelian bintang tidak valid', 400);
        const child = await sql.query(`select id from children where id = $1 and user_id = $2 limit 1`, [childId, user.id]);
        if (!child[0]) return errorJson('Profil santri untuk pembelian bintang tidak valid', 400);
      }
      const referral = plan.kind === 'stars' ? '' : String(body.referralCode || '').trim().slice(0, 32);
      const affiliate = referral ? await sql.query(`select code from affiliate_partners where (upper(code) = upper($1) or lower(custom_slug) = lower($1)) and enabled = true limit 1`, [referral]) as { code: string }[] : [];
      const discountRows = !affiliate[0] && referral && plan.kind !== 'stars'
        ? await sql.query(`select id, code, discount_percent from discount_codes where upper(code) = upper($1) and active = true and (plan_key is null or plan_key = $2) and starts_at <= now() and (expires_at is null or expires_at > now()) and redeemed_count + reserved_count < max_redemptions limit 1`, [referral, planKey]) as { id: string; code: string; discount_percent: number }[]
        : [];
      const discount = affiliate[0] ? 10 : Number(discountRows[0]?.discount_percent || 0);
      if (plan.kind !== 'stars' && Number(body.expectedDiscountPercent) !== discount) {
        return errorJson('Diskon checkout berubah. Periksa kembali kode dan total pembayaran sebelum melanjutkan.', 409);
      }
      const discountCode = discountRows[0]?.code || null;
      const discountId = discountRows[0]?.id || null;
      const baseAmount = plan.amountIdr;
      const discountAmount = Math.round(baseAmount * discount / 100);
      const netAmount = Math.max(1000, baseAmount - discountAmount);
      const transactionFee = midtransTransactionFee(paymentMethod, selectedEwallet, netAmount);
      const grossAmount = netAmount + transactionFee;
      const existing = await sql.query(
        `select invoice_number, payment_method, raw_event from payments
         where user_id = $1 and plan_key = $2
           and provider = 'midtrans' and status = 'pending' and archived_at is null
           and created_at > now() - interval '30 minutes'
           and coalesce(discount_code, '') = coalesce($3, '')
           and amount_minor = $4
         order by created_at desc limit 1`,
        [user.id, planKey, discountCode, netAmount]
      ) as any[];
      const existingToken = existing[0]?.raw_event?.token;
      if (existing[0] && !existingToken) {
        await expirePendingPaymentsWithRelease(sql, `invoice_number = $1 and provider = 'midtrans' and status = 'pending'`, [existing[0].invoice_number]);
      }
      const orderId = existingToken ? existing[0].invoice_number : `CT-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
      if (existing[0] && existingToken) {
        return json({ orderId, baseAmount: netAmount, transactionFee, grossAmount, snapToken: existingToken, redirectUrl: existing[0].raw_event?.redirect_url, snapClientKey: env.MIDTRANS_CLIENT_KEY, midtransIsProduction: env.MIDTRANS_IS_PRODUCTION === 'true', discountPercent: discount, discountCode, reused: true, existingPaymentMethod: existing[0].payment_method || 'qris' }, 200);
      }
      if (discountId) {
        const reserved = await sql.query(`update discount_codes set reserved_count = reserved_count + 1, updated_at = now() where id = $1 and active = true and redeemed_count + reserved_count < max_redemptions returning id`, [discountId]) as { id: string }[];
        if (!reserved[0]) return errorJson('Kuota diskon baru saja habis digunakan', 409);
      }
      let inserted: { id: string }[] = [];
      try {
        inserted = await sql.query(`insert into payments (user_id, child_id, provider, provider_payment_id, invoice_number, plan_key, payment_method, amount_minor, base_amount_minor, discount_code, discount_percent, discount_amount_minor, transaction_fee_minor, affiliate_commission_minor, currency, status, referral_code) values ($1, $2, 'midtrans', $3, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'IDR', 'pending', $13) returning id`, [user.id, childId || null, orderId, planKey, paymentMethod, netAmount, baseAmount, discountCode, discount || null, discountAmount || null, transactionFee, affiliate[0] ? Math.round(netAmount * 0.1) : 0, affiliate[0]?.code || null]) as { id: string }[];
        if (discountId && inserted[0]) await sql.query(`insert into discount_code_redemptions (discount_code_id, payment_id, user_id) values ($1, $2, $3)`, [discountId, inserted[0].id, user.id]);
      } catch (error) {
        if (inserted[0]) await sql.query(`update payments set status = 'failed', updated_at = now() where id = $1`, [inserted[0].id]);
        if (discountId) await sql.query(`update discount_codes set reserved_count = greatest(0, reserved_count - 1), updated_at = now() where id = $1`, [discountId]);
        throw error;
      }
      if (affiliate[0]) {
        await sql.query(`update affiliate_leads set status = 'checkout_started', updated_at = now() where user_id = $1 and upper(referral_code) = upper($2)`, [user.id, affiliate[0].code]);
      }
      const endpoint = env.MIDTRANS_IS_PRODUCTION === 'true' ? 'https://app.midtrans.com/snap/v1/transactions' : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
      const auth = btoa(`${env.MIDTRANS_SERVER_KEY}:`);
      const upstream = await fetch(endpoint, { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Basic ${auth}` }, body: JSON.stringify({ transaction_details: { order_id: orderId, gross_amount: grossAmount }, customer_details: { first_name: user.display_name || 'Pelanggan', email: user.email || undefined }, item_details: [{ id: planKey, price: grossAmount, quantity: 1, name: plan.name }], custom_field1: plan.kind === 'stars' ? String(body.childId || '') : undefined, enabled_payments: enabledPayments[paymentMethod] }) });
      const payload = await upstream.json() as any;
      if (!upstream.ok || !payload.token) {
        if (discountId && inserted[0]) {
          await sql.query(`update discount_code_redemptions set status = 'released' where payment_id = $1 and status = 'reserved'`, [inserted[0].id]);
          await sql.query(`update discount_codes set reserved_count = greatest(0, reserved_count - 1), updated_at = now() where id = $1`, [discountId]);
        }
        await sql.query(`update payments set status = 'failed', raw_event = $2::jsonb, updated_at = now() where invoice_number = $1`, [orderId, JSON.stringify(payload)]);
        return errorJson('Midtrans gagal membuat checkout', 502);
      }
      await sql.query(`update payments set raw_event = $2::jsonb, updated_at = now() where invoice_number = $1`, [orderId, JSON.stringify(payload)]);
      return json({
        orderId,
        baseAmount: netAmount,
        transactionFee,
        grossAmount,
        snapToken: payload.token,
        redirectUrl: payload.redirect_url,
        // Client key is intended for browser-side Snap initialization; the
        // server key never leaves this Worker.
        snapClientKey: env.MIDTRANS_CLIENT_KEY,
        midtransIsProduction: env.MIDTRANS_IS_PRODUCTION === 'true',
        discountPercent: discount,
        discountCode,
      }, 201);
    }

    if (path === '/api/payments/midtrans/status' && method === 'GET') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const orderId = String(url.searchParams.get('orderId') || '').trim();
      if (!orderId || orderId.length > 100) return errorJson('Order ID pembayaran tidak valid', 400);
      const payments = await db(env).query(
        `select id, invoice_number, plan_key, amount_minor, currency, status, paid_at, created_at, updated_at
         from payments where invoice_number = $1 and user_id = $2 limit 1`,
        [orderId, user.id]
      ) as Array<Record<string, unknown>>;
      if (!payments[0]) return errorJson('Invoice pembayaran tidak ditemukan', 404);
      return json({ payment: payments[0] });
    }

    if (path === '/api/payments/google-play/verify' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      const purchaseToken = String(body.purchaseToken || '').trim();
      const productId = String(body.productId || '').trim();
      const productType = body.productType === 'subs' ? 'subs' : 'inapp';
      const orderId = String(body.orderId || `GP-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`).trim().slice(0, 120);
      const childId = String(body.childId || '').trim();
      // planKey / starPackId from the client are intentionally ignored. The
      // entitlement is derived only from the productId Google verified.

      if (!purchaseToken || !productId) return errorJson('Data pembelian Google Play tidak lengkap.', 400);
      if (!env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON) {
        return errorJson('Verifikasi Google Play Billing di server belum dikonfigurasi (GOOGLE_PLAY_SERVICE_ACCOUNT_JSON).', 503);
      }

      const catalog = googlePlayProducts[productId];
      if (!catalog) return errorJson('Produk Google Play tidak dikenali.', 400);
      if (catalog.productType !== productType) {
        return errorJson('Tipe produk Google Play tidak cocok dengan katalog server.', 400);
      }
      const resolvedPlanKey = catalog.planKey;
      const plan = plans[resolvedPlanKey];
      if (!plan) return errorJson('Katalog paket server belum sinkron dengan produk Google Play.', 500);

      let sa: { client_email?: string; private_key?: string };
      try {
        sa = JSON.parse(env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON);
      } catch {
        return errorJson('Konfigurasi GOOGLE_PLAY_SERVICE_ACCOUNT_JSON tidak valid.', 500);
      }
      if (!sa.client_email || !sa.private_key) {
        return errorJson('Kredensial Service Account Google Play tidak lengkap.', 500);
      }

      const pkgName = env.GOOGLE_PLAY_PACKAGE_NAME || 'id.sch.brightacademy.cahayatahfidz';
      const pemBody = sa.private_key
        .replace(/-----BEGIN PRIVATE KEY-----/g, '')
        .replace(/-----END PRIVATE KEY-----/g, '')
        .replace(/\s+/g, '');
      const keyBytes = Uint8Array.from(atob(pemBody), (c) => c.charCodeAt(0));
      const privateKey = await crypto.subtle.importKey(
        'pkcs8',
        keyBytes.buffer,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const nowSec = Math.floor(Date.now() / 1000);
      const b64u = (obj: unknown) =>
        btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
      const unsignedJwt = `${b64u({ alg: 'RS256', typ: 'JWT' })}.${b64u({
        iss: sa.client_email,
        scope: 'https://www.googleapis.com/auth/androidpublisher',
        aud: 'https://oauth2.googleapis.com/token',
        iat: nowSec,
        exp: nowSec + 3600,
      })}`;
      const sigBuf = await crypto.subtle.sign(
        'RSASSA-PKCS1-v1_5',
        privateKey,
        new TextEncoder().encode(unsignedJwt)
      );
      const sigB64u = btoa(String.fromCharCode(...new Uint8Array(sigBuf)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');
      const oauthRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
          assertion: `${unsignedJwt}.${sigB64u}`,
        }),
      });
      const oauthJson = await oauthRes.json().catch(() => ({})) as { access_token?: string; error_description?: string };
      if (!oauthRes.ok || !oauthJson.access_token) {
        return errorJson(oauthJson.error_description || 'Gagal otorisasi Google Play Developer API.', 502);
      }

      const verifyUrl = productType === 'subs'
        ? `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(pkgName)}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`
        : `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(pkgName)}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}`;
      const gpRes = await fetch(verifyUrl, {
        headers: { Authorization: `Bearer ${oauthJson.access_token}` },
      });
      const gpData = await gpRes.json().catch(() => ({})) as Record<string, unknown>;
      if (!gpRes.ok) {
        return errorJson('Pembelian Google Play tidak valid atau belum terkonfirmasi.', 400);
      }

      let googleExpiry: string | null = null;
      if (productType === 'subs') {
        const subState = String(gpData.subscriptionState || '');
        if (subState !== 'SUBSCRIPTION_STATE_ACTIVE' && subState !== 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD') {
          return errorJson(`Status langganan Google Play belum aktif (${subState || 'unknown'}).`, 402);
        }
        const lineItems = Array.isArray(gpData.lineItems) ? gpData.lineItems as Array<Record<string, unknown>> : [];
        const lineProductId = String(lineItems[0]?.productId || '');
        if (lineProductId && lineProductId !== productId) {
          return errorJson('Produk langganan Google Play tidak cocok dengan pembelian.', 400);
        }
        const expiryRaw = String(lineItems[0]?.expiryTime || gpData.expiryTime || '');
        if (expiryRaw && Number.isFinite(Date.parse(expiryRaw))) {
          googleExpiry = new Date(expiryRaw).toISOString();
        }
      } else if (Number(gpData.purchaseState) !== 0) {
        return errorJson('Pembelian Google Play belum berstatus lunas.', 402);
      }

      const sql = db(env);
      // Full token: truncating to 96 chars made distinct purchases collide.
      const providerPaymentId = `gp:${purchaseToken}`;

      if (plan.kind === 'stars') {
        if (!isUuid(childId)) return errorJson('Profil anak untuk paket bintang tidak valid.', 400);
        const owned = await sql.query(
          `select id from children where id = $1 and user_id = $2 limit 1`,
          [childId, user.id]
        ) as Array<{ id: string }>;
        if (!owned[0]) return errorJson('Profil anak tidak ditemukan pada akun ini.', 404);
      }

      // Record the payment and grant the entitlement in one statement. If any
      // part fails, the payment row rolls back too, so a replay can retry the
      // whole purchase instead of being stuck as "already processed" without
      // stars or PRO.
      const months = Number(plan.months || 1);
      const computedEndsAt = googleExpiry || (months >= 999 ? null : new Date(Date.now() + months * 30 * 86400000).toISOString());
      let insertedCount = 0;
      let gpStarsBalance: number | null = null;
      let tierChanged = 0;
      const insertedPay = await sql.query(
        `insert into payments (user_id, child_id, provider, provider_payment_id, invoice_number, plan_key, payment_method, amount_minor, base_amount_minor, currency, status, paid_at, raw_event)
         values ($1, $2, 'google_play', $3, $4, $5, 'google_play_billing', $6, $6, 'IDR', 'paid', now(), $7)
         on conflict do nothing
         returning id, user_id, child_id, plan_key`,
        [user.id, childId || null, providerPaymentId, orderId, resolvedPlanKey, plan.amountIdr, JSON.stringify({ productId, productType, gpData })]
      ) as Array<{ id: string; user_id: string; child_id: string | null; plan_key: string }>;
      if (insertedPay[0]) {
        insertedCount = 1;
        if ((plan.kind || 'pro') === 'stars' && insertedPay[0].child_id) {
          const starsUp = await sql.query(
            `update children set total_stars = total_stars + $1, updated_at = now()
              where id = $2 and user_id = $3 returning total_stars`,
            [plan.stars || 0, insertedPay[0].child_id, insertedPay[0].user_id]
          ) as Array<{ total_stars: number }>;
          gpStarsBalance = starsUp[0] ? Number(starsUp[0].total_stars) : null;
        } else if ((plan.kind || 'pro') !== 'stars') {
          await sql.query(
            `insert into subscriptions (user_id, provider, provider_subscription_id, plan_key, status, starts_at, ends_at)
             values ($1, 'google_play', $2, $3, 'active', now(), $4)
             on conflict (provider_subscription_id) do update set
               status = 'active',
               ends_at = coalesce(excluded.ends_at, subscriptions.ends_at),
               updated_at = now()`,
            [user.id, providerPaymentId, resolvedPlanKey, computedEndsAt]
          );
          const tierUp = await sql.query(
            `update users set tier = 'pro', updated_at = now() where id = $1 returning id`,
            [user.id]
          );
          tierChanged = tierUp.length;
        }
      }
      const granted = [{ inserted_count: insertedCount, stars_balance: gpStarsBalance, tier_changed: tierChanged }];

      if (!Number(granted[0]?.inserted_count)) {
        const existing = await sql.query(
          `select user_id, plan_key from payments where provider_payment_id = $1 limit 1`,
          [providerPaymentId]
        ) as Array<{ user_id: string; plan_key: string }>;
        if (!existing[0]) return errorJson('Pembelian Google Play tidak dapat dicatat.', 500);
        if (existing[0].user_id !== user.id) {
          return errorJson('Pembelian ini sudah terhubung ke akun lain.', 409);
        }
        // Keep PRO subscriptions in sync on renewal/re-verification with the
        // same purchaseToken (extend ends_at and ensure tier = 'pro'), while
        // never re-crediting consumable star packs.
        if (plan.kind !== 'stars') {
          const months = Number(plan.months || 1);
          const fallbackEnds = months >= 999 ? null : new Date(Date.now() + months * 30 * 86400000).toISOString();
          const targetEnds = googleExpiry || fallbackEnds;
          await sql.query(
            `insert into subscriptions (user_id, provider, provider_subscription_id, plan_key, status, starts_at, ends_at)
             values ($1, 'google_play', $2, $3, 'active', now(), $4)
             on conflict (provider_subscription_id) do update set
               status = 'active',
               ends_at = case
                 when $5 >= 999 then null
                 when $6 is not null then max(coalesce(subscriptions.ends_at, $6), $6)
                 else subscriptions.ends_at
               end,
               updated_at = now()`,
            [user.id, providerPaymentId, resolvedPlanKey, targetEnds, months, googleExpiry]
          );
          await sql.query(`update users set tier = 'pro', updated_at = now() where id = $1`, [user.id]);
        }
        let starsBalance: number | null = null;
        if (plan.kind === 'stars' && childId) {
          const rows = await sql.query(
            `select total_stars from children where id = $1 and user_id = $2 limit 1`,
            [childId, user.id]
          ) as Array<{ total_stars: number }>;
          starsBalance = rows[0] ? Number(rows[0].total_stars) : null;
        }
        return json({
          ok: true,
          provider: 'google_play',
          planKey: existing[0].plan_key,
          alreadyProcessed: true,
          starsBalance,
          message: 'Pembelian ini sudah pernah diproses.',
        });
      }

      const starsBalance = plan.kind === 'stars' && granted[0]?.stars_balance != null
        ? Number(granted[0].stars_balance)
        : null;

      return json({
        ok: true,
        provider: 'google_play',
        planKey: resolvedPlanKey,
        starsBalance,
        message: 'Pembelian Google Play berhasil diverifikasi dan diaktifkan.',
      });
    }

    if (path === '/api/admin/me' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      return admin instanceof Response ? admin : json({ admin });
    }

    if (path === '/api/admin/pricing/plans' && method === 'PUT') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const planKey = String(body.planKey || '');
      if (!Object.hasOwn(SUBSCRIPTION_PLANS, planKey)) return errorJson('Paket PRO tidak valid', 400);
      const priceIdr = Number(body.priceIdr);
      const originalPriceIdr = body.originalPriceIdr == null || body.originalPriceIdr === '' ? null : Number(body.originalPriceIdr);
      if (!Number.isSafeInteger(priceIdr) || priceIdr < 1000 || priceIdr > 100000000) return errorJson('Harga aktif harus antara Rp 1.000 dan Rp 100.000.000', 400);
      if (originalPriceIdr !== null && (!Number.isSafeInteger(originalPriceIdr) || originalPriceIdr <= priceIdr || originalPriceIdr > 100000000)) return errorJson('Harga coret harus lebih besar dari harga aktif', 400);
      const rows = await db(env).query(
        `insert into subscription_plan_prices (plan_key, price_idr, original_price_idr, updated_by)
         values ($1, $2, $3, $4)
         on conflict (plan_key) do update set price_idr = excluded.price_idr,
           original_price_idr = excluded.original_price_idr, updated_by = excluded.updated_by, updated_at = now()
         returning plan_key, price_idr, original_price_idr`,
        [planKey, priceIdr, originalPriceIdr, admin.id],
      ) as PlanPriceRow[];
      if (rows[0]) {
        await db(env).query(
          `insert into admin_audit_logs (actor_user_id, action, metadata)
           values ($1, 'subscription_plan_price_changed', $2)`,
          [admin.id, JSON.stringify({ planKey: rows[0].plan_key, priceIdr: rows[0].price_idr, originalPriceIdr: rows[0].original_price_idr })],
        );
      }
      return json({ plan: publishedPlans(rows).find(plan => plan.id === planKey) });
    }

    if (path === '/api/admin/users' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const { limit, offset } = adminPage(url);
      const users = await db(env).query(
        `select u.id, u.clerk_user_id, u.email, u.display_name, u.phone, u.role, u.tier,
                u.is_suspended, u.suspended_reason, u.created_at, u.updated_at,
                (select c.id from children c where c.user_id = u.id order by c.created_at asc limit 1) as child_id,
                (select c.name from children c where c.user_id = u.id order by c.created_at asc limit 1) as child_name,
                (select c.total_stars from children c where c.user_id = u.id order by c.created_at asc limit 1) as total_stars,
                (select c.total_xp from children c where c.user_id = u.id order by c.created_at asc limit 1) as total_xp,
                (select c.streak_days from children c where c.user_id = u.id order by c.created_at asc limit 1) as streak_days,
                (select c.learning_level from children c where c.user_id = u.id order by c.created_at asc limit 1) as learning_level,
                (select s.plan_key from subscriptions s where s.user_id = u.id and s.status = 'active' and (s.ends_at is null or s.ends_at > now()) order by s.created_at desc limit 1) as active_plan_key,
                (select s.ends_at from subscriptions s where s.user_id = u.id and s.status = 'active' and (s.ends_at is null or s.ends_at > now()) order by s.created_at desc limit 1) as subscription_ends_at
         from users u
         order by u.created_at desc, u.id desc limit $1 offset $2`, [limit + 1, offset]
      ) as any[];
      const userIds = users.slice(0, limit).map((u) => u.id);
      const loginRows = userIds.length
        ? await db(env).query(
            `select id, user_id, created_at, ip_address, user_agent
               from user_login_events
              where user_id = any($1)
              order by created_at desc`,
            [userIds]
          ) as any[]
        : [];
      const loginsByUser = new Map<string, any[]>();
      for (const le of loginRows) {
        const list = loginsByUser.get(le.user_id) || [];
        if (list.length < 20) {
          list.push({
            id: le.id,
            timestamp: le.created_at,
            ipAddress: le.ip_address || 'unknown',
            device: le.user_agent || 'unknown',
            location: 'Unknown',
            status: 'success',
            isSuspicious: false,
          });
          loginsByUser.set(le.user_id, list);
        }
      }
      for (const u of users) u.login_history = loginsByUser.get(u.id) || [];
      const result = paged(users, limit, offset);
      return json({ users: result.rows, page: result.page });
    }

    if (path === '/api/admin/subscriptions' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const { limit, offset } = adminPage(url);
      const subscriptions = await db(env).query(
        `select s.id, s.user_id, s.provider, s.provider_subscription_id, s.plan_key, s.status,
                s.starts_at, s.ends_at, s.created_at, u.display_name, u.email, u.phone
         from subscriptions s join users u on u.id = s.user_id
         order by s.created_at desc, s.id desc limit $1 offset $2`, [limit + 1, offset]
      );
      const result = paged(subscriptions, limit, offset);
      return json({ subscriptions: result.rows, page: result.page });
    }

    if (path === '/api/admin/children' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const { limit, offset } = adminPage(url);
      const children = await db(env).query(
        `select c.id, c.user_id, c.name, c.learning_level,
                coalesce((select sum(rl.stars_delta) from reward_ledger rl where rl.child_id = c.id), 0)::int as total_stars,
                coalesce((select sum(rl.xp_delta) from reward_ledger rl where rl.child_id = c.id), 0)::int as total_xp,
                c.streak_days, c.created_at, c.updated_at,
                coalesce((select count(*) from learning_events le where le.child_id = c.id and le.status = 'verified'), 0)::int as learning_event_count,
                coalesce((select count(*) from recordings r where r.child_id = c.id and r.evaluation_status = 'verified'), 0)::int as recording_count,
                coalesce((select count(*) from mastery_states ms where ms.child_id = c.id), 0)::int as mastery_state_count,
                coalesce((select count(*) from mastery_states ms where ms.child_id = c.id and (ms.state->>'status' = 'needs_review' or coalesce(nullif(ms.state->>'mastery', '')::numeric, 0) < 70)), 0)::int as weak_ayah_count,
                coalesce((select count(*) from calendar_states cs, json_each(coalesce(json_extract(cs.state, '$.examSchedules'), '[]')) exam where cs.child_id = c.id and json_extract(exam.value, '$.status') = 'passed'), 0) as passed_exam_count
           from children c
          order by c.updated_at desc, c.id desc limit $1 offset $2`, [limit + 1, offset]
      );
      const result = paged(children, limit, offset);
      return json({ children: result.rows, page: result.page, source: 'neon' });
    }

    const adminChildReportMatch = path.match(/^\/api\/admin\/children\/([^/]+)\/report$/);
    if (adminChildReportMatch && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const childId = decodeURIComponent(adminChildReportMatch[1]);
      if (!isUuid(childId)) return errorJson('ID profil anak tidak valid', 400);
      const sql = db(env);
      const childRows = await sql.query(
        `select c.id, c.user_id, c.name, c.learning_level,
                coalesce((select sum(rl.stars_delta) from reward_ledger rl where rl.child_id = c.id), 0)::int as total_stars,
                coalesce((select sum(rl.xp_delta) from reward_ledger rl where rl.child_id = c.id), 0)::int as total_xp,
                c.streak_days, c.created_at, c.updated_at
           from children c where c.id = $1 limit 1`, [childId]
      );
      if (!childRows[0]) return errorJson('Profil santri tidak ditemukan', 404);
      const [mastery, progress, events, recordings, calendar] = await Promise.all([
        sql.query(`select node_id, state, version, updated_at from mastery_states where child_id = $1 order by updated_at desc`, [childId]),
        Promise.resolve([]),
        sql.query(`select id, event_type, feature_key, resource_key, value_numeric, metadata, created_at from learning_events where child_id = $1 and status = 'verified' order by created_at desc limit 200`, [childId]),
        sql.query(`select id, object_key, mime_type, byte_size, storage_provider, duration_seconds, score, evaluation_status, transcript, evaluation_metadata, created_at from recordings where child_id = $1 and evaluation_status = 'verified' order by created_at desc limit 100`, [childId]),
        sql.query(`select state, version, updated_at from calendar_states where child_id = $1 limit 1`, [childId]),
      ]);
      const state = calendar[0]?.state && typeof calendar[0].state === 'object' ? calendar[0].state as any : {};
      const exams = Array.isArray(state.examSchedules) ? state.examSchedules : [];
      const weakAyahs = mastery.filter((row: any) => {
        const value = row.state && typeof row.state === 'object' ? row.state : {};
        return Number(value.mastery || 0) < 70 || value.status === 'needs_review';
      });
      return json({ child: childRows[0], mastery, weakAyahs, progress, events, recordings, exams, calendarUpdatedAt: calendar[0]?.updated_at || null, source: 'neon' });
    }

    if (path === '/api/admin/reports' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const sql = db(env);
      const since30d = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
      const [users, payments, subscriptions, children, regRows, monthlyRows, leRows, recRows] = await Promise.all([
        sql.query(`select count(*) as total, count(*) filter (where tier = 'pro' and exists (select 1 from subscriptions s where s.user_id = users.id and s.status = 'active' and (s.ends_at is null or s.ends_at > now()))) as pro, count(*) filter (where is_suspended = 1) as suspended from users`),
        sql.query(`select count(*) as total, count(*) filter (where status = 'paid' and archived_at is null and provider not in ('admin_manual','admin_verified')) as paid, coalesce(sum(amount_minor) filter (where status = 'paid' and archived_at is null and provider not in ('admin_manual','admin_verified')), 0) as revenue from payments`),
        sql.query(`select count(*) as active from subscriptions where status = 'active' and (ends_at is null or ends_at > now())`),
        sql.query(`select count(*) as total, coalesce((select sum(stars_delta) from reward_ledger), 0) as stars, coalesce((select sum(xp_delta) from reward_ledger), 0) as xp from children`),
        sql.query(`
          select substr(created_at, 1, 10) as day, count(*) as signups,
                 count(*) filter (where tier = 'pro') as pro
          from users where substr(created_at, 1, 10) >= $1
          group by substr(created_at, 1, 10)
        `, [since30d]),
        sql.query(`
          select substr(created_at, 1, 7) as ym,
                 count(*) as signups,
                 count(*) filter (where tier = 'pro') as pro,
                 count(*) filter (where tier <> 'pro') as free
          from users
          group by substr(created_at, 1, 7)
          order by ym desc limit 12
        `),
        sql.query(`
          select substr(created_at, 1, 10) as day,
                 cast(strftime('%H', created_at) as integer) as hr,
                 child_id, event_type
          from learning_events where status = 'verified'
        `),
        sql.query(`
          select substr(created_at, 1, 10) as day,
                 cast(strftime('%H', created_at) as integer) as hr,
                 child_id
          from recordings where evaluation_status = 'verified'
        `),
      ]);
      const dayKeys: string[] = [];
      for (let d = 29; d >= 0; d -= 1) {
        dayKeys.push(new Date(Date.now() - d * 86400000).toISOString().slice(0, 10));
      }
      const regByDay = new Map((regRows as any[]).map((r) => [r.day, r]));
      const registrations = dayKeys.map((day) => {
        const r = regByDay.get(day);
        const signups = Number(r?.signups || 0);
        const pro = Number(r?.pro || 0);
        return { day, signups, pro, free: signups - pro };
      });
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const monthlyRegistrations = (monthlyRows as any[]).map((r) => {
        const [y, m] = String(r.ym || '').split('-');
        const mIdx = Math.max(0, Math.min(11, Number(m) - 1));
        return { label: `${monthNames[mIdx]} ${y.slice(-2)}`, month: `${r.ym}-01`, signups: Number(r.signups || 0), pro: Number(r.pro || 0), free: Number(r.free || 0) };
      });
      const actMap = new Map<string, { santri: Set<string>; sessions: number; recordings: number; ayahs: number; games: number; ai: number }>();
      const ensureAct = (day: string) => {
        let cur = actMap.get(day);
        if (!cur) { cur = { santri: new Set(), sessions: 0, recordings: 0, ayahs: 0, games: 0, ai: 0 }; actMap.set(day, cur); }
        return cur;
      };
      const peakMap = new Map<string, { santri: Set<string>; sesi: number; audio: number }>();
      const hourBucket = (hr: number) =>
        hr >= 4 && hr <= 5 ? '04:00 - 06:00' :
        hr >= 6 && hr <= 8 ? '06:00 - 09:00' :
        hr >= 9 && hr <= 11 ? '09:00 - 12:00' :
        hr >= 12 && hr <= 14 ? '12:00 - 15:00' :
        hr >= 15 && hr <= 17 ? '15:00 - 18:00' :
        hr >= 18 && hr <= 20 ? '18:00 - 20:30' : '20:30 - 04:00';
      const ensurePeak = (b: string) => {
        let cur = peakMap.get(b);
        if (!cur) { cur = { santri: new Set(), sesi: 0, audio: 0 }; peakMap.set(b, cur); }
        return cur;
      };
      for (const ev of leRows as any[]) {
        if (ev.day >= since30d) {
          const a = ensureAct(ev.day);
          if (ev.child_id) a.santri.add(ev.child_id);
          if (['progress_update', 'practice_session'].includes(ev.event_type)) a.sessions += 1;
          if (ev.event_type === 'audio_recording') a.recordings += 1;
          if (ev.event_type === 'ayah_completed') a.ayahs += 1;
          if (ev.event_type === 'game_session') a.games += 1;
          if (ev.event_type === 'ai_correction') a.ai += 1;
        }
        const p = ensurePeak(hourBucket(Number(ev.hr || 0)));
        if (ev.child_id) p.santri.add(ev.child_id);
        p.sesi += 1;
      }
      for (const rec of recRows as any[]) {
        if (rec.day >= since30d) {
          const a = ensureAct(rec.day);
          if (rec.child_id) a.santri.add(rec.child_id);
          a.recordings += 1;
        }
        const p = ensurePeak(hourBucket(Number(rec.hr || 0)));
        if (rec.child_id) p.santri.add(rec.child_id);
        p.sesi += 1;
        p.audio += 1;
      }
      const activities = dayKeys.map((day) => {
        const a = actMap.get(day);
        return {
          day,
          active_santri: a ? a.santri.size : 0,
          practice_sessions: a ? a.sessions : 0,
          audio_recordings: a ? a.recordings : 0,
          ayahs_memorized: a ? a.ayahs : 0,
          game_sessions: a ? a.games : 0,
          ai_corrections: a ? a.ai : 0,
        };
      });
      const peakHours = Array.from(peakMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([hour, p]) => ({ hour, santri_aktif: p.santri.size, sesi_belajar: p.sesi, audio_disetor: p.audio }));
      return json({ report: {
        users: users[0] || {}, payments: payments[0] || {}, subscriptions: subscriptions[0] || {}, children: children[0] || {},
        registrationTrend: registrations,
        registrationMonthly: monthlyRegistrations,
        activityTrend: activities,
        peakHours,
        analyticsSource: 'neon_aggregate',
      } });
    }

    if (path === '/api/broadcasts' && method === 'GET') {
      const broadcasts = await db(env).query(
        `select id, title, category, audience, content, badge, priority, media_type,
                media_url, media_caption, action_label, action_target,
                is_push_notification, status, author_admin, created_at, sent_at
         from admin_broadcasts where status = 'published'
         order by created_at desc limit 50`
      );
      return json({ broadcasts });
    }

    if (path === '/api/daily-encouragements' && method === 'GET') {
      const sql = db(env);
      const [quotes, settings] = await Promise.all([
        sql.query(`select id, quote_key, source, arabic_text, translation_indo, encouragement_message, category, recommended_time, tag_label from daily_encouragements where active = true order by recommended_time, updated_at desc`),
        sql.query(`select setting_value from app_settings where setting_key = 'daily_push' limit 1`),
      ]);
      return json({ quotes, settings: settings[0]?.setting_value || null });
    }

    if (path === '/api/admin/daily-encouragements' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const sql = db(env);
      const [quotes, settings] = await Promise.all([
        sql.query(`select id, quote_key, source, arabic_text, translation_indo, encouragement_message, category, recommended_time, tag_label, active, updated_at from daily_encouragements order by recommended_time, updated_at desc`),
        sql.query(`select setting_value, updated_at from app_settings where setting_key = 'daily_push' limit 1`),
      ]);
      return json({ quotes, settings: settings[0]?.setting_value || null, settingsUpdatedAt: settings[0]?.updated_at || null });
    }

    if (path === '/api/admin/daily-push-settings' && method === 'PUT') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const settings = body.settings && typeof body.settings === 'object' ? body.settings : body;
      const safeSettings = { autoPushEnabled: Boolean(settings.autoPushEnabled), scheduledSlots: Array.isArray(settings.scheduledSlots) ? settings.scheduledSlots.slice(0, 12) : [], totalNotificationsSent: Number(settings.totalNotificationsSent || 0), lastSentAt: settings.lastSentAt || null };
      await db(env).query(`insert into app_settings (setting_key, setting_value, updated_by, updated_at) values ('daily_push', $1::jsonb, $2, now()) on conflict (setting_key) do update set setting_value = excluded.setting_value, updated_by = excluded.updated_by, updated_at = now()`, [JSON.stringify(safeSettings), admin.id]);
      await db(env).query(`insert into admin_audit_logs (actor_user_id, action, metadata) values ($1, 'update_daily_push_settings', $2::jsonb)`, [admin.id, JSON.stringify({ autoPushEnabled: safeSettings.autoPushEnabled, slotCount: safeSettings.scheduledSlots.length })]);
      return json({ settings: safeSettings });
    }

    if (path === '/api/admin/daily-encouragements' && method === 'PUT') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const quote = body.quote || body;
      const quoteKey = String(quote.quoteKey || quote.id || '').trim().slice(0, 120);
      if (!quoteKey || !String(quote.translationIndo || '').trim() || !String(quote.encouragementMessage || '').trim()) return errorJson('Quote key, terjemahan, dan pesan wajib diisi', 400);
      const row = await db(env).query(`insert into daily_encouragements (quote_key, source, arabic_text, translation_indo, encouragement_message, category, recommended_time, tag_label, active, updated_by, updated_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now()) on conflict (quote_key) do update set source=excluded.source, arabic_text=excluded.arabic_text, translation_indo=excluded.translation_indo, encouragement_message=excluded.encouragement_message, category=excluded.category, recommended_time=excluded.recommended_time, tag_label=excluded.tag_label, active=excluded.active, updated_by=excluded.updated_by, updated_at=now() returning *`, [quoteKey, String(quote.source || '').slice(0, 200) || null, String(quote.arabicText || '').slice(0, 1000) || null, String(quote.translationIndo).trim().slice(0, 2000), String(quote.encouragementMessage).trim().slice(0, 2000), String(quote.category || 'adab_santri').slice(0, 80), String(quote.recommendedTime || '07:00').slice(0, 20), String(quote.tagLabel || 'Penyemangat').slice(0, 80), quote.active !== false, admin.id]);
      return json({ quote: row[0] });
    }

    if (path === '/api/admin/daily-encouragements/send' && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const title = String(body.title || 'Penyemangat Harian Cahaya Tahfiz').slice(0, 160);
      const content = String(body.content || '').trim().slice(0, 5000);
      if (!content) return errorJson('Pesan penyemangat wajib diisi', 400);
      const row = await db(env).query(`insert into admin_broadcasts (title, category, audience, content, badge, priority, is_push_notification, status, author_admin, created_by, sent_at) values ($1, 'daily_encouragement', $2, $3, 'Penyemangat Harian', 'normal', false, 'published', $4, $5, now()) returning *`, [title, String(body.audience || 'all'), content, admin.display_name || admin.email || 'Admin', admin.id]) as any[];
      await db(env).query(`insert into admin_audit_logs (actor_user_id, action, metadata) values ($1, 'send_daily_encouragement', $2::jsonb)`, [admin.id, JSON.stringify({ broadcastId: row[0]?.id, audience: body.audience || 'all' })]);
      return json({ broadcast: row[0] }, 201);
    }

    if (path === '/api/admin/push/test' && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) {
        return errorJson('Web Push belum dikonfigurasi lengkap', 503);
      }
      const subs = await db(env).query(
        `select id, endpoint, p256dh, auth from push_subscriptions where user_id = $1 order by updated_at desc limit 5`,
        [admin.id]
      ) as Array<{ id: string; endpoint: string; p256dh: string; auth: string }>;
      if (!subs.length) {
        return errorJson('Perangkat admin ini belum terdaftar untuk Web Push. Aktifkan notifikasi terlebih dahulu.', 404);
      }
      let sent = 0;
      let failed = 0;
      let lastStatus = 0;
      for (const sub of subs) {
        try {
          if (sub.endpoint.startsWith('fcm://')) {
            if (!env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON) throw new Error('FCM service account belum dikonfigurasi');
            lastStatus = await deliverFcmPush(
              env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON,
              sub.endpoint.slice(6),
              { title: '🔔 Tes Push Cahaya Tahfidz', body: 'Push notification Android FCM dari server Cloudflare aktif.', url: '/#/myquran', tag: `admin-test-${Date.now()}` }
            );
          } else {
            lastStatus = await deliverWebPush(
              sub,
              { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT },
              { title: '🔔 Tes Push Cahaya Tahfidz', body: 'Push notification dari server Cloudflare aktif dan berjalan normal.', url: '/#/myquran', tag: `admin-test-${Date.now()}` }
            );
          }
          if (lastStatus >= 200 && lastStatus < 300) sent += 1;
          else {
            failed += 1;
            if (lastStatus === 404 || lastStatus === 410) {
              await db(env).query(`delete from push_subscriptions where id = $1`, [sub.id]);
            }
          }
        } catch {
          failed += 1;
        }
      }
      return json({ ok: sent > 0, sent, failed, total: subs.length, lastStatus });
    }

    if (path === '/api/admin/broadcasts' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const { limit, offset } = adminPage(url);
      const broadcasts = await db(env).query(
        `select id, title, category, audience, content, badge, priority, media_type,
                media_url, media_caption, action_label, action_target,
                is_push_notification, status, author_admin, created_at, sent_at
         from admin_broadcasts order by created_at desc, id desc limit $1 offset $2`, [limit + 1, offset]
      ) as any[];
      const result = paged(broadcasts, limit, offset);
      const ids = result.rows.map((r: any) => r.id);
      const [jobStatsRows, subCountRows] = await Promise.all([
        ids.length
          ? db(env).query(
              `select broadcast_id,
                      count(*) filter (where status in ('queued','processing')) as queued,
                      count(*) filter (where status = 'delivered') as delivered,
                      count(*) filter (where status = 'failed') as failed
                 from push_delivery_jobs
                where broadcast_id = any($1)
                group by broadcast_id`,
              [ids]
            ) as Promise<any[]>
          : Promise.resolve([]),
        db(env).query(`select count(*) as total from push_subscriptions`) as Promise<Array<{ total: number }>>,
      ]);
      const statsMap = new Map(jobStatsRows.map((s) => [s.broadcast_id, { queued: Number(s.queued || 0), delivered: Number(s.delivered || 0), failed: Number(s.failed || 0) }]));
      for (const row of result.rows as any[]) {
        row.push_stats = statsMap.get(row.id) || { queued: 0, delivered: 0, failed: 0 };
      }
      return json({ broadcasts: result.rows, page: result.page, subscriberCount: Number(subCountRows[0]?.total || 0) });
    }

    if (path === '/api/admin/broadcasts' && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const required = ['title', 'content', 'category', 'audience'];
      if (required.some((key) => !String(body[key] || '').trim())) return errorJson('Judul, isi, kategori, dan sasaran wajib diisi', 400);
      if (!['all', 'wali_santri', 'santri_aktif', 'free_users', 'pro_users'].includes(String(body.audience))) return errorJson('Sasaran broadcast tidak valid', 400);
      const pushRequested = body.isPushNotification === true && String(body.status || 'published') === 'published';
      if (pushRequested && (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT)) return errorJson('Web Push belum dikonfigurasi lengkap', 503);
      const row = await db(env).query(
        `insert into admin_broadcasts
          (title, category, audience, content, badge, priority, media_type, media_url, media_caption, action_label, action_target, is_push_notification, status, author_admin, created_by, sent_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,case when $13 = 'published' then now() else null end)
         returning *`,
        [String(body.title).trim().slice(0, 160), String(body.category), String(body.audience), String(body.content).trim().slice(0, 5000), String(body.badge || '').slice(0, 80) || null, String(body.priority || 'normal'), String(body.mediaType || 'none'), String(body.mediaUrl || '').slice(0, 1000) || null, String(body.mediaCaption || '').slice(0, 300) || null, String(body.actionLabel || '').slice(0, 80) || null, String(body.actionTarget || '').slice(0, 80) || null, pushRequested, String(body.status || 'published'), admin.display_name || admin.email || 'Admin', admin.id]
      ) as any[];
      const queuedPush = pushRequested ? await queueBroadcastPush(env, row[0].id, String(body.audience)) : 0;
      await db(env).query(`insert into admin_audit_logs (actor_user_id, action, metadata) values ($1, 'create_broadcast', $2::jsonb)`, [admin.id, JSON.stringify({ broadcastId: row[0]?.id, title: body.title })]);
      return json({ broadcast: row[0], queuedPush }, 201);
    }

    const broadcastDeleteMatch = path.match(/^\/api\/admin\/broadcasts\/([^/]+)$/);
    if (broadcastDeleteMatch && method === 'DELETE') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const broadcastId = uuidParamOrError(decodeURIComponent(broadcastDeleteMatch[1]));
      if (broadcastId instanceof Response) return broadcastId;
      const rows = await db(env).query(`update admin_broadcasts set status = 'archived' where id = $1 and status <> 'archived' returning id, title`, [broadcastId]) as any[];
      if (!rows[0]) return errorJson('Broadcast tidak ditemukan', 404);
      await db(env).query(`insert into admin_audit_logs (actor_user_id, action, metadata) values ($1, 'delete_broadcast', $2::jsonb)`, [admin.id, JSON.stringify({ broadcastId: rows[0].id, title: rows[0].title })]);
      return json({ ok: true });
    }

    if (path === '/api/admin/audit' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['finance', 'admin', 'super_admin']);
      if (denied) return denied;
      const { limit, offset } = adminPage(url);
      const logs = await db(env).query(
        `select l.id, l.action, l.target_user_id, l.metadata, l.created_at,
                a.display_name as actor_name, t.display_name as target_name, t.email as target_email
         from admin_audit_logs l
         left join users a on a.id = l.actor_user_id
         left join users t on t.id = l.target_user_id
         order by l.created_at desc, l.id desc limit $1 offset $2`, [limit + 1, offset]
      );
      const result = paged(logs, limit, offset);
      return json({ logs: result.rows, page: result.page });
    }

    if (path === '/api/admin/alerts' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['finance', 'admin', 'super_admin']);
      if (denied) return denied;
      const sql = db(env);
      const [pendingRows, ipRows, proofRows, alertStateRows] = await Promise.all([
        sql.query(`
          select p.id, p.user_id, p.plan_key, p.invoice_number, p.provider, p.amount_minor, p.currency,
                 p.created_at, substr(p.created_at, 1, 10) as day_key, u.display_name
          from payments p join users u on u.id = p.user_id
          where p.status = 'pending' and p.archived_at is null and p.created_at > now() - interval '24 hours'
          order by p.created_at asc
        `),
        sql.query(`
          select u.id, u.display_name, u.email, u.last_seen_ip, u.last_seen_at
          from users u
          where u.last_seen_ip is not null and u.last_seen_ip not in ('127.0.0.1', '::1')
            and u.last_seen_at > now() - interval '24 hours' and u.is_suspended = false
          order by u.last_seen_at desc
        `),
        sql.query(`
          select p.id, p.user_id, p.invoice_number, p.rrn, p.receipt_hash, p.created_at, u.display_name
          from payments p join users u on u.id = p.user_id
          where p.archived_at is null and (nullif(trim(p.rrn), '') is not null or nullif(trim(p.receipt_hash), '') is not null)
          order by p.created_at asc
        `),
        sql.query(`select alert_id, is_dismissed, is_resolved from admin_alert_states`),
      ]);
      const alertStates = new Map((alertStateRows as any[]).map((s) => [s.alert_id, s]));
      const shortHash = async (val: string) => {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(val));
        return Array.from(new Uint8Array(buf)).slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
      };
      const pendingGroups = new Map<string, any[]>();
      for (const r of pendingRows as any[]) {
        const k = `${r.user_id}:${r.plan_key}:${r.day_key}`;
        const list = pendingGroups.get(k) || [];
        list.push(r);
        pendingGroups.set(k, list);
      }
      const paymentAlerts: any[] = [];
      for (const [k, list] of pendingGroups.entries()) {
        if (list.length < 2) continue;
        const id = `pending-repeat-${await shortHash(k)}`;
        const st = alertStates.get(id);
        paymentAlerts.push({
          id,
          type: 'duplicate_transfer_proof',
          severity: list.length >= 3 ? 'critical' : 'warning',
          title: 'Percobaan pembayaran berulang untuk invoice yang belum selesai',
          description: `${list.length} invoice pending untuk pengguna yang sama, paket ${list[0].plan_key} dalam 24 jam terakhir.`,
          timestamp: list[0].created_at,
          detected_at: new Date().toISOString(),
          indicators: list.map((p) => `Invoice ${p.invoice_number} · ${p.provider} · ${p.amount_minor} ${p.currency}`),
          affected_transaction_ids: list.map((p) => p.id),
          affected_user_ids: Array.from(new Set(list.map((p) => p.user_id))),
          affected_user_name: list[0].display_name,
          is_dismissed: Boolean(st?.is_dismissed),
          is_resolved: Boolean(st?.is_resolved),
          recommended_action: 'Periksa apakah checkout lama masih valid; gunakan kembali invoice pending atau arsipkan invoice uji yang tidak valid.',
        });
      }
      const ipGroups = new Map<string, any[]>();
      for (const u of ipRows as any[]) {
        const list = ipGroups.get(u.last_seen_ip) || [];
        list.push(u);
        ipGroups.set(u.last_seen_ip, list);
      }
      const ipAlerts: any[] = [];
      for (const [ip, list] of ipGroups.entries()) {
        if (list.length < 2) continue;
        const id = `same-ip-${await shortHash(ip)}`;
        const st = alertStates.get(id);
        ipAlerts.push({
          id,
          type: 'rapid_registrations_same_ip',
          severity: list.length >= 4 ? 'critical' : 'warning',
          title: 'Beberapa akun aktif dari alamat IP yang sama',
          description: `${list.length} akun tercatat dari IP yang sama dalam 24 jam terakhir.`,
          timestamp: list[0].last_seen_at,
          detected_at: new Date().toISOString(),
          indicators: list.map((u) => `${u.display_name} · ${u.email || 'tanpa email'}`),
          affected_user_ids: list.map((u) => u.id),
          ip_address: ip,
          is_dismissed: Boolean(st?.is_dismissed),
          is_resolved: Boolean(st?.is_resolved),
          recommended_action: 'Verifikasi akun terkait dan suspend hanya jika pola benar-benar mencurigakan.',
        });
      }
      const proofGroups = new Map<string, any[]>();
      for (const p of proofRows as any[]) {
        const key = String(p.rrn || '').trim().toLowerCase() || String(p.receipt_hash || '').trim();
        if (!key) continue;
        const list = proofGroups.get(key) || [];
        list.push(p);
        proofGroups.set(key, list);
      }
      const proofAlerts: any[] = [];
      for (const [key, list] of proofGroups.entries()) {
        if (list.length <= 1) continue;
        const id = `duplicate-proof-${await shortHash(key)}`;
        const st = alertStates.get(id);
        proofAlerts.push({
          id,
          type: 'duplicate_transfer_proof',
          severity: 'critical',
          title: 'Bukti transfer atau RRN terduplikasi',
          description: `${list.length} transaksi memakai RRN/hash bukti yang sama.`,
          timestamp: list[0].created_at,
          detected_at: new Date().toISOString(),
          indicators: list.map((p) => `Invoice ${p.invoice_number} · ${p.rrn || `hash:${String(p.receipt_hash || '').slice(0, 12)}`}`),
          affected_transaction_ids: list.map((p) => p.id),
          affected_user_ids: Array.from(new Set(list.map((p) => p.user_id))),
          affected_user_name: list[0].display_name,
          is_dismissed: Boolean(st?.is_dismissed),
          is_resolved: Boolean(st?.is_resolved),
          recommended_action: 'Tahan verifikasi dan cocokkan mutasi bank sebelum menyetujui salah satu klaim.',
          duplicate_rrn: list.find((p) => p.rrn)?.rrn || null,
        });
      }
      return json({ alerts: [...paymentAlerts, ...proofAlerts, ...ipAlerts] });
    }

    const alertStateMatch = path.match(/^\/api\/admin\/alerts\/([^/]+)$/);
    if (alertStateMatch && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['finance', 'admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const state = String(body.state || 'dismissed');
      if (!['dismissed', 'resolved'].includes(state)) return errorJson('Status peringatan tidak valid', 400);
      const alertId = decodeURIComponent(alertStateMatch[1]);
      await db(env).query(`insert into admin_alert_states (alert_id, is_dismissed, is_resolved, updated_by) values ($1, $2, $3, $4) on conflict (alert_id) do update set is_dismissed = excluded.is_dismissed, is_resolved = excluded.is_resolved, updated_by = excluded.updated_by, updated_at = now()`, [alertId, true, state === 'resolved', admin.id]);
      await db(env).query(`insert into admin_audit_logs (actor_user_id, action, metadata) values ($1, $2, $3::jsonb)`, [admin.id, `alert_${state}`, JSON.stringify({ alertId })]);
      return json({ ok: true });
    }

    if (path === '/api/admin/payments' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const { limit, offset } = adminPage(url);
      const payments = await db(env).query(
        `select p.id, p.user_id, p.provider_payment_id, p.invoice_number, p.provider, p.payment_method, p.plan_key, p.amount_minor,
                p.transaction_fee_minor, p.affiliate_commission_minor, p.currency,
                p.status, p.referral_code, p.paid_at, p.created_at, p.updated_at, p.raw_event,
                p.receipt_reviewed_at, p.receipt_reviewed_by, p.rrn, p.receipt_hash, p.receipt_url,
                u.display_name, u.email, u.phone
         from payments p join users u on u.id = p.user_id
         where p.archived_at is null
         order by p.created_at desc, p.id desc limit $1 offset $2`, [limit + 1, offset]
      );
      const result = paged(payments, limit, offset);
      return json({ payments: result.rows, page: result.page });
    }

    const paymentEvidenceMatch = path.match(/^\/api\/admin\/payments\/([^/]+)\/evidence$/);
    if (paymentEvidenceMatch && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['finance', 'admin', 'super_admin']);
      if (denied) return denied;
      const paymentId = uuidParamOrError(decodeURIComponent(paymentEvidenceMatch[1]));
      if (paymentId instanceof Response) return paymentId;
      const body = await readJson(request);
      const rrn = String(body.rrn || '').trim().slice(0, 120) || null;
      const receiptHash = String(body.receiptHash || '').trim().slice(0, 200) || null;
      const receiptUrl = String(body.receiptUrl || '').trim().slice(0, 1000) || null;
      if (!rrn && !receiptHash && !receiptUrl) return errorJson('RRN, hash, atau URL bukti wajib diisi', 400);
      const sql = db(env);
      const rows = await sql.query(
        `update payments set rrn = $2, receipt_hash = $3, receipt_url = $4, updated_at = now()
         where id = $1 and archived_at is null returning id, user_id, invoice_number, rrn, receipt_hash, receipt_url`,
        [paymentId, rrn, receiptHash, receiptUrl]
      ) as any[];
      if (!rows[0]) return errorJson('Pembayaran tidak ditemukan', 404);
      await sql.query(`insert into admin_audit_logs (actor_user_id, target_user_id, action, metadata) values ($1, $2, 'payment_evidence_updated', $3::jsonb)`, [admin.id, rows[0].user_id, JSON.stringify({ paymentId: rows[0].id, invoice: rows[0].invoice_number, hasRrn: Boolean(rrn), hasHash: Boolean(receiptHash), hasUrl: Boolean(receiptUrl) })]);
      return json({ payment: rows[0] });
    }

    const paymentReviewMatch = path.match(/^\/api\/admin\/payments\/([^/]+)\/review$/);
    if (paymentReviewMatch && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['finance', 'admin', 'super_admin']);
      if (denied) return denied;
      const paymentId = uuidParamOrError(decodeURIComponent(paymentReviewMatch[1]));
      if (paymentId instanceof Response) return paymentId;
      const sql = db(env);
      const rows = await sql.query(
        `update payments set receipt_reviewed_at = coalesce(receipt_reviewed_at, now()), receipt_reviewed_by = $2, updated_at = now()
         where id = $1 and archived_at is null returning id, user_id, receipt_reviewed_at`,
        [paymentId, admin.id]
      ) as any[];
      if (!rows[0]) return errorJson('Pembayaran tidak ditemukan', 404);
      await sql.query(`insert into admin_audit_logs (actor_user_id, target_user_id, action, metadata) values ($1, $2, 'payment_receipt_reviewed', $3::jsonb)`, [admin.id, rows[0].user_id, JSON.stringify({ paymentId: rows[0].id })]);
      return json({ payment: rows[0] });
    }

    if (path === '/api/admin/payments/bulk' && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['finance', 'admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const ids = Array.isArray(body.paymentIds) ? body.paymentIds.map((id: unknown) => String(id)).filter(Boolean).slice(0, 100) : [];
      const action = String(body.action || '');
      if (!ids.length || !['cancel', 'archive'].includes(action)) return errorJson('Aksi bulk atau transaksi tidak valid', 400);
      const sql = db(env);
      const placeholders = ids.map((_, index) => `$${index + 1}`).join(', ');
      const rows = action === 'archive'
        ? await sql.query(`update payments set archived_at = now(), updated_at = now() where id::text in (${placeholders}) and archived_at is null and receipt_reviewed_at is not null returning id, user_id, status`, ids) as any[]
        : await sql.query(`update payments set status = 'failed', paid_at = null, updated_at = now() where id::text in (${placeholders}) and archived_at is null and receipt_reviewed_at is not null and status = 'pending' and provider <> 'midtrans' returning id, user_id, status`, ids) as any[];
      for (const row of rows) {
        await sql.query(`insert into admin_audit_logs (actor_user_id, target_user_id, action, metadata) values ($1, $2, $3, $4::jsonb)`, [admin.id, row.user_id, action === 'archive' ? 'payment_archived' : 'payment_cancelled', JSON.stringify({ paymentId: row.id, reason: body.reason || null })]);
      }
      return json({ ok: true, action, affected: rows.length, skipped: ids.length - rows.length });
    }

    if (path === '/api/admin/affiliate/payouts' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['finance', 'admin', 'super_admin']);
      if (denied) return denied;
      const payouts = await db(env).query(
        `select p.id, p.amount_minor, p.bank_name, p.account_number, p.account_holder,
                p.status, p.provider_status, p.payout_reference, p.admin_notes, p.requested_at, p.processed_at,
                ap.code, u.email, u.display_name
         from affiliate_payouts p join affiliate_partners ap on ap.id = p.affiliate_id
         join users u on u.id = ap.user_id order by p.requested_at desc limit 500`
      );
      return json({ payouts, irisConfigured: Boolean(env.MIDTRANS_IRIS_API_KEY) });
    }

    const affiliateLinkAdminMatch = path.match(/^\/api\/admin\/affiliate\/partners\/([^/]+)\/link$/);
    if (affiliateLinkAdminMatch && method === 'PUT') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const targetId = uuidParamOrError(decodeURIComponent(affiliateLinkAdminMatch[1]));
      if (targetId instanceof Response) return targetId;
      const result = await updateAffiliateLink(env, targetId, String(body.slug || ''), String(body.prefix || 'reff'));
      if (result.ok) await db(env).query(`insert into admin_audit_logs (actor_user_id,target_user_id,action,metadata) values ($1,$2,'affiliate_link_changed',$3::jsonb)`, [admin.id, targetId, JSON.stringify({ slug: body.slug, prefix: body.prefix })]);
      return result;
    }

    if (path === '/api/admin/affiliate/stats' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['finance', 'admin', 'super_admin']);
      if (denied) return denied;
      const sql = db(env);
      const { limit, offset } = adminPage(url);
      const partners = await sql.query(
        `select ap.id, ap.code, ap.custom_slug, ap.link_prefix, ap.commission_percent, ap.enabled,
                u.id as user_id, u.email, u.display_name, u.phone,
                (select count(*)::int from affiliate_leads al where al.affiliate_id = ap.id) as referrals_count,
                (select coalesce(sum(ac.amount_minor), 0)::bigint from affiliate_commissions ac
                 where ac.affiliate_id = ap.id and ac.status in ('pending', 'approved', 'paid')) as commission_amount,
                (select coalesce(sum(ac.amount_minor), 0)::bigint from affiliate_commissions ac
                 where ac.affiliate_id = ap.id and ac.status = 'approved') as pending_amount,
                (select coalesce(sum(ac.amount_minor), 0)::bigint from affiliate_commissions ac
                 where ac.affiliate_id = ap.id and ac.status = 'paid') as paid_amount,
                (select coalesce(sum(p.amount_minor), 0)::bigint from payments p
                 where upper(coalesce(p.referral_code, '')) = upper(ap.code) and p.status = 'paid') as total_gmv
         from affiliate_partners ap join users u on u.id = ap.user_id
         order by ap.created_at desc, ap.id desc limit $1 offset $2`, [limit + 1, offset]
      ) as any[];
      const totals = await sql.query(
        `select count(*) filter (where ap.enabled)::int as active_partners_count,
                count(distinct al.user_id) filter (where al.user_id is not null)::int as recruited_students_count,
                coalesce((select sum(amount_minor) from affiliate_commissions where status in ('pending', 'approved', 'paid')), 0)::bigint as total_earnings,
                coalesce((select sum(amount_minor) from affiliate_commissions where status = 'approved'), 0)::bigint as pending_balance,
                coalesce((select sum(amount_minor) from affiliate_commissions where status = 'paid'), 0)::bigint as paid_out,
                coalesce((select sum(p.amount_minor) from payments p where p.status = 'paid' and p.referral_code is not null), 0)::bigint as total_gmv
         from affiliate_partners ap left join affiliate_leads al on al.affiliate_id = ap.id`
      ) as any[];
      return json({
        totals: {
          activePartnersCount: Number(totals[0]?.active_partners_count || 0),
          recruitedStudentsCount: Number(totals[0]?.recruited_students_count || 0),
          totalEarnings: Number(totals[0]?.total_earnings || 0),
          pendingBalance: Number(totals[0]?.pending_balance || 0),
          paidOut: Number(totals[0]?.paid_out || 0),
          totalGmv: Number(totals[0]?.total_gmv || 0),
        },
        partners: paged(partners, limit, offset).rows,
        page: paged(partners, limit, offset).page,
      });
    }

    const payoutDispatchMatch = path.match(/^\/api\/admin\/affiliate\/payouts\/([^/]+)\/dispatch$/);
    if (payoutDispatchMatch && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['finance', 'admin', 'super_admin']);
      if (denied) return denied;
      if (!env.MIDTRANS_IRIS_API_KEY) return errorJson('Payout otomatis belum aktif: MIDTRANS_IRIS_API_KEY belum dikonfigurasi untuk Midtrans Iris.', 503);
      const payoutId = uuidParamOrError(decodeURIComponent(payoutDispatchMatch[1]));
      if (payoutId instanceof Response) return payoutId;
      const sql = db(env);
      const rows = await sql.query(
        `select p.id, p.amount_minor, p.bank_name, p.account_number, p.account_holder, p.status, p.payout_reference
         from affiliate_payouts p where p.id = $1 and p.status in ('requested', 'approved') limit 1`,
        [payoutId]
      ) as any[];
      if (!rows[0]) return errorJson('Payout tidak ditemukan, sudah selesai, atau tidak dapat dikirim ulang.', 404);
      if (rows[0].payout_reference) return json({ payout: rows[0], reused: true });
      const bank = String(rows[0].bank_name || '').toLowerCase().replace(/[^a-z]/g, '');
      const beneficiaryBank = bank.includes('bca') ? 'bca' : bank.includes('mandiri') ? 'mandiri' : bank.includes('bni') ? 'bni' : bank.includes('bri') ? 'bri' : bank.includes('cimb') ? 'cimb' : bank.includes('danamon') ? 'danamon' : bank;
      const reference = `AFF-${String(rows[0].id).slice(0, 8)}-${Date.now()}`;
      const baseUrl = env.MIDTRANS_IRIS_BASE_URL || (env.MIDTRANS_IS_PRODUCTION === 'true' ? 'https://app.midtrans.com/iris/api/v1' : 'https://app.sandbox.midtrans.com/iris/api/v1');
      const response = await fetch(`${baseUrl.replace(/\/$/, '')}/payouts`, {
        method: 'POST',
        headers: {
          authorization: `Basic ${btoa(`${env.MIDTRANS_IRIS_API_KEY}:`)}`,
          'content-type': 'application/json',
          'x-idempotency-key': reference,
        },
        body: JSON.stringify({ payouts: [{ beneficiary_name: rows[0].account_holder, beneficiary_account: rows[0].account_number, beneficiary_bank: beneficiaryBank, amount: Number(rows[0].amount_minor), notes: `Affiliate payout ${reference}` }] }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) return errorJson(`Midtrans Iris menolak payout (${response.status}). Periksa bank, saldo Iris, dan status API key.`, 502);
      const irisReference = String(payload.payouts?.[0]?.reference_no || payload.reference_no || reference).slice(0, 120);
      const updated = await sql.query(`update affiliate_payouts set status = 'approved', provider_status = 'submitted', payout_reference = $2, admin_notes = $3, updated_at = now() where id = $1 returning id, amount_minor, status, provider_status, payout_reference`, [rows[0].id, irisReference, 'Dikirim ke Midtrans Iris; menunggu status pencairan provider.']) as any[];
      await sql.query(`insert into admin_audit_logs (actor_user_id, action, metadata) values ($1, 'affiliate_payout_dispatched', $2::jsonb)`, [admin.id, JSON.stringify({ payoutId: rows[0].id, reference: irisReference })]);
      return json({ payout: updated[0], provider: 'midtrans_iris' });
    }

    const payoutReconcileMatch = path.match(/^\/api\/admin\/affiliate\/payouts\/([^/]+)\/reconcile$/);
    if (payoutReconcileMatch && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['finance', 'admin', 'super_admin']);
      if (denied) return denied;
      if (!env.MIDTRANS_IRIS_API_KEY) return errorJson('Midtrans Iris belum dikonfigurasi', 503);
      const payoutId = uuidParamOrError(decodeURIComponent(payoutReconcileMatch[1]));
      if (payoutId instanceof Response) return payoutId;
      const sql = db(env);
      const rows = await sql.query(`select id, payout_reference from affiliate_payouts where id = $1 and payout_reference is not null limit 1`, [payoutId]) as any[];
      if (!rows[0]) return errorJson('Payout belum memiliki reference provider', 404);
      const baseUrl = env.MIDTRANS_IRIS_BASE_URL || (env.MIDTRANS_IS_PRODUCTION === 'true' ? 'https://app.midtrans.com/iris/api/v1' : 'https://app.sandbox.midtrans.com/iris/api/v1');
      const response = await fetch(`${baseUrl.replace(/\/$/, '')}/payouts/${encodeURIComponent(rows[0].payout_reference)}`, { headers: { authorization: `Basic ${btoa(`${env.MIDTRANS_IRIS_API_KEY}:`)}`, accept: 'application/json' } });
      const payload = await response.json().catch(() => ({})) as any;
      if (!response.ok) return errorJson(`Status Midtrans Iris gagal dibaca (${response.status})`, 502);
      const providerStatus = String(payload.status || payload.payout?.status || '').toLowerCase();
      const paid = ['paid', 'completed', 'success'].includes(providerStatus);
      const failed = ['failed', 'rejected', 'cancelled'].includes(providerStatus);
      const updated = await sql.query(`update affiliate_payouts set provider_status = $2, status = case when $2 = 'paid' then 'paid' when $2 = 'failed' then 'rejected' else status end, processed_at = case when $2 in ('paid','failed') then coalesce(processed_at, now()) else processed_at end, updated_at = now() where id = $1 returning id, status, provider_status, payout_reference`, [rows[0].id, paid ? 'paid' : failed ? 'failed' : 'pending']) as any[];
      if (paid) await sql.query(`update affiliate_commissions set status = 'paid', paid_at = coalesce(paid_at, now()) where payout_id = $1 and status = 'pending'`, [rows[0].id]);
      if (failed) await sql.query(`update affiliate_commissions set status = 'approved', payout_id = null where payout_id = $1 and status = 'pending'`, [rows[0].id]);
      await sql.query(`insert into admin_audit_logs (actor_user_id, action, metadata) values ($1, 'affiliate_payout_reconciled', $2::jsonb)`, [admin.id, JSON.stringify({ payoutId: rows[0].id, providerStatus })]);
      return json({ payout: updated[0], providerStatus });
    }

    const payoutMatch = path.match(/^\/api\/admin\/affiliate\/payouts\/([^/]+)\/process$/);
    if (payoutMatch && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['finance', 'admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const status = ['approved', 'paid', 'rejected', 'cancelled'].includes(String(body.status)) ? String(body.status) : '';
      if (!status) return errorJson('Status payout tidak valid', 400);
      const reference = String(body.reference || '').trim().slice(0, 120) || null;
      const payoutId = uuidParamOrError(decodeURIComponent(payoutMatch[1]));
      if (payoutId instanceof Response) return payoutId;
      const sql = db(env);
      const rows = await sql.query(
        `update affiliate_payouts set status = $2,
         provider_status = case when $2 = 'paid' then 'manual_paid' when $2 in ('rejected', 'cancelled') then 'failed' else provider_status end,
         payout_reference = coalesce($3, payout_reference),
         admin_notes = $4, processed_at = case when $2 in ('paid', 'rejected', 'cancelled') then now() else processed_at end,
         updated_at = now() where id = $1 and status in ('requested', 'approved') returning id, affiliate_id, amount_minor, status`,
        [payoutId, status, reference, String(body.notes || '').slice(0, 500) || null]
      ) as any[];
      if (!rows[0]) return errorJson('Payout tidak ditemukan atau sudah diproses', 404);
      if (status === 'paid') {
        await sql.query(`update affiliate_commissions set status = 'paid', paid_at = now() where payout_id = $1 and status = 'pending'`, [rows[0].id]);
      } else if (status === 'rejected' || status === 'cancelled') {
        await sql.query(`update affiliate_commissions set status = 'approved', payout_id = null where payout_id = $1 and status = 'pending'`, [rows[0].id]);
      }
      await sql.query(`insert into admin_audit_logs (actor_user_id, action, metadata) values ($1, 'affiliate_payout_process', $2::jsonb)`, [admin.id, JSON.stringify({ payoutId: rows[0].id, status, reference })]);
      return json({ payout: rows[0] });
    }

    const suspendMatch = path.match(/^\/api\/admin\/users\/([^/]+)\/suspend$/);
    if (suspendMatch && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const suspended = Boolean(body.suspended);
      const reason = String(body.reason || '').trim().slice(0, 500) || null;
      const sql = db(env);
      const targetKey = decodeURIComponent(suspendMatch[1]);
      const targets = await sql.query(`select id, role, is_suspended from users where id::text = $1 or lower(email) = lower($1) limit 1`, [targetKey]) as Array<{ id: string; role: string; is_suspended: boolean }>;
      const target = targets[0];
      if (!target) return errorJson('Pengguna tidak ditemukan', 404);
      const policyError = suspendUserError(admin.role, admin.id, target.role, target.id);
      if (policyError) return errorJson(policyError, target.id === admin.id ? 400 : 403);
      if (suspended && target.role === 'super_admin' && !target.is_suspended) {
        const count = await sql.query(`select count(*)::int as count from users where role = 'super_admin' and is_suspended = false`) as Array<{ count: number }>;
        if (Number(count[0]?.count || 0) <= 1) return errorJson('Super admin aktif terakhir tidak dapat ditangguhkan', 400);
      }
      const rows = await sql.query(
        `update users set is_suspended = $2, suspended_reason = $3, updated_at = now()
         where id = $1
         returning id, clerk_user_id, is_suspended, suspended_reason`,
        [target.id, suspended, suspended ? reason : null]
      ) as any[];
      if (!rows[0]) return errorJson('Pengguna tidak ditemukan', 404);
      await sql.query(`insert into admin_audit_logs (actor_user_id, action, target_user_id, metadata) values ($1, $2, $3, $4::jsonb)`, [admin.id, suspended ? 'user_suspend' : 'user_reactivate', rows[0].id, JSON.stringify({ reason })]);
      return json({ user: rows[0] });
    }

    const resetMatch = path.match(/^\/api\/admin\/users\/([^/]+)\/reset-password$/);
    if (resetMatch && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      if (!env.CLERK_SECRET_KEY) return errorJson('CLERK_SECRET_KEY belum dikonfigurasi', 503);
      const body = await readJson(request);
      const password = String(body.password || '');
      const reason = String(body.reason || '').trim().slice(0, 500);
      if (password.length < 8) return errorJson('Password minimal 8 karakter', 400);
      const sql = db(env);
      const users = await sql.query(`select id, clerk_user_id, role from users where id::text = $1 or lower(email) = lower($1) limit 1`, [decodeURIComponent(resetMatch[1])]) as any[];
      if (!users[0]) return errorJson('Pengguna tidak ditemukan', 404);
      const policyError = resetPasswordError(admin.role, admin.id, users[0].role, users[0].id);
      if (policyError) return errorJson(policyError, users[0].id === admin.id ? 400 : 403);
      return errorJson('Akun kini menggunakan login Google langsung; pemulihan sandi Clerk sudah dinonaktifkan.', 410);
    }

    if (path === '/api/admin/subscriptions/assign' && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const userId = String(body.userId || body.email || '');
      const planKey = String(body.planKey || '1_year');
      const basePlan = plans[planKey];
      const currentPrice = await currentProPlan(env, planKey);
      const plan = basePlan && currentPrice ? { ...basePlan, amountIdr: currentPrice.priceIdr } : null;
      if (!userId || !plan) return errorJson('Pengguna atau paket PRO tidak valid', 400);
      const grantReference = `GRANT-${crypto.randomUUID()}`;
      const sql = db(env);
      const userRows = await sql.query(`select id from users where id::text = $1 or lower(email) = lower($1) limit 1`, [userId]) as any[];
      if (!userRows[0]) return errorJson('Pengguna tidak ditemukan', 404);
      const resolvedUserId = userRows[0].id;
      // A manual entitlement grant is not a settled payment. Keep all changes
      // in one SQL statement so a failure cannot leave a partial grant.
      const manualEndsAt = plan.months >= 999 ? null : new Date(Date.now() + Number(plan.months) * 30 * 86400000).toISOString();
      const subscriptions = await sql.query(
        `insert into subscriptions (user_id, provider, provider_subscription_id, plan_key, status, starts_at, ends_at)
         values ($1, 'admin_manual', $2, $3, 'active', now(), $4)
         returning id`,
        [resolvedUserId, grantReference, planKey, manualEndsAt]
      ) as any[];
      if (subscriptions[0]) {
        await sql.query(`update users set tier = 'pro', updated_at = now() where id = $1`, [resolvedUserId]);
        await sql.query(
          `insert into admin_audit_logs (actor_user_id, action, target_user_id, metadata) values ($1, 'assign_pro', $2, $3)`,
          [admin.id, resolvedUserId, JSON.stringify({ planKey, grantReference, notes: body.notes || null, recordedPayment: false })]
        );
      }
      return json({ ok: true, grantReference, subscriptionId: subscriptions[0]?.id || null }, 201);
    }

    const verifyPaymentMatch = path.match(/^\/api\/admin\/payments\/([^/]+)\/verify$/);
    if (verifyPaymentMatch && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['finance', 'admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const status = String(body.status || '');
      if (!['paid', 'failed'].includes(status)) return errorJson('Status verifikasi tidak valid', 400);
      if (status === 'paid') return errorJson('Status lunas hanya dari webhook pembayaran terverifikasi. Hibah akses PRO tersedia sebagai tindakan admin terpisah.', 409);
      const paymentId = uuidParamOrError(decodeURIComponent(verifyPaymentMatch[1]));
      if (paymentId instanceof Response) return paymentId;
      const sql = db(env);
      const rows = await sql.query(`update payments set status = 'failed', paid_at = null, receipt_reviewed_at = coalesce(receipt_reviewed_at, now()), receipt_reviewed_by = $2, updated_at = now() where id = $1 and provider <> 'midtrans' and status = 'pending' and archived_at is null returning id, user_id, plan_key, invoice_number`, [paymentId, admin.id]) as any[];
      if (!rows[0]) return errorJson('Pembayaran pending non-Midtrans tidak ditemukan; status Midtrans mengikuti webhook.', 404);
      await sql.query(`insert into admin_audit_logs (actor_user_id, action, target_user_id, metadata) values ($1, 'payment_verify', $2, $3::jsonb)`, [admin.id, rows[0].user_id, JSON.stringify({ paymentId: rows[0].id, status, notes: body.notes || null })]);
      return json({ ok: true, status });
    }

    const roleMatch = path.match(/^\/api\/admin\/users\/([^/]+)\/role$/);
    if (roleMatch && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const role = String(body.role || '').trim();
      const targetId = decodeURIComponent(roleMatch[1]);
      const sql = db(env);
      const target = await sql.query(`select id, role from users where id::text = $1 or lower(email) = lower($1) limit 1`, [targetId]) as any[];
      if (!target[0]) return errorJson('Pengguna tidak ditemukan', 404);
      const policyError = roleChangeError(admin.role, admin.id, target[0].role, target[0].id, role);
      if (policyError) return errorJson(policyError, policyError === 'Role tidak valid' || target[0].id === admin.id ? 400 : 403);
      if (target[0].role === 'super_admin' && role !== 'super_admin') {
        const count = await sql.query(`select count(*)::int as count from users where role = 'super_admin' and is_suspended = false`) as any[];
        if (Number(count[0]?.count || 0) <= 1) return errorJson('Minimal harus ada satu super admin aktif', 400);
      }
      const rows = await sql.query(`update users set role = $2::user_role, updated_at = now() where id = $1 returning id, role`, [target[0].id, role]) as any[];
      await sql.query(`insert into admin_audit_logs (actor_user_id, action, target_user_id, metadata) values ($1, 'user_role_change', $2, $3::jsonb)`, [admin.id, target[0].id, JSON.stringify({ from: target[0].role, to: role })]);
      return json({ user: rows[0] });
    }

    const revokeProMatch = path.match(/^\/api\/admin\/users\/([^/]+)\/pro\/revoke$/);
    if (revokeProMatch && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const targetKey = decodeURIComponent(revokeProMatch[1]);
      const body = await readJson(request);
      const reason = String(body.reason || '').trim().slice(0, 500);
      if (reason.length < 8) return errorJson('Alasan pencabutan PRO minimal 8 karakter', 400);
      const sql = db(env);
      const targets = await sql.query(`select id, role, tier from users where id::text = $1 or lower(email) = lower($1) limit 1`, [targetKey]) as Array<{ id: string; role: string; tier: string }>;
      const target = targets[0];
      if (!target) return errorJson('Pengguna tidak ditemukan', 404);
      const policyError = revokeProError(admin.role, admin.id, target.role, target.id);
      if (policyError) return errorJson(policyError, target.id === admin.id ? 400 : 403);
      const pending = await sql.query(`select 1 from payments where user_id = $1 and provider = 'midtrans' and status = 'pending' and archived_at is null limit 1`, [target.id]);
      if (pending.length) return errorJson('Masih ada pembayaran menunggu konfirmasi. Selesaikan status invoice sebelum mencabut PRO.', 409);
      const cancelled = await sql.query(
        `update subscriptions set status = 'cancelled', cancelled_at = coalesce(cancelled_at, now()), updated_at = now()
         where user_id = $1 and status = 'active' returning id`,
        [target.id],
      ) as any[];
      const changed = await sql.query(
        `update users set tier = 'free', pro_revoked_at = now(), updated_at = now() where id = $1 returning id, tier, is_suspended`,
        [target.id],
      ) as any[];
      if (changed[0]) {
        await sql.query(
          `insert into admin_audit_logs (actor_user_id, action, target_user_id, metadata)
           values ($1, 'revoke_pro', $2, $3)`,
          [admin.id, target.id, JSON.stringify({ reason, cancelledSubscriptions: cancelled.length })],
        );
      }
      const rows = changed.map((r) => ({ ...r, cancelled_subscriptions: cancelled.length }));
      return json({ user: rows[0] });
    }

    if (path === '/api/admin/teacher-assignments' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const assignments = await db(env).query(
        `select a.id, a.teacher_user_id, a.child_id, a.created_at,
                t.display_name as teacher_name, t.email as teacher_email,
                c.name as child_name, p.display_name as parent_name
         from teacher_child_assignments a
         join users t on t.id = a.teacher_user_id
         join children c on c.id = a.child_id
         join users p on p.id = c.user_id
         order by a.created_at desc limit 1000`
      );
      return json({ assignments });
    }

    if (path === '/api/admin/teacher-assignments' && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const teacherId = String(body.teacherUserId || body.teacherEmail || '').trim();
      const childId = String(body.childId || '').trim();
      if (!teacherId || !childId) return errorJson('Guru dan santri wajib dipilih', 400);
      const sql = db(env);
      const teachers = await sql.query(`select id from users where (id::text = $1 or lower(email) = lower($1)) and role = 'guru' and is_suspended = false limit 1`, [teacherId]) as any[];
      if (!teachers[0]) return errorJson('Pengguna target bukan role guru atau tidak ditemukan', 404);
      const children = await sql.query(`select id, user_id from children where id::text = $1 limit 1`, [childId]) as any[];
      if (!children[0]) return errorJson('Santri tidak ditemukan', 404);
      const rows = await sql.query(
        `insert into teacher_child_assignments (teacher_user_id, child_id, assigned_by)
         values ($1, $2, $3) on conflict (teacher_user_id, child_id) do update set assigned_by = excluded.assigned_by
         returning id, teacher_user_id, child_id, created_at`,
        [teachers[0].id, children[0].id, admin.id]
      );
      await sql.query(`insert into admin_audit_logs (actor_user_id, target_user_id, action, metadata) values ($1, $2, 'teacher_assignment_created', $3::jsonb)`, [admin.id, children[0].user_id, JSON.stringify({ teacherUserId: teachers[0].id, childId: children[0].id })]);
      return json({ assignment: rows[0] }, 201);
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

    if (path === '/api/admin/promo-codes' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const codes = await db(env).query(`select p.id, p.code, p.kind, p.duration_days, p.max_redemptions, p.redeemed_count, p.active, p.expires_at, p.created_at
        from promo_codes p order by p.created_at desc limit 500`) as any[];
      const redemptionRows = codes.length
        ? await db(env).query(
            `select r.promo_code_id, u.email, u.display_name, r.redeemed_at
               from promo_code_redemptions r join users u on u.id = r.user_id
              order by r.redeemed_at desc`
          ) as any[]
        : [];
      const redeemersByCode = new Map<string, any[]>();
      for (const r of redemptionRows) {
        const list = redeemersByCode.get(r.promo_code_id) || [];
        list.push({ email: r.email, displayName: r.display_name, redeemedAt: r.redeemed_at });
        redeemersByCode.set(r.promo_code_id, list);
      }
      for (const c of codes) c.redeemers = redeemersByCode.get(c.id) || [];
      return json({ codes });
    }

    if (path === '/api/admin/discount-codes' && method === 'GET') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const discounts = await db(env).query(`select id, code, plan_key, discount_percent, max_redemptions, redeemed_count, reserved_count, active, starts_at, expires_at, created_at from discount_codes order by created_at desc limit 500`);
      return json({ discounts });
    }

    if (path === '/api/admin/discount-codes' && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const code = String(body.code || `DISKON-${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 40);
      const planKey = body.planKey ? String(body.planKey) : null;
      const discountPercent = Number(body.discountPercent);
      const maxRedemptions = Number(body.maxRedemptions || 1);
      if (!/^[A-Z0-9][A-Z0-9_-]{3,39}$/.test(code) || (planKey && !['1_month', '3_months', '1_year', 'lifetime'].includes(planKey)) || !Number.isInteger(discountPercent) || discountPercent < 1 || discountPercent > 90 || !Number.isInteger(maxRedemptions) || maxRedemptions < 1 || maxRedemptions > 100000) return errorJson('Diskon tidak valid. Persentase 1-90 dan batas penggunaan minimal 1.', 400);
      const rows = await db(env).query(`insert into discount_codes (code, plan_key, discount_percent, max_redemptions, starts_at, expires_at, created_by) values ($1, $2, $3, $4, coalesce($5::timestamptz, now()), $6, $7) returning id, code, plan_key, discount_percent, max_redemptions, redeemed_count, reserved_count, active, starts_at, expires_at, created_at`, [code, planKey, discountPercent, maxRedemptions, body.startsAt || null, body.expiresAt || null, admin.id]);
      await db(env).query(`insert into admin_audit_logs (actor_user_id, action, metadata) values ($1, 'discount_code_created', $2::jsonb)`, [admin.id, JSON.stringify({ code, planKey, discountPercent, maxRedemptions })]);
      return json({ discount: rows[0] }, 201);
    }

    if (path === '/api/discount-codes/validate' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      const code = String(body.code || '').trim().toUpperCase();
      const planKey = String(body.planKey || '');
      if (!code || !['1_month', '3_months', '1_year', 'lifetime'].includes(planKey)) return errorJson('Kode diskon atau paket tidak valid', 400);
      const affiliate = await db(env).query(`select code from affiliate_partners where (upper(code) = upper($1) or lower(custom_slug) = lower($1)) and enabled = true limit 1`, [code]) as { code: string }[];
      if (affiliate[0]) return json({ valid: true, code: affiliate[0].code, discountPercent: 10, kind: 'affiliate' });
      const rows = await db(env).query(`select code, plan_key, discount_percent, max_redemptions, redeemed_count, reserved_count, expires_at from discount_codes where upper(code) = upper($1) and active = true and starts_at <= now() and (expires_at is null or expires_at > now()) and (plan_key is null or plan_key = $2) and redeemed_count + reserved_count < max_redemptions limit 1`, [code, planKey]) as any[];
      if (!rows[0]) return errorJson('Kode diskon tidak tersedia untuk paket ini', 404);
      return json({ valid: true, code: rows[0].code, discountPercent: Number(rows[0].discount_percent), planKey: rows[0].plan_key });
    }

    if (path === '/api/admin/promo-codes' && method === 'POST') {
      const admin = await requireAdmin(request, env);
      if (admin instanceof Response) return admin;
      const denied = requireRole(admin, ['admin', 'super_admin']);
      if (denied) return denied;
      const body = await readJson(request);
      const rawCode = String(body.code || `CAHAYA-${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`).trim().toUpperCase();
      const code = rawCode.replace(/[^A-Z0-9_-]/g, '').slice(0, 40);
      const kind = String(body.kind || 'trial');
      const durationDays = Number(body.durationDays || 7);
      const maxRedemptions = Number(body.maxRedemptions || 1);
      if (!/^[A-Z0-9][A-Z0-9_-]{3,39}$/.test(code) || !['trial', 'pro'].includes(kind) || !Number.isInteger(durationDays) || durationDays < 1 || durationDays > 3650 || !Number.isInteger(maxRedemptions) || maxRedemptions < 1 || maxRedemptions > 100000) return errorJson('Voucher trial tidak valid', 400);
      const rows = await db(env).query(`insert into promo_codes (code, kind, duration_days, max_redemptions, expires_at, created_by) values ($1, $2, $3, $4, $5, $6) returning id, code, kind, duration_days, max_redemptions, redeemed_count, active, expires_at, created_at`, [code, kind, durationDays, maxRedemptions, body.expiresAt || null, admin.id]);
      await db(env).query(`insert into admin_audit_logs (actor_user_id, action, metadata) values ($1, 'promo_code_created', $2::jsonb)`, [admin.id, JSON.stringify({ code, kind, durationDays, maxRedemptions })]);
      return json({ code: rows[0] }, 201);
    }

    if (path === '/api/promo-codes/redeem' && method === 'POST') {
      const user = await requireUser(request, env);
      if (user instanceof Response) return user;
      const body = await readJson(request);
      const code = String(body.code || '').trim().toUpperCase().slice(0, 40);
      if (!code) return errorJson('Kode voucher wajib diisi', 400);
      const sql = db(env);
      // Claim the slot, record the redemption, grant PRO, and audit in one
      // statement. If any step fails (including a concurrent duplicate by the
      // same user), the entire statement rolls back, so a redemption row can
      // never exist without the matching PRO grant.
      const promoTarget = await sql.query(
        `select id, duration_days from promo_codes
         where upper(code) = upper($1) and active = true and (expires_at is null or expires_at > now())
         limit 1`,
        [code]
      ) as Array<{ id: string; duration_days: number }>;
      if (!promoTarget[0]) return errorJson('Voucher tidak tersedia atau kedaluwarsa', 404);
      const redeemedPromo = await sql.query(
        `update promo_codes
            set redeemed_count = redeemed_count + 1
          where id = $1 and redeemed_count < max_redemptions
          returning id, duration_days`,
        [promoTarget[0].id]
      ) as Array<{ id: string; duration_days: number }>;
      if (!redeemedPromo[0]) return errorJson('Voucher sudah habis digunakan', 409);
      try {
        await sql.query(
          `insert into promo_code_redemptions (promo_code_id, user_id) values ($1, $2)`,
          [redeemedPromo[0].id, user.id]
        );
      } catch (error: any) {
        if (String(error?.message || '').toLowerCase().includes('unique') || error?.code === '23505') {
          return errorJson('Voucher ini sudah digunakan pada akun Anda', 409);
        }
        throw error;
      }
      const days = Number(redeemedPromo[0].duration_days);
      const promoEndsAt = new Date(Date.now() + days * 86400000).toISOString();
      await sql.query(
        `insert into subscriptions (user_id, provider, provider_subscription_id, plan_key, status, starts_at, ends_at)
         values ($1, 'promo_code', $2, 'trial', 'active', now(), $3)
         on conflict (provider_subscription_id) do update
           set status = 'active', ends_at = excluded.ends_at, updated_at = now()`,
        [user.id, `promo-${redeemedPromo[0].id}-${user.id}`, promoEndsAt]
      );
      await sql.query(`update users set tier = 'pro', updated_at = now() where id = $1`, [user.id]);
      await sql.query(
        `insert into admin_audit_logs (actor_user_id, target_user_id, action, metadata) values ($1, $1, 'promo_code_redeemed', $2)`,
        [user.id, JSON.stringify({ code, durationDays: days })]
      );
      return json({ ok: true, tier: 'pro', durationDays: days });
    }

    return errorJson('API route tidak ditemukan', 404);
  } catch (error: any) {
    if (error instanceof LearningRequestError) return errorJson(error.message, error.status);
    const errorMessage = String(error?.message || 'Internal server error');
    const isSubrequestLimit = /too many subrequests by single worker invocation/i.test(errorMessage);
    if (processingChunkId && !isSubrequestLimit) {
      try {
        await db(env).query(
          `update tilawah_audio_chunks
              set processing_status = 'failed', processing_started_at = null,
                  last_processing_error = $2, updated_at = now()
            where id = $1 and processing_status = 'processing'`,
          [processingChunkId, String(error?.message || 'chunk_processing_failed').slice(0, 500)]
        );
        await db(env).query(
          `update tilawah_audio_jobs
              set status = 'failed', locked_at = null, last_error = $2,
                  available_at = now() + interval '2 minutes', updated_at = now()
            where chunk_id = $1`,
          [processingChunkId, String(error?.message || 'chunk_processing_failed').slice(0, 500)]
        );
      } catch (releaseError) {
        console.error('[Tilawah chunk lease release failed]', releaseError);
      }
    }
    console.error('[Worker API Error]', error);
    if (isSubrequestLimit) {
      return json({
        code: 'TILAWAH_SUBREQUEST_LIMIT',
        error: 'Jendela audio terlalu berat untuk satu proses Worker. Audio akan dicoba ulang secara aman.',
        retryable: true,
      }, 503);
    }
    if (/quota|compute.{0,30}(?:limit|exceeded)|exceeded.{0,30}limit/i.test(errorMessage)) {
      console.warn('Database temporarily unavailable', path, 'quota');
      return json({ok:false,error:'Layanan akun sementara belum tersedia. Silakan coba lagi nanti.',...(path === '/api/health' ? {database:'unavailable'} : {})},503,{'Retry-After':'300'});
    }
    console.error('API request failed', path, String(error?.code || 'unexpected'));
    return errorJson('Layanan sementara mengalami gangguan. Silakan coba lagi.', 500);
  }
}

type TilawahRealtimeMessage = {
  type?: string;
  protocolVersion?: string;
  token?: string;
  lastAckSequence?: number;
  requestedSequence?: number;
  sequence?: number;
  idempotencyKey?: string;
  chunkIndex?: number;
  mimeType?: string;
  byteSize?: number;
  audioDataUrl?: string;
  audioBytes?: Uint8Array;
  metadata?: Record<string, unknown>;
};

type RealtimePersistedChunk = {
  chunk_index?: number;
  processing_status?: string;
  transcript?: string | null;
  alignment_state?: Record<string, any>;
};

function realtimeCommittedSequence(chunks: RealtimePersistedChunk[]): number {
  const committed = new Set(
    chunks
      .filter((chunk) => ['observed', 'reviewed', 'finalized'].includes(String(chunk.processing_status)))
      .map((chunk) => Number(chunk.chunk_index || 0))
      .filter((sequence) => Number.isInteger(sequence) && sequence > 0),
  );
  let sequence = 0;
  while (committed.has(sequence + 1)) sequence += 1;
  return sequence;
}

async function parseRealtimeBinaryFrame(data: unknown): Promise<TilawahRealtimeMessage | null> {
  let bytes: Uint8Array;
  if (typeof Blob !== 'undefined' && data instanceof Blob) bytes = new Uint8Array(await data.arrayBuffer());
  else if (data instanceof ArrayBuffer) bytes = new Uint8Array(data);
  else if (ArrayBuffer.isView(data)) bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  else if (Object.prototype.toString.call(data) === '[object ArrayBuffer]') bytes = new Uint8Array(data as ArrayBuffer);
  else return null;
  if (bytes.byteLength < 4) return null;
  const headerLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, false);
  if (headerLength < 2 || headerLength > 64 * 1024 || 4 + headerLength > bytes.byteLength) return null;
  let header: TilawahRealtimeMessage;
  try {
    header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + headerLength))) as TilawahRealtimeMessage;
  } catch {
    return null;
  }
  if (header.type !== 'audio_window' || header.protocolVersion !== 'tilawah-binary-v1') return null;
  return { ...header, audioBytes: bytes.slice(4 + headerLength) };
}

function realtimeEvent(server: WebSocket, type: string, payload: Record<string, unknown> = {}) {
  if (server.readyState === WebSocket.OPEN) server.send(JSON.stringify({ type, sentAt: new Date().toISOString(), ...payload }));
}

/**
 * Realtime transport for Tilawah Coach. HTTP chunk upload remains the durable
 * fallback; this gateway only changes delivery and acknowledgement semantics.
 * Session/chunk state is read from Neon on connect so reconnect does not trust
 * volatile Worker memory.
 */
async function tilawahRealtimeUpgrade(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/api\/tilawah\/sessions\/([^/]+)\/realtime$/);
  if (!match) return null;
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return errorJson('WebSocket upgrade diperlukan', 426);
  const sessionId = decodeURIComponent(match[1]);
  if (!isUuid(sessionId)) return errorJson('ID sesi tilawah tidak valid', 400);
  const WebSocketPairConstructor = (globalThis as unknown as { WebSocketPair: new () => { 0: WebSocket; 1: WebSocket & { accept: () => void } } }).WebSocketPair;
  const pair = new WebSocketPairConstructor();
  const client = pair[0];
  const server = pair[1];
  server.accept();

  let authenticated = false;
  let bearerToken = '';
  let lastSequence = 0;
  let processingChain = Promise.resolve();
  let liveContextWindows: Array<{ sequence: number; audio: Uint8Array; startMs: number; endMs: number }> = [];
  let authTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
    if (!authenticated && server.readyState === WebSocket.OPEN) {
      realtimeEvent(server, 'session_state', { state: 'auth_timeout', sessionId });
      server.close(1008, 'authentication timeout');
    }
  }, 10000);

  const closeAuth = (message: string) => {
    realtimeEvent(server, 'session_state', { state: 'auth_failed', sessionId, message });
    if (server.readyState === WebSocket.OPEN) server.close(1008, message.slice(0, 120));
  };

  const authenticate = async (token: string, requestedLastAck: number) => {
    if (!token || token.length > 8192) return closeAuth('Token Clerk tidak valid.');
    const headers = new Headers({ authorization: `Bearer ${token}` });
    const sessionResponse = await api(new Request(new URL(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, request.url), { method: 'GET', headers }), env);
    if (!sessionResponse || !sessionResponse.ok) return closeAuth('Sesi realtime tidak dapat diautentikasi.');
    const sessionPayload = await sessionResponse.json() as { session?: { id?: string; status?: string; module?: string }; chunks?: RealtimePersistedChunk[] };
    if (sessionPayload.session?.status !== 'active') return closeAuth('Sesi Tilawah sudah tidak aktif.');
    bearerToken = token;
    authenticated = true;
    if (authTimer) clearTimeout(authTimer);
    const persistedSequence = realtimeCommittedSequence(sessionPayload.chunks || []);
    lastSequence = persistedSequence;
    if (requestedLastAck > 0 && requestedLastAck < persistedSequence) {
      for (const replayChunk of (sessionPayload.chunks || []).filter((chunk) => Number(chunk.chunk_index || 0) > requestedLastAck).sort((left, right) => Number(left.chunk_index || 0) - Number(right.chunk_index || 0))) {
        const replaySequence = Number(replayChunk.chunk_index || 0);
        const alignmentState = replayChunk.alignment_state || {};
        realtimeEvent(server, 'word_update', {
          sessionId, sequence: replaySequence,
          asr: { status: replayChunk.transcript ? 'completed' : 'unavailable', provider: 'server_asr_replay', wordTimestamps: alignmentState.wordTimestamps || [], asrConfidence: alignmentState.asrConfidence ?? null, asrQuality: alignmentState.asrQuality ?? null },
          alignment: alignmentState,
          chunk: { transcript: replayChunk.transcript || '' },
        });
        realtimeEvent(server, 'sequence_ack', { sessionId, sequence: replaySequence, lastSequence: persistedSequence, replayed: true });
      }
    }
    if (requestedLastAck !== persistedSequence) {
      realtimeEvent(server, 'position_recovered', {
        sessionId,
        requestedSequence: Number.isFinite(requestedLastAck) ? requestedLastAck : 0,
        recoveredSequence: persistedSequence,
        replayed: requestedLastAck < persistedSequence,
        searchStrategy: 'neon_committed_sequence',
      });
    }
    realtimeEvent(server, 'session_state', {
      state: 'connected', sessionId, lastSequence, requestedLastAck: Number.isFinite(requestedLastAck) ? requestedLastAck : 0,
      pendingChunks: (sessionPayload.chunks || []).filter((chunk) => ['uploaded', 'queued', 'processing'].includes(String(chunk.processing_status))).length,
    });
  };

  const processMessage = async (event: MessageEvent) => {
    let message: TilawahRealtimeMessage;
    if (typeof event.data === 'string') {
      try {
        message = JSON.parse(event.data) as TilawahRealtimeMessage;
      } catch {
        realtimeEvent(server, 'session_state', { state: 'protocol_error', sessionId, message: 'Pesan realtime bukan JSON valid.' });
        return;
      }
    } else {
      const binaryMessage = await parseRealtimeBinaryFrame(event.data);
      if (!binaryMessage) {
        realtimeEvent(server, 'session_state', { state: 'protocol_error', sessionId, message: 'Binary frame realtime tidak valid.' });
        return;
      }
      message = binaryMessage;
    }
    if (!authenticated) {
      if (message.type !== 'auth' || !message.token) return closeAuth('Pesan pertama harus auth.');
      await authenticate(String(message.token), Number(message.lastAckSequence || 0));
      return;
    }
    if (message.type === 'ping') {
      realtimeEvent(server, 'session_state', { state: 'alive', sessionId, lastSequence });
      return;
    }
    if (message.type === 'position_sync') {
      const syncResponse = await api(new Request(new URL(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, request.url), { method: 'GET', headers: { authorization: `Bearer ${bearerToken}` } }), env);
      if (!syncResponse?.ok) {
        realtimeEvent(server, 'sequence_alert', { sessionId, event: 'position_sync_failed', requestedSequence: Number(message.requestedSequence || 0) });
        return;
      }
      const syncPayload = await syncResponse.json() as { chunks?: RealtimePersistedChunk[] };
      const recoveredSequence = realtimeCommittedSequence(syncPayload.chunks || []);
      const requestedSequence = Number(message.requestedSequence || 0);
      lastSequence = recoveredSequence;
      realtimeEvent(server, 'position_recovered', { sessionId, requestedSequence, recoveredSequence, searchStrategy: 'neon_committed_sequence' });
      realtimeEvent(server, 'session_state', { state: 'alive', sessionId, lastSequence });
      return;
    }
    if (message.type !== 'audio_window') {
      realtimeEvent(server, 'session_state', { state: 'protocol_error', sessionId, message: 'Tipe pesan realtime tidak dikenal.' });
      return;
    }
    const sequence = Number(message.sequence ?? message.chunkIndex);
    if (!Number.isInteger(sequence) || sequence < 1 || sequence > 100000) {
      realtimeEvent(server, 'sequence_alert', { sessionId, event: 'invalid_sequence', expectedSequence: lastSequence + 1, receivedSequence: sequence });
      return;
    }
    if (sequence <= lastSequence) {
      const replayResponse = await api(new Request(new URL(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, request.url), { method: 'GET', headers: { authorization: `Bearer ${bearerToken}` } }), env);
      if (replayResponse?.ok) {
        const replayPayload = await replayResponse.json() as { chunks?: RealtimePersistedChunk[] };
        const replayChunk = (replayPayload.chunks || []).find((chunk) => Number(chunk.chunk_index) === sequence);
        if (replayChunk) {
          const alignmentState = replayChunk.alignment_state || {};
          realtimeEvent(server, 'word_update', {
            sessionId, sequence,
            asr: { status: replayChunk.transcript ? 'completed' : 'unavailable', provider: 'server_asr_replay', wordTimestamps: alignmentState.wordTimestamps || [], asrConfidence: alignmentState.asrConfidence ?? null, asrQuality: alignmentState.asrQuality ?? null },
            alignment: alignmentState,
            chunk: { transcript: replayChunk.transcript || '' },
          });
        }
      }
      realtimeEvent(server, 'sequence_ack', { sessionId, sequence, lastSequence, duplicate: true });
      realtimeEvent(server, 'session_state', { state: 'observed', sessionId, lastSequence });
      return;
    }
    if (sequence !== lastSequence + 1) {
      const syncResponse = await api(new Request(new URL(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, request.url), { method: 'GET', headers: { authorization: `Bearer ${bearerToken}` } }), env);
      if (syncResponse?.ok) {
        const syncPayload = await syncResponse.json() as { chunks?: RealtimePersistedChunk[] };
        const dbSequence = realtimeCommittedSequence(syncPayload.chunks || []);
        if (dbSequence >= sequence) {
          lastSequence = dbSequence;
          realtimeEvent(server, 'sequence_ack', { sessionId, sequence, lastSequence, duplicate: true });
          return;
        } else if (dbSequence === sequence - 1) {
          lastSequence = dbSequence;
        }
      }
      if (sequence !== lastSequence + 1) {
        realtimeEvent(server, 'sequence_alert', { sessionId, event: 'sequence_gap', expectedSequence: lastSequence + 1, receivedSequence: sequence });
        return;
      }
    }
    const audioDataUrl = message.audioBytes
      ? `data:${String(message.mimeType || 'audio/wav')};base64,${bytesToBase64(message.audioBytes)}`
      : message.audioDataUrl;
    if (message.audioBytes && message.audioBytes.byteLength > 8 * 1024 * 1024) {
      realtimeEvent(server, 'session_state', { state: 'protocol_error', sessionId, sequence, message: 'Binary audio window terlalu besar.' });
      return;
    }
    if (typeof audioDataUrl !== 'string' || audioDataUrl.length > 12 * 1024 * 1024) {
      realtimeEvent(server, 'session_state', { state: 'protocol_error', sessionId, sequence, message: 'Audio window tidak valid atau terlalu besar.' });
      return;
    }
    const startedAt = Date.now();
    const chunkStartMs = Math.max(0, Number((message.metadata || {}).chunkStartMs || 0));
    const chunkEndMs = Math.max(chunkStartMs, Number((message.metadata || {}).chunkEndMs || chunkStartMs));
    const contextCandidate = message.audioBytes && String(message.mimeType || 'audio/wav').split(';')[0].trim().toLowerCase() === 'audio/wav'
      ? [...liveContextWindows, { sequence, audio: message.audioBytes, startMs: chunkStartMs, endMs: chunkEndMs }]
      : [];
    const mergedRealtimeContext = contextCandidate.length
      ? mergePcmWav(contextCandidate.map((part) => part.audio))
      : null;
    const realtimeMetadata: Record<string, unknown> = { ...(message.metadata || {}), liveMarker: true, realtime: true, liveSequence: sequence };
    if (mergedRealtimeContext && contextCandidate.length > 1) {
      realtimeMetadata.serverContextAudioDataUrl = `data:audio/wav;base64,${bytesToBase64(mergedRealtimeContext.audio)}`;
      realtimeMetadata.serverContextWindowStartMs = Math.max(0, chunkEndMs - mergedRealtimeContext.durationMs);
      realtimeMetadata.serverContextDurationMs = mergedRealtimeContext.durationMs;
      realtimeMetadata.serverContextChunkCount = contextCandidate.length;
    }
    const payload = {
      chunkIndex: sequence,
      idempotencyKey: String(message.idempotencyKey || `${sessionId}:realtime:${sequence}`),
      mimeType: String(message.mimeType || 'audio/wav'),
      byteSize: message.audioBytes?.byteLength || Number(message.byteSize || 0),
      audioDataUrl,
      metadata: realtimeMetadata,
    };
    const response = await api(new Request(new URL(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}/chunks`, request.url), {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${bearerToken}`, 'Idempotency-Key': payload.idempotencyKey, 'x-tilawah-realtime-context': '1' }, body: JSON.stringify(payload),
    }), env);
    const responsePayload = response ? await response.json().catch(() => ({})) as any : {};
    const latencyMs = Date.now() - startedAt;
    if (!response || !response.ok) {
      realtimeEvent(server, 'session_state', { state: 'failed', sessionId, sequence, latencyMs, httpStatus: response?.status || 500, message: responsePayload?.error || 'Audio window gagal diproses.' });
      realtimeEvent(server, 'sequence_alert', { sessionId, sequence, event: 'processing_failed', retryable: !response || [408, 429, 500, 502, 503, 504].includes(response.status), httpStatus: response?.status || 500 });
      if (latencyMs > 2000) realtimeEvent(server, 'processing_lag', { sessionId, sequence, latencyMs, targetMs: 2000 });
      return;
    }
    lastSequence = sequence;
    if (contextCandidate.length) liveContextWindows = contextCandidate.slice(-3);
    realtimeEvent(server, 'word_update', { sessionId, sequence, latencyMs, asr: responsePayload.asr, alignment: responsePayload.alignment, audioWindow: responsePayload.audioWindow, chunk: responsePayload.chunk });
    realtimeEvent(server, 'sequence_ack', { sessionId, sequence, lastSequence, latencyMs, duplicate: Boolean(responsePayload.idempotent) });
    const eventType = String(responsePayload.alignment?.eventType || '');
    if (['skip_ayah', 'wrong_ayah', 'word_mismatch', 'page_mismatch', 'backward_reading', 'low_confidence'].includes(eventType)) {
      realtimeEvent(server, 'sequence_alert', { sessionId, sequence, event: eventType, alignment: responsePayload.alignment });
    }
    if (responsePayload.alignment?.mode === 'search' && responsePayload.alignment?.matchedAyah != null) {
      realtimeEvent(server, 'position_recovered', { sessionId, sequence, matchedAyah: responsePayload.alignment.matchedAyah, skippedAyahs: responsePayload.alignment.skippedAyahs || [], searchStrategy: responsePayload.alignment.searchStrategy || 'unknown' });
    }
    if (latencyMs > 2000) realtimeEvent(server, 'processing_lag', { sessionId, sequence, latencyMs, targetMs: 2000 });
    realtimeEvent(server, 'session_state', { state: 'observed', sessionId, sequence, lastSequence, latencyMs });
  };

  server.addEventListener('message', (event: MessageEvent) => {
    processingChain = processingChain.then(() => processMessage(event)).catch((error) => {
      realtimeEvent(server, 'session_state', { state: 'failed', sessionId, message: error instanceof Error ? error.message : 'Realtime processing failed' });
    });
  });
  server.addEventListener('close', () => {
    if (authTimer) clearTimeout(authTimer);
  });
  server.addEventListener('error', () => {
    if (authTimer) clearTimeout(authTimer);
  });

  return new Response(null, { status: 101, webSocket: client } as ResponseInit & { webSocket: WebSocket });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/tiktokauG7uH80s05RqujkSMQQ0cBGfZSiYbNe.txt') {
      return new Response('tiktok-developers-site-verification=auG7uH80s05RqujkSMQQ0cBGfZSiYbNe', {
        status: 200,
        headers: {
          'content-type': 'text/plain; charset=utf-8',
          'access-control-allow-origin': '*',
        },
      });
    }
    const realtime = await tilawahRealtimeUpgrade(request, env);
    if (realtime) return realtime;
    const result = await api(request, env);
    if (result) return result;
    const assetResponse = await env.ASSETS.fetch(request);
    let finalResponse = assetResponse;
    const pathname = url.pathname;
    const isAssetOrFilePath =
      pathname.startsWith('/assets/') ||
      pathname.startsWith('/icons/') ||
      pathname.startsWith('/data/') ||
      pathname.startsWith('/vfx/') ||
      pathname.startsWith('/fonts/') ||
      pathname.startsWith('/games/') ||
      /\.[a-z0-9]{1,8}$/i.test(pathname);
    // OAuth callback and hash-based SPA routes do not have physical files in
    // the Assets bundle. Never return index.html for missing JS/CSS/media assets.
    if (assetResponse.status === 404 && request.method === 'GET') {
      if (isAssetOrFilePath) {
        return new Response('Not found', {
          status: 404,
          headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
        });
      }
      const indexUrl = new URL('/', request.url);
      finalResponse = await env.ASSETS.fetch(new Request(indexUrl, request));
    }
    const versionedGame = assetResponse.status === 200 && url.searchParams.has('v')
      && (/^\/games\/brightoria\/(?:arcade|pulau-fathah|pulau-kasrah|pulau-dhammah|pulau-sukun|pulau-syaddah|lintasan-mad|kota-al)-3d(?:\.html)?$/.test(pathname) || IMPORTED_CARD_GAMES.some(game => [cardGamePath(game), cardGamePath(game).replace(/\.html$/, '')].includes(pathname)));
    if (versionedGame) {
      const headers = new Headers(finalResponse.headers);
      headers.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=60');
      headers.set('CDN-Cache-Control', 'public, max-age=300');
      headers.set('Cloudflare-CDN-Cache-Control', 'public, max-age=300');
      headers.delete('Pragma'); headers.delete('Expires');
      return new Response(finalResponse.body, {status:finalResponse.status,headers});
    }
    const isHtmlOrSw = pathname === '/' || pathname === '/index.html' || pathname === '/sw.js' || finalResponse.headers.get('content-type')?.includes('text/html');
    if (isHtmlOrSw) {
      const newHeaders = new Headers(finalResponse.headers);
      newHeaders.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
      newHeaders.set('CDN-Cache-Control', 'no-store');
      newHeaders.set('Cloudflare-CDN-Cache-Control', 'no-store');
      newHeaders.set('Pragma', 'no-cache');
      newHeaders.set('Expires', '0');
      return new Response(finalResponse.body, {
        status: finalResponse.status,
        statusText: finalResponse.statusText,
        headers: newHeaders,
      });
    }

    return finalResponse;
  },
  async scheduled(controller: { cron?: string }, env: Env): Promise<void> {
    if (controller.cron === '*/2 * * * *') {
      await processPushJobs(env);
      return;
    }
    if (controller.cron === '* * * * *') {
      await reconcileTilawahJobs(env);
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (!(await retryFailedTilawahJobs(env))) break;
      }
      return;
    }
    await archiveExpiredPayments(env);
    await purgeArchivedPayments(env);
    await purgeExpiredTilawahAudio(env);
    await purgeExpiredStandaloneRecordings(env);
  },
};
