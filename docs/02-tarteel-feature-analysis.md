# 02 — Tarteel feature analysis

## Evidence boundary

Sumber utama yang dapat diverifikasi pada audit ini adalah dokumentasi publik Tarteel dan inventaris statis XAPK terlampir. XAPK:

- SHA-256 container: `b361cca3bb97f246ea3f179cb729993b95ed60c9c7ad74d7b0484ae0c017711c`.
- Main APK extracted SHA-256: `91a10b2c60c10fec0ad7d17e19c573f03a41edf17aa6960eb452833e675494ef`.
- REA artifact inventory: complete within ZIP entries, no integrity contradictions; evidence `ev_8fdc9a4187ae040c937df08370dab9d446d88edcf0b9d795226d60b156870a52` and main APK view `ev_893255ffd89973932bebcc6d3c5c2ac39abbaea9750fb66cf3d0701f6a83847c`.
- Android package/class/manifest inspection: completed with REA/JADX headless 0.7.1 after configuring JDK 21 and the caller-supplied JADX MCP JAR. Static inspection found 25,493 classes. Runtime behavior, endpoint, model, and APK signature remain unknown unless separately verified.

## Confirmed from public documentation

Tarteel publicly documents follow-along recitation, word-level missed/incorrect/extra/skipped-word detection, mistake history/highlights, hidden verses, tashkeel detection as a separate setting, bookmarks, surah selector, reciters, translations/tafsir, goals, memorization planning, activity/history, and adaptive layout/customization. Public help also explicitly warns that false flags and missed mistakes can occur with noise, Bluetooth microphones, and model limitations; tajwid is not claimed as a current mistake detector.

References:

- [Tarteel feature collection](https://support.tarteel.ai/en/collections/15105266-tarteel-features)
- [Mistake detection announcement](https://tarteel.ai/blog/introducing-mistake-detection/amp/)
- [Mistake flags and limitations](https://support.tarteel.ai/en/articles/16559266-a-mistake-was-flagged-that-i-didn-t-make)
- [Text colours and feedback](https://support.tarteel.ai/en/articles/12160141-what-do-the-different-text-colours-mean)
- [Mistake history highlights](https://support.tarteel.ai/en/articles/12414495-understanding-mistake-highlight-colors)
- [Public product overview](https://tarteel.ai/)

## Classification

| Capability | Evidence class | Independent implementation decision |
|---|---|---|
| Live follow-along | Confirmed public | Adopt concept; keep server observation + browser marker fallback explicit |
| Missed/incorrect/extra/skipped words | Confirmed public | Adopt word diagnostics; never convert uncertain ASR into official score |
| Tashkeel detection | Confirmed public, limits documented | Adapt only behind validated model; current app stays `not_scored` |
| Tajwid/makhraj scoring | Public docs say not currently reliable | Exclude from current release |
| Hidden verses / memorization mode | Confirmed public | Adapt using existing Murojaah hiding; preserve Quran text source |
| Mistake history | Confirmed public | Adapt to parent/learner policy and 3-day raw-audio retention |
| Goals/planning | Confirmed public | Complement with Cahaya daily target, murajaah and parent reports |
| Android runtime behavior from APK | Partially verified static class inventory | Runtime/device behavior still requires authorized Android device evidence |

## Temuan class-level REA

REA menemukan `RecitationMode` dengan `FOLLOW_ALONG`, `SEARCH`, `DETECTION`, `CORRECTION`, dan `TEST`; `SharedMicStream`/`AndroidRecorder`; `WebSocketManager` dengan pengiriman binary audio; `SharedSTTConfig` dengan interim result dan word time offsets; serta model mistake `MISSED_WORDS`, `INCORRECT_WORDS`, `EXTRA_WORDS`, `INCORRECT_TASHKEEL`, dan `PEEKED_WORDS`.

Model sesi Tarteel juga menyimpan posisi surah/ayat, durasi, audio flag, state, mistake list, dan mode recitation. Temuan ini adalah observasi static class, bukan bukti bahwa semua jalur selalu aktif pada setiap akun atau runtime.

## Key inference

Tarteel’s differentiator is not only ASR. It is the loop: listen/recite → immediate word feedback → recover from a mistake → retain historical weak points → plan next revision. Cahaya should adopt this loop independently, not copy proprietary models or UI assets.
