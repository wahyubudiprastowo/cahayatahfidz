# Brightoria v12 port, updated to latest v13 export

Date: 2026-11-29. Primary workspace: `/Users/wahyubudi/Documents/VContainer/CahayaTahfidz`.

## Source and merge

Latest authorized source is `~/Downloads/Brightoria-Pulau-Hijaiyah-3D (1).zip`, SHA-256 `a893510745293912d318d4b220d80086f8e31538468166507fd79e5772b1369c` (verified locally). Its eight HTML files are directly inside `/tmp/cahaya-brightoria-v12-latest`, **not** a nested `brightoria-islands-3d` directory. README identifies v13: all v12 practice/help/recap/accessibility changes plus power-ups, combo and Level 3 bosses.

Reproduce:

```sh
python3 scripts/importBrightoriaV2.py /tmp/cahaya-brightoria-v12-latest /tmp/cahaya-brightoria-v2/baseline
python3 scripts/compactArcadeCatalog.py
node scripts/verifyBrightoriaV2.mjs
node scripts/auditBrightoriaV2.mjs
node scripts/brightoria/auditV12.mjs
```

The importer merges gameplay into immutable pre-v11 canonical shells. It rejects an empty/wrong source root instead of silently importing nothing. Existing lobby behavior is retained; catalog URLs and both import paths use cache version `20261129-13`, as does the sole GameHub edit.

`docs/BRIGHTORIA_V2_PROTECTED_RUNTIME.json` remains unchanged. All seven embedded Three runtimes and metadata payloads match its exact SHA-256 values. The protected frame prefix, resize, input direction math, DPR 1/mobile texture budgets, mobile 30 fps limit, hidden/pause guard, render telemetry, editor-only auxiliary renderer, Mad diacritics and aa/ii/uu correction, font texture disposal, Kota `peek.crate.x` refresh fix and Syaddah mismatch-close guard remain enforced. Dhammah now also calls `billboardCards()` after its different `placeCamera(now)` signature. Source level speeds/durations remain intact.

## Port behavior

- The frame merger copies the complete incoming HUD block, including practice hearts/timer and Mad lane instructions, inside the protected frame loop.
- Practice has no decrementing time, life loss, ordinary enemies or bosses. HUD shows `LATIHAN` and infinity (Syaddah has pair progress rather than lives); state reports `hearts: null`. Practice's early finish return bypasses stars, unlock writes and best score writes, including when v13 power-ups/combo produce scores above the saved best.
- A latched `roundPractice` distinguishes the completed round from the next-round toggle. Turning practice off after a practice win cannot select the next locked level. Retry always starts the same level. Switching back to normal reapplies original level knobs.
- Three hints per round; paused hints are rejected. Hint/toggle/retry/primary buttons release keyboard focus. Pointer events cannot bubble into movement or balloon taps, and preview overlays allow world touch through. Syaddah can hint an unmatched tablet even before a first selection.
- Wrong-letter recap is reset per round and isolated by the profile-specific page instance. Persistent level and best keys retain `profileSuffix`; no cross-child recap/history storage was added.
- Folded tutorial and actual primary start/resume button remain. The timer/help row sits below the measured target banner, with combo/shield in a separate row. Touch controls are at least 44 px high. Kasrah retains v12's 4.7-unit cards and closer camera.
- V13 native power-up, combo and boss handlers are retained. Boss creation itself rejects practice and levels 1/2. The export's public debug score/boss mutators are removed; `__v13.state()` is read-only telemetry. Normal gameplay still awards the source's combo/power-up/boss bonuses.

## Checks and evidence

All checks passed against local Vite `http://localhost:5175` using Playwright and `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`.

1. `node scripts/verifyBrightoriaV2.mjs`: parses all eight HTML files, exact protected hashes, GPU/lifecycle/profile/phonics guards, practice finish ordering, every life-loss guard, hint limit, compact controls, v13 boss/debug boundaries and canonical catalog cache URLs.
2. `node scripts/auditBrightoriaV2.mjs`: seven unmodified browser games at 320×568, 392×726, 726×392 and 1280×720; semantic control selection; tutorial folding, touch start, pause/resume, DPR 1 and no auxiliary context. Three actual autoplay wins for normal Dhammah L1→L2→L3 verify stars/unlocks, lobby completion, profile isolation and Mad long vowels. Results/screenshots: `/tmp/cahaya-brightoria-v12-browser/`.
3. `node scripts/brightoria/auditV12.mjs`: all seven games in Level 3 practice, five viewport sizes including 568×320, bounds and pairwise non-overlap of target/progress/timer/help/combo/shield, three hints plus exhausted fourth tap, 220 simulated seconds with frozen timer/no enemies/no lives, actual wrong-answer/collision paths, recap, same-level retry, normal-mode restoration, child isolation, unchanged saved best/stars/unlocks and practice-win/toggle-off regression. Pause waits for `paused`, then samples both timer and render count across 250 ms to confirm the loop stops. Controlled v13 fixtures exercise time/points/shield or ghost-freeze power-ups, combo bonus/reset, no L1 boss, L3 threshold spawn and three-hit defeat. Active timer-power-up checks allow a sub-frame sampling delta.
4. Practice completion uses accelerated native updates and bundled autoplay. Fathah, Kasrah, Sukun, Mad and Kota completed through autoplay. Dhammah and Syaddah navigation stalled; tests then drove their native correct-answer handlers until a real win. Tests never write practice scores or call `finish(true)` to manufacture those completion results. Fixture setup and private handler access are injected into intercepted browser responses only; shipped HTML contains no `__auditRun` API. Results/screenshots: `/tmp/cahaya-brightoria-v13-browser/v12-v13.json` and adjacent PNGs. No browser page errors.
5. Re-running gameplay importer and catalog compaction produced byte-identical HTML; scoped `git diff --check` passed. Final whitespace cleanup only normalizes the replaceable gameplay script, preserving embedded protected payload bytes.

Browser automation verifies behavior and layout, not physical-device FPS. Subsequent physical Mi A1 verification and combined production deployment are recorded in `BRANCH_GAPS_AUDIT_2026-11-29.md`; the browser checks above were performed separately.

## Exact changed files (17)

```text
public/games/brightoria/arcade-3d.html
public/games/brightoria/kota-al-3d.html
public/games/brightoria/lintasan-mad-3d.html
public/games/brightoria/pulau-dhammah-3d.html
public/games/brightoria/pulau-fathah-3d.html
public/games/brightoria/pulau-kasrah-3d.html
public/games/brightoria/pulau-sukun-3d.html
public/games/brightoria/pulau-syaddah-3d.html
scripts/brightoria/compactGameLayout.js
scripts/brightoria/auditV12.mjs
scripts/importBrightoriaV2.py
scripts/importBrightoriaLobbyV2.py
scripts/compactArcadeCatalog.py
scripts/verifyBrightoriaV2.mjs
scripts/auditBrightoriaV2.mjs
src/components/game/GameHub.tsx
docs/BRIGHTORIA_V12_V13_AUDIT.md
```

Other agents' workflow, worker, security and World3D changes were left untouched.
