# Card games v21 / source v8 — 1 December 2026

## Inputs and preserved state

- `Brightoria-Kartu-3D-v21.zip`: SHA-256 `bb54f3523394e62969b1d8dcdf8770c5bbb05462a9a76620bbd38ece82f3c2c8`.
- `Brightoria-Card-Games-Full-Source-v8.zip`: SHA-256 `542837dec79103dd29a61cab1c3b3e9616c30ad41a1407b32a9ecf5ddd2b59e7`.

Extraction checked expanded size, traversal and symlinks. Source and HTML files in the two archives are byte-identical; v8 additionally supplies vendor assets. Its contents do not replace the four older 2D/runner exports or the previous native-engine projects, which remain available. Upstream assembler scripts were inspected, not executed. Editable v21 sources and the v8 vendor provenance are retained in `tools/brightoria-card-sources/`.

The import preserves existing game IDs, per-child storage prefixes, progress, mobile Game navigation, islands, authentication and account access. Shared Three.js/Phaser/font hashes remain unchanged. Release revision: `20261201-cards-v21-v8-r1`.

## Adaptation and fixes

- Retain the carried 30 Hz mobile render deadline, DPR 1, reduced card textures, disabled mobile shadows/AA, single RAF recovery chain and mute preservation. Avoid reapplying already-integrated upstream optimizations. Embedded fonts are externalized into existing shared assets.
- Include v21 lane-area taps in Hujan Kartu, tighter portrait memory layout, initial missions and star tips.
- The supplied frame-fit logic still clipped important actors/props in landscape and desktop. Adjust Duel/Hujan camera framing, move the memory mascot beside the board, and adapt Kota Kalimat/Tanwin actor and lamp placement. Fantasy's landscape camera reserves additional margin. Decorative scenery can naturally extend beyond the camera; the assertions cover important actors/props and playable targets.
- Memory card geometry now follows orientation changes as well as card positions. This preserves useful touch sizes without allocating replacement textures. Resize also updates the compact HUD level name, avoiding a desktop label staying truncated after rotation.
- New curriculum summary presents four stages, 81 possible stars and a next-game action. Read the actual internal game IDs rather than upstream hub slugs, with per-child progress. Daily completion preserves its original daily baseline and completion flag across revisits; it does not disappear after one refresh. All-star completion offers replay without an impossible new-star target.

## Browser validation

- Projection tests cover main actors/props at 320×568, 360×640, 390×844, 740×360, plus actual desktop pointer contexts at 1280×800 and 1920×1080.
- Memory checks all three levels, repeat rotation in both initial orientations, minimum projected target dimensions and foreground visibility. Duel checks separate visible answers, requested harakat and score/HP after an actual answer touch.
- Kota Kalimat, Tanwin and Pabrik tests check target geometry and foreground visibility; Tanwin sweeps twelve rotation angles and Kota Kalimat includes the final six-card word.
- Curriculum tests cover child isolation, correct game keys, next lesson, persistent daily completion, day rollover and damaged/read-only storage. The gallery test actually launches the next lesson, simulates scoped progress and checks the resulting daily state and next-game button.
- Lifecycle checks cover forced WebGL loss/restoration, five hearts, single RAF pacing, background behavior, mute preservation, legacy stars/best scores, child isolation, locked levels and real touch-drag/Phaser controls.

Final gameplay, deployed asset and physical-device results are recorded below after completion.

## Android package

Updated the installed diagnostic wrapper (`com.cahayatahfidz.audit.gpu`) to version `0.21.8-audit`, code `2026120101`, using the existing debug certificate and an in-place update. The signed APK is in ignored local artifacts at `artifacts/android/CahayaTahfidz-v21-v8-audit.apk`. It loads the production website; it is not an offline bundle or a production-distribution APK. Learner/session data was not cleared.
