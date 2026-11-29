# Mobile compatibility, proportional UI and speed follow-up

Device: Mi A1, Android 14, Android System WebView 157.0.8103.50.
ADB serial: `43f2a2750704`. Tested package: `com.cahayatahfidz.audit.gpu`.
Current web deployment: `aa4ef907-e832-41f4-a0f0-07d855ba214f`.
This report combines the 28 November performance baseline and the 29 November
compact UI/lobby follow-up. The original Android package and its data remain
separate from the updated diagnostic GPU package.

## Changes

- All seven standalone games use a mobile graphics profile: DPR 1, no MSAA,
  dynamic shadows disabled, and a 30 FPS render budget. Desktop settings retain
  their previous quality. Pause stops rendering; hidden documents reset timing
  and release movement input. FPS telemetry now uses the real elapsed interval.
- Normal embedded play no longer automatically builds slot thumbnails in a
  second WebGL renderer or exports their PNGs. The editor can explicitly opt in
  through `GAME.studioPreview`; its rendering hook remains available.
- Three.js world code loads when Jelajah 3D is selected. A handled WebGL2 startup
  failure or context loss offers a working return to the 2D map.
- The audit Android Activity uses `singleTask`. Reopening the app twice retained
  one Activity and one WebView, rather than stacking additional WebViews.
- The arcade now opens the maintained game URLs instead of old embedded HTML.
  Its CSP explicitly allows same-origin game frames and cover images. The first
  URL-based lobby test exposed a CSP block; this was corrected and the embedded
  Fathah launch subsequently reached `playing` with an intact WebGL context.
- Existing JPEG covers were extracted without editing their pixels. They load
  lazily as separate assets and are reused by the arena. The catalog HTML fell
  from about 1.87 MB to 23.7 KB; this is HTML size, **not** the total transfer for
  all images and games. `scripts/compactArcadeCatalog.py` maintains these URLs.
- Mobile intro headings are now 18px, with a 22px desktop cap, 13–14px body text,
  12×14px padding and a 360px maximum width. The world action card is capped at
  300px with smaller padding; its action targets remain 48px high.
- Arena thumbnails are 112px high on phones, with 14px titles. Actual game covers
  replace the large emoji treatment. Mobile lobby previews/duplicate lists are
  hidden, and its featured heading is 18px.
- A native screenshot revealed the lobby toolbar's title was overriding its
  mobile hide rule and clipping the game HUD. The touch layout now has a fixed
  52px bar and matching frame offset, translated labels, and no duplicate
  fullscreen action when embedded in the app.
- At 320px width, the island stepper caused horizontal overflow. Its layout now
  uses bounded grid columns, shorter mobile labels and 48px action targets.
- A still-open Android session was found running an older application module:
  it showed 16px emoji cards while the revised module contains 14px cover cards.
  Changing only a URL fragment did not reload that module. Worker revisions are
  now generated from the built shell and public assets on every changed build;
  activation refreshes an existing client, and foreground checks request updates.
  First-time worker control avoids an unnecessary extra cold reload. In the
  device test, updating the worker changed the root module from `index-D87ml0kM`
  to `index-BMI58Jac` and left only cache `tahfiz-anak-v9-5d27f500a083681e` active.
  The final release was confirmed on-device as `index-BprkjyFs` with only cache
  `tahfiz-anak-v9-39602579e7c45f7b`. Foreground checks are throttled to five
  minutes; immediate hot updates on every quick resume are not guaranteed. The
  final confirmation explicitly requested a registration update, then waited
  for activation, cache cleanup and the new module, rather than treating the
  presence of an installing cache as proof of activation.
- Worker navigation caching previously stored every same-origin HTML navigation
  under `/index.html`, including game iframe HTML. Games now keep their own
  cache keys and offline fallbacks. The regression test verifies shell/game
  isolation, missing-game errors, API/origin bypass, server-error preservation
  and retention of unrelated cache namespaces. Progress storage is not cleared.

## Speed evidence

Direct-navigation samples on the same Android device, three seconds per game:

| Game | Before mobile profile | After mobile profile |
| --- | ---: | ---: |
| Fathah | 24.6 FPS | 29.8 FPS |
| Kasrah | 25.6 FPS | 29.7 FPS |
| Dhammah | 59.9 FPS | 29.9 FPS |
| Sukun/Tanwin | 20.3 FPS | 29.9 FPS |
| Syaddah | 25.2 FPS | 29.9 FPS |
| Mad | 43.7 FPS | 29.1 FPS |
| Kota Al | 44.0 FPS | 29.8 FPS |

