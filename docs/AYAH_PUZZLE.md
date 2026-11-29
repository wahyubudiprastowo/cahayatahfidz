# Susun Ayat

Latest journal/UI audit deployed: `eccc7fd2-9150-4042-9853-7b96a7857e0e`.
Connected Android confirmed `/assets/index-C4h0kahm.js` and service-worker cache
`tahfiz-anak-v9-e6497acb30ccdf4e`. See
[the detailed UI/performance/achievement audit](MOBILE_UX_ACHIEVEMENT_AUDIT_2026-11-29.md).
For the subsequent startup/report release, see the
[startup follow-up](MOBILE_STARTUP_PROGRESS_AUDIT_2026-11-29.md). Puzzle completion
and achievement rules remain unchanged in that release.

Shared player: `src/components/game/AyahPuzzle.tsx`, opened from the Tahfiz home
card and the existing Game → Arena Game → Susun Ayat entry. This replaces the
old single-difficulty arrange interface. Guest trials include this game; surah
choices retain the existing Tahfiz entitlement policy (guest: Al-Fatihah and
112–114; free: Al-Fatihah and 93–114; PRO: all surahs).

The source is the app's canonical `/data/quran.json`. Word tokens use the shared
sanitizer, retaining repeated words, harakat and waqf marks. The default queue
follows Quran order; a setting enables shuffled ayah order. Both cover every ayah
before another cycle. The flowing RTL board uses practice pagination, starting
a new page after 80 accumulated words or 25 verses without splitting a verse.
These are practice pages, not printed Mushaf page numbers.

- Level 1: all unfinished words have faint hints.
- Level 2: every third unfinished word has a faint hint.
- Level 3: unfinished positions have no Arabic text hints.
- Correct choices fill the active ayah from right to left. Up to four shuffled,
  distinct-text options always include the next required word. Repeated words
  retain unique token IDs. Incorrect choices leave progress and XP unchanged,
  consume one heart, and disable that wrong option for the current word.
- Each completed ayah requests 5/10/15 XP for difficulty 1/2/3 through the existing
  reward ledger. The child level updates from the same XP system, independently
  of puzzle difficulty. The completion lock and child/surah/ayah/difficulty/local
  date reference prevent duplicate credit across taps and entry points.
- Existing shared GAME caps apply (100 XP/day). A partial/zero receipt is shown
  accurately; previously completed puzzles can still be practised. Completing
  this game does not mark an ayah as memorized or produce a recitation score.

The player opens directly into a full-screen Quran layout: compact header,
five-heart indicator, progress and actual profile XP, a green surah band,
canonical Bismillah where appropriate, and word choices docked below the paper.
Surah/difficulty/random-order settings live behind the options button. Choice
columns fit measured Arabic text widths after font loading and viewport resizing.
On short landscape viewports, the board and choices sit beside each other.
Native Android Back closes an open sheet first, then the player. There is a
retry state if canonical data cannot load.

Five hearts are persisted locally per child (`cahaya_puzzle_hearts_<childId>`).
Closing/reopening or changing surah/difficulty does not refill them. At zero,
ordinary choices are replaced by a free recovery mission. Matching three words
against a visible canonical example restores two hearts, capped at five, and
preserves the current word placement. Errors during recovery cost nothing;
opening/cancelling the mission grants nothing. Synchronous guards prevent rapid
duplicate wrong taps or duplicate mission completion from changing hearts twice.
Recovery remains available without a purchase, ad or timer. The player always
allows leaving for a break. Heart state is device-local; cloud heart sync is not
implemented. Praise confirms correct word order, not recitation or memorization.
The local unmodified Noto Naskh Arabic font includes Quranic marks missing from
the previously loaded subset, including U+08D6. The SIL OFL is shipped alongside
the font. Upstream: https://github.com/google/fonts/tree/main/ofl/notonaskharabic.

Validation of the shared data/reward foundation:

- `npx tsx scripts/verifyAyahPuzzle.ts`: all 6,236 ayahs; valid next options,
  repeated tokens, hint rules, XP persistence, deduplication and daily cap.
- `npm run lint`, `npm run test:pricing`, production build/deploy and whitespace
  checks passed.
