# Mobile UI, performance and Susun Ayat achievements

Latest continuation: [startup and weekly report follow-up](MOBILE_STARTUP_PROGRESS_AUDIT_2026-11-29.md).
The release and timings below describe the earlier broader audit.

Production release: `eccc7fd2-9150-4042-9853-7b96a7857e0e`.
Connected Android WebView confirmed `/assets/index-C4h0kahm.js` and cache
`tahfiz-anak-v9-e6497acb30ccdf4e`. Device: connected Mi A1, Android 14,
WebView 157.0.8103.50, isolated GPU audit APK, guest profile.

## Findings repaired

| Finding | Result |
| --- | --- |
| Long guest introduction and family promotion consumed the dashboard | Shorter introduction and CTA; family information collapsed by default. Its carousel timer stops while collapsed. |
| Three map controls wrapped into tall rows; level pill wrapped | One compact mobile row with three 44px targets, shorter visible labels, full accessible names, and a non-wrapping level pill. |
| Ibadah repeated a long heading and used nested scrolling | Compact heading, horizontal 44px tabs, natural page scrolling in full-page mode. Modal mode retains bounded scrolling. |
| Small tasbih presets/reset and reminder form fields | Minimum 44px control heights. |
| Ibadah clock always said WIB and learning advice used fixed regional times | Clock formats the selected prayer timezone (WIB/WITA/WIT); advice references local prayer times without fixed clock ranges. GPS permission delivery itself was not exercised. |
| Tafsir list overflowed horizontally for several Arabic surah names | Bounded flex columns, wrapping metadata, constrained Arabic column, semantic surah buttons. Reader arrows, verse chips and actions have 44px targets. |
| Native Android Back did not consume the header menu event | Header actions, child profile and parent menu close before navigating away. Escape and route-change cleanup are supported; higher player dialogs retain their own Back handling. |
| Shared main scroller carried an old page's offset into a different menu | Top-level menu and submodule changes reset the content scroller before paint. Final native bottom-navigation tests start from a scrolled page and assert a zero offset on arrival. |
| New worker cache could coexist with an older loaded root document | App-shell network fetch bypasses browser HTTP cache while preserving offline fallback and game/shell isolation. Verified current bundle after a native cold launch. |
| Per-word puzzle renders repeatedly checked entitlement for all 114 surahs and sanitized board text | Memoized entitlement list and tokenized surah data; existing text-width fitting retained, with a resize-event fallback when ResizeObserver is unavailable. |
| Puzzle had XP receipts but no independent achievement journal | Added versioned per-child local journal, distinct-verse goals, actual earned/locked badges, receipt migration and resume at the first unfinished verse. |

## Achievement behavior

The journal is independent of the shared GAME XP budget. A correctly completed
verse still counts when XP is capped. Repeating the same verse or doing it at a
different difficulty does not inflate the number of distinct verses or the
three-verse daily goal. Existing puzzle XP receipts can reconstruct earlier
completions without granting XP again. Historical completions without a receipt
or journal cannot be reconstructed.

Five earned badges: first completed verse, ten different verses, all verses of
one surah, one verse without hints, and learning on three different days.
Days need not be consecutive. Unlocked timestamps persist. Opening the game,
incorrect answers and recovery missions do not themselves unlock completion
badges. Correct verse order is not presented as proof of memorization or a
recitation score.

Collections are available in Account, Game → Collection → Lencana Prestasi,
and puzzle settings. The Tahfiz entry shows today's progress. Completion gives
specific praise, actual XP, new-badge feedback and progress toward three verses;
at the daily target a break/finish option is offered. There is no lost-streak
penalty, paid recovery, random loot or new notification loop.

Hearts and this journal are local to the device and child profile. They are not
cloud-synced achievements. The UI explicitly labels local storage. Existing XP
cloud transport is unchanged. Resume starts the first unfinished verse;
partial word placements survive recovery but are not restored after exiting.

## Executed checks

- `npm run lint`, `npx tsx scripts/verifyAyahPuzzle.ts`,
  `node scripts/verifyServiceWorkerCache.mjs`, `npm run test:pricing`, production
  builds and `git diff --check` passed.