The lighter games deliberately render fewer frames under the 30 FPS mobile
budget. Baseline renders ran on every RAF callback; revised builds expose an
actual render counter. These are short samples with normal caching, not a
controlled cold-network or thermal benchmark. The native process was restarted
for the updated single-Activity APK, so total memory differences are not treated
as a controlled before/after memory benchmark.

All seven revised direct games reported an intact context, no auxiliary preview
context, no captured runtime errors, and zero rendered frames during the pause
sample. The world sustained 29.8–29.9 actual renders/second across six consecutive
five-second windows. Game readiness varied around 1.3–2.3 seconds in that pass;
initialization still produced 236–620ms long tasks. **Cold startup is not claimed
to be faster or free of blocking work.**

Reproducible checks:

```sh
python scripts/auditMobilePerformance.py 9223
python scripts/auditWorld3d.py 9223
node scripts/verifyServiceWorkerCache.mjs
```

## Compatibility evidence

- Six primary guest routes at 320×640, 360×640, 392×670 and 740×360, sampled at
  top/middle/end: 72 checks passed for page/main horizontal overflow, overlap
  with bottom navigation, and minimum 48px navigation targets. The 320px stepper
  failure was reproduced before the correction and passed afterward.
- Actual Android rotation produced 698×364 landscape and 392×670 portrait.
  Sampled world HUD/jump controls remained in bounds, with no page overflow.
  Original rotation settings were restored afterward.
- World movement regression passed: joystick release, jump/landing, camera swipe,
  mute without rebuilding the scene, guide pause/resume and exit disposal. One
  initial check sampled before the guide opened; the test now waits for the
  dialog's actual presence before asserting rendering is paused, and passed.
- Simulated unavailable WebGL2 and deliberate context loss both displayed the
  fallback. Touching its return button restored the map; opening 3D again worked.
- Fathah was started through nested lobby frames using real CDP touch input.
  The revised toolbar leaves a 392×554 game viewport on the native phone.
- All seven nested lobby games subsequently started through real touch input.
  Their intro headings measured 18px and cards were 360px wide, approximately
  116–175px high in the 392×554 frame. Frame counts, bounds and context health
  were checked; complete raw results are in `arcade-seven-29.json`.
  Their sampled render rates were 29.3–30.0 FPS. A further direct-game matrix at
  320×640 and 740×296 passed all 14 bounds/HUD-overlap checks using the revised
  18px cards (`game-bounds-29.json`).
- The latest loaded arena module was verified directly: 14px title, 112px
  thumbnail and a successfully loaded 960px-wide cover. A live Cache Storage
  check after a nested game navigation retained the root app HTML at
  `/index.html` and stored the game separately (`service-worker-live-29.json`).
- The 320px world HUD initially wrapped the profile into Sapa. Below 360px it
  now displays avatar/level, retains an accessible group name, and uses narrower
  spacing to accommodate fractional border/layout rounding. Larger viewports
  retain the child name.
  Final bounds checks passed at 320×640, 360×640 and 740×360. The profile's bottom
  is above Sapa in all three cases; the panel is 288px wide at 320px and capped
  at 300px on the wider samples. The small-screen challenge label is shortened
  to one line while retaining its full accessible name. Native 392px screenshots
  show the rendered world and compact panel; the emulated 320px CDP screenshot
  omits the composited WebGL surface and is used for overlay layout only.
  A final actual render-counter sample measured 29.7 FPS. Native object counts
  still showed one Activity and one WebView.
- In an embedded Fathah run, Android Home froze both the frame counter and game
  time; resuming the Activity restored rendering. A longer audit later hit the
  Android screen timeout; those incomplete measurements were not used to claim
  that all seven lobby games passed. Subsequent scripted runs wake the device
  between games and assert document visibility before accepting render samples.

Raw results and native screenshots are under the gitignored `artifacts/android/`
directory, including `mobile-speed-before.json`, `mobile-speed-after.json`,
`mobile-compat-ui.json`, `world-speed-sustained.json`, and rotation screenshots.

## Coverage limits

This is one Android 14 device/WebView and a guest session. It does not certify
older Android/WebView releases, iOS, font scaling/screen readers, every scoring
path, authenticated tiers, multiplayer, extended battery behavior or OS prayer
notifications. The audit APK still requests INTERNET only; GPS, microphone and
native prayer scheduling are not implemented by this diagnostic wrapper.