- Connected Android GPU guest session: real touch completion at all three
  difficulties; 5/10/15 XP receipts observed, including a later partial receipt
  at the daily cap. Both Tahfiz and Game entries open the shared player.
- 320×640 and 740×360 WebView viewport checks: choices within bounds, targets at
  least 48px, no horizontal page overflow. This is one Android device and guest
  data; cloud reward sync and every authenticated surah tier were not exercised.
- Wrong-answer touch left both filled-word count and XP unchanged. Diagnostic
  test-only rewards and heart state are backed up and restored after QA.

Review artifacts: `artifacts/android/ayah-puzzle.png` and
`artifacts/android/ayah-puzzle-rounds.json` (generated, gitignored).

## Quran layout and hearts regression — 2026-11-29

Final production UI audited on the connected Mi A1 Android 14 GPU WebView:

- 393×760, 320×640 and 740×360 CSS viewports: visible buttons in bounds,
  targets at least 44px in both dimensions; choices at least 56px high; no
  horizontal player overflow. The scrollable paper occupied over half the viewport.
- Actual touches checked all three hint settings, hidden-by-default selectors,
  correct word placement, wrong choices, zero-heart blocking and both entry points.
- Observed 5 → 0 → 2 hearts. Duplicate wrong taps consumed only one heart;
  wrong recovery choices consumed none; duplicate mission completion granted
  only two hearts. Recovery preserved one already placed word.
- Zero hearts survived closing/reopening and changing level 3 → 1. Recovery
  remained available. One completed canonical verse displayed “Urutan ayat
  sudah tepat” and the actual +5 XP ledger receipt.
- Native Android Back dismissed settings and recovery before closing the player.
- Measured long canonical Quran tokens exposed cramped four-column options on
  small screens; options now measure loaded Arabic font widths and resize columns.
- Test-only local hearts, profile XP and ledger rows restored to their baseline.
  This run did not test cloud heart sync (not implemented), authenticated tiers,
  recitation scoring, or every Android device.

Evidence: `artifacts/android/puzzle-quran-hearts.png`,
`artifacts/android/puzzle-heart-mission.png`, and
`artifacts/android/puzzle-hearts-audit.json`.

## Follow-up: partial words and entry cards

The dashboard and Tahfiz share `PuzzleEntryCard`: equal text hierarchy, current
hearts, real daily progress, collection count and a saved-word resume label.
The dashboard lazily loads the game after tapping; no chart bundle is required.

`puzzleBookmark.ts` stores one partial verse per profile, including surah, level,
verse, random-order setting, canonical word fingerprint and placed token IDs.
Reloading or moving between entry points restores a valid canonical prefix.
Completion clears the bookmark. Corrupt, duplicate or out-of-range token IDs are
rejected; changed canonical words are not replayed onto a different text.
Hearts and journal remain separate. Storage failures during heart updates no
longer throw out of the interaction; the player reports that persistence failed.

Actual Android touch audit: one correct word, wrong answer (4 hearts), exit,
Beranda→Tahfiz, full reload, preserved prefix/hearts, completion and 5 XP.
Controls fit 320×640, 392×670 and 740×360. See
[MOBILE_NOTIFICATION_DASHBOARD_AUDIT_2026-11-29.md](MOBILE_NOTIFICATION_DASHBOARD_AUDIT_2026-11-29.md).

## Integrasi berikutnya: pet dan laporan

Lihat [audit bingkai dan jejak belajar](CLIPPING_PUZZLE_PET_AUDIT_2026-11-29.md).
PRO membuka 114 surah dengan jumlah ayat lengkap yang cocok metadata.
Hasil kini menampilkan pet, reward nyata dan progres surah/tingkat. Setelah
surah tuntas, tantangan tingkat berikutnya atau surah lain tersedia.
Bonus pet dibatasi tiga ayat berbeda per hari dan tidak menggandakan XP santri.
Misi Jejak 3 Ayat muncul di Beranda. Jurnal latihan bertanggal masuk laporan
mingguan sebagai ayat disusun/hari aktif, bukan hafalan atau skor bacaan.
Akses, batas XP, hati dan deduplikasi pencapaian lama tetap berlaku.
