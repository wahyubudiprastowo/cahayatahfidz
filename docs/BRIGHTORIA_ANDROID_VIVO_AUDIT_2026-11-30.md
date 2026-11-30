# Physical Android follow-up — 30 November 2026

Device: Vivo 1919, Android 12, Qualcomm SM6150, WebView 157.0.8103.50, 1080×2400 physical pixels; the audit WebView reports 360×764 CSS px in portrait. Installed the existing isolated `com.cahayatahfidz.audit.gpu` debug APK and loaded live production assets. This is a diagnostic wrapper, not a distribution APK certification. No account or learner data was cleared. Rotation was temporarily changed for the 2D touch test and restored to its original setting (0).

## Findings and patches

1. **Card frame pacing:** using the previous actual render time as the next deadline repeatedly skipped a refresh on this phone. The seven new Three.js cards measured 24.5–25.6 render FPS in five-second samples. Changed to a carried 30 Hz deadline with missed-interval compensation and reset on hidden state. Retesting the same seven games measured 29.9–30.1 FPS. DPR remains 1, mobile antialias/shadows remain disabled, texture resolution is unchanged. This improves timing without raising the target render budget. Seven existing v15 islands remain untouched and sampled about 30 FPS; each paused with zero extra renders.
2. **Occluded memory cards:** native Android screenshots showed cards partially buried in the stone table, with another card behind its neighbor. `Kartu Kembar Hijaiyah` now lays out separate rows above the table, adjusts the camera for portrait/landscape and reserves HUD space. Resize updates existing unmatched card slots. The browser projection regression checks all three levels at 320×568, 360×764 and 740×360: every card clears the HUD, viewport edges and other card targets.
3. **Broken lock glyph:** upstream `\\u1F512` was not a valid five-digit JavaScript Unicode escape. Replaced with the actual lock glyph. Also replaced remaining uppercase BRI text on card backs with LUMI.
4. **Leftover debug controller:** removed upstream `window.__ctrl`, which still exposed native solve methods despite removal of `__api.solve`. Static verification now rejects either exposed controller/solve path. Private intercepted browser QA still calls the original answer handlers, without publishing helpers.
5. **Audit capture correction:** WebView CDP screenshots omitted or distorted GPU surfaces on this device. The physical card audit now captures `adb exec-out screencap -p` instead. Earlier CDP screenshots are not used as proof of visual quality. Source and measured behavior are reported separately, following the local `reap-08-android` audit guidance.

## Verified interactions

- All eleven card exports loaded on the phone without uncaught runtime errors or horizontal overflow. Seven card games started through real DevTools touch events; main menu buttons measured 44 CSS px tall. Optional Cloudflare-injected analytics remains blocked by CSP; no game asset violation was observed.
- Physical memory 3D touch play after the board patch reached `won`, score 28 and two locally stored stars, without solve/answer injection. After pressing Home, `document.hidden` became true and render count remained unchanged across the two-second hidden sample; returning to the activity resumed rendering.
- Physical Phaser memory play in landscape (770×324 CSS px) selected a deck and level through touch, then tapped two cards. Move count advanced from 0 to 1. Portrait letterboxes; this patch does not claim a redesigned portrait Phaser UI.
- Production app gallery: opened the Game subtab, expanded each category, launched one 3D and one 2D card game and returned through the header button. Both ready iframes fit x=0, y=56, width=360, height=708, with no horizontal overflow; each iframe was removed on return. The device was left on the dashboard.
- Browser regression: eleven card boots/native-handler gameplay paths and gallery launch/return checks passed; nine board/viewport combinations passed. Board regression is now part of the existing browser CI job.
- Static protected island/runtime checks, imported-card checks, TypeScript, build, service-worker cache ownership and deferred dependency checks passed.

The structured measured evidence is in `docs/evidence/brightoria-vivo-2026-11-30.json`. Temporary detailed logs and native screenshots are under `/tmp/cahaya-vivo-*`; they are intentionally not published as app assets. Render counts are short foreground samples, not a sustained battery or thermal benchmark. Device-specific notifications, GPS/adzan, authenticated tiers and server XP were not retested in this follow-up.

Production cache revision: `20261130-19`. Worker version: `1cb2d12a-a2f1-4453-a786-76b1192b6085`.

## Mobile game navigation follow-up

The mobile bottom bar previously omitted Game; the header Menu only exposed account/calendar actions, while desktop navigation was hidden on mobile. Added Game between Ibadah and Akun, retaining all existing destinations, and a compact `Jelajah Pulau & Game` shortcut near the top of Beranda. Both use the existing navigation controllers.

Verified live production on the Vivo through ADB: from Akun, the bottom Game button opens the island map; the Beranda shortcut opens that map as well; the inner Game tab opens the arena. Six bottom buttons measured 57×48 CSS px at 360×764, without horizontal overflow. Independent browser checks at 320, 360, 392 and 768 px confirmed all six targets remain at least 48×48 and within the viewport. TypeScript and production build passed. Native screenshots/log are in `/tmp/cahaya-mobile-game-navigation/` and `/tmp/cahaya-mobile-game-navigation.log`.

Navigation deployment Worker version: `e82b2613-81dc-4e53-b4c2-2e2b196d1afb`.
