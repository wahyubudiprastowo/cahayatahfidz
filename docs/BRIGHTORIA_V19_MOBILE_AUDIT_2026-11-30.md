# Brightoria card v19 mobile patch — 30 November 2026

## Scope and provenance

Imported `Downloads/Brightoria-Kartu-3D (2).zip`, whose README identifies v19, SHA-256 `71b6c98270f1a68ed7bccb9942bef978f8da26fa7d512953f67990b8f5f6e78b`. Extraction checked path traversal, symlinks and expanded size; the supplied build script was not executed. Editable upstream sources are retained in `tools/brightoria-card-sources/threejs-v19/`. The four Full Source v7 web exports remain unchanged.

The gallery now lists nine 3D card games, adding Lembah Tanwin and Kota Kalimat with actual gameplay covers. Existing IDs, storage prefixes, progression, islands and navigation remain intact. Card release revision: `20261130-cards-v19-v7-r1`.

## Fixes beyond the upstream update

- Adapted v19's changed Duel source anchors to retain the previously audited separated answer cards, explicit requested harakat and visible enemy HP.
- Retained mobile DPR 1, disabled mobile antialias/shadows, reduced card textures, shared engine/font hashes and the single 30 Hz RAF loop, including background/context recovery.
- Enlarged Tanwin answer cards. A rotation sweep revealed the highest card crossing the landscape HUD; landscape camera distance/aim now reserves that space.
- Kota Kalimat's original cards measured roughly 32 px wide at 320 px. Cards now use larger, separated rows of at most three. The camera adjusts to the number of rows for the whole word, avoiding camera jumps as letters are used. Level 3's six-card final word clears the HUD and other cards in the audited sizes.
- Dispose removed slot geometry/materials/textures when changing words, instead of removing meshes without releasing resources. Corrected the level-one description to four words, matching gameplay.
- Adopted v19's tighter Pabrik bin positions/camera; enlarged the harakat labels slightly after their projected height measured below 44 px.
- Cahaya Tahfidz/Lumi branding, scoped storage and 44 px DOM controls remain.

## Browser validation

- Thirteen exports booted; nine 3D games completed their first level through native handlers in private local fixtures. The four v7 web gameplay regressions passed. The changed new games and Pabrik were rechecked after their final layout fixes.
- Nine-game lifecycle suite passed WebGL loss/restoration, render pacing after repeated resume events, five hearts, compact HUD bounds, mute preservation, legacy progression and child isolation. Existing real touch-drag and Phaser menu/card paths passed.
- Memory's three levels and Duel answer geometry passed at 320×568, 360×764 and 740×360.
- New `auditCardV19Mobile.mjs` checks Kota Kalimat through all three levels (including the six-card word), Tanwin across 12 rotation angles, and Pabrik labels at those three sizes. It checks viewport/HUD bounds, separate targets, minimum projected dimensions and RTL slot order. Actual answer touches in both new games increased score. Private fixture access is not shipped in game HTML. This regression is included in CI.
- Thirteen gallery launch/return paths, TypeScript, production build and protected-island/static card checks passed.

## Physical device and deployment

Pending final on-device measurements and deployed asset checks. Browser assertions do not substitute for physical-device FPS or sustained thermal testing.
