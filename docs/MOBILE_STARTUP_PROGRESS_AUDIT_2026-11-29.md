# Startup and weekly report follow-up

Release: `449b20e3-21f7-4b90-a5a0-7e2a2c9ed6cb`.
Android confirmed `/assets/index-Cc0SY5dz.js`, cache
`tahfiz-anak-v9-fc3260ffdca7a7c6`.

This follows the broader [mobile UI and achievement audit](MOBILE_UX_ACHIEVEMENT_AUDIT_2026-11-29.md).
Same connected Mi A1, Android 14, WebView 157, isolated GPU audit APK and guest.

## Changes

- Dashboard duration chart loads when its section approaches the viewport or
  its explicit load button is used. The weekly report module loads on demand.
  Closed account/parent reports do not request chart implementations.
- Chart source modules have their own production chunk. Importantly,
  `includeDependenciesRecursively: false` prevents shared dependencies/icons
  from being captured into that deferred chunk and making it eager again.
  A lazy React component alone did not solve the original bundle coupling.
- Local error boundaries keep a chart download failure inside its widget.
  Report loading has a visible close action; Android Back/Escape also work
  while loading. Other learning menus remain usable after a chart failure.
- Weekly report uses a body portal, bounded viewport height, independent content
  scrolling and at least 44px controls. Week arrows have accessible names and
  chart tabs expose their selected state. Footer actions can wrap.
- Report header and empty-state cards are smaller. Empty activity no longer
  displays a hardcoded “Mumtaz” score; it shows a dash and “Belum ada penilaian”.
  Duplicate badge emoji and the library name in the product heading were removed.
  The score chart now describes a training target and avoids claiming a learner
  is near that target when the score is low or empty.
- Report sharing follows the existing global hide preference. No share was sent
  and the clipboard was not modified during QA.

## Evidence

Three cold native-process starts per version, with cached web assets, on the
same device. Readiness includes native launch, debugger attachment/polling and
the initial dashboard becoming available. This is not field INP or a cold-install
network benchmark.

| Run | Before | After |
| --- | ---: | ---: |
| 1 | 2.99s | 2.77s |
| 2 | 2.90s | 2.74s |
| 3 | 2.94s | 2.77s |
| Median | 2.94s | 2.77s |

All before runs requested the ~423KB chart vendor chunk during initial dashboard
startup. All final after runs requested neither chart vendor nor progress chart
chunks at startup. This resource isolation is the strongest evidence; the small
timing sample does not establish a general performance gain across devices.
The earlier 5.23s reading was a single different run, not the baseline used here.

`scripts/auditDeferredProgress.py` passed directly through Android WebView CDP:

- No initial chart request on dashboard or account with reports closed.
- Real chart appears after scrolling to the dashboard section.
- Report at 320×640, 392×670 and 740×360: viewport-bounded card, body portal,
  minimum 44px buttons, four working chart tabs, working previous/next week,
  hidden sharing and native Back dismissal.
- Empty report has no false “Mumtaz” score.
- Blocking the real chart chunk with HTTP and service-worker caches bypassed
  produced a local error; the Tahfiz navigation still worked. Network settings,
  viewport overrides and the original share preference were restored afterward.

The final native Back/header/profile/parent-menu, five bottom-navigation targets,
and 320px Tafsir next/previous smoke passed. Puzzle journal/XP regressions still
pass, including 6,236 canonical ayahs, deduplication, daily caps and earned badges.
The existing real-touch three-verse journal/resume test also passed during this
follow-up; puzzle completion/reward logic was not modified.
The broader six-route/four-viewport/three-scroll-position layout regression
also passed all 72 samples after introducing deferred chart loading.

Validation: `npm run lint`, production build/deploy,
`node scripts/verifyDeferredProgressBuild.mjs`,
`node scripts/verifyServiceWorkerCache.mjs`,
`npx tsx scripts/verifyAyahPuzzle.ts`, and `git diff --check`.

Generated artifacts: `artifacts/android/startup-before-{1,2,3}.json`,
`startup-after-{1,2,3}.json`, `deferred-progress-audit.json`,
`deferred-report-320.png`, `release-29.json` and `mobile-compat-ui.json`.

## Limits

This is one Android and the guest flow. Protected parent/PRO/admin workflows,
actual sharing/clipboard permissions, cloud achievement sync and native GPS/
background notifications were not certified. The previous platform limitations
still apply; this follow-up changes loading and report UI, not those services.