- Canonical puzzle tests cover all 6,236 verses, correct choices, repeats, hints,
  practice pagination, real XP deduplication and daily caps. Journal regressions
  cover all five badges, repeated difficulty/day boundaries, child isolation,
  persisted unlocks, corrupt local data and historical receipt migration.
- Six main routes × four viewports × three scroll positions = 72 container
  checks at 320×640, 360×640, 392×670 and 740×360: no root/main horizontal
  overflow or visible main-button overlap with bottom navigation; navigation
  targets at least 48px. These measurements are not a claim that every possible
  dialog or every text node has been certified.
- 22 route/action cases: all six Quran module entries; five Ibadah tabs; tasbih
  increment/reset; five Game tabs; four collection tabs; collapsed information
  expand/close. No sampled small targets remained. Native touches were used.
- Final release: all five bottom navigation targets; native Back on header,
  child-profile and parent menus; Tafsir list/reader at 320px, next/previous
  verse and 44px reader navigation passed.
- Three real touch-completed verses produced a 3/3 daily goal, an earned first
  badge and a still-locked ten-verse badge; reopening selected verse four.
  Account displayed the same journal. Test-specific profile XP, ledger, hearts
  and journal data were backed up/restored in the diagnostic guest.
- Hearts regression: 5 → 0 → 2; duplicate wrong taps cost one heart; recovery
  mistakes cost none; duplicate finish grants only once; partial placement is
  retained; zero survives reopening and difficulty changes.
- Offline document reload loaded the cached app, Quran data, local Arabic font
  and puzzle options. A 125% CSS zoom check retained in-bounds player/buttons.
  CSS zoom is not a substitute for Android system font scaling tests.
- Seven 3D games launched from the real host bridge, received touch-to-start,
  used a single iframe with a 56px toolbar, and rendered at 29.8–30.2 FPS in
  three-second samples. No lost WebGL context was reported. These are launch
  and short-play checks, not complete challenge/scoring certification.
- Jelajah 3D: joystick movement/release, jump/landing, camera swipe, mute without
  resetting the world, guide pause/resume, ~29.95 FPS over five seconds, and
  disposal on exit passed. A script tap immediately after camera dragging was
  initially suppressed; the guide worked after gesture settling and passed
  the repeated sequence with a settling interval.

## Performance measurements

Five warm openings and five correct-word touches on the same Android:

| Measurement | Before | After journal/layout changes |
| --- | ---: | ---: |
| Median observed open readiness | 134 ms | 144 ms |
| Median touch to two animation-frame callbacks | 70 ms | 72 ms |
| Observed long tasks during sampled puzzle interactions | 0 | 0 |

These are small diagnostic samples including automation overhead, not field INP
or evidence of a statistically significant speed improvement. The after sample
had a 266ms opening outlier. There was no material change in sampled touch
latency. The source optimization removes repeated work without adding a puzzle
animation loop.

Native cold launch before the final scroll-reset polish: Activity TotalTime 1.126s; document DOMContentLoaded
about 1.588s after navigation; audited dashboard readiness 5.23s wall time from
launch command, including debugger attachment/polling and lazy page readiness.
Cold startup is slower than warm menu interaction and remains a performance
opportunity; this run does not claim instant cold launches.

## Evidence and limits

Generated evidence is under `artifacts/android/`: `mobile-compat-ui.json`,
`menu-actions.json`, `puzzle-perf-before.json`, `puzzle-perf-after.json`,
`journey-audit.json`, `puzzle-hearts-audit.json`, `offline-compat.json`,
`arcade-final-speed.json`, `cold-start-final.json`, `critical-final.txt`, `puzzle-daily-goal.png`, and
`puzzle-achievements.png`. Native screenshots are preferred over CDP images
when inspecting composited/sticky layers, which can be miscaptured by WebView.

Coverage is one Android device and its guest flow. Authenticated PRO/admin,
cloud achievement sync, purchases, every audio output, multiplayer, real GPS
permission delivery, system font scaling, and OS notifications/background
reminders were not certified. The diagnostic APK requests INTERNET only and
does not establish native notification/GPS support. Existing frontend fallback
messages must not be mistaken for proven background operation.

Measurement references: [Chrome long animation frames](https://developer.chrome.com/docs/web-platform/long-animation-frames)
and [Android slow rendering](https://developer.android.com/topic/performance/issues/render).
