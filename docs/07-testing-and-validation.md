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

## Blocked evidence

- No ADB device is attached.
- Tarteel class-level static inspection is complete with JADX 0.7.1; runtime behavior remains unverified because the APK was not executed.
- No licensed human-audio benchmark is available.
- Authenticated identity/tier boundaries are verified, but no complete production human-audio Coach session is claimed in this audit.
- No production deployment was performed from `tarteelimp`.
- No licensed benchmark audio is present; WER/CER and latency remain `not_evaluated`.
