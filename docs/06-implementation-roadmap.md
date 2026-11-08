# 06 — Implementation roadmap

## P0 — release safety

1. Pin Quran source/version and add a reproducible full-content audit.
2. Finish Clerk authenticated Free/PRO smoke using the project’s approved Clerk CLI workflow; do not print or commit tokens.
3. Verify every server mutation with role/entitlement tests.
4. Verify retention deletion in an isolated schema-only database branch.
5. Keep AI official scoring and tajwid/makhraj closed until evidence exists.

## P1 — recitation core

1. **Current patch:** enforce provider-neutral model identity contract; provider response without matching checkpoint is rejected.
2. Deploy the pinned Quran-specific service to an authorized GPU host and configure Worker secret bindings. Cloudflare Workers AI may be added as a general-purpose fallback, not as a substitute for the Quran-specific checkpoint.
3. Run labelled audio benchmark: child/adult, noise, accent, slow pace, long waqaf, repetition, skipped and reverse order.
4. Tune sliding context/search thresholds from benchmark, not synthetic fixtures.
5. Add device tests for microphone permission, stop, backgrounding, reconnect and safe-area controls.
6. Measure realtime p50/p95 and processing lag under concurrent sessions.

## P2 — learner/parent/teacher

1. Shared daily target + murajaah recommendation engine.
2. Parent default: replay/history only; private 1-on-1 review is opt-in and separately entitled.
3. Teacher review queue and explicit finalization audit.
4. Calendar, goals, progress and weak-verse reports.

## P3 — advanced

1. GPU Quran-specific ASR service behind the provider contract.
2. Offline licensed reciter assets.
3. Phonetic tajwid/makhraj research only after expert-labelled data and safety review.
4. Native Android/iOS shells only after the web workflow is stable and tested.

No phase is complete merely because the UI renders; each phase requires the evidence specified in `07-testing-and-validation.md`.
