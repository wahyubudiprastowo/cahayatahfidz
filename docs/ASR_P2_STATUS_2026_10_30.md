# Status P2 ASR, benchmark, latency, dan tashkeel

Tanggal: 2026-10-30

## Yang sudah diperbaiki

- Routing provider kini dicatat per chunk melalui `metadata.asrRouting`.
- `prefer` mencoba Quran-ASR terlebih dahulu dan mencatat `fallbackReason` bila respons tidak valid atau timeout, lalu memakai Groq general-purpose.
- `only` tetap fail-closed; provider umum tidak boleh diam-diam dipakai sebagai Quran-ASR.
- Respons chunk dan event realtime membawa metrik `latency`/`latencyMs` untuk ASR, alignment, persist, dan total request.
- Health API menampilkan `quranAsrActivation` dan `tashkeelScoring` secara eksplisit.

## Yang belum boleh disebut selesai

### Quran-ASR

`quranAsrActivation: runtime_candidate_requires_benchmark` hanya berarti endpoint dan kontrak provider dapat dipakai. Itu bukan bukti model Quran-specific sudah akurat. Provider baru boleh dipromosikan setelah hasil benchmark berizin dibandingkan dengan Groq dan diperiksa manual.

### Benchmark audio

Harness `npm run benchmark:asr -- <dataset.json> --dry-run` sudah menolak dataset tanpa provenance, lisensi, consent, dan referensi Arab yang ditinjau manusia. Tanpa audio berizin, WER/CER dan false-positive tetap `not_evaluated`; tidak ada angka yang boleh diisi secara sintetis.

### Latency

Metrik baru dapat dikumpulkan dari sesi manusia nyata. Target 1–2 detik belum tercapai hanya karena instrumentasi; p50/p95 production harus dihitung dari sampel authenticated yang cukup dan dipisahkan antara jaringan, ASR, alignment, dan database.

### Tashkeel

Tashkeel, tajwid, dan makhraj tetap `not_scored`. Alignment teks, confidence ASR, atau WER tidak boleh dipresentasikan sebagai penilaian harakat atau tajwid.

## Urutan aktivasi yang aman

1. Sediakan endpoint Quran-ASR dengan HTTPS, token, dan model version yang dapat dibuktikan.
2. Jalankan dry-run dataset berizin, lalu benchmark Groq dan Quran-ASR pada item yang sama.
3. Aktifkan `QURAN_ASR_ENGINE_MODE=prefer` hanya pada dev/staging.
4. Audit routing, fallback, WER/CER, dan latency dari sesi manusia.
5. Promosikan ke production hanya setelah review manual dan rollback plan.

