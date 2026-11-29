# 07 — Testing and validation

## Current local evidence

Passed on 28 October 2026:

```text
npm run lint
npm run build
npm run audit:quran
npm run test:scoring
npm run test:asr
npx tsx scripts/verifySurahSelection.ts
npx tsx scripts/verifyIqraVoice.ts
npm run test:pricing
npm run test:tilawah:transport
npm run test:tilawah:scenarios
npm run test:request-validation
npm run test:clerk:authenticated -- <email-akun-uji>
npm run test:clerk:tiers
```

The build warning about large chunks remains a performance issue, not a failed build.

Clerk CLI is linked to the `CahayaTahfidz` application and explicitly targets its production instance. Short-lived tokens minted from active Clerk sessions confirm both tiers: Free is denied Tilawah session creation with HTTP 403, while PRO passes the entitlement gate and reaches child ownership validation (HTTP 404 for a deliberately nonexistent UUID). The designated admin account also confirms `/api/me/entitlements` as PRO and `/api/admin/me` as `super_admin`. No static JWT is read for these checks. Google OAuth is enabled, its domain/SSL deployment check passes, and a headless browser reaches the Google account chooser. Completion of a real Google credential flow is intentionally not automated.

The same boundary probe exposed malformed child IDs returning HTTP 500 in the currently deployed API. The branch now rejects malformed UUIDs before SQL with HTTP 400; this fix is locally tested but is not production evidence until deployed.

The Quran-ASR contract regression also passes: a response must contain word timestamps, quality metadata, Arabic transcript, and the exact requested `modelVersion`. The test uses a mock transport only; it is not a live GPU or acoustic accuracy test.

## Required test layers

### Unit

- Quran normalization and word index.
- Tracking/search candidate selection.
- Sliding context and `lastProcessedAudioMs`.
- All word statuses, skipped ayah, reverse order, repetition and low-confidence transcript.
- Sequence/idempotency and retention state machine.

### Integration

- Clerk identity → server entitlement → Free denied / PRO allowed.
- Session creation → chunk upload → ASR queue → observed result.
- Reconnect after dropped socket without duplicate processing.
- Parent replay within three days; raw audio purge after expiry.
- Teacher private review only when explicitly requested.

### Real audio benchmark

Use only consented/licensed clips with transcript and ayah range. Record model version, device, environment, WER, CER, word recall, false-positive rate, skipped-ayah recall, p50/p95 latency and failure reason. Do not report synthetic silence tests as acoustic accuracy.

### Device/UI

Android and iPhone physical devices, small Android/Samsung widths, tablet portrait/landscape, safe area, keyboard, denied microphone, Bluetooth microphone, background/lock, network loss, Stop during recording, and screen-reader labels.

## Local API security regression checks

After `npm ci`, run `npx tsx scripts/verifyMasterySecurity.ts` and
`npx tsx scripts/verifyDuelSecurity.ts`. Both are self-contained: PGlite runs
PostgreSQL in memory; the duel checks use loopback HTTP/WebSocket connections
and injected identity-verification fixtures. Neither loads production credentials
or contacts a production database. They verify application authorization and
transaction behavior, not Clerk's signing infrastructure.

Mastery uses the existing reward-ledger unique reference constraint for atomic
event receipts, node reward deduplication and capped awards; no migration is
required. Only authoritative events bound to a valid Quran ayah may update cloud
mastery. Arbitrary curriculum nodes require a corresponding authoritative verifier
before they can award cloud mastery or rewards.

`/ws/duel` is hosted only by standalone Express (`server.ts`), with rooms and
transport limits scoped to that process. The Cloudflare Worker deployment does
**not** implement `/ws/duel` or global multiplayer matchmaking. These local
transport fixes do not establish global production duel support. Local Express
presence intentionally requires authentication and returns 503; shared presence
requires the Worker's Durable Objects, including when testing with Wrangler dev.

## Blocked evidence

- Physical Mi A1 ADB verification on 2026-11-29 covered the Brightoria v13 port; see `BRANCH_GAPS_AUDIT_2026-11-29.md`. This does not establish runtime behavior of the separate Tarteel reference APK.
- Tarteel class-level static inspection is complete with JADX 0.7.1; runtime behavior remains unverified because the APK was not executed.
- No licensed human-audio benchmark is available.
- Authenticated identity/tier boundaries are verified, but no complete production human-audio Coach session is claimed in this audit.
- The combined branch patch was deployed on 2026-11-29. Authenticated positive cloud tests are currently blocked by the production Neon quota; anonymous API rejection and cache policy were verified on-device.
- No licensed benchmark audio is present; WER/CER and latency remain `not_evaluated`.
