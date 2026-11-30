# Brightoria v15 and card exports — 30 November 2026

## Scope and provenance

Ported seven existing islands and their lobby from v15, retaining the audited Cahaya Tahfidz mobile runtime. Added eleven runnable card exports in two separate, initially collapsed categories in the game arena. Product labels use Cahaya Tahfidz / Lumi. The original ZIP names below identify the inputs; the Full Source archive's internal README still calls itself v4.

| Input in Downloads | SHA-256 |
| --- | --- |
| Brightoria-Arcade-Hijaiyah-3D-v15.zip | `9d8749b91af61c1f3447d3e237587fc590a42226c7de7283d5f9639b5afd772a` |
| Brightoria-Kartu-3D.zip | `d0cb066a40f79aae92a676b7bf19214c8c0b80d8da09db9ab12950e209e5cbe7` |
| Brightoria-Card-Games-Full-Source-v5.zip | `ec13d6bac725f119559bee7b69047330519cafac90be69419ef3349caf87a536` |

`BRIGHTORIA_CARD_IMPORTS.json` records per-export source hashes and published sizes. There are seven Three.js card games plus four runnable web exports (three Phaser games and one Three.js runner). Godot, Pyxel and GDevelop editable projects are retained in `tools/brightoria-card-sources/`; they are not advertised as browser builds.

## Performance and compatibility decisions

- Kept the first two protected island scripts byte-identical, DPR 1 on mobile, disabled mobile antialias/shadows, retained the 30 fps rendering ceiling and hidden/paused rendering guards, card texture reduction and disposal fixes.
- Upstream v14/v15 added a second WebGL renderer for title portraits. Replaced that invocation with supplied portrait PNGs, avoiding the additional context in player mode.
- New card games receive the same mobile DPR/shadow/antialias and frame budget. Halved card texture backing resolution while preserving design coordinates. No engines are instantiated on the main arena page; only the selected iframe runs and is removed on return.
- Deduplicated byte-identical engine code and fonts into content-hashed shared assets (about 2 MB total). New HTML exports are about 43–76 KB each, before compression, versus embedded engines/fonts in every upstream page. These engines still cost a first download; the smaller HTML size is not the total first-load transfer.
- Hashed shared assets use one-year immutable caching; known versioned game HTML uses five-minute caching. App shell remains no-store. Worker allowlists cover both `.html` and canonical extensionless Cloudflare URLs; unknown SPA fallbacks are never treated as known games. Existing island launch URLs remain extensionless.
- Per-child profile suffixes isolate new stars/progress, including local clear operations. Shared key names cannot erase other profiles through the game clear operation. Local storage is not an authorization/security boundary.
- Locked levels cannot be started through the public start helper; public solve/seek/reward test mutators were removed. Tests inject private helpers into intercepted HTML only and call native answer handlers.
- Three.js cards support portrait and landscape. The fixed 960×540 Phaser exports letterbox in portrait; landscape is explicitly recommended in their category for readable controls. No claim of a redesigned portrait Phaser layout.
- The new card games save their own local progress/stars; this patch does not turn local stars into server-verified account XP or pet rewards.

## Validation

Completed locally:

- `npm run lint`, `npm run build`.
- `node scripts/verifyBrightoriaV2.mjs`: protected runtime hashes, syntax, mobile/runtime/profile guards, four hints and no title portrait renderer invocation.
- `node scripts/verifyBrightoriaCards.mjs`: eleven pages parse; shared hashes match; fonts/scripts resolve locally; profile/performance guards and no public answer mutators.
- `node scripts/auditBrightoriaV2.mjs`: seven islands at four viewport sizes (320, 392, 726 and 1280 px), help/start/pause/resume, touch, three-level progression, map/profile isolation and Mad spelling.
- `node scripts/brightoria/auditV12.mjs`: all seven islands completed through native answer handlers/autoplay; practice and four-hint paths. Accelerated practice may legitimately finish Mad by following the default lane; the test retries before checking subsequent failure/recovery paths.
- `node scripts/auditImportedCardGames.mjs`: all eleven exports boot without uncaught JS errors and have no horizontal overflow at 320×568, 392×726 and 740×360. Seven Three.js card games complete level one with saved stars, DPR 1 and fresh-profile isolation. Phaser memory and duel complete through native answer handlers; rain and runner register successful catches (not full-round completion).
- `npx tsx scripts/auditCardGameHub.ts`: real gallery opens each of eleven games with version/profile parameters; ready state, 320/392 px iframe bounds and return/removal pass. Categories start collapsed and no game iframe loads initially.
- `npx tsx scripts/verifyWorkerBoundary.ts`, `node scripts/verifyServiceWorkerCache.mjs`, `node scripts/verifyDeferredProgressBuild.mjs`: API boundaries, known/unknown game caching, offline ownership and deferred dependency graph pass.
- Local Wrangler Assets smoke confirms `.html` canonical redirect followed by 200 and five-minute cache policy for new exports.

Browser evidence on this machine: `/tmp/cahaya-v15-browser.log`, `/tmp/cahaya-v15-practice-final.log`, `/tmp/cahaya-cards-final.log`, `/tmp/cahaya-cards-gallery.log`, `/tmp/cahaya-imported-cards/results.json`, and screenshots in `/tmp/cahaya-imported-cards/`. These temporary paths are not repository artifacts. Private QA hook slots are in `scripts/fixtures/brightoriaCardHooks.json`, never published in `public/`.

ADB reported no attached devices. Physical Android GPU/frame timing, WebView/audio/background behavior and device notification integration are **not verified by this patch**. Browser mobile emulation demonstrates functional and layout checks, not a physical-device FPS benchmark. Existing notification/backend subscription behavior is outside this game import.

## Reproduce imports

Safely extract archives to separate directories. Prepare seven baseline HTML files with `git show e69e9f1:public/games/brightoria/<name>-3d.html` (before this port); do not use upstream unoptimized files as the baseline. Then run:

```sh
python3 scripts/importBrightoriaV2.py <extracted-v15-root> <baseline-directory>
python3 scripts/importBrightoriaLobbyV2.py <extracted-v15-root>/arcade-3d.html
python3 scripts/importBrightoriaCards.py <extracted-Kartu-3D-root> <extracted-Full-Source-v5-root>
node scripts/verifyBrightoriaV2.mjs
node scripts/verifyBrightoriaCards.mjs
```

Covers were captured from actual game screens. `CARD_CAPTURE_COVERS=1 node scripts/auditImportedCardGames.mjs` refreshes card covers explicitly; normal tests do not rewrite them. Cache version is `20261130-15` in the application and island lobby. Engine attribution remains in the unchanged shared vendor files.

## Deployment

Production Worker version: `64d44aa8-b03b-41fd-b4ab-b6f35792f6b4` on `cahayatahfidz.brightacademy.sch.id` (manual Wrangler deployment; no database migration). `scripts/smokeImportedCardGames.mjs` passed for all eleven exports against production: HTTP 200 after canonical redirects, expected cache headers, real asset/font loading, no game CSP failures or uncaught runtime errors, and actual start/render on the seven Three.js card games. This uses no private answer hooks. Cloudflare's optional injected analytics beacon is intentionally blocked by the game CSP; this specific non-game script is reported separately, with all other CSP violations failing the smoke test. No extra external analytics host was allowed to make a test pass.
