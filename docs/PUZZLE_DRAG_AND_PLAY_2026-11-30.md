# Susun Ayat: playful cards and drag-and-drop — 2026-11-30

## Behavior

The existing canonical Arabic word cards now support dragging to the next gold slot, alongside the existing tap/Enter path. Cards use quiet pastel colors, a grip cue, a lifted preview, a clear drop highlight, a short placement animation and a gentle wrong-answer response. Lumi/the selected companion joins the brief completion celebration. Arabic text, canonical ayah order, hint levels, entitlement checks, hearts, reward caps and receipt deduplication are unchanged.

- Uses Pointer Events and pointer capture for touch, mouse and pen. Only the cards disable native touch panning; the Quran paper remains scrollable. A movement threshold keeps normal taps intact.
- Only the visible next slot accepts a drop, with a small forgiving hit area bounded by the paper. A wrong card dropped there goes through the same one-heart validation as a wrong tap. Dropping outside returns the card without spending a heart or advancing a word.
- Drag handling only updates the preview transform and slot highlight, without React renders on each move. No drag library or extra runtime dependency is added; no Three.js/GPU settings change.
- Cancels and cleans previews/capture on pointer cancellation, loss of capture, settings/context changes, resize, blur, hidden document and unmount. Suppresses the compatibility click after a drag so one release cannot choose twice. Timed return previews are removed on a new gesture/context/unmount.
- Keyboard buttons remain native. Placement, retry and companion animations respect reduced-motion preference; direct finger movement remains immediate. Completed/capped reward text stays truthful.

## Verification

- `npm run lint`, production build, deferred chart graph, whitespace check and workflow actionlint pass.
- `scripts/auditPuzzleDrag.mjs`: real browser touch streams at 320×568, 392×726 and 740×360, plus mouse at 1280×800. Correct drop, outside return, wrong drop costing exactly one heart, touchCancel, mixed drag/tap completion and +5 XP pass without page errors or horizontal overflow. Settings cancellation, keyboard Enter, reduced motion, resize and closing during a drag pass. Evidence: `/tmp/cahaya-puzzle-drag/results.json` and screenshots.
- Existing `auditPuzzleAccessAndDashboard.mjs` passes guest/Free/Pro and stale/foreign tier guards, canonical ayah order, automatic choice shuffling, reward expiry and reduced motion. `verifyAyahPuzzle.ts` passes all 6,236 ayahs, duplicate tokens, hint rules, pagination, heart/bookmark isolation, reward caps/dedup, journey/pet/report behavior and complete PRO content.
- Canvas measurements of all source word tokens using the loaded puzzle font at 320 px were checked; the widest measured token was about 86 px at the 16 px card size. Existing responsive card fitting remains in place.
- Physical Mi A1, isolated GPU audit APK, native CSS viewport 392×670 at scale 1: `scripts/auditNativePuzzleDrag.py` verifies touch lift/drop, outside release without a penalty, wrong drop reducing five hearts to four, touch cancellation with no ghost, tap completion giving +5 XP, and native Android Back during a lift leaving no preview behind. Guest storage is backed up/restored; no learner package or device font/display settings are changed. Local evidence: `artifacts/android/puzzle-native-drag.json`, `puzzle-native-drag-lift.png`, `puzzle-native-drag-success.png`.
- Reusable CI now installs Chromium and runs the drag regression against a local Vite fixture, without production credentials or mutation endpoints. The audit script supports the installed Linux Chromium and an optional `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` override.

## Deployment

Production Worker/assets deployed as `4d679ee0-27c4-4d06-8dc9-7e5181d43e06` at https://cahayatahfidz.brightacademy.sch.id/ . The drag interaction runs in the web bundle and requires no new Android permission or APK change. Positive cloud reward synchronization is not claimed; production database availability remains a separate limitation documented in the previous audit.

Implementation reference: [W3C Pointer Events: touch-action and pointer capture](https://www.w3.org/TR/pointerevents3/). This patch uses canonical words as the movable units in the existing Susun Ayat game.
