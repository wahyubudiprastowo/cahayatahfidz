# Card games v18 / Full Source v7 patch

## Inputs

The newest local `Brightoria-Kartu-3D (1).zip` identifies itself as **Arcade Kartu 3D v18** in its README. The older unnumbered ZIP was not used. The Full Source archive identifies itself as v7. Exact archive hashes are recorded in `src/data/importedCardRelease.json`; each published HTML source hash/size is in `BRIGHTORIA_CARD_IMPORTS.json`.

- v18 archive SHA-256: `3613e11f4c473781c208e8cd2981365a9771f96cd5f34245dd4257da8fdc0a32`.
- v7 archive SHA-256: `0908057031a37f0cbd930f4a6a4626aa88bdf427852c567710ba8244b2a344b2`.

Archives were extracted with path/symlink and expanded-size checks. Supplied assembler scripts were inspected, not executed. Editable Three.js v18 and web v7 sources are retained alongside updated Godot/Pyxel/GDevelop projects in `tools/brightoria-card-sources/`. Native projects are source projects, not additional runnable browser exports; Python bytecode/cache files are excluded.

## Imported changes

Seven existing Three.js card pages receive v18 gameplay: five hearts, clearer level missions, 3/4/5 memory pairs matching the level descriptions, a longer 6/7/8-altar valley, drag controls, clearer answer-card positioning, camera-facing fantasy cards, corrected conveyor-card height and WebGL/audio recovery support. The four existing web exports receive v7 gameplay and its dismissible, rotation-aware Phaser landscape guide. Fonts and engine bytes remain content-hashed and shared.

The product still uses Cahaya Tahfidz / Lumi. Existing game IDs, iframe paths and per-child storage prefixes are retained, including the historical `cards-v5` path for v7 web exports. No progress reset, account/entitlement change or database migration is part of this patch.

## Safeguards retained or adapted

- Mobile Game tab, Beranda shortcut, island v15 runtime, world map and backend routes are retained. Existing island runtime fingerprint tests pass.
- Mobile DPR 1, disabled mobile antialias/shadows, reduced card textures and the 30 Hz carried rendering deadline remain. Hidden/lost-context pages now cancel their RAF; visibility/context restoration resumes exactly one chain and resets elapsed time. Recovery does not create another renderer.
- Source v18's direct resume render was folded into that guarded loop. Repeated resume events cannot start parallel RAF chains. Muting survives resume events.
- Memory uses the previously audited separated card rows above the table. It now fits 6/8/10 cards, reserves both HUD and mission-strip space, and retains its board FOV across repeated resize/orientation events. Other games receive upstream adaptive portrait FOV.
- Status HUD has explicit compact groups; interactive DOM controls retain a minimum 44 px height. Locked levels retain v18 explanatory feedback and cannot bypass progression through the public start method.
- Public solve/controller mutators remain absent. Browser tests inject private answer/inspection hooks only into intercepted local fixtures.
- UTF-8 metadata precedes injected scripts, preserving Arabic/emoji decoding. Broken upstream lock escapes and remaining BRI card-back text stay corrected.
- New cache revision is `20261130-cards-v18-v7-r4`, centralized in `src/data/importedCardRelease.json`. Only card game launches use it; existing islands retain their previous cache revision. No engine/font asset changed its content hash in this import.

## Completed validation

- TypeScript, production build, protected-island static guards, imported-card static checks, Worker API/cache boundaries, service-worker ownership and deferred dependency checks passed.
- Eleven browser game boots/gameplay paths passed. All seven card games completed their first level through native answer handlers in private fixtures; Phaser memory/duel won, and rain/runner registered catches. These are not claims of physical-device playthroughs.
- All eleven gallery buttons launched the right profile/version iframe and returned without leaving a game iframe behind.
- The final gallery repeat passed all eleven launches after waiting for both asynchronously mounted categories before counting them. GitHub Validate passed for application commit `3f9765b` (run `46396982914`).
- Memory layout passed all three levels at 320×568, 360×764 and 740×360, including repeated resize/orientation events, without card-card/HUD/viewport overlap.
- `auditCardLifecycle.mjs` passed forced WebGL loss/restoration for all seven games, stopped renders while lost, resumed renders, checked 30 Hz pacing after repeated resume events, five hearts, non-overlapping HUD groups, mute preservation and actual touch-drag movement in Terbang/Lembah.
- A legacy-format stars/best-score fixture survived the update and another child's clear operation. Fresh children retained zero progress and locked-level guards. Five wrong native memory answers caused loss without granting stars.
- Phaser guide dismissal survived a reload, stayed isolated to the child profile, and hid in landscape. A separate real-touch path selected its deck/level and turned two memory cards, advancing the move counter without answer hooks. New board/lifecycle regressions are included in CI.
- Live production HTTP/CSP/assets/boot checks passed for all eleven games; seven Three.js pages also entered gameplay with advancing render counts and DPR 1. Optional Cloudflare-injected analytics remains blocked, separately reported from game asset failures.

## Android follow-up and additional visual fixes

After unlocking the Vivo, the initial v18/v7 import loaded all eleven pages on-device. Seven Three.js games sampled 29.9–30.1 render FPS with DPR 1, zero renders during each hidden interval, successful resume and mute preservation. The Phaser landscape guide was dismissed through touch. These five-second samples are not a sustained thermal/battery benchmark.

Native screenshots then revealed that Duel's center answer could still be obscured. The final patch separates three answers above the question/mascot, adjusts its camera and moves enemy HP into the mission strip. The question now includes the requested harakat: upstream chose a random correct harakat but showed only a bare letter, which did not identify the intended answer. A real-touch browser path now selects the corresponding rendered card, increments the score and updates enemy HP from 60 to 40. Projected answer targets clear foreground objects, one another and the HUD at all three audited sizes.

WebView occasionally failed to paint the unpromoted status HUD above its WebGL surface. Compositing only the bounded HUD/mission strips fixes that without another WebGL renderer or increased scene resolution. The phone experiment confirmed the HUD repaint. Final automated browser checks cover both visual geometry and the visible HP counter.

The physical audit now requires the isolated app to be in the foreground before touches, captures and render samples, and discards a capture if foreground changes during capture. A final repeat was interrupted by a system Google activity covering the app; it was stopped rather than recording invalid FPS. A subsequent device check reported keyguard showing again. Final complete on-device revalidation of the additional visual patch is pending the device staying unlocked with the audit app in the foreground.

Temporary evidence is under `/tmp/cahaya-cards-v18-v7/`. Structured initial on-device measurements are in `docs/evidence/brightoria-v18-v7-android-2026-11-30.json`. No GPS/notification delivery claim is made here.

Production Worker version: `8c887cf9-87b4-4800-82dc-c05e0358d6c7`.
